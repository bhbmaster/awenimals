// One line per bar. Positions and gates are sixteenth notes, pitches are MIDI.
// Each arena has its own bass line, drum kit pattern and A/B melody.
const phrase = (...bars) =>
  bars.map((bar) => {
    const notes = Array(16);
    for (const text of bar.split(' ')) {
      const [step, pitch, gate = 2] = text.split(':').map(Number);
      notes[step] = { pitch, gate };
    }
    return notes;
  });

export const songs = [
  {
    name: 'Night Sprint',
    bpm: 156,
    swing: 0,
    wave: 'chip',
    chords: ['Em', 'C', 'G', 'D', 'Em', 'C', 'Am', 'B7'],
    kick: [0, 6, 8, 11],
    snare: [4, 12],
    bass: '0.0.0.7.0.0.7.0.',
    hook: phrase(
      '0:76:3 3:71 5:74 7:76:3 11:79:1 12:78 14:74',
      '0:76:4 6:72 8:67 10:72:1 11:76:3 14:79',
      '0:83:3 3:79 5:74 7:71:3 10:74 12:79 14:78',
      '0:76 2:74:4 7:69 10:74:1 11:76:1 12:78:3',
      '0:71 2:76 4:79 6:83:4 10:81:1 11:79 13:76:3',
      '0:72:4 4:79:1 5:76:1 6:72 8:74 10:76 12:79:3',
      '0:81 2:79 4:76 6:72:3 10:69:1 11:72:1 12:76 14:74',
      '0:71:3 4:75:3 8:78:2 10:83:3 14:75:1 15:76:1',
    ),
  },
  {
    name: 'Petal Pop',
    bpm: 140,
    swing: 0.085,
    wave: 'mallet',
    chords: ['D', 'A', 'Bm', 'G', 'Em', 'G', 'D', 'A'],
    kick: [0, 4, 8, 12],
    snare: [4, 12],
    bass: '..0...7...0..0.7',
    hook: phrase(
      '0:78 2:81 4:83:3 8:81 10:78 12:76:3',
      '0:76 2:78 4:81:3 8:76:3 12:73 14:69',
      '0:71 2:74 4:78:3 8:74 10:78 12:81:3',
      '0:83:4 6:81 8:78:2 10:76 12:74:3',
      '0:76:3 4:71:1 5:74:1 6:76 8:79 10:83:4',
      '2:81:1 3:79:1 4:78 6:74 8:71:4 14:74',
      '0:78:2 2:81:2 4:86:4 10:81:2 12:78:2 14:74:2',
      '0:76:5 6:73 8:69:3 12:73:1 13:74:1 14:76:2',
    ),
  },
  {
    name: 'Sofa Bounce',
    bpm: 118,
    swing: 0.17,
    wave: 'funk',
    chords: ['Am', 'Dm', 'G', 'C', 'F', 'Dm', 'E7', 'Am'],
    kick: [0, 3, 6, 8, 14],
    snare: [4, 12],
    bass: '0..7.8.0..7..8.7',
    hook: phrase(
      '0:69:2 3:72:1 4:76:3 7:74:1 9:72:3 14:67',
      '1:69 3:74:1 4:77:3 9:76:1 10:74 12:69:3',
      '0:67:2 3:71:1 4:74:3 7:72:1 9:71 11:67 14:71:1',
      '0:72:5 7:67:1 9:64:3 13:67:1 14:72',
      '0:77:3 3:76:1 5:72 7:69:3 11:72:1 12:76:3',
      '0:74:2 3:72:1 5:69:3 9:65:2 11:69:2 14:74:1',
      '0:76:3 3:71:1 4:68:3 8:71 10:74:2 12:80:3',
      '0:81:4 6:76 9:72:2 11:69:4',
    ),
  },
  {
    name: 'Riptide',
    bpm: 166,
    swing: 0.04,
    wave: 'glass',
    chords: ['Cm', 'Ab', 'Eb', 'Bb', 'Fm', 'Cm', 'Ab', 'G7'],
    kick: [0, 7, 10],
    snare: [4, 12],
    bass: '0.....00..7..80.',
    hook: phrase(
      '0:79:5 6:75 8:72 10:74 12:75:4',
      '0:72:6 7:68:1 8:72 10:75 12:79 14:80',
      '0:79:4 6:75 8:70:4 13:75:1 14:79',
      '0:77:6 8:74:3 12:70 14:74',
      '0:77:4 4:80 6:84:4 12:80:2 14:79',
      '0:75:6 7:72 10:75 12:79:4',
      '0:80 2:79 4:75:4 8:72:3 12:68:4',
      '0:71:4 5:74:3 8:79:4 12:83 14:86',
    ),
  },
  {
    name: 'Lionheart',
    bpm: 144,
    swing: 0.025,
    wave: 'pulse',
    chords: ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A7'],
    kick: [0, 4, 8, 12],
    snare: [4, 12],
    bass: '0.8.0.8.0.7.0.8.',
    hook: phrase(
      '0:74:3 3:69:1 4:74 6:77:3 10:76 12:74:3',
      '0:70:3 3:65:1 4:70 6:74:3 10:77 12:81:3',
      '0:81 2:79 4:77:3 8:72:2 10:77:1 11:79:1 12:81:3',
      '0:79:4 5:76 7:72:3 12:69 14:72',
      '0:74:3 3:69:1 4:74 6:77 8:81:4 12:77 14:76',
      '0:74:3 3:70:1 4:74 6:77 8:82:3 12:81 14:77',
      '0:79:2 2:77:2 4:74:4 9:70 11:74 13:79:3',
      '0:81:3 4:76:3 8:73:3 12:69 14:73',
    ),
  },
  {
    name: 'Bay Lights',
    bpm: 126,
    swing: 0.015,
    wave: 'neon',
    chords: ['F#m', 'D', 'A', 'E', 'D', 'E', 'C#m', 'F#m'],
    kick: [0, 4, 8, 12, 15],
    snare: [4, 12],
    bass: '0.0.8.0.0.7.8.7.',
    hook: phrase(
      '0:73:5 6:76 8:78:5 14:81',
      '0:81:3 3:78:3 7:74:4 12:73 14:69',
      '0:76:5 6:73 8:69:5 14:73',
      '0:71:4 6:76:3 10:80 12:83:4',
      '0:81:4 4:78 6:74:4 10:69 12:74:3',
      '0:80:4 4:76 6:71:4 10:68 12:71:3',
      '0:73:3 4:76:3 8:80:4 12:85:4',
      '0:81:4 5:80 7:78:4 12:76:3',
    ),
  },
  {
    name: 'Dune Runner',
    bpm: 150,
    swing: 0.03,
    wave: 'pulse',
    chords: ['Dm', 'C', 'Bb', 'A7', 'Dm', 'C', 'Bb', 'A7'],
    kick: [0, 3, 6, 8, 11, 14],
    snare: [4, 12],
    toms: [7, 10, 13, 15],
    bass: '0..70.8.0..70.7.',
    hook: phrase(
      '0:74:3 3:69:1 5:74 7:77:3 10:76 12:74:3',
      '0:72:3 3:67:1 5:72 7:76:3 10:74 12:72:3',
      '0:70:3 3:65:1 5:70 7:74:3 10:77 12:79 14:77',
      '0:76:4 5:73:1 6:74:1 7:76:3 11:69 13:73:3',
      '0:74 2:77:1 3:81:3 6:79 8:77:3 11:76 13:74:3',
      '0:79:3 3:76:1 5:72 7:76:3 10:79 12:84:3',
      '0:82:3 3:81:1 5:77 7:74:3 10:70 12:74 14:77',
      '0:76:2 3:73:2 6:69:4 11:64:1 12:69 14:73:2',
    ),
  },
  {
    name: 'Canopy Hop',
    bpm: 132,
    swing: 0.15,
    wave: 'mallet',
    chords: ['G', 'D', 'Em', 'C', 'Am', 'D', 'G', 'D7'],
    kick: [0, 5, 8, 10, 15],
    snare: [4, 12],
    toms: [2, 3, 7, 11, 14],
    bass: '0..7..8.0.7..8.7',
    hook: phrase(
      '0:67:1 2:71:2 5:74:2 7:79:4 12:74:2',
      '1:78:2 4:76 6:74:3 10:69:1 13:74:2',
      '0:67:1 2:71:2 5:76:2 7:79:4 12:76:2',
      '1:76 4:74 6:72:3 10:67:1 13:72:2',
      '0:69:1 2:72:2 5:76:2 7:81:4 12:79:2',
      '1:78:2 4:76 6:74:3 9:69:1 10:74 13:78:2',
      '0:79:3 3:83:1 5:79:2 7:74:3 10:71 12:67:3',
      '1:69:2 4:72 6:74:3 10:78 13:74:1 14:69:1',
    ),
  },
  {
    name: 'Cinder Rush',
    bpm: 148,
    swing: 0.02,
    wave: 'reed',
    chords: ['Em', 'C', 'Am', 'B7', 'Em', 'G', 'C', 'B7'],
    kick: [0, 3, 7, 10, 14],
    snare: [4, 12],
    toms: [6, 11, 13, 15],
    bass: '0.0..7.80.0..78.',
    // Read 3:76:3 as "start E5 on step 3, hold for three sixteenths".
    // The first three bars climb a fifth and an octave. The reply in
    // bar four comes back down, leaving the last beat to the toms.
    hook: phrase(
      '0:64:1 2:71:1 3:76:3 6:79:3 10:78 13:76:3',
      '0:60:1 2:67:1 3:72:3 6:76:3 10:74 13:72:3',
      '0:69:1 2:76:1 3:81:3 6:84:3 10:83 13:81:3',
      '0:81:3 3:78:2 6:75:2 8:71:4',
      '0:64:1 2:71:1 3:76:3 6:79:3 10:83 13:79:3',
      '0:67:1 2:74:1 3:79:3 6:83:3 10:81 13:79:3',
      '0:84:3 3:83:1 4:79 6:76:3 10:79 13:76:3',
      '0:78:3 3:75:2 6:71:2 8:66:4 14:71:1 15:75:1',
    ),
  },
];

// Bass register and upward chord intervals. Add ninths to the slower pads.
const roots = {
  C: 36,
  'C#': 37,
  D: 38,
  Eb: 39,
  E: 40,
  F: 29,
  'F#': 30,
  G: 31,
  Ab: 32,
  A: 33,
  Bb: 34,
  B: 35,
};
function voicing(symbol) {
  const root = roots[symbol.replace(/[m7]$/, '')];
  const third = symbol.endsWith('m') ? 3 : 4;
  return [root, root + 12, root + 12 + third, root + 19, root + (symbol.endsWith('7') ? 22 : 26)];
}
for (const song of songs) song.notes = song.chords.map(voicing);
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

// Two statements, a middle eight and a chorus. A third round adds a second
// voice and a faster high-hat pattern without restarting the track.
export function scoreStep(audio, song, tick, t, s, decider = false) {
  const step = tick % 16,
    bar = (tick >> 4) % 32,
    line = bar % 8;
  const chorus = bar >= 24 || decider,
    bridge = bar >= 16 && !chorus;
  const [root, one, third, fifth, ninth] = song.notes[line];
  const n = (wave, pitch, secs, gain, pan = 0, delay = 0, attack = 0.004) =>
    audio._note(audio.music, t + delay, wave, pitch, secs, gain, attack, pan);
  const kick = song.kick.includes(step);
  if (kick && !(bridge && step === 4)) {
    n('sine', [166, 63, 48, 43, 38, 32], 0.255, 0.55, 0, 0, 0.002);
    n('noise', [5200, 400], 0.049, 0.135);
  }
  if (song.snare.includes(step)) {
    n('noise', [3700, 1950, 1200], 0.19, 0.23, -0.07);
    n('noise', 4300, 0.128, 0.105, 0.22, 0.021);
    n('triangle', [240, 176, 138], 0.18, 0.17);
  }
  if (song.toms?.includes(step)) {
    const f = hz(root + (step % 4 === 3 ? 24 : 19));
    const pan = step % 2 ? 0.38 : -0.38;
    n('sine', [f * 1.42, f, f * 0.88], 0.148, 0.142, pan);
    n('mallet', f * 2.03, 0.078, 0.069, pan);
  }
  const fill = line % 4 === 3 && step >= 13;
  if (fill || step % 2 === 0 || (chorus && step % 4 === 3)) {
    const open = step % 4 === 2;
    n(
      'noise',
      open ? [10600, 7650] : 9000,
      open ? 0.145 : 0.055,
      open ? 0.097 : 0.055,
      step % 4 === 0 ? -0.32 : 0.35,
    );
  }
  if (fill && line === 7) n('noise', [2850, 1430], 0.13, 0.05 + (step - 12) * 0.04, 0.13);
  if (step === 0 && line % 4 === 0) n('noise', [11500, 3600], 0.9, 0.08, -0.45, 0, 0.019);
  if (line === 7 && step === 8) n('noise', [1800, 10200], s * 8, 0.09, 0.38, 0, s * 6);
  const bass = song.bass[step];
  if (bass !== '.') {
    const pitch = hz(root + (bass === '8' ? 12 : bass === '7' ? 7 : 0));
    n(
      'bass',
      pitch,
      s * (song.wave === 'glass' ? 5 : 3),
      kick ? 0.28 : 0.315,
      0,
      kick ? 0.032 : 0,
      0.008,
    );
    n('sine', pitch, s * 3.3, 0.095);
  }
  if (step === 0) {
    for (const [i, note] of [one, third, fifth, ninth].entries())
      n(
        'keys',
        hz(note + 12) * (i % 2 ? 0.997 : 1.003),
        s * 20,
        bridge ? 0.079 : 0.055,
        i % 2 ? 0.53 : -0.53,
        0,
        s * 1.6,
      );
  }
  // A syncopated reply leaves space for the pet voices.
  if ((song.wave === 'funk' ? [2, 7, 10, 15] : [2, 6, 10, 14]).includes(step)) {
    const arpeggio = [one, third, fifth, ninth, third, ninth + 12, fifth, third];
    const degree = arpeggio[(Math.floor(step / 4) + (line % 2) * 4) % 8];
    n('keys', hz(degree + 12), s * 2.55, 0.098, step < 8 ? -0.44 : 0.41);
    if (bridge || chorus) n('glass', hz(degree + 12), s * 2.1, 0.063, -0.29, s);
  }
  if (bridge && line < 4) return;
  const note = song.hook[line][step];
  if (!note) return;
  const pitch = hz(note.pitch - (bridge ? 12 : 0)),
    length = s * (note.gate + 0.8);
  n(song.wave, pitch, length, 0.21, -0.075);
  n('sine', pitch * 1.004, length * 1.1, 0.093, 0.18, 0.007);
  n('keys', pitch, s * 2.8, 0.065, 0.46, 3 * s);
  if (chorus || (bar >= 8 && bar < 16 && note.gate >= 3))
    n('pulse', pitch * 0.5, length, 0.092, -0.27, 0.012);
}
