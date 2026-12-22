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
  root.appendChild(el("div", { class: "grid cols-2" },
    el("div", { class: "card" },
      el("div", { class: "countdown" },
        el("div", { class: "num" }, days >= 0 ? String(days) : "–"),
        el("div", null,
          el("div", null, days > 0 ? "วันก่อนสอบ" : days === 0 ? "วันนี้วันสอบ" : "ผ่านวันสอบแล้ว"),
          el("div", { class: "muted small" }, "สอบ" + examType.name + (examType.id === "e-exam" && !custom ? " · วุฒิ " + lvName : "")),
          el("div", { class: "muted small" }, whenText))),
      el("div", { class: "small", style: "margin-top:6px" },
        "📝 สมัคร" + (examType.id === "e-exam" ? " e-Exam " : "รอบกระดาษ ") + rangeText(reg.from, reg.to) + " · " + regState),
      el("button", { class: "btn small ghost", type: "button", style: "margin-top:6px", onclick: function () {
        editBox.style.display = editBox.style.display === "none" ? "" : "none";
      } }, "✎ เปลี่ยนรอบสอบ"),
      editBox),
    el("div", { class: "card" },
      el("div", { class: "small muted" }, "วุฒิที่ใช้สมัคร (ใช้เลือกเกณฑ์ผ่าน)"),
      el("div", { class: "choice-chips", role: "radiogroup", style: "margin-top:6px" },
        App.CONFIG.levels.map(function (lv) {
          return el("label", { class: "chip-input" },
            el("input", {
              type: "radio", name: "level", value: lv.id, checked: settings.level === lv.id,
              onchange: function () {
                store.update("settings", function (s) { s.level = lv.id; return s; });
                App.router.render();
              }
            }),
            el("span", null, lv.name));
        })),
      el("div", { class: "small muted", style: "margin-top:6px" }, passLine(settings.level)))
  ));

  // ฟอร์มเปลี่ยนรอบสอบ (วุฒิเลือกที่การ์ดขวา วันสอบเปลี่ยนตามวุฒิอัตโนมัติ)
  (function () {
    var picked = examType.id, pickedRound = settings.examRound || 0;
    var roundBox = el("div");
    var customCb = el("input", { type: "checkbox", checked: custom });
    var dateIn = el("input", { type: "date", class: "online-input", style: "max-width:220px", "aria-label": "วันสอบ" });
    dateIn.value = examDate;
    function drawRounds() {
      roundBox.textContent = "";
      var rs = roundsFor(picked, settings.level);
      if (rs.length < 2) return;
      if (pickedRound >= rs.length) pickedRound = 0;
      roundBox.appendChild(el("div", { class: "small muted", style: "margin-top:8px" }, "ช่วงวันสอบ (วุฒิ" + lvName + ")"));
      roundBox.appendChild(el("div", { class: "choice-chips", role: "radiogroup" }, rs.map(function (r, i) {
        return el("label", { class: "chip-input" },
          el("input", { type: "radio", name: "examRound", checked: i === pickedRound, onchange: function () { pickedRound = i; } }),
          el("span", null, r.label + " " + rangeText(r.from, r.to)));
      })));
    }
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
        if (customCb.checked && !/^\d{4}-\d{2}-\d{2}$/.test(dateIn.value)) { alert("กรุณาเลือกวันที่สอบ"); return; }
        store.update("settings", function (s) {
          s.examType = picked; s.examRound = pickedRound; s.examCustom = customCb.checked;
          if (customCb.checked) s.examDate = dateIn.value;
          s.examSetAt = Date.now();
          return s;
        });
        App.router.render();
      } }, "บันทึก")));
  })();

  // ทำต่อ
  var exam = store.get("inProgress");
  if (exam && exam.questionIds && exam.questionIds.length) {
    var es = App.Exam.summary(exam);
    root.appendChild(el("div", { class: "notice ok" },
      el("strong", null, exam.mode === "round" ? "มีข้อสอบรายรอบที่ยังทำไม่จบ " : "มีการสอบเสมือนจริงที่ยังไม่ส่ง "),
      "(ตอบแล้ว " + es.answered + "/" + es.total + " ข้อ" +
        (exam.endAt ? " · เวลาเหลือ " + App.Timer.format(App.Timer.remainingSec(exam.endAt, Date.now())) : "") + ") ",
      el("a", { class: "btn primary", href: "#/exam/run", style: "margin-left:8px" }, "ทำต่อ")));
  }
  var practice = store.get("practice");
  if (practice && practice.questionIds && practice.questionIds.length) {
    var done = Object.keys(practice.answers || {}).length;
    root.appendChild(el("div", { class: "notice ok" },
      el("strong", null, "มีชุดฝึกที่ยังทำไม่จบ "), "(ตอบแล้ว " + done + "/" + practice.questionIds.length + " ข้อ) ",
      el("a", { class: "btn primary", href: "#/practice/run", style: "margin-left:8px" }, "ทำต่อ")));
  }

  // เมนูโหมด
  root.appendChild(el("h2", null, "เลือกโหมด"));
  var modes = [
    { href: "#/exam", t: "สอบเสมือนจริง", d: "100 ข้อ 3 ชั่วโมง คิดคะแนนเต็ม 200 ตัดสินผ่าน/ไม่ผ่าน" },
    { href: "#/rounds", t: "ข้อสอบจริงรายรอบ", d: "e-Exam / Paper 2569 และปีก่อน ๆ ทีละรอบ" },
    { href: "#/practice", t: "ฝึกรายหัวข้อ", d: "เลือกวิชา/หัวข้อ ดูเฉลยทันทีหรือตอนจบชุด" },
    { href: "#/wrongbook", t: "สมุดข้อผิด", d: "ฝึกเฉพาะข้อที่เคยตอบผิด (" + wrongCount() + " ข้อ)" },
    { href: "#/history", t: "ประวัติคะแนน", d: "กราฟคะแนนและหัวข้อที่อ่อน" },
    { href: "#/flashcards", t: "ทบทวนความรู้", d: "บัตรคำถาม-คำตอบ " + App.Flash.cards(bank.questions).length + " ใบ (ข้อที่ไม่มีตัวเลือก ส่วนใหญ่กฎหมาย)" },
    { href: "#/settings", t: "ตั้งค่า", d: "วุฒิ ขนาดตัวอักษร ธีมมืด เสียงเตือน" },
    { href: "#/data", t: "ข้อมูลของฉัน", d: App.Online && App.Online.active ? "ซิงก์คลาวด์อัตโนมัติ · ไฟล์สำรอง · ล้างข้อมูล" : "สำรอง ย้ายเครื่อง รวมความคืบหน้าระหว่างมือถือกับคอม" },
    { href: "#/about", t: "เกี่ยวกับ", d: "ที่มาของข้อสอบ เครดิต ข้อควรรู้" }
  ];
  root.appendChild(el("div", { class: "grid cols-3" }, modes.map(function (m) {
    return el(m.soon ? "div" : "a", { class: "mode" + (m.soon ? " soon" : ""), href: m.href || null },
      el("strong", null, m.t), el("span", null, m.d));
  })));

  // สรุปคลัง
  var c = bank.counts();
  root.appendChild(el("h2", null, "คลังข้อสอบตอนนี้"));
  var claude = c.byOrigin.claude || 0, none = c.byOrigin.none || 0;
  var src = (c.byOrigin.source || 0) + (c.byOrigin.source_unmarked || 0);
  root.appendChild(el("div", { class: "card" },
    el("div", { class: "grid cols-4 stats" },
      stat(c.total, "ข้อทั้งหมด"),
      stat(src, "เฉลยจากต้นทาง"),
      stat(claude, "เฉลย Claude คิดเอง"),
      stat(none, "ไม่มีเฉลย")),
    el("div", { class: "table-wrap", style: "margin-top:12px" }, el("table", null,
      el("thead", null, el("tr", null, el("th", null, "วิชา"), el("th", { class: "num" }, "ในคลัง"),
        el("th", { class: "num" }, "ฝึกได้ (มีตัวเลือก+เฉลย)"), el("th", { class: "num" }, "ชุดสอบต้องการ"))),
      el("tbody", null, App.CONFIG.subjects.map(function (s) {
        var all = bank.questions.filter(function (q) { return q.subject === s.id; });
        var ok = all.filter(function (q) { return q.format === "mcq" && q.answer !== null; }).length;
        return el("tr", null, el("td", null, s.name), el("td", { class: "num" }, all.length),
          el("td", { class: "num" }, ok), el("td", { class: "num" }, s.questions));
      })))),
    el("p", { class: "small muted" }, "นำเข้าแล้ว " + bank.sets.length + " ชุด · คลังยังเพิ่มอยู่เรื่อย ๆ")));

  // ล่าสุด
  var attempts = store.get("attempts").slice(-5).reverse();
  if (attempts.length) {
    root.appendChild(el("h2", null, "ทำล่าสุด"));
    root.appendChild(el("div", { class: "card tight" }, el("div", { class: "table-wrap" }, el("table", null,
      el("tbody", null, attempts.map(function (a) {
        var s = a.scores || {};
        return el("tr", null,
          el("td", null, App.util.thaiDateTime(a.finishedAt)),
          el("td", null, a.mode === "practice" ? "ฝึกรายหัวข้อ" : a.mode === "mock" ? "สอบเสมือนจริง" : a.mode === "round" ? "ข้อสอบรายรอบ" : a.mode),
          el("td", { class: "num" }, a.mode === "mock" && s.mock ? App.util.fmtNum(s.mock.total) + "/" + s.mock.full + (a.pass ? " ผ่าน" : " ไม่ผ่าน")
            : (s.correct || 0) + "/" + (s.total || 0)),
          el("td", null, el("a", { href: "#/review/" + a.id }, "ดูเฉลย")));
      }))))));
  }

  function stat(n, label) {
    return el("div", { class: "stat" }, el("div", { class: "num" }, String(n)), el("div", { class: "lbl" }, label));
  }

  function wrongCount() {
    var qs = store.get("qstats"), n = 0;
    Object.keys(qs).forEach(function (id) { var s = qs[id]; if (s && s.wrong > 0 && s.streak < 2 && bank.get(id)) n++; });
    return n;
  }

  function passLine(level) {
    return "เกณฑ์ผ่าน: " + App.CONFIG.subjects.map(function (s) { return s.short + " " + s.passPct[level] + "%"; }).join(" · ") +
      " (ต้องผ่านทุกวิชา)";
  }
};
