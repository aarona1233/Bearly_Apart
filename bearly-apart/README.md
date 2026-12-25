# 🐻 Bearly Apart

> **New here? Follow [START-HERE.md](START-HERE.md)**: setup for you, a one-line install for her.

Little bears run across your partner's screen when you text, poke, or go quiet for too long.

- **"hug", "miss you" or "love you"** in an iMessage (either direction: her Mac reads both) → that bear on the other one's screen.
  Every other text plays nothing (it only resets the "missing you" timer).
- **Nobody's texted for 3 / 6 / 12 hours** → a sad bear peeks in → a bear drags a sword across her window ⚔️ → a MISSING poster
- **Status from your phone** (🍔 hungry, 😴 sleepy, 🏋️ gym…) → a bear acts it out
- **Love notes**: delivered right away, or saved in the "note jar" for her next morning
- **Hearts sent within 20s of each other** → the two bears hug 🫂
- **Visit countdown**, good-morning bear, "while you were away" summary, click a bear to poke back

## How it works

```
 Your iPhone (Shortcut) ─┐                    ┌─► Her Mac app  ◄── reads her local iMessage database
 Your PC app ────────────┼─► ntfy relay ◄─────┤
 Her Mac app ────────────┘   (ntfy.sh)        └─► Your PC app
```

- **iMessage**: Apple doesn't let other apps read notifications, but her Mac keeps a local copy of her messages
  (`~/Library/Messages/chat.db`). The Mac app reads it **read-only**, looking only at messages to and from you.
  It never sends iMessages, and the text of her messages never leaves her Mac. Only "she texted" and any matched
  keyword names (for example `miss-you`) are forwarded to you.
- **Relay**: [ntfy](https://ntfy.sh), a free push-message service. You don't need an account. The "topic" in your invite
  works like a shared password, so keep it between the two of you. What travels over it: event types (kiss, status:hungry, …),
  your names, and love-note text. If you'd rather not use a public server, ntfy can be self-hosted; change the server in `config.json`.

## Setup

Everyone gets the same download; pairing happens inside the app. Step by step, with pictures of what to click:
**[START-HERE.md](START-HERE.md)**.

- **Windows:** run `Bearly Apart Setup.exe`. (SmartScreen: **More info → Run anyway**, once.)
- **Mac:** open `Bearly Apart for Mac.zip` and double-click **Bearly Apart**. The first time, macOS blocks it: **System
  Settings → Privacy & Security → Open Anyway**. Then click **Install** (or **Update**): it puts itself in Applications,
  replacing and quitting any older copy.
- **Linux:** unpack `Bearly Apart for Linux.tar.gz` and run `bearly-apart` inside.

A short setup runs on first launch: your name and bear, then one of you sends an **invite** and the other pastes it
(the invite carries your name, bear, time zone and iPhone number, so nothing else needs typing). On a Mac it then walks
through **Full Disk Access**, which lets the bears notice texts.

> After installing a **new version** on the Mac, macOS treats it as a different app: turn Full Disk Access off and on again for it.

### Your iPhone shortcut (optional, recommended)
This lets you send kisses and statuses from your phone, or by saying "Hey Siri, Bearly".

1. Open **Shortcuts → +**, name it **Bearly**.
2. Add **Dictionary**. For each button you want, add a *Text* item: the key is the button label (`🍔 Hungry`) and the value is
   the **Tags** line from *Settings → 📱 iPhone shortcut* (for example `ba,e.status,s.hungry,f.aaron`).
3. Add **Choose from List** → input: *Dictionary* (it lists the keys).
4. Add **Get Dictionary Value** → *Value* for *Chosen Item* in *Dictionary*.
5. Add **Get Contents of URL**:
   - URL: the URL from Settings (`https://ntfy.sh/ba-…`)
   - Method: **POST**
   - Headers: `Tags` = *Dictionary Value*, `Title` = `Bearly Apart`
   - Request Body: **File** → *Chosen Item* (this text is what shows in push notifications)
6. Tap ⓘ → **Add to Home Screen**. She can build the same shortcut using her own Tags lines.

Want a push on your phone when she sends something? Install the **ntfy** app and subscribe to the same topic.

## Daily use
- **The Bearly Apart window** (click the tray icon on Windows/Linux, or 💗 → Open Bearly Apart… on the Mac):
  - **Send**: big buttons for 💋 kiss, 💗 heart, 🫂 hug, 👉 poke and 🥺 miss you, each showing ✓ once it reached the relay
    (or ✗ with the reason). A **love note** box (send now, or save it for their next morning). **My status**: pick what you're
    up to; their bear acts it out once and it stays next to your name in their 💗 menu until you change or clear it.
    **Recent** lists what you sent and what came in.
  - **Animations**: every animation with a plain name, when it plays, and a ▶ button to preview it on your own screen.
  - **Settings**: names, bears, time zone, quiet hours, what makes the bears wait, pairing, iPhone shortcut.
  - A yellow banner says when bears are waiting and why (snoozed, quiet hours, screen sharing, away…).
  - The top shows whether they're **🟢 here** or **💤 away** (their app says so when it changes: idle, screen locked,
    asleep, quit). Sends to someone who's away wait for them; Recent shows ✓ when it's on its way and **👀 seen** once
    it played on their screen.
- **Updates:** the Mac checks every hour, then downloads, verifies (signed with your release key), installs and
  reopens by itself. Settings → **Updates** has *Check for updates now*. Publishing a version: `npm run publish:mac`
  (see START-HERE.md → Updating later).
- **🎃 Halloween mode** (Oct 30 23:59 → Oct 31 15:59, or the tray switch): ghost bears, a spooky window, Halloween
  Send buttons and the candy game (drag a candy into the trick-or-treating bear's bucket). See START-HERE.md.
- **🩺 Check tab:** tests everything (connection, a real round trip, animations, statuses, texts, updates) and can
  ask the other person's app how it's doing. Runs by itself after each install/update; **Copy report** for help, and **Get their log** pulls the other
  app's recent log over the relay (pieces under 3.5 KB, since ntfy.sh turns bigger messages into attachments).
  Each copy keeps a log, `bearly-apart.log`, in its settings folder.
- **Several computers:** Settings → **Your computers** → *Copy link code*, then on the new computer's setup choose
  *Link this one to it*. Everything they send reaches all of them; your status and what you send show on each.
- **Coming back:** anything that arrived while you were away waits (even through a restart). When you're back: if
  you were gone 20+ minutes, their bear first shows how they felt without you (sad → turning grey → lonely, by how
  long), then a hug; then one line listing what came in; then the highlights (each kind once, newest status, every
  love note). Their screen gets a little "they're back! 👋" bear. "Missing you" nudges pause while they're away.
- Menu bar / tray 💗: the same sends and statuses, snooze, and open the window. If a send from the menu fails, you get a notification.
- **Panic button**: ⌘/Ctrl + Alt + Shift + B hides the bears and snoozes for an hour.
- Bears never play during quiet hours, while the screen is locked or she's away (they wait and replay as a
  "while you were away" summary), while a Focus is on, while Zoom is sharing, or while a full-screen app,
  Zoom, Teams, FaceTime, Keynote, or PowerPoint is in front.

## Your own GIFs 🎬
**Bundled:** the Bubu & Dudu animations in `../animations` are imported by `tools/import-gifs.js` (brown bear = Dudu,
white bear = Bubu). Every animation of **one** bear exists for **both**: `assets/<pose>-brown.png` (Dudu) and
`assets/<pose>-cream.png` (Bubu). Scenes use `<pose>-{pc}.png`, so a kiss from Dudu shows Dudu and one from Bubu shows
Bubu. Where only one bear's GIF exists, the importer **recolours** it: they're the same drawing, Dudu tan with orange
cheeks, Bubu white with pink cheeks (recoloured Bubus keep white ears; Dudu's ears are fur-coloured).

To add more, put the GIF in `../animations`, then run `npx electron tools/import-gifs.js ../animations`. It removes solid
backgrounds and saves transparent animated PNGs into `assets/`.
- **One bear:** add `'file.gif': { pose: 'name', bear: 'brown' }` (or `'cream'`) to the map at the top of
  `tools/import-gifs.js`. You get `name-brown.png` and `name-cream.png`; use `name-{pc}.png` in `assets/scenes.json`.
- **A new Send button:** start the file name with `_` or put a `%` in it (`_Bubu wave.gif`). The importer adds a
  **✨ Bubu wave** button to `assets/sendables.json` and its scene `send-bubu-wave` to `assets/scenes.json`. Change
  the emoji, label and caption (`says`) in `sendables.json`; button order follows that file.
- **Both bears in one picture:** add `'file.gif': 'pair-name.png'` to the map and use it in `assets/scenes.json`.

Then rebuild with `npm run release`.

**Without rebuilding:** you can also add GIFs straight on the computer they'll play on:
Menu → **Open custom GIF folder**, then drop files in there:
- **Quick swap**: a file with *exactly* the same name as a built-in one replaces it (for example a new `heart.svg`).
- **Your GIFs**: copy `assets/scenes.json` into the profile folder (next to `config.json`), then change a scene's
  `"asset"` to your file name, for example `"asset": "dudu-run.gif"`. It reloads as soon as you save.

GIF, PNG, WebP, SVG, and **WebM with transparency** all work. WebM looks much smoother than GIF. To convert a GIF:
`ffmpeg -i dudu.gif -c:v libvpx-vp9 -pix_fmt yuva420p -b:v 0 -crf 30 dudu.webm`.
See [docs/SCENES.md](docs/SCENES.md) for the choreography format.

## Advanced settings
`config.json` lives in the profile folder (shown at the bottom of Settings):
- `keywords`: phrase → keyword name. `kw-<name>` plays when it appears in a text, or the button scene of the same name (`hug`).
- `missing`: hours and scene for each "missing you" level.
- `pauseApps`: apps that pause the bears while they're in front.
- `partner.timezone`, `partnerSleepHours`: no nagging while they sleep.
- `relay.server`, `relay.token`: self-hosted ntfy.

## Development
```
npm install
npm test                 # unit tests (brain, iMessage parsing, relay, queue)
npm run mock-relay       # local ntfy stand-in on :8787
BA_PROFILE=her npm start # run a second copy with its own settings
npm run send -- --server http://127.0.0.1:8787 --topic ba-… --from her kiss
npm run assets           # regenerate placeholder bear art
npm run release          # dist/: Bearly Apart Setup.exe, Bearly Apart for Mac.zip (ad-hoc signed), … for Linux.tar.gz
```
Test hooks: `BA_DEMO=kiss,hug` plays scenes at startup, `BA_OPEN=setup|send|animations|settings` opens the window on that tab, `BA_CAPTURE=dir` saves overlay frames as PNGs, and
`BA_CHATDB=path` points the iMessage watcher at a fake database (`node tools/fake-chatdb.js`).

## The draft game

The Draft tab is the old Draft Night game. `src/main/draft.js` holds the rules (a move turns one small JSON state into the next), `src/main/draft-session.js` keeps computers in step over the relay, `src/main/draft-judge.js` has the AI judge and the friend's judge file, and `src/app/draft.js` draws it. A state travels as one quiet `draft` relay message. It only counts once it comes back from the relay, so every computer agrees on which move won a race. `tools/import-draft.js` re-imports the topic packs and art from the old project into `assets/draft`.

## The photo booth

The Booth tab is open on the days in `OPENINGS` (`src/main/booth.js`), or any day once the tester section is unlocked. An opening can have a theme: Christmas Day's dresses up the tab (`.bt-xmas`) and starts new visits in the look from `THEME_LOOKS`. The Draft tab unlocks with the first opening (`UNLOCK_AT`) and stays. `src/main/booth.js` has the rules and the encryption (fresh X25519 keys per visit, AES-256-GCM), `src/main/booth-session.js` keeps a visit in step over the relay as quiet `booth` messages (applied when they come back, like the draft game), and the photos go up as one sealed ntfy attachment per half (`Relay.upload`). In the window, `src/app/booth-strip.js` draws the strip (designs, filters, bears, words) and `src/app/booth.js` runs the camera, the shared countdown and the screens. Both apps draw the strip from the same photos and settings with seeded randomness, so it comes out the same on both. `tools/make-booth.js` cuts the bear stickers in `assets/booth/` out of the animations.

The Christmas room (Rooms → Christmas) is up from Nov 27 to Jan 1. Season days run 1-36 (Nov 27-30 are 1-4, December is 5-35, Jan 1 is 36); `T.dateName` and `T.doorLabel` turn them into dates. `src/main/tree.js` has the rules (the garland by date, which ornaments each of you has, one tree or two, branch hooks 0-35 and skirt spots 36-43 for the little animals) and how two copies of the tree merge: every part carries the stamp of the op that set it, so copies merge the same in any order. `src/main/tree-session.js` sends each change as a quiet `tree` op (applied when it comes back), and on reconnect sends the whole tree (`sync`) so the other app can answer with what it has (`state`). Before Nov 27 a tester gets a practice tree that only other testers' apps accept. `src/app/tree-art.js` draws the tree and its ornaments on a canvas (32 drawn in code; 37 pictures and little animals from `assets/tree/items`, cut from the `Sort` art by `tools/import-tree-items.py`), for the window (`src/app/tree.js`, drag and drop) and for the overlay, where a `tree` actor in a scene draws a live tree. The bare tree is `assets/tree/tree-bare.png`; its 36 ornament spots were measured from its outline (`assets/tree/tree.json`). The Snowy look is `assets/tree/tree-snowy.png`, made from it by `tools/make-snowy-tree.py`.

The advent calendar shares the tree's state and sync: an opened door is an `open` op, and opened doors merge as a union. `src/main/advent.js` holds the doors' contents (shipped encoded in `assets/advent/doors.dat`; the tester door editor rewrites it when run from the source), the seeded shuffle of contents onto days (seed: both ids and the year, so both apps agree without talking), pinned days, Santa's extras behind a door (`more`, up to `MORE` = 4), the tree-lights door (a tree's lights come on when its owner opens it), and which ornaments a set of opened doors gives. Doors open at each person's own midnight (`TreeSession.doorDay`). `src/app/calendar-art.js` draws the gingerbread house and its 29 doors (November 27 to December 25; door n is season day n). The Christmas demo (main.js `demoAction`, tree.js `trDemoBar`) runs a second `TreeSession` on `tree-demo.json` whose publish echoes locally with a pretend partner, so nothing reaches the relay. Only a tester computer can turn it on (since 0.15.1), and a demo left on is closed at startup if the tester section is locked.

Door 29 (December 25) also plays a video, `assets/advent/letter.dat`. `src/main/letter.js` seals it with AES-256-GCM under a key derived from the pairing topic, so a copy paired differently can't open it and its door works without it (`tv.letter` is false). `tools/seal-letter.js` makes the file from an mp4; pairing again with a new code means sealing it again. The main process serves it as `ba://asset/christmas-letter` with range support, and `src/app/letter.js` plays it between the door opening and that day's event.

The snowman yard (Rooms → Snowman, 0.13) opens with the `yard` door (Dec 5 in the shipped doors, `advent.yardDay`); a few later doors carry bonus snowman parts as Santa extras (`sm-<id>`, `advent.partsFrom`). `src/main/snowman.js` has the parts (name, shelf, which are bonus), `cleanRecipe` and `YardSession`: the work in progress (`yard.json`, opaque to main), my finished snowman and theirs. A finished snowman goes over as a quiet `yard` message (`{ op: 'snowman', at, recipe }`) and the other app answers `got`; until then it's resent on reconnect or when they come back. A recipe is snowballs `[x, y, r, flat]` and parts `[id, x, y, angle, scale, ball]` from the base's bottom centre, capped at 10 balls and 70 parts so it fits one message. The game is in the window: `src/app/snow-physics.js` is a small position-based (XPBD) rigid-body engine with circles and capsules, where a body is a group of pieces (packing merges bodies, pulling a piece off detaches it); `src/app/snow-art.js` draws the yard, snowballs and all 61 parts in code with physics shapes to match (also used by the overlay's `snowman` actor and the door cards); `src/app/yard.js` is the game (rolling picks snow off a height field, cozy packing, hats settling, freezing, the bears from the `assets/yard/bears.webp` sprite sheet). The demo has its own `yard-demo.json` and a pretend partner snowman.

The snowball fight (Rooms → Fight) opens with the `fight` door, one of the shipped doors, placed at release (`advent.fightDay`). A fight runs window to window over one WebRTC link (`src/app/fight-link.js`, Google and Cloudflare STUN, no TURN), because the relay is too rate-limited for movement. The relay carries only quiet `fight` messages: `invite`, `join`, `decline`, `cancel`, `offer`, `answer`, `result` (and `probe` and `probe-answer` for the link test), each a JSON body `{ v, fid, d, ... }` under 3800 bytes (`src/main/fight-session.js`). Invites expire after 10 minutes, the link gives up after 15 s, and 5 s of silence ends a fight as unfinished with no tally change. `src/app/fight-rules.js` has the physics and turn flow (no window needed, so the tests load it), the inviter's window referees and the dodger's window decides each ball. The tester-only link test (Check tab) opens a hidden window on both computers (`src/main/link-probe.js`, `src/app/linkprobe.*`). The bears are strips in `assets/fight/` made by `tools/make-fight-strips.py`.

The cookie kitchen (Rooms → Kitchen, 0.15) opens with the `kitchen` door, placed at release by `tools/place-kitchen-door.js` (`advent.pickKitchenDay`), and is remembered in `kitchen.json` so it outlasts the tree. It plays in its own window (`src/app/kitchen.html`; the tab in the main window is `kitchen-card.js`). A bake runs over the fight's WebRTC link, and `src/main/kitchen-session.js` is the fight's session with its own words and relay type (`kitchen`). `src/app/kitchen-match.js` holds both counters and applies each move to them, and the inviter's window referees the shared oven. `src/app/kitchen-rules.js` has the orders, the bake levels, the icing neatness measure and the fallback scorer. `src/main/kitchen-judge.js` asks a vision model in Ollama (`qwen3.5:9b` first) for scores as strict JSON, with the two boxes in random order, and falls back to the game's scorer if there's no model or no usable answer. Cookies are drawn in code by `src/app/cookie-art.js` on the outlines in `cookie-shapes.js`, and the room, oven, ring timers and cutters by `src/app/kitchen-scene.js`. `KitchenRules.bakeAfter` bakes a tray quickly up to golden and slowly after it, so a tray stays golden for about a minute. A tray out of the oven stays warm for `WARM_SEC`, and while it's warm, `scoot` moves (the matching cutter swirled round a cookie) pull that cookie's spread back in. `KitchenMatch.nextStep` drives the window's Next line and where it moves you. The link's hello carries `KitchenRules.VERSION`, and a bake between two different versions doesn't start.
