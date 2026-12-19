import { create } from "zustand";
import { isTouchDevice, useSettings } from "./settings";

// What the "auto" graphics setting has settled on, and what the game measured
// (see misc/PerformanceGovernor.jsx). Kept for the visit, not saved.
export const useGraphics = create((set) => ({
  // Phones and tablets start on low: shadows, bloom and ambient occlusion cost
  // about half of the frame time there
  autoQuality: isTouchDevice() ? "low" : "high", // "high" | "low"
  renderScale: 1, // the canvas's pixel ratio; lowered when even low cannot keep up
  fps: 0, // frames per second over the last second
  gpu: "", // the graphics card the browser draws with, when it says
  softwareRendering: false, // the browser draws without the graphics card
  setAutoQuality: (autoQuality) => set({ autoQuality }),
  setRenderScale: (renderScale) => set({ renderScale }),
  setFps: (fps) => set({ fps }),
  setGpu: (gpu) =>
    set({ gpu, softwareRendering: /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu) }),
}));

// The graphics in use: the player's choice, or what "auto" settled on
export const useQuality = () => {
  const quality = useSettings((state) => state.quality);
  const autoQuality = useGraphics((state) => state.autoQuality);
  return quality === "auto" ? autoQuality : quality;
};
