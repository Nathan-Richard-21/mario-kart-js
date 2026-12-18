// Many smoothing factors in this game were tuned as `rate * delta` per frame
// at 60 fps. That overshoots on slow frames (rate * delta > 1) and changes
// the feel with frame rate. This returns the factor that gives the same
// result as `rate / 60` per 60 fps frame, for any delta.
export const lerpFactor = (rate, delta) =>
  1 - Math.pow(Math.max(0, 1 - rate / 60), delta * 60);

// Splits a frame's time into equal physics steps no longer than `maxStep`.
// Frame time is capped at `maxFrameDelta`, so a long stall (e.g. a hidden
// tab) does not move the kart a huge distance in one go.
export const getSubSteps = (delta, maxStep, maxFrameDelta) => {
  const frameDelta = Math.min(Math.max(delta, 0), maxFrameDelta);
  const count = Math.max(1, Math.ceil(frameDelta / maxStep));
  return { count, step: frameDelta / count, frameDelta };
};
