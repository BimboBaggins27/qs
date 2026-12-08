/* QS - Claim: cumulative, per contract. Previous claims sit beside this claim on every line. */
(function () {
  "use strict";
  const QS = window.QS, M = window.QSMoney, U = window.QSUI, h = U.h;
  const chev = () => h("span", { class: "chev", "aria-hidden": "true" }, "\u203a");
  const pctT = (v) => (+(+v || 0).toFixed(2)) + M.NB + "%";
  const contractTotal = (job) => job.contract.lines.reduce((a, l) => M.r2(a + (+l.amount || 0)), 0);
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "job";

  QS.csvOut = function (name, rows) {
    U.download(name, "\ufeff" + M.csv(rows, QS.cfg("prefs").csvStyle), "text/csv;charset=utf-8");
    U.toast("Saved " + name);
  };
  // The claim as plain rows: numbers are numbers, no R and no spaces, so they paste clean into a spreadsheet.
  QS.claimRows = function (job, claim) {
    const v = QS.claimV(job, claim), t = v.totals, rows = [
      ["Claim", claim.no], ["Job", job.name], ["Client", QS.clientName(job.clientId)], ["Date", claim.date], ["Status", claim.status === "issued" ? "Issued" : "Draft"], [],
      ["Item", "Contract amount", "Previous %", "Previous amount", "This claim %", "This claim amount", "To date %", "To date amount"],
    ];
    for (const l of v.lines) { const x = M.claimLine(l.amount, l.prev, l.todate); rows.push([l.desc, l.amount, l.prev, x.prev, x.thisPct, x.thisAmt, l.todate, x.todate]); }
    rows.push(["Total", t.contract, "", t.prev, "", t.gross, "", t.todate], [],
      ["Work done to date", t.todate], ["Less previous claims", -t.prev], ["This claim, gross", t.gross],
      ["Retention %", t.retentionPct], ["Less retention", -t.retention], ["Less deposit recovered", -t.recThis],
      ["This claim, net excl. VAT", t.net], ["VAT %", M.r2(t.vatRate * 100)], ["VAT", t.vat], ["Due, incl. VAT", t.due], [],
      ["Deposit paid", t.deposit], ["Deposit recovered before", t.recPrev], ["Deposit recovered this claim", t.recThis], ["Deposit still to recover", t.recLeft]);
    return rows.map((r) => r.map((c) => (typeof c === "number" && Object.is(c, -0) ? 0 : c)));
  };

  function list() {
    const withC = QS.S.jobs.filter((j) => j.contract), ready = [];
    for (const j of QS.S.jobs) if (!j.contract) { const q = QS.headQuotes(j.id).map((x) => QS.revsOf(x).find((o) => o.status === "issued")).filter(Boolean)[0]; if (q) ready.push({ job: j, q: q }); }
    const body = [];
    body.push(withC.length ? h("div", { class: "card" }, withC.map((j) => {
      const cur = QS.currentClaim(j), t = cur ? QS.claimV(j, cur).totals : null;
      return h("a", { class: "row", href: "#claim/" + j.id },
        h("span", { class: "mark" }),
        h("span", { class: "row-main" }, h("b", null, j.name), h("span", { class: "row-sub" }, QS.join(QS.clientName(j.clientId), "contract " + M.fmtR(contractTotal(j)))),
          h("span", { class: "row-sub" }, !cur ? "No claim yet" : cur.status === "draft" ? "Claim " + cur.no + " in draft" : "Claim " + cur.no + " issued " + M.fmtDay(cur.date))),
        t ? h("span", { class: "row-amt n" }, M.fmtR(t.due)) : null, chev());
    })) : h("div", { class: "card" }, h("p", { class: "empty" }, "No contracts yet. Claims start from an issued quote.")));
    if (ready.length) {
      body.push(U.secH("Ready to start", M.pl(ready.length, "job")));
      body.push(h("div", { class: "card" }, ready.map((r) => h("button", { type: "button", class: "row rowbtn", on: { click: () => QS.contractSheet(r.job, r.q) } },
        h("span", { class: "row-main" }, h("b", null, r.job.name), h("span", { class: "row-sub" }, "Start claims from " + r.q.no + " Rev " + r.q.rev)),
        h("span", { class: "row-amt n" }, M.fmtR(QS.quoteT(r.q).sub)), chev()))));
    }
    body.push(h("p", { class: "note" }, "A claim is cumulative: you enter how far each item is today and the app takes off what was claimed before. Amounts in this list are the amounts due incl. VAT."));
    return { title: "Claim", sub: withC.length ? M.pl(withC.length, "contract") : "No contracts yet", tab: "claim", body: body };
  }

  function itemSheet(job, line, claimedPct) {
    const isNew = !line, l = line || { desc: "", amount: 0 };
    U.openSheet(U.form(isNew ? "Add contract item" : "Contract item", [
      U.fld("Description", U.inp("desc", l.desc, { autocapitalize: "sentences", enterkeyhint: "next" })),
      U.fld("Contract amount, excl. VAT", U.boxed("amount", isNew ? "" : (+l.amount || 0).toFixed(2), "R", true, { readonly: claimedPct > 0 })),
      claimedPct > 0 ? h("p", { class: "hint" }, "Already claimed against (" + pctT(claimedPct) + "): the amount is fixed. Add a new item for a variation.") : null,
      U.formB(isNew ? "Add item" : "Save"),
      isNew || claimedPct > 0 ? null : U.btn("Delete this item", "btn btn-ghost btn-wide del", async () => {
        job.contract.lines = job.contract.lines.filter((x) => x.id !== l.id); await QS.save("jobs", job); U.closeSheet(); QS.render(true);
      }),
    ], async (v) => {
      if (!v.desc) { U.toast("Describe the item"); return false; }
      const amount = M.r2(M.num(v.amount));
      if (!(amount > 0)) { U.toast("Enter the contract amount"); return false; }
      l.desc = v.desc;
      if (!(claimedPct > 0)) l.amount = amount;
      if (isNew) { l.id = QS.uid("k"); job.contract.lines.push(l); }
      await QS.save("jobs", job);
      QS.render(true);
    }));
  }

  function totNodes(claim, v) {
    const t = v.totals, tot = t.deposit || 1;
    return [
      h("div", { class: "card tot" }, h("h3", null, "Claim " + claim.no + " totals"),
        U.tr("Work done to date", M.fmtR(t.todate)), U.tr("Less previous claims", M.fmtR(-t.prev)), U.tr("This claim, gross", M.fmtR(t.gross), "sub"),
        U.tr("Less retention " + pctT(t.retentionPct), M.fmtR(-t.retention)), U.tr("Less deposit recovered", M.fmtR(-t.recThis)),
        U.tr("This claim, net excl. VAT", M.fmtR(t.net), "sub"), U.tr(QS.vatLabel(t.vatRate), M.fmtR(t.vat)), U.tr("Due, incl. VAT", M.fmtR(t.due), "big")),
      t.deposit > 0 ? h("div", { class: "card split" }, h("h3", null, "Deposit recovery"),
        h("p", null, "Deposit paid " + M.fmtR(t.deposit) + " (" + pctT(t.depPct * 100) + " of the contract), recovered in step with the work claimed."),
        h("div", { class: "sbar", role: "img", "aria-label": "Deposit recovery split" },
          v.history.map((x, i) => h("i", { class: "k" + (i % 2 + 1), css: { width: x.rec / tot * 100 + "%" } })),
          h("i", { class: "k3", css: { width: t.recThis / tot * 100 + "%" } }), h("i", { class: "k4", css: { width: t.recLeft / tot * 100 + "%" } })),
        v.history.map((x, i) => h("div", { class: "tr" }, h("span", null, h("i", { class: "key k" + (i % 2 + 1) }), "Claim " + x.no), h("span", { class: "n" }, M.fmtR(x.rec)))),
        h("div", { class: "tr sub" }, h("span", null, h("i", { class: "key k3" }), "Claim " + claim.no + ", this claim"), h("span", { class: "n" }, M.fmtR(t.recThis))),
        h("div", { class: "tr" }, h("span", null, h("i", { class: "key k4" }), "Still to recover"), h("span", { class: "n" }, M.fmtR(t.recLeft))))
        : h("div", { class: "card split" }, h("h3", null, "Deposit recovery"), h("p", null, "No deposit on this contract.")),
    ];
  }
  function barNode(job, claim, v) {
    const t = v.totals;
    if (claim.status !== "draft") return [h("div", { class: "bar-in" }, h("div", { class: "bar-fig" }, h("span", null, "Claim " + claim.no + ", incl. VAT"), h("b", { class: "n" }, M.fmtR(t.due))),
      h("a", { class: "btn btn-primary", href: "#print/claim/" + claim.id }, "Print / PDF"))];
    return [h("div", { class: "bar-in" }, h("div", { class: "bar-fig" }, h("span", null, "Due this claim, incl. VAT"), h("b", { class: "n" }, M.fmtR(t.due))),
      U.btn("Issue claim", "btn btn-primary", async () => {
        await QS.flush();
        if (await QS.issueClaim(job, claim)) { QS.render(true); U.toast("Claim " + claim.no + " issued and locked. Print it to PDF and send it yourself."); }
      }, { id: "issue-claim", disabled: !(t.gross > 0) }))];
  }

  function screen(job, claim) {
    const ro = claim.status !== "draft", claims = QS.claimsOf(job.id), totBox = h("div", { class: "two", id: "c-tot" });
    let v = QS.claimV(job, claim);
    const ownDue = h("span", { class: "row-amt n" });
    const refresh = () => { v = QS.claimV(job, claim); totBox.replaceChildren.apply(totBox, totNodes(claim, v)); ownDue.textContent = M.fmtR(v.totals.due); QS.setBar(barNode(job, claim, v)); };
    const row = (l0) => {
      const tp = h("span", { class: "blk-p n" }), ta = h("span", { class: "blk-a n" }), bar = h("div", { class: "prog" });
      const cur = () => QS.claimV(job, claim).lines.find((x) => x.id === l0.id) || l0;
      const set = (val, loud) => {
        let p = val;
        if (p > 100) { p = 100; if (loud) U.toast("Nothing can be claimed past 100 %"); }
        if (p < l0.prev) { p = l0.prev; if (loud) U.toast("Already claimed " + pctT(l0.prev) + ": it cannot go lower"); }
        claim.pct[l0.id] = M.r2(p);
        QS.saveSoon("claims", claim);
      };
      const input = h("input", { inputmode: "decimal", enterkeyhint: "done", autocomplete: "off", value: String(l0.todate), "aria-label": "Percent complete to date", readonly: ro, data: { in: "c-td" }, on: {
        input: (e) => { if (ro) return; set(M.num(e.target.value), false); patch(false); refresh(); },
        change: (e) => { if (ro) return; set(M.num(e.target.value), true); patch(true); refresh(); } } });
      const step = (d, label, sym) => U.btn(sym, "stp-b", () => { set(cur().todate + d, true); patch(true); refresh(); }, { "aria-label": label, disabled: ro });
      function patch(setInput) {
        const l = cur(), x = M.claimLine(l.amount, l.prev, l.todate);
        tp.textContent = (x.thisPct > 0 ? "+" : "") + pctT(x.thisPct); ta.textContent = M.fmtR(x.thisAmt);
        bar.replaceChildren(h("i", { css: { width: l.prev + "%" } }), h("i", { class: "now", css: { width: Math.max(0, x.thisPct) + "%" } }));
        if (setInput) input.value = String(l.todate);
      }
      const x0 = M.claimLine(l0.amount, l0.prev, l0.todate), src = h("span", { class: "src" }, "Contract " + M.fmtR(l0.amount));
      const el = h("div", { class: "cl", data: { id: l0.id } },
        ro ? h("div", { class: "cl-desc" }, l0.desc, src)
          : h("button", { type: "button", class: "cl-desc ql-edit", on: { click: () => itemSheet(job, job.contract.lines.find((x) => x.id === l0.id), l0.prev) } }, l0.desc, src),
        h("div", { class: "blk cl-prev" }, h("span", { class: "blk-l" }, "Previous claims"), h("span", { class: "blk-p n" }, pctT(l0.prev)), h("span", { class: "blk-a n" }, M.fmtR(x0.prev))),
        h("div", { class: "blk cl-this" }, h("span", { class: "blk-l" }, "This claim"), tp, ta),
        h("div", { class: "cl-td" }, h("span", { class: "fld-l" }, "Complete to date"), h("div", { class: "stp" },
          step(-5, "5 percent less", "\u2212"), h("span", { class: "fld-b" + (ro ? " ro" : "") }, input, h("span", { class: "unit" }, "%")), step(5, "5 percent more", "+"))),
        h("div", { class: "cl-bar" }, bar));
      patch(false);
      return el;
    };
    const latest = claims[claims.length - 1], inv = claim.invoiceId ? QS.S.invoices.find((i) => i.id === claim.invoiceId) : null;
    const body = [
      h("a", { class: "back", href: "#claim" }, "\u2039 All contracts"),
      h("div", { class: "card doc-h" },
        h("div", null, h("div", { class: "doc-no" }, "Claim " + claim.no, U.tag("Cumulative", "tag-fill"), ro ? U.tag("Issued " + M.fmtDay(claim.date)) : U.tag("Draft", "tag-thin")),
          h("div", { class: "doc-s" }, QS.join(job.name, QS.clientName(job.clientId)))),
        h("div", { class: "doc-m" }, "Contract " + M.fmtR(v.totals.contract) + " excl. VAT", " ", U.btn("Contract", "mini", () => QS.contractSheet(job, null), { id: "contract-set" }))),
      h("div", { class: "thead c" }, h("span", null, "Item"), h("span", null, "Previous claims"), h("span", null, "This claim"), h("span", null, "Complete to date")),
      U.secH("Work items", M.pl(v.lines.length, "line")),
      h("div", { class: "card lines" }, v.lines.map(row), v.lines.length ? null : h("p", { class: "empty" }, "No contract items yet."),
        ro ? null : U.btn("+ Add contract item", "addline", () => itemSheet(job, null, 0))),
      totBox,
      U.secH("Documents", ""),
      h("div", { class: "card" },
        h("a", { class: "row", href: "#print/claim/" + claim.id }, h("span", { class: "row-main" }, h("b", null, "Print or save as PDF"), h("span", { class: "row-sub" }, ro ? "As issued" : "Marked DRAFT until the claim is issued")), chev()),
        h("button", { type: "button", class: "row rowbtn", id: "claim-csv", on: { click: () => QS.csvOut("claim-" + claim.no + "-" + slug(job.name) + ".csv", QS.claimRows(job, claim)) } },
          h("span", { class: "row-main" }, h("b", null, "Export CSV"), h("span", { class: "row-sub" }, "Plain numbers, ready to paste into a spreadsheet")), chev()),
        ro && !inv ? h("button", { type: "button", class: "row rowbtn", id: "claim-invoice", on: { click: () => QS.invoiceSheet({ claim: claim, job: job }) } },
          h("span", { class: "row-main" }, h("b", null, "Create the invoice"), h("span", { class: "row-sub" }, "For " + M.fmtR(v.totals.due) + " incl. VAT, the amount of this claim")), chev()) : null,
        inv ? h("a", { class: "row", href: "#money" }, h("span", { class: "row-main" }, h("b", null, "Invoiced as " + inv.no), h("span", { class: "row-sub" }, M.fmtDate(inv.date))), h("span", { class: "row-amt n" }, M.fmtR(inv.amount)), chev()) : null,
        ro && latest && latest.id === claim.id ? h("button", { type: "button", class: "row rowbtn", id: "next-claim", on: { click: async () => { await QS.nextClaim(job); QS.go("claim/" + job.id); } } },
          h("span", { class: "row-main" }, h("b", null, "Start claim " + (claim.no + 1)), h("span", { class: "row-sub" }, "Carries this claim forward as the previous claims")), chev()) : null),
    ];
    if (claims.length > 1) {
      body.push(U.secH("Claims on this contract", M.pl(claims.length, "claim")));
      body.push(h("div", { class: "card" }, claims.slice().reverse().map((c) => h("a", { class: "row", href: "#claim/" + job.id + "/" + c.no, "aria-current": c.id === claim.id ? "true" : null },
        h("span", { class: "row-main" }, h("b", null, "Claim " + c.no + (c.id === claim.id ? " (this one)" : "")), h("span", { class: "row-sub" }, c.status === "draft" ? "Draft" : "Issued " + M.fmtDate(c.date))),
        c.id === claim.id ? ownDue : h("span", { class: "row-amt n" }, M.fmtR(QS.claimV(job, c).totals.due)), chev()))));
    }
    ownDue.textContent = M.fmtR(v.totals.due);
    body.push(h("p", { class: "note" }, ro ? "This claim is locked as it went out. Start the next claim to carry on."
      : "Enter how far each item is today. The app takes off what was claimed before, so nothing is claimed twice and nothing goes past 100" + M.NB + "%. Issuing locks the claim: nothing leaves this device."));
    totBox.replaceChildren.apply(totBox, totNodes(claim, v));
    return { title: "Claim", sub: QS.join("Claim " + claim.no, job.name), tab: "claim", body: body, bar: barNode(job, claim, v) };
  }

  QS.screens.claim = function (args) {
    if (!args[0]) return list();
    const job = QS.job(args[0]), back = h("a", { class: "back", href: "#claim" }, "\u2039 All contracts");
    if (!job || !job.contract) return { title: "Claim", sub: "", tab: "claim", body: [back, h("div", { class: "card" }, h("p", { class: "empty" }, "That contract is not on this device."))] };
    const claims = QS.claimsOf(job.id), claim = args[1] ? claims.find((c) => String(c.no) === args[1]) : QS.currentClaim(job);
    if (!claim) return { title: "Claim", sub: job.name, tab: "claim", body: [back, h("div", { class: "card" }, h("p", { class: "empty" }, "No claim on this contract yet."),
      U.btn("+ Start claim 1", "addline", async () => { await QS.nextClaim(job); QS.render(); }))] };
    return screen(job, claim);
  };
})();
