/* ประวัติคะแนน (SPEC 3.8) #/history และตั้งค่า (SPEC 3.9) #/settings */
(function () {
  var el = App.util.el;
  // สีอยู่ใน style.css (มีชุดสำหรับธีมมืด)
  var COLORS = { analytical: "var(--c-analytical)", english: "var(--c-english)", good_civil_servant: "var(--c-good)" };

  function svg(tag, attrs) {
    var n = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === "fill" || k === "stroke") n.style[k] = attrs[k]; else n.setAttribute(k, attrs[k]); });
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) n.appendChild(arguments[i]);
    return n;
  }

  // คะแนนรายวิชาเป็นร้อยละของการสอบเสมือนจริงแต่ละครั้ง
  function seriesOf(mocks) {
    return mocks.map(function (a) {
      var m = (a.scores && a.scores.mock) || null;
      var row = { at: a.finishedAt, total: m ? m.total : 0, full: m ? m.full : 0, faint: !App.Scoring.halfDone(a) };
      App.CONFIG.subjects.forEach(function (s) {
        var r = m && m.subjects[s.id];
        row[s.id] = r && r.total ? Math.round(r.score / r.full * 1000) / 10 : null;
      });
      return row;
    });
  }

  function chart(rows, level) {
    var W = window.innerWidth < 600 ? 360 : 640, H = 240, L = 40,   // จอเล็กใช้กรอบแคบ ตัวหนังสือในกราฟจะได้ไม่จิ๋ว
       R = 12, T = 14, B = 30;
    var pw = W - L - R, ph = H - T - B;
    var x = function (i) { return L + (rows.length === 1 ? pw / 2 : pw * i / (rows.length - 1)); };
    var y = function (p) { return T + ph * (1 - p / 100); };
    var g = svg("svg", { viewBox: "0 0 " + W + " " + H, class: "chart", role: "img", "aria-label": "กราฟคะแนนรายวิชาเป็นร้อยละ" });
    [0, 25, 50, 75, 100].forEach(function (p) {
      g.appendChild(svg("line", { x1: L, x2: W - R, y1: y(p), y2: y(p), stroke: "var(--line)", "stroke-width": 1 }));
      var t = svg("text", { x: L - 6, y: y(p) + 4, "text-anchor": "end", "font-size": 11, fill: "var(--muted)" });
      t.textContent = p + "%"; g.appendChild(t);
    });
    // เส้นเกณฑ์ผ่าน (ตามวุฒิปัจจุบัน)
    var pcts = {}, labels = [];   // ป้ายเกณฑ์วาดทีหลัง ให้อยู่บนเส้นคะแนน
    App.CONFIG.subjects.forEach(function (s) { pcts[s.passPct[level]] = (pcts[s.passPct[level]] || []).concat([s.short]); });
    Object.keys(pcts).forEach(function (p) {
      g.appendChild(svg("line", { x1: L, x2: W - R, y1: y(+p), y2: y(+p), stroke: "var(--bad)", "stroke-width": 1, "stroke-dasharray": "5 4", opacity: .7 }));
      var t = svg("text", { x: W - R - 2, y: y(+p) - 4, "text-anchor": "end", "font-size": 10, class: "halo", fill: "var(--bad)" });
      t.textContent = "เกณฑ์ " + p + "% (" + pcts[p].join(", ") + ")"; labels.push(t);
    });
    App.CONFIG.subjects.forEach(function (s) {
      var pts = rows.map(function (r, i) { return r[s.id] === null ? null : [x(i), y(r[s.id]), r[s.id], r.at, r.faint]; }).filter(Boolean);
      var solid = pts.filter(function (p) { return !p[4]; });   // เส้นลากเฉพาะชุดที่ตอบถึงครึ่ง ชุดที่เหลือเป็นจุดจาง
      if (solid.length > 1) g.appendChild(svg("polyline", { points: solid.map(function (p) { return p[0] + "," + p[1]; }).join(" "), fill: "none", stroke: COLORS[s.id], "stroke-width": 2.5 }));
      pts.forEach(function (p) {
        var c = svg("circle", { cx: p[0], cy: p[1], r: p[4] ? 3 : 4, fill: COLORS[s.id], opacity: p[4] ? 0.35 : 1 });
        var tt = svg("title"); tt.textContent = s.short + " " + p[2] + "% · " + App.util.thaiDate(p[3]) + (p[4] ? " (ตอบไม่ถึงครึ่ง)" : "");
        c.appendChild(tt); g.appendChild(c);
      });
    });
    labels.forEach(function (n) { g.appendChild(n); });
    // แกนนอนเป็นวันที่ (วันเดียวกันหลายชุดเขียนครั้งเดียว) เว้นให้ไม่ทับกัน
    var lastText = null, lastX = -999, gap = 48;
    rows.forEach(function (r, i) {
      var text = App.util.thaiDate(r.at).split(" ").slice(0, 2).join(" ");
      if (text === lastText || x(i) - lastX < gap) return;
      lastText = text; lastX = x(i);
      var t = svg("text", { x: x(i), y: H - 10, "text-anchor": "middle", "font-size": 10, fill: "var(--muted)" });
      t.textContent = text; g.appendChild(t);
    });
    return g;
  }

  // ปุ่มลบประวัติ 1 ครั้ง (ถามยืนยันก่อนเสมอ)
  function deleteButton(a, label, score) {
    return el("button", {
      type: "button", class: "btn small danger", "aria-label": "ลบ " + label + " " + App.util.thaiDateTime(a.finishedAt),
      onclick: async function () {
        var online = App.Online && App.Online.active;
        var v = await App.ui.modal({
          title: "ลบประวัติครั้งนี้?",
          body: [
            el("p", null, el("strong", null, label), " · " + score, el("br"), App.util.thaiDateTime(a.finishedAt)),
            el("p", { class: "small muted" }, "ลบแล้วกู้คืนไม่ได้" + (online ? " และจะหายจากทุกเครื่องที่ใช้บัญชีนี้" : "") +
              " · สมุดข้อผิดและความแม่นยำสะสมรายหัวข้อยังคงเดิม")
          ],
          buttons: [{ text: "ลบครั้งนี้", value: "delete", danger: true }, { text: "เก็บไว้", value: "cancel", focus: true }]
        });
        if (v !== "delete") return;
        var y = window.scrollY;
        App.ctx.store.deleteAttempt(a.id);
        App.router.render();
        window.scrollTo(0, y);
      }
    }, "ลบ");
  }

  App.views.history = function (root) {
    var ui = App.ui, store = App.ctx.store, bank = App.ctx.bank;
    var settings = store.get("settings");
    ui.setTitle("ประวัติ");
    root.appendChild(el("h1", null, "ประวัติ"));
    var attempts = store.get("attempts");
    var mocks = attempts.filter(function (a) { return a.mode === "mock"; });

    if (!mocks.length) {
      root.appendChild(el("div", { class: "empty" }, "ยังไม่เคยสอบเสมือนจริง ",
        el("a", { href: "#/exam" }, "เริ่มสอบเสมือนจริง")));
    } else {
      var rows = seriesOf(mocks), nFaint = rows.filter(function (r) { return r.faint; }).length;
      App.state = App.state || {};
      if (App.state.hideFaint && nFaint < rows.length) rows = rows.filter(function (r) { return !r.faint; });
      root.appendChild(el("h2", null, "คะแนนแต่ละวิชา (ร้อยละ)"));
      root.appendChild(el("div", { class: "card" }, chart(rows, settings.level),
        el("div", { class: "legend-row small" }, App.CONFIG.subjects.map(function (s) {
          return el("span", null, el("i", { style: "background:" + COLORS[s.id] }), s.short);
        })),
        nFaint && nFaint < mocks.length ? el("label", { class: "check small" },
          el("input", { type: "checkbox", checked: !!App.state.hideFaint, onchange: function () { App.state.hideFaint = !App.state.hideFaint; App.router.render(); } }),
          el("span", null, "ซ่อนชุดที่ตอบไม่ถึงครึ่ง (" + nFaint + " ชุด แสดงเป็นจุดจาง)"))
          : nFaint ? el("p", { class: "small muted" }, "ทุกชุดตอบไม่ถึงครึ่ง จึงแสดงเป็นจุดจาง คะแนนยังบอกความพร้อมจริงไม่ได้") : null));

      root.appendChild(el("h2", null, "การสอบเสมือนจริงทั้งหมด (" + mocks.length + " ครั้ง)"));
      root.appendChild(el("div", { class: "card tight" }, el("div", { class: "table-wrap" }, el("table", { class: "stack" },
        el("thead", null, el("tr", null, el("th", null, "วันที่"), el("th", { class: "num" }, "รวม"),
          App.CONFIG.subjects.map(function (s) { return el("th", { class: "num" }, s.short); }),
          el("th", null, "ผล"), el("th", { class: "num" }, "เวลา"), el("th", null, ""))),
        el("tbody", null, mocks.slice().reverse().map(function (a) {
          var m = a.scores && a.scores.mock;
          return el("tr", null,
            el("td", { class: "nowrap" }, App.util.thaiDateTime(a.finishedAt), App.Scoring.halfDone(a) ? null : el("div", { class: "small muted" }, "ตอบไม่ถึงครึ่ง")),
            el("td", { class: "num" }, m ? App.util.fmtNum(m.total) + "/" + m.full : "-"),
            App.CONFIG.subjects.map(function (s) {
              var r = m && m.subjects[s.id];
              return el("td", { class: "num" + (r && r.pass === false ? " bad-text" : "") }, r && r.total ? App.util.fmtNum(r.score) + "/" + r.full : "-");
            }),
            el("td", null, el("span", { class: "badge " + (a.pass ? "ok" : "bad") }, a.pass ? "ผ่าน" : "ไม่ผ่าน")),
            el("td", { class: "num nowrap" }, App.util.formatDuration(a.durationSec)),
            el("td", { class: "nowrap" }, el("a", { href: "#/review/" + a.id }, "ดูเฉลย"), " ",
              deleteButton(a, "สอบเสมือนจริง", m ? App.util.fmtNum(m.total) + "/" + m.full + " คะแนน" : "-")));
        }))))));
      ui.labelTables(root);
    }

    // ความแม่นยำรายหัวข้อสะสม (จาก qstats ทุกโหมด)
    var agg = App.Scoring.topicTotals(bank.questions, store.get("qstats")), n = ui.bankCounts(), min = App.Scoring.MIN_TOPIC;
    var ranked = App.Scoring.rankTopics(Object.keys(agg).filter(function (k) { return agg[k].attempts > 0; })
      .map(function (k) { return Object.assign({ key: k }, agg[k]); }));
    root.appendChild(el("h2", null, "ความแม่นยำรายหัวข้อสะสม"));
    root.appendChild(el("p", { class: "small muted" }, "นับจากทุกโหมด (สอบ รายรอบ ฝึก) · เคยทำแล้ว " + ui.fmtInt(n.seen) + " จาก " + ui.fmtInt(n.answerable) +
      " ข้อที่ฝึกและสอบได้ (ไม่รวมบัตรคำถาม " + ui.fmtInt(n.cards) + " ใบ) · เรียงจากอ่อนไปเก่ง หัวข้อที่ตอบยังไม่ถึง " + min + " ครั้งอยู่ท้าย"));
    if (!ranked.length) root.appendChild(el("div", { class: "empty" }, "ยังไม่มีข้อมูล ลองฝึกหรือสอบก่อน"));
    else root.appendChild(el("div", { class: "card" }, ranked.map(function (x) {
      return ui.topicRow(x, "เคยทำ " + x.seen + "/" + x.total + " ข้อในคลัง", true);
    })));

    // เวลาคิดต่อข้อรายหัวข้อ (ชุดที่ทำหลังมีการจับเวลารายข้อ)
    var pace = App.Pace.byTopic(attempts.slice(-60), bank.get).filter(function (x) { return x.n >= 3; });
    var tgt = App.Pace.target(), fd = App.util.formatDuration;
    root.appendChild(el("h2", null, "เวลาต่อข้อรายหัวข้อ"));
    if (!pace.length) root.appendChild(el("p", { class: "small muted" }, "จะแสดงเมื่อตอบอย่างน้อย 3 ข้อในหัวข้อเดียวกัน (นับเฉพาะชุดที่ทำตั้งแต่มีการจับเวลารายข้อ)"));
    else {
      root.appendChild(el("p", { class: "small muted" }, "เฉพาะข้อที่ตอบ ใน 60 ครั้งล่าสุด · เป้า " + fd(tgt) + " นาที/ข้อ · เรียงจากช้าไปเร็ว"));
      var top = Math.max(tgt * 1.25, pace[0].avg);
      root.appendChild(el("div", { class: "card" }, pace.map(function (x) {
        var tag = !x.slow ? null : x.acc >= 0.7 ? el("span", { class: "badge warn" }, "แม่นแต่ช้า ฝึกความเร็ว") : el("span", { class: "badge bad" }, "ช้าและยังไม่แม่น ทำทีหลัง");
        return el("div", null,
          el("div", { class: "bar-row" }, el("span", null, ui.subjectName(x.subject, true) + " · " + ui.topicName(x.subject, x.topic)),
            el("div", { class: "bar pace-bar " + (x.slow ? "low" : "high") }, el("i", { style: "width:" + Math.round(x.avg / top * 100) + "%" }),
              el("b", { style: "left:" + Math.round(tgt / top * 100) + "%", title: "เป้า " + fd(tgt) })),
            el("span", { class: "small nowrap" }, fd(x.avg) + " นาที")),
          el("div", { class: "small muted", style: "margin:-4px 0 6px" }, "ตอบ " + x.n + " ข้อ ถูก " + Math.round(x.acc * 100) + "%" + (x.slowOk ? " · ถูกแต่ช้า " + x.slowOk + " ข้อ" : "") + " ", tag));
      })));
    }

    var others = attempts.filter(function (a) { return a.mode !== "mock"; });
    if (others.length) {
      root.appendChild(el("h2", null, "ฝึกและข้อสอบรายรอบล่าสุด"));
      root.appendChild(el("div", { class: "card tight" }, el("div", { class: "table-wrap" }, el("table", { class: "attempt-list" },
        el("tbody", null, others.slice(-15).reverse().map(function (a) {
          var s = a.scores || {};
          var label = a.mode === "round" ? "รายรอบ · " + ((bank.set(a.setId) || {}).title || a.setId) : a.daily ? "แผนวันนี้" : "ฝึกรายหัวข้อ";
          return el("tr", null, el("td", { class: "nowrap" }, App.util.thaiDateTime(a.finishedAt)), el("td", null, label, ui.removedNote(a) ? el("div", { class: "small muted" }, ui.removedNote(a)) : null),
            el("td", { class: "num" }, (s.correct || 0) + "/" + (s.total || 0)),
              el("td", { class: "nowrap" }, el("a", { href: "#/review/" + a.id }, "ดูเฉลย"), " ",
                deleteButton(a, label, "ถูก " + (s.correct || 0) + "/" + (s.total || 0) + " ข้อ")));
        }))))));
    }

    root.appendChild(el("div", { class: "btn-row" },
      el("a", { class: "btn primary", href: "#/exam" }, "สอบเสมือนจริง"),
      el("a", { class: "btn", href: "#/data" }, "ส่งออก / นำเข้า / ล้างประวัติ"),
      el("a", { class: "btn", href: "#/settings" }, "ตั้งค่า")));
  };

  /* ---------- ตั้งค่า ---------- */
  App.views.settings = function (root) {
    var store = App.ctx.store;
    var s = store.get("settings");
    App.ui.setTitle("ตั้งค่า");
    root.appendChild(el("h1", null, "ตั้งค่า"));
    function setv(fn) { store.update("settings", function (x) { fn(x); x.prefsAt = Date.now(); return x; }); App.applySettings(store.get("settings")); App.router.render(); }
    function radios(name, cur, opts, fn) {
      return el("div", { class: "choice-chips" }, opts.map(function (o) {
        return el("label", { class: "chip-input" },
          el("input", { type: "radio", name: name, checked: cur === o[0], onchange: function () { setv(function (x) { fn(x, o[0]); }); } }),
          el("span", null, o[1]));
      }));
    }
    function check(label, on, fn) {
      return el("label", { class: "check" }, el("input", { type: "checkbox", checked: !!on, onchange: function () { setv(fn); } }), el("span", null, label));
    }
    root.appendChild(el("fieldset", null, el("legend", null, "วุฒิที่ใช้สมัคร (เกณฑ์ผ่าน)"),
      radios("level", s.level, App.CONFIG.levels.map(function (l) { return [l.id, l.name]; }), function (x, v) { x.level = v; })));
    root.appendChild(el("fieldset", null, el("legend", null, "ที่มาเฉลยที่ยอมให้ใช้ในชุดสอบเสมือนจริง"),
      el("p", { class: "small muted" }, "เฉลยจากต้นทางใช้เสมอ · ข้อที่โจทย์/ตัวเลือกในต้นฉบับผิด และข้อซ้ำ ไม่ถูกสุ่มเข้าชุดสอบ"),
      check("เฉลยที่ Claude คิดเอง ความมั่นใจสูง", s.mockOrigins.claude_high, function (x) { x.mockOrigins.claude_high = !x.mockOrigins.claude_high; }),
      check("เฉลยที่ Claude คิดเอง ความมั่นใจกลาง", s.mockOrigins.claude_medium, function (x) { x.mockOrigins.claude_medium = !x.mockOrigins.claude_medium; }),
      check("เฉลยที่ Claude คิดเอง ความมั่นใจต่ำ", s.mockOrigins.claude_low, function (x) { x.mockOrigins.claude_low = !x.mockOrigins.claude_low; })));
    root.appendChild(el("fieldset", null, el("legend", null, "การแสดงผล"),
      el("div", { class: "small muted" }, "ขนาดตัวอักษร"),
      radios("font", s.fontSize, [["normal", "ปกติ"], ["large", "ใหญ่"], ["xlarge", "ใหญ่มาก"]], function (x, v) { x.fontSize = v; }),
      el("div", { class: "small muted", style: "margin-top:10px" }, "ธีม"),
      radios("theme", s.theme, [["light", "สว่าง"], ["dark", "มืด"]], function (x, v) { x.theme = v; })));
    root.appendChild(el("fieldset", null, el("legend", null, "ระหว่างสอบ"),
      check("เปิดกระดาษทดไว้ตั้งแต่เริ่ม", s.scratchpad, function (x) { x.scratchpad = !x.scratchpad; }),
      check("เสียงเตือนเมื่อเหลือเวลา 30, 10, 5 นาที", s.sound, function (x) { x.sound = !x.sound; })));
    root.appendChild(App.Online && App.Online.active
      ? el("p", { class: "small muted" }, "บันทึกอัตโนมัติและซิงก์ขึ้นคลาวด์กับบัญชีของคุณ · ดูรายละเอียดที่ ", el("a", { href: "#/data" }, "ข้อมูลของฉัน"))
      : el("p", { class: "small muted" }, "บันทึกอัตโนมัติในเครื่องนี้ · สำรองหรือย้ายเครื่องได้ที่ ", el("a", { href: "#/data" }, "ข้อมูลของฉัน")));
  };
})();
