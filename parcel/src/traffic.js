function updateResidents(time = simTime, dt = 0) {
  residents.forEach((r) => {
    const p = r.userData.phase;
    if (r.userData.commute) walkToWork(r, dt);
    else if (r.userData.walker) {
      const a = p + Math.sin(time * 0.048 + p) * 1.15;
      r.position.x = 86 + Math.cos(a) * 10;
      r.position.z = 14 + Math.sin(a) * 7;
      const direction = Math.cos(time * 0.048 + p) >= 0 ? 1 : -1;
      r.rotation.y = Math.atan2(-Math.sin(a) * 10 * direction, Math.cos(a) * 7 * direction);
    } else r.position.x = r.userData.origin.x + Math.sin(time * 0.3 + p) * 0.35;
    r.position.y =
      terrainHeight(r.position.x, r.position.z) + Math.abs(Math.sin(time * 5 + p)) * 0.07;
    if (r.userData.arm)
      r.userData.arm.rotation.z =
        r.userData.waveUntil > time ? Math.sin(time * 12) * 0.5 + 2 : Math.sin(time * 4) * 0.2;
    if (r.userData.legs)
      r.userData.legs.forEach(
        (leg, i) =>
          (leg.rotation.x =
            r.userData.walker || r.userData.striding
              ? Math.sin(time * 5 + p + i * Math.PI) * 0.5
              : 0),
      );
  });
  if (running && !paused && !mapOpen && !gameOver) {
    const hit = residentCollision(car.position, car.position);
    if (hit) endDrive(hit.resident);
  }
}
function makeTraffic() {
  // Follow the inside lane, taking the postal shortcut rather than cutting across the depot.
  const lane = new THREE.CatmullRomCurve3(
    [
      [-21, 29],
      [-20.4, 20.2],
      [-15, 13.8],
      [-7, 11.6],
      [0, 10.9],
      [17, 11.8],
      [32, 10.9],
      [35.6, 13.5],
      [36, 20],
      [40.5, 24],
      [44.7, 25.5],
      [46.5, 35],
      [45.1, 39.4],
      [37, 37.3],
      [19, 36.2],
      [2, 35.2],
      [-14, 35.8],
      [-19, 34.9],
    ].map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true,
  );
  for (let i = 0; i < 2; i++) {
    const g = new THREE.Group();
    const body = roundedBox(1.8, 0.95, 2.8, 0.25, i ? C.peach : C.yellow);
    body.position.y = 0.9;
    g.add(body);
    const cab = roundedBox(1.6, 0.7, 1.7, 0.22, C.cream);
    cab.position.set(0, 1.65, -0.1);
    g.add(cab);
    const glass = roundedBox(1.65, 0.42, 1.33, 0.14, 0x537b81);
    glass.position.set(0, 1.66, -0.1);
    g.add(glass);
    for (const x of [-0.9, 0.9])
      for (const z of [-0.9, 0.9]) {
        const w = mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.25, 12), mat(C.ink));
        w.rotation.z = Math.PI / 2;
        w.position.set(x, 0.4, z);
        g.add(w);
      }
    const lights = [];
    for (const x of [-0.55, 0.55]) {
      const lamp = roundedBox(0.33, 0.2, 0.09, 0.045, 0xc95044);
      lamp.position.set(x, 0.9, -1.41);
      lights.push(lamp);
      g.add(lamp);
      const head = roundedBox(0.33, 0.2, 0.09, 0.045, C.cream);
      head.position.set(x, 0.9, 1.41);
      g.add(head);
    }
    Object.assign(g.userData, {
      phase: 0.25 + i * 0.5,
      lane,
      lights,
      velocity: 2.6,
      waiting: 0,
      yieldTime: 0,
    });
    scene.add(g);
    traffic.push(g);
  }
  updateTraffic(0);
}

// Signed clearance between the two oriented bodies. A negative value means overlap.
function trafficGap(x, z, angle, p, heading) {
  const dx = x - p.x,
    dz = z - p.z,
    c = Math.abs(Math.cos(angle - heading)),
    s = Math.abs(Math.sin(angle - heading));
  const a = Math.cos(angle),
    b = Math.sin(angle),
    m = Math.cos(heading),
    n = Math.sin(heading);
  return Math.max(
    Math.abs(dx * a - dz * b) - 1.47 - 0.97 * c - 1.45 * s,
    Math.abs(dx * b + dz * a) - 2.35 - 1.45 * c - 0.97 * s,
    Math.abs(dx * m - dz * n) - 0.97 - 1.47 * c - 2.35 * s,
    Math.abs(dx * n + dz * m) - 1.45 - 2.35 * c - 1.47 * s,
  );
}
function trafficBlocksMove(previous, x, z, angle, oldAngle) {
  return traffic.some((v) => {
    if (Math.abs(x - v.position.x) > 5 || Math.abs(z - v.position.z) > 5) return false;
    const next = trafficGap(x, z, angle, v.position, v.rotation.y);
    return (
      next < 0 && next < trafficGap(previous.x, previous.z, oldAngle, v.position, v.rotation.y)
    );
  });
}
function trafficPose(v, offset) {
  const state = v.userData,
    lane = state.lane,
    phase = (state.phase + offset / lane.getLength() + 1) % 1;
  const point = lane.getPointAt(phase),
    dir = lane.getTangentAt(phase);
  return { point, phase, angle: Math.atan2(dir.x, dir.z) };
}
function updateTraffic(dt) {
  for (const v of traffic) {
    const d = v.userData,
      base = trafficPose(v, 0);
    if (dt > 0) {
      const gapAt = (pose) =>
        trafficGap(car.position.x, car.position.z, yaw, pose.point, pose.angle);
      const gap = gapAt(base);
      // Sample the lane ahead so a parked van on the other side never causes a swerve.
      let clear = 8;
      if (gap < 8)
        for (let i = 0.5; i <= 8; i += 0.5) {
          if (gapAt(trafficPose(v, i)) < Math.min(0.1, gap)) {
            clear = i;
            break;
          }
        }
      for (const other of traffic)
        if (other !== v) {
          const ahead = ((1 + other.userData.phase - d.phase) % 1) * d.lane.getLength();
          clear = Math.min(clear, ahead - 2.9);
        }
      d.waiting = clear < 1.5 && Math.abs(d.velocity) < 0.05 ? d.waiting + dt : 0;
      // Give a head-on or reversing van space to manoeuvre, slowly, along the same lane.
      const headingDot = Math.cos(yaw - base.angle);
      if (
        d.waiting > 0.8 &&
        gap < 2 &&
        (headingDot < -0.5 || speed * headingDot < -0.05) &&
        gapAt(trafficPose(v, -0.6)) > gap + 0.15
      )
        d.yieldTime = 1.8;
      d.yieldTime = Math.max(0, d.yieldTime - dt);
      let desired = Math.min(2.6, Math.max(0, (clear - 1) * 0.85));
      if (d.yieldTime > 0) desired = -1.6;
      if (
        commuters.some(
          (r) =>
            r.userData.commute.u > 0 &&
            r.userData.commute.u < 1 &&
            planarDistance(r.position, base.point) < 6,
        )
      )
        desired = 0;
      if (
        desired < 0 &&
        traffic.some((other) => other !== v && planarDistance(v.position, other.position) < 4)
      )
        desired = 0;
      d.velocity += THREE.MathUtils.clamp(desired - d.velocity, -3.4 * dt, 2.1 * dt);
      const next = trafficPose(v, dt * d.velocity);
      if (gapAt(next) < Math.min(0.06, gap)) d.velocity = 0;
      else d.phase = next.phase;
    }
    const pose = trafficPose(v, 0);
    v.position.copy(pose.point);
    v.position.y = terrainHeight(v.position.x, v.position.z);
    v.rotation.y = pose.angle;
    for (const lamp of d.lights) lamp.material.emissive.setHex(d.velocity < 2.3 ? 0xff422c : 0);
  }
}
