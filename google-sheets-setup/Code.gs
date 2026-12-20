/**
 * ============================================================
 *  「마이첵 (mycheck)」 — Google Sheets Apps Script 동기화 서버 (Code.gs)
 * ============================================================
 *  사용법 (3분):
 *    1. 구글 시트를 새로 만들고  확장 프로그램 → Apps Script
 *    2. 기본 코드를 지우고 이 파일 전체를 붙여넣고 저장(💾)
 *    3. 배포 → 새 배포 → 톱니(⚙️) → 웹 앱
 *         실행 계정: 나 / 액세스 권한: 모든 사용자(Anyone)
 *       → 배포 → 권한 허용
 *    4. 나온 웹 앱 URL(https://script.google.com/macros/s/.../exec)을 복사해서
 *       앱(부모님 관리 → 구글 시트 실시간 동기화)에 붙여넣기 → 연결 테스트
 *
 *  동작:
 *    - GET  ?action=get   → 시트의 State 탭에서 저장된 기록(JSON)을 돌려줌
 *           ?callback=cb  → JSONP 형식(cb({...});)으로도 응답(CORS 우회용)
 *           ?action=ping  → 연결 확인용
 *    - POST (Content-Type: text/plain, 본문=JSON)
 *           { action:'save', updatedAt, rev, state } → LockService 로 잠그고
 *           State 탭에 저장. 시트의 기록이 더 최신이면 덮어쓰지 않음(skipped).
 *           저장할 때마다 Log 탭의 '오늘 행'을 읽기 좋은 표로 갱신!
 *
 *  시트 구성 (자동 생성):
 *    State : A1 updatedAtMs | B1 rev | C1 stateJson  (2행에 저장)
 *    Log   : 날짜 | 최종 저장 | 포인트 잔액 | 연속 달성(일) | 오늘 승인 미션 수 |
 *            승인된 미션 | 승인 대기 수 | 승인 대기 미션 | 오늘 퀴즈 점수 |
 *            오늘 퀴즈 최고 | 시작 시간
 * ============================================================
 */

var STATE_SHEET = 'State';
var LOG_SHEET = 'Log';
var MAX_STATE_CHARS = 49000; // 구글 시트 한 셀 최대 50,000자 제한 여유분

var CORE_TITLES = { vocab: '영단어 특급 내신템', room: '방정리', phone: '폰 제시간 내려놓기' };

var LOG_HEADERS = [
  '날짜', '최종 저장', '포인트 잔액', '연속 달성(일)', '오늘 승인 미션 수',
  '승인된 미션', '승인 대기 수', '승인 대기 미션', '오늘 퀴즈 점수',
  '오늘 퀴즈 최고', '시작 시간'
];

/** GET: 기록 읽기 / ping / JSONP */
function doGet(e) {
  var params = (e && e.parameter) || {};
  var callback = params.callback || '';
  try {
    var action = params.action || 'get';
    if (action === 'ping') {
      return respond_({ ok: true, service: 'mycheck-sync', time: new Date().toISOString() }, callback);
    }
    var saved = readState_();
    if (!saved) {
      return respond_({ ok: true, state: null, updatedAt: '', rev: 0 }, callback);
    }
    return respond_({ ok: true, state: saved.state, updatedAt: saved.updatedAt, rev: saved.rev }, callback);
  } catch (err) {
    return respond_({ ok: false, error: String(err && err.message ? err.message : err) }, callback);
  }
}

/** POST: 기록 저장 (text/plain JSON 본문) */
function doPost(e) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    lock.waitLock(20000);
    locked = true;

    var bodyString = e && e.postData ? e.postData.contents : '';
    var body = JSON.parse(bodyString || '{}');
    if (body.action !== 'save' || !body.state || typeof body.state !== 'object') {
      return jsonOut_({ ok: false, error: 'bad_request' });
    }

    var stateJson = JSON.stringify(body.state);
    if (stateJson.length > MAX_STATE_CHARS) {
      return jsonOut_({ ok: false, error: 'too_large', limit: MAX_STATE_CHARS, size: stateJson.length });
    }

    var incomingUpdated = String(body.updatedAt || body.state.updatedAt || new Date().toISOString());
    var incomingMs = Date.parse(incomingUpdated);
    if (!isFinite(incomingMs)) incomingMs = Date.now();
    incomingUpdated = new Date(incomingMs).toISOString();

    var current = readState_();
    if (current && current.updatedAt && incomingMs < Date.parse(current.updatedAt)) {
      return jsonOut_({ ok: true, skipped: true, updatedAt: current.updatedAt, rev: current.rev || 0 });
    }

    var rev = Number(body.rev || body.state.rev || 0) || 0;
    var sheet = getSheet_(STATE_SHEET, ['updatedAtMs', 'rev', 'stateJson']);
    ensureTextFormat_(sheet, 3, 1);
    sheet.getRange(2, 1, 1, 3).setValues([[incomingMs, rev, stateJson]]);

    updateDailyLog_(body.state, incomingUpdated);

    return jsonOut_({ ok: true, updatedAt: incomingUpdated, rev: rev });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    if (locked) {
      try { lock.releaseLock(); } catch (e2) {}
    }
  }
}

/** State 시트에서 저장된 기록 읽기 */
function readState_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(STATE_SHEET);
  if (!sheet) return null;
  if (sheet.getLastRow() < 2) return null;
  var values = sheet.getRange(2, 1, 1, 3).getValues()[0];
  var stateJson = values[2];
  if (!stateJson) return null;
  var ms = Number(values[0]);
  var updatedAt = '';
  if (isFinite(ms) && ms > 0) {
    updatedAt = new Date(ms).toISOString();
  } else {
    updatedAt = normalizeDateCell_(values[0], new Date());
  }
  try {
    return {
      updatedAt: updatedAt,
      rev: Number(values[1] || 0) || 0,
      state: JSON.parse(String(stateJson))
    };
  } catch (err) {
    return null;
  }
}

/** Log 탭에 오늘 날짜 행을 찾아 갱신(없으면 추가) — 엑셀처럼 보기 좋은 요약표 */
function updateDailyLog_(state, updatedIso) {
  var tz = Session.getScriptTimeZone();
  var when = new Date(Date.parse(updatedIso) || Date.now());
  var dateStr = Utilities.formatDate(when, tz, 'yyyy-MM-dd');
  var timeStr = Utilities.formatDate(when, tz, 'yyyy-MM-dd HH:mm:ss');

  var day = (state.days && state.days[dateStr]) || null;
  var missions = (day && day.missions) || {};
  var approved = 0;
  var pending = 0;
  var approvedNames = [];
  var pendingNames = [];
  for (var id in missions) {
    if (!Object.prototype.hasOwnProperty.call(missions, id)) continue;
    var m = missions[id] || {};
    var title = titleFor_(state, id);
    if (m.status === 'approved') { approved++; approvedNames.push(title); }
    else if (m.status === 'pending') { pending++; pendingNames.push(title); }
  }

  var ledger = state.ledger || [];
  var balance = 0;
  for (var i = 0; i < ledger.length; i++) balance += Number(ledger[i].delta) || 0;

  var streak = computeStreak_(state, dateStr);
  var quiz = (day && day.quiz) || {};
  var startTime = (day && day.start && day.start.time) || '';

  var row = [
    dateStr,
    timeStr,
    balance,
    streak,
    approved,
    approvedNames.join(', '),
    pending,
    pendingNames.join(', '),
    (quiz.lastScore === null || typeof quiz.lastScore === 'undefined') ? '' : quiz.lastScore,
    quiz.bestScore || '',
    startTime
  ];

  var sheet = getSheet_(LOG_SHEET, LOG_HEADERS);
  ensureTextFormat_(sheet, 1, 0);

  var lastRow = sheet.getLastRow();
  var targetRow = -1;
  if (lastRow >= 2) {
    var searchStart = Math.max(2, lastRow - 60);
    var count = lastRow - searchStart + 1;
    var colA = sheet.getRange(searchStart, 1, count, 1).getValues();
    for (var r = colA.length - 1; r >= 0; r--) {
      var cell = normalizeDateCell_(colA[r][0], when);
      if (cell === dateStr) { targetRow = searchStart + r; break; }
    }
  }
  if (targetRow === -1) targetRow = Math.max(2, lastRow + 1);
  sheet.getRange(targetRow, 1, 1, row.length).setValues([row]);
}

/** 오늘 날짜 문자열 기준 연속 달성 일수 계산 (서버 쪽 Log 요약용) */
function computeStreak_(state, todayStr) {
  var cursor = parseDateKey_(todayStr);
  if (!dayHasApproved_(state, todayStr)) cursor.setDate(cursor.getDate() - 1);
  var count = 0;
  while (count < 3650) {
    var key = formatDateKey_(cursor);
    if (!dayHasApproved_(state, key)) break;
    count++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

function dayHasApproved_(state, dateStr) {
  var day = state.days && state.days[dateStr];
  if (!day || !day.missions) return false;
  for (var id in day.missions) {
    if (Object.prototype.hasOwnProperty.call(day.missions, id) && day.missions[id] && day.missions[id].status === 'approved') return true;
  }
  return false;
}

function parseDateKey_(dk) {
  var p = String(dk).split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
}

function formatDateKey_(d) {
  var m = d.getMonth() + 1;
  var day = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
}

function titleFor_(state, missionId) {
  if (CORE_TITLES[missionId]) return CORE_TITLES[missionId];
  if (missionId.indexOf('x_') === 0) {
    var extraId = missionId.slice(2);
    var extra = (state.settings && state.settings.extraMissions) || [];
    for (var i = 0; i < extra.length; i++) {
      if (extra[i].id === extraId) return extra[i].title || '추가 미션';
    }
    return '추가 미션';
  }
  return missionId;
}

/** 날짜 셀이 시트에서 Date 객체로 변환돼도 yyyy-MM-dd 문자열로 맞춰 주기 */
function normalizeDateCell_(value, fallbackDate) {
  if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
    try {
      return Utilities.formatDate(value, Session.getScriptTimeZone(), 'yyyy-MM-dd');
    } catch (e) {}
  }
  var s = String(value === null || typeof value === 'undefined' ? '' : value);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return s;
}

/** 시트 얻기(없으면 만들고 헤더 작성) */
function getSheet_(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    try {
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
      sheet.setFrozenRows(1);
    } catch (e) {}
  }
  return sheet;
}

/** 지정한 열을 텍스트 서식('@')으로 지정해서 날짜 자동 변환을 막음 */
function ensureTextFormat_(sheet, col, fromRow) {
  try {
    var startRow = (fromRow || 0) + 2;
    var maxRows = sheet.getMaxRows();
    if (maxRows < startRow) return;
    var rows = maxRows - startRow + 1;
    sheet.getRange(startRow, col, Math.min(rows, 2000), 1).setNumberFormat('@');
  } catch (e) {}
}

/** JSON 응답 */
function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** JSON 또는 JSONP 응답 */
function respond_(obj, callback) {
  if (callback && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + JSON.stringify(obj) + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return jsonOut_(obj);
}
