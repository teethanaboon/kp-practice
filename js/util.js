/* ตัวช่วยทั่วไป: สุ่มแบบกำหนด seed, วันที่ไทย, สร้าง DOM อย่างปลอดภัย */
window.App = window.App || {};

App.util = (function () {
  var THAI_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

  // สุ่มแบบกำหนด seed ได้ (mulberry32) คืนฟังก์ชันที่ให้เลข [0,1)
  function rng(seed) {
    var a = (seed === undefined ? Date.now() : seed) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rand) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // สุ่มแบบถ่วงน้ำหนัก ไม่ซ้ำ (Efraimidis–Spirakis) weightFn(item) > 0
  function weightedSample(arr, n, weightFn, rand) {
    var keyed = arr.map(function (x) {
      var w = Math.max(weightFn(x), 1e-9);
      return { x: x, k: Math.pow(rand() || 1e-12, 1 / w) };
    });
    keyed.sort(function (p, q) { return q.k - p.k; });
    return keyed.slice(0, n).map(function (p) { return p.x; });
  }

  // "2026-05-23" หรือ Date/timestamp → "23 พ.ค. 2569"
  function thaiDate(d) {
    if (d === null || d === undefined || d === "") return "";
    var dt;
    if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
      var p = d.split("-");
      dt = new Date(+p[0], +p[1] - 1, +p[2]);
    } else {
      dt = new Date(d);
    }
    if (isNaN(dt.getTime())) return "";
    return dt.getDate() + " " + THAI_MONTHS[dt.getMonth()] + " " + (dt.getFullYear() + 543);
  }

  function thaiDateTime(ts) {
    var dt = new Date(ts);
    if (isNaN(dt.getTime())) return "";
    return thaiDate(ts) + " " + pad2(dt.getHours()) + ":" + pad2(dt.getMinutes()) + " น.";
  }

  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  // วินาที → "1:05:09" หรือ "5:09"
  function formatDuration(sec) {
    sec = Math.max(0, Math.round(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (h ? h + ":" + pad2(m) : m) + ":" + pad2(s);
  }

  // จำนวนวันจากวันนี้ถึงวันที่ "YYYY-MM-DD" (เทียบเที่ยงคืนตามเวลาเครื่อง)
  function daysUntil(dateStr, now) {
    var p = dateStr.split("-");
    var target = new Date(+p[0], +p[1] - 1, +p[2]);
    var n = new Date(now === undefined ? Date.now() : now);
    var today = new Date(n.getFullYear(), n.getMonth(), n.getDate());
    return Math.round((target - today) / 86400000);
  }

  function round2(x) { return Math.round(x * 100) / 100; }

  function fmtNum(x) {
    var r = round2(x);
    return (r % 1 === 0) ? String(r) : r.toFixed(2).replace(/0$/, "");
  }

  function pct(n, d) { return d ? Math.round((n / d) * 100) : 0; }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* สร้าง element: el("div", {class:"x", onclick:fn}, "ข้อความ", childEl, [ลูก...])
     ข้อความใส่ผ่าน textContent เสมอ (ไม่ใช้ innerHTML กับข้อความจากคลัง) */
  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === "class") node.className = v;
        else if (k.slice(0, 2) === "on" && typeof v === "function") node.addEventListener(k.slice(2), v);
        else if (k === "text") node.textContent = v;
        else if (k === "checked" || k === "disabled" || k === "selected" || k === "value") node[k] = v;
        else node.setAttribute(k, v === true ? "" : v);
      });
    }
    for (var i = 2; i < arguments.length; i++) append(node, arguments[i]);
    return node;
  }

  function append(node, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { append(node, c); }); return; }
    if (typeof child === "string" || typeof child === "number") node.appendChild(document.createTextNode(String(child)));
    else node.appendChild(child);
  }

  function uid(prefix) {
    return (prefix || "id") + "-" + Date.now().toString(36) + "-" + Math.floor(Math.random() * 1e6).toString(36);
  }

  return {
    rng: rng, shuffle: shuffle, weightedSample: weightedSample,
    thaiDate: thaiDate, thaiDateTime: thaiDateTime, formatDuration: formatDuration, daysUntil: daysUntil,
    round2: round2, fmtNum: fmtNum, pct: pct, escapeHtml: escapeHtml, el: el, uid: uid
  };
})();
