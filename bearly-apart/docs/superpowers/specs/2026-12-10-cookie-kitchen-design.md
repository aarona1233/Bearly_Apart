# Cookie kitchen: design

Status: agreed with Aaron in chat on 2026-12-10. The art is tuned separately with him on a practice page before it goes in.

## What it is and why

A new room in Rooms: a close-up cookie kitchen where Bubu and Dudu bake against each other at the same time, live, like the snowball fight. A customer bear comes in with an order (for example "6 red velvet, holiday theme"). Each of them makes their own box of 6 for that order: pick the dough, cut shapes, bake (it can come out raw or burnt, and a tray can be pulled mid-bake to reshape the cookies), then decorate with lots of choices, in the spirit of the Papa's games (stations, an order ticket, a customer who grades). An AI that can see the cookies plays the customer, grades both boxes and picks the winner.

Why: the minigames (draft, booth, snowman yard, snowball fight) have been a hit, and this one is about making something pretty together, close up.

## Goals

- Rivals in one kitchen: both work at the same time on the same order, each on their own counter, and can peek at the other's counter.
- The cookies look good close up, in the same style as the tree's animals and ornaments: thick dark-brown outline that varies a little, flat colour with one shade, a soft highlight top left, pink blush on faces.
- Baking has real stakes: raw, golden and burnt are all possible, and reshaping mid-bake matters.
- Decorating feels rich: several icing colours drawn freehand with the mouse, flood icing, sprinkles, candies, holiday pieces, faces.
- A vision model grades what it sees (presentation, clean icing, inventive toppings) together with facts the game measures itself (how baked, how neat, what matches the order).
- A practice mode: bake an order alone for the customer when the other person isn't around.

## Not in scope

- The one-cookie gift mode (Aaron scrapped it).
- Team play on one shared batch.
- A cloud AI. The judge runs locally in Ollama, like the draft game's.

## It fails if

- The cookies look like generic clip art next to the tree animals, or blurry when shown big.
- The grade feels random or ignores obvious mess (icing all over the counter, a burnt cookie).
- The live kitchen lags or desyncs so the peek view or the shared oven shows different things on the two screens.
- It spends the relay's daily budget (ntfy.sh: a burst of about 60, then 1 per 5 s, about 250 a day).

## Constraints

- Same stack as the snowball fight: Electron window scripts in the shared global scope, CSP `script-src 'self'`, no new dependencies, main-process modules without Electron tested with `node --test`.
- Live traffic goes over the fight's direct WebRTC link (`fight-link.js`: 'ctl' reliable, 'pos' lossy). The relay carries only invite, join, offer, answer and result, as in the fight. That link hasn't been tested between Aaron's PC and her Mac yet; if the fight's link test fails, the kitchen needs the same fallback.
- The AI judge runs on whichever computer has Ollama with a vision model, like the draft judge. Today nothing answers on Aaron's PC.
- Never launch the app without `BA_PROFILE=him` or `her` pointed at the mock relay (127.0.0.1:8797).

## Approaches considered

- **Judge from a written report only** (the draft game's text model): cheap and works with the model already in use, but it can't see presentation or icing, which is most of what the order is about.
- **Vision model plus measured facts (chosen by Aaron):** the computer with Ollama renders both boxes to a picture and sends it with the game's own measurements. The picture covers how it looks; the numbers keep "is it burnt" and "is it 6 red velvet" honest.
- **Turn-based kitchen over the relay:** no live link needed, but the relay's rate limits rule out a shared oven and a live peek. Aaron wants it live, in the same kitchen.

## How it works (decided)

### A round
1. **Order.** One order for both: dough, count (6), theme, and one line from the customer. Orders come from a seeded list (doughs x themes x requests); the AI can rewrite the customer's line when it's around.
2. **Dough station.** Pick the dough, roll it, cut shapes with cutters by dragging a cutter onto the sheet.
3. **Oven.** One shared oven with room for two trays. Each player bakes two trays of 3, so sooner or later one of them waits for a slot. Each tray shows a doneness bar from raw through golden to burnt. A tray can come out mid-bake to press or reshape the cookies, then go back in.
4. **Decorate station.** Freehand icing (a piping bag following the mouse) in several colours and two widths, flood icing, sprinkles, candies, holiday pieces and faces.
5. **Dress the box and serve.** Pick the box colour and pattern, the ribbon and bow, the paper cups' colour, up to three stickers and a ready-made note for the gift tag (no free text, so nothing odd ends up in front of the judge). Then the box of 6 goes to the customer.

### Grading
- Criteria, each 1 to 5: **bake**, **clean icing**, **presentation**, **inventive toppings**, **matches the order**.
- The game measures bake (per cookie, from time in the oven), icing neatness (how much icing stays on the cookie, how many blobs), toppings used, and the order match. It sends these with the picture.
- The model returns strict JSON (scores, one or two cheeky lines as the customer, the winner). Bad or missing JSON falls back to the game's own scorer.
- Without a vision model anywhere, the game's own scorer grades from the measurements and picks a canned customer line, so a round always ends.
- Wins add up across rounds, like the fight's tally.

### Its own window (Aaron's call)
The kitchen opens in its own big window (about 1280 x 860, resizable) so the cookies show close up; inside the app's narrow window the decorate plate was only about 200 px. The kitchen window runs the game. The Rooms → Kitchen tab in the main window becomes a small card with what's going on and a button that opens the kitchen or brings it to the front. Closing the kitchen window counts as leaving.

### Who decides what
- Each window owns its own counter: dough, cutting, decorating. Its moves go to the other window over 'ctl' so the peek view matches.
- The inviter's window referees the shared oven (who gets which slot, when a tray went in) on the shared clock (`syncClock`, as in the fight).
- The computer with the vision model renders both boxes and judges. Both windows can render both boxes, since both hold both counters.

### Relay budget
Five relay messages a round, as in the fight: the host sends invite, offer and result; the guest sends join and answer.

### Art
- Drawn on canvas in code, because cookies change as you play (bake colour, reshaping, the icing you draw). The look comes from the tree's art: outline `#4a251f`, flat colour plus one shade, highlight top left, blush on faces.
- Each bake level has its own look as well as its own colour (Aaron found the first colours too alike): raw dough is pale, shiny, floury and lumpy at the edge; underbaked has a wet-looking middle; golden gets a browned rim and small cracks; getting dark has a wide dark rim; burnt is charred and smoking.
- Spreading shows clearly: the points round off, the edge goes wavy, and the thin dough that ran out bakes darker round the raised cut shape.
- Cookie shapes live in one pure module as point lists, so the art, hit testing and the neatness measure all use the same outline.
- Drawing a cookie is one call into a separate art module (`CookieArt.drawCookie(ctx, cookie, opts)`), so the game can be built with stand-in drawings while the real art is tuned on the practice page.
- Practice page (outside the repo): `E:\Bearly-Apart-2026-10-22\cookie-art-practice\`. Aaron reviews it before the art moves into the app.

### Tests
Pure modules (orders, shapes, oven timing, bake levels, neatness, the fallback scorer, reading the model's JSON, the session's relay messages) under `node --test`, plus a lockstep test of the two counters over a fake link, as the fight has.

## Calls made by Claude (Aaron can change any of these)
- Doughs to start: sugar, gingerbread, chocolate chip, red velvet, double chocolate, matcha.
- Two trays of 3 each, oven room for two trays.
- No hard time limit; the customer gets a little impatient as the round drags on, which costs a few points. A round should take about 10 minutes.
- Tab name "🍪 Kitchen" under Rooms.
- Practice mode against the customer alone.

### Unlock (Aaron chose a calendar door)
- The kitchen opens with its own advent door, like the snowball fight: it takes the place of one ornament door, and that ornament comes along as a Santa extra.
- The day is picked at release: the first ornament door at least 3 days after release that isn't the fight's door, Christmas Eve or Christmas Day. If none is left, the release stops so Aaron can decide. Nobody writes or says which day it is.
- Each person's tab appears once they open the door. Inviting needs both doors open; practice needs only yours.
- My call: once opened, the kitchen stays after the tree comes down on Jan 1, since it isn't only Christmas cookies.

### Judge model
`qwen3.5:9b` in Ollama on Aaron's PC (RTX 4080 SUPER, 16 GB), with `qwen3.5:4b` as the smaller fallback. One request judges both boxes and names a winner, and the game's measurements count as fact.

## Left to the builder
- How the fight's link and invite code are shared with the kitchen (reuse as is, or pull a small shared module out of both).
- The exact neatness measure and the fallback scorer's weights.
- The cutter list and the topping list, as long as the art module can draw them.
