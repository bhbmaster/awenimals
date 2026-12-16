import { Match, STEP, moveHits } from './combat.js';
import { moves } from './moves.js';

const practice = { cpu: [false, false], food: false };
const enhanced = { skill: 'tech', special: 'ultimate', light: 'flurry', heavy: 'breaker', range: 'powerRange' };

// Track what actually came out of the input buffer. For example, Kitty Cat
// automatically launches with a standing heavy in the middle of Dance Break.
function actionKey(p, { action, modifier, down, facing }) {
  if (action.startsWith('motion:') && facing < 0) return action + ':left';
  if (modifier) return enhanced[action] ?? action;
  if (down && p.move) {
    const kit = moves[p.id];
    if (p.move.name === 'sweep' || p.move.name === 'upper') return p.move.name;
    if (p.move.name === kit.lowSkill?.name) return 'lowSkill';
    if (p.move.name === kit.lowSpecial?.name) return 'lowSpecial';
  }
  return action;
}

// Two spaced taps can both be jabs. Verify the cross and jump chase too.
function follows(keys, index, key, move) {
  if (keys[index] !== key) return false;
  if (key !== 'light') return true;
  const previous = keys[index - 1];
  return move?.name === (previous === 'up' ? 'air' : previous === 'light' ? 'cross' : 'jab');
}

export class TrainingMatch extends Match {
  constructor(p1, p2, level, emit) {
    super(p1, p2, level, emit, practice);
    this.lesson = this.players[0].pet.combo;
    this.begin();
  }

  begin() {
    this.deadline = this.remaining = Infinity;
    this.players[0].x = -0.65;
    this.players[1].x = 0.65;
    this.progress = 0;
    this.pending = null;
    this.recent = [];
    this.playing = false;
  }

  get success() {
    return this.progress === this.lesson.keys.length;
  }

  reset() {
    // Preserve the match reference held by the renderer. Clear projectiles,
    // queues, traits and cooldowns together, exactly as a fresh round would.
    const [p, b] = this.players;
    Object.assign(this, new Match(p.id, b.id, this.level, this.emit, practice));
    this.begin();
  }

  demo() {
    this.reset();
    this.playing = true;
    this.halfTick = false;
    this.players[0].route = this.lesson.keys.slice();
  }

  cmd(action, side = 0, modifier, down) {
    if (side !== 0 || (this.playing && !this.sending)) return;
    const p = this.players[0];
    const index = p.queue.length;
    super.cmd(action, side, modifier, down);
    // A buffered motion can start after the fighters have switched sides.
    if (p.queue[index] && action.startsWith('motion:')) p.queue[index].facing = p.dir;
  }

  attack(p, input, axis) {
    const vy = p.vy;
    if (!super.attack(p, input, axis)) return false;
    if (input.action === 'up' && p.vy === vy) return true; // exhausted air jump
    const key = actionKey(p, input);
    this.recent.push(key === 'up' && input.modifier && p.flip ? 'flip' : key);
    if (this.recent.length > 6) this.recent.shift();
    const { keys } = this.lesson;
    if (this.pending || !follows(keys, this.progress, key, p.move)) this.progress = 0;
    this.pending = null;
    if (follows(keys, this.progress, key, p.move)) {
      if (key === 'up') this.progress++;
      else if (p.move) this.pending = { key, move: p.move, hits: 0 };
    }
    return true;
  }

  hit(p, b, move, shot) {
    if (!super.hit(p, b, move, shot)) return false;
    // Resolve normal hit reactions first, then prevent a practice KO before
    // Match.step checks for the end of the round.
    if (!b.hp) b.hp = b.maxHp;
    const link = this.pending;
    if (link && link.move === (move.source ?? move)) {
      // The on-screen combo counter lingers after the link window closes.
      // A fresh combo during that window must start from the first action.
      if (p.combo === 1 && this.progress > 0) {
        this.progress = 0;
        if (!follows(this.lesson.keys, 0, link.key, link.move)) {
          this.pending = null;
          return true;
        }
      }
      if (++link.hits === moveHits(move.name)) {
        this.progress++;
        this.pending = null;
      }
    }
    return true;
  }

  step(input = {}, dt = STEP) {
    const [p, b] = this.players;
    if (this.playing) {
      // Keep the same fixed-step physics and buffer windows as a real fight.
      // The demo advances every other tick so quick links are easier to read.
      this.halfTick = !this.halfTick;
      if (!this.halfTick) return;
      if (p.route && this.progress === this.lesson.keys.length - p.route.length) {
        this.sending = true;
        this.nextLink(p);
        this.sending = false;
      }
      input = { axis: this.success ? 0 : p.want };
    }
    super.step(input, dt);
    p.meter = b.meter = 100;
    if (!p.combo) {
      b.hp = b.maxHp;
      if (!this.success && this.progress) {
        this.progress = 0;
        this.pending = null;
      }
    }
    // Show the last hit before handing control back at starting distance.
    // A missing link in a future route must never leave the player locked out.
    if (this.playing && ((this.success && !p.combo) || this.time > 4)) this.reset();
  }
}
