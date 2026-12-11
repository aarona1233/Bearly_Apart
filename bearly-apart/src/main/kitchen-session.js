// The cookie kitchen's side of the relay: the snowball fight's session (invites, joining, the WebRTC offer and answer,
// the tally) with the kitchen's own words and its own relay type and file. The bake itself runs window to window over
// the fight's direct link; the relay only carries what's needed to connect and who won. No Electron here.
const { FightSession } = require('./fight-session');

const COOKIES = 6; // same as KitchenRules.COUNT (main doesn't load window scripts)

const KITCHEN_WORDS = {
  tag: 'kitchen',
  busy: 'There’s already a bake going.',
  count: () => `A bake is ${COOKIES} cookies each.`,
  closed: 'This door isn’t open yet',
  theirsClosed: (name) => `${name} hasn’t opened this door yet`,
  notIn: 'Not in that bake.',
  invited: (name, n) => `${name} wants to bake! ${n} cookies each 🍪`,
  joined: (name) => `${name} joined! Come press Ready 🍪`,
  declined: (name) => `${name} can’t bake right now`,
};

class KitchenSession extends FightSession {
  // doors(): { mine, theirs }, whether each of you has the kitchen (its calendar door opened, or remembered from it).
  constructor(opts) {
    super({ ...opts, words: KITCHEN_WORDS });
    const saved = (opts.load && opts.load()) || {};
    this.door = { mine: !!saved.door?.mine, theirs: !!saved.door?.theirs };
  }

  // The kitchen door, once opened, is kept here: the tree (and its calendar) comes down on January 1, the kitchen
  // stays. who: 'mine' | 'theirs'.
  rememberDoor(who) {
    if (!(who in this.door) || this.door[who]) return;
    this.door[who] = true;
    this.saveData({ door: { ...this.door } });
  }

  doorRemembered(who) {
    return !!this.door[who];
  }

  async invite(count = COOKIES) {
    if (count !== COOKIES) return { ok: false, error: this.words.count() };
    return super.invite(count);
  }
}

module.exports = { KitchenSession, KITCHEN_WORDS, COOKIES };
