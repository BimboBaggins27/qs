/* QS - Slips: log a load (photo, time, GPS), weekly totals against the supplier invoice, and plant on hire.
   A slip is never edited or deleted: a correction is a new entry that points at the old one. */
(function () {
  "use strict";
  const QS = window.QS, M = window.QSMoney, U = window.QSUI, h = U.h;
  const SIZES = [6, 10, 15];
  const m3 = (n) => M.fmtQ(n) + " m\u00b3";

  function gpsNode(s) {
    if (!s.gps) return "No GPS";
    const job = QS.job(s.jobId), d = job && job.sitePos ? M.distanceM(job.sitePos, s.gps) : null;
    if (d == null) return "GPS " + (+s.gps.lat).toFixed(5) + ", " + (+s.gps.lon).toFixed(5);
    return d > 500 ? h("span", { class: "flag" }, "GPS " + M.fmtQ(M.r2(d / 1000)) + " km from site") : "At site, " + d + " m";
  }
  function thumb(s) {
    const box = h("span", { class: "thumb" }, s.photoId ? "" : "No photo");
    if (s.photoId) QS.photoUrl(s.photoId).then((u) => { if (u) box.replaceChildren(h("img", { src: u, alt: "" })); else box.textContent = "No photo"; }).catch(() => { box.textContent = "No photo"; });
    return box;
  }

  // ---- log a load, or log a correction of one
  QS.slipSheet = function (opts) {
    opts = opts || {};
    const fix = opts.correct || null, live = M.liveSlips(QS.S.slips);
    const jobs = QS.S.jobs.filter((j) => j.stage !== "Done" || (fix && j.id === fix.jobId));
    if (!jobs.length) { U.toast("A load belongs to a job: add the job first"); QS.jobSheet(null, (j) => QS.slipSheet({ jobId: j.id })); return; }
    const newest = (jobId) => live.filter((s) => !jobId || s.jobId === jobId).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
    const last = newest(null), jobId0 = fix ? fix.jobId : (opts.jobId && jobs.some((j) => j.id === opts.jobId) ? opts.jobId : (last && jobs.some((j) => j.id === last.jobId) ? last.jobId : jobs[0].id));
    const seed = fix || newest(jobId0) || {}, opened = new Date();
    const draft = { pic: null, gps: fix ? fix.gps || null : null, photoId: fix ? fix.photoId || null : null, url: null };
    let alive = true;

    const gpsB = h("span", null, draft.gps ? "" : "No GPS yet"), gpsS = h("span", null, fix ? "Position of the first entry" : "Tap to add the position");
    const showGps = () => {
      if (!draft.gps) return;
      gpsB.replaceChildren(U.add(document.createDocumentFragment(), [gpsNode({ jobId: f.elements.job.value, gps: draft.gps })]));
      gpsS.textContent = fix ? "Position of the first entry" : "GPS fix, within " + draft.gps.acc + " m";
    };
    const locate = async () => {
      if (fix) return;
      gpsB.textContent = "Finding the position\u2026";
      const p = await QS.locate();
      if (!alive) return;
      if (p) { draft.gps = p; showGps(); } else { gpsB.textContent = "No GPS"; gpsS.textContent = "Not available: the load saves without it"; }
    };
    const photoBox = h("label", { class: "photo", id: "photo-box" });
    const fileIn = h("input", { type: "file", accept: "image/*", capture: "environment", hidden: true, "aria-label": "Photograph the slip", data: { in: "photo" }, on: { change: async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const pic = await QS.compress(file);
        if (!alive) return;
        if (draft.url) URL.revokeObjectURL(draft.url);
        draft.pic = pic; draft.url = URL.createObjectURL(pic.blob);
        paintPhoto(draft.url, pic.w + " \u00d7 " + pic.h + " px, " + Math.round(pic.blob.size / 1024) + " kB");
      } catch (err) { U.toast(err && err.message ? err.message : "That file is not a picture."); }
    } } });
    function paintPhoto(url, cap) {
      photoBox.replaceChildren(fileIn);
      U.add(photoBox, url ? [h("img", { src: url, alt: "Photo of the slip" })] : [U.icon("cam"), h("span", null, fix ? "Photograph the slip again" : "Photograph the slip")]);
      photoCap.textContent = cap || "";
    }
    const photoCap = h("p", { class: "hint cap" });
    const sizeIn = U.inp("m3", String(fix ? fix.m3 : (seed.m3 || SIZES[0])), { inputmode: "decimal", enterkeyhint: "next", "aria-label": "Load size in cubic metres", on: { input: () => paintSizes() } });
    const sizeSeg = h("div", { class: "seg", id: "m3seg" }, SIZES.map((v) => h("button", { type: "button", data: { v: v }, "aria-pressed": "false", on: { click: () => { sizeIn.value = String(v); paintSizes(); } } }, v + " m\u00b3")));
    function paintSizes() { for (const b of sizeSeg.children) b.setAttribute("aria-pressed", String(M.num(sizeIn.value) === +b.dataset.v)); }
    const drivers = Array.from(new Set(QS.S.slips.map((s) => s.driver).filter(Boolean))), trucks = Array.from(new Set(QS.S.slips.map((s) => s.truck).filter(Boolean)));

    const f = U.form(fix ? "Correct a load" : "Log a load", [
      fix ? h("p", { class: "hint" }, "The first entry stays on file. This new entry replaces it in the totals and points back at it.") : null,
      h("div", { class: "stamp" },
        h("div", null, h("b", null, U.icon("lock", 18), h("span", { class: "n" }, M.fmtTime(fix ? fix.at : opened) + " \u00b7 " + M.fmtDay(fix ? fix.at : opened))), h("span", null, fix ? "Time of the load, as first logged" : "Time set by the phone, cannot be typed")),
        h("button", { type: "button", class: "stamp-b", id: "gps-box", on: { click: locate } }, h("b", null, U.icon("pin", 18), gpsB), gpsS)),
      photoBox, photoCap,
      U.fld("Site", U.sel("job", jobs.map((j) => ({ v: j.id, l: j.name })), jobId0, { on: { change: showGps } })),
      U.fld("Supplier", U.inp("supplier", seed.supplier || "", { list: "dl-sup", autocapitalize: "words", enterkeyhint: "next", placeholder: "Who carts the load" })),
      U.fld("Driver", U.inp("driver", seed.driver || "", { list: "dl-d", autocapitalize: "words", enterkeyhint: "next" })),
      U.fld("Truck registration (optional)", U.inp("truck", seed.truck || "", { list: "dl-t", autocapitalize: "characters", enterkeyhint: "next" })),
      h("div", { class: "f" }, h("span", null, "Load size, m\u00b3"), sizeSeg, h("div", { class: "gap" }), sizeIn),
      U.fld("Slip number", U.inp("slipNo", fix ? fix.slipNo || "" : "", { inputmode: "numeric", enterkeyhint: "next", placeholder: "From the driver's book" })),
      U.check("noslip", "The driver gave no slip", fix ? !!fix.noSlip : false),
      U.fld(fix ? "What is corrected, and why" : "Note (optional)", U.inp("note", "", { enterkeyhint: "done", autocapitalize: "sentences" })),
      fix ? U.check("void", "This load did not happen (logged in error)", false) : null,
      h("datalist", { id: "dl-sup" }, QS.suppliers().map((x) => h("option", { value: x }))),
      h("datalist", { id: "dl-d" }, drivers.map((x) => h("option", { value: x }))),
      h("datalist", { id: "dl-t" }, trucks.map((x) => h("option", { value: x }))),
      U.formB(fix ? "Save correction" : "Save load"),
    ], async (v) => {
      const size = M.num(v.m3);
      if (!v.supplier) { U.toast("Name the supplier"); return false; }
      if (!v.driver) { U.toast("Add the driver"); return false; }
      if (!v.void && !(size > 0)) { U.toast("Enter the load size"); return false; }
      if (!v.void && !v.slipNo && !v.noslip) { U.toast("Enter the slip number, or tick that there was none"); return false; }
      if (fix && !v.note) { U.toast("Say what is corrected and why"); return false; }
      const saved = new Date();
      let photoId = draft.photoId;
      try { if (draft.pic) photoId = await QS.addPhoto(draft.pic); } catch (e) { QS.fail(e); return false; }
      const s = { id: QS.uid("s"), jobId: v.job, at: fix ? fix.at : saved.toISOString(), supplier: v.supplier, driver: v.driver, truck: v.truck.toUpperCase(), m3: size,
        slipNo: v.noslip ? "" : v.slipNo, noSlip: !!v.noslip, note: v.note, gps: draft.gps, photoId: photoId, corrects: fix ? fix.id : null, void: fix ? !!v.void : false, createdAt: saved.toISOString() };
      await QS.addSlip(s);
      if (!fix) { QS.ui.week = 0; QS.ui.slipTab = "loads"; }
      if (location.hash !== "#slips") history.replaceState(null, "", "#slips");
      QS.route();
      U.toast(fix ? (s.void ? "Load cancelled: the first entry stays on file" : "Correction saved: the first entry stays on file") : "Logged " + m3(s.m3) + " at " + M.fmtTime(s.at) + " \u00b7 " + QS.jobName(s.jobId));
    });
    paintPhoto(null, "");
    if (fix && fix.photoId) QS.photoUrl(fix.photoId).then((u) => { if (alive && u && !draft.pic) paintPhoto(u, "Photo of the first entry: take a new one to replace it"); });
    paintSizes();
    U.openSheet(f, () => { alive = false; if (draft.url) URL.revokeObjectURL(draft.url); });
    if (draft.gps) showGps();
    else if (!fix) QS.geoAllowed().then((ok) => { if (ok && alive) locate(); });
  };

  // ---- one entry, with its photo and its history
  function slipSheet(s) {
    const all = QS.S.slips, state = M.slipState(s, all), chain = [];
    for (let o = s; o; o = o.corrects ? all.find((x) => x.id === o.corrects) : null) { chain.push(o); if (chain.length > 50) break; }
    const by = all.find((x) => x.corrects === s.id);
    const photo = h("div", { class: "slip-photo" }, s.photoId ? "Loading the photo\u2026" : "No photo with this entry");
    if (s.photoId) QS.photoUrl(s.photoId).then((u) => { photo.replaceChildren(u ? h("img", { src: u, alt: "Photo of the slip" }) : "The photo is not on this device (restored without photos)"); });
    const line = (k, v) => U.tr(k, v);
    U.openSheet(h("div", null,
      h("h2", null, state === "live" ? "Load" : state === "void" ? "Cancelled load" : "Corrected entry"),
      photo,
      h("div", { class: "tot plain" },
        line("Time", M.fmtTime(s.at) + " \u00b7 " + M.fmtDay(s.at) + " " + M.parseDate(s.at).getFullYear()), line("Site", QS.jobName(s.jobId)), line("Supplier", s.supplier || "not named"),
        line("Driver", s.driver || "not named"), line("Truck", s.truck || "not given"), line("Load", m3(s.m3)),
        line("Slip number", s.slipNo || "none from the driver"), h("div", { class: "tr" }, h("span", null, "GPS"), h("span", { class: "n" }, gpsNode(s))),
        s.note ? line("Note", s.note) : null, line("Logged", M.fmtTime(s.createdAt || s.at) + " \u00b7 " + M.fmtDate(s.createdAt || s.at))),
      chain.length > 1 ? h("p", { class: "hint" }, "This entry corrects " + M.pl(chain.length - 1, "earlier entry", "earlier entries") + ", all kept on file.") : null,
      by ? h("p", { class: "hint" }, "Replaced by a later entry logged " + M.fmtDate(by.createdAt || by.at) + (by.note ? ": " + by.note : ".")) : null,
      h("div", { class: "form-b" }, U.btn("Close", "btn btn-ghost", U.closeSheet),
        state === "live" ? U.btn("Correct this entry", "btn btn-primary", () => QS.slipSheet({ correct: s }), { id: "slip-correct" }) : U.btn("On file", "btn", null, { disabled: true }))));
  }
  function slipRow(s) {
    const state = M.slipState(s, QS.S.slips);
    return h("button", { type: "button", class: "row rowbtn slip" + (state === "live" ? "" : " dim"), data: { id: s.id }, on: { click: () => slipSheet(s) } }, thumb(s),
      h("span", { class: "row-main" }, h("b", { class: "n" }, M.fmtTime(s.at) + " \u00b7 " + (s.driver || "No driver")),
        h("span", { class: "row-sub" }, QS.jobName(s.jobId) + " \u00b7 ", s.truck ? s.truck + " \u00b7 " : "", s.slipNo ? "Slip " + s.slipNo : h("span", { class: "flag" }, "No slip from driver")),
        h("span", { class: "row-sub" }, state === "live" ? gpsNode(s) : (state === "void" ? "Cancelled: did not happen" : "Replaced by a correction"))),
      h("span", { class: "slip-r n" }, m3(s.m3)));
  }

  // The week as plain rows. Every entry is listed, corrected and cancelled ones too, so the trail is complete.
  QS.slipRows = function (mon) {
    const all = QS.S.slips, rows = [["Date", "Time", "Job", "Supplier", "Driver", "Truck", "m3", "Slip number", "Photo", "GPS lat", "GPS lon", "GPS accuracy m", "Metres from site", "Note", "Status", "Entry", "Corrects entry", "Logged at"]];
    all.filter((s) => M.inWeek(s, mon)).sort((a, b) => String(a.at).localeCompare(String(b.at))).forEach((s) => {
      const job = QS.job(s.jobId), d = job && job.sitePos && s.gps ? M.distanceM(job.sitePos, s.gps) : null, st = M.slipState(s, all);
      rows.push([M.isoDate(s.at), M.fmtTime(s.at), QS.jobName(s.jobId), s.supplier || "", s.driver || "", s.truck || "", +s.m3 || 0, s.slipNo || "", s.photoId ? "yes" : "no",
        s.gps ? +s.gps.lat : "", s.gps ? +s.gps.lon : "", s.gps ? +s.gps.acc || 0 : "", d == null ? "" : d, s.note || "",
        st === "live" ? "Counted" : st === "void" ? "Cancelled" : "Replaced", s.id, s.corrects || "", s.createdAt || ""]);
    });
    return rows;
  };
  // One card per job and supplier for the week: loads logged, and the supplier's invoice when it is in.
  QS.weekCards = function (mon) {
    const wk = M.isoDate(mon), cards = M.weekTotals(QS.S.slips, mon);
    for (const si of QS.S.supinv) if (si.week === wk && !cards.some((c) => c.jobId === si.jobId && c.supplier === si.supplier)) cards.push({ key: si.jobId + "|" + si.supplier, jobId: si.jobId, supplier: si.supplier, loads: 0, m3: 0, noPhoto: 0, noSlipNo: 0 });
    return cards.map((c) => {
      const si = QS.S.supinv.find((x) => x.week === wk && x.jobId === c.jobId && x.supplier === c.supplier), rate = QS.tipRate(c.jobId, c.supplier);
      return Object.assign({}, c, { week: wk, invoiced: si ? si.loads : null, rate: rate, cmp: M.compareInvoice(c.loads, si ? si.loads : null, rate) });
    });
  };
  QS.verdict = function (c) {
    const k = c.cmp, r = c.rate != null;
    if (k.diff == null) return { bad: false, head: "No supplier invoice yet", text: r ? "Logged so far: " + M.fmtR(k.value) : "Logged so far: " + M.pl(c.loads, "load") };
    if (k.diff > 0) return { bad: true, head: M.pl(k.diff, "load") + " invoiced without a slip", text: r ? "Pay " + M.fmtR(k.value) + ". Hold " + M.fmtR(k.hold) + " until the slips are shown." : "Pay for " + M.pl(c.loads, "load") + ". Hold " + M.pl(k.diff, "load") + " until the slips are shown." };
    if (k.diff < 0) return { bad: false, head: M.pl(-k.diff, "load") + " logged but not invoiced", text: r ? "Expect " + M.fmtR(k.more) + " more from the supplier." : "Expect " + M.pl(-k.diff, "load") + " more on the supplier's invoice." };
    return { bad: false, head: "Invoice matches the slips", text: r ? "Pay " + M.fmtR(k.value) + "." : "Pay for " + M.pl(c.loads, "load") + "." };
  };

  function weekCard(c0, mon) {
    const big = h("b", { class: "n" }), sub = h("div", { class: "wj-s" }), vBox = h("div", { data: { o: "verdict" } });
    const paint = () => {
      const c = QS.weekCards(mon).find((x) => x.key === c0.key) || c0, v = QS.verdict(c);
      big.textContent = c.cmp.value == null ? "" : M.fmtR(c.cmp.value);
      sub.textContent = QS.join(c.supplier || "Supplier not named", c.rate == null ? "no agreed rate yet" : M.fmtR(c.rate) + " per load");
      vBox.replaceChildren(h("div", { class: "verdict " + (v.bad ? "bad" : "") }, v.head, h("span", null, v.text)));
    };
    const rateIn = h("input", { inputmode: "decimal", enterkeyhint: "done", autocomplete: "off", value: c0.rate == null ? "" : (+c0.rate).toFixed(2), placeholder: "not agreed", "aria-label": "Agreed rate per load", data: { in: "tiprate" }, on: { input: async (e) => {
      const rates = QS.cfg("tipRates"), k = QS.tipKey(c0.jobId, c0.supplier), val = e.target.value.trim();
      if (val === "") delete rates[k]; else rates[k] = M.r2(M.num(val));
      QS.S.set.tipRates = rates; paint(); await QS.setCfg("tipRates", rates).catch(QS.fail);
    } } });
    const invIn = h("input", { inputmode: "numeric", enterkeyhint: "done", autocomplete: "off", value: c0.invoiced == null ? "" : String(c0.invoiced), placeholder: "none yet", "aria-label": "Loads on the supplier invoice", data: { in: "supinv" }, on: { input: async (e) => {
      const id = c0.jobId + "|" + c0.supplier + "|" + c0.week, val = e.target.value.trim();
      if (val === "") await QS.remove("supinv", id);
      else await QS.save("supinv", { id: id, jobId: c0.jobId, supplier: c0.supplier, week: c0.week, loads: Math.round(M.num(val)) });
      paint();
    } } });
    paint();
    return h("div", { class: "card wj", data: { key: c0.key } },
      h("div", { class: "wj-h" }, h("b", null, QS.jobName(c0.jobId))),
      h("div", { class: "wj-big" }, h("strong", { class: "n" }, M.pl(c0.loads, "load") + " \u00b7 " + m3(c0.m3)), big), sub,
      c0.noPhoto || c0.noSlipNo ? h("div", { class: "wj-s flag" }, QS.join(c0.noPhoto ? M.pl(c0.noPhoto, "load") + " without a photo" : "", c0.noSlipNo ? M.pl(c0.noSlipNo, "load") + " without a slip number" : "")) : null,
      h("label", { class: "wj-inv" }, h("span", null, "Agreed rate per load"), h("span", { class: "fld-b" }, h("span", { class: "unit" }, "R"), rateIn)),
      h("label", { class: "wj-inv" }, h("span", null, "Loads on the supplier invoice"), h("span", { class: "fld-b" }, invIn)),
      vBox);
  }

  function hireSheet(x) {
    const isNew = !x, jobs = QS.S.jobs.filter((j) => j.stage !== "Done" || (x && x.jobId === j.id));
    if (!jobs.length) { U.toast("Hire belongs to a job: add the job first"); QS.jobSheet(null, () => hireSheet(null)); return; }
    const r = x || { item: "", jobId: jobs[0].id, supplier: "", on: QS.todayISO(), off: null, rate: "", planned: "" };
    U.openSheet(U.form(isNew ? "Add hire item" : "Hire item", [
      U.fld("Plant or equipment", U.inp("item", r.item, { autocapitalize: "sentences", enterkeyhint: "next", placeholder: "For example: skip bin, 6 m\u00b3" })),
      U.fld("Site", U.sel("job", jobs.map((j) => ({ v: j.id, l: j.name })), r.jobId)),
      U.fld("Supplier", U.inp("supplier", r.supplier, { list: "dl-hs", autocapitalize: "words", enterkeyhint: "next" })),
      h("datalist", { id: "dl-hs" }, QS.suppliers().map((s) => h("option", { value: s }))),
      h("div", { class: "pair" }, U.fld("On hire", U.inp("on", r.on, { type: "date" })), U.fld("Off hire (blank = still out)", U.inp("off", r.off || "", { type: "date" }))),
      h("div", { class: "pair" }, U.fld("Rate per day, excl. VAT", U.boxed("rate", r.rate === "" ? "" : (+r.rate || 0).toFixed(2), "R", true)),
        U.fld("Planned days", U.inp("planned", r.planned === "" ? "" : String(r.planned), { inputmode: "numeric", enterkeyhint: "done" }))),
      h("p", { class: "hint" }, "Days are counted with both ends in: on hire Monday and off hire Wednesday is 3 days."),
      U.formB(isNew ? "Add hire item" : "Save"),
    ], async (v) => {
      if (!v.item) { U.toast("Name the plant or equipment"); return false; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v.on)) { U.toast("Give the on-hire date"); return false; }
      if (v.off && v.off < v.on) { U.toast("Off hire cannot be before on hire"); return false; }
      const planned = Math.round(M.num(v.planned));
      if (!(planned > 0)) { U.toast("Enter the planned days"); return false; }
      const rec = Object.assign({}, r, { item: v.item, jobId: v.job, supplier: v.supplier, on: v.on, off: v.off || null, rate: M.r2(M.num(v.rate)), planned: planned });
      if (isNew) { rec.id = QS.uid("h"); rec.createdAt = new Date().toISOString(); }
      await QS.save("hire", rec);
      QS.render(true);
    }));
  }
  function hireTab() {
    const today = QS.today(), rows = QS.S.hire.slice().sort((a, b) => (a.off ? 1 : 0) - (b.off ? 1 : 0) || String(b.on).localeCompare(String(a.on)));
    return [
      U.secH("Plant and equipment on hire", rows.length ? M.pl(rows.filter((x) => !x.off).length, "item") + " out" : ""),
      h("div", { class: "card" }, rows.length ? rows.map((x) => {
        const r = M.hireRow(x, today);
        return h("div", { class: "inv", data: { id: x.id } }, h("div", { class: "inv-t" }, x.item), h("div", { class: "inv-a n" }, M.fmtR(r.cost)),
          h("div", { class: "inv-s" }, QS.join(QS.jobName(x.jobId), x.supplier, "on hire " + M.fmtDay(x.on) + (x.off ? ", off " + M.fmtDay(x.off) : ""))),
          h("div", { class: "inv-b n" }, M.pl(r.days, "day") + " \u00d7 " + M.fmtR(x.rate)),
          h("div", { class: "inv-f" }, x.off ? U.tag("Off-hired") : (r.over ? U.tag(M.pl(r.over, "day") + " over plan", "tag-alert") : U.tag("On hire, plan " + M.pl(r.planned, "day"), "tag-thin")),
            h("span", { class: "btns" }, U.btn("Edit", "mini", () => hireSheet(x)),
              x.off ? null : U.btn("Off-hire now", "mini", async () => { x.off = QS.todayISO(); x.offAt = new Date().toISOString(); await QS.save("hire", x); QS.render(true); U.toast("Off-hired " + M.fmtDay(x.off)); }, { data: { act: "offhire" } }))));
      }) : h("p", { class: "empty" }, "Nothing on hire."),
        U.btn("+ Add hire item", "addline", () => hireSheet(null))),
      h("p", { class: "note" }, "Off-hire is stamped with the date, so a hire invoice can be checked against the days the plant was on site."),
    ];
  }

  QS.enter = QS.enter || {};
  QS.enter.slips = function (args) {
    if (args[0] === "last") { QS.ui.slipTab = "loads"; QS.ui.week = -1; }
    if (args[0] === "hire") QS.ui.slipTab = "hire";
    if (args[0] === "new") { QS.ui.slipTab = "loads"; QS.ui.week = 0; return () => QS.slipSheet(); }
    return null;
  };
  QS.screens.slips = function () {
    const tab = QS.ui.slipTab, w = QS.ui.week, mon = QS.weekStart(w);
    const head = U.seg([{ v: "loads", l: "Loads" }, { v: "hire", l: "Hire" }], tab, (v) => { QS.ui.slipTab = v; QS.render(true); }, "Loads or hire");
    const bar = [h("div", { class: "bar-in" }, h("button", { type: "button", class: "btn btn-primary btn-wide", id: "log-load", on: { click: () => QS.slipSheet() } }, U.icon("cam"), h("span", null, "Log a load")))];
    if (tab === "hire") return { title: "Slips", sub: "Loads and hire, week by week", tab: "slips", body: [head].concat(hireTab()), bar: bar };
    const cards = QS.weekCards(mon), inWk = QS.S.slips.filter((s) => M.inWeek(s, mon)).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const live = new Set(M.liveSlips(QS.S.slips).map((s) => s.id)), days = new Map();
    for (const s of inWk) { const k = M.fmtDay(s.at); if (!days.has(k)) days.set(k, []); days.get(k).push(s); }
    const bySup = M.sumBy(cards, "supplier");
    const body = [head,
      U.seg([{ v: 0, l: "This week" }, { v: -1, l: "Last week" }, { v: w < -1 ? w : "earlier", l: w < -1 ? "Week " + M.isoWeek(mon) : "Earlier" }], w, (v) => { QS.ui.week = v === "earlier" ? -2 : +v; QS.render(true); }, "Week"),
      w < -1 ? h("div", { class: "btn-row tight" }, U.btn("\u2039 Earlier week", "mini", () => { QS.ui.week = w - 1; QS.render(true); }), U.btn("Later week \u203a", "mini", () => { QS.ui.week = w + 1; QS.render(true); })) : null,
      h("p", { class: "wk n" }, "Week " + M.isoWeek(mon) + " \u00b7 " + M.fmtDay(mon) + " to " + M.fmtDay(M.addDays(mon, 6))),
      h("div", { class: "wjs" }, cards.length ? cards.map((c) => weekCard(c, mon)) : h("div", { class: "card" }, h("p", { class: "empty" }, w === 0 ? "No loads logged this week yet." : "No loads logged in this week."))),
      bySup.length > 1 ? [U.secH("Week by supplier", ""), h("div", { class: "card" }, bySup.map((r) => h("div", { class: "row" }, h("span", { class: "row-main" }, h("b", null, r.key || "Supplier not named")), h("span", { class: "row-amt n" }, M.pl(r.loads, "load") + " \u00b7 " + m3(r.m3)))))] : null,
      inWk.length ? h("div", { class: "btn-row" }, h("a", { class: "btn btn-ghost", href: "#print/slips/" + M.isoDate(mon) }, "Weekly report"),
        U.btn("Export CSV", "btn btn-ghost", () => QS.csvOut("loads-week-" + M.isoDate(mon) + ".csv", QS.slipRows(mon)), { id: "slips-csv" })) : null,
    ];
    days.forEach((list, k) => {
      const counted = list.filter((s) => live.has(s.id)), vol = counted.reduce((a, s) => M.r3(a + (+s.m3 || 0)), 0);
      body.push(h("div", { class: "day-h" }, h("span", null, k), h("span", { class: "n" }, M.pl(counted.length, "load") + " \u00b7 " + m3(vol))));
      body.push(h("div", { class: "card" }, list.map(slipRow)));
    });
    return { title: "Slips", sub: "Loads and hire, week by week", tab: "slips", body: body, bar: bar };
  };
})();
