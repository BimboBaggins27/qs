// node test_calc.js  - exits 1 on any failure
const C = require("./calc.js");
const RATES = require("./rates.js");
let fails = 0;
const eq = (name, got, want) => { if (Math.abs(got - want) > 0.005) { console.log("FAIL", name, "got", got, "want", want); fails++; } else console.log("ok  ", name, got); };

// 4.0 x 3.0 x 2.7 room, 1 door 0.9x2.1, 1 window 1.2x1.2
const room = { name: "Office 1", L: 4, W: 3, H: 2.7, doors: 1, windows: 1, finishes: { walls: "p-wall-ls", ceiling: "p-ceil", floor: "f-vinyl", skirting: "p-skirt", doors: "p-door", frames: "p-frame" } };
const q = C.roomQuantities(room);
eq("perimeter", q.perimeter, 14);
eq("wall gross", q.wallGross, 37.8);
eq("openings", q.openings, 1.89 + 1.44);
eq("walls net", q.walls, 37.8 - 3.33);
eq("ceiling", q.ceiling, 12);
eq("skirting", q.skirting, 14 - 0.9);
eq("doors", q.doors, 1);

const job = { rooms: [room], extras: [{ desc: "Site clean", unit: "item", qty: 1, rate: 850 }], pgPct: 5 };
const t = C.quoteTotals(job, RATES);
const want = 34.47 * 62 + 12 * 46 + 12 * 420 + 13.1 * 38 + 1 * 420 + 1 * 185 + 850;
eq("subtotal", t.subtotal, want);
eq("P&G 5%", t.pg, Math.round(want * 0.05 * 100) / 100);
eq("VAT", t.vat, Math.round(t.excl * 0.15 * 100) / 100);
eq("incl", t.incl, Math.round((t.excl + t.vat) * 100) / 100);
eq("line count", t.lines.length, 7);

// empty and bad input never throw and never go negative
const z = C.roomQuantities({ L: 1, W: 1, H: 1, doors: 5, windows: 5 });
eq("walls never negative", z.walls, 0);
eq("skirting never negative", z.skirting, 0);
eq("empty job", C.quoteTotals({ rooms: [] }, RATES).incl, 0);
if (C.money(1234567.5) !== "R 1 234 567.50") { console.log("FAIL money", C.money(1234567.5)); fails++; } else console.log("ok   money", C.money(1234567.5));

// every rate id unique, every slot known
const ids = new Set(); const slots = new Set(C.SLOTS.map((s) => s[0]));
for (const r of RATES) { if (ids.has(r.id)) { console.log("FAIL dup id", r.id); fails++; } ids.add(r.id); for (const s of r.slots) if (!slots.has(s)) { console.log("FAIL slot", r.id, s); fails++; } }
console.log(fails ? `FAILED ${fails}` : "ALL PASS");
process.exit(fails ? 1 : 0);
