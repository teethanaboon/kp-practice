/* แผนวันนี้ + ทบทวนข้อที่เคยผิดแบบเว้นระยะ — pure functions ทดสอบได้ใน selftest
   สถานะทบทวนเก็บต่อข้อใน qstats: box = ขั้นที่ (0–3), dueAt = เที่ยงคืนของวันที่ควรทำซ้ำ (ms)
   ตอบผิด → กลับไปขั้น 0 (ทำซ้ำพรุ่งนี้) · ตอบถูกเมื่อถึงกำหนด → ขั้นถัดไป · ถูกครบทุกขั้น → ออกจากคิว */
window.App = window.App || {};

App.Plan = (function () {
  var INTERVALS = [1, 3, 7, 14];      // วันที่รอก่อนทำซ้ำของแต่ละขั้น
  var REVIEW_SHARE = 0.4;             // ข้อทบทวนไม่เกินสัดส่วนนี้ของชุดประจำวัน
  var SIZES = [15, 30, 50];

  function dayStart(ts, addDays) {
    var d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + (addDays || 0)).getTime();
  }
  function dayKey(ts) {
    var d = new Date(ts), p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }

  /* สถานะทบทวนของข้อ คืน {box, dueAt} หรือ null = ไม่อยู่ในคิว
     ข้อที่ผิดไว้ก่อนมีระบบนี้ (ไม่มี box) เทียบจาก streak ที่เก็บอยู่แล้ว */
  function srs(s) {
    if (!s) return null;
    if (typeof s.box === "number") return { box: s.box, dueAt: s.dueAt || 0 };
    if (s.box === undefined && s.wrong > 0 && (s.streak || 0) < 2) {
      var b = s.streak ? 1 : 0;
      return { box: b, dueAt: dayStart(s.lastAt || 0, INTERVALS[b]) };
    }
    return null;
  }

  /* เรียกหลังตอบ 1 ข้อ: prev = srs() ก่อนบันทึกคำตอบนี้ แก้ s (รายการใน qstats) โดยตรง
     box = null หมายถึงผ่านครบทุกขั้นแล้ว */
  function schedule(s, prev, correct, at) {
    if (!correct) { s.box = 0; s.dueAt = dayStart(at, INTERVALS[0]); return s; }
    if (!prev) return s;                                       // ถูกและไม่เคยผิด ไม่ต้องทบทวน
    if (at < prev.dueAt) { s.box = prev.box; s.dueAt = prev.dueAt; return s; } // ถูกก่อนถึงกำหนด ยังไม่เลื่อนขั้น
    var next = prev.box + 1;
    if (next >= INTERVALS.length) { s.box = null; s.dueAt = null; }
    else { s.box = next; s.dueAt = dayStart(at, INTERVALS[next]); }
    return s;
  }

  // ข้อที่ถึงกำหนดทบทวน ณ เวลา at เรียงจากค้างนานสุด (ขั้นต่ำก่อนถ้าครบกำหนดวันเดียวกัน) กลุ่มข้อซ้ำเอามาข้อเดียว
  function dueList(questions, qstats, at) {
    var out = [], root = App.Picker.rootFinder(questions), got = {};
    questions.forEach(function (q) {
      if (q.format !== "mcq" || q.answer === null || q.answer === undefined) return;
      var r = srs(qstats[q.id]);
      if (r && r.dueAt <= at) out.push({ q: q, box: r.box, dueAt: r.dueAt });
    });
    out.sort(function (a, b) { return a.dueAt - b.dueAt || a.box - b.box || (a.q.id < b.q.id ? -1 : 1); });
    return out.filter(function (x) { var r = root(x.q); if (got[r]) return false; return (got[r] = true); });
  }

  /* น้ำหนักของแต่ละหมวดในผังข้อสอบ = จำนวนข้อในสนามจริง × ความอ่อน (0.5 = แม่นแล้ว … 2 = ผิดเกือบหมด)
     ยังทำน้อยถือว่าแม่นครึ่งหนึ่งไว้ก่อน ไม่ให้ข้อเดียวเหวี่ยงแผน */
  function bucketWeights(questions, qstats, config) {
    var agg = {};
    questions.forEach(function (q) {
      var s = qstats[q.id];
      if (!s || !s.seen) return;
      var b = App.Picker.bucketOf(q, config);
      if (b === null) return;
      var a = agg[b] || (agg[b] = { c: 0, n: 0 });
      a.c += s.correct || 0; a.n += (s.correct || 0) + (s.wrong || 0);
    });
    return (config.blueprint || []).map(function (b) {
      var a = agg[b.id] || { c: 0, n: 0 };
      var acc = (a.c + 2) / (a.n + 4);
      return { bucket: b, acc: acc, answered: a.n, weight: b.n * (0.5 + 1.5 * (1 - acc)) };
    });
  }

  // แบ่ง n ข้อตามน้ำหนัก: ส่วนเต็มให้ก่อน เศษสุ่มตามขนาดเศษ (หมวดเล็กจึงได้ออกบ้างในบางวัน)
  function allocate(n, weights, rand) {
    var sum = weights.reduce(function (t, w) { return t + w.weight; }, 0) || 1, out = {}, used = 0;
    var rest = weights.map(function (w) {
      var v = n * w.weight / sum, f = Math.floor(v);
      out[w.bucket.id] = f; used += f;
      return { id: w.bucket.id, r: v - f };
    });
    App.util.weightedSample(rest, n - used, function (x) { return x.r; }, rand).forEach(function (x) { out[x.id]++; });
    return out;
  }

  /* จัดชุดประจำวัน n ข้อ
     opts: {qstats, origins, now, seed} คืน {questions, reviewIds, dueTotal} */
  function build(questions, config, n, opts) {
    opts = opts || {};
    var qstats = opts.qstats || {}, now = opts.now || Date.now(), rand = App.util.rng(opts.seed);
    var due = dueList(questions, qstats, now);
    var review = due.slice(0, Math.floor(n * REVIEW_SHARE)).map(function (x) { return x.q; });
    var chosen = review.slice(), got = {}, root = App.Picker.rootFinder(questions);
    chosen.forEach(function (q) { got[q.id] = got[root(q)] = true; });

    // เลี่ยงข้อที่เคยทำ: ยังไม่เคย → เคยทำนานแล้ว → ทำใน 7 วันนี้
    var avoid = {}, week = dayStart(now, -7);
    Object.keys(qstats).forEach(function (id) { if (qstats[id] && qstats[id].seen) avoid[id] = qstats[id].lastAt >= week ? 2 : 1; });
    var pool = questions.filter(function (q) { return !got[q.id] && App.Picker.isMockEligible(q, opts.origins, config); });
    var byB = {};
    pool.forEach(function (q) { var b = App.Picker.bucketOf(q, config); if (b !== null) (byB[b] = byB[b] || []).push(q); });
    var take = function (list, k) {
      App.Picker.pickWeighted(list, k, rand, config, avoid).forEach(function (q) { got[q.id] = true; chosen.push(q); });
    };
    var alloc = allocate(n - chosen.length, bucketWeights(questions, qstats, config), rand);
    Object.keys(alloc).forEach(function (b) { if (alloc[b]) take(byB[b] || [], alloc[b]); });
    // หมวดที่คลังไม่พอ: เติมจากข้ออื่น แล้วค่อยเติมจากข้อทบทวนที่เหลือ
    if (chosen.length < n) take(pool.filter(function (q) { return !got[q.id]; }), n - chosen.length);
    var reviewIds = review.map(function (q) { return q.id; });
    due.slice(review.length).forEach(function (x) {
      if (chosen.length < n && !got[x.q.id] && !got[root(x.q)]) { got[x.q.id] = true; chosen.push(x.q); reviewIds.push(x.q.id); }
    });
    return { questions: App.Picker.orderForExam(chosen, config), reviewIds: reviewIds, dueTotal: due.length };
  }

  /* ความคืบหน้าต่อวันจากประวัติ: {วัน: {answered, correct, goal, lastId}} (เฉพาะชุดของแผนวันนี้) */
  function byDay(attempts) {
    var out = {};
    (attempts || []).forEach(function (a) {
      if (!a.daily) return;
      var s = a.scores || {}, d = out[a.daily] || (out[a.daily] = { answered: 0, correct: 0, goal: 0 });
      d.answered += (s.correct || 0) + (s.wrong || 0); d.correct += s.correct || 0;
      d.goal = Math.max(d.goal, a.dailyGoal || 0); d.lastId = a.id;
    });
    return out;
  }
  // จำนวนข้อที่ตอบต่อวันจากทุกโหมด (สอบ รายรอบ ฝึก แผนวันนี้) รวมชุดของแผนที่ยังทำไม่จบ: {วัน: จำนวนข้อ}
  function activity(attempts, cur) {
    var out = {};
    (attempts || []).forEach(function (a) {
      var s = a.scores || {}, k = a.daily || dayKey(a.finishedAt), n = (s.correct || 0) + (s.wrong || 0);
      if (n) out[k] = (out[k] || 0) + n;
    });
    var open = cur && cur.daily ? Object.keys(cur.answers || {}).length : 0;
    if (open) out[cur.daily] = (out[cur.daily] || 0) + open;
    return out;
  }
  // ข้อความของแต่ละวันในแถบ 7 วัน
  function dayText(day, n) {
    if (isDone(day)) return "ตอบ " + n + " ข้อ (ครบแผน)";
    return n ? "ตอบ " + n + " ข้อ (ยังไม่ครบแผน)" : "ไม่ได้ทำ";
  }
  function isDone(day) { return !!day && day.goal > 0 && day.answered >= day.goal; }
  // จำนวนวันติดกันที่ทำครบ (วันนี้ยังไม่ครบไม่ตัดสาย นับถึงเมื่อวาน)
  function streak(days, now) {
    var n = 0, i = isDone(days[dayKey(now)]) ? 0 : 1;
    while (isDone(days[dayKey(dayStart(now, -i))])) { n++; i++; }
    return n;
  }

  // ลำดับข้อแรกที่ยังไม่ได้ตอบ (ตอบครบแล้ว = ข้อสุดท้าย) ใช้ตอนกด "ทำต่อ"
  function firstOpen(ids, answers) {
    answers = answers || {};
    for (var i = 0; i < ids.length; i++) if (answers[ids[i]] === undefined || answers[ids[i]] === null) return i;
    return Math.max(0, ids.length - 1);
  }

  /* ความคืบหน้าวันนี้ รวมข้อที่ตอบแล้วในชุดที่ยังทำไม่จบ (ชุดค้างยังไม่ลงประวัติจนกว่าจะจบ)
     → {done, goal, left, review, fresh}; ไม่มีชุดค้าง review/fresh = null */
  function progress(day, cur, goal) {
    var past = (day && day.answered) || 0;
    if (!cur) return { done: past, goal: goal, left: Math.max(0, goal - past), review: null, fresh: null };
    var ans = cur.answers || {}, rev = {}, review = 0;
    (cur.reviewIds || []).forEach(function (id) { rev[id] = true; });
    var open = cur.questionIds.filter(function (id) { return ans[id] === undefined || ans[id] === null; });
    open.forEach(function (id) { if (rev[id]) review++; });
    var total = past + cur.questionIds.length;
    return { done: total - open.length, goal: total, left: open.length, review: review, fresh: open.length - review };
  }

  return {
    progress: progress, activity: activity, dayText: dayText,
    firstOpen: firstOpen,
    INTERVALS: INTERVALS, SIZES: SIZES, dayStart: dayStart, dayKey: dayKey, srs: srs, schedule: schedule, dueList: dueList,
    bucketWeights: bucketWeights, allocate: allocate, build: build, byDay: byDay, isDone: isDone, streak: streak
  };
})();
