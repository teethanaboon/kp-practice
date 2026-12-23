/* หน้าผลและทบทวนเฉลย #/review/<attemptId> (SPEC 3.5) */
App.views.review = function (root, attemptId) {
  var el = App.util.el, ui = App.ui, store = App.ctx.store, bank = App.ctx.bank;
  var a = store.findAttempt(attemptId);
  ui.setTitle("ทบทวนเฉลย");
  if (!a) {
    root.appendChild(el("div", { class: "empty" }, "ไม่พบผลการทำชุดนี้ ", el("a", { href: "#/" }, "กลับหน้าแรก")));
    return;
  }
  var qs = (a.questionIds || []).map(bank.get).filter(Boolean);
  var answers = a.answers || {};
  var t = App.Scoring.tally(qs, answers);                      // จากคลังปัจจุบัน: รายหัวข้อและเฉลยรายข้อ
  var saved = App.Scoring.savedResult(a, qs, App.CONFIG), top = saved.tally;  // คะแนนที่บันทึกตอนทำ

  App.state = App.state || {};
  if (!App.state.review || App.state.review.id !== a.id) App.state.review = { id: a.id, filter: null, open: {} };
  var st = App.state.review;

  var titles = { practice: "ผลการฝึก", mock: "ผลสอบเสมือนจริง", round: "ผลข้อสอบจริงรายรอบ" };
  root.appendChild(el("h1", null, a.daily ? "ผลแผนวันนี้" : titles[a.mode] || "ผลการทำข้อสอบ"));
  root.appendChild(el("p", { class: "muted small" }, App.util.thaiDateTime(a.finishedAt) +
    (a.mode === "practice" && Array.isArray(a.times) && a.times.some(Boolean)   // ฝึก: เวลาคิดรวม ไม่นับช่วงที่เปิดค้างไว้
      ? " · เวลาคิดรวม " + App.util.formatDuration(a.times.reduce(function (n, x) { return n + (x || 0); }, 0))
      : " · ใช้เวลา " + App.util.formatDuration(a.durationSec)) +
    (a.timeLimitMin ? " จาก " + App.util.formatDuration(a.timeLimitMin * 60) : "") +
    (a.pauseCount ? " · พักสอบ " + a.pauseCount + " ครั้ง รวม " + App.util.formatDuration(a.pausedSec) + " (ไม่นับเวลา)" : "") +
    (a.mode === "round" && a.setId && bank.set(a.setId) ? " · " + bank.set(a.setId).title : "")));
  if (a.timeUp) root.appendChild(el("div", { class: "notice warn" }, "หมดเวลา ระบบส่งคำตอบให้อัตโนมัติ"));
  if (a.mode === "mock") root.appendChild(mockScoreCard(a, saved.mock));
  if (a.mode === "round") root.appendChild(roundScoreCard(top));
  if (saved.removed || saved.rekeyed) root.appendChild(el("div", { class: "notice", id: "bank-changed" },
    "คะแนนสรุปเป็นคะแนนตอนที่ทำ ไม่เปลี่ยนตามคลังข้อสอบ" +
    (saved.removed ? " · " + saved.removed + " ข้อในชุดนี้ถูกตัดออกจากคลังภายหลัง จึงไม่แสดงในเฉลยรายข้อและรายหัวข้อ" : "") +
    (saved.rekeyed ? " · มีข้อที่แก้เฉลยภายหลัง เฉลยรายข้อด้านล่างใช้เฉลยล่าสุด" : "")));

  // สรุป — ร้อยละถูกและเวลาเฉลี่ยคิดจากข้อที่ตอบเท่านั้น ข้อที่ข้ามแยกไว้ต่างหาก
  var answered = top.correct + top.wrong;
  var times = App.Pace.unpack(a);   // เวลารายข้อ (ครั้งเก่าไม่มี)
  var pace = times ? App.Pace.summary(qs, answers, times) : null;
  var avgSec = answered ? (pace && t.correct + t.wrong ? pace.sec / (t.correct + t.wrong) : a.durationSec / answered) : 0;
  var target = App.CONFIG.targetSecPerQuestion;
  var enough = answered >= Math.max(5, Math.ceil(top.total / 2));  // ตอบมากพอจะประเมินเป้าเวลาได้
  root.appendChild(el("div", { class: "card" },
    el("div", { class: "grid cols-4 stats" },
      stat(top.correct + "/" + answered, "ตอบถูก (จากข้อที่ตอบ)"),
      stat(answered ? App.util.pct(top.correct, answered) + "%" : "–", "ความแม่นยำ"),
      stat(top.unanswered + "/" + top.total, "ไม่ได้ตอบ"),
      stat(answered ? App.util.formatDuration(avgSec) : "–", pace ? "เวลาคิดเฉลี่ย/ข้อที่ตอบ" : "เวลาเฉลี่ย/ข้อที่ตอบ")),
    !answered ? el("p", { class: "small muted", style: "text-align:center;margin-top:10px" }, "ยังไม่ได้ตอบสักข้อ") :
      !enough ? el("p", { class: "small muted", style: "text-align:center;margin-top:10px" },
        "ตอบไป " + answered + " จาก " + top.total + " ข้อ — ยังน้อยเกินไปที่จะประเมินเป้าเวลา (≈ " + App.util.formatDuration(target) + " นาที/ข้อ)") :
      el("p", { class: "small " + (avgSec > target ? "" : "muted"), style: "text-align:center;margin-top:10px" },
        "เป้าหมายในห้องสอบ ≈ " + App.util.formatDuration(target) + " นาที/ข้อ (3 ชม. 100 ข้อ) · " +
        (avgSec > target ? "ช้ากว่าเป้า ลองฝึกจับเวลาเพิ่ม" : "อยู่ในเป้า")),
    a.mode === "mock" && top.unanswered ? el("p", { class: "small muted" }, "คะแนนสอบเสมือนจริงด้านบนนับข้อที่ไม่ได้ตอบเป็น 0 ตามสนามจริง") : null,
    top.noAnswerKey ? el("p", { class: "small muted" }, "มี " + top.noAnswerKey + " ข้อที่ไม่มีเฉลย ไม่นับคะแนน") : null));

  if (pace && answered) root.appendChild(paceCard());

  // หัวข้อที่ทำสะสมทุกชุดยังไม่ถึง 10 ข้อ ติดป้าย "ข้อมูลยังน้อย" และไม่จัดว่าอ่อน
  var topicKeys = Object.keys(t.byTopic), totals = App.Scoring.topicTotals(bank.questions, store.get("qstats"));
  var ranked = App.Scoring.rankTopics(topicKeys.map(function (k) {
    var x = t.byTopic[k];
    return { key: k, correct: x.correct, attempts: x.correct + x.wrong, unanswered: x.unanswered,
      few: ((totals[k] || {}).attempts || 0) < App.Scoring.MIN_TOPIC };
  }));
  if (topicKeys.length > 1) {
    root.appendChild(el("h2", null, "ความแม่นยำรายหัวข้อ (เฉพาะข้อที่ตอบ)"));
    root.appendChild(el("div", { class: "card" }, ranked.map(function (x) {
      return ui.topicRow(x, x.unanswered && x.attempts ? "ข้าม " + x.unanswered + " ข้อ" : null);
    }), ranked.some(function (x) { return x.few; }) ? el("p", { class: "small muted" }, "\"ข้อมูลยังน้อย\" = รวมทุกชุดที่เคยทำ ตอบหัวข้อนั้นยังไม่ถึง " + App.Scoring.MIN_TOPIC + " ข้อ ยังบอกไม่ได้ว่าอ่อนจริงไหม") : null));
  }

  // แผนวันนี้: บอกว่าข้อที่ผิดจะกลับมาเมื่อไร
  if (a.daily && t.wrong) root.appendChild(el("div", { class: "notice ok" },
    "ข้อที่ผิด " + t.wrong + " ข้อจะกลับมาให้ทำซ้ำในแผนวันถัดไป และเว้นห่างขึ้นเรื่อย ๆ (" + App.Plan.INTERVALS.join(", ") + " วัน) จนตอบถูกครบทุกครั้ง"));

  var claudeCount = qs.filter(function (q) { return q.answer_origin === "claude"; }).length;
  if (claudeCount) root.appendChild(el("p", { class: "small muted" },
    "ชุดนี้มี " + claudeCount + " ข้อที่ใช้เฉลยที่ Claude คิดเอง (ข้อที่ยังไม่ยืนยันมีป้ายเหลืองกำกับ)"));

  var weak = ranked.filter(function (x) { return !x.few && x.attempts >= (a.mode === "practice" ? 1 : 2) && x.correct < x.attempts; }).slice(0, 3);
  if (a.mode !== "practice" && weak.length) {
    root.appendChild(el("div", { class: "card tight" },
      el("strong", null, "หัวข้อที่อ่อนที่สุดในชุดนี้: "),
      weak.map(function (w, i) {
        var p = w.key.split("/");
        return (i ? " · " : "") + ui.topicName(p[0], p[1]) + " " + w.correct + "/" + w.attempts;
      }).join("")));
  }

  var wrongQs = qs.filter(function (q) { return status(q) === "wrong"; });
  root.appendChild(el("div", { class: "btn-row" },
    wrongQs.length ? el("button", { class: "btn", type: "button", onclick: function () { App.views.practiceWith(wrongQs, { from: a.id }); } }, "ฝึกข้อที่ผิดในชุดนี้ (" + wrongQs.length + " ข้อ)") : null,
    a.mode === "mock" ? el("a", { class: "btn primary", href: "#/exam" }, "สอบชุดใหม่") : null,
    a.mode === "round" ? el("a", { class: "btn primary", href: "#/rounds" }, "เลือกรอบอื่น") : null,
    a.daily ? el("a", { class: "btn primary", href: "#/" }, "กลับไปดูแผนวันนี้")
      : el("a", { class: "btn" + (a.mode === "practice" ? " primary" : ""), href: "#/practice" }, "ฝึกชุดใหม่"),
    a.mode !== "practice" ? el("a", { class: "btn", href: "#/history" }, "ประวัติ") : null,
    el("a", { class: "btn", href: "#/" }, "หน้าแรก")));

  // ตัวกรอง
  root.appendChild(el("h2", null, "เฉลยรายข้อ"));
  function status(q) {
    if (q.answer === null || q.answer === undefined) return "nokey";
    var x = answers[q.id];
    return x === undefined || x === null ? "unanswered" : (x === q.answer ? "correct" : "wrong");
  }
  var isTodo = function (q) { var s = status(q); return s === "wrong" || s === "unanswered"; };
  var nTodo = qs.filter(isTodo).length;
  var filters = [
    ["todo", "ผิด + ไม่ได้ตอบ", nTodo],
    ["all", "ทั้งหมด", qs.length],
    ["wrong", "ผิด", wrongQs.length],
    ["unanswered", "ไม่ได้ตอบ", qs.filter(function (q) { return status(q) === "unanswered"; }).length]
  ];
  var flaggedSet = {};
  (a.flagged || []).forEach(function (id) { flaggedSet[id] = true; });
  if ((a.flagged || []).length) filters.push(["flagged", "ทำเครื่องหมาย", qs.filter(function (q) { return flaggedSet[q.id]; }).length]);
  if (pace) [["slowOk", "⏱ ถูกแต่ช้า"], ["skip", "⏱ ควรข้ามก่อน"], ["rush", "⏱ รีบแล้วผิด"]].forEach(function (k) {
    if (pace[k[0]]) filters.push(["pace:" + k[0], k[1], pace[k[0]]]);
  });
  App.CONFIG.subjects.forEach(function (s) {
    var n = qs.filter(function (q) { return q.subject === s.id; }).length;
    if (n && n < qs.length) filters.push(["subj:" + s.id, s.short, n]);
  });
  if (!filters.some(function (f) { return f[0] === st.filter; })) st.filter = nTodo ? "todo" : "all";   // เริ่มที่ข้อที่ต้องทบทวน
  root.appendChild(el("div", { class: "tabs", role: "tablist", id: "review-tabs" }, filters.map(function (f) {
    return el("button", {
      type: "button", class: st.filter === f[0] ? "active" : "", role: "tab", "aria-selected": st.filter === f[0] ? "true" : "false",
      onclick: function () { st.filter = f[0]; App.router.render(); }
    }, f[1] + " (" + f[2] + ")");
  })));

  var shown = qs.map(function (q, i) { return { q: q, i: i }; }).filter(function (x) {
    if (st.filter === "all") return true;
    if (st.filter === "todo") return isTodo(x.q);
    if (st.filter.indexOf("subj:") === 0) return x.q.subject === st.filter.slice(5);
    if (st.filter.indexOf("pace:") === 0) return App.Pace.kind(x.q, answers[x.q.id], times[x.q.id]) === st.filter.slice(5);
    if (st.filter === "flagged") return !!flaggedSet[x.q.id];
    return status(x.q) === st.filter;
  });
  if (!shown.length) root.appendChild(el("div", { class: "empty" }, "ไม่มีข้อในกลุ่มนี้"));
  shown.forEach(function (x) {
    var q = x.q, sta = status(q), mine = answers[q.id];
    var verdict = sta === "correct" ? el("span", { class: "badge ok" }, "✓ ตอบถูก")
      : sta === "wrong" ? el("span", { class: "badge bad" }, "✗ ตอบผิด (ตอบข้อ " + mine + ")")
      : sta === "unanswered" ? el("span", { class: "badge warn" }, "ไม่ได้ตอบ")
      : el("span", { class: "badge" }, "ไม่มีเฉลย");
    root.appendChild(el("div", { class: "card" },
      el("div", { style: "float:right" }, times && times[q.id] ? el("span", { class: "badge" + (times[q.id] > target ? " warn" : "") }, "⏱ " + App.util.formatDuration(times[q.id])) : null, " ", verdict),
      ui.questionBody(q, "ข้อ " + (x.i + 1)),
      ui.choiceList(q, { selected: mine, reveal: true }),
      ui.mainBadges(q),
      explainFold(q),
      ui.reportButton(q, { reveal: true, correct: sta === "correct" })));
  });
  ui.toTop();

  // คำอธิบายพับไว้ กดเปิดทีละข้อ (สร้างตอนเปิด หน้า 100 ข้อจะได้ไม่หนัก) · เปิดไว้แล้ววาดหน้าใหม่ยังเปิดอยู่
  function explainFold(q) {
    var d = el("details", { class: "fold" }, el("summary", null, q.explanation || q.answer_text ? "ดูคำอธิบาย" : "ที่มาของข้อนี้"));
    var fill = function () { if (d.childNodes.length < 2) d.appendChild(ui.answerDetails(q, { noBadge: true, noReport: true })); };
    if (st.open[q.id]) { fill(); d.open = true; }
    d.addEventListener("toggle", function () { if (d.open) { st.open[q.id] = true; fill(); } else delete st.open[q.id]; });
    return d;
  }

  function stat(n, label) {
    return el("div", { class: "stat" }, el("div", { class: "num" }, n), el("div", { class: "lbl" }, label));
  }

  // สรุปเวลารายข้อ: กดตัวเลขเพื่อดูข้อกลุ่มนั้น
  function paceCard() {
    var fd = App.util.formatDuration, tip = [];
    function group(k, label, hint) {
      return el("button", { type: "button", class: "pace-item " + k, disabled: !pace[k], onclick: function () {
        st.filter = "pace:" + k; App.router.render();
        var tabs = document.getElementById("review-tabs"); if (tabs) tabs.scrollIntoView();
      } }, el("strong", null, pace[k] + " ข้อ"), el("span", null, label), el("small", { class: "muted" }, hint));
    }
    if (pace.skip) tip.push("ข้อที่ควรข้ามก่อนใช้เวลาไป " + fd(pace.skipSec) + " นาที เท่ากับทำข้ออื่นได้ราว " + Math.max(1, Math.round(pace.skipSec / target)) + " ข้อ ในห้องสอบให้ทำเครื่องหมายแล้วกลับมาทีหลัง");
    if (pace.slowOk) tip.push("ข้อที่ถูกแต่ช้า ให้ฝึกซ้ำจนเร็วขึ้น");
    if (pace.rush) tip.push("ข้อที่รีบแล้วผิด อ่านโจทย์ซ้ำอีกรอบก่อนตอบ");
    return el("div", { class: "card" },
      el("h2", { style: "margin-top:0" }, "เวลารายข้อ"),
      el("div", { class: "pace-row" },
        group("slowOk", "ถูกแต่ช้า", "เกิน " + fd(target) + " นาที"),
        group("skip", "ควรข้ามก่อน", "เกิน " + fd(App.Pace.skipSec()) + " นาที แล้วผิดหรือไม่ได้ตอบ"),
        group("rush", "รีบแล้วผิด", "ไม่ถึง " + App.Pace.RUSH_SEC + " วินาที")),
      el("p", { class: "small muted", style: "margin-bottom:0" }, tip.length ? tip.join(" · ") : "ไม่มีข้อที่ช้าหรือรีบผิดปกติ"));
  }

  // คะแนนสอบเสมือนจริง: รวม /200 แยก 3 วิชา พร้อมเกณฑ์ผ่านตามวุฒิ (คะแนนที่บันทึกตอนสอบ)
  function mockScoreCard(a, m) {
    var fmt = App.util.fmtNum;
    var level = App.CONFIG.levels.filter(function (l) { return l.id === a.level; })[0];
    var box = el("div", { class: "card" },
      el("div", { class: "result-head" },
        el("div", null, el("div", { class: "big-score" }, fmt(m.total), el("small", null, " / " + m.full)),
          el("div", { class: "muted small" }, "คะแนนรวม" + (m.full ? " · คิดเป็น " + fmt(m.total / m.full * 100) + "%" : ""))),
        el("div", { class: "verdict-big " + (m.pass ? "ok" : "bad") }, m.pass ? "ผ่าน" : "ไม่ผ่าน",
          el("div", { class: "small muted", style: "font-weight:400" }, "เกณฑ์วุฒิ" + (level ? level.name : "") + " · ต้องผ่านทุกวิชา"))),
      el("div", { class: "table-wrap" }, el("table", { class: "mock-table" },
        el("thead", null, el("tr", null, el("th", null, "วิชา"), el("th", { class: "num" }, "ถูก"), el("th", { class: "num" }, "คะแนน"),
          el("th", { class: "num" }, "ทำได้"), el("th", { class: "num" }, "เกณฑ์ผ่าน"), el("th", null, "ผล"))),
        el("tbody", null, App.CONFIG.subjects.map(function (s) {
          var r = m.subjects[s.id], v = App.Scoring.vsPass(r);
          return el("tr", null,
            el("td", null, s.name, r.total && r.total !== r.expected ? el("div", { class: "small muted" }, "ชุดนี้มี " + r.total + " ข้อ (ข้อละ " + fmt(r.perQuestion) + " คะแนน)") : null),
            el("td", { class: "num" }, r.correct + "/" + r.total,
              r.unanswered ? el("div", { class: "small muted" }, "ไม่ตอบ " + r.unanswered + " (นับ 0)") : null),
            el("td", { class: "num" }, fmt(r.score) + "/" + r.full),
            el("td", { class: "num vs-pass" }, v ? el("b", { class: r.pass ? "ok" : "bad" }, fmt(v.pct) + "%") : "-",
              v ? el("div", { class: "small muted" }, Math.abs(v.diff) < 0.005 ? "พอดีเกณฑ์" : (v.diff > 0 ? "เกินเกณฑ์ " : "ขาดอีก ") + fmt(Math.abs(v.diff)) + "%") : null,
              v && v.moreCorrect ? el("div", { class: "small muted" }, "(ถูกเพิ่ม " + v.moreCorrect + " ข้อ)") : null),
            el("td", { class: "num" }, fmt(r.passScore) + " (" + r.passPct + "%)"),
            el("td", null, r.pass === null ? el("span", { class: "badge" }, "ไม่มีข้อ") :
              el("span", { class: "badge " + (r.pass ? "ok" : "bad") }, r.pass ? "ผ่าน" : "ไม่ผ่าน")));
        })))));
    (a.shortfalls || []).forEach(function (sf) {
      var s = App.CONFIG.subjects.filter(function (x) { return x.id === sf.subject; })[0];
      if (s) box.appendChild(el("p", { class: "small muted" }, "คลัง" + s.short + "มีไม่ถึง " + sf.need + " ข้อ ชุดนี้มี " + sf.have + " ข้อ คิดคะแนนเทียบเป็นเต็ม " + s.fullScore));
    });
    return box;
  }

  // ข้อสอบรายรอบ: จำนวนถูกและร้อยละรายวิชา ไม่ตัดสินผ่าน/ไม่ผ่าน
  function roundScoreCard(t) {
    return el("div", { class: "card" },
      el("p", { class: "small muted" }, "ข้อสอบชุดนี้เป็นข้อสอบที่ผู้สอบจำมา อาจคลาดเคลื่อน และไม่ครบ 100 ข้อ จึงไม่ตัดสินผ่าน/ไม่ผ่าน"),
      App.CONFIG.subjects.map(function (s) {
        var b = t.bySubject[s.id];
        if (!b) return null;
        var n = b.correct + b.wrong;
        return el("div", null, n ? ui.accBar(s.name + " (เฉพาะข้อที่ตอบ)", b.correct, n) : el("div", { class: "small muted" }, s.name + ": ยังไม่ได้ตอบ"),
          b.unanswered ? el("div", { class: "small muted", style: "margin:-4px 0 6px" }, "ไม่ได้ตอบ " + b.unanswered + " จาก " + b.total + " ข้อ") : null);
      }));
  }
};
