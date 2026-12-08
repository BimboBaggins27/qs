/* QS - start-up, router, shell, screen lock and the offline worker. */
(function () {
  "use strict";
  const QS = window.QS, M = window.QSMoney, DB = window.QSDB, U = window.QSUI, h = U.h, $ = U.$;
  QS.VERSION = "2026-12-08";
  const view = $("#view"), barEl = $("#bar"), navEl = $("#nav"), titleEl = $("#title"), subEl = $("#sub");
  const NAV = [["today", "Today"], ["quote", "Quote"], ["claim", "Claim"], ["slips", "Slips"], ["money", "Money"]];
  let cur = { name: "today", args: [] }, locked = false, started = false;

  QS.setBar = function (nodes) {
    const list = (nodes || []).filter(Boolean);
    barEl.hidden = !list.length;
    barEl.replaceChildren.apply(barEl, list);
  };
  QS.go = function (hash) { if (location.hash === "#" + hash) QS.route(); else location.hash = hash; };
  QS.render = function (keep) {
    if (locked || !started) return;
    const y = window.scrollY;
    let scr;
    try { scr = (QS.screens[cur.name] || QS.screens.today)(cur.args); }
    catch (e) {
      console.error("QS screen", cur.name, e);
      scr = { title: "QS", sub: "", tab: "", body: [h("div", { class: "card" }, h("p", { class: "empty" }, "This screen could not be shown. Your data is untouched: go back to Today, and take a backup from Settings.")), h("a", { class: "back", href: "#today" }, "\u2039 Today")] };
    }
    titleEl.textContent = scr.title;
    subEl.textContent = scr.sub || "";
    document.title = (scr.docTitle || scr.title) + " - QS";
    navEl.replaceChildren(h("div", { class: "brand", "aria-hidden": "true" }, "QS"));
    U.add(navEl, NAV.map((n) => h("a", { href: "#" + n[0], "aria-current": n[0] === scr.tab ? "page" : null }, h("span", { class: "pill" }, U.icon(n[0])), h("span", null, n[1]))));
    view.replaceChildren();
    U.add(view, scr.body);
    QS.setBar(scr.bar);
    document.body.classList.toggle("printing", cur.name === "print");
    $("#demo-chip").hidden = !QS.isDemo();
    $("#gear").setAttribute("aria-current", cur.name === "settings" ? "page" : "false");
    window.scrollTo(0, keep ? y : 0);
    if (scr.after) scr.after();
  };
  QS.route = function () {
    if (locked || !started) return;
    const parts = location.hash.replace(/^#\/?/, "").split("/").map((p) => { try { return decodeURIComponent(p); } catch (e) { return p; } });
    const name = QS.screens[parts[0]] ? parts[0] : "today";
    cur = { name: name, args: parts.slice(1) };
    if (U.sheetOpen()) U.closeSheet();
    const after = QS.enter && QS.enter[name] ? QS.enter[name](cur.args) : null;
    QS.render(false);
    if (after) after();
  };

  // ---- screen lock: keeps the screens shut until the PIN is given. It does not encrypt anything.
  const lockEl = $("#lock"), pinIn = $("#lock-pin"), lockMsg = $("#lock-msg");
  QS.lock = function () {
    if (!QS.hasPin()) return;
    locked = true;
    U.closeSheet();
    view.replaceChildren();
    QS.setBar(null);
    document.body.classList.add("locked");
    lockEl.hidden = false;
    pinIn.value = ""; lockMsg.textContent = "";
    pinIn.focus();
  };
  function unlock() {
    locked = false;
    document.body.classList.remove("locked");
    lockEl.hidden = true;
    pinIn.value = "";
    QS.route();
  }
  $("#lock-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const pin = pinIn.value;
    if (!pin) return;
    lockMsg.textContent = "Checking\u2026";
    let r;
    try { r = await QS.checkPin(pin); } catch (err) { lockMsg.textContent = "The PIN could not be checked in this browser."; return; }
    pinIn.value = "";
    if (r.ok) unlock();
    else lockMsg.textContent = r.wait ? "Too many wrong tries. Wait " + r.wait + " seconds." : "Wrong PIN.";
  });
  $("#lock-forgot").addEventListener("click", async () => {
    const yes = await U.ask({ title: "Wipe QS on this device?", ok: "Wipe", type: "WIPE",
      text: "A forgotten PIN cannot be recovered. The only way in is to erase every job, quote, claim, slip, photo and invoice kept by QS on this device, and the PIN with them. A backup file can be restored afterwards." });
    if (!yes) return;
    await QS.wipeAll();
    location.hash = "today";
    unlock();
    U.toast("Wiped. QS is empty on this device.");
  });
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") { hiddenAt = Date.now(); if (QS.S) QS.flush(); }
    else if (started && !locked && QS.hasPin() && hiddenAt && Date.now() - hiddenAt > 5 * 60000) QS.lock();
  });
  window.addEventListener("pagehide", () => { if (QS.S) QS.flush(); });

  // ---- errors are shown, never swallowed
  const flag = (m) => { document.documentElement.dataset.err = String(m).slice(0, 300); };
  window.addEventListener("error", (e) => flag(e.message || "error"));
  window.addEventListener("unhandledrejection", (e) => flag((e.reason && e.reason.message) || e.reason || "rejection"));

  // ---- offline: the worker keeps the app's own files on the device. It fetches nothing else.
  if ("serviceWorker" in navigator) {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (had) $("#update").hidden = false; });
  }
  $("#update").addEventListener("click", () => { QS.flush().then(() => location.reload()); });
  $("#gear").appendChild(U.icon("gear"));

  async function boot() {
    try { await DB.open(); await QS.load(); }
    catch (e) {
      console.error("QS storage", e);
      titleEl.textContent = "QS";
      view.replaceChildren(h("div", { class: "card first" }, h("h2", null, "QS cannot store data in this browser"),
        h("p", null, "The browser is blocking on-device storage. That happens in private browsing, or when site data is switched off. Open QS in a normal window and it will work.")));
      return;
    }
    let first = null;
    try { first = await QS.firstRun(); } catch (e) { console.error("QS first run", e); }
    started = true;
    window.addEventListener("hashchange", QS.route);
    if (QS.hasPin()) QS.lock(); else QS.route();
    if (first && first.jobs) U.toast("Brought over " + M.pl(first.jobs, "job") + " from the previous version as draft quotes. Nothing was removed there.", 7000);
    document.documentElement.dataset.ready = "1";
  }
  boot();
})();
