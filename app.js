/* QS - site quotes. Vanilla JS, data kept on the phone (localStorage), works offline once loaded. */
(function () {
  "use strict";
  const C = window.QSCalc;
  const KEY = "qs.v1";
  const $ = (s, el) => (el || document).querySelector(s);
  const view = $("#view");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = () => Math.random().toString(36).slice(2, 10);
  const today = () => new Date().toISOString().slice(0, 10);
  const n2 = (x) => (Math.round((+x || 0) * 100) / 100).toString();

  // ------------------------------------------------------------------ state
  function seed() {
    const rates = JSON.parse(JSON.stringify(window.QS_DEFAULT_RATES));
    const std = { walls: "p-wall-pem", skirting: "p-skirt", doors: "p-door", frames: "p-frame" };
    const room = (name, L, W, H, doors, windows, extra) => ({ id: uid(), name, L, W, H, doors, windows, finishes: Object.assign({}, std, extra || {}), notes: "" });
    return {
      company: {
        name: "Ndlovu T Projects (Pty) Ltd", tagline: "Demo company", phone: "+27 76 044 7331", email: "robert@ndlovuprojects.co.za",
        address: "P.O. Box 702, Bergbron, 1719", vatNo: "", prefix: "NPQ", nextNo: 7801,
        conditions: "1. Valid for 30 days. Prices exclude VAT unless shown.\n2. Quantities are measured on site; any change is adjusted at the rates quoted.\n3. 40% deposit on acceptance, balance on completion.\n4. Additional work only on a written order.\n5. Surfaces assumed sound; damp, cracks and repairs beyond normal preparation are extra.",
      },
      rates: rates,
      jobs: [{
        id: uid(), no: "NPQ 7800", client: "SPX - Midpoint Business Park", site: "Stand 12B, 162 Tonetti Street, Midrand", contact: "", date: today(),
        status: "Draft", pgPct: 5, extras: [{ id: uid(), desc: "Protection, masking and daily clean", unit: "item", qty: 1, rate: 3500 }],
        rooms: [
          room("Reception", 6, 5, 2.7, 1, 2),
          room("Boardroom", 7, 4.5, 2.7, 1, 3),
          room("Office 1", 4, 3.5, 2.7, 1, 1),
          room("Ablutions", 3, 2.5, 2.7, 1, 0, { floor: "f-tile", walls: "p-wall-ls" }),
        ],
      }],
    };
  }
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.jobs && s.rates && s.company) return s; } catch (e) { /* fall through */ }
    return seed();
  }
  let S = load();
  let saveT = null;
  function save() { clearTimeout(saveT); saveT = setTimeout(() => localStorage.setItem(KEY, JSON.stringify(S)), 150); }
  save();

  const job = (id) => S.jobs.find((j) => j.id === id);
  const ratesById = () => Object.fromEntries(S.rates.map((r) => [r.id, r]));
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 1800); }

  // ------------------------------------------------------------------ router
  let route = { name: "jobs" };
  function parse() {
    const p = (location.hash || "#/").slice(2).split("/");
    if (p[0] === "job" && p[1]) return { name: "job", id: p[1] };
    if (p[0] === "room" && p[1] && p[2]) return { name: "room", id: p[1], roomId: p[2] };
    if (p[0] === "quote" && p[1]) return { name: "quote", id: p[1] };
    if (p[0] === "rates") return { name: "rates" };
    if (p[0] === "company") return { name: "company" };
    return { name: "jobs" };
  }
  function go(h) { location.hash = h; }
  function render() {
    route = parse();
    const tab = { jobs: "jobs", job: "jobs", room: "jobs", quote: "jobs", rates: "rates", company: "company" }[route.name];
    document.querySelectorAll(".tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === tab));
    $("#back").hidden = !["job", "room", "quote"].includes(route.name);
    const fn = { jobs: vJobs, job: vJob, room: vRoom, quote: vQuote, rates: vRates, company: vCompany }[route.name];
    view.innerHTML = fn() || "";
    window.scrollTo(0, 0);
    after();
  }
  let after = () => {};
  $("#back").addEventListener("click", () => {
    if (route.name === "room" || route.name === "quote") go("#/job/" + route.id); else go("#/");
  });
  window.addEventListener("hashchange", render);

  // ------------------------------------------------------------------ jobs
  function vJobs() {
    $("#title").textContent = "Jobs";
    after = () => {};
    const rows = S.jobs.slice().reverse().map((j) => {
      const t = C.quoteTotals(j, S.rates);
      const cls = { Accepted: "ok", Invoiced: "ok", Sent: "warn" }[j.status] || "";
      return `<a class="card list-item" href="#/job/${j.id}">
        <div class="row"><div class="grow"><b>${esc(j.client || "New client")}</b><div class="muted">${esc(j.no)} · ${esc(j.site || "no site yet")}</div></div>
        <div style="text-align:right"><div><b>${C.money(t.incl)}</b></div><span class="chip ${cls}">${esc(j.status)}</span></div></div></a>`;
    }).join("");
    return `<button class="btn full gold" data-act="new-job" style="margin-bottom:14px">+ New job</button>
      ${rows || `<div class="empty">No jobs yet. Tap New job.</div>`}
      <p class="muted" style="text-align:center">Everything is saved on this phone. Back it up from Company.</p>`;
  }

  // ------------------------------------------------------------------ job
  function vJob() {
    const j = job(route.id);
    if (!j) { go("#/"); return ""; }
    $("#title").textContent = j.no;
    const byId = ratesById();
    const rooms = j.rooms.map((r) => {
      const q = C.roomQuantities(r);
      const tot = C.roomLines(r, byId).reduce((s, l) => s + l.amount, 0);
      return `<a class="card list-item" href="#/room/${j.id}/${r.id}"><div class="row"><div class="grow"><b>${esc(r.name || "Room")}</b>
        <div class="muted">${n2(r.L)} × ${n2(r.W)} × ${n2(r.H)} m · walls ${q.walls} m² · floor ${q.floor} m²</div></div><b>${C.money(tot)}</b></div></a>`;
    }).join("");
    const extras = (j.extras || []).map((x) => `<div class="slot"><div class="row"><input class="grow" data-scope="extra:${x.id}" data-k="desc" value="${esc(x.desc)}" placeholder="Description">
        <button class="btn danger" data-act="del-extra" data-id="${x.id}" aria-label="Remove">×</button></div>
        <div class="grid3" style="margin-top:6px"><input type="number" inputmode="decimal" data-scope="extra:${x.id}" data-k="qty" value="${esc(x.qty)}" placeholder="Qty">
        <input data-scope="extra:${x.id}" data-k="unit" value="${esc(x.unit)}" placeholder="Unit"><input type="number" inputmode="decimal" data-scope="extra:${x.id}" data-k="rate" value="${esc(x.rate)}" placeholder="Rate R"></div></div>`).join("");
    after = () => refreshBar(j);
    return `<div class="card"><h2>Client and site</h2>
        <label class="f">Client</label><input data-scope="job" data-k="client" value="${esc(j.client)}" placeholder="Who is it for?">
        <label class="f">Site address</label><input data-scope="job" data-k="site" value="${esc(j.site)}" placeholder="Where is the work?">
        <div class="grid2"><div><label class="f">Contact</label><input data-scope="job" data-k="contact" value="${esc(j.contact)}" placeholder="Name or number"></div>
        <div><label class="f">Status</label><select data-scope="job" data-k="status">${["Draft", "Sent", "Accepted", "Invoiced", "Lost"].map((s) => `<option ${s === j.status ? "selected" : ""}>${s}</option>`).join("")}</select></div></div></div>
      <h2 style="margin:18px 4px 8px;font-size:17px">Rooms</h2>
      ${rooms || `<div class="empty">No rooms yet.</div>`}
      <button class="btn full" data-act="add-room">+ Add room</button>
      <div class="card" style="margin-top:14px"><h2>Additional items</h2>${extras || `<div class="muted">Anything not measured in a room: protection, access, callouts.</div>`}
        <button class="btn ghost full" data-act="add-extra" style="margin-top:10px">+ Add item</button>
        <label class="f">Preliminaries and general (% of the work)</label><input type="number" inputmode="decimal" data-scope="job" data-k="pgPct" value="${esc(j.pgPct)}"></div>
      <div class="card noprint"><div class="grid2"><button class="btn ghost" data-act="dup-job">Duplicate job</button><button class="btn danger" data-act="del-job">Delete job</button></div></div>
      <div class="bar"><div class="inner"><div class="grow"><div class="muted">Total incl. VAT</div><div class="big" id="barTotal"></div></div>
        <a class="btn gold" href="#/quote/${j.id}">View quote</a></div></div>`;
  }
  function refreshBar(j) { const el = $("#barTotal"); if (el) el.textContent = C.money(C.quoteTotals(j, S.rates).incl); }

  // ------------------------------------------------------------------ room
  const PACKS = {
    "Full repaint": { walls: "p-wall-ls", ceiling: "p-ceil", skirting: "p-skirt", cornice: "p-corn", doors: "p-door", frames: "p-frame" },
    "Walls + ceiling": { walls: "p-wall-ls", ceiling: "p-ceil" },
    "New floor": { floor: "f-vinyl", skirting: "s-timber" },
    "Clear": {},
  };
  const PRESETS = ["Office", "Boardroom", "Reception", "Passage", "Bedroom", "Lounge", "Kitchen", "Bathroom", "Ablutions", "Store", "Warehouse"];
  function vRoom() {
    const j = job(route.id);
    const r = j && j.rooms.find((x) => x.id === route.roomId);
    if (!r) { go(j ? "#/job/" + j.id : "#/"); return ""; }
    $("#title").textContent = r.name || "Room";
    const stepper = (k, step, label, dec) => `<div><label class="f">${label}</label><div class="stepper">
        <button data-act="step" data-k="${k}" data-d="-${step}" aria-label="Less">−</button>
        <input type="number" inputmode="decimal" data-scope="room" data-k="${k}" value="${esc(dec ? n2(r[k]) : r[k])}">
        <button data-act="step" data-k="${k}" data-d="${step}" aria-label="More">+</button></div></div>`;
    const slots = C.SLOTS.map(([slot, label]) => {
      const opts = S.rates.filter((x) => x.slots.includes(slot));
      return `<div class="slot"><div class="row"><b class="grow">${label}</b><span class="amt" id="amt-${slot}"></span></div>
        <select data-scope="room-finish" data-k="${slot}" style="margin-top:6px"><option value="">Not in this quote</option>
        ${opts.map((o) => `<option value="${o.id}" ${r.finishes[slot] === o.id ? "selected" : ""}>${esc(o.name)} - R${o.rate}/${esc(o.unit)}</option>`).join("")}</select></div>`;
    }).join("");
    after = () => refreshRoom(j, r);
    return `<div class="card"><label class="f" style="margin-top:0">Room name</label><input data-scope="room" data-k="name" value="${esc(r.name)}">
        <div class="presets">${PRESETS.map((p) => `<button data-act="preset" data-v="${p}">${p}</button>`).join("")}</div></div>
      <div class="card scan"><div class="row"><div class="grow"><b>Scan with LiDAR</b><div class="muted">Coming in the iPhone app. For now, measure with a laser or the iPhone Measure app and type the sizes below.</div></div>
        <button class="btn" disabled>Scan</button></div></div>
      <div class="card"><h2>Measurements (m)</h2><div class="grid3">${stepper("L", 0.1, "Length", 1)}${stepper("W", 0.1, "Width", 1)}${stepper("H", 0.1, "Height", 1)}</div>
        <div class="grid2" style="margin-top:4px">${stepper("doors", 1, "Doors")}${stepper("windows", 1, "Windows")}</div>
        <details style="margin-top:10px"><summary class="muted">Door and window sizes</summary><div class="grid2">
          <div><label class="f">Door width</label><input type="number" inputmode="decimal" data-scope="room" data-k="doorW" value="${esc(r.doorW || 0.9)}"></div>
          <div><label class="f">Door height</label><input type="number" inputmode="decimal" data-scope="room" data-k="doorH" value="${esc(r.doorH || 2.1)}"></div>
          <div><label class="f">Window width</label><input type="number" inputmode="decimal" data-scope="room" data-k="winW" value="${esc(r.winW || 1.2)}"></div>
          <div><label class="f">Window height</label><input type="number" inputmode="decimal" data-scope="room" data-k="winH" value="${esc(r.winH || 1.2)}"></div></div></details></div>
      <div class="card"><h2>Quantities</h2><div class="qty" id="qtyPanel"></div></div>
      <div class="card"><h2>Finishes</h2><div class="presets" style="margin:0 0 8px">${Object.keys(PACKS).map((k) => `<button data-act="pack" data-v="${k}">${k}</button>`).join("")}</div>${slots}</div>
      <div class="card"><label class="f" style="margin-top:0">Notes for this room</label><textarea data-scope="room" data-k="notes" placeholder="Damp at the window, cracked plaster...">${esc(r.notes)}</textarea></div>
      <div class="grid2"><button class="btn danger" data-act="del-room">Delete room</button><button class="btn ghost" data-act="next-room">+ Next room (same finishes)</button></div>
      <div class="bar"><div class="inner"><div class="grow"><div class="muted">This room</div><div class="big" id="roomTotal"></div></div>
        <a class="btn gold" href="#/job/${j.id}">Done</a></div></div>`;
  }
  function refreshRoom(j, r) {
    const q = C.roomQuantities(r);
    const items = [["walls", "m² walls"], ["ceiling", "m² ceiling"], ["floor", "m² floor"], ["skirting", "lm skirting"], ["openings", "m² openings"], ["perimeter", "m perimeter"]];
    const qp = $("#qtyPanel");
    if (qp) qp.innerHTML = items.map(([k, l]) => `<div><b>${q[k]}</b><span>${l}</span></div>`).join("");
    const lines = C.roomLines(r, ratesById());
    for (const [slot] of C.SLOTS) {
      const el = $("#amt-" + slot);
      const l = lines.find((x) => x.slot === slot);
      if (el) el.textContent = l ? `${l.qty} ${l.unit} · ${C.money(l.amount)}` : "";
    }
    const rt = $("#roomTotal");
    if (rt) rt.textContent = C.money(lines.reduce((s, l) => s + l.amount, 0));
    $("#title").textContent = r.name || "Room";
  }

  // ------------------------------------------------------------------ quote
  let groupMode = "room";
  function vQuote() {
    const j = job(route.id);
    if (!j) { go("#/"); return ""; }
    $("#title").textContent = "Quote " + j.no;
    const t = C.quoteTotals(j, S.rates);
    const co = S.company;
    const groups = C.groupBy(t.lines, groupMode === "room" ? "room" : "trade");
    const body = groups.map((g) => `<tr class="grp"><td colspan="4">${esc(g.key)}</td></tr>` +
      g.lines.map((l) => `<tr><td>${esc(groupMode === "room" ? l.desc : l.room + " - " + l.desc)}</td><td class="n">${l.qty} ${esc(l.unit)}</td><td class="n">${C.money(l.rate)}</td><td class="n">${C.money(l.amount)}</td></tr>`).join("") +
      `<tr class="sub"><td colspan="3">Sub-total ${esc(g.key)}</td><td class="n">${C.money(g.total)}</td></tr>`).join("");
    after = () => {};
    return `<div class="seg noprint" style="margin-bottom:12px"><button data-act="grp" data-v="room" class="${groupMode === "room" ? "on" : ""}">By room</button><button data-act="grp" data-v="trade" class="${groupMode === "trade" ? "on" : ""}">By trade</button></div>
      <div class="doc"><div class="head"><div><div class="co">${esc(co.name)}</div><div class="muted">${esc(co.address)}<br>${esc(co.phone)} · ${esc(co.email)}${co.vatNo ? "<br>VAT " + esc(co.vatNo) : ""}</div></div>
        <div style="text-align:right"><b>QUOTATION</b><br>${esc(j.no)}<br>${esc(j.date)}</div></div>
        <p><b>${esc(j.client)}</b><br>${esc(j.site)}${j.contact ? "<br>Attention: " + esc(j.contact) : ""}</p>
        <table><thead><tr><th>Description</th><th class="n">Qty</th><th class="n">Rate</th><th class="n">Amount</th></tr></thead><tbody>${body ||
          `<tr><td colspan="4" class="muted">Nothing priced yet. Add rooms and choose finishes.</td></tr>`}</tbody>
        <tbody class="tot"><tr><td colspan="3">Sub-total</td><td class="n">${C.money(t.subtotal)}</td></tr>
          ${t.pgPct ? `<tr><td colspan="3">Preliminaries and general ${t.pgPct}%</td><td class="n">${C.money(t.pg)}</td></tr>` : ""}
          <tr><td colspan="3">Total excluding VAT</td><td class="n">${C.money(t.excl)}</td></tr>
          <tr><td colspan="3">VAT 15%</td><td class="n">${C.money(t.vat)}</td></tr>
          <tr><td colspan="3">TOTAL INCLUDING VAT</td><td class="n">${C.money(t.incl)}</td></tr></tbody></table>
        <div class="cond"><b>Conditions</b>\n${esc(co.conditions)}</div>
        <p class="muted" style="margin-top:16px">Accepted by: ____________________ &nbsp; Date: __________</p></div>
      <div class="grid2 noprint" style="margin-top:12px"><button class="btn" data-act="print">Save as PDF</button><button class="btn gold" data-act="share">Share</button></div>
      <p class="muted noprint">Save as PDF opens the print sheet: pinch out on the preview, then share it as a PDF.</p>`;
  }

  // ------------------------------------------------------------------ rates
  function vRates() {
    $("#title").textContent = "Rates";
    after = () => {};
    const trades = [...new Set(S.rates.map((r) => r.trade))];
    return `<p class="muted">Market-related sell rates, excluding VAT. Change any rate and every quote updates.</p>` + trades.map((tr) => `<div class="card"><h2>${esc(tr)}</h2>` +
      S.rates.filter((r) => r.trade === tr).map((r) => `<div class="slot"><input data-scope="rate:${r.id}" data-k="name" value="${esc(r.name)}">
        <div class="grid2" style="margin-top:6px"><input data-scope="rate:${r.id}" data-k="unit" value="${esc(r.unit)}"><input type="number" inputmode="decimal" data-scope="rate:${r.id}" data-k="rate" value="${esc(r.rate)}"></div></div>`).join("") + `</div>`).join("") +
      `<div class="card"><h2>Add a rate</h2><label class="f">Used for</label><select id="nr-slot">${C.SLOTS.map(([s, l]) => `<option value="${s}">${l}</option>`).join("")}</select>
        <label class="f">Description</label><input id="nr-name" placeholder="e.g. Feature wall, 3 coats deep base">
        <div class="grid2"><div><label class="f">Unit</label><input id="nr-unit" value="m²"></div><div><label class="f">Rate R</label><input id="nr-rate" type="number" inputmode="decimal"></div></div>
        <button class="btn full" data-act="add-rate" style="margin-top:10px">Add rate</button></div>
      <button class="btn danger full" data-act="reset-rates">Reset to market rates</button>`;
  }

  // ------------------------------------------------------------------ company
  function vCompany() {
    $("#title").textContent = "Company";
    after = () => {};
    const co = S.company;
    const f = (k, l, t) => `<label class="f">${l}</label><input ${t ? `type="${t}"` : ""} data-scope="company" data-k="${k}" value="${esc(co[k])}">`;
    return `<div class="card"><h2>Your company</h2>${f("name", "Company name")}${f("address", "Address")}${f("phone", "Phone")}${f("email", "Email")}${f("vatNo", "VAT number (blank if not registered)")}
        <div class="grid2"><div>${f("prefix", "Quote prefix")}</div><div>${f("nextNo", "Next quote number", "number")}</div></div>
        <label class="f">Conditions printed on every quote</label><textarea data-scope="company" data-k="conditions" style="min-height:140px">${esc(co.conditions)}</textarea></div>
      <div class="card"><h2>Backup</h2><p class="muted">Your jobs live on this phone. Save a backup file now and then.</p>
        <div class="grid2"><button class="btn ghost" data-act="export">Save backup</button><label class="btn ghost">Restore<input type="file" accept="application/json" id="import" hidden></label></div></div>
      <button class="btn danger full" data-act="reset-all">Reset to demo data</button>
      <p class="muted" style="text-align:center">QS test build · 30 Sep 2026</p>`;
  }

  // ------------------------------------------------------------------ input binding
  function target(scope) {
    const j = route.id && job(route.id);
    if (scope === "job") return j;
    if (scope === "room" || scope === "room-finish") return j && j.rooms.find((x) => x.id === route.roomId);
    if (scope === "company") return S.company;
    if (scope.startsWith("extra:")) return j && j.extras.find((x) => x.id === scope.slice(6));
    if (scope.startsWith("rate:")) return S.rates.find((x) => x.id === scope.slice(5));
    return null;
  }
  function onInput(e) {
    const el = e.target, scope = el.dataset.scope, k = el.dataset.k;
    if (!scope || !k) return;
    const obj = target(scope);
    if (!obj) return;
    const v = el.type === "number" ? (el.value === "" ? "" : +el.value) : el.value;
    if (scope === "room-finish") obj.finishes[k] = v || null; else obj[k] = v;
    save();
    if (route.name === "room") refreshRoom(job(route.id), obj.finishes ? obj : target("room"));
    if (route.name === "job") refreshBar(job(route.id));
    if (route.name === "job" && k === "client") $("#title").textContent = job(route.id).no;
  }
  view.addEventListener("input", onInput);
  view.addEventListener("change", (e) => {
    if (e.target.id === "import") return importFile(e.target.files[0]);
    onInput(e);
  });

  // ------------------------------------------------------------------ actions
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    const j = route.id && job(route.id);
    if (act === "new-job") {
      const co = S.company;
      const nj = { id: uid(), no: `${co.prefix} ${co.nextNo}`, client: "", site: "", contact: "", date: today(), status: "Draft", pgPct: 0, extras: [], rooms: [] };
      co.nextNo = (+co.nextNo || 0) + 1;
      S.jobs.push(nj); save(); go("#/job/" + nj.id);
    } else if (act === "add-room") {
      const last = j.rooms[j.rooms.length - 1];
      const r = { id: uid(), name: "Room " + (j.rooms.length + 1), L: 4, W: 3, H: last ? last.H : 2.7, doors: 1, windows: 1, finishes: last ? Object.assign({}, last.finishes) : Object.assign({}, PACKS["Full repaint"]), notes: "" };
      j.rooms.push(r); save(); go(`#/room/${j.id}/${r.id}`);
    } else if (act === "next-room") {
      const cur = j.rooms.find((x) => x.id === route.roomId);
      const r = { id: uid(), name: "Room " + (j.rooms.length + 1), L: cur.L, W: cur.W, H: cur.H, doors: cur.doors, windows: cur.windows, finishes: Object.assign({}, cur.finishes), notes: "" };
      j.rooms.push(r); save(); toast("Room added with the same finishes"); go(`#/room/${j.id}/${r.id}`);
    } else if (act === "del-room") {
      if (!confirm("Delete this room?")) return;
      j.rooms = j.rooms.filter((x) => x.id !== route.roomId); save(); go("#/job/" + j.id);
    } else if (act === "step") {
      const r = j.rooms.find((x) => x.id === route.roomId);
      const k = b.dataset.k, d = +b.dataset.d;
      const dec = ["L", "W", "H"].includes(k);
      r[k] = Math.max(0, Math.round(((+r[k] || 0) + d) * (dec ? 10 : 1)) / (dec ? 10 : 1));
      const inp = view.querySelector(`input[data-scope="room"][data-k="${k}"]`);
      if (inp) inp.value = dec ? n2(r[k]) : r[k];
      save(); refreshRoom(j, r);
    } else if (act === "preset") {
      const r = j.rooms.find((x) => x.id === route.roomId);
      const same = j.rooms.filter((x) => x.name && x.name.startsWith(b.dataset.v)).length;
      r.name = b.dataset.v + (same && !r.name.startsWith(b.dataset.v) ? " " + (same + 1) : "");
      view.querySelector('input[data-k="name"]').value = r.name; save(); refreshRoom(j, r);
    } else if (act === "pack") {
      const r = j.rooms.find((x) => x.id === route.roomId);
      r.finishes = Object.assign({}, PACKS[b.dataset.v]); save(); render(); toast(b.dataset.v === "Clear" ? "Finishes cleared" : b.dataset.v + " applied");
    } else if (act === "add-extra") {
      j.extras = j.extras || []; j.extras.push({ id: uid(), desc: "", unit: "item", qty: 1, rate: 0 }); save(); render();
    } else if (act === "del-extra") {
      j.extras = j.extras.filter((x) => x.id !== b.dataset.id); save(); render();
    } else if (act === "dup-job") {
      const co = S.company;
      const c = JSON.parse(JSON.stringify(j));
      c.id = uid(); c.no = `${co.prefix} ${co.nextNo}`; c.status = "Draft"; c.date = today(); c.client = c.client + " (copy)";
      c.rooms.forEach((r) => (r.id = uid())); (c.extras || []).forEach((x) => (x.id = uid()));
      co.nextNo = (+co.nextNo || 0) + 1; S.jobs.push(c); save(); toast("Job duplicated"); go("#/job/" + c.id);
    } else if (act === "del-job") {
      if (!confirm("Delete this job and its quote?")) return;
      S.jobs = S.jobs.filter((x) => x.id !== j.id); save(); go("#/");
    } else if (act === "grp") {
      groupMode = b.dataset.v; render();
    } else if (act === "print") {
      window.print();
    } else if (act === "share") {
      const t = C.quoteTotals(j, S.rates);
      const text = `${S.company.name}\nQuotation ${j.no} for ${j.client}\n${j.site}\n\nTotal excl. VAT ${C.money(t.excl)}\nVAT ${C.money(t.vat)}\nTOTAL ${C.money(t.incl)}\n\nFull quote to follow as PDF.`;
      if (navigator.share) navigator.share({ title: "Quotation " + j.no, text: text }).catch(() => {});
      else { navigator.clipboard && navigator.clipboard.writeText(text); toast("Copied - paste into WhatsApp"); }
      if (j.status === "Draft") { j.status = "Sent"; save(); }
    } else if (act === "add-rate") {
      const name = $("#nr-name").value.trim(), rate = +$("#nr-rate").value;
      if (!name || !rate) return toast("Add a description and a rate");
      const slot = $("#nr-slot").value;
      S.rates.push({ id: "u-" + uid(), trade: "My rates", name: name, unit: $("#nr-unit").value || "m²", rate: rate, slots: [slot] });
      save(); toast("Rate added"); render();
    } else if (act === "reset-rates") {
      if (!confirm("Replace your rates with the market rates? Your quotes keep their rooms.")) return;
      S.rates = JSON.parse(JSON.stringify(window.QS_DEFAULT_RATES)); save(); render();
    } else if (act === "export") {
      const blob = new Blob([JSON.stringify(S, null, 1)], { type: "application/json" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `qs-backup-${today()}.json`; a.click();
    } else if (act === "reset-all") {
      if (!confirm("Wipe everything on this phone and load the demo again?")) return;
      S = seed(); save(); go("#/"); render();
    }
  });
  function importFile(f) {
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try { const s = JSON.parse(rd.result); if (!s.jobs || !s.rates || !s.company) throw 0; S = s; save(); toast("Backup restored"); go("#/"); render(); }
      catch (e) { toast("That file is not a QS backup"); }
    };
    rd.readAsText(f);
  }

  const flush = () => { clearTimeout(saveT); localStorage.setItem(KEY, JSON.stringify(S)); };
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  render();
})();
