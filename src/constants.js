export const kartSettings = {
  speed: {
    min: -10,
    max: 30,
    default: 0,
    timeTrialSpeedFactor: 1.5, // Increase speed in time trial mode
  },
  ground: {
    heightOffset: 1.61, // the kart root sits this far above the ground (its height on the start line)
    probeHeight: 2.5, // ground rays start this far above the current ground level
    probeDistance: 8, // and look this far below it
    recoveryProbeHeight: 30, // fallback ray height if the kart is ever below the surface
    gravity: 30, // units/s² when the ground drops away
    climbDamping: 15, // how quickly the kart rises onto higher ground
    wheelProbeHeight: 1.5, // wheel rays start this far above the wheel
    wheelDropSpeed: 6, // max units/s a wheel drops to reach lower ground
  },
  collision: {
    bumperHeight: 0.6, // wall rays are cast this far above the ground
    bumperRadius: 1.3, // distance from the kart's centre to its front bumper
    halfWidth: 0.7, // corner rays are offset this far to each side
    maxWallNormalY: 0.6, // surfaces steeper than ~53° count as walls
    impactSpeedLoss: 0.7, // share of speed lost hitting a wall head-on
    scrubDamping: 3, // speed lost while scraping along a wall
    contactGraceTime: 0.3, // seconds a wall contact lasts, so scraping counts as one impact
  },
  offRoad: {
    speedFactor: 0.6, // top speed on dirt or grass, relative to the road
  },
  timestep: {
    maxStep: 1 / 120, // physics runs in steps no longer than this (seconds)
    maxFrameDelta: 0.25, // longer frames are capped (the game slows down only below 4 fps)
  },
  race: {
    opponents: 7, // computer karts in regular mode (8 racers with the player)
    kartRadius: 1.2, // karts closer than twice this bump each other
  },
  boostPad: {
    duration: 1.5, // seconds of turbo from driving over a boost pad
  },
  steering: {
    fullTurnSpeed: 12, // steering reaches full strength at this speed, so slowing down tightens turns
    turnStrength: 1.4, // regular mode; 1 would match the old top-speed turn rate
    timeTrialTurnStrength: 1.33, // keeps time trial's old top-speed turn rate
  },
  feel: {
    maxAcceleration: 35, // units/s², softens the launch (boosts are not limited)
    bodyLean: 0.6, // how far the body rolls out of a turn, at full steering and speed
    bodyPitch: 0.002, // radians of body pitch per unit/s² of acceleration
    maxBodyPitch: 0.08, // limit for the nose lifting or diving
    bodyDamping: 6, // how quickly lean and pitch follow
    speedFov: 8, // extra camera field of view (degrees) at top speed
    boostFov: 6, // extra field of view while boosting
    fovDamping: 4, // how quickly the field of view follows
  },

};

export const drifts = {
  level3: {
    name: "purple",
    threshold: 6,
    color: "#b100ff",
    nbParticles: 25,
    level: 3,
  },
    level2: {
    name: "yellow",
    threshold: 3,
    color: "#FFA22B",
    nbParticles: 5,
    level: 2,
  },
  level1: {
    name: "blue",
    threshold: 1,
    color: "#00ffff",
    nbParticles: 15,
    level: 1,
  },

};

const driftLevels = Object.values(drifts).sort(
  (a, b) => b.threshold - a.threshold
);

export const getDriftLevel = (power) => {
  for (const level of driftLevels) {
    if (power >= level.threshold) {
      return level;
    }
  }

  return {
    name: "none",
    threshold: 0,
    color: "#ffffff",
    nbParticles: 5,
    level: 0,
  };
};
