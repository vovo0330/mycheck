/* ============================================================
   마이첵 (mycheck) — app.js
   Pure logic lives in `Core` (DOM-free, testable via QuickJS).
   UI layer renders vanilla JS views, timers, sync & PWA helpers.
   ============================================================ */
(function () {
  'use strict';

  // ============================================================
  // 0. Constants & tiny utils
  // ============================================================
  var STORAGE_KEY = 'mycheck-v1';
  var PHOTO_KEY = 'mycheck-photo-v1';
  var META_KEY = 'mycheck-meta-v1';
  var CHRISTMAS_DUE = '2026-12-25';

  var CORE_MISSIONS = [
    { id: 'vocab', title: '영단어 특급 내신템', emoji: '📚', minutes: 15, desc: '단어 카드 보고 → 바로 암기 테스트!' },
    { id: 'room', title: '방정리 (옷 · 쓰레기)', emoji: '🧹', minutes: 10, desc: '5~10분이면 끝! 3가지만 체크' },
    { id: 'phone', title: '폰 제시간 내려놓기', emoji: '📵', minutes: 1, desc: '정한 시간에 폰 내려놓고 정직 체크인!' }
  ];

  var ROOM_CHIPS = [
    { id: 'bed_clothes', label: '침대 위 옷 정리', emoji: '🛏️' },
    { id: 'floor_trash', label: '바닥 쓰레기 줍기', emoji: '🗑️' },
    { id: 'desk', label: '책상 위 정리', emoji: '📚' }
  ];

  var START_PRESETS = [
    { label: '오후 4시', time: '16:00' },
    { label: '오후 6시', time: '18:00' },
    { label: '오후 7시', time: '19:00' },
    { label: '오후 8시', time: '20:00' }
  ];

  var STARTER_SETS = [
    {
      id: 'starter-1',
      title: '중1 필수 영단어 1',
      source: '특급 내신템 · 예시 세트',
      createdAt: '2026-12-20T00:00:00.000Z',
      words: [
        { word: 'important', meaning: '중요한' },
        { word: 'different', meaning: '다른' },
        { word: 'because', meaning: '왜냐하면' },
        { word: 'together', meaning: '함께' },
        { word: 'between', meaning: '사이에' },
        { word: 'always', meaning: '항상' },
        { word: 'sometimes', meaning: '가끔' },
        { word: 'usually', meaning: '보통' },
        { word: 'remember', meaning: '기억하다' },
        { word: 'practice', meaning: '연습하다' },
        { word: 'prepare', meaning: '준비하다' },
        { word: 'decide', meaning: '결정하다' }
      ]
    },
    {
      id: 'starter-2',
      title: '중1 실전 영단어 2',
      source: '특급 내신템 · 예시 세트',
      createdAt: '2026-12-20T00:00:00.000Z',
      words: [
        { word: 'celebrate', meaning: '축하하다' },
        { word: 'environment', meaning: '환경' },
        { word: 'experience', meaning: '경험' },
        { word: 'favorite', meaning: '가장 좋아하는' },
        { word: 'finally', meaning: '마침내' },
        { word: 'however', meaning: '그러나' },
        { word: 'information', meaning: '정보' },
        { word: 'necessary', meaning: '필요한' },
        { word: 'opportunity', meaning: '기회' },
        { word: 'probably', meaning: '아마도' },
        { word: 'special', meaning: '특별한' },
        { word: 'volunteer', meaning: '자원봉사자' }
      ]
    }
  ];

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function ts(now) {
    if (now instanceof Date) return now.getTime();
    if (typeof now === 'number' && isFinite(now)) return now;
    return Date.now();
  }
  function iso(now) { return new Date(ts(now)).toISOString(); }
  function nowIso(now) { return new Date(ts(now)).toISOString(); }
  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }
  function uid(prefix) { return prefix + Date.now().toString(36) + Math.floor(Math.random() * 100000).toString(36); }
  function numOr(v, fb) { var n = Number(v); return isFinite(n) ? n : fb; }
  function clampInt(v, min, max, fb) { var n = Math.round(numOr(v, fb)); if (!isFinite(n)) return fb; return Math.max(min, Math.min(max, n)); }

  // ============================================================
  // 1. Core — pure, DOM-free logic
  // ============================================================
  var Core = {};
  Core.CORE_MISSIONS = CORE_MISSIONS;
  Core.ROOM_CHIPS = ROOM_CHIPS;
  Core.START_PRESETS = START_PRESETS;
  Core.CHRISTMAS_DUE = CHRISTMAS_DUE;
  Core.ts = ts;
  Core.iso = iso;

  Core.dateKey = function (d) {
    var dt = (d instanceof Date) ? d : new Date(typeof d === 'number' ? d : Date.now());
    return dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate());
  };

  Core.parseDateKey = function (dk) {
    var p = String(dk).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  };

  function makeDefaultSettings() {
    return {
      parentPin: '0330',
      missionPoints: { vocab: 20, room: 15, phone: 20 },
      quizBonus: { perfect: 10, pass: 5, passScore: 70 },
      rewards: [
        { id: 'christmas', kind: 'christmas', title: '크리스마스 선물', icon: '🎄', cost: 200, due: CHRISTMAS_DUE, desc: '12월 25일까지 포인트를 모아요!' },
        { id: 'wish', kind: 'wish', title: '원하는 것 직접 쓰기', icon: '🎫', cost: 60, desc: '갖고 싶은 걸 적어서 신청해요' },
        { id: 'freetime', kind: 'free', title: '자유시간 1시간', icon: '⏰', cost: 60, desc: '승인되면 바로 1시간 이용권!' }
      ],
      extraMissions: [],
      recoveryPoints: 5,
      recoveryMinutes: 5,
      installBannerDismissed: false,
      syncUrl: ''
    };
  }

  Core.createInitialState = function (now) {
    var t = ts(now);
    var niso = new Date(t).toISOString();
    return {
      version: 1,
      rev: 0,
      updatedAt: niso,
      createdAt: niso,
      settings: makeDefaultSettings(),
      days: {},
      vocabSets: clone(STARTER_SETS),
      activeSetId: STARTER_SETS[0].id,
      wrongWords: [],
      ledger: [],
      requests: [],
      cards: [],
      tickets: []
    };
  };

  Core.normalizeState = function (raw) {
    if (!raw || typeof raw !== 'object') return Core.createInitialState();
    var s = raw;
    var base = Core.createInitialState();
    var def = base.settings;
    if (!s.settings || typeof s.settings !== 'object') s.settings = {};
    Object.keys(def).forEach(function (k) {
      if (typeof s.settings[k] === 'undefined' || s.settings[k] === null) s.settings[k] = def[k];
    });
    if (!s.settings.missionPoints || typeof s.settings.missionPoints !== 'object') s.settings.missionPoints = def.missionPoints;
    ['vocab', 'room', 'phone'].forEach(function (k) {
      if (typeof s.settings.missionPoints[k] !== 'number') s.settings.missionPoints[k] = def.missionPoints[k];
    });
    if (!s.settings.quizBonus || typeof s.settings.quizBonus !== 'object') s.settings.quizBonus = def.quizBonus;
    ['perfect', 'pass', 'passScore'].forEach(function (k) {
      if (typeof s.settings.quizBonus[k] !== 'number') s.settings.quizBonus[k] = def.quizBonus[k];
    });
    if (!Array.isArray(s.settings.rewards) || s.settings.rewards.length === 0) s.settings.rewards = def.rewards;
    if (!Array.isArray(s.settings.extraMissions)) s.settings.extraMissions = [];
    if (!Array.isArray(s.vocabSets) || s.vocabSets.length === 0) s.vocabSets = clone(STARTER_SETS);
    s.vocabSets.forEach(function (st) { if (!Array.isArray(st.words)) st.words = []; });
    if (!Array.isArray(s.wrongWords)) s.wrongWords = [];
    if (!Array.isArray(s.ledger)) s.ledger = [];
    if (!Array.isArray(s.requests)) s.requests = [];
    if (!Array.isArray(s.cards)) s.cards = [];
    if (!Array.isArray(s.tickets)) s.tickets = [];
    if (!s.days || typeof s.days !== 'object') s.days = {};
    if (typeof s.rev !== 'number') s.rev = 0;
    if (!s.updatedAt) s.updatedAt = base.updatedAt;
    if (!s.createdAt) s.createdAt = base.createdAt;
    if (typeof s.version !== 'number') s.version = 1;
    if (typeof s.settings.parentPin !== 'string' || !/^\d{4}$/.test(s.settings.parentPin)) s.settings.parentPin = '0330';
    var hasActive = false;
    for (var i = 0; i < s.vocabSets.length; i++) if (s.vocabSets[i].id === s.activeSetId) hasActive = true;
    if (!hasActive) s.activeSetId = s.vocabSets[0] ? s.vocabSets[0].id : null;
    return s;
  };

  function touchFn(s, now) {
    s.rev = (s.rev || 0) + 1;
    s.updatedAt = nowIso(now);
    return s;
  }
  Core.touch = touchFn;

  Core.ensureDay = function (s, dk) {
    if (!s.days) s.days = {};
    var day = s.days[dk];
    if (!day) {
      day = { missions: {}, quiz: { attempts: [], bestScore: 0, lastScore: null }, start: null, vocabPhoto: null };
      s.days[dk] = day;
    }
    if (!day.missions) day.missions = {};
    if (!day.quiz) day.quiz = { attempts: [], bestScore: 0, lastScore: null };
    if (!Array.isArray(day.quiz.attempts)) day.quiz.attempts = [];
    if (!day.roomChecklist) day.roomChecklist = {};
    return day;
  };

  Core.peekDay = function (s, dk) { return (s.days && s.days[dk]) || null; };

  // ---------- missions ----------
  Core.activeMissionIds = function (s) {
    var ids = [];
    for (var i = 0; i < CORE_MISSIONS.length; i++) ids.push(CORE_MISSIONS[i].id);
    var ex = (s.settings && s.settings.extraMissions) || [];
    for (var j = 0; j < ex.length; j++) if (ex[j].active !== false) ids.push('x_' + ex[j].id);
    return ids;
  };

  Core.getMissionMeta = function (s, id) {
    for (var i = 0; i < CORE_MISSIONS.length; i++) {
      if (CORE_MISSIONS[i].id === id) {
        var c = CORE_MISSIONS[i];
        return { id: id, title: c.title, emoji: c.emoji, points: (s.settings.missionPoints && s.settings.missionPoints[id]) || 0, core: true, minutes: c.minutes, desc: c.desc };
      }
    }
    var extras = (s.settings && s.settings.extraMissions) || [];
    for (var j = 0; j < extras.length; j++) {
      var e = extras[j];
      if (('x_' + e.id) === id) {
        return { id: id, title: e.title, emoji: e.emoji || '⭐', points: e.points || 0, core: false, active: e.active !== false, desc: e.desc || '보너스 미션' };
      }
    }
    return null;
  };

  Core.getMissionState = function (s, dk, id) {
    var day = s.days && s.days[dk];
    if (!day || !day.missions || !day.missions[id]) return { status: 'todo' };
    return day.missions[id];
  };

  Core.submitMission = function (s, dk, id, detail, now) {
    var day = Core.ensureDay(s, dk);
    var cur = day.missions[id] || { status: 'todo' };
    if (cur.status === 'pending' || cur.status === 'approved') return { ok: false, reason: 'already', status: cur.status };
    day.missions[id] = { status: 'pending', submittedAt: nowIso(now), approvedAt: null, returnedAt: null, returnReason: null, detail: detail || {} };
    touchFn(s, now);
    return { ok: true, status: 'pending' };
  };

  Core.approveMission = function (s, dk, id, now) {
    var day = s.days && s.days[dk];
    if (!day || !day.missions || !day.missions[id]) return { ok: false, reason: 'missing' };
    var m = day.missions[id];
    if (m.status !== 'pending') return { ok: false, reason: 'not_pending' };
    var meta = Core.getMissionMeta(s, id);
    if (!meta) return { ok: false, reason: 'meta' };
    var bonus = 0;
    if (id === 'vocab' && m.detail && m.detail.bonus) bonus = Number(m.detail.bonus) || 0;
    var total = (meta.points || 0) + bonus;
    m.status = 'approved';
    m.approvedAt = nowIso(now);
    Core.addLedger(s, total, meta.emoji + ' ' + meta.title + ' 완료' + (bonus ? ' (+퀴즈 보너스 +' + bonus + 'P)' : ''), 'mission', now);
    touchFn(s, now);
    return { ok: true, points: total, base: meta.points || 0, bonus: bonus };
  };

  Core.returnMission = function (s, dk, id, reason, now) {
    var day = s.days && s.days[dk];
    if (!day || !day.missions || !day.missions[id]) return { ok: false, reason: 'missing' };
    var m = day.missions[id];
    if (m.status !== 'pending') return { ok: false, reason: 'not_pending' };
    m.status = 'returned';
    m.returnedAt = nowIso(now);
    m.returnReason = String(reason || '');
    touchFn(s, now);
    return { ok: true };
  };

  Core.listPendingMissions = function (s) {
    var out = [];
    var dks = Object.keys(s.days || {}).sort().reverse();
    for (var i = 0; i < dks.length; i++) {
      var dk = dks[i];
      var day = s.days[dk];
      if (!day || !day.missions) continue;
      var ids = Object.keys(day.missions);
      for (var j = 0; j < ids.length; j++) {
        var id = ids[j];
        var m = day.missions[id];
        if (m && m.status === 'pending') {
          var meta = Core.getMissionMeta(s, id);
          if (meta) out.push({ dk: dk, id: id, meta: meta, m: m });
        }
      }
    }
    return out;
  };

  Core.selectHero = function (s, dk) {
    var ids = Core.activeMissionIds(s);
    var total = ids.length, approved = 0, pending = 0, nextId = null;
    for (var i = 0; i < ids.length; i++) {
      var st = Core.getMissionState(s, dk, ids[i]).status || 'todo';
      if (st === 'approved') approved++;
      else if (st === 'pending') pending++;
      else if ((st === 'todo' || st === 'returned') && !nextId) nextId = ids[i];
    }
    var allApproved = total > 0 && approved === total;
    return { nextId: nextId, doneCount: approved, pendingCount: pending, totalCount: total, allApproved: allApproved, hasTodo: !!nextId };
  };

  Core.todayProgress = function (s, dk) {
    var ids = Core.activeMissionIds(s);
    var total = ids.length, approved = 0, pending = 0, remaining = 0;
    for (var i = 0; i < ids.length; i++) {
      var st = Core.getMissionState(s, dk, ids[i]).status || 'todo';
      if (st === 'approved') approved++;
      else if (st === 'pending') pending++;
      else remaining++;
    }
    return { total: total, approved: approved, pending: pending, remaining: remaining };
  };

  Core.parentPendingCount = function (s) {
    var reqs = (s && s.requests) || [];
    var pendingReq = 0;
    for (var i = 0; i < reqs.length; i++) {
      if (reqs[i] && reqs[i].status === 'pending') pendingReq++;
    }
    return Core.listPendingMissions(s).length + pendingReq;
  };

  Core.dayHasApproved = function (s, dk) {
    var d = s.days && s.days[dk];
    if (!d || !d.missions) return false;
    for (var k in d.missions) {
      if (Object.prototype.hasOwnProperty.call(d.missions, k) && d.missions[k] && d.missions[k].status === 'approved') return true;
    }
    return false;
  };

  Core.computeStreak = function (s, todayKeyStr) {
    var cursor = Core.parseDateKey(todayKeyStr);
    if (!Core.dayHasApproved(s, todayKeyStr)) cursor.setDate(cursor.getDate() - 1);
    var count = 0;
    while (count < 3650) {
      var k = Core.dateKey(cursor);
      if (!Core.dayHasApproved(s, k)) break;
      count++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return count;
  };

  Core.christmasDday = function (due, now) {
    var n = new Date(ts(now));
    var t0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
    var p = String(due || CHRISTMAS_DUE).split('-');
    var d0 = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).getTime();
    return Math.round((d0 - t0) / 86400000);
  };

  // ---------- start time ----------
  Core.setStartTime = function (s, dk, mode, time, now) {
    var day = Core.ensureDay(s, dk);
    day.start = { mode: mode === 'now' ? 'now' : 'time', time: mode === 'now' ? null : (time || null), setAt: nowIso(now), fired: mode === 'now' };
    touchFn(s, now);
    return day.start;
  };
  Core.markStartFired = function (s, dk, now) {
    var day = Core.peekDay(s, dk);
    if (!day || !day.start) return false;
    day.start.fired = true;
    day.start.firedAt = nowIso(now);
    touchFn(s, now);
    return true;
  };

  // ---------- ledger & points ----------
  Core.addLedger = function (s, delta, reason, kind, now) {
    var entry = { id: 'l' + ts(now).toString(36) + Math.floor(Math.random() * 100000).toString(36), ts: nowIso(now), delta: delta, reason: reason, kind: kind || 'etc' };
    if (!Array.isArray(s.ledger)) s.ledger = [];
    s.ledger.push(entry);
    if (s.ledger.length > 500) s.ledger = s.ledger.slice(s.ledger.length - 500);
    return entry;
  };

  Core.getBalance = function (s) {
    var sum = 0;
    var arr = s.ledger || [];
    for (var i = 0; i < arr.length; i++) sum += Number(arr[i].delta) || 0;
    return sum;
  };

  Core.pendingHold = function (s) {
    var hold = 0;
    var arr = s.requests || [];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].status === 'pending' && arr[i].type === 'reward') hold += Number(arr[i].cost) || 0;
    }
    return hold;
  };

  Core.availablePoints = function (s) { return Core.getBalance(s) - Core.pendingHold(s); };

  // ---------- rewards ----------
  Core.requestReward = function (s, rewardId, note, now) {
    var reward = null;
    var rs = (s.settings && s.settings.rewards) || [];
    for (var i = 0; i < rs.length; i++) if (rs[i].id === rewardId) reward = rs[i];
    if (!reward) return { ok: false, reason: 'no_reward' };
    note = String(note || '').trim();
    if (reward.kind === 'wish' && !note) return { ok: false, reason: 'need_note' };
    var cost = Number(reward.cost) || 0;
    var avail = Core.availablePoints(s);
    if (avail < cost) return { ok: false, reason: 'insufficient', need: cost - avail };
    var req = {
      id: uid('q'),
      ts: nowIso(now),
      dateKey: Core.dateKey(ts(now)),
      type: 'reward',
      kind: reward.kind,
      rewardId: reward.id,
      title: reward.title,
      icon: reward.icon || '🎁',
      note: note,
      cost: cost,
      status: 'pending'
    };
    if (!Array.isArray(s.requests)) s.requests = [];
    s.requests.push(req);
    if (s.requests.length > 100) s.requests = s.requests.slice(s.requests.length - 100);
    touchFn(s, now);
    return { ok: true, request: req };
  };

  Core.approveRewardRequest = function (s, reqId, now) {
    var req = null;
    var arr = s.requests || [];
    for (var i = 0; i < arr.length; i++) if (arr[i].id === reqId) req = arr[i];
    if (!req || req.status !== 'pending') return { ok: false, reason: 'not_pending' };
    var bal = Core.getBalance(s);
    var applied = Math.min(Number(req.cost) || 0, Math.max(0, bal));
    req.status = 'approved';
    req.approvedAt = nowIso(now);
    req.charged = applied;
    if (applied > 0) Core.addLedger(s, -applied, (req.icon || '🎁') + ' ' + req.title + ' 교환', 'reward', now);
    if (req.kind === 'free') {
      if (!Array.isArray(s.tickets)) s.tickets = [];
      s.tickets.push({ id: uid('t'), ts: nowIso(now), title: '자유시간 1시간 이용권', icon: '⏰', used: false, usedAt: null, requestId: req.id });
    }
    touchFn(s, now);
    return { ok: true, applied: applied, kind: req.kind };
  };

  Core.returnRequest = function (s, reqId, reason, now) {
    var req = null;
    var arr = s.requests || [];
    for (var i = 0; i < arr.length; i++) if (arr[i].id === reqId) req = arr[i];
    if (!req || req.status !== 'pending') return { ok: false, reason: 'not_pending' };
    req.status = 'returned';
    req.returnedAt = nowIso(now);
    req.returnReason = String(reason || '');
    touchFn(s, now);
    return { ok: true };
  };

  Core.useTicket = function (s, ticketId, now) {
    var arr = s.tickets || [];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].id === ticketId) {
        if (arr[i].used) return { ok: false, reason: 'used' };
        arr[i].used = true;
        arr[i].usedAt = nowIso(now);
        touchFn(s, now);
        return { ok: true };
      }
    }
    return { ok: false, reason: 'missing' };
  };

  // ---------- cards (praise / caution) & recovery ----------
  Core.issueCard = function (s, kind, text, points, now) {
    var isPraise = kind !== 'caution';
    var ptsInput = Math.abs(numOr(points, isPraise ? 10 : 5));
    var card = {
      id: uid('c'),
      ts: nowIso(now),
      dateKey: Core.dateKey(ts(now)),
      kind: isPraise ? 'praise' : 'caution',
      text: String(text || '').trim(),
      recoveryDone: false,
      recoveryStartedAt: null,
      recoveryDoneAt: null
    };
    if (isPraise) {
      card.points = ptsInput;
      card.recoveryPoints = 0;
      if (ptsInput > 0) Core.addLedger(s, ptsInput, '🌟 상찬 보너스' + (card.text ? ' · ' + card.text : ''), 'praise', now);
    } else {
      card.recoveryPoints = Number(s.settings.recoveryPoints) || 5;
      var bal = Core.getBalance(s);
      var applied = Math.min(ptsInput, Math.max(0, bal));
      card.points = -applied;
      card.requestedPoints = -ptsInput;
      if (applied > 0) Core.addLedger(s, -applied, '⚠️ 주의 카드' + (card.text ? ' · ' + card.text : ''), 'caution', now);
    }
    if (!Array.isArray(s.cards)) s.cards = [];
    s.cards.unshift(card);
    if (s.cards.length > 100) s.cards.length = 100;
    touchFn(s, now);
    return card;
  };

  Core.startRecovery = function (s, cardId, now) {
    var arr = s.cards || [];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].id === cardId) {
        if (arr[i].recoveryDone) return { ok: false, reason: 'done' };
        arr[i].recoveryStartedAt = nowIso(now);
        touchFn(s, now);
        return { ok: true };
      }
    }
    return { ok: false, reason: 'missing' };
  };

  Core.completeRecovery = function (s, cardId, now) {
    var arr = s.cards || [];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].id === cardId && arr[i].kind === 'caution') {
        if (arr[i].recoveryDone) return { ok: false, reason: 'done' };
        arr[i].recoveryDone = true;
        arr[i].recoveryDoneAt = nowIso(now);
        var pts = Number(arr[i].recoveryPoints) || Number(s.settings.recoveryPoints) || 5;
        Core.addLedger(s, pts, '💪 ' + (Number(s.settings.recoveryMinutes) || 5) + '분 회복 미션 완료', 'recovery', now);
        touchFn(s, now);
        return { ok: true, points: pts };
      }
    }
    return { ok: false, reason: 'missing' };
  };

  // ---------- vocab sets & words ----------
  Core.getSet = function (s, id) {
    var sets = s.vocabSets || [];
    for (var i = 0; i < sets.length; i++) if (sets[i].id === id) return sets[i];
    return null;
  };
  Core.getActiveSet = function (s) {
    var set = Core.getSet(s, s.activeSetId);
    if (!set && s.vocabSets && s.vocabSets.length) set = s.vocabSets[0];
    return set || null;
  };
  Core.setActiveSet = function (s, id, now) {
    if (!Core.getSet(s, id)) return { ok: false, reason: 'missing' };
    s.activeSetId = id;
    touchFn(s, now);
    return { ok: true };
  };
  Core.addVocabSet = function (s, info, now, makeActive) {
    var words = (info.words || []).filter(function (w) { return w && w.word && w.meaning; }).map(function (w) { return { word: String(w.word).trim(), meaning: String(w.meaning).trim() }; });
    var set = {
      id: uid('set'),
      title: String(info.title || '내 단어 세트').trim() || '내 단어 세트',
      source: info.source || '직접 추가',
      createdAt: nowIso(now),
      words: words
    };
    if (!Array.isArray(s.vocabSets)) s.vocabSets = [];
    s.vocabSets.push(set);
    if (makeActive !== false) s.activeSetId = set.id;
    touchFn(s, now);
    return set;
  };
  Core.updateVocabSet = function (s, id, patch, now) {
    var set = Core.getSet(s, id);
    if (!set) return null;
    if (patch && typeof patch.title === 'string' && patch.title.trim()) set.title = patch.title.trim();
    if (patch && typeof patch.source === 'string' && patch.source.trim()) set.source = patch.source.trim();
    if (patch && Array.isArray(patch.words)) {
      set.words = patch.words.filter(function (w) { return w && w.word && w.meaning; }).map(function (w) { return { word: String(w.word).trim(), meaning: String(w.meaning).trim() }; });
    }
    touchFn(s, now);
    return set;
  };
  Core.deleteVocabSet = function (s, id, now) {
    var before = (s.vocabSets || []).length;
    s.vocabSets = (s.vocabSets || []).filter(function (st) { return st.id !== id; });
    if (s.vocabSets.length === before) return { ok: false, reason: 'missing' };
    if (s.activeSetId === id) s.activeSetId = s.vocabSets[0] ? s.vocabSets[0].id : null;
    touchFn(s, now);
    return { ok: true };
  };

  Core.addWrongWord = function (s, w, source, now) {
    var ww = s.wrongWords || (s.wrongWords = []);
    var lw = String(w.word).toLowerCase();
    var found = -1;
    for (var i = 0; i < ww.length; i++) if (String(ww[i].word).toLowerCase() === lw) { found = i; break; }
    if (found === -1) {
      ww.push({ word: w.word, meaning: w.meaning, setId: w.setId || s.activeSetId || '', wrongCount: 0, unsure: source === 'card', lastWrongAt: nowIso(now), cleared: false });
    } else {
      ww[found].meaning = w.meaning;
      if (source === 'card') ww[found].unsure = true;
      ww[found].lastWrongAt = nowIso(now);
    }
    if (ww.length > 120) s.wrongWords = ww.slice(ww.length - 120);
    return found;
  };
  Core.clearWrongWord = function (s, word) {
    var lw = String(word).toLowerCase();
    s.wrongWords = (s.wrongWords || []).filter(function (x) { return String(x.word).toLowerCase() !== lw; });
  };
  Core.getWrongOnlyWords = function (s) {
    return (s.wrongWords || []).filter(function (w) { return !w.cleared; }).map(function (w) { return { word: w.word, meaning: w.meaning, setId: w.setId || '' }; });
  };

  Core.parseWordLines = function (text) {
    var out = [];
    var skipped = 0;
    var lines = String(text || '').split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].replace(/^\s+|\s+$/g, '');
      if (!line) continue;
      var w = '', mean = '';
      if (line.indexOf('\t') >= 0) {
        var tabParts = line.split('\t');
        w = tabParts[0].trim();
        mean = tabParts.slice(1).join(' ').trim();
      } else {
        var mSep = /^(.+?)\s+[-–—]\s+(.+)$/.exec(line);
        if (mSep) { w = mSep[1]; mean = mSep[2]; }
        else {
          var mColon = /^(.+?)\s*[:：]\s*(.+)$/.exec(line);
          if (mColon) { w = mColon[1]; mean = mColon[2]; }
          else {
            var m2 = /^(.+?)\s{2,}(.+)$/.exec(line);
            if (m2) { w = m2[1]; mean = m2[2]; }
            else {
              var mKor = /^([A-Za-z][A-Za-z0-9'’\-\.\/ ]*?)\s+([가-힣].*)$/.exec(line);
              if (mKor) { w = mKor[1]; mean = mKor[2]; }
            }
          }
        }
      }
      w = w.trim(); mean = mean.trim();
      if (!w || !mean || !/[A-Za-z가-힣]/.test(w)) { skipped++; continue; }
      out.push({ word: w, meaning: mean });
    }
    return { words: out, skipped: skipped };
  };

  // ---------- quiz ----------
  Core.shuffle = function (arr, rng) {
    var a = arr.slice();
    var r = typeof rng === 'function' ? rng : Math.random;
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  };

  Core.generateQuiz = function (words, opts) {
    opts = opts || {};
    var list = (words || []).filter(function (w) { return w && w.word && w.meaning; });
    var count = Math.min(opts.count || 10, list.length);
    var mode = opts.mode === 'spelling' ? 'spelling' : 'mcq';
    var rng = opts.rng;
    var picked = Core.shuffle(list, rng).slice(0, count);
    var pool = (opts.pool && opts.pool.length ? opts.pool : list).slice();
    var items = [];
    for (var i = 0; i < picked.length; i++) {
      var w = picked[i];
      if (mode === 'spelling') {
        items.push({ word: w.word, meaning: w.meaning, mode: 'spelling' });
      } else {
        var correct = w.meaning;
        var wrongs = [];
        var seen = {};
        seen[correct] = true;
        var cand = Core.shuffle(pool, rng);
        for (var k = 0; k < cand.length && wrongs.length < 3; k++) {
          var m = cand[k] && cand[k].meaning;
          if (m && !seen[m]) { seen[m] = true; wrongs.push(m); }
        }
        var choices = Core.shuffle([correct].concat(wrongs), rng);
        items.push({ word: w.word, meaning: correct, mode: 'mcq', choices: choices, answer: choices.indexOf(correct) });
      }
    }
    return items;
  };

  Core.normalizeSpelling = function (s) {
    return String(s == null ? '' : s).replace(/^\s+|\s+$/g, '').toLowerCase().replace(/\s+/g, ' ');
  };

  Core.checkAnswer = function (item, answer) {
    if (!item) return false;
    if (item.mode === 'mcq') {
      if (typeof answer === 'number') return answer === item.answer;
      if (answer == null) return false;
      return String(answer) === String(item.choices[item.answer]);
    }
    var accepted = String(item.word || '').split('/');
    var norm = Core.normalizeSpelling(answer);
    if (!norm) return false;
    for (var i = 0; i < accepted.length; i++) {
      if (Core.normalizeSpelling(accepted[i]) === norm) return true;
    }
    return false;
  };

  Core.recordQuizResult = function (s, payload) {
    var now = payload.now;
    var dk = payload.dateKey || Core.dateKey(ts(now));
    var day = Core.ensureDay(s, dk);
    var items = payload.items || [];
    var answers = payload.answers || [];
    var total = items.length;
    var correct = 0;
    var wrongItems = [];
    for (var i = 0; i < total; i++) {
      var ok = Core.checkAnswer(items[i], answers[i]);
      if (ok) correct++;
      else wrongItems.push({ word: items[i].word, meaning: items[i].meaning, given: answers[i] });
    }
    var scorePct = total ? Math.round(correct / total * 100) : 0;
    var cfg = (s.settings && s.settings.quizBonus) || { perfect: 10, pass: 5, passScore: 70 };
    var bonus = 0;
    if (total > 0) {
      if (correct === total) bonus = cfg.perfect;
      else if (scorePct >= cfg.passScore) bonus = cfg.pass;
    }
    var passed = total > 0 && scorePct >= cfg.passScore;

    var ww = s.wrongWords || (s.wrongWords = []);
    function findIdx(word) {
      var lw = String(word).toLowerCase();
      for (var q = 0; q < ww.length; q++) if (String(ww[q].word).toLowerCase() === lw) return q;
      return -1;
    }
    for (var a = 0; a < items.length; a++) {
      var item = items[a];
      var wasRight = Core.checkAnswer(item, answers[a]);
      var idx = findIdx(item.word);
      if (!wasRight) {
        if (idx === -1) {
          ww.push({ word: item.word, meaning: item.meaning, setId: payload.setId || '', wrongCount: 1, unsure: false, lastWrongAt: nowIso(now), cleared: false });
        } else {
          ww[idx].wrongCount = (ww[idx].wrongCount || 0) + 1;
          ww[idx].meaning = item.meaning;
          ww[idx].unsure = false;
          ww[idx].lastWrongAt = nowIso(now);
          ww[idx].cleared = false;
        }
      } else if (idx !== -1) {
        ww.splice(idx, 1);
      }
    }
    if (ww.length > 120) s.wrongWords = ww.slice(ww.length - 120);

    var day2 = Core.ensureDay(s, dk);
    var attempt = {
      ts: nowIso(now),
      mode: payload.mode,
      setId: payload.setId || '',
      total: total,
      correct: correct,
      scorePct: scorePct,
      wrong: wrongItems.map(function (w) { return w.word; }),
      wrongOnly: !!payload.wrongOnly,
      bonus: bonus,
      passed: passed
    };
    day2.quiz.attempts.push(attempt);
    if (day2.quiz.attempts.length > 20) day2.quiz.attempts.splice(0, day2.quiz.attempts.length - 20);
    day2.quiz.lastScore = scorePct;
    if (scorePct > (day2.quiz.bestScore || 0)) day2.quiz.bestScore = scorePct;

    var missionSubmitted = false;
    var vst = Core.getMissionState(s, dk, 'vocab').status;
    if (passed) {
      if (vst === 'todo' || vst === 'returned') {
        var res = Core.submitMission(s, dk, 'vocab', { source: 'quiz', scorePct: scorePct, correct: correct, total: total, bonus: bonus, mode: payload.mode, setId: payload.setId || '' }, now);
        missionSubmitted = !!res.ok;
      } else if (vst === 'pending') {
        var mv = day2.missions && day2.missions.vocab;
        if (mv && mv.detail && bonus > (mv.detail.bonus || 0)) {
          mv.detail.bonus = bonus;
          mv.detail.scorePct = scorePct;
          mv.detail.correct = correct;
          mv.detail.total = total;
          mv.detail.mode = payload.mode;
        }
      }
    }
    touchFn(s, now);
    return {
      scorePct: scorePct,
      correct: correct,
      total: total,
      bonus: bonus,
      passed: passed,
      missionSubmitted: missionSubmitted,
      wrongWords: wrongItems.map(function (w) { return w.word; })
    };
  };

  // ---------- settings mutations ----------
  Core.setRewardCost = function (s, rewardId, cost, now) {
    var rs = s.settings.rewards || [];
    for (var i = 0; i < rs.length; i++) {
      if (rs[i].id === rewardId) {
        rs[i].cost = clampInt(cost, 0, 100000, rs[i].cost || 0);
        touchFn(s, now);
        return { ok: true };
      }
    }
    return { ok: false };
  };
  Core.setRewardDue = function (s, rewardId, due, now) {
    var rs = s.settings.rewards || [];
    for (var i = 0; i < rs.length; i++) {
      if (rs[i].id === rewardId) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(String(due))) rs[i].due = String(due);
        touchFn(s, now);
        return { ok: true };
      }
    }
    return { ok: false };
  };
  Core.setMissionPoint = function (s, id, points, now) {
    if (!s.settings.missionPoints) s.settings.missionPoints = {};
    s.settings.missionPoints[id] = clampInt(points, 0, 1000, s.settings.missionPoints[id] || 0);
    touchFn(s, now);
    return { ok: true };
  };
  Core.setQuizBonus = function (s, perfect, pass, passScore, now) {
    if (!s.settings.quizBonus) s.settings.quizBonus = { perfect: 10, pass: 5, passScore: 70 };
    s.settings.quizBonus.perfect = clampInt(perfect, 0, 1000, 10);
    s.settings.quizBonus.pass = clampInt(pass, 0, 1000, 5);
    s.settings.quizBonus.passScore = clampInt(passScore, 0, 100, 70);
    touchFn(s, now);
    return { ok: true };
  };
  Core.setRecoveryConfig = function (s, points, minutes, now) {
    s.settings.recoveryPoints = clampInt(points, 0, 1000, 5);
    s.settings.recoveryMinutes = clampInt(minutes, 1, 60, 5);
    touchFn(s, now);
    return { ok: true };
  };
  Core.setPin = function (s, pin, now) {
    var p = String(pin || '').trim();
    if (!/^\d{4}$/.test(p)) return { ok: false, reason: 'format' };
    s.settings.parentPin = p;
    touchFn(s, now);
    return { ok: true };
  };
  Core.checkPin = function (s, pin) { return String(pin) === String(s.settings.parentPin); };
  Core.setSyncUrl = function (s, url) {
    // 기기별 설정이라 rev/updatedAt 을 올리지 않는다 (새 기기 연결 시 기존 시트 기록을 덮어쓰지 않도록)
    s.settings.syncUrl = String(url || '').trim();
    return { ok: true };
  };

  // ---------- extra missions ----------
  Core.addExtraMission = function (s, info, now) {
    var title = String((info && info.title) || '').trim();
    if (!title) return { ok: false, reason: 'title' };
    if (!Array.isArray(s.settings.extraMissions)) s.settings.extraMissions = [];
    var item = { id: uid('m'), title: title, emoji: String((info && info.emoji) || '⭐').trim() || '⭐', points: clampInt(info && info.points, 0, 1000, 10), active: true };
    s.settings.extraMissions.push(item);
    touchFn(s, now);
    return { ok: true, mission: item };
  };
  Core.toggleExtraMission = function (s, id, now) {
    var ex = s.settings.extraMissions || [];
    for (var i = 0; i < ex.length; i++) {
      if (ex[i].id === id) {
        ex[i].active = ex[i].active === false;
        touchFn(s, now);
        return { ok: true, active: ex[i].active };
      }
    }
    return { ok: false };
  };
  Core.deleteExtraMission = function (s, id, now) {
    var before = (s.settings.extraMissions || []).length;
    s.settings.extraMissions = (s.settings.extraMissions || []).filter(function (e) { return e.id !== id; });
    if (s.settings.extraMissions.length === before) return { ok: false };
    touchFn(s, now);
    return { ok: true };
  };

  // ---------- ICS alarm file ----------
  Core.makeIcs = function (opts) {
    opts = opts || {};
    var startDate = opts.startDate || Core.dateKey(ts(opts.now));
    var startTime = opts.startTime || '18:00';
    var duration = Number(opts.durationMin) || 20;
    var reminder = Number(opts.reminderMin) || 5;
    var dp = String(startDate).split('-');
    var tp = String(startTime).split(':');
    var start = new Date(Number(dp[0]), Number(dp[1]) - 1, Number(dp[2]), Number(tp[0]), Number(tp[1]), 0, 0);
    function fmtLocal(d) {
      return '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + 'T' + pad2(d.getHours()) + pad2(d.getMinutes()) + '00';
    }
    function fmtUtc(d) {
      return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    }
    function escIcs(str) {
      return String(str == null ? '' : str).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
    }
    var end = new Date(start.getTime() + duration * 60000);
    var stamp = fmtUtc(new Date(ts(opts.now)));
    var title = opts.title || '마이첵 미션 시작!';
    var desc = opts.description || '지금 할 미션 1개를 시작해요!';
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//mycheck//MyCheck//KO',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:' + escIcs(opts.uid || ('mycheck-' + fmtLocal(start) + '@mycheck')),
      'DTSTAMP:' + stamp,
      'DTSTART:' + fmtLocal(start),
      'DTEND:' + fmtLocal(end),
      'SUMMARY:' + escIcs(title),
      'DESCRIPTION:' + escIcs(desc),
      'BEGIN:VALARM',
      'TRIGGER:-PT' + reminder + 'M',
      'ACTION:DISPLAY',
      'DESCRIPTION:' + escIcs(title),
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ];
    return lines.join('\r\n') + '\r\n';
  };

  if (typeof window !== 'undefined') window.AminCore = Core;
  if (typeof globalThis !== 'undefined') globalThis.AminCore = Core;

  // Stop here in a non-DOM environment (QuickJS unit tests import Core only).
  if (typeof document === 'undefined') return;

  // ============================================================
  // 2. DOM app
  // ============================================================
  var S = null;
  var UI = {
    tab: 'today',
    openMission: null,
    focusMinutes: 15,
    phoneType: null,
    phoneDur: null,
    phoneTime: null,
    study: { active: false, setId: null, index: 0, flipped: false },
    quiz: null,
    parentUnlocked: false,
    parentUnlockedAt: 0,
    pinInput: '',
    pinError: false,
    timers: { focus: null, room: null, phone: null, recovery: null },
    syncing: false,
    pendingRender: false,
    lastDayKey: null,
    photoOriginal: null
  };
  var PHOTOS = {};
  var syncMeta = { status: 'local', lastSyncAt: null, lastError: '' };
  var pushTimer = null;
  var confirmResolver = null;
  var audioCtx = null;

  // ---------- small DOM helpers ----------
  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function todayKey() { return Core.dateKey(Date.now()); }
  function isStandalone() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
      if (window.navigator && window.navigator.standalone === true) return true;
      if (document.referrer && document.referrer.indexOf('android-app://') === 0) return true;
    } catch (e) {}
    return false;
  }

  function loadLocalState() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) return Core.normalizeState(JSON.parse(raw));
    } catch (e) {}
    return Core.createInitialState();
  }
  function saveLocal() {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(S)); } catch (e) {}
  }
  function loadPhotos() {
    try {
      var raw = window.localStorage.getItem(PHOTO_KEY);
      if (raw) return JSON.parse(raw) || {};
    } catch (e) {}
    return {};
  }
  function savePhotos(p) {
    try { window.localStorage.setItem(PHOTO_KEY, JSON.stringify(p)); } catch (e) {}
  }
  function prunePhotos() {
    var keys = Object.keys(PHOTOS).sort();
    while (keys.length > 5) {
      var k = keys.shift();
      delete PHOTOS[k];
    }
  }
  function loadMeta() {
    try {
      var raw = window.localStorage.getItem(META_KEY);
      if (raw) return JSON.parse(raw) || {};
    } catch (e) {}
    return {};
  }
  function saveMeta() {
    try { window.localStorage.setItem(META_KEY, JSON.stringify(syncMeta)); } catch (e) {}
  }

  function commit(opts) {
    opts = opts || {};
    saveLocal();
    if (!opts.noRender) render();
    if (!opts.noPush) schedulePush();
  }

  // ---------- date formatting ----------
  function fmtClock(v) {
    var d = new Date(v);
    if (isNaN(d.getTime())) return '';
    var h = d.getHours();
    var m = d.getMinutes();
    var ap = h < 12 ? '오전' : '오후';
    var hh = h % 12;
    if (hh === 0) hh = 12;
    return ap + ' ' + hh + ':' + pad2(m);
  }
  function fmtDateTime(v) {
    var d = new Date(v);
    if (isNaN(d.getTime())) return '';
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + fmtClock(v);
  }
  function dateLabel(dk) {
    var d = Core.parseDateKey(dk);
    var names = ['일', '월', '화', '수', '목', '금', '토'];
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + names[d.getDay()] + ')';
  }
  function fmtTimer(sec) {
    sec = Math.max(0, Math.floor(sec));
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    if (h > 0) return h + ':' + pad2(m) + ':' + pad2(s);
    return pad2(m) + ':' + pad2(s);
  }
  function humanLeft(ms) {
    var mins = Math.max(1, Math.round(ms / 60000));
    if (mins >= 60) {
      var h = Math.floor(mins / 60);
      var m = mins % 60;
      return m ? h + '시간 ' + m + '분' : h + '시간';
    }
    return mins + '분';
  }
  function targetTimeToday(timeStr) {
    var p = String(timeStr || '18:00').split(':');
    var t = new Date();
    t.setHours(Number(p[0]) || 0, Number(p[1]) || 0, 0, 0);
    return t;
  }

  // ---------- sound / vibration / notifications ----------
  function getAudio() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (e) { return null; }
  }
  function playTone(ctx, freq, offset, dur, type, vol) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    o.connect(g);
    g.connect(ctx.destination);
    var t0 = ctx.currentTime + offset;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }
  function playChime(kind) {
    var ctx = getAudio();
    if (ctx) {
      try {
        if (kind === 'correct') {
          playTone(ctx, 880, 0, 0.16, 'sine', 0.2);
          playTone(ctx, 1175, 0.09, 0.22, 'sine', 0.2);
        } else if (kind === 'wrong') {
          playTone(ctx, 330, 0, 0.18, 'triangle', 0.16);
          playTone(ctx, 247, 0.12, 0.24, 'triangle', 0.14);
        } else {
          playTone(ctx, 659, 0, 0.28, 'sine', 0.22);
          playTone(ctx, 880, 0.2, 0.3, 'sine', 0.22);
          playTone(ctx, 1319, 0.42, 0.5, 'sine', 0.2);
        }
      } catch (e) {}
    }
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try { navigator.vibrate(kind === 'correct' ? 40 : (kind === 'wrong' ? [60, 40, 60] : [220, 100, 220])); } catch (e) {}
    }
  }
  function sendNotify(title, body) {
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification(title, { body: body || '', icon: 'icons/icon-192.png' });
      }
    } catch (e) {}
  }
  function requestNotify() {
    if (typeof Notification === 'undefined') {
      toast('이 브라우저는 알림을 지원하지 않아요. 캘린더 알람(.ics)을 써 보세요!');
      return;
    }
    if (Notification.permission === 'granted') { toast('이미 알림이 켜져 있어요 🔔'); return; }
    if (Notification.permission === 'denied') { toast('알림이 막혀 있어요. 브라우저 설정에서 허용으로 바꿔 주세요!'); return; }
    try {
      Notification.requestPermission().then(function (p) {
        if (p === 'granted') {
          toast('알림 허용 완료! 🔔');
          try { new Notification('마이첵 🔔', { body: '알림이 잘 와요! 화이팅!' }); } catch (e) {}
        } else {
          toast('알림이 허용되지 않았어요. 알람 파일(.ics)을 써 보세요!');
        }
      }).catch(function () { toast('알림 권한을 요청하지 못했어요'); });
    } catch (e) { toast('알림 권한을 요청하지 못했어요'); }
  }

  function toast(msg) {
    var root = $('toast-root');
    if (!root) return;
    var el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2600);
  }

  // ---------- modal ----------
  function openModal(html, cls) {
    $('modal-root').innerHTML = '<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal' + (cls ? ' ' + cls : '') + '" role="dialog" aria-modal="true">' + html + '</div></div>';
  }
  function closeModal() { $('modal-root').innerHTML = ''; }
  function resolveConfirm(val) {
    closeModal();
    if (confirmResolver) {
      var r = confirmResolver;
      confirmResolver = null;
      r(val);
    }
  }
  function askConfirm(title, sub, okLabel, okClass) {
    return new Promise(function (resolve) {
      if (confirmResolver) { try { confirmResolver(false); } catch (e) {} }
      confirmResolver = function (val) { resolve(val); };
      openModal(
        '<div class="modal-title">' + esc(title) + '</div>' +
        (sub ? '<div class="modal-sub">' + esc(sub) + '</div>' : '') +
        '<div class="modal-actions"><button class="btn btn-ghost" data-action="confirm-no">취소</button>' +
        '<button class="btn ' + (okClass || 'btn-primary') + '" data-action="confirm-yes">' + esc(okLabel || '확인') + '</button></div>'
      );
    });
  }

  // ---------- timers ----------
  function timerRemaining(t) {
    if (!t) return 0;
    if (t.running && t.endsAt) return Math.max(0, Math.ceil((t.endsAt - Date.now()) / 1000));
    return Math.max(0, t.remaining || 0);
  }
  function startTimer(name, totalSec, label) {
    totalSec = Math.max(1, Math.round(totalSec));
    UI.timers[name] = { totalSec: totalSec, remaining: totalSec, endsAt: Date.now() + totalSec * 1000, running: true, done: false, label: label || '' };
  }
  function toggleTimer(name) {
    var t = UI.timers[name];
    if (!t) return;
    if (t.running) {
      t.remaining = timerRemaining(t);
      t.running = false;
      t.endsAt = null;
    } else if (t.remaining > 0) {
      t.running = true;
      t.endsAt = Date.now() + t.remaining * 1000;
    }
    render();
  }
  function startFocusTimer(min) {
    UI.focusMinutes = min;
    startTimer('focus', min * 60, min + '분');
    render();
  }
  function finishTimer(name) {
    var t = UI.timers[name];
    if (!t) return;
    t.running = false;
    t.endsAt = null;
    t.remaining = 0;
    t.done = true;
    if (name === 'focus') {
      playChime('done');
      sendNotify('집중 완료! ⏱', '수고했어요! 잠깐 쉬어가요 🌿');
      toast('집중 완료! 수고했어요 🎉');
    } else if (name === 'room') {
      playChime('done');
      sendNotify('방정리 타이머 끝! 🧹', '다 정리했으면 완료 버튼을 눌러요!');
      toast('타이머 끝! 정리 다 했으면 완료 제출!');
    } else if (name === 'phone') {
      playChime('done');
      sendNotify('약속 시간이에요! 📵', '폰을 내려놨으면 정직 체크인 해 주세요!');
      toast('약속 시간 완료! 폰 내려놨으면 체크인!');
    } else if (name === 'recovery') {
      playChime('done');
      sendNotify('5분 회복 미션 완료! 💪', '이제 회복 완료를 눌러 +' + (S.settings.recoveryPoints || 5) + 'P 받아요!');
      toast('회복 미션 완료! 회복 완료 버튼을 눌러요!');
    }
    render();
  }
  function updateTimerDom(name, rem, t) {
    var els = document.querySelectorAll('[data-timer="' + name + '"]');
    for (var i = 0; i < els.length; i++) els[i].textContent = fmtTimer(rem);
    var bars = document.querySelectorAll('[data-timer-bar="' + name + '"]');
    var pct = t && t.totalSec ? Math.round(rem / t.totalSec * 100) : 0;
    for (var j = 0; j < bars.length; j++) bars[j].style.width = pct + '%';
  }

  function checkStartAlert() {
    var dk = todayKey();
    var day = Core.peekDay(S, dk);
    if (!day || !day.start || day.start.mode !== 'time' || day.start.fired || !day.start.time) return;
    var target = targetTimeToday(day.start.time);
    if (Date.now() >= target.getTime()) {
      Core.markStartFired(S, dk, Date.now());
      commit();
      playChime('done');
      sendNotify('시작할 시간이에요! ⏰', '지금 할 미션 1개를 시작해 봐요!');
      toast('⏰ 약속한 시작 시간이에요! 지금 시작해요!');
    }
  }

  // ---------- sync helpers ----------
  function getSyncUrl() { return String((S.settings && S.settings.syncUrl) || '').trim(); }
  function syncBadgeHTML() {
    var url = getSyncUrl();
    var cls = 'local', label = '로컬 모드';
    if (url) {
      if (UI.syncing) { cls = 'busy'; label = '동기화 중...'; }
      else if (syncMeta.status === 'error') { cls = 'error'; label = '연결 오류'; }
      else if (syncMeta.status === 'connected') { cls = 'connected'; label = '실시간 시트 연동됨'; }
      else { cls = 'busy'; label = '연결 확인 중'; }
    }
    return '<span class="sync-status ' + cls + '" data-sync-status><span class="dot"></span>' + label + '</span>';
  }
  function syncDetailText() {
    var url = getSyncUrl();
    if (!url) return '지금은 이 기기에만 저장돼요. 시트를 연결하면 아민이 폰 ↔ 부모님 PC가 실시간으로 같아져요!';
    if (UI.syncing) return '시트와 맞추는 중...';
    if (syncMeta.status === 'error') return '오류: ' + (syncMeta.lastError || '연결 실패') + ' — URL과 배포 설정(액세스: 모든 사용자)을 확인해요';
    if (syncMeta.status === 'connected') return '마지막 동기화 ' + fmtClock(syncMeta.lastSyncAt) + ' · 15초마다 자동으로 맞춰요';
    return '연결을 확인해요...';
  }
  function updateSyncIndicators() {
    var els = document.querySelectorAll('[data-sync-status]');
    for (var i = 0; i < els.length; i++) els[i].outerHTML = syncBadgeHTML();
    var det = document.querySelector('[data-sync-detail]');
    if (det) det.textContent = syncDetailText();
  }
  function jsonpGet(url, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var cb = '__aminCb' + Math.floor(Math.random() * 1e9);
      var script = document.createElement('script');
      var done = false;
      var timer = setTimeout(function () { cleanup(); reject(new Error('timeout')); }, timeoutMs || 12000);
      function cleanup() {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { delete window[cb]; } catch (e) { window[cb] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script);
      }
      window[cb] = function (data) { cleanup(); resolve(data); };
      script.onerror = function () { cleanup(); reject(new Error('network')); };
      script.src = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'callback=' + cb;
      document.head.appendChild(script);
    });
  }
  function isEditing() {
    var a = document.activeElement;
    if (!a || !a.tagName) return false;
    var tag = a.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return false;
    if (a.type === 'checkbox' || a.type === 'radio' || a.type === 'button' || a.type === 'submit') return false;
    var mr = $('modal-root');
    if (mr && mr.contains(a)) return true;
    if (a.closest && a.closest('form')) return true;
    return false;
  }
  function schedulePush() {
    if (!getSyncUrl()) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { syncNow({ silent: true }); }, 1500);
  }
  function syncNow(opts) {
    opts = opts || {};
    var url = getSyncUrl();
    if (!url) {
      if (opts.manual) toast('먼저 구글 시트 웹 앱 URL을 붙여넣어 주세요!');
      return Promise.resolve({ ok: false, reason: 'no_url' });
    }
    if (UI.syncing) return Promise.resolve({ ok: false, reason: 'busy' });
    UI.syncing = true;
    updateSyncIndicators();
    var getUrl = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'action=get&t=' + Date.now();
    var fetchGet = fetch(getUrl, { method: 'GET', cache: 'no-store', redirect: 'follow' }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.text();
    }).then(function (txt) { return JSON.parse(txt); });
    return fetchGet.catch(function () { return jsonpGet(getUrl, 12000); }).then(function (remote) {
      if (!remote || remote.ok === false) throw new Error(remote && remote.error ? String(remote.error) : 'bad_response');
      var remoteState = remote.state;
      var remoteUpdated = (remoteState && remoteState.updatedAt) || remote.updatedAt || '';
      var localUntouched = (S.rev || 0) === 0;
      if (remoteState && typeof remoteState === 'object' && (remoteUpdated > S.updatedAt || localUntouched)) {
        var localUrl = S.settings.syncUrl;
        S = Core.normalizeState(remoteState);
        S.settings.syncUrl = localUrl;
        saveLocal();
        updateBadges();
        UI.syncing = false;
        syncMeta.status = 'connected';
        syncMeta.lastSyncAt = new Date().toISOString();
        syncMeta.lastError = '';
        saveMeta();
        if (isEditing()) { UI.pendingRender = true; } else { render(); }
        updateSyncIndicators();
        if (opts.manual) toast('✅ 시트에서 최신 기록을 받아왔어요!');
        return { ok: true, action: 'pulled' };
      }
      var body = JSON.stringify({ action: 'save', updatedAt: S.updatedAt, rev: S.rev, state: S });
      if (body.length > 45000) throw new Error('기록이 너무 커서 시트에 저장할 수 없어요');
      return fetch(url, {
        method: 'POST',
        redirect: 'follow',
        cache: 'no-store',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: body
      }).then(function (res) {
        return res.text();
      }).then(function (txt) {
        var parsed = null;
        try { parsed = JSON.parse(txt); } catch (e) { if (txt && txt.indexOf('"ok":true') >= 0) parsed = { ok: true }; }
        if (!parsed || parsed.ok === false) throw new Error(parsed && parsed.error ? String(parsed.error) : 'save_failed');
        UI.syncing = false;
        syncMeta.status = 'connected';
        syncMeta.lastSyncAt = new Date().toISOString();
        syncMeta.lastError = '';
        saveMeta();
        updateSyncIndicators();
        if (opts.manual) toast(parsed.skipped ? '시트에 이미 최신 기록이 있어요 👍' : '✅ 시트에 저장했어요!');
        return { ok: true, action: parsed.skipped ? 'skipped' : 'pushed' };
      });
    }).catch(function (err) {
      UI.syncing = false;
      syncMeta.status = 'error';
      syncMeta.lastError = String(err && err.message ? err.message : err);
      saveMeta();
      updateSyncIndicators();
      if (opts.manual) toast('동기화 실패: ' + syncMeta.lastError);
      return { ok: false, error: syncMeta.lastError };
    });
  }
  function testConnection() {
    var url = getSyncUrl();
    if (!url) { toast('먼저 웹 앱 URL을 붙여넣어 주세요!'); return; }
    UI.syncing = true;
    updateSyncIndicators();
    var pingUrl = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'action=ping&t=' + Date.now();
    fetch(pingUrl, { cache: 'no-store', redirect: 'follow' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then(function (t) { return JSON.parse(t); }).catch(function () {
      return jsonpGet(pingUrl, 12000);
    }).then(function (res) {
      UI.syncing = false;
      if (!res || res.ok === false) throw new Error('ping_failed');
      toast('연결 성공! 이제 기록을 맞춰요 🔄');
      return syncNow({ manual: true });
    }).catch(function () {
      UI.syncing = false;
      syncMeta.status = 'error';
      syncMeta.lastError = '연결 테스트 실패';
      saveMeta();
      updateSyncIndicators();
      toast('연결 실패 😢 URL과 배포 설정(액세스: 모든 사용자)을 확인해요');
    });
  }

  // ---------- vocab photo helpers ----------
  function handleVocabPhoto(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        try {
          var maxDim = 720;
          var scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          var cw = Math.max(1, Math.round((img.width || 1) * scale));
          var ch = Math.max(1, Math.round((img.height || 1) * scale));
          var canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          var ctx2d = canvas.getContext('2d');
          ctx2d.drawImage(img, 0, 0, cw, ch);
          var dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          var dk = todayKey();
          PHOTOS[dk] = { dataUrl: dataUrl, name: file.name || '단어장.jpg', ts: Date.now() };
          prunePhotos();
          savePhotos(PHOTOS);
          UI.photoOriginal = { file: file, dataUrl: dataUrl };
          UI.tab = 'vocab';
          render();
          openPhotoModal();
        } catch (e) { toast('사진을 불러오지 못했어요'); }
      };
      img.onerror = function () { toast('사진을 불러오지 못했어요'); };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }
  function getPhotoFile() {
    var dk = todayKey();
    var p = PHOTOS[dk];
    if (!p) return Promise.resolve(null);
    if (UI.photoOriginal && UI.photoOriginal.dataUrl === p.dataUrl && UI.photoOriginal.file) return Promise.resolve(UI.photoOriginal.file);
    return fetch(p.dataUrl).then(function (r) { return r.blob(); }).then(function (blob) {
      try { return new File([blob], p.name || '단어장.jpg', { type: blob.type || 'image/jpeg' }); } catch (e) { return null; }
    }).catch(function () { return null; });
  }
  function sharePhoto() {
    var dk = todayKey();
    var p = PHOTOS[dk];
    if (!p) { toast('오늘 찍은 사진이 없어요'); return; }
    getPhotoFile().then(function (file) {
      var nav = navigator;
      if (file && nav.canShare && nav.share && nav.canShare({ files: [file] })) {
        nav.share({ files: [file], title: '오늘 영단어 단어장 📚', text: '오늘 찍은 단어장이에요! 단어 세트로 정리해 줘!' }).catch(function () {});
      } else {
        downloadBlob(dataUrlToBlob(p.dataUrl), '단어장-' + dk.replace(/-/g, '') + '.jpg');
        toast('공유가 안 되는 기기라 사진을 저장했어요 — 저장된 사진을 아빠(도도)에게 보내요!');
      }
    });
  }
  function dataUrlToBlob(dataUrl) {
    var parts = String(dataUrl || '').split(',');
    var mime = (parts[0].match(/:(.*?);/) || [])[1] || 'image/jpeg';
    var bin = atob(parts[1] || '');
    var len = bin.length;
    var arr = new Uint8Array(len);
    for (var i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }
  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) resolve(); else reject(new Error('copy_failed'));
      } catch (e) { reject(e); }
    });
  }

  // ============================================================
  // 3. Render — header / nav / views
  // ============================================================
  // ---------- PWA badge helpers (title + App Badging API) ----------
  function updateAppBadge(remainingCount, parentPendingCount) {
    // remainingCount: 오늘 아직 안 끝낸 미션 수 → 지원 기기(안드로이드/PC 크롬 등) 앱 아이콘 배지에 표시
    // parentPendingCount: 부모님 승인 대기 수(참고용) — 앱 배지는 간단하게 아민이의 남은 미션 수만 쓴다
    void parentPendingCount;
    try {
      if (typeof navigator === 'undefined') return;
      var n = Math.max(0, Math.floor(Number(remainingCount) || 0));
      if (n > 0) {
        if (typeof navigator.setAppBadge === 'function') {
          var p = navigator.setAppBadge(n);
          if (p && typeof p.catch === 'function') p.catch(function () {});
        }
      } else if (typeof navigator.clearAppBadge === 'function') {
        var c = navigator.clearAppBadge();
        if (c && typeof c.catch === 'function') c.catch(function () {});
      }
    } catch (e) {}
  }
  function updateBadges() {
    if (!S) return;
    try {
      var prog = Core.todayProgress(S, todayKey());
      var parentPending = Core.parentPendingCount(S);
      document.title = prog.remaining > 0 ? '(' + prog.remaining + ') 마이첵' : '마이첵';
      updateAppBadge(prog.remaining, parentPending);
    } catch (e) {}
  }

  function render() {
    if (!S) return;
    renderHeader();
    renderView();
    renderNav();
    updateBadges();
  }

  function renderHeader() {
    var sp = $('app-header');
    if (!sp) return;
    var dk = todayKey();
    var streak = Core.computeStreak(S, dk);
    var bal = Core.getBalance(S);
    var d = new Date();
    var dateStr = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + '일월화수목금토'.charAt(d.getDay()) + ')';
    sp.innerHTML = '<div class="hdr">' +
      '<div class="hdr-brand"><div class="logo">🌟</div><div class="brand-text"><div class="brand-title">마이첵</div><div class="brand-date">' + dateStr + '</div></div></div>' +
      '<div class="hdr-pills">' +
      '<span class="pill pill-streak" title="연속 달성">🔥 ' + streak + '일</span>' +
      '<span class="pill pill-points" title="내 포인트">⭐ ' + bal + 'P</span>' +
      '<button class="icon-btn" data-action="install-open" aria-label="홈 화면에 추가">📲</button>' +
      '<button class="icon-btn guide-btn" data-action="open-guide" aria-label="사용법 보기" title="사용법">?</button>' +
      '</div></div>';
  }

  function renderNav() {
    var nav = $('bottom-nav');
    if (!nav) return;
    var prog = Core.todayProgress(S, todayKey());
    var remaining = prog.remaining;
    var parentPending = Core.parentPendingCount(S);
    var needRecovery = !!latestUnrecoveredCaution();
    var tabs = [
      { id: 'today', ico: '🏠', label: '오늘' },
      { id: 'vocab', ico: '📚', label: '영단어' },
      { id: 'rewards', ico: '🎁', label: '보상' },
      { id: 'parent', ico: '🔒', label: '부모님' }
    ];
    var cur = UI.tab;
    var html = '<div class="nav-inner">';
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i];
      var active = cur === t.id;
      var badge = '';
      var aria = t.label;
      if (t.id === 'today') {
        if (remaining > 0) {
          badge = '<span class="nav-badge" data-badge="today" aria-hidden="true">' + remaining + '</span>';
          aria = '오늘 — 남은 할 일 ' + remaining + '개';
        } else if (needRecovery) {
          badge = '<span class="nav-badge is-warn" data-badge="today" aria-hidden="true">!</span>';
          aria = '오늘 — 회복 미션 필요';
        }
      } else if (t.id === 'parent' && parentPending > 0) {
        badge = '<span class="nav-badge" data-badge="parent" aria-hidden="true">' + parentPending + '</span>';
        aria = '부모님 — 승인 대기 ' + parentPending + '건';
      }
      html += '<button class="nav-item ' + (active ? 'active' : '') + '" data-action="switch-tab" data-tab="' + t.id + '" aria-label="' + aria + '"><span class="nav-ico-wrap"><span class="nav-ico">' + t.ico + '</span>' + badge + '</span><span class="nav-lbl">' + t.label + '</span></button>';
    }
    html += '</div>';
    nav.innerHTML = html;
  }

  function renderView() {
    var root = $('view-root');
    if (!root) return;
    var dk = todayKey();
    if (UI.quiz && UI.tab === 'vocab') {
      root.innerHTML = UI.quiz.finished ? viewQuizResult(UI.quiz) : viewQuiz();
      return;
    }
    if (UI.tab === 'vocab') { root.innerHTML = viewVocab(dk); scrollActiveVocabChip(); return; }
    else if (UI.tab === 'rewards') root.innerHTML = viewRewards(dk);
    else if (UI.tab === 'parent') root.innerHTML = viewParent(dk);
    else root.innerHTML = viewToday(dk);
  }

  function scrollActiveVocabChip() {
    setTimeout(function () {
      try {
        var ac = document.querySelector('#view-root .set-card .chips-scroll .chip.active');
        if (ac && ac.parentNode) {
          var p = ac.parentNode;
          var left = ac.offsetLeft - p.clientWidth / 2 + ac.clientWidth / 2;
          p.scrollLeft = Math.max(0, left);
        }
      } catch (e) {}
    }, 30);
  }

  function statusBadge(status) {
    if (status === 'approved') return '<span class="badge badge-green">✅ 완료</span>';
    if (status === 'pending') return '<span class="badge badge-amber">⏳ 승인 대기</span>';
    if (status === 'returned') return '<span class="badge badge-rose">↩️ 다시 도전</span>';
    return '<span class="badge badge-red">● 남음</span>';
  }
  function missionStatus(dk, id) {
    var m = Core.getMissionState(S, dk, id);
    return (m && m.status) || 'todo';
  }
  function shortName(meta) {
    if (meta.id === 'vocab') return '영단어';
    if (meta.id === 'room') return '방정리';
    if (meta.id === 'phone') return '폰 내려놓기';
    return meta.title;
  }
  function heroCtaLabel(id) {
    if (id === 'vocab') return '영단어 공부 시작하기 📖';
    if (id === 'room') return '방정리 시작하기 🧹';
    if (id === 'phone') return '폰 내려놓기 시작하기 📵';
    return '보너스 미션 하기 ⭐';
  }

  // ---------- Today view ----------
  function viewToday(dk) {
    var day = Core.peekDay(S, dk) || {};
    var hero = Core.selectHero(S, dk);
    var html = '<div class="view">';

    if (!isStandalone() && !S.settings.installBannerDismissed) {
      html += '<div class="banner banner-install"><span class="b-ico">📲</span><div class="banner-body"><div class="banner-title">홈 화면에 추가하면 진짜 앱처럼!</div><div class="banner-sub">아이폰·안드로이드 둘 다 2번이면 끝나요</div></div><button class="btn btn-xs btn-ghost" data-action="install-open">방법 보기</button><button class="btn btn-xs btn-ghost" data-action="install-dismiss" aria-label="닫기">✕</button></div>';
    }

    var caution = latestUnrecoveredCaution();
    if (caution) html += cautionBannerHTML(caution);
    var praise = latestRecentPraise();
    if (praise) {
      html += '<div class="banner banner-praise"><span class="b-ico">🌟</span><div class="banner-body"><div class="banner-title">상찬 보너스 +' + praise.points + 'P!</div><div class="banner-sub">' + esc(praise.text || '정말 잘했어요!') + ' · ' + fmtClock(praise.ts) + '</div></div></div>';
    }

    html += heroHTML(hero, dk);
    html += stepsHTML(dk, hero);
    html += startFocusCard(dk, day);
    html += '<div class="section-head"><div class="section-title">📋 오늘의 미션</div><span class="small muted">' + hero.doneCount + '/' + hero.totalCount + ' 완료</span></div>';
    html += '<div style="display:flex;flex-direction:column;gap:10px">';
    var ids = Core.activeMissionIds(S);
    for (var i = 0; i < ids.length; i++) html += missionCardHTML(dk, ids[i], hero.nextId === ids[i]);
    html += '</div>';
    html += weekStripHTML(dk);
    var cards = (S.cards || []).slice(0, 3);
    if (cards.length) {
      html += '<div class="card"><div class="section-title">🃏 최근 카드</div><div class="mt8">' + cards.map(cardRowHTML).join('') + '</div></div>';
    }
    html += '<div class="card"><div class="section-title">⭐ 최근 포인트</div><div class="mt8">' + ledgerHTML(5) + '</div></div>';
    html += '</div>';
    return html;
  }

  function latestUnrecoveredCaution() {
    var arr = S.cards || [];
    for (var i = 0; i < arr.length; i++) {
      var c = arr[i];
      if (c.kind === 'caution' && !c.recoveryDone) {
        if (Date.now() - new Date(c.ts).getTime() < 21 * 86400000) return c;
      }
    }
    return null;
  }
  function latestRecentPraise() {
    var c = S.cards && S.cards[0];
    if (!c || c.kind !== 'praise') return null;
    if (Date.now() - new Date(c.ts).getTime() > 48 * 3600000) return null;
    return c;
  }

  function cautionBannerHTML(card) {
    var rt = (UI.timers.recovery && UI.timers.recovery.cardId === card.id) ? UI.timers.recovery : null;
    var body = '';
    if (rt && rt.done) {
      body = '<button class="btn btn-mint btn-sm btn-block mt6" data-action="recovery-complete" data-card="' + esc(card.id) + '">💪 회복 완료! +' + (card.recoveryPoints || S.settings.recoveryPoints || 5) + 'P 받기</button>';
    } else if (rt && rt.running) {
      var rem = timerRemaining(rt);
      var pct = rt.totalSec ? Math.round(rem / rt.totalSec * 100) : 0;
      body = '<div class="timer-display mt6"><div class="timer-big" data-timer="recovery">' + fmtTimer(rem) + '</div><div class="timer-label">회복하는 중... 잠깐 숨 고르기 🌿</div></div><div class="progress"><div class="progress-bar mint" data-timer-bar="recovery" style="width:' + pct + '%"></div></div>';
    } else if (rt && !rt.running && rt.remaining > 0) {
      body = '<div class="row mt6"><button class="btn btn-mint btn-sm" data-action="recovery-toggle">▶ 계속하기</button><button class="btn btn-ghost btn-sm" data-action="recovery-reset">처음부터</button></div>';
    } else {
      body = '<button class="btn btn-mint btn-sm btn-block mt6" data-action="recovery-start" data-card="' + esc(card.id) + '">🧘 ' + (S.settings.recoveryMinutes || 5) + '분 회복 미션 시작 (+' + (card.recoveryPoints || S.settings.recoveryPoints || 5) + 'P)</button>';
    }
    return '<div class="banner banner-caution" style="flex-direction:column;align-items:stretch;gap:4px"><div class="row"><span class="b-ico">⚠️</span><div class="banner-body"><div class="banner-title">주의 카드' + (card.points ? ' (' + card.points + 'P)' : '') + '</div><div class="banner-sub">' + esc(card.text || '약속을 다시 확인해요!') + ' — 5분 회복 미션으로 바로 되돌릴 수 있어요!</div></div></div>' + body + '</div>';
  }

  function heroProgressHTML(hero, mode) {
    var total = hero.totalCount || 1;
    var approved = hero.doneCount || 0;
    var pending = hero.pendingCount || 0;
    var remaining = Math.max(0, total - approved - pending);
    var donePct = (approved * 100 / total).toFixed(2);
    var waitPct = (pending * 100 / total).toFixed(2);
    var badgeCls = 'hero-remain', badgeTxt;
    if (remaining > 0) {
      badgeTxt = '오늘 남은 할 일 <b>' + remaining + '개</b>';
    } else if (pending > 0) {
      badgeCls = 'hero-remain is-wait';
      badgeTxt = '모두 제출! 승인 대기 <b>' + pending + '개</b>';
    } else {
      badgeCls = 'hero-remain is-done';
      badgeTxt = '오늘 할 일 다 끝남!';
    }
    var progTxt = mode === 'wait' ? (approved + '/' + total + ' 승인') : (approved + '/' + total + ' 완료');
    return '<div class="hero-progress-block">' +
      '<div class="hero-progress-head"><span class="' + badgeCls + '">' + badgeTxt + '</span><span class="hero-progress-txt">' + progTxt + '</span></div>' +
      '<div class="hero-progress-track" role="progressbar" aria-label="오늘 미션 진행" aria-valuemin="0" aria-valuemax="' + total + '" aria-valuenow="' + (approved + pending) + '">' +
      '<div class="hero-progress-fill" style="width:' + donePct + '%"></div>' +
      '<div class="hero-progress-wait" style="width:' + waitPct + '%"></div>' +
      '</div></div>';
  }

  function heroHTML(hero, dk) {
    var total = hero.totalCount || 1;
    var ids = Core.activeMissionIds(S);
    var dots = '';
    for (var i = 0; i < ids.length; i++) {
      var st = Core.getMissionState(S, dk, ids[i]).status || 'todo';
      var cls = st === 'approved' ? 'done' : (ids[i] === hero.nextId ? 'now' : 'todo');
      dots += '<span class="dot ' + cls + '"></span>';
    }
    if (hero.nextId) {
      var meta = Core.getMissionMeta(S, hero.nextId);
      if (meta) {
        var idx = ids.indexOf(hero.nextId) + 1;
        var desc = meta.desc || '보너스 미션';
        if (hero.nextId === 'vocab') {
          var set = Core.getActiveSet(S);
          if (set) desc = set.title + ' · ' + set.words.length + '개 단어 → 바로 암기 테스트!';
        } else if (hero.nextId === 'room') {
          desc = '5~10분이면 끝! 옷 · 쓰레기 · 책상 3가지만';
        } else if (hero.nextId === 'phone') {
          desc = '정한 시간에 폰 내려놓고 정직 체크인!';
        }
        return '<div class="hero"><div class="hero-top"><span class="hero-label">지금 할 미션 1개 · ' + idx + '/' + total + '</span><span class="hero-pts">+' + meta.points + 'P</span></div>' +
          '<div class="hero-main"><div class="hero-emoji">' + meta.emoji + '</div><div><div class="hero-title">' + esc(meta.title) + '</div><div class="hero-desc">' + esc(desc) + '</div></div></div>' +
          heroProgressHTML(hero, 'todo') +
          '<button class="hero-cta" data-action="hero-cta" data-target="' + esc(hero.nextId) + '">' + heroCtaLabel(hero.nextId) + ' →</button>' +
          '<div class="hero-foot"><div class="hero-dots">' + dots + '</div></div></div>';
      }
    }
    if (hero.pendingCount > 0) {
      return '<div class="hero"><div class="hero-top"><span class="hero-label">오늘 미션 제출 완료!</span><span class="hero-pts">⏳ ' + hero.pendingCount + '건</span></div>' +
        '<div class="hero-allgood">부모님 승인을 기다리는 중이에요 🙌</div><div class="hero-sub">승인되면 점수가 쏙 들어와요! 승인되기 전에도 보상함을 구경할 수 있어요.</div>' +
        heroProgressHTML(hero, 'wait') +
        '<button class="hero-cta" data-action="hero-cta" data-target="rewards">보상함 구경하기 🎁</button>' +
        '<div class="hero-foot"><div class="hero-dots">' + dots + '</div></div></div>';
    }
    return '<div class="hero"><div class="hero-top"><span class="hero-label">오늘의 미션</span><span class="hero-pts">' + hero.doneCount + '/' + total + '</span></div>' +
      '<div class="hero-allgood">🎉 오늘 미션 완벽 완료!</div><div class="hero-sub">스스로 해냈어요, 정말 멋져요! 내일 또 만나요 👏</div>' +
      heroProgressHTML(hero, 'done') +
      '<button class="hero-cta" data-action="hero-cta" data-target="rewards">보상함 보러 가기 🎁</button>' +
      '<div class="hero-foot"><div class="hero-dots">' + dots + '</div></div></div>';
  }

  function stepsHTML(dk, hero) {
    var ids = Core.activeMissionIds(S);
    var core = [], extra = [];
    for (var i = 0; i < ids.length; i++) {
      if (ids[i].indexOf('x_') === 0) extra.push(ids[i]); else core.push(ids[i]);
    }
    function chip(id) {
      var meta = Core.getMissionMeta(S, id);
      if (!meta) return '';
      var st = Core.getMissionState(S, dk, id).status || 'todo';
      var stTxt = st === 'approved' ? '완료 ✅' : (st === 'pending' ? '승인 대기' : (st === 'returned' ? '다시 도전' : '남음'));
      return '<button class="step-chip ' + st + (hero.nextId === id ? ' current' : '') + '" data-action="mission-open" data-id="' + esc(id) + '">' +
        '<span class="s-emoji">' + meta.emoji + '</span><span class="s-name">' + esc(shortName(meta)) + '</span><span class="s-state">' + stTxt + '</span></button>';
    }
    var h = '<div class="steps-row">' + core.map(chip).join('') + '</div>';
    if (extra.length) h += '<div class="steps-row extras">' + extra.map(chip).join('') + '</div>';
    return h;
  }

  function startFocusCard(dk, day) {
    var st = day.start || null;
    var selTime = (st && st.mode === 'time') ? st.time : null;
    var isNow = !!(st && st.mode === 'now');
    var presetTimes = START_PRESETS.map(function (p) { return p.time; });
    var chips = START_PRESETS.map(function (p) {
      return '<button class="chip ' + (selTime === p.time ? 'active' : '') + '" data-action="start-time" data-mode="time" data-time="' + p.time + '">' + p.label + '</button>';
    }).join('') + '<button class="chip mint ' + (isNow ? 'active' : '') + '" data-action="start-time" data-mode="now">지금 바로 🚀</button>';
    var customVal = (selTime && presetTimes.indexOf(selTime) === -1) ? selTime : '';
    var hint = '';
    if (isNow) hint = '지금 바로 시작 모드! 지금 할 미션 1개부터 시작해요 💨';
    else if (selTime) {
      var t = targetTimeToday(selTime);
      if (t.getTime() > Date.now()) hint = selTime + ' 시작까지 ' + humanLeft(t.getTime() - Date.now()) + ' 남았어요! 그때 알려줄게요 ⏰';
      else hint = '오늘 ' + selTime + '은 지나갔어요 — 내일 알람으로 잡히거나, “지금 바로”를 눌러요!';
    } else hint = '시작 시간을 골라 두면 그때 소리·알림으로 알려줘요!';

    var ft = UI.timers.focus;
    var rem = ft ? timerRemaining(ft) : (UI.focusMinutes || 15) * 60;
    var total = ft ? ft.totalSec : 0;
    var pct = total ? Math.round(rem / total * 100) : 0;
    var focusLabel = !ft ? '지금은 ' + (UI.focusMinutes || 15) + '분 타이머 준비됨' : (ft.running ? '집중하는 중... 화이팅! 🔥' : (ft.done ? '완료! 수고했어요 🎉' : '잠깐 멈춤 — 계속 눌러요'));
    var focusCtrl = '';
    if (ft && ft.running) {
      focusCtrl = '<div class="grid2"><button class="btn btn-ghost" data-action="focus-toggle">⏸ 잠깐 멈춤</button><button class="btn btn-ghost" data-action="focus-reset">↺ 그만두기</button></div>';
    } else if (ft && ft.remaining > 0 && !ft.done) {
      focusCtrl = '<div class="grid2"><button class="btn btn-primary" data-action="focus-toggle">▶ 계속하기</button><button class="btn btn-ghost" data-action="focus-reset">↺ 그만두기</button></div>';
    } else if (ft && ft.done) {
      focusCtrl = '<button class="btn btn-primary btn-block" data-action="focus-start" data-min="' + (ft.minutes || UI.focusMinutes || 15) + '">🔁 한 번 더 (' + (ft.minutes || UI.focusMinutes || 15) + '분)</button>';
    } else {
      focusCtrl = '<button class="btn btn-primary btn-block" data-action="focus-start" data-min="' + (UI.focusMinutes || 15) + '">▶ ' + (UI.focusMinutes || 15) + '분 집중 시작!</button>';
    }
    var focusChips = [10, 15, 20, 25].map(function (m) {
      return '<button class="chip ' + (UI.focusMinutes === m ? 'active' : '') + '" data-action="focus-preset" data-min="' + m + '">' + m + '분</button>';
    }).join('');

    return '<div class="card">' +
      '<div class="section-head"><div class="section-title">⏰ 언제 시작할까?</div><span class="small muted">오늘 ' + (selTime || (isNow ? '지금 시작' : '아직 안 정함')) + '</span></div>' +
      '<div class="chips-scroll mt8">' + chips + '</div>' +
      '<div class="row mt8"><input class="input" style="max-width:150px;min-height:40px" type="time" data-change="start-time" value="' + esc(customVal) + '" aria-label="직접 시간 정하기"><span class="small muted">직접 정하기</span></div>' +
      '<div class="small" style="font-weight:800;color:var(--coral-d);margin-top:8px">' + esc(hint) + '</div>' +
      '<div class="row-wrap mt8"><button class="btn btn-ghost btn-sm" data-action="ics-download">📅 알람 파일(.ics) 받기</button><button class="btn btn-ghost btn-sm" data-action="notify-permission">🔔 폰 알림 허용</button></div>' +
      '<hr class="hr">' +
      '<div class="section-head"><div class="section-title">⏱ 집중 타이머</div></div>' +
      '<div class="chips-row mt8">' + focusChips + '</div>' +
      '<div class="timer-box mt10"><div class="timer-display"><div class="timer-big" data-timer="focus">' + fmtTimer(rem) + '</div><div class="timer-label">' + focusLabel + '</div></div><div class="progress"><div class="progress-bar" data-timer-bar="focus" style="width:' + pct + '%"></div></div>' + focusCtrl + '</div>' +
      '</div>';
  }

  function missionCardHTML(dk, id, isCurrent) {
    var meta = Core.getMissionMeta(S, id);
    if (!meta) return '';
    var m = Core.getMissionState(S, dk, id);
    var st = m.status || 'todo';
    var isOpen = UI.openMission === id && id !== 'vocab';
    var extra = id.indexOf('x_') === 0;
    var html = '<div class="mission-card card ' + (isOpen ? 'open ' : '') + (isCurrent ? 'current' : '') + '" id="mc-' + esc(id) + '" data-mid="' + esc(id) + '" data-status="' + esc(st) + '">' +
      '<button class="mission-head" data-action="mission-open" data-id="' + esc(id) + '">' +
      '<div class="mission-emoji">' + (meta.emoji || '⭐') + '</div>' +
      '<div class="mission-info"><div class="mission-title">' + esc(meta.title) + '</div><div class="mission-desc">' + esc(extra ? (meta.desc || '보너스 미션') : meta.desc) + '</div></div>' +
      '<div class="mission-right"><span class="mission-pts">+' + meta.points + 'P</span>' + statusBadge(st) + '</div></button>';
    if (isOpen) {
      html += '<div class="mission-body">';
      if (id === 'room') html += roomBodyHTML(dk, m, st);
      else if (id === 'phone') html += phoneBodyHTML(dk, m, st);
      else html += extraBodyHTML(id, m, st);
      html += '</div>';
    }
    html += '</div>';
    return html;
  }

  function roomBodyHTML(dk, m, st) {
    var day = Core.peekDay(S, dk) || {};
    var cl = day.roomChecklist || {};
    var checkedCount = 0;
    var h = '';
    if (st === 'pending') h += '<div class="mission-note">⏳ 부모님 승인을 기다리고 있어요 · ' + esc(missionDetailText(m, 'room')) + '</div>';
    else if (st === 'approved') h += '<div class="mission-note ok">✅ 오늘 방정리 완료! +' + Core.getMissionMeta(S, 'room').points + 'P 받았어요!</div>';
    else if (st === 'returned') h += '<div class="mission-note returned">↩️ 부모님 메모: ' + esc(m.returnReason || '조금만 더 정리하고 다시 제출해요!') + '</div>';
    if (st !== 'pending' && st !== 'approved') {
      var chips = '';
      for (var i = 0; i < ROOM_CHIPS.length; i++) {
        var c = ROOM_CHIPS[i];
        var on = !!cl[c.id];
        if (on) checkedCount++;
        chips += '<button class="check-chip ' + (on ? 'checked' : '') + '" data-action="room-chip" data-chip="' + esc(c.id) + '"><span class="box">' + (on ? '✓' : '') + '</span><span class="lbl">' + c.emoji + ' ' + esc(c.label) + '</span></button>';
      }
      h += '<div class="check-list">' + chips + '</div>';
      var rt = UI.timers.room;
      var rem = timerRemaining(rt);
      var total = rt ? rt.totalSec : 0;
      var pct = total ? Math.round(rem / total * 100) : 0;
      h += '<div class="timer-box"><div class="row-wrap"><button class="btn btn-xs btn-ghost" data-action="room-timer-start" data-min="5">⏱ 5분 타이머</button><button class="btn btn-xs btn-ghost" data-action="room-timer-start" data-min="10">⏱ 10분 타이머</button>';
      if (rt) h += '<button class="btn btn-xs btn-ghost" data-action="room-timer-toggle">' + (rt.running ? '⏸ 멈춤' : '▶ 계속') + '</button><button class="btn btn-xs btn-ghost" data-action="room-timer-reset">↺ 리셋</button>';
      h += '</div>';
      if (rt) {
        h += '<div class="timer-display"><div class="timer-big" data-timer="room">' + fmtTimer(rem) + '</div><div class="timer-label">' + (rt.running ? '정리하는 중! 5~10분이면 끝나요 🧹' : (rt.done ? '시간 끝! 다 정리했으면 제출해요 🎉' : '잠깐 멈춤')) + '</div></div><div class="progress"><div class="progress-bar mint" data-timer-bar="room" style="width:' + pct + '%"></div></div>';
      }
      h += '</div>';
      var all = checkedCount === ROOM_CHIPS.length;
      h += '<button class="btn btn-mint btn-block" data-action="room-submit"' + (all ? '' : ' disabled') + '>' + (all ? '다 했어요! 완료 제출 🧹' : '체크리스트 ' + checkedCount + '/' + ROOM_CHIPS.length + ' — 모두 눌러요') + '</button>';
    }
    return h;
  }

  function phoneBodyHTML(dk, m, st) {
    var day = Core.peekDay(S, dk) || {};
    var pledge = day.phonePledge || {};
    var type = UI.phoneType || pledge.type || 'bedtime';
    var dur = UI.phoneDur || pledge.durationMin || 30;
    var tval = UI.phoneTime || pledge.time || '22:00';
    var h = '';
    if (st === 'pending') h += '<div class="mission-note">⏳ 부모님 승인을 기다리고 있어요 · ' + esc(missionDetailText(m, 'phone')) + '</div>';
    else if (st === 'approved') h += '<div class="mission-note ok">✅ 오늘 폰 제시간 내려놓기 완료! 멋져요!</div>';
    else if (st === 'returned') h += '<div class="mission-note returned">↩️ 부모님 메모: ' + esc(m.returnReason || '다음엔 꼭 지켜 보자!') + '</div>';
    if (st !== 'pending' && st !== 'approved') {
      h += '<div class="row-wrap"><button class="chip ' + (type === 'bedtime' ? 'active' : '') + '" data-action="phone-type" data-type="bedtime">🌙 자기 전 내려놓기</button><button class="chip ' + (type === 'study' ? 'active' : '') + '" data-action="phone-type" data-type="study">📖 공부 시작할 때 내려놓기</button></div>';
      if (type === 'bedtime') {
        h += '<div class="row"><label class="small" style="font-weight:800">몇 시에 내려놓을까요?</label><input class="input" style="max-width:140px;min-height:42px" type="time" data-change="phone-time" value="' + esc(tval) + '"></div>';
      } else {
        h += '<div class="chips-row">' + [30, 45, 60].map(function (d) {
          return '<button class="chip ' + (dur === d ? 'active' : '') + '" data-action="phone-dur" data-min="' + d + '">' + d + '분</button>';
        }).join('') + '</div>';
      }
      var pt = UI.timers.phone;
      if (pt) {
        var rem = timerRemaining(pt);
        var total = pt.totalSec || 1;
        var pct = Math.round(rem / total * 100);
        h += '<div class="timer-box"><div class="timer-display"><div class="timer-big" data-timer="phone">' + fmtTimer(rem) + '</div><div class="timer-label">' + (pt.done ? '약속 시간이 됐어요! 폰 내려놨나요? 📵' : (pt.running ? '폰은 다른 방에 두고 와요! 📵' : '잠깐 멈춤')) + '</div></div><div class="progress"><div class="progress-bar sky" data-timer-bar="phone" style="width:' + pct + '%"></div></div>';
        h += '<div class="grid2"><button class="btn btn-ghost btn-sm" data-action="phone-reset">↺ 다시 정하기</button>' + (pt.done ? '<span></span>' : '<button class="btn btn-ghost btn-sm" data-action="phone-toggle">' + (pt.running ? '⏸ 멈춤' : '▶ 계속') + '</button>') + '</div></div>';
        h += '<button class="btn btn-primary btn-block" data-action="phone-checkin">✅ 정직 체크인 — 폰 내려놨어요!</button>';
      } else {
        h += '<button class="btn btn-primary btn-block" data-action="phone-start">📵 폰 내려놓기 타이머 시작</button>';
        h += '<button class="btn btn-ghost btn-sm btn-block" data-action="phone-checkin">이미 내려놨어요 (정직 체크인)</button>';
      }
      h += '<div class="small muted">정직하게 체크인하면 부모님이 확인하고 승인해 줘요!</div>';
    }
    return h;
  }

  function extraBodyHTML(id, m, st) {
    var h = '';
    if (st === 'pending') h += '<div class="mission-note">⏳ 부모님 승인을 기다리고 있어요</div>';
    else if (st === 'approved') h += '<div class="mission-note ok">✅ 완료! 승인됐어요</div>';
    else if (st === 'returned') h += '<div class="mission-note returned">↩️ ' + esc(m.returnReason || '다시 도전해요!') + '</div>';
    if (st === 'todo' || st === 'returned') {
      h += '<button class="btn btn-mint btn-block" data-action="extra-submit" data-id="' + esc(id) + '">다 했어요! 완료 제출 ⭐</button>';
    }
    return h;
  }

  function weekStripHTML(dk) {
    var today = Core.parseDateKey(dk);
    var dow = (today.getDay() + 6) % 7;
    var monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - dow);
    var names = ['월', '화', '수', '목', '금', '토', '일'];
    var cells = '';
    for (var i = 0; i < 7; i++) {
      var d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      var k = Core.dateKey(d);
      var cls = 'week-dot';
      var mark = '·';
      if (k === dk) cls += ' today';
      if (Core.dayHasApproved(S, k)) { cls += ' done'; mark = '🔥'; }
      cells += '<div class="week-day"><span class="week-lbl ' + (k === dk ? 'today' : '') + '">' + names[i] + '</span><span class="' + cls + '">' + mark + '</span></div>';
    }
    var streak = Core.computeStreak(S, dk);
    return '<div class="card"><div class="section-head"><div class="section-title">🔥 이번 주 기록</div><span class="small muted">연속 ' + streak + '일 달성 중!</span></div><div class="week-strip mt10">' + cells + '</div></div>';
  }

  function cardRowHTML(c) {
    var isPraise = c.kind !== 'caution';
    var title = isPraise ? ('상찬 보너스 +' + c.points + 'P') : ('주의 카드' + (c.points ? ' ' + c.points + 'P' : ''));
    var badge = '';
    if (!isPraise) badge = c.recoveryDone ? ' <span class="badge badge-green">회복 완료 💪</span>' : ' <span class="badge badge-rose">회복 미션 가능</span>';
    return '<div class="list-row"><span style="font-size:20px">' + (isPraise ? '🌟' : '⚠️') + '</span><div class="list-main"><div class="list-title">' + title + badge + '</div><div class="list-sub">' + esc(c.text || '') + (c.text ? ' · ' : '') + fmtDateTime(c.ts) + '</div></div></div>';
  }

  function ledgerHTML(limit) {
    var arr = (S.ledger || []).slice(-limit).reverse();
    if (!arr.length) return '<div class="empty">아직 포인트 내역이 없어요</div>';
    return arr.map(function (e) {
      var plus = Number(e.delta) >= 0;
      return '<div class="ledger-row"><div class="ledger-reason">' + esc(e.reason) + '<div class="ledger-time">' + fmtDateTime(e.ts) + '</div></div><div class="ledger-delta ' + (plus ? 'plus' : 'minus') + '">' + (plus ? '+' : '') + e.delta + 'P</div></div>';
    }).join('');
  }

  function missionDetailText(m, id) {
    if (!m) return '';
    var d = m.detail || {};
    var parts = [];
    if (id === 'vocab' || d.source === 'quiz') {
      if (typeof d.scorePct === 'number') parts.push('퀴즈 ' + d.scorePct + '점 (' + d.correct + '/' + d.total + ')');
      if (d.bonus) parts.push('보너스 +' + d.bonus + 'P');
      if (d.mode) parts.push(d.mode === 'spelling' ? '스펠링' : '객관식');
    } else if (id === 'room') {
      var cl = d.checklist || {};
      var n = 0;
      for (var i = 0; i < ROOM_CHIPS.length; i++) if (cl[ROOM_CHIPS[i].id]) n++;
      parts.push('체크리스트 ' + n + '/' + ROOM_CHIPS.length);
      if (d.timerDone) parts.push('타이머 완료');
    } else if (id === 'phone') {
      if (d.type === 'bedtime') parts.push('자기 전 ' + (d.time || '') + ' 약속');
      else parts.push('공부 시작 ' + (d.durationMin || 30) + '분 지키기');
      if (d.timerDone) parts.push('타이머 완료');
      parts.push('정직 체크인');
    }
    if (m.submittedAt && (m.status === 'pending' || m.status === 'approved' || m.status === 'returned')) parts.push('제출 ' + fmtClock(m.submittedAt));
    if (m.status === 'returned' && m.returnReason) parts.push('돌려보냄: ' + m.returnReason);
    return parts.join(' · ');
  }

  // ---------- Vocab view ----------
  function viewVocab(dk) {
    var set = Core.getActiveSet(S);
    var html = '<div class="view">';
    html += '<div class="card set-card">';
    html += '<div class="section-head"><div class="section-title">📚 영단어 특급 내신템</div>' + statusBadge(missionStatus(dk, 'vocab')) + '</div>';
    html += '<div class="chips-scroll mt6">' + S.vocabSets.map(function (st) {
      return '<button class="chip ' + (st.id === S.activeSetId ? 'active' : '') + '" data-action="vocab-select-set" data-id="' + esc(st.id) + '">' + esc(st.title) + ' · ' + (st.words ? st.words.length : 0) + '</button>';
    }).join('') + '<button class="chip" data-action="vocab-paste">＋ 새 세트</button></div>';
    if (set) {
      html += '<div class="set-meta mt8"><span class="badge badge-coral">' + esc(set.source || '내 단어 세트') + '</span><span class="small muted">' + set.words.length + '개 단어</span></div>';
    }
    html += '<div class="row-wrap mt8">' +
      '<button class="btn btn-primary btn-sm" data-action="vocab-camera">📷 단어장 찍기</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="vocab-paste">✏️ 단어 붙여넣기</button>' +
      (set ? '<button class="btn btn-ghost btn-sm" data-action="vocab-edit-set">⚙️ 세트 수정</button>' : '') +
      '</div>';
    html += '<div class="small muted mt6">단어장을 찍으면 사진으로 남아요. 찍은 사진을 아빠(도도)에게 보내면 단어 세트로 정리해 줄 수 있어요!</div>';
    var photo = PHOTOS[dk];
    if (photo) {
      html += '<div class="photo-preview mt10"><img class="photo-thumb" src="' + photo.dataUrl + '" alt="오늘 찍은 단어장"><div class="list-main"><div class="small" style="font-weight:850">오늘 찍은 단어장</div><div class="small muted">' + fmtClock(photo.ts) + ' 촬영</div><div class="row-wrap mt6"><button class="btn btn-xs btn-ghost" data-action="vocab-share-photo">📤 사진 공유/저장</button><button class="btn btn-xs btn-ghost" data-action="vocab-photo-words">✏️ 사진에서 단어 적기</button></div></div></div>';
    }
    html += '</div>';

    if (!set || !set.words.length) {
      html += '<div class="card empty">단어가 없어요! <b>📷 단어장 찍기</b>나 <b>＋ 새 세트</b>로 단어를 넣어 주세요.</div>';
    } else if (UI.study && UI.study.active && UI.study.setId === S.activeSetId) {
      html += studyHTML(set);
    } else {
      html += '<div class="card card-soft-amber" style="display:flex;flex-direction:column;gap:10px">' +
        '<div class="row"><span style="font-size:30px">🃏</span><div><div style="font-weight:900;font-size:16px">' + esc(set.title) + '</div><div class="small muted">' + set.words.length + '개 단어 · 오늘 이 세트로 공부!</div></div></div>' +
        '<div class="grid2"><button class="btn btn-primary" data-action="vocab-study-start">📖 카드로 공부</button><button class="btn btn-mint" data-action="vocab-quiz-open">⚡ 암기 테스트</button></div>' +
        '<div class="small muted center">공부하고 바로 테스트! <b>' + S.settings.quizBonus.passScore + '점</b> 이상이면 오늘 영단어 미션 완료 🎯</div></div>';
    }

    var ww = Core.getWrongOnlyWords(S);
    html += '<div class="card"><div class="section-head"><div class="section-title">📝 오답 노트</div><span class="badge ' + (ww.length ? 'badge-rose' : 'badge-gray') + '">' + ww.length + '개</span></div>';
    if (ww.length) {
      var countByWord = {};
      (S.wrongWords || []).forEach(function (x) { countByWord[String(x.word).toLowerCase()] = x; });
      html += '<div class="wrong-list mt8">' + ww.slice(0, 12).map(function (w) {
        var full = countByWord[String(w.word).toLowerCase()];
        return '<div class="wrong-item"><span><b>' + esc(w.word) + '</b> — ' + esc(w.meaning) + '</span><span class="given">' + (full && full.wrongCount ? 'x' + full.wrongCount : '헷갈림') + '</span></div>';
      }).join('') + '</div>';
      if (ww.length > 12) html += '<div class="small muted mt6">…외 ' + (ww.length - 12) + '개</div>';
      html += '<button class="btn btn-rose btn-block mt10" data-action="vocab-quiz-wrong">🔁 틀린 단어만 다시 풀기</button>';
    } else {
      html += '<div class="empty">오답 노트가 비어 있어요 ✨</div>';
    }
    html += '</div>';

    var day = Core.peekDay(S, dk);
    var atts = (day && day.quiz && day.quiz.attempts) || [];
    if (atts.length) {
      html += '<div class="card"><div class="section-title">📈 오늘 테스트 기록</div><div class="mt8">' + atts.slice(-5).reverse().map(function (a) {
        var icon = a.scorePct >= 100 ? '🏆' : (a.scorePct >= S.settings.quizBonus.passScore ? '🎉' : '💪');
        return '<div class="ledger-row"><div class="ledger-reason">' + icon + ' ' + (a.mode === 'spelling' ? '스펠링' : '객관식') + (a.wrongOnly ? ' (오답 재도전)' : '') + '<div class="ledger-time">' + fmtClock(a.ts) + (a.bonus ? ' · 보너스 +' + a.bonus + 'P' : '') + '</div></div><div class="ledger-delta ' + (a.scorePct >= S.settings.quizBonus.passScore ? 'plus' : 'minus') + '">' + a.correct + '/' + a.total + ' · ' + a.scorePct + '점</div></div>';
      }).join('') + '</div></div>';
    }
    html += '</div>';
    return html;
  }

  function studyHTML(set) {
    var st = UI.study;
    var total = set.words.length;
    var idx = st.index;
    if (idx >= total) {
      return '<div class="card center" style="display:flex;flex-direction:column;gap:10px;align-items:center">' +
        '<div style="font-size:44px">🎓</div><div style="font-weight:900;font-size:18px">복습 끝! 이제 테스트 고!</div>' +
        '<div class="small muted">방금 본 단어들을 바로 테스트로 확인해 봐요!</div>' +
        '<div class="grid2" style="width:100%"><button class="btn btn-ghost" data-action="vocab-study-start">🔁 처음부터 다시</button><button class="btn btn-mint" data-action="vocab-quiz-open">⚡ 암기 테스트 시작</button></div>' +
        '<button class="btn btn-xs btn-ghost" data-action="vocab-study-exit">카드 접기</button></div>';
    }
    var w = set.words[idx];
    var pct = Math.round(idx / total * 100);
    var flipped = !!st.flipped;
    return '<div class="card" style="display:flex;flex-direction:column;gap:10px">' +
      '<div class="row"><span class="small" style="font-weight:800;color:var(--muted)">카드 ' + (idx + 1) + ' / ' + total + '</span><div class="spacer"></div><button class="btn btn-xs btn-ghost" data-action="vocab-study-exit">✕ 그만보기</button></div>' +
      '<div class="progress"><div class="progress-bar" style="width:' + pct + '%"></div></div>' +
      '<div class="flashcard ' + (flipped ? 'flipped' : '') + '" data-action="vocab-study-flip" role="button" aria-label="카드 뒤집기">' +
      '<div class="fc-inner">' +
      '<div class="fc-face fc-front"><span class="fc-tag">ENGLISH</span><div class="fc-word">' + esc(w.word) + '</div><span class="fc-hint">👆 눌러서 뜻 보기</span></div>' +
      '<div class="fc-face fc-back"><span class="fc-tag">뜻</span><div class="fc-meaning">' + esc(w.meaning) + '</div><span class="fc-hint">👆 눌러서 단어 보기</span></div>' +
      '</div></div>' +
      '<div class="fc-actions"><button class="btn btn-rose" data-action="vocab-study-mark" data-mark="unsure">🤔 헷갈림</button><button class="btn btn-mint" data-action="vocab-study-mark" data-mark="known">😄 알겠음</button></div>' +
      '<div class="row"><button class="btn btn-xs btn-ghost" data-action="vocab-study-prev"' + (idx === 0 ? ' disabled' : '') + '>← 이전</button><div class="spacer"></div><span class="small muted">헷갈림은 오답 노트에 담겨요</span></div>' +
      '</div>';
  }

  // ---------- Quiz view ----------
  function viewQuiz() {
    var q = UI.quiz;
    var item = q.items[q.idx];
    var total = q.items.length;
    var h = '<div class="view">';
    h += '<div class="quiz-top"><button class="btn btn-xs btn-ghost" data-action="quiz-exit">✕ 그만하기</button><div class="spacer"></div><span class="quiz-q">' + (q.wrongOnly ? '오답 재도전 · ' : '') + (q.mode === 'spelling' ? '스펠링 쓰기' : '객관식 4지선다') + '</span><span class="badge badge-coral">' + (q.idx + 1) + ' / ' + total + '</span></div>';
    h += '<div class="progress"><div class="progress-bar mint" style="width:' + Math.round(q.idx / total * 100) + '%"></div></div>';
    h += '<div class="quiz-card">';
    if (q.mode === 'mcq') {
      h += '<div class="quiz-prompt">이 단어의 뜻은?</div><div class="quiz-word">' + esc(item.word) + '</div><div class="quiz-options">';
      for (var i = 0; i < item.choices.length; i++) {
        var cls = 'quiz-opt';
        if (q.feedback) {
          if (i === item.answer) cls += ' correct';
          else if (i === q.selected) cls += ' wrong';
          else cls += ' dim';
        }
        h += '<button class="' + cls + '" data-action="quiz-option" data-idx="' + i + '"' + (q.feedback ? ' disabled' : '') + '><span class="opt-n">' + (i + 1) + '</span><span>' + esc(item.choices[i]) + '</span></button>';
      }
      h += '</div>';
    } else {
      h += '<div class="quiz-prompt">이 뜻의 영어 단어는?</div><div class="quiz-meaning">' + esc(item.meaning) + '</div>';
      h += '<form class="spell-form" data-form="quiz-spelling"><input class="spell-input' + (q.feedback ? (q.feedback.ok ? ' correct' : ' wrong') : '') + '" name="answer" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="영어로 입력" value="' + esc(q.spellValue || '') + '"' + (q.feedback ? ' disabled' : '') + '><button class="btn btn-primary" type="submit"' + (q.feedback ? ' disabled' : '') + '>확인</button></form>';
    }
    if (q.feedback) {
      var answerTxt = item.mode === 'mcq' ? item.choices[item.answer] : item.word;
      h += '<div class="feedback-line ' + (q.feedback.ok ? 'ok' : 'bad') + '">' + (q.feedback.ok ? '⭕ 정답!' : '❌ 정답은 “' + esc(answerTxt) + '”') + '</div>';
      h += '<button class="btn btn-ghost btn-block" data-action="quiz-next">다음 문제 →</button>';
    }
    h += '</div></div>';
    return h;
  }

  function viewQuizResult(q) {
    var r = q.result || { scorePct: 0, correct: 0, total: 0, bonus: 0, passed: false, missionSubmitted: false };
    var wrongItems = [];
    for (var i = 0; i < q.items.length; i++) {
      if (!Core.checkAnswer(q.items[i], q.answers[i])) wrongItems.push({ item: q.items[i], given: q.answers[i] });
    }
    var emoji = r.scorePct === 100 ? '🏆' : (r.passed ? '🎉' : '💪');
    var title = r.scorePct === 100 ? '완벽해요! 만점!' : (r.passed ? '통과! 잘했어요!' : '조금만 더! 다시 도전!');
    var vStatus = missionStatus(todayKey(), 'vocab');
    var bonusLine = '';
    if (r.bonus > 0) {
      if (r.missionSubmitted || vStatus === 'pending') bonusLine = '<span class="badge badge-amber" style="font-size:13px;padding:6px 12px">퀴즈 보너스 +' + r.bonus + 'P · 승인 시 지급</span>';
      else bonusLine = '<span class="badge badge-gray">오늘 영단어 미션은 이미 처리됐어요</span>';
    } else {
      bonusLine = '<span class="badge badge-gray">' + S.settings.quizBonus.passScore + '점 넘으면 +' + S.settings.quizBonus.pass + 'P · 만점이면 +' + S.settings.quizBonus.perfect + 'P 보너스!</span>';
    }
    var statusLine = '';
    if (r.missionSubmitted) statusLine = '<div class="mission-note" style="margin-top:4px">✅ 영단어 미션이 부모님 승인 대기에 올라갔어요!</div>';
    else if (vStatus === 'approved') statusLine = '<div class="mission-note ok" style="margin-top:4px">오늘 영단어 미션 완료! 👍</div>';
    else if (!r.passed) statusLine = '<div class="mission-note" style="margin-top:4px">' + S.settings.quizBonus.passScore + '점 이상이면 영단어 미션이 완료돼요. 틀린 단어만 다시 풀어 봐요!</div>';
    var wrongHtml = '';
    if (wrongItems.length) {
      wrongHtml = '<div class="wrong-list">' + wrongItems.map(function (w) {
        var my = w.item.mode === 'mcq' ? (w.item.choices[w.given] || '—') : (w.given || '—');
        return '<div class="wrong-item"><span><b>' + esc(w.item.word) + '</b> — ' + esc(w.item.meaning) + '</span><span class="given">내 답: ' + esc(my) + '</span></div>';
      }).join('') + '</div>';
    }
    var h = '<div class="view"><div class="card result-card">' +
      '<div class="result-emoji">' + emoji + '</div>' +
      '<div class="result-score">' + r.scorePct + '<span style="font-size:20px">점</span></div>' +
      '<div class="result-sub">' + title + ' · ' + r.correct + ' / ' + r.total + ' 맞음</div>' +
      bonusLine + statusLine + wrongHtml +
      '<div style="display:flex;flex-direction:column;gap:8px;width:100%;margin-top:6px">' +
      (wrongItems.length ? '<button class="btn btn-rose btn-block" data-action="quiz-retry-wrong">🔁 틀린 단어만 다시 풀기 (' + wrongItems.length + '개)</button>' : '') +
      '<div class="grid2"><button class="btn btn-ghost" data-action="quiz-retry-same">같은 방식 다시 풀기</button><button class="btn btn-primary" data-action="quiz-home">오늘로 돌아가기 🏠</button></div>' +
      '</div></div></div>';
    return h;
  }

  function startQuiz(opts) {
    opts = opts || {};
    var set = Core.getActiveSet(S);
    var words, pool;
    if (opts.wrongOnly) {
      words = Core.getWrongOnlyWords(S);
      if (!words.length) { toast('오답 노트가 비어 있어요!'); return; }
      pool = (set && set.words) ? set.words.slice() : [];
      S.vocabSets.forEach(function (st) { pool = pool.concat(st.words || []); });
    } else {
      if (!set || !set.words || !set.words.length) { toast('단어를 먼저 추가해 주세요!'); return; }
      words = set.words.slice();
      pool = words.slice();
      if (pool.length < 4) S.vocabSets.forEach(function (st) { pool = pool.concat(st.words || []); });
    }
    var count = Math.min(opts.count || 10, words.length);
    var items = Core.generateQuiz(words, { count: count, mode: opts.mode, pool: pool });
    if (!items.length) { toast('문제를 만들지 못했어요'); return; }
    UI.quiz = { mode: opts.mode, wrongOnly: !!opts.wrongOnly, setId: S.activeSetId, items: items, idx: 0, answers: [], selected: null, feedback: null, spellValue: '', finished: false, result: null, token: 1 };
    closeModal();
    UI.tab = 'vocab';
    render();
  }

  function answerMcq(idx) {
    var q = UI.quiz;
    if (!q || q.feedback || q.finished) return;
    var item = q.items[q.idx];
    if (idx < 0 || idx >= item.choices.length) return;
    q.selected = idx;
    q.answers[q.idx] = idx;
    var ok = Core.checkAnswer(item, idx);
    q.feedback = { ok: ok };
    playChime(ok ? 'correct' : 'wrong');
    render();
    scheduleAutoNext(q);
  }

  function submitSpelling(val) {
    var q = UI.quiz;
    if (!q || q.feedback || q.finished) return;
    var v = String(val || '').trim();
    if (!v) { toast('영어 단어를 입력해 주세요!'); return; }
    var item = q.items[q.idx];
    q.spellValue = v;
    q.answers[q.idx] = v;
    var ok = Core.checkAnswer(item, v);
    q.feedback = { ok: ok };
    playChime(ok ? 'correct' : 'wrong');
    render();
    scheduleAutoNext(q);
  }

  function scheduleAutoNext(q) {
    var token = q.token;
    var idx = q.idx;
    setTimeout(function () {
      if (UI.quiz !== q || !q.feedback || q.idx !== idx || q.token !== token || q.finished) return;
      nextQuestion();
    }, 1250);
  }

  function nextQuestion() {
    var q = UI.quiz;
    if (!q || q.finished) return;
    if (q.idx >= q.items.length - 1) { finishQuiz(); return; }
    q.idx++;
    q.selected = null;
    q.feedback = null;
    q.spellValue = '';
    q.token = (q.token || 0) + 1;
    render();
  }

  function finishQuiz() {
    var q = UI.quiz;
    if (!q) return;
    q.finished = true;
    var dk = todayKey();
    var res = Core.recordQuizResult(S, { dateKey: dk, setId: q.setId, mode: q.mode, items: q.items, answers: q.answers, now: Date.now(), wrongOnly: q.wrongOnly });
    q.result = res;
    playChime(res.passed ? 'correct' : 'wrong');
    commit();
    if (res.missionSubmitted) toast('영단어 미션 제출 완료! 부모님 승인을 기다려요 ⏳');
    else if (res.passed) toast('퀴즈 통과! ' + res.scorePct + '점 🎉');
    else toast('아쉬워요! ' + res.scorePct + '점 — 틀린 단어만 다시 풀어 봐요!');
  }

  function openQuizModeModal(wrongOnly) {
    var set = Core.getActiveSet(S);
    var ww = Core.getWrongOnlyWords(S);
    var n = wrongOnly ? ww.length : (set ? set.words.length : 0);
    if (!n) { toast(wrongOnly ? '오답 노트가 비어 있어요!' : '단어를 먼저 추가해 주세요!'); return; }
    var count = Math.min(10, n);
    openModal('<div class="modal-title">⚡ 암기 테스트</div>' +
      '<div class="modal-sub">' + (wrongOnly ? '틀린 단어 ' + n + '개 중 ' + count + '문제!' : '단어 ' + n + '개 중 ' + count + '문제! 어떤 방식으로 풀까요?') + '</div>' +
      '<button class="btn btn-primary btn-block" data-action="quiz-begin" data-mode="mcq" data-wrong="' + (wrongOnly ? '1' : '0') + '" data-count="' + count + '">🔤 객관식 4지선다 (뜻 고르기)</button>' +
      '<button class="btn btn-mint btn-block" data-action="quiz-begin" data-mode="spelling" data-wrong="' + (wrongOnly ? '1' : '0') + '" data-count="' + count + '">⌨️ 스펠링 쓰기 (영어로 직접 입력)</button>' +
      '<button class="btn btn-ghost btn-block" data-action="modal-close">취소</button>');
  }

  // ---------- Rewards view ----------
  function viewRewards(dk) {
    var bal = Core.getBalance(S);
    var hold = Core.pendingHold(S);
    var avail = Core.availablePoints(S);
    var html = '<div class="view">';
    html += '<div class="balance-card"><div class="small" style="font-weight:800;color:#A0690A">내 포인트</div><div class="balance-num">⭐ ' + bal + '<span> P</span></div><div class="small" style="font-weight:700;color:#8C5800">지금 쓸 수 있는 포인트 ' + avail + 'P' + (hold > 0 ? ' · 승인 대기 중 ' + hold + 'P' : '') + '</div></div>';

    var rewards = S.settings.rewards || [];
    for (var i = 0; i < rewards.length; i++) {
      var r = rewards[i];
      var pendingReq = null, approvedReq = null;
      (S.requests || []).forEach(function (q) {
        if (q.rewardId === r.id && q.status === 'pending') pendingReq = q;
      });
      if (r.kind === 'christmas') {
        (S.requests || []).forEach(function (q) { if (q.rewardId === r.id && q.status === 'approved' && !approvedReq) approvedReq = q; });
      }
      var cost = Number(r.cost) || 0;
      var pct = cost > 0 ? Math.min(100, Math.floor(avail / cost * 100)) : 100;
      var remain = Math.max(0, cost - avail);
      var due = r.due || CHRISTMAS_DUE;
      var dday = Core.christmasDday(due);
      var ddayTxt = dday > 0 ? 'D-' + dday : (dday === 0 ? 'D-DAY!' : 'D+' + Math.abs(dday));
      html += '<div class="card reward-card ' + (r.kind === 'christmas' ? 'reward-xmas' : '') + '">';
      html += '<div class="reward-top"><div class="reward-icon">' + (r.icon || '🎁') + '</div><div class="list-main"><div class="reward-title">' + esc(r.title) + (r.kind === 'christmas' ? ' <span class="dday-badge">' + ddayTxt + '</span>' : '') + '</div><div class="reward-desc">' + esc(r.desc || '') + '</div></div><div class="reward-cost">' + cost + 'P</div></div>';
      if (r.kind === 'christmas') {
        html += '<div class="progress"><div class="progress-bar mint" style="width:' + pct + '%"></div></div>';
        html += '<div class="small" style="font-weight:800;color:#147A70">' + (avail >= cost ? '🎄 목표 달성! 지금 교환 신청할 수 있어요!' : (cost - avail) + 'P만 더 모으면 돼요! (' + avail + ' / ' + cost + 'P)') + '</div>';
      }
      if (pendingReq) {
        html += '<div class="mission-note">⏳ 교환 신청함 — 부모님 승인을 기다려요 (' + pendingReq.cost + 'P)</div>';
      } else if (r.kind === 'christmas' && approvedReq) {
        html += '<div class="mission-note ok">🎄 크리스마스 선물 교환 완료! 메리 크리스마스!</div>';
      } else if (r.kind === 'wish') {
        html += '<button class="btn btn-primary btn-block" data-action="reward-request" data-id="' + esc(r.id) + '"' + (avail < cost ? ' disabled' : '') + '>✍️ ' + (avail < cost ? remain + 'P 더 모으면 돼요!' : '소원 적고 신청하기 (' + cost + 'P)') + '</button>';
      } else {
        html += '<button class="btn ' + (r.kind === 'christmas' ? 'btn-rose' : 'btn-amber') + ' btn-block" data-action="reward-request" data-id="' + esc(r.id) + '"' + (avail < cost ? ' disabled' : '') + '>' + (avail < cost ? remain + 'P 더 모으면 돼요!' : (r.kind === 'free' ? '⏰ 지금 교환 신청하기 (' + cost + 'P)' : '🎁 교환 신청하기 (' + cost + 'P)')) + '</button>';
      }
      html += '</div>';
    }

    var tickets = S.tickets || [];
    if (tickets.length) {
      html += '<div class="card"><div class="section-title">🎟️ 내 이용권</div><div class="mt8">';
      tickets.slice().reverse().forEach(function (t) {
        html += '<div class="ticket-card ' + (t.used ? 'used' : '') + ' mt8"><span style="font-size:22px">' + (t.icon || '⏰') + '</span><div class="list-main"><div class="list-title">' + esc(t.title) + '</div><div class="list-sub">' + (t.used ? '사용 완료 · ' + fmtDateTime(t.usedAt) : '받은 날 ' + fmtDateTime(t.ts)) + '</div></div>' + (t.used ? '<span class="badge badge-gray">사용함</span>' : '<button class="btn btn-sm btn-amber" data-action="ticket-use" data-id="' + esc(t.id) + '">사용하기</button>') + '</div>';
      });
      html += '</div></div>';
    }

    var reqs = (S.requests || []).slice(-8).reverse();
    html += '<div class="card"><div class="section-title">📨 신청 내역</div>';
    if (!reqs.length) html += '<div class="empty">아직 신청한 게 없어요</div>';
    else {
      html += '<div class="mt8">';
      var reqBadge = { pending: '<span class="badge badge-amber">승인 대기</span>', approved: '<span class="badge badge-green">승인됨</span>', returned: '<span class="badge badge-rose">돌려보냄</span>' };
      reqs.forEach(function (q) {
        html += '<div class="list-row"><span style="font-size:20px">' + (q.icon || '🎁') + '</span><div class="list-main"><div class="list-title">' + esc(q.title) + ' <span class="small muted">' + q.cost + 'P</span></div><div class="list-sub">' + (q.note ? '“' + esc(q.note) + '” · ' : '') + fmtDateTime(q.ts) + (q.status === 'returned' && q.returnReason ? ' · ' + esc(q.returnReason) : '') + '</div></div>' + (reqBadge[q.status] || '') + '</div>';
      });
      html += '</div>';
    }
    html += '</div></div>';
    return html;
  }

  // ---------- Parent view ----------
  function viewParent(dk) {
    if (UI.parentUnlocked && UI.parentUnlockedAt && Date.now() - UI.parentUnlockedAt > 15 * 60000) {
      UI.parentUnlocked = false;
    }
    if (!UI.parentUnlocked) return pinScreenHTML();
    var html = '<div class="view">';
    html += parentTodayCard(dk);
    html += parentInboxCard(dk);
    html += parentCardsCard();
    html += parentSettingsCard();
    html += parentVocabCard();
    html += parentExtraCard();
    html += parentSyncCard();
    html += parentBackupCard();
    html += '<div class="card"><div class="section-title">⭐ 최근 포인트 내역</div><div class="mt8">' + ledgerHTML(30) + '</div></div>';
    html += '</div>';
    return html;
  }

  function pinScreenHTML() {
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'clear'];
    var keyHtml = keys.map(function (k) {
      if (k === 'del') return '<button class="key fn" data-action="pin-key" data-key="del">⌫</button>';
      if (k === 'clear') return '<button class="key fn" data-action="pin-key" data-key="clear">지우기</button>';
      return '<button class="key" data-action="pin-key" data-key="' + k + '">' + k + '</button>';
    }).join('');
    var dots = '';
    for (var i = 0; i < 4; i++) dots += '<span class="' + (i < UI.pinInput.length ? 'on' : '') + '"></span>';
    return '<div class="view"><div class="card">' +
      '<div class="section-title" style="justify-content:center">🔒 부모님 관리</div>' +
      '<div class="pin-wrap"><div class="small muted">부모님 PIN 4자리를 입력해 주세요</div>' +
      '<div class="pin-dots" id="pin-dots">' + dots + '</div>' +
      '<div class="pin-msg">' + (UI.pinError ? 'PIN이 달라요! 다시 입력해 주세요' : '') + '</div>' +
      '<div class="keypad">' + keyHtml + '</div>' +
      '<div class="small muted center">처음 PIN은 앱을 받을 때 안내받은 4자리예요<br>PIN은 부모님 관리 → 설정에서 바꿀 수 있어요</div>' +
      '</div></div></div>';
  }

  function parentTodayCard(dk) {
    var hero = Core.selectHero(S, dk);
    var day = Core.peekDay(S, dk) || {};
    var quiz = day.quiz || { attempts: [], bestScore: 0, lastScore: null };
    var streak = Core.computeStreak(S, dk);
    var bal = Core.getBalance(S);
    var avail = Core.availablePoints(S);
    var hold = Core.pendingHold(S);
    var h = '<div class="card"><div class="section-head"><div class="section-title">📊 오늘 현황 <span class="small muted">' + dateLabel(dk) + '</span></div><button class="btn btn-xs btn-ghost" data-action="parent-lock">🔒 잠그기</button></div>';
    h += '<div class="stat-grid mt8">' +
      '<div class="stat-box"><div class="stat-num">' + hero.doneCount + '/' + hero.totalCount + '</div><div class="stat-lbl">미션 완료</div></div>' +
      '<div class="stat-box"><div class="stat-num">' + (quiz.lastScore == null ? '–' : quiz.lastScore + '점') + '</div><div class="stat-lbl">오늘 퀴즈 (최고 ' + (quiz.bestScore || 0) + '점)</div></div>' +
      '<div class="stat-box"><div class="stat-num">🔥 ' + streak + '</div><div class="stat-lbl">연속 달성</div></div></div>';
    h += '<div class="list-row mt10"><span style="font-size:20px">⭐</span><div class="list-main"><div class="list-title">잔액 ' + bal + 'P</div><div class="list-sub">지금 쓸 수 있는 포인트 ' + avail + 'P' + (hold ? ' · 승인 대기 ' + hold + 'P' : '') + '</div></div></div>';
    h += '<div class="mt10">';
    var ids = Core.activeMissionIds(S);
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      var meta = Core.getMissionMeta(S, id);
      if (!meta) continue;
      var m = Core.getMissionState(S, dk, id);
      var detail = missionDetailText(m, id);
      h += '<div class="list-row"><span style="font-size:20px">' + meta.emoji + '</span><div class="list-main"><div class="list-title">' + esc(meta.title) + ' <span class="small muted">+' + meta.points + 'P</span></div><div class="list-sub">' + esc(detail || '아직 안 함') + '</div></div>' + statusBadge(m.status || 'todo') + '</div>';
    }
    h += '</div></div>';
    return h;
  }

  function parentInboxCard(dk) {
    var pm = Core.listPendingMissions(S);
    var pr = (S.requests || []).filter(function (r) { return r.status === 'pending'; });
    var n = pm.length + pr.length;
    var h = '<div class="card"><div class="section-head"><div class="section-title">📥 승인 대기</div><span class="badge ' + (n ? 'badge-amber' : 'badge-gray') + '">' + n + '건</span></div>';
    if (!n) return h + '<div class="empty">승인할 항목이 없어요 ✨</div></div>';
    h += '<div class="mt8">';
    pm.forEach(function (it) {
      var pts = (it.meta.points || 0) + ((it.id === 'vocab' && it.m.detail && it.m.detail.bonus) ? it.m.detail.bonus : 0);
      h += '<div class="inbox-item"><div class="row"><span style="font-size:24px">' + it.meta.emoji + '</span><div class="list-main"><div class="inbox-title">' + esc(it.meta.title) + ' <span class="badge badge-amber">+' + pts + 'P</span></div><div class="inbox-sub">' + esc(missionDetailText(it.m, it.id)) + (it.dk !== dk ? ' · ' + esc(it.dk) : '') + '</div></div></div>' +
        '<div class="inbox-actions"><button class="btn btn-rose btn-sm" data-action="return-mission" data-dk="' + esc(it.dk) + '" data-id="' + esc(it.id) + '">↩️ 돌려보내기</button><button class="btn btn-mint btn-sm" data-action="approve-mission" data-dk="' + esc(it.dk) + '" data-id="' + esc(it.id) + '">✅ 승인 · 점수 지급</button></div></div>';
    });
    pr.forEach(function (r) {
      h += '<div class="inbox-item"><div class="row"><span style="font-size:24px">' + (r.icon || '🎁') + '</span><div class="list-main"><div class="inbox-title">' + esc(r.title) + ' <span class="badge badge-coral">-' + r.cost + 'P</span></div><div class="inbox-sub">' + (r.note ? '“' + esc(r.note) + '” · ' : '') + fmtDateTime(r.ts) + ' 신청</div></div></div>' +
        '<div class="inbox-actions"><button class="btn btn-rose btn-sm" data-action="return-request" data-id="' + esc(r.id) + '">↩️ 돌려보내기</button><button class="btn btn-mint btn-sm" data-action="approve-request" data-id="' + esc(r.id) + '">✅ 승인 · ' + r.cost + 'P 차감</button></div></div>';
    });
    h += '</div></div>';
    return h;
  }

  function parentCardsCard() {
    var recent = (S.cards || []).slice(0, 5);
    var h = '<div class="card"><div class="section-title">🃏 카드 발급</div>' +
      '<div class="small muted mt6">상찬 보너스(+P)나 주의 카드(-P)를 보내요. 주의 카드는 ' + (S.settings.recoveryMinutes || 5) + '분 회복 미션(+' + (S.settings.recoveryPoints || 5) + 'P)으로 바로 회복돼요!</div>' +
      '<div class="grid2 mt8"><button class="btn btn-mint" data-action="card-praise">🌟 상찬 보너스</button><button class="btn btn-rose" data-action="card-caution">⚠️ 주의 카드</button></div>';
    if (recent.length) h += '<div class="mt10">' + recent.map(cardRowHTML).join('') + '</div>';
    h += '</div>';
    return h;
  }

  function parentSettingsCard() {
    var s = S.settings;
    var rw = {};
    (s.rewards || []).forEach(function (r) { rw[r.id] = r; });
    var h = '<form class="card" data-form="settings" style="display:flex;flex-direction:column;gap:10px">' +
      '<div class="section-title">⚙️ 보상 · 점수 설정</div>';
    (s.rewards || []).forEach(function (r) {
      h += '<div class="money-row"><label>' + (r.icon || '🎁') + ' ' + esc(r.title) + ' 목표</label><input class="input input-num" name="reward_' + esc(r.id) + '" type="number" min="0" step="10" value="' + (r.cost || 0) + '"><span class="small muted">P</span></div>';
    });
    h += '<div class="money-row"><label>🎄 크리스마스 날짜</label><input class="input" style="width:150px;min-height:42px" name="christmasDue" type="date" value="' + esc((rw.christmas && rw.christmas.due) || CHRISTMAS_DUE) + '"></div>';
    h += '<hr class="hr"><div class="small" style="font-weight:850">미션별 점수</div>';
    h += '<div class="money-row"><label>📚 영단어 완료</label><input class="input input-num" name="pt_vocab" type="number" min="0" value="' + (s.missionPoints.vocab || 0) + '"><span class="small muted">P</span></div>';
    h += '<div class="money-row"><label>🧹 방정리 완료</label><input class="input input-num" name="pt_room" type="number" min="0" value="' + (s.missionPoints.room || 0) + '"><span class="small muted">P</span></div>';
    h += '<div class="money-row"><label>📵 폰 내려놓기 완료</label><input class="input input-num" name="pt_phone" type="number" min="0" value="' + (s.missionPoints.phone || 0) + '"><span class="small muted">P</span></div>';
    h += '<div class="small" style="font-weight:850">퀴즈 보너스</div>';
    h += '<div class="money-row"><label>🏆 만점 보너스</label><input class="input input-num" name="qb_perfect" type="number" min="0" value="' + s.quizBonus.perfect + '"><span class="small muted">P</span></div>';
    h += '<div class="money-row"><label>🎉 통과 보너스</label><input class="input input-num" name="qb_pass" type="number" min="0" value="' + s.quizBonus.pass + '"><span class="small muted">P</span></div>';
    h += '<div class="money-row"><label>🎯 통과 기준 점수</label><input class="input input-num" name="qb_passScore" type="number" min="0" max="100" value="' + s.quizBonus.passScore + '"><span class="small muted">%</span></div>';
    h += '<div class="small" style="font-weight:850">회복 미션</div>';
    h += '<div class="grid2"><div class="money-row"><label>회복 포인트</label><input class="input input-num" name="rec_points" type="number" min="0" value="' + (s.recoveryPoints || 5) + '"></div><div class="money-row"><label>시간(분)</label><input class="input input-num" name="rec_minutes" type="number" min="1" value="' + (s.recoveryMinutes || 5) + '"></div></div>';
    h += '<hr class="hr"><div class="small" style="font-weight:850">🔒 부모님 PIN 바꾸기</div>';
    h += '<div class="money-row"><label>새 PIN (숫자 4자리)</label><input class="input" style="width:130px;min-height:42px" name="newPin" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="비워 두면 그대로"></div>';
    h += '<button class="btn btn-primary btn-block" type="submit">저장하기 ✅</button></form>';
    return h;
  }

  function parentVocabCard() {
    var h = '<div class="card"><div class="section-head"><div class="section-title">📚 영단어 세트</div><button class="btn btn-xs btn-ghost" data-action="vocab-paste">＋ 새 세트</button></div><div class="mt8">';
    S.vocabSets.forEach(function (st) {
      var active = st.id === S.activeSetId;
      h += '<div class="list-row"><span style="font-size:20px">' + (active ? '📖' : '📕') + '</span><div class="list-main"><div class="list-title">' + esc(st.title) + (active ? ' <span class="badge badge-coral">사용 중</span>' : '') + '</div><div class="list-sub">' + (st.words ? st.words.length : 0) + '개 · ' + esc(st.source || '직접 추가') + '</div></div>' +
        '<div class="row"><button class="btn btn-xs btn-ghost" data-action="vocab-edit-set" data-id="' + esc(st.id) + '">수정</button>' + (active ? '' : '<button class="btn btn-xs btn-ghost" data-action="vocab-set-activate" data-id="' + esc(st.id) + '">쓰기</button>') + '<button class="btn btn-xs btn-ghost" style="color:#C93A63" data-action="vocab-delete-set" data-id="' + esc(st.id) + '">삭제</button></div></div>';
    });
    h += '</div></div>';
    return h;
  }

  function parentExtraCard() {
    var ex = S.settings.extraMissions || [];
    var h = '<div class="card"><div class="section-head"><div class="section-title">➕ 추가 미션</div><button class="btn btn-xs btn-ghost" data-action="extra-add">＋ 추가</button></div><div class="mt8">';
    if (!ex.length) h += '<div class="empty">추가 미션이 없어요. “책 20쪽 읽기” 같은 보너스 미션을 더해 보세요!</div>';
    ex.forEach(function (e) {
      var on = e.active !== false;
      h += '<div class="list-row"><span style="font-size:20px">' + (e.emoji || '⭐') + '</span><div class="list-main"><div class="list-title">' + esc(e.title) + ' <span class="small muted">+' + (e.points || 0) + 'P</span></div><div class="list-sub">' + (on ? '사용 중' : '꺼 둠') + '</div></div>' +
        '<div class="row"><button class="btn btn-xs ' + (on ? 'btn-mint' : 'btn-ghost') + '" data-action="extra-toggle" data-id="' + esc(e.id) + '">' + (on ? '켜짐' : '꺼짐') + '</button><button class="btn btn-xs btn-ghost" style="color:#C93A63" data-action="extra-del" data-id="' + esc(e.id) + '">삭제</button></div></div>';
    });
    h += '</div></div>';
    return h;
  }

  function parentSyncCard() {
    var url = String(S.settings.syncUrl || '');
    var h = '<div class="card"><div class="section-head"><div class="section-title">🔗 구글 시트 실시간 동기화</div>' + syncBadgeHTML() + '</div>' +
      '<div class="field mt8"><label>Apps Script 웹 앱 URL</label><input class="input" id="sync-url-input" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://script.google.com/macros/s/.../exec" value="' + esc(url) + '"></div>' +
      '<div class="row-wrap mt8"><button class="btn btn-primary btn-sm" data-action="sync-save-test">🔌 연결 테스트</button><button class="btn btn-ghost btn-sm" data-action="sync-now">🔄 지금 동기화</button><button class="btn btn-ghost btn-sm" data-action="sync-save">💾 URL 저장</button></div>' +
      '<div class="small muted mt8" data-sync-detail>' + esc(syncDetailText()) + '</div>' +
      '<details class="help mt8"><summary>📖 3분 설정 방법 보기 (처음 한 번만!)</summary><ol>' +
      '<li>구글 시트 새로 만들기 (sheets.new)</li>' +
      '<li>메뉴 <b>확장 프로그램 → Apps Script</b></li>' +
      '<li>편집기의 기본 코드를 지우고 <b>Code.gs</b> 전체를 붙여넣고 저장(💾)</li>' +
      '<li><b>배포 → 새 배포</b> → 톱니(⚙️) → <b>웹 앱</b> → 실행 계정: <b>나</b> → 액세스: <b>모든 사용자</b> → 배포 → 권한 허용</li>' +
      '<li>나온 <b>웹 앱 URL</b>을 복사해서 위 칸에 붙여넣고 <b>연결 테스트</b>!</li>' +
      '</ol><div class="small muted" style="margin-top:4px">자세한 안내: google-sheets-setup/SETUP_3MIN.md · 연결되면 15초마다 자동으로 아민이 폰 ↔ 부모님 PC가 맞춰져요. URL은 가족만 아세요!</div></details></div>';
    return h;
  }

  function parentBackupCard() {
    return '<div class="card"><div class="section-title">💾 백업 · 초기화</div>' +
      '<div class="small muted mt6">기록은 이 기기에 저장되고(시트 연결 시 실시간 동기화), 아래로 JSON 백업도 만들 수 있어요.</div>' +
      '<div class="row-wrap mt8"><button class="btn btn-ghost btn-sm" data-action="backup-copy">📋 기록 복사</button><button class="btn btn-ghost btn-sm" data-action="backup-export">⬇️ JSON 내보내기</button><button class="btn btn-ghost btn-sm" data-action="backup-import">📥 기록 불러오기</button><button class="btn btn-ghost btn-sm" style="color:#C93A63" data-action="reset-all">🗑️ 전체 초기화</button></div></div>';
  }

  // ---------- modals ----------
  function openGuideModal() {
    openModal(
      '<div class="guide-top">' +
        '<div class="guide-head">' +
          '<div class="guide-head-text"><div class="guide-title">📖 마이첵 사용법</div><div class="guide-sub">아이용 · 엄마·아빠용 · 앱 설치까지 한 장에!</div></div>' +
          '<button class="guide-x" data-action="close-guide" aria-label="닫기">✕</button>' +
        '</div>' +
        '<div class="guide-jumps">' +
          '<button class="guide-jump" data-action="guide-jump" data-target="guide-kid">👧 아이용</button>' +
          '<button class="guide-jump" data-action="guide-jump" data-target="guide-parent">👩 엄마·아빠용</button>' +
          '<button class="guide-jump" data-action="guide-jump" data-target="guide-install">📲 앱 설치</button>' +
        '</div>' +
      '</div>' +
      '<div class="guide-body">' +
        '<section class="guide-sec guide-sec-kid" id="guide-kid">' +
          '<div class="guide-sec-head"><span class="guide-sec-emoji">👧</span><div><div class="guide-sec-title">아이용 (아민이)</div><div class="guide-sec-sub">오늘 미션 3개 → 포인트 모아 보상 교환!</div></div></div>' +
          '<div class="guide-step">' +
            '<div class="guide-step-head"><span class="guide-num">1</span><div class="guide-step-title">오늘 화면 — 빨간 숫자 <span class="g-badge">3</span>부터!</div></div>' +
            '<ul class="guide-list">' +
              '<li>빨간 숫자는 <b>오늘 남은 할 일</b> 개수예요. <b>오늘 남은 할 일 3개</b>를 보며 미션을 <b>1개씩</b> 해요!</li>' +
              '<li>언제 시작할지 고르면 그때 소리·알림으로 알려줘요. <b>알람 파일(.ics)</b>로 폰 캘린더에 저장도 돼요!</li>' +
              '<li>미션을 다 내면 <b>빨간 숫자가 사라져요</b>. 부모님 승인을 기다려요 ⏳</li>' +
            '</ul>' +
            '<figure class="guide-fig"><img src="guide/kid-today.jpg" alt="아이용 오늘 화면 — 빨간 숫자 3, 오늘 남은 할 일 3개, 미션 3개 남음"></figure>' +
          '</div>' +
          '<div class="guide-step">' +
            '<div class="guide-step-head"><span class="guide-num">2</span><div class="guide-step-title">영단어 공부 → 암기 테스트</div></div>' +
            '<ul class="guide-list">' +
              '<li>단어 세트를 고르고 <b>📖 카드로 공부</b> → 카드를 눌러 뜻을 뒤집어요.</li>' +
              '<li><b>📷 단어장 찍기</b>로 종이 단어장을 사진으로 남기고, <b>⚡ 암기 테스트</b>로 바로 확인!</li>' +
              '<li>암기 테스트 <b>70점 통과하면 자동 제출</b>, <b>100점 만점이면 보너스 +10P</b>!</li>' +
            '</ul>' +
            '<figure class="guide-fig"><img src="guide/kid-vocab.jpg" alt="아이용 영단어 화면 — 단어 세트, 단어장 찍기, 카드로 공부, 암기 테스트"></figure>' +
          '</div>' +
          '<div class="guide-step">' +
            '<div class="guide-step-head"><span class="guide-num">3</span><div class="guide-step-title">방정리 3개 체크 &amp; 폰 제시간 내려놓기</div></div>' +
            '<ul class="guide-list">' +
              '<li><b>🧹 방정리</b>: 침대 위 옷 · 바닥 쓰레기 · 책상 위 <b>3개만 체크</b>하고 완료 제출!</li>' +
              '<li><b>📵 폰 내려놓기</b>: 정한 시간(예: 30분)만큼 타이머를 켜고, 끝나면 <b>정직 체크인</b>!</li>' +
            '</ul>' +
          '</div>' +
          '<div class="guide-step">' +
            '<div class="guide-step-head"><span class="guide-num">4</span><div class="guide-step-title">보상 교환 &amp; 회복 미션</div></div>' +
            '<ul class="guide-list">' +
              '<li>모은 포인트로 <b>크리스마스 선물 · 원하는 것 직접 쓰기 · 자유시간 1시간</b> 교환 신청!</li>' +
              '<li>부모님 승인이 끝나면 포인트가 차감되고 <b>이용권</b>이 생겨요 🎟️</li>' +
              '<li><b>주의 카드</b>를 받았다면 <b>5분 회복 미션</b>으로 <b>+5P</b> 바로 복구!</li>' +
            '</ul>' +
            '<figure class="guide-fig"><img src="guide/kid-rewards.jpg" alt="아이용 보상 화면 — 내 포인트, 크리스마스 선물 D-5, 원하는 것 직접 쓰기, 자유시간 1시간"></figure>' +
          '</div>' +
        '</section>' +
        '<section class="guide-sec guide-sec-parent" id="guide-parent">' +
          '<div class="guide-sec-head"><span class="guide-sec-emoji">👩</span><div><div class="guide-sec-title">엄마·아빠용</div><div class="guide-sec-sub">승인하고 상찬 보너스 · 주의 카드 보내기</div></div></div>' +
          '<div class="guide-step">' +
            '<div class="guide-step-head"><span class="guide-num">1</span><div class="guide-step-title">부모님 탭 → PIN → 승인 / 돌려보내기</div></div>' +
            '<ul class="guide-list">' +
              '<li>오른쪽 끝 <b>부모님</b> 탭 → <b>4자리 PIN</b> 입력 (초기 PIN은 <b>0330</b>, 아이에게 주기 전에 설정에서 꼭 바꿔 주세요!)</li>' +
              '<li>빨간 숫자 = 승인 대기 건수. 확인하고 <b>승인</b> 또는 <b>돌려보내기</b>!</li>' +
            '</ul>' +
            '<figure class="guide-fig"><img src="guide/parent-inbox.jpg" alt="부모님 화면 — 오늘 현황, 승인 대기 2건, 승인 · 돌려보내기 버튼"></figure>' +
          '</div>' +
          '<div class="guide-step">' +
            '<div class="guide-step-head"><span class="guide-num">2</span><div class="guide-step-title">상찬 보너스 · 주의 카드 &amp; 설정</div></div>' +
            '<ul class="guide-list">' +
              '<li><b>상찬 보너스(+10P)</b> / <b>주의 카드(-5P)</b> 주기 — 포인트는 직접 바꿀 수 있어요.</li>' +
              '<li><b>보상 목표 · 미션 점수 · 단어 세트 · PIN</b>은 설정에서 관리!</li>' +
              '<li><b>구글 시트 동기화</b>를 연결하면 아이 폰 ↔ 부모님 PC가 실시간으로 같아져요.</li>' +
            '</ul>' +
            '<figure class="guide-fig"><img src="guide/parent-cards.jpg" alt="부모님 화면 — 상찬 보너스와 주의 카드 버튼, 보상·점수 설정"></figure>' +
          '</div>' +
        '</section>' +
        '<section class="guide-sec guide-sec-install" id="guide-install">' +
          '<div class="guide-sec-head"><span class="guide-sec-emoji">📲</span><div><div class="guide-sec-title">홈 화면에 추가하기</div><div class="guide-sec-sub">진짜 앱처럼 홈 화면 아이콘으로 열기</div></div></div>' +
          '<div class="guide-install-row"><span class="guide-install-ico">🍎</span><div><div class="guide-install-title">아이폰 (Safari)</div><div class="guide-install-desc">화면 아래 <b>공유(□↑)</b> → <b>홈 화면에 추가</b> → <b>추가</b></div></div></div>' +
          '<div class="guide-install-row"><span class="guide-install-ico">🤖</span><div><div class="guide-install-title">안드로이드 (Chrome)</div><div class="guide-install-desc">오른쪽 위 <b>⋮</b> → <b>홈 화면에 추가</b> → <b>설치</b></div></div></div>' +
          '<div class="guide-install-row"><span class="guide-install-ico">💻</span><div><div class="guide-install-title">PC (Chrome · Edge)</div><div class="guide-install-desc">주소창 오른쪽 <b>설치 아이콘</b>을 누르면 앱처럼 설치돼요</div></div></div>' +
          '<div class="guide-note">🔒 링크는 하나 <b>vovo0330.github.io/mycheck</b> — <b>부모님</b> 탭만 4자리 PIN으로 잠겨 있어요. <b>사용료 · 피클 토큰 0원!</b></div>' +
        '</section>' +
      '</div>' +
      '<div class="guide-foot"><button class="btn btn-primary btn-block" data-action="close-guide">닫기</button></div>',
      'modal-guide'
    );
  }

  function openInstallModal() {
    openModal('<div class="modal-title">📲 홈 화면에 앱처럼 추가하기</div>' +
      '<div class="card card-soft-coral" style="box-shadow:none"><div style="font-weight:900;font-size:15px">🍎 아이폰 (Safari)</div><ol style="margin:6px 0 0;padding-left:20px;font-size:14px;font-weight:700;display:flex;flex-direction:column;gap:4px"><li>Safari에서 이 페이지를 열어요</li><li>화면 아래 <b>공유 버튼(□↑)</b>을 눌러요</li><li><b>홈 화면에 추가</b>를 누르고 <b>추가</b>!</li><li>홈 화면의 <b>마이첵</b> 아이콘으로 열면 진짜 앱처럼 돼요!</li></ol></div>' +
      '<div class="card card-soft-mint" style="box-shadow:none"><div style="font-weight:900;font-size:15px">🤖 안드로이드 (Chrome)</div><ol style="margin:6px 0 0;padding-left:20px;font-size:14px;font-weight:700;display:flex;flex-direction:column;gap:4px"><li>Chrome에서 이 페이지를 열어요</li><li>오른쪽 위 <b>⋮ 메뉴</b>를 눌러요</li><li><b>홈 화면에 추가</b> → <b>설치</b>!</li><li>앱 서랍에 생긴 <b>마이첵</b>으로 열면 끝!</li></ol></div>' +
      '<div class="card card-soft-amber" style="box-shadow:none"><div style="font-weight:900;font-size:15px">💻 PC (Chrome · Edge)</div><div class="small" style="font-weight:700;margin-top:4px">주소창 오른쪽 <b>설치 아이콘(⊕ 또는 컴퓨터 모양)</b>을 누르면 앱처럼 설치돼요!</div></div>' +
      '<div class="small muted">💡 홈 화면 앱으로 열면 알림 권한도 받을 수 있어요. (아이폰은 iOS 16.4 이상)</div>' +
      '<div class="modal-actions"><button class="btn btn-primary" data-action="modal-close">알겠어요!</button></div>');
  }

  function openWordModal(opts) {
    opts = opts || {};
    var title = opts.title || '';
    var text = opts.text || '';
    var modalTitle = opts.mode === 'edit' ? '✏️ 단어 세트 수정' : '✏️ 단어 추가';
    var idForModal = opts.id || '';
    if (opts.mode === 'edit') {
      var set = Core.getSet(S, opts.id || S.activeSetId);
      if (!set) { toast('세트를 찾지 못했어요'); return; }
      title = set.title;
      idForModal = set.id;
      text = set.words.map(function (w) { return w.word + ' - ' + w.meaning; }).join('\n');
      modalTitle = '✏️ 단어 세트 수정';
    }
    var buttons = opts.mode === 'edit'
      ? '<button class="btn btn-ghost" type="button" data-action="modal-close">취소</button><button class="btn btn-primary" type="submit">수정 저장</button>'
      : '<button class="btn btn-ghost" type="button" data-action="modal-close">취소</button><button class="btn btn-mint" type="submit" name="target" value="add">현재 세트에 추가</button><button class="btn btn-primary" type="submit" name="target" value="new">새 세트로 만들기</button>';
    openModal('<div class="modal-title">' + modalTitle + '</div>' +
      '<div class="modal-sub">한 줄에 하나씩 「단어 - 뜻」로 적어요. 예) <b>apple - 사과</b></div>' +
      '<form data-form="word-modal" data-mode="' + (opts.mode === 'edit' ? 'edit' : 'new') + '" data-id="' + esc(idForModal) + '" style="display:flex;flex-direction:column;gap:10px">' +
      '<div class="field"><label>세트 제목</label><input class="input" name="title" value="' + esc(title) + '" placeholder="예) 중1 실전 영단어 3"></div>' +
      '<div class="field"><label>단어 목록</label><textarea class="textarea" name="words" placeholder="apple - 사과&#10;happy - 행복한">' + esc(text) + '</textarea></div>' +
      '<div class="modal-actions">' + buttons + '</div></form>');
  }

  function openPhotoModal() {
    var dk = todayKey();
    var p = PHOTOS[dk];
    if (!p) return;
    var d = new Date();
    var defTitle = '찍은 단어 · ' + (d.getMonth() + 1) + '/' + d.getDate();
    openModal('<div class="modal-title">📷 단어장 찍었어요!</div>' +
      '<img src="' + p.dataUrl + '" alt="찍은 단어장" style="width:100%;max-height:240px;object-fit:contain;border-radius:16px;background:#F7F1E7;border:1.5px solid var(--line)">' +
      '<div class="small muted">사진 속 단어를 아래에 적어 세트로 만들거나, 사진을 아빠(도도)에게 보내면 단어를 정리해 줄 수 있어요!</div>' +
      '<form data-form="photo-words" style="display:flex;flex-direction:column;gap:10px">' +
      '<div class="field"><label>세트 제목</label><input class="input" name="title" value="' + esc(defTitle) + '"></div>' +
      '<div class="field"><label>사진 속 단어 (단어 - 뜻)</label><textarea class="textarea" style="min-height:90px" name="words" placeholder="example - 예시&#10;apple - 사과"></textarea></div>' +
      '<div class="row-wrap"><button class="btn btn-ghost btn-sm" type="button" data-action="vocab-share-photo">📤 사진 공유/저장</button><button class="btn btn-ghost btn-sm" type="button" data-action="vocab-photo-words">✏️ 단어 세트에 직접 추가</button></div>' +
      '<div class="modal-actions"><button class="btn btn-ghost" type="button" data-action="modal-close">닫기</button><button class="btn btn-primary" type="submit">새 세트로 저장 ✅</button></div></form>');
  }

  function openWishModal(reward) {
    var avail = Core.availablePoints(S);
    openModal('<div class="modal-title">' + (reward.icon || '🎫') + ' ' + esc(reward.title) + '</div>' +
      '<div class="modal-sub">갖고 싶은 걸 자유롭게 적어요! 신청하면 부모님 승인 후 ' + reward.cost + 'P가 차감돼요.</div>' +
      '<form data-form="wish" data-id="' + esc(reward.id) + '" style="display:flex;flex-direction:column;gap:10px">' +
      '<textarea class="textarea" name="note" placeholder="예) 주말에 친구들이랑 영화관 가기! 🍿" maxlength="300"></textarea>' +
      '<div class="small muted">지금 쓸 수 있는 포인트: ' + avail + 'P</div>' +
      '<div class="modal-actions"><button class="btn btn-ghost" type="button" data-action="modal-close">취소</button><button class="btn btn-primary" type="submit">신청하기 (' + reward.cost + 'P)</button></div></form>');
  }

  function openCardModal(kind) {
    var isPraise = kind !== 'caution';
    openModal('<div class="modal-title">' + (isPraise ? '🌟 상찬 보너스' : '⚠️ 주의 카드') + '</div>' +
      '<form data-form="card" data-kind="' + kind + '" style="display:flex;flex-direction:column;gap:10px">' +
      '<div class="field"><label>' + (isPraise ? '칭찬 한마디' : '주의 사유') + '</label><input class="input" name="text" value="' + (isPraise ? '정말 잘했어요! 👏' : '') + '" placeholder="' + (isPraise ? '예) 스스로 먼저 시작했어!' : '예) 약속한 시간에 폰을 내려놓지 않았어') + '"></div>' +
      '<div class="field"><label>포인트</label><input class="input" name="points" type="number" min="0" value="' + (isPraise ? 10 : 5) + '"></div>' +
      (isPraise ? '' : '<div class="small muted">주의 카드를 받으면 아민이는 ' + (S.settings.recoveryMinutes || 5) + '분 회복 미션(+' + (S.settings.recoveryPoints || 5) + 'P)으로 바로 회복할 수 있어요.</div>') +
      '<div class="modal-actions"><button class="btn btn-ghost" type="button" data-action="modal-close">취소</button><button class="btn ' + (isPraise ? 'btn-mint' : 'btn-rose') + '" type="submit">' + (isPraise ? '보너스 보내기' : '주의 카드 주기') + '</button></div></form>');
  }

  function openExtraModal() {
    openModal('<div class="modal-title">➕ 추가 미션 만들기</div>' +
      '<form data-form="extra-modal" style="display:flex;flex-direction:column;gap:10px">' +
      '<div class="grid2"><div class="field"><label>이모지</label><input class="input" name="emoji" value="⭐" maxlength="4"></div><div class="field"><label>포인트</label><input class="input" name="points" type="number" min="0" value="10"></div></div>' +
      '<div class="field"><label>미션 이름</label><input class="input" name="title" placeholder="예) 책 20쪽 읽기"></div>' +
      '<div class="modal-actions"><button class="btn btn-ghost" type="button" data-action="modal-close">취소</button><button class="btn btn-primary" type="submit">추가하기</button></div></form>');
  }

  function openReturnModal(kind, dk, id) {
    openModal('<div class="modal-title">↩️ 돌려보내기</div><div class="modal-sub">아민이한테 보여줄 짧은 메모 (선택)</div>' +
      '<form data-form="return-modal" data-kind="' + esc(kind) + '" data-dk="' + esc(dk || '') + '" data-id="' + esc(id) + '" style="display:flex;flex-direction:column;gap:10px">' +
      '<input class="input" name="reason" placeholder="예) 단어를 조금 더 보고 다시 해 보자!">' +
      '<div class="modal-actions"><button class="btn btn-ghost" type="button" data-action="modal-close">취소</button><button class="btn btn-rose" type="submit">돌려보내기</button></div></form>');
  }

  function openImportModal() {
    openModal('<div class="modal-title">📥 기록 불러오기</div><div class="modal-sub">전에 복사해 둔 JSON을 붙여넣거나 파일을 골라요. 지금 기록은 덮어써져요!</div>' +
      '<form data-form="import" style="display:flex;flex-direction:column;gap:10px">' +
      '<textarea class="textarea" name="json" placeholder=\'{"version":1,...}\'></textarea>' +
      '<button class="btn btn-ghost" type="button" data-action="import-pick-file">📁 파일 고르기</button>' +
      '<div class="modal-actions"><button class="btn btn-ghost" type="button" data-action="modal-close">취소</button><button class="btn btn-primary" type="submit">불러오기</button></div></form>');
  }

  function openBackupTextModal() {
    openModal('<div class="modal-title">📋 기록 복사</div><div class="modal-sub">아래 글을 길게 눌러 전체 복사해 보관해요.</div>' +
      '<textarea class="textarea" style="min-height:160px" readonly>' + esc(JSON.stringify(S)) + '</textarea>' +
      '<div class="modal-actions"><button class="btn btn-primary" data-action="modal-close">닫기</button></div>');
  }

  // ============================================================
  // 4. Actions & events
  // ============================================================
  function scrollToMission(id) {
    setTimeout(function () {
      var mc = $('mc-' + id);
      if (mc && mc.scrollIntoView) mc.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }

  function downloadIcs() {
    var dk = todayKey();
    var day = Core.peekDay(S, dk);
    var time = (day && day.start && day.start.mode === 'time' && day.start.time) ? day.start.time : '18:00';
    var startDate = dk;
    var t = targetTimeToday(time);
    if (t.getTime() <= Date.now()) {
      startDate = Core.dateKey(t.getTime() + 86400000);
    }
    var hero = Core.selectHero(S, dk);
    var desc = '지금 할 미션 1개를 시작해요!';
    if (hero.nextId) {
      var meta = Core.getMissionMeta(S, hero.nextId);
      if (meta) desc = '오늘의 미션: ' + meta.title;
    }
    var ics = Core.makeIcs({ title: '마이첵 미션 시작! 📚', description: desc, startDate: startDate, startTime: time, durationMin: 15, reminderMin: 5, now: Date.now() });
    downloadBlob(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), 'mycheck-alarm-' + startDate + '.ics');
    toast('알람 파일을 받았어요! 파일을 눌러 캘린더에 추가하면 그때 알람이 울려요 📅');
  }

  function handlePinKey(key) {
    UI.pinError = false;
    if (key === 'del') { UI.pinInput = UI.pinInput.slice(0, -1); render(); return; }
    if (key === 'clear') { UI.pinInput = ''; render(); return; }
    if (UI.pinInput.length >= 4) return;
    UI.pinInput += key;
    if (UI.pinInput.length === 4) {
      if (Core.checkPin(S, UI.pinInput)) {
        UI.parentUnlocked = true;
        UI.parentUnlockedAt = Date.now();
        UI.pinInput = '';
        UI.pinError = false;
        render();
      } else {
        UI.pinInput = '';
        UI.pinError = true;
        render();
      }
    } else {
      render();
    }
  }

  function handleAction(action, el, ds, ev) {
    var dk = todayKey();
    switch (action) {
      case 'modal-backdrop':
        if (ev && ev.target === el) { if (confirmResolver) resolveConfirm(false); else closeModal(); }
        break;
      case 'modal-close':
        if (confirmResolver) resolveConfirm(false); else closeModal();
        break;
      case 'confirm-yes': resolveConfirm(true); break;
      case 'confirm-no': resolveConfirm(false); break;

      case 'switch-tab':
        UI.tab = ds.tab || 'today';
        UI.openMission = null;
        if (ev && ev.preventDefault) ev.preventDefault();
        render();
        try { window.scrollTo(0, 0); } catch (e) {}
        break;

      case 'install-open': openInstallModal(); break;
      case 'install-dismiss':
        S.settings.installBannerDismissed = true;
        Core.touch(S, Date.now());
        commit();
        break;

      case 'open-guide': openGuideModal(); break;
      case 'close-guide': closeModal(); break;
      case 'guide-jump': {
        var gModal = document.querySelector('#modal-root .modal-guide');
        var gSec = ds.target ? document.getElementById(ds.target) : null;
        if (gModal && gSec) {
          var gScroll = gModal.querySelector('.guide-body') || gModal;
          var gY = gSec.getBoundingClientRect().top - gScroll.getBoundingClientRect().top + gScroll.scrollTop - 10;
          try { gScroll.scrollTo({ top: Math.max(0, gY), behavior: 'smooth' }); }
          catch (e) { gScroll.scrollTop = Math.max(0, gY); }
          var gPills = gModal.querySelectorAll('.guide-jump');
          for (var gp = 0; gp < gPills.length; gp++) gPills[gp].classList.toggle('active', gPills[gp] === el);
        }
        break;
      }

      case 'hero-cta': {
        var target = ds.target;
        if (target === 'rewards') { UI.tab = 'rewards'; render(); break; }
        if (target === 'vocab') { UI.tab = 'vocab'; render(); break; }
        UI.tab = 'today';
        UI.openMission = target;
        render();
        scrollToMission(target);
        break;
      }
      case 'mission-open': {
        var mid = ds.id;
        if (mid === 'vocab') { UI.tab = 'vocab'; UI.openMission = null; render(); break; }
        UI.tab = 'today';
        UI.openMission = (UI.openMission === mid) ? null : mid;
        render();
        if (UI.openMission) scrollToMission(mid);
        break;
      }

      case 'start-time': {
        if (ds.mode === 'now') {
          Core.setStartTime(S, dk, 'now', null, Date.now());
          commit();
          toast('지금 바로 시작 모드! 바로 시작해요 🚀');
        } else {
          Core.setStartTime(S, dk, 'time', ds.time, Date.now());
          commit();
          toast(ds.time + ' 시작으로 정했어요 ⏰');
        }
        break;
      }
      case 'focus-preset': {
        var fm = Number(ds.min) || 15;
        UI.focusMinutes = fm;
        if (!UI.timers.focus || !UI.timers.focus.running) UI.timers.focus = null;
        render();
        break;
      }
      case 'focus-start': startFocusTimer(Number(ds.min) || 15); break;
      case 'focus-toggle': toggleTimer('focus'); break;
      case 'focus-reset': UI.timers.focus = null; render(); break;
      case 'ics-download': downloadIcs(); break;
      case 'notify-permission': requestNotify(); break;

      case 'room-chip': {
        var day = Core.ensureDay(S, dk);
        day.roomChecklist[ds.chip] = !day.roomChecklist[ds.chip];
        Core.touch(S, Date.now());
        commit();
        break;
      }
      case 'room-timer-start': startTimer('room', (Number(ds.min) || 5) * 60, ds.min + '분'); render(); break;
      case 'room-timer-toggle': toggleTimer('room'); break;
      case 'room-timer-reset': UI.timers.room = null; render(); break;
      case 'room-submit': {
        var d = Core.ensureDay(S, dk);
        var cl = d.roomChecklist || {};
        var all = true;
        for (var i = 0; i < ROOM_CHIPS.length; i++) if (!cl[ROOM_CHIPS[i].id]) all = false;
        if (!all) { toast('체크리스트를 모두 눌러 주세요!'); break; }
        var res = Core.submitMission(S, dk, 'room', { checklist: clone(cl), timerDone: !!(UI.timers.room && UI.timers.room.done) }, Date.now());
        if (res.ok) {
          playChime('correct');
          commit();
          toast('방정리 완료 제출! 부모님 승인을 기다려요 ⏳');
        } else {
          toast('이미 처리된 미션이에요');
        }
        break;
      }

      case 'phone-type': UI.phoneType = ds.type; render(); break;
      case 'phone-dur': UI.phoneDur = Number(ds.min) || 30; render(); break;
      case 'phone-start': {
        var nowMs = Date.now();
        var pday = Core.ensureDay(S, dk);
        var type = UI.phoneType || (pday.phonePledge && pday.phonePledge.type) || 'bedtime';
        var dur = UI.phoneDur || (pday.phonePledge && pday.phonePledge.durationMin) || 30;
        var tval = UI.phoneTime || (pday.phonePledge && pday.phonePledge.time) || '22:00';
        var target;
        if (type === 'bedtime') {
          target = targetTimeToday(tval).getTime();
          if (target <= nowMs + 5000) {
            target = nowMs + 30 * 60000;
            toast('약속 시간이 지나서 지금부터 30분 타이머로 시작할게!');
          }
        } else {
          target = nowMs + dur * 60000;
        }
        var totalSec = Math.max(1, Math.round((target - nowMs) / 1000));
        pday.phonePledge = { type: type, time: type === 'bedtime' ? tval : null, durationMin: type === 'study' ? dur : null, startedAt: iso(nowMs) };
        UI.timers.phone = { totalSec: totalSec, remaining: totalSec, endsAt: target, running: true, done: false, label: type === 'bedtime' ? (tval + '까지') : (dur + '분') };
        Core.touch(S, nowMs);
        commit();
        break;
      }
      case 'phone-toggle': toggleTimer('phone'); break;
      case 'phone-reset': UI.timers.phone = null; render(); break;
      case 'phone-checkin': {
        var pt = UI.timers.phone;
        var done = !!(pt && pt.done);
        var q = done ? '약속 시간을 지켰어요!' : '타이머가 아직 안 끝났어요! 정말 폰을 내려놨어요?';
        askConfirm('정직 체크인', q + ' 정직하게 체크인해 주세요!', '네, 폰 내려놨어요!', 'btn-primary').then(function (yes) {
          if (!yes) return;
          var pday2 = Core.peekDay(S, dk) || {};
          var pl = pday2.phonePledge || {};
          var res2 = Core.submitMission(S, dk, 'phone', {
            type: pl.type || (UI.phoneType || 'bedtime'),
            time: pl.time || (UI.phoneTime || '22:00'),
            durationMin: pl.durationMin || UI.phoneDur || 30,
            timerDone: !!(UI.timers.phone && UI.timers.phone.done),
            checkedAt: iso(Date.now())
          }, Date.now());
          if (res2.ok) {
            playChime('correct');
            commit();
            toast('폰 내려놓기 체크인 완료! 부모님 승인을 기다려요 ⏳');
          } else {
            toast('이미 처리된 미션이에요');
          }
        });
        break;
      }

      case 'recovery-start': {
        var mins = Number(S.settings.recoveryMinutes) || 5;
        var sec = mins * 60;
        UI.timers.recovery = { cardId: ds.card, totalSec: sec, remaining: sec, endsAt: Date.now() + sec * 1000, running: true, done: false };
        Core.startRecovery(S, ds.card, Date.now());
        commit();
        break;
      }
      case 'recovery-toggle': toggleTimer('recovery'); break;
      case 'recovery-reset': UI.timers.recovery = null; render(); break;
      case 'recovery-complete': {
        var cres = Core.completeRecovery(S, ds.card, Date.now());
        if (cres.ok) {
          UI.timers.recovery = null;
          playChime('correct');
          commit();
          toast('회복 완료! +' + cres.points + 'P 돌아왔어요 💪');
        } else {
          toast('이미 회복했어요!');
        }
        break;
      }

      case 'vocab-select-set':
        Core.setActiveSet(S, ds.id, Date.now());
        UI.study = { active: false };
        commit();
        break;
      case 'vocab-set-activate':
        Core.setActiveSet(S, ds.id, Date.now());
        commit();
        toast('이 세트로 바꿨어요 📖');
        break;
      case 'vocab-paste': openWordModal({ mode: 'new' }); break;
      case 'vocab-edit-set': openWordModal({ mode: 'edit', id: ds.id || S.activeSetId }); break;
      case 'vocab-delete-set': {
        var delId = ds.id;
        var dset = Core.getSet(S, delId);
        askConfirm('세트를 삭제할까요?', '“' + (dset ? dset.title : '') + '” 세트가 지워져요.', '삭제', 'btn-rose').then(function (yes) {
          if (!yes) return;
          Core.deleteVocabSet(S, delId, Date.now());
          if (UI.study && UI.study.setId === delId) UI.study = { active: false };
          commit();
          toast('세트를 삭제했어요');
        });
        break;
      }
      case 'vocab-camera': {
        var inp = $('vocab-camera-input');
        if (inp) inp.click();
        break;
      }
      case 'vocab-photo-words': {
        var dNow = new Date();
        openWordModal({ mode: 'new', title: '찍은 단어 · ' + (dNow.getMonth() + 1) + '/' + dNow.getDate() });
        break;
      }
      case 'vocab-share-photo': sharePhoto(); break;
      case 'vocab-study-start': {
        var set0 = Core.getActiveSet(S);
        if (!set0 || !set0.words.length) { toast('단어를 먼저 추가해 주세요!'); break; }
        UI.study = { active: true, setId: set0.id, index: 0, flipped: false };
        render();
        break;
      }
      case 'vocab-study-exit': UI.study = { active: false }; render(); break;
      case 'vocab-study-flip': {
        if (!UI.study || !UI.study.active) break;
        UI.study.flipped = !UI.study.flipped;
        render();
        break;
      }
      case 'vocab-study-prev': {
        if (!UI.study || !UI.study.active) break;
        if (UI.study.index > 0) { UI.study.index--; UI.study.flipped = false; render(); }
        break;
      }
      case 'vocab-study-mark': {
        var st0 = UI.study;
        if (!st0 || !st0.active) break;
        var set1 = Core.getSet(S, S.activeSetId);
        if (!set1) break;
        var w1 = set1.words[st0.index];
        if (!w1) break;
        var nowM = Date.now();
        if (ds.mark === 'unsure') Core.addWrongWord(S, w1, 'card', nowM);
        else Core.clearWrongWord(S, w1.word);
        Core.touch(S, nowM);
        st0.index++;
        st0.flipped = false;
        if (st0.index >= set1.words.length) playChime('correct');
        commit();
        break;
      }
      case 'vocab-quiz-open': openQuizModeModal(false); break;
      case 'vocab-quiz-wrong': openQuizModeModal(true); break;

      case 'quiz-begin':
        startQuiz({ mode: ds.mode, wrongOnly: ds.wrong === '1', count: Number(ds.count) || 10 });
        break;
      case 'quiz-option': answerMcq(Number(ds.idx)); break;
      case 'quiz-next': nextQuestion(); break;
      case 'quiz-exit':
        askConfirm('테스트를 그만할까요?', '지금까지 푼 건 기록되지 않아요.', '그만하기', 'btn-rose').then(function (yes) {
          if (!yes) return;
          UI.quiz = null;
          render();
        });
        break;
      case 'quiz-retry-wrong':
        if (UI.quiz) {
          var m0 = UI.quiz.mode;
          startQuiz({ mode: m0, wrongOnly: true, count: 10 });
        }
        break;
      case 'quiz-retry-same':
        if (UI.quiz) {
          var q0 = UI.quiz;
          startQuiz({ mode: q0.mode, wrongOnly: false, count: q0.items.length });
        }
        break;
      case 'quiz-home':
        UI.quiz = null;
        UI.tab = 'today';
        render();
        try { window.scrollTo(0, 0); } catch (e) {}
        break;

      case 'reward-request': {
        var rs = S.settings.rewards || [];
        var rw = null;
        for (var ri = 0; ri < rs.length; ri++) if (rs[ri].id === ds.id) rw = rs[ri];
        if (!rw) break;
        if (rw.kind === 'wish') { openWishModal(rw); break; }
        (function (reward) {
          askConfirm('🎁 ' + reward.title + ' 신청할까요?', reward.cost + 'P가 부모님 승인 후 차감돼요!', '신청하기', 'btn-primary').then(function (yes) {
            if (!yes) return;
            var rres = Core.requestReward(S, reward.id, '', Date.now());
            if (!rres.ok) {
              if (rres.reason === 'insufficient') toast('포인트가 ' + rres.need + 'P 부족해요! 조금 더 모아요 💪');
              else toast('신청할 수 없어요');
              return;
            }
            commit();
            toast('교환 신청 완료! 부모님 승인을 기다려요 ⏳');
          });
        })(rw);
        break;
      }
      case 'ticket-use':
        askConfirm('이용권을 지금 사용할까요?', '한 번 사용하면 끝나요!', '사용하기', 'btn-amber').then(function (yes) {
          if (!yes) return;
          var tres = Core.useTicket(S, ds.id, Date.now());
          if (tres.ok) { playChime('correct'); commit(); toast('이용권 사용 완료! 재밌게 놀아요 🎉'); }
          else toast('이미 사용한 이용권이에요');
        });
        break;

      case 'pin-key': handlePinKey(ds.key); break;
      case 'parent-lock':
        UI.parentUnlocked = false;
        UI.parentUnlockedAt = 0;
        UI.pinInput = '';
        UI.pinError = false;
        render();
        break;
      case 'approve-mission': {
        var amres = Core.approveMission(S, ds.dk, ds.id, Date.now());
        if (amres.ok) { commit(); toast('승인 완료! +' + amres.points + 'P 지급 ✅'); }
        else toast('이미 처리된 미션이에요');
        break;
      }
      case 'return-mission': openReturnModal('mission', ds.dk, ds.id); break;
      case 'approve-request': {
        var arres = Core.approveRewardRequest(S, ds.id, Date.now());
        if (arres.ok) {
          commit();
          toast(arres.kind === 'free' ? '승인! 자유시간 1시간 이용권이 발급됐어요 🎟️' : '승인 완료! ' + arres.applied + 'P 차감 ✅');
        } else toast('이미 처리된 신청이에요');
        break;
      }
      case 'return-request': openReturnModal('request', '', ds.id); break;
      case 'card-praise': openCardModal('praise'); break;
      case 'card-caution': openCardModal('caution'); break;

      case 'extra-add': openExtraModal(); break;
      case 'extra-submit': {
        var eres = Core.submitMission(S, dk, ds.id, {}, Date.now());
        if (eres.ok) { playChime('correct'); commit(); toast('미션 완료 제출! 부모님 승인을 기다려요 ⏳'); }
        else toast('이미 처리된 미션이에요');
        break;
      }
      case 'extra-toggle': {
        var eres2 = Core.toggleExtraMission(S, ds.id, Date.now());
        if (eres2.ok) commit();
        break;
      }
      case 'extra-del': {
        var eid = ds.id;
        askConfirm('추가 미션을 삭제할까요?', '지금까지의 기록은 남지만 오늘 목록에서 빠져요.', '삭제', 'btn-rose').then(function (yes) {
          if (!yes) return;
          Core.deleteExtraMission(S, eid, Date.now());
          commit();
          toast('추가 미션을 삭제했어요');
        });
        break;
      }

      case 'sync-save': {
        var elUrl = $('sync-url-input');
        var u = elUrl ? String(elUrl.value || '').trim() : '';
        if (u && !/^https:\/\/script\.google\.com\//.test(u)) {
          toast('Apps Script 웹 앱 URL(https://script.google.com/...)을 붙여넣어 주세요!');
          break;
        }
        Core.setSyncUrl(S, u);
        syncMeta.status = 'local';
        syncMeta.lastError = '';
        saveMeta();
        commit({ noPush: true });
        toast(u ? 'URL을 저장했어요! 이제 연결 테스트를 해 봐요 🔌' : 'URL을 비웠어요 (로컬 모드)');
        break;
      }
      case 'sync-save-test': {
        var elUrl2 = $('sync-url-input');
        var u2 = elUrl2 ? String(elUrl2.value || '').trim() : '';
        if (!u2) { toast('먼저 웹 앱 URL을 붙여넣어 주세요!'); break; }
        if (!/^https:\/\/script\.google\.com\//.test(u2)) { toast('Apps Script 웹 앱 URL(https://script.google.com/...)을 붙여넣어 주세요!'); break; }
        Core.setSyncUrl(S, u2);
        saveLocal();
        testConnection();
        break;
      }
      case 'sync-now': {
        var elUrl3 = $('sync-url-input');
        if (elUrl3) {
          var u3 = String(elUrl3.value || '').trim();
          if (u3 && u3 !== S.settings.syncUrl) { Core.setSyncUrl(S, u3); saveLocal(); }
        }
        syncNow({ manual: true });
        break;
      }

      case 'backup-copy':
        copyText(JSON.stringify(S)).then(function () {
          toast('기록을 복사했어요! 어딘가에 붙여넣어 보관해요 📋');
        }).catch(function () { openBackupTextModal(); });
        break;
      case 'backup-export':
        downloadBlob(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' }), 'mycheck-backup-' + dk.replace(/-/g, '') + '.json');
        toast('백업 파일을 내려받았어요!');
        break;
      case 'backup-import': openImportModal(); break;
      case 'import-pick-file': {
        var fi = $('import-file-input');
        if (fi) fi.click();
        break;
      }
      case 'reset-all':
        askConfirm('정말 전체 초기화할까요?', '모든 기록·포인트·단어 세트가 처음 상태로 돌아가요. 되돌릴 수 없어요!', '초기화', 'btn-rose').then(function (yes) {
          if (!yes) return;
          var keepUrl = S.settings.syncUrl;
          S = Core.createInitialState();
          S.settings.syncUrl = keepUrl || '';
          Core.touch(S, Date.now());
          UI.study = { active: false };
          UI.quiz = null;
          UI.parentUnlocked = false;
          UI.parentUnlockedAt = 0;
          UI.timers = { focus: null, room: null, phone: null, recovery: null };
          commit();
          toast('처음 상태로 초기화했어요');
        });
        break;
      default:
        break;
    }
  }

  function handleClick(ev) {
    var target = ev.target;
    if (!target || !target.closest) return;
    var el = target.closest('[data-action]');
    if (!el) return;
    var action = el.getAttribute('data-action');
    var ds = el.dataset || {};
    handleAction(action, el, ds, ev);
  }

  function handleSubmit(ev) {
    var form = ev.target;
    if (!form || !form.getAttribute) return;
    var name = form.getAttribute('data-form');
    if (!name) return;
    ev.preventDefault();
    var fd;
    try { fd = new FormData(form); } catch (e) { return; }
    var now = Date.now();

    if (name === 'quiz-spelling') {
      submitSpelling(fd.get('answer'));
      return;
    }
    if (name === 'wish') {
      var rid = form.getAttribute('data-id');
      var note = String(fd.get('note') || '');
      if (!note.trim()) { toast('갖고 싶은 걸 먼저 적어 주세요!'); return; }
      var wres = Core.requestReward(S, rid, note, now);
      if (!wres.ok) {
        if (wres.reason === 'insufficient') toast('포인트가 ' + wres.need + 'P 부족해요!');
        else toast('신청할 수 없어요');
        return;
      }
      closeModal();
      commit();
      toast('소원 신청 완료! 부모님 승인을 기다려요 ⏳');
      return;
    }
    if (name === 'card') {
      var kind = form.getAttribute('data-kind') === 'caution' ? 'caution' : 'praise';
      var text = String(fd.get('text') || '');
      var pts = Math.abs(numOr(fd.get('points'), kind === 'praise' ? 10 : 5));
      var card = Core.issueCard(S, kind, text, pts, now);
      closeModal();
      commit();
      toast(kind === 'praise' ? ('상찬 보너스 +' + card.points + 'P를 보냈어요 🌟') : ('주의 카드를 보냈어요 (-' + Math.abs(card.points) + 'P) ⚠️'));
      return;
    }
    if (name === 'settings') {
      (S.settings.rewards || []).forEach(function (r) {
        var v = fd.get('reward_' + r.id);
        if (v != null && v !== '') Core.setRewardCost(S, r.id, Math.abs(numOr(v, r.cost)), now);
      });
      var due = String(fd.get('christmasDue') || '');
      if (/^\d{4}-\d{2}-\d{2}$/.test(due)) Core.setRewardDue(S, 'christmas', due, now);
      ['vocab', 'room', 'phone'].forEach(function (id) {
        var v = fd.get('pt_' + id);
        if (v != null && v !== '') Core.setMissionPoint(S, id, Math.abs(numOr(v, S.settings.missionPoints[id])), now);
      });
      Core.setQuizBonus(S, Math.abs(numOr(fd.get('qb_perfect'), S.settings.quizBonus.perfect)), Math.abs(numOr(fd.get('qb_pass'), S.settings.quizBonus.pass)), numOr(fd.get('qb_passScore'), S.settings.quizBonus.passScore), now);
      Core.setRecoveryConfig(S, Math.abs(numOr(fd.get('rec_points'), S.settings.recoveryPoints)), numOr(fd.get('rec_minutes'), S.settings.recoveryMinutes), now);
      var pin = String(fd.get('newPin') || '').trim();
      if (pin) {
        if (!/^\d{4}$/.test(pin)) { toast('PIN은 숫자 4자리로 정해 주세요!'); return; }
        Core.setPin(S, pin, now);
        toast('설정 저장 완료! PIN도 바꿨어요 🔒');
      } else {
        toast('설정을 저장했어요! ✅');
      }
      commit();
      return;
    }
    if (name === 'word-modal' || name === 'photo-words') {
      var title = String(fd.get('title') || '').trim();
      var parsed = Core.parseWordLines(String(fd.get('words') || ''));
      if (!parsed.words.length) { toast('단어를 한 줄씩 「단어 - 뜻」로 적어 주세요!'); return; }
      if (name === 'photo-words') {
        Core.addVocabSet(S, { title: title || '찍은 단어 세트', words: parsed.words, source: '📷 사진 단어장' }, now, true);
      } else {
        var mode = form.getAttribute('data-mode');
        var editId = form.getAttribute('data-id');
        var submitterVal = ev.submitter ? ev.submitter.value : '';
        if (mode === 'edit') {
          Core.updateVocabSet(S, editId, { title: title || '내 단어 세트', words: parsed.words }, now);
        } else if (submitterVal === 'add') {
          var set0 = Core.getActiveSet(S);
          if (set0) Core.updateVocabSet(S, set0.id, { words: set0.words.concat(parsed.words) }, now);
          else Core.addVocabSet(S, { title: title || '내 단어 세트', words: parsed.words, source: '직접 추가' }, now, true);
        } else {
          var newTitle = title || ('내 단어 세트 ' + (S.vocabSets.length + 1));
          Core.addVocabSet(S, { title: newTitle, words: parsed.words, source: '직접 추가' }, now, true);
        }
      }
      UI.study = { active: false };
      closeModal();
      commit();
      toast(parsed.words.length + '개 단어 저장!' + (parsed.skipped ? ' (읽지 못한 줄 ' + parsed.skipped + '개)' : ''));
      return;
    }
    if (name === 'extra-modal') {
      var etitle = String(fd.get('title') || '').trim();
      if (!etitle) { toast('미션 이름을 적어 주세요!'); return; }
      Core.addExtraMission(S, { title: etitle, emoji: String(fd.get('emoji') || '⭐'), points: Math.abs(numOr(fd.get('points'), 10)) }, now);
      closeModal();
      commit();
      toast('추가 미션을 만들었어요 ⭐');
      return;
    }
    if (name === 'return-modal') {
      var rkind = form.getAttribute('data-kind');
      var rdk = form.getAttribute('data-dk');
      var rid2 = form.getAttribute('data-id');
      var reason = String(fd.get('reason') || '');
      if (rkind === 'mission') Core.returnMission(S, rdk, rid2, reason, now);
      else Core.returnRequest(S, rid2, reason, now);
      closeModal();
      commit();
      toast('아민이한테 돌려보냈어요 ↩️');
      return;
    }
    if (name === 'import') {
      var raw = String(fd.get('json') || '').trim();
      if (!raw) { toast('불러올 JSON을 붙여넣거나 파일을 골라 주세요!'); return; }
      try {
        var parsedObj = JSON.parse(raw);
        if (!parsedObj || typeof parsedObj !== 'object' || !parsedObj.settings || !parsedObj.vocabSets) throw new Error('bad');
        var keepUrl2 = S.settings.syncUrl;
        S = Core.normalizeState(parsedObj);
        if (!S.settings.syncUrl) S.settings.syncUrl = keepUrl2 || '';
        Core.touch(S, now);
        UI.study = { active: false };
        UI.quiz = null;
        closeModal();
        commit();
        toast('기록을 불러왔어요! ✅');
      } catch (e) {
        toast('JSON이 올바르지 않아요. 다시 확인해 주세요!');
      }
      return;
    }
  }

  function handleChange(ev) {
    var el = ev.target;
    if (!el || !el.getAttribute) return;
    var ch = el.getAttribute('data-change');
    if (ch === 'start-time') {
      var v = String(el.value || '');
      if (!/^\d{2}:\d{2}$/.test(v)) return;
      Core.setStartTime(S, todayKey(), 'time', v, Date.now());
      commit();
      toast(v + ' 시작으로 정했어요 ⏰');
    } else if (ch === 'phone-time') {
      var tv = String(el.value || '');
      if (!/^\d{2}:\d{2}$/.test(tv)) return;
      UI.phoneTime = tv;
      render();
    }
  }

  function bindEvents() {
    document.addEventListener('click', handleClick);
    document.addEventListener('submit', handleSubmit);
    document.addEventListener('change', handleChange);
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && $('modal-root').innerHTML) {
        if (confirmResolver) resolveConfirm(false); else closeModal();
      }
    });
    document.addEventListener('focusout', function () {
      setTimeout(function () {
        if (UI.pendingRender && !isEditing()) {
          UI.pendingRender = false;
          render();
        }
      }, 180);
    });
    var camInput = $('vocab-camera-input');
    if (camInput) {
      camInput.addEventListener('change', function (ev) {
        var f = ev.target.files && ev.target.files[0];
        try { ev.target.value = ''; } catch (e) {}
        if (f) handleVocabPhoto(f);
      });
    }
    var impInput = $('import-file-input');
    if (impInput) {
      impInput.addEventListener('change', function (ev) {
        var f = ev.target.files && ev.target.files[0];
        try { ev.target.value = ''; } catch (e) {}
        if (!f) return;
        var r = new FileReader();
        r.onload = function () {
          var ta = document.querySelector('form[data-form="import"] textarea');
          if (ta) { ta.value = String(r.result || ''); toast('파일을 읽었어요! “불러오기”를 눌러요'); }
        };
        r.readAsText(f);
      });
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      var dk = todayKey();
      if (UI.lastDayKey !== dk) {
        UI.lastDayKey = dk;
        UI.study = { active: false };
        UI.quiz = null;
        render();
      }
      if (getSyncUrl() && !UI.syncing) syncNow({ silent: true });
    });
  }

  function registerSW() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        try {
          navigator.serviceWorker.register('./sw.js').catch(function () {});
        } catch (e) {}
      });
    }
  }

  function init() {
    S = loadLocalState();
    PHOTOS = loadPhotos();
    var m = loadMeta();
    if (m && typeof m === 'object') {
      syncMeta.status = m.status || 'local';
      syncMeta.lastSyncAt = m.lastSyncAt || null;
      syncMeta.lastError = m.lastError || '';
    }
    UI.lastDayKey = todayKey();
    render();
    bindEvents();
    registerSW();
    if (getSyncUrl()) syncNow({ silent: true });

    setInterval(function () {
      if (document.hidden) return;
      var names = ['focus', 'room', 'phone', 'recovery'];
      for (var i = 0; i < names.length; i++) {
        var t = UI.timers[names[i]];
        if (t && t.running) {
          var rem = timerRemaining(t);
          if (rem <= 0) finishTimer(names[i]);
          else updateTimerDom(names[i], rem, t);
        }
      }
      checkStartAlert();
    }, 500);

    setInterval(function () {
      if (document.hidden) return;
      if (UI.syncing) return;
      if (!getSyncUrl()) return;
      syncNow({ silent: true });
    }, 15000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
