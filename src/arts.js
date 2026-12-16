// Motion attacks share input grammar, but each move owns its collision,
// movement, meter cost, animation and effects. A slot is relative to facing.
import { pets } from './pets.js';

// Stats match combat.js: startup, recovery end, reach, power, stun, push, lift.
// Startup and recovery end count seconds from the start of the move.
// Power applies per hit. A negative push pulls the opponent closer.
// The clip selects a pose and fx selects the visual effect for that move.
function strike(label, clip, fx, cost, stats, options = {}) {
  return { label, clip, fx, cost, stats, ...options };
}
function shot(label, clip, fx, cost, stats, pattern, speed, options = {}) {
  return strike(label, clip, fx, cost, stats, { shot: true, pattern, speed, ...options });
}
// The gap is the time in seconds between hits. Saving the strongest push
// for the final hit can keep the rival within reach throughout a chain.
const chain = (hits, gap, endPush, endLift) => ({ hits, gap, endPush, endLift });
const styles = {
  // Barks and honks can travel at different heights. Watch the windup.
  winstony: {
    DFJ: shot('Hush Ripple', 'silent', 'wave', 25, [.16,.55,6.2,10,.3,2,1.1], 'straight', 6.6, { low: true }),
    DFK: strike('Marsh Stride', 'peek', 'rush', 25, [.19,.58,2.1,13,.36,4,3.6], { drive: 6.2, high: true }),
    DBJ: strike('Beak Beats', 'echo', 'claw', 0, [.105,.44,1.85,5,.24,.28,0], { ...chain(2,.13,2.5,1.9), high: true }),
    DBK: strike('Perch Retreat', 'observe', 'veil', 25, [.29,.65,2.68,13,.43,1,4.6], { retreat: .12, counter: .21 }),
    BFI: strike('Bird Blind', 'honk', 'spark', 25, [.175,.61,2.87,9,.47,-.92,0], { duck: true, high: true }),
    FDFK: strike('Heron Flight', 'loud', 'lift', 50, [.22,.77,2.16,16,.49,3,5.1], { hop: 3.55, drive: 5.4, tall: true }),
    BDFL: strike('Event Horizon', 'nova', 'crush', 75, [.38,.98,3.19,8,.32,-1.45,0], { ...chain(3,.15,6.9,5.6), armor: .24 }),
    BDFO: shot('Binary Honk', 'echo', 'wave', 75, [.225,.92,8.2,11,.38,1.5,2.8], 'wave', 8.35, chain(2,.23,6.5,3)),
  },
  emmy: {
    DFJ: shot('Sugar Spiral', 'prism', 'comet', 25, [.18,.57,7.7,10,.26,2.4,3.1], 'bounce', 6.43),
    DFK: strike('Pixie Skim', 'skip', 'rush', 25, [.154,.52,1.59,11,.28,3.8,2], { low: true, drive: 9.2, duck: true }),
    DBJ: strike('Neon Nudge', 'jab', 'spark', 0, [.097,.36,1.64,8,.26,1.22,0], { drive: 2.64 }),
    DBK: strike('Afterimage', 'mirage', 'veil', 25, [.28,.6,1.93,12,.36,2.7,3.5], { retreat: .11, drive: 6.75, duck: true }),
    BFI: strike('Kaleido Kick', 'rebound', 'spin', 50, [.147,.62,1.88,9,.28,.2,0], { hop: 2.82, drive: 4.4, ...chain(2,.18,5.65,4.6) }),
    FDFK: strike('Aurora Flip', 'spring', 'spin', 50, [.187,.74,1.71,8,.27,.51,1.7], { hop: 5.35, drive: 6.6, tall: true, ...chain(2,.21,2.24,6.4) }),
    BDFL: strike('Disco Mirage', 'blitz', 'rush', 75, [.14,.89,1.53,6,.21,.56,0], { drive: 8.6, ...chain(4,.143,5.75,4.3) }),
    BDFO: shot('Candy Rain', 'prism', 'wave', 75, [.29,1.03,8.15,8,.22,.43,.8], 'bounce', 7.13, chain(3,.195,4.2,4.1)),
  },
  bender: {
    DFJ: shot('Question Mark', 'question', 'wave', 25, [.21,.56,7.6,9,.41,1.4,0], 'wave', 5.8),
    DFK: strike('Huh Again', 'rewind', 'claw', 25, [.135,.55,1.78,6,.27,.22,0], { drive: 5.2, ...chain(2,.163,3.3,2.7) }),
    DBJ: strike('Puzzled Paw', 'tilt', 'claw', 0, [.119,.41,1.8,7,.31,.1,0], { high: true }),
    DBK: strike('Wait a Sec', 'stun', 'veil', 25, [.33,.78,2.3,12,.58,.18,0], { counter: .28 }),
    BFI: strike('Record Scratch', 'question', 'spark', 25, [.17,.56,2.26,10,.39,-1.2,1.1], { tall: true }),
    FDFK: strike('Plot Twist', 'heavy', 'spin', 50, [.23,.72,2.04,17,.52,4.3,4], { drive: 5.9, hop: 3.15, armor: .18 }),
    BDFL: strike('Reality Check', 'rewind', 'crush', 75, [.27,.91,2.8,11,.48,-.83,1.6], { ...chain(2,.29,6.9,5.03), retreat: .085, drive: 3.63 }),
    BDFO: shot('Lost Signal', 'stun', 'comet', 75, [.42,.98,8.3,21,.71,.14,0], 'straight', 9.4, { high: true }),
  },
  kabosu: {
    DFJ: shot('Much Sunshine', 'wow', 'comet', 25, [.155,.57,7.9,10,.27,3.2,1.8], 'straight', 9.11, { high: true }),
    DFK: strike('Such Sprint', 'curl', 'rush', 25, [.185,.62,1.76,13,.32,5,3], { drive: 10.2, active: .15 }),
    DBJ: strike('Tiny Bonk', 'cross', 'spark', 0, [.102,.34,1.68,7,.265,1.2,1.2], { hop: 1.36 }),
    DBK: strike('Doge Dodge', 'curl', 'veil', 25, [.32,.7,1.83,13,.35,3.9,4.25], { retreat: .145, drive: 7.8, counter: .13 }),
    BFI: strike('Very Tail', 'orbit', 'spin', 25, [.22,.54,2.05,12,.34,4.64,2.07], { low: true, duck: true }),
    FDFK: strike('So Airborne', 'leap', 'lift', 50, [.24,.77,1.71,16,.52,1.57,6.61], { drive: 8.34, hop: 4.47, tall: true }),
    BDFL: strike('Moon Mission', 'orbit', 'spin', 75, [.21,.97,1.88,8,.34,.58,.7], { hop: 3.75, drive: 7.2, ...chain(3,.192,2.81,7.55) }),
    BDFO: shot('Wow Factor', 'wow', 'wave', 75, [.24,.82,7.91,11,.28,2.1,1.91], 'straight', 7.84, { low: true, ...chain(2,.21,5.7,3.8) }),
  },
  grumpy: {
    DFJ: shot('Cold Shoulder', 'glare', 'wave', 25, [.246,.68,7.21,12,.37,-1.86,0], 'straight', 5.55),
    DFK: strike('Move Over', 'heavy', 'rush', 25, [.225,.64,1.84,14,.35,6.1,1.88], { drive: 5.23, armor: .21 }),
    DBJ: strike('Curt Reply', 'slap', 'claw', 0, [.123,.45,1.73,9,.26,2.56,1.77], { duck: true }),
    DBK: strike('Closed Today', 'refuse', 'veil', 25, [.35,.79,2.16,14,.42,4.1,2.7], { counter: .32, low: true }),
    BFI: strike('Personal Space', 'vacuum', 'spark', 50, [.187,.72,2.66,16,.37,8.3,2.22], { fortify: true, armor: .18, tall: true }),
    FDFK: strike('Bad Landing', 'dive', 'crush', 50, [.37,.89,2.53,18,.45,3.42,4.75], { hop: 3.63, drive: 4.52, low: true }),
    BDFL: strike('Last Nerve', 'counter', 'veil', 75, [.41,.98,2.76,22,.61,6.75,4.72], { counter: .35, tall: true }),
    BDFO: shot('Silent Treatment', 'glare', 'comet', 75, [.311,.95,8.05,20,.57,5.3,2.65], 'straight', 6.66, { low: true }),
  },
  oatmeal: {
    DFJ: shot('Soap Suds', 'snap', 'comet', 25, [.141,.61,6.91,5,.195,.11,0], 'bounce', 5.7, chain(2,.152,2.4,1.8)),
    DFK: strike('Pop Goes the Cat', 'pop', 'spark', 25, [.173,.54,1.85,12,.3,1.81,4.83], { drive: 4.55, hop: 2.42 }),
    DBJ: strike('Lip Smack', 'snap', 'claw', 0, [.081,.333,1.56,6,.268,-.71,0], { high: true }),
    DBK: strike('Bubble Wrap', 'bubble', 'veil', 25, [.26,.659,2.11,12,.43,2.3,3.54], { armor: .249, fortify: true }),
    BFI: strike('Bass Drop', 'chorus', 'crush', 25, [.27,.65,2.74,13,.29,4.6,3.12], { low: true }),
    FDFK: strike('Bottle Rocket', 'pop', 'lift', 50, [.167,.62,1.93,9,.28,.53,2.5], { drive: 4.62, hop: 4.67, tall: true, ...chain(2,.2,3.1,6.71) }),
    BDFL: strike('Bubble Bath', 'chorus', 'spin', 75, [.17,.96,2.38,5,.22,.45,.65], { ...chain(5,.137,4.23,5.61), drive: 2.56 }),
    BDFO: shot('Pop Symphony', 'bubble', 'wave', 75, [.19,1.04,7.99,6,.185,.35,0], 'wave', 7.25, chain(4,.171,4.7,4.34)),
  },
  moo: {
    DFJ: shot('River Pebble', 'chomp', 'wave', 25, [.226,.64,6.7,12,.29,4.57,2.42], 'bounce', 7.07),
    DFK: strike('Hip Check', 'skid', 'rush', 25, [.207,.61,1.98,14,.332,5.8,2.7], { drive: 7.35, low: true }),
    DBJ: strike('Ankle Nibble', 'chomp', 'claw', 0, [.115,.39,1.51,8,.28,-.35,0], { low: true, duck: true }),
    DBK: strike('Mudslide', 'skid', 'crush', 25, [.278,.69,2.18,13,.42,4,3.55], { retreat: .105, drive: 6.7, low: true }),
    BFI: strike('Wobble Wall', 'rush', 'veil', 25, [.245,.71,1.96,13,.42,3.1,4.88], { armor: .31, fortify: true, drive: 3.41 }),
    FDFK: strike('Water Spout', 'quake', 'lift', 50, [.284,.82,2.41,17,.48,3.2,6.88], { tall: true, drive: 4.11, hop: 2.9 }),
    BDFL: strike('Cannonball', 'quake', 'crush', 75, [.495,1.06,2.99,24,.46,7.12,4.66], { hop: 5.1, armor: .32, drive: 5.71, low: true }),
    BDFO: shot('Flash Flood', 'rush', 'wave', 75, [.39,1.17,8.4,12,.38,.83,1.4], 'straight', 5.88, { ...chain(2,.241,7.35,3.9), low: true }),
  },
  pesto: {
    DFJ: shot('Skating Fish', 'slide', 'comet', 25, [.19,.62,7.35,11,.29,4.33,1.7], 'straight', 8.94, { low: true }),
    DFK: strike('Pack Ice', 'slide', 'rush', 25, [.234,.7,1.81,14,.39,4.67,3.5], { drive: 8.13, armor: .14 }),
    DBJ: strike('Fin Slap', 'flap', 'claw', 0, [.129,.4,1.92,8,.276,1.65,2.36], { high: true }),
    DBK: strike('Snowplow', 'slam', 'crush', 25, [.318,.74,2.2,14,.429,2,5.2], { retreat: .1, drive: 4.74, armor: .21 }),
    BFI: strike('Polar Vortex', 'avalanche', 'spin', 50, [.219,.79,2.47,6,.3,-1.06,0], { ...chain(3,.166,2.6,5.09), tall: true }),
    FDFK: strike('Flight School', 'flap', 'lift', 50, [.269,.8,2.27,18,.54,4.09,5.59], { hop: 4.45, drive: 5.08, tall: true }),
    BDFL: strike('Glacier Split', 'avalanche', 'crush', 75, [.31,1.03,3.09,12,.34,.75,1.35], { ...chain(2,.29,5.55,6.2), armor: .25 }),
    BDFO: shot('Arctic Front', 'flap', 'wave', 75, [.28,.98,8.54,8,.29,1,1.35], 'wave', 8.02, chain(3,.187,4.78,3.19)),
  },
  micky: {
    DFJ: shot('Kitten Whistle', 'meow', 'wave', 25, [.137,.49,7.95,9,.31,2.67,1.3], 'straight', 10, { high: true }),
    DFK: strike('Loaf Convoy', 'tank', 'rush', 25, [.266,.68,1.98,14,.39,4.87,2.9], { armor: .32, drive: 5.8 }),
    DBJ: strike('Biscuits', 'bonk', 'claw', 0, [.112,.464,1.77,5,.23,.25,0], chain(2,.151,1.77,1.31)),
    DBK: strike('Tuck and Bump', 'fort', 'veil', 25, [.317,.77,1.89,13,.45,3.22,4.6], { duck: true, armor: .29, fortify: true }),
    BFI: strike('Motor Purr', 'roar', 'spark', 50, [.242,.68,2.71,8,.26,-1.62,0], { ...chain(2,.175,1.59,3.62), counter: .2 }),
    FDFK: strike('Tank Takeoff', 'ram', 'lift', 50, [.284,.784,2.22,18,.49,3.89,5.73], { armor: .27, drive: 5.68, hop: 3.41, tall: true }),
    BDFL: strike('Saratoga Stomp', 'tank', 'crush', 75, [.36,.94,3.53,23,.6,5.18,6.6], { armor: .41, low: true }),
    BDFO: shot('Little Voice, Big Echo', 'meow', 'wave', 75, [.25,.885,8.65,11,.32,1.33,1.73], 'wave', 9.12, chain(2,.242,6.7,4.75)),
  },
  enzo: {
    DFJ: shot('Gold Rush', 'woof', 'comet', 25, [.174,.6,7.29,11,.31,2.88,1.5], 'bounce', 8.49),
    DFK: strike('Welcome Home', 'zoomies', 'rush', 25, [.207,.65,1.73,12,.365,4.22,3.86], { drive: 8.19, hop: 2.05 }),
    DBJ: strike('Wet Nose', 'offer', 'spark', 0, [.115,.39,1.83,7,.31,-.28,0], { drive: 1.37 }),
    DBK: strike('Stay', 'plead', 'veil', 25, [.329,.72,2.15,12,.438,1.08,1.5], { counter: .27, duck: true }),
    BFI: strike('Big Sigh', 'woof', 'crush', 25, [.208,.655,2.87,11,.304,6.2,1.5], { high: true }),
    FDFK: strike('Dock Jump', 'zoomies', 'lift', 50, [.306,.86,1.99,18,.46,5.93,4.3], { drive: 7.49, hop: 5.17, tall: true }),
    BDFL: strike('Bear Hug', 'offer', 'claw', 75, [.248,.9,2.08,12,.4,-1.71,.5], { drive: 4.22, armor: .19, ...chain(2,.283,4.8,6.4) }),
    BDFO: shot('Bay Breeze', 'woof', 'wave', 75, [.302,.896,8.45,21,.44,8.8,3.7], 'straight', 7.87),
  },
  kitty: {
    DFJ: shot('Syncopation', 'groove', 'wave', 25, [.162,.58,7.45,10,.3,3.18,2.19], 'wave', 8.66),
    DFK: strike('Two Step', 'shuffle', 'rush', 25, [.159,.63,1.82,7,.25,.36,0], { drive: 5.25, ...chain(2,.197,3.68,2.55) }),
    DBJ: strike('Jazz Paws', 'flurry', 'claw', 0, [.097,.42,1.6,4,.214,.22,0], chain(2,.14,1.19,2.91)),
    DBK: strike('Moonwalk', 'shuffle', 'spin', 25, [.315,.691,2.13,13,.42,4.56,2.04], { retreat: .164, drive: 5.88, low: true }),
    BFI: strike('Freeze Frame', 'dance', 'veil', 50, [.26,.77,2.62,14,.63,.02,0], { counter: .235, high: true }),
    FDFK: strike('Kick Change', 'groove', 'spin', 50, [.196,.7,2.01,9,.24,.41,1.8], { hop: 3.92, drive: 4.38, ...chain(2,.175,4.01,5.3) }),
    BDFL: strike('Encore', 'disco', 'spark', 75, [.168,1.023,2.08,6,.235,.2,0], { drive: 3.74, ...chain(4,.19,6.14,6.16) }),
    BDFO: shot('Key Change', 'dance', 'comet', 75, [.226,.94,8.71,8,.257,.56,1.3], 'straight', 8.93, { high: true, ...chain(3,.164,5.7,2.1) }),
  },
  rumi: {
    DFJ: shot('Treat Trail', 'biscuit', 'comet', 25, [.203,.58,7.3,11,.33,-1.55,1.5], 'bounce', 7.68),
    DFK: strike('Play Bow', 'tug', 'rush', 25, [.234,.594,1.73,12,.32,2.46,3.66], { duck: true, low: true, drive: 7.15 }),
    DBJ: strike('Velcro Pup', 'cling', 'claw', 0, [.138,.414,1.65,8,.32,-1.68,0], { drive: 2.33 }),
    DBK: strike('Stuffy Shield', 'tug', 'veil', 25, [.255,.631,2.43,12,.4,2.02,4.41], { armor: .24, fortify: true, retreat: .07 }),
    BFI: strike('Pretty Please', 'cling', 'spark', 25, [.225,.61,2.56,11,.46,-2.85,1.8], { counter: .19 }),
    FDFK: strike('Pick Me First', 'dexter', 'lift', 50, [.235,.713,1.79,16,.535,1.37,6.83], { drive: 6.47, hop: 4.75, tall: true }),
    BDFL: strike('Rug Wrestle', 'dexter', 'spin', 75, [.183,.939,1.823,8,.32,-.51,1], { ...chain(3,.215,5.22,5.73), drive: 5.92, hop: 2.3 }),
    BDFO: shot('Starry Eyes', 'lasers', 'comet', 75, [.229,.86,8.38,11,.33,1.6,2.07], 'straight', 10.8, chain(2,.199,6.48,4.6)),
  },
  barkleigh: {
    DFJ: shot('Acorn Skip', 'fetch', 'comet', 25, [.143,.527,7.12,10,.29,3.88,2.38], 'bounce', 9.66),
    DFK: strike('Park Patrol', 'stampede', 'rush', 25, [.201,.6,1.87,13,.347,5.16,3.17], { drive: 8.56, high: true }),
    DBJ: strike('Rope Shake', 'chew', 'claw', 0, [.108,.458,1.71,5,.236,-.58,0], chain(2,.129,2.38,1.66)),
    DBK: strike('Paws Off', 'yap', 'veil', 25, [.258,.65,2.68,12,.361,5.35,2.44], { counter: .224, retreat: .1 }),
    BFI: strike('Doorbell Duet', 'yap', 'spark', 25, [.154,.639,2.413,6,.26,.44,0], { ...chain(2,.23,4.41,2.66), tall: true }),
    FDFK: strike('Tree Scramble', 'squirrel', 'lift', 50, [.175,.68,1.81,9,.32,.63,2.11], { hop: 4.64, drive: 5.84, tall: true, ...chain(2,.175,2.37,6.78) }),
    BDFL: strike('Backyard Blitz', 'stampede', 'rush', 75, [.195,.956,2,8,.32,.48,1.25], { armor: .213, drive: 7.61, ...chain(3,.203,7.55,4.12) }),
    BDFO: shot('Acorn Avalanche', 'squirrel', 'comet', 75, [.259,1.024,8.48,8,.3,.73,.7], 'bounce', 9.12, chain(3,.216,6.81,3.68)),
  },
  badger: {
    DFJ: shot('Honeycomb Hop', 'gravel', 'comet', 25, [.198,.667,7.23,12,.27,2.43,2.13], 'bounce', 6.91),
    DFK: strike('Burrow Break', 'tunnel', 'rush', 25, [.244,.632,1.742,13,.31,3.79,2.41], { drive: 8.36, duck: true, low: true }),
    DBJ: strike('Den Digger', 'scrabble', 'claw', 0, [.115,.42,1.89,5,.218,.36,0], { ...chain(2,.14,2.18,2.33), low: true }),
    DBK: strike('Loose Skin', 'houdini', 'veil', 25, [.29,.68,2.53,12,.4,5.49,3.27], { counter: .255, retreat: .087 }),
    BFI: strike('Hive Dive', 'roll', 'rush', 25, [.196,.637,1.78,13,.36,4.83,1.4], { drive: 6.88, hop: 3.2, armor: .153 }),
    FDFK: strike('Fence Vault', 'heavy', 'lift', 50, [.265,.77,1.83,17,.46,4.27,5.48], { hop: 5.36, drive: 7.08, tall: true }),
    BDFL: strike('No Fences', 'tunnel', 'crush', 75, [.344,.963,2.81,22,.57,3.09,6.33], { armor: .37, fortify: true, drive: 3.36 }),
    BDFO: shot('Bee Line', 'scrabble', 'wave', 75, [.196,.985,8.39,6,.23,.3,0], 'wave', 10.14, chain(4,.163,6.12,4.48)),
  },
  harambe: {
    DFJ: shot('Leaf Cutter', 'melon', 'comet', 25, [.205,.652,7.66,12,.33,3.73,1.24], 'wave', 8.37, { high: true }),
    DFK: strike('Knuckle Run', 'shoulder', 'rush', 25, [.292,.76,2.04,14,.407,5.58,2.74], { drive: 6.76, armor: .246 }),
    DBJ: strike('Long Reach', 'knuckle', 'claw', 0, [.143,.463,2.22,8,.29,-1.81,0], { high: true }),
    DBK: strike('Hold Your Ground', 'drum', 'veil', 25, [.38,.743,2.31,14,.42,4.74,3.38], { fortify: true, armor: .36 }),
    BFI: strike('Quiet Thunder', 'tremor', 'crush', 50, [.289,.82,3.14,9,.31,.12,1.28], { ...chain(2,.265,3.8,4.69), low: true }),
    FDFK: strike('Canopy Crash', 'heavy', 'crush', 50, [.411,.926,2.5,18,.465,5.11,4.25], { hop: 4.33, drive: 4.7, armor: .255 }),
    BDFL: strike('Forest King', 'drum', 'spark', 75, [.284,1.026,3.41,8,.33,-.78,1.04], { ...chain(3,.21,7.77,5.4), tall: true }),
    BDFO: shot('Valley Echo', 'drum', 'wave', 75, [.342,1.08,8.7,12,.327,1.81,.57], 'straight', 7.4, chain(2,.32,6.82,4.94)),
  },
  punch: {
    DFJ: shot('Tangerine Dream', 'fruit', 'comet', 25, [.134,.504,6.98,9,.343,1.61,2], 'bounce', 8.34),
    DFK: strike('Troop Dash', 'perch', 'rush', 25, [.151,.557,1.795,11,.337,3.78,3.26], { drive: 9.95, hop: 2.66 }),
    DBJ: strike('Pocket Hug', 'blanket', 'claw', 0, [.106,.372,1.744,7,.296,-1.22,0], { duck: true }),
    DBK: strike('Blanket Hideout', 'plush', 'veil', 25, [.301,.717,2.35,12,.38,2.33,4.2], { duck: true, retreat: .12, drive: 5.43 }),
    BFI: strike('Tiny Acrobat', 'perch', 'spin', 25, [.162,.653,1.85,6,.283,.17,1.53], { drive: 3.77, ...chain(2,.234,2.83,4.51) }),
    FDFK: strike('Vine Swing', 'parade', 'lift', 50, [.187,.69,1.9,9,.313,.4,2.25], { tall: true, hop: 4.87, drive: 6.67, ...chain(2,.189,2.13,6.96) }),
    BDFL: strike('Best Friends', 'plush', 'spin', 75, [.22,.886,2.23,11,.324,.01,.6], { hop: 3.7, drive: 6.29, ...chain(2,.263,5.88,5.67) }),
    BDFO: shot('Orange Orbit', 'fruit', 'wave', 75, [.204,.985,8.31,8,.253,.42,1.14], 'wave', 7.85, chain(3,.207,5.35,4.64)),
  },
};
// combat.js looks up attacks by name. Prefix the shared input slot with
// the pet ID so each fighter keeps a distinct entry for that command.
export const arts = pets.map(({ id, color }) => {
  // A new community rig might have no species-specific clips yet.
  const entries = Object.entries(styles[id] ?? styles.bender);
  return Object.fromEntries(entries.map(([slot, spec]) => [
    slot, { name: id + '_' + slot, slot, color: parseInt(color.slice(1), 16), ...spec, ...(!styles[id] && { clip: spec.shot ? 'jab' : 'heavy' }) },
  ]));
});
export const artByName = new Map(arts.flatMap(kit =>
  Object.values(kit).map(art => [art.name, art]),
));
