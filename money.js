/* QS - money, claims, slips, hire and ageing maths. Pure functions, no DOM and no storage:
   runs in the browser (window.QSMoney) and in Node for the unit tests. */
(function (root) {
  "use strict";

  const NB = "\u00a0";
  const DAY = 86400000;
  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  // ---------------------------------------------------------------- numbers
  // Half-up to cents, taken on the decimal value and not on the binary one: 1.005 -> 1.01, 2.675 -> 2.68.
  // Halves go away from zero, so -1.005 -> -1.01.
  function r2(x) {
    x = +x;
    if (!isFinite(x)) return 0;
    const s = Math.abs(x).toFixed(6);            // binary noise past the 6th decimal is gone here
    const dot = s.indexOf(".");
    let cents = parseInt(s.slice(0, dot), 10) * 100 + parseInt(s.slice(dot + 1, dot + 3), 10);
    if (s.charCodeAt(dot + 3) >= 53) cents += 1; // third decimal is 5 or more
    const v = cents / 100;
    return x < 0 && v !== 0 ? -v : v;
  }
  const r3 = (x) => Math.round((+x || 0) * 1000) / 1000;

  // What a person typed -> a number. "1 234,50", "R1 234.50" and "1,234.50" all read as 1234.5. Never negative, never NaN.
  function num(s) {
    if (typeof s === "number") return isFinite(s) && s > 0 ? s : 0;
    let t = String(s == null ? "" : s).replace(/[\s\u00a0R]/gi, "");
    const commas = (t.match(/,/g) || []).length;
    if (commas && (t.indexOf(".") >= 0 || commas > 1)) t = t.replace(/,/g, "");
    else t = t.replace(",", ".");
    const v = parseFloat(t);
    return isFinite(v) && v > 0 ? v : 0;
  }

  const grp = (i) => i.replace(/\B(?=(\d{3})+(?!\d))/g, NB);
  // South African money: R1 234 567.89 (the spaces do not break across lines).
  function fmtR(n) {
    if (n == null || n === "" || !isFinite(n)) return "R" + NB + "?";
    const v = r2(n), p = Math.abs(v).toFixed(2).split(".");
    return (v < 0 ? "-" : "") + "R" + grp(p[0]) + "." + p[1];
  }
  function fmtQ(n) {
    const p = String(+(+n || 0).toFixed(3)).split(".");
    return grp(p[0]) + (p[1] ? "." + p[1] : "");
  }
  function pct(p, dp) { return (+p || 0).toFixed(dp == null ? 1 : dp) + NB + "%"; }
  const PR = new Intl.PluralRules("en");
  function pl(n, one, many) { return fmtQ(n) + " " + (PR.select(+n) === "one" ? one : (many || one + "s")); }

  // ---------------------------------------------------------------- dates
  const pad2 = (n) => String(n).padStart(2, "0");
  const okDate = (d) => d instanceof Date && !isNaN(d);
  // "YYYY-MM-DD" is a calendar day in local time; anything else is a full timestamp.
  function parseDate(s) {
    if (s instanceof Date) return s;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s == null ? "" : s));
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(s == null ? NaN : s);
  }
  function isoDate(d) { d = parseDate(d); return okDate(d) ? d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) : ""; }
  function atMidnight(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function addDays(d, n) { d = parseDate(d); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function dayDiff(a, b) { return Math.round((atMidnight(parseDate(a)) - atMidnight(parseDate(b))) / DAY); }
  function mondayOf(d) { d = parseDate(d); return addDays(d, -((d.getDay() + 6) % 7)); }
  function isoWeek(d) {
    d = parseDate(d);
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7) + 3);
    const f = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
    return 1 + Math.round(((t - f) / DAY - 3 + ((f.getUTCDay() + 6) % 7)) / 7);
  }
  function fmtDay(d) { d = parseDate(d); return okDate(d) ? WD[d.getDay()] + " " + d.getDate() + " " + MO[d.getMonth()] : "?"; }
  function fmtDate(d) { d = parseDate(d); return okDate(d) ? d.getDate() + " " + MO[d.getMonth()] + " " + d.getFullYear() : "?"; }
  function fmtTime(d) { d = parseDate(d); return okDate(d) ? pad2(d.getHours()) + ":" + pad2(d.getMinutes()) : "?"; }

  // ---------------------------------------------------------------- VAT
  function vatOf(net, rate) { return r2((+net || 0) * (+rate || 0)); }
  function withVat(net, rate) { const n = r2(net), v = vatOf(n, rate); return { net: n, vat: v, total: r2(n + v) }; }

  // ---------------------------------------------------------------- quote
  const hasCost = (l) => l.cost !== null && l.cost !== undefined && l.cost !== "" && isFinite(+l.cost);
  // One line. Margin is on the selling rate: (rate - cost) / rate.
  // st: "confirm" (rate not confirmed, not judged), "nocost" (no cost entered, not judged), "loss", "thin", "ok".
  function quoteLine(l, target) {
    const qty = +l.qty || 0, rate = +l.rate || 0, costed = hasCost(l), cost = costed ? +l.cost : 0;
    const amt = r2(qty * rate), costAmt = r2(qty * cost);
    let st, margin = null;
    if (l.confirm) st = "confirm";
    else if (!costed) st = "nocost";
    else {
      margin = rate > 0 ? (rate - cost) / rate : 0;
      st = rate < cost ? "loss" : (margin < (+target || 0) - 1e-9 ? "thin" : "ok");
    }
    return { amt: amt, cost: costAmt, profit: costed ? r2(amt - costAmt) : null, margin: margin, st: st, costed: costed };
  }
  // Whole quote. opts: { target: 0.10, vatRate: 0.15 }. blockers lists why it cannot be issued.
  function quoteTotals(q, opts) {
    const target = +opts.target || 0;
    const t = { sub: 0, sell: 0, cost: 0, nLines: 0, nConfirm: 0, amtConfirm: 0, nLoss: 0, nThin: 0, nNoCost: 0, amtNoCost: 0, sections: [], blockers: [] };
    for (const s of (q && q.sections) || []) {
      let st = 0;
      for (const l of s.lines || []) {
        const x = quoteLine(l, target);
        t.nLines++;
        st = r2(st + x.amt);
        if (x.st === "confirm") { t.nConfirm++; t.amtConfirm = r2(t.amtConfirm + x.amt); }
        else if (x.st === "nocost") { t.nNoCost++; t.amtNoCost = r2(t.amtNoCost + x.amt); }
        else {
          t.sell = r2(t.sell + x.amt); t.cost = r2(t.cost + x.cost);
          if (x.st === "loss") t.nLoss++;
          if (x.st === "thin") t.nThin++;
        }
      }
      t.sections.push(st);
      t.sub = r2(t.sub + st);
    }
    t.vat = vatOf(t.sub, opts.vatRate);
    t.total = r2(t.sub + t.vat);
    t.profit = r2(t.sell - t.cost);
    t.margin = t.sell > 0 ? t.profit / t.sell : 0;
    if (t.nConfirm) t.blockers.push(pl(t.nConfirm, "rate") + " to confirm");
    if (t.nLoss) t.blockers.push(pl(t.nLoss, "loss line"));
    if (!t.blockers.length && t.sub <= 0) t.blockers.push("nothing is priced yet");
    return t;
  }

  // ---------------------------------------------------------------- claim (cumulative)
  // One contract line: previous and to-date are percentages of the line's contract amount.
  function claimLine(amount, prevPct, todatePct) {
    const prev = r2(amount * prevPct / 100), td = r2(amount * todatePct / 100);
    return { prev: prev, todate: td, thisAmt: r2(td - prev), thisPct: r2(todatePct - prevPct) };
  }
  // c: { lines: [{ amount, prev, todate }], retentionPct, deposit, prevRetention, prevRecovered, vatRate }
  // This claim = work to date less previous claims. Retention and deposit recovery are worked on the
  // cumulative figure, less what the earlier claims already held and recovered, so cents never drift.
  // Deposit recovery runs in step with the work claimed: deposit x (work to date / contract).
  function claimTotals(c) {
    const t = { contract: 0, prev: 0, todate: 0 };
    for (const l of c.lines || []) {
      const amount = +l.amount || 0, x = claimLine(amount, +l.prev || 0, +l.todate || 0);
      t.contract = r2(t.contract + amount); t.prev = r2(t.prev + x.prev); t.todate = r2(t.todate + x.todate);
    }
    t.gross = r2(t.todate - t.prev);
    t.retentionPct = +c.retentionPct || 0;
    t.retToDate = r2(t.todate * t.retentionPct / 100);
    t.retPrev = r2(c.prevRetention);
    t.retention = r2(t.retToDate - t.retPrev);
    t.deposit = Math.max(0, r2(c.deposit));
    t.depPct = t.contract > 0 ? t.deposit / t.contract : 0;
    t.recToDate = Math.min(t.deposit, r2(t.todate * t.depPct));
    t.recPrev = r2(c.prevRecovered);
    t.recThis = Math.max(0, r2(t.recToDate - t.recPrev));
    t.recLeft = Math.max(0, r2(t.deposit - t.recPrev - t.recThis));
    t.net = r2(t.gross - t.retention - t.recThis);
    t.vatRate = +c.vatRate || 0;
    t.vat = vatOf(t.net, t.vatRate);
    t.due = r2(t.net + t.vat);
    return t;
  }

  // The figures of one claim on a contract. `claims` are all the claims on that contract; only the issued
  // ones numbered below this one count as "previous". An issued claim answers from the snapshot taken when
  // it was issued, so a later change to the contract never rewrites a claim that has gone out.
  function claimView(contract, claims, claim, vatRate) {
    if (claim.status === "issued" && claim.snap) return claim.snap;
    const before = claims.filter((c) => c.status === "issued" && c.no < claim.no).sort((a, b) => a.no - b.no);
    const last = before[before.length - 1];
    const lines = (contract.lines || []).map((l) => {
      const prev = last && last.pct ? +last.pct[l.id] || 0 : 0;
      const want = claim.pct && claim.pct[l.id] != null ? +claim.pct[l.id] || 0 : prev;
      return { id: l.id, desc: l.desc, amount: +l.amount || 0, prev: prev, todate: Math.min(100, Math.max(prev, want)) };
    });
    const sum = (f) => before.reduce((a, c) => r2(a + (c.snap ? +c.snap.totals[f] || 0 : 0)), 0);
    const totals = claimTotals({ lines: lines, retentionPct: contract.retentionPct, deposit: contract.deposit,
      prevRetention: sum("retention"), prevRecovered: sum("recThis"), vatRate: vatRate });
    const history = before.map((c) => ({ no: c.no, work: c.snap ? c.snap.totals.gross : 0, rec: c.snap ? c.snap.totals.recThis : 0 }));
    return { lines: lines, totals: totals, history: history };
  }

  // ---------------------------------------------------------------- slips
  // Slips are never edited. An entry with `corrects` replaces the entry it points at;
  // an entry marked `void` says the load did not happen. Only live entries are counted.
  function liveSlips(slips) {
    const replaced = new Set();
    for (const s of slips) if (s.corrects) replaced.add(s.corrects);
    return slips.filter((s) => !replaced.has(s.id) && !s.void);
  }
  function slipState(s, slips) {
    for (const o of slips) if (o.corrects === s.id) return "corrected";
    return s.void ? "void" : "live";
  }
  function inWeek(s, monday) {
    const t = parseDate(s.at).getTime();
    return t >= monday.getTime() && t < addDays(monday, 7).getTime();
  }
  // Totals for the week that starts on `monday`, one row per job and supplier.
  function weekTotals(slips, monday) {
    const rows = new Map();
    for (const s of liveSlips(slips)) {
      if (!inWeek(s, monday)) continue;
      const key = s.jobId + "|" + (s.supplier || "");
      let r = rows.get(key);
      if (!r) { r = { key: key, jobId: s.jobId, supplier: s.supplier || "", loads: 0, m3: 0, noPhoto: 0, noSlipNo: 0 }; rows.set(key, r); }
      r.loads++;
      r.m3 = r3(r.m3 + (+s.m3 || 0));
      if (!s.photoId) r.noPhoto++;
      if (!s.slipNo) r.noSlipNo++;
    }
    return Array.from(rows.values());
  }
  function sumBy(rows, field) {
    const m = new Map();
    for (const r of rows) {
      let o = m.get(r[field]);
      if (!o) { o = { key: r[field], loads: 0, m3: 0 }; m.set(r[field], o); }
      o.loads += r.loads; o.m3 = r3(o.m3 + r.m3);
    }
    return Array.from(m.values());
  }
  // Loads on the supplier's invoice against loads with a slip. rate may be null (not agreed yet).
  function compareInvoice(loads, invoiced, rate) {
    const known = rate != null && rate !== "" && isFinite(+rate) && +rate > 0;
    const diff = invoiced == null || invoiced === "" ? null : (+invoiced || 0) - loads;
    return {
      diff: diff,
      value: known ? r2(loads * rate) : null,
      hold: known && diff > 0 ? r2(diff * rate) : (diff > 0 ? null : 0),
      more: known && diff < 0 ? r2(-diff * rate) : null,
    };
  }

  // ---------------------------------------------------------------- hire
  // Days are counted inclusive: on hire Monday, off hire Wednesday = 3 days.
  function hireRow(h, today) {
    const on = parseDate(h.on), end = h.off ? parseDate(h.off) : today;
    const days = okDate(on) && okDate(end) ? Math.max(1, dayDiff(end, on) + 1) : 0;
    const planned = Math.max(0, Math.round(+h.planned || 0));
    return { days: days, cost: r2(days * (+h.rate || 0)), over: planned ? Math.max(0, days - planned) : 0, planned: planned };
  }

  // ---------------------------------------------------------------- invoices, payments, ageing
  function invoiceRows(invoices, payments, today) {
    const paidBy = new Map();
    for (const p of payments) paidBy.set(p.invoiceId, r2((paidBy.get(p.invoiceId) || 0) + (+p.amount || 0)));
    return invoices.map((i) => {
      const amount = r2(i.amount), paid = paidBy.get(i.id) || 0, bal = r2(amount - paid);
      const dueIn = dayDiff(i.dueDate, today);
      return { inv: i, id: i.id, amount: amount, paid: paid, bal: bal, dueIn: dueIn, overdue: bal > 0 && dueIn < 0 ? -dueIn : 0 };
    });
  }
  // 0 not yet due, 1 = 1 to 30 days overdue, 2 = 31 to 60, 3 = 61 to 90, 4 = over 90.
  function ageBucket(overdue) { return overdue <= 0 ? 0 : overdue <= 30 ? 1 : overdue <= 60 ? 2 : overdue <= 90 ? 3 : 4; }
  function aged(rows) {
    const a = [0, 0, 0, 0, 0];
    for (const r of rows) if (r.bal > 0) { const k = ageBucket(r.overdue); a[k] = r2(a[k] + r.bal); }
    return a;
  }
  function moneyTotals(rows, payments, today) {
    const t = { invoiced: 0, paid: 0, out: 0, overdue: 0, recent: 0, aged: aged(rows) };
    for (const r of rows) {
      t.invoiced = r2(t.invoiced + r.amount); t.paid = r2(t.paid + r.paid); t.out = r2(t.out + r.bal);
      if (r.overdue > 0) t.overdue = r2(t.overdue + r.bal);
    }
    for (const p of payments) { const d = dayDiff(today, p.date); if (d >= 0 && d <= 30) t.recent = r2(t.recent + (+p.amount || 0)); }
    return t;
  }
  // Running account for one client: its invoices and the payments against them, oldest first.
  function statement(invoices, payments) {
    const ids = new Set(invoices.map((i) => i.id)), e = [];
    for (const i of invoices) e.push({ date: i.date, doc: i.no, note: i.what || "", amt: r2(i.amount), k: 0 });
    for (const p of payments) if (ids.has(p.invoiceId)) e.push({ date: p.date, doc: "Payment", note: p.ref || "", amt: -r2(p.amount), k: 1 });
    e.sort((a, b) => (parseDate(a.date) - parseDate(b.date)) || (a.k - b.k));
    let bal = 0;
    for (const x of e) { bal = r2(bal + x.amt); x.bal = bal; }
    return { rows: e, close: bal };
  }

  // ---------------------------------------------------------------- CSV
  // Numbers go out plain (1234567.89): no R, no spaces. Text that could run as a formula in a spreadsheet is defused.
  // style "comma" is for Excel set to a decimal comma: ";" between cells and "," in numbers.
  function csv(rows, style) {
    const comma = style === "comma", sep = comma ? ";" : ",";
    const cell = (v) => {
      if (typeof v === "number") return isFinite(v) ? (comma ? String(v).replace(".", ",") : String(v)) : "";
      let s = String(v == null ? "" : v);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return /[",;\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return rows.map((r) => r.map(cell).join(sep)).join("\r\n") + "\r\n";
  }

  // ---------------------------------------------------------------- GPS
  function distanceM(a, b) {
    if (!a || !b || !isFinite(a.lat) || !isFinite(a.lon) || !isFinite(b.lat) || !isFinite(b.lon)) return null;
    const R = 6371000, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(x))));
  }

  const api = {
    NB, DAY, WD, MO, r2, r3, num, fmtR, fmtQ, pct, pl, pad2,
    parseDate, isoDate, addDays, dayDiff, mondayOf, isoWeek, fmtDay, fmtDate, fmtTime, okDate,
    vatOf, withVat, quoteLine, quoteTotals, claimLine, claimTotals, claimView,
    liveSlips, slipState, inWeek, weekTotals, sumBy, compareInvoice, hireRow,
    invoiceRows, ageBucket, aged, moneyTotals, statement, csv, distanceM,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.QSMoney = api;
})(typeof window !== "undefined" ? window : globalThis);
