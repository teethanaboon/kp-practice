/* ทบทวนความรู้ (flashcard) #/flashcards — SPEC 3.7
   ใช้ข้อ recall_only (มีคำถาม+คำตอบ ไม่มีตัวเลือก) ไม่ถูกนำไปคิดคะแนน */
App.views.flashcards = function (root) {
  var el = App.util.el, ui = App.ui, store = App.ctx.store, bank = App.ctx.bank;
  ui.setTitle("ทบทวนความรู้");
  App.state = App.state || {};
  var rerender = function () { App.router.render(); };

  if (App.state.flash && App.state.flash.queue.length) return run(App.state.flash);
  setup();

  function setup() {
    if (!App.state.flashForm) App.state.flashForm = { subject: "", topic: "", count: 20, onlyLearning: false };
    var f = App.state.flashForm;
    var state = store.get("flashcards");
    var all = App.Flash.cards(bank.questions);

    root.appendChild(el("h1", null, "ทบทวนความรู้ (บัตรคำถาม)"));
    root.appendChild(el("p", { class: "small muted" },
      "ข้อที่ผู้สอบจำมาได้แค่คำถามกับคำตอบ ไม่มีตัวเลือก (ส่วนใหญ่เป็นกฎหมาย) อ่านคำถาม นึกคำตอบในใจ แล้วกดดูคำตอบ " +
      "ใบที่ยังจำไม่ได้จะวนกลับมาบ่อยกว่า · ไม่นับคะแนน"));

    var c = App.Flash.counts(all, state);
    root.appendChild(el("div", { class: "card" }, el("div", { class: "grid cols-4 stats" },
      stat(c.total, "บัตรทั้งหมด"), stat(c.known, "จำได้แล้ว"), stat(c.learning, "กำลังจำ"), stat(c.unseen, "ยังไม่เคยเปิด"))));

    var subjects = App.CONFIG.subjects.filter(function (s) { return all.some(function (q) { return q.subject === s.id; }); });
    root.appendChild(el("fieldset", null, el("legend", null, "วิชา"),
      el("div", { class: "choice-chips" },
        chip("radio", "fsub", !f.subject, "ทุกวิชา", all.length, function () { f.subject = ""; f.topic = ""; rerender(); }),
        subjects.map(function (s) {
          var n = all.filter(function (q) { return q.subject === s.id; }).length;
          return chip("radio", "fsub", f.subject === s.id, s.name, n, function () { f.subject = s.id; f.topic = ""; rerender(); });
        }))));

    if (f.subject) {
      var topics = (App.TOPICS[f.subject] || []).map(function (t) {
        return { t: t, n: all.filter(function (q) { return q.subject === f.subject && q.topic === t.id; }).length };
      }).filter(function (x) { return x.n > 0; });
      root.appendChild(el("fieldset", null, el("legend", null, "หัวข้อ"),
        el("div", { class: "choice-chips" },
          chip("radio", "ftop", !f.topic, "ทุกหัวข้อ", null, function () { f.topic = ""; rerender(); }),
          topics.map(function (x) {
            return chip("radio", "ftop", f.topic === x.t.id, x.t.name, x.n, function () { f.topic = x.t.id; rerender(); });
          }))));
    }

    root.appendChild(el("fieldset", null, el("legend", null, "จำนวนบัตร"),
      el("div", { class: "choice-chips" },
        [10, 20, 40].map(function (n) {
          return chip("radio", "fcount", f.count === n, n + " ใบ", null, function () { f.count = n; rerender(); });
        }),
        chip("radio", "fcount", f.count === 0, "ทั้งหมด", null, function () { f.count = 0; rerender(); })),
      el("label", { class: "check", style: "margin-top:10px" },
        el("input", { type: "checkbox", checked: f.onlyLearning, onchange: function () { f.onlyLearning = !f.onlyLearning; rerender(); } }),
        el("span", null, "เฉพาะใบที่ยังจำไม่ได้"))));

    var opts = { subject: f.subject, topic: f.topic, onlyLearning: f.onlyLearning, count: 0 };
    var poolN = App.Flash.buildDeck(all, state, opts).length;
    var n = f.count ? Math.min(f.count, poolN) : poolN;
    root.appendChild(el("div", { class: "card tight" },
      el("div", { class: "btn-row", style: "margin:0" },
        el("span", null, "มีบัตรตรงเงื่อนไข ", el("strong", null, String(poolN)), " ใบ"),
        el("span", { class: "spacer" }),
        el("button", {
          class: "btn primary", type: "button", disabled: poolN === 0,
          onclick: function () {
            var ids = App.Flash.buildDeck(all, state, Object.assign({}, opts, { count: f.count, seed: Date.now() }));
            App.state.flash = App.Flash.newSession(ids);
            rerender();
          }
        }, "เริ่มทบทวน " + (n || "") + " ใบ"))));
    if (!poolN) root.appendChild(el("p", { class: "muted small" },
      f.onlyLearning ? "ไม่มีใบที่ยังจำไม่ได้ในกลุ่มนี้" : "ยังไม่มีบัตรในกลุ่มนี้"));
  }

  function run(s) {
    var summ = App.Flash.sessionSummary(s);
    if (summ.done) return finished(s, summ);
    var q = bank.get(s.queue[s.pos]);
    if (!q) { App.state.flash = App.Flash.answer(s, true); return rerender(); }

    root.appendChild(el("div", { class: "btn-row", style: "align-items:center" },
      el("h1", { style: "margin:0" }, "ทบทวนความรู้"),
      el("span", { class: "spacer" }),
      el("span", { class: "muted" }, "ใบที่ " + (s.pos + 1) + " / " + s.queue.length),
      el("button", { class: "btn", type: "button", onclick: function () { App.state.flash = null; rerender(); } }, "เลิกทบทวน")));
    root.appendChild(el("div", { class: "progress" }, el("i", { style: "width:" + Math.round(s.pos / s.queue.length * 100) + "%" })));

    var again = s.again[q.id] ? el("span", { class: "badge warn" }, "วนกลับมาอีกครั้ง") : null;
    var card = el("div", { class: "card flashcard" }, again, ui.questionBody(q, "บัตร"));
    if (!s.revealed) {
      card.appendChild(el("div", { class: "btn-row", style: "justify-content:center;margin-top:18px" },
        el("button", { class: "btn primary big", type: "button", onclick: reveal }, "ดูคำตอบ (Space)")));
    } else {
      card.appendChild(ui.answerDetails(q));
      card.appendChild(el("div", { class: "btn-row", style: "justify-content:center;margin-top:14px" },
        el("button", { class: "btn bad-btn big", type: "button", onclick: function () { rateIt(false); } }, "✗ ยังจำไม่ได้ (2)"),
        el("button", { class: "btn ok-btn big", type: "button", onclick: function () { rateIt(true); } }, "✓ จำได้ (1)")));
    }
    root.appendChild(card);
    root.appendChild(el("p", { class: "small muted" }, "คีย์ลัด: Space = ดูคำตอบ · 1 หรือ → = จำได้ · 2 หรือ ← = ยังจำไม่ได้"));

    App.router.setKeyHandler(function (e) {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      if (!s.revealed && (e.key === " " || e.key === "Enter")) { e.preventDefault(); reveal(); }
      else if (s.revealed && (e.key === "1" || e.key === "ArrowRight")) { e.preventDefault(); rateIt(true); }
      else if (s.revealed && (e.key === "2" || e.key === "ArrowLeft")) { e.preventDefault(); rateIt(false); }
    });

    function reveal() { App.state.flash = Object.assign({}, s, { revealed: true }); rerender(); }
    function rateIt(known) {
      store.set("flashcards", App.Flash.rate(store.get("flashcards"), q.id, known, Date.now()));
      App.state.flash = App.Flash.answer(s, known);
      rerender();
      window.scrollTo(0, 0);
    }
  }

  function finished(s, summ) {
    root.appendChild(el("h1", null, "ทบทวนครบรอบแล้ว"));
    root.appendChild(el("div", { class: "card" }, el("div", { class: "grid cols-3 stats" },
      stat(summ.known, "จำได้ตั้งแต่ครั้งแรก"), stat(summ.later, "วนกลับมาแล้วจำได้"), stat(summ.unknown, "ยังจำไม่ได้")),
      el("p", { class: "small muted", style: "text-align:center" }, "ใช้เวลา " + App.util.formatDuration((Date.now() - s.startedAt) / 1000))));
    var missed = Object.keys(s.results).filter(function (k) { return s.results[k] !== true; }).map(bank.get).filter(Boolean);
    if (missed.length) {
      root.appendChild(el("h2", null, "ใบที่ควรทบทวนอีก"));
      root.appendChild(el("div", { class: "card tight" }, el("ol", null, missed.map(function (q) {
        return el("li", null, q.stem.length > 90 ? q.stem.slice(0, 90) + "…" : q.stem,
          el("div", { class: "small muted" }, "คำตอบ: " + q.answer_text));
      }))));
    }
    root.appendChild(el("div", { class: "btn-row" },
      missed.length ? el("button", { class: "btn primary", type: "button", onclick: function () {
        App.state.flash = App.Flash.newSession(App.util.shuffle(missed.map(function (q) { return q.id; }), App.util.rng(Date.now())));
        rerender();
      } }, "ทบทวนใบที่พลาดอีกรอบ") : null,
      el("button", { class: "btn" + (missed.length ? "" : " primary"), type: "button", onclick: function () { App.state.flash = null; rerender(); } }, "ชุดใหม่"),
      el("a", { class: "btn", href: "#/" }, "หน้าแรก")));
  }

  function chip(type, name, checked, label, count, onchange) {
    return el("label", { class: "chip-input" },
      el("input", { type: type, name: name, checked: !!checked, onchange: onchange }),
      el("span", null, label, count !== null && count !== undefined ? el("span", { class: "count" }, "(" + count + ")") : null));
  }
  function stat(n, label) {
    return el("div", { class: "stat" }, el("div", { class: "num" }, String(n)), el("div", { class: "lbl" }, label));
  }
};
