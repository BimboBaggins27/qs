/* QS - records in and out: the import of the previous version's data and the check on a backup file.
   Pure functions, no DOM and no storage: runs in the browser (window.QSRecords) and in Node for the unit tests. */
(function (root) {
  "use strict";

  const SCHEMA = 1;
  // Every object store, and the key each one is filed under.
  const STORES = {
    jobs: "id", clients: "id", quotes: "id", claims: "id", slips: "id", hire: "id",
    invoices: "id", payments: "id", supinv: "id", photos: "id", settings: "key",
  };
  const str = (v) => (v == null ? "" : String(v)).slice(0, 2000);

  /* The previous version kept one object in localStorage under "qs.v1":
       { company: { name, phone, email, address, vatNo, prefix, nextNo, conditions },
         rates:   [{ id, trade, name, unit, rate, slots }],
         jobs:    [{ id, no, client, site, contact, date, status, pgPct,
                     extras: [{ id, desc, unit, qty, rate }],
                     rooms:  [{ id, name, L, W, H, doors, windows, finishes: { slot: rateId }, notes }] }] }
     Each old job becomes a client, a job and a draft quote. The quantities are its room measurements,
     priced by the same calc.js, so the total carries over to the cent. The old build had no cost prices
     and its rates were never confirmed here, so every imported line arrives flagged "rate to confirm".
     mk: { id(prefix) -> new id, now -> ISO timestamp, have -> Set of legacy ids already imported }. */
  function importLegacy(v1, calc, mk) {
    const out = { company: null, counters: null, clients: [], jobs: [], quotes: [], skipped: 0 };
    if (!v1 || typeof v1 !== "object" || !Array.isArray(v1.jobs)) return out;
    const co = v1.company && typeof v1.company === "object" ? v1.company : {};
    out.company = { name: str(co.name), phone: str(co.phone), email: str(co.email), address: str(co.address), vatNo: str(co.vatNo), conditions: str(co.conditions) };
    const rates = Array.isArray(v1.rates) ? v1.rates.filter((r) => r && typeof r === "object") : [];
    const have = mk.have || new Set(), byName = new Map();
    for (const j of v1.jobs) {
      if (!j || typeof j !== "object" || j.id == null) { out.skipped++; continue; }
      const legacyId = "v0:" + str(j.id);
      if (have.has(legacyId)) { out.skipped++; continue; }
      const cname = str(j.client).trim() || "Client not named";
      let client = byName.get(cname.toLowerCase());
      if (!client) {
        client = { id: mk.id("c"), name: cname, contact: str(j.contact), createdAt: mk.now, legacy: true };
        byName.set(cname.toLowerCase(), client);
        out.clients.push(client);
      }
      const job = { id: mk.id("j"), legacyId: legacyId, name: str(j.site).trim() || cname, scope: "", clientId: client.id, stage: "Quoting", createdAt: mk.now };
      const safe = { rooms: Array.isArray(j.rooms) ? j.rooms.filter((r) => r && typeof r === "object") : [],
        extras: Array.isArray(j.extras) ? j.extras.filter((x) => x && typeof x === "object") : [], pgPct: j.pgPct };
      const t = calc.quoteTotals(safe, rates);
      const sections = calc.groupBy(t.lines, "room").map((g) => ({
        id: mk.id("s"), name: str(g.key),
        lines: g.lines.map((l) => ({
          id: mk.id("l"), desc: str(l.desc), unit: str(l.unit), qty: +l.qty || 0,
          src: l.slot === "extra" ? "Previous version" : "Room measure, previous version",
          rate: +l.rate || 0, cost: null, confirm: true,
        })),
      }));
      if (t.pg) sections.push({ id: mk.id("s"), name: "Preliminaries and general", lines: [{
        id: mk.id("l"), desc: "Preliminaries and general, " + t.pgPct + " % of the work", unit: "item", qty: 1,
        src: "Previous version", rate: t.pg, cost: null, confirm: true }] });
      const oldStatus = str(j.status) || "Draft";
      out.jobs.push(job);
      out.quotes.push({
        id: mk.id("q"), jobId: job.id, no: str(j.no).trim() || "Imported", rev: 0, status: "draft",
        date: /^\d{4}-\d{2}-\d{2}$/.test(str(j.date)) ? str(j.date) : mk.now.slice(0, 10),
        sections: sections, legacy: true, legacyTotal: t.excl,
        notes: "Brought over from the previous version (it was marked " + oldStatus + " there). Confirm each rate before issuing.",
        createdAt: mk.now,
      });
    }
    const nextNo = Math.round(+co.nextNo);
    if (str(co.prefix).trim() && nextNo > 0) out.counters = { quotePrefix: str(co.prefix).trim() + " ", quoteNext: nextNo };
    return out;
  }

  /* A backup is one JSON object: { app: "qs", schema, exportedAt, photos: true|false, stores: { jobs: [...], ... } }.
     Photos travel as { id, type, w, h, b64 }. Returns { ok, error, counts }. Nothing here trusts the file:
     wrong shapes are refused, unknown stores are ignored, and the screens only ever show text as text. */
  function checkBackup(o) {
    const bad = (m) => ({ ok: false, error: m, counts: {} });
    if (!o || typeof o !== "object" || Array.isArray(o)) return bad("That file is not a QS backup.");
    if (o.app !== "qs") return bad("That file is not a QS backup.");
    if (!Number.isInteger(o.schema) || o.schema < 1) return bad("The backup does not say which version wrote it.");
    if (o.schema > SCHEMA) return bad("The backup comes from a newer version of QS. Update this app first.");
    if (!o.stores || typeof o.stores !== "object" || Array.isArray(o.stores)) return bad("The backup holds no records.");
    const counts = {};
    for (const name of Object.keys(STORES)) {
      const rows = o.stores[name];
      if (rows == null) { counts[name] = 0; continue; }
      if (!Array.isArray(rows)) return bad("The backup is damaged: " + name + " is not a list.");
      const key = STORES[name], seen = new Set();
      for (const r of rows) {
        if (!r || typeof r !== "object" || Array.isArray(r)) return bad("The backup is damaged: a record in " + name + " is not a record.");
        if (typeof r[key] !== "string" || !r[key]) return bad("The backup is damaged: a record in " + name + " has no " + key + ".");
        if (seen.has(r[key])) return bad("The backup is damaged: " + name + " holds the same record twice.");
        seen.add(r[key]);
        if (name === "photos" && typeof r.b64 !== "string") return bad("The backup is damaged: a photo has no picture data.");
      }
      counts[name] = rows.length;
    }
    return { ok: true, error: "", counts: counts };
  }

  const api = { SCHEMA, STORES, importLegacy, checkBackup };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.QSRecords = api;
})(typeof window !== "undefined" ? window : globalThis);
