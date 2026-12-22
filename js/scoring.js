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

  return { isCorrect: isCorrect, tally: tally, scoreMock: scoreMock, weakestTopics: weakestTopics };
})();
