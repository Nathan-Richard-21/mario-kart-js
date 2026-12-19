import { BufferGeometry, Mesh, Raycaster, Vector3 } from "three";
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from "three-mesh-bvh";

// Use the BVH-accelerated raycast for every mesh. drei's <Bvh> only sets it on
// meshes whose geometry has no bounds tree yet, and the track's geometry is
// cached between races: after Exit and a new race, the new track meshes kept
// three's brute-force raycast, which tested every triangle on every ground ray
// (~1 fps). Meshes without a bounds tree still use the normal raycast.
Mesh.prototype.raycast = acceleratedRaycast;
BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;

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
      if (obj.isMesh && obj.name.includes("ground")) {
        if (!obj.geometry.boundsTree) obj.geometry.computeBoundsTree();
        meshes.push(obj);
      }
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
