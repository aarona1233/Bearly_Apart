// The main window's Kitchen tab (Rooms → 🍪 Kitchen): a card about the cookie kitchen, which plays in its own bigger
// window (kitchen.html). It says what's going on (an invite waiting, a bake-off on) and the season's tally, with a
// button that opens the kitchen window or brings it to the front. Window globals: $, el (app.js).
let kcView = null;
let kcShown = false;

window.ba.onKitchen?.((view) => {
  kcView = view;
  if (kcShown) kcRender();
});

function kitchenShown(on) {
  kcShown = on;
  if (!on) return;
  if (kcView) return kcRender();
  window.ba.kitchenGet().then((v) => {
    if (!kcView) kcView = v;
    if (kcShown) kcRender();
  });
}

function kcLine(v) {
  const them = v.names?.them || 'them';
  if (!v.open) return 'The cookie kitchen opens with its calendar door.';
  if (v.demo) return 'The Christmas demo is on: in the kitchen you can practise on your own.';
  if (v.needsMe) return `${them} wants to bake! Open the kitchen to join. 🍪`;
  if (v.status === 'inviting') return `Your invite is waiting for ${them}.`;
  if (v.status === 'joined') return `A bake-off with ${them} is on in the kitchen window.`;
  return `Bake a box of six against ${them} for a customer, or practise on your own. The kitchen has its own window, so the cookies are big.`;
}

function kcRender() {
  const root = $('kitchen-root');
  const v = kcView;
  if (!root || !v) return;
  const t = v.tally || { dudu: 0, bubu: 0 };
  const card = el('div', { className: 'card kc-card' }, el('h2', { textContent: '🍪 Cookie kitchen' }), el('p', { className: v.open && !v.demo && v.needsMe ? 'kt-ask' : 'hint', textContent: kcLine(v) }));
  if (v.open) {
    card.append(el('div', { className: 'kt-actions' }, el('button', { type: 'button', id: 'kitchen-open', textContent: v.windowOpen ? 'Bring it to the front' : 'Open the kitchen', onclick: () => window.ba.kitchenOpen() })));
    card.append(el('p', { className: 'hint fine', textContent: `This season: Dudu ${t.dudu} · Bubu ${t.bubu}` }));
  }
  root.replaceChildren(card);
}

if (document.querySelector('[data-page="kitchen"].on')) kitchenShown(true);
