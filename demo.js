/* QS - demo data. Every name and figure here is invented. Dates are worked from today, so the demo never goes stale.
   Pure: runs in the browser (window.QSDemo) and in Node, where the unit tests check its figures by hand. */
(function (root) {
  "use strict";
  const M = typeof module !== "undefined" && module.exports ? require("./money.js") : root.QSMoney;

  function build(now) {
    const D0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const MON0 = M.mondayOf(D0);
    const iso = (n) => M.isoDate(M.addDays(D0, n));
    const stamp = now.toISOString();
    const VAT = 0.15;

    const clients = [
      { id: "demo-c1", name: "Kestrel Property Fund" }, { id: "demo-c2", name: "Marula Retail Group" },
      { id: "demo-c3", name: "Lumen Workspace" }, { id: "demo-c4", name: "Fernwood Body Corporate" },
      { id: "demo-c5", name: "Ridgeview Health" },
    ].map((c) => Object.assign({ contact: "", createdAt: stamp }, c));

    const contract = { retentionPct: 10, deposit: 68400, lines: [
      { id: "k1", desc: "Site establishment and protection", amount: 18000 },
      { id: "k2", desc: "Strip out ceilings and services, bays 1 to 3", amount: 96000 },
      { id: "k3", desc: "Demolish internal brick walls", amount: 64500 },
      { id: "k4", desc: "Break up and remove screed, 1 240 m\u00b2", amount: 86800 },
      { id: "k5", desc: "Rubble removal to licensed tip", amount: 54000 },
      { id: "k6", desc: "Make good and final clean", amount: 22700 },
    ] };
    const SITE = { "demo-j1": { lat: -26, lon: 28 }, "demo-j3": { lat: -26.2, lon: 28.2 } };
    const jobs = [
      { id: "demo-j1", name: "Harbour Road warehouse", scope: "Strip-out and rubble removal", clientId: "demo-c1", stage: "On site", contract: contract, sitePos: SITE["demo-j1"] },
      { id: "demo-j3", name: "Unit 7 Baobab Park", scope: "Retail white box", clientId: "demo-c2", stage: "On site", sitePos: SITE["demo-j3"] },
      { id: "demo-j2", name: "14 Protea Lane offices", scope: "Office fit-out", clientId: "demo-c3", stage: "Quoting" },
      { id: "demo-j5", name: "Fernwood Court", scope: "Roof waterproofing", clientId: "demo-c4", stage: "Quoting" },
      { id: "demo-j4", name: "Ridgeview Clinic", scope: "Internal repaint", clientId: "demo-c5", stage: "Close-out" },
    ].map((j) => Object.assign({ createdAt: stamp }, j));

    const L = (id, desc, unit, qty, cost, rate, src, confirm) => ({ id: id, desc: desc, unit: unit, qty: qty, cost: cost, rate: rate, src: src, confirm: !!confirm });
    const quotes = [
      { id: "demo-q1042", jobId: "demo-j2", no: "Q-1042", rev: 0, status: "draft", date: iso(-2), notes: "", createdAt: stamp, sections: [
        { id: "qa", name: "Demolition and strip-out", lines: [
          L("a1", "Strip out carpet tiles and dispose", "m\u00b2", 186, 38, 46, "Dwg A-101"),
          L("a2", "Remove drywall partitions, 2.7 m high", "m\u00b2", 74, 64, 78, "Dwg A-101"),
          L("a3", "Rubble removal, 6 m\u00b3 loads", "load", 4, 1850, 1750, "ASSUMED") ] },
        { id: "qb", name: "Partitions and ceilings", lines: [
          L("b1", "Drywall partition, 102 mm, skimmed both sides", "m\u00b2", 128, 412, 495, "Dwg A-201"),
          L("b2", "Suspended ceiling, 600 x 600 grid, mineral tile", "m\u00b2", 186, 268, 285, "Dwg A-301"),
          L("b3", "Bulkhead, 300 x 300, skimmed", "m", 42, 455, 520, "Dwg A-301", true) ] },
        { id: "qc", name: "Paint", lines: [
          L("c1", "Walls: one coat primer, two coats acrylic", "m\u00b2", 412, 58, 72, "Dwg A-201"),
          L("c2", "Doors and frames: enamel", "no", 9, 640, 780, "Dwg A-101") ] },
        { id: "qd", name: "Electrical", lines: [
          L("d1", "Relocate light fittings to suit new ceiling", "no", 36, 300, 310, "ASSUMED", true) ] },
        { id: "qe", name: "Preliminaries", lines: [
          L("e1", "Site supervision", "week", 4, 3600, 4400, "Programme"),
          L("e2", "Access, protection and daily cleaning", "item", 1, 6200, 7500, "Allowance") ] },
      ] },
      { id: "demo-q1039", jobId: "demo-j5", no: "Q-1039", rev: 0, status: "issued", date: iso(-6), issuedAt: M.addDays(D0, -6).toISOString(), notes: "", createdAt: stamp, sections: [
        { id: "ra", name: "Roof waterproofing", lines: [
          L("r1", "Torch-on waterproofing membrane, 4 mm", "m\u00b2", 480, 228, 265, "Dwg R-100"),
          L("r2", "Flashings and counter-flashings", "m", 96, 150, 185, "Dwg R-100"),
          L("r3", "Scaffold and access", "item", 1, 13200, 15840, "Allowance") ] },
      ] },
    ];

    const claim = (no, day, pct) => ({ id: "demo-k" + no, jobId: "demo-j1", no: no, date: iso(day), status: "draft", pct: pct, createdAt: stamp });
    const claims = [];
    const issue = (c, invoiceId) => { c.snap = M.claimView(contract, claims, c, VAT); c.status = "issued"; c.issuedAt = M.parseDate(c.date).toISOString(); c.invoiceId = invoiceId; claims.push(c); };
    issue(claim(1, -47, { k1: 90, k2: 25, k3: 20, k4: 0, k5: 15, k6: 0 }), "demo-i0305");
    issue(claim(2, -21, { k1: 100, k2: 75, k3: 40, k4: 10, k5: 35, k6: 0 }), "demo-i0312");
    claims.push(claim(3, 0, { k1: 100, k2: 100, k3: 80, k4: 45, k5: 70, k6: 0 }));

    const TIP = { "demo-j1": "Red Ridge Tippers", "demo-j3": "North Tip Hire" };
    const A = "Sipho M.", B = "Thabo K.", C = "Johan B.", TA = "JX 41 KZ GP", TB = "KD 07 RM GP", TC = "HB 93 TL GP";
    let n = 0;
    const slip = (job, day, time, driver, truck, m3, slipNo, metres, photo) => {
      const at = new Date(MON0.getFullYear(), MON0.getMonth(), MON0.getDate() + day, +time.slice(0, 2), +time.slice(3));
      const site = SITE[job];
      return { id: "demo-s" + M.pad2(++n), jobId: job, at: at.toISOString(), supplier: TIP[job], driver: driver, truck: truck, m3: m3,
        slipNo: slipNo, noSlip: !slipNo, note: "", gps: { lat: site.lat + metres / 111194.93, lon: site.lon, acc: 8 },
        photoKind: photo === undefined ? (slipNo ? "slip" : "truck") : photo, photoId: null, corrects: null, createdAt: at.toISOString() };
    };
    const J1 = "demo-j1", J3 = "demo-j3";
    const slips = [
      slip(J1, -7, "07:42", A, TA, 6, "4471", 38), slip(J1, -7, "10:15", B, TB, 6, "4472", 44), slip(J1, -7, "13:38", A, TA, 6, "4473", 31),
      slip(J1, -6, "08:05", A, TA, 6, "4476", 52), slip(J1, -6, "11:20", B, TB, 6, "4477", 40),
      slip(J1, -5, "07:55", A, TA, 6, "4481", 36), slip(J1, -5, "12:10", B, TB, 6, "4482", 47), slip(J1, -5, "15:02", A, TA, 6, "4483", 3400),
      slip(J1, -4, "09:30", B, TB, 6, "", 58),
      slip(J1, -3, "08:12", A, TA, 6, "4490", 33), slip(J1, -3, "13:47", B, TB, 6, "4491", 41, null),
      slip(J3, -6, "09:10", C, TC, 10, "0812", 27), slip(J3, -5, "10:40", C, TC, 10, "0815", 35),
      slip(J3, -4, "14:20", C, TC, 10, "0819", 29), slip(J3, -3, "11:05", C, TC, 10, "0822", 44),
      slip(J1, 0, "07:50", A, TA, 6, "4496", 39), slip(J1, 0, "11:32", B, TB, 6, "4497", 45), slip(J1, 0, "14:41", A, TA, 6, "4498", 36),
      slip(J3, 0, "10:05", C, TC, 10, "0827", 31),
    ].filter((s) => new Date(s.at) <= now);

    const lastMon = M.isoDate(M.addDays(MON0, -7));
    const supinv = [
      { id: J1 + "|" + TIP[J1] + "|" + lastMon, jobId: J1, supplier: TIP[J1], week: lastMon, loads: 14 },
      { id: J3 + "|" + TIP[J3] + "|" + lastMon, jobId: J3, supplier: TIP[J3], week: lastMon, loads: 4 },
    ];
    const tipRates = {}; tipRates[J1 + "|" + TIP[J1]] = 1850; tipRates[J3 + "|" + TIP[J3]] = 2600;

    const mon = (n2) => M.isoDate(M.addDays(MON0, n2));
    const hire = [
      { id: "demo-h1", item: "Skip bin, 6 m\u00b3", jobId: J1, supplier: TIP[J1], on: mon(-7), off: null, rate: 180, planned: 5 },
      { id: "demo-h2", item: "Scaffold tower, 5 m", jobId: J3, supplier: TIP[J3], on: mon(-5), off: null, rate: 240, planned: 14 },
      { id: "demo-h3", item: "Electric breaker, 30 kg", jobId: J1, supplier: TIP[J1], on: mon(-6), off: mon(-3), rate: 310, planned: 4 },
    ].map((h) => Object.assign({ createdAt: stamp }, h));

    const inv = (no, job, client, what, issued, due, net, source) => {
      const v = M.withVat(net, VAT);
      return { id: "demo-i" + no, no: "INV-" + no, jobId: job, clientId: client, what: what, date: iso(issued), dueDate: iso(due),
        net: v.net, vat: v.vat, amount: v.total, source: source || { type: "other" }, createdAt: stamp };
    };
    const invoices = [
      inv("0298", J1, "demo-c1", "Deposit, 20 % of contract", -62, -55, 68400, { type: "deposit" }),
      inv("0301", "demo-j4", "demo-c5", "Progress invoice 1", -75, -45, 48000),
      inv("0305", J1, "demo-c1", "Claim 1", -47, -17, claims[0].snap.totals.net, { type: "claim", id: "demo-k1" }),
      inv("0309", "demo-j4", "demo-c5", "Final account", -44, -14, 42000),
      inv("0312", J1, "demo-c1", "Claim 2", -21, 9, claims[1].snap.totals.net, { type: "claim", id: "demo-k2" }),
      inv("0314", J3, "demo-c2", "Progress invoice 1", -6, 24, 120000),
    ];
    const pay = (id, at, ref, amount, invNo) => ({ id: "demo-p" + id, invoiceId: "demo-i" + invNo, date: iso(at), ref: ref, amount: amount, createdAt: stamp });
    const payments = [
      pay(1, -58, "KESTREL DEPOSIT", 78660, "0298"), pay(2, -50, "RIDGEVIEW 0301", 55200, "0301"),
      pay(3, -20, "KESTREL CLAIM 1", 49266, "0305"), pay(4, -5, "KESTREL PART PAY", 40000, "0312"),
    ];

    const settings = [
      { key: "company", value: { name: "Demo Contractor (Pty) Ltd", regNo: "", vatNo: "", address: "1 Example Street, Sampletown", phone: "", email: "", conditions: "Demo data: every name and figure is invented.", logo: "" } },
      { key: "prefs", value: { vatRate: 15, targetMargin: 10, termsDays: 30, csvStyle: "point" } },
      { key: "counters", value: { quotePrefix: "Q-", quoteNext: 1043, invPrefix: "INV-", invNext: 315 } },
      { key: "tipRates", value: tipRates },
    ];
    return { clients: clients, jobs: jobs, quotes: quotes, claims: claims, slips: slips, hire: hire, invoices: invoices, payments: payments, supinv: supinv, settings: settings };
  }

  const api = { build: build };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.QSDemo = api;
})(typeof window !== "undefined" ? window : globalThis);
