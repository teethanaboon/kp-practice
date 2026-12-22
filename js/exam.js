/* ตรรกะการสอบเสมือนจริงและข้อสอบจริงรายรอบ (SPEC 3.2, 3.3) — pure functions ทดสอบได้ใน selftest
   สถานะสอบที่ยังไม่ส่ง (เก็บใน storage key "inProgress"):
   {id, mode:"mock"|"round", setId, startedAt, endAt (ms หรือ null = ไม่จับเวลา), durationMin,
    questionIds, answers:{qid:n}, times:{qid:ms}, flagged:{qid:true}, current, warned:{30:true,...}, shortfalls, origins,
    pausedAt (ms เมื่อพักอยู่), pausedMs (เวลาพักสะสม), pauseCount, autoPaused,
    owner (รหัสเครื่องที่ถือการสอบอยู่), seq (เพิ่มทุกครั้งที่มีเครื่องกดทำต่อ), savedAt} ใช้ย้ายไปทำต่อเครื่องอื่น */
window.App = window.App || {};

App.Timer = (function () {
  var WARN_MIN = [30, 10, 5];

  // วินาทีที่เหลือ คำนวณจากเวลาสิ้นสุด (ไม่นับ tick) ไม่ติดลบ; null = ไม่จับเวลา
  function remainingSec(endAt, now) {
    if (endAt === null || endAt === undefined) return null;
    return Math.max(0, Math.ceil((endAt - now) / 1000));
  }

  function isTimeUp(endAt, now) {
    return endAt !== null && endAt !== undefined && now >= endAt;
  }

  // เกณฑ์เตือนที่ผ่านมาแล้วแต่ยังไม่ได้เตือน (คืนนาทีที่ต้องเตือนตอนนี้ หรือ null)
  function dueWarning(endAt, now, warned, durationMin) {
    var rem = remainingSec(endAt, now);
    if (rem === null || rem <= 0) return null;
    warned = warned || {};
    var due = null;
    WARN_MIN.forEach(function (m) {
      if (durationMin && m >= durationMin) return; // ชุดสั้นกว่าเกณฑ์ไม่ต้องเตือน
      if (rem <= m * 60 && !warned[m]) due = due === null ? m : Math.min(due, m);
    });
    return due;
  }

  // "2:59:58" ใช้แสดงตัวจับเวลา
  function format(sec) {
    sec = Math.max(0, Math.floor(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h + ":" + (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  return { WARN_MIN: WARN_MIN, remainingSec: remainingSec, isTimeUp: isTimeUp, dueWarning: dueWarning, format: format };
})();

App.Exam = (function () {
  // ข้อที่อยู่ใน n ชุดสอบเสมือนจริงล่าสุด (ใช้เลี่ยงข้อซ้ำ)
  function recentIds(attempts, n) {
    var out = {};
    (attempts || []).filter(function (a) { return a.mode === "mock"; }).slice(-n).forEach(function (a) {
      (a.questionIds || []).forEach(function (id) { out[id] = true; });
    });
    return out;
  }
  // ระดับการเลี่ยง: 2 = อยู่ในชุดสอบล่าสุด n ชุด, 1 = เพิ่งทำในโหมดอื่น (ฝึก/รายรอบ/ทบทวน) m ครั้งล่าสุด
  function avoidLevels(attempts, nMock, nOther) {
    var out = {};
    (attempts || []).filter(function (a) { return a.mode !== "mock"; }).slice(-nOther).forEach(function (a) {
      (a.questionIds || []).forEach(function (id) { out[id] = 1; });
    });
    Object.keys(recentIds(attempts, nMock)).forEach(function (id) { out[id] = 2; });
    return out;
  }

  /* ตรวจล่วงหน้าว่าคลังแต่ละวิชาพอไหม (ไม่สุ่มจริง) */
  function checkPool(questions, config, origins) {
    return config.subjects.map(function (s) {
      var have = questions.filter(function (q) { return q.subject === s.id && App.Picker.isMockEligible(q, origins, config); }).length;
      return { subject: s.id, have: have, need: s.questions, short: have < s.questions };
    });
  }

  function createMock(questions, config, opts) {
    opts = opts || {};
    var now = opts.now || Date.now();
    var r = App.Picker.pickMock(questions, config, {
      origins: opts.origins, seed: opts.seed,
      recentIds: avoidLevels(opts.attempts, config.avoidRecentAttempts || 3, config.avoidRecentPractice || 10)
    });
    return {
      id: App.util.uid("mock"), mode: "mock", setId: null, startedAt: now,
      durationMin: config.examDurationMin, endAt: now + config.examDurationMin * 60000,
      questionIds: r.questions.map(function (q) { return q.id; }), answers: {}, flagged: {}, current: 0,
      warned: {}, shortfalls: r.shortfalls, origins: opts.origins || null
    };
  }

  // เวลาข้อสอบจริงรายรอบ = 1.8 นาที × จำนวนข้อที่มีเฉลย ปัดขึ้น (อย่างน้อย 1 นาที)
  function roundDurationMin(nAnswerable, secPerQ) {
    return Math.max(1, Math.ceil(nAnswerable * (secPerQ || 108) / 60));
  }

  // ข้อของชุด (เฉพาะแบบมีตัวเลือก) ตามลำดับต้นฉบับ
  function roundQuestions(questions, setId) {
    return questions.filter(function (q) { return q.set_id === setId && q.format === "mcq"; })
      .sort(function (a, b) { return a.no - b.no || (a.id < b.id ? -1 : 1); });
  }

  function createRound(questions, setId, timed, config, now) {
    now = now || Date.now();
    var qs = roundQuestions(questions, setId);
    var nKey = qs.filter(function (q) { return q.answer !== null && q.answer !== undefined; }).length;
    var dur = timed ? roundDurationMin(nKey, config.targetSecPerQuestion) : null;
    return {
      id: App.util.uid("round"), mode: "round", setId: setId, startedAt: now,
      durationMin: dur, endAt: dur ? now + dur * 60000 : null,
      questionIds: qs.map(function (q) { return q.id; }), answers: {}, flagged: {}, current: 0, warned: {}, shortfalls: []
    };
  }

  function setAnswer(state, qid, n) {
    if (state.answers[qid] === n) delete state.answers[qid];
    else state.answers[qid] = n;
    return state;
  }
  function clearAnswer(state, qid) { delete state.answers[qid]; return state; }
  function toggleFlag(state, qid) {
    if (state.flagged[qid]) delete state.flagged[qid]; else state.flagged[qid] = true;
    return state;
  }

  function summary(state) {
    var answered = 0, flagged = 0;
    state.questionIds.forEach(function (id) {
      if (state.answers[id] !== undefined) answered++;
      if (state.flagged[id]) flagged++;
    });
    return { total: state.questionIds.length, answered: answered, unanswered: state.questionIds.length - answered, flagged: flagged };
  }

  /* พักสอบ: หยุดเวลาไว้ที่ at, ทำต่อ: เลื่อนเวลาสิ้นสุดออกไปเท่าเวลาที่พัก */
  function pause(state, at, auto) {
    if (state.pausedAt) return state;
    state.pausedAt = Math.max(at, state.startedAt || 0);
    state.autoPaused = !!auto;
    return state;
  }
  function resume(state, now) {
    if (!state.pausedAt) return state;
    var d = Math.max(0, now - state.pausedAt);
    if (state.endAt) state.endAt += d;
    state.pausedMs = (state.pausedMs || 0) + d;
    state.pauseCount = (state.pauseCount || 0) + 1;
    delete state.pausedAt; delete state.autoPaused;
    return state;
  }
  // วินาทีที่เหลือ (ตอนพักอยู่ = ค้างไว้ที่เวลาที่กดพัก) null = ไม่จับเวลา
  function remaining(state, now) { return App.Timer.remainingSec(state.endAt, state.pausedAt || now); }

  /* จำเวลาล่าสุดที่หน้าสอบยังเปิดอยู่ (เก็บเฉพาะเครื่องนี้ ไม่ซิงก์) ใช้หาว่าปิดแท็บ/เครื่องดับไปตอนไหน */
  function beatKey() { return ((App.CONFIG && App.CONFIG.storagePrefix) || "") + "examBeat"; }
  function beat(id, now) { try { window.localStorage.setItem(beatKey(), id + "|" + now); } catch (e) { /* ข้าม */ } }
  function lastBeat(id) {
    try {
      var v = (window.localStorage.getItem(beatKey()) || "").split("|");
      return v[0] === id && +v[1] ? +v[1] : null;
    } catch (e) { return null; }
  }
  // เปิดแอปใหม่แล้วมีการสอบค้างที่ไม่ได้กดพัก = ปิดแท็บ/รีเฟรช → ถือว่าพักไว้ตั้งแต่ตอนนั้น
  function autoPause(state, beatAt, now) {
    if (!state || !state.questionIds || !state.questionIds.length || state.pausedAt || !beatAt) return false;
    pause(state, Math.min(beatAt, now), true);
    return true;
  }

  /* ---------- ย้ายการสอบข้ามเครื่อง ----------
     เครื่องที่กด "ทำต่อ" ได้เป็นเจ้าของ (owner) และ seq + 1 เวลารวมข้อมูลซิงก์ seq มากกว่าชนะเสมอ เครื่องเดิมจึงหยุดเอง */
  function device() {
    var k = ((App.CONFIG && App.CONFIG.storagePrefix) || "") + "device";
    try {
      var v = window.localStorage.getItem(k);
      if (!v) { v = App.util.uid("dev"); window.localStorage.setItem(k, v); }
      return v;
    } catch (e) { return "local"; }
  }
  function seqOf(s) { return (s && s.seq) || 0; }
  function savedOf(s) { return (s && (s.savedAt || s.startedAt)) || 0; }
  function claim(state, dev, now) {
    state.owner = dev; state.seq = seqOf(state) + 1; state.savedAt = now;
    delete state.elsewhere; delete state.running;
    return state;
  }
  /* มุมมองของเครื่องนี้: การสอบที่อีกเครื่องถืออยู่แสดงเป็น "พักไว้" ตั้งแต่บันทึกล่าสุด (คืนสำเนา ไม่แก้ของเดิม)
     elsewhere = เครื่องอื่นถืออยู่, running = เครื่องนั้นยังไม่ได้กดพัก */
  function settle(state, dev) {
    if (!state || !state.owner || state.owner === dev) return state;
    var c = Object.assign({}, state, { elsewhere: true });
    if (!c.pausedAt) { pause(c, savedOf(state), true); c.running = true; }
    return c;
  }
  /* รวมการสอบค้างของเครื่องนี้กับที่ซิงก์มา คืนอันที่ควรใช้ (หรือ null)
     ข้ามชุดที่ส่ง/ยกเลิกไปแล้ว · liveId = ชุดที่กำลังทำอยู่บนจอเครื่องนี้ */
  function mergeProgress(local, remote, attempts, gone, liveId) {
    var closed = function (s) {
      return !!(gone || {})[s.id] || (attempts || []).some(function (a) {
        return a.id === s.id && (a.examSeq === undefined || a.examSeq >= seqOf(s));
      });
    };
    var ok = function (s) { return !!s && typeof s === "object" && !!s.id && Array.isArray(s.questionIds) && s.questionIds.length > 0 && !closed(s); };
    var l = ok(local) ? local : null, r = ok(remote) ? remote : null;
    if (!l || !r) return l || r;
    if (l.id === r.id) {
      if (seqOf(l) !== seqOf(r)) return seqOf(l) > seqOf(r) ? l : r;
      return savedOf(r) > savedOf(l) ? r : l;
    }
    if (liveId && l.id === liveId) return l;
    return savedOf(r) > savedOf(l) ? r : l;
  }

  /* สร้างผลการสอบจากสถานะ (questions = ข้อที่ยังหาเจอในคลัง) */
  function buildAttempt(state, questions, now, level, config, timeUp) {
    var finishedAt = now;
    if (state.endAt && finishedAt > state.endAt) finishedAt = state.endAt; // หมดเวลาแล้วนับแค่ถึงเวลาสิ้นสุด
    var t = App.Scoring.tally(questions, state.answers);
    var scores = { correct: t.correct, wrong: t.wrong, unanswered: t.unanswered, total: t.total, noAnswerKey: t.noAnswerKey, bySubject: t.bySubject };
    var pass = null;
    if (state.mode === "mock") {
      var m = App.Scoring.scoreMock(questions, state.answers, level, config);
      scores.mock = m;
      pass = m.pass;
    }
    return {
      id: state.id, mode: state.mode, setId: state.setId || null,
      startedAt: state.startedAt, finishedAt: finishedAt,
      durationSec: Math.max(0, Math.round((finishedAt - state.startedAt - (state.pausedMs || 0)) / 1000)),
      examSeq: seqOf(state), pauseCount: state.pauseCount || 0, pausedSec: Math.round((state.pausedMs || 0) / 1000),
      timeLimitMin: state.durationMin || null, timeUp: !!timeUp,
      level: level, questionIds: questions.map(function (q) { return q.id; }), answers: state.answers,
      times: App.Pace.pack(questions.map(function (q) { return q.id; }), state.times),
      flagged: Object.keys(state.flagged || {}), shortfalls: state.shortfalls || [],
      scores: scores, pass: pass
    };
  }

  return {
    recentIds: recentIds, avoidLevels: avoidLevels, checkPool: checkPool, createMock: createMock, roundDurationMin: roundDurationMin,
    roundQuestions: roundQuestions, createRound: createRound, setAnswer: setAnswer, clearAnswer: clearAnswer,
    toggleFlag: toggleFlag, summary: summary, buildAttempt: buildAttempt,
    pause: pause, resume: resume, remaining: remaining, beat: beat, lastBeat: lastBeat, autoPause: autoPause,
    device: device, claim: claim, settle: settle, savedOf: savedOf, mergeProgress: mergeProgress
  };
})();
