# Cookie kitchen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Rooms → 🍪 Kitchen tab where Bubu and Dudu each bake a box of 6 cookies for the same customer order, live over the snowball fight's direct link, and a local vision model (or the game's own scorer) grades both boxes and picks a winner.

**Architecture:** Pure modules shared by the window and the node tests (`cookie-shapes.js`, `kitchen-rules.js`, `kitchen-match.js`) hold the shapes, the order, baking, the oven, neatness, the facts and the fallback scorer. The window (`kitchen-game.js` for the canvas, `kitchen.js` for the tab and the link) runs a `KitchenMatch` on each side and swaps its messages over `FightLink`. Main keeps invites and the tally (`kitchen-session.js`, a `FightSession` with kitchen words) and asks Ollama for a verdict (`kitchen-judge.js`).

**Tech Stack:** Electron 44 window scripts in the shared global scope (CSP `script-src 'self'`), plain canvas 2D, WebRTC data channels via `fight-link.js`, Node 22 `node --test`, Ollama `/api/chat`.

**Spec:** `docs/superpowers/specs/2026-12-10-cookie-kitchen-design.md`

## Global Constraints

- No new dependencies. Window scripts use the IIFE + `if (typeof module !== 'undefined') module.exports` pattern of `fight-rules.js`.
- Live traffic over `FightLink` only; the relay carries invite, join, offer, answer and result (5 messages a round).
- Relay messages under `MAX_MESSAGE` 3800 bytes.
- The judge runs on whichever computer has Ollama with a vision model; no cloud AI.
- Art contract (Aaron's art drops in later): `CookieShapes.SHAPES[name] = { pts }` in a 512 x 512 box centred on (256, 256), `CookieShapes.inside(name, x, y, spread = 0)`, `CookieShapes.area(name)`, `CookieArt.drawCookie(ctx, cookie, { x, y, size })`, `CookieArt.drawBox(ctx, cookies, { x, y, w, h })`. Cookie object: `{ dough, shape, seed, bake, spread, icing: [{ color, width: 's'|'m', pts }], flood, toppings: [{ kind, x, y, rot, color }] }`.
- Doughs: `sugar`, `gingerbread`, `chocolate-chip`, `red-velvet`, `double-chocolate`, `matcha`.
- Never commit, push or publish (Aaron asks for that himself). Never launch the app without `BA_PROFILE=him|her` and the mock relay at 127.0.0.1:8797.
- The 200 existing tests keep passing (`npm test`).

## Review Focus

1. **Both apps ask for the last oven slot at the same moment.** One gets it, the other is told no and its tray stays out on both screens. Pinned in Task 4's lockstep test.
2. **The judging computer's Ollama answers with junk or times out.** The round still ends with the game's own scores. Pinned in Task 6.
3. **Icing scribbled all over the counter.** It scores badly on clean icing even if the rest is perfect. Pinned in Task 2.
4. **A box served with fewer than 6 cookies, raw ones, or none decorated.** It still gets graded, low, without errors. Pinned in Task 2.
5. **The link drops mid-round.** Nothing counts and both windows go back to the lobby with a note, as in the fight. Pinned in Task 4 (a cut link leaves both matches unfinished).

---

### Task 1: Cookie shapes

**Files:**
- Create: `src/app/cookie-shapes.js`
- Test: `test/cookie-shapes.test.js`

**Interfaces:**
- Produces: `CookieShapes.SHAPES` (round, star, heart, tree, person, bear, snowflake, mitten), `CookieShapes.NAMES`, `CookieShapes.inside(name, x, y, spread = 0) -> boolean`, `CookieShapes.area(name) -> number` (px² in the 512 box), `CookieShapes.SPREAD_GROW = 0.12` (a spread of 1 makes the cookie 12% wider).

- [x] **Step 1: Write the failing tests**: `every shape is a closed polygon inside the box` (each pts list has ≥ 12 points, all within 24..488); `the centre is inside every shape` (`inside(n, 256, 256)` true); `a corner is outside every shape` (`inside(n, 10, 10)` false); `spread widens a shape` (a point 2% outside the round edge is outside at spread 0, inside at spread 1); `area is positive and the round is about πr²` (round radius 200: area within 2% of 125664).
- [x] **Step 2: Run `node --test test/cookie-shapes.test.js`**, expect FAIL (module missing).
- [x] **Step 3: Implement.** Point-in-polygon by ray casting; spread tests the point scaled toward (256, 256) by `1 / (1 + SPREAD_GROW * spread)`; area by the shoelace formula. Stand-in geometry made from arcs and lines in code (round r = 200; star 5 points R 220 r 100; heart; tree with a trunk; person; bear head with two ears; snowflake as a 6-point star; mitten).
- [x] **Step 4: Run it**, expect PASS.

### Task 2: Kitchen rules (orders, baking, neatness, facts, fallback scorer)

**Files:**
- Create: `src/app/kitchen-rules.js`
- Test: `test/kitchen-rules.test.js`

**Interfaces:**
- Consumes: `CookieShapes.inside`, `CookieShapes.NAMES`.
- Produces (on `KitchenRules`):
  - `DOUGHS` (the six ids, each `{ id, name, emoji }`), `THEMES` (`holiday`, `winter`, `sweetheart`, `birthday`, `garden`, each `{ id, name, colors: [...icing colour ids], pieces: [...topping kinds] }`), `REQUESTS` (`{ id, text }`: sprinkles, faces, star, soft, colourful, neat), `ICING` (colour id → hex: white, red, green, pink, gold, sky, cocoa, lavender), `TOPPINGS` (kind → `{ name, emoji, colors? }`: sprinkles, nonpareils, pearl, candy, chip, holly, cane, snowflake, star, heart, eye, blush, leaf).
  - `COUNT = 6`, `PER_TRAY = 3`, `TRAYS = 2`, `OVEN_SLOTS = 2`.
  - `BAKE = { SEC: 45, RAW: 0.6, UNDER: 0.85, GOLDEN_HI: 1.2, BURNT: 1.45, RESHAPE_MAX: 1.0 }` and `SPREAD_PER_SEC = 1 / 60`.
  - `rng(seed) -> () => number` (same algorithm as `FightRules.rng`).
  - `orderFor(seed, month) -> { dough, count: 6, theme, request, customer, line }`; in December (month 11) the theme is `holiday` or `winter`. `customer` is a tree animal (`polar-bear`, `penguin`, `snow-buddy`, `teddy-gift`, `rudolph`, `goose`).
  - `bakeLevel(bake) -> 'raw'|'under'|'golden'|'dark'|'burnt'`, `bakeScore(bake) -> 1..5` (raw 1, under 3, golden 5, dark 3, burnt 1).
  - `neatness(cookie) -> null | { onCookie, blobs, neat }` (null with no icing; `neat` in 0..1).
  - `facts(cookies, order, servedSec) -> { count, doughs, bakes, spread, neat, toppingKinds, colours, shapes, decorated, themePieces, request, waitedSec }`.
  - `score(facts, order) -> { bake, icing, presentation, inventive, order, late, total }` (criteria 1..5, `late` 0..3, `total` = sum − late).
  - `winnerOf(scores, seed, aiWinner) -> 'dudu'|'bubu'` (higher total; tie: higher icing; tie: `aiWinner` if given; else a seeded coin).
  - `PATIENCE_SEC = 600`, `LATE_STEP_SEC = 120`, `LATE_MAX = 3`.
  - `line(scores, seed) -> string` (a canned customer line for the fallback).
  - `blend(game, ai) -> grades`: bake and order from the game, presentation and inventive from the model, clean icing halfway between; `game` unchanged when `ai` is null.

- [x] **Step 1: Write the failing tests**:
  - `orderFor is the same for the same seed` and `December orders are holiday or winter`.
  - `bake levels follow the thresholds` (0.3 raw, 0.7 under, 1.0 golden, 1.3 dark, 1.6 burnt).
  - `icing inside the cookie is neat` (a ring of points at r 150 on a round: `neat > 0.9`); `icing all over the counter is not` (points from x 0..512 across y 20: `onCookie < 0.3`, `neat < 0.3`).
  - `a perfect box scores well` (6 golden red-velvet, neat icing, 3 topping kinds, theme pieces on all, request met: every criterion ≥ 4); `a short raw box still scores` (2 cookies, bake 0.2, no icing: `order ≤ 2`, `bake === 1`, `icing === 2`, no throw); `an empty box scores the minimum without throwing`.
  - `late serving costs points` (servedSec 600 → late 0; 840 → 2; 2000 → 3).
  - `winnerOf breaks ties by icing, then the AI, then the coin`.
- [x] **Step 2: Run**, expect FAIL.
- [x] **Step 3: Implement.** Neatness resamples each stroke every 6 px, `onCookie` = share of samples inside the shape at the cookie's spread, `blobs` = share of the samples sitting in 24 px grid cells that hold more than 3x the median count of the non-empty cells, `neat = onCookie * (1 - min(0.5, blobs))`. Fallback criteria (my calls): bake = mean `bakeScore`; icing = 2 with no icing, else `1 + 4 * mean(neat)` rounded; presentation from golden share, low spread (< 0.5) share and decorated share; inventive from distinct topping kinds + icing colours + shapes; order from dough matches, count, theme pieces on ≥ 4 cookies and the request check.
- [x] **Step 4: Run**, expect PASS.

### Task 3: Kitchen session (main) and relay type

**Files:**
- Modify: `src/main/fight-session.js` (constructor option `words`, default the fight's current strings; the log prefix comes from `words.tag`)
- Create: `src/main/kitchen-session.js`
- Modify: `src/main/relay.js:7,12` (add `kitchen` to `TYPES` and `QUIET`), `src/main/brain.js:227` (pass `kitchen` text through)
- Test: `test/kitchen-session.test.js`

**Interfaces:**
- Produces: `KitchenSession` (same API as `FightSession`: `invite(6)`, `join`, `decline`, `cancel`, `signal`, `result({ fid, r, winner, score })`, `leave`, `onEvent`, `tick`, `view()`), with kitchen wording: "wants to bake! 🍪", "joined! Come press Ready 🍪", "can’t bake right now", "There’s already a bake going.".

- [x] **Step 1: Write the failing tests**: on the fight test's fake relay (copy its `world()`), `an invite, a join and a result count once on every computer`; `the invite notification says bake, not fight`; `kitchen messages are quiet relay messages` (`QUIET.has('kitchen')`); `the fight's own tests still pass` (run the whole suite).
- [x] **Step 2: Run**, expect FAIL.
- [x] **Step 3: Implement** the `words` option and `class KitchenSession extends FightSession` that passes the kitchen words.
- [x] **Step 4: Run `npm test`**, expect PASS (200 + new).

### Task 4: KitchenMatch (both counters and the shared oven) with the lockstep test

**Files:**
- Create: `src/app/kitchen-match.js`
- Test: `test/kitchen-match.test.js`

**Interfaces:**
- Consumes: `KitchenRules` (order, BAKE, COUNT, PER_TRAY, OVEN_SLOTS, facts).
- Produces: `class KitchenMatch({ seed, players, me, referee, month })` with
  - `order`, `counters[who]` (`{ dough, cookies: [], trays: [{ bake, spread, slot, since }], decor: [[kind...]...], served: null|sec, n }`), `oven: [null|{ who, tray }]`.
  - `mine(op, at) -> msg|null` for the owner's own ops `{ k: 'dough'|'cut'|'uncut'|'reshape'|'ice'|'flood'|'top'|'undo'|'serve', ... }`; returns `{ t: 'op', who, n, op }` to send, or null when invalid.
  - `ovenAsk(k: 'in'|'out', tray, at) -> msg|null`: on the referee it decides and returns `{ t: 'oven', k, who, tray, slot, at }`; elsewhere it returns `{ t: 'oven?', k, who, tray, q }` and marks the tray pending.
  - `receive(msg, at) -> msg|null`: applies the other side's `op`, `oven`, `oven-no`; on the referee an `oven?` is decided and the broadcast `oven` or `oven-no` returned.
  - `cookiesOf(who, at) -> cookie[]` in the art contract shape (live bake and spread for trays in the oven).
  - `factsOf(who) -> facts`, `allServed() -> boolean`, `snapshot(at)` (plain data for comparing in tests).
  - Limits: 6 cookies; 400 points per stroke (longer strokes are resampled); 40 toppings per cookie; reshape only out of the oven and below `BAKE.RESHAPE_MAX`; no serving with a tray in the oven.

- [x] **Step 1: Write the failing tests**:
  - `a practice match bakes and serves` (one player, referee: cut 6, both trays in at t 0, out at 45: bake 1.0 golden; serve).
  - `the oven holds two trays` (a third `in` returns null on the referee).
  - `lockstep: both counters match on both sides` (host referee and guest, a fake ordered link with 30 ms latency: both cut 6 and ask for both trays at once, so two get slots and two are told no; then the waiting ones go in; decorate; serve; `host.snapshot(t)` deep-equals `guest.snapshot(t)`).
  - `the last slot goes to one of them` (both ask for the last slot in the same tick: exactly one `oven`, one `oven-no`, and the snapshots agree).
  - `a cut link leaves the match unfinished` (stop delivering after the cuts: neither side `allServed()`).
- [x] **Step 2: Run**, expect FAIL.
- [x] **Step 3: Implement.** Bake and spread add `(at - since) / BAKE.SEC` and `(at - since) * SPREAD_PER_SEC` (spread capped at 1) when a tray comes out; while it's in, `cookiesOf` adds the running part. Each cookie's `seed` is `${match seed}:${who}:${index}`.
- [x] **Step 4: Run**, expect PASS.

### Task 5: Stand-in art

**Files:**
- Create: `src/app/cookie-art.js`

**Interfaces:**
- Produces: `CookieArt.drawCookie(ctx, cookie, { x, y, size })` ((x, y) the centre), `CookieArt.drawBox(ctx, cookies, { x, y, w, h })` (2 rows of 3), `CookieArt.doughColor(dough, bake) -> hex`.

- [x] **Step 1: Implement** a flat fill (dough colour moving pale → golden → dark → near black with bake), the outline `#4a251f`, flood clipped to the shape, icing as round-capped lines (`s` 10 px, `m` 18 px in the 512 box), toppings as small coloured dots or emoji. This is Aaron's to replace; no tests beyond Task 7's smoke run.

### Task 6: The judge (main)

**Files:**
- Create: `src/main/kitchen-judge.js`
- Test: `test/kitchen-judge.test.js`

**Interfaces:**
- Produces: `MODELS = ['qwen3.5:9b', 'qwen3.5:4b', 'gemma4:12b', 'qwen3-vl:8b']` (from the research), `findVisionModel(fetch) -> name|null` (installed models from `/api/tags` minus `/embed/i`, first by `MODELS` order, else the first whose `/api/show` capabilities include `vision`; cached 60 s), `preload(fetch)` (an empty `/api/chat` with `keep_alive` when a bake starts), `askKitchenJudge({ images, reports, order }, { fetch, log, rand }) -> verdict|null`, `readKitchenVerdict(raw, { A: who, B: who }) -> verdict|null`, `schemaFor(n)` (`{ boxA, boxB, winner: 'A'|'B'|'tie' }`, or only `boxA` in practice).
- Request: `stream: false`, `think: false`, `keep_alive: '30m'`, `options: { temperature: 0.2, num_ctx: 8192 }`, a system message with the rubric (a descriptor for each score 1..5 and the JSON shape), a user message with the measured reports (named box A and B, never the players) and `images` as plain base64. Which player is box A is a coin flip each round (against position bias), mapped back after. The prompt tells the model to trust the measurements over the picture for counts, dough, bake, neatness and the wish.
- Verdict: `{ scores: { [who]: { bake, icing, presentation, inventive, order } }, comments: { [who]: string }, winner: who|null, model }`, every score an integer 1..5, comments trimmed to 200 characters. Keys are read by name, never by order.

- [x] **Step 1: Write the failing tests** with a fake `fetch`: `no Ollama means no judge` (fetch throws → `findVisionModel` null); `a text-only model is not a judge`; `the request carries the images without a data: prefix and the JSON schema` (inspect the body sent to `/api/chat`: `messages[0].images` are plain base64, `format` is `SCHEMA`, `stream` false); `junk JSON gives null`; `scores are clamped to 1..5 and rounded`; `a missing player gives null`.
- [x] **Step 2: Run**, expect FAIL.
- [x] **Step 3: Implement.** Timeouts: 3 s to find a model, 120 s for each of at most two tries (an unusable answer is tried once more, then the game's scorer grades it).
- [x] **Step 4: Run**, expect PASS.

### Task 7: The window: kitchen game and tab

**Files:**
- Create: `src/app/kitchen-game.js`, `src/app/kitchen.js`, `src/app/kitchen.css`
- Modify: `src/app/index.html` (tab button `kitchen-tab` + `kitchen-dot` after Fight, section `data-page="kitchen"` with `#kitchen-root`, the CSS link, scripts `cookie-shapes.js`, `cookie-art.js`, `kitchen-rules.js`, `kitchen-match.js`, `kitchen-game.js`, `kitchen.js` after the fight's), `src/app/app.js` (`GROUPS.rooms` gets `kitchen`; `kitchenShown(name === 'kitchen')`; tab and dot from `live.kitchen`), `src/app/preload.js` (`kitchen`, `kitchenGet`, `onKitchen`, `onKitchenSignal`)

**Interfaces:**
- Consumes: `KitchenMatch`, `KitchenRules`, `CookieArt`, `CookieShapes`, `FightLink`, `window.ba.kitchen(action)`.
- Produces: `class KitchenGame({ canvas, match, me, names, link, onChange })` with `station` ('dough'|'oven'|'decorate'|'serve'), `tool`, `pick` (the cookie being decorated), `draw()`, pointer handling, and `receive(msg)`; `kitchen.js` globals `kitchenShown(on)`, plus the lobby, invite and connect cards, the result card and the tally, the way `fight.js` does them.

- [x] **Step 1: Implement `kitchen-game.js`:** canvas 1000 x 640; top band: the customer (the tree animal picture `ba://asset/tree%2Fitems%2F<name>.png`), the ticket, a patience bar, and a peek at their 6 cookies (size 44); stations below. Dough: click the sheet to cut with the chosen cutter. Oven: two slots showing whose tray and its doneness bar. Decorate: the picked cookie at size 400, freehand icing, flood, toppings, undo. Serve: my box via `drawBox`.
- [x] **Step 2: Implement `kitchen.js`:** lobby (Invite, Practice, tally), the invite/invited/connect cards, the link exactly as `fight.js` makes it (host offers, guest answers, `syncClock`, hello with `judge: have`), Ready, the round, judging (the judge is the host if it has a model, else the guest if it has one, else the host's fallback), the verdict over the link, the host's `result`, the result card. The host waits up to 200 s for the guest's verdict, then grades with the game's scorer. Leaving the tab or a hidden window for 3 s leaves the round, as in the fight. No rematch over the same link: the result card offers Invite again.
- [x] **Step 3: Smoke-run** with `BA_PROFILE=him` and the mock relay: the tab shows for a tester, Practice runs a whole round with the fallback judge, no console errors.

### Task 8: Main wiring

**Files:**
- Modify: `src/main/main.js` (`startKitchen()` with `kitchen.json`; `kitchenIsOpen = () => !!st().testerUnlocked`; `kitchenView()`, `kitchenAction(a)` for invite, join, decline, cancel, leave, signal, result, `judge-check` and `judge`; `kitchenWindowClosed()`; relay routing for `kitchen`; `notifyKitchen`; `live.kitchen = { tab, needsMe }`; a 30 s `kitchen.tick()`), `src/main/ui.js` (`sendKitchen`, `sendKitchenSignal`, IPC `app:kitchen` and `app:kitchen-get`, the window-closed hook)

- [x] **Step 1: Implement**, mirroring the fight's wiring line for line.
- [x] **Step 2: Run `npm test`**, expect all PASS.
- [x] **Step 3: Two-profile run** (`BA_PROFILE=him` and `her`, mock relay, both testers): invite, join, the link opens, both bake, the round ends with the fallback judge, the tally moves on both.

### Task 9: The kitchen's calendar door (Aaron's choice: it unlocks like the snowball fight)

**Files:**
- Modify: `src/main/advent.js` (kind `kitchen`, `KITCHEN_DOOR`, `kitchenDay`, `pickKitchenDay`, `withKitchenDoor`, `KITCHEN_GAP`), `src/main/tree-session.js` (`kitchenOpen(person)`, the door's default title), `src/main/kitchen-session.js` (`doors()` gate, `rememberDoor`, `doorRemembered`), `src/main/main.js` (`kitchenDoors()`, `kitchenIsOpen()`, the demo rule, the activity line), `src/app/kitchen.js` (demo: practice only), `src/app/tree.js` (door card, the Go button, the editor kind), `src/app/calendar-art.js` (`kitchenIcon`)
- Create: `tools/place-kitchen-door.js`
- Test: `test/tree.test.js`, `test/kitchen-session.test.js`

**Interfaces:**
- `KITCHEN_DOOR = { instead: null, door: { kind: 'kitchen', title: 'Cookie kitchen! 🍪', text } }`: like `FIGHT_DOOR`, it takes over the ornament door holding `instead` in place, and that ornament becomes the first of Santa's extras. `instead` stays null until the release picks the door.
- `pickKitchenDay(contents, byDay, release, avoid = []) -> day|0`: the first ornament door at least `KITCHEN_GAP` (3) days after `release` that isn't the fight's door, a pinned door or one in `avoid`, has room for one more extra, and comes before Christmas Eve. `withKitchenDoor(contents, index)` makes the swap.
- `TreeSession.kitchenOpen(person)`; `KitchenSession({ doors })` with "This door isn’t open yet" and "<name> hasn’t opened this door yet"; `rememberDoor('mine'|'theirs')` keeps an opened door in `kitchen.json`.
- `kitchenIsOpen()` = a tester, or this person's kitchen door opened (now, or remembered), or, in the Christmas demo, the demo's own door. A bake together needs both doors; the demo is practice only.

- [x] **Step 1: Write the failing tests** without ever naming the door's real day: the rule on made-up calendars, every day counted from the release (3 days after; skips the fight door, pinned, moved and full doors; never Christmas Eve or Day; 0 when nothing fits); `withKitchenDoor` changes one door only; a test-world kitchen door opens per person; the session's both-doors gate and the remembered door. The default-doors and shipped-doors checks skip while `instead` is null.
- [x] **Step 2: Run**, expect FAIL.
- [x] **Step 3: Implement**, plus the door card ("A new room opened: Rooms → 🍪 Kitchen…"), the "🍪 Go to the cookie kitchen" button, the editor kind "🍪 Cookie kitchen" (extras allowed), the calendar icon (a chocolate-chip cookie with icing, sprinkles and a candy heart in the ornaments' style) and the activity line "🍪 The cookie kitchen is open (Rooms → Kitchen)".
- [x] **Step 4: Run `npm test`**, expect PASS; simulate the release in a scratch copy (pick, set `instead`, `--write`, the tree tests) without printing the ornament or the day.

**At release:** `node tools/place-kitchen-door.js --release YYYY-MM-DD` prints only the ornament; set `KITCHEN_DOOR.instead` to it; run the same command with `--write` to re-encode `assets/advent/doors.dat`; then `npm test`.

### Task 10: Dressing the box before serving (from Aaron's art review)

**Files:**
- Modify: `src/app/kitchen-rules.js` (`BOX`, `DEFAULT_STYLE`, `cleanStyle`, `onRim`, the box in `facts`, `dressLift`, the box's theme pieces), `src/app/kitchen-match.js` (`counter.style`, the `box` move), `src/main/kitchen-judge.js` (`boxLine` in the report), `src/app/kitchen-game.js` (the pickers and stickers at the Serve station, the styled preview, peek and judge picture), `src/app/kitchen.js` (box pictures with the style)
- Not touched: `src/app/cookie-art.js` and `src/app/cookie-shapes.js` (the tuned art replaces them; `drawBox` gets `style` in its options)
- Test: `test/kitchen-rules.test.js`, `test/kitchen-match.test.js`, `test/kitchen-judge.test.js`; `test/cookie-shapes.test.js` now checks only the cutters' contract, so the tuned shapes drop in

**Interfaces:**
- Style (ids only, the art owns the colours): `{ color, pattern, ribbon, bow, liner, note, stickers: [{ kind, x, y }] }`, default `{ color: 'kraft', pattern: 'plain', ribbon: 'red', bow: 'bow', liner: 'white', note: null, stickers: [] }`. Notes are ready-made tags only (`KitchenRules.BOX.notes`, no free text). At most 3 stickers, x and y as 0..1 of the box, on the rim: outside `BOX.CUPS` = `{ x0: 0.1, y0: 0.16, x1: 0.9, y1: 0.9 }`.
- `cleanStyle(raw)` keeps only known ids (anything else falls back to the default; stickers off the rim or past 3 are dropped). `onRim(x, y)`.
- `facts(cookies, order, servedSec, style).box = { color, pattern, ribbon, bow, liner, note (its text), stickers (kinds), themePieces }`. For holiday and winter orders, the theme's stickers (holly, snowflake, star, cane) and the holiday notes count as theme pieces, one cookie's worth at most.
- Presentation: a ribbon, a pattern, a note and stickers add 0.4 each before rounding, at most 1 in all.
- The match's `{ k: 'box', style }` move sends the whole style (refused once served, or with a sticker over the cups), so the peek, the result card and the judge's picture show the box.
- Judge report line: `box: red with dots, gold ribbon and bow, white cups, note 'Happy Holidays!', stickers: holly, star`.

- [x] **Step 1: Write the failing tests**: `cleanStyle` (defaults, unknown ids, no free text, the sticker rules), `onRim`, facts with a style (and the theme pieces by theme), the presentation lift (at most 1, and it can tip a middling set up a grade), the box helping the order by at most one cookie's worth, the style over a fake link and refused after serving, and the report line.
- [x] **Step 2: Run**, expect FAIL.
- [x] **Step 3: Implement**, fitting the lift into the current scorer.
- [x] **Step 4: Run `npm test`**, expect PASS; two-profile run with real clicks (pickers, a sticker on the rim, one refused over the cups, one taken off) and her dressed box matching on his screen.

### Task 11: The kitchen's own window (Aaron's call: the cookies close up)

**Files:**
- Create: `src/app/kitchen.html` (its own small entry with the same CSP: app.css, tree.css, kitchen.css and only the kitchen's scripts), `src/app/kitchen-window.js` (`$`, `el`, `toast` for that window), `src/app/kitchen-card.js` (the main window's Kitchen tab card), `src/main/window-bounds.js` (`fitBounds`)
- Modify: `src/main/ui.js` (`openKitchen()`, `kitchenOpen()`, `app:kitchen-open`; the kitchen's view goes to both windows, the link's offer and answer only to the kitchen window), `src/main/main.js` (`windowOpen` in the view; the notification opens the kitchen window), `src/app/preload.js` (`kitchenOpen`), `src/app/index.html` (the card instead of the game), `src/app/kitchen.js` (the window layout), `src/app/kitchen-game.js` (`KitchenGame.fitCanvas`, a bigger decorate cookie), `src/app/kitchen.css`, `src/app/tree.js` (the door's button opens the kitchen window)
- Not touched: `src/app/cookie-art.js`, `src/app/cookie-shapes.js`
- Test: `test/window-bounds.test.js`

**Interfaces:**
- `fitBounds(saved, workAreas, { width, height, minWidth, minHeight })`: the saved place if at least 120 px of its title bar lands on a screen (kept at least the minimum size and inside that screen), otherwise the default size, which Electron centres. The kitchen window starts at 1280 x 860, goes down to 900 x 620, is titled "Cookie kitchen", and keeps its place in `state.json` (`kitchenBounds`), saved as it moves and when it closes.
- Only the kitchen window plays: the link, the game loop, the judge picture. Closing it is leaving (main's `kitchenWindowClosed`: an open invite is withdrawn, a bake-off is left), and a hidden or covered window gets the same 3 s grace as the fight.
- The main window's Kitchen tab is a card: what's going on (their invite waiting, mine waiting, a bake-off on, or how it works), the season's tally, and "Open the kitchen" or "Bring it to the front". The tab's dot is unchanged.
- The scene keeps its 1000 x 640 shape and fills the room the controls leave: the controls (300 px) sit beside it when the window is wider than 1.25 : 1, under it otherwise. The canvas's pixels follow its size on screen times the pixel ratio. The decorate cookie is 470 of the scene's 640 height.
- No window options that only exist on Windows, so it works the same on her Mac (the Dock icon shows while either window is open).

- [x] **Step 1: Write the failing test** for `fitBounds`: no saved place, a saved place on a screen, kept to the minimum and inside its screen, bigger than the screen, a screen that's gone, a sliver of title bar, junk.
- [x] **Step 2: Run**, expect FAIL; **Step 3: Implement**; **Step 4: Run `npm test`**, expect PASS.
- [x] **Step 5: Two-copy run** (scratchpad `kitchen/kitchen-run.js`): open each kitchen window from the main card, practice with the mouse, a bake-off between the two kitchen windows (her main card and tab dot show his invite), and closing his kitchen window while inviting withdraws the invite on hers; its size is remembered. Screenshots of the card and every station at the new size.

## Calls made by the builder (Aaron can change any of these)

- The kitchen session is the fight's session with its own words and its own `kitchen.json` tally, so the two games share the invite and link code that has already been reviewed.
- Bake time 45 s to golden; burnt from 1.45x; reshape allowed out of the oven below 1.0x.
- Blended verdict: bake and order come from the game's measurements; presentation and inventive from the model; clean icing is the average of the two. The winner is the higher total; the model's pick only breaks a tie.
- The kitchen window shows no Christmas look (the main window's `body.christmas`); it follows the light or dark setting like the rest of the app.
- Customers are the tree's little animals, so the kitchen reuses art Aaron already approved.
- Practice gives 1 to 5 stars (the total ÷ 5) and never counts.
- No rematch over a live link (the fight has one); Invite again starts a new bake, so the kitchen code stays smaller.
- Once the kitchen door is open it stays open after the tree comes down on January 1 (kept in `kitchen.json`), since the kitchen isn't only for Christmas.
- The sticker rim is the box outside `BOX.CUPS`; the art should draw the cups inside that rectangle.
- A tester always has the kitchen, and a tester's computer counts the other person as having it too, so two test copies can bake together.
