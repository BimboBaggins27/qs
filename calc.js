/* QS - quantities and pricing. Pure functions, no DOM: runs in the browser (window.QSCalc) and in Node for tests. */
(function (root) {
  "use strict";

  const VAT = 0.15;
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

  // Measured quantities for one room. All inputs in metres; counts are whole numbers.
  function roomQuantities(room) {
    const L = +room.L || 0, W = +room.W || 0, H = +room.H || 0;
    const doors = Math.max(0, Math.round(+room.doors || 0));
    const windows = Math.max(0, Math.round(+room.windows || 0));
    const dW = +room.doorW || 0.9, dH = +room.doorH || 2.1;
    const wW = +room.winW || 1.2, wH = +room.winH || 1.2;
    const perimeter = 2 * (L + W);
    const wallGross = perimeter * H;
    const openings = doors * dW * dH + windows * wW * wH;
    const wallNet = Math.max(0, wallGross - openings);
    const floor = L * W;
    const skirting = Math.max(0, perimeter - doors * dW);
    return {
      perimeter: r2(perimeter), wallGross: r2(wallGross), openings: r2(openings),
      walls: r2(wallNet), ceiling: r2(floor), floor: r2(floor), skirting: r2(skirting),
      cornice: r2(perimeter), doors: doors, frames: doors, windows: windows,
    };
  }

  // Which measured quantity feeds each finish slot.
  const SLOT_QTY = { walls: "walls", ceiling: "ceiling", floor: "floor", skirting: "skirting", cornice: "cornice", doors: "doors", frames: "frames" };
  const SLOTS = [
    ["walls", "Walls"], ["ceiling", "Ceiling"], ["floor", "Floor"], ["skirting", "Skirting"],
    ["cornice", "Cornice"], ["doors", "Doors"], ["frames", "Door frames"],
  ];

  // Priced lines for one room: one line per finish chosen for that room.
  function roomLines(room, ratesById) {
    const q = roomQuantities(room);
    const out = [];
    for (const [slot] of SLOTS) {
      const rid = room.finishes && room.finishes[slot];
      if (!rid) continue;
      const rate = ratesById[rid];
      if (!rate) continue;
      const qty = q[SLOT_QTY[slot]];
      if (!qty) continue;
      out.push({ room: room.name, slot: slot, rateId: rid, desc: rate.name, unit: rate.unit, qty: qty, rate: +rate.rate, amount: r2(qty * +rate.rate), trade: rate.trade });
    }
    return out;
  }

  // Whole quote: room lines + extra lines + P&G percentage + VAT.
  function quoteTotals(job, rates) {
    const byId = {};
    for (const r of rates) byId[r.id] = r;
    let lines = [];
    for (const room of job.rooms || []) lines = lines.concat(roomLines(room, byId));
    for (const x of job.extras || []) {
      const qty = +x.qty || 0, rate = +x.rate || 0;
      if (!x.desc || !(qty * rate)) continue;
      lines.push({ room: "Additional items", slot: "extra", desc: x.desc, unit: x.unit || "item", qty: qty, rate: rate, amount: r2(qty * rate), trade: "Other" });
    }
    const subtotal = r2(lines.reduce((s, l) => s + l.amount, 0));
    const pgPct = +job.pgPct || 0;
    const pg = r2(subtotal * pgPct / 100);
    const excl = r2(subtotal + pg);
    const vat = r2(excl * VAT);
    const incl = r2(excl + vat);
    return { lines: lines, subtotal: subtotal, pgPct: pgPct, pg: pg, excl: excl, vat: vat, incl: incl };
  }

  function groupBy(lines, key) {
    const g = new Map();
    for (const l of lines) {
      const k = l[key] || "Other";
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(l);
    }
    return [...g.entries()].map(([k, ls]) => ({ key: k, lines: ls, total: r2(ls.reduce((s, l) => s + l.amount, 0)) }));
  }

  function money(x) {
    const s = (Math.round((+x || 0) * 100) / 100).toFixed(2);
    const [i, d] = s.split(".");
    return "R " + i.replace(/\B(?=(\d{3})+(?!\d))/g, " ") + "." + d;
  }

  const api = { VAT, r2, roomQuantities, roomLines, quoteTotals, groupBy, money, SLOTS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.QSCalc = api;
})(typeof window !== "undefined" ? window : globalThis);
