import { create } from "zustand";
import { KARTS } from "./race/karts";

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
  // Race setup, chosen before a race
  kart: KARTS[0].id, // see race/karts.js
  difficulty: "normal", // the computer drivers: "easy" | "normal" | "hard"
  laps: 3,
  opponents: 7, // computer karts in a regular race
});

export const RACE_OPTIONS = {
  difficulty: ["easy", "normal", "hard"],
  laps: [1, 3, 5],
  opponents: [3, 5, 7],
};

// Drops saved race choices that this version does not offer
const isValid = (key, value) =>
  key === "kart" ? KARTS.some((kart) => kart.id === value) : !RACE_OPTIONS[key] || RACE_OPTIONS[key].includes(value);

const load = () => {
  try {
    const { version, ...saved } = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
    // Saves from before "auto" existed always held a quality, even if the
    // player never chose one: start those on "auto" too, keeping the volume
    if (version !== 2) delete saved.quality;
    for (const key of Object.keys(saved)) if (!isValid(key, saved[key])) delete saved[key];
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
  // { kart, difficulty, laps, opponents }, any of them
  setRaceSetup: (setup) => {
    set(setup);
    save(get());
  },
}));

function save({ quality, volume, showFps, kart, difficulty, laps, opponents }) {
  try {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ version: 2, quality, volume, showFps, kart, difficulty, laps, opponents })
    );
  } catch {
    // Not saved: the settings still apply for this visit
  }
}
