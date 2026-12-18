import { Raycaster, Vector3 } from "three";

const raycaster = new Raycaster();
raycaster.firstHitOnly = true;
const origin = new Vector3();
const side = new Vector3();
const normal = new Vector3();
const UP = new Vector3(0, 1, 0);

// Casts three horizontal rays (centre and both front corners of the kart, at
// bumper height) along `direction` and returns the closest hit on a steep
// face (a wall, barrier block, post or tree), or null. Gentle slopes are not
// walls: the ground-following code drives over them.
//
// Returns { distance, normal } where normal is the horizontal world-space
// wall normal, pointing back towards the kart.
export const sweepForWall = (meshes, position, bumperY, direction, distance, settings) => {
  side.crossVectors(direction, UP).normalize().multiplyScalar(settings.halfWidth);
  raycaster.far = distance + settings.bumperRadius;

  let closest = null;
  for (const offset of [0, 1, -1]) {
    origin.set(position.x + side.x * offset, bumperY, position.z + side.z * offset);
    raycaster.set(origin, direction);
    for (const hit of raycaster.intersectObjects(meshes, false)) {
      if (!hit.face) continue;
      normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
      if (Math.abs(normal.y) >= settings.maxWallNormalY) continue;
      if (!closest || hit.distance < closest.distance) {
        normal.y = 0;
        normal.normalize();
        // Faces seen from the kart point towards it; guard against odd normals
        if (normal.dot(direction) > 0) normal.negate();
        closest = { distance: hit.distance, normal: normal.clone() };
      }
      break;
    }
  }
  return closest;
};
