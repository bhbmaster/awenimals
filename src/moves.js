import { pets } from './pets.js';

// Each entry follows pets.js. Stats are startup, total duration, reach, base
// power per hit, stun, push and lift. Combat scales power before converting
// it to HP. Times are in seconds. Extra properties describe how a fighter
// moves and when each hit lands, keeping combat and visual effects in sync.
// Set clip to reuse an existing Blender pose while keeping the new move's
// name for combat, effects and sound.
function move(name, label, hint, stats, options = {}) {
  return { name, label, hint, stats, ...options };
}
function kit(skill, tech, ultimate, lowSkill, lowSpecial) {
  return {
    skill: { ...skill, cost: 0 },
    tech: { ...tech, cost: 50 },
    ultimate: { ...ultimate, cost: 100 },
    ...(lowSkill && { lowSkill: { ...lowSkill, cost: 0 } }),
    ...(lowSpecial && { lowSpecial: { ...lowSpecial, cost: 50 } }),
  };
}

export const moves = [
  // Winstony
  kit(
    move(
      'peek',
      'Bird Watch',
      'Track a bird overhead and stretch into a long, high poke. Can be ducked.',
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
    move(
      'observe',
      'Observe',
      'Watch for a strike. Catch it to counter and fill your meter. A miss leaves you open.',
      [0.39, 0.68, 2.4, 6, 0.35, 2.8, 2.8],
      { counter: 0.32, requiresCounter: true },
    ),
    move(
      'silent',
      'Silent Honk',
      'Send a silent ripple along the floor. It catches a duck but can be jumped.',
      [0.19, 0.57, 3.43, 12, 0.44, 3.6, 2.7],
      { low: true },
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
    move(
      'prism',
      'Prism Spin',
      'Spin low through a rainbow trail to catch a ducking rival.',
      [0.15, 0.47, 1.77, 8, 0.32, 1.9, 2.1],
      { low: true, duck: true },
    ),
    move(
      'mirage',
      'Rainbow Mirage',
      'Slip back, then rush through two spirals of color. Jump to follow the second hit.',
      [0.17, 0.72, 1.74, 7, 0.31, 0.56, 1.35],
      { retreat: 0.075, drive: 8.8, hits: 2, gap: 0.22, endLift: 6.5, endPush: 1.55 },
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
    null,
    move(
      'lightning',
      'Lightning Strike',
      'Call down a bolt to catch a jumping rival and briefly stun them.',
      [0.25, 0.67, 3.2, 11, 0.52, 1.2, 0],
      { clip: 'question', tall: true },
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
    null,
    move(
      'freeze',
      'Freeze Strike',
      'Freeze a nearby rival in place. Step closer for a follow-up.',
      [0.25, 0.7, 2.85, 8, 0.74, 0, 0],
      { clip: 'flap' },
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
    move(
      'ram',
      'Loaf Ram',
      'Brace through an early hit, then drive forward in a compact loaf.',
      [0.2, 0.57, 1.6, 9, 0.31, 3.9, 1.7],
      { armor: 0.13, drive: 4.8 },
    ),
    move(
      'fort',
      'Pillow Fort',
      'Plant your paws and take half damage during the windup. A hit powers up the burst.',
      [0.36, 0.78, 2.43, 12, 0.45, 5.1, 4.6],
      { armor: 0.36, fortify: true },
    ),
  ),
  // Enzo
  kit(
    move(
      'offer',
      'High Five',
      'Reach forward with one paw. Quick enough to catch a jump, but easy to duck.',
      [0.118, 0.44, 1.98, 8, 0.27, 2.24, 1.8],
      { high: true, tall: true },
    ),
    move(
      'plead',
      'Puppy Eyes',
      'Tuck your chin and tilt your head to stun a rival. Press heavy as the look lands.',
      [0.21, 0.63, 3.15, 7, 0.62, 0, 0],
      { heavyLink: true },
    ),
    move(
      'zoomies',
      'Golden Zoomies',
      'Bound forward three times. The last pounce sends your rival flying.',
      [0.16, 0.89, 1.78, 8, 0.26, 0.85, 1.1],
      { drive: 8.5, hop: 1.91, hits: 3, gap: 0.2, endPush: 6.2, endLift: 5.2 },
    ),
  ),
  // Kitty Cat
  kit(
    move(
      'groove',
      'Groove',
      'Tap twice with alternating paws. Start with a jab to set up On Beat.',
      [0.11, 0.52, 1.76, 5, 0.26, 0.45, 0],
      { hits: 2, gap: 0.18 },
    ),
    move(
      'shuffle',
      'Side Shuffle',
      'Step away from a short poke, then slide in for two kicks.',
      [0.18, 0.7, 1.69, 7, 0.3, 0.53, 0.95],
      { retreat: 0.073, drive: 8.15, hits: 2, gap: 0.2, endPush: 4.6, endLift: 3.4 },
    ),
    move(
      'disco',
      'Disco Fever',
      'Dance forward with four quick kicks. The fourth sends your rival spinning away.',
      [0.15, 0.94, 1.73, 6, 0.26, 0.44, 0.74],
      { drive: 7.18, hits: 4, gap: 0.17, endPush: 5.8, endLift: 4.4 },
    ),
  ),
  // Rumi
  kit(
    move(
      'tug',
      'Stuffy Tug',
      'Pull your rival in for a wrestling match. Follow with Pick Me Up.',
      [0.13, 0.52, 2.05, 8, 0.39, -3.25, 0],
    ),
    move(
      'dexter',
      'Dexter Dash',
      'Race in for two playful bumps with Dexter. Jump after the second to chase.',
      [0.16, 0.72, 1.63, 7, 0.33, 0.75, 1.1],
      { drive: 7.8, hits: 2, gap: 0.23, endPush: 1.6, endLift: 6.35 },
    ),
    move(
      'lasers',
      'Laser Eyes',
      'Lock eyes across the arena and fire four pulses. A hit interrupts the windup.',
      [0.395, 1.15, 8.4, 7, 0.26, 0.35, 0],
      { hits: 4, gap: 0.125, endPush: 6.3, endLift: 3.8 },
    ),
  ),
  // Barkleigh
  kit(
    move(
      'yap',
      'Yappy Hour',
      'Two quick barks draw your rival closer. Toss a squirrel as the second bark lands.',
      [0.102, 0.57, 2.8, 4, 0.36, -1.5, 0],
      { hits: 2, gap: 0.15 },
    ),
    move(
      'chew',
      'Bone Crunch',
      'Chomp through a chew bone and fling a piece across the arena.',
      [0.285, 0.79, 8.4, 17, 0.41, 4.8, 3.6],
      { shot: true, pattern: 'bone', speed: 8.1, pose: 'chew' },
    ),
    move(
      'stampede',
      'Squirrel Stampede',
      'Call in four squirrels to race along the ground. Double jump to clear the pack.',
      [0.22, 0.98, 8.4, 7, 0.24, 0.4, 0],
      { low: true, hits: 4, gap: 0.13, endPush: 5.9, endLift: 4.5 },
    ),
  ),
  // Honey Badger
  kit(
    move(
      'scrabble',
      'Scrabble',
      'Rake the ground twice. Dig into Tunnel Trouble on the second scrape.',
      [0.11, 0.57, 2.08, 4, 0.4, 0.48, 0],
      { low: true, hits: 2, gap: 0.16 },
    ),
    move(
      'roll',
      'Barrel Roll',
      'Tuck into a roll under a high attack and bowl your rival over.',
      [0.16, 0.65, 1.65, 15, 0.38, 4.5, 3.4],
      { duck: true, low: true, drive: 7.25 },
    ),
    move(
      'tunnel',
      'Tunnel Trouble',
      'Dig under high attacks, then burst through the ground. Jump to follow the launch.',
      [0.28, 0.9, 1.83, 23, 0.49, 1.4, 6.78],
      { duck: true, low: true, drive: 6.45 },
    ),
    null,
    move(
      'fire',
      'Fire Strike',
      'Scrape a trail of flame along the ground. It catches a duck but can be jumped.',
      [0.24, 0.67, 3, 13, 0.39, 4.1, 2.9],
      { clip: 'scrabble', low: true },
    ),
  ),
  // Harambe
  kit(
    move(
      'knuckle',
      'Knuckle Tap',
      'Reach out with one long arm. Follow the tap with Chest Beat.',
      [0.15, 0.53, 2.36, 9, 0.36, 1.05, 0],
    ),
    move(
      'shoulder',
      'Shoulder Check',
      'Lead with a shoulder and power through a hit during the windup.',
      [0.19, 0.77, 1.88, 15, 0.45, 2.8, 5.95],
      { armor: 0.19, drive: 6.3 },
    ),
    move(
      'tremor',
      'Silverback Slam',
      'Slam both hands into the ground. The low shockwave catches a ducking rival.',
      [0.38, 0.98, 5.15, 25, 0.54, 4.8, 5.3],
      { low: true, armor: 0.24 },
    ),
  ),
  // Punch
  kit(
    move(
      'perch',
      'Branch Hop',
      'Spring over a low strike and bump your rival with both feet.',
      [0.12, 0.48, 1.76, 8, 0.37, 0.42, 0.82],
      { hop: 3.65, drive: 7.3 },
    ),
    move(
      'blanket',
      'Blanket Wrap',
      'Toss a blanket over your rival. Press heavy while they wriggle free.',
      [0.17, 0.63, 2.05, 9, 0.52, 0, 0],
      { heavyLink: true },
    ),
    move(
      'parade',
      'Plush Parade',
      'Take four dancing steps with your plush. The last one sends your rival flying.',
      [0.18, 0.95, 1.81, 7, 0.25, 0.58, 0.7],
      { drive: 6.78, hits: 4, gap: 0.145, endPush: 5.8, endLift: 4.5 },
    ),
  ),
];

// Down + Range is common to every fighter. The three original strikes
// already live in lowSpecial, so register each attack only once. Clips are
// the names of poses in the fighter's own Blender animation timeline.
const elements = {
  winstony: move('gale', 'Cloud Honk', 'Honk into a rising gust. Jump after the launch for an air combo.',
    [.21, .68, 3.17, 11, .48, 1.25, 6.05], { clip: 'loud', tall: true }),
  emmy: move('aurora', 'Northern Lights', 'Flip through a ribbon of light. The second arc launches your rival.',
    [.16, .68, 1.96, 8, .29, .45, .62],
    { clip: 'flip', tall: true, drive: 4.8, hop: 3.85, hits: 2, gap: .18, endPush: 2.2, endLift: 5.95 }),
  kabosu: move('solar', 'Sun Dog', 'Rush under a golden halo. Catch a jump or bounce a rival out of the corner.',
    [.235, .7, 1.89, 14, .36, 5.35, 3.4], { clip: 'leap', tall: true, drive: 5.8, hop: 2.1 }),
  grumpy: move('gloom', 'Rain Check', 'Call a rain cloud over a rival at mid range. Follow the downpour with a dash.',
    [.32, .76, 3.68, 11, .59, .68, 0], { clip: 'glare', tall: true }),
  oatmeal: move('foam', 'Bubble Burst', 'Pop two bubbles in a row. The first holds them close and the second sends them flying.',
    [.155, .69, 3.24, 7, .27, .25, 0],
    { clip: 'pop', hits: 2, gap: .155, endPush: 4.2, endLift: 3.7 }),
  moo: move('mud', 'Mud Skipper', 'Skid low through a puddle and splash a crouching rival. A jump clears the spray.',
    [.215, .63, 2.02, 14, .37, 4.4, 2.25], { clip: 'skid', drive: 6.2, low: true, duck: true }),
  micky: move('basalt', 'Loaf Quake', 'Settle into a loaf and raise a ridge of stone. Armor absorbs a light hit during startup.',
    [.305, .79, 2.81, 14, .42, 2.55, 4.75], { clip: 'fort', low: true, armor: .255 }),
  enzo: move('tide', 'Golden Tide', 'Bark up a rolling wave to push a crowding rival back to long range.',
    [.26, .75, 3.45, 12, .37, 7.55, 2.6], { clip: 'woof' }),
  kitty: move('rhythm', 'Purrcussion', 'Drop the beat under their paws. Jump after the bounce to keep dancing.',
    [.205, .64, 2.72, 12, .5, 1.7, 6.4], { clip: 'dance', low: true }),
  rumi: move('static', 'Static Cling', 'Charge your curls and pull a rival into hugging distance.',
    [.25, .71, 3.08, 10, .55, -8.8, 0], { clip: 'tug', basePushOnly: true }),
  barkleigh: move('bramble', 'Briar Fetch', 'Snag their paws with a tangle of vines. Step in for a close attack.',
    [.205, .62, 3.02, 11, .62, 0, 0], { clip: 'yap', low: true }),
  harambe: move('scatter', 'Dust Recall', 'Clap once to scatter a rival into dust. They reform in place before they can move again.',
    [.285, .865, 2.98, 9, .78, 0, 0], { clip: 'tremor' }),
  punch: move('bloom', 'Plush Blossom', 'Squeeze the plush to send petals upward. Catch a jumper and drift forward.',
    [.19, .67, 2.23, 12, .43, 2.7, 5.4], { clip: 'plush', tall: true, drive: 3.75, hop: 2.73 }),
};
for (const [id, kit] of moves.entries()) {
  const strike = elements[pets[id].id];
  if (strike) kit.element = { ...strike, cost: 50 };
}
export const elementFor = id => moves[id].element ?? moves[id].lowSpecial;

// A contributor can append a pet with an existing kind and immediately play
// with that fighter's full kit. Add a custom kit above to give it new moves.
for (let i = moves.length; i < pets.length; i++) {
  const source = pets.findIndex((p) => p.kind === pets[i].kind);
  moves.push(moves[source] ?? moves[3]);
}
