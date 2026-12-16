import { Match, STEP, moveHits } from './combat.js';
import { elementFor, moves } from './moves.js';
import { lessonsFor } from './lessons.js';

const practice = { cpu: [false, false], food: false };
// Count three beats of beam time. The jab starts just after the cue so
// tapping on the beat deflects it through the ordinary perfect-guard window.
const BEAT = 0.3;
const JAB_AT = 3 * BEAT + 0.05;
const enhanced = { skill: 'tech', special: 'ultimate', light: 'flurry', heavy: 'breaker', range: 'powerRange' };
const crouching = { light: 'sweep', heavy: 'upper', skill: 'lowSkill', special: 'lowSpecial', range: 'element' };

// Track what actually came out of the input buffer. Kitty Cat can launch
// with a standing heavy in the middle of Dance Break, for example.
function actionKey(p, { action, modifier, down }) {
  if (modifier) return enhanced[action] ?? action;
  if (down && p.move) {
    const kit = moves[p.id];
    if (p.move.name === 'sweep' || p.move.name === 'upper') return p.move.name;
    if (p.move.name === kit.lowSkill?.name) return 'lowSkill';
    if (p.move.name === elementFor(p.id).name) return 'element';
    if (p.move.name === kit.lowSpecial?.name) return 'lowSpecial';
  }
  return action;
}

function follows(keys, index, key, move) {
  if (keys[index] !== key) return false;
  const previous = keys[index - 1];
  if (previous === 'up' && key === 'heavy') return move?.name === 'dive';
  if (key !== 'light') return true;
  // Three spaced jabs aren't the jab, cross and slap of a three-hit chain.
  const expected = previous === 'up' ? 'air' : previous !== 'light' ? 'jab'
    : keys[index - 2] === 'light' ? 'slap' : 'cross';
  return move?.name === expected;
}

// These are distances from center, in arena units. Leave space to watch a
// projectile fly, and room to tap away from the dummy before a back motion.
function spacing(lesson) {
  if (['range', 'beam', 'dfj', 'bdfo'].includes(lesson.id)) return 1.65;
  if (['dbj', 'dbk'].includes(lesson.id)) return .513;
  return .65;
}

export class TrainingMatch extends Match {
  #autoAdvance = true;

  constructor(p1, p2, level, emit, drill) {
    super(p1, p2, level, emit, practice);
    this.lessons = lessonsFor(p1);
    const requested = drill?.toLowerCase();
    this.lessonIndex = Math.max(0, this.lessons.findIndex(l => l.id === requested || l.aliases?.includes(requested)));
    this.completed = new Set();
    this.begin();
  }

  get autoAdvance() {
    return this.#autoAdvance;
  }

  set autoAdvance(enabled) {
    this.#autoAdvance = enabled;
    // The player can choose Repeat in the pause menu between physics ticks.
    if (!enabled) this.advanceAt = Infinity;
  }

  get lesson() {
    return this.lessons[this.lessonIndex];
  }

  trackPractice() {
    // This session survives the fresh Match used for each drill. Repeat
    // can earn several clears while the picker shows just one check mark.
    return this.practiceStats ??= { completions: 0, drills: [] };
  }

  selectLesson(index) {
    const n = this.lessons.length;
    this.lessonIndex = ((index % n) + n) % n;
    this.reset();
  }

  begin() {
    this.deadline = this.remaining = Infinity;
    this.advanceAt = Infinity;
    const offset = spacing(this.lesson);
    this.players[0].x = -offset;
    this.players[1].x = offset;
    this.progress = 0;
    this.pending = null;
    this.singleMoves = new WeakMap();
    this.recent = [];
    this.playing = false;
  }

  get success() {
    return this.progress === this.lesson.keys.length;
  }

  reset() {
    // Preserve the match, drill selection and completion marks. Clear shots,
    // queues, traits and cooldowns together, exactly as a fresh round would.
    const [p, b] = this.players;
    Object.assign(this, new Match(p.id, b.id, this.level, this.emit, practice));
    this.begin();
  }

  demo() {
    this.reset();
    this.playing = true;
    this.halfTick = false;
    this.demoIndex = 0;
  }

  cmd(action, side = 0, modifier, down) {
    if (side !== 0 || this.playing) return;
    const p = this.players[0];
    const index = p.queue.length;
    super.cmd(action, side, modifier, down);
    // A buffered motion can start after the fighters have switched sides.
    if (p.queue[index] && action.startsWith('motion:')) p.queue[index].facing = p.dir;
  }

  start(p, name) {
    super.start(p, name);
    // Winstony chooses which honk to play on release, after the original
    // button press. Bind the lesson to that specific attack when it exists.
    if (p.side === 0 && (name === 'honk' || name === 'loud'))
      this.record(p, name === 'loud' ? 'loud' : 'special');
  }

  attack(p, input, axis) {
    const vy = p.vy;
    if (!super.attack(p, input, axis)) return false;
    if (p.side || p.charge) return true;
    if (input.action === 'up' && p.vy === vy) return true; // exhausted air jump
    const key = actionKey(p, input);
    // Credit either elemental input while showing the buttons actually used.
    let history = key;
    if (key === 'element' && input.action === 'special') history = 'lowSpecial';
    else if (key === 'up' && input.modifier && p.flip) history = 'flip';
    else if (input.facing < 0) history += ':left';
    this.record(p, key, history);
    // Observe needs a jab immediately. Beam guard waits for the countdown.
    if (this.lesson.id === 'low-skill' && key === 'lowSkill' && moves[p.id].lowSkill.requiresCounter)
      super.cmd('light', 1);
    return true;
  }

  record(p, key, history = key) {
    this.recent.push(history);
    if (this.recent.length > 6) this.recent.shift();
    // Keep showing the first success until Auto advances, even if the
    // buffer already contains the next attack. History stays live.
    if (this.advanceAt !== Infinity) return;
    const { keys } = this.lesson;
    if (this.pending || !follows(keys, this.progress, key, p.move)) this.progress = 0;
    this.pending = null;
    if (follows(keys, this.progress, key, p.move)) {
      // The cast sets up the deflection. Its four hits come after both inputs.
      if (key === 'up' || keys[this.progress + 1] === 'guard') this.progress++;
      else if (p.move) {
        const link = { key, move: p.move, hits: 0 };
        // A cast can outlive recovery. Track independent attempts by their
        // original animation, while combos still require consecutive inputs.
        if (keys.length === 1) this.singleMoves.set(p.move, link);
        else this.pending = link;
      }
    }
  }

  get openingJump() {
    return this.progress === 1 && this.lesson.keys[0] === 'up';
  }

  get practiceBeam() {
    const move = this.players[0].move;
    return this.lesson.id === 'beam-guard' && move?.name === 'beam' ? move : null;
  }

  get guardBeat() {
    const move = this.practiceBeam;
    return move ? 3 - Math.floor(move.age / BEAT) : null;
  }

  hit(p, b, move, shot) {
    if (!super.hit(p, b, move, shot)) return false;
    if (!b.hp) b.hp = b.maxHp;
    // Save the actual parry against this cast. Its flash fades before the
    // first pulse, and four clean hits alone can't prove the jab connected.
    if (p.side && this.practiceBeam?.deflected > 0) this.record(b, 'guard');
    // Match also consumes evaded or countered attacks. Only count hits.
    if (p.side || !move.landed || b.hitAgo !== 0 || this.advanceAt !== Infinity) return true;
    const source = move.source ?? move;
    const single = this.singleMoves.get(source);
    const link = single ?? this.pending;
    if (link?.move === source) {
      // A jump or deflection can precede first contact. Later steps must link
      // before the combo window expires, even while its counter is visible.
      if (!single && p.combo === 1 && this.progress > 0 && !this.openingJump && link.key !== 'guard') {
        this.progress = 0;
        if (!follows(this.lesson.keys, 0, link.key, link.move)) {
          this.pending = null;
          return true;
        }
      }
      if (++link.hits === moveHits(move.name)) {
        this.progress = single ? 1 : this.progress + 1;
        this.pending = null;
        if (this.success && !this.playing) {
          this.completed.add(this.lesson.id);
          // Count the final confirmed hit, not frames of the success banner.
          // Store canonical IDs so old links and alternate inputs count once.
          const stats = this.practiceStats;
          if (stats) {
            stats.completions++;
            if (!stats.drills.includes(this.lesson.id)) stats.drills.push(this.lesson.id);
          }
          // Leave the final hit readable. Pausing freezes simulation time,
          // and Reset or a manual selection cancels the scheduled change.
          if (this.autoAdvance) this.advanceAt = this.time + 1.6;
        }
      }
    }
    return true;
  }

  demoInput(p) {
    const { keys } = this.lesson;
    const key = keys[this.demoIndex];
    if (key === 'guard') return { guard: p.move?.age >= JAB_AT && !p.move.guardUsed };
    // Let a standalone jump rise before the next strike, so the player
    // can see the arc. Launch combos need the tighter normal cancel window.
    if (key && this.demoIndex === this.progress && !(this.openingJump && p.y < .56)) {
      const mod = Object.keys(enhanced).find(k => enhanced[k] === key);
      const low = Object.keys(crouching).find(k => crouching[k] === key);
      const action = mod || low || (key === 'loud' ? 'special' : key);
      super.cmd(action, 0, !!mod, !!low);
      if (key === 'up' && this.demoIndex > 0) p.want = p.dir;
      this.demoIndex++;
    }
    return { axis: this.success ? 0 : p.want, special: keys[0] === 'loud' };
  }

  step(input = {}, dt = STEP) {
    const [p, b] = this.players;
    if (this.playing) {
      // The demo advances every other tick using real buffer and hit windows.
      this.halfTick = !this.halfTick;
      if (!this.halfTick) return;
      input = this.demoInput(p);
    }
    // Cross this age once per cast, even through hit stop or a half-speed demo.
    const charge = this.practiceBeam;
    if (charge && this.freeze <= 0 && charge.age < JAB_AT && charge.age + dt >= JAB_AT)
      super.cmd('light', 1);
    super.step(input, dt);
    p.meter = b.meter = 100;
    if (!p.combo) {
      b.hp = b.maxHp;
      const jumping = this.openingJump && (p.y > 0 || p.vy > 0 || this.pending?.move === p.move);
      if (!this.success && this.progress && !jumping && !this.practiceBeam) {
        this.progress = 0;
        this.pending = null;
      }
    }
    // A failed future route must never leave the user locked into a demo.
    if (this.playing && ((this.success && !p.combo) || this.time > 4)) this.reset();
    if (this.time >= this.advanceAt) {
      // Optional practice is available via the picker, arrows or a direct link.
      const next = this.lessonIndex + 1;
      this.selectLesson(this.lessons[next]?.optional ? next + 1 : next);
    }
  }
}
