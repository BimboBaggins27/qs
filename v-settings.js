/* QS - Settings: company details, VAT and margin, backup and restore, screen lock, demo data, previous version. */
(function () {
  "use strict";
  const QS = window.QS, M = window.QSMoney, R = window.QSRecords, U = window.QSUI, h = U.h;
  const LOGO = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/;
  QS.logoOk = (s) => typeof s === "string" && s.length < 400000 && LOGO.test(s);
  let withPhotos = true;

  // A form that lives on the page (not in the sheet). submit(values) saves.
  function sform(kids, submit, cls) {
    const f = h("form", { novalidate: true, class: cls || "card set", on: { submit: (e) => {
      e.preventDefault();
      const v = {};
      for (const el of f.elements) if (el.name) v[el.name] = el.type === "checkbox" ? el.checked : el.value.trim();
      submit(v, f);
    } } }, kids);
    return f;
  }
  const save = (label) => h("div", { class: "btn-row" }, h("button", { type: "submit", class: "btn btn-primary" }, label));
  const pctOk = (s) => /^\d+([.,]\d+)?$/.test(s) && M.num(s) <= 100;

  async function doBackup() {
    try {
      const b = await QS.backup(withPhotos), name = "qs-backup-" + QS.todayISO() + (withPhotos ? "" : "-no-photos") + ".json";
      U.download(name, JSON.stringify(b), "application/json");
      QS.render(true);
      U.toast("Backup saved as " + name + ". Keep it somewhere other than this device.", 5000);
    } catch (e) { QS.fail(e); }
  }
  async function doRestore(file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch (e) { U.toast("That file is not a QS backup."); return; }
    const chk = R.checkBackup(data);
    if (!chk.ok) { U.toast(chk.error, 5000); return; }
    const c = chk.counts, what = QS.join(M.pl(c.jobs, "job"), M.pl(c.quotes, "quote"), M.pl(c.claims, "claim"), M.pl(c.slips, "load"), M.pl(c.invoices, "invoice"), M.pl(c.photos, "photo"));
    const yes = await U.ask({ title: "Restore this backup?", ok: "Restore",
      text: "Backup of " + M.fmtDate(data.exportedAt) + ": " + what + ". Everything now in QS on this device is replaced by it." + (QS.isEmpty() ? "" : " Download a backup of the current data first if you may want it back.") });
    if (!yes) return;
    const r = await QS.restore(data);
    if (!r.ok) { U.toast(r.error, 5000); return; }
    QS.render();
    U.toast("Restored: " + what, 5000);
  }

  QS.screens.settings = function () {
    const co = QS.cfg("company"), p = QS.cfg("prefs"), n = QS.cfg("counters"), meta = QS.cfg("meta"), empty = QS.isEmpty();
    const persisted = h("span", null, "checking\u2026");
    if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then((ok) => { persisted.textContent = ok ? "yes" : "not yet"; }).catch(() => { persisted.textContent = "unknown"; });
    else persisted.textContent = "this browser does not say";
    const restoreIn = h("input", { type: "file", accept: "application/json,.json", hidden: true, id: "restore-file", on: { change: (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) doRestore(f); } } });
    const logoBox = h("div", { class: "logo-box" }, QS.logoOk(co.logo) ? h("img", { src: co.logo, alt: "Company logo" }) : "No logo");
    const logoIn = h("input", { type: "file", accept: "image/png,image/jpeg", hidden: true, on: { change: async (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!f) return;
      try {
        const pic = await QS.compress(f, 480), url = pic.canvas.toDataURL("image/jpeg", 0.88);
        if (!QS.logoOk(url)) throw new Error("That picture is too large for a logo.");
        await QS.setCfg("company", Object.assign(QS.cfg("company"), { logo: url }));
        QS.render(true); U.toast("Logo saved");
      } catch (err) { U.toast(err && err.message ? err.message : "That file is not a picture."); }
    } } });

    const body = [
      h("div", { class: "verdict keep", id: "device-only" }, "Your data is stored on this device only. Back up from here.",
        h("span", null, "No account and no server: nothing in QS is sent anywhere. If this device is lost or the browser's data is cleared, a backup file is the only copy.")),

      U.secH("Backup", meta.lastBackupAt ? "last " + M.fmtDate(meta.lastBackupAt) : "never backed up"),
      h("div", { class: "card set" },
        h("label", { class: "chk" }, h("input", { type: "checkbox", checked: withPhotos, id: "bk-photos", on: { change: (e) => { withPhotos = e.target.checked; } } }), h("span", null, "Include the slip photos (a larger file)")),
        h("div", { class: "btn-row" }, U.btn("Download backup", "btn btn-primary", doBackup, { id: "bk-download" }),
          h("label", { class: "btn btn-ghost", for: "restore-file", id: "bk-restore" }, "Restore from a backup"), restoreIn),
        h("p", { class: "hint" }, "One JSON file with everything: jobs, clients, quotes, claims, slips, hire, invoices, payments and settings. The screen-lock PIN is not in it. Restoring replaces what is on this device."),
        h("p", { class: "hint" }, "Protected from automatic clearing by the browser: ", persisted, ". ",
          navigator.storage && navigator.storage.persist ? U.btn("Ask the browser", "linkbtn", async () => { const ok = await navigator.storage.persist().catch(() => false); persisted.textContent = ok ? "yes" : "not granted: install the app to the home screen, then ask again"; }) : null)),

      U.secH("Company", ""),
      sform([
        U.fld("Company name", U.inp("name", co.name, { autocapitalize: "words" })),
        h("div", { class: "pair" }, U.fld("Registration number", U.inp("regNo", co.regNo)), U.fld("VAT number", U.inp("vatNo", co.vatNo, { inputmode: "numeric" }))),
        U.fld("Address", U.inp("address", co.address)),
        h("div", { class: "pair" }, U.fld("Phone", U.inp("phone", co.phone, { inputmode: "tel" })), U.fld("E-mail", U.inp("email", co.email, { inputmode: "email", autocapitalize: "none" }))),
        U.fld("Conditions printed on every quote", h("textarea", { name: "conditions", rows: 5 }, co.conditions || "")),
        h("div", { class: "f" }, h("span", null, "Logo on printed documents"), h("div", { class: "logo-row" }, logoBox,
          h("label", { class: "mini pick" }, logoIn, "Choose a logo"), QS.logoOk(co.logo) ? U.btn("Remove", "mini", async () => { await QS.setCfg("company", Object.assign(QS.cfg("company"), { logo: "" })); QS.render(true); }) : null)),
        save("Save company details"),
      ], async (v) => { await QS.setCfg("company", Object.assign(QS.cfg("company"), v)).catch(QS.fail); U.toast("Company details saved"); }),

      U.secH("VAT, margin and numbering", ""),
      sform([
        h("div", { class: "pair" }, U.fld("VAT rate", U.boxed("vatRate", String(p.vatRate), "%", false, { "aria-label": "VAT rate percent" })),
          U.fld("Default margin target", U.boxed("targetMargin", String(p.targetMargin), "%", false, { "aria-label": "Default margin target percent" }))),
        U.fld("Payment terms for a new invoice", U.boxed("termsDays", String(p.termsDays), "days", false, { inputmode: "numeric" })),
        U.fld("Numbers in CSV exports", U.sel("csvStyle", [{ v: "point", l: "1234.56, cells split by commas (standard)" }, { v: "comma", l: "1234,56, cells split by semicolons (Excel set to a decimal comma)" }], p.csvStyle)),
        h("div", { class: "pair" }, U.fld("Quote number prefix", U.inp("quotePrefix", n.quotePrefix, { autocapitalize: "characters" })), U.fld("Next quote number", U.inp("quoteNext", String(n.quoteNext), { inputmode: "numeric" }))),
        h("div", { class: "pair" }, U.fld("Invoice number prefix", U.inp("invPrefix", n.invPrefix, { autocapitalize: "characters" })), U.fld("Next invoice number", U.inp("invNext", String(n.invNext), { inputmode: "numeric" }))),
        h("p", { class: "hint" }, "The margin is worked on the selling rate: (rate less cost) over rate. A change to the VAT rate or the target applies to drafts; issued quotes and claims keep the figures they went out with."),
        save("Save"),
      ], async (v) => {
        if (!pctOk(v.vatRate)) { U.toast("Enter the VAT rate as a percentage"); return; }
        if (!pctOk(v.targetMargin)) { U.toast("Enter the margin target as a percentage"); return; }
        if (!/^\d+$/.test(v.termsDays)) { U.toast("Enter the payment terms in days"); return; }
        if (!/^\d+$/.test(v.quoteNext) || !/^\d+$/.test(v.invNext) || +v.quoteNext < 1 || +v.invNext < 1) { U.toast("The next numbers must be whole numbers from 1"); return; }
        await QS.setCfg("prefs", Object.assign(QS.cfg("prefs"), { vatRate: M.num(v.vatRate), targetMargin: M.num(v.targetMargin), termsDays: +v.termsDays, csvStyle: v.csvStyle === "comma" ? "comma" : "point" })).catch(QS.fail);
        await QS.setCfg("counters", { quotePrefix: v.quotePrefix, quoteNext: +v.quoteNext, invPrefix: v.invPrefix, invNext: +v.invNext }).catch(QS.fail);
        U.toast("Saved");
      }),

      U.secH("Screen lock", QS.hasPin() ? "PIN is on" : "off"),
      h("div", { class: "card set" },
        h("p", { class: "hint lead" }, "A PIN keeps casual eyes out of QS when the phone itself is unlocked. ", h("b", null, "It is a screen lock, not encryption."),
          " The data on the device is not scrambled: anyone who can open this browser's storage, or who has a backup file, can read it. The phone's own lock is what protects the data."),
        QS.hasPin()
          ? h("div", { class: "btn-row" }, U.btn("Lock now", "btn btn-primary", () => QS.lock(), { id: "pin-lock" }),
            U.btn("Remove the PIN", "btn btn-ghost", async () => {
              if (await U.ask({ title: "Remove the PIN?", text: "QS will open without asking for a PIN.", ok: "Remove" })) { await QS.clearPin(); QS.render(true); U.toast("PIN removed"); }
            }, { id: "pin-remove" }))
          : sform([
            h("div", { class: "pair" }, U.fld("New PIN, 4 to 12 digits", U.inp("pin", "", { type: "password", inputmode: "numeric", autocomplete: "new-password", id: "pin-new" })),
              U.fld("The same PIN again", U.inp("pin2", "", { type: "password", inputmode: "numeric", autocomplete: "new-password", id: "pin-again" }))),
            h("p", { class: "hint" }, "There is no way to recover a forgotten PIN. The only way back in is to wipe QS on this device and restore a backup."),
            save("Set the PIN"),
          ], async (v) => {
            if (!/^\d{4,12}$/.test(v.pin)) { U.toast("Use 4 to 12 digits"); return; }
            if (v.pin !== v.pin2) { U.toast("The two PINs are not the same"); return; }
            if (!(window.crypto && crypto.subtle)) { U.toast("This browser cannot set a PIN here"); return; }
            await QS.setPin(v.pin); QS.render(true); U.toast("PIN set. QS asks for it when it opens.");
          }, "inner")),

      U.secH("Demo data", meta.demo ? "loaded" : ""),
      h("div", { class: "card set" },
        meta.demo ? [h("p", { class: "hint lead" }, "The demo is loaded: every name and figure is invented. Clearing it removes the demo and anything added on top of it."),
          h("div", { class: "btn-row" }, U.btn("Clear the demo data", "btn btn-primary", async () => {
            if (await U.ask({ title: "Clear the demo data?", text: "Everything in QS on this device is removed, the demo and anything added on top of it.", ok: "Clear" })) { await QS.wipeAll(); QS.go("today"); U.toast("Demo data cleared"); }
          }, { id: "demo-clear" }))]
          : empty ? [h("p", { class: "hint lead" }, "Five invented jobs with a quote, three claims, two weeks of loads, hire and invoices, to look around with."),
            h("div", { class: "btn-row" }, U.btn("Load demo data", "btn btn-ghost", async () => { await QS.loadDemo(); QS.go("today"); U.toast("Demo data loaded: every name and figure is invented"); }, { id: "demo-load" }))]
            : h("p", { class: "hint lead" }, "Demo data only loads into an empty app, so it can never mix with real records.")),

      U.secH("Previous version", ""),
      h("div", { class: "card set" },
        h("p", { class: "hint lead" }, meta.legacy && meta.legacy.jobs ? M.pl(meta.legacy.jobs, "job") + " came over from the previous version on " + M.fmtDate(meta.legacy.at) + ". Nothing was removed there."
          : "The previous version (rooms and finishes into a quote) is still here, with its own data untouched."),
        h("div", { class: "btn-row" }, h("a", { class: "btn btn-ghost", href: "v0/index.html", id: "open-v0" }, "Open the previous version"),
          U.btn("Bring its jobs over", "btn btn-ghost", async () => {
            const r = await QS.importLegacy().catch(() => ({ jobs: 0, error: "The old data could not be brought over." }));
            QS.render(true);
            U.toast(r.error ? r.error : r.jobs ? "Brought over " + M.pl(r.jobs, "job") + " as draft quotes. Nothing was removed there." : "Nothing new to bring over");
          }, { id: "legacy-import" }))),

      U.secH("Erase", ""),
      h("div", { class: "card set" },
        h("p", { class: "hint lead" }, "Removes every job, quote, claim, slip, photo, invoice and setting kept by QS on this device, and the PIN. The previous version's own data is not touched."),
        h("div", { class: "btn-row" }, U.btn("Wipe QS on this device", "btn btn-ghost del", async () => {
          if (await U.ask({ title: "Wipe QS on this device?", text: "This cannot be undone. Only a backup file can bring the data back.", ok: "Wipe", type: "WIPE" })) { await QS.wipeAll(); QS.go("today"); U.toast("Wiped. QS is empty on this device."); }
        }, { id: "wipe" }))),
      h("p", { class: "note" }, "QS " + QS.VERSION + " \u00b7 works offline \u00b7 no account, no tracking, no outside services."),
    ];
    return { title: "Settings", sub: "This device only", tab: "", body: body };
  };
})();
