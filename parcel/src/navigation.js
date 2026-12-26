let handoverFocus = 0,
  driveLook = 0;
function routeCue(angle, distance) {
  if (distance < 3) return '원 안에서 정차';
  const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
  if (Math.abs(turn) > 2.35) return '안전한 곳에서 유턴';
  if (Math.abs(turn) > 0.44) return turn > 0 ? '왼쪽으로' : '오른쪽으로';
  return distance < 9 ? '서서히 감속' : '직진';
}
function updateCamera(dt) {
  if (!running) {
    camera.position.set(Math.cos(simTime * 0.045) * 78, 58, Math.sin(simTime * 0.045) * 65);
    camera.lookAt(0, 0, 2);
    return;
  }
  // Only obstacle transforms are needed for the ray tests. Rendering updates the rest.
  for (const obstacle of cameraObstacles) obstacle.updateWorldMatrix(true, true);
  cameraHeading +=
    Math.atan2(Math.sin(yaw - cameraHeading), Math.cos(yaw - cameraHeading)) *
    (1 - Math.exp(-3 * dt));
  const gentle = matchMedia('(prefers-reduced-motion: reduce)').matches;
  handoverFocus = THREE.MathUtils.lerp(
    handoverFocus,
    !gentle && !iso && stopTimer > 0 ? 1 : 0,
    1 - Math.exp(-dt * 3),
  );
  driveLook = THREE.MathUtils.lerp(
    driveLook,
    !gentle && !iso ? THREE.MathUtils.clamp(speed * 0.32, -2.5, 3) : 0,
    1 - Math.exp(-dt * 4),
  );
  const changedGear = cameraGear();
  const dir = new THREE.Vector3(Math.sin(cameraHeading), 0, Math.cos(cameraHeading)),
    focus = car.position.clone().add(new THREE.Vector3(0, 1.9, 0));
  focus.addScaledVector(dir, driveLook);
  if (reverseView) dir.negate();
  const desired = car.position
    .clone()
    .add(
      iso
        ? new THREE.Vector3(-23, 29, 25)
        : dir.multiplyScalar(-15 - Math.abs(speed) * 0.35).add(new THREE.Vector3(0, 11, 0)),
    );
  if (walk) {
    focus.copy(courier.position);
    focus.y += 1.6;
    desired.copy(focus).add(new THREE.Vector3(4, 8, 9));
  }
  const safe = safeCameraPosition(focus, desired);
  cameraLift = THREE.MathUtils.lerp(
    cameraLift,
    Math.max(0, safe.y - desired.y),
    1 - Math.exp(-3 * dt),
  );
  desired.y += cameraLift;
  const candidate = changedGear
    ? desired.clone()
    : camera.position.clone().lerp(desired, 1 - Math.exp(-4 * dt * save.camSense));
  candidate.y = Math.max(
    car.position.y + 9,
    terrainHeight(candidate.x, candidate.z) + 3,
    candidate.y,
  );
  const delta = candidate.clone().sub(focus);
  if (delta.length() < 8) candidate.copy(focus).addScaledVector(delta.normalize(), 8);
  // The camera travels above roofs. Fade only the objects crossing the car silhouette during a transition.
  cameraFrame++;
  for (const obstacle of cameraObstacles) {
    if (!obstacle.userData.cameraBounds || cameraFrame % 30 === 0)
      obstacle.userData.cameraBounds = new THREE.Box3().setFromObject(obstacle);
    const bounds = obstacle.userData.cameraBounds;
    if (
      candidate.x > bounds.min.x - 0.4 &&
      candidate.x < bounds.max.x + 0.4 &&
      candidate.z > bounds.min.z - 0.4 &&
      candidate.z < bounds.max.z + 0.4
    )
      candidate.y = Math.max(candidate.y, bounds.max.y + 0.8);
  }
  camera.position.copy(candidate);
  camera.lookAt(focus);
  const occluded = new Set();
  for (const [x, z] of [
    [0, 0],
    [1.4, 0],
    [-1.4, 0],
    [0, 2.3],
    [0, -2.3],
  ]) {
    const origin = focus.clone().add(new THREE.Vector3(x, 0.3, z)),
      ray = camera.position.clone().sub(origin);
    cameraRay.set(origin, ray.normalize());
    cameraRay.near = 0.05;
    cameraRay.far = camera.position.distanceTo(origin);
    for (const hit of cameraIntersections()) {
      if (hit.object.isMesh) occluded.add(hit.object);
    }
  }
  for (const object of occluded) {
    if (!cameraFade.has(object)) {
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      cameraFade.set(
        object,
        materials.map((m) => ({
          m,
          opacity: m.opacity,
          transparent: m.transparent,
          depthWrite: m.depthWrite,
        })),
      );
    }
  }
  for (const [object, materials] of cameraFade) {
    let restored = true;
    for (const original of materials) {
      const target = occluded.has(object) ? Math.min(0.18, original.opacity) : original.opacity;
      original.m.transparent = true;
      original.m.depthWrite = false;
      original.m.opacity = THREE.MathUtils.lerp(original.m.opacity, target, 1 - Math.exp(-12 * dt));
      if (Math.abs(original.m.opacity - original.opacity) > 0.01) restored = false;
    }
    if (!occluded.has(object) && restored) {
      for (const original of materials)
        Object.assign(original.m, {
          opacity: original.opacity,
          transparent: original.transparent,
          depthWrite: original.depthWrite,
        });
      cameraFade.delete(object);
    }
  }
  camera.fov = THREE.MathUtils.lerp(
    camera.fov,
    iso ? 42 : 48 + (gentle ? 0 : Math.abs(speed) * 0.3) - handoverFocus * 5,
    1 - Math.exp(-4 * dt),
  );
  camera.updateProjectionMatrix();
}

function updateNavigation() {
  const t =
    selectedId === 'garage' ? spot('post') : selectedId === 'fuel' ? spot('fuel') : activeTarget();
  if (!t) {
    $('#nav')?.remove();
    routePoints = [];
    routeTarget = '';
    if (routeMesh) routeMesh.visible = false;
    return;
  }
  if (
    routeTarget !== t.id ||
    routeChapter !== save.chapter ||
    car.position.distanceTo(routeOrigin) > 3
  ) {
    routePoints = findRoadRoute(car.position, t.zone);
    routeTarget = t.id;
    routeChapter = save.chapter;
    routeOrigin.copy(car.position);
    showRoute();
  }
  let n = $('#nav');
  if (!n) {
    n = document.createElement('div');
    n.id = 'nav';
    n.className = 'glass';
    Object.assign(n.style, {
      position: 'absolute',
      left: '18px',
      top: '18px',
      padding: '12px',
      borderRadius: '18px',
      maxWidth: '260px',
    });
    $('#hud').append(n);
  }
  const next = routePoints.find((p) => p.distanceTo(car.position) > 4) || routePoints.at(-1);
  let distance = routePoints.length === 1 ? planarDistance(car.position, t.zone) : 0;
  for (let i = 1; i < routePoints.length; i++)
    distance += routePoints[i].distanceTo(i === 1 ? car.position : routePoints[i - 1]);
  const angle = next ? Math.atan2(next.x - car.position.x, next.z - car.position.z) - yaw : 0;
  n.innerHTML =
    '<b>' +
    t.name +
    '</b><br><span style="display:inline-block;transform:rotate(' +
    (-angle * 180) / Math.PI +
    'deg)">↑</span> ' +
    (next
      ? Math.round(distance) + ' m · ' + routeCue(angle, distance)
      : '현재 통행 가능한 도로를 찾을 수 없어요') +
    '<br><small>' +
    (t.id === 'fuel'
      ? '원 안에 정차 → E · 유료 주유'
      : orders.some(
            (o) => o.kind === 'tour' && o.state === 'cargo' && !o.visited && t.id === 'bakery',
          )
        ? '경유 · 빵집에서 정차'
        : '흰 테두리 길을 따라 원 안에 정차') +
    '</small>' +
    (next ? fuelEstimate(t) : '') +
    (roadGrade > 0.06 ? '<span class="gradeTag">↗ 오르막 · 감속 / 연료 소비 증가</span>' : '');
  if (mapOpen) drawMap();
}
function safeCameraPosition(focus, desired) {
  const clip = (q) => {
    const delta = q.clone().sub(focus),
      length = delta.length();
    if (length < 0.01) return q.clone();
    cameraRay.set(focus, delta.clone().normalize());
    cameraRay.far = length + 0.6;
    cameraRay.near = 0.05;
    const hit = cameraIntersections().find((h) => h.object.isMesh && h.object.visible);
    return hit
      ? focus.clone().addScaledVector(delta.normalize(), Math.max(0.15, hit.distance - 0.65))
      : q.clone();
  };
  // Check the vehicle's silhouette, not just its centre: foliage can hide its rear.
  const visible = (q) => {
    for (const offset of [
      [0, 0],
      [1.45, 0],
      [-1.45, 0],
      [0, 2.4],
      [0, -2.4],
    ]) {
      const origin = focus.clone().add(new THREE.Vector3(offset[0], 0.3, offset[1])),
        delta = q.clone().sub(origin);
      cameraRay.set(origin, delta.clone().normalize());
      cameraRay.near = 0.05;
      cameraRay.far = delta.length() + 0.5;
      if (cameraIntersections().some((h) => h.object.isMesh && h.object.visible)) return false;
    }
    return true;
  };
  const direct = clip(desired);
  if (direct.distanceTo(focus) >= 8 && visible(direct)) return direct;
  const candidates = [
    desired.clone().add(new THREE.Vector3(0, 9, 0)),
    desired.clone().add(new THREE.Vector3(0, 18, 0)),
    focus.clone().add(new THREE.Vector3(0, 23, 0.1)),
  ];
  for (const q of candidates) {
    if (visible(q)) return q;
  }
  // A legal driving position beside overhanging foliage may have no full-silhouette view.
  for (const q of candidates) {
    const safe = clip(q);
    if (safe.distanceTo(focus) >= 8) return safe;
  }
  return direct;
}
function clearSegment(a, b) {
  const length = Math.hypot(b.x - a.x, b.z - a.z),
    n = Math.ceil(length / 0.45);
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    if (!canDrive(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, true)) return false;
  }
  return true;
}
function buildRoadGraph() {
  navGraph = [];
  for (const curve of roadCurves) {
    const points = curve.getSpacedPoints(Math.ceil(curve.getLength() / 1.4));
    let previous = -1;
    for (const p of points) {
      p.y = 0;
      const i = navGraph.length;
      navGraph.push({ p, edges: [] });
      if (previous >= 0) {
        const d = p.distanceTo(navGraph[previous].p);
        navGraph[i].edges.push([previous, d]);
        navGraph[previous].edges.push([i, d]);
      }
      previous = i;
    }
  }
  // Junctions share close samples, so locked segments cannot be bypassed by a graph edge.
  const roadCount = navGraph.length;
  for (let i = 0; i < roadCount; i++)
    for (let j = i + 1; j < roadCount; j++) {
      const d = navGraph[i].p.distanceTo(navGraph[j].p);
      if (d < 2.1) {
        navGraph[i].edges.push([j, d]);
        navGraph[j].edges.push([i, d]);
      }
    }
  for (const s of spots) {
    const p = new THREE.Vector3(s.zone.x, 0, s.zone.z),
      i = navGraph.length;
    navGraph.push({ p, edges: [] });
    const close = navGraph
      .slice(0, roadCount)
      .map((n, j) => [j, n.p.distanceTo(p)])
      .sort((a, b) => a[1] - b[1])
      .slice(0, 6);
    for (const [j, d] of close)
      if (d < 10) {
        navGraph[i].edges.push([j, d]);
        navGraph[j].edges.push([i, d]);
      }
  }
}
function findRoadRoute(start, target) {
  if (!navGraph.length) return [];
  const goal = new THREE.Vector3(target.x, 0, target.z),
    origin = new THREE.Vector3(start.x, 0, start.z);
  if (origin.distanceTo(goal) < 2.6 && clearSegment(origin, goal))
    return [origin, goal].map((p) => p.setY(terrainHeight(p.x, p.z)));
  const nodes = navGraph.map((n) => ({ p: n.p, edges: n.edges.slice() })),
    a = nodes.length,
    b = a + 1;
  nodes.push({ p: origin, edges: [] }, { p: goal, edges: [] });
  for (const index of [a, b]) {
    const nearby = navGraph
      .map((n, i) => [i, n.p.distanceTo(nodes[index].p)])
      .sort((u, v) => u[1] - v[1]);
    let connected = 0;
    for (const [i, d] of nearby) {
      if (d > 24 || connected >= 8) break;
      if (clearSegment(nodes[index].p, nodes[i].p)) {
        nodes[index].edges.push([i, d]);
        nodes[i].edges.push([index, d]);
        connected++;
      }
    }
  }
  const distances = Array(nodes.length).fill(Infinity),
    previous = Array(nodes.length).fill(-1),
    visited = new Set();
  distances[a] = 0;
  const frontier = new RoadFrontier();
  frontier.offer(a, 0);
  while (frontier.nodes.length) {
    const { i: current, d: best } = frontier.take();
    if (visited.has(current) || best !== distances[current]) continue;
    if (current === b) break;
    visited.add(current);
    for (const [j, d] of nodes[current].edges) {
      if (visited.has(j)) continue;
      const key = save.chapter + ':' + Math.min(current, j) + ':' + Math.max(current, j);
      let clear;
      if (current < a && j < a) {
        clear = navCache.get(key);
        if (clear === undefined) {
          clear = clearSegment(nodes[current].p, nodes[j].p);
          navCache.set(key, clear);
        }
      } else clear = clearSegment(nodes[current].p, nodes[j].p);
      if (clear && best + d < distances[j]) {
        distances[j] = best + d;
        previous[j] = current;
        frontier.offer(j, distances[j]);
      }
    }
  }
  if (!Number.isFinite(distances[b])) {
    scene.userData.navFailure = {
      nodes: nodes.length,
      startLinks: nodes[a].edges.length,
      goalLinks: nodes[b].edges.length,
      visited: visited.size,
      start: origin.toArray(),
      goal: goal.toArray(),
      blocked: navGraph
        .filter((n) => !canDrive(n.p.x, n.p.z, true))
        .slice(0, 20)
        .map((n) => n.p.toArray()),
    };
    return [];
  }
  const path = [];
  for (let i = b; i >= 0; i = previous[i]) {
    path.unshift(nodes[i].p.clone());
    if (i === a) break;
  }
  return path.map((p) => p.setY(terrainHeight(p.x, p.z)));
}
function showRoute() {
  if (routeMesh) {
    scene.remove(routeMesh);
    routeMesh.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      o.geometry?.dispose();
      if (o.material)
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    });
  }
  if (!routePoints.length) {
    routeMesh = null;
    return;
  }
  const points = routePoints.filter((p, i) => !i || p.distanceTo(routePoints[i - 1]) > 0.01),
    group = new THREE.Group();
  const strip = (width, height, color) => {
    const pos = [],
      indices = [];
    let previous;
    points.forEach((p, i) => {
      const before = points[Math.max(0, i - 1)],
        after = points[Math.min(points.length - 1, i + 1)],
        dx = after.x - before.x,
        dz = after.z - before.z,
        length = Math.hypot(dx, dz) || 1,
        nx = ((dz / length) * width) / 2,
        nz = ((-dx / length) * width) / 2,
        left = { x: p.x + nx, z: p.z + nz },
        right = { x: p.x - nx, z: p.z - nz };
      if (previous)
        appendGroundPolygon([previous.left, previous.right, right, left], height, pos, indices);
      previous = { left, right };
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometry.setIndex(indices);
    const ribbon = mesh(
      geometry,
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, depthWrite: false }),
      false,
    );
    ribbon.renderOrder = 5;
    group.add(ribbon);
  };
  strip(0.86, 0.14, 0xfffcf0);
  strip(0.56, 0.145, 0x176951);
  const arrowGeometry = new THREE.BufferGeometry();
  arrowGeometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [-0.22, 0, -0.24, 0, 0, 0.04, 0.22, 0, -0.24, -0.22, 0, 0.02, 0, 0, 0.3, 0.22, 0, 0.02],
      3,
    ),
  );
  arrowGeometry.setIndex([0, 1, 3, 3, 1, 4, 1, 2, 4, 4, 2, 5]);
  const placements = [];
  let spacing = 2;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      length = a.distanceTo(b);
    while (spacing <= length) {
      placements.push({
        p: a.clone().lerp(b, spacing / length),
        angle: Math.atan2(b.x - a.x, b.z - a.z),
      });
      spacing += 5;
    }
    spacing -= length;
  }
  if (placements.length) {
    const arrows = new THREE.InstancedMesh(
      arrowGeometry,
      new THREE.MeshBasicMaterial({ color: 0xfffcf0, side: THREE.DoubleSide, depthWrite: false }),
      placements.length,
    );
    placements.forEach((a, i) => {
      tempDummy.position.set(a.p.x, terrainHeight(a.p.x, a.p.z) + 0.16, a.p.z);
      tempDummy.rotation.set(0, a.angle, 0);
      tempDummy.scale.setScalar(1);
      tempDummy.updateMatrix();
      arrows.setMatrixAt(i, tempDummy.matrix);
    });
    arrows.renderOrder = 6;
    arrows.computeBoundingSphere();
    group.add(arrows);
  } else arrowGeometry.dispose();
  group.userData = { outlineWidth: 0.86, pathWidth: 0.56, arrows: placements.length };
  routeMesh = group;
  scene.add(group);
}
