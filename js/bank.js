/* ดัชนีคลังข้อสอบจาก window.QUESTION_BANK */
window.App = window.App || {};

App.Bank = (function () {
  // สร้างดัชนีจากรายการชุด คืนอ็อบเจกต์คลัง (ใช้ซ้ำได้ใน selftest)
  function build(sets) {
    sets = Array.isArray(sets) ? sets : [];
    var byId = {}, bySet = {}, questions = [], passages = {};
    sets.forEach(function (s) {
      bySet[s.set_id] = s;
      (s.passages || []).forEach(function (p) { passages[s.set_id + "::" + p.id] = p; });
      (s.questions || []).forEach(function (q) {
        // แนบข้อมูลชุดไว้กับข้อ (ไม่แก้ข้อมูลต้นฉบับ)
        var item = Object.assign({}, q, { set_id: s.set_id, set_kind: s.kind, set_title: s.title });
        // ความยาวบทความ (ใช้แยกบทความสั้น/ยาวตอนจัดชุดสอบ) — บทความที่เป็นรูปนับเป็นยาว
        var p = q.passage_id ? passages[s.set_id + "::" + q.passage_id] : null;
        item.passage_len = p ? ((p.text || "").length + (p.image ? 10000 : 0)) : 0;
        byId[q.id] = item;
        questions.push(item);
      });
    });

    function get(id) { return byId[id] || null; }
    function set(id) { return bySet[id] || null; }
    function passageOf(q) { return q && q.passage_id ? passages[q.set_id + "::" + q.passage_id] || null : null; }

    function sourceName(q, role) {
      var s = bySet[q.set_id];
      if (!s) return "";
      var want = role === "answers" ? ["answers", "both"] : ["questions", "both"];
      var src = (s.sources || []).filter(function (x) { return want.indexOf(x.role) >= 0; })[0];
      return src ? src.name : "";
    }

    function counts(list) {
      list = list || questions;
      var c = { total: list.length, bySubject: {}, byTopic: {}, byOrigin: {}, answerable: 0 };
      list.forEach(function (q) {
        c.bySubject[q.subject] = (c.bySubject[q.subject] || 0) + 1;
        var tk = q.subject + "/" + q.topic;
        c.byTopic[tk] = (c.byTopic[tk] || 0) + 1;
        c.byOrigin[q.answer_origin] = (c.byOrigin[q.answer_origin] || 0) + 1;
        if (q.format === "mcq" && q.answer !== null) c.answerable++;
      });
      return c;
    }

    return {
      sets: sets, questions: questions, get: get, set: set, passageOf: passageOf,
      sourceName: sourceName, counts: counts
    };
  }

  return { build: build };
})();
