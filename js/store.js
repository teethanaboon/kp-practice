/* อ่าน/เขียน localStorage (key ขึ้นต้น ocsc-mock:v1:) — ดู SPEC หัวข้อ 5
   App.Store.create(storage) ใช้ทดสอบกับ storage ปลอมได้ */
window.App = window.App || {};

App.Store = (function () {
  var KEYS = ["settings", "attempts", "inProgress", "practice", "daily", "qstats", "reports", "verifiedOverrides", "flashcards", "deletedAttempts",
    "unverified", "clearedAt"];
  var DEFAULTS = {
    settings: function () {
      return {
        level: "bachelor",
        mockOrigins: { source: true, source_unmarked: true, claude_high: true, claude_medium: false, claude_low: false },
        fontSize: "normal",
        theme: "light",
        scratchpad: false,
        sound: true,
        examType: "e-exam",         // รอบที่สมัคร: paper | e-exam (แก้ที่หน้าแรก)
        examRound: 0,               // ช่วงรอบ e-Exam ตามวุฒิ (ดู CONFIG.examSchedule)
        examCustom: false,          // true = ใช้ examDate ที่ผู้ใช้กำหนดเอง
        examDate: "2027-07-25",     // วันสอบ YYYY-MM-DD (ใช้เมื่อ examCustom)
        examSetAt: 0,               // เวลาที่แก้รอบ/วันสอบล่าสุด (ใช้ซิงก์ข้ามเครื่อง)
        planSize: 30,               // จำนวนข้อต่อวันของ "แผนวันนี้"
        planSetAt: 0,               // เวลาที่แก้ planSize ล่าสุด (ใช้ซิงก์ข้ามเครื่อง)
        prefsAt: 0                  // เวลาที่แก้วุฒิ/ที่มาเฉลย/ตัวเลือกระหว่างสอบล่าสุด (ใช้ซิงก์ข้ามเครื่อง)
      };
    },
    attempts: function () { return []; },
    inProgress: function () { return null; },
    practice: function () { return null; },
    daily: function () { return null; },          // แผนวันนี้ที่ทำค้าง (แยกจากชุดฝึก เริ่มฝึกอย่างอื่นแล้วแผนไม่หาย)
    qstats: function () { return {}; },
    reports: function () { return []; },
    verifiedOverrides: function () { return {}; },
    flashcards: function () { return {}; },
    deletedAttempts: function () { return {}; },  // {id: เวลาที่ลบ} กันการซิงก์ดึงรายการที่ลบแล้วกลับมา (รวมชุดฝึก/สอบที่ยกเลิก)
    unverified: function () { return {}; },       // {qid: เวลาที่ยกเลิกการยืนยันเฉลย} กันการซิงก์ดึงการยืนยันกลับมา
    clearedAt: function () { return 0; }          // เวลาที่ล้างข้อมูลทั้งบัญชี: เครื่องอื่นลบข้อมูลที่เก่ากว่านี้ตอนซิงก์
  };

  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
  // ค่าที่ผิดชนิด (ไฟล์สำรองเสีย ฯลฯ) ใช้ค่าเริ่มต้นแทน ไม่ให้ทั้งแอปพัง
  function sane(key, v) {
    if (!DEFAULTS[key]) return v;
    var d = DEFAULTS[key]();
    if (Array.isArray(d)) return Array.isArray(v) ? v : d;
    if (isObj(d)) return isObj(v) ? v : d;
    if (typeof d === "number") return +v || 0;
    return isObj(v) && Array.isArray(v.questionIds) ? v : d;   // inProgress, practice, daily
  }
  function run(v) {   // ชุดที่ทำค้าง
    if (!isObj(v) || !v.id || !Array.isArray(v.questionIds) || !v.questionIds.length) return null;
    return isObj(v.answers) ? v : Object.assign({}, v, { answers: {} });
  }
  var RUNS = ["inProgress", "practice", "daily"];
  /* แผนวันนี้ 2 ชุด (คนละเครื่อง) ใช้ชุดของวันล่าสุด · วันเดียวกันใช้ของเครื่องนี้ (a) เว้นแต่ยังไม่ได้ตอบเลย */
  function laterPlan(a, b) {
    if (!a || !b) return a || b || null;
    if (a.daily !== b.daily) return a.daily > b.daily ? a : b;
    var n = function (s) { return Object.keys(s.answers || {}).length; };
    return !n(a) && n(b) ? b : a;
  }
  /* ตัดรายการที่เสียออกจากข้อมูลที่นำเข้า/ซิงก์มา (คืนสำเนา) */
  function clean(d) {
    var out = Object.assign({}, d);
    if (d.attempts) out.attempts = d.attempts.filter(function (a) { return isObj(a) && a.id; }).map(function (a) {
      if (Array.isArray(a.questionIds) && isObj(a.answers) && isObj(a.scores)) return a;
      return Object.assign({}, a, { questionIds: Array.isArray(a.questionIds) ? a.questionIds : [],
        answers: isObj(a.answers) ? a.answers : {}, scores: isObj(a.scores) ? a.scores : {} });
    });
    if (d.reports) out.reports = d.reports.filter(function (r) { return isObj(r) && r.qid; });
    ["qstats", "flashcards"].forEach(function (k) {
      if (!d[k]) return;
      out[k] = {};
      Object.keys(d[k]).forEach(function (id) { if (isObj(d[k][id])) out[k][id] = d[k][id]; });
    });
    RUNS.forEach(function (k) { if (d[k] !== undefined) out[k] = run(d[k]); });
    if (out.practice && out.practice.daily) {   // รุ่นเก่าเก็บแผนวันนี้ไว้ที่ practice
      out.daily = laterPlan(out.daily, out.practice);
      out.practice = null;
    }
    return out;
  }
  // เฉพาะข้อมูลที่เกิดหลังเวลา at (ใช้หลังล้างข้อมูลทั้งบัญชี)
  function after(d, at) {
    var out = Object.assign({}, d), newer = function (k, field) {
      if (!d[k]) return;
      out[k] = {};
      Object.keys(d[k]).forEach(function (id) { if ((+d[k][id][field] || 0) > at) out[k][id] = d[k][id]; });
    };
    if (d.attempts) out.attempts = d.attempts.filter(function (a) { return (a.finishedAt || 0) > at; });
    newer("qstats", "lastAt"); newer("flashcards", "lastAt");
    RUNS.forEach(function (k) { if (d[k] && !((d[k].startedAt || 0) > at)) out[k] = null; });
    if (d.verifiedOverrides) {
      out.verifiedOverrides = {};
      Object.keys(d.verifiedOverrides).forEach(function (id) { if (stamp(d.verifiedOverrides[id]) > at) out.verifiedOverrides[id] = d.verifiedOverrides[id]; });
    }
    return out;
  }
  // เวลาที่ยืนยันเฉลย (ค่ารุ่นเก่าเป็น true ไม่มีเวลา)
  function stamp(v) { return typeof v === "number" ? v : v ? 1 : 0; }
  // เวลาที่แก้ตั้งค่า: ค่ารุ่นเก่าที่ไม่มีเวลา แต่ต่างจากค่าเริ่มต้น ถือว่าผู้ใช้เคยตั้งไว้
  var PREFS = ["level", "mockOrigins", "scratchpad", "sound"];
  function prefStamp(s) {
    if (s.prefsAt) return s.prefsAt;
    var d = DEFAULTS.settings();
    return PREFS.some(function (k) { return JSON.stringify(s[k]) !== JSON.stringify(d[k]); }) ? 1 : 0;
  }

  function memoryStorage() {
    var m = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); },
      removeItem: function (k) { delete m[k]; }
    };
  }

  function create(storage, prefix) {
    prefix = prefix || (App.CONFIG && App.CONFIG.storagePrefix) || "ocsc-mock:v1:";
    var ok = true;
    if (!storage) {
      try {
        storage = window.localStorage;
        storage.setItem(prefix + "__test", "1");
        storage.removeItem(prefix + "__test");
      } catch (e) {
        ok = false;
        storage = memoryStorage();
      }
    }

    function get(key) {
      var raw = null;
      try { raw = storage.getItem(prefix + key); } catch (e) { raw = null; }
      if (raw === null) return DEFAULTS[key] ? DEFAULTS[key]() : null;
      try {
        var v = JSON.parse(raw);
        if (key === "settings") return mergeSettings(v);
        return sane(key, v);
      } catch (e) {
        return DEFAULTS[key] ? DEFAULTS[key]() : null;
      }
    }

    function set(key, value) {
      try {
        if (value === null || value === undefined) storage.removeItem(prefix + key);
        else storage.setItem(prefix + key, JSON.stringify(value));
        return true;
      } catch (e) {   // ส่วนใหญ่คือพื้นที่เก็บข้อมูลของเบราว์เซอร์เต็ม → บอกผู้ใช้ ไม่ให้หายเงียบ
        if (App.onSaveFail) App.onSaveFail(e);
        return false;
      }
    }

    function update(key, fn) {
      var v = fn(get(key));
      set(key, v);
      return v;
    }

    function mergeSettings(v) {
      var d = DEFAULTS.settings();
      if (!v || typeof v !== "object") return d;
      Object.keys(d).forEach(function (k) {
        if (v[k] === undefined) return;
        if (k === "mockOrigins" && typeof v[k] === "object") {
          Object.keys(d.mockOrigins).forEach(function (o) {
            if (typeof v[k][o] === "boolean") d.mockOrigins[o] = v[k][o];
          });
        } else {
          d[k] = v[k];
        }
      });
      return d;
    }

    // บันทึกผลตอบต่อข้อ: ใช้ทำสมุดข้อผิดและ "ยังไม่เคยทำ"
    function recordAnswers(questions, answers, at) {
      at = at || Date.now();
      return update("qstats", function (st) {
        questions.forEach(function (q) {
          if (q.answer === null || q.answer === undefined) return;
          var a = answers[q.id];
          if (a === undefined || a === null) return;
          var s = st[q.id] || { seen: 0, correct: 0, wrong: 0, lastAt: 0, streak: 0 };
          var due = App.Plan ? App.Plan.srs(s) : null;
          s.seen++;
          if (a === q.answer) { s.correct++; s.streak = (s.streak > 0 ? s.streak : 0) + 1; }
          else { s.wrong++; s.streak = 0; }
          s.lastAt = at;
          if (App.Plan) App.Plan.schedule(s, due, a === q.answer, at);  // คิวทบทวนแบบเว้นระยะ
          st[q.id] = s;
        });
        return st;
      });
    }

    function addAttempt(attempt) {
      update("attempts", function (list) { list.push(attempt); return list; });
      return attempt;
    }

    function findAttempt(id) {
      var list = get("attempts");
      for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
      return null;
    }

    // ลบประวัติ 1 ครั้ง และจำ id ไว้ เพื่อให้เครื่องอื่นลบตามตอนซิงก์ (ไม่แตะ qstats: สถิติรายข้อ/สมุดข้อผิดคงเดิม)
    function deleteAttempt(id) {
      if (!findAttempt(id)) return false;
      update("deletedAttempts", function (m) { m[id] = Date.now(); return m; });
      update("attempts", function (list) { return list.filter(function (a) { return a.id !== id; }); });
      return true;
    }

    // ยกเลิกการสอบที่ค้างอยู่ และจำ id ไว้ ไม่ให้การซิงก์ดึงกลับมา
    function dropProgress() {
      var s = get("inProgress");
      if (s && s.id) update("deletedAttempts", function (m) { m[s.id] = Date.now(); return m; });
      set("inProgress", null);
    }
    // ทิ้งชุดที่ค้างอยู่ (เริ่มชุดใหม่ทับ/ยกเลิก) key = "practice" หรือ "daily"
    function dropRun(key) {
      var s = get(key);
      if (s && s.id) update("deletedAttempts", function (m) { m[s.id] = Date.now(); return m; });
      set(key, null);
    }
    function dropPractice() { dropRun("practice"); }
    function setVerified(qid, on) {
      update("verifiedOverrides", function (v) { if (on) v[qid] = Date.now(); else delete v[qid]; return v; });
      update("unverified", function (m) { if (on) delete m[qid]; else m[qid] = Date.now(); return m; });
    }

    function exportAll() {
      var data = {};
      KEYS.forEach(function (k) { data[k] = get(k); });
      return { app: "ocsc-mock", version: 1, exportedAt: new Date().toISOString(), data: data };
    }

    // ตรวจรูปแบบไฟล์นำเข้า คืน {ok, errors[]}
    function validateImport(obj) {
      var errors = [];
      if (!obj || typeof obj !== "object") errors.push("ไฟล์ไม่ใช่ JSON object");
      else {
        if (obj.app !== "ocsc-mock") errors.push("ไม่ใช่ไฟล์ส่งออกจากแอปนี้ (app ต้องเป็น ocsc-mock)");
        if (obj.version !== 1) errors.push("version ไม่รองรับ");
        if (!obj.data || typeof obj.data !== "object") errors.push("ไม่มีส่วน data");
        else {
          var d = obj.data;
          if (d.attempts !== undefined && !Array.isArray(d.attempts)) errors.push("attempts ต้องเป็นรายการ");
          if (d.reports !== undefined && !Array.isArray(d.reports)) errors.push("reports ต้องเป็นรายการ");
          ["settings", "qstats", "verifiedOverrides", "flashcards", "deletedAttempts"].forEach(function (k) {
            if (d[k] !== undefined && (d[k] === null || typeof d[k] !== "object" || Array.isArray(d[k])))
              errors.push(k + " ต้องเป็น object");
          });
        }
      }
      return { ok: errors.length === 0, errors: errors };
    }

    function importAll(obj) {
      var v = validateImport(obj);
      if (!v.ok) return v;
      var d = clean(obj.data);
      KEYS.forEach(function (k) { if (d[k] !== undefined) set(k, d[k]); });
      if (obj.data.attempts !== undefined && obj.data.deletedAttempts === undefined) set("deletedAttempts", null); // ไฟล์รุ่นเก่า
      return v;
    }

    /* รวมข้อมูลจากอีกเครื่องเข้ากับเครื่องนี้ (ไม่ลบของเดิม)
       attempts/reports: รวมโดยไม่ซ้ำ id/เวลา (ยกเว้น attempts ที่เครื่องใดเครื่องหนึ่งลบแล้ว), qstats/flashcards: ใช้รายการที่อัปเดตล่าสุดต่อข้อ,
       verifiedOverrides: รวมกันตามเวลาล่าสุด, inProgress: ดู App.Exam.mergeProgress, practice: ของเครื่องนี้ก่อน ถ้าไม่มีใช้ของอีกเครื่อง, daily: ดู laterPlan,
       settings: วุฒิ/ที่มาเฉลย/รอบสอบ/ขนาดแผน ใช้ค่าที่แก้ล่าสุด ส่วนธีมและขนาดตัวอักษรคงของเครื่องนี้
       opts.sync = มาจากคลาวด์ของบัญชีเดียวกัน (ทำตามการล้างข้อมูลจากเครื่องอื่นด้วย) */
    function mergeImport(obj, opts) {
      var v = validateImport(obj);
      if (!v.ok) return v;
      var d = clean(obj.data);
      if (opts && opts.sync) {
        var mineAt = get("clearedAt"), theirAt = +d.clearedAt || 0;
        if (theirAt > mineAt) {
          var kept = after(exportAll().data, theirAt);
          ["attempts", "qstats", "flashcards", "inProgress", "practice", "daily", "verifiedOverrides"].forEach(function (k) { set(k, kept[k]); });
          set("clearedAt", theirAt);
        } else if (mineAt > theirAt) d = after(d, mineAt);   // ล้างที่เครื่องนี้แล้วแต่คลาวด์ยังเป็นของเก่า
      }
      if (d.settings) {
        var them = mergeSettings(d.settings), raw = null;
        try { raw = storage.getItem(prefix + "settings"); } catch (e) { /* ข้าม */ }
        if (raw === null) set("settings", them);   // เครื่องใหม่/เพิ่งล็อกอิน: ใช้ตั้งค่าเดิมของบัญชีทั้งหมด
        else if (prefStamp(them) > prefStamp(get("settings"))) update("settings", function (s) {
          PREFS.forEach(function (k) { s[k] = them[k]; });
          s.prefsAt = prefStamp(them);
          return s;
        });
      }
      if (d.deletedAttempts) update("deletedAttempts", function (m) { return Object.assign({}, d.deletedAttempts, m); });
      var gone = get("deletedAttempts");
      if (Array.isArray(d.attempts) || d.deletedAttempts) update("attempts", function (list) {
        var seen = {};
        list = list.filter(function (a) { return !gone[a.id]; });
        list.forEach(function (a) { seen[a.id] = true; });
        (d.attempts || []).forEach(function (a) { if (a && a.id && !seen[a.id] && !gone[a.id]) { list.push(a); seen[a.id] = true; } });
        list.sort(function (x, y) { return (x.finishedAt || 0) - (y.finishedAt || 0); });
        return list;
      });
      if (App.Exam && App.Exam.mergeProgress) {
        var mine = get("inProgress");
        var best = App.Exam.mergeProgress(mine, d.inProgress, get("attempts"), gone, App.state && App.state.liveExam);
        if (best !== mine) set("inProgress", best);
      }
      var done = {}, open = function (s) { return !!run(s) && !gone[s.id] && !done[s.id]; };
      get("attempts").forEach(function (a) { done[a.id] = true; });
      var live = function (s) { return !!(s && App.state && App.state.livePractice === s.id); };
      ["practice", "daily"].forEach(function (k) {
        var cur = get(k), a = open(cur) ? cur : null, b = open(d[k]) ? d[k] : null, best = a || b;
        if (a && b && !live(a)) {
          if (a.id === b.id) best = (b.savedAt || 0) > (a.savedAt || 0) ? b : a;
          else if (k === "daily") best = laterPlan(a, b);
        }
        if (best !== cur) set(k, best);
      });
      if (Array.isArray(d.reports)) update("reports", function (list) {
        var key = function (r) { return r.qid + "|" + r.at; };
        var seen = {};
        list.forEach(function (r) { seen[key(r)] = true; });
        d.reports.forEach(function (r) { if (!seen[key(r)]) list.push(r); });
        return list;
      });
      ["qstats", "flashcards"].forEach(function (k) {
        if (!d[k]) return;
        update(k, function (cur) {
          Object.keys(d[k]).forEach(function (qid) {
            var a = cur[qid], b = d[k][qid];
            if (!a || ((b && b.lastAt) || 0) > ((a && a.lastAt) || 0)) cur[qid] = b;
          });
          return cur;
        });
      });
      if (isObj(d.unverified)) update("unverified", function (m) {
        Object.keys(d.unverified).forEach(function (id) { m[id] = Math.max(+m[id] || 0, +d.unverified[id] || 0); });
        return m;
      });
      if (d.verifiedOverrides || d.unverified) update("verifiedOverrides", function (cur) {
        var off = get("unverified"), more = d.verifiedOverrides || {};
        Object.keys(more).forEach(function (id) { if (stamp(more[id]) > stamp(cur[id])) cur[id] = more[id]; });
        Object.keys(off).forEach(function (id) { if (cur[id] && stamp(cur[id]) <= off[id]) delete cur[id]; });
        return cur;
      });
      // รอบ/วันสอบ: ใช้ค่าที่แก้ล่าสุดจากเครื่องไหนก็ได้
      if (d.settings && (d.settings.examSetAt || 0) > (get("settings").examSetAt || 0)) update("settings", function (s) {
        s.examType = d.settings.examType; s.examDate = d.settings.examDate; s.examSetAt = d.settings.examSetAt;
        if (d.settings.examRound !== undefined) s.examRound = d.settings.examRound;
        if (d.settings.examCustom !== undefined) s.examCustom = d.settings.examCustom;
        return s;
      });
      if (d.settings && (d.settings.planSetAt || 0) > (get("settings").planSetAt || 0)) update("settings", function (s) {
        s.planSize = d.settings.planSize; s.planSetAt = d.settings.planSetAt;
        return s;
      });
      return v;
    }

    // ข้อมูลรุ่นเก่า: แผนวันนี้เคยเก็บที่ practice → ย้ายมาที่ daily
    (function () {
      var p = get("practice");
      if (p && p.daily && set("daily", laterPlan(get("daily"), p))) set("practice", null);
    })();

    function clearAll() { KEYS.forEach(function (k) { set(k, null); }); }

    return {
      persistent: ok, get: get, set: set, update: update, recordAnswers: recordAnswers,
      addAttempt: addAttempt, findAttempt: findAttempt, deleteAttempt: deleteAttempt, dropProgress: dropProgress, dropPractice: dropPractice, dropRun: dropRun, setVerified: setVerified,
      exportAll: exportAll, validateImport: validateImport, importAll: importAll, mergeImport: mergeImport, clearAll: clearAll
    };
  }

  return { create: create, memoryStorage: memoryStorage, KEYS: KEYS };
})();
