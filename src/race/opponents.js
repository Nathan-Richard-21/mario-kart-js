import { trackPath } from "./trackPath";
import { createProgressTracker, getLap, getPathPose } from "./progress";
import { kartSettings } from "../constants";
import { bounceOffWall, collideVehicles, createVehicle, resetVehicle, stepVehicle } from "../physics/vehicle";
import { castDown, getGroundMeshes } from "../physics/ground";
import { sweepForWall } from "../physics/collision";
import { KARTS, getKartTuning } from "./karts";
import { isInSlipstream, isOnBoostPad } from "./boosts";
import { Vector3 } from "three";

// Computer-driven karts. Each one drives the same vehicle model as the
// player: it steers towards a point ahead on its lane of the track path,
// brakes for corners it cannot take at its current speed, moves over to pass
// a kart in front, and bounces off walls and other karts. Progress is counted
// in path points, like the player's.

const COUNT = trackPath.length;

const settings = {
  catchUpRange: 25, // path points (~100 units) before speeds are adjusted
  laneSwing: 1.2, // how far a kart drifts within its lane
  maxLane: 6, // lanes stay this close to the centre line
  passOffset: 3, // how far a kart moves over to pass
  passLookAhead: 6, // path points (~24 units) ahead a kart starts moving over
  laneChangeSpeed: 4, // units/s sideways when changing lanes
  stuckTime: 2.5, // seconds nearly stopped before a kart is put back on the track
  maxStep: 1 / 60, // physics step for the computer karts
};

// Starting grid around the player (who starts at x 0, z 0, facing -z)
const GRID = [
  [-5, -16], [5, -12], [-5, -8], [5, -4], [-5, 4], [5, 8], [-5, 12],
];

// How the computer drivers race at each difficulty: the share of their top
// speed they aim for (from the front of the grid to the back), and how much
// faster they go when behind the player, or slower when ahead (catch-up), and
// how often they get the start boost
const DIFFICULTY = {
  easy: { skill: [0.88, 0.78], catchUp: 0.04, startChance: 0.25 },
  normal: { skill: [0.97, 0.86], catchUp: 0.06, startChance: 0.45 },
  hard: { skill: [1, 0.94], catchUp: 0.08, startChance: 0.7 },
};

// The computer drivers, in grid order
export const RACER_NAMES = ["Nova", "Blaze", "Rook", "Pixel", "Viper", "Echo", "Dash"];

// Highest speed at which the kart can take each point of the path: the
// vehicle's turning radius grows with speed (radius = turnRadiusPerSpeed * v)
const cornerSpeeds = trackPath.map((_, i) => {
  const a = trackPath[(i - 2 + COUNT) % COUNT];
  const b = trackPath[i];
  const c = trackPath[(i + 2) % COUNT];
  const ab = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const bc = Math.hypot(c[0] - b[0], c[1] - b[1]);
  const ca = Math.hypot(a[0] - c[0], a[1] - c[1]);
  const area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
  const radius = area > 1e-6 ? (ab * bc * ca) / (4 * area) : Infinity;
  return (0.9 * radius) / kartSettings.vehicle.turnRadiusPerSpeed;
});

const wrap = (i) => ((i % COUNT) + COUNT) % COUNT;
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Point and direction on the path at a fractional progress
function samplePath(progress) {
  const i = Math.floor(progress);
  const t = progress - i;
  const p = trackPath[wrap(i)];
  const q = trackPath[wrap(i + 1)];
  const dx = q[0] - p[0];
  const dz = q[1] - p[1];
  const length = Math.hypot(dx, dz) || 1;
  return { x: p[0] + dx * t, z: p[1] + dz * t, dx: dx / length, dz: dz / length };
}

export function createOpponents(count = GRID.length, difficulty = "normal") {
  const level = DIFFICULTY[difficulty] || DIFFICULTY.normal;
  const [best, worst] = level.skill;
  return GRID.slice(0, count).map(([x, z], index) => ({
    index,
    name: RACER_NAMES[index],
    startX: x,
    startZ: z,
    skill: best + (worst - best) * (count > 1 ? index / (count - 1) : 0),
    catchUp: level.catchUp,
    startChance: level.startChance,
    phase: index * 1.7,
    // A mix of the karts the player can choose, each with its own stats
    vehicle: createVehicle(0, getKartTuning(KARTS[(index + 1) % KARTS.length])),
    tracker: createProgressTracker(),
    progress: 0,
    lane: x,
    surface: "ground",
    x,
    y: 0,
    z,
    stuckTime: 0,
    turbo: 0, // seconds of boost left (pads, start boost, slipstream)
    slipstreamCharge: 0,
    finished: false,
    finishTime: null,
  }));
}

export function resetOpponents(opponents) {
  for (const kart of opponents) {
    resetVehicle(kart.vehicle, 0);
    kart.tracker.reset();
    kart.tracker.update(kart.startX, kart.startZ);
    kart.progress = kart.tracker.progress;
    kart.lane = kart.startX;
    kart.x = kart.startX;
    kart.y = 0;
    kart.z = kart.startZ;
    kart.stuckTime = 0;
    kart.turbo = 0;
    kart.slipstreamCharge = 0;
    kart.finished = false;
    kart.finishTime = null;
  }
}

// The start of the race: like the player, a computer driver can get away
// with the start boost
export function launchOpponents(opponents) {
  for (const kart of opponents) {
    if (Math.random() < kart.startChance) kart.turbo = kartSettings.startBoost.duration;
  }
}

const direction = new Vector3();
const position = new Vector3();

// The AI's controls for this frame. `others` are the other karts as
// { progress, lane } (the player included).
function drive(kart, others, playerProgress, time, delta) {
  const v = kart.vehicle;
  const speed = Math.max(v.forwardSpeed, 0);

  // Lane: drifts gently; moves over when a kart is close ahead in the same lane
  let lane = kart.startX + settings.laneSwing * Math.sin(time * 0.4 + kart.phase);
  for (const other of others) {
    if (other === kart) continue;
    const gap = other.progress - kart.progress;
    if (gap > 0 && gap < settings.passLookAhead && Math.abs(other.lane - kart.lane) < 2.5) {
      lane = other.lane + (other.lane > 0 ? -settings.passOffset : settings.passOffset);
    }
  }
  const laneStep = settings.laneChangeSpeed * delta;
  kart.lane += Math.max(-laneStep, Math.min(laneStep, lane - kart.lane));
  kart.lane = Math.max(-settings.maxLane, Math.min(settings.maxLane, kart.lane));

  // Steer towards a point ahead on the lane
  const ahead = samplePath(kart.progress + 2.5 + speed * 0.1);
  const targetX = ahead.x - ahead.dz * kart.lane;
  const targetZ = ahead.z + ahead.dx * kart.lane;
  const wanted = Math.atan2(-(targetX - kart.x), -(targetZ - kart.z));
  const steer = Math.max(-1, Math.min(1, wrapAngle(wanted - v.heading) * 2.5));

  // Speed: the slowest corner coming up (for this kart's turning), the kart's
  // skill and a gentle catch-up
  const tuning = v.tuning;
  let limit = Infinity;
  const from = Math.floor(kart.progress);
  for (let k = 0; k <= 6; k++) limit = Math.min(limit, cornerSpeeds[wrap(from + k)] / tuning.turnRadius);
  const gap = kart.progress - playerProgress;
  const catchUp = Math.max(-1, Math.min(1, -gap / settings.catchUpRange)) * kart.catchUp;
  const cruise = kart.finished ? 0.5 : kart.skill * (1 + catchUp);
  const boost = kart.turbo > 0;
  const boosted = boost ? kartSettings.vehicle.boostTopSpeed : 1;
  const target = Math.min(kartSettings.vehicle.topSpeed * tuning.topSpeed * cruise * boosted, limit);

  return {
    throttle: speed < target ? 1 : 0,
    brake: speed > target + 3,
    steer,
    drift: 0,
    boost,
  };
}

// Moves the kart by its velocity, bouncing off walls
function move(kart, meshes, dt) {
  const v = kart.vehicle;
  const dx = v.vx * dt;
  const dz = v.vz * dt;
  const distance = Math.hypot(dx, dz);
  if (distance < 1e-6) return;
  const c = kartSettings.collision;
  direction.set(dx / distance, 0, dz / distance);
  position.set(kart.x, 0, kart.z);
  const wall = sweepForWall(meshes, position, kart.y - kartSettings.ground.heightOffset + c.bumperHeight, direction, distance, c);
  const travel = wall ? Math.min(distance, Math.max(0, wall.distance - c.bumperRadius)) : distance;
  kart.x += direction.x * travel;
  kart.z += direction.z * travel;
  if (wall) bounceOffWall(v, wall.normal.x, wall.normal.z, wall.side);
}

// Boost pads and the slipstream, as for the player
function updateBoosts(kart, others, delta) {
  if (kart.surface.includes("speed") || isOnBoostPad(kart.x, kart.z)) {
    kart.turbo = Math.max(kart.turbo, kartSettings.boostPad.duration);
  }
  const slipstream = kartSettings.slipstream;
  const drafting =
    kart.vehicle.forwardSpeed > slipstream.minSpeed &&
    isInSlipstream(kart.x, kart.z, kart.vehicle.heading, others, slipstream);
  kart.slipstreamCharge = drafting ? kart.slipstreamCharge + delta : Math.max(0, kart.slipstreamCharge - 2 * delta);
  if (kart.slipstreamCharge >= slipstream.chargeTime) {
    kart.slipstreamCharge = 0;
    kart.turbo = Math.max(kart.turbo, slipstream.duration);
  }
  kart.turbo = Math.max(0, kart.turbo - delta);
}

// Puts a stuck kart back on its lane of the track, facing the right way
function respawn(kart) {
  const pose = getPathPose(kart.tracker.index);
  resetVehicle(kart.vehicle, pose.yaw);
  kart.x = pose.x + Math.cos(pose.yaw) * kart.lane;
  kart.z = pose.z - Math.sin(pose.yaw) * kart.lane;
  kart.stuckTime = 0;
}

// Moves every kart by delta seconds, then resolves collisions between all
// karts (the player's body included). raceTime is the race clock in ms.
export function updateOpponents(opponents, delta, context) {
  const { scene, player, playerProgress, totalLaps, raceTime, time } = context;
  const meshes = getGroundMeshes(scene);
  const steps = Math.max(1, Math.ceil(delta / settings.maxStep));
  const dt = delta / steps;

  // The player as a kart to pass and to slipstream: progress and lane
  // (sideways offset from the path), position and vehicle
  const others = [...opponents];
  if (player) {
    const here = samplePath(playerProgress);
    const lane = -(player.position.x - here.x) * here.dz + (player.position.z - here.z) * here.dx;
    others.push({ progress: playerProgress, lane, x: player.position.x, z: player.position.z, vehicle: player.vehicle });
  }

  for (const kart of opponents) {
    const input = drive(kart, others, playerProgress, time, delta);
    const offRoad = kart.surface.includes("dirt") || kart.surface.includes("grass");
    for (let i = 0; i < steps; i++) {
      stepVehicle(kart.vehicle, input, dt, { offRoad });
      if (meshes.length) move(kart, meshes, dt);
    }

    // Ground height and surface
    if (meshes.length) {
      const hit = castDown(meshes, kart.x, kart.y + 4, kart.z, 30);
      if (hit) {
        kart.y = hit.point.y + kartSettings.ground.heightOffset;
        kart.surface = hit.object.name;
      }
    }

    kart.progress = kart.tracker.update(kart.x, kart.z).progress;
    updateBoosts(kart, others, delta);

    kart.stuckTime = Math.abs(kart.vehicle.forwardSpeed) < 2 ? kart.stuckTime + delta : 0;
    if (kart.stuckTime > settings.stuckTime || kart.tracker.distanceFromPath > 45) respawn(kart);

    if (!kart.finished && getLap(kart.progress) > totalLaps) {
      kart.finished = true;
      kart.finishTime = raceTime;
    }
  }

  collideKarts(opponents, player);
}

// Every pair of karts closer than two kart radii is pushed apart (the
// lighter one further) and exchanges momentum (see collideVehicles). Hits on
// the player are reported through player.impact for the camera shake and sound.
function collideKarts(opponents, player) {
  const bodies = opponents.map((kart) => ({ kart, vehicle: kart.vehicle, pos: kart }));
  if (player) bodies.push({ vehicle: player.vehicle, pos: player.position, player });
  const minDistance = kartSettings.collision.kartRadius * 2;

  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const b = bodies[j];
      const dx = a.pos.x - b.pos.x;
      const dz = a.pos.z - b.pos.z;
      const distance = Math.hypot(dx, dz);
      if (distance >= minDistance || distance < 1e-4) continue;
      const nx = dx / distance;
      const nz = dz / distance;
      const inverseA = 1 / a.vehicle.tuning.mass;
      const inverseB = 1 / b.vehicle.tuning.mass;
      const push = (minDistance - distance) / (inverseA + inverseB);
      a.pos.x += nx * push * inverseA;
      a.pos.z += nz * push * inverseA;
      b.pos.x -= nx * push * inverseB;
      b.pos.z -= nz * push * inverseB;
      const impact = collideVehicles(a.vehicle, b.vehicle, nx, nz);
      const hit = a.player || b.player;
      if (hit) hit.impact = Math.max(hit.impact, impact);
    }
  }
}

// The player's place (1 = first): karts that have finished or are further
// along are ahead. Called until the player finishes; the place is then kept.
export function getPlayerPosition(opponents, playerProgress) {
  let ahead = 0;
  for (const kart of opponents) {
    if (kart.finished || kart.progress > playerProgress) ahead++;
  }
  return ahead + 1;
}
