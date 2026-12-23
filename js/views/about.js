/* หน้าเกี่ยวกับ (SPEC 3.10) */
App.views.about = function (root) {
  var el = App.util.el, bank = App.ctx.bank;
  App.ui.setTitle("เกี่ยวกับ");
  var meta = window.QUESTION_BANK_META || {};
  var online = App.Online && App.Online.active;

  root.appendChild(el("h1", null, "เกี่ยวกับแอปนี้"));
  root.appendChild(el("div", { class: "card" },
    el("h3", { style: "margin-top:0" }, "ข้อควรรู้"),
    el("ul", null,
      el("li", null, el("strong", null, "ข้อสอบจริงทุกชุดเป็นข้อสอบที่ผู้สอบจำมาเขียนใหม่"),
        " ไม่ใช่ข้อสอบทางการของสำนักงาน ก.พ. ตัวเลข ตัวเลือก หรือเฉลยอาจคลาดเคลื่อน"),
      el("li", null, "ชุดสอบเสมือนจริง 100 ข้อ จัดตามตารางหลักสูตรการสอบ ก.พ. 2570 (คิดวิเคราะห์ 50 = คณิต 35 + ไทย 15 / อังกฤษ 25 / กฎหมาย 25 แยกตามหัวข้อ) ",
        "คะแนนเต็มและเกณฑ์ผ่านตามประกาศ ก.พ. 2570"),
      el("li", null, "ดูที่มาของเฉลยทุกข้อได้ที่ \"ที่มาของข้อนี้\" ใต้คำอธิบาย ข้อที่ Claude คิดเฉลยเองจะติดป้ายสีเหลือง \"ยังไม่ยืนยัน\" ควรตรวจกับตำราก่อนเชื่อ"),
      el("li", null, "ข้อกฎหมายบางส่วน Claude แต่งขึ้นเพื่อให้มีข้อฝึกพอ บอกไว้ใน \"ที่มาของข้อนี้\" ทุกข้อ: \"Claude แต่งจากตัวบท ไม่ใช่ข้อสอบจริง\" (อาญา ม.147–166 และ พ.ร.ฎ.บริหารกิจการบ้านเมืองที่ดี) และ \"ตัวเลือกลวง Claude แต่ง\" (แปลงจากบัตรคำถาม โจทย์กับคำตอบมาจากต้นทาง)"),
      el("li", null, "ใช้เพื่อเตรียมสอบส่วนตัวเท่านั้น ไฟล์ข้อสอบเป็นของเจ้าของต้นทาง ไม่ควรเผยแพร่แอปที่มีข้อสอบเหล่านี้ขึ้นเว็บสาธารณะ"),
      online
        ? el("li", null, "ประวัติและความคืบหน้า", el("strong", null, "ซิงก์ขึ้นคลาวด์อัตโนมัติ"), "กับบัญชีของคุณ เข้าเครื่องไหนด้วยบัญชีเดียวกันก็เห็นประวัติเดียวกัน ไม่ต้องส่งออกไฟล์ (การสอบที่ทำค้างและการตั้งค่าบางอย่างแยกตามเครื่อง)")
        : el("li", null, "แอปเวอร์ชันนี้ (เปิดจากไฟล์ในเครื่อง) เก็บประวัติในเบราว์เซอร์เครื่องนี้ ถ้าจะล้างเบราว์เซอร์หรือย้ายเครื่อง ให้ส่งออกข้อมูลเก็บไว้ก่อน (เมนู เพิ่มเติม > ข้อมูลของฉัน) — เวอร์ชันออนไลน์ซิงก์ให้อัตโนมัติ"))));

  root.appendChild(el("h2", null, "รูปแบบการสอบ (ประกาศ ก.พ. 2570)"));
  root.appendChild(el("div", { class: "card table-wrap" }, el("table", null,
    el("thead", null, el("tr", null, el("th", null, "วิชา"), el("th", { class: "num" }, "คะแนนเต็ม"),
      el("th", { class: "num" }, "ผ่าน (ต่ำกว่า ป.ตรี/ป.ตรี)"), el("th", { class: "num" }, "ผ่าน (ป.โท)"))),
    el("tbody", null, App.CONFIG.subjects.map(function (s) {
      return el("tr", null, el("td", null, s.name), el("td", { class: "num" }, s.fullScore),
        el("td", { class: "num" }, s.passPct.bachelor + "%"), el("td", { class: "num" }, s.passPct.master + "%"));
    }))),
    el("p", { class: "small muted" }, "รวม 200 คะแนน เวลา 3 ชั่วโมง ต้องผ่านทุกวิชา ไม่หักคะแนนข้อผิด")));

  root.appendChild(el("h2", null, "เครดิตแหล่งที่มา"));
  var credits = [
    "roonpii.com (หน้าแนวข้อสอบ ก.พ. 2569) และเจ้าของไฟล์ที่หน้านั้นลิงก์ไป",
    "เพจ Facebook \"คลังข้อสอบราชการ WITH ME\" (ข้อสอบจริง 2569 รูปเฉลยรายรอบ และเฉลยคณิต 225 ข้อ)",
    "board.postjung.com และผู้รวบรวมไฟล์แนวข้อสอบในโฟลเดอร์ที่แชร์",
    "Guru Academy (guruacademy.in.th/gp-exam — พี่บัส พี่เม ครูซัน ครูแบ้ง K.Bank เหินฟ้า K.Top) เอกสารไลฟ์ติวและเฉลยข้อสอบ Paper/e-Exam",
    "พี่แมง ป. (YouTube เพลย์ลิสต์ ก.พ.69) แบบทดสอบ ข้อสอบกฎหมาย และข้อสอบอังกฤษเสมือนจริง",
    "kroocool.com, Jkorpor, epstudyroom, kruwhanenglishonair, พี่บอย คณิตศาสตร์, Lemon8 (ลิงก์อ้างอิง)",
    "สำนักงาน ก.พ. (ประกาศรับสมัคร)"
  ];
  root.appendChild(el("div", { class: "card" }, el("ul", null, credits.map(function (c) { return el("li", null, c); })),
    el("p", { class: "small muted" }, "แต่ละข้อแสดงชื่อแหล่ง ชุด ไฟล์ และหน้าที่มาไว้ใน \"ที่มาของข้อนี้\" ใต้เฉลย")));

  // คลังข้อสอบ (ย้ายมาจากหน้าแรก) บอกให้ชัดว่าแต่ละจำนวนนับอะไร
  var c = bank.counts(), n = App.ui.bankCounts(), fmt = App.ui.fmtInt, dup = bank.questions.filter(function (q) { return q.duplicate_of; }).length;
  function stat(v, label) { return el("div", { class: "stat" }, el("div", { class: "num" }, fmt(v)), el("div", { class: "lbl" }, label)); }
  root.appendChild(el("h2", null, "คลังข้อสอบตอนนี้"));
  root.appendChild(el("div", { class: "card", id: "bank-now" },
    el("div", { class: "grid cols-4 stats" }, stat(n.answerable, "ข้อที่ฝึกและสอบได้ (มีตัวเลือก+เฉลย)"), stat(n.cards, "บัตรคำถาม (ไม่มีตัวเลือก)"),
      stat((c.byOrigin.source || 0) + (c.byOrigin.source_unmarked || 0), "เฉลยจากต้นทาง"), stat(c.byOrigin.claude || 0, "เฉลย Claude คิดเอง")),
    el("div", { class: "table-wrap", style: "margin-top:12px" }, el("table", null,
      el("thead", null, el("tr", null, el("th", null, "วิชา"), el("th", { class: "num" }, "ฝึกและสอบได้"), el("th", { class: "num" }, "ชุดสอบใช้"))),
      el("tbody", null, App.CONFIG.subjects.map(function (s) {
        return el("tr", null, el("td", null, s.name),
          el("td", { class: "num" }, fmt(bank.questions.filter(function (q) { return q.subject === s.id && q.format === "mcq" && q.answer !== null; }).length)),
          el("td", { class: "num" }, s.questions));
      })))),
    el("p", { class: "small muted" }, "รวมทั้งคลัง " + fmt(c.total) + " ข้อ = ฝึกและสอบได้ " + fmt(n.answerable) + " + บัตรคำถาม " + fmt(n.cards) +
      (c.total - n.answerable - n.cards > 0 ? " + บัตรที่ซ้ำกับข้ออื่น " + fmt(c.total - n.answerable - n.cards) : "") +
      (dup ? " · ในนี้มีข้อที่ซ้ำกันข้ามเล่ม " + fmt(dup) + " ข้อ ตอนฝึกและสอบนับเป็นข้อเดียว" : ""))));

  root.appendChild(el("h2", null, "รายชื่อชุดข้อสอบ"));
  root.appendChild(el("div", { class: "card" },
    el("p", null, "ชุดข้อสอบ " + bank.sets.length + " ชุด · " + c.total + " ข้อ" +
      (meta.builtAt ? " · ปรับปรุงคลังล่าสุด " + App.util.thaiDateTime(meta.builtAt) : "")),
    el("div", { class: "table-wrap" }, el("table", null,
      el("thead", null, el("tr", null, el("th", null, "ชุด"), el("th", null, "แหล่ง"), el("th", { class: "num" }, "ข้อ"))),
      el("tbody", null, bank.sets.map(function (s) {
        return el("tr", null, el("td", null, s.title),
          el("td", null, (s.sources || []).map(function (x) { return x.name; }).filter(function (v, i, arr) { return arr.indexOf(v) === i; }).join(", ")),
          el("td", { class: "num" }, (s.questions || []).length));
      }))))));
  root.appendChild(el("p", { class: "small muted" }, el("a", { href: "selftest.html" }, "ทดสอบระบบ (selftest)"),
    window.IMAGE_DATA ? null : [" · ", el("a", { href: "admin.html" }, "ตรวจคลังข้อสอบ (admin)")]));
};
