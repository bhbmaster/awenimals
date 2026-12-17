// All speeds are in arena units / second. Keep the animal's own stride
// (walk) separate from impulses (vx) so steering can't erase a hit or dash.
export function gravity(p) {
  return 19.6 * (p.physics.gravity ?? 1);
}

export function steer(p, axis, planted, dt) {
  // The pose reads these short-lived weight transfers on the simulation
  // clock. A hit stop freezes both the footwork and the lean.
  const relax = Math.max(0, 1 - 24 * dt);
  p.brake *= relax;
  p.thrust *= relax;
  p.landing = Math.max(0, p.landing - dt * 6);
  if (p.stun || p.guard || p.charge || p.dash || planted) {
    p.walk = 0;
    return;
  }

  const speed = p.pet.speed;
  const control = p.y > 0 ? (p.physics.airControl ?? 1) : 1;
  // Attacks have authored reach and drive. Use their exact steer limits
  // immediately, including the tight air-jab window after a launcher.
  if (p.move || p.duck) {
    const rate = p.duck ? 0.33 : p.move.name === 'air' ? 0.9 : 0.24;
    p.walk = axis * speed * control * rate;
    return;
  }

  const target = axis * speed * control;
  const delta = target - p.walk;
  if (!delta) return;

  // Close most of the gap early, then let the paws settle. The constant
  // part reaches the exact target so neutral never slides indefinitely.
  const braking = p.walk * delta < 0;
  const grip = (p.physics.dash ?? 1) / (p.physics.weight ?? 1);
  // The last grounded push counts on takeoff. Above the floor steering
  // is weaker, and releasing the stick carries the jump farther than a stop.
  const rate = p.y > 0 ? (axis ? 12 * control : 4) : (braking ? 36 : 23) * grip;
  const step = (Math.abs(delta) + 0.2 * speed) * rate * dt;
  const next = Math.abs(delta) <= step ? target : p.walk + Math.sign(delta) * step;

  if (!p.y) {
    // Front paws brace into the old direction of travel, hind legs drive
    // the new one. Signed arena X lets either side backpedal correctly.
    const load = Math.min(1, Math.abs(next - p.walk) / (speed * dt * 27));
    if (braking) p.brake = Math.sign(p.walk) * load;
    else p.thrust = Math.sign(delta) * load;
  }
  p.walk = next;
}

// The same constant-acceleration arc times the flip and the actual leap.
// Return true only on first contact, including a landing exactly at zero.
export function advanceJump(p, dt) {
  if (p.y === 0 && p.vy === 0) return false;
  const wasAirborne = p.y > 0;
  const g = gravity(p);
  p.y += (p.vy - 0.5 * g * dt) * dt;
  p.vy -= g * dt;
  if (p.y > 0) return false;
  // Absorb the impact in the pose instead of bouncing or locking input.
  // Compression scales with the square root of impact energy, capped for
  // hard dives. Ignore the fraction of a tick spent below the floor.
  if (wasAirborne) {
    const speedSquared = Math.max(0, p.vy ** 2 + 2 * g * p.y);
    p.landing = Math.min(1, Math.sqrt(speedSquared * (p.physics.weight ?? 1)) / 8);
  }
  p.y = p.vy = p.flip = 0;
  p.airHop = true;
  return wasAirborne;
}
