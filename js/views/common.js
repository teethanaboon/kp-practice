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
      passage ? el("div", { class: "q-passage" }, passage.text) : null,
      passage && passage.image ? image(passage.image, "รูปประกอบบทความ") : null,
      el("div", { class: "q-stem" }, q.stem),
      q.image ? image(q.image, "รูปประกอบโจทย์") : null
    );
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
        el("span", { class: "txt" }, c),
        mark
      ));
    }));
  }

  /* ป้ายที่มาของเฉลย + ป้ายเตือน (SPEC 3.5) */
  function originBadges(q) {
    var out = [];
    var o = q.answer_origin;
    if (o === "source") out.push(el("span", { class: "badge ok" }, App.ORIGIN_LABELS.source));
    else if (o === "source_unmarked") out.push(el("span", { class: "badge ok" }, App.ORIGIN_LABELS.source_unmarked));
    else if (o === "claude") out.push(el("span", { class: "badge warn" },
      App.ORIGIN_LABELS.claude + " (ความมั่นใจ: " + (App.CONFIDENCE_LABELS[q.answer_confidence] || "-") + ")"));
    else out.push(el("span", { class: "badge bad" }, App.ORIGIN_LABELS.none));
    if ((q.flags || []).indexOf("answer_disputed") >= 0) out.push(el("span", { class: "badge bad" }, "⚠ เฉลยต้นทางอาจผิด"));
    if ((q.flags || []).indexOf("source_uncertain") >= 0) out.push(el("span", { class: "badge warn" }, "ต้นทางไม่แน่ใจเฉลย"));
    if ((q.flags || []).indexOf("rewritten_by_source") >= 0) out.push(el("span", { class: "badge warn" }, App.FLAG_LABELS.rewritten_by_source));
    var verified = q.verified || (App.ctx.store.get("verifiedOverrides") || {})[q.id];
    if (verified) out.push(el("span", { class: "badge primary" }, "✓ Tee ตรวจแล้ว"));
    return el("div", null, out);
  }

  /* เฉลย + คำอธิบาย + หมายเหตุ + เครดิต (ใช้ทั้งโหมดฝึกและหน้าทบทวน) */
  function answerDetails(q) {
    var parts = [originBadges(q)];
    if (q.format === "recall_only" || (q.answer === null && q.answer_text)) {
      parts.push(el("div", { class: "explain" }, el("span", { class: "explain-label" }, "คำตอบ"), q.answer_text || "-"));
    }
    if (q.explanation) {
      parts.push(el("div", { class: "explain" },
        el("span", { class: "explain-label" },
          q.explanation_origin === "claude" ? "คำอธิบาย " : "วิธีคิด/คำอธิบาย (จากต้นทาง)",
          q.explanation_origin === "claude" ? el("span", { class: "badge warn" }, "คำอธิบายโดย Claude") : null),
        q.explanation));
    }
    if (q.note) {
      var disputed = (q.flags || []).indexOf("answer_disputed") >= 0;
      parts.push(el("div", { class: "notice " + (disputed ? "bad" : "warn") }, el("strong", null, "หมายเหตุ: "), q.note));
    }
    parts.push(credit(q));
    parts.push(reportTools(q));
    return el("div", { class: "feedback" }, parts);
  }

  var REPORT_TYPES = [
    ["typo", "โจทย์/ตัวเลือกพิมพ์ผิด"],
    ["wrong_answer", "เฉลยน่าจะผิด"],
    ["image", "รูปไม่ชัด/ไม่มีรูป"],
    ["other", "อื่น ๆ"]
  ];
  function reportTypeName(t) {
    var x = REPORT_TYPES.filter(function (r) { return r[0] === t; })[0];
    return x ? x[1] : t;
  }

  /* ปุ่ม "แจ้งปัญหาข้อนี้" และ "ยืนยันเฉลยข้อนี้แล้ว" (SPEC 3.5) — จัดการ DOM ของตัวเอง ไม่ re-render ทั้งหน้า */
  function reportTools(q) {
    var store = App.ctx.store;
    var wrap = el("div", { class: "report-tools" });
    var formOpen = false, savedMsg = "";
    draw();
    return wrap;

    function draw() {
      wrap.textContent = "";
      var reps = (store.get("reports") || []).filter(function (r) { return r.qid === q.id; });
      var ver = !!(store.get("verifiedOverrides") || {})[q.id];
      var canVerify = !q.verified && (q.answer !== null && q.answer !== undefined || !!q.answer_text);
      wrap.appendChild(el("div", { class: "btn-row tight" },
        el("button", { class: "btn small", type: "button", "aria-expanded": formOpen ? "true" : "false",
          onclick: function () { formOpen = !formOpen; savedMsg = ""; draw(); } }, "⚑ แจ้งปัญหาข้อนี้"),
        canVerify ? el("button", {
          class: "btn small" + (ver ? " on" : ""), type: "button", "aria-pressed": ver ? "true" : "false",
          onclick: toggleVerify
        }, ver ? "✓ ยืนยันเฉลยแล้ว (กดเพื่อยกเลิก)" : "ยืนยันเฉลยข้อนี้แล้ว") : null,
        reps.length ? el("span", { class: "small muted" }, "แจ้งไว้ " + reps.length + " รายการ · ", el("a", { href: "#/reports" }, "ดูทั้งหมด")) : null,
        savedMsg ? el("span", { class: "small", style: "color:var(--ok)" }, savedMsg) : null));
      if (formOpen) wrap.appendChild(form());
    }

    function form() {
      var sel = el("select", { "aria-label": "ประเภทปัญหา" }, REPORT_TYPES.map(function (t) {
        return el("option", { value: t[0] }, t[1]);
      }));
      var txt = el("textarea", { rows: "3", placeholder: "รายละเอียด เช่น ตัวเลือกข้อ 3 ควรเป็น... / ตามตำราเฉลยคือข้อ...", "aria-label": "รายละเอียดปัญหา" });
      return el("div", { class: "report-form" },
        el("label", null, "ประเภท ", sel),
        txt,
        el("div", { class: "btn-row tight" },
          el("button", { class: "btn primary small", type: "button", onclick: function () {
            store.update("reports", function (list) {
              list.push({ qid: q.id, type: sel.value, text: txt.value.trim(), at: Date.now() });
              return list;
            });
            formOpen = false; savedMsg = "บันทึกแล้ว ส่งออกได้ที่หน้า \"รายการแจ้งปัญหา\"";
            draw();
          } }, "บันทึก"),
          el("button", { class: "btn small", type: "button", onclick: function () { formOpen = false; draw(); } }, "ยกเลิก")));
    }

    function toggleVerify() {
      var cur = !!(store.get("verifiedOverrides") || {})[q.id];
      if (!cur && !window.confirm("ยืนยันว่าตรวจเฉลยข้อนี้กับตำรา/แหล่งที่เชื่อถือได้แล้ว และเฉลยที่แสดงถูกต้อง?")) return;
      store.update("verifiedOverrides", function (v) {
        if (cur) delete v[q.id]; else v[q.id] = true;
        return v;
      });
      savedMsg = cur ? "ยกเลิกการยืนยันแล้ว" : "บันทึกการยืนยันแล้ว";
      draw();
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

  function setTitle(t) { document.title = (t ? t + " · " : "") + "ข้อสอบ ก.พ. ภาค ก"; }

  return {
    subjectName: subjectName, topicName: topicName, questionBody: questionBody, choiceList: choiceList,
    originBadges: originBadges, answerDetails: answerDetails, credit: credit, accBar: accBar,
    openLightbox: openLightbox, setTitle: setTitle, reportTools: reportTools,
    REPORT_TYPES: REPORT_TYPES, reportTypeName: reportTypeName
  };
})();
