# Snowball fight: design

Date: 2026-12-05. Status: draft for Aaron's approval.

## What it is and why

A real-time snowball fight between Aaron (Dudu) and Yimei (Bubu), in a new Rooms tab of Bearly Apart. One of you waits for the other to join, the inviter picks how many snowballs each (3, 6, 8 or a custom number), and then one bear throws every snowball while the other dodges; then you swap. Every hit is a point and the most hits wins. Bubu, being Bubu, sometimes pulls something and gets an extra snowball.

It's the next thing to do together after the snowman yard. It's quick and competitive, you both play at the same moment, and the fun is watching the other bear run and duck while you aim. Aaron played a throwaway demo against a computer-played Bubu on Dec 5 and liked it, after two changes (a calm idle pose and a more visible aiming line). The real game should feel like that demo, but against each other. The approved demo is kept at `E:\Bearly-Apart-2026-10-22\snowball-demo` (outside the git repo): game.js holds the physics constants, timing, the AI, the cheat, sudden death and the result card; make-strips.py cuts the art; it runs with the `snowball-demo` entry in `E:\Bearly-Apart-2026-10-22\.claude\launch.json` on http://localhost:8790.

## Goals

- It's a real contest. While you aim, you see the other bear move live. Hits are decided fairly and never disagree between the two apps.
- It plays like the demo (same yard, forts, controls, timing, cheat, sudden death and result card), with the demo's look: the yard background from snow-art.js and the bears cut from the app's own single-bear animations.
- It's easy to start: one person invites, the other gets a notification and a tab dot, both press Ready, a synced countdown, a coin flip.
- Practice mode: fight the computer-played bear (the demo's AI) when the other person is offline or busy.
- It opens with a calendar door, as a surprise for Yimei, the same way the snowman yard did.
- A season tally of fights won, the same on both computers.

## Not in scope

- More than two players, spectators, chat in the fight, sound, and phone support.
- Any stats beyond the season tally (no streaks, no accuracy numbers).
- A fallback that plays over the relay when the direct link can't be made (see Approaches), unless the link test with her Mac fails. Otherwise the app says it couldn't connect and offers Practice instead.

## It fails if

- the two apps ever disagree on a hit or on the final score;
- a fight uses up the relay's rate limit, which would also break messages, kisses and the other rooms that day;
- the door gives the surprise away (its day isn't written in this doc, in commit messages or in chat);
- a fight can stall forever (a lost connection must end it cleanly, with no tally change).

## Constraints

- The relay is ntfy.sh. Measured on Dec 5: about 10 ms from publish to receive most of the time, with spikes up to 0.6 s. Its limits for each computer: a burst of about 60 requests, then 1 every 5 s, and about 250 messages a day. A message over 4 KB becomes an attachment the app can't read (the app already keeps relay messages under 3800 bytes). Movement can't go over the relay.
- The direct link is WebRTC (Chromium in the app's renderer). A probe on Dec 5 between two separate Electron windows: the link opened, round trips took 0.2 ms, and the gathered offer and answer were 1.3 KB and 0.8 KB, so each fits in one relay message. Gathering took about 4 s at the probe's 4 s cap, so the offer should be sent when gathering finishes or after about 3 s, whichever comes first.
- NAT: STUN only, no TURN server. Most home networks connect; some strict networks (school, office, some mobile hotspots) won't. The link has only been tried between two windows on one computer so far, not between Aaron's PC and her Mac.
- Distance: her Mac is set to New York time, the same as Aaron's, so round trips should be short and Google's STUN server is reachable from there.
- Her Mac can throttle a hidden window (App Nap). A fight only runs while the tab is showing on both computers.
- Window size: the Rooms row fits at 390 px wide, so the fight canvas scales the yard's 1000 x 700 units to whatever width the window has.
- CSP is `style-src 'self'` (no inline styles) in the app window.
- The repo and releases are public, so the door's day must not be readable from the repo (doors.dat is already obfuscated).

## Approaches considered

1. **Direct WebRTC link during a fight, with the relay carrying only the invite, Ready and the connection setup (chosen by Aaron).** Positions stream about 30 times a second both ways over a data channel, so the thrower sees the dodger move about a tenth of a second late at most. The dodger's own app decides hits. The cost: on a strict network the link can't be made, and the fight can't start.
2. **Relay only, at low speed.** No direct link. The thrower sees only where the dodger was when aiming started (a "last seen" ghost). It works on any network, but it isn't real-time, and 8-ball fights would push the rate limit.
3. **Our own relay server** (a small WebSocket server, or self-hosted ntfy without limits). It would be real-time on any network, but Aaron would have to host and look after a server. Not worth it for this.

## How it works (decided)

### Unlock

- A new door kind, `fight`, added beside `yard` in src/main/advent.js: in `KINDS` (an unknown kind is silently dropped), in the check that lets a door carry Santa extras, as a `FIGHT_DOOR` like `YARD_DOOR` (it takes over one ornament door in place and keeps that ornament as a Santa extra, within the limit of 3 extras), and as a `fightDay()` like `yardDay()`. The calendar has 29 fixed doors, so the fight replaces a door's content rather than adding one.
- The rest of a new door kind follows the yard: a default title in `TreeSession.reward`, a `fightOpen(person)` like `yardOpen`, an activity line when the door opens, a `CalendarArt.icon` branch and art for the door, text and a "❄️ Go to the snowball fight" button on the reward card (`calRewardCard`), and an entry in the door editor's `CAL_KINDS`.
- In the shipped assets/advent/doors.dat, the fight door trades places with the door on a day a few days after Dec 5 for Aaron and Yimei, so only those two days move (the same kind of swap 0.13.1 made for the yard). The builder picks the day. It isn't written down anywhere public, and Aaron isn't told.
- The door's day is picked when the release is made: the first door at least 3 days after the release goes out, so her Mac (which updates itself within the hour) has it well before, and there's time to act on the link test. Aaron's Windows copy is installed by hand at release time, as usual.
- The Christmas demo (Bears → Open the demo, which anyone can open) already shows every door's real content on its real day, the yard included. The fight door shows there too, with no new exposure. Inside the demo the fight room offers Practice only, and nothing reaches the relay.
- Each person's tab opens when their own door opens. Before that, the tab shows a locked card ("opens with its calendar door"), the same as the yard. A tester tries it early the way they try the yard: set a test day and open that door.
- You can only invite someone whose door is open too. The calendar already records which doors each person has opened (that's how `yardOpen(person)` works), so the app knows. Until then the Invite button says the other person hasn't opened it yet, without saying which day.
- Practice opens with your own door; it doesn't need the other person.

### The tab

- Rooms gets "❄️ Snowball fight", using the same subtab pattern as the yard.
- Lobby card: how many snowballs (3, 6, 8, Custom 1-30), "Invite <name>", "Practice vs <bot bear>", and the season tally ("This season: Dudu 3 · Bubu 2").
- Invite: the other person gets a dot on the tab and, if their window isn't in front, a desktop notification ("Aaron wants a snowball fight! 6 snowballs each"), silent in quiet hours and during a snooze, like the Booth's. They can Join or say Not now. An invite runs out after 10 minutes, or as soon as the inviter cancels it or leaves the tab.
- The relay replays up to about 12 hours of messages after a reconnect, so every fight message carries a fight id and the sending computer's id, and an invite older than 10 minutes (by the relay's own timestamp) is ignored, as is any setup message for a fight that isn't the current one.
- A person can have more than one computer. The invite goes to all of the other person's computers. The first one to Join gets the fight, and the others show "in a fight on another computer", the way the Booth marks a visit taken elsewhere. Your own other computers ignore your invite.
- Connecting: when the other person joins, the inviter's app makes the WebRTC offer and the joiner's app answers. Both go through the relay as quiet messages, each sent once gathering finishes or after about 3 s. If the link isn't open within 15 s, both show "Couldn't connect directly. A strict network can block this." with Try again and Practice.
- Ready: once the link is open, each side presses Ready (over the link), then there's a synced 3-2-1 countdown and a coin flip, using a fight seed from the invite.
- Playing: the same as the demo: the HUD (names, score, snowballs left, an 8 s throw timer), the thrower drags back to aim (the white pull line and the white throw path with a dark edge), and the dodger runs with ← → or A D, hops with Space and ducks with ↓.
- Result card: the winner, the score, "Bubu pulled something once 👀" if she did, "Settled in sudden death" if it was, the season tally, Rematch (re-asks the other person over the open link, same count) and Back.

### Who decides what

- The inviter's app is the referee for the flow: the coin flip, whose turn it is, the switch, sudden death, the cheat roll and the end. It sends each step over the reliable channel. The other app follows it and never moves the flow on by itself.
- The dodger's app decides each ball. The thrower's app sends the throw (ball id, launch point, velocity, and launch time on the shared clock). Both apps fly the ball from that launch time. The dodger's app checks it against its own true position and its own fort and sends the outcome (hit, blocked or miss, plus the fort's new height). The thrower's app shows its own flight as a preview and goes with the outcome when it arrives.
- Shared clock: a ping exchange over the data channel when the link opens (median of about 9 samples) gives the offset between the two computers. The countdown, launch times and the throw timer use it. The relay's whole-second clock (what the Booth uses) is too coarse for throws.
- Wind-up: 0.6 s between letting go and the ball leaving the paw, the same as the demo. It covers the time the throw takes to reach the other app.
- Movement: each app sends its own bear's position about 30 times a second over an unreliable, unordered channel. The other app draws that bear about 100 ms behind, smoothing between updates.
- The cheat: Bubu's side only, once per fight, never in sudden death. When Bubu runs out of snowballs, she gets one more with an 80% chance if she's behind or tied and 30% if she's ahead. The roll comes from the fight seed, so both apps agree. The animation is the demo's: she ducks behind her fort, snow puffs up, she pops up giggling with a line, and Dudu says "Hey!! 😤".
- Practice: the demo's AI, made to play either bear (Yimei practises against a computer-played Dudu). It's never counted in the tally. If the bot plays Bubu, the bot cheats; if you play Bubu, the cheat is yours.

### The link test (before the door opens)

Aaron approved a silent check of the link with her Mac. The release that brings the fight also brings a "Test the link with <name>'s app" button in the tester tools on Aaron's side. It sends a quiet relay request, the same kind of bookkeeping message as the existing ping and log requests. Her app answers by itself, with nothing on her screen and no window needed: the link for the test is made in a hidden window that closes again. The test gathers both offers, opens the data channel, measures round trips for a few seconds, and reports back on Aaron's side whether it connected, which kind of connection it got (direct on the same network, or across the internet through STUN), and the round-trip times. If it fails, a slower relay-only mode is added before the door day, as a fallback for when the direct link can't be made.

### Leaving and losing the link

- If the data channel closes, or nothing arrives for 5 s, the fight ends as unfinished on both sides: no score, no tally change, and "<name>'s connection dropped" with Invite again.
- Leaving the tab or hiding the window mid-fight sends a leave message and ends the fight the same way. The link lives in the window, so closing the window to the tray ends it too (the window's renderer is destroyed, and a hidden window is throttled anyway). There's no forfeit win, so an accident never costs anyone the tally.

### Relay budget

A fight costs the inviter's computer 3 relay messages (the invite, the offer, and the result, so all of both people's computers can add it to the tally) and the joiner's computer 2 (join and the answer), whatever the snowball count. Ready, the countdown, movement, throws and hits all go over the direct link. A rematch over an open link costs one relay message, the next result.

### Art

- tools/make-fight-strips.py (from the demo's make-strips.py) cuts the app's single-bear APNGs into strips in assets/fight/, with a small JSON of frame sizes and timing.
- Poses: idle (the scarf animation's two still front-facing frames, blinking every few seconds, with a slow breath drawn in code), run (the scarf animation), hit (sad), win (dance), lose (cry), and Bubu's giggle (the first five frames of wave-cream).
- The background, snowballs, flakes and shadows come from snow-art.js. The forts are drawn in code like the demo's.

### Tests

The test runner is `node --test` with no Electron, so the game rules and the fight's message handling live in modules that load without a window.

- Rules: ball flight, hits against the bear box and the forts, fort shrinking, the turn flow (both halves, the switch, sudden death, the end), and the cheat roll from a seed.
- Protocol, with a fake relay "world" like booth.test.js has (three computers: Aaron's two and Yimei's Mac) and a fake data channel: invite, join on one computer and "elsewhere" on the other, stale replays ignored, the referee and follower staying in step through a whole fight, a lost link ending it as unfinished, the tally adding up on every computer, and every relay message under 3800 bytes.
- Doors: the shipped-doors test in tree.test.js (which today checks the yard's day and exactly which days moved) also checks that the fight is on a future day for Aaron and Yimei and that only its swap partner moved. The test checks that the day is in the future without spelling the day out.
- The link test: its request and answer messages go through the fake relay world in the protocol tests, and the real test with her Mac is run by Aaron once the release has reached her.
- Two copies of the app: there's no automated two-window test today. The build is checked by hand the way the yard was, with two profiles (`BA_PROFILE`) on the mock relay, driven over the dev tools protocol: invite, join, a WebRTC link on localhost, a fight, and both apps agreeing on the score and the tally. The app window's CSP has no `connect-src`, which shouldn't affect WebRTC, but this run is what confirms it.

## Calls made by Claude (Aaron can change any of these)

- The inviter's app is the referee. A lost link or leaving ends the fight as unfinished, with no forfeit.
- Invites expire after 10 minutes. The connection gives up after 15 s.
- Custom counts run from 1 to 30.
- Practice never counts toward the tally.
- Positions are sent 30 times a second and drawn about 100 ms behind.
- STUN servers: Google's and Cloudflare's public ones.
- The door's day is the first door at least 3 days after the release, picked at release time.
- The demo shows the fight door like every other door, and the demo's fight room is Practice only.
- Both bears keep their red scarves, with no Santa hats in the fight.

## Left to the builder

The file split (a shared rules module the tests can load without a window, plus the tab's UI), the exact message shapes, the smoothing buffer, how the demo's code is reused, and the copy on cards and notifications (in the app's existing voice).
