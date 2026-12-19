export const kartSettings = {
  speed: {
    max: 30, // top speed on the road, the same in both modes (see vehicle)
  },
  // The kart's vehicle model (src/physics/vehicle.js), shared by the player
  // and the computer karts
  vehicle: {
    topSpeed: 30, // units/s at full throttle on the road
    engineAccel: 14, // units/s² from standstill: half speed in ~1.2 s, 90% in ~3.2 s
    rollingDecel: 3, // slowing down with no throttle
    brakeDecel: 28,
    reverseAccel: 8,
    reverseSpeed: 8,
    offRoadTopSpeed: 0.6, // top speed on dirt or grass, relative to the road
    offRoadGrip: 0.75,
    grip: 9, // how quickly sideways sliding dies away (1/s)
    driftGrip: 2.5, // much less grip while drifting, so the kart slides
    gripRedirect: 0.5, // share of the sideways speed the tyres turn into forward speed
    driftRedirect: 0.85, // the same while drifting: a long drift keeps ~90% of its speed
    steerRate: 4, // the steering goes from straight to full lock in 0.25 s
    minTurnRadius: 7, // tightest turn, at low speed
    turnRadiusPerSpeed: 0.8, // turning radius grows with speed: 24 units at top speed
    yawResponse: 8, // how quickly turning follows the steering
    driftTurn: 0.8, // how hard a drift turns with no steering
    driftSteer: 0.45, // how much steering tightens or widens a drift
    boostTopSpeed: 1.3, // top speed while boosting, relative to normal
    boostAccel: 16, // extra acceleration while boosting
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
    restitution: 0.3, // how much of the speed into a wall bounces back
    scrapeFriction: 0.6, // speed lost along the wall, growing with how hard the hit was
    spinPerImpact: 0.08, // spin from an off-centre hit (torque scale)
    kartRadius: 1.2, // karts closer than twice this collide
    kartRestitution: 0.5, // bounce between karts
    kartFriction: 0.3, // how much rubbing sideways against another kart is resisted
    shakeSpeed: 6, // impacts faster than this shake the camera and make a sound
  },
  timestep: {
    maxStep: 1 / 120, // physics runs in steps no longer than this (seconds)
    maxFrameDelta: 0.25, // longer frames are capped (the game slows down only below 4 fps)
  },
  boostPad: {
    duration: 1.5, // seconds of turbo from driving over a boost pad
  },
  startBoost: {
    duration: 1.2, // turbo for accelerating as "GO!" shows (race/boosts.js)
    stall: 0.6, // seconds of wheelspin for accelerating before it
  },
  slipstream: {
    minDistance: 2.5, // a kart this far ahead and further...
    range: 14, // ...but not further than this gives a slipstream
    width: 2.2, // how far off its line (each side) still counts
    minSpeed: 18, // no slipstream below this speed
    chargeTime: 1.2, // seconds in a slipstream before it gives a boost
    duration: 0.9, // seconds of turbo it gives
  },
  feel: {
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
