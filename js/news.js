/* ประกาศถึงผู้ใช้ทุกคน + บอท Dobby (เฉพาะเวอร์ชันเว็บ โหลดหลัง online.js)
   - ผู้ดูแลพิมพ์ประกาศที่ #/news → ตาราง announcements · สถานะอ่าน/ลบของแต่ละคนอยู่ใน announcement_state (ตรงกันทุกเครื่อง)
   - มีประกาศใหม่: Dobby เด้งที่มุมจอ กดอ่าน ปิด หรือลบได้ · เสร็จแล้วกลับไปแอบในเมนู ประกาศ
   - ระหว่างสอบเสมือนจริงไม่เด้ง รอจนออกจากหน้าสอบ */
window.App = window.App || {};

App.News = (function () {
  var POP_DAYS = 30, POLL = 3 * 60000;   // ประกาศเก่ากว่านี้ไม่เด้ง (ผู้ใช้ใหม่ไม่ต้องไล่ปิดของเก่า) แต่ยังดูย้อนหลังได้
  var items = [], bot = null, loading = null, lastLoad = 0, redraw = null;

  function el() { return App.util.el.apply(null, arguments); }
  function still() { return window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches; }

  /* ---------- ตัวโมเดล: ชิ้นส่วนจาก App.DOBBY วางซ้อนกันเป็น % จึงย่อขยายตามความกว้างกล่องได้ ---------- */
  var sheet = null;
  function loadSheet() {
    if (!sheet) {
      sheet = App.Online.imageUrl(App.DOBBY.src).then(function (url) {
        document.documentElement.style.setProperty("--dobby", 'url("' + url + '")');
        document.documentElement.classList.add("dobby-ready");
        return true;
      }, function () { sheet = null; return false; });   // โหลดรูปไม่ได้: ประกาศยังอ่านได้ แค่ไม่มีตัว
    }
    return sheet;
  }
  function pc(n) { return Math.round(n * 1e4) / 1e2 + "%"; }
  function tile(name) {
    var D = App.DOBBY, p = D.parts[name], d = el("i", { class: "d-tile d-" + name }), s = d.style;
    s.left = pc(p[0] / D.w); s.top = pc(p[1] / D.h); s.width = pc(p[2] / D.w); s.height = pc(p[3] / D.h);
    s.backgroundSize = pc(D.sheet[0] / p[2]) + " " + pc(D.sheet[1] / p[3]);
    s.backgroundPosition = pc(p[4] / (D.sheet[0] - p[2])) + " " + pc(p[5] / (D.sheet[1] - p[3]));
    return d;
  }
  function layer(name, tiles) { return el("span", { class: "d-layer d-l-" + name }, tiles.map(tile)); }
  function dobby(cls) {
    loadSheet();
    var n = el("span", { class: "dobby " + (cls || ""), "aria-hidden": "true" },
      el("span", { class: "d-shadow" }),
      el("span", { class: "d-all" }, layer("tail", ["tail"]), layer("body", ["body"]), layer("armL", ["armL"]), layer("armR", ["armR"]),
        layer("head", ["head", "blink", "happy", "wow"])));
    n.style.aspectRatio = App.DOBBY.w + " / " + App.DOBBY.h;
    return n;
  }
  function mood(n, m) { ["happy", "wow", "wave"].forEach(function (k) { n.classList.toggle(k, (m || "").indexOf(k) >= 0); }); }

  /* ---------- ข้อมูล ---------- */
  async function load() {
    if (loading) return loading;
    loading = (async function () {
      var r = await App.Online.call("/rest/v1/announcements?select=id,body,created_at,announcement_state(read_at,hidden_at)&order=id.desc&limit=100", { cache: "no-store" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      items = (await r.json()).map(function (x) {
        var s = x.announcement_state && x.announcement_state[0];
        return { id: x.id, body: x.body, at: Date.parse(x.created_at), popped: !!s, read: !!(s && s.read_at), hidden: !!(s && s.hidden_at) };
      });
      lastLoad = Date.now();
      App.Online.writeCache("news", items);
      badge();
    })();
    try { await loading; } finally { loading = null; }
  }
  // บันทึกสถานะของเรา (อ่านแล้ว/ลบ/เด้งแล้ว) แสดงผลทันที ส่งไม่สำเร็จจะลองใหม่ตอนโหลดรอบหน้า
  function mark(list, set) {
    if (!list.length) return Promise.resolve();
    var now = new Date().toISOString();
    var rows = list.map(function (x) {
      var row = { announcement_id: x.id };
      x.popped = true;
      if ("read" in set) { x.read = set.read; row.read_at = set.read ? now : null; }
      if ("hidden" in set) { x.hidden = set.hidden; row.hidden_at = set.hidden ? now : null; }
      return row;
    });
    App.Online.writeCache("news", items);
    badge();
    return App.Online.call("/rest/v1/announcement_state?on_conflict=user_id,announcement_id", {
      method: "POST", headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(rows)
    }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); });
  }
  function quiet(p) { p.catch(function () { /* ออฟไลน์: เปิดครั้งหน้าอาจเห็นซ้ำ ไม่เสียหาย */ }); }
  function unread() { return items.filter(function (x) { return !x.read && !x.hidden; }); }
  function fresh() {
    return unread().filter(function (x) { return !x.popped && Date.now() - x.at < POP_DAYS * 86400000; });
  }

  /* ---------- เมนู ---------- */
  function badge() {
    var n = unread().length, g = document.querySelector(".nav-account"), b = document.querySelector(".news-count");
    if (g) g.classList.toggle("has-news", n > 0);
    if (b) { b.textContent = n ? String(n) : ""; b.setAttribute("aria-label", n ? "ยังไม่อ่าน " + n + " เรื่อง" : ""); }
  }
  function addMenu() {
    var sub = document.querySelector(".nav-account .nav-sub"), info = sub && sub.querySelector(".acc-info");
    if (!info || sub.querySelector(".news-link")) return;
    sub.insertBefore(el("a", { class: "online-extra news-link", href: "#/news", "data-nav": "news" },
      el("span", { class: "news-peek" }, dobby("head-only")), "ประกาศ", el("span", { class: "news-count" })), info.nextSibling);
  }

  /* ---------- บอทมุมจอ ---------- */
  // กำลังสอบ รวมตอนพักอยู่ในหน้าสอบ (กดทำต่อแล้วหน้าไม่เปลี่ยน บอทจะค้างทับข้อสอบ)
  function busy() { return !!(App.state && App.state.liveExam) || /^#\/exam\/run/.test(location.hash); }
  function pop() {
    if (bot || busy() || (location.hash || "").indexOf("#/news") === 0) return;
    var q = fresh();
    if (!q.length) return;
    var fig = dobby("wave"), bubble = el("div", { class: "bot-bubble" });
    bot = { fig: fig, queue: q, box: el("aside", { class: "newsbot", role: "region", "aria-label": "ประกาศใหม่", "aria-live": "polite" }, bubble, fig) };
    fig.addEventListener("click", function () { if (bot && !bot.open) open(); });
    document.body.appendChild(bot.box);
    document.body.classList.add("bot-out");
    preview();

    function put() { bubble.textContent = ""; for (var i = 0; i < arguments.length; i++) if (arguments[i]) bubble.appendChild(arguments[i]); }
    function preview() {
      var x = q[0];
      put(el("div", { class: "bot-head" }, el("b", null, q.length > 1 ? "มีประกาศใหม่ " + q.length + " เรื่อง" : "มีประกาศใหม่"), closeX()),
        el("div", { class: "bot-text short" }, x.body),
        el("div", { class: "btn-row tight" }, el("button", { class: "btn primary small", type: "button", onclick: open }, "อ่านประกาศ")));
      setTimeout(function () { if (bot && !bot.open) mood(fig, ""); }, 4200);
    }
    function open() {
      var x = q.shift(), rest = q.length;
      bot.open = true;
      mood(fig, "happy");
      quiet(mark([x], { read: true }));
      var next = rest ? el("button", { class: "btn primary small", type: "button", onclick: open }, "ถัดไป (" + rest + ")") : null;
      var shut = el("button", { class: "btn small" + (rest ? "" : " primary"), type: "button", onclick: leave }, "ปิด");
      put(el("div", { class: "bot-head" }, el("b", null, "ประกาศ"), el("span", { class: "small muted" }, App.util.thaiDateTime(x.at))),
        el("div", { class: "bot-text", tabindex: "0" }, linked(x.body)),
        el("div", { class: "btn-row tight" }, next, shut,
          el("button", { class: "btn small danger", type: "button", onclick: function () { quiet(mark([x], { hidden: true })); if (q.length) open(); else leave(); } }, "ลบ")));
      (next || shut).focus({ preventScroll: true });
    }
    function closeX() { return el("button", { class: "bot-x", type: "button", "aria-label": "ปิด", onclick: leave }, "✕"); }
  }
  // ปิด: ที่ยังไม่ได้อ่านไม่เด้งซ้ำ แต่ยังมีตัวเลขค้างที่เมนู แล้ว Dobby กระโดดกลับไปแอบในเมนู
  function leave() {
    if (!bot) return;
    var b = bot, fig = b.fig;
    bot = null;
    if (b.queue.length) quiet(mark(b.queue.splice(0), {}));
    b.box.querySelector(".bot-bubble").remove();
    mood(fig, "happy wave");
    var goal = document.querySelector(window.innerWidth <= 720 ? ".menu-btn" : ".nav-account .nav-drop"), to = goal && goal.getBoundingClientRect();
    var from = fig.getBoundingClientRect(), seen = to && to.width && to.bottom > 0 && to.top < window.innerHeight;
    function done() {
      b.box.remove();
      document.body.classList.remove("bot-out");
      if (seen && !still()) { goal.classList.add("news-land"); setTimeout(function () { goal.classList.remove("news-land"); }, 700); }
      if (redraw) redraw();
    }
    if (still() || !fig.animate || !document.documentElement.classList.contains("dobby-ready")) { done(); return; }
    var dx = seen ? to.left + to.width / 2 - (from.left + from.width / 2) : 0, dy = seen ? to.top + to.height / 2 - (from.top + from.height / 2) : from.height + 40;
    var a = fig.animate(seen ? [
      { transform: "none", easing: "ease-out" },
      { transform: "translateY(-26px) scale(1.03,.98)", offset: .16, easing: "ease-in" },
      { transform: "translateY(0) scale(1.08,.9)", offset: .3, easing: "cubic-bezier(.3,.1,.3,1)" },
      { transform: "translate(" + dx * .55 + "px," + (dy * .8 - 40) + "px) scale(.5) rotate(-10deg)", opacity: 1, offset: .75 },
      { transform: "translate(" + dx + "px," + dy + "px) scale(.12)", opacity: .2 }
    ] : [{ transform: "none" }, { transform: "translateY(-22px)", offset: .3 }, { transform: "translateY(" + dy + "px)" }], { duration: seen ? 1150 : 700, fill: "forwards" });
    var once = false, end = function () { if (!once) { once = true; done(); } };
    a.onfinish = end;
    setTimeout(end, 1600);   // แท็บถูกซ่อนระหว่างเล่น: ต้องไม่ค้างบนจอ
  }

  /* ---------- เตือนเวลาในหน้าสอบ (views/exam.js เรียกเมื่อถึง App.Timer.WARN_MIN) ----------
     โผล่มุมล่างขวาราว 5 วินาทีแล้วหายเอง กดทะลุได้ ไม่แย่งโฟกัส · อยู่นอก #view จึงไม่หายเมื่อเปลี่ยนข้อ
     left() = นาทีที่เหลือตอนแสดงจริง · คืน false ถ้าแสดงตัวไม่ได้ (ผู้เรียกใช้แถบข้อความแทน) */
  var ALERT_MS = 5000, alertBox = null, alertWait = null;
  function timeAlert(left) {
    if (!document.documentElement.classList.contains("dobby-ready")) return false;
    dropAlert();
    if (document.visibilityState !== "visible") {   // เปิดแท็บอื่นอยู่: รอบอกตอนกลับมา ไม่งั้นไม่มีใครเห็น
      alertWait = function () { if (document.visibilityState === "visible") { dropAlert(); if (busy()) timeAlert(left); } };
      document.addEventListener("visibilitychange", alertWait);
      return true;
    }
    var n = left(), fig = dobby("alarm"), box = alertBox = el("div", { class: "timebot" + (n <= 5 ? " last" : ""), role: "status" },
      el("span", { class: "timebot-text" }, "เหลืออีก ", el("b", null, String(n)), " นาที"), el("span", { class: "timebot-fig" }, fig));
    mood(fig, "wow");
    document.body.appendChild(box);
    setTimeout(function () { if (alertBox === box) dropAlert(); }, ALERT_MS);
    return true;
  }
  function dropAlert() {
    if (alertBox) { alertBox.remove(); alertBox = null; }
    if (alertWait) { document.removeEventListener("visibilitychange", alertWait); alertWait = null; }
  }

  // ลิงก์ในประกาศกดได้ (สร้างเป็น element เท่านั้น ไม่ใช้ innerHTML)
  function linked(t) {
    return t.split(/(https?:\/\/[^\s<>"']+)/g).map(function (s, i) {
      return i % 2 ? el("a", { href: s, target: "_blank", rel: "noopener noreferrer" }, s) : s;
    });
  }

  /* ---------- หน้า #/news ---------- */
  function view(root) {
    App.ui.setTitle("ประกาศ");
    root.appendChild(el("h1", null, "ประกาศ"));
    if (App.Online.isAdmin) root.appendChild(composer());
    var nook = el("div", { class: "news-nook" }), list = el("div", { class: "card news-list" }), note = el("p", { class: "small muted", role: "status" });
    root.appendChild(nook); root.appendChild(list); root.appendChild(note);
    var isNew = {}, live = true;
    redraw = function () { if (live) draw(); };
    App.router.onLeave(function () { live = false; redraw = null; });
    if (bot) leave();
    peek();
    if (!items.length) items = App.Online.readCache("news") || [];
    draw(!lastLoad && !items.length);
    refresh();

    // Dobby แอบหลังการ์ด โผล่มาดูเป็นพัก ๆ กดแล้วทักทาย
    function peek() {
      var fig = dobby("peek"), timer;
      var b = el("button", { type: "button", class: "nook-btn", "aria-label": "Dobby", onclick: function () {
        b.classList.add("up"); mood(fig, "happy wave");
        clearTimeout(timer);
        timer = setTimeout(function () { b.classList.remove("up"); mood(fig, ""); }, 2600);
      } }, fig);
      nook.appendChild(b);
    }
    function refresh() {
      note.textContent = "";
      load().then(function () { if (live) draw(); }, function (e) {
        if (!live) return;
        draw();
        note.appendChild(el("span", { class: "bad-text" }, "โหลดประกาศล่าสุดไม่สำเร็จ (" + e.message + ") "));
        note.appendChild(el("button", { class: "link-btn", type: "button", onclick: refresh }, "ลองใหม่"));
      });
    }
    function draw(wait) {
      var un = unread();
      un.forEach(function (x) { isNew[x.id] = true; });
      if (un.length && lastLoad) quiet(mark(un, { read: true }));   // เปิดหน้านี้ = เห็นข้อความเต็มแล้ว
      var show = items.filter(function (x) { return !x.hidden || x.undo; });
      list.textContent = "";
      if (!show.length) { list.appendChild(el("div", { class: "empty" }, wait ? "กำลังโหลดประกาศ…" : "ยังไม่มีประกาศ")); return; }
      show.forEach(function (x) { list.appendChild(row(x)); });
    }
    function row(x) {
      if (x.hidden) return el("article", { class: "news-item gone" }, el("span", { class: "muted" }, "ลบประกาศออกจากรายการของคุณแล้ว "),
        el("button", { class: "link-btn", type: "button", onclick: function () { x.undo = false; save(x, false); } }, "เลิกทำ"));
      return el("article", { class: "news-item" },
        el("div", { class: "news-meta" }, el("span", { class: "small muted" }, App.util.thaiDateTime(x.at)), isNew[x.id] ? el("span", { class: "badge primary" }, "ใหม่") : null),
        el("div", { class: "news-body" }, linked(x.body)),
        el("div", { class: "news-tools" },
          el("button", { class: "link-btn", type: "button", onclick: function () { x.undo = true; save(x, true); } }, "ลบออกจากรายการของฉัน"),
          App.Online.isAdmin ? el("button", { class: "link-btn bad-text", type: "button", onclick: function () { removeAll(x); } }, "ลบสำหรับทุกคน") : null));
    }
    function save(x, hidden) {
      note.textContent = "";
      mark([x], { hidden: hidden }).catch(function (e) { x.hidden = !hidden; x.undo = false; badge(); if (live) { draw(); note.textContent = "บันทึกไม่สำเร็จ (" + e.message + ") ลองใหม่อีกครั้ง"; } });
      draw();
    }
    async function removeAll(x) {
      if (!await App.ui.ask("ลบประกาศนี้สำหรับทุกคน?", "ประกาศจะหายจากหน้าย้อนหลังของผู้ใช้ทุกคน เรียกคืนไม่ได้", "ลบสำหรับทุกคน", true, "เก็บไว้")) return;
      try {
        var r = await App.Online.call("/rest/v1/announcements?id=eq." + x.id, { method: "DELETE" });
        if (!r.ok) throw new Error("HTTP " + r.status);
        items = items.filter(function (y) { return y !== x; });
        App.Online.writeCache("news", items); badge();
        if (live) draw();
      } catch (e) { note.textContent = "ลบไม่สำเร็จ (" + e.message + ") ลองใหม่อีกครั้ง"; }
    }
  }

  /* ช่องพิมพ์ประกาศ (ผู้ดูแลเท่านั้น เซิร์ฟเวอร์ตรวจสิทธิ์ซ้ำด้วย RLS) */
  function composer() {
    var MAX = 2000, KEY = "newsDraft";
    var box = el("textarea", { rows: "4", maxlength: String(MAX), placeholder: "พิมพ์ข้อความที่อยากบอกผู้ใช้ทุกคน", "aria-label": "ข้อความประกาศ" });
    var left = el("span", { class: "small muted" }), msg = el("p", { class: "small", role: "status" });
    var btn = el("button", { class: "btn primary", type: "button", onclick: send }, "ประกาศให้ทุกคน");
    box.value = App.Online.readCache(KEY) || "";
    box.addEventListener("input", function () { App.Online.writeCache(KEY, box.value); count(); });
    function count() { left.textContent = box.value.length + "/" + MAX; btn.disabled = !box.value.trim(); }
    count();
    async function send() {
      var t = box.value.trim();
      if (!t || !await App.ui.ask("ประกาศให้ผู้ใช้ทุกคน?", el("div", { class: "news-body quote" }, t), "ประกาศเลย", false, "กลับไปแก้")) return;
      btn.disabled = true; msg.textContent = "กำลังส่ง…";
      try {
        var r = await App.Online.call("/rest/v1/announcements", { method: "POST", headers: { "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ body: t }) });
        if (!r.ok) throw new Error("HTTP " + r.status);
      } catch (e) { msg.textContent = "ส่งไม่สำเร็จ (" + e.message + ") ข้อความยังอยู่ ลองกดอีกครั้ง"; count(); return; }
      box.value = ""; App.Online.writeCache(KEY, ""); count();
      msg.textContent = "ประกาศแล้ว ✔ Dobby จะเด้งบอกผู้ใช้ตอนเปิดแอป หรือภายในไม่กี่นาทีถ้าเปิดอยู่";
      load().then(function () { if (redraw) redraw(); }, function () { /* รายการจะอัปเดตรอบหน้า */ });
    }
    return el("section", { class: "card news-form" }, el("h2", null, "เขียนประกาศ ", el("span", { class: "badge" }, "เห็นเฉพาะผู้ดูแล")),
      box, el("div", { class: "btn-row tight" }, btn, left), msg);
  }

  function check() {
    if (document.visibilityState !== "visible" || busy()) return;
    load().then(function () { if (redraw) redraw(); else pop(); }, function () { /* ลองใหม่รอบหน้า */ });
  }
  function start() {
    addMenu();
    items = App.Online.readCache("news") || [];
    badge();
    setTimeout(check, 1500);
    setInterval(check, POLL);
    document.addEventListener("visibilitychange", function () { if (Date.now() - lastLoad > 60000) check(); });
    window.addEventListener("hashchange", function () {
      if (!busy()) dropAlert();   // ส่งคำตอบหรือพักสอบแล้ว
      if (bot && busy()) { var b = bot; bot = null; b.box.remove(); document.body.classList.remove("bot-out"); }   // เข้าสอบทั้งที่ยังไม่ปิด: เก็บก่อน สอบเสร็จเด้งใหม่
      else setTimeout(pop, 600);
    });
  }

  return { start: start, view: view, check: check, timeAlert: timeAlert, hideAlert: dropAlert };
})();
