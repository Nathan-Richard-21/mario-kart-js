import { Kart } from "./models/Kart";
import { useKeyboardControls } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { Vector3 } from "three";
import { damp } from "three/src/math/MathUtils.js";
import { kartSettings } from "./constants";
import { useGameStore } from "./store";
import gsap from "gsap";
import { useTouchScreen } from "./hooks/useTouchScreen";
import VFXEmitter from "./wawa-vfx/VFXEmitter";
import { useGameManager } from "./gameManager";
import { castDown, getGroundMeshes } from "./physics/ground";
import { sweepForWall } from "./physics/collision";
import { getSubSteps, lerpFactor } from "./physics/time";
import { getFrameDelta } from "./physics/frameClock";
import { bounceOffWall, createVehicle, resetVehicle, stepVehicle } from "./physics/vehicle";
import { createProgressTracker, getLap, getPathDirection, getPathPose } from "./race/progress";
import { getPlayerPosition } from "./race/opponents";
import { getStandings } from "./race/stats";
import { createGhostRecorder, saveGhost } from "./race/ghost";
import { FINISH_PROGRESS } from "./race/trackPath";
import { useSettings } from "./settings";
import { useQuality } from "./graphics";
import { getKart, getKartTuning } from "./race/karts";
import { isInSlipstream, isOnBoostPad } from "./race/boosts";
import { createEngineSound } from "./audio/engine";

export const PlayerController = () => {
  const rbRef = useRef(null);
  const playerRef = useRef(null);
  const cameraGroupRef = useRef(null);
  const cameraLookAtRef = useRef(null);
  const kartRef = useRef(null);
  const jumpIsHeld = useRef(false);
  const driftDirections = {
    none: 0,
    left: 1.4,
    right: -1.4,
  };
  const jumpOffset = useRef(0);
  const driftDirection = useRef(driftDirections.none);
  const driftPower = useRef(0);
  const turbo = useRef(0);
  const isJumping = useRef(false);
  const backWheelOffset = useRef({
    left: 0,
    right: 0,
  });
  const gamepadRef = useRef(null);
  const inputTurn = useRef(0);
  const keyboardUsed = useRef(false);
  const resetIsHeld = useRef(false);
  const lastResetCount = useRef(useGameStore.getState().resetCount);

  const [, get] = useKeyboardControls();

  const speedRef = useRef(0); // forward speed, read by the kart model and sounds
  // The kart chosen in the race setup: its stats tune the vehicle, its paint the model
  const kartChoice = useRef(getKart(useSettings.getState().kart)).current;
  const vehicle = useRef(createVehicle(0, getKartTuning(kartChoice)));
  const verticalVelocity = useRef(0);
  const surfaceName = useRef("ground");
  const moveDirection = useRef(new Vector3());
  const vehicleInput = useRef({ throttle: 0, brake: false, steer: 0, drift: 0, boost: false });
  const cameraShake = useRef(0);
  const shakeTime = useRef(0);
  // The chase camera's position (without shake) and the point it looks at,
  // both following the kart smoothly; null until the first frame or a reset
  const cameraBase = useRef(null);
  const lookTarget = useRef(new Vector3());
  const cameraGoal = useRef(new Vector3());
  const lookGoal = useRef(new Vector3());
  const baseFov = useRef(null);
  const tracker = useRef(createProgressTracker());
  const highestLap = useRef(0);
  const wrongWayTimer = useRef(0);
  const stuckTimer = useRef(0); // accelerating without moving: nose against a wall
  const throttleOn = useRef(false);
  const engineSound = useRef(null);
  const ghostRecorder = useRef(createGhostRecorder());
  const ghostLapValid = useRef(false); // a lap with a reset is not kept as a ghost
  const startPress = useRef(null); // the countdown number showing when the throttle went down
  const raceStarted = useRef(false);
  const stallTime = useRef(0); // wheelspin after accelerating too early at the start
  const slipstreamCharge = useRef(0); // seconds spent in another kart's slipstream
  const wasOnPad = useRef(false);
  const hitCooldown = useRef({ wall: 0, kart: 0 }); // so a scrape counts as one hit

  useEffect(() => {
    engineSound.current = createEngineSound();
    return () => engineSound.current.dispose();
  }, []);

  // The opponents rank themselves against the player's progress, and
  // collide with the player's kart
  useEffect(() => {
    const store = useGameStore.getState();
    store.setPlayerTracker(tracker.current);
    store.setPlayerBody({ vehicle: vehicle.current, position: playerRef.current.position, impact: 0 });
    return () => {
      useGameStore.getState().setPlayerTracker(null);
      useGameStore.getState().setPlayerBody(null);
    };
  }, []);

  const isTouchScreen = useTouchScreen();
  const quality = useQuality();

  const setPlayerPosition = useGameStore((state) => state.setPlayerPosition);
  const setIsBoosting = useGameStore((state) => state.setIsBoosting);
  const setSpeed = useGameStore((state) => state.setSpeed);
  const setGamepad = useGameStore((state) => state.setGamepad);


  const getGamepad = () => {
    if (navigator.getGamepads) {
      const gamepads = navigator.getGamepads();
      if (gamepads.length > 0) {
        gamepadRef.current = gamepads[0];
        setGamepad(gamepadRef.current);
      }
    }
  };

  const jumpAnim = () => {
    gsap.to(jumpOffset, {
      current: 0.3,
      duration: 0.125,
      ease: "power2.out",
      yoyo: true,
      repeat: 1,
      onComplete: () => {
        isJumping.current = false;
        setTimeout(() => {
          if (driftDirection.current !== 0) {
            gsap.killTweensOf(backWheelOffset.current);
            gsap.to(backWheelOffset.current, {
              left: driftDirection.current === driftDirections.left ? 0.4 : 0,
              right: driftDirection.current === driftDirections.right ? 0.4 : 0,
              duration: 0.3,
              ease: "power4.out",
              onComplete: () => {
                gsap.to(backWheelOffset.current, {
                  left: 0,
                  right: 0,
                  duration: 0.8,
                  ease: "bounce.out",
                });
              },
            });
          }
        }, 100);
      },
    });
  };

  // The player's controls as vehicle input: throttle, brake and steering
  // from the keyboard, touch joystick or gamepad.
  function readInput(forward, backward, left, right, joystick, joystickBrake, canDrive) {
    const gamepad = gamepadRef.current;
    const gamepadForward = gamepad ? gamepad.buttons[0].pressed : false;
    const gamepadBackward = gamepad ? gamepad.buttons[1].pressed : false;
    const gamepadX = gamepad ? gamepad.axes[0] : 0;

    // Touch devices auto-accelerate, unless the player is driving with a keyboard
    // (touchscreen laptops) or pulling the joystick down to brake.
    const touchAutoAccel = isTouchScreen && !gamepad && !keyboardUsed.current && !joystickBrake;
    // No driving during the countdown or after the finish
    return {
      throttle: canDrive && (touchAutoAccel || forward || gamepadForward) ? 1 : 0,
      brake: canDrive && (backward || gamepadBackward || joystickBrake),
      steer: Math.min(Math.max(Number(left) - Number(right) - joystick.x - gamepadX, -1), 1),
    };
  }

  // One physics step of the player's kart: the vehicle model, then the move
  // (stopping at walls), the ground, boost pads and drift charge.
  function driveStep(player, scene, input, delta) {
    const kartVehicle = vehicle.current;
    const surface = surfaceName.current;
    const vehicleControls = vehicleInput.current;
    vehicleControls.throttle = input.throttle;
    vehicleControls.brake = input.brake;
    vehicleControls.steer = input.steer;
    vehicleControls.drift = Math.sign(driftDirection.current);
    vehicleControls.boost = turbo.current > 0;
    stepVehicle(
      kartVehicle,
      vehicleControls,
      delta,
      { offRoad: surface.includes("dirt") || surface.includes("grass") }
    );
    player.rotation.y = kartVehicle.heading;
    speedRef.current = kartVehicle.forwardSpeed;
    inputTurn.current = (kartVehicle.steer + driftDirection.current) * 0.1;

    moveWithCollisions(player, kartVehicle.vx * delta, kartVehicle.vz * delta, scene);
    followGround(player, scene, delta);

    // Boost pads (the track's "ground speed" pad and the added ones) give a short turbo
    const onPad = surfaceName.current.includes("speed") || isOnBoostPad(player.position.x, player.position.z);
    if (onPad) {
      turbo.current = Math.max(turbo.current, kartSettings.boostPad.duration);
      if (!wasOnPad.current && isRacing()) useGameManager.getState().raceStats.boostPads++;
    }
    wasOnPad.current = onPad;
    // Drifts need speed; they charge a boost while they last
    if (speedRef.current < 15) {
      driftDirection.current = driftDirections.none;
      driftPower.current = 0;
    }
    if (driftDirection.current !== driftDirections.none) driftPower.current += delta;
    turbo.current -= delta;
  }

  function jumpPlayer(spaceKey, left, right, joystickX) {
    if (spaceKey && !jumpIsHeld.current && !isJumping.current) {
      // rb.applyImpulse({ x: 0, y: 45, z: 0 }, true);

      jumpAnim();
      isJumping.current = true;
      jumpIsHeld.current = true;
      driftDirection.current =
        left || joystickX < 0
          ? driftDirections.left
          : right || joystickX > 0
          ? driftDirections.right
          : driftDirections.none;
    }

    if (!spaceKey) {
      const boostPower = useGameStore.getState().boostPower;
      // A drift held long enough ends in a mini-turbo
      if (jumpIsHeld.current && boostPower && turbo.current <= 0) useGameManager.getState().raceStats.miniTurbos++;
      jumpIsHeld.current = false;
      if (turbo.current <= 0) {
        turbo.current = boostPower ? boostPower : 0;
      }
      driftDirection.current = driftDirections.none;
      driftPower.current = 0;
    }
  }

  // Puts the kart back on the track and snaps the camera behind it: at the
  // last point reached on the course during a race, otherwise at the start.
  function resetPlayer(player, kart, camera) {
    const game = useGameManager.getState();
    const toCheckpoint =
      game.gameStarted && !game.gameOver && tracker.current.progress >= FINISH_PROGRESS;
    const pose = toCheckpoint
      ? getPathPose(tracker.current.index)
      : { x: 0, z: 0, yaw: 0 };
    if (!toCheckpoint) {
      tracker.current.reset();
      highestLap.current = 0;
    }

    gsap.killTweensOf(jumpOffset);
    gsap.killTweensOf(backWheelOffset.current);
    jumpOffset.current = 0;
    backWheelOffset.current.left = 0;
    backWheelOffset.current.right = 0;
    isJumping.current = false;

    speedRef.current = 0;
    resetVehicle(vehicle.current, pose.yaw);
    turbo.current = 0;
    stallTime.current = 0;
    slipstreamCharge.current = 0;
    driftDirection.current = driftDirections.none;
    driftPower.current = 0;

    // The track is flat at the start and on the road, where the root sits at y = 0
    player.position.set(pose.x, 0, pose.z);
    player.rotation.set(0, pose.yaw, 0);
    kart.rotation.y = 0;
    wrongWayTimer.current = 0;
    stuckTimer.current = 0;
    verticalVelocity.current = 0;
    cameraShake.current = 0;
    ghostLapValid.current = false;

    player.updateMatrixWorld(true);
    snapCamera(camera);
  }

  // Puts the chase camera straight behind the kart, with no smoothing
  function snapCamera(camera) {
    cameraBase.current = cameraGroupRef.current.getWorldPosition(new Vector3());
    cameraLookAtRef.current.getWorldPosition(lookTarget.current);
    camera.position.copy(cameraBase.current);
    camera.lookAt(lookTarget.current);
  }

  // Keeps the kart root at a fixed height above the ground below it, so the
  // kart (and the camera, which is parented to it) follow slopes and dips.
  function followGround(player, scene, delta) {
    const meshes = getGroundMeshes(scene);
    if (meshes.length === 0) return;

    const ground = kartSettings.ground;
    const groundLevel = player.position.y - ground.heightOffset;
    const hit =
      castDown(
        meshes,
        player.position.x,
        groundLevel + ground.probeHeight,
        player.position.z,
        ground.probeHeight + ground.probeDistance
      ) ||
      // The kart ended up below the surface (e.g. after a teleport): look from higher up
      castDown(
        meshes,
        player.position.x,
        groundLevel + ground.recoveryProbeHeight,
        player.position.z,
        ground.recoveryProbeHeight
      );
    // Nothing below (e.g. off the edge of the map): keep the current height
    if (!hit) return;

    surfaceName.current = hit.object.name;

    const targetY = hit.point.y + ground.heightOffset;
    if (targetY >= player.position.y) {
      verticalVelocity.current = 0;
      player.position.y = damp(player.position.y, targetY, ground.climbDamping, delta);
    } else {
      verticalVelocity.current -= ground.gravity * delta;
      player.position.y = Math.max(targetY, player.position.y + verticalVelocity.current * delta);
      if (player.position.y === targetY) verticalVelocity.current = 0;
    }
  }

  // Moves the kart by (dx, dz). At a wall it stops at the wall and bounces
  // off it (vehicle.bounceOffWall): the hit costs speed and an off-centre
  // hit spins the kart. Scraping along a wall follows from the velocity.
  function moveWithCollisions(player, dx, dz, scene) {
    const distance = Math.hypot(dx, dz);
    if (distance < 1e-6) return;

    const meshes = getGroundMeshes(scene);
    const settings = kartSettings.collision;
    const bumperY = player.position.y - kartSettings.ground.heightOffset + settings.bumperHeight;
    const direction = moveDirection.current.set(dx / distance, 0, dz / distance);

    const wall = meshes.length
      ? sweepForWall(meshes, player.position, bumperY, direction, distance, settings)
      : null;
    if (!wall) {
      player.position.x += dx;
      player.position.z += dz;
      return;
    }

    // Move up to the wall, then bounce
    const travel = Math.min(distance, Math.max(0, wall.distance - settings.bumperRadius));
    player.position.addScaledVector(direction, travel);
    const impact = bounceOffWall(vehicle.current, wall.normal.x, wall.normal.z, wall.side);
    registerImpact(impact, "wall");
  }

  // A hard hit (kind: "wall" or "kart") shakes the camera, makes a sound and
  // counts as a crash in the race stats
  function registerImpact(impact, kind) {
    if (impact < kartSettings.collision.shakeSpeed) return;
    if (hitCooldown.current[kind] <= 0 && isRacing()) {
      const stats = useGameManager.getState().raceStats;
      if (kind === "wall") stats.wallHits++;
      else stats.kartHits++;
    }
    hitCooldown.current[kind] = 0.5;
    const strength = Math.min(impact / kartSettings.speed.max, 1);
    if (strength > cameraShake.current) {
      cameraShake.current = strength;
      engineSound.current?.impact(strength, useSettings.getState().volume);
    }
  }

  // Time Trial: a lap faster than the saved ghost becomes the new ghost
  function keepGhostIfBest(game) {
    if (!ghostLapValid.current) return;
    const lap = ghostRecorder.current.finish(game.currentLapTime);
    if (game.ghost && game.ghost.lapTime <= lap.lapTime) return;
    saveGhost(lap);
    game.setGhost(lap);
  }

  // Between the start and the finish (the race stats count only then)
  function isRacing() {
    const game = useGameManager.getState();
    return game.gameStarted && !game.gameOver;
  }

  // Start boost: accelerating as "GO!" shows gives a turbo when the race
  // starts; accelerating before that spins the wheels for a moment.
  function updateStart(game, throttleHeld) {
    if (game.countdownRunning && !game.gameStarted) {
      if (!throttleHeld) startPress.current = null;
      else if (startPress.current === null) startPress.current = game.countdown;
      raceStarted.current = false;
      return;
    }
    if (!game.gameStarted || raceStarted.current) return;
    raceStarted.current = true;
    if (throttleHeld && startPress.current === 0) {
      turbo.current = Math.max(turbo.current, kartSettings.startBoost.duration);
      game.raceStats.start = "great";
      game.showCallout("GREAT START");
    } else if (throttleHeld && startPress.current > 0) {
      stallTime.current = kartSettings.startBoost.stall;
      game.raceStats.start = "early";
      game.showCallout("TOO EARLY");
    }
    startPress.current = null;
  }

  // Slipstream: driving close behind another kart builds up a boost
  function updateSlipstream(player, game, delta) {
    const settings = kartSettings.slipstream;
    const drafting =
      speedRef.current > settings.minSpeed &&
      isInSlipstream(player.position.x, player.position.z, vehicle.current.heading, useGameStore.getState().opponents, settings);
    slipstreamCharge.current = drafting
      ? slipstreamCharge.current + delta
      : Math.max(0, slipstreamCharge.current - 2 * delta);
    if (slipstreamCharge.current >= settings.chargeTime) {
      slipstreamCharge.current = 0;
      turbo.current = Math.max(turbo.current, settings.duration);
      game.raceStats.slipstreams++;
      game.showCallout("SLIPSTREAM");
    }
  }

  // Laps, finish and warnings, from the kart's progress along the track path.
  function updateRace(player, delta) {
    const game = useGameManager.getState();
    if (!game.gameStarted || game.gameOver) return;

    const progress = tracker.current.update(player.position.x, player.position.z);
    const opponents = useGameStore.getState().opponents;
    if (opponents.length) {
      const place = getPlayerPosition(opponents, progress.progress);
      if (game.raceStats.startPlace === null) game.raceStats.startPlace = place;
      else if (place < game.racePosition) game.raceStats.placesGained += game.racePosition - place;
      game.setRacePosition(place);
    }
    const lap = getLap(progress.progress);
    // Only a lap not reached before counts, so reversing over the line and
    // crossing it again does not start a new lap.
    if (lap > highestLap.current) {
      if (highestLap.current >= 1) {
        game.raceStats.lapPlaces.push(useGameManager.getState().racePosition);
        game.endLap(game.currentLapTime);
        if (game.isTimeTrial) keepGhostIfBest(game);
      }
      ghostRecorder.current.reset();
      ghostLapValid.current = true;
      highestLap.current = lap;
      if (lap > game.totalLaps) {
        game.finishRace(getStandings(opponents, game.totalTime, game.totalLaps));
        return;
      }
      game.startLap(lap);
    }

    if (game.isTimeTrial && lap >= 1) {
      // Read fresh: a lap may have started just above
      ghostRecorder.current.add(useGameManager.getState().currentLapTime, player.position, player.rotation.y);
    }

    const direction = getPathDirection(progress.index);
    const heading = -Math.sin(player.rotation.y) * direction.x - Math.cos(player.rotation.y) * direction.z;
    const goingBackwards = (heading < -0.3 && speedRef.current > 3) || (heading > 0.3 && speedRef.current < -3);
    wrongWayTimer.current = goingBackwards ? wrongWayTimer.current + delta : 0;
    const pushing = throttleOn.current && Math.abs(speedRef.current) < 1;
    stuckTimer.current = pushing ? stuckTimer.current + delta : 0;

    game.setRaceNotice(
      progress.distanceFromPath > 45
        ? "offCourse"
        : wrongWayTimer.current > 1
          ? "wrongWay"
          : stuckTimer.current > 2.5
            ? "stuck"
            : null
    );
  }

  // Once per frame: the kart model's drift angle and the camera.
  function updateKartAndCamera(camera, kart, delta) {
    kart.rotation.y = damp(kart.rotation.y, driftDirection.current * 0.1, 6, delta);

    // Chase camera: its position and the point it looks at both follow the
    // kart smoothly, so a crash, a bump from another kart or a spin does not
    // jerk the view. (It used to look at a point fixed to the kart.)
    if (!cameraBase.current) snapCamera(camera);
    cameraBase.current.lerp(cameraGroupRef.current.getWorldPosition(cameraGoal.current), lerpFactor(8, delta));
    lookTarget.current.lerp(cameraLookAtRef.current.getWorldPosition(lookGoal.current), lerpFactor(10, delta));
    camera.position.copy(cameraBase.current);

    // Crashes shake the camera: a short rumble that fades out quickly (on top
    // of the smoothed position, so the shake does not build up in it)
    if (cameraShake.current > 0.01) {
      shakeTime.current += delta;
      const amount = cameraShake.current * 0.25;
      const t = shakeTime.current;
      camera.position.x += Math.sin(t * 41) * amount;
      camera.position.y += Math.sin(t * 53 + 1.3) * amount * 0.6;
      camera.position.z += Math.sin(t * 47 + 2.1) * amount;
      cameraShake.current *= Math.exp(-7 * delta);
    }
    camera.lookAt(lookTarget.current);

    // Widen the view with speed and boosts, for a sense of speed
    const feel = kartSettings.feel;
    if (baseFov.current === null) baseFov.current = camera.fov;
    const speedRatio = Math.min(Math.max(speedRef.current / kartSettings.speed.max, 0), 1);
    const targetFov =
      baseFov.current + feel.speedFov * speedRatio + (turbo.current > 0 ? feel.boostFov : 0);
    if (Math.abs(camera.fov - targetFov) > 0.01) {
      camera.fov = damp(camera.fov, targetFov, feel.fovDamping, delta);
      camera.updateProjectionMatrix();
    }
  }

  useFrame((state, rawDelta) => {
    // Steady frame times from the display (see physics/frameClock.js)
    const delta = getFrameDelta(rawDelta);
    if (!playerRef.current && !rbRef.current) return;
    const player = playerRef.current;
    const cameraGroup = cameraGroupRef.current;
    const kart = kartRef.current;
    const camera = state.camera;

    if (!player || !cameraGroup || !kart) return;

    // Paused: nothing moves, the engine goes quiet
    if (useGameManager.getState().paused) {
      engineSound.current?.update(0, false, 0, false);
      return;
    }
    
    // Physics runs in equal steps of at most 1/120 s, so the kart moves the
    // same distance per second at any frame rate. (Previously each frame was
    // capped at 0.1 s, or 0.05 s in time trial, so slow devices ran in slow motion.)
    const timestep = kartSettings.timestep;
    const { count, step, frameDelta } = getSubSteps(delta, timestep.maxStep, timestep.maxFrameDelta);

    const joystick = useGameStore.getState().joystick;
    const jumpButtonPressed = useGameStore.getState().jumpButtonPressed;

    const { forward, backward, left, right, jump, reset } = get();

    if (forward || backward || left || right || jump) {
      keyboardUsed.current = true;
    }

    // Reset on the R key (once per press) or the HUD Reset button
    const resetCount = useGameStore.getState().resetCount;
    if ((reset && !resetIsHeld.current) || resetCount !== lastResetCount.current) {
      lastResetCount.current = resetCount;
      resetPlayer(player, kart, camera);
    }
    resetIsHeld.current = reset;

    // Pulling the joystick mostly downward brakes / reverses
    const joystickBrake =
      joystick.y < -0.5 && Math.abs(joystick.y) > Math.abs(joystick.x);

    const gamepadButtons = {
      jump: false,
      x: 0,
    };

    if (gamepadRef.current) {
      gamepadButtons.jump =
        gamepadRef.current.buttons[5].pressed ||
        gamepadRef.current.buttons[7].pressed;
      gamepadButtons.x = gamepadRef.current.axes[0];
    }
    const game = useGameManager.getState();
    const canDrive = game.gameStarted && !game.gameOver;
    // Touch auto-acceleration does not count for the start boost (nor against it)
    updateStart(game, forward || (gamepadRef.current ? gamepadRef.current.buttons[0].pressed : false));
    const input = readInput(forward, backward, left, right, joystick, joystickBrake, canDrive);
    if (stallTime.current > 0) {
      stallTime.current -= frameDelta;
      input.throttle = 0;
    }
    throttleOn.current = input.throttle > 0 && stallTime.current <= 0;

    for (let i = 0; i < count; i++) {
      driveStep(player, state.scene, input, step);
    }
    // Hits from other karts (resolved by the opponents)
    const body = useGameStore.getState().playerBody;
    if (body && body.impact) {
      registerImpact(body.impact, "kart");
      body.impact = 0;
    }
    hitCooldown.current.wall -= frameDelta;
    hitCooldown.current.kart -= frameDelta;
    if (canDrive) {
      const stats = game.raceStats;
      stats.driveTime += frameDelta;
      stats.distance += Math.max(speedRef.current, 0) * frameDelta;
      stats.topSpeed = Math.max(stats.topSpeed, speedRef.current);
      if (surfaceName.current.includes("dirt") || surfaceName.current.includes("grass")) stats.offRoadTime += frameDelta;
    }
    updateKartAndCamera(camera, kart, frameDelta);
    updateRace(player, frameDelta);
    if (canDrive) updateSlipstream(player, game, frameDelta);

    setSpeed(speedRef.current);
    // Boost effects follow the turbo itself. Comparing maxSpeed against the base
    // speed left them on for the whole race in time trial mode.
    setIsBoosting(turbo.current > 0);
    setPlayerPosition(player.position);

    engineSound.current?.update(
      speedRef.current / kartSettings.speed.max,
      turbo.current > 0,
      useSettings.getState().volume,
      game.gameStarted && !game.gameOver
    );

    const isJumpPressed = jumpButtonPressed || jump || gamepadButtons.jump;
    jumpPlayer(canDrive && isJumpPressed, left, right, joystick.x || gamepadButtons.x);
    getGamepad();
  });

  return (
    <>
      <group></group>
      <group ref={playerRef}>
        <group ref={cameraGroupRef} position={[0, 2, 5]}></group>

        <group ref={kartRef}>
          {quality === "high" && (
          <VFXEmitter
            emitter="confettis"
            settings={{
              duration: 0.5,
              delay: 0.1,
              nbParticles: 1000,
              spawnMode: "time",
              loop: true,
              startPositionMin: [-100, 0, -100],
              startPositionMax: [100, 10, 100],
              startRotationMin: [-1, -1, -1],
              startRotationMax: [1, 1, 1],
              particlesLifetime: [3, 4],
              speed: [1, 3],
              colorStart: [
                "#FF3F3F",
                "#FF9A00",
                "#FFE600",
                "#32FF6A",
                "#00E5FF",
                "#6A5CFF",
                "#FF5CFF",
                "#FF66B3",
                "#00FFB3",
                "#FFD700",
              ],
              directionMin: [-1, -1, -1],
              directionMax: [1, 0, 1],
              rotationSpeedMin: [-10, -10, -10],
              rotationSpeedMax: [10, 10, 10],
              size: [0.5, 1],
            }}
          />
          )}

          <Kart
            kart={kartChoice}
            speed={speedRef}
            driftDirection={driftDirection}
            driftPower={driftPower}
            jumpOffset={jumpOffset}
            backWheelOffset={backWheelOffset}
            inputTurn={inputTurn}
          />

          <group ref={cameraLookAtRef} position={[0, -2, -9]}></group>
        </group>
      </group>

      {/* <OrbitControls/> */}
    </>
  );
};
