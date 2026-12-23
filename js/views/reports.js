/* รายการแจ้งปัญหา + ข้อที่ยืนยันเฉลยแล้ว #/reports (SPEC 3.5)
   ส่งออกเป็น reports.json ให้ Claude Code ใช้คำสั่ง /fix-reports */
App.views.reports = function (root) {
  var el = App.util.el, ui = App.ui, store = App.ctx.store, bank = App.ctx.bank;
  ui.setTitle("รายการแจ้งปัญหา");
  var rerender = function () { App.router.render(); };

  var reports = store.get("reports") || [];
  var verified = store.get("verifiedOverrides") || {};
  var verIds = Object.keys(verified).filter(function (k) { return verified[k]; });

  root.appendChild(el("h1", null, "รายการแจ้งปัญหา / ยืนยันเฉลย"));
  var online = App.Online && App.Online.active;
  root.appendChild(el("div", { class: "card" },
    el("p", null, "ข้อที่กด \"รายงานปัญหาข้อนี้\"" + (ui.canVerify() ? " หรือ \"ยืนยันเฉลยข้อนี้แล้ว\"" : "") + " ในหน้าเฉลยจะมารวมที่นี่"),
    el("ul", { class: "small" },
      el("li", null, "แอปแก้ให้อัตโนมัติทันที: แจ้ง \"เฉลยน่าจะผิด\" พร้อมเลือกเฉลยที่ถูก → เปลี่ยนเฉลย, แจ้ง \"พิมพ์ผิด\" พร้อมแก้ข้อความ → ใช้ข้อความใหม่, เหตุผลอื่น เช่น โจทย์ไม่สมบูรณ์ หรือไม่มีคำตอบที่ถูก → ซ่อนข้อนั้นไว้ก่อน"),
      el("li", null, "กด \"ลบ\" ที่รายการ = ยกเลิกการแก้ของรายการนั้น"),
      online ? el("li", null, "เวอร์ชันออนไลน์: ส่งเข้าระบบให้ผู้ดูแลตรวจและแก้ในคลัง (ไม่ต้องส่งออกไฟล์)")
        : el("li", null, "แอปออฟไลน์: กด \"ส่งออก reports.json\" แล้วให้ Claude Code ใช้คำสั่ง /fix-reports แก้ถาวรในคลัง")),
    el("div", { class: "btn-row" },
      el("button", { class: "btn primary", type: "button", disabled: !reports.length && !verIds.length, onclick: doExport },
        "ส่งออก reports.json (" + reports.length + " แจ้งปัญหา · " + verIds.length + " ยืนยัน)"),
      reports.length ? el("button", { class: "btn danger", type: "button", onclick: async function () {
        if (!await ui.ask("ลบรายการแจ้งปัญหาทั้งหมด?", reports.length + " รายการจะหาย และการแก้เฉลย/ข้อความที่มาจากรายการเหล่านี้จะถูกยกเลิก ควรส่งออกก่อน", "ลบ " + reports.length + " รายการ", true, "เก็บไว้")) return;
        if (online && App.Online.deleteReport) reports.forEach(function (r) { App.Online.deleteReport(r); });
        store.set("reports", []);
        App.Fixes.refresh();
        rerender();
      } }, "ล้างรายการแจ้งปัญหา") : null)));

  root.appendChild(el("h2", null, "แจ้งปัญหา (" + reports.length + ")"));
  if (!reports.length) root.appendChild(el("div", { class: "empty" }, "ยังไม่มีรายการ"));
  else root.appendChild(el("div", { class: "card tight" }, el("div", { class: "table-wrap" }, el("table", null,
    el("thead", null, el("tr", null, el("th", null, "ข้อ"), el("th", null, "ประเภท"), el("th", null, "รายละเอียด"), el("th", null, "เมื่อ"), el("th", null, ""))),
    el("tbody", null, reports.slice().reverse().map(function (r) {
      var q = bank.get(r.qid);
      return el("tr", null,
        el("td", null, el("div", null, q ? (q.set_title || q.set_id) + " ข้อ " + q.no : r.qid),
          el("div", { class: "small muted" }, q ? snippet(q.stem) : "ไม่พบข้อนี้ในคลังปัจจุบัน")),
        el("td", null, ui.reportTypeName(r.type),
          el("div", { class: "small" }, App.Fixes.hides(r) ? el("span", { class: "badge warn" }, "ซ่อนไว้ก่อน")
            : el("span", { class: "badge ok" }, r.answer ? "แก้เฉลยเป็นข้อ " + r.answer : "แก้ข้อความแล้ว"))),
        el("td", null, r.text || el("span", { class: "muted" }, "-")),
        el("td", { class: "nowrap small" }, App.util.thaiDateTime(r.at)),
        el("td", null, el("button", { class: "btn small danger", type: "button", onclick: function () {
          store.update("reports", function (list) {
            return list.filter(function (x) { return !(x.qid === r.qid && x.at === r.at); });
          });
          if (online && App.Online.deleteReport) App.Online.deleteReport(r);
          App.Fixes.refresh();
          rerender();
        } }, "ลบ")));
    }))))));

  root.appendChild(el("h2", null, "ยืนยันเฉลยแล้ว (" + verIds.length + ")"));
  if (!verIds.length) root.appendChild(el("div", { class: "empty" }, "ยังไม่มีข้อที่ยืนยัน"));
  else root.appendChild(el("div", { class: "card tight" }, el("div", { class: "table-wrap" }, el("table", null,
    el("tbody", null, verIds.map(function (id) {
      var q = bank.get(id);
      return el("tr", null,
        el("td", null, q ? (q.set_title || q.set_id) + " ข้อ " + q.no : id),
        el("td", { class: "small muted" }, q ? snippet(q.stem) : "ไม่พบข้อนี้ในคลังปัจจุบัน"),
        el("td", null, q && q.verified ? el("span", { class: "badge primary" }, "อยู่ในคลังแล้ว") : null),
        el("td", null, el("button", { class: "btn small", type: "button", onclick: function () {
          store.setVerified(id, false);
          rerender();
        } }, "ยกเลิก")));
    }))))));

  function snippet(s) { s = String(s || "").replace(/\s+/g, " "); return s.length > 70 ? s.slice(0, 70) + "…" : s; }

  function doExport() {
    var payload = {
      app: "ocsc-mock", version: 1, kind: "reports", exportedAt: new Date().toISOString(),
      data: { reports: store.get("reports"), verifiedOverrides: store.get("verifiedOverrides") }
    };
    var d = new Date();
    var name = "reports-" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" + pad(d.getHours()) + pad(d.getMinutes()) + ".json";
    var a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify(payload, null, 1)], { type: "application/json" })), download: name });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
};
