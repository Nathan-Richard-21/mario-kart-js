import { trackPath } from "./trackPath";

// Boosts besides the drift mini-turbo: boost pads, the start boost and the
// slipstream. Durations and sizes are in constants.js (kartSettings).

// Boost pads added to the track (it has one of its own, the "ground speed"
// mesh near the finish): [path point, offset across the road (+ is right)].
// Each sits on a stretch with no sharp corner for ~60 units after it, so a
// boosted kart is not thrown into a wall.
const PADS = [
  [52, 0],
  [122, 3],
  [150, -4],
  [206, 3],
  [268, -3],
  [314, 0],
];

export const PAD_SIZE = { length: 6, width: 4 };

// Pad centres and directions in world space
export const boostPads = PADS.map(([at, lane]) => {
  const [px, pz] = trackPath[at];
  const [qx, qz] = trackPath[(at + 1) % trackPath.length];
  const length = Math.hypot(qx - px, qz - pz);
  const fx = (qx - px) / length; // forward along the road
  const fz = (qz - pz) / length;
  return {
    x: px - fz * lane, // right of forward is (-fz, fx)
    z: pz + fx * lane,
    fx,
    fz,
    yaw: Math.atan2(-fx, -fz), // as used for the karts' roots
  };
});

// Is a kart at (x, z) on one of the added pads?
export function isOnBoostPad(x, z) {
  for (const pad of boostPads) {
    const dx = x - pad.x;
    const dz = z - pad.z;
    const along = dx * pad.fx + dz * pad.fz;
    const across = -dx * pad.fz + dz * pad.fx;
    if (Math.abs(along) < PAD_SIZE.length / 2 && Math.abs(across) < PAD_SIZE.width / 2) return true;
  }
  return false;
}

// Is a kart in another kart's slipstream: close behind it, nearly in line,
// going the same way? `others` are karts as { x, z, vehicle }; the kart
// itself, if it is among them, is skipped (it is never ahead of itself).
export function isInSlipstream(x, z, heading, others, settings) {
  const fx = -Math.sin(heading);
  const fz = -Math.cos(heading);
  for (const other of others) {
    const dx = other.x - x;
    const dz = other.z - z;
    const ahead = dx * fx + dz * fz;
    if (ahead < settings.minDistance || ahead > settings.range) continue;
    const across = Math.abs(-dx * fz + dz * fx);
    if (across > settings.width) continue;
    // Facing the same way, so a kart coming the other way gives no slipstream
    if (Math.cos(other.vehicle.heading - heading) < 0.8) continue;
    return true;
  }
  return false;
}
