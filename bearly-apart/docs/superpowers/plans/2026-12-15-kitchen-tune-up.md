# Cookie Kitchen Tune-up Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the cookie kitchen faster and easier to follow: real icing colours, a quicker oven with ring timers and a bell, hands-on reshaping with matching cutters, big box stickers with a preview, and a drawn kitchen background.

**Architecture:** The rules (`kitchen-rules.js`) and the shared match (`kitchen-match.js`) stay pure and are tested in node. The match gains warm trays, a per-cookie `pull` and a `scoot` move, and it says what to do next (`nextStep`). A new window-only drawing file (`kitchen-scene.js`) draws the room, the oven, the ring timers and the cutters. `kitchen-game.js` uses it for the new oven, the Shape view and the bigger box.

**Tech Stack:** Electron 44 window scripts (shared global scope, CSP `script-src 'self'`), canvas 2D, WebAudio for the bell, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-15-kitchen-tune-up-design.md`

## Global Constraints

Changed after Aaron's first try (too fast): golden after about 60 s (`BAKE.SEC = 70`, then `AFTER_SEC = 172` once golden, through `KitchenRules.bakeAfter`), `SPREAD_PER_SEC = 1/90`, `PATIENCE_SEC = 480`, `WARM_SEC = 30`. The spec's Speed section has the details. The lines below are the values the tasks were built with.

- Golden after `BAKE.SEC = 16` s. Bake thresholds unchanged (`RAW 0.6, UNDER 0.85, GOLDEN_HI 1.2, BURNT 1.45`); `RESHAPE_MAX` is removed.
- `SPREAD_PER_SEC = 0.05`, `PATIENCE_SEC = 300`, `LATE_STEP_SEC = 60`, `WARM_SEC = 15` (was 10; see the Task 5 ruling).
- Scooting: one full turn pulls the edge in by `1/3` of full spread; one move carries at most `0.05`.
- The link's kitchen version is `KitchenRules.VERSION = 2`.
- Don't change the approved cookie, topping or box art. Only the sticker scale (`STICKER_K = 1.7`) and the box's `CUPS` change.
- Never launch the app for testing without `BA_PROFILE=him|her` on the mock relay `127.0.0.1:8797`.
- The kitchen door's day never goes in files, logs or tests.
- No commits: Aaron asks for those. Every changed doc goes through the five cleaning skills and the 8765 service.

## Review Focus

- A tray that cools while the pointer is still swirling: the late move is refused on both windows the same way, and the counters stay equal (Task 3 lockstep test).
- Auto-advance firing mid-drag (icing stroke or swirl): it waits until the pointer is up (Task 5, checked in the two-copy run).
- Both of my trays turning golden while I'm on another station: the oven rows in the panel and the bell still tell me (Task 5, two-copy run).
- An old 0.15.x window joining a new one: the new side refuses with the version note instead of going out of sync (Task 7).
- A sticker preview hovering over the cups: dimmed, and a click there is refused with the existing note (Task 6, two-copy run).

---

### Task 1: Icing colours show

**Files:**
- Modify: `src/app/cookie-art.js`, `src/app/kitchen.html`
- Test: `test/cookie-art.test.js` (new)

**Interfaces:**
- Produces: `CookieArt.colorOf(name, fallback) -> string`, which looks up `KitchenRules.ICING` when called, not when the file loads. `module.exports = CookieArt` in node. `CookieArt.STICKER_K` (Task 6).

- [ ] **Step 1: Write the failing tests** in `test/cookie-art.test.js`:
  - `named colours resolve even when the art loads before the rules`: with `globalThis.KitchenRules` deleted, require cookie-shapes and cookie-art (fresh: clear the require cache). Then set `globalThis.KitchenRules = require('../src/app/kitchen-rules.js')`. Assert `colorOf('red', '#FFFFFF') === '#D9534F'`, `colorOf('#123456', 'x') === '#123456'` and `colorOf('plaid', '#FFFFFF') === '#FFFFFF'`.
  - `kitchen.html loads the rules before the art`: `html.indexOf('kitchen-rules.js') < html.indexOf('cookie-art.js')`.
- [ ] **Step 2: Run** `node --test test/cookie-art.test.js`. Expected: FAIL (`CookieArt` isn't exported, and the order is wrong).
- [ ] **Step 3: Implement.** In cookie-art, replace `RULES`/`NAMED`/`BURNT` constants with a `rules()` getter used inside `colorOf`, the smoke check, `NOTES` and `CUPS`. Export `colorOf` and add the node export. In kitchen.html, put `kitchen-rules.js` right after `cookie-shapes.js`, before `cookie-art.js`.
- [ ] **Step 4: Run** `npm test`. Expected: all pass.

### Task 2: Faster timings and the version number

**Files:**
- Modify: `src/app/kitchen-rules.js`, `test/kitchen-rules.test.js`

**Interfaces:**
- Produces: the constants in Global Constraints, plus `KitchenRules.WARM_SEC`, `KitchenRules.SCOOT = { PER_TURN: 1/3, STEP: 0.05, R_MIN: 40, R_MAX: 360 }` (radii in the 512 box around (256, 256)), `KitchenRules.VERSION` and `KitchenRules.sweep(ax, ay, bx, by) -> radians`.

- [ ] **Step 1: Update and add tests:**
  - `late serving costs points` becomes `[late(300), late(420), late(2000)]` → `[0, 2, 3]`.
  - `sweep measures circling around the centre`: a quarter turn on radius 150 → `≈ Math.PI / 2` (within 1e-9). A step from angle 3 rad to −3 rad on radius 150 → `≈ 2π − 6` (wraps, absolute). Either point at radius 20 or 400 → `0`.
- [ ] **Step 2: Run** `node --test test/kitchen-rules.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** the constants and `sweep` (angle of b minus angle of a around (256, 256), wrapped to (−π, π], absolute; 0 if either radius is outside `[R_MIN, R_MAX]`).
- [ ] **Step 4: Run** `node --test test/kitchen-rules.test.js`. Expected: PASS. kitchen-match tests may fail until Task 3.

### Task 3: Warm trays, scooting, and what to do next

**Files:**
- Modify: `src/app/kitchen-match.js`, `test/kitchen-match.test.js`

**Interfaces:**
- Consumes: `K.WARM_SEC`, `K.SCOOT`, `K.BAKE.SEC`.
- Produces:
  - Each tray holds `out` (the shared time it last came out, else `null`; `in` sets it back to `null`). Each cookie holds `pull` (spread pushed back, 0 to 1).
  - `warmLeft(who, tray, at) -> seconds` (0 in the oven, never baked, or cooled).
  - `decide(k, who, tray, at)`: refuses `in` for a tray that has cooled.
  - Op `{ k: 'scoot', i, cutter, amt, at }`, allowed when the cookie's tray is free, `warmLeft(...) > 0` at `op.at`, `cutter === cookie.shape`, `0 < amt <= SCOOT.STEP` and the cookie still has spread left. It sets `pull = min(tray.spread, pull + amt)`. `mine()` fills `at` from its own `at`.
  - `cookiesOf` spread is `max(0, trayNow.spread - pull)`. `snapshot` trays include `out`. The `reshape` op is gone.
  - `nextStep(who, at) -> { station, say, tray? }`, first match wins:

| Situation | station | say |
|---|---|---|
| served | serve | `Served! Waiting for the customer.` |
| no dough | dough | `Pick a dough.` |
| fewer than 6 cut | dough | `Cut ${n} more cookie(s): click the dough.` |
| a tray of mine in the oven at golden or past it | oven | `Tray ${t} is golden: take it out!` (dark: `is getting dark`, burnt: `is burning`) |
| a warm tray with spread left on a cookie | shape | `Swirl the matching cutter around tray ${t}'s cookies while they're warm.` |
| a tray with cookies that never baked, out | oven | `Put tray ${t} in the oven.` (oven full: `Wait for a free oven slot for tray ${t}.`) |
| a tray of mine baking | decorate if baked cookies are out, else oven | `Decorate while tray ${t} bakes.` / `Tray ${t} is baking: golden in ${s} s.` |
| fewer than 6 decorated | decorate | `Decorate your cookies (${d} of 6).` |
| otherwise | serve | `Dress your box and serve it.` |

- [ ] **Step 1: Update tests:**
  - Retime `a practice match bakes and serves` and the lockstep test with `K.BAKE.SEC` (out at `SEC`; the guest's trays go in right after the host's come out).
  - Replace the reshape test with `scooting pulls the edge in while warm, with the matching cutter`: out at `SEC`, then spread `> 0.7`. Wrong cutter → `null`. `amt: 0.06` → `null`. Twenty `0.05` scoots at `SEC + 1` → spread `0`. A scoot at `SEC + 11` → `null`. A scoot on a tray in the oven → `null`.
  - `a cooled tray stays out`: `ovenAsk('in', 0, SEC + 5)` works; after it comes out again, `ovenAsk('in', 0, out + 11)` → `null`.
  - `lockstep: scooting matches on both sides`: the guest scoots while warm, and one scoot is sent with `at` past warm. Both snapshots are equal, and the late one is refused on both.
  - `nextStep walks a practice bake`: assert `{ station, say }` at each stage of the table (dough, cut, put in, golden, shape, decorate, serve).
- [ ] **Step 2: Run** `node --test test/kitchen-match.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** the interface above.
- [ ] **Step 4: Run** `npm test`. Expected: all pass.

### Task 4: The drawn kitchen (room, oven, timers, cutters, bell)

**Files:**
- Create: `src/app/kitchen-scene.js`
- Modify: `src/app/kitchen.html` (load it after `kitchen-match.js`), `src/app/kitchen.js` (`ktIdle` draws the room)
- Create (practice page, not shipped): `E:\Bearly-Apart-2026-10-22\cookie-art-practice\rooms.html` plus copies of the scripts it needs

**Interfaces (window only, `KitchenScene`):**
- `ROOMS = ['tiles', 'cosy', 'cabin']` and `room` (the default, `'tiles'`). `drawRoom(ctx, kind = room)` paints the whole 1000 x 640 scene: the wall from 0 to 140, the counter below.
- `OVEN = { x, y, w, h }` and `slotRect(i) -> { x, y, w, h }` (window i). `drawOven(ctx, { glow: [bool, bool], t })` draws the body, windows, racks and the warm light.
- `ring(ctx, x, y, r, bake)`: fills toward bake 1, gold while golden, red toward `BURNT`, with a centre label (`s` left to golden, then `Golden!`, `Dark`, `Burnt`).
- `drawCutter(ctx, shape, x, y, size, { shake = 0 })`: a metal cutter from `CookieShapes.outline(shape, 0)`.
- `steam(ctx, x, y, size, t, amount)`.
- `button(ctx, rect, label, { primary, disabled })`.
- `chime()`: a short, soft WebAudio bell (two sine partials, about 0.8 s decay).

- [ ] **Step 1:** Write `kitchen-scene.js` in the art's style (outline `#4a251f`, flat fill, one shade).
- [ ] **Step 2:** Make the practice page show all three rooms under a sample scene (ticket, oven with a tray and a ring, cutters). Start the `cookie-art-practice` preview and take a screenshot of each.
- [ ] **Step 3:** Point `ktIdle` and `KitchenGame.draw` at `KitchenScene.drawRoom`. Run `npm test`. Expected: all pass.

### Task 5: The oven, the next step, auto-advance and the Shape view

**Files:**
- Modify: `src/app/kitchen-game.js`, `src/app/kitchen.css`

**Interfaces:**
- Consumes: Task 3's `warmLeft`, `nextStep` and `scoot`; Task 4's `KitchenScene`; `KitchenRules.sweep` and `SCOOT`.
- Produces: stations `'dough' | 'oven' | 'shape' | 'decorate' | 'serve'` (the Shape tab shows only while a tray of mine is warm). `this.hits = [{ rect, fn }]` holds the canvas buttons, rebuilt every frame and checked first on pointer down.

- [ ] **Step 1: The oven station.**
  - It uses `KitchenScene.drawOven` with a ring beside each slot.
  - It shows Take out on a slot holding my tray and Put in on each of my counter trays (canvas buttons).
  - A slot glows while my tray is golden. The panel has no oven buttons on this station.
- [ ] **Step 2: Every station.**
  - The panel's first row is `Next: ${say}` (class `kt-next`).
  - On the other stations, one row per tray of mine in the oven: `Tray N: <ring label>` and Take out.
  - The panel re-renders only when that text or the counter changes (checked each frame).
  - The bell rings once per bake when a tray of mine reaches `UNDER`.
- [ ] **Step 3: Auto-advance.**
  - After my 6th cut, go to the oven (after 0.5 s).
  - When my tray comes out, go to Shape for that tray.
  - When the Shape tray cools, go to the oven if a tray of mine is in it or waiting, else to Decorate.
  - Never switch while the pointer is down: wait until it's up.
- [ ] **Step 4: The Shape view.**
  - The warm tray's 3 cookies are drawn big, with a warmth bar and steam.
  - A rack of 8 cutters sits on the right. Clicking one picks it up, and it follows the pointer.
  - Pressing on a cookie with the wrong cutter shakes the cutter and shows the note `This one needs the ${shape} cutter.`
  - Swirling with the right cutter adds `sweep()` turns. Each time they reach `SCOOT.STEP`, a `scoot` move goes out; on pointer up, anything left over above 0.005 goes out too.
  - With no cutter held, a press shows `Pick up a cutter from the rack first.`
- [ ] **Step 5:** Run `npm test`. Expected: all pass. The view itself is checked in Task 8.

### Task 6: Big stickers with a preview

**Files:**
- Modify: `src/app/kitchen-rules.js` (`BOX.CUPS = { x0: 0.15, y0: 0.22, x1: 0.85, y1: 0.86 }`), `src/app/cookie-art.js` (`STICKER_K = 1.7` in `drawBox`), `src/app/kitchen-game.js`, `src/app/kitchen.css`, `test/kitchen-rules.test.js`

- [ ] **Step 1: Test** `stickers fit on the wider rim`: `onRim(0.1, 0.5)` and `onRim(0.5, 0.15)` are true, `onRim(0.2, 0.5)` is false. Run it: FAIL.
- [ ] **Step 2: Implement.**
  - Set `CUPS` and `STICKER_K`.
  - `SERVE_BOX = { x: 150, y: 150, w: 700, h: 440 }`.
  - The hit radius is `34 * min(w / 900, h / 520) * STICKER_K`.
  - Sticker chips hold a 40 px canvas drawn with `CookieArt.drawSticker`.
  - On Serve, the picked sticker follows the pointer at 0.6 opacity (0.25 off the rim).
- [ ] **Step 3:** Run `npm test`. Expected: all pass.

### Task 7: Same version on both ends

**Files:**
- Modify: `src/app/kitchen.js`

- [ ] **Step 1:** The hello sends `v: KitchenRules.VERSION`. A hello whose `v` (missing counts as 1) differs closes the link and sets `ktNote = { kind: 'version' }`. The note card says `${them}'s app is on a different version. Update both apps, then invite again.` with Invite again, Practice and Back.
- [ ] **Step 2:** Run `npm test`. Expected: all pass.

### Task 8: Check it for real, then the docs

- [ ] **Step 1:** Run `npm test`. Expected: 0 failures.
- [ ] **Step 2:** Run the two-copy check (him and her profiles, mock relay, CDP).
  - Practice: walk every station and take screenshots of the oven (ring and glow), Shape (cutter mid-swirl), Decorate (red and green icing) and Serve (a big sticker plus the preview).
  - Bake together: scoot on both sides, then check the snapshots match. Restore both profiles.
- [ ] **Step 3:** Update the kitchen parts of `START-HERE.md` and `README.md` (timings, Shape, stickers), and run the cleaning on them, this plan and the spec.
