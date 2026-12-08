/* QS - small DOM kit. Every piece of text goes in as a text node: nothing a person typed is ever parsed as HTML. */
(function () {
  "use strict";
  const SVGNS = "http://www.w3.org/2000/svg";
  const SVG = new Set(["svg", "path", "rect", "circle"]);
  const $ = (s, r) => (r || document).querySelector(s);

  function add(el, kids) {
    for (const k of kids) {
      if (k == null || k === false || k === "") continue;
      if (Array.isArray(k)) add(el, k);
      else el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
    }
    return el;
  }
  // h("button", { class: "btn", on: { click: fn }, css: { width: "40%" }, data: { id: "x" } }, "Label", child, [more])
  function h(tag, attrs) {
    const el = SVG.has(tag) ? document.createElementNS(SVGNS, tag) : document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === "on") { for (const ev of Object.keys(v)) el.addEventListener(ev, v[ev]); }
      else if (k === "css") { for (const p of Object.keys(v)) el.style.setProperty(p, v[p]); }
      else if (k === "data") { for (const d of Object.keys(v)) if (v[d] != null) el.dataset[d] = v[d]; }
      else if (/^on/i.test(k) || k === "style") throw new Error("no inline handlers or styles: " + k);
      else el.setAttribute(k, v === true ? "" : String(v));
    }
    return add(el, Array.prototype.slice.call(arguments, 2));
  }

  const ICONS = {
    today: [["rect", { x: 3.5, y: 4, width: 7, height: 16, rx: 1.5 }], ["rect", { x: 13.5, y: 4, width: 7, height: 9, rx: 1.5 }]],
    quote: [["path", { d: "M7 3h7l4 4v14H7z" }], ["path", { d: "M14 3v4h4M10 12h5M10 16h5" }]],
    claim: [["path", { d: "M5 20V11M10 20V5M15 20v-6M20 20V9M3 20h18" }]],
    slips: [["path", { d: "M2.5 7H13v9H2.5zM13 10h4l3.5 3v3H13z" }], ["circle", { cx: 6.5, cy: 17.5, r: 1.8 }], ["circle", { cx: 17, cy: 17.5, r: 1.8 }]],
    money: [["rect", { x: 2.5, y: 6, width: 19, height: 12, rx: 2 }], ["circle", { cx: 12, cy: 12, r: 2.6 }], ["path", { d: "M6 10v4M18 10v4" }]],
    cam: [["path", { d: "M4 8h3l1.5-2h7L17 8h3v11H4z" }], ["circle", { cx: 12, cy: 13.2, r: 3.3 }]],
    lock: [["rect", { x: 5, y: 11, width: 14, height: 9, rx: 2 }], ["path", { d: "M8 11V8a4 4 0 0 1 8 0v3" }]],
    pin: [["path", { d: "M12 21s6-5.6 6-10.5a6 6 0 0 0-12 0C6 15.4 12 21 12 21z" }], ["circle", { cx: 12, cy: 10.5, r: 2.2 }]],
    gear: [["circle", { cx: 12, cy: 12, r: 6.2 }], ["circle", { cx: 12, cy: 12, r: 2.4 }], ["path", { d: "M18.2 12h3M5.8 12h-3M12 18.2v3M12 5.8v-3M16.4 16.4l2.1 2.1M7.6 16.4l-2.1 2.1M7.6 7.6L5.5 5.5M16.4 7.6l2.1-2.1" }]],
  };
  function icon(name, size) {
    const s = h("svg", { class: "ic", viewBox: "0 0 24 24", width: size || 24, height: size || 24, fill: "none", stroke: "currentColor",
      "stroke-width": size && size < 24 ? 2 : 1.9, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" });
    for (const p of ICONS[name]) s.appendChild(h(p[0], p[1]));
    return s;
  }

  // ---- sheet (bottom sheet on a phone, centred card on a tablet)
  const sheetEl = $("#sheet"), sheetIn = $("#sheet-in");
  let closeT = 0, onClose = null;
  function openSheet(node, closed) {
    clearTimeout(closeT);
    if (onClose) { const f = onClose; onClose = null; f(); }
    onClose = closed || null;
    sheetIn.replaceChildren(node);
    sheetIn.scrollTop = 0;
    sheetEl.hidden = false;
    void sheetEl.offsetWidth;
    sheetEl.classList.add("open");
    const f = sheetIn.querySelector("h2");
    if (f) { f.tabIndex = -1; f.focus({ preventScroll: true }); }
  }
  function closeSheet() {
    if (sheetEl.hidden) return;
    sheetEl.classList.remove("open");
    if (onClose) { const f = onClose; onClose = null; f(); }
    closeT = setTimeout(() => { sheetEl.hidden = true; sheetIn.replaceChildren(); }, 210);
  }
  const sheetOpen = () => !sheetEl.hidden && sheetEl.classList.contains("open");
  sheetEl.addEventListener("click", (e) => { if (e.target === sheetEl) closeSheet(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && sheetOpen()) closeSheet(); });

  const toastEl = $("#toast");
  let toastT = 0;
  function toast(m, ms) {
    toastEl.textContent = m;
    toastEl.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(() => toastEl.classList.remove("show"), ms || 2800);
  }

  // ---- small builders
  function btn(label, cls, click, attrs) { return h("button", Object.assign({ type: "button", class: cls || "btn", on: click ? { click: click } : null }, attrs || {}), label); }
  function secH(title, right) { return h("div", { class: "sec-h" }, h("h2", null, title), right != null && right !== "" ? h("span", { class: "n" }, right) : null); }
  function tr(label, val, cls) { return h("div", { class: "tr " + (cls || "") }, h("span", null, label), h("span", { class: "n" }, val)); }
  function tag(text, cls) { return h("span", { class: "tag " + (cls || "") }, text); }
  function seg(opts, cur, pick, label) {
    return h("div", { class: "seg", role: "group", "aria-label": label || null }, opts.map((o) => {
      const v = o.v == null ? o : o.v, l = o.l == null ? o : o.l;
      return h("button", { type: "button", "aria-pressed": String(String(cur) === String(v)), on: { click: () => pick(v) } }, l);
    }));
  }
  function fld(label, control) { return h("label", { class: "f" }, h("span", null, label), control); }
  function inp(name, value, attrs) { return h("input", Object.assign({ name: name, value: value == null ? "" : value, autocomplete: "off" }, attrs || {})); }
  function boxed(name, value, unit, unitFirst, attrs) {
    const i = inp(name, value, Object.assign({ inputmode: "decimal", enterkeyhint: "done" }, attrs || {})), u = h("span", { class: "unit" }, unit);
    return h("span", { class: "fld-b" }, unitFirst ? [u, i] : [i, u]);
  }
  function sel(name, opts, cur, attrs) {
    return h("select", Object.assign({ name: name }, attrs || {}), opts.map((o) => h("option", { value: o.v, selected: String(o.v) === String(cur) }, o.l)));
  }
  function check(name, label, on) { return h("label", { class: "chk" }, h("input", { type: "checkbox", name: name, checked: !!on }), h("span", null, label)); }
  function formB(saveLabel, cancelLabel) {
    return h("div", { class: "form-b" }, btn(cancelLabel || "Cancel", "btn btn-ghost", closeSheet), h("button", { type: "submit", class: "btn btn-primary" }, saveLabel));
  }
  // A form in the sheet. submit(values, form) returns false to keep the sheet open.
  function form(title, kids, submit) {
    const f = h("form", { novalidate: true, on: { submit: (e) => {
      e.preventDefault();
      const v = {};
      for (const el of f.elements) if (el.name) v[el.name] = el.type === "checkbox" ? el.checked : el.value.trim();
      Promise.resolve(submit(v, f)).then((r) => { if (r !== false) closeSheet(); });
    } } }, h("h2", null, title), kids);
    return f;
  }
  // Yes or no, asked in the sheet. opts: { title, text, ok, type } - `type` makes the person type a word first.
  function ask(opts) {
    return new Promise((resolve) => {
      let answered = false;
      const done = (v) => { if (answered) return; answered = true; resolve(v); };
      const typed = opts.type ? inp("typed", "", { autocapitalize: "characters", placeholder: opts.type, "aria-label": "Type " + opts.type + " to go ahead" }) : null;
      const f = form(opts.title, [
        h("p", { class: "hint ask-t" }, opts.text),
        typed ? fld("Type " + opts.type + " to go ahead", typed) : null,
        formB(opts.ok || "Yes", opts.cancel || "Cancel"),
      ], (v) => {
        if (opts.type && v.typed.toUpperCase() !== opts.type) { toast("Type " + opts.type + " to go ahead"); return false; }
        done(true);
      });
      openSheet(f, () => done(false));
    });
  }
  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type: type }));
    const a = h("a", { href: url, download: name, hidden: true });
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
  }

  window.QSUI = { $, h, add, icon, openSheet, closeSheet, sheetOpen, toast, btn, secH, tr, tag, seg, fld, inp, boxed, sel, check, formB, form, ask, download };
})();
