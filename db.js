/* QS - on-device storage: a small wrapper over IndexedDB with a versioned schema.
   Everything stays in this browser on this device. Nothing in this file talks to a network. */
(function () {
  "use strict";
  const R = window.QSRecords;
  const NAME = "qs-app";

  // One entry per schema version, applied in order when the stored version is older.
  const MIGRATIONS = [
    function v1(db) {
      for (const name of Object.keys(R.STORES)) db.createObjectStore(name, { keyPath: R.STORES[name] });
    },
  ];
  const ALL = Object.keys(R.STORES);

  let opening = null;
  function open() {
    if (opening) return opening;
    opening = new Promise((resolve, reject) => {
      let req;
      try { req = indexedDB.open(NAME, MIGRATIONS.length); } catch (e) { reject(e); return; }
      req.onupgradeneeded = (e) => { for (let v = e.oldVersion; v < MIGRATIONS.length; v++) MIGRATIONS[v](req.result, req.transaction); };
      req.onsuccess = () => { const db = req.result; db.onversionchange = () => db.close(); resolve(db); };
      req.onerror = () => reject(req.error || new Error("storage refused"));
      req.onblocked = () => reject(new Error("storage is blocked by another tab"));
    });
    return opening;
  }
  // Runs fn inside one transaction and settles when the transaction has really committed.
  function tx(stores, mode, fn) {
    return open().then((db) => new Promise((resolve, reject) => {
      const t = db.transaction(stores, mode);
      let out;
      t.oncomplete = () => resolve(out);
      t.onerror = (e) => reject((e.target && e.target.error) || t.error || new Error("storage error"));   // the request's own error, e.g. ConstraintError
      t.onabort = () => reject(t.error || new Error("storage write was cancelled"));
      try { fn(t, (v) => { out = v; }); } catch (e) { try { t.abort(); } catch (x) { /* already gone */ } reject(e); }
    }));
  }
  function all(store) { return tx([store], "readonly", (t, set) => { const r = t.objectStore(store).getAll(); r.onsuccess = () => set(r.result); }); }
  function get(store, key) { return tx([store], "readonly", (t, set) => { const r = t.objectStore(store).get(key); r.onsuccess = () => set(r.result); }); }
  // Slips are append-only: add() refuses a key that exists, so a saved slip can never be overwritten.
  function put(store, rec) { return tx([store], "readwrite", (t) => { const s = t.objectStore(store); if (store === "slips") s.add(rec); else s.put(rec); }); }
  function del(store, key) {
    if (store === "slips") return Promise.reject(new Error("A slip is never deleted: log a correction instead."));
    return tx([store], "readwrite", (t) => { t.objectStore(store).delete(key); });
  }
  // Several writes that must land together: [{ store, rec }] or [{ store, del: key }].
  function batch(writes) {
    if (writes.some((w) => w.store === "slips" && w.del != null)) return Promise.reject(new Error("A slip is never deleted: log a correction instead."));
    const stores = Array.from(new Set(writes.map((w) => w.store)));
    if (!stores.length) return Promise.resolve();
    return tx(stores, "readwrite", (t) => {
      for (const w of writes) {
        const s = t.objectStore(w.store);
        if (w.del != null) s.delete(w.del); else if (w.store === "slips") s.add(w.rec); else s.put(w.rec);
      }
    });
  }
  function wipe() { return tx(ALL, "readwrite", (t) => { for (const s of ALL) t.objectStore(s).clear(); }); }
  // Restore: everything out, the backup in, in one transaction. If any record fails, nothing changes.
  function replaceAll(data) {
    return tx(ALL, "readwrite", (t) => {
      for (const s of ALL) { const os = t.objectStore(s); os.clear(); for (const rec of data[s] || []) os.add(rec); }
    });
  }

  function blobToB64(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result).split(",")[1] || "");
      fr.onerror = () => reject(fr.error);
      fr.readAsDataURL(blob);
    });
  }
  function b64ToBlob(b64, type) {
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: /^image\/(jpeg|png)$/.test(type) ? type : "image/jpeg" });
  }
  // Everything as plain JSON. Photos are optional because they make the file large.
  async function exportAll(withPhotos) {
    const stores = {};
    for (const s of ALL) if (s !== "photos") stores[s] = await all(s);
    stores.photos = [];
    if (withPhotos) for (const p of await all("photos")) {
      stores.photos.push({ id: p.id, type: p.blob.type, w: p.w, h: p.h, b64: await blobToB64(p.blob) });
    }
    return { app: "qs", schema: MIGRATIONS.length, exportedAt: new Date().toISOString(), photos: !!withPhotos, stores: stores };
  }
  // Takes a backup that records.js has already checked.
  function importAll(backup) {
    const data = {};
    for (const s of ALL) data[s] = (backup.stores[s] || []).slice();
    data.photos = data.photos.map((p) => { const blob = b64ToBlob(p.b64, p.type); return { id: p.id, blob: blob, w: +p.w || 0, h: +p.h || 0, bytes: blob.size }; });
    return replaceAll(data);
  }

  window.QSDB = { NAME, VERSION: MIGRATIONS.length, STORES: ALL, open, all, get, put, del, batch, wipe, replaceAll, exportAll, importAll };
})();
