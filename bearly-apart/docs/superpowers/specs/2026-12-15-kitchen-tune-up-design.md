# Cookie kitchen tune-up (design)

Date: 2026-12-15. Follows Aaron's first real play of the kitchen (0.15.1) and builds on
`2026-12-10-cookie-kitchen-design.md`.

## Why

Aaron played the kitchen and found it slow and hard to follow. Reshaping didn't work as expected, and the icing
colours and box stickers didn't show. The goal is a quick, hands-on cooking game where it's always obvious what to do
next.

Aaron's notes:
- The background looks weird.
- The baking part is hard to follow, and the timer is too slow.
- The cookies couldn't be taken out to reshape them. It should work like real cookie scooting: take the tray out, grab
  the matching cutter (star cutter for a star cookie, bear cutter for a bear) and swirl it around the cookie.
- Icing colours don't show: everything comes out white.
- On the box, the stickers being put on should show.
- The whole game is a bit too slow.

Aaron tried the tune-up the same day and found it way too fast. A tray should take about a minute to cook, and it
should be fine to take it out at any point.

## Goals

- A round takes about 5 to 8 minutes, not 10, with no rush at the oven.
- At every moment the game says what to do next, and it moves you to the next station on its own when the step is
  obvious.
- Reshaping is hands-on and works like the real trick.
- What you add (icing colours, box stickers) looks like what you picked.
- The kitchen looks like a kitchen.

## Non-goals

- No change to the judge, the scoring weights, the orders or the tally.
- No change to the cookie, topping or box art that Aaron already approved. Only the sticker size and the box rim
  change.
- No new dough, cutter or topping.

## Anti-goals

- Moving the player somewhere they didn't expect while they're mid-action.
- A bake between two different app versions that silently goes out of sync.

## Approaches considered

**Reshaping.**
1. *Hands-on swirl (picked).* A tray taken out of the oven opens a Shape view. The cookies sit big on the counter
   with a rack of cutters beside them. You pick the cutter that matches the cookie, drop it over the cookie, and
   swirl in circles; the edge pulls back in as you go. It only works while the cookies are warm.
2. *Keep the Reshape button and allow it after golden.* This is the smallest change, but it isn't what Aaron asked
   for.
3. *Push the edge in by dragging at points around it.* This is more fiddly than swirling, and it isn't how the real
   trick works.

**Icing colours.** The cause is load order: `kitchen.html` loads `cookie-art.js` before `kitchen-rules.js`, and
cookie-art reads the colour names once when it loads, so every name falls back to white. We will fix both sides: load
the rules first, and have cookie-art look the names up when it draws.

**Background.** Drawn in code in the same style as the cookies, rather than as a picture file. That keeps one look
and needs no new asset. Three versions were drawn on the practice page, and Aaron picked the tiled one. The other two
were removed.

## The design

**Speed.**
- A tray turns golden after about a minute in the oven (was 45 s; the first draft of the tune-up said 16 s, which
  was too fast). Once golden, the bake slows down, so the tray stays golden for about another minute, then darkens
  and burns at about 2 min 43 s. The bake levels stay where they are on the bake scale, so the approved colours don't
  move.
- A tray spreads about two-thirds of the way by golden and all the way by 90 s, so a tray left in longer needs more
  swirling.
- The customer waits 8 minutes (was 10), and lateness costs a point every minute after that (was every 2).
- After the 6th cut, the game moves you to the oven. Taking a tray out moves you to the Shape view (or keeps you at
  the oven if it came out pale, so you can put it back while it's warm). When its cookies are all back in shape, or
  it cools, the game moves you to wherever the Next line points: the oven for a tray to take out or put in, otherwise
  Decorate (the Next line says "Decorate while tray N bakes", and that tray still shows at the top of the buttons).

**Following along.**
- A short "Next:" line at the top of the controls always says the next step ("Put tray 1 in the oven", "Tray 2 is
  golden: take it out!").
- On every station except the oven, the controls also show the oven: each of your trays with its timer and a Take out
  button. A tray in the oven can't go unnoticed.

**The oven.**
- It looks like an oven: a steel body with two windows (one per slot), racks, and a warm glow inside.
- Each tray in a slot has a big ring timer beside it. The ring fills toward golden, turns gold while the tray is
  golden, then fills red toward burnt. The cookies brown live through the window.
- When a tray of yours turns golden, a bell rings once (a soft chime made in the window, no sound file) and its window
  glows.
- The buttons sit on the oven itself: Take out on each slot holding your tray, and Put in on each of your trays on
  the counter below. The side panel no longer has oven buttons on this station.

**Shape.**
- Cookies out of the oven stay warm for 30 s, shown by a warmth bar that runs down and steam over the cookies. (The
  first draft said 10 s, then 15 s. Both trays often come out together, and six cookies by hand need more time.)
- The cutter rack holds all 8 cutters. Click one to pick it up, and it follows the pointer.
- Hold the pointer down over a cookie and move in circles around it. Every full turn pulls the edge back in by a
  third of its full spread, so about three turns take a fully spread cookie back to its cut shape. Only circling
  counts; wiggling at the centre doesn't.
- The wrong cutter doesn't fit. It shakes, a note says which cutter the cookie needs, and nothing changes.
- When the tray cools, the cookies set as they are. A cooled tray can't go back in the oven. A warm one can, for
  cookies that came out too pale.
- When both trays are warm, the Shape view shows them as two rows, so all six cookies can be shaped together. Taking
  out one tray doesn't move you to Shape while your other tray is golden in the oven; you get there once it's out.
- Each cookie keeps how much you pulled its edge in (its own amount), so cookies on one tray can end up different. A
  tray that goes back in keeps spreading from where it was.
- Over the link, each step of swirling is a small move (at most one per 5% of spread), checked the same way on both
  windows: the cookie's tray must be out, the move's time must be within 30 s of the tray coming out, and the cutter
  must match the cookie.

**Icing.** Colours show as picked (the load-order fix above). Candy toppings get their colours back too, since they
were hit by the same bug.

**The box.**
- The Serve box is bigger on the canvas, and its rim is wider.
- Stickers are drawn at about twice their old size.
- The sticker picker shows the real sticker art, not emoji.
- On the Serve station, the picked sticker follows the pointer as a see-through preview. It's dimmed where it can't
  go, and a click places it.

**Background.** A real kitchen behind the game: a tiled wall behind the customer and a wooden counter under
everything. The lobby uses the same background.

**Version check.** The link's hello carries a kitchen version number. If the two windows differ, the bake doesn't
start, and both see a note to update the apps first.

## What's left to the builder

- Exact sizes, positions and colours on the canvas, within the approved art style.
- How the bell sounds, as long as it's short and soft.
- The wording of the "Next:" hints and the notes.
