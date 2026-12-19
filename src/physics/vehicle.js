// A small kart vehicle model shared by the player and the computer karts.
//
// The kart has a world-space velocity, a heading and a yaw rate. Each step:
// - the engine pushes along the heading, against drag that grows with speed
//   (so the kart builds up speed and settles at its top speed), plus rolling
//   resistance and brakes;
// - the tyres grip: sideways velocity dies away quickly (slowly while
//   drifting, so the kart slides);
// - steering follows a bicycle model: the turning radius grows with speed,
//   so braking tightens a turn, and the yaw rate eases towards its target.
// Collisions (walls, other karts) change the velocity and yaw rate directly.
// Each kart's tuning (race/karts.js) scales the shared constants.

import { kartSettings } from "../constants";

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

// The standard kart: no changes to the constants, and a mass of 1
export const STANDARD_TUNING = { topSpeed: 1, engine: 1, grip: 1, turnRadius: 1, mass: 1 };

export function createVehicle(heading = 0, tuning = STANDARD_TUNING) {
  return {
    vx: 0,
    vz: 0,
    heading,
    yawRate: 0,
    steer: 0, // smoothed steering, -1 (right) .. 1 (left)
    forwardSpeed: 0, // speed along the heading (negative when reversing)
    sideSpeed: 0, // sideways slide
    tuning,
  };
}

export function resetVehicle(vehicle, heading) {
  vehicle.vx = 0;
  vehicle.vz = 0;
  vehicle.heading = heading;
  vehicle.yawRate = 0;
  vehicle.steer = 0;
  vehicle.forwardSpeed = 0;
  vehicle.sideSpeed = 0;
}

// input: { throttle 0..1, brake bool, steer -1..1, drift -1|0|1, boost bool }
// surface: { offRoad bool }
export function stepVehicle(vehicle, input, dt, surface) {
  const s = kartSettings.vehicle;
  const t = vehicle.tuning;

  // Steering wheel moves at a limited rate
  const steerStep = s.steerRate * dt;
  vehicle.steer += clamp(input.steer - vehicle.steer, -steerStep, steerStep);

  const sin = Math.sin(vehicle.heading);
  const cos = Math.cos(vehicle.heading);
  // Forward is (-sin, -cos); right is (cos, -sin)
  let forward = -vehicle.vx * sin - vehicle.vz * cos;
  let side = vehicle.vx * cos - vehicle.vz * sin;

  // Longitudinal: engine against drag, rolling resistance, brakes
  const topSpeed = s.topSpeed * t.topSpeed * (surface.offRoad ? s.offRoadTopSpeed : 1) * (input.boost ? s.boostTopSpeed : 1);
  const engine = s.engineAccel * t.engine + (input.boost ? s.boostAccel : 0);
  let accel = input.throttle * engine;
  // Drag sized so that full throttle balances it exactly at top speed
  accel -= Math.sign(forward) * engine * (forward / topSpeed) ** 2;
  if (input.throttle === 0) accel -= Math.sign(forward) * s.rollingDecel;

  if (input.brake) {
    if (forward > 0.5) accel -= s.brakeDecel;
    else if (forward > -s.reverseSpeed) accel -= s.reverseAccel;
  }
  const before = forward;
  forward += accel * dt;
  // Resistance stops the kart; it does not push it backwards
  if (!input.brake && input.throttle === 0 && Math.sign(forward) !== Math.sign(before)) forward = 0;

  // Lateral: tyre grip removes sideways speed (less grip off the road and while drifting).
  // The tyres turn most of that momentum along the kart instead of scrubbing it
  // all off, so a long drift costs a little speed rather than a third of it.
  const grip = (input.drift ? s.driftGrip : s.grip) * t.grip * (surface.offRoad ? s.offRoadGrip : 1);
  const sideBefore = side;
  side *= Math.exp(-grip * dt);
  if (forward > 0) {
    const redirect = input.drift ? s.driftRedirect : s.gripRedirect;
    forward = Math.sqrt(forward * forward + redirect * (sideBefore * sideBefore - side * side));
  }

  // Yaw: bicycle model, radius grows with speed (tight when slow)
  let steering = vehicle.steer;
  if (input.drift) {
    // Drifting turns into the drift; steering tightens or widens it
    steering = input.drift * (s.driftTurn + s.driftSteer * vehicle.steer * input.drift);
  }
  const radius = Math.max(s.minTurnRadius, s.turnRadiusPerSpeed * t.turnRadius * Math.abs(forward));
  const targetYawRate = (forward / radius) * steering;
  vehicle.yawRate += (targetYawRate - vehicle.yawRate) * (1 - Math.exp(-s.yawResponse * dt));

  // Rebuild the world velocity, then turn
  vehicle.vx = -sin * forward + cos * side;
  vehicle.vz = -cos * forward - sin * side;
  vehicle.heading += vehicle.yawRate * dt;
  vehicle.forwardSpeed = forward;
  vehicle.sideSpeed = side;
}

// Bounce off a wall with horizontal normal (nx, nz) pointing back at the kart.
// side: where the front hit (-1 left corner, 0 centre, 1 right corner).
// Returns the impact speed (into the wall).
export function bounceOffWall(vehicle, nx, nz, side) {
  const c = kartSettings.collision;
  const into = vehicle.vx * nx + vehicle.vz * nz;
  if (into >= 0) return 0;
  const impact = -into;
  const vx = vehicle.vx;
  const vz = vehicle.vz;
  // The part into the wall bounces back a little; the rest is lost in the crash
  vehicle.vx -= (1 + c.restitution) * into * nx;
  vehicle.vz -= (1 + c.restitution) * into * nz;
  // Scraping along the wall costs speed in proportion to how hard the hit was
  const keep = Math.max(0, 1 - (c.scrapeFriction * impact) / kartSettings.vehicle.topSpeed);
  const normal = vehicle.vx * nx + vehicle.vz * nz;
  vehicle.vx = normal * nx + (vehicle.vx - normal * nx) * keep;
  vehicle.vz = normal * nz + (vehicle.vz - normal * nz) * keep;
  // Spin from the impulse at the contact point (torque = r x J): a corner hit
  // turns the nose towards that side; a centre hit does not spin.
  const sin = Math.sin(vehicle.heading);
  const cos = Math.cos(vehicle.heading);
  const rx = -sin * c.bumperRadius + cos * side * c.halfWidth;
  const rz = -cos * c.bumperRadius - sin * side * c.halfWidth;
  const jx = vehicle.vx - vx;
  const jz = vehicle.vz - vz;
  vehicle.yawRate += (rz * jx - rx * jz) * c.spinPerImpact;
  return impact;
}

// Collision between two karts. (nx, nz) is the unit vector from b's centre
// to a's. The lighter kart takes more of the hit. Returns the impact speed.
export function collideVehicles(a, b, nx, nz) {
  const c = kartSettings.collision;
  const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (closing >= 0) return 0;
  const inverseA = 1 / a.tuning.mass;
  const inverseB = 1 / b.tuning.mass;
  // Momentum exchange along the contact normal (equal masses: each takes half)
  const impulse = (-(1 + c.kartRestitution) * closing) / (inverseA + inverseB);
  a.vx += impulse * inverseA * nx;
  a.vz += impulse * inverseA * nz;
  b.vx -= impulse * inverseB * nx;
  b.vz -= impulse * inverseB * nz;
  // Rubbing sideways: friction at the contact slows the slide and spins both karts
  const tx = -nz;
  const tz = nx;
  const sliding = (a.vx - b.vx) * tx + (a.vz - b.vz) * tz;
  const friction = (-sliding * c.kartFriction) / (inverseA + inverseB);
  a.vx += friction * inverseA * tx;
  a.vz += friction * inverseA * tz;
  b.vx -= friction * inverseB * tx;
  b.vz -= friction * inverseB * tz;
  const spin = 2 * friction * c.kartRadius * c.spinPerImpact;
  a.yawRate += spin * inverseA;
  b.yawRate += spin * inverseB;
  return -closing;
}
