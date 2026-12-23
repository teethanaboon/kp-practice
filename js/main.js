/* router แบบ hash (#/, #/practice, #/practice/run, #/review/<id>, #/about) */
window.App = window.App || {};

App.router = (function () {
  var keyHandler = null, cleanups = [], guard = null, shownHash = null;
  var routes = [
    { re: /^#?\/?$/, view: "home", nav: "home" },
    { re: /^#\/exam\/?$/, view: "examSetup", nav: "exam" },
    { re: /^#\/exam\/run\/?$/, view: "examRun", nav: "exam" },
    { re: /^#\/rounds\/?$/, view: "rounds", nav: "rounds" },
    { re: /^#\/practice\/?$/, view: "practiceSetup", nav: "practice" },
    { re: /^#\/practice\/run\/?$/, view: "practiceRun", nav: "practice" },
    { re: /^#\/plan\/run\/?$/, view: "planRun", nav: "home" },
    { re: /^#\/wrongbook\/?$/, view: "wrongbook", nav: "wrongbook" },
    { re: /^#\/flashcards\/?$/, view: "flashcards", nav: "flashcards" },
    { re: /^#\/reports\/?$/, view: "reports", nav: "data" },
    { re: /^#\/review\/([\w-]+)$/, view: "review", nav: "history" },
    { re: /^#\/history\/?$/, view: "history", nav: "history" },
    { re: /^#\/settings\/?$/, view: "settings", nav: "settings" },
    { re: /^#\/about\/?$/, view: "about", nav: "about" },
    { re: /^#\/data\/?$/, view: "data", nav: "data" }
  ];

  function render() {
    var hash = location.hash || "#/";
    var root = document.getElementById("view");
    var focus = hash === shownHash ? focusMark(root) : null;
    shownHash = hash;
    keyHandler = null;
    guard = null;
    menu(false);
    cleanups.splice(0).forEach(function (fn) { try { fn(); } catch (e) { /* ไม่ต้องทำอะไร */ } });
    root.textContent = "";
    var match = null, args = [];
    for (var i = 0; i < routes.length; i++) {
      var m = hash.match(routes[i].re);
      if (m) { match = routes[i]; args = m.slice(1); break; }
    }
    if (!match) { location.hash = "#/"; return; }
    var links = document.querySelectorAll(".nav a");
    for (var j = 0; j < links.length; j++) {
      var on = links[j].getAttribute("data-nav") === match.nav;
      links[j].classList.toggle("active", on);
      if (on) links[j].setAttribute("aria-current", "page"); else links[j].removeAttribute("aria-current");
    }
    Array.prototype.forEach.call(document.querySelectorAll(".nav-group"), function (g) {   // ปุ่มเมนูย่อยสว่างเมื่ออยู่หน้าในกลุ่ม
      g.querySelector(".nav-drop").classList.toggle("active", !!g.querySelector("a.active"));
    });
    try {
      App.views[match.view].apply(null, [root].concat(args));
    } catch (e) {
      root.appendChild(App.util.el("div", { class: "notice bad" }, "เกิดข้อผิดพลาดในการแสดงหน้า: " + e.message));
      if (window.console) console.error(e);
    }
    if (focus) focusBack(root, focus);
  }

  /* วาดหน้าเดิมใหม่แล้วโฟกัสของคนที่ใช้คีย์บอร์ดต้องอยู่ที่ปุ่มเดิม (คลิกด้วยเมาส์ไม่ต้อง) */
  var CTRLS = "a[href],button,summary,input,select,textarea";
  function ctrlLabel(n) {
    var box = n.tagName === "INPUT" && n.closest("label");
    return n.tagName + "|" + (n.getAttribute("aria-label") || (box || n).textContent).replace(/\(\d+\)/g, "").trim();
  }
  function focusMark(root) {
    var a = document.activeElement;
    try { if (!a || a === root || !root.contains(a) || !a.matches(":focus-visible")) return null; } catch (e) { return null; }
    var same = Array.prototype.filter.call(root.querySelectorAll(CTRLS), function (n) { return ctrlLabel(n) === ctrlLabel(a); });
    return { label: ctrlLabel(a), i: same.indexOf(a) };
  }
  function focusBack(root, m) {
    var same = Array.prototype.filter.call(root.querySelectorAll(CTRLS), function (n) { return ctrlLabel(n) === m.label; });
    if (same[m.i] && !document.querySelector(".modal")) same[m.i].focus({ preventScroll: true });
  }

  function setKeyHandler(fn) { keyHandler = fn; }
  // เพิ่มหน้าเฉพาะเวอร์ชันออนไลน์ (js/online.js) เช่น #/scoreboard #/users
  function addRoute(re, view, nav) { routes.push({ re: re, view: view, nav: nav || "" }); }
  // ฟังก์ชันที่ต้องเรียกก่อนเปลี่ยนหน้า (เช่น หยุดตัวจับเวลา)
  function onLeave(fn) { cleanups.push(fn); }

  // เมนูย่อย (ฝึก / บัญชี) เปิดได้ทีละกลุ่ม · group = null ปิดทั้งหมด
  function dropdown(group) {
    Array.prototype.forEach.call(document.querySelectorAll(".nav-group"), function (g) {
      g.classList.toggle("open", g === group);
      g.querySelector(".nav-drop").setAttribute("aria-expanded", g === group ? "true" : "false");
    });
  }
  // ปุ่มเมนูบนมือถือ (จอกว้างแสดงเมนูปกติ ปุ่มนี้ซ่อนด้วย CSS)
  function menu(open) {
    dropdown(null);
    var bar = document.querySelector(".topbar"), btn = document.querySelector(".menu-btn");
    if (!bar || !btn) return;
    bar.classList.toggle("menu-open", open);
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    btn.textContent = open ? "✕ ปิดเมนู" : "☰ เมนู";
  }
  document.addEventListener("click", function (e) {
    var bar = document.querySelector(".topbar");
    if (!bar || !e.target.closest) return;
    var drop = e.target.closest(".nav-drop"), g = drop && drop.closest(".nav-group");
    if (g) { dropdown(g.classList.contains("open") ? null : g); return; }
    if (!e.target.closest(".nav-sub") || e.target.closest(".nav-sub a")) dropdown(null);
    if (e.target.closest(".menu-btn")) menu(!bar.classList.contains("menu-open"));
    else if (bar.classList.contains("menu-open") && (!e.target.closest(".nav") || e.target.closest(".nav a"))) menu(false);
  });
  document.addEventListener("keydown", function (e) {
    var g = e.key === "Escape" && document.querySelector(".nav-group.open");
    if (g) { dropdown(null); g.querySelector(".nav-drop").focus(); return; }
    if (e.key === "Escape" && document.querySelector(".topbar.menu-open")) { menu(false); document.querySelector(".menu-btn").focus(); }
  });

  /* กันออกจากหน้าโดยไม่ถาม (ระหว่างสอบ): fn(target) ถูกเรียกเมื่อ hash เปลี่ยนไปหน้าอื่น รวมถึงปุ่มย้อนกลับ */
  function setGuard(fn) { guard = fn ? { hash: location.hash, fn: fn } : null; }
  function onHashChange() {
    if (guard && location.hash !== guard.hash) {
      var target = location.hash || "#/", g = guard;
      try { history.replaceState(null, "", g.hash); } catch (e) { location.replace(g.hash); }
      if (!document.querySelector(".modal")) g.fn(target);
      return;
    }
    render();
    window.scrollTo(0, 0);
  }

  document.addEventListener("keydown", function (e) {
    var t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    if (document.querySelector(".modal, .lightbox")) return;  // มีกล่องโต้ตอบ/รูปขยายเปิดอยู่ ไม่ส่งคีย์ลัดไปที่หน้า
    if (e.repeat && !/^Arrow/.test(e.key)) return;  // กดปุ่มค้างไว้ ต้องไม่ไปตอบข้อถัดไปเอง
    if ((e.key === "Enter" || e.key === " ") && t && t.closest && t.closest("a[href],button,summary")) return;  // โฟกัสอยู่ที่ปุ่ม ให้ปุ่มนั้นทำงาน
    if (keyHandler) keyHandler(e);
  });

  return { render: render, setKeyHandler: setKeyHandler, onLeave: onLeave, addRoute: addRoute, setGuard: setGuard, onHashChange: onHashChange };
})();

App.applySettings = function (s) {
  document.documentElement.setAttribute("data-font", s.fontSize || "normal");
  document.documentElement.setAttribute("data-theme", s.theme === "dark" ? "dark" : "light");
};

// บันทึกลงเครื่องไม่ได้ (พื้นที่เต็ม ฯลฯ): เตือนค้างไว้บนสุดจนกว่าจะปิด
App.onSaveFail = function () {
  if (document.getElementById("save-fail")) return;
  var el = App.util.el, view = document.getElementById("view");
  if (!view) return;
  var box = el("div", { class: "notice bad save-fail", id: "save-fail", role: "alert" },
    el("strong", null, "บันทึกข้อมูลลงเครื่องไม่สำเร็จ "), "พื้นที่เก็บข้อมูลของเบราว์เซอร์อาจเต็ม คำตอบล่าสุดอาจหายเมื่อปิดหน้า ให้ส่งออกข้อมูลเก็บไว้ แล้วลบประวัติเก่าบางส่วน ",
    el("a", { href: "#/data" }, "ไปหน้าส่งออก"), " ",
    el("button", { class: "btn small", type: "button", onclick: function () { box.remove(); } }, "ปิด"));
  view.parentNode.insertBefore(box, view);
};

App.start = function () {
  // App.storageOverride: เวอร์ชันออนไลน์ (js/online.js) ใส่ storage ที่ซิงก์ขึ้นคลาวด์
  var store = App.Store.create(App.storageOverride || undefined);
  var bank = App.Fixes.build(window.QUESTION_BANK || [], store.get("reports"));
  App.ctx = { store: store, bank: bank };
  App.applySettings(store.get("settings"));
  if (!window.QUESTION_BANK) {
    document.getElementById("view").appendChild(App.util.el("div", { class: "notice bad" },
      "ไม่พบไฟล์คลังข้อสอบ app/data/bank.js ให้รัน python tools/build_bank.py ก่อน"));
    return;
  }
  window.addEventListener("hashchange", App.router.onHashChange);
  var exam = store.get("inProgress");
  if (exam && (!exam.owner || exam.owner === App.Exam.device()) && App.Exam.autoPause(exam, App.Exam.lastBeat(exam.id), Date.now())) store.set("inProgress", exam);
  App.router.render();
};
