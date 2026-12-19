import { useEffect, useRef } from "react";
import { useGameStore } from "./store";
import { useSettings } from "./settings";
import { FINISH_PROGRESS, trackPath } from "./race/trackPath";
import { boostPads } from "./race/boosts";
import { RACER_COLORS, getKart } from "./race/karts";
import { toKmh } from "./race/stats";
import { kartSettings } from "./constants";

// Calls `update` on every animation frame until the returned function is
// called. The HUD reads the race state each frame and writes it straight to
// the page, so React does not re-render 60 times a second.
function frameLoop(update) {
  let frame = requestAnimationFrame(function tick() {
    update();
    frame = requestAnimationFrame(tick);
  });
  return () => cancelAnimationFrame(frame);
}

const BOOSTED_SPEED = kartSettings.vehicle.topSpeed * kartSettings.vehicle.boostTopSpeed;

// Speed in km/h, with a bar that fills up to boosted top speed
export function Speedometer() {
  const root = useRef(null);
  const value = useRef(null);
  const bar = useRef(null);

  useEffect(
    () =>
      frameLoop(() => {
        const { speed, isBoosting } = useGameStore.getState();
        const current = Math.abs(speed || 0);
        const text = String(toKmh(current));
        if (value.current.textContent !== text) value.current.textContent = text;
        bar.current.style.transform = `scaleX(${Math.min(current / BOOSTED_SPEED, 1)})`;
        root.current.classList.toggle("boosting", isBoosting);
      }),
    []
  );

  return (
    <div className="speedometer" ref={root}>
      <div className="speed-readout">
        <span className="speed-value" ref={value}>0</span>
        <span className="speed-unit">km/h</span>
      </div>
      <div className="speed-bar">
        <div ref={bar} />
      </div>
    </div>
  );
}

const MAP_SIZE = 150;
const MAP_PADDING = 8;

// The track seen from above (x across, z down the page, so the start
// straight runs up), scaled to the minimap
const mapTransform = (() => {
  const xs = trackPath.map((point) => point[0]);
  const zs = trackPath.map((point) => point[1]);
  const minX = Math.min(...xs);
  const minZ = Math.min(...zs);
  const scale = (MAP_SIZE - 2 * MAP_PADDING) / Math.max(Math.max(...xs) - minX, Math.max(...zs) - minZ);
  return { x: (x) => MAP_PADDING + (x - minX) * scale, y: (z) => MAP_PADDING + (z - minZ) * scale };
})();

const TRACK_POINTS = trackPath.map(([x, z]) => `${mapTransform.x(x).toFixed(1)},${mapTransform.y(z).toFixed(1)}`).join(" ");

// Minimap: the track, the boost pads, the start line, every kart
export function Minimap() {
  const opponents = useGameStore((state) => state.opponents);
  const kart = getKart(useSettings((state) => state.kart));
  const player = useRef(null);
  const dots = useRef([]);

  useEffect(
    () =>
      frameLoop(() => {
        const { playerBody, opponents: karts } = useGameStore.getState();
        karts.forEach((other, index) => {
          const dot = dots.current[index];
          if (!dot) return;
          dot.setAttribute("cx", mapTransform.x(other.x).toFixed(1));
          dot.setAttribute("cy", mapTransform.y(other.z).toFixed(1));
        });
        if (playerBody && player.current) {
          player.current.setAttribute("cx", mapTransform.x(playerBody.position.x).toFixed(1));
          player.current.setAttribute("cy", mapTransform.y(playerBody.position.z).toFixed(1));
        }
      }),
    []
  );

  const [startX, startZ] = trackPath[Math.round(FINISH_PROGRESS)];
  return (
    <svg className="minimap" viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`} aria-hidden="true">
      <polygon className="minimap-track-edge" points={TRACK_POINTS} />
      <polygon className="minimap-track" points={TRACK_POINTS} />
      <circle className="minimap-start" cx={mapTransform.x(startX)} cy={mapTransform.y(startZ)} r="3" />
      {boostPads.map((pad, index) => (
        <circle key={index} className="minimap-pad" cx={mapTransform.x(pad.x)} cy={mapTransform.y(pad.z)} r="2" />
      ))}
      {opponents.map((other, index) => (
        <circle
          key={other.index}
          ref={(dot) => {
            dots.current[index] = dot;
          }}
          r="3.2"
          fill={RACER_COLORS[other.index % RACER_COLORS.length]}
          className="minimap-kart"
        />
      ))}
      <circle ref={player} r="4.4" fill={kart.swatch} className="minimap-player" />
    </svg>
  );
}
