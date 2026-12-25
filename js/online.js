/* โหมดออนไลน์ (ใช้เฉพาะเวอร์ชันเว็บใน web/ — แอปออฟไลน์ app/index.html ไม่โหลดไฟล์นี้)
   - ล็อกอินด้วยอีเมล + รหัสผ่าน (Supabase Auth) เข้าได้เฉพาะอีเมลในตาราง allowed_emails
   - คลังข้อสอบและรูปอยู่ใน Storage bucket ส่วนตัว "content" (bank.json, version.json, img/*)
   - ประวัติการฝึกซิงก์กับตาราง user_data (รวมแบบไม่ลบของเดิม ด้วย Store.mergeImport)
   - #/upload = หน้าอัปโหลดคลัง (เฉพาะอีเมลที่เป็น admin) */
window.App = window.App || {};

App.Online = (function () {
  var BASE = "https://cvwlxqenudromvsfydge.supabase.co";
  var KEY = "sb_publishable_upkaeTiXdjtuF8X25jkt8A_piwnZvYf"; // คีย์สาธารณะ (publishable) ใส่ในหน้าเว็บได้
  var P = "ocsc-mock:v1:";
  var AUTH_KEY = P + "auth", VER_KEY = P + "bankVersion";
  var CACHE = "ocsc-online-v1";
  var OWNER_KEY = P + "owner", STASH = P + "stash:";   // บัญชีที่เป็นเจ้าของข้อมูลในเครื่องนี้
  var session = null, refreshing = null, bankVersion = null;
  var imgMemo = {};
  var api = { active: false };

  function el() { return App.util.el.apply(null, arguments); }
  function view() { return document.getElementById("view"); }
  function show(node) { var v = view(); v.textContent = ""; v.appendChild(node); }
  function status(msg) { show(el("div", { class: "card" }, el("p", null, msg))); }

  /* ---------- session ---------- */
  function loadSession() {
    try { return JSON.parse(localStorage.getItem(AUTH_KEY)); } catch (e) { return null; }
  }
  function setSession(j) {
    if (!j) { session = null; localStorage.removeItem(AUTH_KEY); return; }
    var user = j.user || {};
    session = {
      access_token: j.access_token,
      refresh_token: j.refresh_token,
      expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (Number(j.expires_in) || 3600),
      user_id: user.id || (session && session.user_id),
      email: user.email || (session && session.email)
    };
    localStorage.setItem(AUTH_KEY, JSON.stringify(session));
  }

  function AuthError(msg) { var e = new Error(msg); e.auth = true; return e; }
  // เซิร์ฟเวอร์ขัดข้องชั่วคราว (5xx/429): ลองใหม่ได้ ไม่ใช่เหตุให้ออกจากระบบ
  function httpError(msg, r) {
    var e = new Error(msg + " (HTTP " + r.status + ")");
    e.temp = r.status >= 500 || r.status === 429;
    return e;
  }

  async function authPost(path, body, bearer) {
    var h = { apikey: KEY, "Content-Type": "application/json" };
    if (bearer) h.Authorization = "Bearer " + bearer;
    var r = await fetch(BASE + "/auth/v1/" + path, { method: "POST", headers: h, body: JSON.stringify(body || {}) });
    var j = await r.json().catch(function () { return {}; });
    if (r.status >= 500 || (r.status === 429 && path.indexOf("refresh_token") >= 0)) throw httpError("ระบบล็อกอินขัดข้องชั่วคราว ลองใหม่อีกครั้ง", r);
    if (!r.ok) throw AuthError(thaiAuthError(j.error_code || j.code, j.msg || j.error_description || j.message || ("HTTP " + r.status)));
    return j;
  }

  function thaiAuthError(code, msg) {
    var map = {
      invalid_credentials: "อีเมลหรือรหัสผ่านไม่ถูกต้อง",
      email_not_confirmed: "ยังไม่ได้ยืนยันอีเมล — เปิดอีเมลจาก Supabase แล้วกดลิงก์ยืนยันก่อน",
      user_already_exists: "อีเมลนี้สมัครไว้แล้ว ให้กด เข้าสู่ระบบ",
      weak_password: "รหัสผ่านสั้นหรือง่ายเกินไป (อย่างน้อย 6 ตัว)",
      over_email_send_rate_limit: "ส่งอีเมลถี่เกินไป รอสักครู่แล้วลองใหม่",
      refresh_token_not_found: "หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่",
      refresh_token_already_used: "หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่"
    };
    return map[code] || msg;
  }

  async function token() {
    if (!session) throw AuthError("ยังไม่ได้เข้าสู่ระบบ");
    adopt();
    if (fresh()) return session.access_token;
    if (!refreshing) refreshing = oneTab(renew).finally(function () { refreshing = null; });
    await refreshing;
    return session.access_token;
  }
  function fresh() { return session.expires_at - 60 > Date.now() / 1000; }
  // เปิดหลายแท็บ: ใช้ session ล่าสุดที่แท็บอื่นต่ออายุไว้ (ใช้ refresh token เก่าซ้ำจะโดนให้ออกจากระบบ)
  function adopt() {
    var s = loadSession();
    if (!s || (session.user_id && s.user_id !== session.user_id)) throw AuthError("บัญชีที่ใช้ในเครื่องนี้เปลี่ยนไปจากแท็บอื่น กรุณาเข้าสู่ระบบใหม่");
    if (s.expires_at > session.expires_at) session = s;
  }
  async function renew() {
    adopt();
    if (!fresh()) setSession(await authPost("token?grant_type=refresh_token", { refresh_token: session.refresh_token }));
  }
  function oneTab(fn) { return navigator.locks ? navigator.locks.request(P + "refresh", fn) : fn(); }

  async function call(path, opts) {
    opts = opts || {};
    var t = await token();
    opts.headers = Object.assign({ apikey: KEY, Authorization: "Bearer " + t }, opts.headers || {});
    var r = await fetch(BASE + path, opts);
    if (r.status === 401) throw AuthError("หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่");
    return r;
  }

  function selfUrl() { return location.origin + location.pathname; }

  /* ลิงก์จากอีเมล (ยืนยันสมัคร/ตั้งรหัสใหม่) กลับมาพร้อม #access_token=... */
  function takeHashTokens() {
    var h = location.hash || "";
    if (h.indexOf("access_token=") < 0 && h.indexOf("error=") < 0) return null;
    var q = {};
    h.replace(/^#\/?/, "").split("&").forEach(function (kv) {
      var i = kv.indexOf("="); if (i > 0) q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, " "));
    });
    history.replaceState(null, "", location.pathname + location.search + "#/");
    if (q.error) return { error: q.error_description || q.error };
    setSession({ access_token: q.access_token, refresh_token: q.refresh_token, expires_at: Number(q.expires_at) || 0, expires_in: q.expires_in });
    return { type: q.type };
  }

  async function fetchUser() {
    var r = await call("/auth/v1/user");
    if (!r.ok) throw r.status >= 500 ? httpError("ระบบล็อกอินขัดข้องชั่วคราว", r) : AuthError("เข้าสู่ระบบไม่สำเร็จ");
    var u = await r.json();
    session.user_id = u.id; session.email = u.email;
    localStorage.setItem(AUTH_KEY, JSON.stringify(session));
  }

  /* ---------- หน้าเข้าสู่ระบบ ---------- */
  function loginView(msg, kind) {
    var email = el("input", { type: "email", autocomplete: "username", placeholder: "อีเมล", class: "online-input" });
    var pass = el("input", { type: "password", autocomplete: "current-password", placeholder: "รหัสผ่าน (อย่างน้อย 6 ตัว)", class: "online-input" });
    var out = el("div", null, msg ? el("div", { class: "notice " + (kind || "bad") }, msg) : null);
    function say(t, k) { out.textContent = ""; out.appendChild(el("div", { class: "notice " + (k || "bad") }, t)); }
    async function doLogin(e) {
      if (e) e.preventDefault();
      try {
        say("กำลังเข้าสู่ระบบ...", "warn");
        setSession(await authPost("token?grant_type=password", { email: email.value.trim(), password: pass.value }));
        boot();
      } catch (err) { say(err.message); }
    }
    async function doForgot() {
      if (!email.value.trim()) { say("กรอกอีเมลก่อน แล้วกด ลืมรหัสผ่าน อีกครั้ง"); return; }
      try {
        await authPost("recover?redirect_to=" + encodeURIComponent(selfUrl()), { email: email.value.trim() });
        say("ส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่อีเมลแล้ว", "ok");
      } catch (err) { say(err.message); }
    }
    show(el("div", { class: "card online-login" },
      el("h1", null, "เข้าสู่ระบบ"),
      el("p", { class: "muted" }, "บัญชีผู้ใช้สร้างโดยผู้ดูแลเท่านั้น ใช้อีเมลและรหัสผ่านที่ได้รับจากผู้ดูแล ประวัติการฝึกจะซิงก์ทุกเครื่องที่เข้าด้วยบัญชีเดียวกัน"),
      el("form", { onsubmit: doLogin },
        el("p", null, email), el("p", null, pass),
        el("div", { class: "btn-row" },
          el("button", { class: "btn primary", type: "submit" }, "เข้าสู่ระบบ"),
          el("span", { class: "spacer" }),
          el("button", { class: "btn ghost small", type: "button", onclick: doForgot }, "ลืมรหัสผ่าน"))),
      out));
  }

  function newPasswordView() {
    var pass = el("input", { type: "password", autocomplete: "new-password", placeholder: "รหัสผ่านใหม่ (อย่างน้อย 6 ตัว)", class: "online-input" });
    var out = el("div");
    show(el("div", { class: "card online-login" },
      el("h1", null, "ตั้งรหัสผ่านใหม่"),
      el("form", {
        onsubmit: async function (e) {
          e.preventDefault();
          try {
            var r = await call("/auth/v1/user", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pass.value }) });
            if (!r.ok) { var j = await r.json().catch(function () { return {}; }); throw new Error(thaiAuthError(j.error_code, j.msg || "ตั้งรหัสไม่สำเร็จ")); }
            boot();
          } catch (err) { out.textContent = ""; out.appendChild(el("div", { class: "notice bad" }, err.message)); }
        }
      }, el("p", null, pass), el("button", { class: "btn primary", type: "submit" }, "บันทึก")),
      out));
  }

  // ออกเฉพาะเครื่องนี้ (scope=local) เครื่องอื่นที่ใช้บัญชีเดียวกันยังล็อกอินอยู่
  async function logout(skipPush) {
    if (!skipPush && api.active) { try { await push(true); } catch (e) { /* ข้าม */ } }
    try { if (session) await authPost("logout?scope=local", {}, session.access_token); } catch (e) { /* ข้าม */ }
    setSession(null);
    // ล้างข้อมูลในเครื่องนี้ (ข้อมูลอยู่บนคลาวด์แล้ว) — เผื่อใช้คอมส่วนกลาง
    Object.keys(localStorage).forEach(function (k) { if (k.indexOf(P) === 0) localStorage.removeItem(k); });
    if (window.caches) await caches.delete(CACHE);
    location.hash = "#/";
    location.reload();
  }

  /* ---------- สิทธิ์ ---------- */
  async function allowRow() {
    var r = await call("/rest/v1/allowed_emails?select=email,is_admin");
    if (!r.ok) throw httpError("ตรวจสิทธิ์ไม่สำเร็จ", r);
    var rows = await r.json();
    return rows[0] || null;
  }

  function notAllowedView() {
    show(el("div", { class: "card" },
      el("h1", null, "ยังไม่ได้รับอนุญาต"),
      el("p", null, "อีเมล " + (session.email || "") + " ยังไม่อยู่ในรายชื่อที่เข้าแอปได้"),
      el("div", { class: "btn-row" }, el("button", { class: "btn", onclick: function () { logout(true); } }, "ออกจากระบบ"))));
  }

  /* ---------- คลังข้อสอบ ---------- */
  async function openCache() { try { return window.caches ? await caches.open(CACHE) : null; } catch (e) { return null; } }
  /* ไฟล์ใน bucket ส่วนตัว · CDN ของ Supabase ยังส่งไฟล์เก่าของ URL เดิมได้ราว 60 วินาทีหลังอัปโหลดทับ
     ใส่ cacheNonce (รุ่นของคลัง หรือเวลาถ้าต้องการล่าสุดเสมอ) ไม่ให้ของเก่าถูกเก็บไว้ในชื่อรุ่นใหม่ */
  function content(name, nonce) {
    return call("/storage/v1/object/authenticated/content/" + encodeURI(name) + "?cacheNonce=" + (nonce || Date.now()), { cache: "no-store" });
  }

  async function loadBank() {
    var cache = await openCache(), ver = null;
    var r = await content("version.json");
    if (r.ok) ver = await r.json();
    else if (r.status >= 500 || r.status === 429) throw httpError("โหลดคลังข้อสอบไม่สำเร็จ", r);
    else throw new Error("ยังไม่มีคลังข้อสอบบนเซิร์ฟเวอร์ — ให้ผู้ดูแลอัปโหลดที่หน้า #/upload ก่อน");
    bankVersion = ver.hash;
    if (cache && localStorage.getItem(VER_KEY) === ver.hash) {
      var hit = await cache.match("bank.json");
      if (hit) return hit.json();
    }
    status("กำลังดาวน์โหลดคลังข้อสอบ " + (ver.questionCount || "") + " ข้อ (ครั้งแรกหรือมีอัปเดต)...");
    var b = await content("bank.json", ver.hash);
    if (!b.ok) throw httpError("โหลดคลังข้อสอบไม่สำเร็จ", b);
    var text = await b.text();
    if (cache) {
      try {
        await cache.put("bank.json", new Response(text, { headers: { "Content-Type": "application/json" } }));
        localStorage.setItem(VER_KEY, ver.hash);
        dropOldImages(cache, ver.hash);
      } catch (e) { localStorage.removeItem(VER_KEY); /* พื้นที่เต็ม: ใช้คลังที่เพิ่งโหลดไปก่อน ครั้งหน้าโหลดใหม่ */ }
    }
    return JSON.parse(text);
  }
  // รูปแคชแยกตามเวอร์ชันคลัง: ลบของเวอร์ชันเก่า ไม่ให้กินที่เครื่องเพิ่มขึ้นเรื่อย ๆ
  function dropOldImages(cache, hash) {
    cache.keys().then(function (ks) {
      ks.forEach(function (k) { if (k.url.indexOf("?v=") >= 0 && k.url.indexOf("?v=" + hash) < 0) cache.delete(k); });
    }).catch(function () { /* ข้าม */ });
  }

  async function cachedBank() {
    var cache = await openCache();
    if (!cache) return null;
    var hit = await cache.match("bank.json");
    if (!hit) return null;
    bankVersion = localStorage.getItem(VER_KEY);
    return hit.json();
  }

  /* รูปประกอบ: โหลดจาก bucket ส่วนตัวแล้วเก็บแคชในเครื่อง คืน Promise<objectURL> */
  function imageUrl(src) {
    if (!imgMemo[src]) {
      imgMemo[src] = (async function () {
        var name = src.replace(/^data\//, "");
        var key = name + "?v=" + (bankVersion || "0");
        var cache = await openCache();
        var resp = cache ? await cache.match(key) : null;
        if (!resp) {
          resp = await content(name, bankVersion);
          if (!resp.ok) throw new Error("โหลดรูปไม่ได้");
          if (cache) try { await cache.put(key, resp.clone()); } catch (e) { /* พื้นที่เต็ม: แสดงรูปได้ แค่ไม่เก็บแคช */ }
        }
        return URL.createObjectURL(await resp.blob());
      })();
      imgMemo[src].catch(function () { delete imgMemo[src]; });
    }
    return imgMemo[src];
  }

  /* ---------- ซิงก์ประวัติ ---------- */
  var pushTimer = null, pushing = false, suppress = false, syncLabel = null, lastState = "", expired = false;
  function syncState(t) { lastState = t; if (syncLabel) syncLabel.textContent = t; }
  // session หมดอายุ/ถูกยกเลิกระหว่างใช้งาน: ลองซ้ำไปก็ไม่หาย ต้องล็อกอินใหม่ (ข้อมูลในเครื่องยังอยู่ ล็อกอินแล้วซิงก์ให้)
  function sessionLost() {
    expired = true;
    syncState("⚠ ต้องเข้าสู่ระบบใหม่ (กดที่นี่)");
    if (syncLabel) { syncLabel.setAttribute("role", "button"); syncLabel.setAttribute("tabindex", "0"); syncLabel.classList.add("bad"); }
    var g = document.querySelector(".nav-account");   // สถานะอยู่ในเมนูที่พับไว้ ต้องเตือนที่ปุ่มด้วย
    if (g) g.classList.add("needs-login");
  }

  async function pullInto(store) {
    var r = await call("/rest/v1/user_data?select=data", { cache: "no-store" });
    if (!r.ok) throw httpError("ดึงประวัติไม่สำเร็จ", r);
    var rows = await r.json();
    if (rows.length && rows[0].data) {
      suppress = true;
      try { store.mergeImport(rows[0].data, { sync: true }); } finally { suppress = false; }
      return true;
    }
    return false;
  }

  /* การสอบค้างเปลี่ยนจากการซิงก์ (ทำต่อ/ส่ง/ยกเลิกที่เครื่องอื่น) → วาดหน้าใหม่ และหยุดหน้าสอบของเครื่องนี้ถ้าถูกรับไปแล้ว */
  function examKey(s) { return s ? [s.id, s.seq, s.savedAt, s.pausedAt].join("|") : ""; }
  function afterPull(before) {
    var now = App.ctx.store.get("inProgress");
    if (examKey(before) === examKey(now)) return;
    var live = App.state && App.state.liveExam;
    if (live) {
      if (now && now.id === live && now.owner === App.Exam.device()) return;
      App.ui.closeModal();
      App.router.render();
    } else if (/^(#\/?|#\/exam(\/run)?\/?)?$/.test(location.hash) && !document.querySelector(".modal")) App.router.render();
  }
  // ดึงข้อมูลล่าสุดจากคลาวด์ (ตอนกลับมาเปิดหน้า หรือก่อนกดทำต่อ)
  var lastPull = 0;
  async function refresh(force) {
    if (!api.active || !App.ctx || (!force && Date.now() - lastPull < 15000)) return;
    lastPull = Date.now();
    var before = App.ctx.store.get("inProgress");
    try { await pullInto(App.ctx.store); afterPull(before); } catch (e) { /* ออฟไลน์: ใช้ของในเครื่อง */ }
  }
  function syncNow() { clearTimeout(pushTimer); return push(false).catch(function () { /* จัดการใน push */ }); }
  // ส่งให้เสร็จจริงก่อนออกจากระบบ (โยน error ถ้าไม่สำเร็จ)
  async function flush() {
    for (var i = 0; i < 40 && pushing; i++) await new Promise(function (r) { setTimeout(r, 250); });
    await push(true);
  }

  function schedulePush(delay) {
    if (suppress || !api.active || expired) return;
    syncState("รอซิงก์…");
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { push(false).catch(function () { /* จัดการใน push */ }); }, delay || 4000);
  }

  async function push(final) {
    if (pushing) { if (!final) schedulePush(2000); return; }
    pushing = true;
    clearTimeout(pushTimer);
    try {
      syncState("กำลังซิงก์…");
      var before = App.ctx.store.get("inProgress");
      await pullInto(App.ctx.store); // รวมของที่เครื่องอื่นส่งขึ้นมาก่อน แล้วค่อยส่งของรวม
      lastPull = Date.now();
      afterPull(before);
      await syncReports(App.ctx.store);
      var body = { user_id: session.user_id, data: App.ctx.store.exportAll(), updated_at: new Date().toISOString() };
      var payload = JSON.stringify(body);
      var r = await call("/rest/v1/user_data?on_conflict=user_id", {
        method: "POST", keepalive: !!final && payload.length < 20000, // เบราว์เซอร์จำกัด keepalive ที่ 64 KB
        headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
        body: payload
      });
      if (!r.ok) throw new Error("HTTP " + r.status);
      syncState("ซิงก์แล้ว " + new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }));
    } catch (e) {
      if (e.auth) { sessionLost(); if (final) throw e; return; }
      if (!final) { pushing = false; schedulePush(30000); }
      syncState("ซิงก์ไม่สำเร็จ จะลองใหม่");   // หลัง schedulePush ไม่งั้นถูกเขียนทับเป็น "รอซิงก์"
      if (!final) return;
      throw e;
    } finally {
      pushing = false;
    }
  }

  /* ---------- รายการแจ้งปัญหา (ตาราง reports) ---------- */
  function reportRow(r) {
    return { qid: r.qid, type: r.type, text: r.text || null, answer: r.answer || null,
      stem: r.stem || null, choices: r.choices || null, at: r.at };
  }
  function markSent(store, r) {
    suppress = true;
    try {
      store.update("reports", function (list) {
        list.forEach(function (x) { if (x.qid === r.qid && x.at === r.at) x.sent = true; });
        return list;
      });
    } finally { suppress = false; }
  }
  async function postReport(r) {
    var res = await call("/rest/v1/reports?on_conflict=user_id,qid,at", {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify(reportRow(r))
    });
    if (!res.ok) throw new Error("ส่งรายงานไม่สำเร็จ (HTTP " + res.status + ")");
  }
  // คืน Promise<true ถ้าถึงเซิร์ฟเวอร์> ไม่รอเกิน 8 วินาที (ที่ยังไม่ถึงจะส่งซ้ำตอนซิงก์รอบถัดไป)
  function sendReport(r) {
    var post = postReport(r).then(function () { markSent(App.ctx.store, r); schedulePush(); return true; },
      function () { schedulePush(30000); syncState("ส่งรายงานไม่สำเร็จ จะลองใหม่"); return false; });
    return Promise.race([post, new Promise(function (ok) { setTimeout(function () { ok(false); }, 8000); })]);
  }
  function deleteReport(r) {
    call("/rest/v1/reports?qid=eq." + encodeURIComponent(r.qid) + "&at=eq." + r.at, { method: "DELETE" })
      .catch(function () { /* ลองใหม่ไม่ได้ ก็ไม่เป็นไร: รอบซิงก์ถัดไปจะส่งของในเครื่องขึ้นไปแทน */ });
  }
  // ใช้รายการบนเซิร์ฟเวอร์เป็นหลัก (ลบที่เครื่องไหนก็หายทุกเครื่อง) + ส่งรายการที่ยังไม่ได้ส่ง
  async function syncReports(store) {
    var local = store.get("reports") || [];
    for (var i = 0; i < local.length; i++) {
      if (!local[i].sent) { await postReport(local[i]); local[i].sent = true; }
    }
    var res = await call("/rest/v1/reports?select=qid,type,text,answer,stem,choices,at&order=at", { cache: "no-store" });
    if (!res.ok) throw new Error("ดึงรายงานไม่สำเร็จ (HTTP " + res.status + ")");
    var rows = (await res.json()).map(function (x) {
      var r = { qid: x.qid, type: x.type, text: x.text || "", at: Number(x.at), sent: true };
      if (x.answer) r.answer = x.answer;
      if (x.stem) r.stem = x.stem;
      if (x.choices) r.choices = x.choices;
      return r;
    });
    var before = JSON.stringify(store.get("reports") || []);
    if (JSON.stringify(rows) !== before) {
      suppress = true;
      try { store.set("reports", rows); } finally { suppress = false; }
      if (App.ctx && App.ctx.bank) App.Fixes.refresh();
    }
  }

  // ล้างประวัติของบัญชีนี้ทั้งบนคลาวด์และในเครื่อง (หน้าข้อมูลของฉัน) — ห้ามดึงของเก่าจากคลาวด์มารวมก่อน
  async function resetCloud() {
    clearTimeout(pushTimer);
    pushTimer = null;
    suppress = true;
    // clearedAt: เครื่องอื่นที่ยังมีข้อมูลเก่าจะลบตามตอนซิงก์ แทนที่จะส่งของเก่ากลับขึ้นมา
    try { App.ctx.store.clearAll(); App.ctx.store.set("clearedAt", Date.now()); } finally { suppress = false; }
    var r = await call("/rest/v1/user_data?on_conflict=user_id", {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ user_id: session.user_id, data: App.ctx.store.exportAll(), updated_at: new Date().toISOString() })
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    await call("/rest/v1/reports?user_id=eq." + session.user_id, { method: "DELETE" });
    App.Fixes.refresh();
    syncState("ซิงก์แล้ว (ล้างข้อมูล)");
  }

  // ส่งข้อมูลในเครื่องขึ้นทับคลาวด์โดยไม่รวมของเก่าก่อน (ใช้หลังลบรายการ เพราะการซิงก์ปกติรวมแบบไม่ลบ)
  async function overwriteCloud() {
    clearTimeout(pushTimer);
    pushTimer = null;
    var r = await call("/rest/v1/user_data?on_conflict=user_id", {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ user_id: session.user_id, data: App.ctx.store.exportAll(), updated_at: new Date().toISOString() })
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    syncState("ซิงก์แล้ว");
  }

  function syncingStorage() {
    var ls = window.localStorage;
    return {
      getItem: function (k) { return ls.getItem(k); },
      setItem: function (k, v) { ls.setItem(k, v); schedulePush(); },
      removeItem: function (k) { ls.removeItem(k); schedulePush(); }
    };
  }

  /* ---------- เมนูบัญชี ----------
     ปุ่มแสดงรูปและชื่ออวตาร ข้างในมีอีเมล สถานะซิงก์ ข้อมูลของฉัน ตั้งค่า เกี่ยวกับ ผู้ใช้ (ผู้ดูแล) ออกจากระบบ */
  function accountLabel(p) {
    var g = document.querySelector(".nav-account");
    if (!g) return;
    var btn = g.querySelector(".nav-drop"), name = (p && p.avatar_name) || (session.email || "").split("@")[0] || "บัญชี";
    btn.textContent = "";
    btn.appendChild(el("span", { class: "acc-emoji", "aria-hidden": "true" }, (p && p.avatar_emoji) || "👤"));
    btn.appendChild(el("span", { class: "acc-name" }, name));
    btn.setAttribute("aria-label", "เมนูบัญชี " + name);
  }
  function addNavExtras() {
    var g = document.querySelector(".nav-account");
    if (!g || g.querySelector(".online-extra")) return;
    var sub = g.querySelector(".nav-sub");
    accountLabel(readCache("profile"));
    sub.querySelector(".nav-head").textContent = "บัญชี";
    syncLabel = el("div", { class: "online-extra online-sync",
      onclick: function () { if (expired) location.reload(); },
      onkeydown: function (e) { if (expired && e.key === "Enter") location.reload(); } }, lastState || "ซิงก์แล้ว");
    if (expired) sessionLost();
    sub.insertBefore(el("div", { class: "online-extra acc-info" }, el("div", { class: "acc-email" }, session.email || ""), syncLabel), sub.querySelector("a"));
    g.parentNode.insertBefore(el("a", { class: "online-extra", href: "#/scoreboard", "data-nav": "scoreboard" }, "อันดับ"), g);
    if (api.isAdmin) sub.appendChild(el("a", { class: "online-extra", href: "#/users", "data-nav": "users" }, "จัดการผู้ใช้"));
    sub.appendChild(el("a", {
      class: "online-extra", href: "#/",
      onclick: function (e) { e.preventDefault();
        var pend = App.ctx && App.ctx.store.get("inProgress");
        App.ui.ask("ออกจากระบบ?", ["ข้อมูลในเครื่องนี้จะถูกล้าง ประวัติที่ทำเสร็จแล้วเก็บอยู่บนคลาวด์",
          pend ? el("div", { class: "notice ok" }, "การสอบที่พักไว้เก็บบนคลาวด์แล้ว ล็อกอินกลับมาทำต่อได้") : null], "ออกจากระบบ", true, "ใช้งานต่อ")
          .then(async function (yes) {
            if (!yes) return;
            try { await flush(); } catch (err) {
              if (!await App.ui.ask("ซิงก์ไม่สำเร็จ", "ข้อมูลล่าสุดยังไม่ขึ้นคลาวด์ ถ้าออกตอนนี้ส่วนที่ยังไม่ซิงก์จะหาย", "ออกเลย ยอมให้หาย", true, "ยังไม่ออก")) return;
            }
            logout(true);
          });
      }
    }, "ออกจากระบบ"));
    App.router.render();   // ให้เมนูที่เพิ่งเพิ่มขึ้นสีหน้าที่เปิดอยู่
    window.addEventListener("storage", function (e) {   // แท็บอื่นออกจากระบบ/เปลี่ยนบัญชี: แท็บนี้ต้องไม่เขียนข้อมูลบัญชีเดิมต่อ
      if (e.key !== AUTH_KEY && e.key !== null) return;
      var s = loadSession();
      if (!s || s.user_id !== session.user_id) location.reload();
    });
    window.addEventListener("online", function () { schedulePush(500); });   // เน็ตกลับมา ซิงก์เลยไม่ต้องรอกดอะไร
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") { refresh(false); return; }
      if (pushTimer) push(true).catch(function () { /* ข้าม */ });
    });
  }

  /* ---------- หน้าอัปโหลดคลัง (admin) ---------- */
  function uploadView() {
    var input = el("input", { type: "file", multiple: true });
    input.setAttribute("webkitdirectory", "");
    var log = el("pre", { class: "online-log" });
    var btn = el("button", { class: "btn primary", onclick: run }, "อัปโหลด");
    var older = false;   // กดยืนยันแล้วว่าจะทับด้วยรุ่นที่เก่ากว่าบนเว็บ
    function line(t) { log.textContent += t + "\n"; }
    async function live(name) {
      var r = await content(name);
      return r.ok ? r.text() : null;
    }
    async function put(path, file) {
      var type = file.type || (path.slice(-5) === ".json" ? "application/json" : "application/octet-stream");
      var r = await call("/storage/v1/object/content/" + encodeURI(path), {
        method: "POST", headers: { "x-upsert": "true", "Content-Type": type, "cache-control": "max-age=60" }, body: file
      });
      if (!r.ok) { var t = await r.text(); throw new Error(path + ": HTTP " + r.status + " " + t); }
    }
    async function run() {
      var files = Array.prototype.slice.call(input.files || []);
      // เลือกทั้งโฟลเดอร์ หรือทยอยเลือกเป็นชุด (รูปก่อน แล้ว bank.json + version.json ทีหลัง) ก็ได้
      var byName = {}, imgs = [];
      files.forEach(function (f) {
        if (/\.(png|jpe?g|gif|webp)$/i.test(f.name)) imgs.push(f); else byName[f.name] = f;
      });
      if (!imgs.length && !byName["bank.json"] && !byName["version.json"]) { line("ไม่พบไฟล์ที่ใช้ได้ — เลือกโฟลเดอร์ data\\online_upload"); return; }
      if (!!byName["bank.json"] !== !!byName["version.json"]) { line("ต้องเลือก bank.json กับ version.json พร้อมกัน"); return; }
      btn.disabled = true;
      try {
        var text = null, ver = null;
        if (byName["bank.json"]) {   // กันอัปโหลดผิดคู่ ผิดรอบ หรือทับด้วยของเก่า
          text = await byName["bank.json"].text();
          ver = JSON.parse(await byName["version.json"].text());
          var meta = JSON.parse(text).meta || {}, now = JSON.parse(await live("version.json") || "null");
          if (meta.builtAt !== ver.builtAt || meta.questionCount !== ver.questionCount) throw new Error("bank.json กับ version.json คนละรอบกัน สร้างใหม่ด้วย python tools/release.py แล้วเลือกอีกครั้ง");
          if (now && now.hash === ver.hash && !imgs.length) { line("เวอร์ชัน " + ver.hash + " อยู่บนเว็บแล้ว ไม่ต้องอัปโหลด ✔"); btn.disabled = false; return; }
          if (now && now.builtAt > ver.builtAt && !older) {
            older = true;
            throw new Error("คลังบนเว็บใหม่กว่าไฟล์นี้ (" + now.builtAt + " กับ " + ver.builtAt + ") ถ้าตั้งใจย้อนกลับไปรุ่นเก่า ให้กด อัปโหลด อีกครั้ง");
          }
        }
        for (var i = 0; i < imgs.length; i++) {
          await put("img/" + imgs[i].name, imgs[i]);
          if (i % 20 === 0 || i === imgs.length - 1) line("รูป " + (i + 1) + "/" + imgs.length);
        }
        if (byName["bank.json"]) {
          line("กำลังอัปโหลด bank.json ...");
          await put("bank.json", byName["bank.json"]);
          line("กำลังตรวจกลับว่าไฟล์บนเว็บตรงกับในเครื่อง ...");
          if (await live("bank.json") !== text) throw new Error("bank.json บนเว็บไม่ตรงกับในเครื่อง ยังไม่เปลี่ยนเวอร์ชัน กด อัปโหลด อีกครั้ง");
          await put("version.json", byName["version.json"]); // อัปโหลดท้ายสุด เครื่องอื่นจะเห็นเวอร์ชันใหม่เมื่อทุกไฟล์พร้อม
          if ((JSON.parse(await live("version.json") || "{}")).hash !== ver.hash) throw new Error("version.json บนเว็บยังไม่ใช่รุ่นใหม่ กด อัปโหลด อีกครั้ง");
          line("เสร็จแล้ว ✔ ตรวจกลับแล้วตรงกัน · เวอร์ชัน " + ver.hash + " · " + ver.questionCount + " ข้อ · เปิดหน้าแรกแล้วคลังจะอัปเดตอัตโนมัติ");
        } else line("อัปโหลดรูปชุดนี้เสร็จ ✔");
      } catch (e) { line("ผิดพลาด: " + e.message); }
      btn.disabled = false;
    }
    show(el("div", { class: "card" },
      el("h1", null, "อัปโหลดคลังข้อสอบ"),
      el("p", null, "เลือกโฟลเดอร์ ", el("b", null, "data\\online_upload"), " ในโฟลเดอร์โปรเจกต์ (สร้างโดย python tools/release.py) แล้วกด อัปโหลด"),
      el("p", null, input),
      el("div", { class: "btn-row" }, btn, el("a", { class: "btn ghost", href: "#/", onclick: function () { setTimeout(boot, 0); } }, "กลับหน้าแรก")),
      log));
  }

  /* ---------- เริ่มแอป ---------- */
  async function boot() {
    var fromLink = takeHashTokens();
    session = session || loadSession();
    if (fromLink && fromLink.error) { loginView("ลิงก์จากอีเมลใช้ไม่ได้หรือหมดอายุ: " + fromLink.error); return; }
    if (!session) { loginView(); return; }
    try {
      if (!session.user_id || fromLink) await fetchUser();
      if (fromLink && fromLink.type === "recovery") { newPasswordView(); return; }
      status("กำลังตรวจสิทธิ์...");
      var row = await allowRow();
      if (!row) { notAllowedView(); return; }
      api.isAdmin = !!row.is_admin;
      localStorage.setItem(P + "isAdmin", api.isAdmin ? "1" : "");
      if ((location.hash || "").indexOf("#/upload") === 0) {
        if (row.is_admin) uploadView();
        else show(el("div", { class: "notice bad" }, "เฉพาะผู้ดูแลเท่านั้น"));
        return;
      }
      var data = await loadBank();
      await start(data, true);
    } catch (e) {
      if (e.auth) { setSession(null); loginView(e.message); return; }
      // เน็ตหลุด: ใช้คลังที่แคชไว้ในเครื่อง (ซิงก์ทีหลัง)
      var cached = await cachedBank().catch(function () { return null; });
      if (cached && (e instanceof TypeError || e.temp)) { await start(cached, false); syncState("ออฟไลน์ (ยังไม่ซิงก์)"); return; }
      show(el("div", { class: "card" },
        el("div", { class: "notice bad" }, "เปิดแอปไม่สำเร็จ: " + e.message),
        el("div", { class: "btn-row" },
          el("button", { class: "btn primary", onclick: function () { boot(); } }, "ลองใหม่"),
          el("button", { class: "btn", onclick: function () { logout(true); } }, "ออกจากระบบ"))));
    }
  }

  /* ข้อมูลในเครื่องเป็นของบัญชีไหน: ถ้าคนละบัญชีกับที่ล็อกอิน (เช่น session เดิมหมดอายุแล้วอีกคนล็อกอิน)
     ต้องไม่ปนกัน → พักของเดิมไว้ให้เจ้าของ แล้วเริ่มด้วยข้อมูลว่าง */
  function claimLocal(uid) {
    if (!uid) return;
    var ls = App.Store.create(window.localStorage), owner = localStorage.getItem(OWNER_KEY);
    if (owner && owner !== uid) {
      try { localStorage.setItem(STASH + owner, JSON.stringify(ls.exportAll())); } catch (e) { /* พื้นที่เต็ม: ของที่ซิงก์แล้วยังอยู่บนคลาวด์ */ }
      App.Store.KEYS.forEach(function (k) { localStorage.removeItem(P + k); });
    }
    localStorage.setItem(OWNER_KEY, uid);
    var kept = localStorage.getItem(STASH + uid);
    if (kept) {
      try { ls.mergeImport(JSON.parse(kept)); } catch (e) { /* ข้าม */ }
      localStorage.removeItem(STASH + uid);
    }
  }

  async function start(data, online) {
    claimLocal(session && session.user_id);
    window.QUESTION_BANK = data.sets;
    window.QUESTION_BANK_META = data.meta;
    if (online) {
      status("กำลังซิงก์ประวัติ...");
      try {
        var ls = App.Store.create(window.localStorage);
        await pullInto(ls);
        await syncReports(ls);
        syncState("ซิงก์แล้ว");
      }
      catch (e) { if (e.auth) sessionLost(); else syncState("ซิงก์ไม่สำเร็จ จะลองใหม่"); }
    }
    App.storageOverride = syncingStorage();
    api.active = true;
    if (api.isAdmin === undefined) api.isAdmin = localStorage.getItem(P + "isAdmin") === "1";
    App.router.addRoute(/^#\/scoreboard\/?$/, "scoreboard", "scoreboard");
    App.router.addRoute(/^#\/users\/?$/, "users", "users");
    App.views.scoreboard = scoreboardView;
    App.views.users = usersView;
    if (App.News) {   // เบราว์เซอร์อาจยังจำ index.html รุ่นก่อนที่ไม่มี news.js
      App.router.addRoute(/^#\/news\/?$/, "news", "news");
      App.views.news = App.News.view;
    }
    App.start();
    addNavExtras();
    if (App.News) App.News.start();   // ประกาศ + บอท Dobby (js/news.js)
    if (online) {
      schedulePush(1500); // ส่งของรวมขึ้นคลาวด์ (กรณีเครื่องนี้มีประวัติเก่า)
      // ยังไม่มีชื่ออวตาร → พาไปตั้งที่หน้าอันดับ (ครั้งเดียวต่อการเปิดแอป)
      getProfile().then(function (p) {
        if (!p && !sessionStorage.getItem(P + "askedAvatar")) {
          sessionStorage.setItem(P + "askedAvatar", "1");
          location.hash = "#/scoreboard";
        }
      }, function () { /* ข้าม */ });
    }
  }

  // แคชเล็ก ๆ ของบัญชีนี้ในเครื่อง (อันดับ/ชื่ออวตาร) ให้หน้าขึ้นทันที · ออกจากระบบแล้วถูกล้างพร้อมข้อมูลอื่น
  function readCache(k) {
    try { var c = JSON.parse(localStorage.getItem(P + "cache:" + k)); return c && c.uid === session.user_id ? c.v : null; } catch (e) { return null; }
  }
  function writeCache(k, v) {
    try { localStorage.setItem(P + "cache:" + k, JSON.stringify({ uid: session.user_id, v: v })); } catch (e) { /* พื้นที่เต็ม: ไม่มีแคชก็ใช้ได้ */ }
  }

  /* ---------- โปรไฟล์ (ชื่ออวตาร) + อันดับ ---------- */
  var EMOJIS = ["🙂", "😎", "🤓", "🦊", "🐯", "🐼", "🐸", "🦉", "🐙", "🦄", "🐢", "🐧", "🐶", "🐱", "🐵", "🦁", "🐰", "🐻", "🚀", "⭐", "🔥", "🌈", "🍀", "📚"];

  async function getProfile() {
    var r = await call("/rest/v1/profiles?select=avatar_name,avatar_emoji", { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    var rows = await r.json();
    writeCache("profile", rows[0] || null);
    accountLabel(rows[0]);
    return rows[0] || null;
  }

  async function saveProfile(name, emoji) {
    var r = await call("/rest/v1/profiles?on_conflict=user_id", {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ user_id: session.user_id, avatar_name: name, avatar_emoji: emoji, updated_at: new Date().toISOString() })
    });
    if (!r.ok) throw new Error("บันทึกไม่สำเร็จ (HTTP " + r.status + ")");
    writeCache("profile", { avatar_name: name, avatar_emoji: emoji });
    accountLabel({ avatar_name: name, avatar_emoji: emoji });
  }

  function scoreboardView(root) {
    App.ui.setTitle("อันดับ");
    root.appendChild(el("h1", null, "อันดับ"));
    var cached = readCache("board");
    var meBox = el("div", { class: "card" }, el("p", { class: "muted" }, "กำลังโหลดชื่ออวตาร…"));
    var board = el("div"), when = el("p", { class: "small muted", role: "status" });
    root.appendChild(el("h2", null, "อันดับผู้ใช้ทั้งหมด"));
    root.appendChild(when);
    root.appendChild(board);
    root.appendChild(el("p", { class: "small muted" },
      "จัดอันดับจากคะแนนสอบเสมือนจริงสูงสุด (เต็ม 200) แล้วตามจำนวนข้อที่ฝึก · คะแนนมาจากประวัติที่ซิงก์ขึ้นคลาวด์ · แสดงเฉพาะชื่ออวตาร ไม่แสดงอีเมล"));
    if (api.isAdmin) root.appendChild(reportStats());
    root.appendChild(meBox);

    // แสดงของที่เคยโหลดไว้ทันที (ไม่มีใช้โครงตาราง) แล้วค่อยเปลี่ยนเป็นข้อมูลล่าสุด
    if (cached) { drawBoard(cached.rows); when.textContent = "ข้อมูลเมื่อ " + App.util.thaiDateTime(cached.at) + " · กำลังอัปเดต…"; }
    else { drawBoard(null); when.textContent = "กำลังโหลดอันดับ…"; }
    var known = readCache("profile");
    if (known) drawMe(known);
    getProfile().then(function (p) {
      if (!known || !p || known.avatar_name !== p.avatar_name || known.avatar_emoji !== p.avatar_emoji) drawMe(p);
    }, function (e) { if (!known) meBox.textContent = "โหลดโปรไฟล์ไม่สำเร็จ: " + e.message; });
    loadBoard();

    function drawMe(p) {
      var picked = (p && p.avatar_emoji) || EMOJIS[0];
      var name = el("input", { type: "text", class: "online-input", maxlength: "30", placeholder: "ชื่ออวตาร (2–30 ตัวอักษร)", style: "max-width:320px" });
      name.value = (p && p.avatar_name) || "";
      var chips = el("div", { class: "online-emojis" }, EMOJIS.map(function (em) {
        return el("button", { type: "button", class: "btn small" + (em === picked ? " on" : ""), onclick: function (ev) {
          picked = em;
          Array.prototype.forEach.call(chips.children, function (b) { b.classList.remove("on"); });
          ev.currentTarget.classList.add("on");
        } }, em);
      }));
      var msg = el("span", { class: "small" });
      meBox.textContent = "";
      meBox.appendChild(el("h2", { style: "margin-top:0" }, "ชื่ออวตารของฉัน"));
      if (!p) meBox.appendChild(el("div", { class: "notice warn" }, "ตั้งชื่ออวตารก่อน เพื่อให้ชื่อของคุณขึ้นในอันดับ (คนอื่นจะเห็นแค่ชื่อนี้ ไม่เห็นอีเมล)"));
      meBox.appendChild(el("p", null, name));
      meBox.appendChild(el("div", { class: "small muted" }, "เลือกรูปอวตาร"));
      meBox.appendChild(chips);
      meBox.appendChild(el("div", { class: "btn-row" },
        el("button", { class: "btn primary", type: "button", onclick: async function () {
          var n = name.value.trim();
          if (n.length < 2 || n.length > 30) { msg.textContent = "ชื่อต้องยาว 2–30 ตัวอักษร"; return; }
          try { await saveProfile(n, picked); msg.textContent = "บันทึกแล้ว ✔"; loadBoard(); }
          catch (e) { msg.textContent = e.message; }
        } }, "บันทึกชื่ออวตาร"), msg));
    }

    // ไม่รอซิงก์คะแนนของเราก่อน (เคยทำให้หน้าว่างนาน): โหลดอันดับเลย ซิงก์เสร็จค่อยโหลดซ้ำ
    async function loadBoard() {
      var waiting = !!pushTimer || !lastState.startsWith("ซิงก์แล้ว");
      var sent = waiting ? push(false).catch(function () { /* ข้าม */ }) : null;
      await fetchBoard();
      if (sent) { await sent; await fetchBoard(); }
    }
    async function fetchBoard() {
      try {
        var r = await call("/rest/v1/rpc/leaderboard", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
        if (!r.ok) throw new Error("HTTP " + r.status);
        var rows = await r.json();
        cached = { at: Date.now(), rows: rows };
        writeCache("board", cached);
        drawBoard(rows);
        when.textContent = "อัปเดตเมื่อ " + App.util.thaiDateTime(cached.at);
      } catch (e) {
        if (!cached) board.textContent = "";
        when.textContent = "";
        when.appendChild(el("span", { class: "bad-text" }, "โหลดอันดับล่าสุดไม่สำเร็จ (" + e.message + ") "));
        if (cached) when.appendChild(document.createTextNode("แสดงข้อมูลเมื่อ " + App.util.thaiDateTime(cached.at) + " "));
        when.appendChild(el("button", { class: "link-btn", type: "button", onclick: function () { when.textContent = "กำลังโหลดอันดับ…"; fetchBoard(); } }, "ลองใหม่"));
      }
    }
    // rows = null → โครงตารางเปล่าระหว่างรอ
    function drawBoard(rows) {
      board.textContent = "";
      if (rows && !rows.length) { board.appendChild(el("div", { class: "empty" }, "ยังไม่มีข้อมูล")); return; }
      board.appendChild(el("div", { class: "table-wrap" }, el("table", { class: "stack" + (rows ? "" : " skeleton"), "aria-busy": rows ? null : "true" },
        el("thead", null, el("tr", null, el("th", null, "อันดับ"), el("th", null, "ผู้ใช้"),
          el("th", { class: "num" }, "สอบเสมือนจริงสูงสุด"), el("th", { class: "num" }, "สอบไป (ครั้ง)"),
          el("th", { class: "num" }, "ข้อที่ฝึก"), el("th", { class: "num" }, "ตอบถูก"), el("th", null, "สอบล่าสุด"))),
        el("tbody", null, rows ? rows.map(boardRow) : [1, 2, 3, 4, 5].map(function () {
          return el("tr", null, [1, 2, 3, 4, 5, 6, 7].map(function () { return el("td", null, el("i", { class: "bone" })); }));
        })))));
      App.ui.labelTables(board);
    }
    function boardRow(x, i) {
      var medal = i === 0 && x.best_mock != null ? "🥇" : i === 1 && x.best_mock != null ? "🥈" : i === 2 && x.best_mock != null ? "🥉" : String(i + 1);
      var acc = x.answered ? Math.round(x.correct / x.answered * 100) + "%" : "-";
      return el("tr", { class: x.is_me ? "online-me" : null },
        el("td", null, medal),
        el("td", null, x.avatar_emoji + " " + x.avatar_name + (x.is_me ? " (คุณ)" : "")),
        el("td", { class: "num" }, x.best_mock == null ? "-" : App.util.fmtNum(Number(x.best_mock)) + "/200"),
        el("td", { class: "num" }, String(x.mock_count || 0)),
        el("td", { class: "num" }, String(x.answered || 0)),
        el("td", { class: "num" }, acc),
        el("td", { class: "small nowrap" }, x.last_mock_at ? App.util.thaiDateTime(Number(x.last_mock_at)) : "-"));
    }
  }

  /* สถิติการช่วยตรวจข้อสอบของผู้ใช้แต่ละคน (ผู้ดูแลเท่านั้น: เซิร์ฟเวอร์ตรวจสิทธิ์ซ้ำใน rpc/admin_report_stats) */
  function reportStats() {
    var box = el("section", { class: "report-stats" }), body = el("div");
    box.appendChild(el("h2", null, "การช่วยตรวจข้อสอบ ", el("span", { class: "badge" }, "เห็นเฉพาะผู้ดูแล")));
    box.appendChild(body);
    box.appendChild(el("p", { class: "small muted" },
      "รายงานปัญหา = จำนวนข้อที่เคยรายงาน รวมข้อที่ตรวจและปิดรายงานแล้ว (ไม่นับที่ผู้ใช้ถอนเอง) · รอตรวจ = ข้อที่ยังไม่ปิดรายงาน · ยืนยันเฉลย = จำนวนข้อที่ยืนยันอยู่ตอนนี้"));
    load();
    return box;

    async function load() {
      body.textContent = "";
      body.appendChild(el("p", { class: "small muted", role: "status" }, "กำลังโหลดสถิติ…"));
      try {
        var r = await call("/rest/v1/rpc/admin_report_stats", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
        if (!r.ok) throw new Error("HTTP " + r.status);
        var rows = await r.json();
        var sum = function (k) { return rows.reduce(function (n, x) { return n + (x[k] || 0); }, 0); };
        var cells = function (x) { return ["reported", "pending", "confirmed"].map(function (k) { return el("td", { class: "num" }, String(x[k] || 0)); }); };
        body.textContent = "";
        if (!rows.length) { body.appendChild(el("div", { class: "empty" }, "ยังไม่มีข้อมูล")); return; }
        body.appendChild(el("div", { class: "table-wrap" }, el("table", { class: "stack" },
          el("thead", null, el("tr", null, el("th", null, "ผู้ใช้"), el("th", { class: "num" }, "รายงานปัญหา (ข้อ)"),
            el("th", { class: "num" }, "รอตรวจ (ข้อ)"), el("th", { class: "num" }, "ยืนยันเฉลย (ข้อ)"))),
          el("tbody", null, rows.map(function (x) {
            return el("tr", { class: x.is_me ? "online-me" : null },
              el("td", null, x.avatar_emoji + " " + x.avatar_name + (x.is_me ? " (คุณ)" : "")), cells(x));
          }), el("tr", { class: "total" }, el("td", null, el("b", null, "รวมทุกคน")),
            cells({ reported: sum("reported"), pending: sum("pending"), confirmed: sum("confirmed") }))))));
        App.ui.labelTables(body);
      } catch (e) {
        body.textContent = "";
        body.appendChild(el("p", { class: "small" }, el("span", { class: "bad-text" }, "โหลดสถิติไม่สำเร็จ (" + e.message + ") "),
          el("button", { class: "link-btn", type: "button", onclick: load }, "ลองใหม่")));
      }
    }
  }

  /* ---------- จัดการผู้ใช้ (ผู้ดูแลเท่านั้น) ผ่าน Edge Function admin-users ---------- */
  async function adminCall(body) {
    var r = await call("/functions/v1/admin-users", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
    });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || j.error) throw new Error(j.error || ("HTTP " + r.status));
    return j;
  }

  function randomPassword() {
    var cs = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789", out = "";
    var a = new Uint32Array(10);
    crypto.getRandomValues(a);
    for (var i = 0; i < a.length; i++) out += cs[a[i] % cs.length];
    return out;
  }

  function usersView(root) {
    App.ui.setTitle("จัดการผู้ใช้");
    root.appendChild(el("h1", null, "👥 จัดการผู้ใช้"));
    if (!api.isAdmin) { root.appendChild(el("div", { class: "notice bad" }, "เฉพาะผู้ดูแลเท่านั้น")); return; }
    var email = el("input", { type: "email", class: "online-input", placeholder: "อีเมลผู้ใช้", autocomplete: "off" });
    var pass = el("input", { type: "text", class: "online-input", placeholder: "รหัสผ่าน (อย่างน้อย 8 ตัว)", autocomplete: "new-password" });
    var name = el("input", { type: "text", class: "online-input", placeholder: "ชื่ออวตาร (ไม่บังคับ ผู้ใช้ตั้งเองได้)", maxlength: "30" });
    var isAdm = el("input", { type: "checkbox" });
    var msg = el("div");
    var list = el("div", null, el("p", { class: "muted" }, "กำลังโหลด..."));
    function say(t, k) { msg.textContent = ""; msg.appendChild(el("div", { class: "notice " + (k || "bad") }, t)); }
    root.appendChild(el("div", { class: "card" },
      el("h2", { style: "margin-top:0" }, "เพิ่มผู้ใช้ใหม่"),
      el("p", { class: "small muted" }, "ผู้ใช้สมัครเองไม่ได้ ผู้ดูแลสร้างบัญชีให้ แล้วส่งอีเมลกับรหัสผ่านให้ผู้ใช้เอง (เข้าใช้ได้ทันที ไม่ต้องยืนยันอีเมล)"),
      el("p", null, email),
      el("div", { class: "btn-row tight" }, pass, el("button", { class: "btn small", type: "button", onclick: function () { pass.value = randomPassword(); } }, "สุ่มรหัส")),
      el("p", null, name),
      el("label", { class: "small" }, isAdm, " ให้สิทธิ์ผู้ดูแล (เพิ่ม/ลบผู้ใช้ และอัปโหลดคลังได้)"),
      el("div", { class: "btn-row" }, el("button", { class: "btn primary", type: "button", onclick: async function () {
        try {
          await adminCall({ action: "create", email: email.value.trim(), password: pass.value, avatar_name: name.value.trim(), is_admin: isAdm.checked });
          say("สร้างบัญชีแล้ว ✔ ส่งให้ผู้ใช้: อีเมล " + email.value.trim() + " · รหัสผ่าน " + pass.value + " · ลิงก์ " + selfUrl(), "ok");
          email.value = ""; pass.value = ""; name.value = ""; isAdm.checked = false;
          load();
        } catch (e) { say(e.message); }
      } }, "สร้างบัญชี")),
      msg));
    root.appendChild(el("h2", null, "ผู้ใช้ทั้งหมด"));
    root.appendChild(list);
    load();

    async function load() {
      try {
        var j = await adminCall({ action: "list" });
        list.textContent = "";
        list.appendChild(el("div", { class: "table-wrap" }, el("table", { class: "stack" },
          el("thead", null, el("tr", null, el("th", null, "อวตาร"), el("th", null, "อีเมล"), el("th", null, "สิทธิ์"), el("th", null, "เข้าใช้ล่าสุด"), el("th", null, ""))),
          el("tbody", null, j.users.map(function (u) {
            var me = u.user_id === session.user_id;
            return el("tr", { class: me ? "online-me" : null },
              el("td", null, u.avatar_name ? (u.avatar_emoji || "🙂") + " " + u.avatar_name : el("span", { class: "muted" }, "ยังไม่ตั้ง")),
              el("td", null, u.email, u.has_account ? null : el("div", { class: "small muted" }, "ยังไม่มีบัญชี")),
              el("td", null, u.is_admin ? "ผู้ดูแล" : "ผู้ใช้"),
              el("td", { class: "small nowrap" }, u.last_sign_in_at ? App.util.thaiDateTime(Date.parse(u.last_sign_in_at)) : "-"),
              el("td", { class: "nowrap" },
                u.user_id ? el("button", { class: "btn small", type: "button", onclick: async function () {
                  var np = window.prompt("ตั้งรหัสผ่านใหม่ให้ " + u.email + " (อย่างน้อย 8 ตัว)", randomPassword());
                  if (!np) return;
                  try { await adminCall({ action: "set_password", user_id: u.user_id, password: np }); say("ตั้งรหัสใหม่ให้ " + u.email + " แล้ว: " + np, "ok"); }
                  catch (e) { say(e.message); }
                } }, "ตั้งรหัสใหม่") : null,
                me ? null : el("button", { class: "btn small", type: "button", onclick: async function () {
                  if (!await App.ui.ask(u.is_admin ? "ถอดสิทธิ์ผู้ดูแล?" : "ตั้งเป็นผู้ดูแล?", u.email + (u.is_admin
                    ? " จะจัดการผู้ใช้และอัปโหลดคลังไม่ได้อีก" : " จะเพิ่ม/ลบผู้ใช้ ตั้งรหัสผ่านให้คนอื่น และอัปโหลดคลังได้"), u.is_admin ? "ถอดสิทธิ์" : "ให้สิทธิ์ผู้ดูแล", u.is_admin, "ไม่เปลี่ยน")) return;
                  try { await adminCall({ action: "set_admin", email: u.email, is_admin: !u.is_admin }); load(); } catch (e) { say(e.message); }
                } }, u.is_admin ? "ถอดสิทธิ์ผู้ดูแล" : "ตั้งเป็นผู้ดูแล"),
                me ? null : el("button", { class: "btn small danger", type: "button", onclick: async function () {
                  if (!await App.ui.ask("ลบผู้ใช้นี้?", u.email + " · บัญชีและประวัติการฝึกจะถูกลบถาวร กู้คืนไม่ได้", "ลบบัญชีถาวร", true, "เก็บไว้")) return;
                  try { await adminCall({ action: "remove", email: u.email, user_id: u.user_id }); load(); } catch (e) { say(e.message); }
                } }, "ลบ")));
          })))));
        App.ui.labelTables(list);
      } catch (e) {
        list.textContent = "";
        list.appendChild(el("div", { class: "notice bad" }, "โหลดรายชื่อไม่สำเร็จ: " + e.message));
      }
    }
  }

  api.boot = boot;
  api.call = call;
  api.readCache = readCache;
  api.writeCache = writeCache;
  api.resetCloud = resetCloud;
  api.refresh = refresh;
  api.syncNow = syncNow;
  api.overwriteCloud = overwriteCloud;
  api.sendReport = sendReport;
  api.deleteReport = deleteReport;
  api.imageUrl = imageUrl;
  api.logout = logout;
  return api;
})();
