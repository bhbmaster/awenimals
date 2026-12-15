// All music and effects are synthesized locally. Call unlock() on a user gesture.
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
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
  fight: [0, 0, 1, 3, 0, 4, 1, 5],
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

// Original synthesized voice for Micky. Form the vowels with changing harmonics
// and soft breath noise. The purr uses irregular pulses over two slow breaths.
function mickyVoice(ctx, purring) {
  const rate = 24000,
    duration = purring ? 4 : 0.64;
  const buffer = ctx.createBuffer(1, duration * rate, rate);
  const samples = buffer.getChannelData(0);
  const tau = Math.PI * 2,
    sin = Math.sin;
  let phase = 0,
    air = 0,
    chest = 0,
    pulse = 1,
    grain = 1;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    air += 0.16 * (Math.random() * 2 - 1 - air);
    if (purring) {
      const breath = sin(tau * (0.47 * t + 0.023 * sin(4.7 * t)));
      const speed = (24.9 + 1.8 * breath + 0.84 * sin(9 * t) + 0.39 * sin(18.7 * t)) * grain;
      phase += speed / rate;
      if (phase >= 1) {
        phase--;
        pulse = 0.68 + Math.random() * 0.6;
        grain = 0.927 + Math.random() * 0.144;
      }
      const shape = sin(Math.PI * phase) * Math.exp(-3.7 * phase) * 3.6;
      const ripple = sin(tau * phase * 3.8) + 0.44 * sin(tau * phase * 7.6 + 0.6 * breath);
      chest += 0.044 * (air - chest);
      const rumble = 0.162 * ripple + 0.111 * sin(tau * phase * 2) + 0.59 * chest;
      const volume = (0.13 + 0.84 * Math.abs(breath)) * Math.min(1, t * 8, (4 - t) * 3);
      samples[i] = volume * (pulse * shape * (rumble + 0.105 * air) + 0.23 * chest);
    } else {
      const rise = Math.min(1, t / 0.19),
        fall = Math.max(0, (t - 0.24) / 0.4);
      const pitch = 382 + 371 * sin((rise * Math.PI) / 2) ** 2 - 426 * fall ** 1.44 + 8 * sin(52 * t);
      phase += (tau * (pitch + 46 * air)) / rate;
      const vowel = Math.max(0, sin((Math.PI * (t - 0.07)) / 0.48));
      const tone =
        sin(phase) +
        (0.15 + 0.57 * vowel) * sin(phase * 2) +
        0.51 * vowel * sin(phase * 3) +
        0.14 * (1 - fall) * sin(4 * phase) +
        0.13 * air;
      const volume = Math.min(t * 11, 1, (duration - t) * 4.6);
      samples[i] = 0.102 * tone * volume * (0.56 + 0.44 * vowel);
    }
  }
  return buffer;
}

export class Soundtrack {
  constructor() {
    this.mode = 'select';
    this.muted = false;
    this.last = {};
  }

  unlock() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return;
    if (!this.ctx) {
      try {
        this.ctx = new Audio();
      } catch {
        return;
      }
      const c = this.ctx;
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
      const wave = (partials) =>
        c.createPeriodicWave(new Float32Array(partials.length + 1), Float32Array.from([0, ...partials]));
      this.waves = {
        bass: wave([1, 0.44, 0.23, 0.14, 0.05]),
        keys: wave([1, 0.24, 0.04, 0.15, 0.025, 0.01, 0.018]),
        honk: wave([1, 0.73, 0.46, 0.59, 0.17, 0.055, 0.028]),
        reed: wave([0.48, 0.58, 0.9, 0.28, 0.47, 0.16, 0.13, 0.11, 0.12, 0.08]),
        purr: wave([0.86, 0.48, 0.12, 0.44, 0.56, 0.08, 0.11, 0.06, 0.26, 0.13]),
      };
      this._score();
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  setMuted(on) {
    if (this.muted === !!on) return;
    this.muted = !!on;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(on ? 0 : 0.84, this.ctx.currentTime, 0.012);
    this._score();
  }

  setMode(mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    if (this.ctx) this._score();
  }

  // Use the audio clock for note timing. Replace the entire backing track bus
  // on a scene change so already scheduled notes can fade out together.
  _score() {
    clearInterval(this.timer);
    const c = this.ctx;
    if (this.music) {
      this.music.gain.setTargetAtTime(0, c.currentTime, 0.045);
      this.music = null;
    }
    if (this.muted || !progressions[this.mode]) return;
    this.music = c.createGain();
    this.music.gain.value = this.mode === 'fight' ? 0.25 : 0.29;
    this.music.connect(this.master);
    const step = 15 / { select: 100, fight: 134, win: 108 }[this.mode];
    let tick = 0,
      at = c.currentTime + (this.mode === 'win' ? 0.92 : 0.03);
    const schedule = () => {
      if (globalThis.document?.hidden) return;
      const now = c.currentTime;
      if (at < now) at = now + 0.01;
      while (at < now + 0.16) {
        this._beat(tick, at + (tick % 2 ? step * 0.055 : 0), step);
        tick++;
        at += step;
      }
    };
    schedule();
    this.timer = setInterval(schedule, 48);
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
    } else src.type = wave;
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
      const panner = c.createStereoPanner();
      panner.pan.value = pan;
      amp.connect(panner).connect(bus);
    } else amp.connect(bus);
    if (noise) src.start(at, Math.random());
    else src.start(at);
    src.stop(end + 0.002);
  }

  _beat(tick, t, s) {
    const mode = this.mode,
      fight = mode === 'fight';
    const bar = (tick >> 4) % progressions[mode].length,
      beat = tick % 16;
    const chord = chords[progressions[mode][bar]];
    const n = (...args) => this._note(this.music, t, ...args);
    if (beat === 0) {
      for (let i = 1; i < 5; i++)
        n('keys', hz(chord[i]) * (i % 2 ? 0.998 : 1.002), s * 20, 0.052, s * 2, i % 2 ? 0.47 : -0.47);
      if (bar % 4 === 0) n('noise', [8500, 3200], 0.9, 0.05, 0.03, -0.35);
    }
    if ((fight ? [0, 3, 6, 8, 10, 14] : [0, 6, 10]).includes(beat)) {
      const root = chord[0] + (beat === 6 || beat === 14 ? 12 : 0);
      n('bass', hz(root), s * (fight ? 2.8 : 5.5), 0.19, 0.015);
    }
    if ((fight ? [0, 6, 8, 11] : [0, 8]).includes(beat)) {
      n('sine', [151, 57, 48, 39, 32], 0.27, 0.41, 0.002);
      n('noise', [2700, 680], 0.052, 0.1);
    }
    if (beat === 4 || beat === 12 || (fight && bar % 4 === 3 && beat === 15)) {
      n('noise', [2900, 1250], 0.2, 0.17);
      n('triangle', [212, 138], 0.14, 0.1);
    }
    if (beat % 4 === 2 || (fight && beat % 2 === 0) || beat === 15)
      n('noise', [9300, 6400], beat === 14 ? 0.14 : 0.062, beat % 4 === 2 ? 0.081 : 0.042, 0.002, 0.34);
    if (fight) {
      if (beat % 2 === 0) {
        const index = [1, 2, 3, 4, 3, 2, 4, 2][beat / 2];
        n(
          'keys',
          hz(chord[index] + (bar % 4 === 3 ? 12 : 0)),
          s * 2.7,
          0.07,
          0.008,
          beat % 4 ? 0.3 : -0.3,
        );
      }
    } else {
      const i = [0, 3, 7, 10].indexOf(beat);
      if (i < 0 || (bar % 2 && i === 1)) return;
      const note = mode === 'win' ? chord[[2, 1, 3, 4][i]] + 12 : tune[bar][i];
      n('keys', hz(note), s * 6.2, 0.087, 0.011, -0.19);
      this._note(this.music, t + 3 * s, 'sine', hz(note), s * 5, 0.036, 0.008, 0.42);
    }
  }

  // Short character calls, in roster order. Pitch and formants distinguish
  // Winstony's honk, Emmy's yip, Bender's question, and the other voices.
  _call(t, variant) {
    const n = (delay, ...args) => this._note(this.master, t + delay, ...args);
    switch (variant) {
      case 0:
        n(0, 'reed', [268, 404, 372, 290], 0.24, 0.14, 0.026);
        n(0.055, 'reed', [398, 378, 302], 0.2, 0.057, 0.012);
        break;
      case 1:
        n(0, 'reed', [460, 730, 356], 0.117, 0.119);
        n(0.128, 'reed', [585, 813, 341], 0.14, 0.104);
        break;
      case 2:
        n(0, 'noise', [880, 2100], 0.1, 0.09);
        n(0.025, 'purr', [214, 185, 272, 395, 462], 0.26, 0.176, 0.092);
        break;
      case 3:
        n(0, 'noise', [1520, 540], 0.19, 0.125);
        n(0.01, 'purr', [277, 370, 188, 94], 0.25, 0.17, 0.016);
        break;
      case 4:
        n(0, 'purr', [162, 147, 115, 91], 0.39, 0.165, 0.065);
        n(0.02, 'noise', [500, 310], 0.3, 0.125, 0.03);
        break;
      case 5:
        n(0, 'sine', [455, 1260, 1880], 0.086, 0.24);
        n(0.128, 'sine', [320, 884, 1400], 0.102, 0.214);
        break;
      case 6:
        n(0, 'noise', [1000, 383], 0.22, 0.19, 0.06);
        n(0, 'purr', [108, 165, 88], 0.28, 0.22, 0.05);
        n(0.15, 'purr', [119, 93, 61], 0.17, 0.125);
        break;
      case 7:
        n(0, 'reed', [430, 686, 570], 0.19, 0.115, 0.05);
        n(0.17, 'reed', [404, 515, 390], 0.22, 0.112, 0.06);
        break;
      case 8: {
        const voice = this.ctx.createBufferSource();
        voice.buffer = this.meowBuffer ??= mickyVoice(this.ctx, false);
        voice.connect(this.master);
        voice.start(t);
        break;
      }
      default:
        n(0, 'keys', [352, 586, 514, 325], 0.29, 0.14, 0.039);
    }
  }

  play(id, variant = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + 0.003;
    if (t - this.last[id] < (id === 'hover' ? 0.044 : 0.023)) return;
    this.last[id] = t;
    const n = (delay, ...args) => this._note(this.master, t + delay, ...args);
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
      case 'select':
        n(0, 'sine', [254, 105, 61], 0.17, 0.21);
        chime([74, 81], 0.056, 0.08);
        this._call(t + 0.074, variant);
        break;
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
      case 'quiet':
        n(0, 'noise', [610, 1810, 790], 0.176, 0.042, 0.043);
        n(0.012, 'honk', [276, 342, 405, 399, 351], 0.22, 0.103, 0.048);
        n(0.027, 'sine', [301, 382, 404, 354], 0.196, 0.038, 0.029);
        break;
      case 'loud':
        n(0, 'noise', [704, 2650, 966], 0.192, 0.088, 0.035);
        n(0.003, 'honk', [257, 402, 437, 416, 406, 352, 242], 0.422, 0.243, 0.043);
        n(0.042, 'reed', [356, 438, 423, 410, 333, 234], 0.374, 0.105, 0.033);
        n(0.019, 'bass', [154, 211, 207, 162], 0.281, 0.117, 0.028);
        break;
      case 'nova':
        // Converging tones focus the charge before the bass drops.
        n(0, 'keys', [147, 294, 587, 880], 0.237, 0.132, 0.157, -0.51);
        n(0.019, 'sine', [1760, 1175, 880], 0.193, 0.088, 0.134, 0.51);
        n(0, 'noise', [401, 4400, 7300], 0.234, 0.11, 0.164);
        n(0.18, 'bass', [295, 104, 73, 57, 43, 35], 0.526, 0.39);
        n(0.18, 'honk', [1624, 653, 311, 129], 0.174, 0.112);
        n(0.187, 'noise', [4750, 919, 377], 0.405, 0.166);
        chime([86, 81, 77, 74, 81], 0.067, 0.054, 0.219);
        break;
      case 'special':
        if (variant === 8) {
          this._call(t, variant);
          n(0.17, 'noise', [720, 3550, 1800], 0.42, 0.077, 0.076);
          n(0.2, 'sine', [147, 74, 55], 0.37, 0.162);
          chime([81, 86, 89], 0.093, 0.042, 0.25);
          break;
        }
        n(0, 'noise', [434, 5800, 990], 0.42, 0.205, 0.13);
        n(0.1, 'bass', [247, 65, 38], 0.35, 0.264);
        this._call(t + 0.031, variant);
        chime([69, 74, 77, 81, 86], 0.045, 0.072, 0.076);
        break;
      case 'combo':
        chime([74, 77, 81], 0.057, 0.072);
        break;
      case 'finish':
        n(0, 'bass', [186, 86, 43, 29], 0.89, 0.325);
        n(0, 'noise', [4200, 360], 0.685, 0.174);
        chime([62, 69, 74, 77, 81, 86], 0.105, 0.1, 0.193);
        break;
      case 'heart':
        n(0, 'sine', [569, 1234], 0.092, 0.092);
        chime(Math.random() < 0.5 ? [81, 89] : [77, 84], 0.07, 0.054);
        break;
      case 'purr': {
        const purr = this.ctx.createBufferSource();
        purr.buffer = this.purrBuffer ??= mickyVoice(this.ctx, true);
        purr.connect(this.master);
        purr.start(t);
        break;
      }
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
