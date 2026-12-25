# 🐻 Bearly Apart: install guide

Everyone installs the same download, then a short setup inside the app connects the two of you. No Terminal.

| Part | Who |
|---|---|
| 0. Remove the old version (one time) | both computers |
| 1. Build the downloads | you |
| 2. Install on your computer | you |
| 3. Install on her Mac | her, or you over Zoom |
| 4. Check it works | both |

---

## 0. Remove the old version (one time only)

Versions before 0.2.0 were installed differently. Remove them first so you start clean.

### Your Windows PC

1. **Quit the old app:** right-click the 💗 tray icon (bottom right, click **^** if hidden) → **Quit Bearly Apart**.
   Also close any terminal that's running `npm start`.
2. **Stop it starting with Windows:** **Settings → Apps → Startup** → switch **Bearly Apart** off. (Or Task Manager →
   Startup apps → Bearly Apart → Disable.)
3. **Delete the old builds:** delete the folder `E:\Bearly-Apart-2026-10-22\Bearly Appart\bearly-apart\dist`.
   (`npm run release` makes a fresh one.)
4. **Delete the old settings** (this unpairs you; the new setup pairs you again): delete the folder
   `%APPDATA%\Bearly Apart` (paste that into the File Explorer address bar).

### Her Mac

1. **Quit it:** 💗 in the menu bar → **Quit Bearly Apart**.
2. **Delete the app:** Finder → **Applications** → drag **Bearly Apart** to the Trash.
3. **Delete its settings:** Finder → **Go → Go to Folder…** (⇧⌘G), paste `~/Library/Application Support/`, and drag the
   **Bearly Apart** folder to the Trash.
4. **Remove the old permission:** System Settings → **Privacy & Security → Full Disk Access** → select **Bearly Apart**
   → click **−**.
5. **Remove it from login items:** System Settings → **General → Login Items** → select **Bearly Apart** → **−**.
6. Delete **Downloads → Bearly Apart Installer** and any old Bearly Apart zip.

### Your Debian PC (if you used it)

Quit it, then delete `~/.config/Bearly Apart`, `~/.local/share/applications/bearly-apart.desktop` and
`~/.config/autostart/bearly-apart.desktop`.

---

## The window (0.12)

Three tabs and a gear. **Send** has your status, five quick sends (each shows the bear it plays), a drawer with every other send (with a search), the love note and Recent. **Rooms** holds the seasonal and two-player rooms: Christmas, Snowman and Fight (each from its calendar door), Booth and Draft, picked in a second row; its dot shows when any room is waiting for you. **Bears** is every animation to preview (plus the Christmas demo on a computer with the tester section unlocked). The **gear** (top right) has Settings and Check. Light and dark follow the computer, in cream and espresso with the bears' brown outline.

## 🎲 The Draft tab (Bearly Draft)

The old Draft Night game, with Bubu and Dudu. You each get $20, twelve items go up for bids, and whoever builds the best one wins. Both computers need 0.11 or newer. The tab unlocks with the booth, on November 24, and stays.

- **Take turns:** like a game over iMessage. Make your bid and send it, and they answer whenever they’re free. You get a notification when they bid, pass or win an item, and the Draft tab gets a dot when it’s your move. A game can sit for days: if the relay has forgotten a move, the apps ask each other for it when they come back online.
- **Play live:** both here at once, with a countdown on every item. If two items in a row get no bids, or you press *Switch to taking turns*, it becomes a take-turns game instead of running out the clock.
- **Judges:** each other, the AI judge (needs Ollama on a computer with the app open; your desktop has it), or a friend. For a friend, press *Save the judge file* and send them the file. It holds the two builds and nothing about your connection. They text back a line like “Aaron 4 5 3 2 · Yimei 3 4 5 2”, and you paste it in.

## 📸 The Booth tab (Bearly Booth)

A photo booth for the two of you. It was open on **November 24 and 25, 2026**, and it opens again for **Christmas Day, December 25** (needs 0.15.5 on both computers). It opens at midnight on whichever of your clocks gets there first and closes once both of you are past the day. Your strips stay in the tab after that.

- **Christmas Day:** the booth is dressed up, and new strips start as a Candy Cane strip that says *Merry Christmas ♡*. You can change any of it. New for Christmas: the Candy Cane and Cozy Sweater designs, four colours (Cranberry, Holly, Gold and Frost), Santa hats on the corner bears, and stickers you can wear or place: a Santa hat, antlers and ornaments off your tree, the plushies included.

- **Together:** one of you invites, you pick the look together, both press *I’m ready*, and the countdown runs on both computers at the same moment. Each of the four shots is you on one side and them on the other, meeting in the middle.
- **Take my half now:** take your four whenever you like; they take theirs later and the strip develops once both halves are in.
- **Test mode:** take both halves yourself to try designs and filters. Nothing is sent. Before the unlock, the Booth and Draft tabs show only on a computer with the tester section unlocked (Check tab).
- **Extras:** eight strip designs in any of sixteen colours, seven filters, holiday decorations (Thanksgiving, Christmas, Valentine’s, New Year, Halloween, birthday, anniversary) with sticker packs to match, name tags showing whose side is whose, tiny Bubu and Dudu in the corners, both local times, a date stamp, stickers, a then & now photo as a fifth frame, a note on the back, and a 4x6 print sheet with two strips (one each). Saved strips go to Pictures › Bearly Apart.
- **Privacy:** the photos travel as ntfy attachments sealed with a key only your two apps have (it’s made fresh for each visit). The relay only ever holds noise, and keeps it for about 3 hours.
- **Her Mac** asks once to allow the camera. If it was refused: System Settings → Privacy & Security → Camera → switch on Bearly Apart.

## 🎄 The Christmas tab: advent calendar and tree

It's under **Rooms → Christmas**. It appears at **11:59 pm on November 26** (a minute before the 27th, on whichever of your clocks gets there first) and goes away after January 1. Both computers need 0.12 or newer. It has two views, **Calendar** and **Tree**.

- **The Christmas look (0.12.2):** while the tree is up, the whole window dresses for Christmas: cranberry buttons, a pine-green tab, gold for what's picked, snow on every card, a string of lights across the top, a little snow falling behind the cards and a Santa hat on their bear in the header. Dark mode becomes a pine night. The bears' captions and love-note cards on your desktop wear a Santa hat too. **Settings → You → Christmas look** switches it off on that computer.
- **The Christmas card on Send:** at the top of the Send tab, a countdown to Christmas and what's waiting: a door to open, the tree to choose, or things in your box to hang. Its button goes straight there.

### The advent calendar

A gingerbread house with 29 doors, November 27 to Christmas Day. The doors carry their dates: 27 to 30 (marked NOV) and then 1 to 25. Nov 27 is the round door in the roof, with a bow; Christmas Eve and Christmas Day are the two tall front doors. Each door opens at your own midnight; missed doors wait for you.

- **Opening:** click a door that glows. It swings open and shows what was behind it: an ornament for the tree, the tree lights (Nov 28), the snowman yard (Dec 5), a love note, a snow day (snow falls on your screen) or, on Christmas Eve, the star. Opened doors stay open. You each open your own; you can see when they've opened theirs.
- **Santa:** most ornament doors hold more than one thing (0.12.1). After the door's moment, Santa's sleigh crosses the sky ("Wait… is that Santa?!") and the extras pop out of the same door, then the card shows everything.
- **The Christmas letter (0.15.4):** opening door 25 plays your Christmas video with sound. A snowy night opens out of the door and the window grows as tall as the screen while it plays, then everything goes back and the door carries on as usual. **💌 Watch the Christmas letter** on that day's card plays it again. The video file is locked with your pairing code, so only your two apps can open it. To preview it, use the Christmas demo and go to December 25.
- **Reminder:** once a day, when you're at the computer and it isn't quiet hours, their bear pops up to say today's door is ready, with a notification.
- **What's behind the doors:** both apps put the same thing behind the same door. The order is shuffled from your two names and the year, so nobody sees it in advance. Nov 27 (the "27" locket), Nov 28 (the tree lights) and Christmas Eve (the star) are pinned.
- **Filling the doors (you):** unlock the tester section, open the Calendar view and use **Door editor**. Change what each of the 29 doors holds (ornament, tree lights, snowman yard, note, snow day), add up to four extras Santa brings (ornaments, animals or ⛄ snowman parts), write the notes, add a line only she sees, or pin something to a day. Save it from the source copy (`npm start`), then build and publish so her Mac gets it. The doors ship inside the app in `assets/advent/doors.dat`, encoded so a peek in the app folder doesn't spoil them. Until you edit them, the doors hold all 69 ornaments and animals (the heart door gives each of you a half), the tree lights, the snowman yard (Dec 5, with the bell and gold bell from Santa), the snowball fight, the cookie kitchen, two snow days, one note and the star: 21 ornament doors, all but one with one to four extras from Santa (six of them bring a bonus snowman part). In 0.13.1 the yard traded places with the ornament door that was on Dec 5, which now opens on Dec 9. The 37 picture ornaments and little animals added in 0.12.1 are cut from the art in the `Sort` folder by `python tools/import-tree-items.py` (the list of what's cut from where is at the top of that file).

### The tree

A Christmas tree to decorate together. The ornaments come from the calendar doors.

- **One tree or two:** the first time, you each choose *One tree together* or *Our own trees*. One tree needs both of you to pick it; if either of you picks your own, you each get one. It stays that way until the tree comes down.
- **Decorating:** drag an ornament from your box onto the tree; it snaps to the nearest free spot. Drag one of yours off the tree to put it back. With two trees you can switch to theirs and hang one of your ornaments there as a gift.
- **Their screen:** when you hang something, your bear hops onto their screen, the ornament appears on the tree with a sparkle, and your bear waves.
- **Ornaments:** each ornament door puts its things in your box. You each get your own colours where an ornament has more than one. Each of you has half of a heart: hang the two halves on spots next to each other and they join into one.
- **Little animals:** the reindeer, penguins, polar bear, goose and teddies don't hang. They sit round the tree skirt, on 8 spots: two each side of the name ribbon and four peeking over it. Drag one near the bottom of the tree and the free spots show.
- **Plush ornaments (0.15.3):** Mr. Teddy, Bear, Cluster, a boiled egg, the earmuff buddies and Mr. Peanut, drawn from your photos of six plushies. Santa brings them one at a time, behind six of the doors from Dec 16 to Christmas Day. They keep their own colours, so only the finish and size change.
- **It grows:** the lights go on your tree when you open the Nov 28 door (a shared tree: when either of you does), and the gold garland goes up on December 7. The lights only twinkle while you're both at your computers.
- **Looks:** **🎨 Style tree** picks the tree's colour (Snowy has snow along each tier) and skirt, plus the garland, lights and topper once the calendar has brought each of them (0.13: they don't show before, so nothing can be picked that the tree doesn't have yet).
- **The star:** on Christmas Eve, the star goes on only if you both click *Put the star on together* within 20 seconds of each other. When one of you clicks, the other gets a notification.
- **Testing early:** before November 27 the tab shows only on a computer with the tester section unlocked, as a practice tree. Only other tester computers see it, and it's cleared when the real tree goes up. The tester box in the tab can pretend it's any day of the season.
- **Christmas demo (you):** it opens every door, so it shows only on a computer with the tester section unlocked (Check tab), and **🔒 Lock** closes it (0.15.1). **Bears → Open the demo** (or **🎬 Demo** at the top of the Christmas room) runs a whole pretend season on this computer only, on its own copy of the tree. Pick any day from November 27 to January 1, open doors (or **Open every door** to watch them all in turn), decorate, put the star on, and play the desktop scenes from their buttons. A pretend partner picks the same trees, opens the same doors and clicks the star with you. Nothing is sent, and **Exit demo** goes back to the real tree untouched.

## ⛄ The Snowman tab: build a snowman (0.13)

It's under **Rooms → Snowman** and opens when you open the **Dec 5** calendar door. Each of you opens it with your own door. It's a backyard where the snow keeps falling, and it all runs on real physics.

- **The welcome:** the first time, Bubu and Dudu come out of the back door and say it's time to build. They stay out in the yard and react: they cheer when he stands, cry if he falls over, and chat now and then. With the Christmas look on, they wear Santa hats (the same hat as the bear at the top of the window).
- **Rolling:** press on the snow and drag sideways. A little snowball forms and stays down on the ground while your pointer stays about level, so it rolls; it picks up snow and grows as it goes, leaving a trail where the grass shows (it fills back in as more snow falls). Pull up to lift it.
- **Stacking:** lift a ball up and lower it onto a bigger one. While you hold it, it sits on top and can't be pushed into the ball below. Let go near the middle and it's eased into place and packs on after a moment ("pat pat"). Off to one side, it rolls off. A ball resting on the ground packs into it with a flat bottom, so it stands. Three packed snowballs standing still and the bears cheer. Small lumps (under about 30 wide) stick wherever they touch, for ears or arms made of snow. Easy on purpose: once he's packed, he doesn't come apart by himself.
- **Moving things:** grab the top ball to lift it off (with whatever is on it), or a lower ball to move the whole snowman. If he ever tips right over, he comes apart and the bears say you can build him again.
- **Dressing him:** the parts box below the yard has 61 parts on 9 shelves: sticks, coal and buttons, eyes (googly ones wobble), noses, mouths, hats, scarves, glasses and extras (mittens, a robin, boba…). Drag one onto him. Sticks push into the snow pointing outwards; eyes, noses and buttons stick where you drop them and size themselves to the ball; scarves wrap across; hats and the robin are set on top (anywhere just above a ball works) and settle there by themselves; a mitten held near the end of a stick snaps onto it. While you hold a part, scroll (or Q / E) turns it and Shift + scroll (or + / −) resizes it. Drag a part off him to move it, or back to the box to put it away.
- **Bonus parts:** six parts come later from Santa: a red Rudolph nose (Dec 12), a string of lights (Dec 14, it glows while you're both at your computers), a Santa hat (Dec 17), Bubu ears (Dec 20), Dudu ears (Dec 21) and a crown (Christmas Day). Until then they show as "🎅 later" in the box.
- **Sending him:** **✅ He's done! Send him to Yimei** freezes him and sends him over. He shows up by the fence in her yard with a sign, her bear brings him onto her desktop ("I built him for you! ⛄"), and the Snowman tab gets a dot. Yours appears in her yard the same way. **✏️ Keep building** unfreezes him (send him again to update hers). If her app is off, he goes again when it's back (the relay only keeps messages for about 12 hours). He never melts.
- **Kept:** the yard is saved as you go, so you can leave and come back. **🔄 Start over** (tap twice) clears your yard; the one you sent stays in hers.
- **Demo:** in the Christmas demo, open the Dec 5 door and the yard opens on its own copy; after you send one, the pretend partner sends a snowman back.

## ❄️ The Fight tab: a snowball fight

It's under **Rooms → Fight** (**❄️ Fight**). Like the Snowman, it opens with a calendar door. The door is one of the shipped doors and it's placed when the release is made, so there's nothing to set up. Each of you opens it with your own door, and until then the tab shows a locked card. It's a real-time fight between Dudu and Bubu in the same yard as the snowman: one bear throws every snowball while the other runs, hops and ducks, then you swap. Every hit is a point and the most hits wins.

- **Practice:** **Practice vs <bear>** plays against the computer-played bear. It works as soon as your own door is open and never counts toward the season. If you're Bubu, you play her and the computer plays Dudu. In the Christmas demo it's the only thing the tab offers.
- **How many:** 3, 6, 8 or Custom (1 to 30) snowballs each, picked before you invite.
- **Fighting each other:** press **Invite** (it stays off until the other person has opened their door too, and the button says so without saying when). They get a dot on the tab and, if their window isn't in front, a notification, silent in quiet hours and while snoozed. They press **Join** or **Not now**. An invite runs out after 10 minutes, or when you cancel it or leave the tab. If you have two computers, the first one to join gets the fight and the other says it's in a fight elsewhere. Once they join, the two apps open a direct link (below), both of you press **Ready**, and a 3-2-1 countdown and a coin flip decide who throws first.
- **Playing:** the thrower drags back from anywhere in the yard to aim (a white pull line and a throw path show it) and lets go. There's a 0.6 s wind-up before the ball leaves the paw, and a throw timer of 8 s that throws for you when it runs out. The dodger runs with ← → (or A D), hops with Space (or ↑ / W) and ducks with ↓ (or S). Each bear has a snow fort that shrinks when a ball hits it. After one half the bears swap. If the score is tied at the end, it goes to sudden death: one more throw each, again and again until one of you hits and the other doesn't.
- **Bubu's trick:** once per fight, never in sudden death, when Bubu runs out of snowballs she ducks behind her fort and may make one more. The odds are 80% if she's behind or tied and 30% if she's ahead, rolled from the fight's seed, so both screens agree. The result card says "Bubu pulled something once 👀" when she did. When you're playing Bubu, the trick is yours.
- **The end:** the result card shows the winner, the score, whether it went to sudden death, and the season tally ("This season: Dudu 3 · Bubu 2"). **Rematch** asks the other person again over the same link with the same count. The tally is the same on both computers.
- **Why a direct link:** the relay (ntfy.sh) limits how much each computer can send (a burst of about 60 requests, then one every 5 seconds, and about 250 messages a day), so movement can't go over it. The fight runs over a direct WebRTC link between the two windows instead, using Google's and Cloudflare's public STUN servers to find each other (no TURN server). The relay only carries the setup: the invite, the join, the offer and answer (each sent once the app has finished finding its addresses, or after about 3 seconds), and the result. Once the link is open, Ready, the countdown, positions (about 30 times a second, drawn about 100 ms behind), throws and hits all go over it. Most home networks work. A strict network (school, office, some hotspots) can block it. If the link isn't open after 15 seconds (the inviter's side gives up at 21 at the latest), both sides see "Couldn't connect directly. A strict network can block this." with **Try again** and **Practice**.
- **Who decides what:** the inviter's window is the referee. It decides the coin flip, whose turn it is, the swap, sudden death, Bubu's roll and the end, and the other window follows. The dodger's window decides each ball: the thrower sends the throw, both windows fly it from the same launch moment on a shared clock (measured when the link opens), and the dodger's window checks it against its own bear and its own fort and sends back hit, blocked or miss. That way the two apps can't disagree about a hit.
- **Leaving and losing the link:** if the link closes, or nothing arrives for 5 seconds, the fight ends as unfinished on both sides: no score and no change to the tally ("Yimei's connection dropped", with **Invite again**). Leaving the tab or closing the window to the tray ends it the same way, right away. Hiding the window or covering it with another one only ends it if it stays that way for 3 seconds, so a quick alt-tab doesn't. There's no forfeit win, so an accident never costs anyone a point. Hiding the window while you're only inviting doesn't cancel the invite (a Mac counts a covered window as hidden); leaving the tab or closing the window does.
- **Relay budget:** a fight costs the inviter 3 relay messages (invite, offer, result) and the joiner 2 (join, answer), whatever the snowball count. A rematch over the open link costs 1 (its result).
- **Link test (you):** in the Check tab, with the tester section unlocked, **Test the link with Yimei's app** sends a quiet request. Her app answers by itself with nothing on her screen: it makes a hidden window, opens a link to yours for a few seconds, and closes it. Your side shows whether it connected, whether it was direct on the same network or across the internet, and the round trip time. If she doesn't answer within 30 seconds, it says her app may be closed, asleep or not updated yet. Her app answers one test at a time.
- **Files:** `src/main/fight-session.js` (relay side: invites, the tally, link test messages), `src/app/fight-rules.js` (the physics, turn flow and the cheat roll, shared by both windows and the tests), `fight-game.js` (the game and the networked play), `fight-link.js` (the WebRTC link and clock sync), `fight-draw.js` and `fight-art.js` (drawing), `fight-bot.js` (the computer-played bear), `fight.js` and `fight.css` (the tab), `src/main/link-probe.js` with `src/app/linkprobe.*` (the link test), and `assets/fight/` (the bear strips, cut by `tools/make-fight-strips.py`).

## 🍪 The Kitchen tab: a bake-off (0.15)

It's under **Rooms → Kitchen** (**🍪 Kitchen**) and opens with its own calendar door, placed when the release is made, like the fight's. Once you've opened the door the kitchen stays, even after the tree comes down on January 1. The tab is a small card with a button; the kitchen itself opens in its own big window so the cookies show close up. A customer brings one order (a dough, a theme and a wish), you each bake a box of six at the same time, and the customer picks the better box. A **Next:** line above the buttons always says what to do, and the game moves you to the next station by itself when it's obvious (after the sixth cut, when a tray comes out, and once the cookies are shaped).

- **Practice:** bakes an order on your own for the customer. It works as soon as your own door is open and never counts toward the season. In the Christmas demo it's the only thing the kitchen offers.
- **Baking against each other:** press **Invite**, they press **Join** or **Not now**, then you both press **Ready**. Both doors have to be open. An invite runs out after 10 minutes, and closing the kitchen window cancels it.
- **Dough:** pick one of six (sugar, gingerbread, chocolate chip, red velvet, double chocolate, matcha) and cut six cookies from it.
- **Oven:** there's one oven for the two of you, with room for two trays. Each of you has two trays of three, so somebody usually ends up waiting. A tray turns golden after about a minute and stays golden for about another minute, so you can take it out any time in that stretch. After that it darkens, and it burns at about 2 minutes 40 seconds. A ring timer on each oven window fills toward golden, turns gold while the tray is golden, then fills red. A bell rings and the window glows when yours is ready. **Put in** and **Take out** are on the oven itself, and on the other stations your trays in the oven show at the top of the buttons with their own **Take out**. Cookies spread as they bake.
- **Shape:** fresh out of the oven, cookies stay warm for 30 seconds. Pick up the matching cutter from the rack (star for a star, bear for a bear), hold it down on a cookie and swirl in circles. About three turns pull a fully spread edge back to its cut shape. The wrong cutter doesn't fit. Once cooled, the cookies stay as they are, and the tray can't go back in the oven (a warm one can, if they came out pale).
- **Decorate:** draw icing with the mouse (eight colours, thin or thick), flood a whole cookie, and add toppings. **Undo** and **Clear this cookie** fix mistakes.
- **Serve:** pick the box's colour, pattern, ribbon, bow and paper cups, a ready-made note and up to three stickers, then **Serve the box**. The picked sticker follows the pointer, so you can see it before you click it onto the edge of the box.
- **The grade:** 1 to 5 each for the bake, clean icing, presentation, inventive toppings and matching the order, so 25 is perfect. After 8 minutes the customer gets impatient: that costs one point, then another every minute, up to 3. The result card shows both boxes, the scores, what the customer said and the season tally.
- **The customer is an AI (you):** a vision model in Ollama on your PC looks at a picture of each box. Run `ollama pull qwen3.5:9b` once and leave Ollama running. The game measures the bake and the order match itself. If neither computer has a vision model, the game scores the boxes on its own and the card says so.
- **The link:** the bake runs over the same direct link as the snowball fight, so a strict network can block it the same way. If the link drops, the bake ends as unfinished and nothing counts. A bake costs 5 relay messages. Both apps need the same kitchen version (0.15.2 and up check it); otherwise the bake doesn't start, and the card asks you to update both.
- **Files:** `src/main/kitchen-session.js` (invites and the tally, built on the fight's session), `src/main/kitchen-judge.js` (the vision model), `src/app/kitchen-rules.js` (orders, baking and scoring), `kitchen-match.js` (the two counters and the oven), `kitchen-game.js` (the stations), `kitchen-scene.js` (the room, oven, timers and cutters), `cookie-art.js` and `cookie-shapes.js` (drawing), `kitchen.html`, `kitchen-window.js`, `kitchen.js` and `kitchen.css` (the window), `kitchen-card.js` (the tab), and `tools/place-kitchen-door.js` (places the door at release).

## 1. Build the downloads (you, on your PC)

**Tools, one time.** All of these are already set up on your Windows PC; the checks are for a new machine.

| Tool | Check | If it's missing |
|---|---|---|
| Node.js 22+ | `node -v` | LTS from nodejs.org |
| Git | `git --version` | git-scm.com |
| Python 3 | `python --version` | python.org |
| Developer Mode (Windows) | Settings → System → For developers | Turn it **on** (the Mac app needs it) |
| rcodesign 0.29.0 | `& "$HOME\.local\bin\rcodesign.exe" --version` | See "rcodesign" at the bottom |

**Build.** In PowerShell (it uses `;` between commands, not `&&`):

```powershell
cd "E:\Bearly-Apart-2026-10-22\Bearly Appart\bearly-apart"; git pull; npm ci; npm run release
```

If PowerShell says scripts are disabled, use `npm.cmd` instead of `npm`.

This makes three files in `dist\`:

| File | For |
|---|---|
| `Bearly Apart Setup.exe` | Windows |
| `Bearly Apart for Mac.zip` | Her MacBook (Apple Silicon) |
| `Bearly Apart for Linux.tar.gz` | Linux |

Upload `Bearly Apart for Mac.zip` to Google Drive, Dropbox or WeTransfer and keep the link for step 3. (It's too big
for an iMessage attachment.) The same files work for anyone; nothing in them is specific to her or you.

---

## 2. Install on your computer

### Windows

1. Double-click **`Bearly Apart Setup.exe`**.
2. Windows SmartScreen says it "protected your PC" (the app isn't from a known publisher). Click **More info → Run
   anyway**. This happens once.
3. It installs by itself and opens. Shortcuts go on the Start menu and the desktop.
4. **Setup** opens:
   1. **Let's go.**
   2. Your name, your bear (Dudu or Bubu), and your iPhone number (so her Mac can tell when you text her) → **Next**.
   3. **Send an invite** → **Copy invite.** Keep this window open; it moves on by itself when she connects.

To uninstall later: **Settings → Apps → Installed apps → Bearly Apart → Uninstall**.

### Debian Linux

Unpack `Bearly Apart for Linux.tar.gz` and run `Bearly Apart-linux-x64/bearly-apart`. Same setup as above.
(To run from the source code instead: `./setup-linux.sh`.)

---

## 3. Install on her Mac

**Check first:** Messages on her Mac is signed in with **Messages → Settings → iMessage → Enable Messages in iCloud**
on. That's what puts her phone's texts on the Mac, where the bears read them.

### If you're doing it over Zoom (keeps the surprise)

She shares her **entire screen**; you click **View Options → Request Remote Control** and she approves. The first time,
macOS asks her to give Zoom **Accessibility** permission and restart Zoom. **Whenever her Mac asks for its password or
Touch ID, let her type it.** Then follow the steps below for her.

### The steps

1. **Download:** open your link in **Safari** and download. Safari unzips it: **Bearly Apart** appears in **Downloads**.
   (In Chrome, double-click the zip in Downloads first.)
2. **Open it:** double-click **Bearly Apart** in Downloads. macOS says it **"Not Opened"** because the app isn't from
   the App Store. Click **Done**. (Never pick **Move to Trash**.)
3. **Allow it (once):** open **System Settings → Privacy & Security**, scroll to the bottom, and next to *"Bearly Apart
   was blocked…"* click **Open Anyway**. Enter her password, then click **Open Anyway** again.
4. **Install:** it asks **Install Bearly Apart?** → **Install**. It puts itself in **Applications** and clears away
   any other copies in Downloads and old installers, so there's only one. If your Mac asks to let Bearly Apart
   **control Finder** or **access Downloads**, click **OK** / **Allow**: that's how it removes the old copies.
5. **Setup** opens:
   1. **Let's go.**
   2. Her name and bear → **Next**. (She can skip the iPhone number.)
   3. **I got an invite** → paste the invite you copied on your PC in section 2 (paste the whole message, it finds the code) →
      **Connect**. The screen says **Connected with Aaron! 💞**, and your computer gets a "Paired!" bear.
   4. Check her name/bear and that **your number** is filled in → **Next**.
   5. **Let the bears see your texts:** click **Open System Settings**, switch **Bearly Apart** on under **Full Disk
      Access** (her password), and if macOS offers **Quit & Reopen**, click it. The step ticks itself off.
   6. **All set!** Leave **Start when the computer starts** ticked → **Start sending love 💕**.

A 💗 appears in her menu bar. (If it doesn't: her menu bar is full. On MacBooks the notch hides icons; quit an app's
icon or hold ⌘ and drag icons to make room.)

To uninstall later: quit it from the 💗, drag **Applications → Bearly Apart** to the Trash.

---

## 4. Check it works

**Screen sharing pauses the bears** (so they never pop up during calls). For these tests, have her **stop sharing**
and stay on the call.

| You do | Her screen | Your screen |
|---|---|---|
| Send tab → 💋 Kiss | Kiss bear | ✓ under Recent |
| Text her "I miss you" | Miss-you bear | |
| Text her "I want to hug you" / "love you" | Hug / love-you bear | |
| Text her anything else ("lol") | Nothing | |
| Send a love note | Bubu brings the letter and the note pops up | ✓ |
| My status → 💼 At work | Status bear once; her 💗 menu shows it | |
| Both press 💗 Heart within 20 seconds | Hug | Hug |
| She texts you | | A bear on yours |
| She turns on Do Not Disturb, you send a kiss | Nothing yet | ✓ |
| She turns Do Not Disturb off | The kiss plays | |

If something stays quiet, look at the yellow banner and the **Recent** list on both sides: ✗ means it never left that
computer (the reason is shown); ✓ with nothing on the other side means it's waiting there (her banner says why).

Still worth watching on her real Mac: the sword bear walking along her front window, bears over full-screen apps,
and Focus detection.

---

## Using it on more than one computer (laptop + desktop)

Everything they send shows up on **all** your computers, and what you send or set on one (a status, a love note)
shows on the others too. Their app sees you as **here** if any of your computers is in use.

1. Install Bearly Apart on the new computer (step 2, Windows or Linux; a Mac works too).
2. On the computer that's already set up: **Settings → Your computers → Copy link code**, and send it to yourself
   (email, a note, anything).
3. On the new computer, on the first setup screen, click **Link this one to it** (under *Let's go*), paste the code,
   click **Link**.

That's it: same name, same bear, same connection. **Don't** use *Send an invite* for your own second computer: that
starts a new connection, and she'd have to paste the new invite (your other computer would be left out).
Already set up a computer the wrong way? In its **Settings → Your computers**, paste the link code from the computer
that works under *Make this computer match another one of yours*.

---

## Updating later

From 0.6.0 on, **her Mac updates itself**. Every hour it checks for a new version, downloads it, checks that
it was signed with *your* release key, swaps it into Applications (the old one goes to the Trash), and reopens.
Her pairing and settings stay. If macOS wants Full Disk Access switched on again afterwards, the app opens
straight onto that one step. She clicks **Open System Settings**, switches Bearly Apart off and on, and types her
password. Settings → **Updates** shows the version and has **Check for updates now**.

### One-time setup (you)

1. **Release keys.** On the computer you build releases on: `npm run signing`. It makes
   `%USERPROFILE%\.bearly-apart-signing\` (the update key, plus a code-signing certificate if rcodesign is installed)
   and `assets\update-public.pem`. **Commit `update-public.pem`; never commit or share the folder.** If you build
   on another computer too, copy the folder there (USB stick). Making a new one would mean installed copies
   refuse your updates.
   - The certificate gives every version the same signature, so macOS normally keeps Full Disk Access across
     updates. If the folder was made without rcodesign, run `npm run signing` again on the desktop: it adds the
     certificate and keeps the update key.
2. **Where updates live.** The Releases of the repo in `package.json` → `"updates": { "github": "aarona1233/Bearly_Apart" }`.
   It can be **public or private**:
   - **Public:** nothing more to do.
   - **Private (recommended):** make a read-only key that her Mac uses to download releases. GitHub → your picture →
     **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
     Repository access: **Only select repositories → Bearly_Apart**. Permissions → Repository → **Contents:
     Read-only** (nothing else). Pick the longest expiry, and note the date. Paste it once into her Bearly Apart:
     **Settings → Updates → Update key → Save key** (do it over Zoom when you install 0.6.0). It's sent only to
     api.github.com and the window can't read it back. If it expires or you revoke it, her Settings says so; paste a new one.
   - Don't add her as a collaborator: that gives her account write access to the repo, and the app can't use
     her GitHub login anyway. Only you can publish releases either way.
   - Even someone who got into the repo or your GitHub account couldn't push an update she'd install: every update
     must be signed with the release key in `.bearly-apart-signing`, which never goes on GitHub.
3. **(Optional) GitHub CLI.** Install it and run `gh auth login` once; then publishing uploads by itself.
4. **Her first self-updating copy goes in by hand**, the old way (the steps below). Every one after that is
   automatic.

### Each new version

1. Bump `"version"` in `package.json` (for example 0.6.0 → 0.6.1).
2. `npm run publish:mac`. It builds and signs the Mac app, writes `dist\update\latest-mac.json`, and creates the
   GitHub release (or tells you the two files to drag onto a new release).
3. Her Mac picks it up within the hour. For your Windows computers, run the new `Bearly Apart Setup.exe` as before;
   their Settings → Updates says when a newer version is out.

### By hand (before 0.6.0, or if the automatic update fails)

1. Run the build command from step 1 again (it pulls the latest code).
2. **You:** run the new `Bearly Apart Setup.exe`. It replaces the old version; settings and pairing stay.
3. **Her:** download the new Mac zip and open **Bearly Apart** from Downloads (click **Open Anyway** if asked). It
   checks versions first: if it's newer, it asks **Update Bearly Apart to 0.x?** → **Update**. It quits the old one,
   has Finder move it to the Trash (your Mac may ask to let it **control Finder**: click **OK**), installs itself in
   Applications, clears away other copies in Downloads, and reopens. If it's the same or older, it just opens the
   installed one, so opening an old copy by mistake can't downgrade anything. Her pairing and settings stay.
   **macOS treats each new version as a different app**, so the window then asks her to switch **Full Disk Access**
   off and back on for Bearly Apart (**Open that setting** takes her there).

---

## Halloween 🎃

Halloween mode turns on by itself from **Oct 30 at 11:59 PM until Oct 31 at 3:59 PM** (each computer's own clock),
every year. Right-click the tray / menu-bar bear → **🎃 Halloween mode** to switch it on early or off. Once
Oct 31 at 3:59 PM has passed it's off and hidden until next year, whatever the switch said (back to normal use).

**After Halloween (two weeks):** each app counts the candies given on its computer (from its log) and tells the other
app. Once both numbers are in, you each get a 🍬 note, and the Send tab shows a card like *"Aaron gave Yimei 22
candies · Yimei gave Aaron 9 candies"* (all computers added up) until you close it.

While it's on:
- **Ghost bears** fly across the screen once, when it first comes on.
- The window turns spooky (dusk purple, pumpkin orange, bats and a moon), and the Send tab gets a 🎃 card with
  **🍬 I want candy** and four Halloween animations (vampire, boo, pumpkin, broom ride).
- **The candy game:** every 10–20 minutes (only while you're at the computer) the other person's bear comes
  trick-or-treating: Bubu on Aaron's screen, Dudu on Yimei's. Drag the candy into the jack-o'-lantern bucket and let go
  when the ring around it glows: it drops in and the bear jumps for joy. Miss, and the bear cries under its pumpkin hat,
  then holds the bucket out again with a different candy. **🍬 I want candy** sends your bear to their screen right
  away, and you get a 🍬 thank-you when they drop the candy in.

Before it starts (Oct 30 at 11:59 PM), none of it shows: no menu switch, no Halloween animations in the Animations
tab, and a "🍬 I want candy" from the other computer is ignored. To try it early without her seeing it, use the
**🧪 Tester** card at the bottom of the Check tab: enter the tester code (Aaron has it), then **Play the candy game
here**, or **Play it on her screen** and then **Get her log**. A test game writes every step to the log (where
the candy and bucket are, whether the window takes the mouse, where clicks land), so a log shows what went wrong.
**🔒 Lock** hides the tester tools again (the unlock is remembered on that computer until then, even after a restart).

Making the art again (after changing the GIFs): `npx electron tools/import-gifs.js` then `npx electron tools/make-halloween.js`
(cuts the candy sheet, cleans the hat, puts the hat on the crying bears frame by frame, measures the bucket).

## If something isn't working: the Check tab

Every copy has a **Check** page (the gear at the top right → Check, also in the 💗 menu: *Check that everything works…*). It tests the connection, a
real send-and-receive, every animation for both bears, whether bears can play right now (and why not), statuses,
text reading on a Mac, starting with the computer and updates, and, if ticked, **asks the other person's app how it's
doing** (its version, connection, text access, and why its bears might be waiting). It also runs by itself after
every install or update; if something fails you get a notification and the tab opens.

- **Copy report** puts the results and the app's recent log on the clipboard: paste it into a message.
- **Show log file** opens the folder with `bearly-apart.log` (and `diagnostics.txt`, the last report).
- **Get her log** (under the check) asks her app for its recent log through the relay, so you can see what happened on
  her Mac from your PC. Her app has to be open and on 0.9 or newer. It has what the app did, never what a text said.
- From your own computer, the "Their app answers" line already tells you a lot about hers without touching her Mac.
- **Can't reach each other, but each check passes on its own?** Look at the **channel** under "Set up and paired"
  (like `AD69-7166`). It has to be the same on her Mac, your desktop and your laptop. If hers differs, copy your
  invite (Settings → Connection) and paste it on her Mac; if your laptop differs, use the link code under
  Settings → Your computers.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `The token '&&' is not a valid statement separator` | PowerShell: use `;` instead of `&&` |
| `npm` "running scripts is disabled" | Use `npm.cmd` |
| Build: "Windows won't create symlinks" | Turn on Developer Mode, open a new terminal |
| Build fails with `EBUSY` | Something is running from `dist\build`: quit it |
| "That invite code is cut off" | Copy the whole invite again; it's long |
| It keeps ending up in the Trash | Older 0.2.0 build: force quit it (Activity Monitor), drag it from the Trash into Applications, open it from there |
| "Install" fails | It falls back to opening Downloads and Applications: drag Bearly Apart across (replace the old one) and open it from Applications |
| Her 💗 menu says "grant Full Disk Access" | System Settings → Privacy & Security → Full Disk Access → Bearly Apart off and on, then 💗 → Quit and reopen |
| Her texts don't reach you | Her Mac must be awake with Bearly Apart running, and Messages on the Mac must show the texts |
| Bears never play | The yellow banner says why: quiet hours (11:30 p.m.–8 a.m.), snoozed, screen sharing, away, Focus |
| Can't open the window on her Mac (no 💗 visible) | Double-click **Bearly Apart** in Applications. On versions before Oct 22 evening, run `open -n -a "Bearly Apart"` in Terminal instead |
| Quit on her Mac without the 💗 | Activity Monitor → Bearly Apart → ✕ → Quit |
| Windows leftover after uninstalling | Delete `%LOCALAPPDATA%\BearlyApart` (and `%APPDATA%\Bearly Apart` to forget the pairing) |

---

## rcodesign (signs her Mac app so Apple Silicon will run it)

Only needed on a new build machine. Windows, in PowerShell:

```powershell
$u = "https://github.com/indygreg/apple-platform-rs/releases/download/apple-codesign%2F0.29.0/apple-codesign-0.29.0-x86_64-pc-windows-msvc.zip"
$d = New-Item -ItemType Directory -Force "$env:TEMP\rcodesign"; Invoke-WebRequest $u -OutFile "$d\r.zip" -UseBasicParsing; Invoke-WebRequest "$u.sha256" -OutFile "$d\r.sha256" -UseBasicParsing
if ((Get-FileHash "$d\r.zip").Hash -ne (Get-Content "$d\r.sha256" -Raw).Split(' ')[0].Trim()) { throw "checksum mismatch" }
Expand-Archive "$d\r.zip" $d -Force; New-Item -ItemType Directory -Force "$HOME\.local\bin" | Out-Null; Copy-Item "$d\*\rcodesign.exe" "$HOME\.local\bin\"
```

Linux: `./setup-linux.sh --build-tools` installs it.
