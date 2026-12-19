import { create } from "zustand";

const SETTINGS_KEY = "kart-racer-settings";

export const isTouchDevice = () =>
  typeof window !== "undefined" &&
  ("ontouchstart" in window || navigator.maxTouchPoints > 0);

// "auto" picks the graphics for the device and lowers them if the game cannot
// keep up (see misc/PerformanceGovernor.jsx); "high" and "low" are fixed.
const defaults = () => ({
  quality: "auto", // "auto" | "high" | "low"
  volume: 0.8, // 0..1, applied to music, sound effects and the engine
  showFps: false, // frame rate and graphics card in the corner of the race screen
});

const load = () => {
  try {
    const { version, ...saved } = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
    // Saves from before "auto" existed always held a quality, even if the
    // player never chose one: start those on "auto" too, keeping the volume
    if (version !== 2) delete saved.quality;
    return { ...defaults(), ...saved };
  } catch {
    return defaults();
  }
};

// Player settings, kept in the browser between visits.
export const useSettings = create((set, get) => ({
  ...load(),
  setQuality: (quality) => {
    set({ quality });
    save(get());
  },
  setVolume: (volume) => {
    set({ volume });
    save(get());
  },
  setShowFps: (showFps) => {
    set({ showFps });
    save(get());
  },
}));

function save({ quality, volume, showFps }) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ version: 2, quality, volume, showFps }));
  } catch {
    // Not saved: the settings still apply for this visit
  }
}
