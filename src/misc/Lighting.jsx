import { Environment, Lightformer, Sky } from "@react-three/drei";
import { useRef } from "react";
import { useGameStore } from "../store";
import { useFrame } from "@react-three/fiber";
import { EnvironmentSphere } from "./EnvironmentSphere";
import { Helper } from "@react-three/drei";
import { CameraHelper } from "three";
import { useSettings } from "../settings";

export const Lighting = () => {
  const directionalLight = useRef(null)
  // Shadows cost ~18% of the frame time: off on low quality
  const quality = useSettings((state) => state.quality);
  
  useFrame(() => {

        const playerPosition = useGameStore.getState().playerPosition;
        if (!playerPosition && !directionalLight.current) return;
    
        if(playerPosition){
        // Same sun direction as before (2, 5, 2), placed further out so the
        // wider shadow area (24 x 24 units) covers nearby karts too
        directionalLight.current.position.x = playerPosition.x + 6;
        directionalLight.current.target.position.x = playerPosition.x;
    
        directionalLight.current.position.y = playerPosition.y + 15;
        directionalLight.current.target.position.y = playerPosition.y;
    
        directionalLight.current.position.z = playerPosition.z + 6 ;
        directionalLight.current.target.position.z = playerPosition.z;
    
        directionalLight.current.target.updateMatrixWorld();
        }
  })
  
  return (
    <>
      <directionalLight
            castShadow={quality === "high"}
            ref={directionalLight}
            position={[0, 0, 0]}
            intensity={3}
            color={"#FFffff"}
            shadow-bias={-0.0001}
            shadow-normalBias={0.02}
            shadow-mapSize={[2048, 2048]}
            // layers={1}
            
          >
            <orthographicCamera
              attach="shadow-camera"
              near={1}
              far={40}
              top={12}
              left={-12}
              right={12}
              bottom={-12}
            >
              {/* <Helper type={CameraHelper} /> */}
            </orthographicCamera>
          </directionalLight>
          {/* <directionalLight 
          position={[20, 20, -100]}
          color={"#FFA22B"}
          intensity={10}

          /> */}
            
          {/* Soft fill from the sky above and the grass below */}
          <hemisphereLight args={["#d6f1ff", "#5d8a3a", 0.35]} />
          {/* Depth: distant hills fade towards the sky's horizon colour */}
          <fog attach="fog" args={["#9bdbd9", 180, 1300]} />
          <EnvironmentSphere />
    </>
  );
};
