import { create } from "zustand";

const SETTINGS_KEY = "kart-racer-settings";

const isTouchDevice = () =>
  typeof window !== "undefined" &&
  ("ontouchstart" in window || navigator.maxTouchPoints > 0);

// Touch devices (phones, tablets) start on low quality: shadows, bloom and
// confetti cost ~40% of the frame time.
const defaults = () => ({
  quality: isTouchDevice() ? "low" : "high", // "high" | "low"
  volume: 0.8, // 0..1, applied to music, sound effects and the engine
});

const load = () => {
  try {
    return { ...defaults(), ...JSON.parse(localStorage.getItem(SETTINGS_KEY)) };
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
}));

function save({ quality, volume }) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ quality, volume }));
  } catch {
    // Not saved: the settings still apply for this visit
  }
}
