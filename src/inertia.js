// The closed-form solution of a damped spring, with time measured in
// radians of its natural frequency. 0.6 damping leaves one small rebound.
// Keeping velocity per radian lets us give a quick pet and a heavy pet
// the same excursion without changing how long each takes to settle.
class Spring {
  x = 0;
  v = 0;

  step(t, impulse) {
    const x = this.x, v = this.v + impulse;
    if (!x && !v) return;
    const drag = Math.exp(-.6 * t);
    const c = drag * Math.cos(.8 * t), s = drag * Math.sin(.8 * t) / .8;
    this.x = x * c + (v + .6 * x) * s;
    this.v = v * c - (x + .6 * v) * s;
    if (Math.abs(this.x) + Math.abs(this.v) < .00001) this.x = this.v = 0;
  }
}

// The rig owns these five small springs. No time history, hit events or
// links to another fighter survive a pose change.
export class Inertia {
  chest = new Spring();
  hips = new Spring();
  nod = new Spring();
  sway = new Spring();
  lag = new Spring();
  speed = 0;
  landing = 0;

  constructor(pet, size) {
    // Low-slung animals settle more slowly. Short upright bodies have less
    // room to fold, especially under Emmy's shoulders and Pesto's flippers.
    const heavy = pet.id === 'moo' || pet.id === 'harambe';
    const upright = pet.id === 'emmy' || pet.id === 'pesto';
    this.rate = (heavy ? 28 : 35) / Math.sqrt(size * (pet.physics?.weight ?? 1));
    this.range = upright ? .65 : heavy ? .83 : 1;
    // The slimmer dog rigs keep their full-size heads (see loadPet).
    this.neck = pet.modelScale ? .56 : .64;
  }

  reset(speed, landing) {
    this.chest.x = this.chest.v = this.hips.x = this.hips.v = 0;
    this.nod.x = this.nod.v = this.sway.x = this.sway.v = this.lag.x = this.lag.v = 0;
    // Resuming under an existing load cannot produce another touchdown.
    this.speed = speed;
    this.landing = landing;
  }

  advance(dt, speed, landing) {
    // The landing meter decays over several simulation ticks. Only its
    // rising edge carries momentum. The neck follows the shoulders last.
    const t = dt * this.rate;
    const impact = 1.75 * this.range * Math.max(0, landing - this.landing);
    const drag = this.range * (this.speed - speed);
    this.landing = landing;
    this.speed = speed;
    this.chest.step(t, impact);
    this.hips.step(.72 * t, .88 * impact);
    this.nod.step(this.neck * t, impact);
    this.sway.step(t, drag);
    this.lag.step(this.neck * t, drag);
  }

  // Strike age comes from combat. Evaluate the impulse from the exact
  // contact time even when a display frame straddles the active frame.
  recovery(move, response = 1) {
    const t = (move.age - move.start) * this.rate * response;
    if (t <= 0) return 0;
    const power = move.name === 'jab' || move.name === 'cross' ? .55 : 1;
    return power * this.range * Math.exp(-.6 * t) * Math.sin(.8 * t) / .8;
  }
}
