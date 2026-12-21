/* หน้าเกี่ยวกับ (SPEC 3.10) */
App.views.about = function (root) {
  var el = App.util.el, bank = App.ctx.bank;
  App.ui.setTitle("เกี่ยวกับ");
  var meta = window.QUESTION_BANK_META || {};

  root.appendChild(el("h1", null, "เกี่ยวกับแอปนี้"));
  root.appendChild(el("div", { class: "card" },
    el("h3", { style: "margin-top:0" }, "ข้อควรรู้"),
    el("ul", null,
      el("li", null, el("strong", null, "ข้อสอบจริงทุกชุดเป็นข้อสอบที่ผู้สอบจำมาเขียนใหม่"),
        " ไม่ใช่ข้อสอบทางการของสำนักงาน ก.พ. ตัวเลข ตัวเลือก หรือเฉลยอาจคลาดเคลื่อน"),
      el("li", null, "รูปแบบชุดสอบเสมือนจริง 100 ข้อ (คิดวิเคราะห์ 50 / อังกฤษ 25 / ข้าราชการที่ดี 25) มาจากเว็บติวสอบ ",
        el("strong", null, "ไม่ได้ระบุในประกาศรับสมัคร"), " ส่วนคะแนนเต็มและเกณฑ์ผ่านมาจากประกาศ ก.พ. 2570"),
      el("li", null, "ทุกข้อมีป้ายบอกที่มาของเฉลย ข้อที่ Claude คิดเฉลยเองจะติดป้ายสีเหลือง \"ยังไม่ยืนยัน\" ควรตรวจกับตำราก่อนเชื่อ"),
      el("li", null, "ใช้เพื่อเตรียมสอบส่วนตัวเท่านั้น ไฟล์ข้อสอบเป็นของเจ้าของต้นทาง ไม่ควรเผยแพร่แอปที่มีข้อสอบเหล่านี้ขึ้นเว็บสาธารณะ"),
      el("li", null, "ประวัติและความคืบหน้าเก็บในเบราว์เซอร์เครื่องนี้ ถ้าจะล้างเบราว์เซอร์หรือย้ายเครื่อง ให้ส่งออกข้อมูลเก็บไว้ก่อน (เมนู \"ข้อมูลของฉัน\")"))));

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
    "guruacademy (ไฟล์เฉลยสด Paper 2569)",
    "kroocool.com, Jkorpor, epstudyroom, kruwhanenglishonair, พี่บอย คณิตศาสตร์, Lemon8 (ลิงก์อ้างอิง)",
    "สำนักงาน ก.พ. (ประกาศรับสมัคร)"
  ];
  root.appendChild(el("div", { class: "card" }, el("ul", null, credits.map(function (c) { return el("li", null, c); })),
    el("p", { class: "small muted" }, "แต่ละข้อแสดงชื่อแหล่ง ชุด ไฟล์ และหน้าที่มาไว้ใต้เฉลย")));

  root.appendChild(el("h2", null, "สถิติคลัง"));
  var c = bank.counts();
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
