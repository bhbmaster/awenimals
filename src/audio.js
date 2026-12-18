// Recorded animal calls and a local Web Audio score. Unlock on a user gesture.
import { songs, scoreStep } from './score.js';
import { pets } from './pets.js';
import { arsenal, beam } from './arsenal.js';
import { moves, elementFor } from './moves.js';
import { elementCues } from './element-audio.js';
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const commentaryKey = 'awenimals.commentary';
// The speaker answers a honk, or calls for Winston to chirp back on Long Look.
const replies = {
  quiet: [0.34, 'ask', 'heard'],
  loud: [0.56, 'now', 'tell'],
  echo: [0.73, 'turkey', 'bird'],
  peek: [0, 'winston', 'hey'],
  nova: [0.93, 'whoa', 'tell'],
};
const chords = [
  // Bass, then close voicings of Dm9, Bbmaj7, Fmaj7, Cadd9, Gm7, A7.
  [38, 53, 57, 60, 64],
  [34, 53, 57, 62, 65],
  [41, 52, 57, 60, 65],
  [36, 52, 55, 60, 62],
  [31, 50, 55, 58, 65],
  [33, 52, 55, 61, 64],
];
const progressions = {
  select: [0, 1, 2, 3, 0, 1, 4, 5],
  win: [2, 3, 1, 2],
};
const tune = [
  [69, 72, 76, 74],
  [69, 65, 62, 65],
  [69, 72, 77, 76],
  [74, 72, 67, 64],
  [65, 69, 76, 77],
  [74, 72, 69, 65],
  [67, 70, 74, 77],
  [76, 73, 69, 61],
];

// Cue positions follow the props’ 0–1 clock. Note lengths stay in seconds.
const transitions = {
  broom(n) {
    // A wooden knock, then increasingly quick strokes of straw across the floor.
    n(0.055, 'sine', [1136, 934, 312], 1.05, 0.046, 0.55, -0.46);
    n(0.3, 'mallet', [416, 191, 160], 0.27, 0.159, 0.006, -0.52);
    n(0.3, 'noise', [5000, 1100], 0.25, 0.172, 0.016, -0.52);
    for (let i = 0; i < 9; i++) {
      const u = 0.315 + 0.56 * (i / 8) ** 0.79;
      const pan = -0.55 + 0.15 * i;
      n(u, 'noise', [920, 3200 + i * 210, 1400], 0.54 - i * 0.018, 0.153, 0.144, pan);
      n(u + 0.018, 'noise', [5430, 1530], 0.11, 0.093, 0.047, pan);
    }
    n(0.38, 'keys', [339, 642, 504], 0.2, 0.068, 0.039, -0.22);
    n(0.44, 'keys', [449, 891, 663], 0.2, 0.068, 0.039, 0.22);
  },
  tornado(n) {
    // Each pass through the stereo field gets lighter as the funnel rises.
    n(0.09, 'noise', [151, 378, 915, 1770], 3.8, 0.24, 1.36);
    for (let i = 0; i < 8; i++) {
      const u = 0.14 + i * 0.094;
      const pan = i % 2 ? 0.57 : -0.57;
      const f = 198 + i * 64;
      n(u, 'noise', [550, 1510 + 320 * i, 520], 0.84, 0.17, 0.28, pan);
      n(u, 'sine', [f * 0.74, f, f * 0.84], 0.69, 0.054, 0.29, pan);
    }
    n(0.815, 'glass', [530, 1131, 1540], 0.76, 0.066, 0.35);
  },
  comet(n) {
    // A little dinner bell flies overhead. Two sets of paws give chase.
    for (const [i, note] of [81, 86, 89, 93, 89, 86, 81, 77].entries()) {
      n(0.06 + i * 0.113, 'glass', hz(note), 0.62, 0.057, 0.038, i * 0.18 - 0.67);
    }
    for (const u of [0.21, 0.285]) {
      n(u, 'mallet', 1175, 0.71, 0.088, 0.006, -0.24);
      n(u, 'sine', 2734, 0.41, 0.027, 0.004, -0.24);
    }
    for (let i = 0; i < 12; i++) {
      const u = 0.57 + i * 0.034;
      const pan = i * 0.058 + (i % 2 ? 0.18 : -0.18);
      n(u, 'sine', [i % 2 ? 259 : 202, 86], 0.137, 0.122 - i * 0.005, 0.013, pan);
      n(u + 0.009, 'noise', [1610, 510], 0.094, 0.098, 0.008, pan);
    }
  },
  chase(n) {
    // A squirrel crosses the stage, cracks an acorn and zips away from the heavier paws.
    for (let i = 0; i < 9; i++) {
      const pan = -0.71 + i * 0.125;
      n(0.04 + i * 0.029, 'mallet', [i % 2 ? 712 : 580, 231], 0.087, 0.075, 0.006, pan);
    }
    for (const u of [0.315, 0.361, 0.447, 0.484, 0.523]) {
      n(u, 'noise', [7800, 1890], 0.088, 0.15, 0.009, 0.29);
      n(u, 'mallet', [1281, 442], 0.073, 0.086, 0.004, 0.29);
    }
    n(0.568, 'sine', [952, 2012, 1670], 0.152, 0.076, 0.042, 0.29);
    n(0.601, 'noise', [533, 3000, 733], 0.38, 0.167, 0.135, 0.36);
    for (let i = 0; i < 11; i++) {
      const u = 0.63 + i * 0.031;
      const pan = i * 0.06 + (i % 2 ? 0.14 : -0.16);
      n(u, 'sine', [i % 2 ? 246 : 175, 78], 0.136, 0.131 - i * 0.006, 0.006, pan);
      n(u + 0.012, 'noise', [2884, 533], 0.101, 0.111, 0.018, pan);
    }
  },
  fan(n) {
    // Winch, stand, switch, then the low motor and the pulsing rush of the blades.
    n(0.045, 'triangle', [469, 244, 237, 130], 1.01, 0.066, 0.21, -0.49);
    n(0.28, 'bass', [155, 62, 46], 0.285, 0.149, 0.013, -0.49);
    n(0.36, 'mallet', [1590, 430], 0.093, 0.16, 0.003, -0.49);
    n(0.36, 'pulse', [51, 108, 112, 111, 72], 2.65, 0.092, 0.79, -0.49);
    for (let i = 0; i < 12; i++) {
      const u = 0.36 + 0.51 * (i / 11) ** 0.73;
      n(u, 'noise', [450, 1450 + i * 172, 990], 0.49, 0.183, 0.134, -0.46 + i * 0.1);
    }
    n(0.89, 'triangle', [260, 592, 1020], 0.43, 0.055, 0.083, -0.48);
  },
  balloons(n) {
    for (const side of [-1, 1]) {
      const u = side < 0 ? 0.12 : 0.17;
      n(u, 'noise', [1120, 4650, 1260], 1.09, 0.136, 0.35, side * 0.37);
      n(u, 'sine', [295, 530, 488, 826 + side * 61], 1.01, 0.053, 0.39, side * 0.37);
    }
    for (const [i, note] of [65, 69, 74, 77, 81, 86, 89, 93].entries()) {
      const u = 0.415 + i * 0.067;
      const pan = i % 2 ? 0.38 : -0.38;
      n(u, 'sine', [hz(note) * 0.47, hz(note), hz(note) * 1.25], 0.19, 0.072, 0.06, pan);
      n(u + 0.018, 'keys', hz(note), 0.39, 0.06, 0.026, pan);
    }
  },
  trampoline(n) {
    n(0.05, 'noise', [237, 1670, 444], 0.99, 0.149, 0.53);
    for (const [land, jump, f] of [
      [0.28, 0.41, 230],
      [0.65, 0.75, 367],
    ]) {
      n(land, 'bass', [191, 63, 49], 0.28, 0.164);
      n(land, 'triangle', [283, 150, 79], 0.47, 0.083, 0.17, -0.22);
      n(jump, 'funk', [f * 0.38, f * 1.2, f * 0.77, f * 1.07, f], 0.64, 0.131, 0.067);
      n(jump, 'noise', [580, 2945], 0.47, 0.123, 0.096, 0.22);
    }
    n(0.76, 'sine', [350, 746, 1635], 0.95, 0.083, 0.42);
  },
  dust(n) {
    // The breeze catches the left pet first. Offset the little glass grains
    // from one another so they scatter instead of ticking like a metronome.
    n(0.17, 'noise', [540, 2460, 5680, 3120], 2.78, 0.14, 1.04, -0.52);
    n(0.35, 'noise', [890, 3570, 7370, 1820], 2.61, 0.15, 1.12, 0.49);
    const glints = [81, 88, 84, 93, 89, 96, 91, 100, 96, 101];
    for (const [i, note] of glints.entries()) {
      const u = 0.206 + i * 0.068 + 0.021 * Math.sin(i * 5.1);
      const pan = -0.66 + i * 0.153;
      n(u, 'glass', hz(note), 0.63, 0.044 - i * 0.003, 0.043, pan);
      n(u + 0.012, 'noise', [7520, 2300], 0.109, 0.078 - i * 0.005, 0.006, pan);
    }
  },
  blackhole(n) {
    // Faster orbits pull the two sides of the mix inward. Keep the upper
    // harmonics of the drone audible on speakers that can't play deep bass.
    n(0.045, 'bass', [73, 55, 49, 55, 73], 3.48, 0.155, 1.76);
    n(0.11, 'pulse', [110, 146, 220, 294, 440], 3.21, 0.071, 2.24);
    for (let i = 0; i < 8; i++) {
      const orbit = i / 7;
      const u = 0.12 + 0.63 * (1 - (1 - orbit) ** 1.52);
      const pan = (i % 2 ? 1 : -1) * (0.77 - 0.57 * orbit);
      const f = 146 * 2 ** (2 * orbit);
      const length = 0.96 - 0.51 * orbit;
      n(u, 'noise', [360, f * 6, 220], length, 0.154, length * 0.42, pan);
      n(u, 'sine', [f * 0.72, f, f * 0.53], length, 0.053, length * 0.41, pan);
    }
    n(0.72, 'noise', [4960, 860, 91], 0.64, 0.22, 0.48);
    n(0.85, 'bass', [193, 56, 34], 0.29, 0.211, 0.009);
  },
  hole(n) {
    // The stereo width shrinks with the picture. Two pitches converge
    // on a single point just before the final centered pop.
    for (const side of [-1, 1]) {
      n(0.075, 'keys', [294 + 73 * side, 392 + 49 * side, 587, 1175], 3.4, 0.059, 1.33, side * 0.63);
      n(0.324, 'noise', [630, 1750, 5270], 2.36, 0.106, 1.5, side * 0.31);
    }
    n(0.61, 'sine', [587, 784, 1175, 2349], 1.2, 0.052, 0.82);
    n(0.885, 'mallet', [1203, 315, 169], 0.158, 0.139, 0.003);
    n(0.885, 'noise', [8540, 780], 0.061, 0.117, 0.004);
  },
  drop(n) {
    // Offset the landings to match the two rigs, including the little rebound.
    for (const [land, pan, f] of [
      [0.53, -0.36, 950],
      [0.625, 0.36, 1264],
    ]) {
      n(land - 0.48, 'sine', [f, f * 0.83, f * 0.29], 0.69, 0.064, 0.38, pan);
      n(land, 'bass', [193, 74, 49], 0.245, 0.147, 0.009, pan);
      n(land, 'noise', [1770, 360], 0.175, 0.146, 0.018, pan);
      n(land + 0.14, 'mallet', [f * 0.39, 128], 0.155, 0.08, 0.009, pan);
    }
  },
};

// Each fighter has an instrument and a home note. The input sequence transposes
// the phrase, while the animation and hit windows set its contour and rhythm.
const instruments = {
  winstony: ['sine', 62],
  emmy: ['glass', 65],
  bender: ['reed', 50],
  kabosu: ['mallet', 57],
  grumpy: ['pulse', 46],
  oatmeal: ['sine', 67],
  moo: ['funk', 48],
  pesto: ['bass', 43],
  micky: ['keys', 64],
  enzo: ['neon', 53],
  kitty: ['chip', 62],
  rumi: ['triangle', 57],
  barkleigh: ['mallet', 62],
  badger: ['funk', 50],
  harambe: ['bass', 38],
  punch: ['keys', 69],
};
const intervals = { DFJ: 0, DFK: -5, DBJ: 3, DBK: 5, BFI: 7, FDFK: 10, BDFL: -7, BDFO: 12 };

// A committed attack gets a longer call. A quicker one can use the second
// take. Keep the squeaks, trills and full meows distinct within each kit.
const fightCalls = {
  winstony: ['honk', 'winstony'],
  bender: ['bender-trill', 'bender'],
  grumpy: ['grumpy-meow', 'grumpy'],
  oatmeal: ['pop-meow', 'oatmeal'],
  micky: ['micky', 'mew'],
  kitty: ['kitty-meow', 'kitty'],
  emmy: ['emmy', 'emmy-yip'],
  kabosu: ['kabosu-bark', 'kabosu'],
  enzo: ['enzo', 'enzo-hop'],
  rumi: ['rumi-bark', 'rumi'],
  harambe: ['harambe', 'harambe-huff'],
  punch: ['punch', 'punch-chirp'],
};

// Don't stretch attacks to fit the two-bar refrain. The first kick lands
// with "Cat!", and the paw taps keep time through the high and low answers.
function kittyBeat(n) {
  const eighth = 30 / 140;
  for (const i of [0, 5, 8, 12, 14])
    n(i * eighth, 'bass', [146, 61, 44], 0.17, i ? 0.123 : 0.17, 0.005);
  n(2 * eighth, 'glass', 1320, 0.24, 0.041, 0.003, 0.22);
  for (const i of [3, 6, 10, 14])
    n(i * eighth, 'noise', [4200, 1820, 760], 0.115, 0.086, 0.005, -0.16);
  for (const i of [8, 9, 10, 12, 13, 14])
    n(i * eighth, 'mallet', i < 12 ? 695 : 365, 0.075, 0.033, 0.004, i % 2 ? -0.38 : 0.38);
}

function motionCue(n, pet, move, launch) {
  const [wave, note] = instruments[pet] ?? ['keys', 57];
  const f = hz(note + (intervals[move.slot] ?? 0));
  const level = move.cost >= 50 ? 0.108 : 0.082;
  const start = move.stats[0];
  if (!launch) {
    n(0, wave, [f * 0.53, f, f * 1.5], start, level * 0.77, start * 0.56);
    n(0, 'noise', [510, 3230], start, level, start * 0.63);
    if (move.shot) return; // Launch is emitted per projectile, unless the windup is interrupted.
  }
  const hits = launch ? 1 : (move.hits ?? 1);
  for (let i = 0; i < hits; i++) {
    const t = launch ? 0 : start + i * (move.gap ?? 0);
    const pan = i % 2 ? 0.28 : -0.28;
    switch (move.fx) {
      case 'comet':
        n(t, wave, [f * 4, f * 1.5, f * 0.45], 0.23, level, 0.018);
        n(t, 'noise', [4900, 710], 0.203, 0.137, 0.048);
        break;
      case 'wave':
        n(t, wave, [f, f * 2, f, f * 1.5, f], 0.318, level, 0.066);
        n(t, 'sine', [139, 59], 0.176, 0.157);
        break;
      case 'claw':
        n(t, 'noise', [8370, 1610], 0.139, 0.172, 0.016, pan);
        n(t + 0.026, wave, [f * 3, f], 0.104, level, 0.008, -pan);
        break;
      case 'rush':
        n(t, 'noise', [430, 2540, 720], 0.216, 0.16, 0.065, pan);
        n(t, wave, [f * 1.6, f * 0.41], 0.19, level, 0.022);
        break;
      case 'lift':
        n(t, wave, [f * 0.57, f, f * 2.2], 0.226, level, 0.084);
        n(t, 'noise', [620, 5100], 0.237, 0.138, 0.103);
        break;
      case 'spin':
        n(t, wave, [f, f * 2, f], 0.169, level, 0.054, pan);
        n(t + 0.061, 'noise', [4000, 1591], 0.157, 0.134, 0.053, -pan);
        break;
      case 'crush':
        n(t, 'bass', [169, 63, 35], 0.293, 0.19);
        n(t, wave, [f * 2, f * 0.55], 0.193, level);
        n(t, 'noise', [4570, 518], 0.24, 0.161);
        break;
      case 'veil':
        n(t, wave, [f, f * 1.5], 0.242, level, 0.023, pan);
        n(t, 'glass', [f * 2.02, f], 0.292, 0.069, 0.052, -pan);
        break;
      case 'spark':
        n(t, wave, f * 1.5, 0.131, level, 0.004, pan);
        n(t + 0.031, 'glass', f * 2, 0.169, level * 0.86, 0.009, -pan);
        break;
    }
  }
}

// A one-bar funk riff. The first four notes double as the character-select cue.
// The chant lands on the first four eighths, then “don't” and “care” on 3 and 4.
function badgerRiff(n, tease = false) {
  const beat = 60 / 130;
  const riff = [50, 53, 57, 55, 48, 45, 50, 38];
  for (let i = 0; i < (tease ? 4 : riff.length); i++) {
    const t = (i * beat) / 2,
      f = hz(riff[i]);
    n(t, 'funk', [f * 1.13, f, f], 0.207, tease ? 0.066 : 0.123, 0.009);
    if (tease) continue;
    n(t, 'noise', [8100, 5860], i % 2 ? 0.096 : 0.054, 0.067, 0.004, 0.34);
    if (i % 2) n(t, 'chip', f * 4, 0.156, 0.048, 0.013, -0.24);
  }
  if (tease) return;
  for (const i of [0, 1.75, 2, 3]) n(i * beat, 'sine', [142, 52, 39], 0.248, 0.19);
  for (const i of [1, 3]) n(i * beat, 'noise', [3150, 900], 0.167, 0.114, 0.011, -0.23);
  for (const note of [62, 65, 69]) n(3 * beat, 'neon', hz(note), 0.399, 0.047, 0.029);
}

export class Soundtrack {
  constructor(voices = globalThis.files?.voices) {
    this.voices = voices;
    this.buffers = new Map();
    this.musicPanners = new Map();
    this.nextGust = 0;
    this.mode = 'select';
    this.arenaSong = 0;
    this.choice = 'auto';
    this.fightTick = 0;
    this.decider = false;
    this.preview = false;
    this.muted = false;
    this.last = {};
    this.chants = new Map();
    this.chantEnd = 0;
    this.efforts = new Map();
    this.nextVerse = {};
    this.jaws = new Float32Array(2);
    this.lasers = new Map();
    this.commentary = true;
    this.nextReply = 0;
    this.answerAt = 0;
    this.answerEnd = 0;
    this.replyIndex = {};
    try {
      // The previous Pages URL used the same origin. Respect the player's old choice.
      const storage = globalThis.localStorage;
      const saved = storage?.getItem(commentaryKey) ?? storage?.getItem('meme-versus.commentary');
      this.commentary = saved !== 'false';
    } catch {
      // Some browsers block storage for local files.
    }
  }

  // A shared fight link can start before the browser grants audio playback.
  // Keep listening until a gesture actually works (a touch may only unlock on release).
  _waitForGesture() {
    if (this.gesture) return;
    const options = { capture: true, passive: true };
    const retry = () => this.unlock(true);
    const events = ['keydown', 'pointerdown', 'touchend', 'click'];
    for (const type of events) globalThis.window?.addEventListener(type, retry, options);
    this.gesture = () => {
      for (const type of events) globalThis.window?.removeEventListener(type, retry, options);
      this.gesture = null;
    };
  }

  _resumeScore() {
    if (!this.gesture || this.ctx.state !== 'running') return;
    this.gesture();
    this._score();
  }

  _createGraph(c) {
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 8;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.16;
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.84;
    this.master.connect(limiter).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const wave = (partials) => {
      try {
        return c.createPeriodicWave(
          new Float32Array(partials.length + 1),
          Float32Array.from([0, ...partials]),
        );
      } catch {
        return null; // Built-in oscillators still work without custom periodic waves.
      }
    };
    this.waves = {
      chip: wave([1, 0.38, 0.49, 0.09, 0.19, 0.04, 0.12, 0.07]),
      mallet: wave([1, 0.35, 0.025, 0.017, 0.21, 0, 0.05, 0.08]),
      funk: wave([1, 0.62, 0.23, 0.43, 0.092, 0.17, 0.08]),
      glass: wave([1, 0.15, 0.04, 0.34, 0.01, 0.03, 0.12]),
      pulse: wave([1, 0, 0.31, 0, 0.16, 0, 0.09, 0, 0.052]),
      neon: wave([1, 0.51, 0.33, 0.19, 0.14, 0.1, 0.09, 0.055, 0.043]),
      bass: wave([1, 0.44, 0.23, 0.14, 0.05]),
      keys: wave([1, 0.24, 0.04, 0.15, 0.025, 0.01, 0.018]),
      reed: wave([0.48, 0.58, 0.9, 0.28, 0.47, 0.16, 0.13, 0.11, 0.12, 0.08]),
      purr: wave([0.86, 0.48, 0.12, 0.44, 0.56, 0.08, 0.11, 0.06, 0.26, 0.13]),
    };
  }

  unlock(retry = false) {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio || this.audioFailed || (this.gesture && !retry)) return;
    if (!this.ctx) {
      try {
        this.ctx = new Audio();
      } catch {
        return this._waitForGesture();
      }
      const c = this.ctx;
      try {
        this._createGraph(c);
      } catch {
        // A partially initialized graph must never prevent the round from starting.
        this.gesture?.();
        this.ctx = this.master = this.noise = null;
        this.audioFailed = true;
        Promise.resolve()
          .then(() => c.close?.())
          .catch(() => {});
        return;
      }
      // iOS can interrupt an already unlocked context. A tap on the Resume
      // button may be the next gesture, without a game input or a new battle.
      c.addEventListener?.('statechange', () => {
        if (c.state === 'suspended' || c.state === 'interrupted') this._waitForGesture();
        if (this.gesture && c.state === 'running') this._resumeScore();
        else this._syncTicker();
      });
      globalThis.document?.addEventListener?.('visibilitychange', () => {
        if (!document.hidden && (c.state === 'suspended' || c.state === 'interrupted'))
          this.unlock(true);
        this._syncTicker();
      });
      if (c.state === 'running' && !this.gesture) this._score();
    }
    if (this.ctx.state === 'running') return this._resumeScore();
    this._waitForGesture();
    this._tryResume();
  }

  async _tryResume() {
    try {
      await this.ctx.resume();
    } catch {
      return; // Keep the gesture listeners armed for a retry.
    }
    this._resumeScore();
  }

  setMuted(on) {
    if (this.muted === !!on) return;
    this.muted = !!on;
    if (this.muted) {
      this.cancelTransition();
      this._quietWeather();
      this._hush();
      this._clearCalls();
      this._stopLasers();
    }
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(on ? 0 : 0.84, this.ctx.currentTime, 0.012);
    this._score();
  }

  get track() {
    return songs[typeof this.choice === 'number' ? this.choice : this.arenaSong];
  }

  get musicLabel() {
    if (this.choice === 'off') return 'Music / Off';
    const label = this.choice === 'auto' ? 'Auto' : String(this.choice + 1).padStart(2, '0');
    return 'Music ' + label + ' / ' + this.track.name;
  }

  startBattle(stage) {
    this._quietWeather();
    this.thundering = this.erupting = false;
    this.arenaSong = stage % songs.length;
    this.fightTick = 0;
    this.decider = false;
    this.setMode('fight');
  }

  // Auto uses the arena theme. Cycle through the others before the original,
  // then through music-off and back to auto. Sound effects remain independent.
  nextMusic() {
    if (this.choice === 'off') this.choice = 'auto';
    else if (this.choice === this.arenaSong) this.choice = 'off';
    else this.choice = (songs.indexOf(this.track) + 1) % songs.length;
    this.preview = this.mode === 'pause';
    this.fightTick = 0;
    if (this.ctx) this._score();
  }

  setMode(mode, winner) {
    if (this.mode === mode) return;
    this.cancelTransition();
    this.finishRound(mode === 'win' ? winner : undefined);
    this.preview = false;
    this.mode = mode;
    if (this.ctx) this._score();
  }

  // Time can run out during the charge, even between two rounds of the
  // same battle. Only let the winner's released beam or badger hook ring out.
  finishRound(winner) {
    this.nextVerse = {};
    this._quietWeather();
    this._hush();
    this._clearCalls((side, name) => winner?.side === side &&
      (name === 'badger-chant' ||
        (name === beam.name && winner.move?.name === beam.name && winner.move.age >= winner.move.start)));
    this._stopLasers();
  }

  setCommentary(on) {
    this.commentary = !!on;
    if (!this.commentary) this._hush();
    try {
      globalThis.localStorage?.setItem(commentaryKey, String(this.commentary));
    } catch {
      // Keep the selection for this session if writing is unavailable.
    }
  }

  // Track only the cat's answering chirp, using the speaker clock where available.
  answerPhase() {
    if (!this.answerEnd || !this.commentary || this.muted || this.mode !== 'fight') return 0;
    const now = this.ctx.getOutputTimestamp?.().contextTime ?? this.ctx.currentTime;
    if (now < this.answerAt || now >= this.answerEnd) return 0;
    return (now - this.answerAt) / (this.answerEnd - this.answerAt);
  }

  _hush() {
    if (!this.ringside) return;
    this.ringside.gain.setTargetAtTime(0, this.ctx.currentTime, 0.012);
    this.ringside = null;
    this.answerEnd = 0;
  }

  // Interrupt only the affected fighter, including any pulses still waiting to fire.
  cancelChant(owner) {
    this._stopLasers(owner);
    this._stopVoices((side) => owner !== undefined && owner !== side);
  }

  _stopLasers(owner) {
    for (const [side, bus] of this.lasers) {
      if (owner !== undefined && side !== owner) continue;
      bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.01);
      this.lasers.delete(side);
    }
  }

  _stopVoices(keep) {
    if (!this.chants.size) return;
    const now = this.ctx.currentTime;
    for (const [side, { name, bus, end }] of this.chants) {
      if (end > now && keep?.(side, name)) continue;
      if (end > now) this._hush();
      bus.gain.setTargetAtTime(0, now, 0.01);
      this.chants.delete(side);
    }
    this._mixChants(now);
  }

  _clearCalls(keep) {
    this.efforts.clear();
    if (this.calls) {
      this.calls.gain.setTargetAtTime(0, this.ctx.currentTime, 0.012);
      this.calls = null;
    }
    this._stopVoices(keep);
  }

  _chant(t, name, owner) {
    this._hush();
    // Keep the beam's uninterrupted recording and its scheduled pulses on
    // their own channel, even when the other fighter starts a voiced move.
    this._clearCalls((side, other) => side !== owner && !other.startsWith('kitty-') &&
      (name === beam.name || other === beam.name));
    const bus = this.ctx.createGain();
    bus.connect(this.master);
    const end = this._voice(t, name, 1, 0.66, 0, bus) ? t + this.buffers.get(name).duration : 0;
    this.chants.set(owner, { name, bus, start: t, end });
    this._mixChants(t);
  }

  // Keep the music and ordinary hit sounds quiet through the longest voice.
  // Canceling a shorter rival's line leaves the beam's mix untouched.
  _mixChants(t) {
    const previous = this.chantEnd;
    this.chant = null;
    this.chantEnd = 0;
    for (const { bus, end } of this.chants.values()) {
      this.chant = bus;
      this.chantEnd = Math.max(this.chantEnd, end);
    }
    if (!this.music || previous === this.chantEnd) return;
    this.music.gain.cancelScheduledValues(t);
    if (this.chantEnd > t) {
      this.music.gain.setTargetAtTime(this.musicLevel * 0.44, t, 0.023);
      this.music.gain.setTargetAtTime(this.musicLevel, this.chantEnd, 0.1);
    } else this.music.gain.setTargetAtTime(this.musicLevel, t, 0.055);
  }

  _bird(t, bus = this.master) {
    this._note(bus, t, 'sine', [2270, 3110, 3680, 2970], 0.091, 0.046, 0.018, -0.39);
    this._note(bus, t + 0.117, 'sine', [2790, 3670, 3190, 2370], 0.125, 0.043, 0.024, -0.29);
  }

  _reply(t, id) {
    if (!this.commentary || this.mode !== 'fight' || t < this.nextReply) return;
    const [delay, first, second] = replies[id];
    if (t + delay < this.chantEnd) return;
    let line = this.replyIndex[id] || first;
    if (line === this.lastReply) line = line === first ? second : first;
    const bus = this.ctx.createGain();
    if (!this._voice(t + delay, 'call-' + line, 1, 0.34, 0, bus)) return;
    if (id === 'peek') {
      const answer = t + this.buffers.get('call-' + line).duration + 0.03;
      if (this._voice(answer, 'winstony', 1, 0.49, 0, bus)) {
        this._bird(answer - 0.28, bus);
        this.answerAt = answer;
        this.answerEnd = answer + this.buffers.get('winstony').duration;
      }
    }
    bus.connect(this.master);
    this.ringside = bus;
    this.nextReply = t + 10;
    this.lastReply = line;
    this.replyIndex[id] = line === first ? second : first;
  }

  // Keep the beat position, but don't poll a frozen clock or a hidden tab.
  _syncTicker() {
    const inactive = globalThis.document?.hidden || this.ctx.state !== 'running';
    if (inactive) this._quietWeather();
    if (!this.schedule || inactive) {
      clearInterval(this.timer);
      this.timer = null;
    } else if (this.timer == null) {
      this.schedule();
      this.timer = setInterval(this.schedule, 48);
    }
  }

  // Use the audio clock for note timing. Replace the entire backing track bus
  // on a scene change so already scheduled notes can fade out together.
  _score() {
    clearInterval(this.timer);
    this.timer = this.schedule = null;
    this.musicPanners.clear();
    const c = this.ctx;
    if (this.music) {
      this.music.gain.setTargetAtTime(0, c.currentTime, 0.045);
      this.music = null;
    }
    const arena = this.mode === 'fight' || this.preview;
    if (this.gesture || this.muted || this.choice === 'off' || (!arena && !progressions[this.mode]))
      return;
    this.music = c.createGain();
    this.musicLevel = arena ? (this.preview ? 0.31 : 0.39) : 0.33;
    this.music.gain.value = this.musicLevel;
    this.music.connect(this.master);
    const step = 15 / (arena ? this.track.bpm : this.mode === 'win' ? 108 : 112);
    const swing = arena ? this.track.swing : 0.055;
    let tick = arena ? this.fightTick : 0,
      at = this.mode === 'win' ? Math.max(c.currentTime + 0.92, this.chantEnd) : c.currentTime + 0.03;
    this.schedule = () => {
      const now = c.currentTime;
      if (at < now) at = now + 0.01;
      while (at < now + 0.16) {
        this._beat(tick, at + (tick % 2 ? step * swing : 0), step);
        tick++;
        if (arena) this.fightTick = tick;
        at += step;
      }
    };
    this._syncTicker();
  }

  // A pitched note or a band of noise. Pitch arrays trace a glissando.
  _note(bus, at, wave, pitch, length, level, attack = 0.004, pan = 0) {
    const c = this.ctx;
    const noise = wave === 'noise';
    const src = noise ? c.createBufferSource() : c.createOscillator();
    let node = src;
    if (noise) {
      src.buffer = this.noise;
      src.loop = true;
      node = c.createBiquadFilter();
      node.type = 'bandpass';
      node.Q.value = 0.78;
      src.connect(node);
    } else if (this.waves[wave]) {
      src.setPeriodicWave(this.waves[wave]);
    } else src.type = this.waves[wave] === null ? 'triangle' : wave;
    const end = at + length;
    if (Array.isArray(pitch)) {
      node.frequency.setValueAtTime(pitch[0], at);
      for (let i = 1; i < pitch.length; i++)
        node.frequency.exponentialRampToValueAtTime(pitch[i], at + (length * i) / (pitch.length - 1));
    } else node.frequency.value = pitch;
    const amp = c.createGain();
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(level, at + attack);
    amp.gain.exponentialRampToValueAtTime(level * 0.22, at + attack + (length - attack) * 0.53);
    amp.gain.exponentialRampToValueAtTime(0.00001, end);
    node.connect(amp);
    if (pan && c.createStereoPanner) {
      // Score notes are mono and use fixed stereo positions. Sum notes with
      // the same pan after their own envelopes. Effects keep independent buses.
      const shared = bus === this.music;
      let panner = shared && this.musicPanners.get(pan);
      if (!panner) {
        panner = c.createStereoPanner();
        panner.pan.value = pan;
        panner.connect(bus);
        if (shared) this.musicPanners.set(pan, panner);
      }
      amp.connect(panner);
    } else amp.connect(bus);
    if (noise) src.start(at, Math.random());
    else src.start(at);
    src.stop(end + 0.002);
    return src;
  }

  // Fade live sounds and stop future ones on the audio clock, including during a tab switch.
  cancelTransition() {
    if (!this.transition) return;
    const { bus, sources } = this.transition;
    const now = this.ctx.currentTime;
    bus.gain.setTargetAtTime(0, now, 0.008);
    for (const source of sources) source.stop(now + 0.04);
    this.transition = null;
  }

  _transition(kind, t) {
    this.cancelTransition();
    const bus = this.ctx.createGain();
    bus.connect(this.master);
    const sources = new Set();
    this.transition = { bus, sources };
    const duration = kind === 'drop' ? 1.45 : 4.4;
    // Let both collapses land in silence. The next battle starts a fresh
    // score bus, so this fade only affects the departing victory music.
    if (this.mode === 'win' && this.music && (kind === 'blackhole' || kind === 'hole')) {
      this.music.gain.setTargetAtTime(0, t + 0.49 * duration, 0.19);
    }
    transitions[kind]((u, ...args) => {
      const source = this._note(bus, t + u * duration, ...args);
      sources.add(source);
      source.onended = () => {
        sources.delete(source);
        if (!sources.size && this.transition?.bus === bus) this.transition = null;
      };
    });
  }

  _quietWeather() {
    if (this.air) this.air.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015);
    this.air = null;
    this.nextGust = 0;
  }

  // The world supplies a continuous envelope (0–1) each frame. Trigger only
  // its rising edge, even when a tab resumes halfway through a long flash.
  // The delayed thunder envelope already accounts for the distance to the bolt.
  weather(state) {
    if (!state) return;
    const thunder = state.thunder > 0 && !this.thundering;
    const eruption = state.eruption > 0 && !this.erupting;
    this.thundering = state.thunder > 0;
    this.erupting = state.eruption > 0;
    if (
      this.mode !== 'fight' || this.muted || this.ctx?.state !== 'running' ||
      this.gesture || globalThis.document?.hidden
    ) return;

    const wind = Math.max(state.wind ?? 0, state.tornado ?? 0);
    const gust = wind > 0.36 && this.ctx.currentTime >= this.nextGust;
    if (!gust && !thunder && !eruption) return;
    if (!this.air) {
      this.air = this.ctx.createGain();
      this.air.connect(this.master);
    }
    // Reuse the noise sample used by percussion. Nothing loops indefinitely,
    // and pausing fades the whole weather mix without touching the music.
    const at = this.ctx.currentTime + 0.003;
    const level = at < this.chantEnd ? 0.35 : 1;
    const n = (delay, pitch, duration, gain, attack, pan = 0) =>
      this._note(this.air, at + delay, 'noise', pitch, duration, level * gain, attack, pan);
    if (gust) {
      const funnel = state.tornado > 0.25;
      const gain = 0.043 + wind * 0.054;
      n(0, [185, funnel ? 925 : 565, 310, 142], 2.2, gain, 0.55, -0.38);
      n(0.34, [460, 1310, 247], 1.87, gain * 0.48, 0.58, 0.44);
      this.nextGust = at + (funnel ? 1.51 : 2.45);
    }
    if (thunder) {
      n(0, [1530, 213, 93], 0.37, 0.109, 0.012, -0.28);
      n(0.046, [295, 132, 74], 1.56, 0.234, 0.081);
      n(0.26, [152, 235, 77], 1.64, 0.152, 0.18, 0.34);
    }
    if (eruption) {
      // eruptionAt takes 0.85 s to crest. Build the rumble first and
      // put the two crackles on either side of the brightest lava.
      n(0, [70, 267, 139, 60], 2.42, 0.225, 0.68);
      n(0.31, [430, 1220, 160], 1.32, 0.096, 0.48);
      n(0.81, [3970, 825], 0.096, 0.087, 0.004, -0.21);
      n(1.04, [2650, 531], 0.126, 0.069, 0.007, 0.29);
    }
  }

  _beat(tick, t, s) {
    const mode = this.mode;
    if (mode === 'fight' || this.preview) return scoreStep(this, this.track, tick, t, s, this.decider);
    const bar = (tick >> 4) % progressions[mode].length,
      beat = tick % 16;
    const chord = chords[progressions[mode][bar]];
    const n = (...args) => this._note(this.music, t, ...args);
    if (beat === 0) {
      for (let i = 1; i < 5; i++)
        n('keys', hz(chord[i]) * (i % 2 ? 0.998 : 1.002), s * 20, 0.052, s * 2, i % 2 ? 0.47 : -0.47);
      if (bar % 4 === 0) n('noise', [8500, 3200], 0.9, 0.05, 0.03, -0.35);
    }
    if ([0, 6, 10].includes(beat)) {
      const root = chord[0] + (beat === 6 || beat === 14 ? 12 : 0);
      n('bass', hz(root), s * 5.5, 0.19, 0.015);
    }
    if ([0, 8].includes(beat)) {
      n('sine', [151, 57, 48, 39, 32], 0.27, 0.41, 0.002);
      n('noise', [2700, 680], 0.052, 0.1);
    }
    if (beat === 4 || beat === 12) {
      n('noise', [2900, 1250], 0.2, 0.17);
      n('triangle', [212, 138], 0.14, 0.1);
    }
    if (beat % 4 === 2 || beat === 15)
      n('noise', [9300, 6400], beat === 14 ? 0.14 : 0.062, beat % 4 === 2 ? 0.081 : 0.042, 0.002, 0.34);
    const i = [0, 3, 7, 10].indexOf(beat);
    if (i < 0 || (bar % 2 && i === 1)) return;
    const note = mode === 'win' ? chord[[2, 1, 3, 4][i]] + 12 : tune[bar][i];
    n('keys', hz(note), s * 6.2, 0.087, 0.011, -0.19);
    this._note(this.music, t + 3 * s, 'sine', hz(note), s * 5, 0.036, 0.008, 0.42);
  }

  // The offline packer stores little-endian 24 kHz mono PCM. Decode each
  // clip once into a reusable buffer, even if a pet calls during selection.
  _voice(t, name, rate = 1, level = 0.57, length = 0, bus, offset = 0) {
    if (!bus && t < this.chantEnd) return false;
    let buffer = this.buffers.get(name);
    if (!buffer) {
      const packed = this.voices?.[name];
      if (typeof packed !== 'string') return false;
      const raw = atob(packed);
      buffer = this.ctx.createBuffer(1, raw.length / 2, 24000);
      const out = buffer.getChannelData(0);
      for (let i = 0, j = 0; i < out.length; i++, j += 2) {
        const sample = raw.charCodeAt(j) | (raw.charCodeAt(j + 1) << 8);
        out[i] = (sample >= 32768 ? sample - 65536 : sample) / 32768;
      }
      this.buffers.set(name, buffer);
    }
    if (!bus) {
      if (!this.calls) {
        this.calls = this.ctx.createGain();
        this.calls.connect(this.master);
      }
      bus = this.calls;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = this.ctx.createGain();
    gain.gain.value = level;
    // Offset is measured in the source recording, length on the output
    // clock. Ease in when starting mid-call to avoid a click at the cut.
    if (offset) {
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(level, t + 0.009);
    }
    if (length) {
      gain.gain.setValueAtTime(level, t + length * 0.65);
      gain.gain.linearRampToValueAtTime(0, t + length);
    }
    source.connect(gain).connect(bus);
    source.start(t, offset);
    if (length) source.stop(t + length + 0.002);
    return true;
  }

  _call(t, variant) {
    if (t < this.chantEnd) return;
    const name = pets[variant]?.id;
    if (!this._voice(t, name))
      this._note(this.master, t, 'keys', [352, 586, 514, 325], 0.29, 0.12, 0.039);
  }

  // The audio clock keeps running during hit-stop. Read a 24 ms window of
  // the already decoded call so the jaw can finish a syllable after a move
  // ends, with no analyser node or work on the combat clock.
  mouthLevels() {
    this.jaws.fill(0);
    if (this.mode !== 'fight' || this.muted || !this.ctx) return this.jaws;
    const now = this.ctx.getOutputTimestamp?.().contextTime ?? this.ctx.currentTime;
    for (let side = 0; side < 2; side++) {
      const chant = this.chants.get(side);
      let call = chant?.end > now && chant.name.startsWith('kitty-') ? chant : this.efforts.get(side);
      if (call?.answer && now >= call.answer.start) call = call.answer;
      if (!call || now < call.start || now >= call.end) continue;
      const pcm = this.buffers.get(call.name).getChannelData(0);
      const center = Math.round((now - call.start) * (call.rate ?? 1) * 24000);
      let energy = 0;
      for (let i = Math.max(0, center - 288); i < Math.min(center + 288, pcm.length); i += 4)
        energy += pcm[i] ** 2;
      this.jaws[side] = Math.min(1, Math.sqrt(energy / 144) * 5.2);
    }
    return this.jaws;
  }

  // Sync the jaw to the same PCM as the speakers. A special can take
  // priority over an ordinary call, then leaves room for one breath.
  _perform(t, owner, name, rate, level, cut = 0, cooldown, turn) {
    if (!this._voice(t, name, rate, level, cut)) return;
    const end = t + (cut || this.buffers.get(name).duration / rate);
    const next = cooldown ? t + cooldown : end + 0.28;
    const call = { start: t, end, turn, name, rate, next };
    this.efforts.set(owner, call);
    return call;
  }

  _effort(t, owner, pet, id, move) {
    const takes = fightCalls[pet];
    if (!takes || t < this.chantEnd || move?.clip === 'silent' || move?.clip === 'observe') return;
    // One breath per seat, even in a mirror match. A tap alone never barks.
    const last = this.efforts.get(owner);
    if (last && t < last.next) return;
    const turn = (last?.turn ?? -1) + 1;
    const quick = id === 'air' || id === 'flurry' || (id === 'swipe' && move === 'slap');
    let name = takes[quick || (turn % 2 && id !== 'range') ? 1 : 0];
    if (pet === 'winstony' && move?.clip === 'echo') name = 'honk-echo';
    if (pet === 'winstony' && id === 'range') name = 'honk-long';
    if (pet === 'rumi' && (id === 'tug' || id === 'dexter')) name = 'rumi-bark';
    const rate = [1, 0.965, 1.036, 0.99][turn % 4];
    // Use only the isolated yip here. Save the long whine for Pick Me Up.
    const cut = name === 'rumi' ? 0.173 : 0;
    this._perform(t, owner, name, rate, quick ? 0.45 : 0.55, cut, quick ? 1.15 : 1.36, turn);
  }

  play(id, variant = 0, owner = variant, move, windupScale = 1) {
    if (!this.ctx || this.muted) return;
    // A blocked clock stays at zero. Don't replay a backlog of hits on the first tap.
    if (this.gesture && !globalThis.navigator?.userActivation?.isActive) return;
    const t = this.ctx.currentTime + 0.003;
    const effort = (id === 'swipe' && (move === 'heavy' || move === 'slap')) ||
      ['upper', 'air', 'dive', 'flurry', 'breaker', 'range', 'tug', 'dexter', 'lasers'].includes(id);
    const key = effort || id === beam.name || id === 'motion' || id === 'launch' ? id + owner : id;
    if (t - this.last[key] < (id === 'hover' ? 0.044 : 0.023)) return;
    this.last[key] = t;
    if (Object.prototype.hasOwnProperty.call(transitions, id)) return this._transition(id, t);
    const pet = pets[variant]?.id;
    const hook = id === 'tunnel' || (id === 'victory' && pet === 'badger' && t >= (this.nextHook ?? 0));
    const verse = id === 'dance' ? 'kitty-meow-break' : id === 'disco' ? 'kitty-dance-break' : null;
    const sing = verse && pet === 'kitty' && this.voices?.[verse] && t >= this.chantEnd &&
      t >= (this.nextVerse[verse] ?? 0);
    const chant = hook || id === 'nova' || id === 'beam' || sing;
    if (chant) this._chant(t, sing ? verse : hook ? 'badger-chant' : id === 'nova' ? 'hakai' : 'beam', owner);
    if (effort) this._effort(t, owner, pet, id, move);
    let bus = chant ? this.chant : this.master;
    if (pet === 'winstony' && replies[id]) this._reply(t, id);
    const n = (delay, wave, pitch, length, level, ...options) => {
      // A hit still makes contact during a shout, at a lower level so the syllables carry.
      const ducked = !chant && t + delay < this.chantEnd;
      this._note(
        bus,
        t + delay,
        wave,
        pitch,
        length,
        ducked ? level * (id === 'hit' || id === 'heavy' ? 0.22 : 0.36) : level,
        ...options,
      );
    };
    if (sing) {
      // A repeat gets the short line from Main. Let the other refrain
      // answer as soon as the first finishes without talking over it.
      this.nextVerse[verse] = t + 10;
      return kittyBeat(n);
    }
    if (hook) {
      this.nextHook = t + 10;
      badgerRiff(n);
      if (id === 'tunnel') {
        const start = moves[variant].ultimate.stats[0];
        n(0, 'noise', [390, 1690, 633], start, 0.097, start * 0.52);
        n(start, 'bass', [56, 104, 235], 0.254, 0.125, 0.034);
      }
      return;
    }
    if ((id === 'motion' || id === 'launch') && move?.fx) {
      if (id === 'motion') {
        if (pet === 'barkleigh') this._voice(t, pet, 1.06, 0.46, move.cost >= 50 ? 0 : 0.253);
        else if (fightCalls[pet]) this._effort(t, owner, pet, id, move);
        else if (move.cost >= 50) this._voice(t, pet, 1, 0.39);
      }
      return motionCue(n, pet, move, id === 'launch');
    }
    if (Object.prototype.hasOwnProperty.call(elementCues, id)) {
      // Only the simulation clock slows during a demo. Anchor both impacts
      // and Dust Recall's return to that clock without pitching voices down.
      const { stats, gap = 0 } = move ?? elementFor(variant);
      const hit = stats[0] * windupScale;
      this._voice(t, id === 'gale' ? 'honk' : pet, 1.06, 0.37, hit);
      return elementCues[id](n, hit, { gap: gap * windupScale, stun: stats[4] * windupScale });
    }
    const chime = (notes, spacing, vol, delay = 0) =>
      notes.forEach((note, i) => {
        const d = delay + spacing * i,
          f = hz(note);
        n(d, 'keys', f, 0.38, vol, 0.006, i % 2 ? 0.22 : -0.22);
        n(d + 0.011, 'sine', f * 2.006, 0.25, vol * 0.26);
      });
    switch (id) {
      case 'hover':
        n(0, 'keys', [621, 872], 0.082, 0.061);
        n(0, 'noise', 3600, 0.036, 0.054);
        break;
      case 'select': {
        this._hush();
        this._clearCalls();
        n(0, 'sine', [254, 105, 61], 0.17, 0.158);
        if (pet === 'badger') {
          bus = this.calls = this.ctx.createGain();
          bus.connect(this.master);
          badgerRiff(n, true);
        } else chime([74, 81], 0.056, 0.052);
        const name = 'name-' + pet;
        if (this.commentary && this.voices?.[name]) {
          this.ringside = this.ctx.createGain();
          this.ringside.connect(this.master);
          this._voice(t + 0.074, name, 1, 0.56, 0, this.ringside);
          break;
        }
        this._call(t + 0.074, variant);
        break;
      }
      case 'back':
        chime([69, 62], 0.064, 0.077);
        break;
      case 'ready':
        n(0, 'bass', [172, 56, 42, 36], 0.58, 0.27);
        n(0, 'noise', [330, 3400], 0.55, 0.096, 0.34);
        chime([62, 69], 0.12, 0.09);
        break;
      case 'go':
        n(0, 'bass', [216, 77, 55, 32], 0.57, 0.32);
        n(0, 'noise', [7500, 643], 0.52, 0.176);
        chime([62, 69, 74, 81], 0.043, 0.114);
        break;
      case 'jump':
        n(0, 'noise', [700, 4100], 0.17, 0.1, 0.04);
        n(0, 'triangle', [179, 427, 653], 0.169, 0.09);
        break;
      case 'land':
        n(0, 'noise', [930, 311], 0.154, 0.173);
        n(0.024, 'sine', [143, 51], 0.159, 0.18);
        break;
      case 'swipe':
        n(0, 'noise', [541, 2800, 620], 0.178, 0.166, 0.064);
        n(0, 'triangle', [429, 101], 0.152, 0.069, 0.041);
        break;
      case 'upper':
        if (pet === 'barkleigh') this._voice(t, pet, 1.13, 0.4, 0.25);
        n(0, 'noise', [260, 1250, 4550], 0.213, 0.164, 0.073);
        n(0.025, 'bass', [72, 211, 390], 0.186, 0.133, 0.051);
        break;
      case 'air':
        n(0, 'noise', [1260, 7420, 2350], 0.119, 0.129, 0.023, -0.21);
        n(0.026, 'sine', [628, 1330, 780], 0.123, 0.052);
        break;
      case 'dive':
        n(0, 'noise', [3400, 890, 320], 0.24, 0.156, 0.077);
        n(0, 'triangle', [860, 240, 65], 0.209, 0.121, 0.032, 0.22);
        break;
      case 'rally':
        n(0, 'bass', [86, 172, 86, 43], 0.55, 0.192, 0.07);
        n(0.01, 'noise', [510, 930, 5820], 0.49, 0.118, 0.191);
        chime([62, 69, 74, 77, 81, 86], 0.046, 0.084, 0.045);
        break;
      case 'range':
      case 'launch': {
        // Wait for the simulation to emit launch. An interrupted windup is silent after the inhale.
        const { name, stats, pattern, speed } = arsenal[variant].range;
        const root = hz(35 + Math.round(speed * 3));
        if (move === 'squirrel') {
          // The flying squirrel squeaks on its way up, then scrambles on landing.
          n(0, 'noise', [641, 3200, 1190], 0.266, 0.11, 0.093);
          n(0.02, 'sine', [821, 1593, 1283, 736], 0.244, 0.069, 0.063);
          for (const d of [0.59, 0.657, 0.714])
            n(d, 'mallet', [645, 191], 0.107, 0.079, 0.006, d === 0.657 ? -0.21 : 0.21);
        } else if (move === 'chew') {
          for (const d of [0, 0.019, 0.061]) {
            n(d, 'noise', [4900, 1670], 0.091, 0.153);
            n(d, 'mallet', [1776 - 9200 * d, 347], 0.096, 0.102);
          }
          n(0.062, 'triangle', [496, 859, 283], 0.197, 0.068, 0.048);
        } else if (name === 'gravel') {
          if (id === 'range') {
            n(0, 'noise', [984, 3250], stats[0], 0.137, stats[0] * 0.57);
          } else {
            n(0, 'noise', [5250, 780], 0.183, 0.138);
            for (const d of [0, 0.025, 0.073, 0.118])
              n(d, 'mallet', [715 - d * 1800, 176], 0.085, 0.105, 0.004, d * 6 - 0.36);
          }
        } else if (name === 'melon') {
          if (id === 'range') {
            n(0, 'bass', [63, 139], stats[0], 0.123, stats[0] * 0.64);
          } else {
            n(0, 'mallet', [186, 102, 91], 0.29, 0.189);
            n(0, 'noise', [1541, 403], 0.28, 0.138, 0.041);
            n(0.137, 'sine', [151, 76], 0.189, 0.127);
          }
        } else if (name === 'fruit') {
          if (id === 'range') {
            n(0, 'noise', [1300, 4920], stats[0], 0.098, stats[0] * 0.52);
          } else {
            n(0, 'mallet', [280, 609, 488], 0.12, 0.147, 0.018);
            n(0.023, 'sine', [615, 1330, 729], 0.21, 0.067, 0.057);
          }
        } else if (name === 'tennis') {
          if (id === 'range') {
            n(0, 'noise', [440, 2200], stats[0], 0.113, 0.074);
            this._voice(t, 'barkleigh', 1.14, 0.46, 0.22);
          } else {
            n(0, 'mallet', [492, 162, 231], 0.167, 0.193);
            n(0, 'noise', [3080, 1330], 0.134, 0.157, 0.011);
            n(0.011, 'sine', [147, 86], 0.132, 0.163);
          }
        } else if (name === 'biscuit') {
          if (id === 'range') {
            // Crinkle the treat bag. Save the whistle for the actual toss.
            for (const fraction of [0, 0.19, 0.54, 0.68])
              n(stats[0] * fraction, 'noise', [2900, 8100, 3500], 0.053, 0.14, 0.013);
            n(stats[0] * 0.44, 'mallet', [692, 353], 0.083, 0.111);
          } else {
            n(0, 'mallet', [841, 450, 223], 0.125, 0.17);
            n(0, 'noise', [5910, 1120], 0.135, 0.131);
            n(0.021, 'sine', [589, 1340, 1510, 1110, 547], 0.331, 0.079, 0.077);
          }
        } else if (id === 'range') {
          n(0, 'noise', [330, 1900, 4900], stats[0], 0.098, stats[0] * 0.68);
          n(0, 'sine', [root, root * 2], stats[0], 0.082, stats[0] * 0.64);
        } else if (pattern === 'wave') {
          n(0, 'glass', [root * 2, root * 4, root * 2, root * 3, root], 0.36, 0.103, 0.013);
          n(0, 'noise', [2750, 905], 0.142, 0.087);
        } else if (pattern === 'bounce') {
          for (const d of [0, 0.133, 0.235])
            n(d, 'mallet', [root * 3, root, root * 1.5], 0.112, 0.149 - d * 0.42);
        } else {
          n(0, 'pulse', [root * 5, root * 1.5, root * 0.5], 0.204, 0.115, 0.007);
          n(0, 'noise', [4150, 612], 0.24, 0.126, 0.029);
        }
        break;
      }
      case 'hit':
      case 'heavy': {
        const heavy = id === 'heavy',
          rate = 0.94 + Math.random() * 0.12;
        n(0, 'noise', [3980, 657], heavy ? 0.19 : 0.108, heavy ? 0.24 : 0.19, 0.002);
        n(
          0,
          'bass',
          [rate * (heavy ? 182 : 234), 78, 49, 36],
          heavy ? 0.35 : 0.208,
          heavy ? 0.4 : 0.296,
        );
        n(0.012, 'sine', [506 * rate, 102], 0.078, 0.128);
        if (heavy) n(0.046, 'noise', [968, 226], 0.334, 0.28);
        break;
      }
      case 'block':
        n(0, 'noise', [6500, 1300], 0.137, 0.152);
        n(0, 'sine', [820, 785], 0.265, 0.109);
        n(0, 'sine', [1521, 1455], 0.189, 0.06);
        n(0.006, 'bass', [110, 60], 0.167, 0.2);
        break;
      case 'fetch': {
        // A rubbery catch on the guard side, then the defender's own
        // instrument answers across the stereo field in the return direction.
        const dir = move?.dir < 0 ? -1 : 1;
        const [wave, note] = instruments[pet] ?? ['keys', 57];
        const f = hz(note + 12);
        n(0, 'mallet', [541, 158, 212], 0.145, 0.17, 0.005, -0.4 * dir);
        n(0, 'noise', [3520, 772], 0.106, 0.128, 0.006, -0.4 * dir);
        n(0.025, 'sine', [277, 1069, 861], 0.153, 0.093, 0.047);
        n(0.066, wave, [f, f * 1.5, f * 2], 0.21, 0.087, 0.032, 0.46 * dir);
        break;
      }
      case 'clash': {
        // Both pitches meet at the end of the freeze (one quarter of
        // the effect). The bass lands as the two fighters recoil.
        const duration = move?.duration ?? 0.48;
        const recoil = duration * 0.25;
        n(0, 'noise', [6500, 1910], 0.109, 0.168);
        n(0, 'pulse', [248, 698], recoil, 0.11, recoil * 0.68, -0.46);
        n(0, 'neon', [1396, 698], recoil, 0.099, recoil * 0.68, 0.46);
        n(recoil, 'bass', [171, 65, 38], duration * 0.69, 0.29);
        n(recoil, 'noise', [2530, 417], duration * 0.53, 0.178, 0.017);
        n(duration * 0.52, 'glass', [1046, 1396], duration * 0.44, 0.057);
        break;
      }
      case 'quiet':
        // Leave the breath and the little click at the end of the call.
        this._voice(t, 'winstony', 1, 0.32);
        break;
      case 'loud':
        this._voice(t, 'honk', 1, 0.68);
        break;
      case 'nova':
        // An inward breath collapses on the second syllable of Hakai.
        n(0, 'noise', [3600, 834, 187], 0.26, 0.075, 0.181, -0.34);
        n(0.28, 'sine', [89, 54, 31], 0.53, 0.172, 0.025);
        n(0.36, 'noise', [237, 854, 4730], 0.51, 0.062, 0.106, 0.32);
        n(0.55, 'glass', [1174, 586, 146], 0.51, 0.046, 0.021);
        break;
      case 'beam': {
        // Build a stereo charge around the kitten. Cut it just before the
        // last breath, then bring the blast in behind the sustained vowel.
        const release = beam.stats[0];
        for (const pan of [-0.65, 0.65]) {
          n(0, 'sine', [61, 86, 157 + pan * 6], release - 0.07, 0.074, 1.27, pan);
          n(0.39, 'noise', [290, 1060, 5100], 1.03, 0.068, 0.94, pan);
          n(1.08, 'glass', [615, 852 + pan * 14, 1430], 0.34, 0.023, 0.23, pan);
          n(release + 0.065, 'noise', [4400, 1740, 368, 150], 0.83, 0.111, 0.044, pan);
        }
        n(release + 0.042, 'bass', [134, 67, 40], 0.55, 0.125, 0.022);
        for (let i = 0; i < beam.hits; i++)
          n(release + i * beam.gap, 'sine', [118, 58, 40], 0.19, 0.128, 0.012);
        break;
      }
      // Short windups finish before the impact sound. Enhanced attacks
      // repeat their accents at the same intervals as the physical hits.
      case 'flurry':
        for (const t of [0, 0.115]) {
          n(t, 'noise', [750, 4620, 910], 0.116, 0.148, 0.042, t ? 0.25 : -0.25);
          n(t, 'triangle', [410, 170], 0.09, 0.057);
        }
        break;
      case 'breaker':
        n(0, 'noise', [480, 4150], 0.24, 0.15, 0.13);
        n(0.018, 'bass', [63, 174, 329], 0.237, 0.155, 0.093);
        break;
      case 'evade':
        n(0, 'noise', [4400, 560, 2900], 0.24, 0.118, 0.03);
        chime([81, 88], 0.054, 0.028);
        break;
      case 'peek':
        n(0, 'noise', [680, 1480], 0.14, 0.086, 0.053);
        // The call-and-response version already has its own timed twitter.
        if (t >= this.answerEnd) {
          this._bird(t + 0.045);
          this._voice(t, 'honk', 1.016, 0.47);
        }
        break;
      case 'silent':
        break;
      case 'observe':
        n(0, 'noise', [447, 1770, 810], 0.28, 0.059, 0.064);
        n(0.045, 'sine', [588, 882], 0.215, 0.05, 0.063);
        break;
      case 'echo':
        this._voice(t, 'honk-echo', 1, 0.57);
        break;
      case 'skip':
      case 'spring':
      case 'blitz':
      case 'rebound': {
        const [count, gap] = { skip: [1, 0], spring: [2, 0.22], blitz: [3, 0.133], rebound: [5, 0.116] }[
          id
        ];
        for (let i = 0; i < count; i++) {
          const delay = i * gap,
            pan = i % 2 ? 0.18 : -0.18;
          n(delay, 'noise', [890, 3410, 610], 0.157, 0.097, 0.048, pan);
          if (i % 2 === 0 || count === 2)
            this._voice(t + delay, i && i < 4 ? 'emmy-yip' : 'emmy', i ? 1.03 : 0.98, 0.47);
        }
        if (count === 5) n(0, 'bass', [87, 142, 215], 0.67, 0.119, 0.36);
        break;
      }
      case 'prism':
        this._voice(t, 'emmy', 0.98, 0.55);
        for (const pan of [-0.48, 0.48]) {
          n(0.05, 'keys', [294, 588 + 26 * pan, 392, 1175 + 48 * pan], 0.48, 0.062, 0.082, pan);
          n(0.19, 'sine', [1175, 881 + 13 * pan, 1470], 0.38, 0.048, 0.051, -pan);
        }
        chime([74, 81, 86, 88], 0.071, 0.043, 0.085);
        break;
      case 'mirage':
        for (const [delay, pan] of [
          [0, -0.35],
          [0.135, 0.38],
          [0.27, -0.25],
        ]) {
          n(delay, 'noise', [500, 3900, 780], 0.19, 0.103, 0.04, pan);
          n(delay, 'keys', [588, 295 + pan * 44, 882], 0.21, 0.062, 0.033, pan);
          if (delay !== 0.135) this._voice(t + delay, delay ? 'emmy-yip' : 'emmy', 1, delay ? 0.37 : 0.51);
        }
        break;
      case 'lightning': {
        // In half-speed demos, stretch the elemental charge to match the
        // animation. Keep the burst itself crisp at its original pitch.
        const hit = moves[variant].lowSpecial.stats[0] * windupScale;
        this._voice(t, pet, 1.02, 0.48, hit);
        n(0, 'pulse', [170, 380, 1470], hit, 0.062, hit * 0.77);
        n(hit, 'noise', [8830, 1140, 252], 0.28, 0.247, 0.003);
        n(hit, 'bass', [174, 89, 42], 0.376, 0.164);
        for (const [i, delay] of [0.008, 0.032, 0.107, 0.123, 0.226].entries()) {
          const pan = i % 2 ? 0.38 : -0.38;
          n(hit + delay, 'noise', [8340, 1060], 0.063, 0.18 - i * 0.022, 0.002, pan);
          n(hit + delay, 'pulse', [1730 + i * 105, 91], 0.056, 0.061 - i * 0.008, 0.002, pan);
        }
        break;
      }
      case 'tilt':
        this._perform(t + 0.04, owner, 'bender-huh', 1.03, 0.52);
        break;
      case 'rewind':
        n(0, 'purr', [466, 315, 175], 0.151, 0.127, 0.098, -0.29);
        n(0.046, 'noise', [251, 4500, 860], 0.33, 0.139, 0.164);
        this._perform(t + 0.12, owner, 'bender-huh', 0.95, 0.53);
        break;
      case 'stun':
      case 'question': {
        // Bender's normal calls are feline. Leave the low, puzzled "huh?"
        // exposed here. Big Question answers on the second head tilt.
        const line = this._perform(t, owner, 'bender-huh', 1, 0.63);
        if (line && id === 'question') {
          const start = t + 0.394;
          const rate = 1.09;
          this._voice(start, line.name, rate, 0.49);
          const end = start + (line.end - t) / rate;
          line.answer = { name: line.name, start, end, rate };
          line.next = end + 0.28;
        }
        n(id === 'question' ? 0.29 : 0.148, 'bass', [139, 73, 40], 0.271, 0.093);
        break;
      }
      case 'curl':
        // The bark trails off into a soft breath. Leave it audible as the
        // tail sweeps by, with the rush of air sitting behind the bark.
        this._voice(t, 'kabosu', 1.035, 0.5);
        n(0.041, 'noise', [485, 2940, 481], 0.229, 0.085, 0.086);
        break;
      case 'wow':
        this._voice(t, 'kabosu-bark', 1.024, 0.56);
        n(0.015, 'noise', [430, 6100], 0.194, 0.094, 0.106);
        break;
      case 'orbit': {
        // Two spins, two barks. The first tail would otherwise overlap
        // the second onset. Slow training stretches just the gap.
        const gap = moves[variant].ultimate.gap * windupScale;
        this._voice(t, 'kabosu', 1.04, 0.48, gap);
        this._voice(t + gap, 'kabosu-bark', 1.012, 0.56);
        chime([74, 81, 86], 0.099, 0.036, 0.11);
        break;
      }
      case 'glare':
        this._voice(t, 'grumpy', 0.97, 0.45, 0.454);
        n(0.084, 'keys', [590, 489], 0.135, 0.028);
        break;
      case 'vacuum':
        // Side Glare uses the opening grumble. Vacuum Ride gets the
        // rising trill and its natural tail from the same recording.
        this._voice(t, 'grumpy', 1, 0.46, 0, undefined, 0.263);
        n(0, 'noise', [490, 1450, 620], 0.463, 0.089, 0.142);
        n(0, 'reed', [98, 174, 151, 178, 98], 0.392, 0.052, 0.081);
        break;
      case 'refuse':
        this._call(t, 4);
        n(0.08, 'noise', [455, 5380, 385], 0.387, 0.16, 0.186);
        n(0.25, 'bass', [207, 92, 44], 0.354, 0.202);
        break;
      case 'snap':
        // Oatmeal chirps twice with a quiet gap from .12 to .26 s. Let
        // the first chirp finish before the pop, and save the next for Bubble.
        this._voice(t, 'oatmeal', 1, 0.5, 0.16);
        n(0.098, 'noise', [4150, 732], 0.068, 0.095);
        n(0.11, 'sine', [369, 1306, 1867], 0.082, 0.091);
        break;
      case 'bubble':
      case 'pop':
      case 'chorus':
        // The release events below follow actual projectile spawns, including
        // hit-stop and interrupted volleys. Start with a soft intake of air.
        if (id === 'bubble') this._voice(t, 'oatmeal', 0.98, 0.46, 0, undefined, 0.24);
        else this._voice(t, 'oatmeal', id === 'chorus' ? 1.035 : 1, 0.46);
        n(0, 'noise', [357, 1860], 0.16, 0.062, 0.086);
        if (id === 'chorus') chime([62, 69, 74], 0.05, 0.031);
        break;
      case 'release':
        n(0, 'sine', [variant, variant * 2.63, variant * 3.27], 0.096, 0.177);
        n(0.008, 'noise', [2600, 1040], 0.066, 0.066);
        break;
      case 'chomp':
        this._voice(t, 'moo', 1.025, 0.46, 0.306);
        n(0.096, 'noise', [2900, 511], 0.089, 0.088);
        break;
      case 'skid':
        // One continuous grunt turning into a snort. Let the two scrapes
        // mark the pivot so the grunt doesn't restart halfway through.
        this._voice(t, 'moo', 0.975, 0.51);
        n(0, 'noise', [640, 2470, 420], 0.21, 0.08, 0.088, -0.21);
        n(moves[variant].tech.gap * windupScale, 'noise', [420, 1900, 580], 0.23, 0.098, 0.08, 0.21);
        break;
      case 'quake':
        this._call(t, 6);
        n(0.345, 'noise', [700, 4660, 1440], 0.48, 0.172, 0.045);
        n(0.366, 'bass', [138, 72, 44], 0.36, 0.151);
        for (let i = 0; i < 5; i++) n(0.38 + i * 0.044, 'sine', [314 + i * 87, 1240], 0.079, 0.054);
        break;
      case 'freeze': {
        const hit = moves[variant].lowSpecial.stats[0] * windupScale;
        this._voice(t, pet, 1.18, 0.31, hit);
        n(0, 'noise', [620, 6380], hit, 0.13, hit * 0.72);
        n(hit, 'mallet', [1046, 460, 191], 0.157, 0.145);
        // Start with a single crack, then spread the crystal fragments
        // across the stereo field in a descending, slightly detuned chord.
        n(hit, 'noise', [8200, 1890], 0.168, 0.196);
        for (const [i, note] of [100, 105, 93, 101, 96, 89, 86].entries()) {
          const f = hz(note);
          const pan = (i % 2 ? -1 : 1) * (0.12 + 0.057 * i);
          n(hit + 0.013 * i ** 1.6, 'glass', [f, f * 0.98], 0.33, 0.067 - 0.006 * i, 0.004, pan);
        }
        break;
      }
      case 'flap':
        // Pesto takes a breath for the first .12 s. Let the rounded call
        // ring to its natural end even on a quick flipper flick.
        this._voice(t, 'pesto', 1.035, 0.45);
        n(0, 'noise', [725, 3190, 540], 0.175, 0.094, 0.04);
        break;
      case 'slide':
        this._voice(t + 0.02, 'pesto', 0.965, 0.46);
        n(0, 'noise', [1620, 6580, 2230], 0.475, 0.103, 0.118);
        n(0.033, 'sine', [1046, 1462, 866, 1323], 0.319, 0.025, 0.109);
        chime([89, 86, 81], 0.052, 0.023);
        break;
      case 'slam':
      case 'avalanche': {
        const snow = id === 'avalanche';
        this._call(t, 7);
        if (snow) {
          n(0.047, 'noise', [770, 5920, 960], 0.236, 0.132, 0.096);
          chime([86, 93, 89, 98], 0.063, 0.043, 0.11);
        }
        const landing = snow ? 0.49 : 0.39;
        n(landing, 'noise', [2437, 471], 0.32, 0.139, 0.028);
        n(landing, 'bass', [161, 63, 44], 0.341, 0.171, 0.014);
        break;
      }
      case 'bonk':
        // A little collar bell over a short, high chirrup.
        this._perform(t, owner, 'mew', 1, 0.47);
        chime([93], 0, 0.037, 0.104);
        break;
      case 'tank':
        this._voice(t, 'purr', 1.13, 0.87, 0.53);
        n(0.01, 'noise', [290, 1780, 320], 0.354, 0.116, 0.153);
        n(0.044, 'bass', [82, 113, 54], 0.348, 0.118, 0.147);
        break;
      case 'ram':
        this._voice(t, 'purr', 1.06, 0.68, 0.39);
        n(0, 'noise', [610, 1930, 430], 0.29, 0.17, 0.098);
        n(0.095, 'bass', [156, 87, 41], 0.308, 0.175, 0.04);
        n(0.115, 'sine', [748, 597], 0.116, 0.06);
        break;
      case 'fort':
        this._voice(t, 'purr', 0.97, 0.77, 0.69);
        for (const delay of [0, 0.104]) {
          n(delay, 'bass', [127, 78, 58], 0.183, 0.107);
          n(delay, 'keys', delay ? 587 : 440, 0.279, 0.068, 0.008);
        }
        break;
      case 'roar':
        // Lionheart keeps Micky's little meow, with a rumbling purr underneath.
        this._perform(t, owner, 'micky', 1, 0.57);
        this._voice(t + 0.16, 'purr', 0.93, 0.73, 0.79);
        n(0.221, 'noise', [510, 5210, 840], 0.468, 0.119, 0.081);
        n(0.26, 'bass', [179, 81, 43], 0.481, 0.146, 0.04);
        chime([74, 81, 86, 89, 93], 0.074, 0.045, 0.288);
        break;
      case 'offer':
        this._voice(t, 'enzo-hop', 1.14, 0.38, 0.205);
        n(0.089, 'noise', [3600, 1040], 0.079, 0.098, 0.026);
        n(0.116, 'triangle', [431, 168], 0.092, 0.072);
        break;
      case 'plead':
        this._voice(t, 'enzo-plead', 1, 0.43);
        chime([86, 93], 0.084, 0.029, 0.32);
        break;
      case 'woof':
        // Leave the attack of the woof clear before the low shockwave.
        this._voice(t, 'enzo', 1, 0.62);
        n(0.135, 'noise', [688, 2770, 812], 0.32, 0.089, 0.061);
        n(0.175, 'bass', [139, 72, 49, 35], 0.375, 0.161, 0.022);
        break;
      case 'zoomies':
        this._voice(t, 'enzo', 1.1, 0.49);
        this._voice(t + 0.4, 'enzo-hop', 1, 0.52);
        for (const delay of [0, 0.2, 0.4]) {
          n(delay, 'noise', [560, 3190, 830], 0.179, 0.094, 0.065, delay === 0.2 ? 0.22 : -0.22);
          n(delay + 0.16, 'sine', [162, 67], 0.141, 0.127);
        }
        break;
      case 'yap': {
        // Each bark has its own pitch and tongue click. Shorten only
        // the gap between the two calls to follow the hit spacing.
        const { stats, gap } = moves[variant].skill;
        for (let i = 0; i < 2; i++) {
          const hit = stats[0] + i * gap;
          this._voice(t + hit - 0.081, 'barkleigh', i ? 1.03 : 1.04, 0.52, i ? 0 : 0.17, undefined, i ? 0.295 : 0);
          n(hit, 'noise', [2900, 831], 0.119, 0.094, 0.016, i ? 0.24 : -0.24);
        }
        break;
      }
      case 'chew':
        this._voice(t, 'barkleigh', 0.93, 0.44, 0.258);
        n(0.18, 'noise', [710, 4310], 0.099, 0.094, 0.031);
        break;
      case 'squirrel':
        this._call(t, variant);
        n(0.04, 'noise', [490, 2610], 0.188, 0.092, 0.065);
        break;
      case 'stampede': {
        this._voice(t, 'barkleigh', 1.035, 0.58);
        const { stats, hits, gap } = moves[variant].ultimate;
        for (let i = 0; i < hits; i++) {
          const hit = stats[0] + i * gap;
          const pan = -0.42 + 0.28 * i;
          n(hit, 'bass', [204, 83, 64], 0.19, 0.112, 0.009, pan);
          n(hit, 'noise', [2430, 540], 0.161, 0.105, 0.016, pan);
          n(hit + 0.042, 'mallet', [704 - 63 * i, 295], 0.095, 0.081, 0.007, pan);
        }
        n(0.664, 'sine', [913, 1480, 910], 0.246, 0.067, 0.042, 0.56);
        break;
      }
      case 'fire': {
        const hit = moves[variant].lowSpecial.stats[0] * windupScale;
        this._voice(t, pet, 1.09, 0.39, hit);
        // One scratch ignites the low roar. Little ember pops continue
        // behind it, keeping the burst distinct from an ordinary impact.
        n(0, 'noise', [320, 2100, 5300], hit, 0.153, hit * 0.64);
        n(hit, 'bass', [153, 62, 42], 0.325, 0.153);
        n(hit, 'noise', [470, 1880, 630, 192], 0.57, 0.255, 0.063);
        for (const [i, delay] of [0.025, 0.097, 0.139, 0.237, 0.356].entries())
          n(hit + delay, 'noise', [5500, 573], 0.108, 0.164 - i * 0.017, 0.003, i * 0.17 - 0.34);
        break;
      }
      case 'scrabble': {
        const { stats, gap } = moves[variant].skill;
        for (const [i, d] of [stats[0], stats[0] + gap].entries()) {
          const pan = i ? 0.27 : -0.27;
          n(d - 0.086, 'noise', [631, 4223, 1021], 0.179, 0.18, 0.07, pan);
          n(d, 'mallet', [370, 129], 0.117, 0.133, 0.008, pan);
        }
        break;
      }
      case 'roll':
        for (let i = 0; i < 4; i++) {
          n(0.115 * i, 'noise', [421, 2240, 385], 0.181, 0.135, 0.074, i * 0.19 - 0.3);
          n(0.16 + 0.115 * i, 'bass', [131 + 8 * i, 51], 0.14, 0.138);
        }
        break;
      case 'houdini':
        this._call(t, variant);
        n(0, 'noise', [2251, 515], 0.126, 0.115, 0.052, -0.34);
        n(0.11, 'noise', [331, 3520], 0.219, 0.154, 0.113, 0.31);
        n(0.24, 'bass', [215, 71, 47], 0.277, 0.168);
        chime([77, 84, 89], 0.058, 0.048, 0.27);
        break;
      case 'knuckle':
        this._perform(t, owner, 'harambe-huff', 1.05, 0.44);
        n(0, 'noise', [450, 1850, 530], 0.212, 0.151, 0.096);
        n(0.15, 'mallet', [213, 94], 0.181, 0.175);
        break;
      case 'shoulder':
        this._perform(t + 0.045, owner, 'harambe-huff', 0.93, 0.49);
        n(0, 'noise', [315, 1980, 381], 0.311, 0.193, 0.133);
        n(0.19, 'bass', [161, 62, 42], 0.312, 0.194);
        n(0.23, 'noise', [1526, 212], 0.239, 0.158);
        break;
      case 'drum':
        this._perform(t, owner, 'harambe', 1, 0.64);
        // Alternate cupped palms, with a deeper resonance on the last beat.
        for (let i = 0; i < 4; i++) {
          const d = 0.2 + 0.14 * i;
          const pan = i % 2 ? 0.31 : -0.31;
          n(d, 'noise', [2150, 387], 0.112, 0.155, 0.006, pan);
          n(d, 'mallet', [i % 2 ? 305 : 280, 215], 0.13, 0.077, 0.008, pan);
          n(d, 'sine', [171, i === 3 ? 63 : 117], i === 3 ? 0.32 : 0.146, 0.17);
        }
        break;
      case 'tremor': {
        const start = moves[variant].ultimate.stats[0];
        this._perform(t, owner, 'harambe-roar', 1, 0.67);
        n(0, 'noise', [412, 3110, 704], start, 0.092, start * 0.79);
        // Keep the thud low and short so the two trailing hoots carry.
        n(start, 'bass', [164, 78, 46, 37], 0.46, 0.19);
        n(start, 'noise', [2490, 578, 181], 0.21, 0.125);
        for (const pan of [-0.6, 0.6]) n(start + 0.098, 'noise', [870, 253], 0.31, 0.079, 0.089, pan);
        break;
      }
      case 'perch':
        this._perform(t, owner, 'punch-chirp', 1, 0.48);
        n(0.12, 'sine', [231, 91], 0.134, 0.106);
        break;
      case 'blanket':
        this._perform(t, owner, 'punch-chirp', 0.93, 0.45);
        n(0, 'noise', [530, 3580, 1140], 0.22, 0.145, 0.113, -0.31);
        n(0.144, 'noise', [2390, 910, 280], 0.336, 0.195, 0.093, 0.31);
        n(0.17, 'sine', [282, 96], 0.14, 0.108);
        break;
      case 'plush':
        this._perform(t, owner, 'punch', 1, 0.54);
        n(0.113, 'noise', [2200, 610], 0.218, 0.117, 0.088);
        n(0.23, 'sine', [143, 69, 119], 0.24, 0.135);
        break;
      case 'parade': {
        const { stats, gap } = moves[variant].ultimate;
        // The four chatter accents are spaced 145 ms apart like the hits.
        this._perform(t, owner, 'punch-chatter', 1, 0.58);
        for (const [i, note] of [74, 77, 81, 86].entries()) {
          const d = stats[0] + i * gap;
          n(d, 'mallet', hz(note), 0.21, 0.055, 0.009, i % 2 ? 0.27 : -0.27);
          n(d, 'sine', [184, 81], 0.133, 0.12);
          n(d + gap / 2, 'noise', [6790, 3830], 0.071, 0.091);
        }
        break;
      }
      case 'tug':
      case 'dexter': {
        // The plush squeaks on compression. Dexter answers in a lower register.
        const { stats, hits = 1, gap = 0 } = id === 'tug' ? moves[variant].skill : moves[variant].tech;
        for (let i = 0; i < hits; i++) {
          const at = stats[0] + i * gap;
          const pan = hits === 1 ? 0 : i % 2 ? 0.41 : -0.41;
          const f = i % 2 ? 991 : 1380;
          n(i * gap, 'noise', [390, 2230, 600], stats[0], 0.12, stats[0] * 0.57, pan);
          n(at, 'sine', [191, 72, 48], 0.15, id === 'tug' ? 0.11 : 0.18, 0.008, pan);
          n(at, 'pulse', [f * 0.46, f, f * 1.08, f * 0.77, f * 0.39], 0.148, 0.092, 0.034, pan);
          n(at, 'noise', [2200, 5600, 1300], 0.124, 0.086, 0.026, pan);
        }
        break;
      }
      case 'cling':
        // Both beats of the “pick me up” whine, with two soft paw pats underneath.
        this._call(t, variant);
        n(0.175, 'sine', [262, 113, 82], 0.113, 0.063, 0.009, -0.26);
        n(0.254, 'sine', [307, 126, 84], 0.113, 0.059, 0.009, 0.26);
        break;
      case 'lasers': {
        // Two rising tones converge, then the eyes fire in stereo on each hit.
        const { stats, hits, gap } = moves[variant].ultimate;
        this._stopLasers(owner);
        bus = this.ctx.createGain();
        bus.connect(this.master);
        this.lasers.set(owner, bus);
        for (const pan of [-0.52, 0.52])
          n(0, 'glass', [208 + pan * 76, 624 + pan * 82, 1248], stats[0], 0.064, stats[0] * 0.8, pan);
        for (let i = 0; i < hits; i++) {
          const at = stats[0] + i * gap;
          const last = i === hits - 1;
          const f = 1330 + i * 130;
          n(at, 'pulse', [f, 391, 99], last ? 0.251 : gap, 0.087, 0.003, -0.46);
          n(at, 'pulse', [f * 1.5, 621, 147], last ? 0.251 : gap, 0.081, 0.003, 0.46);
          n(at, 'bass', [201, 75, 42], last ? 0.32 : gap, last ? 0.19 : 0.112);
        }
        break;
      }
      case 'groove':
      case 'shuffle':
      case 'dance':
      case 'disco': {
        // Keep the percussion in tempo with the current arena.
        const beat = 15 / this.track.bpm;
        const big = id === 'disco' || id === 'dance';
        if (big) this._voice(t, 'kitty-' + id, 1, 0.52);
        // Use the opening mew on the tap and the trailing "ow" on the slide.
        else if (id === 'groove') this._voice(t, 'kitty', 1.02, 0.419, 0.365);
        else this._voice(t, 'kitty', 0.98, 0.43, 0, undefined, 0.149);
        // Voice timing follows the mouth animation even on the fastest track.
        if (id === 'disco') this._voice(t + 0.448, 'kitty', 0.97, 0.29, 0.39);
        const steps = {
          groove: [0, 2],
          shuffle: [0, 1, 3],
          dance: [0, 3, 5, 6],
          disco: [0, 2, 3, 5, 7],
        };
        for (const i of steps[id]) {
          const at = i * beat;
          n(at, 'bass', hz([38, 50, 45, 53, 38, 45, 36, 50][i]), 0.154, 0.112, 0.006);
          n(at + beat / 2, 'noise', [8400, 3850], 0.071, 0.073, 0.005, i % 2 ? 0.3 : -0.3);
          if (i % 2) n(at, 'keys', hz(i === 3 ? 69 : 72), 0.134, 0.056, 0.007, -0.2);
        }
        if (id === 'disco') chime([81, 86, 89, 88], beat / 2, 0.042, beat * 5);
        break;
      }
      case 'leap':
      case 'counter':
      case 'rush':
      case 'meow':
      case 'special':
        if (variant === 8) {
          this._perform(t, owner, 'micky', 1, 0.57);
          n(0.17, 'noise', [720, 3550, 1800], 0.42, 0.077, 0.076);
          n(0.2, 'sine', [147, 74, 55], 0.37, 0.162);
          chime([81, 86, 89], 0.093, 0.042, 0.25);
          break;
        }
        n(0, 'noise', [434, 5800, 990], 0.42, 0.126, 0.13);
        n(0.1, 'bass', [247, 65, 38], 0.35, 0.137);
        this._call(t + 0.031, variant);
        chime([69, 74, 77, 81, 86], 0.045, 0.046, 0.076);
        break;
      case 'combo':
        chime([74, 77, 81], 0.057, 0.072);
        break;
      case 'roundWin':
        n(0, 'bass', [138, 72, 42], 0.35, 0.19);
        chime([69, 76, 81], 0.083, 0.094);
        break;
      case 'finish':
        n(0, 'bass', [186, 86, 43, 29], 0.89, 0.325);
        n(0, 'noise', [4200, 360], 0.685, 0.174);
        chime([62, 69, 74, 77, 81, 86], 0.105, 0.1, 0.193);
        break;
      case 'highfive':
        // Two short reflections around the pad impact, then a bell overtone.
        n(0, 'noise', [2200, 840], .044, .35);
        n(.012, 'noise', [3400, 1150], .063, .21);
        n(.003, 'sine', [370, 124], .071, .21);
        chime([84, 91], .053, .063);
        break;
      case 'scamper':
        // Stagger the two sets of footfalls rather than playing one loop.
        for (let i = 0; i < 6; i++) {
          const delay = i * .131 + (i % 2) * .027;
          n(delay, 'noise', [930, 433], .068, .082);
          n(delay, 'sine', [i % 2 ? 185 : 145, 68], .069, .083);
        }
        break;
      case 'heart':
        n(0, 'sine', [569, 1234], 0.092, 0.092);
        chime(Math.random() < 0.5 ? [81, 89] : [77, 84], 0.07, 0.054);
        break;
      case 'purr':
        this._voice(t, 'purr', 1, 0.91);
        break;
      case 'snore':
        n(0, 'noise', [230, 820, 330], 0.776, 0.139, 0.312);
        n(0, 'purr', [72, 102, 83], 0.72, 0.142, 0.29);
        n(0.75, 'sine', [589, 697, 482, 363], 0.61, 0.075, 0.087);
        n(0.747, 'noise', [920, 451], 0.61, 0.065, 0.095);
        break;
      case 'victory':
        n(0, 'noise', [5300, 1780], 0.64, 0.125);
        n(0, 'bass', [174, 87], 0.68, 0.24);
        chime([65, 69, 72, 77, 81, 84, 89], 0.081, 0.096);
        this._call(t + 0.59, variant);
        break;
    }
  }
}
