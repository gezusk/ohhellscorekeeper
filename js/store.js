// Saving on the device. The only part of the app that touches storage.
// A change shows at once, then is written to IndexedDB. Each write carries a revision
// number, so a window with older data picks up the newer data before writing its own.
import { emptyState } from './state.js';

const DB = 'ohhell-scorebook';
const TABLE = 'saved';
const KEY = 'state';

const openDatabase = () => new Promise((resolve, reject) => {
  const request = indexedDB.open(DB, 1);
  request.onupgradeneeded = () => request.result.createObjectStore(TABLE);
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

const read = db => new Promise((resolve, reject) => {
  const request = db.transaction(TABLE).objectStore(TABLE).get(KEY);
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

// Reads, works out the new record and writes it in one transaction, so no other window can get in between.
const rewrite = (db, change) => new Promise((resolve, reject) => {
  const tx = db.transaction(TABLE, 'readwrite', { durability: 'strict' });
  const table = tx.objectStore(TABLE);
  let record, problem;
  const request = table.get(KEY);
  request.onsuccess = () => {
    try {
      record = change(request.result);
      table.put(record, KEY);
    } catch (error) {
      problem = error;
      tx.abort();
    }
  };
  tx.oncomplete = () => resolve(record);
  tx.onabort = () => reject(problem ?? tx.error);
});

export async function openStore() {
  let db = null;
  let state = emptyState();
  let revision = 0;
  let failed = false;
  let pending = []; // changes on screen that aren't written yet: { fn, refusal }
  let queue = Promise.resolve();
  const listeners = new Set();
  const channel = new BroadcastChannel(DB);

  const notify = () => listeners.forEach(fn => fn());
  const connect = async () => {
    if (!db) {
      db = await openDatabase();
      db.onclose = () => { db = null; };
      db.onversionchange = () => { db.close(); db = null; };
    }
    return db;
  };
  const adopt = record => { state = record.state; revision = record.revision; };

  const disconnect = () => { db?.close(); db = null; };

  // Repeats changes on top of another window's newer data. One it rules out is marked and skipped.
  const replay = (changes, base) => changes.reduce((s, change) => {
    change.refusal = null;
    try {
      return change.fn(s);
    } catch (error) {
      change.refusal = error.message;
      return s;
    }
  }, base);

  async function write(changes, onScreen) {
    let rebased = false;
    let gamesBefore = 0;
    const record = await rewrite(await connect(), stored => {
      gamesBefore = stored?.state.games.length ?? 0;
      const next = Math.max(revision, stored?.revision ?? 0) + 1;
      // Nothing stored means the site's data was cleared: what's on screen is the only copy.
      if (!stored || stored.revision === revision) return { revision: next, state: onScreen };
      rebased = true;
      return { revision: next, state: replay(changes, stored.state) };
    });
    return { record, rebased, firstGame: !gamesBefore && record.state.games.length > 0 };
  }

  async function save() {
    if (!pending.length) return;
    const changes = [...pending];
    const onScreen = state;
    let result;
    try {
      // Phones can drop the connection while the app is in the background, so try once more on a new one.
      result = await write(changes, onScreen).catch(() => { disconnect(); return write(changes, onScreen); });
    } catch {
      disconnect();
      changes.forEach(change => { change.refusal = null; });
      failed = true;
      notify();
      return;
    }
    const recovered = failed;
    failed = false;
    revision = result.record.revision;
    pending = pending.slice(changes.length);
    if (result.rebased) {
      state = replay(pending, result.record.state);
      pending = pending.filter(change => !change.refusal);
    }
    if (result.rebased || recovered) notify();
    channel.postMessage(revision);
    if (result.firstGame) navigator.storage?.persist?.().catch(() => {});
  }

  async function refresh() {
    if (pending.length) return;
    try {
      const record = await read(await connect());
      if (pending.length || !(record?.revision > revision)) return;
      adopt(record);
      failed = false;
      notify();
    } catch { /* the next save reports it */ }
  }

  try {
    const record = await read(await connect());
    if (record) adopt(record);
  } catch {
    failed = true;
  }
  channel.onmessage = refresh;
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

  return {
    get: () => state,
    saveError: () => failed,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    // Rejects with the refusal code if the change isn't allowed. A failed save doesn't reject: see saveError().
    async update(fn) {
      state = fn(state);
      const change = { fn, refusal: null };
      pending.push(change);
      notify();
      const saved = queue = queue.then(save);
      await saved;
      if (change.refusal) throw new Error(change.refusal);
    },
  };
}
