# Snowball Fight Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A real-time snowball fight between Aaron (Dudu) and Yimei (Bubu) in a new Rooms tab, opened by a calendar door, played over a direct WebRTC link, with a practice mode against a computer-played bear and a silent link test with her Mac before the door opens.

**Architecture:** The game rules (physics, the turn flow, the cheat) and the computer player are pure modules in `src/app` that the window loads as scripts and the tests load with `require`. The main process keeps the invites, the connection setup messages, the season tally and the link test's relay messages in `src/main/fight-session.js` (no Electron, like the Booth). The window makes the WebRTC link (`fight-link.js`), runs the fight (`fight-game.js`), draws it (`fight-draw.js`) and shows the tab (`fight.js`). The inviter's window is the referee for the turn flow, and the dodger's window decides each ball.

**Tech Stack:** Electron 44, vanilla JS (window scripts share one global scope; no modules, no inline styles: CSP `style-src 'self'`), `node --test`, Python 3 with Pillow for the art cut, ntfy relay, WebRTC data channels.

**Spec:** `docs/superpowers/specs/2026-12-05-snowball-fight-design.md` (read it first; this plan argues from it). The approved demo is at `E:\Bearly-Apart-2026-10-22\snowball-demo` (game.js, make-strips.py, art/); serve it with the `snowball-demo` entry in `E:\Bearly-Apart-2026-10-22\.claude\launch.json` (http://localhost:8790) to compare feel.

## Global Constraints

- Repo root for every path below: `E:\Bearly-Apart-2026-10-22\Bearly Appart\bearly-apart` (the git root is its parent, `Bearly Appart`).
- Never write the fight door's day anywhere: not in code comments, tests, commit messages, docs or chat. Tests check it without spelling it out.
- Never print the relay topic or token. Never commit anything from `~/.bearly-apart-signing`.
- Commits: one local commit per task, only once Aaron has said committing is fine for this build. Push and publish only when Aaron says so in that turn.
- Every relay message body stays under 3800 bytes (`MAX_MESSAGE`).
- Characters: config `character` `'brown'` is Dudu (`'dudu'`), `'cream'` is Bubu (`'bubu'`).
- Physics and timing values are the demo's: `GRAV 1500`, `BGRAV 2100`, `HOP_V 680`, `SPEED 300`, `BALL_R 11`, `WINDUP 0.6`, `TURN 8`, `GAP 0.8`, `MAX_V 1150`, `MIN_V 260`, `HALF 36`, `TALL 112`, `LOW 60`, `ZONE {dudu:[60,336], bubu:[664,940]}`, `FORT0 {dudu:{x:384,w:96,h:86}, bubu:{x:616,w:96,h:86}}`, fort chip 7, fort floor 38, yard units 1000 x 700 with the ground at 620 (`SnowArt.GROUND`).
- Counts: 3, 6, 8 or a custom 1 to 30. Invites expire after 10 minutes. The link gives up after 15 s. Silence of 5 s ends a fight as unfinished. Positions about 30 times a second, drawn about 100 ms behind.
- The cheat: Bubu's side only, once per fight, never in sudden death, 80% if Bubu is behind or tied when she runs out, 30% if ahead, rolled from the fight seed.
- STUN servers: `stun:stun.l.google.com:19302` and `stun:stun.cloudflare.com:3478`. No TURN.
- Copy is in the app's voice (short, warm, curly apostrophes like the existing strings). Any `.md` file made or changed goes through the cleaning skills before the turn ends (Aaron's rule).
- Tab label: `❄️ Fight` (five Rooms tabs now share the row).

## Review Focus

1. Both people press Invite within a second of each other: there must be one fight, not two half-made ones. (Task 6 test `crossing invites end in one fight`.)
2. An invite replayed by the relay hours later, or one whose inviter has closed the app: no notification for an invite older than 10 minutes, and joining a dead invite ends in "That invite ran out" within 15 s, not a spinner forever. (Task 6 tests `stale invites are ignored` and `joining an invite nobody answers runs out`.)
3. The window at its narrowest (420 px) or resized mid-aim: the five Rooms tabs fit on one row, and the drag still maps to the right spot in the yard. (Task 9 verification steps.)
4. A button still has keyboard focus when the fight starts (Ready, Rematch): Space must hop, not press the button again, and the arrows must not scroll the page. (Task 9 verification steps.)
5. One side hides the window, closes it to the tray or switches tabs mid-fight: the other side sees it end within 5 s, nobody's tally changes, and both main processes are back to idle so a new invite works. (Task 6 test `leaving returns to idle`, Task 10 verification steps.)

---

### Task 1: The bear art for the fight

**Files:**
- Create: `tools/make-fight-strips.py` (from the demo's `make-strips.py`)
- Create: `assets/fight/{dudu,bubu}-{idle,run,hit,win,lose}.png`, `assets/fight/bubu-sneaky.png`
- Create: `src/app/fight-art.js` (generated)

**Interfaces:**
- Produces: global `FIGHT_ART` in `src/app/fight-art.js`: `{ dudu: { idle|run|hit|win|lose: { w, h, n, ms, src: [w0, h0] } }, bubu: { …same, sneaky } }`, and strips loaded as `ba://asset/fight%2F<bear>-<anim>.png`. The window can't fetch JSON (no `connect-src`), which is why the table is a script.

- [ ] **Step 1:** Port `make-strips.py` to `tools/make-fight-strips.py`. Usage: `python tools/make-fight-strips.py` (reads `assets/*.png`, writes `assets/fight/` and `src/app/fight-art.js`). Animations exactly as the approved demo: idle = `happy-<c>` frames `[4, 14]` cropped with the whole animation's box (ms 0), run = `happy-<c>` (70 ms), hit = `sad-<c>` (90), win = `dance-<c>` (100), lose = `cry-<c>` (brown 100, cream 110), sneaky = `wave-cream` frames 0-4 (110). Frame height 220. The header comment says what it cuts and from where.
- [ ] **Step 2:** Run `python tools/make-fight-strips.py`. Expected: 11 PNGs in `assets/fight/`, and `src/app/fight-art.js` starting with `// Made by tools/make-fight-strips.py` and defining `const FIGHT_ART = {…}` with `FIGHT_ART.dudu.idle.n === 2`.
- [ ] **Step 3:** Commit: `git add tools/make-fight-strips.py assets/fight src/app/fight-art.js` then `git commit -m "Snowball fight: the bears' animations"`.

### Task 2: The rules: bears, snowballs, forts, aiming

**Files:**
- Create: `src/app/fight-rules.js`
- Test: `test/fight-rules.test.js`

**Interfaces:**
- Produces global `FightRules` (and `module.exports = FightRules` when `module` exists, the snow-art.js pattern). It exports the constants in Global Constraints under those names, plus `W`, `H`, `G = 620`, `FORT_MIN = 38`, `FORT_CHIP = 7`, `CUSTOM_MAX = 30`, `OTHER = { dudu: 'bubu', bubu: 'dudu' }` and `DIR = { dudu: 1, bubu: -1 }`, and:
  - `newBear(name: 'dudu'|'bubu') → { name, x, y: 0, vx: 0, vy: 0, duck: false }` (x 200 for Dudu, 800 for Bubu)
  - `newForts() → { dudu: {x,w,h}, bubu: {x,w,h} }` (copies of FORT0)
  - `stepBear(bear, input: { dir?: number, hop?: boolean, duck?: boolean }, dt: number) → void`
  - `box(bear) → { x0, x1, y0, y1 }`
  - `hand(bear) → { x, y }` (24 toward the other bear, 104 up)
  - `stepBall(ball: { x, y, vx, vy, from, minD }, dt, target: bear, forts) → null | 'hit' | 'fort' | 'ground' | 'out'` (the fort checked is the target's)
  - `aimVel(drag: { x0, y0, x, y }, thrower: 'dudu'|'bubu') → { vx, vy } | null` (factor 4.4; null when slower than `MIN_V` or when `vx * DIR[thrower] < 60`; clamped to `MAX_V`)
  - `chip(fort) → number` (the new height)

- [ ] **Step 1: Write the failing tests** in `test/fight-rules.test.js` (`const R = require('../src/app/fight-rules.js')`):
  - `a hop goes about as high as the demo's and lands`: step a Dudu with `{hop:true}` once, then `{}` at dt 1/120 for 1 s, tracking the peak. Assert the peak is within `HOP_V**2 / (2*BGRAV) ± 5` and the bear ends with `y === 0`.
  - `bears stay in their own half and can't move while ducking`: a Dudu at x 330 with `{dir:1}` for 1 s has `x === 336`, and a Bubu at x 670 with `{dir:-1}` has `x === 664`. A ducking bear given `{dir:1, duck:true}` doesn't move, and `{duck:true}` in the air leaves `duck === false`.
  - `a flat ball at a standing bear hits, at a ducking bear behind its fort it hits the fort, over everything it lands`: build the three balls from `hand(dudu)` with velocities solved for a target, then step them. Assert `'hit'`, `'fort'` (Bubu ducking at x 664) and `'ground'` (a ball aimed short at x 500).
  - `aiming mirrors for Bubu`: `aimVel({x0:500,y0:300,x:400,y:350},'dudu').vx > 0` and `aimVel({x0:500,y0:300,x:600,y:350},'bubu').vx < 0`. The first drag gives `null` for Bubu, a 10-unit drag gives `null`, and a 1000-unit drag has speed `=== MAX_V` (to 1e-6).
  - `a fort shrinks 7 per block and never below 38`: chipping 10 times from 86 gives `[79, 72, 65, 58, 51, 44, 38, 38, 38, 38]`.
- [ ] **Step 2:** Run `node --test test/fight-rules.test.js`. Expected: FAIL (`Cannot find module`).
- [ ] **Step 3:** Implement `src/app/fight-rules.js` with the signatures above, porting the demo's `stepBear`, `box`, `hand`, `stepBall` (fort test with `u` clamped to ±0.98 and `ball.y + BALL_R*0.7 > top`) and `aimVel` (mirrored by `DIR`).
- [ ] **Step 4:** Run `node --test test/fight-rules.test.js`. Expected: PASS.
- [ ] **Step 5:** Commit `src/app/fight-rules.js test/fight-rules.test.js`: "Snowball fight: bears, snowballs, forts and aiming".

### Task 3: The rules: the turn flow, the cheat, the coin

**Files:**
- Modify: `src/app/fight-rules.js`
- Test: `test/fight-rules.test.js`

**Interfaces:**
- Produces, on `FightRules`:
  - `rng(seed: string) → () => number` (deterministic: a string hash seeding mulberry32)
  - `coin(seed) → 'dudu'|'bubu'` (from `rng(seed + ':coin')`)
  - `cheatRoll(seed, behind: boolean) → boolean` (`rng(seed + ':cheat')() < (behind ? 0.8 : 0.3)`)
  - `newMatch({ count, seed }) → match`: `{ count, seed, first: null, thrower: null, half: 1, sd: null, balls: {dudu, bubu}, score: {dudu:0, bubu:0}, forts: newForts(), cheated: false, last: null, await: 'start', winner: null }`
  - `apply(match, step) → match` (mutates and returns it). Steps:
    - `{k:'start', first}` sets `first`/`thrower` and gives both bears `count` balls.
    - `{k:'turn'}`
    - `{k:'ball', id, out, fortH}` decrements the thrower's balls, scores a `'hit'`, and sets the dodger's fort height when `fortH` is given.
    - `{k:'switch'}` flips the thrower and sets `half = 2`.
    - `{k:'cheat'}` sets `balls.bubu = 1` and `cheated = true`.
    - `{k:'sd'}` sets `sd = {step: 0}`, `thrower = first` and gives the thrower 1 ball.
    - `{k:'sdnext'}` advances sudden death as in the demo's `sdNext`.
    - `{k:'end', winner}` sets `winner` and `await = null`.
    - `last = step.k`. `await` becomes `'ball'` after turn, `'decide'` after ball and `'turn'` after start, switch, cheat, sd and sdnext.
  - `next(match) → { step, delay } | null`: null while `await` is `'ball'` or null. For `'turn'` it gives `{k:'turn'}`. For `'decide'` it applies the demo's `afterBall` rules in order:
    1. If the thrower has balls left: turn.
    2. If Bubu just ran out, there's no cheat yet and no sudden death, and `cheatRoll(seed, score.bubu <= score.dudu)`: cheat.
    3. In sudden death, at step 0: sdnext.
    4. In sudden death, at step 1: end if the scores differ, otherwise sdnext.
    5. In half 1: switch.
    6. Otherwise: end if the scores differ, otherwise sd.
  - `DELAYS = { start: 6.4, ball: 0.8, switch: 1.6, cheat: 4.8, sd: 1.9, sdnext: 1.2 }`. `delay` is `DELAYS[match.last]`.

- [ ] **Step 1: Write the failing tests:**
  - `a 3-ball fight: one half each, then the most hits wins`: run `newMatch({count:3, seed:'t1'})`, then `apply start first:'dudu'`, then loop `next`→`apply`, feeding `out` from the script `['hit','ground','fort', 'hit','hit','ground']`. Pick a seed where `cheatRoll('t1', false)` is false and assert it. The step kinds must equal `['turn','ball','turn','ball','turn','ball','switch','turn','ball','turn','ball','turn','ball','end']`, with `winner === 'bubu'` and score `{dudu:1, bubu:2}`.
  - `Bubu's cheat: once, only when she runs out, never in sudden death`: find a seed with `cheatRoll(seed, true)` true. Bubu throws first and misses all 3, then the next step kind is `'cheat'` and `balls.bubu === 1`. After that ball the next is `'switch'`, not a second cheat. In a match that reaches sd, there's never a `'cheat'` step.
  - `sudden death: one each until one gets the edge`: a 1-ball fight `['ground','ground']` gives sd, then `['ground','ground']` gives sdnext, then `['hit','ground']` gives `end` with winner `first`.
  - `the cheat roll is 80% behind and 30% ahead`: over seeds `'s0'..'s1999'`, the rates are within ±0.04 of 0.8 and 0.3.
  - `the coin is fair and the same on both computers`: the same seed gives the same side twice. Over 2000 seeds, Dudu's share is within ±0.04 of 0.5.
- [ ] **Step 2:** Run `node --test test/fight-rules.test.js`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement the interfaces above in `src/app/fight-rules.js`.
- [ ] **Step 4:** Run `node --test test/fight-rules.test.js`. Expected: PASS.
- [ ] **Step 5:** Commit: "Snowball fight: the turn flow, sudden death and Bubu's extra snowball".

### Task 4: The computer player (practice)

**Files:**
- Create: `src/app/fight-bot.js`
- Test: `test/fight-bot.test.js`

**Interfaces:**
- Consumes: `FightRules` (global in the window; `require('./fight-rules.js')` in node).
- Produces global `FightBot` (plus `module.exports`):
  - `FightBot.reactDelay(rnd) → seconds`: `0.2..0.36`, plus 0.18 with a 20% chance.
  - `FightBot.dodge(ball, bear, forts, rnd) → plan`: `plan.f(t, bear) → input`. It simulates every plan against a ball whose velocity is off by `gauss*0.07`, takes the cheapest safe plan (margin > 6), and makes a random choice 12% of the time. The plans are the demo's `PLANS`, mirrored for the side: "toward my fort" means toward `ZONE[bear.name]` nearest the middle.
  - `FightBot.aim(bot, target, rnd) → { vx, vy }`: the demo's `botAim`, for either thrower. It lobs 80% of the time when the target is ducking near its fort and 30% otherwise, leads by `rand(0, 0.8)`, and adds the same noise.
  - `FightBot.wander(bot, mem, rnd, now, throwing) → input`: the demo's wander. `mem` is the bot's scratch object, which sometimes hides behind the fort when not throwing.

- [ ] **Step 1: Write the failing tests** (seeded `rnd = FightRules.rng('bot')`, so they're stable):
  - `a perfectly aimed fastball hits the bot about 43% of the time, a lob about 30%`: 1500 trials each for a Bubu bot (react, then dodge, then fly), as the demo's measurement. Assert the flat rate is in `[0.36, 0.50]` and the lob rate in `[0.23, 0.37]`.
  - `the bot dodges the same way when it plays Dudu`: the same trial mirrored (a Dudu bot, Bubu throwing). The rates are within ±0.07 of the Bubu bot's.
  - `the bot's throws land on a bear that stands still`: 500 throws from each side at a standing target. At least 85% would hit.
- [ ] **Step 2:** Run `node --test test/fight-bot.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `src/app/fight-bot.js` by porting the demo's `PLANS`, `simPlan`, `botDodge`, `botAim` and `botInput` wander, mirrored by side, with `Math.random` replaced by `rnd`.
- [ ] **Step 4:** Run `node --test test/fight-bot.test.js`. Expected: PASS.
- [ ] **Step 5:** Commit: "Snowball fight: the computer player for practice".

### Task 5: A calendar door can be the snowball fight

**Files:**
- Modify: `src/main/advent.js` (`KINDS` :17, the extras check :70, a `FIGHT_DOOR`, `dealDoors` :31-46, a `fightDay`, exports :172)
- Modify: `src/main/tree-session.js` (`reward` :114-129, a `fightOpen` beside `yardOpen` :132-136)
- Test: `test/tree.test.js`

**Interfaces:**
- Produces:
  - `advent.FIGHT_DOOR = { instead: null, door: { kind: 'fight', title: 'Snowball fight! ❄️', text: <one or two sentences in the app's voice about the forts being built and who throws first> } }`. `dealDoors()` replaces the entry whose item is `FIGHT_DOOR.instead` the way it does for the yard, but only when `instead` is set. Task 14 sets it.
  - `advent.fightDay(contents, byDay) → number` (0 when there's no fight door)
  - `TreeSession#fightOpen(person = this.me()) → boolean`
  - `reward()` gives the default title `'Snowball fight! ❄️'` for kind `fight`.

- [ ] **Step 1: Write the failing test** `a fight door: kept by cleanContents with its Santa extras, found by fightDay, opened per person`:
  - `A.cleanContents([{ kind: 'fight', more: ['bell', 'goose'] }], kinds)[0]` keeps kind `'fight'` and `more` `['bell','goose']`.
  - `A.fightDay` finds it after `order`, and returns 0 for `DEFAULT_CONTENTS` while `FIGHT_DOOR.instead` is null.
  - Using the test file's `world()`, a tree whose doors put a fight door on its test day: `fightOpen('aaron')` is false until Aaron opens that door, then true. `fightOpen('yimei')` stays false until Yimei opens hers.
- [ ] **Step 2:** Run `node --test test/tree.test.js`. Expected: the new test FAILS and the existing ones pass.
- [ ] **Step 3:** Implement the interfaces.
- [ ] **Step 4:** Run `npm test`. Expected: PASS (every suite).
- [ ] **Step 5:** Commit: "A calendar door can open the snowball fight".

### Task 6: The fight's relay messages, invites and tally (main, no Electron)

**Files:**
- Create: `src/main/fight-session.js`
- Test: `test/fight-session.test.js`

**Interfaces:**
- Consumes: `relay.toTags` / `relay.fromNtfy` (tests), `FightRules.CUSTOM_MAX` (copy the value 30 here; main doesn't load window scripts).
- Produces: `class FightSession` with `constructor({ config, publish: (status, text) => Promise<{ id, time }>, device, now = Date.now, load, save, notify = () => {}, onChange = () => {}, onSignal = () => {}, onProbe = () => {}, doors = () => ({ mine: false, theirs: false }), log = () => {} })`. Relay type `'fight'`, the kind in `status`, and the body JSON `{ v: 1, fid, d: device, … }`.
  - `view() → { status, fid, role, count, seed, me, them, names: { me, them }, invite, tally: { dudu, bubu }, needsMe, canInvite, why }`.
    - `status` is one of `'idle' | 'inviting' | 'invited' | 'joined' | 'elsewhere' | 'declined' | 'expired' | 'cancelled'`.
    - `role` is `'host' | 'guest' | null`. `me` and `them` are `'dudu' | 'bubu'` from the characters.
    - `invite` is `{ fid, count, at, mine } | null`. `needsMe` means a fresh invite from them is waiting.
    - `why` is the reason Invite is off, for example `` `${them} hasn’t opened this door yet` ``, without the day.
  - `invite(count) → Promise<{ ok, error? }>`: makes `fid` and `seed` (random base32, 12 characters), publishes `invite { count, seed }`, and sets status `'inviting'`. Refused when `!doors().mine || !doors().theirs` or when the count is outside 1..30.
  - `join()`, `decline()` and `cancel() → Promise<{ ok }>` publish `join`, `decline` and `cancel`.
  - `signal({ fid, kind: 'offer'|'answer', sdp }) → Promise<{ ok, error? }>`: publishes `offer`/`answer` with `to` (the other computer's device). It's refused if the body is 3800 bytes or more.
  - `result({ fid, winner, score, cheated, sd }) → Promise<{ ok }>`: host only. Publishes `result`.
  - `leave(fid) → { ok }`: back to `'idle'` and forgets the fight.
  - `probe({ pid, sdp })` and `probeAnswer({ pid, sdp }) → Promise<{ ok }>`: publish `probe` / `probe-answer`. On receipt, `onProbe({ kind, pid, sdp })` is called, for a `probe` from the partner or a `probe-answer` addressed to this device.
  - `onEvent(ev)` handles every `'fight'` event from me or the partner (echoes included), ignoring events from this device.
  - `tick()` expires invites at 10 minutes and a guest's unanswered join at 15 s (status `'expired'`).
  - Behaviour:
    - The first `join` from one of the partner's computers binds the guest device. A join seen from my own other computer gives `'elsewhere'` there.
    - An `offer` or `answer` is acted on only for the current fid and `to === device`: it calls `onSignal({ fid, kind, sdp })`.
    - A `result` adds to the tally once per fid. Keep the last 50 counted fids in the saved data `{ tally, counted }`.
    - An invite with `now() - ev.at > 10 min` is ignored silently.
    - The partner's invite notifies `` `${them} wants a snowball fight! ${count} snowball${count === 1 ? '' : 's'} each ❄️` ``.
    - A decline notifies the host `` `${them} can’t fight right now` ``.

- [ ] **Step 1: Write the failing tests**, with a `world()` like `test/booth.test.js:79-136`: three computers (`aaron/desk`, `aaron/laptop`, `yimei/mac`), echoes to everyone, `doors` true unless a test sets them false.
  - `invite and join: one guest computer, the other sees elsewhere, offer and answer reach only the right computer`.
  - `crossing invites end in one fight`: both invite before `settle()`. Afterwards exactly one fid is live, one side is host and the other guest, both are status `'joined'`, and no notification is left pending.
  - `stale invites are ignored`: an invite event whose `at` is 11 minutes before `now()` gives no notification and `needsMe === false`.
  - `joining an invite nobody answers runs out`: the host goes offline after inviting, and Yimei joins. After `advance(15_000)` and `tick()`, her status is `'expired'`.
  - `leaving returns to idle`: a joined pair, then `leave(fid)` on both, gives `'idle'`, and a new invite works.
  - `the tally counts each result once on every computer, a replayed result doesn't count twice`: a result delivered twice gives `tally.bubu === 1` on all three computers.
  - `no invite until both doors are open, and the reason doesn't give the day away`: with `doors` `{mine: true, theirs: false}`, `invite()` gives `ok:false`, and `view().why` mentions the partner's name and contains no digit.
  - `every message stays under 3800 bytes`: a signal with a 3900-byte sdp is refused, and every published body in the other tests is under 3800.
  - `the link test messages: a probe reaches her app, the answer reaches only the asking computer`.
- [ ] **Step 2:** Run `node --test test/fight-session.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `src/main/fight-session.js`. Crossing invites: when an invite from the partner arrives while `'inviting'`, the smaller fid wins. The side whose fid lost drops its own invite and joins the winner's automatically. The other side ignores the losing invite.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: "Snowball fight: invites, the connection setup and the tally over the relay".

### Task 7: Main process wiring

**Files:**
- Modify: `src/main/relay.js:7,12` (add `'fight'` to `TYPES` and `QUIET`)
- Modify: `src/main/brain.js:227` (add `'fight'` to the types whose `extra.text` is the body)
- Modify: `src/main/main.js`:
  - `startFight()` beside `startBooth()` (:883)
  - relay routing beside the booth's (:1491)
  - `liveState().fight` (:330)
  - the tree `onOpen` activity line (:1017)
  - `fightIsOpen`, `fightView` and `fightAction` beside the yard's (:1182-1212)
  - `notifyFight`, modelled on `notifyBooth` (:921)
  - `setInterval(() => fight.tick(), 30_000)`
  - the actions object (:1565)
- Modify: `src/main/ui.js` (`sendFight`, `sendFightSignal`; IPC `app:fight`, `app:fight-get`; the window's `closed` handler calls `actions.fightWindowClosed()`)
- Modify: `src/app/preload.js` (`fight`, `fightGet`, `onFight`, `onFightSignal`)

**Interfaces:**
- Consumes: `FightSession` (Task 6), `TreeSession#fightOpen` (Task 5).
- Produces:
  - IPC `app:fight` takes an action and returns `{ ok, error? }`. The action types are `invite {count}`, `join`, `decline`, `cancel`, `leave {fid}`, `signal {fid, kind, sdp}` and `result {fid, winner, score, cheated, sd}`.
  - IPC `app:fight-get` returns the view `{ open, demo, ...session.view() }`. Events `'fight'` (the view) and `'fight-signal'` (`{ fid, kind, sdp }`).
  - Preload: `window.ba.fight(action)`, `fightGet()`, `onFight(fn)`, `onFightSignal(fn)`.
  - `liveState().fight = { tab, needsMe }`.
  - `fightIsOpen = () => !!tree && (tree.isUp() || !!tree.demo) && tree.fightOpen()`. In the demo, `view().demo === true` and only `leave` is accepted (Practice only, nothing reaches the relay).
  - `notifyFight(body)`: title `❄️ Snowball fight`. Skipped when the window is focused, and silent in quiet hours or a snooze. A click calls `ui.openWindow('fight')`.
  - The door's activity line: `❄️ The snowball fight is open (Rooms → Fight)`.
  - `fightWindowClosed()`: when the window closes, `cancel()` if status is `'inviting'`, or `leave(fid)` if `'joined'`.

- [ ] **Step 1:** Make the edits above. Fight events return early like the booth's. `brain.heard(ev)` is called only for an invite from the partner.
- [ ] **Step 2:** Run `npm test`. Expected: PASS (relay and brain suites included).
- [ ] **Step 3:** Smoke test with the mock relay: `npm run mock-relay`, then `$env:BA_PROFILE='him'; npm start` in a second shell. Expected: the app starts with no error in its log, and `window.ba.fightGet()` in the window's dev tools returns `{ open: false, status: 'idle', … }`.
- [ ] **Step 4:** Commit: "Snowball fight: wired into the app".

### Task 8: The direct link

**Files:**
- Create: `src/app/fight-link.js`
- Test: `test/fight-link.test.js` (the pure helpers only)

**Interfaces:**
- Produces global `FightLink` (`module.exports` with the pure helpers when `module` exists):
  - Constants: `ICE` (the two STUN servers), `GATHER_MS = 3000`, `OPEN_MS = 15000`, `SILENT_MS = 5000`, `BEAT_MS = 1000`.
  - `static async host() → { link, sdp }` and `static async guest(offerSdp) → { link, sdp }`, plus `link.finish(answerSdp) → Promise<void>` (host). The sdp is sent when gathering completes or after `GATHER_MS`, whichever comes first.
  - Channels: `'ctl'` (reliable, ordered, JSON) and `'pos'` (`ordered: false, maxRetransmits: 0`).
  - `link.on('open'|'msg'|'pos'|'close', fn)`, `link.send(obj)`, `link.sendPos(obj)`, `link.close(reason)`. `'close'` gets `'timeout' | 'silent' | 'closed' | 'left'`. Heartbeats every `BEAT_MS`; silence for `SILENT_MS` closes the link with `'silent'`, and not opening within `OPEN_MS` closes it with `'timeout'`.
  - `await link.syncClock()`: 9 ping/pong samples over `'ctl'`. Then `link.now() → seconds` on the host's clock, on both sides.
  - `await link.stats() → { rttMs, kind: 'host'|'srflx'|'prflx'|'relay'|'unknown' }` (the selected candidate pair from `getStats`).
  - Pure helpers: `offsetFrom(samples: [{ t0, t1, their }]) → ms` is `median(their - (t0 + t1) / 2)`, and `rttFrom(samples) → ms` is `median(t1 - t0)`.

- [ ] **Step 1: Write the failing tests:**
  - `the clock offset is the median, so one slow answer doesn't move it`: 9 samples with offset 250 and one outlier at 900 give `offsetFrom === 250`.
  - `round trip is the median`: `rttFrom` of `[5, 6, 7, 300, 6]` gives 6.
- [ ] **Step 2:** Run `node --test test/fight-link.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `src/app/fight-link.js`. The WebRTC parts follow the Dec 5 probe in the spec.
- [ ] **Step 4:** Run `node --test test/fight-link.test.js`. Expected: PASS.
- [ ] **Step 5:** Commit: "Snowball fight: the direct link".

### Task 9: The tab, the drawing and Practice

**Files:**
- Create: `src/app/fight-draw.js` (global `FightDraw`), `src/app/fight-game.js` (global `FightGame`), `src/app/fight.js` (the tab), `src/app/fight.css`
- Modify: `src/app/index.html`:
  - the `<link>` to fight.css
  - the subtab `<button data-tab="fight" id="fight-tab" hidden>❄️ Fight<span class="tab-dot" id="fight-dot" hidden></span></button>` after the yard's (:44)
  - `<section data-page="fight"><div id="fight-root"></div></section>`
  - the scripts after `yard.js`, in this order: `fight-art.js`, `fight-rules.js`, `fight-bot.js`, `fight-link.js`, `fight-draw.js`, `fight-game.js`, `fight.js`
- Modify: `src/app/app.js`:
  - `GROUPS.rooms` becomes `['tree', 'yard', 'fight', 'booth', 'draft']` (:34)
  - `renderLive` sets `fight-tab`/`fight-dot` (:178)
  - `showTab` calls `fightShown(name === 'fight')` (:64)
- Modify: `src/app/app.css` (the narrow `.subtabs` rule, only if the five tabs don't fit; see Step 4)

**Interfaces:**
- Consumes: `FIGHT_ART`, `FightRules`, `FightBot`, `SnowArt`, `window.ba.fight*`.
- Produces:
  - `FightDraw.frame(ctx, scene)`: draws the demo's whole picture. `scene` is `{ now, night, bears, forts, ball, held, particles, floats, says, banner, hud, aim, coin, countdown }`, with `hud = { names, score, balls, timer: 0..1 | null, hint }`. The bears come from the strips, with the idle blink and breath.
  - `new FightGame({ canvas, me, names, count, seed, mode: 'practice'|'net', link?, referee, onEnd(result), onQuit(reason) })` with `start()`, `stop()` and `resize()`. `result` is `{ winner, score, cheated, sd }`.
    - In practice: `referee` is true, the other bear is driven by `FightBot`, and balls at it are decided locally.
    - Keys (`ArrowLeft`/`KeyA`, `ArrowRight`/`KeyD`, `Space`/`ArrowUp`/`KeyW`, `ArrowDown`/`KeyS`) call `preventDefault()` and `blur()` the focused element while a fight runs.
    - The pointer maps through `getBoundingClientRect` on every event.
    - The 8 s throw timer auto-throws (the demo's random throw, mirrored).
  - `fightShown(on: boolean)` for app.js.
  - The tab's states:
    - locked card ("The snowball fight opens with its calendar door.")
    - lobby: the count picker (3/6/8/Custom 1-30), `Invite <them>` (disabled with `view.why`), `Practice vs <Dudu|Bubu>`, and `This season: Dudu n · Bubu n`
    - the fight
    - the result card from the demo, with `Rematch` and `Back`. Practice never calls `result`.
    - In the Christmas demo (`view.demo`): Practice only, with no Invite button.
    - The cheat with a person playing Bubu: during a `cheat` step, the app that owns Bubu drives her bear through the demo's cheat script (walk to her fort, duck, pop up giggling with a line), taking the keys away for those 4.8 s. In practice the same script runs on whichever bear is Bubu.

- [ ] **Step 1:** Port the demo's drawing into `fight-draw.js` and its loop into `fight-game.js`, on top of `FightRules` and `FightBot`. Either bear can be "me" (Yimei plays Bubu on the right and throws left). The aim line and throw path are the approved version: the white dashed pull band with a dark edge and start ring, and the thick white path with a dark edge, fading by 45% over 0.45 s.
- [ ] **Step 2:** Write `fight.js` (the locked card, lobby and Practice wiring), `fight.css` and the `index.html`/`app.js` edits.
- [ ] **Step 3:** Verify Practice in the app. Use a `him` profile with `testerUnlocked`, a test day, and a profile `advent-doors.dat` that puts a fight door on that day (made by encoding `DEFAULT_CONTENTS` with one ornament entry swapped for `FIGHT_DOOR.door`; a scratch script, not committed). Open the door, go to Rooms → Fight and play a 3-ball practice. Expected: the same feel as the demo, the cheat appears when the bot plays Bubu, the result card shows, and the tally doesn't change.
- [ ] **Step 4:** Verify the narrow window (Review Focus 3). Resize to 420 px wide. Expected: `document.querySelector('.subtabs[data-group=rooms]').scrollWidth <= clientWidth`. If it doesn't hold, tighten the `@media (max-width: 500px) .subtabs button` padding in app.css until it does. Mid-aim, resize to 900 px and back. Expected: the release point still matches the pointer (check `FightGame`'s mapped point against the canvas rect).
- [ ] **Step 5:** Verify focus (Review Focus 4): click Practice, press Space during the fight. Expected: the bear hops and no button is pressed again. Press ArrowDown: the page doesn't scroll.
- [ ] **Step 6:** Run `npm test`. Expected: PASS. Commit: "Snowball fight: the tab, the yard and practice against the computer".

### Task 10: Fighting each other

**Files:**
- Modify: `src/app/fight-game.js` (net mode), `src/app/fight.js` (the invite, join, connecting, ready, countdown, result and rematch flow)

**Interfaces:**
- Consumes: `FightLink` (Task 8), `window.ba.fight`/`onFight`/`onFightSignal` (Task 7), `FightRules.apply/next` (Task 3).
- Produces, as the data channel protocol (`'ctl'` JSON; `n` is the referee's step number):
  - `{t:'hello', fid, me}`, `{t:'ready'}`, `{t:'leave'}`, `{t:'rematch'}` / `{t:'rematch-yes'}` / `{t:'rematch-no'}`
  - `{t:'step', n, at, step}`: from the referee (host) only, where `at` is the shared clock time it takes effect. The follower applies steps strictly in `n` order.
  - `{t:'throw', id, x, y, vx, vy, at}`: from the thrower. `at = link.now() + WINDUP`, and both sides launch the ball at `at`.
  - `{t:'ball', id, out, fortH, x, y}`: from the dodger to the referee (when the dodger is the guest). The referee turns it into a `ball` step.
  - `'pos'` messages: `{x, y, duck, vx, sneak, ts}` at about 30 Hz (`sneak` while Bubu's cheat giggle plays). The other bear is drawn 100 ms behind, interpolated between the two surrounding samples.
  - Flow:
    1. The host gets a `join` in the view.
    2. The host calls `FightLink.host()` and then `ba.fight({type:'signal', kind:'offer'})`.
    3. The guest gets `onFightSignal(offer)`, calls `FightLink.guest(sdp)`, and signals the answer.
    4. The host calls `link.finish(answer)`.
    5. On open, both run `syncClock()`.
    6. Ready, then the host sends step `start` with `first = FightRules.coin(seed)`.
  - At `end`, the host calls `ba.fight({type:'result', …})`.
  - Any `close` before `end` shows `` `${them}’s connection dropped` `` (or `` `${them} left the fight` `` for `'left'`), offers Invite again, and calls `leave`.
  - `visibilitychange` to hidden, or leaving the tab, sends `{t:'leave'}` and ends the fight. While you're still inviting, the same thing cancels the invite.
  - A link that never opens (`'timeout'`) shows "Couldn’t connect directly. A strict network can block this." with `Try again` (a new invite with the same count) and `Practice`.

- [ ] **Step 1:** Implement net mode and the flow above. The dodger runs `stepBall` against its own true bear and its own fort. The thrower draws its preview flight and freezes it at the predicted contact point until the outcome arrives.
- [ ] **Step 2:** Run two copies on the mock relay. Copy the scratchpad harness pattern (`demo/yard-run.js`: profiles `him`/`her`, mock relay on port 8797, the Chromium switches `--disable-renderer-backgrounding --disable-backgrounding-occluded-windows --disable-background-timer-throttling --disable-features=CalculateNativeWinOcclusion`, CDP on two ports) into a scratchpad `fight-run.js`. Both profiles get the fight door on the test day, opened. Script it:
  1. Aaron invites with 3, and Yimei's view shows `needsMe`.
  2. She joins, the link opens and both press Ready.
  3. Drive throws from each side through `FightRules`-solved velocities, injected as pointer events.
  4. Expected: both windows show the same score after every ball and the same winner. Both `fightGet().tally` agree, and each went up by 1.
- [ ] **Step 3:** Verify the endings (Review Focus 5):
  - Start a second fight, and mid-fight hide Yimei's window (`win.hide()` via the main process, or `minimize`). Expected: Aaron sees "Yimei left the fight" within 5 s, the tallies are unchanged, and both views are `'idle'`.
  - Repeat by closing her window to the tray. Expected: the same.
- [ ] **Step 4:** Verify a crossing invite and a rematch: both press Invite within 100 ms. Expected: one fight. After it, Rematch on one side and yes on the other start a new fight over the same link, with exactly one more relay `result` message.
- [ ] **Step 5:** Run `npm test`. Expected: PASS. Commit: "Snowball fight: fighting each other over a direct link".

### Task 11: The door's card and picture

**Files:**
- Modify: `src/app/calendar-art.js:435-460` (a `'fight'` branch in `icon`)
- Modify: `src/app/tree.js`:
  - `calRewardCard`: the text for `fight` and the button `❄️ Go to the snowball fight`, which sets `trReward = 0` and calls `showTab('fight')`
  - `CAL_KINDS` (:685): add `fight: '❄️ Snowball fight'`
  - the editor's extras check (:727): `ornament`, `yard` or `fight`

**Interfaces:**
- Produces: `CalendarArt.icon(ctx, { kind: 'fight' }, x, y, size)`, a small pile of three snowballs (`SnowArt.drawBall`) in front of a fort mound, fitting the same box as the yard icon. The reward card text: `A new room opened: Rooms → ❄️ Fight. Invite ${them} to a snowball fight, or practise against the computer first.`

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Verify with a tester profile whose local doors have the fight door on the test day. Open it. Expected: the door's picture, the reward card text and the button (it opens the Fight tab), plus `fight` in the door editor's kind list.
- [ ] **Step 3:** Commit: "Snowball fight: its calendar door".

### Task 12: The link test with her Mac

**Files:**
- Create: `src/main/link-probe.js` (Electron: a hidden probe window)
- Create: `src/app/linkprobe.html`, `src/app/linkprobe.js` and `src/app/linkprobe-preload.js`
- Modify: `src/main/main.js` (`runLinkTest()` and the `onProbe` answer), `src/main/ui.js` (IPC `app:link-test`), `src/app/preload.js` (`linkTest()`)
- Modify: `src/app/index.html` and `src/app/app.js` (a tester-only button `#link-test` in the Check tab beside `#their-log-get`, with a status line)

**Interfaces:**
- Consumes: `FightLink` (Task 8), `FightSession#probe/probeAnswer/onProbe` (Task 6).
- Produces:
  - `runProbe({ role: 'host'|'guest', sdp?, onSdp: (sdp) => void, onAnswer?: Promise<string> }) → Promise<{ ok, kind, rttMs, ms, error? }>` in `link-probe.js`. It opens a `BrowserWindow({ show: false, webPreferences: { preload: linkprobe-preload.js, sandbox: true, contextIsolation: true } })` on `linkprobe.html` (the same CSP as index.html), measures for 3 s once open, then closes the window. There's a hard limit of 30 s.
  - `runLinkTest() → { ok, text }` on Aaron's side, shown on the Check tab. Examples: `` `Connected directly across the internet (srflx), round trip 23 ms` ``, `` `Couldn’t connect: ${error}` `` and `` `${them}’s app didn’t answer within 30 seconds: it may be closed, asleep or not updated yet` ``. It's logged as `[fight] link test: …`.
  - On her side, a `probe` from the partner runs `runProbe({ role: 'guest' })` with nothing shown, and logs `[fight] answered a link test`.

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Verify with the two copies from Task 10. Press the button on `him`. Expected: `Connected … (host), round trip < 5 ms` within 10 s. No window appears on `her`, and her log has the answered line.
- [ ] **Step 3:** Run `npm test`. Expected: PASS. Commit: "Check tab: test the direct link with their app".

### Task 13: The docs

**Files:**
- Modify: `START-HERE.md` (a Snowball fight section: the tab, the door, Practice, the direct link and why the relay can't carry movement, the link test, and the files), `README.md` (Rooms list and relay message types)

- [ ] **Step 1:** Write the sections in the existing docs' voice, without the door's day.
- [ ] **Step 2:** Run every cleaning skill on the changed sections (the service at 127.0.0.1:8765, `clean-user-facing-text` Layer A and the stylometry check, then `humanizer`, `no-ai-slop` and `content-humanizer` on the new prose). Expected: no hidden characters, no em dashes, and a low score.
- [ ] **Step 3:** Commit: "Docs: the snowball fight".

### Task 14: Place the door and release

**Files:**
- Modify: `src/main/advent.js` (`FIGHT_DOOR.instead`), `assets/advent/doors.dat`, `test/tree.test.js` (the shipped-doors test and the default-doors test), `package.json` and `package-lock.json` (two occurrences each, version `0.14.0`)

**Interfaces:**
- Consumes: everything above.

- [ ] **Step 1:** Pick the door with a scratch script (not committed, printing only the ornament item, never the day). The day is the first season day `F` at least 3 days after the release date. `F` must be neither 9 nor 13 (the yard's swap). In the shipped doors for `seedFor(['aaron','yimei'], 2026)`, `F` must hold an `ornament` with at most 2 extras. Set `FIGHT_DOOR.instead` to that ornament's item.
- [ ] **Step 2:** Regenerate `assets/advent/doors.dat` from the current shipped contents. Replace that one entry in place with `{ ...FIGHT_DOOR.door, more: [item, ...more] }` and `advent.encode` it. With `DEFAULT_CONTENTS` changed the same way at the same index, the shipped and default orders still differ only on days 9 and 13.
- [ ] **Step 3: Update the tests:**
  - In `the shipped doors` test, assert `A.fightDay(shipped, s) > 9`, `A.fightDay(shipped, s) === A.fightDay(defaults, d)`, that its `more[0] === A.FIGHT_DOOR.instead`, and that the moved days are still `[9, 13]`.
  - In `the default doors` test, keep "every ornament and animal is behind some door" passing, now with the ornament counted from the fight door's extras.
  - Don't write the day in either test.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Bump to `0.14.0`. Build with `node tools/release.js --no-upload` and `npm run package:win`. Check `dist/update/latest-mac.json` with `verifyManifest` and `sha256File` from `src/main/updater`. Commit: "Snowball fight (0.14.0)".
- [ ] **Step 6:** Ask Aaron. On his go in that turn, run `git push origin main` and `node tools/release.js --no-build`, then check with `gh release download`. Install on Aaron's PC: stop `*BearlyApart*`, then run `dist/Bearly Apart Setup.exe`.
- [ ] **Step 7:** Wait until her Mac reports `0.14.0` (the ping from the Check tab). Run the link test from Aaron's Check tab. If it fails, stop and come back to Aaron with a design for the relay-only fallback before the door's day.
