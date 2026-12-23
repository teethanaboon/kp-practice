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

  return { isCorrect: isCorrect, tally: tally, scoreMock: scoreMock, weakestTopics: weakestTopics, savedResult: savedResult };
})();
