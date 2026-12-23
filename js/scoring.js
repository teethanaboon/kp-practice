/* คิดคะแนน (pure functions) — ดู SPEC หัวข้อ 4 */
window.App = window.App || {};

App.Scoring = (function () {
  function isCorrect(q, choice) {
    return q.answer !== null && q.answer !== undefined && choice === q.answer;
  }

  /* นับถูก/ผิด/ไม่ตอบ แยกวิชาและหัวข้อ ข้อที่ไม่มีเฉลยไม่นับ */
  function tally(questions, answers) {
    answers = answers || {};
    var t = { correct: 0, wrong: 0, unanswered: 0, total: 0, noAnswerKey: 0, bySubject: {}, byTopic: {} };
    questions.forEach(function (q) {
      if (q.answer === null || q.answer === undefined) { t.noAnswerKey++; return; }
      var a = answers[q.id];
      var kind = (a === undefined || a === null) ? "unanswered" : (a === q.answer ? "correct" : "wrong");
      [t, bucket(t.bySubject, q.subject), bucket(t.byTopic, q.subject + "/" + q.topic)].forEach(function (b) {
        b[kind]++; b.total++;
      });
    });
    return t;
  }

  function bucket(map, key) {
    if (!map[key]) map[key] = { correct: 0, wrong: 0, unanswered: 0, total: 0 };
    return map[key];
  }

  /* คะแนนสอบเสมือนจริง: คะแนนต่อข้อ = fullScore / จำนวนข้อของวิชาในชุด
     ผ่านวิชาเมื่อคะแนน ≥ fullScore × passPct/100, ผ่านรวมเมื่อผ่านทุกวิชาที่มีในชุด */
  function scoreMock(questions, answers, level, config) {
    var t = tally(questions, answers);
    var res = { subjects: {}, total: 0, full: 0, pass: true, correct: t.correct, wrong: t.wrong, unanswered: t.unanswered };
    config.subjects.forEach(function (s) {
      var b = t.bySubject[s.id] || { correct: 0, wrong: 0, unanswered: 0, total: 0 };
      var per = b.total ? s.fullScore / b.total : 0;
      var score = b.correct * per;
      var pct = s.passPct[level] !== undefined ? s.passPct[level] : s.passPct.bachelor;
      var need = s.fullScore * pct / 100;
      var pass = b.total > 0 ? score >= need - 1e-9 : null;
      res.subjects[s.id] = {
        correct: b.correct, wrong: b.wrong, unanswered: b.unanswered, total: b.total,
        expected: s.questions, perQuestion: per, score: score, full: s.fullScore,
        passScore: need, passPct: pct, pass: pass
      };
      if (b.total > 0) { res.total += score; res.full += s.fullScore; }
      if (pass !== true) res.pass = false;
    });
    return res;
  }

  /* เทียบกับเกณฑ์ผ่านของวิชา (r = แถวจาก scoreMock)
     pct = ร้อยละที่ทำได้, diff = ห่างจากเกณฑ์กี่ % (ลบ = ต่ำกว่า), moreCorrect = ต้องถูกเพิ่มอีกกี่ข้อ */
  function vsPass(r) {
    if (!r || !r.total || !r.full) return null;
    var pct = r.score / r.full * 100;
    return {
      pct: pct, diff: pct - r.passPct,
      moreCorrect: r.pass ? 0 : Math.max(0, Math.ceil((r.passScore - r.score) / r.perQuestion - 1e-9))
    };
  }

  /* หัวข้อที่อ่อนที่สุด n อันดับ — ดูเฉพาะข้อที่ตอบ (ข้อที่ข้ามไม่นับว่าผิด)
     total = จำนวนข้อที่ตอบในหัวข้อนั้น, ต้องตอบอย่างน้อย minTotal ข้อ */
  function weakestTopics(t, n, minTotal) {
    minTotal = minTotal || 1;
    return Object.keys(t.byTopic)
      .map(function (k) {
        var b = t.byTopic[k], answered = b.correct + b.wrong;
        return { key: k, correct: b.correct, total: answered, unanswered: b.unanswered, acc: answered ? b.correct / answered : 1 };
      })
      .filter(function (x) { return x.total >= minTotal; })
      .sort(function (a, b) { return a.acc - b.acc || b.total - a.total; })
      .slice(0, n);
  }

  /* ความแม่นยำสะสมรายหัวข้อจาก qstats: {"วิชา/หัวข้อ": {correct, attempts, seen, total}} เฉพาะข้อที่มีตัวเลือกและเฉลย */
  function topicTotals(questions, qstats) {
    // ข้อซ้ำข้ามเล่มนับ total/seen เป็นข้อเดียว แต่ครั้งที่ตอบถูก/ผิดนับครบทุกครั้ง
    var agg = {}, root = App.Picker.rootFinder(questions), had = {}, did = {};
    questions.forEach(function (q) {
      if (q.format !== "mcq" || q.answer === null || q.answer === undefined) return;
      var k = q.subject + "/" + q.topic, a = agg[k] || (agg[k] = { correct: 0, attempts: 0, seen: 0, total: 0 }), r = root(q);
      if (!had[r]) { had[r] = k; a.total++; }
      var st = (qstats || {})[q.id];
      if (st && st.seen) { if (!did[r]) { did[r] = true; agg[had[r]].seen++; } a.correct += st.correct || 0; a.attempts += (st.correct || 0) + (st.wrong || 0); }
    });
    return agg;
  }
  /* เรียงหัวข้อจากอ่อนไปเก่ง · หัวข้อที่ทำยังไม่ถึง MIN_TOPIC ข้อ (few) ไว้ท้าย ไม่จัดว่าอ่อน
     list: [{key, correct, attempts, few?}] ถ้าไม่ส่ง few มา คิดจาก attempts */
  var MIN_TOPIC = 10;
  function rankTopics(list) {
    return list.map(function (x) { return Object.assign({}, x, { few: x.few === undefined ? x.attempts < MIN_TOPIC : x.few }); })
      .sort(function (a, b) {
        if (a.few !== b.few) return a.few ? 1 : -1;
        var pa = a.attempts ? a.correct / a.attempts : 2, pb = b.attempts ? b.correct / b.attempts : 2;
        return pa - pb || b.attempts - a.attempts;
      });
  }

  // ตอบถึงครึ่งของชุดไหม (ชุดที่เปิดแล้วส่งเลยไม่ควรใช้วัดผล)
  function halfDone(a) {
    var s = a.scores || {}, total = s.total || (a.questionIds || []).length;
    return !!total && ((s.correct || 0) + (s.wrong || 0)) * 2 >= total;
  }
  /* ความพร้อมจากสอบเสมือนจริงล่าสุดที่ตอบถึงครึ่ง (ไม่มีใช้ครั้งล่าสุด และ partial = true) เทียบเกณฑ์ของวุฒิปัจจุบัน
     คืน {attempt, partial, subjects:[{id, score, full, need, gap}], worst} gap < 0 = ยังขาด · null = ยังไม่เคยสอบ */
  function readiness(attempts, level, config) {
    var mocks = (attempts || []).filter(function (a) { return a.mode === "mock" && a.scores && a.scores.mock; });
    if (!mocks.length) return null;
    var full = mocks.filter(halfDone), a = (full.length ? full : mocks).slice(-1)[0];
    var subjects = config.subjects.map(function (s) {
      var r = a.scores.mock.subjects[s.id];
      if (!r || !r.total) return null;
      var pct = s.passPct[level] !== undefined ? s.passPct[level] : s.passPct.bachelor, need = r.full * pct / 100;
      return { id: s.id, score: r.score, full: r.full, need: need, gap: r.score - need, per: r.full / r.total };
    }).filter(Boolean);
    var worst = subjects.slice().sort(function (x, y) { return x.gap / x.full - y.gap / y.full; })[0] || null;
    return { attempt: a, partial: !full.length, skipped: a !== mocks[mocks.length - 1], subjects: subjects, worst: worst };
  }

  /* คะแนนที่จะแสดงของชุดที่ทำไปแล้ว: ใช้คะแนนที่บันทึกตอนทำเสมอ แม้คลังถูกตัดข้อหรือแก้เฉลยภายหลัง
     questions = ข้อของชุดนั้นที่ยังมีในคลัง; removed = จำนวนข้อที่ถูกตัดไปแล้ว; rekeyed = มีข้อที่เฉลยถูกแก้หลังทำ
     ครั้งเก่าที่ไม่มีคะแนนบันทึกไว้ คิดจากคลังปัจจุบัน */
  function savedResult(attempt, questions, config) {
    var answers = attempt.answers || {}, now = tally(questions, answers), s = attempt.scores || {};
    var here = {}, removed = 0, removedAnswered = 0;
    questions.forEach(function (q) { here[q.id] = true; });
    (attempt.questionIds || []).forEach(function (id) {
      if (here[id]) return;
      removed++;
      if (answers[id] !== undefined && answers[id] !== null) removedAnswered++;
    });
    var has = typeof s.correct === "number" && typeof s.total === "number";
    var moved = function (k) { return now[k] > s[k] || (s[k] || 0) - now[k] > removedAnswered; };
    return {
      tally: has ? { correct: s.correct, wrong: s.wrong || 0, unanswered: s.unanswered || 0, total: s.total,
        noAnswerKey: s.noAnswerKey || 0, bySubject: s.bySubject || now.bySubject } : now,
      mock: attempt.mode !== "mock" ? null : (s.mock || scoreMock(questions, answers, attempt.level || "bachelor", config)),
      removed: removed,
      rekeyed: has && (moved("correct") || moved("wrong"))
    };
  }

  return { topicTotals: topicTotals, rankTopics: rankTopics, MIN_TOPIC: MIN_TOPIC, halfDone: halfDone, readiness: readiness,
    isCorrect: isCorrect, tally: tally, scoreMock: scoreMock, vsPass: vsPass, weakestTopics: weakestTopics, savedResult: savedResult };
})();
