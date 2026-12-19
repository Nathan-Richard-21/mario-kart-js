// Time Trial ghost: the best lap, recorded as samples of the player's
// position and replayed as a see-through kart. Kept in the browser.

// v2: recorded with the vehicle physics (earlier ghosts were faster)
const GHOST_KEY = "kart-racer-ghost-v2";
export const SAMPLE_INTERVAL = 100; // ms of lap time between samples

export function loadGhost() {
  try {
    const ghost = JSON.parse(localStorage.getItem(GHOST_KEY));
    return ghost && Array.isArray(ghost.samples) && ghost.samples.length > 1 ? ghost : null;
  } catch {
    return null;
  }
}

export function saveGhost(ghost) {
  try {
    localStorage.setItem(GHOST_KEY, JSON.stringify(ghost));
  } catch {
    // Not saved: the ghost still replays for this visit
  }
}

// Records one lap: call add() every frame with the lap time.
export function createGhostRecorder() {
  let samples = [];
  let nextTime = 0;
  return {
    reset() {
      samples = [];
      nextTime = 0;
    },
    add(lapTime, position, yaw) {
      if (lapTime < nextTime) return;
      samples.push([
        Math.round(lapTime),
        +position.x.toFixed(2),
        +position.y.toFixed(2),
        +position.z.toFixed(2),
        +yaw.toFixed(3),
      ]);
      nextTime = lapTime + SAMPLE_INTERVAL;
    },
    finish(lapTime) {
      return { lapTime, samples };
    },
  };
}

// Position and yaw of the ghost at a lap time, between two samples
export function sampleGhost(ghost, lapTime, out) {
  const { samples } = ghost;
  const i = Math.min(Math.floor(lapTime / SAMPLE_INTERVAL), samples.length - 2);
  if (i < 0) return null;
  const a = samples[i];
  const b = samples[i + 1];
  const t = Math.min(Math.max((lapTime - a[0]) / Math.max(b[0] - a[0], 1), 0), 1);
  let turn = b[4] - a[4];
  if (turn > Math.PI) turn -= Math.PI * 2;
  if (turn < -Math.PI) turn += Math.PI * 2;
  out.x = a[1] + (b[1] - a[1]) * t;
  out.y = a[2] + (b[2] - a[2]) * t;
  out.z = a[3] + (b[3] - a[3]) * t;
  out.yaw = a[4] + turn * t;
  out.done = lapTime > samples[samples.length - 1][0];
  return out;
}
