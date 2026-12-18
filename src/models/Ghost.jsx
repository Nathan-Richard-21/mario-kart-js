import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { useGameManager } from "../gameManager";
import { sampleGhost } from "../race/ghost";
import { SimpleKart } from "./Opponents";

// The Time Trial ghost: a see-through kart replaying the best lap,
// in step with the current lap's time.
export function Ghost() {
  const { materials } = useGLTF("/models/kart.glb");
  const root = useRef(null);
  const sample = useRef({});
  const ghost = useGameManager((state) => state.ghost);

  const [bodyMaterial, tireMaterial] = useMemo(() => {
    const ghostMaterial = (material) => {
      const copy = material.clone();
      copy.transparent = true;
      copy.opacity = 0.35;
      copy.depthWrite = false;
      copy.color.set("#9fd8ff");
      return copy;
    };
    return [ghostMaterial(materials.m_Body), ghostMaterial(materials.m_Tire)];
  }, [materials]);

  useFrame(() => {
    if (!root.current) return;
    const game = useGameManager.getState();
    const point =
      ghost && game.gameStarted && !game.gameOver && game.currentLap >= 1
        ? sampleGhost(ghost, game.currentLapTime, sample.current)
        : null;
    root.current.visible = !!point && !point.done;
    if (!point) return;
    root.current.position.set(point.x, point.y, point.z);
    root.current.rotation.y = point.yaw;
  });

  if (!ghost) return null;
  return (
    <group ref={root} visible={false}>
      <SimpleKart bodyMaterial={bodyMaterial} tireMaterial={tireMaterial} trimMaterial={bodyMaterial} castShadow={false} />
    </group>
  );
}
