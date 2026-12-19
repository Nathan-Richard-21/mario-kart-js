import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Color, MeshStandardMaterial, Quaternion, Vector3 } from "three";

// A low-poly racing driver sitting in the kart, built from simple shapes:
// suit, helmet with a dark visor, arms on the steering wheel and gloves.
// Coordinates are in the kart body's space (+z forward, +y up); the steering
// wheel is at (0, 0.355, 0.542).

const UP = new Vector3(0, 1, 0);

// A capsule from one point to another (an arm, a leg)
function Limb({ from, to, radius, material }) {
  const { position, quaternion, length } = useMemo(() => {
    const a = new Vector3(...from);
    const b = new Vector3(...to);
    const direction = b.clone().sub(a);
    return {
      position: a.clone().add(b).multiplyScalar(0.5),
      quaternion: new Quaternion().setFromUnitVectors(UP, direction.clone().normalize()),
      length: direction.length(),
    };
  }, [from, to]);
  return (
    <mesh position={position} quaternion={quaternion} material={material} castShadow>
      <capsuleGeometry args={[radius, length, 4, 8]} />
    </mesh>
  );
}

const SHOULDERS = [0.22, 0.64, -0.1];
const HANDS = [0.21, 0.43, 0.47];
const HIPS = [0.11, 0.16, 0.02];
const FEET = [0.16, 0.05, 0.95];
const mirror = ([x, y, z]) => [-x, y, z];

// suitColor / helmetColor: CSS colours. getLean: returns the steering (-1..1)
// each frame, so the driver leans into turns.
export function Driver({ suitColor = "#f2f4f8", helmetColor = "#ff5a36", getLean }) {
  const upperBody = useRef(null);

  const materials = useMemo(() => {
    const suit = new MeshStandardMaterial({ color: new Color(suitColor), roughness: 0.6 });
    const trim = new MeshStandardMaterial({ color: new Color(helmetColor), roughness: 0.5 });
    const helmet = new MeshStandardMaterial({ color: new Color(helmetColor), roughness: 0.25, metalness: 0.2 });
    const visor = new MeshStandardMaterial({ color: "#151a26", roughness: 0.08, metalness: 0.7 });
    const glove = new MeshStandardMaterial({ color: "#20232b", roughness: 0.7 });
    return { suit, trim, helmet, visor, glove };
  }, [suitColor, helmetColor]);

  useFrame((_, delta) => {
    if (!upperBody.current || !getLean) return;
    // Lean into the turn (and a little the other way while sliding)
    const target = -getLean() * 0.18;
    const group = upperBody.current;
    group.rotation.z += (target - group.rotation.z) * Math.min(1, delta * 6);
  });

  return (
    <group>
      {/* Legs reach forward to the pedals */}
      <Limb from={HIPS} to={FEET} radius={0.085} material={materials.suit} />
      <Limb from={mirror(HIPS)} to={mirror(FEET)} radius={0.085} material={materials.suit} />
      {/* Seat-level hips */}
      <mesh position={[0, 0.17, -0.04]} material={materials.suit} castShadow>
        <sphereGeometry args={[0.2, 12, 8]} />
      </mesh>

      <group ref={upperBody} position={[0, 0.17, -0.04]}>
        <group position={[0, -0.17, 0.04]}>
          {/* Torso, leaning back a little */}
          <mesh position={[0, 0.42, -0.1]} rotation-x={-0.25} material={materials.suit} castShadow>
            <capsuleGeometry args={[0.2, 0.3, 4, 10]} />
          </mesh>
          {/* Stripe across the chest */}
          <mesh position={[0, 0.48, -0.06]} rotation-x={-0.25} material={materials.trim}>
            <cylinderGeometry args={[0.205, 0.205, 0.07, 12]} />
          </mesh>
          {/* Arms to the steering wheel, with gloves */}
          <Limb from={SHOULDERS} to={HANDS} radius={0.065} material={materials.suit} />
          <Limb from={mirror(SHOULDERS)} to={mirror(HANDS)} radius={0.065} material={materials.suit} />
          <mesh position={HANDS} material={materials.glove} castShadow>
            <sphereGeometry args={[0.075, 10, 8]} />
          </mesh>
          <mesh position={mirror(HANDS)} material={materials.glove} castShadow>
            <sphereGeometry args={[0.075, 10, 8]} />
          </mesh>
          {/* Neck and helmet */}
          <mesh position={[0, 0.7, -0.17]} material={materials.glove}>
            <cylinderGeometry args={[0.08, 0.09, 0.1, 10]} />
          </mesh>
          <group position={[0, 0.88, -0.18]}>
            <mesh material={materials.helmet} castShadow>
              <sphereGeometry args={[0.22, 16, 12]} />
            </mesh>
            {/* Visor: a dark band across the front of the helmet */}
            <mesh position={[0, 0.01, 0.07]} scale={[1, 0.55, 1]} material={materials.visor}>
              <sphereGeometry args={[0.2, 16, 10, Math.PI / 2 - Math.PI / 2.6, (Math.PI / 2.6) * 2, Math.PI / 3, Math.PI / 3]} />
            </mesh>
            {/* Stripe over the top */}
            <mesh rotation-y={Math.PI / 2} material={materials.suit}>
              <torusGeometry args={[0.222, 0.025, 6, 20, Math.PI]} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}
