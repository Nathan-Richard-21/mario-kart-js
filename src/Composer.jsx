import { Bloom, ChromaticAberration, EffectComposer, N8AO, TiltShift2, } from "@react-three/postprocessing";
import { ColorGrading } from "./ColorGradingEffect";
import { extend, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { useQuality } from "./graphics";

extend({ ColorGrading });


export const Composer = () => {
  // Bloom costs ~12% of the frame time: off on low quality
  const quality = useQuality();
  const composer = useRef(null);
  const size = useThree((state) => state.size);
  const dpr = useThree((state) => state.viewport.dpr);

  // The effects render at the canvas's pixel ratio, which the auto graphics
  // setting lowers on slow devices: resize their buffers when it changes
  useEffect(() => {
    composer.current?.setSize(size.width, size.height);
  }, [dpr, size]);


  return (
    <EffectComposer ref={composer} disableNormalPass multisampling={false}>
      {/* Ambient occlusion: contact shadows where surfaces meet (high quality only) */}
      {quality === "high" && <N8AO halfRes aoRadius={2.5} distanceFalloff={1} intensity={2.2} quality="performance" />}
      <ColorGrading/>

      {quality === "high" && <Bloom luminanceThreshold={1.} intensity={0.5} mipmapBlur />}
      {/* <TiltShift2 blur={0.1}/> */}
      {/* <N8AO  aoRadius={50} distanceFalloff={0.2} intensity={40} screenSpaceRadius halfRes/> */}
    </EffectComposer>
  );
};

