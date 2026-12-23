/* สุ่มชุดสอบ/ชุดฝึก (pure functions) — ดู SPEC 3.2 และ 3.4 */
window.App = window.App || {};

App.Picker = (function () {
  var DEFAULT_ORIGINS = { source: true, source_unmarked: true, claude_high: true, claude_medium: false, claude_low: false };

  function originAllowed(q, origins) {
    origins = origins || DEFAULT_ORIGINS;
    if (q.answer_origin === "user") return true; // แก้ตามที่ Tee แจ้ง
    if (q.answer_origin === "claude") return !!origins["claude_" + (q.answer_confidence || "low")];
    return !!origins[q.answer_origin];
  }

  function hasAnswer(q) { return q.format === "mcq" && q.answer !== null && q.answer !== undefined; }

  /* ข้อที่สุ่มเข้าชุดสอบเสมือนจริงได้ */
  function isMockEligible(q, origins, config) {
    var bad = (config && config.excludeFromMockFlags) || ["source_error", "incomplete_choices", "needs_image"];
    if (!hasAnswer(q) || q.duplicate_of) return false;
    if ((q.choices || []).length < ((config && config.mockMinChoices) || 4)) return false; // จริง/เท็จ ฯลฯ ไม่เหมือนสนามจริง
    if ((q.flags || []).some(function (f) { return bad.indexOf(f) >= 0; })) return false;
    return originAllowed(q, origins);
  }

  function groupOf(q) {
    var list = (App.TOPICS && App.TOPICS[q.subject]) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === q.topic) return list[i].group || "other";
    return "other";
  }

  // แบ่งจำนวน n ตามสัดส่วน ratios {key:0.4,...} ให้ผลรวมเท่ากับ n (largest remainder)
  function apportion(n, ratios) {
    var keys = Object.keys(ratios);
    var sum = keys.reduce(function (s, k) { return s + ratios[k]; }, 0) || 1;
    var raw = keys.map(function (k) { return { k: k, v: n * ratios[k] / sum }; });
    var out = {}, used = 0;
    raw.forEach(function (r) { out[r.k] = Math.floor(r.v); used += out[r.k]; });
    raw.sort(function (a, b) { return (b.v % 1) - (a.v % 1); });
    for (var i = 0; used < n; i = (i + 1) % raw.length) { out[raw[i].k]++; used++; }
    return out;
  }

  /* เลือก n ข้อจาก pool: ให้น้ำหนักข้อสอบจริง และเลี่ยงข้อใน avoid ถ้าคลังพอ */
  function pickWeighted(pool, n, rand, config, avoid) {
    avoid = avoid || {};
    // avoid[id]: true/2 = ชุดสอบล่าสุด (เลี่ยงที่สุด), 1 = เพิ่งฝึก — หยิบข้อใหม่ก่อน แล้วค่อยไล่ระดับ
    var lv = function (q) { var v = avoid[q.id]; return v === true ? 2 : (v || 0); };
    var w = function (q) { return q.set_kind === "real_recall" ? ((config && config.realRecallWeight) || 3) : 1; };
    var got = [];
    [0, 1, 2].forEach(function (L) {
      if (got.length >= n) return;
      var tier = pool.filter(function (q) { return lv(q) === L; });
      got = got.concat(App.util.weightedSample(tier, n - got.length, w, rand));
    });
    return got;
  }

  /* ---------- ผังข้อสอบ (config.blueprint) ---------- */
  var reCache = {};
  function bucketMatches(b, q, config) {
    if (b.subject !== q.subject) return false;
    if (b.re) {
      var re = reCache[b.re] || (reCache[b.re] = new RegExp(b.re));
      return re.test(q.stem || "");
    }
    if (b.topics && b.topics.indexOf(q.topic) < 0) return false;
    if (b.passage) {
      var long = (q.passage_len || 0) >= ((config && config.longPassageChars) || 600);
      if (b.passage === "long" ? !long : long) return false;
    }
    return true;
  }
  // หมวดของข้อตามผัง (หมวดที่จับจากคำในโจทย์ตรวจก่อน) คืน id หรือ null
  function bucketOf(q, config) {
    var bp = (config && config.blueprint) || [];
    var i;
    for (i = 0; i < bp.length; i++) if (bp[i].re && bucketMatches(bp[i], q, config)) return bp[i].id;
    for (i = 0; i < bp.length; i++) if (!bp[i].re && bucketMatches(bp[i], q, config)) return bp[i].id;
    return null;
  }

  /* จัดลำดับ: ตามวิชาใน config → ตามหมวดในผัง → ข้อที่ใช้บทความเดียวกันอยู่ติดกัน */
  function orderForExam(qs, config) {
    var subjOrder = config.subjects.map(function (s) { return s.id; });
    var bIndex = {};
    (config.blueprint || []).forEach(function (b, i) { bIndex[b.id] = i; });
    var rank = function (q) { var b = bucketOf(q, config); return b === null ? 999 : bIndex[b]; };
    var out = [];
    subjOrder.forEach(function (sid) {
      var list = qs.filter(function (q) { return q.subject === sid; });
      if (config.blueprint) {
        list = list.map(function (q, i) { return { q: q, r: rank(q), i: i }; })
          .sort(function (a, b) { return a.r - b.r || a.i - b.i; }).map(function (x) { return x.q; });
      }
      var groups = [], idx = {};
      list.forEach(function (q) {
        var key = q.passage_id ? q.set_id + "::" + q.passage_id : q.id;
        if (idx[key] === undefined) { idx[key] = groups.length; groups.push([]); }
        groups[idx[key]].push(q);
      });
      groups.forEach(function (g) {
        g.sort(function (a, b) { return a.no - b.no; });
        out.push.apply(out, g);
      });
    });
    return out;
  }

  /* สุ่มชุดสอบเสมือนจริง
     opts: {origins, recentIds:{qid:true}, seed}
     คืน {questions, shortfalls:[{subject, have, need}], bucketShortfalls:[{bucket, have, need}]} */
  function pickMock(allQuestions, config, opts) {
    opts = opts || {};
    var rand = App.util.rng(opts.seed);
    var picked = [], shortfalls = [], bucketShortfalls = [];
    config.subjects.forEach(function (s) {
      var pool = allQuestions.filter(function (q) { return q.subject === s.id && isMockEligible(q, opts.origins, config); });
      var need = s.questions;
      if (pool.length < need) shortfalls.push({ subject: s.id, have: pool.length, need: need });
      var n = Math.min(need, pool.length);
      var chosen;
      var buckets = (config.blueprint || []).filter(function (b) { return b.subject === s.id; });
      if (buckets.length) {
        // จัดตามผัง: แต่ละหมวดสุ่มตามจำนวนที่กำหนด หมวดไหนไม่พอเติมจากข้ออื่นในวิชาเดียวกัน
        var byB = {};
        pool.forEach(function (q) { var b = bucketOf(q, config); (byB[b] = byB[b] || []).push(q); });
        chosen = [];
        buckets.forEach(function (b) {
          var cand = byB[b.id] || [];
          if (cand.length < b.n) bucketShortfalls.push({ bucket: b.id, have: cand.length, need: b.n });
          chosen = chosen.concat(pickWeighted(cand, Math.min(b.n, cand.length, n - chosen.length), rand, config, opts.recentIds));
        });
        if (chosen.length < n) {
          var got = {};
          chosen.forEach(function (q) { got[q.id] = true; });
          // เติม: ข้อที่อยู่ในหมวดของผังก่อน แล้วค่อยหัวข้อนอกผัง
          var left = pool.filter(function (q) { return !got[q.id]; });
          var inBp = left.filter(function (q) { return bucketOf(q, config) !== null; });
          var outBp = left.filter(function (q) { return bucketOf(q, config) === null; });
          var add = pickWeighted(inBp, Math.min(n - chosen.length, inBp.length), rand, config, opts.recentIds);
          chosen = chosen.concat(add);
          if (chosen.length < n) chosen = chosen.concat(pickWeighted(outBp, n - chosen.length, rand, config, opts.recentIds));
        }
      } else if (s.id === "analytical" && config.analyticalGroups) {
        var target = apportion(n, config.analyticalGroups);
        chosen = [];
        Object.keys(target).forEach(function (g) {
          var gp = pool.filter(function (q) { return groupOf(q) === g; });
          chosen = chosen.concat(pickWeighted(gp, target[g], rand, config, opts.recentIds));
        });
        // กลุ่มไหนไม่พอ เติมจากที่เหลือ
        if (chosen.length < n) {
          var have = {};
          chosen.forEach(function (q) { have[q.id] = true; });
          var rest = pool.filter(function (q) { return !have[q.id]; });
          chosen = chosen.concat(pickWeighted(rest, n - chosen.length, rand, config, opts.recentIds));
        }
      } else {
        chosen = pickWeighted(pool, n, rand, config, opts.recentIds);
      }
      picked = picked.concat(chosen);
    });
    return { questions: orderForExam(picked, config), shortfalls: shortfalls, bucketShortfalls: bucketShortfalls };
  }

  // คืนฟังก์ชันหา id ตัวหลักของกลุ่มข้อซ้ำ (ข้อที่ไม่ซ้ำ = id ตัวเอง)
  function rootFinder(questions) {
    var by = {};
    questions.forEach(function (q) { if (q.duplicate_of) by[q.id] = q.duplicate_of; });
    return function (q) {
      var id = q.id, n = 0;
      while (by[id] && n++ < 9) id = by[id];
      return id;
    };
  }

  /* กรองข้อสำหรับโหมดฝึก · ข้อซ้ำในคลังนับและสุ่มเป็นข้อเดียว (ใช้ตัวหลักถ้าผ่านตัวกรอง)
     f: {subject, topics:[...], source:"real"|"bank"|"all", origins, onlyUnseen, onlyWrong} */
  function filterPractice(allQuestions, f, qstats) {
    f = f || {};
    qstats = qstats || {};
    var root = rootFinder(allQuestions), seen = {}, best = {};
    if (f.onlyUnseen) allQuestions.forEach(function (q) { var s = qstats[q.id]; if (s && s.seen > 0) seen[root(q)] = true; });
    var list = allQuestions.filter(function (q) {
      if (!hasAnswer(q)) return false;
      if (f.subject && q.subject !== f.subject) return false;
      if (f.topics && f.topics.length && f.topics.indexOf(q.topic) < 0) return false;
      if (f.source === "real" && q.set_kind !== "real_recall") return false;
      if (f.source === "bank" && q.set_kind === "real_recall") return false;
      if (f.origins && !originAllowed(q, f.origins)) return false;
      var st = qstats[q.id];
      if (f.onlyUnseen && seen[root(q)]) return false;
      if (f.onlyWrong && !(st && st.wrong > 0 && st.streak < 2)) return false;
      return true;
    });
    list.forEach(function (q) { var r = root(q); if (!best[r] || q.id === r) best[r] = q; });
    return list.filter(function (q) { return best[root(q)] === q; });
  }

  function pickPractice(allQuestions, f, n, qstats, seed) {
    var pool = filterPractice(allQuestions, f, qstats);
    var rand = App.util.rng(seed);
    return App.util.shuffle(pool, rand).slice(0, Math.max(0, n));
  }

  return {
    DEFAULT_ORIGINS: DEFAULT_ORIGINS, originAllowed: originAllowed, isMockEligible: isMockEligible,
    groupOf: groupOf, bucketOf: bucketOf, apportion: apportion, orderForExam: orderForExam, pickMock: pickMock, pickWeighted: pickWeighted,
    rootFinder: rootFinder, filterPractice: filterPractice, pickPractice: pickPractice
  };
})();
