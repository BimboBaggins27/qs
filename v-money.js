/* QS - Money: invoices made from an issued quote or claim, payments against them, balance per client, aged list. */
(function () {
  "use strict";
  const QS = window.QS, M = window.QSMoney, U = window.QSUI, h = U.h;
  const AGED = ["Not yet due", "1 to 30 days", "31 to 60 days", "61 to 90 days", "Over 90 days"];
  const chev = () => h("span", { class: "chev", "aria-hidden": "true" }, "\u203a");
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && M.okDate(M.parseDate(s));
  const shortDate = (d) => { d = M.parseDate(d); return M.okDate(d) ? d.getDate() + " " + M.MO[d.getMonth()] + (d.getFullYear() === QS.today().getFullYear() ? "" : " " + String(d.getFullYear()).slice(2)) : "?"; };

  // ---- make an invoice from an issued quote or an issued claim
  QS.invoiceSheet = function (opts) {
    opts = opts || {};
    const today = QS.todayISO(), due = M.isoDate(M.addDays(QS.today(), Math.max(0, Math.round(+QS.cfg("prefs").termsDays || 0))));
    const dates = h("div", { class: "pair" }, U.fld("Invoice date", U.inp("date", today, { type: "date" })), U.fld("Due date", U.inp("due", due, { type: "date" })));
    const okDates = (v) => {
      if (!isDate(v.date) || !isDate(v.due)) { U.toast("Give the invoice date and the due date"); return false; }
      if (v.due < v.date) { U.toast("The due date cannot be before the invoice date"); return false; }
      return true;
    };
    const done = (inv) => { QS.ui.moneyTab = "invoices"; QS.go("money"); U.toast(inv.no + " made for " + M.fmtR(inv.amount) + " incl. VAT"); };
    if (opts.claim) {
      const c = opts.claim, job = opts.job || QS.job(c.jobId), t = QS.claimV(job, c).totals;
      if (c.status !== "issued") { U.toast("Issue the claim first"); return; }
      if (c.invoiceId) { U.toast("This claim is already invoiced"); return; }
      U.openSheet(U.form("Invoice claim " + c.no, [
        h("p", { class: "hint" }, QS.join(job.name, QS.clientName(job.clientId))),
        h("div", { class: "tot plain" }, U.tr("Claim " + c.no + ", net excl. VAT", M.fmtR(t.net)), U.tr(QS.vatLabel(t.vatRate), M.fmtR(t.vat)), U.tr("Invoice total, incl. VAT", M.fmtR(t.due), "big")),
        U.fld("Shown on the invoice as", U.inp("what", "Claim " + c.no, { enterkeyhint: "next" })), dates,
        h("p", { class: "hint" }, "The invoice takes the claim's own figures, to the cent."),
        U.formB("Create invoice"),
      ], async (v) => {
        if (!okDates(v)) return false;
        done(await QS.makeInvoice({ jobId: job.id, what: v.what || "Claim " + c.no, date: v.date, dueDate: v.due, fixed: { net: t.net, vat: t.vat, total: t.due }, source: { type: "claim", id: c.id } }));
      }));
      return;
    }
    if (opts.quote) {
      const q = opts.quote, job = QS.job(q.jobId), t = QS.quoteT(q);
      if (q.status !== "issued") { U.toast("Issue the quote first"); return; }
      const before = QS.S.invoices.filter((i) => i.source && i.source.type === "quote" && i.source.id === q.id).reduce((a, i) => M.r2(a + (+i.net || 0)), 0), left = Math.max(0, M.r2(t.sub - before));
      const amt = U.inp("net", left.toFixed(2), { inputmode: "decimal", enterkeyhint: "next", "aria-label": "Amount excl. VAT" }), out = h("div", { class: "tot plain" });
      const paint = () => { const w = M.withVat(M.num(amt.value), QS.vat()); out.replaceChildren(U.tr(QS.vatLabel(QS.vat()), M.fmtR(w.vat)), U.tr("Invoice total, incl. VAT", M.fmtR(w.total), "big")); };
      amt.addEventListener("input", paint);
      paint();
      U.openSheet(U.form("Invoice from " + q.no, [
        h("p", { class: "hint" }, QS.join(job ? job.name : "", "quote " + M.fmtR(t.sub) + " excl. VAT", before ? "already invoiced " + M.fmtR(before) : "")),
        U.fld("Shown on the invoice as", U.inp("what", q.no + " Rev " + q.rev, { enterkeyhint: "next", placeholder: "For example: Deposit, 20 % of contract" })),
        U.fld("Amount, excl. VAT", h("span", { class: "fld-b" }, h("span", { class: "unit" }, "R"), amt)), out, dates,
        h("p", { class: "hint" }, "For a deposit, enter the deposit amount and say so in the description."),
        U.formB("Create invoice"),
      ], async (v) => {
        const net = M.r2(M.num(v.net));
        if (!(net > 0)) { U.toast("Enter the amount"); return false; }
        if (net > M.r2(left + 0.001)) { U.toast("That is more than is left on the quote: " + M.fmtR(left) + " excl. VAT"); return false; }
        if (!v.what) { U.toast("Say what the invoice is for"); return false; }
        if (!okDates(v)) return false;
        done(await QS.makeInvoice({ jobId: q.jobId, what: v.what, net: net, date: v.date, dueDate: v.due, source: { type: "quote", id: q.id } }));
      }));
      return;
    }
    // No source given: offer what can be invoiced.
    const claims = QS.S.claims.filter((c) => c.status === "issued" && !c.invoiceId && QS.job(c.jobId)), quotes = QS.S.quotes.filter((q) => q.status === "issued" && QS.job(q.jobId));
    U.openSheet(h("div", null, h("h2", null, "New invoice"),
      claims.length || quotes.length ? h("div", { class: "card" },
        claims.map((c) => h("button", { type: "button", class: "row rowbtn", on: { click: () => QS.invoiceSheet({ claim: c }) } },
          h("span", { class: "row-main" }, h("b", null, "Claim " + c.no), h("span", { class: "row-sub" }, QS.jobName(c.jobId))), h("span", { class: "row-amt n" }, M.fmtR(c.snap.totals.due)), chev())),
        quotes.map((q) => h("button", { type: "button", class: "row rowbtn", on: { click: () => QS.invoiceSheet({ quote: q }) } },
          h("span", { class: "row-main" }, h("b", null, q.no + " Rev " + q.rev), h("span", { class: "row-sub" }, QS.jobName(q.jobId))), h("span", { class: "row-amt n" }, M.fmtR(QS.quoteT(q).total)), chev())))
        : h("p", { class: "hint" }, "An invoice is made from an issued quote or an issued claim. There is none to invoice yet."),
      h("div", { class: "form-b" }, U.btn("Close", "btn btn-ghost", U.closeSheet), h("span", null))));
  };

  function paySheet(id) {
    const open = QS.invRows().filter((r) => r.bal > 0).sort((a, b) => a.dueIn - b.dueIn);
    if (!open.length) { U.toast(QS.S.invoices.length ? "Nothing is owed: every invoice is settled" : "There is no invoice to pay yet"); return; }
    const cur = open.find((r) => r.id === id) || open[0];
    const amt = U.inp("amt", cur.bal.toFixed(2), { inputmode: "decimal", enterkeyhint: "next", "aria-label": "Amount received" });
    U.openSheet(U.form("Record payment", [
      U.fld("Invoice", U.sel("inv", open.map((r) => ({ v: r.id, l: QS.join(r.inv.no, QS.clientName(r.inv.clientId), M.fmtR(r.bal)) })), cur.id,
        { on: { change: (e) => { const r = open.find((x) => x.id === e.target.value); if (r) amt.value = r.bal.toFixed(2); } } })),
      U.fld("Amount received", h("span", { class: "fld-b" }, h("span", { class: "unit" }, "R"), amt)),
      U.fld("Bank reference", U.inp("ref", "", { autocapitalize: "characters", enterkeyhint: "done", placeholder: "As it shows on the bank statement" })),
      U.fld("Date received", U.inp("date", QS.todayISO(), { type: "date", max: QS.todayISO() })),
      h("p", { class: "hint" }, "The balance and the statement update at once."),
      U.formB("Save payment"),
    ], async (v) => {
      const r = open.find((x) => x.id === v.inv), a = M.r2(M.num(v.amt));
      if (!r) return false;
      if (!(a > 0)) { U.toast("Enter the amount received"); return false; }
      if (a > r.bal) { U.toast("That is more than the balance of " + M.fmtR(r.bal)); return false; }
      if (!isDate(v.date) || v.date > QS.todayISO()) { U.toast("Give the date it was received"); return false; }
      await QS.save("payments", { id: QS.uid("p"), invoiceId: r.id, date: v.date, ref: v.ref.toUpperCase() || "NO REFERENCE", amount: a, createdAt: new Date().toISOString() });
      QS.render(true);
      U.toast("Payment of " + M.fmtR(a) + " recorded against " + r.inv.no);
    }));
  }
  QS.paySheet = paySheet;

  function invStatus(r) {
    if (r.bal <= 0) return U.tag("Paid");
    if (r.overdue) return U.tag("Overdue " + M.pl(r.overdue, "day"), "tag-alert");
    return U.tag((r.paid > 0 ? "Part paid \u00b7 " : "") + (r.dueIn === 0 ? "Due today" : "Due in " + M.pl(r.dueIn, "day")), "tag-thin");
  }
  // Balance and ageing for every client that has been invoiced.
  QS.clientBalances = function () {
    const rows = QS.invRows(), by = new Map();
    for (const r of rows) { const k = r.inv.clientId || ""; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
    return Array.from(by.entries()).map((e) => ({ clientId: e[0], name: QS.clientName(e[0]), rows: e[1], aged: M.aged(e[1]),
      bal: e[1].reduce((a, r) => M.r2(a + r.bal), 0), invoiced: e[1].reduce((a, r) => M.r2(a + r.amount), 0), paid: e[1].reduce((a, r) => M.r2(a + r.paid), 0) }))
      .sort((a, b) => b.bal - a.bal || a.name.localeCompare(b.name));
  };

  QS.screens.money = function () {
    const S = QS.S, rows = QS.invRows(), t = M.moneyTotals(rows, S.payments, QS.today()), tab = QS.ui.moneyTab;
    let body;
    if (tab === "invoices") {
      const sorted = rows.slice().sort((a, b) => (a.bal <= 0) - (b.bal <= 0) || a.dueIn - b.dueIn);
      body = [h("div", { class: "card" }, sorted.length ? sorted.map((r) => h("div", { class: "inv", data: { id: r.id } },
        h("div", { class: "inv-t" }, QS.join(r.inv.no, QS.jobName(r.inv.jobId))), h("div", { class: "inv-a n" }, M.fmtR(r.amount)),
        h("div", { class: "inv-s" }, QS.join(r.inv.what, M.fmtDate(r.inv.date))), h("div", { class: "inv-b n" }, r.bal > 0 ? "balance " + M.fmtR(r.bal) : "settled"),
        h("div", { class: "inv-f" }, invStatus(r), r.bal > 0 ? U.btn("Record payment", "mini", () => paySheet(r.id), { data: { act: "pay" } }) : null)))
        : h("p", { class: "empty" }, "Nothing invoiced yet. An invoice is made from an issued quote or an issued claim."),
        U.btn("+ New invoice", "addline", () => QS.invoiceSheet(), { id: "new-invoice" }))];
    } else if (tab === "payments") {
      const ps = S.payments.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      body = [h("div", { class: "card" }, ps.length ? ps.map((p) => {
        const inv = S.invoices.find((i) => i.id === p.invoiceId);
        return h("div", { class: "row" }, h("span", { class: "mark" }), h("span", { class: "row-main" }, h("b", null, p.ref || "NO REFERENCE"),
          h("span", { class: "row-sub" }, M.fmtDate(p.date) + " \u00b7 allocated to " + (inv ? inv.no : "an invoice no longer on file"))), h("span", { class: "row-amt n" }, M.fmtR(p.amount)));
      }) : h("p", { class: "empty" }, "No payments recorded yet."))];
    } else if (tab === "statement") {
      const clients = S.clients.filter((c) => S.invoices.some((i) => i.clientId === c.id));
      if (!clients.some((c) => c.id === QS.ui.stClient)) QS.ui.stClient = clients.length ? clients[0].id : "";
      const st = M.statement(S.invoices.filter((i) => i.clientId === QS.ui.stClient), S.payments);
      body = [clients.length ? U.sel("stClient", clients.map((c) => ({ v: c.id, l: c.name })), QS.ui.stClient, { class: "sel", "aria-label": "Client", on: { change: (e) => { QS.ui.stClient = e.target.value; QS.render(true); } } }) : null,
        h("div", { class: "card led-wrap" }, h("table", { class: "led" },
          h("thead", null, h("tr", null, h("th", null, "Date"), h("th", null, "Document"), h("th", { class: "n" }, "Amount"), h("th", { class: "n" }, "Balance"))),
          h("tbody", null, st.rows.length ? st.rows.map((x) => h("tr", null, h("td", { class: "n" }, shortDate(x.date)), h("td", null, x.doc, h("div", { class: "row-sub" }, x.note)),
            h("td", { class: "n" }, M.fmtR(x.amt)), h("td", { class: "n" }, M.fmtR(x.bal)))) : h("tr", null, h("td", { colspan: 4 }, "Nothing invoiced yet.")),
            h("tr", { class: "close" }, h("td", { colspan: 3 }, "Balance owing at " + M.fmtDate(QS.today())), h("td", { class: "n" }, M.fmtR(st.close))))))];
    } else {
      const cb = QS.clientBalances();
      body = [h("div", { class: "card" }, cb.length ? cb.map((c) => h("div", { class: "inv", data: { client: c.clientId } },
        h("div", { class: "inv-t" }, c.name), h("div", { class: "inv-a n" }, M.fmtR(c.bal)),
        h("div", { class: "inv-s" }, QS.join(M.pl(c.rows.length, "invoice"), "invoiced " + M.fmtR(c.invoiced), "received " + M.fmtR(c.paid))), h("div", { class: "inv-b n" }, c.bal > 0 ? "owing" : "settled"),
        h("div", { class: "inv-f ages" }, c.bal > 0 ? c.aged.map((a, i) => (a > 0 ? U.tag(AGED[i] + " " + M.fmtR(a), i ? "tag-alert" : "tag-thin") : null)) : U.tag("Nothing owing"))))
        : h("p", { class: "empty" }, "No client has been invoiced yet.")),
        h("p", { class: "note" }, "Ageing counts the days past each invoice's due date.")];
    }
    const top = [
      h("div", { class: "sum-wrap" },
        h("div", { class: "card sum" }, h("div", { class: "sum-l" }, "Owed to you"), h("div", { class: "sum-b n", id: "owed" }, M.fmtR(t.out)),
          h("div", { class: "sum-2" }, h("div", null, h("span", null, "Overdue"), h("b", { class: "n " + (t.overdue > 0 ? "flag" : "") }, M.fmtR(t.overdue))),
            h("div", null, h("span", null, "Received, last 30 days"), h("b", { class: "n" }, M.fmtR(t.recent))))),
        h("div", { class: "card sum" }, h("div", { class: "sum-l" }, "Age of what is owed"),
          h("div", { class: "aged five" }, t.aged.map((a, i) => h("div", { class: i > 0 && a > 0 ? "hot" : "" }, h("span", null, AGED[i]), h("b", { class: "n", title: M.fmtR(a) }, M.fmtR(a))))),
          h("p", { class: "hint" }, "Invoiced " + M.fmtR(t.invoiced) + " \u00b7 received " + M.fmtR(t.paid)))),
      h("div", { class: "seg-top" }, U.seg([{ v: "invoices", l: "Invoices" }, { v: "payments", l: "Payments" }, { v: "statement", l: "Statement" }, { v: "clients", l: "Clients" }], tab, (v) => { QS.ui.moneyTab = v; QS.render(true); }, "Money view")),
    ];
    const bar = [h("div", { class: "bar-in" }, h("div", { class: "bar-fig" }, h("span", null, "Owed to you"), h("b", { class: "n" }, M.fmtR(t.out))),
      U.btn("Record payment", "btn btn-primary", () => paySheet(), { id: "record-payment" }))];
    return { title: "Money", sub: "Invoices, payments, statements", tab: "money", body: top.concat(body), bar: bar };
  };
})();
