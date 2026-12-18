import { Raycaster, Vector3 } from "three";

// Track meshes are named "ground", "ground dirt" and "ground speed"
// (see models/Mario-circuit-test.jsx). Raycasting only against them is much
// cheaper than testing the whole scene, and never hits the kart or particles.
const groundMeshesByScene = new WeakMap();

export const getGroundMeshes = (scene) => {
  let meshes = groundMeshesByScene.get(scene);
  // Keep looking until the track has loaded
  if (!meshes || meshes.length === 0) {
    meshes = [];
    scene.traverse((obj) => {
      if (obj.isMesh && obj.name.includes("ground")) meshes.push(obj);
    });
    groundMeshesByScene.set(scene, meshes);
  }
  return meshes;
};

const raycaster = new Raycaster();
raycaster.firstHitOnly = true;
const origin = new Vector3();
const DOWN = new Vector3(0, -1, 0);

// Closest ground surface below (x, fromY, z) within `far`, or null
export const castDown = (meshes, x, fromY, z, far) => {
  origin.set(x, fromY, z);
  raycaster.set(origin, DOWN);
  raycaster.far = far;
  return raycaster.intersectObjects(meshes, false)[0] || null;
};
