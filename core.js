/* QS - state and actions shared by the screens. Records live in IndexedDB (db.js) and are mirrored in memory in QS.S. */
(function () {
  "use strict";
  const M = window.QSMoney, R = window.QSRecords, DB = window.QSDB, U = window.QSUI;
  const LIST = ["jobs", "clients", "quotes", "claims", "slips", "hire", "invoices", "payments", "supinv"];
  const DEFAULTS = {
    company: { name: "", regNo: "", vatNo: "", address: "", phone: "", email: "", conditions: "", logo: "" },
    prefs: { vatRate: 15, targetMargin: 10, termsDays: 30, csvStyle: "point" },
    counters: { quotePrefix: "Q-", quoteNext: 1, invPrefix: "INV-", invNext: 1 },
    tipRates: {}, meta: {},
  };
  const QS = window.QS = {
    S: null, screens: {}, LIST: LIST, LEGACY_KEY: "qs.v1", MAX_PX: 1600,
    STAGES: ["On site", "Quoting", "Close-out", "Done"],
    ui: { jobFilter: "All", week: 0, slipTab: "loads", moneyTab: "invoices", stClient: "" },
  };
  const nowISO = () => new Date().toISOString();

  // ---------------------------------------------------------------- state
  QS.load = async function () {
    const S = { set: {} };
    for (const s of LIST) S[s] = await DB.all(s);
    for (const r of await DB.all("settings")) S.set[r.key] = r.value;
    QS.S = S;
  };
  QS.cfg = (key) => Object.assign({}, DEFAULTS[key], QS.S.set[key]);
  QS.setCfg = function (key, value) { QS.S.set[key] = value; return DB.put("settings", { key: key, value: value }); };
  QS.fail = function (e) { console.error("QS storage", e); U.toast("Could not save on this device (" + ((e && e.name) || "error") + ")", 5000); };
  QS.uid = function (p) { const a = new Uint32Array(2); crypto.getRandomValues(a); return p + "-" + a[0].toString(36) + a[1].toString(36); };
  QS.today = function () { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  QS.todayISO = () => M.isoDate(QS.today());
  QS.vat = () => (+QS.cfg("prefs").vatRate || 0) / 100;
  QS.vatLabel = (rate) => "VAT " + (+(rate * 100).toFixed(2)) + M.NB + "%";

  QS.save = function (store, rec) {
    const a = QS.S[store], i = a.findIndex((x) => x.id === rec.id);
    if (i >= 0) a[i] = rec; else a.push(rec);
    return DB.put(store, rec).catch(QS.fail);
  };
  QS.remove = function (store, id) {
    QS.S[store] = QS.S[store].filter((x) => x.id !== id);
    return DB.del(store, id).catch(QS.fail);
  };
  // Typing saves a moment after the last keystroke, and at once when the app is hidden or closed.
  const pending = new Map();
  QS.saveSoon = function (store, rec) {
    const k = store + "|" + rec.id, old = pending.get(k);
    if (old) clearTimeout(old.t);
    pending.set(k, { store: store, rec: rec, t: setTimeout(() => { pending.delete(k); DB.put(store, rec).catch(QS.fail); }, 300) });
  };
  QS.flush = function () {
    const jobs = [];
    for (const p of pending.values()) { clearTimeout(p.t); jobs.push(DB.put(p.store, p.rec).catch(QS.fail)); }
    pending.clear();
    return Promise.all(jobs);
  };
  QS.isEmpty = () => LIST.every((s) => QS.S[s].length === 0);
  QS.isDemo = () => !!QS.cfg("meta").demo;

  // ---------------------------------------------------------------- look-ups
  const byId = (store, id) => QS.S[store].find((x) => x.id === id) || null;
  QS.job = (id) => byId("jobs", id);
  QS.client = (id) => byId("clients", id);
  QS.jobName = (id) => { const j = QS.job(id); return j ? j.name : "Job removed"; };
  QS.clientName = (id) => { const c = QS.client(id); return c ? c.name : "No client"; };
  QS.clientOfJob = (id) => { const j = QS.job(id); return j ? QS.clientName(j.clientId) : "No client"; };
  QS.join = function () { return Array.prototype.filter.call(arguments, (x) => x != null && x !== "").join(" \u00b7 "); };
  QS.findClient = function (name) { const k = name.trim().toLowerCase(); return QS.S.clients.find((c) => (c.name || "").trim().toLowerCase() === k) || null; };
  QS.ensureClient = async function (name) {
    let c = QS.findClient(name);
    if (!c) { c = { id: QS.uid("c"), name: name.trim(), contact: "", createdAt: nowISO() }; await QS.save("clients", c); }
    return c;
  };

  // ---------------------------------------------------------------- quotes
  QS.quoteT = function (q) {
    const p = QS.cfg("prefs"), frozen = q.status !== "draft";
    return M.quoteTotals(q, {
      target: (frozen && q.targetMargin != null ? +q.targetMargin : +p.targetMargin || 0) / 100,
      vatRate: (frozen && q.vatRate != null ? +q.vatRate : +p.vatRate || 0) / 100,
    });
  };
  QS.quoteVat = (q) => (q.status !== "draft" && q.vatRate != null ? +q.vatRate : +QS.cfg("prefs").vatRate || 0) / 100;
  QS.quoteTarget = (q) => (q.status !== "draft" && q.targetMargin != null ? +q.targetMargin : +QS.cfg("prefs").targetMargin || 0) / 100;
  QS.revsOf = (q) => QS.S.quotes.filter((o) => o.no === q.no && o.jobId === q.jobId).sort((a, b) => b.rev - a.rev);
  // The newest revision of every quote number, newest quote first.
  QS.headQuotes = function (jobId) {
    const seen = new Map();
    for (const q of QS.S.quotes) {
      if (jobId && q.jobId !== jobId) continue;
      const k = q.jobId + "|" + q.no, o = seen.get(k);
      if (!o || q.rev > o.rev) seen.set(k, q);
    }
    return Array.from(seen.values()).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")) || String(b.no).localeCompare(String(a.no)));
  };
  QS.newQuote = async function (jobId) {
    const c = QS.cfg("counters");
    const q = { id: QS.uid("q"), jobId: jobId, no: c.quotePrefix + String(c.quoteNext).padStart(4, "0"), rev: 0, status: "draft", date: QS.todayISO(), notes: "",
      sections: [{ id: QS.uid("s"), name: "Section 1", lines: [] }], createdAt: nowISO() };
    c.quoteNext = (Math.round(+c.quoteNext) || 0) + 1;
    await QS.setCfg("counters", c);
    await QS.save("quotes", q);
    return q;
  };
  // Issuing locks the revision. Refused while a rate is unconfirmed or a line sells below cost.
  QS.issueQuote = async function (q) {
    if (q.status !== "draft" || QS.quoteT(q).blockers.length) return false;
    await QS.flush();
    const p = QS.cfg("prefs"), writes = [];
    q.status = "issued"; q.issuedAt = nowISO(); q.vatRate = +p.vatRate || 0; q.targetMargin = +p.targetMargin || 0;
    writes.push({ store: "quotes", rec: q });
    for (const o of QS.S.quotes) if (o.id !== q.id && o.no === q.no && o.jobId === q.jobId && o.status === "issued") { o.status = "superseded"; writes.push({ store: "quotes", rec: o }); }
    await DB.batch(writes).catch(QS.fail);
    return true;
  };
  // A revision is a new draft copied from the issued one. The issued one stays as it went out.
  QS.reviseQuote = async function (q) {
    const revs = QS.revsOf(q), draft = revs.find((o) => o.status === "draft");
    if (draft) return draft;
    const n = JSON.parse(JSON.stringify(q));
    n.id = QS.uid("q"); n.rev = revs[0].rev + 1; n.status = "draft"; n.date = QS.todayISO(); n.createdAt = nowISO();
    delete n.issuedAt; delete n.vatRate; delete n.targetMargin; delete n.legacy; delete n.legacyTotal;
    await QS.save("quotes", n);
    return n;
  };

  // ---------------------------------------------------------------- contract and claims
  QS.claimsOf = (jobId) => QS.S.claims.filter((c) => c.jobId === jobId).sort((a, b) => a.no - b.no);
  QS.currentClaim = function (job) { const cs = QS.claimsOf(job.id); return cs.find((c) => c.status === "draft") || cs[cs.length - 1] || null; };
  QS.claimV = (job, claim) => M.claimView(job.contract, QS.claimsOf(job.id), claim, QS.vat());
  QS.contractFromQuote = function (q) {
    const lines = [];
    for (const s of q.sections) for (const l of s.lines) {
      const amount = M.r2((+l.qty || 0) * (+l.rate || 0));
      if (amount > 0) lines.push({ id: QS.uid("k"), desc: (s.name ? s.name + ": " : "") + l.desc, amount: amount });
    }
    return lines;
  };
  QS.startContract = async function (job, lines, retentionPct, deposit, quoteId) {
    job.contract = { retentionPct: retentionPct, deposit: deposit, quoteId: quoteId || null, lines: lines };
    if (job.stage === "Quoting") job.stage = "On site";
    await QS.save("jobs", job);
    if (!QS.claimsOf(job.id).length) await QS.save("claims", { id: QS.uid("m"), jobId: job.id, no: 1, date: QS.todayISO(), status: "draft", pct: {}, createdAt: nowISO() });
  };
  // Issuing a claim freezes its figures. The next claim starts from them as "previous".
  QS.issueClaim = async function (job, claim) {
    if (claim.status !== "draft") return false;
    const v = QS.claimV(job, claim);
    if (v.totals.gross <= 0) return false;
    claim.pct = {};
    for (const l of v.lines) claim.pct[l.id] = l.todate;
    claim.snap = { lines: v.lines, totals: v.totals, history: v.history };
    claim.status = "issued"; claim.issuedAt = nowISO(); claim.date = QS.todayISO();
    await QS.save("claims", claim);
    return true;
  };
  QS.nextClaim = async function (job) {
    const cs = QS.claimsOf(job.id), last = cs[cs.length - 1];
    if (last && last.status === "draft") return last;
    const c = { id: QS.uid("m"), jobId: job.id, no: (last ? last.no : 0) + 1, date: QS.todayISO(), status: "draft", pct: last ? Object.assign({}, last.pct) : {}, createdAt: nowISO() };
    await QS.save("claims", c);
    return c;
  };

  // ---------------------------------------------------------------- slips, hire
  QS.tipKey = (jobId, supplier) => jobId + "|" + supplier;
  QS.tipRate = function (jobId, supplier) { const v = QS.cfg("tipRates")[QS.tipKey(jobId, supplier)]; return v == null || v === "" ? null : +v; };
  QS.weekStart = (w) => M.addDays(M.mondayOf(QS.today()), 7 * w);
  QS.addSlip = function (slip) { QS.S.slips.push(slip); return DB.put("slips", slip).catch(QS.fail); };
  QS.suppliers = function () {
    const s = new Set();
    for (const x of QS.S.slips) if (x.supplier) s.add(x.supplier);
    for (const x of QS.S.hire) if (x.supplier) s.add(x.supplier);
    return Array.from(s).sort();
  };

  // ---------------------------------------------------------------- photos
  const urls = new Map();
  QS.photoUrl = async function (id) {
    if (urls.has(id)) return urls.get(id);
    const p = await DB.get("photos", id);
    if (!p || !(p.blob instanceof Blob)) return null;
    const u = URL.createObjectURL(p.blob);
    urls.set(id, u);
    return u;
  };
  QS.dropUrls = function () { for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); };
  function viaImg(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => resolve({ src: im, w: im.naturalWidth, h: im.naturalHeight, done: () => URL.revokeObjectURL(url) });
      im.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That file is not a picture.")); };
      im.src = url;
    });
  }
  function loadImage(file) {
    if (!window.createImageBitmap) return viaImg(file);
    return createImageBitmap(file, { imageOrientation: "from-image" })
      .then((b) => ({ src: b, w: b.width, h: b.height, done: () => { if (b.close) b.close(); } }))
      .catch(() => viaImg(file));
  }
  // A photo is scaled so its long side is at most 1600 px and kept as a JPEG.
  QS.compress = async function (file, maxPx) {
    const im = await loadImage(file);
    try {
      if (!im.w || !im.h) throw new Error("That file is not a picture.");
      const k = Math.min(1, (maxPx || QS.MAX_PX) / Math.max(im.w, im.h)), w = Math.max(1, Math.round(im.w * k)), hh = Math.max(1, Math.round(im.h * k));
      const c = document.createElement("canvas");
      c.width = w; c.height = hh;
      const g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, w, hh); g.drawImage(im.src, 0, 0, w, hh);
      const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.82));
      if (!blob) throw new Error("The photo could not be saved.");
      return { blob: blob, w: w, h: hh, canvas: c };
    } finally { im.done(); }
  };
  QS.addPhoto = async function (pic) {
    const id = QS.uid("ph");
    await DB.put("photos", { id: id, blob: pic.blob, w: pic.w, h: pic.h, bytes: pic.blob.size });
    return id;
  };
  // Where the phone is, if the person allows it. Resolves null when there is no fix.
  QS.locate = function () {
    return new Promise((resolve) => {
      if (!navigator.geolocation) { resolve(null); return; }
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy) }),
        () => resolve(null), { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
    });
  };
  QS.geoAllowed = async function () {
    try { return (await navigator.permissions.query({ name: "geolocation" })).state === "granted"; } catch (e) { return false; }
  };

  // ---------------------------------------------------------------- money
  QS.invRows = () => M.invoiceRows(QS.S.invoices, QS.S.payments, QS.today());
  QS.makeInvoice = async function (o) {
    const c = QS.cfg("counters"), job = QS.job(o.jobId), v = o.fixed || M.withVat(o.net, QS.vat());
    const inv = { id: QS.uid("i"), no: c.invPrefix + String(c.invNext).padStart(4, "0"), jobId: o.jobId, clientId: job ? job.clientId : null, what: o.what,
      date: o.date, dueDate: o.dueDate, net: v.net, vat: v.vat, amount: v.total, source: o.source || { type: "other" }, createdAt: nowISO() };
    c.invNext = (Math.round(+c.invNext) || 0) + 1;
    await QS.setCfg("counters", c);
    await QS.save("invoices", inv);
    if (inv.source.type === "claim") { const cl = byId("claims", inv.source.id); if (cl) { cl.invoiceId = inv.id; await QS.save("claims", cl); } }
    return inv;
  };

  // ---------------------------------------------------------------- what needs him today
  QS.actions = function () {
    const S = QS.S, out = [], today = QS.today(), noPhoto = new Map();
    for (const r of QS.invRows()) if (r.overdue > 0) {
      out.push({ alert: 1, go: "money", title: r.inv.no + " is " + M.pl(r.overdue, "day") + " overdue", sub: QS.join(QS.clientName(r.inv.clientId), r.inv.what), amt: M.fmtR(r.bal) });
    }
    for (const w of [0, -1]) {
      const mon = QS.weekStart(w), rows = M.weekTotals(S.slips, mon), wk = M.isoDate(mon);
      for (const si of S.supinv) if (si.week === wk) {
        const row = rows.find((r) => r.jobId === si.jobId && r.supplier === si.supplier);
        const k = M.compareInvoice(row ? row.loads : 0, si.loads, QS.tipRate(si.jobId, si.supplier));
        if (k.diff > 0) out.push({ alert: 1, go: w ? "slips/last" : "slips", title: M.pl(k.diff, "load") + " invoiced without a slip",
          sub: QS.join(QS.jobName(si.jobId), w ? "last week" : "this week", "do not pay"), amt: k.hold == null ? "" : M.fmtR(k.hold) });
      }
      for (const r of rows) if (r.noPhoto) noPhoto.set(r.jobId, (noPhoto.get(r.jobId) || 0) + r.noPhoto);
    }
    for (const e of noPhoto) out.push({ go: "slips", title: M.pl(e[1], "load") + " without a slip photo", sub: QS.join(QS.jobName(e[0]), "this week and last", "add the photo"), amt: "" });
    for (const c of S.claims) if (c.status === "draft") {
      const job = QS.job(c.jobId);
      if (!job || !job.contract) continue;
      const t = QS.claimV(job, c).totals;
      if (t.gross > 0) out.push({ go: "claim/" + job.id, title: "Claim " + c.no + " ready to send", sub: job.name, amt: M.fmtR(t.due) });
    }
    for (const q of S.quotes) if (q.status === "draft") {
      const t = QS.quoteT(q);
      if (t.nConfirm || t.nLoss) out.push({ go: "quote/" + q.id, title: q.no + " cannot be issued yet", sub: t.blockers.join(" \u00b7 "), amt: M.fmtR(t.total) });
    }
    for (const x of S.hire) if (!x.off) {
      const r = M.hireRow(x, today);
      if (r.over > 0) out.push({ go: "slips/hire", title: x.item + ": " + M.pl(r.days, "day") + " on hire, planned " + r.planned,
        sub: QS.join(QS.jobName(x.jobId), "off-hire or extend"), amt: M.fmtR(r.over * (+x.rate || 0)) });
    }
    const meta = QS.cfg("meta");
    if (!meta.demo && !QS.isEmpty()) {
      const age = meta.lastBackupAt ? M.dayDiff(today, meta.lastBackupAt) : null;
      if (age == null || age > 7) out.push({ go: "settings", title: age == null ? "No backup yet" : "Last backup " + M.pl(age, "day") + " ago", sub: "Your data is on this device only", amt: "" });
    }
    return out;
  };

  // ---------------------------------------------------------------- previous version, demo, wipe
  // Reads the old build's localStorage record and files it as jobs and draft quotes. The old record is only read, never removed.
  QS.importLegacy = async function () {
    let raw = null, v1 = null;
    try { raw = window.localStorage.getItem(QS.LEGACY_KEY); } catch (e) { return { jobs: 0, error: "This browser blocks the old storage." }; }
    if (!raw) return { jobs: 0 };
    try { v1 = JSON.parse(raw); } catch (e) { return { jobs: 0, error: "The old data could not be read." }; }
    const have = new Set(QS.S.jobs.map((j) => j.legacyId).filter(Boolean));
    let out;
    try { out = R.importLegacy(v1, window.QSCalc, { id: QS.uid, now: nowISO(), have: have }); } catch (e) { return { jobs: 0, error: "The old data could not be read." }; }
    if (!out.jobs.length) return { jobs: 0 };
    const writes = [];
    for (const c of out.clients) {
      const ex = QS.findClient(c.name);
      if (ex) { for (const j of out.jobs) if (j.clientId === c.id) j.clientId = ex.id; } else writes.push({ store: "clients", rec: c });
    }
    for (const j of out.jobs) writes.push({ store: "jobs", rec: j });
    for (const q of out.quotes) writes.push({ store: "quotes", rec: q });
    if (out.company && !QS.cfg("company").name) writes.push({ store: "settings", rec: { key: "company", value: Object.assign(QS.cfg("company"), out.company) } });
    if (out.counters && !QS.S.quotes.length) writes.push({ store: "settings", rec: { key: "counters", value: Object.assign(QS.cfg("counters"), out.counters) } });
    await DB.batch(writes);
    await QS.load();
    return { jobs: out.jobs.length };
  };
  QS.firstRun = async function () {
    if (QS.S.set.meta) return null;
    const meta = { schema: DB.VERSION, firstRunAt: nowISO(), demo: false, legacy: null };
    await QS.setCfg("meta", meta);
    let r;
    try { r = await QS.importLegacy(); } catch (e) { r = { jobs: 0, error: "The old data could not be brought over." }; }
    await QS.setCfg("meta", Object.assign(QS.cfg("meta"), { legacy: { at: nowISO(), jobs: r.jobs, error: r.error || null } }));
    return r;
  };
  function demoPhoto(kind) {
    const c = document.createElement("canvas");
    c.width = c.height = 224;
    const g = c.getContext("2d");
    g.fillStyle = "#D6D6D4"; g.fillRect(0, 0, 224, 224);
    g.fillStyle = "#fff"; g.strokeStyle = "#6E6E6E"; g.lineWidth = 4;
    if (kind === "slip") {
      g.fillRect(52, 28, 120, 168); g.strokeRect(52, 28, 120, 168);
      for (const y of [60, 84, 108, 132]) { g.beginPath(); g.moveTo(68, y); g.lineTo(y === 108 ? 124 : 156, y); g.stroke(); }
      g.strokeStyle = "#0B0B0B"; g.beginPath(); g.arc(140, 164, 16, 0, Math.PI * 2); g.stroke();
    } else {
      g.strokeStyle = "#3D3D3D";
      g.fillRect(32, 80, 96, 64); g.strokeRect(32, 80, 96, 64);
      g.beginPath(); g.moveTo(128, 104); g.lineTo(164, 104); g.lineTo(192, 128); g.lineTo(192, 144); g.lineTo(128, 144); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = "#3D3D3D";
      for (const x of [68, 160]) { g.beginPath(); g.arc(x, 152, 16, 0, Math.PI * 2); g.fill(); }
    }
    return new Promise((res) => c.toBlob((b) => res(b), "image/jpeg", 0.8));
  }
  // Demo data only goes into an empty app, so it can never be mixed up with real records.
  QS.loadDemo = async function () {
    if (!QS.isEmpty()) return false;
    const d = window.QSDemo.build(new Date()), writes = [], pics = {};
    for (const s of d.slips) {
      if (s.photoKind) {
        if (!pics[s.photoKind]) pics[s.photoKind] = await demoPhoto(s.photoKind);
        const blob = pics[s.photoKind];
        if (blob) { s.photoId = "demo-ph-" + s.id; writes.push({ store: "photos", rec: { id: s.photoId, blob: blob, w: 224, h: 224, bytes: blob.size } }); }
      }
      delete s.photoKind;
    }
    for (const name of LIST) for (const rec of d[name]) writes.push({ store: name, rec: rec });
    for (const s of d.settings) writes.push({ store: "settings", rec: s });
    writes.push({ store: "settings", rec: { key: "meta", value: Object.assign(QS.cfg("meta"), { demo: true }) } });
    await DB.batch(writes);
    await QS.load();
    return true;
  };
  // Clears every record on this device. The screen-lock PIN goes too. The old build's own data is not touched.
  QS.wipeAll = async function () {
    await QS.flush();
    await DB.wipe();
    QS.dropUrls();
    await QS.load();
    await QS.setCfg("meta", { schema: DB.VERSION, firstRunAt: nowISO(), demo: false, wipedAt: nowISO(), legacy: { at: nowISO(), jobs: 0, error: null, skipped: true } });
  };

  // ---------------------------------------------------------------- backup and restore
  const LOCAL_ONLY = ["pin", "pinFails"];   // the screen lock belongs to the device, not to the backup
  QS.backup = async function (withPhotos) {
    await QS.flush();
    const b = await DB.exportAll(withPhotos);
    b.stores.settings = b.stores.settings.filter((s) => LOCAL_ONLY.indexOf(s.key) < 0);
    await QS.setCfg("meta", Object.assign(QS.cfg("meta"), { lastBackupAt: nowISO() }));
    return b;
  };
  QS.restore = async function (backup) {
    const chk = R.checkBackup(backup);
    if (!chk.ok) return chk;
    const keep = LOCAL_ONLY.filter((k) => QS.S.set[k] != null).map((k) => ({ key: k, value: QS.S.set[k] }));
    const copy = { stores: Object.assign({}, backup.stores) };
    copy.stores.settings = (backup.stores.settings || []).filter((s) => LOCAL_ONLY.indexOf(s.key) < 0).concat(keep);
    try { await QS.flush(); await DB.importAll(copy); } catch (e) { return { ok: false, error: "The backup could not be read in. Nothing was changed.", counts: {} }; }
    QS.dropUrls();
    await QS.load();
    return chk;
  };

  // ---------------------------------------------------------------- screen lock (a lock, not encryption)
  const b64 = (u8) => btoa(String.fromCharCode.apply(null, u8));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function derive(pin, salt, iter) {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt, iterations: iter }, key, 256);
    return new Uint8Array(bits);
  }
  QS.hasPin = () => !!(QS.S.set.pin && QS.S.set.pin.hash);
  QS.setPin = async function (pin) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iter = 310000;
    await QS.setCfg("pin", { v: 1, kdf: "PBKDF2-SHA-256", iter: iter, salt: b64(salt), hash: b64(await derive(pin, salt, iter)) });
    await QS.setCfg("pinFails", { n: 0, until: 0 });
  };
  QS.clearPin = async function () { await QS.setCfg("pin", null); await QS.setCfg("pinFails", { n: 0, until: 0 }); };
  // Returns { ok } or { ok: false, wait: seconds }. Five wrong tries in a row cost a 30 second wait, kept across reloads.
  QS.checkPin = async function (pin) {
    const p = QS.S.set.pin, f = Object.assign({ n: 0, until: 0 }, QS.S.set.pinFails);
    if (!p || !p.hash) return { ok: true };
    if (Date.now() < f.until) return { ok: false, wait: Math.ceil((f.until - Date.now()) / 1000) };
    const want = unb64(p.hash), got = await derive(pin, unb64(p.salt), Math.min(2000000, Math.max(1000, +p.iter || 310000)));
    let diff = want.length ^ got.length;
    for (let i = 0; i < want.length && i < got.length; i++) diff |= want[i] ^ got[i];
    if (diff === 0) { await QS.setCfg("pinFails", { n: 0, until: 0 }); return { ok: true }; }
    f.n += 1;
    if (f.n % 5 === 0) f.until = Date.now() + 30000;
    await QS.setCfg("pinFails", f);
    return { ok: false, wait: f.until > Date.now() ? 30 : 0 };
  };
})();
