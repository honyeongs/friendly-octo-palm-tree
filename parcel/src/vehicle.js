function addVanTrim(body) {
  const trim = new THREE.Group();
  trim.name = 'coachwork';
  carVisual.add(trim);
  const detail = (name, dimensions, pos, radius, color) => {
    const part = roundedBox(...dimensions, radius, color);
    part.name = name;
    part.position.set(...pos);
    trim.add(part);
    return part;
  };
  const paintPart = (part) => {
    part.material.dispose();
    part.material = body.material;
  };
  const data = carVisual.userData;
  data.lenses = [];
  data.wipers = [];
  detail('creamRoof', [2.54, 0.19, 3.97], [0, 2.95, -0.12], 0.1, C.cream);
  detail('doorTrim', [2.71, 0.08, 4.54], [0, 1.89, 0], 0.035, C.cream);
  detail('splitWindow', [0.055, 0.73, 0.055], [0, 2.46, 1.92], 0.018, C.cream);
  for (const side of [-1, 1]) {
    for (const z of [-1.3, 1.25]) {
      const arch = mesh(new THREE.TorusGeometry(0.64, 0.11, 7, 18, Math.PI), body.material);
      arch.rotation.y = (side * Math.PI) / 2;
      arch.position.set(side * 1.62, 0.61, z);
      trim.add(arch);
    }
    detail('runningBoard', [0.27, 0.11, 1.27], [1.54 * side, 0.59, -0.02], 0.045, C.cream);
    detail('mirrorArm', [0.43, 0.07, 0.07], [1.55 * side, 2.08, 1.4], 0.025, C.ink);
    paintPart(detail('mirror', [0.32, 0.4, 0.12], [1.78 * side, 2.2, 1.4], 0.09, C.mint));
    detail('mirrorGlass', [0.25, 0.32, 0.04], [1.78 * side, 2.2, 1.3], 0.07, 0x98baca);
    detail('doorHandle', [0.06, 0.08, 0.39], [side * 1.54, 1.7, -0.12], 0.02, C.cream);
    detail('rearPane', [0.07, 0.62, 1.24], [side * 1.44, 2.47, -1.04], 0.035, 0x506e73);
    const pot = new THREE.Group();
    pot.name = 'wiper';
    pot.position.set(side * 0.52, 2.16, 1.97);
    const blade = roundedBox(0.038, 0.52, 0.036, 0.01, C.ink);
    blade.position.y = 0.24;
    pot.add(blade);
    trim.add(pot);
    data.wipers.push(pot);
    const stop = detail(
      'brakeLight',
      [0.22, 0.26, 0.08],
      [1.09 * side, 1.23, -2.35],
      0.06,
      0xb33732,
    );
    const back = detail(
      'reverseLight',
      [0.22, 0.12, 0.08],
      [1.09 * side, 0.99, -2.35],
      0.045,
      0xb2c5bd,
    );
    const signal = detail(
      'turnLight',
      [0.22, 0.15, 0.08],
      [1.09 * side, 1.5, -2.35],
      0.06,
      0xc88732,
    );
    const front = detail(
      'frontTurnLight',
      [0.2, 0.15, 0.08],
      [1.16 * side, 1.58, 2.31],
      0.06,
      0xc88732,
    );
    data.lenses.push({ side, stop, back, signal, front });
  }
  // A soft oval stays visible on low settings, independent of the shadow map.
  const shadow = mesh(
    new THREE.PlaneGeometry(4.9, 6.5),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 v;void main(){vec2 p=2.*v-1.;float a=1.-smoothstep(.2,1.,dot(p,p));gl_FragColor=vec4(.105,.075,.04,.38*a);}',
    }),
    false,
  );
  shadow.name = 'contactShadow';
  shadow.position.y = 0.095;
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 3;
  car.add(shadow);
  data.shadow = shadow;
}
function animateVan() {
  const data = carVisual.userData;
  for (const { side, stop, signal, front, back } of data.lenses) {
    const flash = side * (signalSide || steer) > 0.45 && Math.sin(simTime * 8) > 0;
    stop.material.emissive.setHex(
      car.userData.braking ? 0xff2c16 : nightValue > 0.45 ? 0x6b1004 : 0,
    );
    back.material.emissive.setHex(speed < -0.1 ? 0xfffce2 : 0);
    signal.material.emissive.setHex(flash ? 0xffa918 : 0);
    front.material.emissive.copy(signal.material.emissive);
  }
  for (const arm of data.wipers) arm.rotation.z = rain ? 1.07 * Math.cos(simTime * 7) : 1.07;
  const blink = simTime % 3.85 < 0.14;
  for (const eye of data.eyes) eye.scale.y = blink ? 0.005 : 0.037;
  data.cat.rotation.z = 0.055 * Math.sin(simTime * 2.6) - steer * 0.2;
  data.cat.rotation.y = Math.sin(simTime * 0.87) * 0.38;
  data.cat.position.y = 2.46 + Math.sin(simTime * 3.2) * 0.017;
  const { x, z } = car.position,
    sx = Math.cos(yaw),
    sz = -Math.sin(yaw);
  const crossSlope = (terrainHeight(x + sx, z + sz) - terrainHeight(x - sx, z - sz)) * 0.5;
  const grade = (terrainHeight(x - sz, z + sx) - terrainHeight(x + sz, z - sx)) * 0.5;
  data.shadow.quaternion.setFromUnitVectors(
    data.shadowAxis,
    data.shadowNormal.set(-crossSlope, 1, -grade).normalize(),
  );
}
function makeCar() {
  car = new THREE.Group();
  carVisual = new THREE.Group();
  car.add(carVisual);
  scene.add(car);
  const body = roundedBox(2.65, 1.36, 4.25, 0.45, C.mint);
  body.position.y = 1.25;
  body.name = 'paint';
  carVisual.add(body);
  const cab = roundedBox(2.5, 0.96, 3.65, 0.35, C.cream);
  cab.position.set(0, 2.35, -0.15);
  carVisual.add(cab);
  const glass = roundedBox(2.12, 0.65, 0.08, 0.13, 0x537b81);
  glass.position.set(0, 2.46, 1.84);
  carVisual.add(glass);
  for (const x of [-1.44, 1.44]) {
    const side = roundedBox(0.06, 0.62, 1.56, 0.02, 0x5e8990);
    side.position.set(x, 2.47, 0.72);
    carVisual.add(side);
  }
  carVisual.userData.vanCab = carVisual.children.filter((part) => part !== body);
  for (const x of [-1.58, 1.58])
    for (const z of [-1.3, 1.25]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.58, z);
      carVisual.add(pivot);
      const tire = mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.32, 20), mat(0x3e4b48));
      tire.rotation.z = Math.PI / 2;
      pivot.add(tire);
      const hub = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.35, 16), mat(C.cream));
      hub.rotation.z = Math.PI / 2;
      tire.add(hub);
      hub.rotation.set(0, 0, 0);
      wheels.push({ pivot, tire, front: z > 0 });
    }
  for (const x of [-0.9, 0.9]) {
    const lamp = mesh(
      new THREE.SphereGeometry(0.23, 14, 10),
      new THREE.MeshStandardMaterial({
        color: C.cream,
        emissive: 0xffce70,
        emissiveIntensity: 0.1,
      }),
    );
    lamp.position.set(x, 1.27, 2.33);
    carVisual.add(lamp);
    headlights.push(lamp);
    const light = new THREE.SpotLight(0xffe8ac, 0, 24, 0.42, 0.65);
    light.position.set(x, 1.3, 2.2);
    light.target.position.set(x, 0.05, 17);
    carVisual.add(light, light.target);
    headlights.push(light);
  }
  const bumper = roundedBox(2.8, 0.22, 0.3, 0.08, C.cream);
  bumper.position.set(0, 0.76, 2.15);
  carVisual.add(bumper);
  for (const x of [-0.58, 0.58]) {
    const rear = roundedBox(0.88, 0.58, 0.08, 0.1, 0x537b81);
    rear.name = 'rearGlass';
    rear.position.set(x, 2.49, -2.156);
    carVisual.add(rear);
  }
  const rearSign = flatSign('LITTLE PARCEL', 1.7, 0.34);
  rearSign.name = 'rearBadge';
  rearSign.rotation.y = Math.PI;
  rearSign.position.set(0, 1.47, -2.39);
  carVisual.add(rearSign);
  const seam = roundedBox(0.025, 1.3, 0.03, 0.006, 0x67947f);
  seam.position.set(0, 1.25, -2.35);
  carVisual.add(seam);
  for (const x of [-0.16, 0.16]) {
    const handle = roundedBox(0.1, 0.22, 0.06, 0.025, C.cream);
    handle.position.set(x, 1.22, -2.39);
    carVisual.add(handle);
  }
  const backBumper = roundedBox(2.8, 0.2, 0.28, 0.07, C.cream);
  backBumper.position.set(0, 0.64, -2.25);
  carVisual.add(backBumper);
  for (let i = 0; i < 5; i++) {
    const rib = roundedBox(1, 0.05, 0.07, 0.01, 0x547f73);
    rib.position.set(0, 1.03 + i * 0.12, 2.34);
    carVisual.add(rib);
  }
  for (const x of [-1.08, 1.08]) {
    const rail = roundedBox(0.13, 0.2, 3.25, 0.04, C.wood);
    rail.name = 'rackRail';
    rail.position.set(x, 3.22, -0.2);
    carVisual.add(rail);
  }
  for (let i = 0; i < 5; i++) {
    const slat = roundedBox(2.2, 0.12, 0.18, 0.025, C.wood);
    slat.name = 'rackSlat';
    slat.position.set(0, 3.1, -1.55 + i * 0.65);
    carVisual.add(slat);
  }
  rackFlowers = new THREE.Group();
  carVisual.add(rackFlowers);
  for (let i = 0; i < 9; i++)
    ellipsoid(
      rackFlowers,
      [0.11, 0.09, 0.11],
      [-1.16, 3.35, -1.5 + i * 0.34],
      i % 2 ? C.rose : C.yellow,
    );
  parcelGroup = new THREE.Group();
  carVisual.add(parcelGroup);
  addVanTrim(body);
  const data = carVisual.userData;
  data.shadowAxis = new THREE.Vector3(0, 0, 1);
  data.shadowNormal = new THREE.Vector3();
  const cat = new THREE.Group();
  cat.name = 'coPilot';
  data.cat = cat;
  data.eyes = [];
  ellipsoid(cat, [0.25, 0.27, 0.22], [0, 0, 0], 0xd49d70);
  ellipsoid(cat, [0.15, 0.095, 0.055], [0, -0.075, 0.2], C.cream);
  ellipsoid(cat, [0.042, 0.032, 0.03], [0, -0.035, 0.25], 0xb36952);
  for (const x of [-0.16, 0.16]) {
    const ear = mesh(new THREE.ConeGeometry(0.1, 0.19, 3), mat(0xd49d70));
    ear.position.set(x, 0.26, 0);
    cat.add(ear);
    data.eyes.push(ellipsoid(cat, [0.025, 0.037, 0.02], [x * 0.7, 0.04, 0.21], C.ink));
    ellipsoid(cat, [0.033, 0.024, 0.02], [x, -0.055, 0.18], C.rose);
  }
  cat.position.set(-0.6, 2.46, 1.94);
  carVisual.add(cat);
  car.position.set(-32, 0, 34);
  car.rotation.y = yaw;
  applyCosmetics();
}
// Surface speed, fuel cost and suspension travel are shared by the van and the road effects.
const driveSurfaces = {
  road: { pace: 1, cost: 1, travel: 0.004, dust: 0xdcccac },
  dirt: { pace: 0.82, cost: 1.12, travel: 0.009, dust: 0xc69868 },
  grass: { pace: 0.68, cost: 1.3, travel: 0.012, dust: 0x99b365 },
};
function driveProfile(surface, slots, wet, slope, equipment) {
  const ground = driveSurfaces[surface];
  const mass = 1 + 0.025 * slots;
  const grade = THREE.MathUtils.clamp(slope, -0.6, 0.6);
  const climb = Math.max(0, grade);
  const traction = equipment.tires ? 0.45 : 1;
  const grip = 1 - traction * (wet * 0.26 + (1 - ground.pace) * 0.45);
  const pace = 1 - (1 - ground.pace) * (equipment.tires ? 0.7 : 1);
  return fleetHandling(
    {
      limit: (10 * equipment.engine * pace * (1 + Math.max(0, -grade) * 0.24)) / (1 + climb * 2.6),
      acceleration: (5.8 * Math.sqrt(pace)) / ((1 + climb * 2.5) * mass),
      gravity: grade * (grade < 0 ? 3.4 : 1.2),
      braking: (6 * grip * (equipment.brakes ? 1.35 : 1)) / mass,
      fuel:
        FUEL_PER_METRE * (ground.cost + Math.max(0, slope) * 3.8) * (equipment.economy ? 0.8 : 1),
      grip,
      ground,
    },
    equipment,
    climb,
    slots,
  );
}
function updateDrive(dt, input = null) {
  if (!running || paused || mapOpen || gameOver) return;
  if (save.fuel <= 0) {
    endDrive('fuel');
    return;
  }
  if (walk) {
    updateWalk(dt);
    return;
  }
  const previous = car.position.clone(),
    previousYaw = yaw;
  const acc =
      input?.throttle ??
      (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0),
    turn =
      input?.turn ?? (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0),
    brake = input?.brake ?? keys.Space;
  const motionSign = Math.abs(speed) > 0.1 ? Math.sign(speed) : Math.sign(acc) || 1,
    sin = Math.sin(yaw) * motionSign,
    cos = Math.cos(yaw) * motionSign;
  roadGrade =
    (terrainHeight(car.position.x + sin * 0.7, car.position.z + cos * 0.7) -
      terrainHeight(car.position.x - sin * 0.7, car.position.z - cos * 0.7)) /
    1.4;
  const surface = surfaceAt(previous.x, previous.z);
  const handling = seasonalGrip(
    driveProfile(surface, cargoSlots(), rain, roadGrade, save),
    seasonIndex(),
    save,
  );
  const state = car.userData;
  state.surface = surface;
  const velocity = Math.abs(speed);
  const sharpStop = brake && !state.braking && velocity >= 7.5;
  state.braking = !!brake;
  if (!brake) speed += acc * dt * handling.acceleration;
  if (Math.abs(speed) > 0.1 && !brake) speed -= Math.sign(speed) * handling.gravity * dt;
  if (!acc || brake) speed *= Math.exp(-2.4 * dt);
  if (brake) speed *= Math.exp(-handling.braking * dt);
  if (Math.abs(speed) < 0.035) speed = 0;
  // Ease into a slower surface rather than snapping from top speed to walking pace.
  const limit = Math.max(handling.limit * (1 - (save.damage || 0) * 0.02), velocity - dt * 5);
  speed = THREE.MathUtils.clamp(speed, -Math.min(4, limit), limit);
  steer = THREE.MathUtils.lerp(steer, turn, 1 - Math.exp(-7 * dt));
  const fast = THREE.MathUtils.smoothstep(Math.abs(speed), 5, 10);
  yaw += ((dt * speed) / 2.6) * Math.tan(steer * (0.65 - 0.15 * fast)) * (brake ? 1.15 : 1);
  // Let the travel direction lag the steering briefly only at cruising speed.
  const slipTarget = fast * steer * (0.07 + 0.31 * (1 - handling.grip) + (brake ? 0.12 : 0));
  state.slip = fast ? THREE.MathUtils.lerp(state.slip || 0, slipTarget, 1 - Math.exp(-9 * dt)) : 0;
  const dx = Math.sin(yaw - state.slip) * speed * dt,
    dz = Math.cos(yaw - state.slip) * speed * dt;
  const nx = car.position.x + dx,
    nz = car.position.z + dz;
  let impact = 0;
  if (trafficBlocksMove(previous, nx, nz, yaw, previousYaw)) {
    impact = Math.abs(speed);
    speed = 0;
    yaw = previousYaw;
  } else if (canDrive(nx, nz)) {
    placeOnGround(car, nx, nz);
  } else {
    impact = Math.abs(speed);
    speed *= -0.15;
  }
  const hit = residentCollision(previous, car.position, previousYaw, yaw);
  if (hit) {
    placeOnGround(car, hit.x, hit.z);
    yaw = hit.yaw;
    car.rotation.y = yaw;
    endDrive(hit.resident);
    return;
  }
  const distance = planarDistance(previous, car.position);
  save.fuel = Math.max(0, save.fuel - distance * handling.fuel);
  updateFuelHUD();
  if (save.fuel <= 0) {
    endDrive('fuel');
    return;
  }
  if (impact >= 1.5) {
    dent(impact);
    state.jolt = Math.min(impact / 90, 0.12) * motionSign;
    tone('bump');
    onParcelImpact(impact);
  } else if (sharpStop) {
    onParcelImpact(velocity * 0.5);
  }
  state.jolt = (state.jolt || 0) * Math.exp(-9 * dt);
  car.rotation.y = yaw;
  carVisual.rotation.z = -steer * speed * 0.008 - state.slip * 0.16;
  const front = terrainHeight(
      car.position.x + Math.sin(yaw) * 1.3,
      car.position.z + Math.cos(yaw) * 1.3,
    ),
    back = terrainHeight(
      car.position.x - Math.sin(yaw) * 1.3,
      car.position.z - Math.cos(yaw) * 1.3,
    );
  carVisual.rotation.x = THREE.MathUtils.lerp(
    carVisual.rotation.x,
    -Math.atan2(front - back, 2.6) + state.jolt + (brake ? speed * 0.01 : 0),
    1 - Math.exp(-8 * dt),
  );
  carVisual.position.y =
    Math.sin(simTime * (surface === 'road' ? 12 : 19)) * Math.abs(speed) * handling.ground.travel;
  wheels.forEach((w) => {
    w.pivot.rotation.y = w.front ? steer * 0.65 : 0;
    w.tire.rotateY((-speed * dt) / 0.52);
  });
  animateVan();
  nearSpot =
    spots.find(
      (s) =>
        s.unlock <= save.chapter &&
        Math.hypot(car.position.x - s.zone.x, car.position.z - s.zone.z) < 2.75,
    ) || null;
  visitPlace(nearSpot);
  updateService(dt);
  findSouvenir();
  if (
    save.quality !== 'low' &&
    Math.abs(speed) > 3 &&
    Math.random() < dt * (rain || surface !== 'road' ? 12 : 3)
  ) {
    const side = Math.random() < 0.5 ? -1.47 : 1.47;
    const x = car.position.x + side * Math.cos(yaw) - 1.4 * Math.sin(yaw);
    const z = car.position.z - side * Math.sin(yaw) - 1.4 * Math.cos(yaw);
    spawnParticle(x, terrainHeight(x, z) + 0.26, z, rain ? 0xb9d9e7 : handling.ground.dust, 0.45);
  }
}
function residentCollision(from, to, fromYaw = yaw, toYaw = yaw) {
  const angle = Math.atan2(Math.sin(toYaw - fromYaw), Math.cos(toYaw - fromYaw)),
    steps = Math.max(
      1,
      Math.ceil(Math.max(Math.hypot(to.x - from.x, to.z - from.z) / 0.2, Math.abs(angle) / 0.08)),
    );
  for (let step = 0; step <= steps; step++) {
    const f = step / steps,
      x = from.x + (to.x - from.x) * f,
      z = from.z + (to.z - from.z) * f,
      heading = fromYaw + angle * f,
      sin = Math.sin(heading),
      cos = Math.cos(heading);
    for (const resident of residents) {
      if (!resident.visible) continue;
      const dx = resident.position.x - x,
        dz = resident.position.z - z,
        side = dx * cos - dz * sin,
        forward = dx * sin + dz * cos,
        edgeX = Math.max(0, Math.abs(side) - 1.6),
        edgeZ = Math.max(0, Math.abs(forward) - 2.4);
      if (edgeX * edgeX + edgeZ * edgeZ <= 0.62 * 0.62) return { resident, x, z, yaw: heading };
    }
  }
  return null;
}
function endDrive(reason) {
  if (gameOver || !running || paused) return;
  const lastTrip = tripSummary();
  gameOver = true;
  boardVan();
  resetDashboard();
  speed = 0;
  steer = 0;
  keys = {};
  stopTimer = 0;
  serviceId = null;
  nearSpot = null;
  carVisual.rotation.z = 0;
  $('#gameOverMessage').textContent =
    reason === 'fuel'
      ? '연료가 모두 소진되어 운행을 마쳤습니다. 다음에는 정상 주유소에서 미리 충전해 주세요.'
      : reason.userData.name + ' 주민과 차량이 부딪혔습니다.';
  $('#gameOverMessage').textContent += lastTrip;
  const retained = {
    contrast: save.contrast,
    largePrint: save.largePrint,
    calm: save.calm,
    studio: save.studio,
    paved: save.paved,
    loft: save.loft,
    uniform: save.uniform,
    doorMode: save.doorMode,
    volume: save.volume,
    quality: save.quality,
    camSense: save.camSense,
    capacity: save.capacity,
    engine: save.engine,
    paint: save.paint,
    rack: save.rack,
    horn: save.horn,
    tank: save.tank,
    economy: save.economy,
    brakes: save.brakes,
    tires: save.tires,
    hasPeach: save.hasPeach,
    officeLevel: save.officeLevel,
    vehicle: save.vehicle,
    ownedVehicles: save.ownedVehicles,
  };
  save = {
    ...defaults,
    ...retained,
    fuel: tankSize(retained),
    completed: [],
    orders: [],
    deliveryLog: [],
  };
  orders = [];
  selectedId = null;
  nextOrderId = 1;
  gameTime = 0.29;
  lowFuelWarned = false;
  syncParcels();
  applyCosmetics();
  unlockWorld();
  updateHUD();
  renderOrders();
  updateMarker();
  routePoints = [];
  if (routeMesh) routeMesh.visible = false;
  $('#nav')?.remove();
  $('#prompt').classList.add('hidden');
  $('#notice').classList.add('hidden');
  $('#help').classList.add('hidden');
  setModal('gameOver');
  tone('gameover');
  persist();
  $('#gameOverRestart').focus();
}
function resetCrash() {
  gameOver = false;
  placeOnGround(car, -32, 34);
  yaw = 2.53;
  car.rotation.y = yaw;
  carVisual.rotation.set(0, 0, 0);
  speed = 0;
  steer = 0;
  driveLook = handoverFocus = 0;
  keys = {};
  nearSpot = null;
  stopTimer = 0;
  serviceId = null;
  cameraHeading = yaw;
  cameraLift = 0;
  routeTarget = '';
  navCache.clear();
  setModal(null);
}
function restartDrive() {
  resetCrash();
  spawnOrders();
  startGame();
  updateMarker();
  updateNavigation();
  persist();
  if (!paused) renderer.domElement.focus({ preventScroll: true });
  notify('새 배달을 시작해요. 주민과 연료를 확인해 주세요.');
}
function syncParcels() {
  if (!parcelGroup) return;
  for (const o of [...parcelGroup.children]) {
    o.traverse((m) => {
      if (m.isMesh) {
        m.geometry.dispose();
        m.material.dispose();
      }
    });
    parcelGroup.remove(o);
  }
  orders
    .filter((o) => o.state === 'cargo')
    .flatMap((o) => Array(o.slots || 1).fill(o))
    .forEach((o, i) => {
      const p = roundedBox(
        0.62,
        0.52,
        0.75,
        0.07,
        { fragile: C.rose, fresh: C.mint, night: 0x7184ae, express: C.yellow, festival: C.peach }[
          o.kind
        ] || 0xc99b6b,
      );
      p.position.set(
        ((i % 3) - 1) * 0.69,
        3.24 + Math.floor(i / 6) * 0.57,
        -1.1 + Math.floor((i % 6) / 3) * 0.9,
      );
      p.userData.birth = simTime;
      const ribbon = roundedBox(0.1, 0.54, 0.77, 0.015, C.cream);
      p.add(ribbon);
      parcelGroup.add(p);
    });
}
function applyCosmetics() {
  if (!carVisual) return;
  carVisual.getObjectByName('paint').material.color.set(save.paint === 'peach' ? C.peach : C.mint);
  rackFlowers.visible = save.rack === 'flower';
  applyFleet();
  syncPostOffice();
}
