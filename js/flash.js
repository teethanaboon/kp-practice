/* บัตรทบทวนความรู้ (flashcard) จากข้อ recall_only — SPEC 3.7
   สถานะต่อข้อใน localStorage "flashcards": {qid: {box, seen, known, unknown, lastAt}}
   box 0–4 (ระบบกล่องแบบ Leitner): จำได้ → เลื่อนขึ้น 1 กล่อง, ยังจำไม่ได้ → กลับกล่อง 0
   กล่องต่ำถูกสุ่มมาบ่อยกว่า และในรอบเดียวกันข้อที่จำไม่ได้จะวนกลับมาอีก */
window.App = window.App || {};

App.Flash = (function () {
  var MAX_BOX = 4;
  var KNOWN_BOX = 2;          // box ตั้งแต่นี้ขึ้นไปถือว่า "จำได้แล้ว"
  var WEIGHTS = [16, 8, 4, 2, 1];
  var UNSEEN_WEIGHT = 10;
  var REQUEUE_GAP = 3;        // จำไม่ได้ → วนกลับมาอีกหลังจากนี้ 3 ใบ
  var MAX_REQUEUE = 2;        // วนซ้ำได้ไม่เกิน 2 ครั้งต่อรอบ

  function isCard(q) {
    return !!q && q.format === "recall_only" && !!q.answer_text && !q.duplicate_of;
  }

  function cards(questions) { return (questions || []).filter(isCard); }

  function status(entry) {
    if (!entry || !entry.seen) return "unseen";
    return entry.box >= KNOWN_BOX ? "known" : "learning";
  }

  // คืนสถานะใหม่ (ไม่แก้อ็อบเจกต์เดิม)
  function rate(state, qid, known, now) {
    var st = Object.assign({}, state || {});
    var e = Object.assign({ box: 0, seen: 0, known: 0, unknown: 0, lastAt: 0 }, st[qid] || {});
    e.seen++;
    if (known) { e.known++; e.box = Math.min(e.box + 1, MAX_BOX); }
    else { e.unknown++; e.box = 0; }
    e.lastAt = now || Date.now();
    st[qid] = e;
    return st;
  }

  /* สร้างกองบัตร: opts = {subject, topic, onlyLearning, count, seed}
     onlyLearning = เฉพาะใบที่เคยเปิดแล้วยังจำไม่ได้ */
  function buildDeck(list, state, opts) {
    opts = opts || {};
    state = state || {};
    var pool = cards(list).filter(function (q) {
      if (opts.subject && q.subject !== opts.subject) return false;
      if (opts.topic && q.topic !== opts.topic) return false;
      if (opts.onlyLearning && status(state[q.id]) !== "learning") return false;
      return true;
    });
    var n = opts.count > 0 ? Math.min(opts.count, pool.length) : pool.length;
    var rand = App.util.rng(opts.seed);
    return App.util.weightedSample(pool, n, function (q) {
      var e = state[q.id];
      return e && e.seen ? WEIGHTS[Math.min(e.box, MAX_BOX)] : UNSEEN_WEIGHT;
    }, rand).map(function (q) { return q.id; });
  }

  function newSession(ids, now) {
    return { queue: ids.slice(), pos: 0, revealed: false, results: {}, again: {}, startedAt: now || Date.now() };
  }

  // บันทึกผลของใบปัจจุบันแล้วเลื่อนไปใบถัดไป (คืน session ใหม่)
  function answer(session, known) {
    var s = Object.assign({}, session, { queue: session.queue.slice(), results: Object.assign({}, session.results), again: Object.assign({}, session.again) });
    var qid = s.queue[s.pos];
    if (qid === undefined) return s;
    // ผลของรอบ: true = จำได้ตั้งแต่ครั้งแรก, "later" = ตอนแรกจำไม่ได้แต่วนกลับมาแล้วจำได้, false = ยังจำไม่ได้
    if (!(qid in s.results)) s.results[qid] = known;
    else if (!known) s.results[qid] = false;
    else if (s.results[qid] !== true) s.results[qid] = "later";
    if (!known && (s.again[qid] || 0) < MAX_REQUEUE) {
      s.again[qid] = (s.again[qid] || 0) + 1;
      s.queue.splice(Math.min(s.pos + 1 + REQUEUE_GAP, s.queue.length), 0, qid);
    }
    s.pos++;
    s.revealed = false;
    return s;
  }

  function sessionSummary(s) {
    var ids = Object.keys(s.results);
    var known = ids.filter(function (k) { return s.results[k] === true; }).length;
    var later = ids.filter(function (k) { return s.results[k] === "later"; }).length;
    return { cards: ids.length, known: known, later: later, unknown: ids.length - known - later, done: s.pos >= s.queue.length };
  }

  function counts(list, state) {
    var c = { total: 0, unseen: 0, learning: 0, known: 0 };
    cards(list).forEach(function (q) { c.total++; c[status((state || {})[q.id])]++; });
    return c;
  }

  return {
    KNOWN_BOX: KNOWN_BOX, isCard: isCard, cards: cards, status: status, rate: rate,
    buildDeck: buildDeck, newSession: newSession, answer: answer, sessionSummary: sessionSummary, counts: counts
  };
})();
