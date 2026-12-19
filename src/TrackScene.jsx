import { PlayerController } from "./PlayerController";
import { Grid } from "@react-three/drei";
import Flames from "./particles/drift/flames/Flames";
import {Track} from './models/Mario-circuit-test';
import { Opponents } from "./models/Opponents";
import { Ghost } from "./models/Ghost";
import { BoostPads } from "./models/BoostPads";
import { useGameManager } from "./gameManager";
export const TrackScene = () => {
  // Computer opponents in regular mode; time trial is a solo race
  const isTimeTrial = useGameManager((state) => state.isTimeTrial);
  return (
    <>
      <PlayerController />
      <Track />
      <BoostPads />
      {!isTimeTrial && <Opponents />}
      {isTimeTrial && <Ghost />}


      <Flames />

      {/* <Grid position={[0, -1.99, 0]} infiniteGrid/> */}
    </>
  );
};
