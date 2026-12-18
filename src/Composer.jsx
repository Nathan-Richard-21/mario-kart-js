import { Bloom, ChromaticAberration, EffectComposer, N8AO, TiltShift2, } from "@react-three/postprocessing";
import { ColorGrading } from "./ColorGradingEffect";
import { extend } from "@react-three/fiber";
import { useSettings } from "./settings";

extend({ ColorGrading });


export const Composer = () => {
  // Bloom costs ~12% of the frame time: off on low quality
  const quality = useSettings((state) => state.quality);




  return (
    <EffectComposer disableNormalPass multisampling={false}>
      <ColorGrading/>

      {quality === "high" && <Bloom luminanceThreshold={1.} intensity={0.5} mipmapBlur />}
      {/* <TiltShift2 blur={0.1}/> */}
      {/* <N8AO  aoRadius={50} distanceFalloff={0.2} intensity={40} screenSpaceRadius halfRes/> */}
    </EffectComposer>
  );
};

