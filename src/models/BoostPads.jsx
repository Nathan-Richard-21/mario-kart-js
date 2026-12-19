import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { CanvasTexture, Color, MeshBasicMaterial, RepeatWrapping, SRGBColorSpace } from "three";
import { PAD_SIZE, boostPads } from "../race/boosts";
import { kartSettings } from "../constants";

// The road's height (it is flat; see kartSettings.ground.heightOffset)
const PAD_Y = -kartSettings.ground.heightOffset + 0.03;

// Orange chevrons pointing down the road, drawn once on a canvas
function createChevronTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  context.fillStyle = "#4a1d00";
  context.fillRect(0, 0, 128, 128);
  // Bright edges along the sides
  context.fillStyle = "#ff8a00";
  context.fillRect(0, 0, 10, 128);
  context.fillRect(118, 0, 10, 128);
  context.strokeStyle = "#ffd21f";
  context.lineWidth = 16;
  context.lineJoin = "miter";
  for (const y of [44, 108]) {
    context.beginPath();
    context.moveTo(20, y);
    context.lineTo(64, y - 32);
    context.lineTo(108, y);
    context.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(1, 2);
  return texture;
}

// The boost pads added to the track (race/boosts.js): glowing chevrons that
// scroll towards the direction of the boost.
export function BoostPads() {
  const material = useMemo(() => {
    const pad = new MeshBasicMaterial({
      map: createChevronTexture(),
      // Brighter than white, so the pads glow with bloom on high graphics
      color: new Color(1.6, 1.6, 1.6),
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    return pad;
  }, []);

  useEffect(
    () => () => {
      material.map.dispose();
      material.dispose();
    },
    [material]
  );

  useFrame((_, delta) => {
    material.map.offset.y -= delta * 1.2;
  });

  return boostPads.map((pad, index) => (
    <mesh
      key={index}
      position={[pad.x, PAD_Y, pad.z]}
      rotation={[-Math.PI / 2, 0, pad.yaw]}
      material={material}
      receiveShadow
    >
      <planeGeometry args={[PAD_SIZE.width, PAD_SIZE.length]} />
    </mesh>
  ));
}
