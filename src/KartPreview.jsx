import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, useGLTF } from "@react-three/drei";
import { Suspense, useMemo, useRef } from "react";
import { SimpleKart } from "./models/Opponents";
import { Driver } from "./models/Driver";
import { createPaint } from "./models/paint";

// The kart model is Draco-compressed: decode with the local decoder
useGLTF.setDecoderPath("./draco/");

// The chosen kart turning slowly, in its paint, with its driver
function Turntable({ kart }) {
  const group = useRef(null);
  const { materials } = useGLTF("/models/kart.glb");
  const paint = useMemo(
    () => (kart.color ? createPaint(materials.m_Body, kart.color) : materials.m_Body),
    [kart, materials]
  );

  useFrame((_, delta) => {
    group.current.rotation.y += delta * 0.6;
  });

  // SimpleKart sits 1.61 above its root (the karts' ride height): lift the
  // turntable so the kart is centred on the origin, where the camera looks
  return (
    <group ref={group} position-y={0.95} rotation-y={-0.6}>
      <SimpleKart bodyMaterial={paint} castShadow={false} driver={<Driver helmetColor={kart.helmet} />} />
    </group>
  );
}

// A small 3D view of a kart for the race setup. Loaded on its own, so the
// home page does not wait for three.js.
export default function KartPreview({ kart }) {
  return (
    <Canvas dpr={[1, 2]} camera={{ position: [4.2, 1.9, 4.8], fov: 30 }} gl={{ alpha: true, antialias: true }}>
      <hemisphereLight args={["#ffffff", "#3a3f58", 1.1]} />
      <directionalLight position={[4, 6, 3]} intensity={2} />
      <Suspense fallback={null}>
        <Environment files="./hdri/empty_warehouse_01_1k.hdr" />
        <Turntable kart={kart} />
      </Suspense>
    </Canvas>
  );
}
