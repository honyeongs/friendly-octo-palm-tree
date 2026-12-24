// Static collision geometry is complete after makeWorld. During construction, e.g.
// while planting gardens, queries still use the original exhaustive tests.
let spatialIndex;
const cellWidth = 6;
const noCandidates = [];
function spatialKey(x, z) {
  return Math.floor(x / cellWidth) * 1000 + Math.floor(z / cellWidth);
}
function indexExtent(cells, a, b, radius, item) {
  // Include both sides of a cell boundary, even on the negative side of the island.
  const pad = radius + 1e-7;
  const left = Math.floor((Math.min(a.x, b.x) - pad) / cellWidth);
  const right = Math.floor((Math.max(a.x, b.x) + pad) / cellWidth);
  const bottom = Math.floor((Math.min(a.z, b.z) - pad) / cellWidth);
  const top = Math.floor((Math.max(a.z, b.z) + pad) / cellWidth);
  for (let i = left; i <= right; i++)
    for (let j = bottom; j <= top; j++) {
      const key = i * 1000 + j;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(item);
    }
}
function buildSpatialIndex() {
  const creek = new Map(),
    solids = new Map(),
    bounds = new Map();
  for (let i = 1; i < creekSamples.length; i++)
    indexExtent(creek, creekSamples[i - 1], creekSamples[i], creekWidth / 2 + CAR_R, i);
  for (const c of colliders) indexExtent(solids, c, c, c.r + CAR_R, c);
  scene.updateMatrixWorld(true);
  for (const obstacle of cameraObstacles) {
    // Children of each obstacle are rigid. Preserve a conservative local box so
    // swaying tree groups can rotate without stale world-space bounds.
    const transform = obstacle.matrixWorld.clone();
    if (!transform.determinant()) continue;
    const box = new THREE.Box3().setFromObject(obstacle).expandByScalar(1e-6);
    if (box.isEmpty()) continue;
    const local = box.clone().applyMatrix4(transform.clone().invert());
    bounds.set(obstacle, { transform, box, local, children: obstacle.children.length });
  }
  spatialIndex = {
    creek,
    solids,
    bounds,
    points: creekSamples,
    pointCount: creekSamples.length,
    objects: colliders,
    objectCount: colliders.length,
  };
}
function creekBlocksDrive(x, z) {
  const index = spatialIndex,
    limit = creekWidth / 2 + CAR_R;
  if (index?.points !== creekSamples || index.pointCount !== creekSamples.length)
    return polyDistance(x, z, creekSamples) < limit;
  const nearby = index.creek.get(spatialKey(x, z));
  if (nearby) {
    for (const i of nearby)
      if (segmentDistance(x, z, creekSamples[i - 1], creekSamples[i]) < limit) return true;
  }
  return false;
}
function nearbyColliders(x, z) {
  const index = spatialIndex;
  if (index?.objects !== colliders || index.objectCount !== colliders.length) return colliders;
  return index.solids.get(spatialKey(x, z)) || noCandidates;
}
const cameraCandidates = [];
function cameraIntersections() {
  if (!spatialIndex) return cameraRay.intersectObjects(cameraObstacles, true);
  cameraCandidates.length = 0;
  for (const obstacle of cameraObstacles) {
    const entry = spatialIndex.bounds.get(obstacle);
    // Blades rotate inside the windmill group and can extend past its initial box.
    if (entry && obstacle.userData.kind !== 'mill' && entry.children === obstacle.children.length) {
      if (!entry.transform.equals(obstacle.matrixWorld)) {
        entry.transform.copy(obstacle.matrixWorld);
        entry.box.copy(entry.local).applyMatrix4(entry.transform);
      }
      if (!cameraRay.ray.intersectsBox(entry.box)) continue;
    }
    cameraCandidates.push(obstacle);
  }
  // Keep original obstacle order, recursive triangle tests, visibility and near/far rules.
  return cameraRay.intersectObjects(cameraCandidates, true);
}
// Prioritise the shortest reachable road sample. Tie-break by graph index for stable junctions.
class RoadFrontier {
  nodes = [];
  before(a, b) {
    return a.d < b.d || (a.d === b.d && a.i < b.i);
  }
  offer(i, d) {
    const n = { i, d },
      q = this.nodes;
    let j = q.length;
    while (j > 0) {
      const k = (j - 1) >> 1;
      if (!this.before(n, q[k])) break;
      q[j] = q[k];
      j = k;
    }
    q[j] = n;
  }
  take() {
    const q = this.nodes,
      first = q[0],
      tail = q.pop();
    if (q.length) {
      let j = 0;
      while (2 * j + 1 < q.length) {
        let k = 2 * j + 1;
        if (k + 1 < q.length && this.before(q[k + 1], q[k])) k++;
        if (!this.before(q[k], tail)) break;
        q[j] = q[k];
        j = k;
      }
      q[j] = tail;
    }
    return first;
  }
}
