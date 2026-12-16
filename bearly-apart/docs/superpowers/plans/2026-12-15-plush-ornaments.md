# Plush Ornaments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Six plush ornaments (Mr. Teddy, Bear, Cluster, boiled egg, earmuff buddies, Mr. Peanut) drawn in the tree's style and brought by Santa behind six of the doors left this year.

**Architecture:** The art goes into `TreeArt`'s `DRAW` table like every drawn ornament. The kinds go into `KINDS` in `src/main/tree.js`. The doors allow four extras, the built-in doors deal the plushies too, and a one-off script adds one plushie each to six doors after today's in the shipped `assets/advent/doors.dat`.

**Tech Stack:** Electron, canvas 2D, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-15-plush-ornaments-design.md`

## Global Constraints

- Kind ids: `mr-teddy`, `bear`, `cluster`, `boiled-egg`, `earmuff-buddies`, `mr-peanut`.
- Names shown: `Mr. Teddy`, `Bear`, `Cluster`, `boiled egg`, `earmuff buddies`, `Mr. Peanut`.
- `colors: 1`, own colours (no `ROLES` entry beyond `[]`), finish and size still work.
- Art style: the 512 box, `OL` outline at line width 12, flat fills with `shape()`'s shade and highlights, a red `loop()` on the head.
- `advent.MORE` becomes 4.
- Never write, log or test which day a plushie comes. Tests may check "after today's door", never a day.
- Test copies only on `BA_PROFILE=him|her` with the mock relay. No commits until Aaron asks.

## Review Focus

1. The door editor shows three extra pickers (`src/app/tree.js`, `[0, 1, 2]`), so saving a door with four extras would drop the fourth. It must show `MORE` pickers.
2. A plushie at 100 px on a busy tree must still read as itself, not a brown blob (check on the practice page at tree size).
3. `pickKitchenDay` uses `MORE`. Raising it must not move the kitchen door that already shipped (its tests and `kitchenDay` on the shipped doors).
4. Her app on 0.15.2 opening a door before 0.15.3 arrives: the plushie must appear in her box after the update (boxes are worked out from opened doors, so this holds if the contents change only by adding extras).
5. The Santa card and animation with five things behind one door (one item and four extras) must still fit.

---

### Task 1: Draw the six plushies

**Files:**
- Modify: `src/app/tree-art.js` (six draw functions, `DRAW` and `ROLES` entries)
- Create: `E:\Bearly-Apart-2026-10-22\cookie-art-practice\ornaments\index.html` (outside the repo; loads a copy of `tree-art.js`)
- Test: `test/tree.test.js`

**Interfaces:**
- Produces: `TreeArt.KINDS` includes the six ids; `TreeArt.drawOrnament(ctx, kind, 0, x, y, size)` draws each.

- [ ] **Step 1:** Add test `the plush ornaments are drawn`: for each of the six ids, `TreeArt.KINDS.includes(id)` (load `src/app/tree-art.js` with `require`).
- [ ] **Step 2:** Run `node --test test/tree.test.js`. Expected: that test fails.
- [ ] **Step 3:** Write `mrTeddy`, `bigBear`, `cluster`, `boiledEgg`, `earmuffBuddies`, `mrPeanut` in `tree-art.js`, each `(ctx) => void`, matching the photos as described in the spec, and add them to `DRAW` and `ROLES` (`[]`).
- [ ] **Step 4:** Run the test. Expected: pass.
- [ ] **Step 5:** Practice page: each plushie at 256 px and at tree size (100 px) next to `dudu` and `gingerbread`, plus all six hung on the tree with `drawTree` if it can be driven from the page. Check for console errors, take a screenshot, and send it to Aaron. **Stop here for his OK**, and change the art until he gives it.

### Task 2: The kinds and the built-in doors

**Files:**
- Modify: `src/main/tree.js` (`KINDS`), `src/main/advent.js` (`MORE = 4`, the plushies dealt in `dealDoors`), `src/app/tree.js` (door editor shows `MORE` pickers; `MORE` reaches it in the editor's data)
- Test: `test/tree.test.js`

**Interfaces:**
- Consumes: Task 1's ids.
- Produces: `T.KINDS[id] = { name, emoji, colors: 1, day }` with `day` 16 to 21 (only the no-calendar fallback uses it).

- [ ] **Step 1:** Tests: `the plush kinds have their names` (`T.KINDS['mr-teddy'].name === 'Mr. Teddy'` and the other five), and `a door can hold four extras` (`A.cleanContents([{ kind: 'ornament', item: 'bell', more: ['holly', 'goose', 'cluster', 'bear'] }], kinds)[0].more.length === 4`). The existing test `every ornament and animal is behind some door` now covers the plushies in the built-in doors.
- [ ] **Step 2:** Run `npm test`. Expected: the new tests and the default-doors test fail.
- [ ] **Step 3:** Add the six `KINDS` entries, set `MORE = 4`, deal the six in `dealDoors` as a fourth extra on six spread-out doors, and make the door editor build `MORE` extra pickers.
- [ ] **Step 4:** Run `npm test`. Expected: all pass, including the `pickKitchenDay` tests (Review Focus 3).

### Task 3: The shipped doors

**Files:**
- Modify: `assets/advent/doors.dat`
- Create (scratch, not committed): a script that adds the plushies
- Test: `test/tree.test.js`

- [ ] **Step 1:** Test `the shipped doors bring each plushie once, after Dec 15`: decode `doors.dat`, order it for `['aaron', 'yimei']` and 2026, and assert each id appears exactly once across all doors, only in the `more` of a door whose day is after door 19, and that the shipped kitchen and yard days haven't changed (compare with `kitchenDay` and `yardDay` before the edit, held in the test as "unchanged from the order without plushies").
- [ ] **Step 2:** Run it. Expected: fails (no plushies yet).
- [ ] **Step 3:** The script: decode, find the doors after door 19 that can carry extras, keep six of them spread out (drop the middle one if there are seven), shuffle the six plushies with `A.seedFor`, append one to each door's `more`, check `A.order` is unchanged, encode and write. It prints only "added 6", never days.
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5:** Two-copy check in the him profile with the Christmas demo or a door opened on the mock relay: a door after today shows Santa bringing a plushie, the card fits five things (Review Focus 5), and it hangs on the tree.

### Task 4: Docs

**Files:**
- Modify: `START-HERE.md` (the door editor's "up to three extras" becomes four; the count of ornaments and animals in the built-in doors; a line on the plush ornaments), `README.md` if it lists kinds

- [ ] **Step 1:** Update the lines, then run every changed doc through the cleaning skills and the service.
