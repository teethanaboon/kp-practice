/* การ์ด "แผนวันนี้" บนหน้าแรก (ตรรกะอยู่ที่ js/plan.js) */
(function () {
  var el = App.util.el;

  function sizeOf(store) {
    var n = store.get("settings").planSize;
    return App.Plan.SIZES.indexOf(n) >= 0 ? n : 30;
  }

  // เริ่มชุดประจำวัน n ข้อ (ใช้หน้าทำข้อสอบของโหมดฝึก)
  async function start(n, goal, seed) {
    var store = App.ctx.store, cur = store.get("daily"), now = Date.now();
    if (cur && cur.questionIds && cur.questionIds.length && Object.keys(cur.answers || {}).length &&
      !await App.ui.ask("เริ่มแผนวันนี้?", "แผนของ " + App.util.thaiDate(cur.daily) + " ยังทำไม่จบ (ตอบแล้ว " + Object.keys(cur.answers).length + " ข้อ) ถ้าเริ่มแผนวันนี้ คำตอบของแผนเก่าจะหายและไม่บันทึกเป็นประวัติ", "ทิ้งแผนเก่า เริ่มวันนี้", true, "เก็บแผนเก่าไว้ก่อน")) return;
    var r = App.Plan.build(App.ctx.bank.questions, App.CONFIG, n, {
      qstats: store.get("qstats"), origins: store.get("settings").mockOrigins, now: now, seed: seed
    });
    if (!r.questions.length) return;
    store.dropRun("daily");
    store.set("daily", {
      id: App.util.uid("practice"), mode: "practice", startedAt: now, daily: App.Plan.dayKey(now), dailyGoal: goal,
      reviewIds: r.reviewIds, feedback: "instant", filters: null, level: store.get("settings").level,
      questionIds: r.questions.map(function (q) { return q.id; }), answers: {}, revealed: {}, current: 0
    });
    location.hash = "#/plan/run";
  }

  App.views.planCard = function () {
    var ui = App.ui, store = App.ctx.store, bank = App.ctx.bank, P = App.Plan;
    var now = Date.now(), today = P.dayKey(now), size = sizeOf(store);
    var qstats = store.get("qstats"), attempts = store.get("attempts");
    var days = P.byDay(attempts), day = days[today] || { answered: 0, correct: 0, goal: 0 };
    var due = P.dueList(bank.questions, qstats, now).length;
    var goal = Math.max(size, P.isDone(day) ? day.goal : 0);
    var done = P.isDone(day) && day.answered >= goal, left = Math.max(0, goal - day.answered);
    var cur = store.get("daily");
    var running = !!(cur && cur.daily === today && cur.questionIds && cur.questionIds.length);
    var streak = P.streak(days, now), pg = P.progress(day, running ? cur : null, goal);

    var weights = P.bucketWeights(bank.questions, qstats, App.CONFIG);
    var weak = weights.filter(function (w) { return w.answered >= 5 && w.acc < 0.7; })
      .sort(function (a, b) { return a.acc - b.acc; }).slice(0, 3);

    var card = el("div", { class: "card plan-card" });
    card.appendChild(el("div", { class: "plan-head" },
      el("h2", null, "แผนวันนี้"),
      streak ? el("span", { class: "badge ok" }, "🔥 ทำครบ " + streak + " วันติดกัน") : null));

    // 7 วันล่าสุด
    var names = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"], dots = [], act = P.activity(attempts, cur);
    for (var i = 6; i >= 0; i--) {
      var ts = P.dayStart(now, -i), k = P.dayKey(ts), d = days[k];
      var cls = P.isDone(d) ? "done" : act[k] ? "part" : "", txt = App.util.thaiDate(ts) + " · " + P.dayText(d, act[k] || 0);
      dots.push(el("span", { class: "plan-day " + cls + (i === 0 ? " today" : ""), role: "img", title: txt, "aria-label": txt },
        el("i", null, cls === "done" ? "✓" : ""), names[new Date(ts).getDay()]));
    }
    card.appendChild(el("div", { class: "plan-days", "aria-label": "7 วันล่าสุด" }, dots));

    // ทำโหมดอื่นด้วย: บอกยอดรวมของวันนี้ ไม่ให้ดูเหมือนนับแค่แผน
    if ((act[today] || 0) > pg.done) card.appendChild(el("p", { class: "small muted" }, "วันนี้ตอบแล้ว " + act[today] + " ข้อรวมทุกโหมด (ในแผน " + pg.done + " ข้อ)"));

    if (done) {
      card.appendChild(el("p", null, el("strong", { class: "ok-text" }, "✓ ทำครบแล้ววันนี้ "),
        "ตอบ " + day.answered + " ข้อ ถูก " + App.util.pct(day.correct, day.answered) + "%"));
    } else {
      card.appendChild(el("div", { class: "progress", "aria-hidden": "true" },
        el("i", { style: "width:" + Math.min(100, Math.round(pg.done / pg.goal * 100)) + "%" })));
      var nReview = pg.review === null ? Math.min(due, Math.floor(left * 0.4)) : pg.review, nNew = pg.left - nReview;
      card.appendChild(el("p", null, pg.done ? "ทำแล้ว " + pg.done + "/" + pg.goal + " ข้อ เหลืออีก " + pg.left + " ข้อ" + (pg.left ? ": " : "") : "วันนี้ " + pg.goal + " ข้อ: ",
        nReview ? "ทบทวนข้อที่เคยผิด " + nReview + " ข้อ" : "", nReview && nNew ? " + " : "", nNew ? "ข้อใหม่ " + nNew + " ข้อ" : ""));
    }
    card.appendChild(el("p", { class: "small muted" },
      weak.length ? "เน้นหัวข้อที่ยังอ่อน: " + weak.map(function (w) { return w.bucket.name; }).join(" · ")
        : "จัดตามสัดส่วนสอบจริง 3 วิชา เมื่อทำไปมากขึ้นจะเน้นหัวข้อที่อ่อนให้เอง",
      due ? " · ข้อที่เคยผิดถึงกำหนดทบทวน " + due + " ข้อ" : ""));

    card.appendChild(el("div", { class: "btn-row" },
      running ? el("button", { class: "btn primary big", type: "button", onclick: function () { App.views.resumeRun("daily"); } }, "ทำต่อ (" + Object.keys(cur.answers || {}).length + "/" + cur.questionIds.length + ")")
        : el("button", { class: "btn big" + (done ? "" : " primary"), type: "button", onclick: function () {
          // ชุดแรกของวันได้ชุดเดิมเสมอ (seed = วันที่) ชุดต่อไปสุ่มใหม่
          if (done) start(15, day.goal, undefined);
          else start(left, goal, day.answered ? undefined : +today.replace(/-/g, ""));
        } }, done ? "ทำเพิ่มอีก 15 ข้อ" : day.answered ? "ทำต่ออีก " + left + " ข้อ" : "เริ่มทำ " + goal + " ข้อ"),
      day.lastId ? el("a", { class: "btn", href: "#/review/" + day.lastId }, "ดูเฉลยชุดล่าสุด") : null,
      el("span", { class: "spacer" }),
      el("label", { class: "small muted" }, "วันละ ",
        el("select", { "aria-label": "จำนวนข้อต่อวัน", onchange: function (e) {
          store.update("settings", function (s) { s.planSize = +e.target.value; s.planSetAt = Date.now(); return s; });
          App.router.render();
        } }, P.SIZES.map(function (n) { return el("option", { value: String(n), selected: n === size }, n + " ข้อ"); })))));

    // แผนของวันก่อนที่ยังทำไม่จบ (แยกจากชุดฝึกอื่น)
    var nOld = cur && !running && cur.questionIds ? Object.keys(cur.answers || {}).length : 0;
    if (nOld) card.appendChild(el("p", { class: "small" }, "แผนของ " + App.util.thaiDate(cur.daily) + " ยังทำไม่จบ (ตอบแล้ว " + nOld + "/" + cur.questionIds.length + ") ",
      el("button", { class: "link-btn", type: "button", onclick: function () { App.views.resumeRun("daily"); } }, "ทำแผนเก่าต่อ")));

    // เตือนให้สอบเสมือนจริงสัปดาห์ละครั้ง (ยังไม่เคยสอบ: การ์ดความพร้อมบอกอยู่แล้ว)
    var lastMock = attempts.filter(function (a) { return a.mode === "mock"; }).slice(-1)[0];
    var ago = lastMock ? Math.round((P.dayStart(now) - P.dayStart(lastMock.finishedAt)) / 86400000) : null;
    if (ago !== null && ago >= 7) card.appendChild(el("p", { class: "small" },
      "ไม่ได้สอบเสมือนจริงมา " + ago + " วันแล้ว ควรทำสัปดาห์ละชุด ",
      el("a", { href: "#/exam" }, "ไปหน้าสอบ")));
    return card;
  };
})();
