// Each upgrade belongs to the existing building so its terrain offset and camera
// fade follow the post office. Detach unused groups so rays never hit hidden trim.
function syncPostOffice() {
  const building = spot('post')?.group;
  if (!building) return;
  const level = save.officeLevel === 2 ? 2 : save.officeLevel === 1 ? 1 : 0;
  const data = building.userData;
  if (data.officeLevel === level) return;
  data.officeLevel = level;
  delete data.cameraBounds;
  const upgrades = (data.officeUpgrades ??= []);
  for (const [index, create] of [makeMailDrops, makePostalClock].entries()) {
    if (index < level) {
      const group = (upgrades[index] ??= create());
      if (!group.parent) building.add(group);
    } else upgrades[index]?.removeFromParent();
  }
}

// Batch the small fixed details by shape. The opening under the door stays clear.
function officeDetails(name) {
  const group = new THREE.Group(),
    boxes = [],
    buds = [];
  group.name = name;
  function batch(parts, geometry) {
    const batch = new THREE.InstancedMesh(geometry, mat(0xffffff), parts.length);
    const part = new THREE.Object3D();
    parts.forEach(([x, y, z, w, h, d, color, angle = 0], i) => {
      part.position.set(x, y, z);
      part.scale.set(w, h, d);
      part.rotation.z = angle;
      part.updateMatrix();
      batch.setMatrixAt(i, part.matrix);
      batch.setColorAt(i, new THREE.Color(color));
    });
    batch.receiveShadow = true;
    group.add(batch);
  }
  function finish() {
    batch(boxes, new THREE.BoxGeometry());
    if (buds.length) batch(buds, new THREE.SphereGeometry(1, 8, 6));
    return group;
  }
  return { group, boxes, buds, finish };
}

function makeMailDrops() {
  const { group, boxes, buds, finish } = officeDetails('officeMailDrops');
  const brass = 0xe9b450,
    ink = 0x294849;
  for (const side of [-1, 1]) {
    // Wall-mounted cabinets fit inside the existing 4.5 m collision radius.
    const x = side * 1.64,
      color = side < 0 ? 0xc45339 : 0x287573;
    const drop = roundedBox(0.87, 1.29, 0.34, 0.12, color);
    drop.position.set(x, 0.95, 3.54);
    group.add(drop);
    boxes.push(
      [x, 0.165, 3.52, 0.84, 0.32, 0.39, ink],
      [x, 1.33, 3.776, 0.74, 0.18, 0.046, brass],
      [x, 1.33, 3.81, 0.6, 0.094, 0.032, ink],
      [x, 0.86, 3.77, 0.51, 0.34, 0.026, C.cream],
      [x, 0.49, 3.77, 0.21, 0.052, 0.05, brass],
    );
    for (const edge of [-1, 1])
      boxes.push([x + edge * 0.12, 0.944, 3.79, 0.303, 0.032, 0.013, color, edge * 0.57]);
    const sill = side * 1.79;
    boxes.push(
      [sill, 1.74, 3.47, 1.48, 0.22, 0.31, 0xaa684a],
      [sill, 1.84, 3.47, 1.54, 0.08, 0.36, 0xf3b679],
      [sill, 1.9, 3.51, 1.36, 0.09, 0.17, 0x537945],
    );
    for (let i = -2; i <= 2; i++) {
      const fx = sill + i * 0.269,
        fy = i % 2 ? 2.14 : 2.07;
      const petal = [C.yellow, 0xff866e, C.cream, C.yellow, C.rose][i + 2];
      buds.push([fx, 1.962, 3.535, 0.155, 0.087, 0.11, 0x78a255, i * 0.23]);
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        buds.push([
          fx + 0.075 * Math.sin(a),
          fy + 0.075 * Math.cos(a),
          3.596,
          0.057,
          0.067,
          0.043,
          petal,
          -a,
        ]);
      }
      buds.push([fx, fy, 3.642, 0.046, 0.046, 0.031, 0xd68b37]);
    }
  }
  return finish();
}

function makePostalClock() {
  const { group, boxes, buds, finish } = officeDetails('officeClockTower');
  const brass = 0xe6ad47,
    blue = 0x275c62,
    red = 0xb94b39;
  const y = 7.65;
  const drum = mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.95, 40), mat(blue));
  drum.rotation.x = Math.PI / 2;
  drum.position.set(0, y, 3.64);
  const rim = mesh(new THREE.TorusGeometry(0.78, 0.068, 8, 40), mat(brass));
  rim.position.set(0, y, 4.12);
  const face = mesh(new THREE.CircleGeometry(0.75, 40), mat(0xfff3d4), false);
  face.position.set(0, y, 4.13);
  face.material.emissive.setHex(0xffbf63);
  group.add(drum, rim, face);
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI * i) / 6;
    boxes.push([
      Math.sin(a) * 0.612,
      y + Math.cos(a) * 0.612,
      4.15,
      0.046,
      i % 3 ? 0.081 : 0.155,
      0.021,
      blue,
      -a,
    ]);
  }
  function hand(length, width, color, z) {
    const geometry = new THREE.BoxGeometry(width, length, 0.034);
    geometry.translate(0, length / 2 - 0.041, 0);
    const pointer = mesh(geometry, mat(color), false);
    pointer.position.set(0, y, z);
    group.add(pointer);
    return pointer;
  }
  const hour = hand(0.414, 0.084, blue, 4.18),
    minute = hand(0.58, 0.052, red, 4.225);
  buds.push([0, y, 4.26, 0.081, 0.081, 0.043, brass]);
  // Use the same clock as the HUD. No new frame loop or timers while out of view.
  face.onBeforeRender = () => {
    const mins = Math.floor(gameTime * 1440);
    face.material.emissiveIntensity = nightValue * 0.86;
    if (face.userData.minute === mins) return;
    face.userData.minute = mins;
    hour.rotation.z = (-Math.PI * mins) / 360;
    minute.rotation.z = (-Math.PI * mins) / 30;
    hour.updateMatrixWorld(true);
    minute.updateMatrixWorld(true);
  };
  face.onBeforeRender();
  // Airmail stripes follow the two existing gable slopes, clear of the shop sign.
  for (const side of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const x = 1.21 + i * 0.366;
      boxes.push([
        side * x,
        7.91 - 0.49 * x,
        3.983,
        0.41,
        0.152,
        0.042,
        [red, C.cream, blue, C.cream][i % 4],
        -side * Math.atan(0.49),
      ]);
    }
  // A swallowtail pennant with an envelope visible above the roofline.
  const pole = mesh(new THREE.CylinderGeometry(0.042, 0.059, 1.68, 10), mat(brass));
  pole.position.set(0, 10, 2.5);
  group.add(pole);
  buds.push([0, 10.85, 2.5, 0.112, 0.112, 0.112, brass]);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(1.84, 0.12);
  shape.lineTo(1.49, 0.48);
  shape.lineTo(1.84, 0.89);
  shape.lineTo(0, 0.8);
  shape.closePath();
  const flag = mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.052, bevelEnabled: false }),
    mat(red),
  );
  flag.position.set(0, 9.83, 2.474);
  group.add(flag);
  boxes.push([0.77, 10.265, 2.5, 0.847, 0.485, 0.084, C.cream]);
  for (const side of [-1, 1])
    boxes.push([0.77 + side * 0.212, 10.353, 2.5, 0.506, 0.05, 0.102, red, side * 0.6]);
  return finish();
}
