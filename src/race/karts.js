// The karts to race with. They share the vehicle model (physics/vehicle.js);
// each kart's stats (1-5, 3 is the standard kart) scale its top speed,
// acceleration, grip and turning, and its weight in bumps with other karts.
// Every kart has the same 12 points, so none is simply better.
export const KARTS = [
  {
    id: "classic",
    name: "Classic",
    description: "The all-rounder",
    color: null, // the model's own paint (see models/paint.js for the others)
    swatch: "#f08a00", // the colour shown in the race setup
    helmet: "#ff5a36", // the driver's usual helmet
    stats: { speed: 3, acceleration: 3, handling: 3, weight: 3 },
  },
  {
    id: "bolt",
    name: "Bolt",
    description: "Fastest on the straights, slow to get going",
    color: "#2f7fe0",
    swatch: "#2f7fe0",
    helmet: "#f4f6fb",
    stats: { speed: 5, acceleration: 2, handling: 3, weight: 2 },
  },
  {
    id: "swift",
    name: "Swift",
    description: "Quick off the line, grips and turns tight, but light",
    color: "#3cc85a",
    swatch: "#3cc85a",
    helmet: "#ffd23f",
    stats: { speed: 2, acceleration: 4, handling: 5, weight: 1 },
  },
  {
    id: "titan",
    name: "Titan",
    description: "Heavy: pushes other karts aside, wide in the corners",
    color: "#8a4fd8",
    swatch: "#8a4fd8",
    helmet: "#2b2f3a",
    stats: { speed: 4, acceleration: 2, handling: 1, weight: 5 },
  },
];

// The computer karts' paint, in grid order
export const RACER_COLORS = ["#ff6b6b", "#5ab0ff", "#7dff6a", "#ffd23f", "#c77dff", "#ff9f43", "#3fffd2"];

export const STAT_NAMES = {
  speed: "Speed",
  acceleration: "Acceleration",
  handling: "Handling",
  weight: "Weight",
};

// What one stat point above or below the standard kart changes
const PER_POINT = {
  topSpeed: 0.025, // +2.5% top speed
  engine: 0.12, // +12% acceleration
  grip: 0.1, // +10% grip
  turnRadius: 0.05, // 5% tighter turns
  mass: 0.2, // 20% heavier
};

export const getKart = (id) => KARTS.find((kart) => kart.id === id) || KARTS[0];

// The vehicle model's multipliers for a kart (see createVehicle)
export function getKartTuning(kart) {
  const { speed, acceleration, handling, weight } = kart.stats;
  return {
    topSpeed: 1 + PER_POINT.topSpeed * (speed - 3),
    engine: 1 + PER_POINT.engine * (acceleration - 3),
    grip: 1 + PER_POINT.grip * (handling - 3),
    turnRadius: 1 - PER_POINT.turnRadius * (handling - 3),
    mass: 1 + PER_POINT.mass * (weight - 3),
  };
}
