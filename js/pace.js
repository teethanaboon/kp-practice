/* เวลารายข้อ: จับเวลาที่ใช้คิดแต่ละข้อ และสรุปว่าหัวข้อไหนช้า ข้อไหนควรข้าม
   state.times = {qid: มิลลิวินาที} สะสมเมื่อกลับมาทำข้อเดิม (อยู่ในชุดที่กำลังทำ)
   attempt.times = [วินาที, ...] เรียงตาม attempt.questionIds (0 = ไม่ได้เปิดข้อนั้น) ครั้งเก่าก่อนมีฟีเจอร์นี้ไม่มีค่านี้ */
window.App = window.App || {};

App.Pace = (function () {
  var GAP_MS = 5000;          // ช่วงที่นานกว่านี้โดยนาฬิกาไม่เดิน = เครื่องพัก/แท็บถูกหยุด ไม่นับ
  var CAP_MS = 15 * 60000;    // เปิดทิ้งไว้ นับไม่เกิน 15 นาทีต่อข้อ
  var RUSH_SEC = 15;          // ตอบเร็วกว่านี้แล้วผิด = รีบเกินไป

  function target() { return App.CONFIG.targetSecPerQuestion; }
  function skipSec() { return target() * 2; }   // เกินเท่านี้แล้วยังไม่ได้คะแนน = ควรข้ามไปก่อน

  // เพิ่มเวลาให้ข้อ (pure) คืนเวลาที่บวกจริง
  function add(state, qid, ms) {
    if (!(ms > 0) || ms > GAP_MS) return 0;
    state.times = state.times || {};
    var had = state.times[qid] || 0, now = Math.min(CAP_MS, had + ms);
    state.times[qid] = now;
    return now - had;
  }

  // นาฬิกาของข้อที่เปิดอยู่: นับเฉพาะตอนที่หน้านี้แสดงอยู่ คืน {flush, stop}
  function clock(state, qid) {
    var last = Date.now(), iv = null;
    function flush() {
      var now = Date.now();
      if (iv !== null && !document.hidden) add(state, qid, now - last);
      last = now;
    }
    function vis() {   // เพิ่งซ่อน: เก็บช่วงที่ผ่านมา · เพิ่งกลับมา: เริ่มนับใหม่
      var now = Date.now();
      if (document.hidden) add(state, qid, now - last);
      last = now;
    }
    iv = setInterval(flush, 1000);
    document.addEventListener("visibilitychange", vis);
    return {
      flush: flush,
      stop: function () {
        if (iv === null) return;
        flush(); clearInterval(iv); iv = null;
        document.removeEventListener("visibilitychange", vis);
      }
    };
  }

  // เวลาคิดรวม (วินาที) จาก state.times
  function totalSec(times) {
    return Object.keys(times || {}).reduce(function (n, id) { return n + (times[id] || 0); }, 0) / 1000;
  }
  function pack(ids, times) {
    if (!times) return undefined;
    return ids.map(function (id) { return Math.round((times[id] || 0) / 1000); });
  }
  function unpack(attempt) {
    if (!attempt || !Array.isArray(attempt.times) || !attempt.times.some(function (x) { return x > 0; })) return null;
    var out = {};
    (attempt.questionIds || []).forEach(function (id, i) { out[id] = attempt.times[i] || 0; });
    return out;
  }

  // กลุ่มของข้อ: "slowOk" ถูกแต่ช้า, "skip" ใช้เวลานานแต่ไม่ได้คะแนน, "rush" รีบแล้วผิด, null = ปกติ
  function kind(q, answer, sec) {
    if (q.answer === null || q.answer === undefined || !sec) return null;
    var blank = answer === undefined || answer === null;
    if (!blank && answer === q.answer) return sec > target() ? "slowOk" : null;
    if (sec >= skipSec()) return "skip";
    return !blank && sec < RUSH_SEC ? "rush" : null;
  }

  function summary(questions, answers, times) {
    var r = { slowOk: 0, skip: 0, rush: 0, sec: 0, answered: 0, skipSec: 0 };
    questions.forEach(function (q) {
      var s = times[q.id] || 0, a = (answers || {})[q.id], k = kind(q, a, s);
      if (k) r[k]++;
      if (k === "skip") r.skipSec += s;
      if (a !== undefined && a !== null) { r.answered++; r.sec += s; }
    });
    return r;
  }

  // เวลาเฉลี่ยรายหัวข้อจากหลายครั้ง (เฉพาะข้อที่ตอบ) เรียงช้าไปเร็ว
  function byTopic(attempts, getQuestion) {
    var agg = {};
    (attempts || []).forEach(function (a) {
      var times = unpack(a);
      if (!times) return;
      a.questionIds.forEach(function (id) {
        var q = getQuestion(id), sec = times[id], ans = (a.answers || {})[id];
        if (!q || !sec || ans === undefined || ans === null || q.answer === null || q.answer === undefined) return;
        var k = q.subject + "/" + q.topic;
        var t = agg[k] || (agg[k] = { key: k, subject: q.subject, topic: q.topic, n: 0, sec: 0, correct: 0, slowOk: 0 });
        t.n++; t.sec += sec;
        if (ans === q.answer) { t.correct++; if (sec > target()) t.slowOk++; }
      });
    });
    return Object.keys(agg).map(function (k) {
      var t = agg[k];
      t.avg = t.sec / t.n; t.acc = t.correct / t.n;
      t.slow = t.avg > target();
      return t;
    }).sort(function (x, y) { return y.avg - x.avg; });
  }

  return {
    GAP_MS: GAP_MS, CAP_MS: CAP_MS, RUSH_SEC: RUSH_SEC, target: target, skipSec: skipSec,
    add: add, clock: clock, totalSec: totalSec, pack: pack, unpack: unpack, kind: kind, summary: summary, byTopic: byTopic
  };
})();
