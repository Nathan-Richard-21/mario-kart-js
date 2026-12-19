import { Canvas } from "@react-three/fiber";
import { App } from "./App";
import { Bvh, Preload } from "@react-three/drei";
import { NoToneMapping } from "three";
import { PerformanceGovernor } from "./misc/PerformanceGovernor";

export const WebGPUCanvas = () => {
  
  return (
    <Canvas shadows dpr={1} gl={{ depth: false, alpha: false, antialias: false, stencil: false, toneMapping: NoToneMapping }} camera={{far: 2500}} >

          <Bvh >
            <App/>
            <Preload all/>
          </Bvh>
          <PerformanceGovernor />
          
      {/* To profile, add <Perf /> from "r3f-perf". Don't leave the import in:
          r3f-perf ships its own copy of drei, which takes over three's loading
          events in dev, so the loading screen never reaches 100%. */}
    </Canvas>
  );
}
