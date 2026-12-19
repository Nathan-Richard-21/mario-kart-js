import { addEffect } from "@react-three/fiber";

// The time between frames, taken from the display's frame timestamps (the
// time requestAnimationFrame passes in) rather than from when each frame's
// code starts to run, which is what useFrame's delta measures. The start time
// wobbles by a millisecond or two from frame to frame (other work in the
// browser), and moving the karts by that wobbly time while the screen shows
// frames at a steady rate makes the motion judder.
let lastTimestamp = null;
let frameDelta = 0;

addEffect((timestamp) => {
  const gap = lastTimestamp === null ? 0 : (timestamp - lastTimestamp) / 1000;
  lastTimestamp = timestamp;
  // After a pause in rendering (the game was closed, the tab hidden) the
  // gap means nothing: fall back to useFrame's delta for that frame
  frameDelta = gap > 0 && gap < 1 ? gap : 0;
});

// This frame's delta in seconds; `fallback` (useFrame's delta) when there is none
export const getFrameDelta = (fallback) => (frameDelta > 0 ? frameDelta : fallback);
