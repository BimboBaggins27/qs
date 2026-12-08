/* QS - Today (what needs him, the jobs board) and the job screen. */
(function () {
  "use strict";
  const QS = window.QS, M = window.QSMoney, U = window.QSUI, h = U.h;
  const BOARD = ["On site", "Quoting", "Close-out"];

  function actRow(a) {
    return h("a", { class: "row", href: "#" + a.go },
      h("span", { class: "mark " + (a.alert ? "mark-alert" : "") }),
      h("span", { class: "row-main" }, h("b", null, a.title), h("span", { class: "row-sub" }, a.sub)),
      a.amt ? h("span", { class: "row-amt n" }, a.amt) : null,
      h("span", { class: "chev", "aria-hidden": "true" }, "\u203a"));
  }
  // A job card, as in the approved rough: one figure line and one status line.
  function jobCard(j) {
    const kids = [h("b", { class: "job-n" }, j.name), h("div", { class: "job-s" }, QS.join(j.scope, QS.clientName(j.clientId)))];
    const open = QS.invRows().filter((r) => r.inv.jobId === j.id && r.bal > 0).sort((a, b) => a.dueIn - b.dueIn);
    const quotes = QS.headQuotes(j.id);
    const wk = M.weekTotals(QS.S.slips, QS.weekStart(0)).filter((r) => r.jobId === j.id);
    const loads = wk.reduce((a, r) => a + r.loads, 0), vol = wk.reduce((a, r) => M.r3(a + r.m3), 0);
    const due = (r) => (r.overdue ? "overdue " + M.pl(r.overdue, "day") : r.dueIn === 0 ? "due today" : "due in " + M.pl(r.dueIn, "day"));
    if (j.contract && j.contract.lines.length) {
      const cur = QS.currentClaim(j);
      const t = (cur ? QS.claimV(j, cur) : M.claimView(j.contract, [], { no: 1, status: "draft", pct: {} }, QS.vat())).totals;
      const k = t.contract > 0 ? 100 / t.contract : 0, draft = !!cur && cur.status === "draft";
      kids.push(h("div", { class: "prog" }, h("i", { css: { width: (draft ? t.prev : t.todate) * k + "%" } }), draft ? h("i", { class: "now", css: { width: Math.max(0, t.gross) * k + "%" } }) : null));
      kids.push(h("div", { class: "job-f" }, h("span", null, "Claimed to date " + M.pct(t.todate * k)), h("b", { class: "n" }, M.fmtR(t.todate))));
      kids.push(h("div", { class: "job-x" }, !cur ? "No claim yet" : draft ? (t.gross > 0 ? "Claim " + cur.no + " ready: " + M.fmtR(t.due) + " incl. VAT" : "Claim " + cur.no + " not started") : "Claim " + cur.no + " issued " + M.fmtDay(cur.date)));
    } else if (open.length) {
      const r = open[0];
      kids.push(h("div", { class: "job-f" }, h("span", null, loads ? r.inv.no + ", " + due(r) : QS.join(r.inv.no, r.inv.what)), h("b", { class: "n" }, M.fmtR(r.bal))));
      kids.push(h("div", { class: "job-x" }, loads ? M.pl(loads, "load") + " \u00b7 " + M.fmtQ(vol) + " m\u00b3 logged this week"
        : r.overdue ? h("span", { class: "flag" }, "Overdue " + M.pl(r.overdue, "day")) : (r.dueIn === 0 ? "Due today" : "Due in " + M.pl(r.dueIn, "day"))));
    } else if (quotes.length) {
      const q = quotes[0], t = QS.quoteT(q), draft = q.status === "draft";
      kids.push(h("div", { class: "job-f" }, h("span", null, q.no + (draft ? " draft" : " issued " + M.fmtDay(q.issuedAt)) + ", incl. VAT"), h("b", { class: "n" }, M.fmtR(t.total))));
      kids.push(h("div", { class: "job-x" }, draft ? (t.blockers.length ? t.blockers.join(" \u00b7 ") : "Ready to issue") : "Rev " + q.rev + " issued: start claims or invoice from the quote"));
    } else kids.push(h("div", { class: "job-x" }, loads ? M.pl(loads, "load") + " \u00b7 " + M.fmtQ(vol) + " m\u00b3 logged this week" : "Nothing yet: start with a quote"));
    return h("a", { class: "card job", href: "#job/" + j.id }, kids);
  }

  // ---- new job / edit job
  function jobSheet(job, then) {
    const isNew = !job, j = job || { name: "", scope: "", clientId: null, stage: "Quoting" };
    const f = U.form(isNew ? "New job" : "Edit job", [
      U.fld("Job or site name", U.inp("name", j.name, { autocapitalize: "words", enterkeyhint: "next", placeholder: "Where the work is" })),
      U.fld("Scope", U.inp("scope", j.scope, { enterkeyhint: "next", placeholder: "What the work is" })),
      U.fld("Client", U.inp("client", j.clientId ? QS.clientName(j.clientId) : "", { list: "dl-clients", autocapitalize: "words", enterkeyhint: "done", placeholder: "Who pays" })),
      h("datalist", { id: "dl-clients" }, QS.S.clients.map((c) => h("option", { value: c.name }))),
      U.fld("Stage", U.sel("stage", QS.STAGES.map((s) => ({ v: s, l: s })), j.stage)),
      U.formB(isNew ? "Save job" : "Save"),
    ], async (v) => {
      if (!v.name) { U.toast("Give the job a name"); return false; }
      if (!v.client) { U.toast("Name the client"); return false; }
      const c = await QS.ensureClient(v.client);
      const rec = Object.assign({}, j, { name: v.name, scope: v.scope, clientId: c.id, stage: QS.STAGES.indexOf(v.stage) >= 0 ? v.stage : "Quoting" });
      if (isNew) { rec.id = QS.uid("j"); rec.createdAt = new Date().toISOString(); }
      await QS.save("jobs", rec);
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      if (then) then(rec); else QS.render(true);
      U.toast(isNew ? "Job saved" : "Job updated");
    });
    U.openSheet(f);
  }
  QS.jobSheet = jobSheet;

  QS.screens.today = function () {
    const S = QS.S, today = QS.today(), dayLine = M.fmtDay(today) + " " + today.getFullYear();
    if (QS.isEmpty()) {
      return { title: "Today", sub: dayLine + " \u00b7 nothing here yet", tab: "today", body: [
        h("div", { class: "card first" },
          h("h2", null, "Nothing here yet"),
          h("p", null, "QS keeps your jobs, quotes, claims, load slips and money in one place. Start with a job, or load the demo to look around."),
          h("div", { class: "btn-row" },
            U.btn("New job", "btn btn-primary", () => jobSheet(null, (j) => QS.go("job/" + j.id)), { id: "first-job" }),
            U.btn("Load demo data", "btn btn-ghost", async () => { await QS.loadDemo(); QS.render(); U.toast("Demo data loaded: every name and figure is invented"); }, { id: "first-demo" }))),
        h("p", { class: "note" }, "Your data is stored on this device only. Back up from Settings."),
      ] };
    }
    const acts = QS.actions(), f = QS.ui.jobFilter;
    const done = S.jobs.filter((j) => j.stage === "Done");
    const cols = (f === "All" ? BOARD.concat(done.length ? ["Done"] : []) : [f]);
    const shown = S.jobs.filter((j) => f === "All" || j.stage === f).length;
    const body = [
      h("div", { class: "quick" },
        h("a", { class: "btn btn-primary", href: "#slips/new" }, U.icon("cam"), h("span", null, "Log a load")),
        h("a", { class: "btn btn-ghost", href: "#quote" }, h("span", null, "Quote")),
        h("a", { class: "btn btn-ghost", href: "#claim" }, h("span", null, "Claim"))),
      U.secH("Needs you today", M.pl(acts.length, "item")),
      h("div", { class: "card acts" }, acts.length ? acts.map(actRow) : h("p", { class: "empty" }, "Nothing needs you today.")),
      U.secH("Jobs", M.pl(shown, "job")),
      U.seg(["All"].concat(BOARD), f, (v) => { QS.ui.jobFilter = v; QS.render(true); }, "Stage"),
      h("div", { class: "board " + (f === "All" ? "all" : "") }, cols.map((s) => {
        const js = S.jobs.filter((j) => j.stage === s);
        return h("section", null,
          h("h3", { class: "col-h" }, h("span", null, s), h("span", { class: "count n" }, String(js.length))),
          js.length ? js.map(jobCard) : h("p", { class: "empty" }, "No jobs at this stage."));
      })),
      U.btn("+ New job", "btn btn-ghost btn-wide newjob", () => jobSheet(null, (j) => QS.go("job/" + j.id))),
    ];
    return { title: "Today", sub: dayLine + " \u00b7 " + M.pl(acts.length, "item") + (acts.length === 1 ? " needs you" : " need you"), tab: "today", body: body };
  };

  // ---- one job: its quotes, claims, loads and money
  QS.screens.job = function (args) {
    const j = QS.job(args[0]);
    if (!j) return { title: "Job", sub: "", tab: "today", body: [h("div", { class: "card" }, h("p", { class: "empty" }, "That job is not on this device.")), h("a", { class: "back", href: "#today" }, "\u2039 Today")] };
    const quotes = QS.headQuotes(j.id), claims = QS.claimsOf(j.id), rows = QS.invRows().filter((r) => r.inv.jobId === j.id);
    const wk = M.weekTotals(QS.S.slips, QS.weekStart(0)).filter((r) => r.jobId === j.id), loads = wk.reduce((a, r) => a + r.loads, 0);
    const used = quotes.length || claims.length || rows.length || QS.S.slips.some((s) => s.jobId === j.id) || QS.S.hire.some((x) => x.jobId === j.id);
    const body = [
      h("a", { class: "back", href: "#today" }, "\u2039 Today"),
      h("div", { class: "card doc-h" },
        h("div", null, h("div", { class: "doc-no" }, j.name, U.tag(j.stage, "tag-fill")), h("div", { class: "doc-s" }, QS.join(j.scope, QS.clientName(j.clientId)))),
        U.btn("Edit", "mini", () => jobSheet(j))),
      U.seg(QS.STAGES, j.stage, async (v) => { j.stage = v; await QS.save("jobs", j); QS.render(true); }, "Stage"),

      U.secH("Quotes", quotes.length ? M.pl(quotes.length, "quote") : ""),
      h("div", { class: "card" },
        quotes.length ? quotes.map((q) => {
          const t = QS.quoteT(q);
          return h("a", { class: "row", href: "#quote/" + q.id },
            h("span", { class: "row-main" }, h("b", null, q.no + " \u00b7 Rev " + q.rev), h("span", { class: "row-sub" }, q.status === "draft" ? (t.blockers.length ? "Draft \u00b7 " + t.blockers.join(" \u00b7 ") : "Draft \u00b7 ready to issue") : "Issued " + M.fmtDate(q.issuedAt))),
            h("span", { class: "row-amt n" }, M.fmtR(t.total)), h("span", { class: "chev", "aria-hidden": "true" }, "\u203a"));
        }) : h("p", { class: "empty" }, "No quote yet."),
        U.btn("+ New quote", "addline", async () => { const q = await QS.newQuote(j.id); QS.go("quote/" + q.id); }, { id: "job-new-quote" })),

      U.secH("Claims", claims.length ? M.pl(claims.length, "claim") : ""),
      h("div", { class: "card" },
        j.contract ? h("a", { class: "row", href: "#claim/" + j.id },
          h("span", { class: "row-main" }, h("b", null, "Contract " + M.fmtR(j.contract.lines.reduce((a, l) => M.r2(a + (+l.amount || 0)), 0)) + " excl. VAT"),
            h("span", { class: "row-sub" }, claims.length ? "Claim " + claims[claims.length - 1].no + (claims[claims.length - 1].status === "draft" ? " in draft" : " issued") : "No claim yet")),
          h("span", { class: "chev", "aria-hidden": "true" }, "\u203a"))
          : h("p", { class: "empty" }, "Claims start from an issued quote: open the quote and choose Start claims. Or set the contract up by hand."),
        j.contract ? null : U.btn("+ Set up a contract by hand", "addline", () => QS.contractSheet(j, null))),

      U.secH("Loads and hire", loads ? M.pl(loads, "load") + " this week" : ""),
      h("div", { class: "card" },
        h("a", { class: "row", href: "#slips" }, h("span", { class: "row-main" }, h("b", null, loads ? M.pl(loads, "load") + " logged this week" : "No loads logged this week"),
          h("span", { class: "row-sub" }, M.pl(M.liveSlips(QS.S.slips).filter((s) => s.jobId === j.id).length, "load") + " in all")), h("span", { class: "chev", "aria-hidden": "true" }, "\u203a")),
        U.btn("+ Log a load on this job", "addline", () => QS.slipSheet({ jobId: j.id }))),

      U.secH("Money", rows.length ? M.pl(rows.length, "invoice") : ""),
      h("div", { class: "card" }, rows.length ? rows.map((r) => h("a", { class: "row", href: "#money" },
        h("span", { class: "row-main" }, h("b", null, QS.join(r.inv.no, r.inv.what)), h("span", { class: "row-sub" }, r.bal <= 0 ? "Paid" : r.overdue ? h("span", { class: "flag" }, "Overdue " + M.pl(r.overdue, "day")) : (r.dueIn === 0 ? "Due today" : "Due in " + M.pl(r.dueIn, "day")))),
        h("span", { class: "row-amt n" }, M.fmtR(r.bal > 0 ? r.bal : r.amount)), h("span", { class: "chev", "aria-hidden": "true" }, "\u203a")))
        : h("p", { class: "empty" }, "Nothing invoiced yet. An invoice is made from an issued quote or an issued claim.")),
      used ? h("p", { class: "note" }, "A job with quotes, claims, loads or invoices cannot be removed. Mark it Done instead.")
        : U.btn("Remove this job", "btn btn-ghost btn-wide newjob", async () => {
          if (await U.ask({ title: "Remove this job?", text: "\u201c" + j.name + "\u201d has no quotes, claims, loads or invoices. It will be removed from this device.", ok: "Remove" })) { await QS.remove("jobs", j.id); QS.go("today"); }
        }),
    ];
    return { title: "Job", sub: j.name, tab: "today", body: body };
  };
})();
