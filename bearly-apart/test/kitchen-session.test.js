const test = require('node:test');
const assert = require('node:assert');
const { KitchenSession } = require('../src/main/kitchen-session');
const { fromNtfy, toTags, TYPES, QUIET } = require('../src/main/relay');

// Two computers on a fake relay (aaron/desk and yimei/mac); messages go out in order to everyone, the sender included.
function world() {
  let t = Date.parse('2026-12-20T18:00:00Z');
  const w = {
    now: () => t,
    queue: [],
    computers: [],
    types: [],
    async settle() {
      for (let round = 0; round < 10; round++) {
        await new Promise((r) => setImmediate(r));
        while (w.queue.length) {
          const ev = w.queue.shift();
          for (const c of w.computers) c.k.onEvent(ev);
        }
      }
    },
    computer(id, device, partner) {
      const names = { aaron: 'Aaron', yimei: 'Yimei' };
      const c = { notes: [], signals: [], saved: null, doors: { mine: true, theirs: true } };
      c.k = new KitchenSession({
        config: () => ({ me: { id, name: names[id], character: id === 'aaron' ? 'brown' : 'cream' }, partner: { id: partner, name: names[partner], character: id === 'aaron' ? 'cream' : 'brown' } }),
        publish: async (status, text) => {
          const msg = { event: 'message', id: String(w.queue.length + 1), time: Math.floor(w.now() / 1000), message: text, tags: toTags({ type: 'kitchen', from: id, device, status }) };
          const ev = fromNtfy(msg);
          w.types.push(ev?.type);
          w.queue.push(ev);
          return { id: msg.id, time: msg.time };
        },
        device,
        now: w.now,
        save: (d) => (c.saved = { ...c.saved, ...JSON.parse(JSON.stringify(d)) }),
        notify: (text) => c.notes.push(text),
        onSignal: (s) => c.signals.push(s),
        load: () => c.saved,
        doors: () => c.doors,
        log: () => {},
      });
      w.computers.push(c);
      return c;
    },
  };
  return w;
}

test('kitchen messages are quiet relay messages of their own type', () => {
  assert.ok(TYPES.has('kitchen'));
  assert.ok(QUIET.has('kitchen'));
});

test('an invite, a join and a result count once on every computer', async () => {
  const w = world();
  const A = w.computer('aaron', 'desk', 'yimei');
  const Y = w.computer('yimei', 'mac', 'aaron');
  assert.deepStrictEqual(await Y.k.invite(6), { ok: true });
  await w.settle();
  assert.strictEqual(A.k.view().status, 'invited');
  assert.strictEqual(A.notes.at(-1), 'Yimei wants to bake! 6 cookies each 🍪');
  await A.k.join();
  await w.settle();
  assert.strictEqual(Y.notes.at(-1), 'Aaron joined! Come press Ready 🍪');
  const fid = Y.k.view().fid;
  assert.deepStrictEqual(await Y.k.result({ fid, winner: 'dudu', score: { dudu: 21, bubu: 19 } }), { ok: true });
  await w.settle();
  assert.deepStrictEqual(Y.k.view().tally, { dudu: 1, bubu: 0 });
  assert.deepStrictEqual(A.k.view().tally, { dudu: 1, bubu: 0 });
  assert.ok(w.types.every((t) => t === 'kitchen'));
});

test('kitchen words: busy, declined and closed', async () => {
  const w = world();
  const A = w.computer('aaron', 'desk', 'yimei');
  const Y = w.computer('yimei', 'mac', 'aaron');
  await A.k.invite(6);
  assert.deepStrictEqual(await A.k.invite(6), { ok: false, error: 'There’s already a bake going.' });
  await w.settle();
  await Y.k.decline();
  await w.settle();
  assert.strictEqual(A.notes.at(-1), 'Yimei can’t bake right now');
});

test('a bake needs both kitchen doors open', async () => {
  const w = world();
  const A = w.computer('aaron', 'desk', 'yimei');
  A.doors = { mine: false, theirs: false };
  assert.strictEqual(A.k.view().why, 'This door isn’t open yet');
  assert.strictEqual(A.k.view().canInvite, false);
  A.doors = { mine: true, theirs: false };
  assert.strictEqual(A.k.view().why, 'Yimei hasn’t opened this door yet');
  assert.deepStrictEqual(await A.k.invite(6), { ok: false, error: 'Yimei hasn’t opened this door yet' });
  A.doors = { mine: true, theirs: true };
  assert.strictEqual(A.k.view().canInvite, true);
});

test('an opened kitchen door is remembered in the kitchen’s own file, so the room stays after the tree comes down', () => {
  const w = world();
  const A = w.computer('aaron', 'desk', 'yimei');
  assert.strictEqual(A.k.doorRemembered('mine'), false);
  A.k.rememberDoor('mine');
  A.k.rememberDoor('mine');
  A.k.rememberDoor('theirs');
  assert.deepStrictEqual(A.saved.door, { mine: true, theirs: true });
  const again = w.computer('aaron', 'laptop', 'yimei');
  again.saved = A.saved;
  const { KitchenSession } = require('../src/main/kitchen-session');
  const k = new KitchenSession({ config: () => ({ me: { id: 'aaron', character: 'brown' }, partner: { id: 'yimei', name: 'Yimei', character: 'cream' } }), publish: async () => ({}), device: 'x', load: () => again.saved, save: () => {} });
  assert.strictEqual(k.doorRemembered('mine'), true);
  assert.strictEqual(k.doorRemembered('theirs'), true);
});
