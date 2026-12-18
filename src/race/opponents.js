import { trackPath } from "./trackPath";
import { getLap } from "./progress";

// Computer-driven karts. Each one follows the track path in its own lane,
// slows down for tight corners and keeps a gentle distance to the player
// (faster when far behind, slower when far ahead). Progress is counted in
// path points, like the player's.

const COUNT = trackPath.length;

const settings = {
  topSpeed: 30, // the player's top speed in regular mode
  skills: [0.97, 0.95, 0.93, 0.92, 0.9, 0.88, 0.86], // share of top speed, per kart
  acceleration: 18, // units/s²
  cornerGrip: 40, // lateral acceleration (units/s²) a kart takes in corners
  catchUpRange: 25, // path points (~100 units) before speeds are adjusted
  catchUp: 0.08, // up to 8% faster / slower
  laneSwing: 1.5, // how far a kart drifts within its lane
};

// Starting grid around the player (who starts at x 0, z 0, facing -z)
const GRID = [
  [-5, -16], [5, -12], [-5, -8], [5, -4], [-5, 4], [5, 8], [-5, 12],
];

// Radius of the path's curve at each point, and the speed it allows
const cornerSpeeds = trackPath.map((_, i) => {
  const a = trackPath[(i - 2 + COUNT) % COUNT];
  const b = trackPath[i];
  const c = trackPath[(i + 2) % COUNT];
  const ab = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const bc = Math.hypot(c[0] - b[0], c[1] - b[1]);
  const ca = Math.hypot(a[0] - c[0], a[1] - c[1]);
  const area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
  const radius = area > 1e-6 ? (ab * bc * ca) / (4 * area) : Infinity;
  return Math.sqrt(settings.cornerGrip * radius);
});

const wrap = (i) => ((i % COUNT) + COUNT) % COUNT;

// Point and direction on the path at a fractional progress
function samplePath(progress) {
  const i = Math.floor(progress);
  const t = progress - i;
  const p = trackPath[wrap(i)];
  const q = trackPath[wrap(i + 1)];
  const dx = q[0] - p[0];
  const dz = q[1] - p[1];
  const length = Math.hypot(dx, dz) || 1;
  return { x: p[0] + dx * t, z: p[1] + dz * t, dx: dx / length, dz: dz / length, length };
}

export function createOpponents(count = GRID.length) {
  return GRID.slice(0, count).map(([x, z], index) => ({
    index,
    startLane: x,
    startProgress: -z / 4, // the start straight runs along -z, one point every 4 units
    skill: settings.skills[index % settings.skills.length],
    phase: index * 1.7,
    progress: 0,
    speed: 0,
    lane: x,
    x,
    z,
    yaw: 0,
    finished: false,
    finishTime: null,
  }));
}

export function resetOpponents(opponents) {
  for (const kart of opponents) {
    kart.progress = kart.startProgress;
    kart.speed = 0;
    kart.lane = kart.startLane;
    kart.x = kart.startLane;
    kart.z = -kart.startProgress * 4;
    kart.yaw = 0;
    kart.finished = false;
    kart.finishTime = null;
  }
}

// Moves every kart by delta seconds. raceTime is the race clock in ms.
export function updateOpponents(opponents, delta, playerProgress, totalLaps, raceTime, time) {
  for (const kart of opponents) {
    // Corner speed: the slowest of the next few points
    const ahead = Math.floor(kart.progress);
    let limit = Infinity;
    for (let k = 0; k <= 4; k++) limit = Math.min(limit, cornerSpeeds[wrap(ahead + k)]);

    const gap = kart.progress - playerProgress;
    const catchUp = Math.max(-1, Math.min(1, -gap / settings.catchUpRange)) * settings.catchUp;
    const cruise = kart.finished ? 0.6 : kart.skill * (1 + catchUp);
    const target = Math.min(settings.topSpeed * cruise, limit);

    const change = target - kart.speed;
    const maxChange = settings.acceleration * delta;
    kart.speed += Math.max(-maxChange * 2, Math.min(maxChange, change));

    const here = samplePath(kart.progress);
    kart.progress += (kart.speed * delta) / here.length;

    // Lane: drifts gently around its starting lane, kept on the road
    kart.lane = Math.max(-6, Math.min(6, kart.startLane + settings.laneSwing * Math.sin(time * 0.4 + kart.phase)));
    const point = samplePath(kart.progress);
    const next = samplePath(kart.progress + 0.6);
    kart.x = point.x - point.dz * kart.lane;
    kart.z = point.z + point.dx * kart.lane;
    kart.yaw = Math.atan2(-next.dx, -next.dz);

    if (!kart.finished && getLap(kart.progress) > totalLaps) {
      kart.finished = true;
      kart.finishTime = raceTime;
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
