import { Bvh, OrbitControls, KeyboardControls, Preload, useTexture,} from "@react-three/drei";
import { Suspense, useEffect } from "react";
import { TrackScene } from "./TrackScene";
import { Lighting } from "./misc/Lighting";
import VFXParticles from "./wawa-vfx/VFXParticles";
import { Composer } from "./Composer";
import { useThree, useFrame } from "@react-three/fiber";
import { Skid } from "./particles/drift/Skid";
import { Leva } from "leva";
import { useGameStore } from "./store";
import { useGameManager } from "./gameManager";
import { kartSettings } from "./constants";
import { useQuality } from "./graphics";
import { getFrameDelta } from "./physics/frameClock";

export const App = () => {
  const controls = [
    { name: "forward", keys: ["ArrowUp", "KeyW"] },
    { name: "backward", keys: ["ArrowDown", "KeyS"] },
    { name: "left", keys: ["ArrowLeft", "KeyA"] },
    { name: "right", keys: ["ArrowRight", "KeyD"] },
    { name: "jump", keys: ["Space"] },
    { name: "useItem", keys: ["KeyE"] },
    { name: "reset", keys: ["KeyR"] },
  ];
  
  const smokeTexture = useTexture('./textures/particles/smoke.png');
  const noiseTexture = useTexture('./textures/noise.png');
  
  const setNoiseTexture = useGameStore((state) => state.setNoiseTexture);
  const {camera} = useThree();
  
  // Select only what this component needs: subscribing to the whole store
  // re-rendered App on every frame, because updateLapTime writes to it each frame.
  const gameStarted = useGameManager((state) => state.gameStarted);
  const updateLapTime = useGameManager((state) => state.updateLapTime);
  // The floating confetti (10,000 particles) only on high quality
  const quality = useQuality();

  // Update time in both game modes
  useFrame((state, delta) => {
    if (gameStarted) {
      // Ensure delta is positive and capped the same way as the kart physics,
      // so lap times match the distance driven at any frame rate (the same
      // frame time as the karts too: physics/frameClock.js)
      const validDelta = Math.max(0, Math.min(getFrameDelta(delta), kartSettings.timestep.maxFrameDelta));

      // Convert to milliseconds for time display
      const deltaMs = validDelta * 1000;

      // Update time for both time trial and regular mode
      updateLapTime(deltaMs);
    }
  });

  useEffect(() => {
    if(camera){
      camera.layers.enable(1);
      if(noiseTexture){
        setNoiseTexture(noiseTexture);
      }
    }
  }, [camera, noiseTexture, setNoiseTexture])

  return (

      <>
          {quality === "high" && (
                <VFXParticles
            name="confettis"
            geometry={<boxGeometry args={[0.5, 1, 0.01]} />}
            settings={{
              fadeAlpha: [0, 1],
              fadeSize: [1, 0],
              intensity: 3,
              nbParticles: 10000,
              renderMode: "mesh",
              gravity: [0, 0, 0],
              frustumCulled: false,
            }}
            // alphaMap={smokeTexture}
          />
          )}

          <VFXParticles
            name="smoke"
            settings={{
              fadeAlpha: [1, 0],
              fadeSize: [0.5, 1],
              intensity: 0.5,
              nbParticles: 100,
              renderMode: "billboard",
              gravity: [0, 0, 0],
              frustumCulled: false,
            }}
            alphaMap={smokeTexture}
          />
          <VFXParticles
            name="dust"
            settings={{
              fadeAlpha: [1, 0],
              fadeSize: [0, 1],
              intensity: 10,
              nbParticles: 1000,
              renderMode: "billboard",
              gravity: [0, 1, 0],
              frustumCulled: false,
            }}
            alphaMap={smokeTexture}
          />
          {/* <Skid/> */}
          <KeyboardControls map={controls}>
                <TrackScene />
                
              <Lighting />
          </KeyboardControls>

        <Composer/>
        <Leva
          fill // default = false,  true makes the pane fill the parent dom node it's rendered in
          flat // default = false,  true removes border radius and shadow
          oneLineLabels // default = false, alternative layout for labels, with labels and fields on separate rows
          hideTitleBar // default = false, hides the GUI header
          collapsed // default = false, when true the GUI is collpased
          hidden // def
        />
      </>
  );
};
