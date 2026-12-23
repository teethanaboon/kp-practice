/* ส่วนประกอบหน้าจอที่ใช้ร่วมกัน: แสดงโจทย์ ตัวเลือก ป้ายที่มาเฉลย เครดิต */
window.App = window.App || {};
App.views = App.views || {};

App.ui = (function () {
  var el = App.util.el;

  function subjectName(id, short) {
    var s = App.CONFIG.subjects.filter(function (x) { return x.id === id; })[0];
    return s ? (short ? s.short : s.name) : id;
  }

  function topicName(subject, topic) {
    var t = (App.TOPICS[subject] || []).filter(function (x) { return x.id === topic; })[0];
    return t ? t.name : topic;
  }

  function choiceKey(i) { return String(i + 1); }

  /* หัวข้อ + โจทย์ + บทความ + รูป */
  function questionBody(q, label) {
    var bank = App.ctx.bank;
    var passage = bank.passageOf(q);
    return el("div", null,
      el("div", { class: "q-head" },
        el("span", { class: "q-no" }, label || ("ข้อ " + q.no)),
        el("span", { class: "badge primary" }, subjectName(q.subject, true)),
        el("span", { class: "badge" }, topicName(q.subject, q.topic)),
        q.set_kind === "real_recall" ? el("span", { class: "badge" }, "ข้อสอบจริง (จำมา)") : null
      ),
      warnFlags(q),
      passage ? el("div", { class: "q-passage" }, richText(passage.text, underlineAsked(q.stem))) : null,
      passage && passage.image ? image(passage.image, "รูปประกอบบทความ") : null,
      el("div", { class: "q-stem" }, richText(q.stem)),
      q.image ? image(q.image, "รูปประกอบโจทย์") : null
    );
  }

  /* แยกข้อความเป็นช่วง: ข้อความธรรมดา กับตาราง (2 แถวขึ้นไปที่คั่นเซลล์ด้วย "|" และจำนวนเซลล์เท่ากัน)
     คืน [{text}|{rows:[[...]]}] — "<" ในเซลล์ = รวมกับเซลล์ซ้าย */
  function tableBlocks(text) {
    var out = [], buf = [], rows = [];
    function flushText() { if (buf.length) { out.push({ text: buf.join("\n") }); buf = []; } }
    function flushRows() {
      if (rows.length >= 2) { flushText(); out.push({ rows: rows.map(function (r) { return r.cells; }) }); }
      else rows.forEach(function (r) { buf.push(r.raw); });
      rows = [];
    }
    String(text || "").split("\n").forEach(function (ln) {
      var cells = ln.indexOf("|") >= 0 ? ln.split("|").map(function (c) { return c.trim(); }) : null;
      var cols = cells && columnRow(cells);
      if (cols) { flushRows(); flushText(); out.push({ rows: cols }); }
      else if (cells && cells.length >= 2) {
        if (rows.length && rows[0].cells.length !== cells.length) flushRows();
        rows.push({ raw: ln, cells: cells });
      } else { flushRows(); buf.push(ln); }
    });
    flushRows(); flushText();
    return out;
  }
  // บรรทัดเดียวแบบ "สดมภ์ ก. … | สดมภ์ ข. … | สดมภ์ ค. …" (หรือ เงื่อนไข …) → ตารางหัว 1 แถว ข้อมูล 1 แถว
  function columnRow(cells) {
    var parts = cells.map(function (c) { return c.match(/^((?:สดมภ์|คอลัมน์)\s*[กขค]|เงื่อนไข)[.:]?\s+([\s\S]+)$/); });
    if (parts.length < 2 || !parts.every(Boolean)) return null;
    return [parts.map(function (m) { return m[1]; }), parts.map(function (m) { return m[2]; })];
  }
  var NUMERIC = /^(?:[-+]?\s?\d[\d.,\/%]*|\?|-|)$/;
  function tableNode(rows) {
    var isNum = function (c) { return NUMERIC.test(c); };
    var grid = rows.every(function (r) { return r.every(isNum); });
    // หัวตาราง = แถวบน ๆ จนกว่าจะเจอแถวที่ช่องข้อมูลส่วนใหญ่เป็นตัวเลข
    var h = grid ? 0 : 1;
    if (!grid) while (h < rows.length - 1 && rows[h].slice(1).filter(isNum).length * 2 <= rows[h].length - 1) h++;
    // หัวซ้อน: แถวเลขลำดับใต้หัวที่รวมเซลล์ (มุมซ้ายว่าง) ยังเป็นหัว
    while (h > 0 && h < rows.length - 1 && rows[h][0] === "") h++;
    var tr = function (r, head) {
      var cells = [];
      r.forEach(function (c, i) {
        if (c === "<" && cells.length) { cells[cells.length - 1].span++; return; }
        cells.push({ c: c, span: 1, i: i });
      });
      return el("tr", null, cells.map(function (x) {
        return el(head ? "th" : "td", { class: !head && !grid && rows.length > 2 && x.i > 0 && isNum(x.c) ? "num" : null, colspan: x.span > 1 ? x.span : null },
          x.c === "?" ? el("strong", { class: "q-unknown" }, "?") : x.c);
      }));
    };
    return el("div", { class: "table-wrap q-table" }, el("table", { class: grid ? "num-grid" : null },
      h ? el("thead", null, rows.slice(0, h).map(function (r) { return tr(r, true); })) : null,
      el("tbody", null, rows.slice(h).map(function (r) { return tr(r, false); }))));
  }
  function richText(text, force) {
    var blocks = tableBlocks(text);
    if (!blocks.some(function (b) { return b.rows; })) return force === false ? text : stemNodes(text, force);
    return blocks.map(function (b) { return b.rows ? tableNode(b.rows) : el("div", null, b.text); });
  }

  /* แยกโจทย์เป็นช่วงข้อความ เพื่อขีดเส้นใต้จริง:
     1) บรรทัด "คำที่ขีดเส้นใต้: ก = คำ, ข = คำ" → ขีดเส้นใต้คำนั้นในโจทย์ (ตามลำดับ) แล้วซ่อนบรรทัดนี้
     2) โจทย์ที่บอกว่า "ขีดเส้นใต้"/"underlined" และมีคำใน [วงเล็บเหลี่ยม] → ขีดเส้นใต้คำในวงเล็บ (รวมถึงในบทความของข้อนั้น)
     3) ตัวเลือกที่ลงท้ายด้วย "(ขีดเส้นใต้: คำ)" → ขีดเส้นใต้คำนั้นในตัวเลือก (choiceNodes)
     คืน [{t, u:true|false, label}] หรือ null ถ้าไม่ต้องแปลง/หาคำไม่เจอ (แสดงโจทย์ตามเดิม) */
  function underlineAsked(stem) { return /ขีดเส้นใต้|underlined/i.test(stem || ""); }
  function underlineParts(stem, force) {
    stem = String(stem || "");
    var m = stem.match(/(^|\n)\s*(?:คำ|ข้อความ)?ที่ขีดเส้นใต้\s*:\s*([^\n]+)\s*$/);
    var ranges = [], body;
    if (m) {
      body = stem.slice(0, m.index).replace(/\s+$/, "");
      var items = m[2].split(/,\s*(?=[^,=]{1,16}\s*=)/);
      var pos = 0, ok = items.length > 0;
      items.forEach(function (it) {
        var mm = it.match(/^\s*([^=]{1,16}?)\s*=\s*(.+?)\s*$/);
        if (!ok || !mm) { ok = false; return; }
        var idx = body.indexOf(mm[2], pos);
        if (idx < 0) idx = body.indexOf(mm[2]);
        if (idx < 0) { ok = false; return; }
        // ไม่ต้องกำกับเลขซ้ำ ถ้าโจทย์พิมพ์เลขไว้ติดกับคำอยู่แล้ว หรือเป็น "ข้อความที่ 1"
        var end = idx + mm[2].length, near = body.slice(Math.max(0, idx - 6), idx) + body.slice(end, end + 6);
        ranges.push({ s: idx, e: end, label: near.indexOf(mm[1]) >= 0 || /^ข้อความ/.test(mm[1]) ? null : mm[1] });
        pos = idx + mm[2].length;
      });
      if (!ok) return null;
    } else if ((force || underlineAsked(stem)) && /\[[^\]\n]+\]/.test(stem)) {
      body = "";
      var re = /\[([^\]\n]+)\]/g, last = 0, x;
      while ((x = re.exec(stem))) {
        body += stem.slice(last, x.index);
        ranges.push({ s: body.length, e: body.length + x[1].length, label: null });
        body += x[1];
        last = x.index + x[0].length;
      }
      body += stem.slice(last);
    } else return null;
    ranges.sort(function (a, b) { return a.s - b.s; });
    var out = [], cur = 0;
    for (var i = 0; i < ranges.length; i++) {
      var r = ranges[i];
      if (r.s < cur) return null; // คำซ้อนกัน หาตำแหน่งไม่ชัด
      if (r.s > cur) out.push({ t: body.slice(cur, r.s), u: false });
      out.push({ t: body.slice(r.s, r.e), u: true, label: r.label });
      cur = r.e;
    }
    if (cur < body.length) out.push({ t: body.slice(cur), u: false });
    return out;
  }
  function choiceNodes(c) {
    var m = String(c || "").match(/^([\s\S]*?)\s*\(ขีดเส้นใต้:\s*([^)]+?)\s*\)\s*$/);
    var i = m ? m[1].indexOf(m[2]) : -1;
    return i < 0 ? c : [m[1].slice(0, i), el("u", null, m[2]), m[1].slice(i + m[2].length)];
  }
  function stemNodes(stem, force) {
    var parts = underlineParts(stem, force);
    if (!parts) return stem;
    return parts.map(function (p) {
      if (!p.u) return p.t;
      return el("span", null, el("u", null, p.t), p.label ? el("sub", { class: "u-label" }, p.label) : null);
    });
  }

  /* โหลดรูปของข้อถัด ๆ ไปไว้ก่อน (โจทย์และบทความ) เปิดถึงแล้วรูปขึ้นทันที */
  var preloaded = {};
  function preload(qs) {
    if (window.IMAGE_DATA) return;  // ไฟล์พกพามีรูปในตัวแล้ว
    qs.filter(Boolean).forEach(function (q) {
      var p = App.ctx.bank.passageOf(q);
      [q.image, p && p.image].filter(Boolean).forEach(function (src) {
        if (preloaded[src]) return;
        preloaded[src] = true;
        var get = App.Online && App.Online.active ? App.Online.imageUrl(src) : Promise.resolve(src);
        get.then(function (u) { var im = new Image(); im.onerror = function () { delete preloaded[src]; }; im.src = u; })
          .catch(function () { delete preloaded[src]; });
      });
    });
  }

  function image(src, alt) {
    // ไฟล์พกพาไฟล์เดียวเก็บรูปไว้ใน window.IMAGE_DATA (data URI)
    if (window.IMAGE_DATA && window.IMAGE_DATA[src]) src = window.IMAGE_DATA[src];
    // เวอร์ชันออนไลน์: รูปอยู่ใน bucket ส่วนตัว ต้องโหลดพร้อม token
    else if (App.Online && App.Online.active) {
      var img = el("img", { class: "q-img", alt: alt });
      App.Online.imageUrl(src).then(function (u) {
        img.src = u;
        img.addEventListener("click", function () { openLightbox(u); });
      }, function () { img.alt = alt + " (โหลดรูปไม่ได้ ลองรีเฟรช)"; });
      return el("p", null, img);
    }
    return el("p", null, el("img", {
      class: "q-img", src: src, alt: alt,
      onclick: function () { openLightbox(src); }
    }));
  }

  function openLightbox(src) {
    var box = el("div", { class: "lightbox", role: "dialog", "aria-label": "รูปขยาย" }, el("img", { src: src, alt: "" }));
    function close() { box.remove(); document.removeEventListener("keydown", onKey, true); }
    function onKey(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
    box.addEventListener("click", close);
    document.addEventListener("keydown", onKey, true);
    document.body.appendChild(box);
  }

  // ป้ายเตือนที่ต้องเห็นก่อนตอบ (ไม่เปิดเผยเฉลย)
  function warnFlags(q) {
    var show = ["incomplete_choices", "source_error", "uncertain_transcription", "needs_image"];
    var f = (q.flags || []).filter(function (x) { return show.indexOf(x) >= 0; });
    if (!f.length) return null;
    return el("div", null, f.map(function (x) { return el("span", { class: "badge warn" }, "⚠ " + App.FLAG_LABELS[x]); }));
  }

  /* ตัวเลือก: state = {selected, reveal, onPick(i)} */
  function choiceList(q, state) {
    state = state || {};
    if (q.format === "recall_only") return null;
    return el("ol", { class: "choices" }, q.choices.map(function (c, i) {
      var n = i + 1, cls = "choice", mark = null;
      if (state.reveal) {
        if (n === q.answer) { cls += " correct"; mark = el("span", { class: "mark", style: "color:var(--ok)" }, "✓ เฉลย"); }
        else if (n === state.selected) { cls += " wrong"; mark = el("span", { class: "mark", style: "color:var(--bad)" }, "✗ คำตอบของคุณ"); }
        if (n === q.answer && n === state.selected) mark = el("span", { class: "mark", style: "color:var(--ok)" }, "✓ คุณตอบถูก");
      } else if (n === state.selected) {
        cls += " selected";
      }
      return el("li", null, el("button", {
        type: "button", class: cls, disabled: !state.onPick,
        "aria-pressed": n === state.selected ? "true" : "false",
        onclick: state.onPick ? function () { state.onPick(n); } : null
      },
        el("span", { class: "key" }, choiceKey(i)),
        el("span", { class: "txt" }, choiceNodes(c)),
        mark
      ));
    }));
  }

  function isVerified(q) { return !!q.verified || !!(App.ctx.store.get("verifiedOverrides") || {})[q.id]; }
  // ปุ่มยืนยันเฉลย: เว็บเห็นเฉพาะผู้ดูแล ส่วนแอปไฟล์ในเครื่องไม่มีระบบบัญชี ถือว่าเจ้าของเครื่องเป็นผู้ดูแล
  function canVerify() { return !(App.Online && App.Online.active) || !!App.Online.isAdmin; }

  /* ป้ายเตือนเล็กที่เห็นเสมอ: ข้อที่ Claude คิดเฉลยเองและยังไม่ยืนยัน กับเฉลยที่น่าสงสัย (ที่มาอื่น ๆ อยู่ใน "ที่มาของข้อนี้") */
  function claudeBadge(q) {
    if (q.answer_origin !== "claude" || isVerified(q)) return null;
    return el("span", { class: "badge warn" }, "Claude คิดเฉลยเอง · มั่นใจ" + (App.CONFIDENCE_LABELS[q.answer_confidence] || "-") + " · ยังไม่ยืนยัน");
  }
  function mainBadges(q) {
    var out = [claudeBadge(q)];
    if ((q.flags || []).indexOf("answer_disputed") >= 0) out.push(el("span", { class: "badge bad" }, "⚠ เฉลยต้นทางอาจผิด"));
    if ((q.flags || []).indexOf("source_uncertain") >= 0) out.push(el("span", { class: "badge warn" }, "ต้นทางไม่แน่ใจเฉลย"));
    out = out.filter(Boolean);
    return out.length ? el("div", null, out) : null;
  }

  /* ที่มาของข้อนี้ (พับไว้): ที่มาเฉลย ที่มาโจทย์ หมายเหตุ และเครดิต */
  function originDetails(q) {
    var o = q.answer_origin, f = q.flags || [], lines = [];
    lines.push("เฉลย: " + (o === "claude" && isVerified(q) ? "Claude คิดเอง" : App.ORIGIN_LABELS[o] || App.ORIGIN_LABELS.none) +
      (o === "claude" ? " (ความมั่นใจ: " + (App.CONFIDENCE_LABELS[q.answer_confidence] || "-") + ")" : ""));
    ["claude_written", "claude_choices", "rewritten_by_source"].forEach(function (x) { if (f.indexOf(x) >= 0) lines.push(App.FLAG_LABELS[x]); });
    if (q.explanation) lines.push("คำอธิบาย: " + (q.explanation_origin === "claude" ? "Claude เขียน" : "จากต้นทาง"));
    if (q.verified) lines.push("✓ Tee ตรวจแล้ว"); else if (isVerified(q)) lines.push("✓ คุณยืนยันเฉลยแล้ว");
    return el("div", { class: "origin-box small" }, lines.map(function (l) { return el("div", null, l); }),
      q.note && f.indexOf("answer_disputed") < 0 ? el("div", null, el("strong", null, "หมายเหตุ: "), q.note) : null,
      credit(q));
  }

  /* เฉลย + คำอธิบาย เป็นหลัก แล้วตามด้วยแถวเครื่องมือเล็ก ๆ (ที่มาของข้อนี้ / ยืนยัน / รายงานปัญหา) ใช้ทุกหน้าที่มีเฉลย
     opts.noBadge = หน้านั้นแสดงป้าย Claude ไว้ที่อื่นแล้ว · opts.noReport = หน้านั้นวางปุ่มรายงานไว้ที่อื่นแล้ว */
  function answerDetails(q, opts) {
    var parts = [opts && opts.noBadge ? null : mainBadges(q)];
    if (q.format === "recall_only" || (q.answer === null && q.answer_text)) {
      parts.push(el("div", { class: "explain" }, el("span", { class: "explain-label" }, "คำตอบ"), q.answer_text || "-"));
    }
    if (q.explanation) {
      parts.push(el("div", { class: "explain" }, el("span", { class: "explain-label" }, "คำอธิบาย"), q.explanation));
    }
    if (q.note && (q.flags || []).indexOf("answer_disputed") >= 0) {
      parts.push(el("div", { class: "notice bad" }, el("strong", null, "หมายเหตุ: "), q.note));
    }
    parts.push(originTools(q));
    if (!(opts && opts.noReport)) parts.push(reportButton(q, { reveal: true }));
    return el("div", { class: "feedback" }, parts);
  }

  /* เหตุผลที่แจ้งได้ (ต้องตรงกับ check ของตาราง public.reports) */
  var REPORT_TYPES = [
    ["incomplete", "โจทย์ไม่สมบูรณ์"],
    ["no_answer", "ไม่มีคำตอบที่ถูก"],
    ["wrong_answer", "เฉลยน่าจะผิด"],
    ["typo", "พิมพ์ผิด"],
    ["image", "รูปไม่ชัด/ไม่มีรูป"],
    ["other", "อื่น ๆ"]
  ];
  function reportTypeName(t) {
    var x = REPORT_TYPES.filter(function (r) { return r[0] === t; })[0];
    return x ? x[1] : t;
  }

  /* ปุ่ม "รายงานปัญหาข้อนี้" + ฟอร์มเลือกเหตุผล ใช้ทุกหน้าที่มีโจทย์ — จัดการ DOM ของตัวเอง ไม่ re-render ทั้งหน้า
     opts.reveal = หน้านั้นเปิดเฉลยแล้ว จึงให้บอกเฉลยที่ถูก/แก้ข้อความได้ (ก่อนตอบห้ามแสดงอะไรที่บอกใบ้เฉลย) */
  function reportButton(q, opts) {
    var store = App.ctx.store, reveal = !!(opts && opts.reveal);
    var online = App.Online && App.Online.active && App.Online.sendReport;
    var wrap = el("div", { class: "report-box" }), open = false, msg = "";
    draw();
    return wrap;

    function draw() {
      wrap.textContent = "";
      var reps = (store.get("reports") || []).filter(function (r) { return r.qid === q.id; });
      var last = reps[reps.length - 1];
      wrap.appendChild(el("div", { class: "btn-row tight" },
        el("button", { class: "btn small", type: "button", "aria-expanded": open ? "true" : "false",
          onclick: function () { open = !open; msg = ""; draw(); (wrap.querySelector(open ? "input" : "button")).focus({ preventScroll: true }); } }, "⚠ รายงานปัญหาข้อนี้"),
        msg ? el("span", { class: "small ok-text", role: "status" }, msg)
          : last ? el("span", { class: "small muted" }, "รายงานแล้ว: " + reportTypeName(last.type), reveal ? [" · ", el("a", { href: "#/reports" }, "ดูทั้งหมด")] : null) : null));
      if (open) wrap.appendChild(form());
    }

    function form() {
      var hasChoices = q.format !== "recall_only" && q.choices && q.choices.length, type = "";
      var types = REPORT_TYPES.filter(function (t) { return reveal || t[0] !== "wrong_answer"; });
      var radios = el("fieldset", { class: "report-types" }, el("legend", null, "ข้อนี้มีปัญหาอะไร"), types.map(function (t) {
        return el("label", null, el("input", { type: "radio", name: "report-" + q.id, value: t[0],
          onchange: function () { type = t[0]; err.textContent = ""; sync(); } }), " ", t[1]);
      }));
      // เฉลยน่าจะผิด → เลือกเฉลยที่ถูก
      var ansSel = hasChoices && reveal ? el("select", { "aria-label": "เฉลยที่ถูก" },
        el("option", { value: "" }, "— ไม่แน่ใจ —"),
        q.choices.map(function (c, i) {
          return el("option", { value: String(i + 1), disabled: i + 1 === q.answer }, choiceKey(i) + " " + shorten(c));
        })) : null;
      var ansBox = ansSel ? el("label", null, "เฉลยที่ถูกคือ ", ansSel) : null;
      // พิมพ์ผิด → แก้ข้อความตรงนี้
      var stemIn = null, choiceIns = [], typoBox = null;
      if (reveal) {
        stemIn = el("textarea", { rows: "3", "aria-label": "โจทย์ที่ถูก" });
        stemIn.value = q.stem || "";
        choiceIns = hasChoices ? q.choices.map(function (c) { var t = el("input", { type: "text", class: "online-input" }); t.value = c; return t; }) : [];
        typoBox = el("div", { class: "report-fix" },
          el("div", { class: "small muted" }, "แก้โจทย์/ตัวเลือกให้ถูกได้เลย (ไม่บังคับ)"), stemIn,
          choiceIns.map(function (t, i) { return el("label", { class: "report-choice" }, choiceKey(i) + " ", t); }));
      }
      var txt = el("textarea", { rows: "2", placeholder: "รายละเอียดเพิ่มเติม (ไม่บังคับ)", "aria-label": "รายละเอียดปัญหา" });
      var err = el("div", { class: "small bad-text", role: "alert" });
      var sendBtn = el("button", { class: "btn primary small", type: "button", onclick: send }, online ? "ส่งรายงาน" : "บันทึกรายงาน");
      sync();
      return el("div", { class: "report-form" }, radios, ansBox, typoBox, txt,
        el("div", { class: "small muted" }, "ข้อที่รายงานจะไม่ถูกสุ่มมาให้คุณอีกจนกว่าจะตรวจแก้" + (reveal ? " ยกเว้นข้อที่คุณเลือกเฉลยหรือแก้ข้อความให้แล้ว" : "")), err,
        el("div", { class: "btn-row tight" }, sendBtn,
          el("button", { class: "btn small", type: "button", onclick: function () { open = false; draw(); } }, "ยกเลิก")));

      function sync() {
        if (ansBox) ansBox.style.display = type === "wrong_answer" ? "" : "none";
        if (typoBox) typoBox.style.display = type === "typo" ? "" : "none";
        txt.placeholder = type === "other" ? "เล่าสั้น ๆ ว่าเจอปัญหาอะไร" : "รายละเอียดเพิ่มเติม (ไม่บังคับ)";
      }
      async function send() {
        var r = { qid: q.id, type: type, text: txt.value.trim(), at: Date.now() };
        if (!type) { err.textContent = "เลือกเหตุผลก่อนส่ง"; return; }
        if (type === "other" && !r.text) { err.textContent = "พิมพ์บอกสั้น ๆ ว่าเจอปัญหาอะไร"; txt.focus(); return; }
        if (type === "wrong_answer" && ansSel && ansSel.value) r.answer = Number(ansSel.value);
        if (type === "typo" && reveal) {
          var ns = stemIn.value.trim();
          if (ns && ns !== String(q.stem || "").trim()) r.stem = ns;
          var nc = choiceIns.map(function (t) { return t.value.trim(); });
          if (nc.length && nc.some(function (v, i) { return v !== String(q.choices[i]).trim(); }) && nc.every(Boolean)) r.choices = nc;
        }
        sendBtn.disabled = true;
        sendBtn.textContent = "กำลังส่ง…";
        store.update("reports", function (list) { list.push(r); return list; });
        var sent = online ? await App.Online.sendReport(r) : false;
        App.Fixes.refresh();
        open = false;
        msg = sent ? "✓ ส่งรายงานแล้ว ขอบคุณที่ช่วยแจ้ง" : online ? "บันทึกแล้ว จะส่งให้เองเมื่อต่อเน็ตได้" : "✓ บันทึกรายงานแล้ว";
        if (!wrap.isConnected) return;
        if (App.Fixes.hides(r)) { draw(); wrap.querySelector("button").focus({ preventScroll: true }); }
        else App.router.render(); // แก้เฉลย/ข้อความแล้ว แสดงของใหม่ทันที
      }
    }
    function shorten(s) { s = String(s || ""); return s.length > 40 ? s.slice(0, 40) + "…" : s; }
  }

  /* แถวเครื่องมือใต้คำอธิบาย: ที่มาของข้อนี้ / ยืนยันเฉลย (SPEC 3.5) */
  function originTools(q) {
    var store = App.ctx.store;
    var wrap = el("div", { class: "report-tools" });
    var originOpen = false, savedMsg = "";
    draw();
    return wrap;

    function draw() {
      wrap.textContent = "";
      var ver = !!(store.get("verifiedOverrides") || {})[q.id];
      var showVerify = canVerify() && !q.verified && (q.answer !== null && q.answer !== undefined || !!q.answer_text);
      wrap.appendChild(el("div", { class: "btn-row tight" },
        el("button", { class: "link-btn", type: "button", "aria-expanded": originOpen ? "true" : "false",
          onclick: function () { originOpen = !originOpen; redraw(0); } }, (originOpen ? "▾ " : "▸ ") + "ที่มาของข้อนี้"),
        showVerify ? el("button", {
          class: "link-btn" + (ver ? " on" : ""), type: "button", "aria-pressed": ver ? "true" : "false",
          onclick: toggleVerify
        }, ver ? "✓ ยืนยันเฉลยแล้ว (กดเพื่อยกเลิก)" : "ยืนยันเฉลยข้อนี้แล้ว") : null,
        savedMsg ? el("span", { class: "small", style: "color:var(--ok)" }, savedMsg) : null));
      if (originOpen) wrap.appendChild(originDetails(q));
    }
    // วาดใหม่แล้วโฟกัสยังอยู่ที่ปุ่มที่เพิ่งกด (คนใช้คีย์บอร์ดไม่ต้องไล่ใหม่)
    function redraw(i) { draw(); var b = wrap.querySelectorAll(".btn-row button")[i]; if (b) b.focus({ preventScroll: true }); }

    async function toggleVerify() {
      var cur = !!(store.get("verifiedOverrides") || {})[q.id];
      if (!cur && !await ask("ยืนยันเฉลยข้อนี้?", "ยืนยันว่าตรวจกับตำราหรือแหล่งที่เชื่อถือได้แล้ว และเฉลยที่แสดงถูกต้อง ป้ายเตือน \"ยังไม่ยืนยัน\" ของข้อนี้จะหายไป", "ยืนยันว่าถูกต้อง", false, "ยังไม่ยืนยัน")) return;
      store.setVerified(q.id, !cur);
      savedMsg = cur ? "ยกเลิกการยืนยันแล้ว" : "บันทึกการยืนยันแล้ว";
      redraw(1);
    }
  }

  function credit(q) {
    var bank = App.ctx.bank;
    var qs = bank.sourceName(q, "questions"), as = bank.sourceName(q, "answers");
    var lines = [];
    lines.push("ที่มาโจทย์: " + (qs || "-") + " · " + (q.set_title || q.set_id) + " ข้อ " + q.no +
      " · " + fileName(q.source_ref) + pageText(q.source_ref));
    if (q.answer_ref) lines.push("ที่มาเฉลย: " + (as || "-") + " · " + fileName(q.answer_ref) + pageText(q.answer_ref));
    return el("div", { class: "credit" }, lines.map(function (l) { return el("div", null, l); }));
  }

  function fileName(ref) { return ref && ref.file ? ref.file.split("/").pop() : ""; }
  function pageText(ref) {
    if (!ref) return "";
    if (ref.page) return " หน้า " + ref.page;
    if (ref.section) return " หัวข้อ " + ref.section;
    return "";
  }

  function accBar(label, correct, total) {
    var p = total ? Math.round(correct / total * 100) : 0;
    var lvl = p < 50 ? "low" : p < 70 ? "mid" : "high";
    return el("div", { class: "bar-row" },
      el("span", null, label),
      el("div", { class: "bar " + lvl }, el("i", { style: "width:" + p + "%" })),
      el("span", { class: "small nowrap" }, correct + "/" + total + " (" + p + "%)"));
  }

  /* กล่องโต้ตอบของแอป (แทน window.confirm) opts: {title, body: node|[nodes], buttons: [{text, value, primary, danger}]}
     คืน Promise<value> (กด Esc หรือพื้นหลัง = "cancel") */
  // ตารางกว้าง (class "stack"): บนมือถือแสดงเป็นรายการซ้อนแนวตั้ง โดยใช้หัวตารางเป็นป้ายหน้าแต่ละช่อง
  function labelTables(root) {
    Array.prototype.forEach.call(root.querySelectorAll("table.stack"), function (t) {
      var heads = Array.prototype.map.call(t.querySelectorAll("thead th"), function (h) { return h.textContent; });
      Array.prototype.forEach.call(t.querySelectorAll("tbody tr"), function (r) {
        Array.prototype.forEach.call(r.children, function (c, i) { c.setAttribute("data-label", heads[i] || ""); });
      });
    });
  }
  var closeActive = null;
  function closeModal() { if (closeActive) closeActive("cancel"); }
  // ถามยืนยันด้วยกล่องของแอป คืน Promise<boolean> · ข้อความบนปุ่มทั้งสองต้องบอกผลที่จะเกิด
  function ask(title, body, okText, danger, cancelText) {
    return modal({ title: title, body: body, buttons: [
      { text: okText, value: "ok", primary: !danger, danger: danger }, { text: cancelText || "ยกเลิก", value: "cancel", focus: true }
    ] }).then(function (v) { return v === "ok"; });
  }
  function modal(opts) {
    return new Promise(function (resolve) {
      var prevFocus = document.activeElement;
      var box = el("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": opts.title || "" });
      var btns = (opts.buttons || [{ text: "ตกลง", value: "ok", primary: true }]).filter(Boolean).map(function (b) {
        return el("button", { type: "button", class: "btn" + (b.primary ? " primary" : "") + (b.danger ? " danger" : ""),
          onclick: function () { close(b.value); } }, b.text);
      });
      box.appendChild(el("div", { class: "modal-card" },
        opts.title ? el("h2", { style: "margin-top:0" }, opts.title) : null,
        el("div", null, opts.body),
        el("div", { class: "btn-row modal-buttons" }, btns)));
      function onKey(e) {
        if (e.key === "Escape") { e.stopPropagation(); close("cancel"); return; }
        if (e.key !== "Tab" || !btns.length) return;   // Tab วนอยู่ในกล่อง ไม่หลุดไปหน้าข้างหลัง
        var last = btns[btns.length - 1], a = document.activeElement;
        if (!box.contains(a) || (e.shiftKey ? a === btns[0] : a === last)) { e.preventDefault(); (e.shiftKey ? last : btns[0]).focus(); }
      }
      function close(v) {
        box.remove();
        closeActive = null;
        document.removeEventListener("keydown", onKey, true);
        if (prevFocus && prevFocus.focus) try { prevFocus.focus(); } catch (e) { /* ข้าม */ }
        resolve(v);
      }
      box.addEventListener("click", function (e) { if (e.target === box) close("cancel"); });
      document.addEventListener("keydown", onKey, true);
      document.body.appendChild(box);
      closeActive = close;
      var fi = (opts.buttons || []).filter(Boolean).map(function (b) { return !!b.focus; }).indexOf(true);
      if (btns[Math.max(fi, 0)]) btns[Math.max(fi, 0)].focus();
    });
  }

  /* ---------- ปุ่มและป้ายที่ใช้หลายหน้า ---------- */
  // ไปหน้าฝึกโดยเลือกวิชา/หัวข้อไว้แล้ว (topics ว่าง = ทั้งวิชา)
  function trainTopics(subject, topics) {
    App.state = App.state || {};
    App.state.weakTopics = { subject: subject, topics: topics || [] };
    location.hash = "#/practice";
  }
  function trainButton(subject, topic) {
    return el("button", { class: "btn small", type: "button", "aria-label": "ฝึกหัวข้อนี้: " + topicName(subject, topic),
      onclick: function () { trainTopics(subject, [topic]); } }, "ฝึกหัวข้อนี้");
  }
  /* แถวความแม่นยำของหัวข้อ: x = {key, correct, attempts, few} sub = ข้อความเล็กใต้แถบ */
  function topicRow(x, sub, withSubject) {
    var p = x.key.split("/"), name = (withSubject ? subjectName(p[0], true) + " · " : "") + topicName(p[0], p[1]);
    return el("div", { class: "topic-row" + (x.few ? " few" : "") },
      el("div", { class: "topic-main" },
        x.attempts ? accBar(name, x.correct, x.attempts) : el("div", { class: "bar-row" }, el("span", null, name), el("span", { class: "small muted" }, "ยังไม่ได้ตอบ")),
        sub || x.few ? el("div", { class: "small muted" }, x.few ? el("span", { class: "badge" }, "ข้อมูลยังน้อย") : null, sub || null) : null),
      trainButton(p[0], p[1]));
  }
  // คำอธิบายคีย์ลัด ใช้ข้อความเดียวกันทุกหน้า (ซ่อนบนจอสัมผัสด้วย CSS)
  function keyHint(more) {
    var k = function (t) { return el("span", { class: "kbd" }, t); };
    return el("p", { class: "small muted key-hint" }, "คีย์ลัด: ", k("1"), " ", k("2"), " ", k("3"), " … เลือกตัวเลือกตามเลขหน้าข้อ · ", k("←"), " ", k("→"), " เปลี่ยนข้อ",
      (more || []).map(function (m) { return [" · ", k(m[0]), " " + m[1]]; }));
  }
  // ปุ่มกลับขึ้นด้านบน โผล่เมื่อเลื่อนลงไกล (ใช้กับหน้ายาว)
  function toTop() {
    var b = el("button", { type: "button", class: "to-top", onclick: function () { window.scrollTo(0, 0); } }, "↑", el("span", null, " กลับขึ้นด้านบน"));
    var show = function () { b.classList.toggle("show", window.scrollY > 600); };
    document.body.appendChild(b);
    window.addEventListener("scroll", show, { passive: true });
    show();
    App.router.onLeave(function () { b.remove(); window.removeEventListener("scroll", show); });
  }
  // ย่อโจทย์เป็นบรรทัดเดียว
  function snippet(s, n) { s = String(s || "").replace(/\s+/g, " ").trim(); n = n || 110; return s.length > n ? s.slice(0, n) + "…" : s; }

  /* ฐานเดียวกันทุกหน้า: ข้อที่ทำได้ = มีตัวเลือกและเฉลย ไม่นับข้อซ้ำ (dup) · seen = เคยตอบแล้ว · gone = เคยตอบแต่ถูกตัดจากคลังแล้ว */
  function bankCounts() {
    var qstats = App.ctx.store.get("qstats"), qs = App.ctx.bank.questions, c = { total: qs.length, answerable: 0, seen: 0, cards: 0, gone: 0 };
    // นับไม่ซ้ำ: ข้อเดียวกันที่อยู่หลายเล่มนับเป็นข้อเดียว เหมือนตอนฝึกและสอบ
    var agg = App.Scoring.topicTotals(qs, qstats);
    Object.keys(agg).forEach(function (k) { c.answerable += agg[k].total; c.seen += agg[k].seen; });
    c.dup = qs.filter(function (q) { return q.format === "mcq" && q.answer !== null && q.answer !== undefined; }).length - c.answerable;
    c.cards = App.Flash.cards(qs).length;
    c.gone = Object.keys(qstats).filter(function (id) { return qstats[id].seen && !App.ctx.bank.get(id); }).length;
    return c;
  }
  // ที่มาเฉลยที่เปิดไว้ตอนแรก (หน้าฝึกและสมุดข้อผิด): Claude คิดเองแบบมั่นใจกลาง/ต่ำ ปิดไว้ก่อน อาจผิด
  function defaultOrigins() { return { source: true, source_unmarked: true, claude_high: true, claude_medium: false, claude_low: false }; }
  // จำนวนในสมุดข้อผิด ใช้ตัวเลขเดียวกันทุกหน้า: shown = ที่หน้าสมุดข้อผิดแสดงตอนเปิด, hidden = ซ่อนเพราะเฉลยยังไม่แน่ใจ
  function wrongCount() {
    var bank = App.ctx.bank, qstats = App.ctx.store.get("qstats");
    var all = App.Picker.filterPractice(bank.questions, { onlyWrong: true }, qstats).length;
    var shown = App.Picker.filterPractice(bank.questions, { onlyWrong: true, origins: defaultOrigins() }, qstats).length;
    return { shown: shown, hidden: all - shown };
  }
  // ชุดที่เคยทำซึ่งคลังตัดข้อออกภายหลัง: คะแนนเป็นของตอนที่ทำ บอกไว้ไม่ให้ดูขัดกับจำนวนข้อปัจจุบัน
  function removedNote(a) {
    var gone = (a.questionIds || []).filter(function (id) { return !App.ctx.bank.get(id); }).length;
    return gone ? "ตอนทำมี " + a.questionIds.length + " ข้อ ตัดออกภายหลัง " + gone + " ข้อ" : "";
  }
  function fmtInt(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, ","); }

  function setTitle(t) { document.title = (t ? t + " · " : "") + "ข้อสอบ ก.พ. ภาค ก"; }

  return {
    subjectName: subjectName, topicName: topicName, questionBody: questionBody, underlineParts: underlineParts, tableBlocks: tableBlocks, tableNode: tableNode, preload: preload, choiceNodes: choiceNodes, choiceList: choiceList,
    claudeBadge: claudeBadge, mainBadges: mainBadges, canVerify: canVerify, trainTopics: trainTopics, topicRow: topicRow, keyHint: keyHint, toTop: toTop, defaultOrigins: defaultOrigins, wrongCount: wrongCount, removedNote: removedNote,
    snippet: snippet, bankCounts: bankCounts, fmtInt: fmtInt, answerDetails: answerDetails, credit: credit, accBar: accBar,
    openLightbox: openLightbox, setTitle: setTitle, modal: modal, ask: ask, labelTables: labelTables, closeModal: closeModal, reportButton: reportButton,
    REPORT_TYPES: REPORT_TYPES, reportTypeName: reportTypeName
  };
})();
