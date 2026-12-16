// n(delay, waveform, pitch, length, gain, attack, pan) schedules one layer.
// Delays are in seconds from the start of the move. A pitch list sweeps
// between frequencies in Hz. For noise, it moves the filter instead.
export const elementCues = {
  gale(n, hit) {
    // Two crossing gusts carry Winstony's honk up into a whistle.
    n(0, 'noise', [230, 1700], hit, 0.16, hit * 0.7, -0.42);
    n(hit, 'noise', [770, 4100, 1930, 660], 0.51, 0.279, 0.032, 0.34);
    n(hit, 'honk', [278, 413, 608], 0.23, 0.109, 0.012);
    n(hit + 0.06, 'sine', [470, 1034, 1470, 890], 0.47, 0.069, 0.102, -0.27);
  },

  aurora(n, hit, { gap }) {
    n(0, 'glass', [280, 630], hit, 0.076, hit * 0.67);
    for (const [i, at] of [hit, hit + gap].entries()) {
      const pan = i ? 0.44 : -0.44;
      const f = i ? 880 : 587;
      n(at, 'noise', [470, 5100, 920], 0.24, 0.191, 0.021, pan);
      n(at, 'neon', [f / 2, f, f * 1.5], 0.25, 0.116, 0.006, pan);
      n(at + 0.035, 'glass', [f * 2, f * 1.98], 0.36, 0.052, 0.052, -pan);
    }
  },

  solar(n, hit) {
    n(0, 'reed', [160, 296, 440], hit, 0.086, hit * 0.75);
    n(hit, 'noise', [4800, 830], 0.27, 0.18);
    n(hit, 'bass', [197, 110, 55], 0.31, 0.13);
    // A bright open chord, spreading out from the center of the halo.
    for (const [i, f] of [440, 660, 1100, 1320].entries())
      n(hit + 0.019 * i, 'keys', [f * 0.91, f, f], 0.5, 0.069 - 0.009 * i, 0.033, (i - 1.5) * 0.3);
  },

  gloom(n, hit) {
    n(0, 'purr', [154, 88, 59], hit, 0.093, hit * 0.72);
    n(hit, 'noise', [6400, 3530, 1600], 0.6, 0.175, 0.052);
    n(hit, 'bass', [133, 63, 40, 61], 0.55, 0.11);
    // Irregular drops with alternating pan keep the shower off the beat.
    for (const [i, delay] of [0.008, 0.064, 0.09, 0.184, 0.221, 0.33, 0.43].entries()) {
      const f = 620 + (i * 307) % 875;
      n(hit + delay, 'sine', [f * 1.8, f], 0.098, 0.054 - i * 0.004, 0.004, i % 2 ? 0.5 : -0.4);
    }
  },

  foam(n, hit, { gap }) {
    n(0, 'sine', [190, 526, 352], hit, 0.099, hit * 0.58);
    for (const [i, at] of [hit, hit + gap].entries()) {
      const pan = i ? 0.36 : -0.36;
      const f = i ? 314 : 485;
      n(at, 'noise', [5310, 930], 0.072, 0.176, 0.002, pan);
      n(at, 'sine', [f, 3.6 * f, 2.2 * f], 0.115, 0.223, 0.005, pan);
      n(at + 0.052, 'mallet', [f * 1.7, f * 3.3], 0.083, 0.066, 0.005, -pan);
    }
  },

  mud(n, hit) {
    n(0, 'noise', [2250, 330, 460], hit, 0.196, hit * 0.51, -0.32);
    n(hit, 'noise', [2450, 550, 185], 0.35, 0.23, 0.007);
    n(hit, 'funk', [202, 67, 116, 50], 0.26, 0.148);
    for (const [i, delay] of [0.03, 0.093, 0.135, 0.238].entries())
      n(hit + delay, 'sine', [165 + i * 40, 475, 126], 0.117, 0.11 - i * 0.016, 0.007, 0.52 - i * 0.3);
  },

  basalt(n, hit) {
    n(0, 'purr', [44, 77, 99], hit, 0.108, hit * 0.8);
    n(hit, 'noise', [3210, 622, 195], 0.38, 0.23);
    n(hit, 'bass', [159, 54, 37], 0.53, 0.157);
    for (const [i, delay] of [0.025, 0.073, 0.153, 0.244].entries()) {
      const pan = i * 0.29 - 0.44;
      n(hit + delay, 'mallet', [322 - i * 36, 79], 0.16, 0.122 - i * 0.014, 0.003, pan);
      n(hit + delay, 'noise', [1590, 375], 0.11, 0.147, 0.006, pan);
    }
  },

  tide(n, hit) {
    // The wave builds, breaks, then recedes to the opposite side.
    n(0, 'noise', [210, 1190, 3050], hit, 0.21, hit * 0.82, -0.46);
    n(hit, 'noise', [7390, 2155, 927, 2700], 0.6, 0.24, 0.037, 0.24);
    n(hit, 'sine', [185, 76, 93], 0.46, 0.14);
    n(hit + 0.1, 'noise', [650, 3450, 710], 0.48, 0.166, 0.18, 0.6);
    n(hit + 0.17, 'keys', [428, 215, 185], 0.292, 0.055, 0.045, -0.37);
  },

  rhythm(n, hit) {
    // Two pickup taps, kick on the hit, then an answering offbeat bass note.
    n(0, 'chip', [440, 880], hit * 0.47, 0.08, 0.004, -0.31);
    n(hit / 2, 'chip', [660, 1320], hit * 0.47, 0.071, 0.004, 0.31);
    n(hit, 'noise', [7800, 230], 0.088, 0.183, 0.002);
    n(hit, 'sine', [244, 62, 49], 0.18, 0.19);
    n(hit + 0.03, 'bass', [110, 55, 55], 0.315, 0.135, 0.008);
    n(hit + 0.19, 'funk', [110, 165, 110], 0.17, 0.098, 0.008, 0.17);
  },

  static(n, hit) {
    n(0, 'pulse', [95, 197, 814], hit, 0.088, hit * 0.76);
    n(hit, 'noise', [7490, 1940], 0.17, 0.194);
    n(hit, 'neon', [960, 445, 123, 72], 0.38, 0.105, 0.015);
    // As the fighters pull together, the sparks converge on the center.
    for (let i = 0; i < 6; i++) {
      const pan = (i % 2 ? 1 : -1) * (0.57 - i * 0.1);
      n(hit + 0.012 * i ** 1.9, 'pulse', [2230 - i * 281, 77], 0.064, 0.054, 0.002, pan);
    }
  },

  bramble(n, hit) {
    n(0, 'noise', [540, 3830, 1140], hit, 0.175, hit * 0.73);
    n(hit, 'noise', [5320, 1290], 0.158, 0.2);
    n(hit, 'reed', [179, 313, 124], 0.253, 0.114);
    for (const [i, delay] of [0.012, 0.059, 0.144, 0.21].entries()) {
      const pan = i % 2 ? -0.29 : 0.36;
      n(hit + delay, 'mallet', [521 + 68 * i, 243], 0.09, 0.09, 0.002, pan);
      n(hit + delay, 'noise', [3600, 690], 0.18, 0.135, 0.015, -pan);
    }
  },

  scatter(n, hit, { stun }) {
    n(0, 'noise', [324, 1060, 3220], hit, 0.152, hit * 0.83);
    n(hit, 'noise', [3360, 710], 0.182, 0.24, 0.002);
    n(hit, 'bass', [185, 65], 0.31, 0.126);
    // Mirror each grain around the middle of the dissolve. The returning
    // grains accelerate toward the point where control is restored.
    for (let i = 0; i < 6; i++) {
      const offset = stun * (0.025 + 0.014 * i ** 2);
      const pan = (i % 2 ? 1 : -1) * (0.17 + i * 0.082);
      const f = 572 + 203 * i;
      n(hit + offset, 'glass', [f, f * 2], 0.15, 0.062 - i * 0.006, 0.009, pan);
      n(hit + stun - offset, 'glass', [f * 2, f], 0.15, 0.062 - i * 0.006, 0.04, -pan);
    }
    n(hit + stun, 'mallet', [421, 122], 0.18, 0.099);
  },

  bloom(n, hit) {
    n(0, 'keys', [294, 440], hit, 0.081, hit * 0.65);
    n(hit, 'noise', [1660, 4920, 1030], 0.34, 0.145, 0.055);
    n(hit, 'mallet', [332, 146], 0.212, 0.119);
    for (const [i, f] of [587, 740, 880, 1109, 1319, 1760].entries()) {
      const pan = 0.5 * Math.cos(i * 2);
      n(hit + 0.048 * i, 'glass', [f, f * 1.02, f], 0.35, 0.073 - i * 0.007, 0.02, pan);
    }
  },
};
