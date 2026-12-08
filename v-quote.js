/* QS - Quote: sections and lines, live totals, margin check, rate-to-confirm gate, revisions. */
(function () {
  "use strict";
  const QS = window.QS, M = window.QSMoney, U = window.QSUI, h = U.h;
  const chev = () => h("span", { class: "chev", "aria-hidden": "true" }, "\u203a");
  const pctT = (v) => (+(+v).toFixed(1)) + M.NB + "%";
  const UNITS = ["m\u00b2", "m", "m\u00b3", "no", "item", "load", "week", "day", "hour", "sum"];
  const SOURCES = ["Measured on site", "Drawing ", "Supplier quote", "Programme", "Allowance", "ASSUMED"];
  const assumed = (l) => !l.src || /assum/i.test(l.src);

  function statusTag(q) {
    if (q.status === "draft") return U.tag("Draft \u00b7 Rev " + q.rev, "tag-fill");
    if (q.status === "issued") return U.tag("Issued \u00b7 Rev " + q.rev, "tag-fill");
    return U.tag("Superseded \u00b7 Rev " + q.rev, "tag-thin");
  }

  // ---- list of quotes
  function newQuoteFlow() {
    const jobs = QS.S.jobs.filter((j) => j.stage !== "Done");
    const make = async (jobId) => { const q = await QS.newQuote(jobId); QS.go("quote/" + q.id); };
    if (!jobs.length) { U.toast("A quote belongs to a job: add the job first"); QS.jobSheet(null, (j) => make(j.id)); return; }
    U.openSheet(U.form("New quote", [
      U.fld("Job", U.sel("job", jobs.map((j) => ({ v: j.id, l: QS.join(j.name, QS.clientName(j.clientId)) })), jobs[0].id)),
      h("p", { class: "hint" }, "The quote takes the next number. Its rates stay flagged until you confirm them."),
      U.formB("Start quote"),
    ], (v) => { make(v.job); }));
  }
  function list() {
    const heads = QS.headQuotes();
    const body = [
      heads.length ? h("div", { class: "card" }, heads.map((q) => {
        const t = QS.quoteT(q), draft = q.status === "draft";
        return h("a", { class: "row", href: "#quote/" + q.id },
          h("span", { class: "mark " + (draft && (t.nConfirm || t.nLoss) ? "mark-alert" : "") }),
          h("span", { class: "row-main" }, h("b", null, q.no + " \u00b7 Rev " + q.rev + " \u00b7 " + (draft ? "Draft" : "Issued")),
            h("span", { class: "row-sub" }, QS.join(QS.jobName(q.jobId), QS.clientOfJob(q.jobId))),
            draft && t.blockers.length ? h("span", { class: "row-sub" }, "Cannot issue: " + t.blockers.join(" \u00b7 ")) : null),
          h("span", { class: "row-amt n" }, M.fmtR(t.total)), chev());
      })) : h("div", { class: "card" }, h("p", { class: "empty" }, "No quotes yet. A quote belongs to a job.")),
      U.btn("+ New quote", "btn btn-ghost btn-wide newjob", newQuoteFlow, { id: "new-quote" }),
      h("p", { class: "note" }, "Amounts are the totals incl. VAT. A quote is issued from its own screen once every rate is confirmed and no line sells below cost."),
    ];
    return { title: "Quote", sub: heads.length ? M.pl(heads.length, "quote") : "No quotes yet", tab: "quote", body: body };
  }

  // ---- line and section sheets
  function lineSheet(q, sec, line) {
    const isNew = !line, l = line || { desc: "", unit: "m\u00b2", qty: 0, src: "", rate: 0, cost: null, confirm: true };
    const f = U.form(isNew ? "Add line" : "Edit line", [
      U.fld("Description", U.inp("desc", l.desc, { enterkeyhint: "next", autocapitalize: "sentences" })),
      h("div", { class: "pair" },
        U.fld("Quantity", U.inp("qty", isNew ? "" : String(+l.qty || 0), { inputmode: "decimal", enterkeyhint: "next" })),
        U.fld("Unit", U.inp("unit", l.unit, { list: "dl-units", autocapitalize: "none", enterkeyhint: "next" }))),
      h("datalist", { id: "dl-units" }, UNITS.map((u) => h("option", { value: u }))),
      U.fld("Quantity from (drawing, measure, document)", U.inp("src", l.src, { list: "dl-src", enterkeyhint: "next", placeholder: "Where the quantity comes from" })),
      h("datalist", { id: "dl-src" }, SOURCES.map((s) => h("option", { value: s }))),
      h("div", { class: "pair" },
        U.fld("Rate, excl. VAT", U.boxed("rate", isNew ? "" : (+l.rate || 0).toFixed(2), "R", true, { enterkeyhint: "next" })),
        U.fld("Cost per unit", U.boxed("cost", l.cost == null || l.cost === "" ? "" : (+l.cost).toFixed(2), "R", true, { placeholder: "not entered" }))),
      U.check("confirm", "The rate is still to be confirmed", l.confirm),
      h("p", { class: "hint" }, "A rate to confirm blocks the issue button. So does a rate below the cost. With no cost entered the margin of the line is not checked."),
      U.formB(isNew ? "Add line" : "Save line"),
      isNew ? null : U.btn("Delete this line", "btn btn-ghost btn-wide del", async () => {
        sec.lines = sec.lines.filter((x) => x.id !== l.id);
        await QS.save("quotes", q); U.closeSheet(); QS.render(true);
      }),
    ], async (v) => {
      if (!v.desc) { U.toast("Describe the line"); return false; }
      Object.assign(l, { desc: v.desc, unit: v.unit || "item", qty: M.num(v.qty), src: v.src, rate: M.r2(M.num(v.rate)), cost: v.cost === "" ? null : M.r2(M.num(v.cost)), confirm: v.confirm });
      if (isNew) { l.id = QS.uid("l"); sec.lines.push(l); }
      await QS.save("quotes", q);
      QS.render(true);
    });
    U.openSheet(f);
  }
  function sectionSheet(q, sec) {
    const isNew = !sec;
    U.openSheet(U.form(isNew ? "Add section" : "Section", [
      U.fld("Section name", U.inp("name", isNew ? "" : sec.name, { autocapitalize: "sentences", enterkeyhint: "done", placeholder: "For example: Paint" })),
      U.formB(isNew ? "Add section" : "Save"),
      isNew || sec.lines.length ? null : U.btn("Delete this empty section", "btn btn-ghost btn-wide del", async () => {
        q.sections = q.sections.filter((s) => s.id !== sec.id); await QS.save("quotes", q); U.closeSheet(); QS.render(true);
      }),
    ], async (v) => {
      if (!v.name) { U.toast("Name the section"); return false; }
      if (isNew) q.sections.push({ id: QS.uid("s"), name: v.name, lines: [] }); else sec.name = v.name;
      await QS.save("quotes", q);
      QS.render(true);
    }));
  }
  function detailsSheet(q) {
    const revs = QS.revsOf(q);
    U.openSheet(U.form("Quote details", [
      U.fld("Quote date", U.inp("date", q.date, { type: "date" })),
      U.fld("Notes printed under the totals", h("textarea", { name: "notes", rows: 4 }, q.notes || "")),
      U.formB("Save"),
      U.btn(revs.length > 1 ? "Delete this draft revision" : "Delete this draft quote", "btn btn-ghost btn-wide del", async () => {
        if (!await U.ask({ title: "Delete " + q.no + " Rev " + q.rev + "?", text: "The draft and its lines are removed from this device. Issued revisions are kept.", ok: "Delete" })) return;
        await QS.remove("quotes", q.id);
        const left = revs.filter((o) => o.id !== q.id)[0];
        QS.go(left ? "quote/" + left.id : "quote");
      }),
    ], async (v) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(v.date)) q.date = v.date;
      q.notes = v.notes;
      await QS.save("quotes", q);
      QS.render(true);
    }));
  }
  // Retention and deposit for the contract. Asked for, never assumed.
  QS.contractSheet = function (job, quote) {
    const c = job.contract, lines = c ? c.lines : (quote ? QS.contractFromQuote(quote) : []);
    const total = lines.reduce((a, l) => M.r2(a + (+l.amount || 0)), 0), claimed = QS.claimsOf(job.id).some((x) => x.status === "issued");
    U.openSheet(U.form(c ? "Contract settings" : "Set up the contract", [
      h("p", { class: "hint" }, quote && !c ? M.pl(lines.length, "item") + " from " + quote.no + " Rev " + quote.rev + ", contract " + M.fmtR(total) + " excl. VAT."
        : c ? "Contract " + M.fmtR(total) + " excl. VAT." : "Add the contract items on the claim screen after this."),
      U.fld("Retention held on each claim", U.boxed("ret", c ? String(+c.retentionPct || 0) : "", "%", false, { placeholder: "0 if none", "aria-label": "Retention percent" })),
      U.fld("Deposit paid up front, excl. VAT", U.boxed("dep", c && c.deposit ? (+c.deposit).toFixed(2) : "", "R", true, { placeholder: "none" })),
      h("p", { class: "hint" }, "A deposit is recovered in step with the work claimed: the same share of the deposit as the share of the contract that is done." +
        (claimed ? " A change here applies from the next claim on; claims already issued stay as they went out." : "")),
      U.formB(c ? "Save" : "Start claims"),
    ], async (v) => {
      if (v.ret === "" || !/^\d+([.,]\d+)?$/.test(v.ret)) { U.toast("Enter the retention %, or 0 if there is none"); return false; }
      const ret = M.num(v.ret), dep = M.r2(M.num(v.dep));
      if (ret > 100) { U.toast("Retention cannot pass 100 %"); return false; }
      if (lines.length && dep > total) { U.toast("The deposit cannot be more than the contract"); return false; }
      if (c) { c.retentionPct = ret; c.deposit = dep; await QS.save("jobs", job); QS.render(true); }
      else { await QS.startContract(job, lines, ret, dep, quote ? quote.id : null); QS.go("claim/" + job.id); }
    }));
  };

  // ---- the quote itself
  function totNodes(q, t) {
    const target = QS.quoteTarget(q);
    return [
      h("div", { class: "card tot" }, h("h3", null, "Quote total"),
        U.tr("Subtotal, excl. VAT", M.fmtR(t.sub), "sub"), U.tr(QS.vatLabel(QS.quoteVat(q)), M.fmtR(t.vat)), U.tr("Total, incl. VAT", M.fmtR(t.total), "big")),
      h("div", { class: "card tot" }, h("h3", null, "Margin check"),
        U.tr("Cost of the costed lines", M.fmtR(t.cost)), U.tr("Price of the costed lines", M.fmtR(t.sell)),
        U.tr("Margin " + M.pct(t.margin * 100) + " against a " + pctT(target * 100) + " target", M.fmtR(t.profit), "sub"),
        t.nConfirm ? U.tr(M.pl(t.nConfirm, "line") + " at rates to confirm, not in the margin", M.fmtR(t.amtConfirm), "warn") : null,
        t.nNoCost ? U.tr(M.pl(t.nNoCost, "line") + " with no cost entered, not in the margin", M.fmtR(t.amtNoCost), "warn") : null,
        t.nLoss ? U.tr(M.pl(t.nLoss, "line") + " priced below cost", "fix before issue", "warn") : null,
        t.nThin ? U.tr(M.pl(t.nThin, "line") + " under target", "your call") : null),
    ];
  }
  function barNode(q, t) {
    const fig = h("div", { class: "bar-fig" }, h("span", null, "Total, incl. VAT"), h("b", { class: "n" }, M.fmtR(t.total)));
    if (q.status !== "draft") return [h("div", { class: "bar-in" }, fig, h("a", { class: "btn btn-primary", href: "#print/quote/" + q.id }, "Print / PDF"))];
    return [
      t.blockers.length ? h("p", { class: "bar-why", id: "issue-why" }, "Cannot issue: " + t.blockers.join(" \u00b7 ")) : null,
      h("div", { class: "bar-in" }, fig, U.btn("Issue quote", "btn btn-primary", async () => {
        if (await QS.issueQuote(q)) { QS.render(true); U.toast(q.no + " Rev " + q.rev + " issued and locked. Print it to PDF and send it yourself."); }
      }, { id: "issue", disabled: t.blockers.length > 0, "aria-describedby": t.blockers.length ? "issue-why" : null })),
    ];
  }
  function editor(q) {
    const ro = q.status !== "draft", target = QS.quoteTarget(q), totBox = h("div", { class: "two", id: "q-tot" }), secTot = [], ownTotal = h("span", { class: "row-amt n" });
    const refresh = () => {
      const t = QS.quoteT(q);
      ownTotal.textContent = M.fmtR(t.total);
      totBox.replaceChildren.apply(totBox, totNodes(q, t));
      secTot.forEach((n, i) => { n.textContent = M.fmtR(t.sections[i]); });
      QS.setBar(barNode(q, t));
    };
    const chkNodes = (l, x, patch) => {
      if (x.st === "confirm") return [U.tag("Rate: to confirm", "tag-confirm"), ro ? null : U.btn("Confirm rate", "mini", () => {
        l.confirm = false; QS.saveSoon("quotes", q); patch(); refresh(); U.toast("Rate confirmed: the margin check now runs on it");
      }, { data: { act: "confirm" } })];
      if (x.st === "nocost") return [U.tag("No cost", "tag-thin"), h("span", { class: "chk-s" }, "margin not checked")];
      const c = h("span", { class: "chk-s n" }, "cost " + M.fmtR(l.cost));
      if (x.st === "loss") return [U.tag("Loss " + M.fmtR(x.profit), "tag-loss"), c];
      if (x.st === "thin") return [U.tag("Thin " + M.pct(x.margin * 100), "tag-thin"), c];
      return [U.tag("OK " + M.pct(x.margin * 100)), c];
    };
    const lineRow = (sec, l) => {
      const x0 = M.quoteLine(l, target), amt = h("div", { class: "ql-amt n" }, M.fmtR(x0.amt)), chk = h("div", { class: "ql-chk" });
      const src = h("span", { class: "src " + (assumed(l) ? "src-a" : "") }, "Qty from: " + (l.src || "not stated"));
      const io = (name, value, label, set) => h("input", { inputmode: "decimal", enterkeyhint: "done", autocomplete: "off", value: value, "aria-label": label, readonly: ro, data: { in: name },
        on: { input: (e) => { if (ro) return; set(M.num(e.target.value)); patch(); refresh(); QS.saveSoon("quotes", q); } } });
      const row = h("div", { class: "ql st-" + x0.st, data: { id: l.id } },
        ro ? h("div", { class: "ql-desc" }, l.desc || "No description", src)
          : h("button", { type: "button", class: "ql-desc ql-edit", on: { click: () => lineSheet(q, sec, l) } }, l.desc || "Describe this line", src),
        h("label", { class: "ql-qty" }, h("span", { class: "fld-l" }, "Qty"), h("span", { class: "fld-b" + (ro ? " ro" : "") },
          io("qty", String(+l.qty || 0), "Quantity", (v) => { l.qty = v; }), h("span", { class: "unit" }, l.unit))),
        h("label", { class: "ql-rate" }, h("span", { class: "fld-l" }, "Rate"), h("span", { class: "fld-b" + (ro ? " ro" : "") },
          h("span", { class: "unit" }, "R"), io("rate", (+l.rate || 0).toFixed(2), "Rate in rand", (v) => { l.rate = M.r2(v); }))),
        amt, chk);
      function patch() {
        const x = M.quoteLine(l, target);
        row.className = "ql st-" + x.st; amt.textContent = M.fmtR(x.amt);
        chk.replaceChildren.apply(chk, chkNodes(l, x, patch).filter(Boolean));
      }
      patch();
      return row;
    };
    const revs = QS.revsOf(q), job = QS.job(q.jobId), t0 = QS.quoteT(q);
    const body = [
      h("a", { class: "back", href: "#quote" }, "\u2039 All quotes"),
      h("div", { class: "card doc-h" },
        h("div", null, h("div", { class: "doc-no" }, q.no, statusTag(q)), h("div", { class: "doc-s" }, QS.join(QS.jobName(q.jobId), QS.clientOfJob(q.jobId)))),
        h("div", { class: "doc-m" }, "Prices excl. VAT \u00b7 target margin " + pctT(target * 100), ro ? null : [" ", U.btn("Details", "mini", () => detailsSheet(q))])),
      q.legacy ? h("p", { class: "note" }, q.notes) : null,
      q.legacy && q.legacyTotal != null && M.r2(q.legacyTotal) !== t0.sub && q.status === "draft"
        ? h("p", { class: "note flag" }, "The previous version showed " + M.fmtR(q.legacyTotal) + " excl. VAT for this quote. Check the difference before issuing.") : null,
      h("div", { class: "thead q" }, h("span", null, "Description"), h("span", { class: "r" }, "Qty"), h("span", { class: "r" }, "Rate"), h("span", { class: "r" }, "Amount"), h("span", null, "Margin check")),
    ];
    q.sections.forEach((s, i) => {
      const tot = h("b", null, M.fmtR(t0.sections[i]));
      secTot.push(tot);
      body.push(h("div", { class: "sec-h" }, ro ? h("h2", null, s.name) : h("h2", null, h("button", { type: "button", class: "sec-edit", on: { click: () => sectionSheet(q, s) } }, s.name)), h("span", { class: "n" }, tot)));
      body.push(h("div", { class: "card lines" }, s.lines.map((l) => lineRow(s, l)),
        !s.lines.length && ro ? h("p", { class: "empty" }, "No lines.") : null,
        ro ? null : U.btn("+ Add line", "addline", () => lineSheet(q, s, null), { data: { act: "addline" } })));
    });
    if (!ro) body.push(U.btn("+ Add section", "btn btn-ghost btn-wide newjob", () => sectionSheet(q, null)));
    body.push(totBox);
    if (ro) {
      const invoiced = QS.S.invoices.filter((i) => i.source && i.source.type === "quote" && i.source.id === q.id);
      body.push(U.secH("Next", ""));
      body.push(h("div", { class: "card" },
        h("a", { class: "row", href: "#print/quote/" + q.id }, h("span", { class: "row-main" }, h("b", null, "Print or save as PDF"), h("span", { class: "row-sub" }, "House layout, prices only: no costs or margins")), chev()),
        q.status === "issued" ? h("button", { type: "button", class: "row rowbtn", id: "q-revise", on: { click: async () => { const n = await QS.reviseQuote(q); QS.go("quote/" + n.id); } } },
          h("span", { class: "row-main" }, h("b", null, "Revise"), h("span", { class: "row-sub" }, "Starts Rev " + (revs[0].rev + (revs[0].status === "draft" ? 0 : 1)) + " as a draft. This revision stays as issued.")), chev()) : null,
        q.status === "issued" && job ? h("button", { type: "button", class: "row rowbtn", id: "q-invoice", on: { click: () => QS.invoiceSheet({ quote: q }) } },
          h("span", { class: "row-main" }, h("b", null, "Create an invoice"), h("span", { class: "row-sub" }, invoiced.length ? M.pl(invoiced.length, "invoice") + " made from this quote so far" : "The full amount, or a deposit")), chev()) : null,
        q.status === "issued" && job ? h("button", { type: "button", class: "row rowbtn", id: "q-claims", on: { click: () => { if (job.contract) QS.go("claim/" + job.id); else QS.contractSheet(job, q); } } },
          h("span", { class: "row-main" }, h("b", null, job.contract ? "Open the claims" : "Start claims"), h("span", { class: "row-sub" }, job.contract ? "The contract is set up" : "Turns the priced lines into the contract items")), chev()) : null));
    }
    if (revs.length > 1) {
      body.push(U.secH("Revisions", M.pl(revs.length, "revision")));
      body.push(h("div", { class: "card" }, revs.map((o) => h("a", { class: "row", href: "#quote/" + o.id, "aria-current": o.id === q.id ? "true" : null },
        h("span", { class: "row-main" }, h("b", null, "Rev " + o.rev + (o.id === q.id ? " (this one)" : "")), h("span", { class: "row-sub" }, o.status === "draft" ? "Draft" : (o.status === "issued" ? "Issued " : "Superseded, issued ") + M.fmtDate(o.issuedAt))),
        o.id === q.id ? ownTotal : h("span", { class: "row-amt n" }, M.fmtR(QS.quoteT(o).total)), chev()))));
    }
    ownTotal.textContent = M.fmtR(t0.total);
    body.push(h("p", { class: "note" }, ro ? "This revision is locked. To change it, start a revision."
      : "A line whose rate is not confirmed, or that sells below cost, blocks the issue button. Every quantity names where it came from; ASSUMED or missing is underlined. Tap a description to edit the line."));
    totBox.replaceChildren.apply(totBox, totNodes(q, t0));
    return { title: "Quote", sub: QS.join(q.no, QS.jobName(q.jobId)), tab: "quote", body: body, bar: barNode(q, t0) };
  }

  QS.screens.quote = function (args) {
    if (!args[0]) return list();
    const q = QS.S.quotes.find((x) => x.id === args[0]);
    if (!q) return { title: "Quote", sub: "", tab: "quote", body: [h("a", { class: "back", href: "#quote" }, "\u2039 All quotes"), h("div", { class: "card" }, h("p", { class: "empty" }, "That quote is not on this device."))] };
    return editor(q);
  };
})();
