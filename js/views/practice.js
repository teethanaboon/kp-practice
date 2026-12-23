/* ฝึกรายหัวข้อ (SPEC 3.4): หน้าตั้งค่า #/practice และหน้าทำ #/practice/run */
(function () {
  var el = App.util.el;

  App.state = App.state || {};
  function newForm(wrong) {
    return {
      subject: "analytical", topics: [], source: "all",
      // เฉลยที่ Claude คิดเองแบบมั่นใจกลาง/ต่ำ ปิดไว้ก่อน ผู้ใช้เลือกเปิดเองได้ (อาจผิด) · สมุดข้อผิดแสดงทุกข้อที่เคยผิด
      origins: { source: true, source_unmarked: true, claude_high: true, claude_medium: !!wrong, claude_low: !!wrong },
      onlyUnseen: false, onlyWrong: !!wrong, count: 10, custom: 15, feedback: "instant"
    };
  }
  // หน้าฝึกปกติกับสมุดข้อผิดใช้ฟอร์มแยกกัน (เปิดสมุดข้อผิดแล้วต้องไม่ค้างในหน้าฝึก)
  function form(wrong) {
    if (wrong) return App.state.wrongForm || (App.state.wrongForm = newForm(true));
    if (!App.state.practiceForm) App.state.practiceForm = newForm(false);
    if (App.state.weakTopics) {  // มาจากปุ่ม "ฝึกหัวข้อที่อ่อน" ในหน้าผล
      App.state.practiceForm.subject = App.state.weakTopics.subject;
      App.state.practiceForm.topics = App.state.weakTopics.topics;
      delete App.state.weakTopics;
    }
    return App.state.practiceForm;
  }

  App.views.practiceSetup = function (root) { setup(root, false); };
  App.views.wrongbook = function (root) { setup(root, true); };

  function setup(root, wrong) {
    var ui = App.ui, store = App.ctx.store, bank = App.ctx.bank, f = form(wrong);
    var qstats = store.get("qstats");
    ui.setTitle(wrong ? "สมุดข้อผิด" : "ฝึกรายหัวข้อ");
    var rerender = function () { App.router.render(); };

    root.appendChild(el("h1", null, wrong ? "สมุดข้อผิด" : "ฝึกรายหัวข้อ"));
    if (wrong) root.appendChild(el("p", { class: "small muted" },
      "สมุดข้อผิดรวมทุกข้อที่เคยตอบผิด ข้อจะหลุดออกเมื่อตอบถูกติดกัน 2 ครั้ง · ฝึกข้ออื่นได้ที่ ", el("a", { href: "#/practice" }, "ฝึกรายหัวข้อ")));

    var current = store.get("practice");
    if (current && current.questionIds && current.questionIds.length) {
      root.appendChild(el("div", { class: "notice warn" },
        (current.daily ? "มีแผนประจำวันที่ยังทำไม่จบ" : "มีชุดฝึกที่ยังทำไม่จบ") + " ถ้าเริ่มชุดใหม่ ชุดเดิมจะถูกยกเลิก ",
        el("a", { class: "btn", href: "#/practice/run", style: "margin-left:8px" }, "กลับไปทำต่อ")));
    }

    var base = { subject: f.subject, source: f.source, origins: f.origins, onlyUnseen: f.onlyUnseen, onlyWrong: f.onlyWrong };

    // วิชา
    var nOf = {};
    App.CONFIG.subjects.forEach(function (s) { nOf[s.id] = App.Picker.filterPractice(bank.questions, Object.assign({}, base, { subject: s.id }), qstats).length; });
    if (wrong && !nOf[f.subject]) {  // วิชานี้ไม่มีข้อผิดเหลือ → เปิดวิชาที่มีข้อผิดมากที่สุดให้เลย
      var most = App.CONFIG.subjects.slice().sort(function (a, b) { return nOf[b.id] - nOf[a.id]; })[0].id;
      if (nOf[most]) { f.subject = base.subject = most; f.topics = []; }
    }
    root.appendChild(el("fieldset", null, el("legend", null, "วิชา"),
      el("div", { class: "choice-chips" }, App.CONFIG.subjects.map(function (s) {
        var n = nOf[s.id];
        return chip("radio", "subject", f.subject === s.id, s.name, n, function () {
          f.subject = s.id; f.topics = []; rerender();
        }, wrong && !n && f.subject !== s.id);
      }))));

    // หัวข้อ
    var topics = App.TOPICS[f.subject] || [];
    root.appendChild(el("fieldset", null, el("legend", null, "หัวข้อ (ไม่เลือก = ทุกหัวข้อ)"),
      el("div", { class: "choice-chips" }, topics.map(function (t) {
        var n = App.Picker.filterPractice(bank.questions, Object.assign({}, base, { topics: [t.id] }), qstats).length;
        var on = f.topics.indexOf(t.id) >= 0;
        return chip("checkbox", "topic", on, t.name, n, function () {
          if (on) f.topics = f.topics.filter(function (x) { return x !== t.id; });
          else f.topics = f.topics.concat([t.id]);
          rerender();
        }, n === 0 && !on);
      }))));

    // ตัวกรอง
    root.appendChild(el("fieldset", null, el("legend", null, "ตัวกรอง"),
      el("div", { class: "small muted" }, "แหล่งข้อสอบ"),
      el("div", { class: "choice-chips" }, [["all", "ทั้งหมด"], ["real", "ข้อสอบจริง (จำมา)"], ["bank", "คลังแนวข้อสอบ"]].map(function (o) {
        return chip("radio", "source", f.source === o[0], o[1], null, function () { f.source = o[0]; rerender(); });
      })),
      el("div", { class: "small muted", style: "margin-top:10px" }, "ที่มาของเฉลย"),
      el("div", { class: "choice-chips" },
        chip("checkbox", "o1", f.origins.source, "เฉลยจากต้นทาง", null, function () {
          f.origins.source = f.origins.source_unmarked = !f.origins.source; rerender();
        }),
        chip("checkbox", "o2", f.origins.claude_high, "Claude คิดเอง (มั่นใจสูง)", null, function () {
          f.origins.claude_high = !f.origins.claude_high; rerender();
        }),
        chip("checkbox", "o3", f.origins.claude_medium, "⚠ Claude คิดเอง (มั่นใจกลาง/ต่ำ)", null, function () {
          f.origins.claude_medium = f.origins.claude_low = !f.origins.claude_medium; rerender();
        })),
      el("div", { class: "small " + (f.origins.claude_medium ? "warn-text" : "muted") },
        f.origins.claude_medium
          ? "⚠ เปิดอยู่: ข้อเหล่านี้ไม่มีเฉลยจากต้นทาง Claude คิดเฉลยเองแต่ไม่แน่ใจ อาจผิดได้ — อ่านคำอธิบายประกอบ และกด \"แจ้งปัญหา\" ถ้าเห็นว่าเฉลยผิด"
          : "ข้อที่ Claude คิดเฉลยเองแบบมั่นใจกลาง/ต่ำ ปิดไว้ก่อน เพราะเฉลยอาจผิด ติ๊กเพื่อเปิดเองได้"),
      wrong ? null : el("label", { class: "check", style: "margin-top:10px" },
        el("input", { type: "checkbox", checked: f.onlyUnseen, onchange: function () { f.onlyUnseen = !f.onlyUnseen; if (f.onlyUnseen) f.onlyWrong = false; rerender(); } }),
        el("span", null, "เฉพาะข้อที่ยังไม่เคยทำ")),
      wrong ? null : el("label", { class: "check" },
        el("input", { type: "checkbox", checked: f.onlyWrong, onchange: function () { f.onlyWrong = !f.onlyWrong; if (f.onlyWrong) f.onlyUnseen = false; rerender(); } }),
        el("span", null, "เฉพาะข้อที่เคยผิด (ยังไม่ถูกติดกัน 2 ครั้ง)"))));

    // จำนวนข้อ + แบบเฉลย
    var customInput = el("input", {
      type: "number", min: "1", max: "200", value: String(f.custom), "aria-label": "จำนวนข้อที่กำหนดเอง",
      // ไม่วาดหน้าใหม่ตอนพิมพ์ (ไม่งั้นคลิกปุ่มเริ่มครั้งแรกจะไม่ติด เพราะปุ่มถูกแทนที่ระหว่างคลิก)
      oninput: function (e) { f.custom = Math.max(1, Math.min(200, parseInt(e.target.value, 10) || 1)); showCount(); },
      onchange: function (e) { e.target.value = String(f.custom); }
    });
    root.appendChild(el("fieldset", null, el("legend", null, "จำนวนข้อและการเฉลย"),
      el("div", { class: "choice-chips" },
        [10, 20, 30].map(function (n) {
          return chip("radio", "count", f.count === n, n + " ข้อ", null, function () { f.count = n; rerender(); });
        }),
        chip("radio", "count", f.count === "custom", "กำหนดเอง", null, function () { f.count = "custom"; rerender(); }),
        f.count === "custom" ? customInput : null),
      el("div", { class: "choice-chips", style: "margin-top:10px" },
        chip("radio", "fb", f.feedback === "instant", "เฉลยทันทีหลังตอบ", null, function () { f.feedback = "instant"; rerender(); }),
        chip("radio", "fb", f.feedback === "end", "เฉลยตอนจบชุด", null, function () { f.feedback = "end"; rerender(); }))));

    var filters = Object.assign({}, base, { topics: f.topics });
    var pool = App.Picker.filterPractice(bank.questions, filters, qstats);
    var want = function () { return f.count === "custom" ? f.custom : f.count; };
    var short = el("span", { class: "muted" });
    var go = el("button", { class: "btn primary", type: "button", disabled: pool.length === 0, onclick: function () { start(filters, want(), f); } });
    function showCount() {
      var n = Math.min(want(), pool.length);
      short.textContent = pool.length < want() && pool.length > 0 ? " (ชุดนี้จะมี " + n + " ข้อ)" : "";
      go.textContent = "เริ่มฝึก " + (n || "") + " ข้อ";
    }
    showCount();
    root.appendChild(el("div", { class: "card tight" },
      el("div", { class: "btn-row", style: "margin:0" },
        el("span", null, "มีข้อตรงเงื่อนไข ", el("strong", null, String(pool.length)), " ข้อ", short),
        el("span", { class: "spacer" }), go)));
    if (pool.length === 0) {
      root.appendChild(el("p", { class: "muted small" }, wrong ? "ไม่มีข้อผิดค้างอยู่ตามเงื่อนไขนี้"
        : "ยังไม่มีข้อตรงเงื่อนไขนี้ในคลัง ลองเลือกหัวข้อหรือตัวกรองอื่น"));
    }
  }

  function chip(type, name, checked, label, count, onchange, disabled) {
    return el("label", { class: "chip-input" },
      el("input", { type: type, name: name, checked: !!checked, disabled: !!disabled, onchange: onchange }),
      el("span", null, label, count !== null && count !== undefined ? el("span", { class: "count" }, "(" + count + ")") : null));
  }

  async function start(filters, n, f) {
    var store = App.ctx.store, cur = store.get("practice");
    var done = cur ? Object.keys(cur.answers || {}).length : 0;
    if (done && !await App.ui.ask("เริ่มชุดใหม่?", "มีชุดฝึกที่ทำค้างไว้ (ตอบแล้ว " + done + " ข้อ) ถ้าเริ่มชุดใหม่ คำตอบชุดเดิมจะหายและไม่บันทึกเป็นประวัติ", "เริ่มชุดใหม่")) return;
    var qs = App.Picker.pickPractice(App.ctx.bank.questions, filters, n, store.get("qstats"));
    if (!qs.length) return;
    store.dropPractice();
    store.set("practice", {
      id: App.util.uid("practice"), mode: "practice", startedAt: Date.now(),
      feedback: f.feedback, filters: filters, level: store.get("settings").level,
      questionIds: qs.map(function (q) { return q.id; }), answers: {}, revealed: {}, current: 0
    });
    location.hash = "#/practice/run";
  }

  /* หน้าทำข้อสอบโหมดฝึก */
  App.views.practiceRun = function (root) {
    var ui = App.ui, store = App.ctx.store, bank = App.ctx.bank;
    var s = store.get("practice");
    ui.setTitle(s && s.daily ? "แผนวันนี้" : "กำลังฝึก");
    if (!s || !s.questionIds || !s.questionIds.length) {
      root.appendChild(el("div", { class: "empty" }, "ไม่มีชุดฝึกที่ค้างอยู่ ",
        el("a", { href: "#/practice" }, "เริ่มชุดใหม่")));
      return;
    }
    // ข้ามข้อที่หายไปจากคลังอย่างเงียบ ๆ
    var qs = s.questionIds.map(bank.get).filter(Boolean);
    if (!qs.length) { store.dropPractice(); location.hash = "#/practice"; return; }
    s.current = Math.max(0, Math.min(s.current || 0, qs.length - 1));
    s.answers = s.answers || {}; s.revealed = s.revealed || {};
    var instant = s.feedback === "instant";
    App.state.livePractice = s.id;
    App.router.onLeave(function () { App.state.livePractice = null; });

    function save() { if (clock) clock.flush(); s.savedAt = Date.now(); store.set("practice", s); }
    function go(i) { s.current = Math.max(0, Math.min(qs.length - 1, i)); save(); App.router.render(); window.scrollTo(0, 0); }

    var q = qs[s.current];
    var answered = qs.filter(function (x) { return s.answers[x.id] !== undefined; }).length;
    var selected = s.answers[q.id];
    var revealed = instant && !!s.revealed[q.id];
    // จับเวลาคิดรายข้อ (ไม่นับตอนอ่านเฉลย)
    var clock = revealed ? null : App.Pace.clock(s, q.id);
    if (clock) {
      var leaving = function () { save(); };
      window.addEventListener("pagehide", leaving);
      App.router.onLeave(function () {
        clock.stop(); window.removeEventListener("pagehide", leaving);
        var cur = store.get("practice");   // ไปเมนูอื่นกลางข้อ: เก็บเวลาไว้ (ถ้าชุดนี้ยังไม่จบ)
        if (cur && cur.id === s.id) store.set("practice", s);
      });
    }

    function pick(n) {
      if (revealed) return;
      if (!instant && s.answers[q.id] === n) delete s.answers[q.id]; // กดซ้ำ = ล้างคำตอบ
      else s.answers[q.id] = n;
      if (instant) s.revealed[q.id] = true;
      save();
      App.router.render();
    }

    root.appendChild(el("div", { class: "runbar" },
      el("strong", null, (s.daily ? "แผนวันนี้" : "ฝึก") + " · ข้อ " + (s.current + 1) + "/" + qs.length),
      el("div", { class: "progress", "aria-hidden": "true" }, el("i", { style: "width:" + Math.round(answered / qs.length * 100) + "%" })),
      el("span", { class: "small muted nowrap" }, "ตอบแล้ว " + answered)));

    var card = el("div", { class: "card" },
      (s.reviewIds || []).indexOf(q.id) >= 0 ? el("div", null, el("span", { class: "badge warn" }, "↻ เคยผิด ทบทวนซ้ำ")) : null,
      ui.questionBody(q, "ข้อ " + (s.current + 1)),
      ui.choiceList(q, { selected: selected, reveal: revealed, onPick: revealed ? null : pick }));
    if (revealed) {
      var ok = selected === q.answer;
      card.appendChild(el("div", { class: "feedback" },
        el("div", { class: "verdict " + (ok ? "ok" : "bad") }, ok ? "✓ ถูกต้อง" : "✗ ยังไม่ถูก — เฉลยคือข้อ " + q.answer),
        ui.answerDetails(q)));
    }
    root.appendChild(card);

    var isLast = s.current === qs.length - 1;
    var row = el("div", { class: "btn-row" },
      el("button", { class: "btn", type: "button", disabled: s.current === 0, onclick: function () { go(s.current - 1); } }, "← ข้อก่อนหน้า"),
      el("span", { class: "spacer" }));
    if (instant) {
      if (!isLast) row.appendChild(el("button", { class: "btn" + (revealed ? " primary" : ""), type: "button", onclick: function () { go(s.current + 1); } },
        revealed ? "ข้อถัดไป →" : "ข้าม →"));
      row.appendChild(el("button", { class: "btn" + (isLast && revealed ? " primary" : ""), type: "button", onclick: finishAsk }, "จบชุดและดูผล"));
    } else {
      if (!isLast) row.appendChild(el("button", { class: "btn primary", type: "button", onclick: function () { go(s.current + 1); } }, "ข้อถัดไป →"));
      row.appendChild(el("button", { class: "btn" + (isLast ? " primary" : ""), type: "button", onclick: finishAsk }, "ส่งคำตอบ"));
    }
    root.appendChild(row);

    // แผงเลขข้อ
    root.appendChild(el("div", { class: "navgrid", "aria-label": "เลขข้อ" }, qs.map(function (x, i) {
      var cls = [];
      if (s.answers[x.id] !== undefined) {
        if (instant && s.revealed[x.id]) cls.push(s.answers[x.id] === x.answer ? "ok" : "bad");
        else cls.push("answered");
      }
      if (i === s.current) cls.push("current");
      return el("button", { type: "button", class: cls.join(" "), onclick: function () { go(i); }, "aria-label": "ไปข้อ " + (i + 1) }, String(i + 1));
    })));

    root.appendChild(el("p", { class: "small muted" },
      "คีย์ลัด: ", el("span", { class: "kbd" }, "1"), "–", el("span", { class: "kbd" }, String(Math.max(2, q.choices.length))),
      " เลือกตัวเลือก · ", el("span", { class: "kbd" }, "←"), " ", el("span", { class: "kbd" }, "→"), " เปลี่ยนข้อ",
      instant ? [" · ", el("span", { class: "kbd" }, "Enter"), " ข้อถัดไป"] : null));

    App.router.setKeyHandler(function (e) {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      var k = e.key;
      if (/^[1-6]$/.test(k) && +k <= q.choices.length && !revealed) { e.preventDefault(); pick(+k); }
      else if (k === "ArrowRight") { e.preventDefault(); if (!isLast) go(s.current + 1); }
      else if (k === "ArrowLeft") { e.preventDefault(); go(s.current - 1); }
      else if (k === "Enter" && instant && revealed) { e.preventDefault(); if (isLast) finishAsk(); else go(s.current + 1); }
    });

    async function finishAsk() {
      var left = qs.length - answered;
      if (!answered) {   // ยังไม่ตอบสักข้อ: ไม่มีผลให้บันทึก
        if (!await ui.ask("ยกเลิกชุดนี้?", "ยังไม่ได้ตอบสักข้อ จึงไม่มีผลให้ดู ชุดนี้จะถูกยกเลิกและไม่บันทึกเป็นประวัติ", "ยกเลิกชุดนี้")) return;
        if (clock) clock.stop();
        store.dropPractice();
        location.hash = s.daily ? "#/" : "#/practice";
        return;
      }
      if (left > 0 && !await ui.ask("จบชุดนี้เลยไหม?", "ยังไม่ได้ตอบ " + left + " ข้อ", "จบชุดและดูผล")) return;
      if (store.findAttempt(s.id)) {  // กดซ้ำ หรือชุดนี้ส่งจากอีกเครื่อง/อีกแท็บไปแล้ว
        if (clock) clock.stop();
        store.set("practice", null);
        location.hash = "#/review/" + s.id;
        return;
      }
      finish();
    }

    function finish() {
      if (clock) clock.stop();
      var now = Date.now();
      var t = App.Scoring.tally(qs, s.answers), wall = Math.round((now - s.startedAt) / 1000);
      // เวลาที่ใช้ = เวลาคิดรวมทุกข้อ (เปิดค้างไว้ข้ามวันไม่นับ)
      var think = Math.round(App.Pace.totalSec(s.times));
      var attempt = {
        id: s.id, mode: "practice", feedback: s.feedback, filters: s.filters,
        startedAt: s.startedAt, finishedAt: now, durationSec: think ? Math.min(think, wall) : wall,
        level: s.level, questionIds: qs.map(function (x) { return x.id; }), answers: s.answers, flagged: [],
        times: App.Pace.pack(qs.map(function (x) { return x.id; }), s.times),
        scores: { correct: t.correct, wrong: t.wrong, unanswered: t.unanswered, total: t.total, bySubject: t.bySubject },
        pass: null
      };
      if (s.daily) { attempt.daily = s.daily; attempt.dailyGoal = s.dailyGoal; }
      store.addAttempt(attempt);
      if (!store.findAttempt(attempt.id)) return;  // บันทึกไม่ได้ (App.onSaveFail แจ้งแล้ว) ยังไม่ทิ้งชุดนี้
      store.recordAnswers(qs, s.answers, now);
      store.set("practice", null);
      location.hash = "#/review/" + attempt.id;
    }
  };
})();
