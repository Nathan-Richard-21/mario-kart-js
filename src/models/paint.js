import { Color } from "three";

// A copy of the kart body's material with its orange and yellow panels
// repainted in `color`, keeping the texture's shading; the greys, the dark
// trim and the small decals stay as they are. (Tinting the whole material,
// as before, multiplied every colour of the texture and gave muddy paint.)
// All painted karts share one shader program: only the colour differs.
export function createPaint(material, color) {
  const paint = material.clone();
  const paintColor = { value: new Color(color) };
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.paintColor = paintColor;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 paintColor;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        {
          // Saturated warm texels are the paint; their brightness is the shading
          float high = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
          float low = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
          float panel = smoothstep(0.2, 0.4, high - low) * step(diffuseColor.b, diffuseColor.r);
          float shade = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          diffuseColor.rgb = mix(diffuseColor.rgb, paintColor * shade * 1.8, panel);
        }`
      );
  };
  paint.customProgramCacheKey = () => "kart-paint";
  return paint;
}
