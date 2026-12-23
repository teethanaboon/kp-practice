/* แก้ข้อสอบอัตโนมัติตามรายการ "แจ้งปัญหา" (Tee สั่ง 21 ธ.ค. 2569)
   - เฉลยน่าจะผิด + เลือกเฉลยที่ถูก  → เปลี่ยนเฉลยเป็นข้อที่แจ้ง (answer_origin "user" แสดงป้าย "แก้ตามที่แจ้ง")
   - พิมพ์ผิด + แก้ข้อความ           → ใช้โจทย์/ตัวเลือกที่แก้
   - ปัญหาอื่นที่แก้เองไม่ได้         → ซ่อนข้อนั้นจากการฝึก/สอบ จนกว่าจะตรวจแก้ในคลัง (/fix-reports)
   ไม่แก้ไฟล์คลัง: คำนวณใหม่ทุกครั้งจากรายการแจ้ง ลบรายการแจ้ง = ยกเลิกการแก้ */
window.App = window.App || {};

App.Fixes = (function () {
  function hides(r) {
    if (r.type === "wrong_answer") return !r.answer;
    if (r.type === "typo") return !r.stem && !r.choices;
    return true; // incomplete / no_answer / image / other
  }

  function apply(bank, reports) {
    var hidden = {};
    (reports || []).slice().sort(function (a, b) { return (a.at || 0) - (b.at || 0); }).forEach(function (r) {
      var q = bank.get(r.qid);
      if (!q) return;
      var when = r.at ? new Date(r.at).toLocaleDateString("th-TH") : "";
      var extra = r.text ? " — " + r.text : "";
      if (r.type === "wrong_answer" && r.answer && q.choices && r.answer <= q.choices.length) {
        var old = q.answer;
        q.answer = r.answer;
        q.answer_origin = "user";
        q.answer_confidence = null;
        q.user_fixed = true;
        q.note = "แก้เฉลยตามที่แจ้ง " + when + ": เดิมเฉลยข้อ " + (old || "-") + " → ข้อ " + r.answer + extra +
          (q.note ? "\n(หมายเหตุเดิม: " + q.note + ")" : "");
      } else if (r.type === "typo" && (r.stem || r.choices)) {
        if (r.stem) q.stem = r.stem;
        if (Array.isArray(r.choices) && q.choices && r.choices.length === q.choices.length) q.choices = r.choices.slice();
        q.user_fixed = true;
        q.note = "แก้ข้อความตามที่แจ้ง " + when + extra + (q.note ? "\n(หมายเหตุเดิม: " + q.note + ")" : "");
      }
      if (hides(r)) hidden[r.qid] = true;
    });
    // ซ่อนจากรายการฝึก/สอบ (ยังเปิดดูในประวัติได้ผ่าน bank.get)
    for (var i = bank.questions.length - 1; i >= 0; i--) {
      if (hidden[bank.questions[i].id]) { bank.questions[i].hidden_by_report = true; bank.questions.splice(i, 1); }
    }
    bank.hiddenCount = Object.keys(hidden).length;
    return bank;
  }

  function build(sets, reports) { return apply(App.Bank.build(sets), reports); }

  // สร้างคลังใหม่หลังมีการแจ้ง/ลบรายการแจ้ง
  function refresh() {
    App.ctx.bank = build(window.QUESTION_BANK || [], App.ctx.store.get("reports"));
  }

  return { build: build, apply: apply, refresh: refresh, hides: hides };
})();
