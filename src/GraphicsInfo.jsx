import { useState } from "react";
import { useGraphics, useQuality } from "./graphics";
import { useSettings } from "./settings";

const QUALITY_OPTIONS = [
  ["auto", "Auto"],
  ["high", "High"],
  ["low", "Low"],
];

const HARDWARE_ACCELERATION_TIP =
  "Your browser is drawing the game without your graphics card, so it will stutter on any computer. " +
  "Turn on “Use graphics acceleration when available” in the browser's settings, then restart the browser.";

// Graphics settings for the pause menu: the quality, the FPS display, and
// which graphics card the browser draws with.
export function GraphicsSettings() {
  const quality = useSettings((state) => state.quality);
  const setQuality = useSettings((state) => state.setQuality);
  const showFps = useSettings((state) => state.showFps);
  const setShowFps = useSettings((state) => state.setShowFps);
  const gpu = useGraphics((state) => state.gpu);
  const softwareRendering = useGraphics((state) => state.softwareRendering);
  const inUse = useQuality();

  return (
    <>
      <div className="setting">
        <span>Graphics</span>
        <div className="setting-options">
          {QUALITY_OPTIONS.map(([value, label]) => (
            <button key={value} className={quality === value ? "active" : ""} onClick={() => setQuality(value)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {quality === "auto" && (
        <p className="setting-note">Auto lowers the graphics if your device cannot keep up. Now: {inUse === "high" ? "High" : "Low"}.</p>
      )}
      <div className="setting">
        <span>Show FPS</span>
        <div className="setting-options">
          <button className={showFps ? "active" : ""} onClick={() => setShowFps(true)}>On</button>
          <button className={!showFps ? "active" : ""} onClick={() => setShowFps(false)}>Off</button>
        </div>
      </div>
      {gpu && <p className="setting-note">Graphics card: {gpu}</p>}
      {softwareRendering && <p className="setting-warning">{HARDWARE_ACCELERATION_TIP}</p>}
    </>
  );
}

// Frame rate, graphics and render scale in the corner of the race screen
export function FpsMeter() {
  const showFps = useSettings((state) => state.showFps);
  const fps = useGraphics((state) => state.fps);
  const renderScale = useGraphics((state) => state.renderScale);
  const quality = useQuality();
  if (!showFps) return null;
  return (
    <div className={`fps-meter ${fps && fps < 50 ? "slow" : ""}`}>
      {fps || "--"} FPS · {quality === "high" ? "High" : "Low"} · {Math.round(renderScale * 100)}%
    </div>
  );
}

// A one-time warning when the browser draws without the graphics card
export function HardwareNotice() {
  const softwareRendering = useGraphics((state) => state.softwareRendering);
  const [dismissed, setDismissed] = useState(false);
  if (!softwareRendering || dismissed) return null;
  return (
    <div className="hardware-notice" role="alert">
      <span>{HARDWARE_ACCELERATION_TIP}</span>
      <button onClick={() => setDismissed(true)} aria-label="Dismiss">×</button>
    </div>
  );
}
