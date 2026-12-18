import { Buttons } from "./Buttons"
import { JoystickComponent } from "./JoystickComponent"
import { useTouchScreen } from "../hooks/useTouchScreen";
import { useGameStore } from "../store";

export const MobileControls = () => {

  const isTouchScreen = useTouchScreen();
  // A boolean, so a connected gamepad (written to the store every frame)
  // does not re-render the controls on every frame
  const hasGamepad = useGameStore((state) => !!state.gamepad);

  if(!isTouchScreen || hasGamepad) return null;
  return(
    <div className="mobile-controls">
      <JoystickComponent />
      <Buttons/>
    </div>
  )
}
