/* QS - print views: quote, claim and the weekly load report in the house layout. The browser's own
   "Save as PDF" makes the file. Costs, margins and rate flags are never printed. */
(function () {
  "use strict";
  const QS = window.QS, M = window.QSMoney, U = window.QSUI, h = U.h;
  const pctT = (v) => (+(+v || 0).toFixed(2)) + M.NB + "%";
  const num = (text) => h("td", { class: "r n" }, text);
  const th = (text, cls, span) => h("th", { class: cls || null, colspan: span || null }, text);
  const m3 = (n) => M.fmtQ(n) + " m\u00b3";

  function head(title, facts) {
    const co = QS.cfg("company");
    return h("div", { class: "p-head" },
      h("div", { class: "p-co" }, QS.logoOk(co.logo) ? h("img", { class: "p-logo", src: co.logo, alt: "" }) : null,
        h("div", { class: "p-name" }, co.name || "Your company name (set it in Settings)"),
        [co.address, QS.join(co.phone, co.email), QS.join(co.regNo ? "Reg. no. " + co.regNo : "", co.vatNo ? "VAT no. " + co.vatNo : "")].filter(Boolean).map((t) => h("div", { class: "p-line" }, t))),
      h("div", { class: "p-doc" }, h("div", { class: "p-title" }, title), facts.filter(Boolean).map((f) => h("div", { class: "p-fact" }, h("span", null, f[0]), h("b", null, f[1])))));
  }
  function party(job) {
    return h("div", { class: "p-to" },
      h("div", null, h("span", null, "To"), h("b", null, job ? QS.clientName(job.clientId) : "No client")),
      h("div", null, h("span", null, "Job"), h("b", null, job ? QS.join(job.name, job.scope) : "Job removed")));
  }
  const totRow = (label, val, cls) => h("tr", { class: cls || null }, h("td", null, label), h("td", { class: "r n" }, val));

  function quoteDoc(q) {
    const job = QS.job(q.jobId), t = QS.quoteT(q), co = QS.cfg("company"), draft = q.status === "draft";
    return [
      head("QUOTATION", [["No.", q.no], ["Revision", String(q.rev)], ["Date", M.fmtDate(draft ? q.date : q.issuedAt)], draft ? ["Status", "DRAFT, not issued"] : null]),
      party(job),
      h("table", { class: "p-tab" },
        h("thead", null, h("tr", null, th("Description"), th("Unit"), th("Qty", "r"), th("Rate", "r"), th("Amount", "r"))),
        q.sections.map((s, i) => h("tbody", null,
          h("tr", { class: "p-sec" }, h("td", { colspan: 5 }, s.name)),
          s.lines.map((l) => h("tr", null, h("td", null, l.desc), h("td", null, l.unit), num(M.fmtQ(l.qty)), num(M.fmtR(l.rate)), num(M.fmtR(M.quoteLine(l, 0).amt)))),
          h("tr", { class: "p-sub" }, h("td", { colspan: 4 }, "Total: " + s.name), num(M.fmtR(t.sections[i])))))),
      h("table", { class: "p-tot" }, h("tbody", null,
        totRow("Subtotal, excl. VAT", M.fmtR(t.sub)), totRow(QS.vatLabel(QS.quoteVat(q)), M.fmtR(t.vat)), totRow("Total, incl. VAT", M.fmtR(t.total), "big"))),
      q.notes && !q.legacy ? h("div", { class: "p-notes" }, h("b", null, "Notes"), h("p", null, q.notes)) : null,
      co.conditions ? h("div", { class: "p-notes" }, h("b", null, "Conditions"), h("p", null, co.conditions)) : null,
      h("div", { class: "p-sign" }, h("span", null, "Accepted by"), h("i", null), h("span", null, "Date"), h("i", { class: "short" })),
    ];
  }

  function claimDoc(job, claim) {
    const v = QS.claimV(job, claim), t = v.totals, draft = claim.status === "draft";
    return [
      head("PAYMENT CLAIM", [["Claim no.", String(claim.no)], ["Date", M.fmtDate(claim.date)], ["Contract", M.fmtR(t.contract)], draft ? ["Status", "DRAFT, not issued"] : null]),
      party(job),
      h("table", { class: "p-tab p-claim" },
        h("thead", null,
          h("tr", null, th("", null, 2), th("Previous claims", "c", 2), th("This claim", "c this", 2), th("Work to date", "c", 2)),
          h("tr", null, th("Item"), th("Contract", "r"), th("%", "r"), th("Amount", "r"), th("%", "r this"), th("Amount", "r this"), th("%", "r"), th("Amount", "r"))),
        h("tbody", null,
          v.lines.map((l) => { const x = M.claimLine(l.amount, l.prev, l.todate);
            return h("tr", null, h("td", null, l.desc), num(M.fmtR(l.amount)), num(pctT(l.prev)), num(M.fmtR(x.prev)), h("td", { class: "r n this" }, pctT(x.thisPct)), h("td", { class: "r n this" }, M.fmtR(x.thisAmt)), num(pctT(l.todate)), num(M.fmtR(x.todate))); }),
          h("tr", { class: "p-sub" }, h("td", null, "Total"), num(M.fmtR(t.contract)), num(""), num(M.fmtR(t.prev)), h("td", { class: "r n this" }, ""), h("td", { class: "r n this" }, M.fmtR(t.gross)), num(pctT(t.contract > 0 ? t.todate / t.contract * 100 : 0)), num(M.fmtR(t.todate))))),
      h("table", { class: "p-tot" }, h("tbody", null,
        totRow("Work done to date", M.fmtR(t.todate)), totRow("Less previous claims", M.fmtR(-t.prev)), totRow("This claim, gross", M.fmtR(t.gross), "sub"),
        totRow("Less retention " + pctT(t.retentionPct) + " (held to date " + M.fmtR(t.retToDate) + ")", M.fmtR(-t.retention)),
        t.deposit > 0 ? totRow("Less deposit recovered (" + M.fmtR(t.recLeft) + " still to recover)", M.fmtR(-t.recThis)) : null,
        totRow("This claim, net excl. VAT", M.fmtR(t.net), "sub"), totRow(QS.vatLabel(t.vatRate), M.fmtR(t.vat)), totRow("Due, incl. VAT", M.fmtR(t.due), "big"))),
      t.deposit > 0 ? h("div", { class: "p-notes" }, h("b", null, "Deposit"),
        h("p", null, "Deposit paid " + M.fmtR(t.deposit) + " excl. VAT, recovered in step with the work claimed. Recovered before this claim " + M.fmtR(t.recPrev) + ", this claim " + M.fmtR(t.recThis) + ", still to recover " + M.fmtR(t.recLeft) + ".")) : null,
    ];
  }

  function slipsDoc(mon) {
    const all = QS.S.slips, cards = QS.weekCards(mon), today = QS.today();
    const inWk = all.filter((s) => M.inWeek(s, mon)).sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const live = inWk.filter((s) => M.slipState(s, all) === "live"), other = inWk.filter((s) => M.slipState(s, all) !== "live");
    const end = M.addDays(mon, 6), hire = QS.S.hire.filter((x) => M.parseDate(x.on) <= end && (!x.off || M.parseDate(x.off) >= mon));
    const gps = (s) => { const job = QS.job(s.jobId), d = job && job.sitePos && s.gps ? M.distanceM(job.sitePos, s.gps) : null; return !s.gps ? "none" : d == null ? "fix" : d > 500 ? M.fmtQ(M.r2(d / 1000)) + " km off" : d + " m"; };
    const loadRow = (s) => h("tr", null, h("td", { class: "n" }, M.fmtDay(s.at)), h("td", { class: "n" }, M.fmtTime(s.at)), h("td", null, QS.jobName(s.jobId)), h("td", null, s.supplier || ""), h("td", null, s.driver || ""), h("td", null, s.truck || ""),
      num(M.fmtQ(s.m3)), h("td", null, s.slipNo || "none"), h("td", null, s.photoId ? "yes" : "no"), h("td", { class: "n" }, gps(s)), h("td", null, s.note || ""));
    const loadHead = () => h("thead", null, h("tr", null, th("Day"), th("Time"), th("Job"), th("Supplier"), th("Driver"), th("Truck"), th("m\u00b3", "r"), th("Slip no."), th("Photo"), th("GPS"), th("Note")));
    return [
      head("WEEKLY LOAD REPORT", [["Week", String(M.isoWeek(mon))], ["From", M.fmtDate(mon)], ["To", M.fmtDate(end)], ["Printed", M.fmtDate(today)]]),
      h("h3", { class: "p-h" }, "Totals by job and supplier"),
      h("table", { class: "p-tab" }, h("thead", null, h("tr", null, th("Job"), th("Supplier"), th("Loads", "r"), th("m\u00b3", "r"), th("Rate per load", "r"), th("Value", "r"), th("Loads invoiced", "r"), th("Result"))),
        h("tbody", null, cards.length ? cards.map((c) => { const v = QS.verdict(c);
          return h("tr", null, h("td", null, QS.jobName(c.jobId)), h("td", null, c.supplier || ""), num(M.fmtQ(c.loads)), num(M.fmtQ(c.m3)), num(c.rate == null ? "not agreed" : M.fmtR(c.rate)), num(c.cmp.value == null ? "" : M.fmtR(c.cmp.value)),
            num(c.invoiced == null ? "none yet" : M.fmtQ(c.invoiced)), h("td", { class: v.bad ? "bad" : null }, v.head + (c.cmp.diff != null ? ". " + v.text : ""))); })
          : h("tr", null, h("td", { colspan: 8 }, "No loads logged in this week.")))),
      cards.length > 1 ? [h("h3", { class: "p-h" }, "Totals by supplier"),
        h("table", { class: "p-tab narrow" }, h("thead", null, h("tr", null, th("Supplier"), th("Loads", "r"), th("m\u00b3", "r"))),
          h("tbody", null, M.sumBy(cards, "supplier").map((r) => h("tr", null, h("td", null, r.key || "Not named"), num(M.fmtQ(r.loads)), num(M.fmtQ(r.m3))))))] : null,
      h("h3", { class: "p-h" }, "Loads, " + M.pl(live.length, "load") + " \u00b7 " + m3(live.reduce((a, s) => M.r3(a + (+s.m3 || 0)), 0))),
      h("table", { class: "p-tab small" }, loadHead(), h("tbody", null, live.length ? live.map(loadRow) : h("tr", null, h("td", { colspan: 11 }, "None.")))),
      other.length ? [h("h3", { class: "p-h" }, "Entries replaced or cancelled (kept on file, not counted)"), h("table", { class: "p-tab small" }, loadHead(), h("tbody", null, other.map(loadRow)))] : null,
      hire.length ? [h("h3", { class: "p-h" }, "Plant and equipment on hire in this week"),
        h("table", { class: "p-tab" }, h("thead", null, h("tr", null, th("Item"), th("Job"), th("Supplier"), th("On hire"), th("Off hire"), th("Days to date", "r"), th("Rate per day", "r"), th("Cost to date", "r"))),
          h("tbody", null, hire.map((x) => { const r = M.hireRow(x, today);
            return h("tr", null, h("td", null, x.item), h("td", null, QS.jobName(x.jobId)), h("td", null, x.supplier || ""), h("td", { class: "n" }, M.fmtDate(x.on)), h("td", { class: "n" }, x.off ? M.fmtDate(x.off) : "still out"), num(M.fmtQ(r.days) + (r.over ? " (" + r.over + " over plan)" : "")), num(M.fmtR(x.rate)), num(M.fmtR(r.cost))); })))] : null,
    ];
  }

  QS.screens.print = function (args) {
    const kind = args[0], id = args[1];
    let doc = null, back = "today", tab = "today", name = "Document";
    if (kind === "quote") {
      const q = QS.S.quotes.find((x) => x.id === id);
      if (q) { doc = quoteDoc(q); back = "quote/" + q.id; name = q.no + " Rev " + q.rev; }
      tab = "quote";
    } else if (kind === "claim") {
      const c = QS.S.claims.find((x) => x.id === id), job = c ? QS.job(c.jobId) : null;
      if (c && job && job.contract) { doc = claimDoc(job, c); back = "claim/" + job.id + "/" + c.no; name = "Claim " + c.no + " " + job.name; }
      tab = "claim";
    } else if (kind === "slips") {
      const mon = /^\d{4}-\d{2}-\d{2}$/.test(id || "") ? M.mondayOf(M.parseDate(id)) : null;
      if (mon && M.okDate(mon)) { doc = slipsDoc(mon); back = "slips"; name = "Loads week " + M.isoWeek(mon); }
      tab = "slips";
    }
    const body = [
      h("div", { class: "p-tools" }, h("a", { class: "btn btn-ghost", href: "#" + back }, "\u2039 Back"),
        doc ? U.btn("Print / Save as PDF", "btn btn-primary", () => window.print(), { id: "do-print" }) : null),
      doc ? h("p", { class: "note p-tip" }, "In the print window choose Save as PDF. Nothing is sent from here: the file is yours to send.") : null,
      doc ? h("div", { class: "paper " + kind, id: "paper" }, doc) : h("div", { class: "card" }, h("p", { class: "empty" }, "That document is not on this device.")),
    ];
    // On screen the A4 page is shown whole, scaled to the width there is. On paper it prints at full size.
    const fit = () => { const p = U.$("#paper"), room = U.$(".p-tools"); if (p && room) p.style.setProperty("--zoom", String(Math.min(1, room.clientWidth / (kind === "slips" ? 1123 : 794)))); };
    return { title: "Print", sub: name, tab: tab, body: body, docTitle: name, after: fit };
  };
})();
