import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { kartSettings } from "../constants";
import { useGameManager } from "../gameManager";
import { useGameStore } from "../store";
import { createOpponents, launchOpponents, resetOpponents, updateOpponents } from "../race/opponents";
import { Driver } from "./Driver";
import { getFrameDelta } from "../physics/frameClock";
import { useSettings } from "../settings";
import { createPaint } from "./paint";

const COLORS = ["#ff6b6b", "#5ab0ff", "#7dff6a", "#ffd23f", "#c77dff", "#ff9f43", "#3fffd2"];

// The computer-driven karts: the kart model without particles, tinted per
// kart, placed each frame from the opponents' race state.
export function Opponents() {
  const { materials } = useGLTF("/models/kart.glb");
  // As many as chosen in the race setup, driving at the chosen difficulty
  const opponents = useMemo(() => {
    const { opponents: count, difficulty } = useSettings.getState();
    return createOpponents(count, difficulty);
  }, []);
  const roots = useRef([]);
  const wheels = useRef(opponents.map(() => []));
  const atGrid = useRef(false);
  const setOpponents = useGameStore((state) => state.setOpponents);

  const bodyMaterials = useMemo(
    () => COLORS.map((color) => createPaint(materials.m_Body, color)),
    [materials]
  );

  useEffect(() => {
    setOpponents(opponents);
    return () => setOpponents([]);
  }, [opponents, setOpponents]);

  useFrame((state, rawDelta) => {
    const game = useGameManager.getState();
    if (game.paused) return;
    // The same steady frame time as the player's kart (physics/frameClock.js)
    const delta = getFrameDelta(rawDelta);

    if (!game.gameStarted) {
      // On the grid until the race starts (again, after Retry)
      if (!atGrid.current) {
        resetOpponents(opponents);
        atGrid.current = true;
      }
    } else {
      if (atGrid.current) launchOpponents(opponents);
      atGrid.current = false;
      const { playerTracker, playerBody } = useGameStore.getState();
      updateOpponents(opponents, Math.min(delta, kartSettings.timestep.maxFrameDelta), {
        scene: state.scene,
        player: playerBody,
        playerProgress: playerTracker ? playerTracker.progress : 0,
        totalLaps: game.totalLaps,
        raceTime: game.totalTime,
        time: state.clock.elapsedTime,
      });
    }

    opponents.forEach((kart, i) => {
      const root = roots.current[i];
      if (!root) return;
      root.position.set(kart.x, kart.y, kart.z);
      root.rotation.y = kart.vehicle.heading;
      const spin = kart.vehicle.forwardSpeed * 0.6 * delta;
      wheels.current[i].forEach((wheel) => (wheel.rotation.x += spin));
    });
  });

  return opponents.map((kart, i) => (
    <group
      key={kart.index}
      ref={(root) => {
        roots.current[i] = root;
      }}
    >
      <SimpleKart
        bodyMaterial={bodyMaterials[i % bodyMaterials.length]}
        onWheel={(wheel) => {
          if (wheel && !wheels.current[i].includes(wheel)) wheels.current[i].push(wheel);
        }}
        driver={
          <Driver
            suitColor={i % 2 ? "#2b2f3a" : "#eef0f4"}
            helmetColor={COLORS[i % COLORS.length]}
            getLean={() => kart.vehicle.steer}
          />
        }
      />
    </group>
  ));
}

// The kart model without particles or wheel physics, sitting on flat ground
// (its parent group is the kart's root, at ground height + 1.61).
export function SimpleKart({ bodyMaterial, tireMaterial, trimMaterial, onWheel, castShadow = true, driver = null }) {
  const { nodes, materials } = useGLTF("/models/kart.glb");
  const trim = trimMaterial || materials.m_Body;
  return (
    <group position-y={-0.5} rotation-y={Math.PI}>
      <mesh castShadow={castShadow} geometry={nodes.body.geometry} material={bodyMaterial || materials.m_Body} position-y={-0.68}>
        <mesh geometry={nodes.d_wheel.geometry} material={trim} position={[0, 0.355, 0.542]} rotation={[-1.134, 0, 0]} />
        <mesh geometry={nodes.booster.geometry} material={trim} position={[0, 0.25, -0.55]} rotation={[0.279, 0, 0]} />
        {driver}
      </mesh>
      {[
        [nodes.wheel_2, [-0.77, -0.83, -0.7]],
        [nodes.wheel_3, [0.77, -0.83, -0.7]],
        [nodes.wheel_1, [0.7, -0.83, 0.7]],
        [nodes.wheel_0, [-0.7, -0.83, 0.7]],
      ].map(([node, position], w) => (
        <mesh key={w} geometry={node.geometry} material={tireMaterial || materials.m_Tire} position={position} ref={onWheel} />
      ))}
    </group>
  );
}
