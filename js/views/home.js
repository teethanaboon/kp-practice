/* หน้าแรก (SPEC 3.1) */
App.views.home = function (root) {
  var el = App.util.el, ui = App.ui, store = App.ctx.store, bank = App.ctx.bank;
  var settings = store.get("settings");
  ui.setTitle("");

  root.appendChild(el("h1", null, "เตรียมสอบ ก.พ. ภาค ก 2570"));

  if (!store.persistent) {
    root.appendChild(el("div", { class: "notice bad" },
      "เบราว์เซอร์นี้ไม่อนุญาตให้บันทึกข้อมูล (localStorage) ประวัติและความคืบหน้าจะหายเมื่อปิดหน้า ลองเปิดด้วย Chrome หรือ Edge"));
  }

  // นับถอยหลัง: วันสอบตามประเภทรอบ (e-Exam/Paper) + วุฒิ + ช่วงรอบที่เลือก (หรือวันที่กำหนดเอง)
  var types = App.CONFIG.examTypes;
  var examType = types.filter(function (t) { return t.id === settings.examType; })[0] || types[0];
  var sched = App.CONFIG.examSchedule[examType.id];
  var roundsFor = function (typeId, level) {
    var r = App.CONFIG.examSchedule[typeId].rounds;
    return r.all || r[level === "below_bachelor" ? "below_bachelor" : "bachelor"];
  };
  var rounds = roundsFor(examType.id, settings.level);
  var round = rounds[Math.min(settings.examRound || 0, rounds.length - 1)];
  var custom = !!settings.examCustom && /^\d{4}-\d{2}-\d{2}$/.test(settings.examDate || "");
  var examDate = custom ? settings.examDate : round.from;
  var days = App.util.daysUntil(examDate);
  var lvName = (App.CONFIG.levels.filter(function (l) { return l.id === settings.level; })[0] || {}).name || "";
  var rangeText = function (a, b) {
    if (a === b) return App.util.thaiDate(a);
    var A = App.util.thaiDate(a).split(" "), B = App.util.thaiDate(b).split(" ");
    return A[1] === B[1] ? A[0] + "–" + B.join(" ") : App.util.thaiDate(a) + " – " + App.util.thaiDate(b);
  };
  var whenText = custom ? App.util.thaiDate(examDate) + " (กำหนดเอง)"
    : (round.label ? round.label + " · " : "") + rangeText(round.from, round.to);
  var reg = sched.register, dReg = App.util.daysUntil(reg.from), dRegEnd = App.util.daysUntil(reg.to);
  var regState = dReg > 0 ? "เปิดรับสมัครในอีก " + dReg + " วัน" : dRegEnd >= 0 ? "กำลังเปิดรับสมัคร (ปิด " + App.util.thaiDate(reg.to) + ")" : "ปิดรับสมัครแล้ว";
  var editBox = el("div", { class: "exam-edit", style: "display:none" });
  var toggleEdit = function () { editBox.style.display = editBox.style.display === "none" ? "" : "none"; };
  var countdownCard = el("div", { class: "card" },
    el("div", { class: "countdown" },
      el("div", { class: "num" }, days >= 0 ? String(days) : "–"),
      el("div", null,
        el("div", null, days > 0 ? "วันก่อนสอบ" : days === 0 ? "วันนี้วันสอบ" : "ผ่านวันสอบแล้ว"),
        el("div", { class: "muted small" }, "สอบ" + examType.name),
        el("div", { class: "muted small" }, whenText))),
    el("div", { class: "small", style: "margin-top:6px" }, "วุฒิ " + lvName + " · ",
      el("button", { class: "link-btn", type: "button", onclick: toggleEdit }, "เปลี่ยนวุฒิหรือรอบสอบ")),
    el("div", { class: "small muted" },
      "สมัคร" + (examType.id === "e-exam" ? " e-Exam " : "รอบกระดาษ ") + rangeText(reg.from, reg.to) + " · " + regState),
    editBox);

  // ฟอร์มเปลี่ยนวุฒิและรอบสอบ (วันสอบเปลี่ยนตามวุฒิอัตโนมัติ)
  (function () {
    var picked = examType.id, pickedLevel = settings.level, pickedRound = settings.examRound || 0;
    var roundBox = el("div");
    var customCb = el("input", { type: "checkbox", checked: custom });
    var dateIn = el("input", { type: "date", class: "online-input", style: "max-width:220px", "aria-label": "วันสอบ" });
    dateIn.value = examDate;
    function drawRounds() {
      roundBox.textContent = "";
      var rs = roundsFor(picked, pickedLevel);
      if (rs.length < 2) return;
      if (pickedRound >= rs.length) pickedRound = 0;
      roundBox.appendChild(el("div", { class: "small muted", style: "margin-top:8px" }, "ช่วงวันสอบ (วุฒิ" + App.CONFIG.levels.filter(function (l) { return l.id === pickedLevel; })[0].name + ")"));
      roundBox.appendChild(el("div", { class: "choice-chips", role: "radiogroup" }, rs.map(function (r, i) {
        return el("label", { class: "chip-input" },
          el("input", { type: "radio", name: "examRound", checked: i === pickedRound, onchange: function () { pickedRound = i; } }),
          el("span", null, r.label + " " + rangeText(r.from, r.to)));
      })));
    }
    editBox.appendChild(el("div", { class: "small muted", style: "margin-top:8px" }, "วุฒิที่ใช้สมัคร (ใช้เลือกเกณฑ์ผ่าน)"));
    editBox.appendChild(el("div", { class: "choice-chips", role: "radiogroup" }, App.CONFIG.levels.map(function (lv) {
      return el("label", { class: "chip-input" },
        el("input", { type: "radio", name: "level", value: lv.id, checked: lv.id === pickedLevel, onchange: function () { pickedLevel = lv.id; pickedRound = 0; drawRounds(); } }),
        el("span", null, lv.name));
    })));
    editBox.appendChild(el("div", { class: "small muted", style: "margin-top:8px" }, "สมัครสอบรอบไหน"));
    editBox.appendChild(el("div", { class: "choice-chips", role: "radiogroup" }, types.map(function (t) {
      return el("label", { class: "chip-input" },
        el("input", { type: "radio", name: "examType", value: t.id, checked: t.id === picked,
          onchange: function () { picked = t.id; pickedRound = 0; drawRounds(); } }),
        el("span", null, t.name));
    })));
    editBox.appendChild(roundBox);
    drawRounds();
    editBox.appendChild(el("label", { class: "small", style: "display:block;margin-top:8px" }, customCb, " กำหนดวันสอบเอง (ดูจากบัตรประจำตัวสอบ)"));
    editBox.appendChild(dateIn);
    editBox.appendChild(el("div", { class: "btn-row tight" },
      el("button", { class: "btn primary small", type: "button", onclick: function () {
        if (customCb.checked && !/^\d{4}-\d{2}-\d{2}$/.test(dateIn.value)) { ui.modal({ title: "ยังไม่ได้เลือกวันสอบ", body: "เลือกวันที่สอบก่อน หรือเอาเครื่องหมาย \"กำหนดวันสอบเอง\" ออก", buttons: [{ text: "กลับไปเลือกวัน", value: "ok", primary: true }] }); return; }
        store.update("settings", function (s) {
          s.examType = picked; s.examRound = pickedRound; s.examCustom = customCb.checked;
          if (customCb.checked) s.examDate = dateIn.value;
          s.examSetAt = Date.now();
          if (s.level !== pickedLevel) { s.level = pickedLevel; s.prefsAt = Date.now(); }
          return s;
        });
        App.router.render();
      } }, "บันทึก"),
      el("button", { class: "btn small", type: "button", onclick: function () { App.router.render(); } }, "ไม่เปลี่ยน")));
  })();

  // 1) ของที่ค้างและแผนวันนี้  2) นับถอยหลัง + ความพร้อม  3) โหมด
  var exam = store.get("inProgress");
  if (exam && exam.questionIds && exam.questionIds.length) {
    root.appendChild(App.views.examPendingNotice(exam));
  }
  root.appendChild(App.views.planCard());
  var practice = store.get("practice");
  if (practice && practice.questionIds && practice.questionIds.length) {
    var done = Object.keys(practice.answers || {}).length;
    root.appendChild(el("div", { class: "notice ok" },
      el("strong", null, "มีชุดฝึกที่ยังทำไม่จบ "), "(ตอบแล้ว " + done + "/" + practice.questionIds.length + " ข้อ) ",
      el("button", { class: "btn", type: "button", style: "margin-left:8px", onclick: function () { App.views.resumeRun("practice"); } }, "ทำชุดฝึกต่อ")));
  }
  root.appendChild(el("div", { class: "grid cols-2 home-pair" }, countdownCard, readyCard()));

  // เมนูโหมด
  function modes(title, list) {
    root.appendChild(el("h2", null, title));
    root.appendChild(el("div", { class: "grid cols-3" }, list.map(function (m) {
      return el("a", { class: "mode", href: m.href }, el("strong", null, m.t), el("span", null, m.d));
    })));
  }
  modes("สอบและฝึก", [
    { href: "#/exam", t: "สอบเสมือนจริง", d: "100 ข้อ 3 ชั่วโมง คิดคะแนนเต็ม 200 ตัดสินผ่าน/ไม่ผ่าน" },
    { href: "#/rounds", t: "ข้อสอบจริงรายรอบ", d: "e-Exam / Paper 2569 และปีก่อน ๆ ทีละรอบ" },
    { href: "#/practice", t: "ฝึกรายหัวข้อ", d: "เลือกวิชา/หัวข้อ ดูเฉลยทันทีหรือตอนจบชุด" },
    { href: "#/wrongbook", t: "สมุดข้อผิด", d: "อ่านหรือฝึกซ้ำข้อที่เคยตอบผิด (" + wrongCount() + ")" },
    { href: "#/flashcards", t: "บัตรคำถาม", d: "คำถาม-คำตอบ " + App.Flash.cards(bank.questions).length + " ใบ (ข้อที่ไม่มีตัวเลือก ส่วนใหญ่กฎหมาย)" },
    { href: "#/history", t: "ประวัติ", d: "กราฟคะแนนและความแม่นยำรายหัวข้อ" }
  ]);
  modes("ตั้งค่าและข้อมูล", [
    { href: "#/settings", t: "ตั้งค่า", d: "วุฒิ ขนาดตัวอักษร ธีมมืด เสียงเตือน" },
    { href: "#/data", t: "ข้อมูลของฉัน", d: App.Online && App.Online.active ? "ซิงก์คลาวด์อัตโนมัติ · ไฟล์สำรอง · ล้างข้อมูล" : "สำรอง ย้ายเครื่อง รวมความคืบหน้าระหว่างมือถือกับคอม" },
    { href: "#/about", t: "เกี่ยวกับ", d: "จำนวนข้อในคลัง ที่มาของข้อสอบ เครดิต" }
  ]);

  // ล่าสุด
  var attempts = store.get("attempts").slice(-5).reverse();
  if (attempts.length) {
    root.appendChild(el("h2", null, "ทำล่าสุด"));
    root.appendChild(el("div", { class: "card tight" }, el("div", { class: "table-wrap" }, el("table", null,
      el("tbody", null, attempts.map(function (a) {
        var s = a.scores || {};
        return el("tr", null,
          el("td", null, App.util.thaiDateTime(a.finishedAt)),
          el("td", null, a.daily ? "แผนวันนี้" : a.mode === "practice" ? "ฝึกรายหัวข้อ" : a.mode === "mock" ? "สอบเสมือนจริง" : a.mode === "round" ? "ข้อสอบรายรอบ" : a.mode),
          el("td", { class: "num" }, a.mode === "mock" && s.mock ? App.util.fmtNum(s.mock.total) + "/" + s.mock.full + (a.pass ? " ผ่าน" : " ไม่ผ่าน")
            : (s.correct || 0) + "/" + (s.total || 0)),
          el("td", null, el("a", { href: "#/review/" + a.id }, "ดูเฉลย")));
      }))))));
  }

  /* ความพร้อม: คะแนนสอบเสมือนจริงล่าสุดแยกวิชาเทียบเกณฑ์ + วิชาที่ห่างเกณฑ์มากที่สุด */
  function readyCard() {
    var r = App.Scoring.readiness(store.get("attempts"), settings.level, App.CONFIG), fmt = App.util.fmtNum;
    var card = el("div", { class: "card ready-card" }, el("h2", null, "ความพร้อม"));
    if (!r) {
      card.appendChild(el("p", null, "ยังไม่เคยสอบเสมือนจริง ลองสักชุดเพื่อดูว่าวิชาไหนยังห่างเกณฑ์"));
      card.appendChild(el("p", { class: "small muted" }, passLine(settings.level)));
      card.appendChild(el("a", { class: "btn", href: "#/exam" }, "ไปหน้าสอบเสมือนจริง"));
      return card;
    }
    card.appendChild(el("div", { class: "small muted" }, "สอบเสมือนจริงล่าสุด" + (r.skipped ? "ที่ตอบถึงครึ่ง " : " ") + App.util.thaiDate(r.attempt.finishedAt) + " · ",
      el("a", { href: "#/review/" + r.attempt.id }, "ดูผล")));
    if (r.partial) card.appendChild(el("p", { class: "small warn-text" }, "ชุดนี้ตอบไม่ถึงครึ่ง คะแนนจึงยังบอกความพร้อมจริงไม่ได้"));
    r.subjects.forEach(function (s) {
      var ok = s.gap >= -1e-9;
      card.appendChild(el("div", { class: "ready-row" },
        el("span", null, ui.subjectName(s.id, true)),
        el("div", { class: "bar pace-bar " + (ok ? "high" : "low"), "aria-hidden": "true" }, el("i", { style: "width:" + Math.round(s.score / s.full * 100) + "%" }),
          el("b", { style: "left:" + s.need / s.full * 100 + "%", title: "เกณฑ์ " + fmt(s.need) })),
        el("span", { class: "small nowrap" + (ok ? " ok-text" : " bad-text") }, fmt(s.score) + "/" + s.full + (ok ? " ถึงเกณฑ์" : " เกณฑ์ " + fmt(s.need)))));
    });
    var w = r.worst;
    if (w) card.appendChild(el("p", { class: "small" }, w.gap < -1e-9
      ? ["ห่างเกณฑ์มากที่สุด: ", el("strong", null, ui.subjectName(w.id, true)), " ขาดอีก " + fmt(-w.gap) + " คะแนน (ราว " + Math.ceil(-w.gap / w.per - 1e-9) + " ข้อ) ",
        el("button", { class: "link-btn", type: "button", onclick: function () { ui.trainTopics(w.id, []); } }, "ฝึกวิชานี้")]
      : ["ถึงเกณฑ์ทุกวิชา วิชาที่ปริ่มที่สุดคือ ", el("strong", null, ui.subjectName(w.id, true)), " เกินเกณฑ์ " + fmt(w.gap) + " คะแนน"]));
    return card;
  }

  function wrongCount() {
    var w = ui.wrongCount();
    return w.shown + " ข้อ" + (w.hidden ? " ไม่รวมที่ซ่อนไว้ " + w.hidden + " ข้อ" : "");
  }

  function passLine(level) {
    return "เกณฑ์ผ่าน: " + App.CONFIG.subjects.map(function (s) { return s.short + " " + s.passPct[level] + "%"; }).join(" · ") +
      " (ต้องผ่านทุกวิชา)";
  }
};
