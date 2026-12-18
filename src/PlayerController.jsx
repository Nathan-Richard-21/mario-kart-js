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
import { createProgressTracker, getLap, getPathDirection, getPathPose } from "./race/progress";
import { getPlayerPosition } from "./race/opponents";
import { createGhostRecorder, saveGhost } from "./race/ghost";
import { FINISH_PROGRESS } from "./race/trackPath";
import { useSettings } from "./settings";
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

  const speedRef = useRef(0);
  const rotationSpeedRef = useRef(0);
  const smoothedDirectionRef = useRef(new Vector3(0, 0, -1));
  const desiredDirection = useRef(new Vector3(0, 0, -1));
  const verticalVelocity = useRef(0);
  const surfaceName = useRef("ground");
  const wallContactTimer = useRef(0);
  const moveDirection = useRef(new Vector3());
  const slideVector = useRef(new Vector3());
  const baseFov = useRef(null);
  const tracker = useRef(createProgressTracker());
  const highestLap = useRef(0);
  const wrongWayTimer = useRef(0);
  const engineSound = useRef(null);
  const ghostRecorder = useRef(createGhostRecorder());
  const ghostLapValid = useRef(false); // a lap with a reset is not kept as a ghost

  useEffect(() => {
    engineSound.current = createEngineSound();
    return () => engineSound.current.dispose();
  }, []);

  // The opponents rank themselves against the player's progress
  useEffect(() => {
    useGameStore.getState().setPlayerTracker(tracker.current);
    return () => useGameStore.getState().setPlayerTracker(null);
  }, []);

  const isTouchScreen = useTouchScreen();
  const quality = useSettings((state) => state.quality);

  const setPlayerPosition = useGameStore((state) => state.setPlayerPosition);
  const setIsBoosting = useGameStore((state) => state.setIsBoosting);
  const setSpeed = useGameStore((state) => state.setSpeed);
  const setGamepad = useGameStore((state) => state.setGamepad);

  const isTimeTrial = useGameManager.getState().isTimeTrial;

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

  function updateSpeed(forward, backward, joystickBrake, canDrive, delta) {
    // Apply time trial speed factor if in time trial mode
    const isTimeTrialMode = useGameManager.getState().isTimeTrial;
    const speedFactor = isTimeTrialMode ? kartSettings.speed.timeTrialSpeedFactor : 1.0;

    // Adjust max speed for time trial mode
    const baseMaxSpeed = kartSettings.speed.max;
    // Dirt and grass slow the kart down (a boost still applies in full)
    const surface = surfaceName.current;
    const offRoadFactor =
      surface.includes("dirt") || surface.includes("grass") ? kartSettings.offRoad.speedFactor : 1;
    const maxSpeed = (baseMaxSpeed * speedFactor * offRoadFactor) + (turbo.current > 0 ? 40 : 0);

    const gamepadButtons = {
      forward: false,
      backward: false,
    };

    if (gamepadRef.current) {
      gamepadButtons.forward = gamepadRef.current.buttons[0].pressed;
      gamepadButtons.backward = gamepadRef.current.buttons[1].pressed;
    }
    // Touch devices auto-accelerate, unless the player is driving with a keyboard
    // (touchscreen laptops) or pulling the joystick down to brake.
    const touchAutoAccel =
      isTouchScreen && !gamepadRef.current && !keyboardUsed.current && !joystickBrake;
    // No driving during the countdown or after the finish
    const forwardAccel = canDrive
      ? Number(touchAutoAccel || forward || gamepadButtons.forward)
      : 0;
    const brake = canDrive && (backward || gamepadButtons.backward || joystickBrake);

    // Make the damping more responsive in time trial mode
    const dampingFactor = isTimeTrialMode ? 2.5 : 1.5;
    
    const previousSpeed = speedRef.current;
    speedRef.current = damp(
      speedRef.current,
      maxSpeed * forwardAccel +
        kartSettings.speed.min * Number(brake),
      dampingFactor,
      delta
    );
    // Limit how hard the kart pulls away, so it builds up speed instead of
    // jumping to it (boosts still kick in at once)
    if (turbo.current <= 0 && speedRef.current > previousSpeed) {
      const maxGain = kartSettings.feel.maxAcceleration * speedFactor * delta;
      speedRef.current = Math.min(speedRef.current, previousSpeed + maxGain);
    }
    if (speedRef.current < 20) {
      driftDirection.current = driftDirections.none;
      driftPower.current = 0;
    }
    turbo.current -= delta;
  }

  function rotatePlayer(left, right, player, joystickX, delta) {
    // Apply time trial mode handling adjustments
    const isTimeTrialMode = useGameManager.getState().isTimeTrial;
    const handlingFactor = isTimeTrialMode ? 1.5 : 1.0;
    
    const gamepadJoystick = {
      x: 0,
    };

    if (gamepadRef.current) {
      gamepadJoystick.x = gamepadRef.current.axes[0];
    }

    // Make turning more responsive in time trial mode
    const turnSensitivity = isTimeTrialMode ? 0.15 : 0.1;
    
    inputTurn.current =
      (-gamepadJoystick.x -
        joystickX +
        (Number(left) - Number(right)) +
        driftDirection.current) *
      turnSensitivity;

    // Faster rotation response in time trial mode
    const rotationDampFactor = isTimeTrialMode ? 6 : 4;
    
    rotationSpeedRef.current = damp(
      rotationSpeedRef.current,
      inputTurn.current,
      rotationDampFactor,
      delta
    );
    
    // Steering used to scale with speed all the way to the top, so the turning
    // circle was the same (~45 units) at any speed and braking did not help on
    // hairpins. Now it reaches full strength at a low speed: the slower the
    // kart, the tighter it turns.
    const steering = kartSettings.steering;
    const speedGrip = Math.min(Math.max(speedRef.current / steering.fullTurnSpeed, -1), 1);
    const turnStrength = isTimeTrialMode ? steering.timeTrialTurnStrength : steering.turnStrength;
    const turnAmount = rotationSpeedRef.current * speedGrip * turnStrength * handlingFactor;

    // More responsive rotation damping in time trial mode
    const finalDampFactor = isTimeTrialMode ? 12 : 8;
    // This used to damp towards (rotation + turnAmount) every frame, which
    // turned faster or slower depending on frame rate. As a rate it gives the
    // same turn per second as that did at 60 fps, at any frame rate.
    const turnRate = turnAmount * 60 * (1 - Math.exp(-finalDampFactor / 60));
    player.rotation.y += turnRate * delta;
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
      jumpIsHeld.current = false;
      if (turbo.current <= 0) {
        turbo.current = useGameStore.getState().boostPower
          ? useGameStore.getState().boostPower
          : 0;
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
    rotationSpeedRef.current = 0;
    turbo.current = 0;
    driftDirection.current = driftDirections.none;
    driftPower.current = 0;

    // The track is flat at the start and on the road, where the root sits at y = 0
    player.position.set(pose.x, 0, pose.z);
    player.rotation.set(0, pose.yaw, 0);
    kart.rotation.y = 0;
    smoothedDirectionRef.current.set(-Math.sin(pose.yaw), 0, -Math.cos(pose.yaw));
    desiredDirection.current.copy(smoothedDirectionRef.current);
    wrongWayTimer.current = 0;
    verticalVelocity.current = 0;
    wallContactTimer.current = 0;
    ghostLapValid.current = false;

    player.updateMatrixWorld(true);
    camera.position.copy(cameraGroupRef.current.getWorldPosition(new Vector3()));
    camera.lookAt(cameraLookAtRef.current.getWorldPosition(new Vector3()));
  }

  function driftPlayer(delta) {
    if (driftDirection.current !== driftDirections.none) {
      driftPower.current += delta;
    }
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

  // Moves the kart by (dx, dz), stopping at walls and sliding along them.
  // Hitting a wall costs speed in proportion to how head-on the impact is.
  function moveWithCollisions(player, dx, dz, scene, delta) {
    const distance = Math.hypot(dx, dz);
    if (distance < 1e-6) return;

    const meshes = getGroundMeshes(scene);
    const settings = kartSettings.collision;
    const bumperY = player.position.y - kartSettings.ground.heightOffset + settings.bumperHeight;
    const direction = moveDirection.current.set(dx / distance, 0, dz / distance);
    wallContactTimer.current = Math.max(0, wallContactTimer.current - delta);

    const wall = meshes.length
      ? sweepForWall(meshes, player.position, bumperY, direction, distance, settings)
      : null;
    if (!wall) {
      player.position.x += dx;
      player.position.z += dz;
      return;
    }

    // Move up to the wall
    const travel = Math.min(distance, Math.max(0, wall.distance - settings.bumperRadius));
    player.position.addScaledVector(direction, travel);

    // Slide along it with the rest of the movement, if that way is clear
    const remaining = distance - travel;
    const slide = slideVector.current.copy(direction).multiplyScalar(remaining);
    slide.addScaledVector(wall.normal, -slide.dot(wall.normal));
    const slideDistance = slide.length();
    if (slideDistance > 1e-4) {
      slide.divideScalar(slideDistance);
      const blocked = sweepForWall(meshes, player.position, bumperY, slide, slideDistance, settings);
      const slideTravel = blocked
        ? Math.min(slideDistance, Math.max(0, blocked.distance - settings.bumperRadius))
        : slideDistance;
      player.position.addScaledVector(slide, slideTravel);
    }

    // 0 for a glancing touch, 1 for head-on. Barrier blocks are bevelled, so
    // contact flickers while scraping along them: a short grace period keeps
    // that counting as one impact instead of many.
    const impact = Math.max(0, -direction.dot(wall.normal));
    if (wallContactTimer.current === 0) {
      speedRef.current *= 1 - settings.impactSpeedLoss * impact;
    } else {
      speedRef.current = damp(speedRef.current, 0, settings.scrubDamping * impact * impact, delta);
    }
    wallContactTimer.current = settings.contactGraceTime;
  }

  // Karts closer than two kart radii are pushed apart, and the player loses
  // a little speed while touching one.
  function bumpOpponents(player) {
    const minDistance = kartSettings.race.kartRadius * 2;
    for (const kart of useGameStore.getState().opponents) {
      const dx = player.position.x - kart.x;
      const dz = player.position.z - kart.z;
      const distance = Math.hypot(dx, dz);
      if (distance >= minDistance || distance < 1e-4) continue;
      const push = minDistance - distance;
      player.position.x += (dx / distance) * push;
      player.position.z += (dz / distance) * push;
      speedRef.current *= 0.98;
    }
  }

  // One physics step: steer the movement direction towards where the kart
  // points, then move (with collisions) and follow the ground.
  function movePlayer(player, scene, delta) {
    // Apply time trial specific adjustments
    const isTimeTrialMode = useGameManager.getState().isTimeTrial;
    const movementFactor = isTimeTrialMode ? 1.5 : 1.0;

    desiredDirection.current.set(
      -Math.sin(player.rotation.y),
      0,
      -Math.cos(player.rotation.y)
    );

    // More responsive direction change in time trial mode
    const directionLerpFactor = isTimeTrialMode ? 18 : 12;
    smoothedDirectionRef.current.lerp(desiredDirection.current, lerpFactor(directionLerpFactor, delta));
    const direction = smoothedDirectionRef.current;

    // Apply time trial movement factor to player position updates
    moveWithCollisions(
      player,
      direction.x * speedRef.current * delta * movementFactor,
      direction.z * speedRef.current * delta * movementFactor,
      scene,
      delta
    );

    followGround(player, scene, delta);
    bumpOpponents(player);

    // Boost pads ("ground speed" in the track) give a short turbo
    if (surfaceName.current.includes("speed")) {
      turbo.current = Math.max(turbo.current, kartSettings.boostPad.duration);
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

  // Laps, finish and warnings, from the kart's progress along the track path.
  function updateRace(player, delta) {
    const game = useGameManager.getState();
    if (!game.gameStarted || game.gameOver) return;

    const progress = tracker.current.update(player.position.x, player.position.z);
    const opponents = useGameStore.getState().opponents;
    if (opponents.length) game.setRacePosition(getPlayerPosition(opponents, progress.progress));
    const lap = getLap(progress.progress);
    // Only a lap not reached before counts, so reversing over the line and
    // crossing it again does not start a new lap.
    if (lap > highestLap.current) {
      if (highestLap.current >= 1) {
        game.endLap(game.currentLapTime);
        if (game.isTimeTrial) keepGhostIfBest(game);
      }
      ghostRecorder.current.reset();
      ghostLapValid.current = true;
      highestLap.current = lap;
      if (lap > game.totalLaps) {
        game.finishRace();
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

    game.setRaceNotice(
      progress.distanceFromPath > 45 ? "offCourse" : wrongWayTimer.current > 1 ? "wrongWay" : null
    );
  }

  // Once per frame: turn the kart model into slides and move the camera.
  function updateKartAndCamera(camera, kart, delta) {
    const isTimeTrialMode = useGameManager.getState().isTimeTrial;
    const desired = desiredDirection.current;
    const dir = smoothedDirectionRef.current;

    const angle = Math.atan2(
      desired.x * dir.z - desired.z * dir.x,
      desired.x * dir.x + desired.z * dir.z
    );

    // More responsive kart rotation in time trial mode
    const kartRotationDampFactor = isTimeTrialMode ? 9 : 6;
    kart.rotation.y = damp(
      kart.rotation.y,
      angle * 1.3 + driftDirection.current * 0.1,
      kartRotationDampFactor,
      delta
    );

    // Camera responsiveness in time trial mode
    const cameraLerpFactor = isTimeTrialMode ? 12 : 8;
    camera.lookAt(cameraLookAtRef.current.getWorldPosition(new Vector3()));
    camera.position.lerp(
      cameraGroupRef.current.getWorldPosition(new Vector3()),
      lerpFactor(cameraLerpFactor, delta)
    );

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

  useFrame((state, delta) => {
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

    for (let i = 0; i < count; i++) {
      updateSpeed(forward, backward, joystickBrake, canDrive, step);
      rotatePlayer(left, right, player, joystick.x, step);
      movePlayer(player, state.scene, step);
      driftPlayer(step);
    }
    updateKartAndCamera(camera, kart, frameDelta);
    updateRace(player, frameDelta);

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
