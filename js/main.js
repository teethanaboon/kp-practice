/* router แบบ hash (#/, #/practice, #/practice/run, #/review/<id>, #/about) */
window.App = window.App || {};

App.router = (function () {
  var keyHandler = null, cleanups = [];
  var routes = [
    { re: /^#?\/?$/, view: "home", nav: "home" },
    { re: /^#\/exam\/?$/, view: "examSetup", nav: "exam" },
    { re: /^#\/exam\/run\/?$/, view: "examRun", nav: "exam" },
    { re: /^#\/rounds\/?$/, view: "rounds", nav: "exam" },
    { re: /^#\/practice\/?$/, view: "practiceSetup", nav: "practice" },
    { re: /^#\/practice\/run\/?$/, view: "practiceRun", nav: "practice" },
    { re: /^#\/wrongbook\/?$/, view: "wrongbook", nav: "practice" },
    { re: /^#\/flashcards\/?$/, view: "flashcards", nav: "practice" },
    { re: /^#\/reports\/?$/, view: "reports", nav: "data" },
    { re: /^#\/review\/([\w-]+)$/, view: "review", nav: "" },
    { re: /^#\/history\/?$/, view: "history", nav: "history" },
    { re: /^#\/settings\/?$/, view: "settings", nav: "" },
    { re: /^#\/about\/?$/, view: "about", nav: "about" },
    { re: /^#\/data\/?$/, view: "data", nav: "data" }
  ];

  function render() {
    var hash = location.hash || "#/";
    var root = document.getElementById("view");
    keyHandler = null;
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
      links[j].classList.toggle("active", links[j].getAttribute("data-nav") === match.nav);
    }
    try {
      App.views[match.view].apply(null, [root].concat(args));
    } catch (e) {
      root.appendChild(App.util.el("div", { class: "notice bad" }, "เกิดข้อผิดพลาดในการแสดงหน้า: " + e.message));
      if (window.console) console.error(e);
    }
  }

  function setKeyHandler(fn) { keyHandler = fn; }
  // เพิ่มหน้าเฉพาะเวอร์ชันออนไลน์ (js/online.js) เช่น #/scoreboard #/users
  function addRoute(re, view, nav) { routes.push({ re: re, view: view, nav: nav || "" }); }
  // ฟังก์ชันที่ต้องเรียกก่อนเปลี่ยนหน้า (เช่น หยุดตัวจับเวลา)
  function onLeave(fn) { cleanups.push(fn); }

  document.addEventListener("keydown", function (e) {
    var t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    if (document.querySelector(".modal")) return;  // มีกล่องโต้ตอบเปิดอยู่ ไม่ส่งคีย์ลัดไปที่หน้า
    if (keyHandler) keyHandler(e);
  });

  return { render: render, setKeyHandler: setKeyHandler, onLeave: onLeave, addRoute: addRoute };
})();

App.applySettings = function (s) {
  document.documentElement.setAttribute("data-font", s.fontSize || "normal");
  document.documentElement.setAttribute("data-theme", s.theme === "dark" ? "dark" : "light");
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
  window.addEventListener("hashchange", function () { App.router.render(); window.scrollTo(0, 0); });
  App.router.render();
};
