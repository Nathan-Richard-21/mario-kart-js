import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { useGameManager } from "../gameManager";
import { useGraphics } from "../graphics";
import { useSettings } from "../settings";

const SAMPLE_TIME = 1; // seconds of frames per frame-rate sample
const SLOW_FPS = 50; // below this the game cannot keep up (judder, missed frames)
const SMOOTH_FPS = 57; // above this there is time to spare
const SLOW_SAMPLES = 2; // samples in a row before lowering the graphics
const SMOOTH_SAMPLES = 5; // samples in a row before raising the resolution again
const SETTLE_TIME = 1.5; // seconds not measured after a change (shaders compile, buffers resize)
const MIN_RENDER_SCALE = 0.6;
const RENDER_SCALE_STEP = 0.1;

// Measures the frame rate during races and, on the "auto" graphics setting,
// lowers the graphics when the device cannot keep up: first the costly
// effects (shadows, bloom, ambient occlusion, confetti), then the render
// resolution. The resolution goes back up when there is time to spare; the
// effects stay off for the visit, because switching them makes every
// material compile again (a hitch). Also reads which graphics card the
// browser draws with, for the FPS display and the pause menu.
export function PerformanceGovernor() {
  const gl = useThree((state) => state.gl);
  const setDpr = useThree((state) => state.setDpr);
  const renderScale = useGraphics((state) => state.renderScale);
  const quality = useSettings((state) => state.quality);
  const sample = useRef({ frames: 0, time: 0, settle: SETTLE_TIME, slow: 0, smooth: 0 });

  useEffect(() => {
    const context = gl.getContext();
    let gpu = context.getParameter(context.RENDERER);
    // Chrome and Safari report a generic name here; the extension has the real one
    if (/^webkit webgl$/i.test(gpu)) {
      const info = context.getExtension("WEBGL_debug_renderer_info");
      if (info) gpu = context.getParameter(info.UNMASKED_RENDERER_WEBGL);
    }
    useGraphics.getState().setGpu(String(gpu || ""));
  }, [gl]);

  useEffect(() => {
    setDpr(renderScale);
  }, [renderScale, setDpr]);

  // A fixed choice (high or low) renders at full resolution
  useEffect(() => {
    if (quality !== "auto") useGraphics.getState().setRenderScale(1);
  }, [quality]);

  useFrame((_, delta) => {
    const s = sample.current;
    const game = useGameManager.getState();
    // Only races are measured: loading and menus are not representative
    const racing = (game.countdownRunning || game.gameStarted) && !game.gameOver && !game.paused;
    // A long stall (a hidden tab) is not a measurement either
    if (!racing || delta > 0.5) {
      s.frames = 0;
      s.time = 0;
      return;
    }
    if (s.settle > 0) {
      s.settle -= delta;
      return;
    }
    s.frames++;
    s.time += delta;
    if (s.time < SAMPLE_TIME) return;

    const fps = s.frames / s.time;
    s.frames = 0;
    s.time = 0;
    const graphics = useGraphics.getState();
    graphics.setFps(Math.round(fps));
    if (useSettings.getState().quality !== "auto") return;

    s.slow = fps < SLOW_FPS ? s.slow + 1 : 0;
    s.smooth = fps > SMOOTH_FPS ? s.smooth + 1 : 0;
    if (s.slow >= SLOW_SAMPLES) {
      if (graphics.autoQuality === "high") {
        graphics.setAutoQuality("low");
      } else if (graphics.renderScale > MIN_RENDER_SCALE) {
        graphics.setRenderScale(Math.max(MIN_RENDER_SCALE, +(graphics.renderScale - RENDER_SCALE_STEP).toFixed(2)));
      }
      s.slow = 0;
      s.settle = SETTLE_TIME;
    } else if (s.smooth >= SMOOTH_SAMPLES && graphics.renderScale < 1) {
      graphics.setRenderScale(Math.min(1, +(graphics.renderScale + RENDER_SCALE_STEP).toFixed(2)));
      s.smooth = 0;
      s.settle = SETTLE_TIME;
    }
  });

  return null;
}
