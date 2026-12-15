import { pets } from './pets.js';

// Each entry follows pets.js. Stats are startup, total duration, reach, damage
// per hit, stun, push and lift. Times are seconds. Extra properties describe
// movement and the timing of individual hits for combat and visual effects.
function move(name, label, hint, stats, options = {}) {
  return { name, label, hint, stats, ...options };
}
function kit(skill, tech, ultimate) {
  return {
    skill: { ...skill, cost: 0 },
    tech: { ...tech, cost: 50 },
    ultimate: { ...ultimate, cost: 100 },
  };
}

export const moves = [
  // Winstony
  kit(
    move(
      'peek',
      'Long Look',
      'Stretch out for a long high poke. Can be ducked.',
      [0.14, 0.46, 2.32, 8, 0.29, 1.25, 0],
      { high: true },
    ),
    move(
      'echo',
      'Echo Honk',
      'Two waves in quick succession. The second sends them flying.',
      [0.15, 0.62, 3.5, 7, 0.3, 0.45, 0],
      { hits: 2, gap: 0.21, endPush: 4.8, endLift: 3 },
    ),
    move(
      'nova',
      'Hakai',
      'Release a huge burst. A perfect guard refills the entire meter.',
      [0.26, 0.74, 4.6, 25, 0.46, 7, 4],
    ),
  ),
  // Emmy
  kit(
    move(
      'skip',
      'Hello Hop',
      'Spring chest first over a low sweep.',
      [0.15, 0.5, 1.72, 9, 0.31, 1.4, 1.5],
      { hop: 3.8, drive: 5.8 },
    ),
    move(
      'spring',
      'Double Bounce',
      'Bounce twice and launch. Jump after the second hit to chase.',
      [0.14, 0.57, 1.68, 7, 0.33, 0.5, 1],
      { hop: 2.4, drive: 6.7, hits: 2, gap: 0.22, endLift: 6.4 },
    ),
    move(
      'rebound',
      'Tiny Tornado',
      'Flip forward into a flurry of five quick hits.',
      [0.18, 0.99, 1.59, 6, 0.24, 0.4, 0.4],
      { hop: 4.9, drive: 8, hits: 5, gap: 0.116, endPush: 6.7, endLift: 4.7 },
    ),
  ),
  // Bender
  kit(
    move(
      'tilt',
      'Head Tilt',
      'Turn and stare, leaving them dazed long enough for a heavy.',
      [0.17, 0.56, 1.96, 7, 0.48, 0.5, 0],
    ),
    move(
      'rewind',
      'Double Take',
      'Pull back to dodge a jab, then rush in head first.',
      [0.32, 0.65, 1.75, 14, 0.39, 3.7, 3],
      { retreat: 0.145, drive: 9.7 },
    ),
    move(
      'question',
      'Big Question',
      'Two wide waves. The first holds them for the second.',
      [0.29, 0.86, 4.25, 12, 0.4, 0.6, 0],
      { hits: 2, gap: 0.235, endPush: 6, endLift: 3.8 },
    ),
  ),
  // Kabosu
  kit(
    move('curl', 'Tail Whip', 'Spin low to trip a ducking rival.', [0.15, 0.47, 2, 9, 0.32, 2.1, 2.4], {
      low: true,
    }),
    move(
      'wow',
      'Such Speed',
      'Dash in with a quick shoulder check.',
      [0.135, 0.49, 1.65, 13, 0.33, 4, 2.7],
      { drive: 10.4, active: 0.19 },
    ),
    move(
      'orbit',
      'Very Air',
      'Spin overhead twice and launch. Jump to follow.',
      [0.19, 0.79, 1.9, 12, 0.43, 0.62, 2],
      { drive: 7.2, hop: 4.8, hits: 2, gap: 0.205, endLift: 6.6, endPush: 1.6 },
    ),
  ),
  // Grumpy Cat
  kit(
    move(
      'glare',
      'Side Glare',
      'Stop a close rival in their tracks for a follow-up.',
      [0.125, 0.48, 1.76, 7, 0.45, 0.65, 0],
    ),
    move(
      'vacuum',
      'Vacuum Ride',
      'Glide below high attacks and trip them.',
      [0.18, 0.59, 1.7, 13, 0.4, 3.2, 3.5],
      { low: true, drive: 7.5, duck: true },
    ),
    move(
      'refuse',
      'Hard Pass',
      'Catch a hit during the windup to power up an armored burst.',
      [0.38, 0.83, 3.06, 22, 0.44, 5.5, 4.3],
      { counter: 0.25, armor: 0.47 },
    ),
  ),
  // Pop Cat
  kit(
    move(
      'snap',
      'Bug Snap',
      'Snap upward to intercept a jump. Jump to chase.',
      [0.11, 0.48, 1.78, 9, 0.4, 1.1, 5.9],
      { tall: true },
    ),
    move(
      'bubble',
      'Bubble Bounce',
      'Send a low bubble skipping past a duck. Jump to avoid it.',
      [0.145, 0.52, 5, 13, 0.35, 3.1, 3.5],
      { low: true, shot: true },
    ),
    move(
      'chorus',
      'Pop Chorus',
      'Send five high pops down the lane. Dash after the last one.',
      [0.18, 0.86, 5, 6, 0.225, 0.45, 0],
      { high: true, shot: true, hits: 5, gap: 0.106, endPush: 5.4, endLift: 4.2 },
    ),
  ),
  // Moo Deng
  kit(
    move(
      'chomp',
      'Knee Nibble',
      'Dip low and nip a knee to stop a duck or evade.',
      [0.117, 0.45, 1.66, 9, 0.31, 1.5, 1.2],
      { low: true, duck: true },
    ),
    move(
      'skid',
      'U-Turn',
      'Skitter into a quick two-hit pivot.',
      [0.157, 0.63, 1.71, 7, 0.31, 0.5, 0.8],
      { drive: 7.4, hits: 2, gap: 0.2, endPush: 4.5, endLift: 4.6 },
    ),
    move(
      'quake',
      'Splash Zone',
      'Armor through the takeoff and send out a low splash on landing.',
      [0.395, 0.85, 3.3, 22, 0.46, 5, 5.4],
      { hop: 4.1, drive: 4.1, low: true, armor: 0.35 },
    ),
  ),
  // Pesto
  kit(
    move(
      'flap',
      'Flipper Flick',
      'Rock sideways for a long, high flipper swipe.',
      [0.145, 0.49, 2.08, 8, 0.32, 1.55, 0],
      { high: true },
    ),
    move(
      'slide',
      'Ice Slide',
      'Slide belly first below high attacks and launch. Jump to chase.',
      [0.22, 0.64, 1.63, 12, 0.44, 1.7, 6.1],
      { low: true, duck: true, drive: 7.4 },
    ),
    move(
      'avalanche',
      'Snow Day',
      'Fan out both wings, then land with a wide second burst.',
      [0.16, 0.86, 2.72, 11, 0.39, 0.75, 1.6],
      { drive: 4.25, hop: 4.4, hits: 2, gap: 0.31, endPush: 4.1, endLift: 5.3 },
    ),
  ),
  // Micky
  kit(
    move(
      'bonk',
      'Head Bonk',
      'Lean in with an affectionate head bump. Follow with a heavy.',
      [0.139, 0.47, 1.66, 9, 0.33, 1.15, 0],
      { drive: 2.2 },
    ),
    move(
      'tank',
      'Loaf Roll',
      'Tuck in and charge low with armor.',
      [0.216, 0.65, 1.64, 13, 0.36, 4.1, 2.7],
      { low: true, drive: 6.25, armor: 0.31 },
    ),
    move(
      'roar',
      'Lionheart',
      'Hold your ground with armor and launch with a long wave. Jump to chase.',
      [0.32, 0.85, 4.35, 22, 0.48, 1.75, 6.6],
      { armor: 0.4, active: 0.23 },
    ),
  ),
];

// A contributor can append a pet with an existing kind and immediately play
// with that fighter's full kit. Add a custom kit above to give it new moves.
for (let i = moves.length; i < pets.length; i++) {
  const source = pets.findIndex((p) => p.kind === pets[i].kind);
  moves.push(moves[source] ?? moves[3]);
}
