import { trackPath, FINISH_PROGRESS } from "./trackPath";

const SEARCH_BEHIND = 6; // path points searched behind the last known point
const SEARCH_AHEAD = 10; // and ahead of it (a point is ~4 units)
const MAX_OFF_PATH = 45; // further than this from the path counts as off course (wide corners reach ~35)

// Follows a kart along the track path. `progress` counts path points driven
// in the right direction, including laps (it goes down when driving backwards),
// so shortcuts across the grass do not count: the search only looks a few
// points around where the kart was.
export function createProgressTracker(path = trackPath) {
  const count = path.length;
  const tracker = {
    progress: 0,
    index: 0,
    distanceFromPath: 0,
    reset() {
      tracker.progress = 0;
      tracker.index = 0;
      tracker.distanceFromPath = 0;
    },
    update(x, z) {
      let bestIndex = tracker.index;
      let bestDistance = Infinity;
      for (let k = -SEARCH_BEHIND; k <= SEARCH_AHEAD; k++) {
        const i = (tracker.index + k + count) % count;
        const dx = path[i][0] - x;
        const dz = path[i][1] - z;
        const d = dx * dx + dz * dz;
        if (d < bestDistance) {
          bestDistance = d;
          bestIndex = i;
        }
      }
      tracker.distanceFromPath = Math.sqrt(bestDistance);
      if (tracker.distanceFromPath > MAX_OFF_PATH) return tracker;

      // Signed number of points moved since last time (across the lap wrap too)
      const step = ((bestIndex - tracker.index + count + count / 2) % count) - count / 2;
      const whole = Math.round(tracker.progress - getFraction(tracker.progress)) + step;
      tracker.index = bestIndex;

      // Fraction along the segment to the next point, for smooth progress
      const next = path[(bestIndex + 1) % count];
      const sx = next[0] - path[bestIndex][0];
      const sz = next[1] - path[bestIndex][1];
      const along = ((x - path[bestIndex][0]) * sx + (z - path[bestIndex][1]) * sz) / (sx * sx + sz * sz);
      tracker.progress = whole + Math.min(Math.max(along, 0), 0.999);
      return tracker;
    },
  };
  return tracker;
}

const getFraction = (value) => value - Math.floor(value);

// Lap number for a progress value: 0 before the start line, 1 on the first lap.
export const getLap = (progress, count = trackPath.length) =>
  progress < FINISH_PROGRESS ? 0 : Math.floor((progress - FINISH_PROGRESS) / count) + 1;

// Position and facing (yaw, as used by the player root) at a path point.
export function getPathPose(index, path = trackPath) {
  const count = path.length;
  const i = ((Math.floor(index) % count) + count) % count;
  const point = path[i];
  const next = path[(i + 1) % count];
  return {
    x: point[0],
    z: point[1],
    yaw: Math.atan2(-(next[0] - point[0]), -(next[1] - point[1])),
  };
}

// Unit direction of the path at a point.
export function getPathDirection(index, path = trackPath) {
  const { yaw } = getPathPose(index, path);
  return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
}
