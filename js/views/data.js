/* ข้อมูลของฉัน #/data: สำรอง ย้ายเครื่อง รวมความคืบหน้าจากอีกเครื่อง (SPEC 3.8 ส่วนส่งออก/นำเข้า) */
App.views.data = function (root) {
  var el = App.util.el, store = App.ctx.store;
  App.ui.setTitle("ข้อมูลของฉัน");

  var attempts = store.get("attempts"), qstats = store.get("qstats");
  var n = App.ui.bankCounts(), fmt = App.ui.fmtInt, w = App.ui.wrongCount();

  var online = App.Online && App.Online.active;
  root.appendChild(el("h1", null, online ? "ข้อมูลของฉัน" : "ข้อมูลของฉัน (สำรอง / ย้ายเครื่อง)"));
  if (online) {
    root.appendChild(el("div", { class: "notice ok" },
      "ประวัติและความคืบหน้าซิงก์ขึ้นคลาวด์อัตโนมัติกับบัญชีนี้ (สถานะดูได้ในเมนูบัญชีมุมขวาบน) เปิดบนมือถือหรือคอมเครื่องอื่นด้วยบัญชีเดียวกันก็เห็นข้อมูลเดียวกัน ",
      el("strong", null, "ไม่ต้องส่งออก/นำเข้าไฟล์"), " — ส่วนด้านล่างใช้เมื่ออยากเก็บไฟล์สำรองไว้เอง หรือรวมข้อมูลจากแอปเวอร์ชันไฟล์ในเครื่อง"));
  }
  if (!store.persistent) {
    root.appendChild(el("div", { class: "notice bad" },
      "เบราว์เซอร์นี้บันทึกข้อมูลถาวรไม่ได้ ความคืบหน้าจะหายเมื่อปิดหน้า ก่อนปิดให้กด \"ส่งออกข้อมูล\" เก็บไว้ทุกครั้ง"));
  }
  root.appendChild(el("div", { class: "card" },
    el("div", { class: "grid cols-3 stats" },
      stat(attempts.length, "ชุดที่ทำแล้ว"),
      stat(fmt(n.seen), "ข้อที่เคยทำ จาก " + fmt(n.answerable) + " ข้อที่ฝึกและสอบได้"),
      stat(w.shown, "ข้อในสมุดข้อผิด" + (w.hidden ? " (ไม่รวมที่ซ่อนไว้ " + w.hidden + " ข้อ)" : ""))),
    n.gone ? el("p", { class: "small muted" }, "ไม่นับอีก " + fmt(n.gone) + " ข้อที่เคยทำแต่ถูกตัดออกจากคลังแล้ว") : null));

  // ส่งออก
  root.appendChild(el("h2", null, online ? "1. ส่งออกไฟล์สำรอง (ไม่บังคับ)" : "1. ส่งออกข้อมูล"));
  root.appendChild(el("div", { class: "card" },
    el("p", null, online ? "บันทึกประวัติทั้งหมดเป็นไฟล์ .json เก็บไว้เอง (ข้อมูลอยู่บนคลาวด์อยู่แล้ว)"
      : "บันทึกประวัติและความคืบหน้าทั้งหมดเป็นไฟล์ .json เก็บไว้ หรือส่งไปเปิดในอีกเครื่อง (ทางไลน์/อีเมล/Google Drive)"),
    el("div", { class: "btn-row" },
      el("button", { class: "btn primary", type: "button", onclick: doExport }, "ส่งออกข้อมูล (.json)"))));

  // นำเข้า
  var fileInput = el("input", { type: "file", accept: ".json,application/json", "aria-label": "เลือกไฟล์ข้อมูล" });
  var msg = el("div");
  root.appendChild(el("h2", null, online ? "2. นำเข้าไฟล์สำรอง" : "2. นำเข้าข้อมูลจากอีกเครื่อง"));
  root.appendChild(el("div", { class: "card" },
    el("p", null, online ? "เลือกไฟล์ที่ส่งออกจากแอป (เช่น จากแอปเวอร์ชันไฟล์ในเครื่อง) ข้อมูลที่รวมเข้ามาจะซิงก์ขึ้นคลาวด์ให้อัตโนมัติ"
      : "เลือกไฟล์ที่ส่งออกมาจากแอปนี้ แล้วเลือกวิธีนำเข้า"),
    el("p", null, fileInput),
    el("div", { class: "btn-row" },
      el("button", { class: "btn primary", type: "button", onclick: function () { doImport("merge"); } }, online ? "รวมกับข้อมูลของฉัน (แนะนำ)" : "รวมกับข้อมูลในเครื่องนี้ (แนะนำ)"),
      online ? null : el("button", { class: "btn", type: "button", onclick: function () { doImport("replace"); } }, "แทนที่ข้อมูลในเครื่องนี้ทั้งหมด")),
    el("p", { class: "small muted" }, online ? "\"รวม\" จะเพิ่มชุดที่ทำจากไฟล์เข้ามาโดยไม่ลบของเดิม"
      : "\"รวม\" จะเพิ่มชุดที่ทำจากอีกเครื่องเข้ามาโดยไม่ลบของเดิม เหมาะกับการฝึกสลับระหว่างมือถือกับคอม"),
    msg));

  // แจ้งปัญหา
  var nRep = (store.get("reports") || []).length, nVer = Object.keys(store.get("verifiedOverrides") || {}).length;
  root.appendChild(el("h2", null, "3. รายการแจ้งปัญหา / ยืนยันเฉลย"));
  root.appendChild(el("div", { class: "card" },
    el("p", null, "แจ้งปัญหาไว้ " + nRep + " รายการ · ยืนยันเฉลยแล้ว " + nVer + " ข้อ"),
    el("a", { class: "btn", href: "#/reports" }, "ดูรายการและส่งออก reports.json")));

  // ล้าง
  root.appendChild(el("h2", null, "4. ล้างข้อมูล"));
  root.appendChild(el("div", { class: "card" },
    el("p", { class: "small muted" }, online ? "ลบประวัติและความคืบหน้าทั้งหมดของบัญชีนี้ ทั้งบนคลาวด์และทุกเครื่อง (ควรส่งออกไฟล์สำรองไว้ก่อน)"
      : "ลบประวัติและความคืบหน้าทั้งหมดในเบราว์เซอร์นี้ (ควรส่งออกเก็บไว้ก่อน)"),
    el("button", { class: "btn danger", type: "button", onclick: doClear }, "ล้างข้อมูลทั้งหมด")));

  function doExport() {
    var data = JSON.stringify(store.exportAll(), null, 1);
    var d = new Date();
    var name = "ocsc-mock-backup-" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" + pad(d.getHours()) + pad(d.getMinutes()) + ".json";
    var blob = new Blob([data], { type: "application/json" });
    var a = el("a", { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function doImport(mode) {
    msg.textContent = "";
    var f = fileInput.files && fileInput.files[0];
    if (!f) { show("bad", "ยังไม่ได้เลือกไฟล์"); return; }
    var reader = new FileReader();
    reader.onload = async function () {
      var obj;
      try { obj = JSON.parse(String(reader.result).replace(/^\uFEFF/, "")); }
      catch (e) { show("bad", "อ่านไฟล์ไม่ได้: ไม่ใช่ไฟล์ JSON"); return; }
      var v = store.validateImport(obj);
      if (!v.ok) { show("bad", "ไฟล์ไม่ถูกต้อง: " + v.errors.join(", ")); return; }
      var n = (obj.data.attempts || []).length;
      if (mode === "replace" && !await App.ui.ask("แทนที่ข้อมูลในเครื่องนี้?", "ไฟล์นี้มี " + n + " ชุดที่ทำแล้ว ข้อมูลเดิมในเครื่องนี้ (" + attempts.length + " ชุด) จะหายและใช้ข้อมูลในไฟล์แทน", "ลบของเดิม ใช้ข้อมูลในไฟล์", true, "เก็บของเดิมไว้")) return;
      var r = mode === "replace" ? store.importAll(obj) : store.mergeImport(obj);
      if (r.ok) { show("ok", (mode === "replace" ? "แทนที่" : "รวม") + "ข้อมูลเรียบร้อย (ไฟล์มี " + n + " ชุด)"); setTimeout(function () { App.router.render(); }, 1200); }
      else show("bad", r.errors.join(", "));
    };
    reader.readAsText(f, "utf-8");
  }

  async function doClear() {
    if (!await App.ui.ask("ล้างข้อมูลทั้งหมด?", "ประวัติ " + attempts.length + " ชุด ความคืบหน้า และสมุดข้อผิดทั้งหมด" + (online ? "ของบัญชีนี้จะหาย ทั้งบนคลาวด์และทุกเครื่อง" : "ในเบราว์เซอร์นี้จะหาย"), "ไปขั้นยืนยัน", true, "เก็บข้อมูลไว้")) return;
    if (!await App.ui.ask("ยืนยันอีกครั้ง", "ข้อมูลจะหายถาวร ถ้ายังไม่ได้ส่งออกไฟล์สำรองไว้จะกู้คืนไม่ได้", "ลบข้อมูลทั้งหมดถาวร", true, "เก็บข้อมูลไว้")) return;
    if (online && App.Online.resetCloud) {
      App.Online.resetCloud().then(function () { App.router.render(); },
        function (e) { show("bad", "ล้างบนคลาวด์ไม่สำเร็จ: " + e.message); });
      return;
    }
    store.clearAll();
    App.router.render();
  }

  function show(kind, text) { msg.className = "notice " + kind; msg.textContent = text; }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function stat(n, label) {
    return el("div", { class: "stat" }, el("div", { class: "num" }, String(n)), el("div", { class: "lbl" }, label));
  }
};
