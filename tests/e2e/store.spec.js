import { test, expect } from '@playwright/test';

const open = async (context, setup) => {
  const page = await context.newPage();
  if (setup) await page.addInitScript(setup);
  await page.goto('/tests/e2e/store.html');
  await page.waitForFunction(() => window.ready);
  return page;
};
const add = (page, name) => page.evaluate(n => window.store.update(s => window.state.addPlayer(s, n)), name);
const names = page => page.evaluate(() => window.store.get().players.map(p => p.name));
const saveError = page => page.evaluate(() => window.store.saveError());
const reload = async page => { await page.reload(); await page.waitForFunction(() => window.ready); };
const breakSaving = page => page.evaluate(() => {
  window.realPut = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); };
});
const mendSaving = page => page.evaluate(() => { IDBObjectStore.prototype.put = window.realPut; });
const deaf = () => { window.BroadcastChannel = class { postMessage() {} close() {} }; };

test('a first visit starts empty', async ({ context }) => {
  const page = await open(context);
  expect(await page.evaluate(() => window.store.get())).toEqual(await page.evaluate(() => window.state.emptyState()));
  expect(await saveError(page)).toBe(false);
});

test('changes survive a reload', async ({ context }) => {
  const page = await open(context);
  await add(page, 'Ana');
  await reload(page);
  expect(await names(page)).toEqual(['Ana']);
});

test('a change shows at once and tells the screen', async ({ context }) => {
  const page = await open(context);
  expect(await page.evaluate(() => {
    window.store.update(s => window.state.addPlayer(s, 'Ana'));
    return [window.store.get().players.length, window.changes];
  })).toEqual([1, 1]);
});

test('quick taps are all kept, in order', async ({ context }) => {
  const page = await open(context);
  await page.evaluate(() => Promise.all(['Ana', 'Ben', 'Cal', 'Dee'].map(n => window.store.update(s => window.state.addPlayer(s, n)))));
  await reload(page);
  expect(await names(page)).toEqual(['Ana', 'Ben', 'Cal', 'Dee']);
});

test('a refused change is reported and alters nothing', async ({ context }) => {
  const page = await open(context);
  await add(page, 'Ana');
  expect(await page.evaluate(() => window.store.update(s => window.state.addPlayer(s, 'ana')).catch(e => e.message))).toBe('name-taken');
  expect(await names(page)).toEqual(['Ana']);
  expect(await saveError(page)).toBe(false);
});

test('a failed save keeps the change on screen, warns, and is saved by the next good one', async ({ context }) => {
  const page = await open(context);
  await add(page, 'Ana');
  await breakSaving(page);
  await add(page, 'Ben');
  expect(await saveError(page)).toBe(true);
  expect(await names(page)).toEqual(['Ana', 'Ben']);
  await mendSaving(page);
  await add(page, 'Cal');
  expect(await saveError(page)).toBe(false);
  await reload(page);
  expect(await names(page)).toEqual(['Ana', 'Ben', 'Cal']);
});

test('when the phone blocks storage altogether the app still works and warns', async ({ context }) => {
  const page = await open(context, () => { IDBFactory.prototype.open = () => { throw new DOMException('blocked', 'SecurityError'); }; });
  await add(page, 'Ana');
  expect([await names(page), await saveError(page)]).toEqual([['Ana'], true]);
});

test('two windows end up with both changes', async ({ context }) => {
  const one = await open(context), two = await open(context);
  await add(one, 'Ana');
  await expect.poll(() => names(two)).toEqual(['Ana']);
  await add(two, 'Ben');
  await expect.poll(() => names(one)).toEqual(['Ana', 'Ben']);
  expect(await names(two)).toEqual(['Ana', 'Ben']);
});

test('a window that missed the news cannot overwrite it', async ({ context }) => {
  const one = await open(context, deaf), two = await open(context, deaf);
  await add(one, 'Ana');
  expect(await names(two)).toEqual([]);
  await add(two, 'Ben');
  expect(await names(two)).toEqual(['Ana', 'Ben']);
  await reload(one);
  expect(await names(one)).toEqual(['Ana', 'Ben']);
});

test('a change that clashes with another window is refused, not doubled', async ({ context }) => {
  const one = await open(context, deaf), two = await open(context, deaf);
  await add(one, 'Ana');
  expect(await two.evaluate(() => window.store.update(s => window.state.addPlayer(s, 'Ana')).catch(e => e.message))).toBe('name-taken');
  expect(await names(two)).toEqual(['Ana']);
  expect(await two.evaluate(() => window.store.get())).toEqual(await one.evaluate(() => window.store.get()));
});

test('coming back to a window picks up what changed elsewhere', async ({ context }) => {
  const one = await open(context, deaf), two = await open(context, deaf);
  await add(one, 'Ana');
  await two.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(() => names(two)).toEqual(['Ana']);
});

test('unsaved changes survive another window saving first', async ({ context }) => {
  const one = await open(context), two = await open(context);
  await breakSaving(one);
  await add(one, 'Ana');
  await add(two, 'Ben');
  expect(await names(one)).toEqual(['Ana']);
  await mendSaving(one);
  await add(one, 'Cal');
  expect(await names(one)).toEqual(['Ben', 'Ana', 'Cal']);
  await expect.poll(() => names(two)).toEqual(['Ben', 'Ana', 'Cal']);
});

test('protected storage is asked for once, after the first finished game', async ({ context }) => {
  const page = await open(context, () => {
    window.asked = 0;
    navigator.storage.persist = async () => { window.asked += 1; return true; };
  });
  const playGame = () => page.evaluate(async () => {
    const { state: st, store } = window;
    if (!store.get().players.length) for (const n of ['Ana', 'Ben']) await store.update(s => st.addPlayer(s, n));
    const ids = store.get().players.map(p => p.id);
    await store.update(s => st.startGame(s, { order: 'up', scoring: 'simple', maxCards: 1, playerIds: ids }));
    await store.update(s => ids.reduce((t, id, i) => st.setTricks(st.setBid(t, 0, id, 1), 0, id, i), s));
    const before = window.asked;
    await store.update(s => st.finishGame(st.saveDraft(s, 0)));
    return [before, window.asked];
  });
  expect(await playGame()).toEqual([0, 1]);
  expect(await playGame()).toEqual([1, 1]);
});

test('a dropped storage connection is reopened without losing the change', async ({ context }) => {
  const page = await open(context);
  await add(page, 'Ana');
  await page.evaluate(() => {
    const real = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = () => { IDBDatabase.prototype.transaction = real; throw new DOMException('closing', 'InvalidStateError'); };
  });
  await add(page, 'Ben');
  expect(await saveError(page)).toBe(false);
  await reload(page);
  expect(await names(page)).toEqual(['Ana', 'Ben']);
});

test('if saved data is wiped while the app is open, the next change saves everything again', async ({ context }) => {
  const page = await open(context);
  await add(page, 'Ana');
  await page.evaluate(() => new Promise((done, fail) => {
    const request = indexedDB.deleteDatabase('ohhell-scorebook');
    request.onsuccess = done; request.onerror = fail;
  }));
  await add(page, 'Ben');
  expect(await saveError(page)).toBe(false);
  await reload(page);
  expect(await names(page)).toEqual(['Ana', 'Ben']);
});

test('one clashing change does not take the others with it', async ({ context }) => {
  const one = await open(context, deaf), two = await open(context, deaf);
  await add(one, 'Ana');
  const results = await two.evaluate(() => Promise.allSettled(['Ben', 'Ana', 'Cal'].map(n => window.store.update(s => window.state.addPlayer(s, n))))
    .then(all => all.map(r => r.reason?.message ?? 'saved')));
  expect(results).toEqual(['saved', 'name-taken', 'saved']);
  await reload(two);
  expect(await names(two)).toEqual(['Ana', 'Ben', 'Cal']);
});

test('a new player can be used straight away, even if this window was behind', async ({ context }) => {
  const one = await open(context, deaf), two = await open(context, deaf);
  await add(one, 'Ana');
  await two.evaluate(async () => {
    const { state: st, store } = window;
    const ids = [st.newId(), st.newId()];
    store.update(s => st.addPlayer(s, 'Ben', ids[0]));
    store.update(s => st.addPlayer(s, 'Cal', ids[1]));
    await store.update(s => st.startGame(s, { order: 'up', scoring: 'simple', maxCards: 1, playerIds: ids }));
  });
  await reload(two);
  expect(await two.evaluate(() => { const s = window.store.get(); return s.current.playerIds.map(id => s.players.find(p => p.id === id).name); })).toEqual(['Ben', 'Cal']);
});

test('a tap during a save goes into the next save, not half into this one', async ({ context }) => {
  const page = await open(context);
  const written = await page.evaluate(async () => {
    const { state: st, store } = window, puts = [];
    const { get, put } = IDBObjectStore.prototype;
    let during;
    IDBObjectStore.prototype.get = function (...a) { during ??= store.update(s => st.addPlayer(s, 'Cal')); return get.apply(this, a); };
    IDBObjectStore.prototype.put = function (record, key) { puts.push(record.state.players.map(p => p.name)); return put.call(this, record, key); };
    await store.update(s => st.addPlayer(s, 'Ben'));
    await during;
    return puts;
  });
  expect(written).toEqual([['Ben'], ['Ben', 'Cal']]);
});
