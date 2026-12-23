/* สอบเสมือนจริง (SPEC 3.2) #/exam, #/exam/run และข้อสอบจริงรายรอบ (SPEC 3.3) #/rounds
   สถานะที่ยังไม่ส่งเก็บใน store key "inProgress" (ดู js/exam.js) */
(function () {
  var el = App.util.el;
  App.state = App.state || {};

  function subjectsOf() { return App.CONFIG.subjects; }

  function online() { return !!(App.Online && App.Online.active); }
  function whereText() {
    return online() ? "การสอบที่พักไว้ซิงก์ขึ้นคลาวด์ ทำต่อที่เครื่องอื่นได้ โดยล็อกอินบัญชีเดียวกัน"
      : "การสอบที่พักไว้เก็บในเครื่องนี้เท่านั้น ต้องกลับมาทำต่อที่เครื่องและเบราว์เซอร์เดิม";
  }
  function pendingNotice(cur, extra) {
    cur = App.Exam.settle(cur, App.Exam.device());
    var sm = App.Exam.summary(cur), rem = App.Exam.remaining(cur, Date.now());
    return el("div", { class: "notice ok" },
      el("strong", null, (cur.pausedAt ? "⏸ พักไว้: " : "") + (cur.mode === "round" ? "ข้อสอบรายรอบที่ยังทำไม่จบ " : "การสอบเสมือนจริงที่ยังไม่ส่ง ")),
      "(ตอบแล้ว " + sm.answered + "/" + sm.total + " ข้อ" +
        (rem !== null ? " · เวลาเหลือ " + App.Timer.format(rem) + (cur.pausedAt ? " หยุดนับอยู่" : "") : "") + ") ",
      el("button", { class: "btn primary", type: "button", style: "margin-left:8px", onclick: resumeExam }, "ทำต่อ"), extra || null,
      cur.elsewhere ? el("div", { class: "small muted" }, "ทำค้างไว้ที่อีกเครื่อง · บันทึกล่าสุด " + App.util.thaiDateTime(App.Exam.savedOf(cur))) : null);
  }
  var resuming = false;
  async function resumeExam() {
    if (resuming) return;
    resuming = true;
    try { await doResume(); } finally { resuming = false; }
  }
  async function doResume() {
    var store = App.ctx.store, dev = App.Exam.device();
    // ดึงล่าสุดก่อน เผื่อทำต่อที่เครื่องอื่นไปแล้ว (เน็ตช้า/ไม่มีเน็ต ไม่รอเกิน 6 วินาที)
    if (online()) await Promise.race([App.Online.refresh(true), new Promise(function (r) { setTimeout(r, 6000); })]);
    var s = App.Exam.settle(store.get("inProgress"), dev);
    if (!s) { App.router.render(); return; }
    if (s.running && Date.now() - App.Exam.savedOf(s) < 3 * 60000 &&
      !await App.ui.ask("ย้ายมาทำต่อที่เครื่องนี้?", "การสอบนี้เพิ่งเปิดทำอยู่ที่อีกเครื่อง ถ้าทำต่อที่นี่ เครื่องเดิมจะหยุดเอง คำตอบที่ซิงก์แล้วมาครบ", "ทำต่อที่เครื่องนี้", false, "ให้เครื่องเดิมทำต่อ")) return;
    s = App.Exam.claim(App.Exam.resume(s, Date.now()), dev, Date.now());
    store.set("inProgress", s);
    App.Exam.beat(s.id, Date.now());
    if (online()) App.Online.syncNow();
    if (location.hash === "#/exam/run") App.router.render(); else location.hash = "#/exam/run";
  }
  App.views.examPendingNotice = pendingNotice;

  /* ---------- หน้าเริ่มสอบเสมือนจริง ---------- */
  App.views.examSetup = function (root) {
    var ui = App.ui, store = App.ctx.store, bank = App.ctx.bank;
    var settings = store.get("settings");
    ui.setTitle("สอบเสมือนจริง");
    root.appendChild(el("h1", null, "สอบเสมือนจริง"));

    var cur = store.get("inProgress");
    if (cur && cur.questionIds && cur.questionIds.length) {
      root.appendChild(pendingNotice(cur,
        el("button", { class: "btn danger", type: "button", style: "margin-left:8px", onclick: async function () {
          if (!await ui.ask("ทิ้งการสอบที่ค้างอยู่?", "คำตอบที่ทำไว้จะหายและไม่บันทึกเป็นประวัติ เรียกคืนไม่ได้", "ทิ้งชุดนี้", true, "เก็บไว้ก่อน")) return;
          store.dropProgress(); App.router.render();
        } }, "ทิ้งชุดนี้")));
    }

    var hasCur = !!(cur && cur.questionIds && cur.questionIds.length);
    var level = App.CONFIG.levels.filter(function (l) { return l.id === settings.level; })[0];
    var pool = App.Exam.checkPool(bank.questions, App.CONFIG, settings.mockOrigins);
    root.appendChild(el("div", { class: "card" },
      el("button", { class: "btn big" + (hasCur ? "" : " primary"), type: "button", disabled: pool.every(function (p) { return !p.have; }), onclick: async function () {
        if (hasCur && !await ui.ask("เริ่มชุดใหม่?", "มีการสอบที่ค้างอยู่ ถ้าเริ่มชุดใหม่ ชุดเดิมและคำตอบที่ทำไว้จะหายและไม่บันทึกเป็นประวัติ",
          "ทิ้งชุดเดิม เริ่มชุดใหม่", true, "เก็บชุดเดิมไว้")) return;
        var st = App.Exam.createMock(bank.questions, App.CONFIG, { origins: settings.mockOrigins, attempts: store.get("attempts") });
        store.dropProgress();
        store.set("inProgress", App.Exam.claim(st, App.Exam.device(), Date.now()));
        App.state.scratch = "";
        location.hash = "#/exam/run";
      } }, hasCur ? "เริ่มสอบชุดใหม่ (3 ชั่วโมง)" : "เริ่มสอบ (3 ชั่วโมง)"),
      el("ul", { class: "exam-brief" },
        el("li", null, "100 ข้อ 3 ชั่วโมง เต็ม 200 คะแนน ไม่หักคะแนนข้อผิด · ดูเฉลยได้หลังส่ง"),
        el("li", null, "เกณฑ์ผ่าน" + (level ? "วุฒิ " + level.name : "") + ": " +
          subjectsOf().map(function (s) { return s.short + " " + s.passPct[settings.level] + "%"; }).join(" · ") + " (ต้องผ่านทุกวิชา) ",
          el("a", { href: "#/settings" }, "เปลี่ยนวุฒิ")),
        el("li", null, "พักได้ เวลาหยุดนับและคำตอบไม่หาย" + (online() ? " ทำต่อเครื่องอื่นได้" : "") + " · หมดเวลาแล้วส่งให้อัตโนมัติ"))));
    pool.filter(function (p) { return p.short; }).forEach(function (p) {
      var s = subjectsOf().filter(function (x) { return x.id === p.subject; })[0];
      root.appendChild(el("div", { class: "notice warn" },
        "คลัง" + s.short + "มี " + p.have + " ข้อ ไม่ถึง " + p.need + " ข้อ ชุดนี้จะมี" + s.short + " " + p.have +
        " ข้อ และคิดคะแนนเทียบเป็นเต็ม " + s.fullScore));
    });

    // ผังข้อสอบ: จำนวนข้อต่อหัวข้อ และจำนวนที่สุ่มได้ในคลัง (พับไว้)
    var fold = el("details", { class: "fold card tight" }, el("summary", null, "ดูผังข้อสอบ"));
    root.appendChild(fold);
    fold.appendChild(ui.keyHint([["F", "ทำเครื่องหมาย"]]));
    fold.appendChild(el("p", { class: "small muted" }, "จัดชุดตามหลักสูตรการสอบ ก.พ. 2570: คิดวิเคราะห์ 50 (คณิต 35 + ไทย 15) · อังกฤษ 25 · กฎหมาย 25"));
    var bp = App.CONFIG.blueprint || [];
    if (bp.length) {
      var have = {};
      bank.questions.forEach(function (q) {
        if (!App.Picker.isMockEligible(q, settings.mockOrigins, App.CONFIG)) return;
        var b = App.Picker.bucketOf(q, App.CONFIG);
        if (b) have[b] = (have[b] || 0) + 1;
      });
      var lastSec = null;
      fold.appendChild(el("div", { class: "table-wrap" }, el("table", null,
        el("thead", null, el("tr", null, el("th", null, "วิชา / หัวข้อ"), el("th", { class: "num" }, "ข้อในชุดสอบ"), el("th", { class: "num" }, "สุ่มได้ในคลัง"))),
        el("tbody", null, bp.map(function (b) {
          var head = (b.section || ui.subjectName(b.subject, true));
          var rows = [];
          if (head !== lastSec) {
            lastSec = head;
            rows.push(el("tr", null, el("td", { colspan: "3" }, el("strong", null, head))));
          }
          var h = have[b.id] || 0;
          rows.push(el("tr", null, el("td", null, "· " + b.name), el("td", { class: "num" }, b.n),
            el("td", { class: "num" }, h < b.n ? el("span", { class: "badge warn", title: "คลังไม่พอ จะเติมด้วยข้ออื่นในวิชาเดียวกัน" }, h + " (ไม่พอ)") : String(h))));
          return rows;
        })))));
      var lack = bp.filter(function (b) { return (have[b.id] || 0) < b.n; });
      if (lack.length) fold.appendChild(el("p", { class: "small muted" },
        "หัวข้อที่คลังยังไม่พอ (" + lack.map(function (b) { return b.name; }).join(", ") + ") จะเติมด้วยข้ออื่นในวิชาเดียวกันให้ครบจำนวน"));
    }
    fold.appendChild(el("div", { class: "table-wrap" }, el("table", null,
      el("thead", null, el("tr", null, el("th", null, "วิชา"), el("th", { class: "num" }, "ข้อที่สุ่มได้ในคลัง"), el("th", { class: "num" }, "ชุดสอบใช้"))),
      el("tbody", null, pool.map(function (p) {
        return el("tr", null, el("td", null, ui.subjectName(p.subject)), el("td", { class: "num" }, p.have), el("td", { class: "num" }, p.need));
      })))));
    var o = settings.mockOrigins;
    fold.appendChild(el("p", { class: "small muted" }, "ใช้ข้อที่เฉลยมาจากต้นทาง" +
      (o.claude_high ? " + เฉลยที่ Claude คิดเอง (มั่นใจสูง)" : "") + (o.claude_medium ? " + (มั่นใจกลาง)" : "") + (o.claude_low ? " + (มั่นใจต่ำ)" : "") +
      " · ไม่ใช้ข้อที่โจทย์/ตัวเลือกในต้นฉบับผิด ข้อที่มีไม่ถึง 4 ตัวเลือก และข้อซ้ำ (ปรับได้ที่ ", el("a", { href: "#/settings" }, "ตั้งค่า"), ")"));

    root.appendChild(el("div", { class: "btn-row" },
      el("a", { class: "btn", href: "#/rounds" }, "ข้อสอบจริงรายรอบ"),
      el("a", { class: "btn", href: "#/history" }, "ประวัติ")));
  };

  /* ---------- หน้าทำข้อสอบ (ใช้ทั้งสอบเสมือนจริงและรายรอบ) ---------- */
  App.views.examRun = function (root) {
    var ui = App.ui, store = App.ctx.store, bank = App.ctx.bank;
    var s = App.Exam.settle(store.get("inProgress"), App.Exam.device());
    var settings = store.get("settings");
    ui.setTitle(s && s.mode === "round" ? "ข้อสอบจริงรายรอบ" : "กำลังสอบ");
    if (!s || !s.questionIds || !s.questionIds.length) {
      root.appendChild(el("div", { class: "empty" }, "ไม่มีการสอบที่ค้างอยู่ ",
        el("a", { href: "#/exam" }, "เริ่มสอบเสมือนจริง"), " หรือ ", el("a", { href: "#/rounds" }, "ทำข้อสอบจริงรายรอบ")));
      return;
    }
    if (s.pausedAt) {   // พักอยู่: ไม่แสดงโจทย์ เวลาไม่เดินจนกว่าจะกดทำต่อ
      var ps = App.Exam.summary(s), prem = App.Exam.remaining(s, Date.now());
      ui.setTitle("พักสอบ");
      root.appendChild(el("div", { class: "card pause-card" },
        el("h1", null, "⏸ พักสอบอยู่"),
        s.elsewhere ? el("p", { class: "notice warn" }, (s.running ? "การสอบนี้เปิดทำอยู่ที่อีกเครื่อง" : "การสอบนี้พักไว้ที่อีกเครื่อง") +
          " (บันทึกล่าสุด " + App.util.thaiDateTime(App.Exam.savedOf(s)) + ") กดทำต่อเพื่อย้ายมาทำที่เครื่องนี้")
          : s.autoPaused ? el("p", { class: "notice warn" }, "หน้าสอบถูกปิดหรือรีเฟรช ระบบจึงพักสอบและหยุดเวลาให้อัตโนมัติ") : null,
        prem !== null ? el("div", { class: "pause-time" }, App.Timer.format(prem)) : null,
        prem !== null ? el("p", { class: "muted" }, "เวลาเหลือ · หยุดนับอยู่") : null,
        el("p", null, "ตอบแล้ว " + ps.answered + "/" + ps.total + " ข้อ · คำตอบยังอยู่ครบ"),
        el("p", { class: "small muted" }, whereText()),
        el("div", { class: "btn-row" },
          el("button", { class: "btn primary", type: "button", onclick: resumeExam }, prem !== null ? "ทำต่อ (เริ่มนับเวลาต่อ)" : "ทำต่อ"),
          el("a", { class: "btn", href: "#/" }, "หน้าแรก"))));
      return;
    }

    s.answers = s.answers || {}; s.flagged = s.flagged || {}; s.warned = s.warned || {};
    var qs = s.questionIds.map(bank.get).filter(Boolean);
    // ข้อที่ถูกตัดจากคลังระหว่างพักสอบ: เอาออกจากชุดด้วย ให้จำนวนข้อบนจอตรงกับที่ทำได้จริง
    if (qs.length && qs.length < s.questionIds.length) s.questionIds = qs.map(function (x) { return x.id; });
    if (!qs.length) { store.dropProgress(); location.hash = "#/exam"; return; }
    s.current = Math.max(0, Math.min(s.current || 0, qs.length - 1));

    if (App.Timer.isTimeUp(s.endAt, Date.now())) { finish(true); return; }

    // โหมดสอบ: ซ่อนเมนู และถามก่อนออกทุกทาง (โลโก้ ลิงก์ ปุ่มย้อนกลับ)
    document.body.classList.add("in-exam");
    App.router.onLeave(function () { document.body.classList.remove("in-exam"); });
    App.router.setGuard(pauseAsk);
    App.Exam.beat(s.id, Date.now());
    App.state.liveExam = s.id;
    App.router.onLeave(function () { App.state.liveExam = null; });
    var done = false;
    var clock = App.Pace.clock(s, qs[s.current].id);   // เวลาที่ใช้กับข้อนี้
    App.router.onLeave(clock.stop);

    function save() { clock.flush(); s.savedAt = Date.now(); store.set("inProgress", s); }
    // บันทึกเป็นระยะแม้ไม่ได้กดอะไร ให้เวลาที่ซิงก์ไปเครื่องอื่นตรง และรู้ว่ามีเครื่องอื่นรับไปทำต่อหรือยัง
    function keepAlive(now) { App.Exam.beat(s.id, now); if (now - App.Exam.savedOf(s) > 90000) save(); }
    function rerender() { save(); App.router.render(); }
    function go(i) { s.current = Math.max(0, Math.min(qs.length - 1, i)); rerender(); window.scrollTo(0, 0); }

    var q = qs[s.current];
    var sm = App.Exam.summary(s);
    var isRound = s.mode === "round";
    var setTitle = isRound ? (bank.set(s.setId) || {}).title : null;

    // แถบบน: ข้อ/ทั้งหมด วิชา ตัวจับเวลา และปุ่มที่ใช้บ่อย (ส่งคำตอบอยู่ที่นี่ ไม่ติดกับ "ข้อถัดไป")
    var isLast = s.current === qs.length - 1;
    var timerEl = el("span", { class: "timer", "aria-live": "off" }, s.endAt ? App.Timer.format(App.Timer.remainingSec(s.endAt, Date.now())) : "ไม่จับเวลา");
    var warnEl = el("div", { class: "notice warn", style: "display:none", role: "status" });
    if (App.state.scratchOpen === undefined) App.state.scratchOpen = !!settings.scratchpad;
    var sheetBtn = el("button", { class: "btn small sheet-btn", type: "button", "aria-expanded": "false", "aria-controls": "exam-nav", onclick: function () { sheet(true); } },
      "ตารางข้อ (ตอบแล้ว " + sm.answered + "/" + sm.total + ")");
    root.appendChild(el("div", { class: "runbar exam-bar" },
      el("strong", { class: "nowrap" }, (isRound ? "รายรอบ · " : "") + "ข้อ " + (s.current + 1) + "/" + qs.length),
      el("span", { class: "badge primary bar-subject" }, ui.subjectName(q.subject, true)),
      el("span", { class: "spacer" }),
      timerEl,
      el("div", { class: "bar-tools" },
        sheetBtn,
        el("button", { class: "btn small" + (App.state.scratchOpen ? " on" : ""), type: "button", "aria-pressed": App.state.scratchOpen ? "true" : "false", "aria-label": App.state.scratchOpen ? "ซ่อนกระดาษทด" : "เปิดกระดาษทด",
          onclick: function () { App.state.scratchOpen = !App.state.scratchOpen; App.state.scratchFocus = App.state.scratchOpen; App.router.render(); } }, "✎ ทด"),
        el("button", { class: "btn small pause-btn", type: "button", "aria-label": "พักสอบ", onclick: function () { pauseAsk("#/exam"); } }, "⏸ พัก"),
        el("button", { class: "btn small submit-btn" + (isLast ? " primary" : ""), type: "button", onclick: submitAsk }, "ส่งคำตอบ"))));
    root.appendChild(warnEl);
    if (isRound && s.current === 0) root.appendChild(el("p", { class: "small muted" },
      (setTitle || s.setId) + " · ข้อสอบชุดนี้เป็นข้อสอบที่ผู้สอบจำมา อาจคลาดเคลื่อน"));

    var noKey = q.answer === null || q.answer === undefined;
    var card = el("div", { class: "card" },
      s.flagged[q.id] ? el("div", null, el("span", { class: "badge warn" }, "⚑ ทำเครื่องหมายไว้ทบทวน")) : null,
      noKey ? el("div", null, el("span", { class: "badge" }, "ไม่มีเฉลย (ไม่นับคะแนน)")) : null,
      ui.questionBody(q, "ข้อ " + (s.current + 1)),
      ui.choiceList(q, { selected: s.answers[q.id], reveal: false, onPick: pick }),
      ui.reportButton(q));
    var main = el("div", { class: "exam-main" }, card);

    // กระดาษทด (ไม่บันทึก) เปิด/ปิดจากแถบบน
    if (App.state.scratchOpen) {
      var scratch = el("textarea", { class: "scratch", rows: "4", placeholder: "กระดาษทด (ไม่บันทึก)", "aria-label": "กระดาษทด",
        oninput: function (e) { App.state.scratch = e.target.value; } });
      scratch.value = App.state.scratch || "";
      main.appendChild(scratch);
    }

    main.appendChild(el("div", { class: "btn-row" },
      el("button", { class: "btn", type: "button", disabled: s.current === 0, onclick: function () { go(s.current - 1); } }, "← ข้อก่อนหน้า"),
      el("button", { class: "btn" + (s.flagged[q.id] ? " primary" : ""), type: "button", onclick: function () { App.Exam.toggleFlag(s, q.id); rerender(); } },
        s.flagged[q.id] ? "⚑ เลิกทำเครื่องหมาย" : "⚑ ทำเครื่องหมาย"),
      el("button", { class: "btn", type: "button", disabled: s.answers[q.id] === undefined, onclick: function () { App.Exam.clearAnswer(s, q.id); rerender(); } }, "ล้างคำตอบ"),
      el("span", { class: "spacer" }),
      isLast ? el("button", { class: "btn primary", type: "button", onclick: submitAsk }, "ส่งคำตอบ")
        : el("button", { class: "btn primary", type: "button", onclick: function () { go(s.current + 1); } }, "ข้อถัดไป →")));
    main.appendChild(ui.keyHint([["F", "ทำเครื่องหมาย"]]));

    // ตารางเลขข้อ แยกกลุ่มตามวิชา: จอกว้างอยู่ด้านขวา จอแคบเป็นแผ่นเปิดจากด้านล่าง
    var nav = el("div", { class: "exam-side", id: "exam-nav", role: "group", "aria-label": "ตารางเลขข้อ" });
    nav.appendChild(el("div", { class: "side-head" }, el("strong", null, "ตอบแล้ว " + sm.answered + "/" + sm.total),
      el("button", { class: "btn small sheet-close", type: "button", onclick: function () { sheet(false); } }, "✕ ปิด")));
    nav.appendChild(el("div", { class: "small muted" }, [["answered", "ตอบแล้ว"], ["flagged", "ทำเครื่องหมาย"], ["", "ยังไม่ทำ"]].map(function (l) {
      return el("span", { class: "legend-item" }, el("span", { class: "legend " + l[0] }), " " + l[1]);
    })));
    subjectsOf().forEach(function (sub) {
      var items = [];
      qs.forEach(function (x, i) { if (x.subject === sub.id) items.push({ x: x, i: i }); });
      if (!items.length) return;
      nav.appendChild(el("div", { class: "small muted", style: "margin-top:8px" }, sub.short + " (" + items.length + " ข้อ)"));
      nav.appendChild(el("div", { class: "navgrid" }, items.map(function (it) {
        var cls = [], ans = s.answers[it.x.id] !== undefined, flag = !!s.flagged[it.x.id];
        if (ans) cls.push("answered");
        if (flag) cls.push("flagged");
        if (it.i === s.current) cls.push("current");
        return el("button", { type: "button", class: cls.join(" "), onclick: function () { go(it.i); }, "aria-current": it.i === s.current ? "true" : null,
          "aria-label": "ไปข้อ " + (it.i + 1) + (ans ? " ตอบแล้ว" : " ยังไม่ตอบ") + (flag ? " ทำเครื่องหมาย" : "") }, String(it.i + 1));
      })));
    });
    var back = el("div", { class: "sheet-back", onclick: function () { sheet(false); } });
    root.appendChild(el("div", { class: "exam-layout" }, main, back, nav));
    var curBtn = nav.querySelector("button.current");
    function showCurrent() { if (curBtn) nav.scrollTop = Math.max(0, curBtn.offsetTop - nav.clientHeight / 2); }
    showCurrent();
    function sheet(open) {
      nav.classList.toggle("open", open); back.classList.toggle("open", open);
      sheetBtn.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) { showCurrent(); if (curBtn) curBtn.focus({ preventScroll: true }); } else sheetBtn.focus({ preventScroll: true });
    }
    if (App.state.scratchFocus) { App.state.scratchFocus = false; if (scratch) { scratch.focus(); scratch.scrollIntoView({ block: "nearest" }); } }

    function pick(n) { App.Exam.setAnswer(s, q.id, n); rerender(); }

    App.router.setKeyHandler(function (e) {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      var k = e.key;
      if (k === "Escape" && nav.classList.contains("open")) { e.preventDefault(); sheet(false); return; }
      if (/^[1-6]$/.test(k) && +k <= q.choices.length) { e.preventDefault(); pick(+k); }
      else if (k === "ArrowRight") { e.preventDefault(); if (s.current < qs.length - 1) go(s.current + 1); }
      else if (k === "ArrowLeft") { e.preventDefault(); if (s.current > 0) go(s.current - 1); }
      else if (k === "f" || k === "F") { e.preventDefault(); App.Exam.toggleFlag(s, q.id); rerender(); }
    });

    ui.preload(qs.slice(s.current + 1, s.current + 4));   // 3 ข้อถัดไป

    // ตัวจับเวลา: อ่านเวลาจาก endAt ทุกวินาที (ไม่สะสม tick)
    var iv;
    var leaving = function () { App.Exam.beat(s.id, Date.now()); };
    var idle = function () { keepAlive(Date.now()); };
    window.addEventListener("pagehide", leaving);
    App.router.onLeave(function () { clearInterval(iv); window.removeEventListener("pagehide", leaving); });
    if (!s.endAt) iv = setInterval(idle, 1000);
    else {
      var tick = function () {
        var now = Date.now();
        keepAlive(now);
        var rem = App.Timer.remainingSec(s.endAt, now);
        timerEl.textContent = App.Timer.format(rem);
        timerEl.classList.toggle("low", rem <= 5 * 60);
        if (App.Timer.isTimeUp(s.endAt, now)) { clearInterval(iv); finish(true); return; }
        var w = App.Timer.dueWarning(s.endAt, now, s.warned, s.durationMin);
        if (w) {
          App.Timer.WARN_MIN.forEach(function (m) { if (m >= w) s.warned[m] = true; });
          save();
          // เว็บ: Dobby หน้าตกใจเด้งมุมจอแป๊บเดียว ไม่ดันโจทย์ · ฉบับไฟล์ (ไม่มี news.js) หรือโหลดรูปไม่ได้ ใช้แถบข้อความ
          var left = function () { return Math.max(1, Math.round(App.Timer.remainingSec(s.endAt, Date.now()) / 60)); };
          if (!(App.News && App.News.timeAlert && App.News.timeAlert(left))) {
            warnEl.style.display = "";
            warnEl.textContent = "เหลือเวลาอีก " + left() + " นาที";
          }
          if (settings.sound) beep();
        }
      };
      iv = setInterval(tick, 1000);
      tick();
    }

    // ออกระหว่างสอบ = พักสอบ (หยุดเวลา คำตอบไม่หาย) target = หน้าที่จะไป
    function pauseAsk(target) {
      var x = App.Exam.summary(s), asked = Date.now();   // กดยืนยันพัก = เวลาหยุดตั้งแต่ตอนเปิดกล่องนี้
      App.ui.modal({
        title: "พักสอบและออกจากหน้านี้?",
        body: [
          el("div", { class: "notice ok" }, "คำตอบที่ทำไว้ " + x.answered + " ข้อไม่หาย" + (s.endAt ? " และเวลาจะหยุดนับตั้งแต่ตอนที่เปิดกล่องนี้" : "")),
          el("p", null, "กลับมากด \"ทำต่อ\" ได้ที่หน้าแรกหรือหน้าสอบเสมือนจริง" + (s.endAt ? " เวลาจะเริ่มนับต่อจากเดิม" : "")),
          el("p", { class: "small muted" }, whereText())
        ],
        buttons: [{ text: "พักสอบและออก", value: "pause" }, { text: "ทำข้อสอบต่อ", value: "cancel", primary: true, focus: true }]
      }).then(function (v) {
        if (v !== "pause" || done) return;
        save();
        App.Exam.pause(s, asked);
        store.set("inProgress", s);
        if (online()) App.Online.syncNow();   // ส่งขึ้นคลาวด์ทันที เผื่อไปทำต่อเครื่องอื่นเลย
        App.router.setGuard(null);
        location.hash = target === "#/exam/run" ? "#/exam" : target;
      });
    }

    // กล่องยืนยันของแอป (แทน window.confirm) บอกจำนวนข้อที่ยังไม่ได้ตอบ/ทำเครื่องหมาย และพาไปข้อนั้นได้
    function submitAsk() {
      var x = App.Exam.summary(s);
      var firstBlank = -1, firstFlag = -1;
      qs.forEach(function (qq, i) {
        if (firstBlank < 0 && s.answers[qq.id] === undefined) firstBlank = i;
        if (firstFlag < 0 && s.flagged[qq.id]) firstFlag = i;
      });
      var rem = s.endAt ? App.Timer.remainingSec(s.endAt, Date.now()) : null;
      App.ui.modal({
        title: "ส่งคำตอบและดูผล?",
        body: [
          el("div", { class: "grid cols-3 stats", style: "margin:8px 0" },
            el("div", { class: "stat" }, el("div", { class: "num" }, String(x.answered)), el("div", { class: "lbl" }, "ตอบแล้ว")),
            el("div", { class: "stat" + (x.unanswered ? " bad-text" : "") }, el("div", { class: "num" }, String(x.unanswered)), el("div", { class: "lbl" }, "ยังไม่ได้ตอบ")),
            el("div", { class: "stat" }, el("div", { class: "num" }, String(x.flagged)), el("div", { class: "lbl" }, "ทำเครื่องหมาย"))),
          x.unanswered ? el("div", { class: "notice warn" }, "ยังไม่ได้ตอบ " + x.unanswered + " จาก " + x.total + " ข้อ — ข้อที่ไม่ตอบจะได้ 0 คะแนน (ไม่หักคะแนนข้อผิด เดาได้)")
            : el("div", { class: "notice ok" }, "ตอบครบทุกข้อแล้ว"),
          rem !== null ? el("p", { class: "small muted" }, "เวลาเหลือ " + App.Timer.format(rem) + " · ส่งแล้วแก้คำตอบไม่ได้") : el("p", { class: "small muted" }, "ส่งแล้วแก้คำตอบไม่ได้")
        ],
        buttons: [
          { text: "ส่งคำตอบ", primary: true, value: "submit" },
          firstBlank >= 0 ? { text: "ไปข้อที่ยังไม่ตอบ (ข้อ " + (firstBlank + 1) + ")", value: "blank" } : null,
          firstFlag >= 0 ? { text: "ไปข้อที่ทำเครื่องหมาย (ข้อ " + (firstFlag + 1) + ")", value: "flag" } : null,
          { text: "กลับไปทำต่อ", value: "cancel", focus: true }   // กด Enter พลาดต้องไม่ส่งคำตอบ
        ]
      }).then(function (v) {
        if (v === "submit") finish(false);
        else if (v === "blank") go(firstBlank);
        else if (v === "flag") go(firstFlag);
      });
    }

    function finish(timeUp) {
      if (done) return;   // กันส่งซ้ำ (เช่น หมดเวลาขณะเปิดกล่องยืนยัน)
      done = true;
      if (clock) clock.stop();
      App.ui.closeModal();
      App.router.setGuard(null);
      var now = Date.now();
      var attempt = App.Exam.buildAttempt(s, qs, now, settings.level, App.CONFIG, timeUp);
      if (store.findAttempt(attempt.id)) attempt.id = App.util.uid(s.mode);  // ชุดเดียวกันถูกส่งจากอีกเครื่องไปแล้ว
      store.addAttempt(attempt);
      if (!store.findAttempt(attempt.id)) {  // พื้นที่เต็ม: ไม่ทิ้งคำตอบ เก็บเป็นพักสอบไว้ก่อน
        App.Exam.pause(s, now);
        store.set("inProgress", s);
        ui.modal({ title: "บันทึกผลสอบไม่สำเร็จ", body: "พื้นที่เก็บข้อมูลของเบราว์เซอร์อาจเต็ม คำตอบยังอยู่ในสถานะพักสอบ ให้ส่งออกข้อมูลและลบประวัติเก่าบางส่วน แล้วกดทำต่อเพื่อส่งอีกครั้ง" });
        location.hash = "#/data";
        return;
      }
      store.recordAnswers(qs, s.answers, now);
      store.set("inProgress", null);
      App.state.scratch = "";
      location.hash = "#/review/" + attempt.id;
    }
  };

  // เสียงเตือนสั้น ๆ (ไม่ต้องใช้ไฟล์เสียง)
  function beep() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      var ctx = new Ctx(), o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; g.gain.value = 0.08;
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 0.25);
      setTimeout(function () { ctx.close(); }, 600);
    } catch (e) { /* ไม่มีเสียงก็ไม่เป็นไร */ }
  }

  /* ---------- ข้อสอบจริงรายรอบ ---------- */
  App.views.rounds = function (root) {
    var ui = App.ui, store = App.ctx.store, bank = App.ctx.bank;
    ui.setTitle("ข้อสอบจริงรายรอบ");
    root.appendChild(el("h1", null, "ข้อสอบจริงรายรอบ"));
    root.appendChild(el("div", { class: "notice warn" },
      "ข้อสอบจริงทุกชุดเป็นข้อสอบที่ผู้สอบจำมาเขียนใหม่ ไม่ใช่ข้อสอบทางการของสำนักงาน ก.พ. และไม่ครบ 100 ข้อ จึงแสดงผลเป็นจำนวนถูกและร้อยละ ไม่ตัดสินผ่าน/ไม่ผ่าน"));
    if (!App.state.roundsTimed) App.state.roundsTimed = "timed";
    root.appendChild(el("div", { class: "choice-chips", style: "margin-bottom:12px" },
      [["timed", "จับเวลา (1.8 นาที/ข้อ)"], ["untimed", "ไม่จับเวลา"]].map(function (o) {
        return el("label", { class: "chip-input" },
          el("input", { type: "radio", name: "timed", checked: App.state.roundsTimed === o[0], onchange: function () { App.state.roundsTimed = o[0]; App.router.render(); } }),
          el("span", null, o[1]));
      })));

    var attempts = store.get("attempts");
    var sets = bank.sets.filter(function (x) { return x.kind === "real_recall"; });
    var groups = {};
    sets.forEach(function (x) {
      var key = (x.year_be || "ไม่ระบุปี") + " · " + (x.exam_format === "e-exam" ? "e-Exam" : x.exam_format === "paper" ? "Paper & Pencil" : "อื่น ๆ");
      (groups[key] = groups[key] || []).push(x);
    });
    Object.keys(groups).sort().reverse().forEach(function (key) {
      root.appendChild(el("h2", null, key));
      root.appendChild(el("div", { class: "card tight" }, el("div", { class: "table-wrap" }, el("table", null,
        el("tbody", null, groups[key].sort(function (a, b) { return (a.round || 0) - (b.round || 0) || (a.set_id < b.set_id ? -1 : 1); }).map(function (x) {
          var qs = App.Exam.roundQuestions(bank.questions, x.set_id);
          var nKey = qs.filter(function (q) { return q.answer !== null && q.answer !== undefined; }).length;
          var nClaude = qs.filter(function (q) { return q.answer_origin === "claude"; }).length;
          var last = attempts.filter(function (a) { return a.mode === "round" && a.setId === x.set_id; }).slice(-1)[0];
          var timed = App.state.roundsTimed === "timed";
          return el("tr", null,
            el("td", null, x.title, nClaude ? el("div", { class: "small muted" }, "Claude คิดเฉลยเอง " + nClaude + " ข้อ") : null,
              last ? el("div", { class: "small muted" }, "ล่าสุด " + App.util.thaiDate(last.finishedAt) + " ถูก " +
                last.scores.correct + "/" + last.scores.total + (ui.removedNote(last) ? " (" + ui.removedNote(last) + ")" : "") + " ", el("a", { href: "#/review/" + last.id }, "ดูเฉลย")) : null),
            el("td", { class: "num nowrap" }, qs.length + " ข้อ", nKey < qs.length ? el("div", { class: "small muted" }, "มีเฉลย " + nKey) : null),
            el("td", { class: "nowrap" }, el("button", { class: "btn", type: "button", disabled: !qs.length, onclick: async function () {
              var cur = store.get("inProgress");
              if (cur && cur.questionIds && cur.questionIds.length &&
                !await ui.ask("เริ่มชุดใหม่?", "มีการสอบที่ค้างอยู่ ถ้าเริ่มชุดนี้ ชุดเดิมและคำตอบที่ทำไว้จะหายและไม่บันทึกเป็นประวัติ", "ทิ้งชุดเดิม เริ่มชุดนี้", true, "เก็บชุดเดิมไว้")) return;
              store.dropProgress();
              store.set("inProgress", App.Exam.claim(App.Exam.createRound(bank.questions, x.set_id, timed, App.CONFIG), App.Exam.device(), Date.now()));
              App.state.scratch = "";
              location.hash = "#/exam/run";
            } }, "เริ่ม" + (timed && nKey ? " (" + App.Exam.roundDurationMin(nKey, App.CONFIG.targetSecPerQuestion) + " นาที)" : ""))));
        }))))));
    });
    if (!sets.length) root.appendChild(el("div", { class: "empty" }, "ยังไม่มีข้อสอบจริงในคลัง"));
  };
})();
