// Where a window opens: where it was last time if that still lands on a screen (enough of its title bar to grab),
// kept at least its minimum size and inside that screen; otherwise its default size, which Electron centres. Screens
// come and go (a laptop off its monitor), so a saved place on a screen that's gone isn't used. No Electron here.
const GRAB_PX = 120; // this much of the title bar has to be on the screen
const BAR_PX = 40;

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// saved: { x, y, width, height } or nothing. workAreas: each screen's work area, the main one first.
// size: { width, height, minWidth, minHeight }. Returns { width, height } or { x, y, width, height }.
function fitBounds(saved, workAreas, { width, height, minWidth, minHeight }) {
  const areas = Array.isArray(workAreas) ? workAreas : [];
  if (saved && num(saved.x) && num(saved.y) && num(saved.width) && num(saved.height)) {
    const area = areas.find((a) => {
      const across = Math.min(saved.x + saved.width, a.x + a.width) - Math.max(saved.x, a.x);
      return across >= GRAB_PX && saved.y >= a.y - BAR_PX / 2 && saved.y < a.y + a.height - BAR_PX;
    });
    if (area) {
      const w = Math.min(Math.max(Math.round(saved.width), minWidth), area.width);
      const h = Math.min(Math.max(Math.round(saved.height), minHeight), area.height);
      return { x: clamp(Math.round(saved.x), area.x, area.x + area.width - w), y: clamp(Math.round(saved.y), area.y, area.y + area.height - h), width: w, height: h };
    }
  }
  const main = areas[0];
  return { width: main ? Math.min(width, main.width) : width, height: main ? Math.min(height, main.height) : height };
}

module.exports = { fitBounds };
