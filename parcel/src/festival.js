// Each restoration is independent, including partial or out-of-order festival deliveries.
function syncFestival() {
  const completed = new Set(save.completed);
  const changes = [
    fitBeaconCable,
    fitBeaconGallery,
    lightBeacon,
    plantGarlands,
    setPieTable,
    hangLanterns,
  ];
  const pieces = (scene.userData.deliveryScenery ??= new Map());
  changes.forEach((create, i) => {
    const step = 6 + i;
    const existing = pieces.get(step);
    const guestsChanged =
      step === 11 && existing && existing.userData.serving !== completed.has(10);
    if (completed.has(step) === !!existing && !guestsChanged) return;
    if (existing) {
      existing.removeFromParent();
      const assets = new Set();
      existing.traverse((node) => {
        if (node.isInstancedMesh) assets.add(node);
        if (node.geometry) assets.add(node.geometry);
        if (node.material) assets.add(node.material);
      });
      assets.forEach((asset) => asset.dispose());
      pieces.delete(step);
      if (step === 11) festival = [];
      if (!completed.has(step)) return;
    }
    const group = new THREE.Group();
    group.name = create.name;
    const base = spot(i < 3 ? 'lighthouse' : 'park');
    // The pond centre is offset from its address by two metres in both axes.
    group.position.set(base.x + (i < 3 ? 0 : 2), 0, base.z - (i < 3 ? 0 : 2));
    create(group);
    pieces.set(step, group);
    scene.add(group);
  });
}

function festivalPart(group, geometry, color, x, y, z) {
  const part = mesh(geometry, mat(color), false);
  part.position.set(x, y, z);
  group.add(part);
  return part;
}

function fitBeaconCable(group) {
  // Follow the taper of the tower, ending at the brass terminal box.
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.42, 0.35, 2.02),
    new THREE.Vector3(1.29, 4.6, 1.77),
    new THREE.Vector3(1.04, 8.9, 1.42),
  ]);
  festivalPart(group, new THREE.TubeGeometry(path, 10, 0.077, 6), 0x94643a, 0, 0, 0);
  festivalPart(group, new THREE.BoxGeometry(0.65, 0.9, 0.39), 0xd69447, 1.38, 1.15, 2.05);
  festivalPart(group, new THREE.SphereGeometry(0.12, 8, 6), C.mint, 1.38, 1.23, 2.25);
}

function fitBeaconGallery(group) {
  festivalPart(group, new THREE.CylinderGeometry(2.37, 2.22, 0.19, 24), 0x486462, 0, 8.84, 0);
  for (let i = 0; i < 12; i++) {
    const angle = (Math.PI * i) / 6;
    festivalPart(
      group,
      new THREE.CylinderGeometry(0.048, 0.048, 0.83, 6),
      C.cream,
      2.22 * Math.cos(angle),
      9.28,
      2.22 * Math.sin(angle),
    );
  }
  festivalPart(group, new THREE.TorusGeometry(2.22, 0.068, 5, 36), C.cream, 0, 9.68, 0).rotation.x =
    Math.PI / 2;
}

function lightBeacon(group) {
  const glass = festivalPart(
    group,
    new THREE.CylinderGeometry(1.71, 1.77, 0.98, 24),
    0xffdda1,
    0,
    9.46,
    0,
  );
  glass.material.emissive.setHex(0xffbe60);
  glass.material.emissiveIntensity = 1.15;
}

function plantGarlands(group) {
  const n = 160;
  const flowers = new THREE.InstancedMesh(flowerGeometry(), mat(0xffffff), n);
  const foliage = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat(0x659668), n);
  const o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 6.86 + 0.22 * Math.sin(11 * a) + (i % 2) * 0.27;
    o.position.set(Math.cos(a) * r, 0.14, Math.sin(a) * r);
    o.rotation.y = i * 2.4;
    o.scale.set(0.39, 0.23, 0.37);
    o.updateMatrix();
    foliage.setMatrixAt(i, o.matrix);
    o.position.y = 0.34;
    o.scale.setScalar(1.33);
    o.updateMatrix();
    flowers.setMatrixAt(i, o.matrix);
    flowers.setColorAt(i, new THREE.Color([C.cream, 0xff828f, C.yellow, 0xb598d1][i % 4]));
  }
  group.add(foliage, flowers);
}

function setPieTable(group) {
  // The pier, serving counter and seated guests all stay over the non-drivable pond.
  for (let i = 0; i < 8; i++)
    festivalPart(
      group,
      new THREE.BoxGeometry(3.6, 0.18, 0.56),
      i % 2 ? 0xbc8659 : 0xce976a,
      4.88,
      0.18,
      -2.03 + i * 0.58,
    );
  for (const z of [-0.87, 0.87])
    festivalPart(group, new THREE.BoxGeometry(0.76, 0.8, 0.27), C.wood, 4.67, 0.67, z);
  festivalPart(group, new THREE.BoxGeometry(1.45, 0.15, 2.66), C.cream, 4.67, 1.08, 0);
  for (const z of [-0.88, 0, 0.88]) {
    festivalPart(group, new THREE.BoxGeometry(1.48, 0.19, 0.31), 0xe38178, 4.67, 1.08, z);
    festivalPart(group, new THREE.CylinderGeometry(0.38, 0.29, 0.18, 16), 0xde8f42, 4.67, 1.28, z);
    festivalPart(group, new THREE.CylinderGeometry(0.29, 0.29, 0.05, 16), 0xa54643, 4.67, 1.38, z);
    for (let j = -1; j <= 1; j++)
      festivalPart(
        group,
        new THREE.BoxGeometry(0.07, 0.04, 0.54),
        0xffc372,
        4.67 + j * 0.15,
        1.42,
        z,
      ).rotation.y = 0.18;
  }
}

function hangLanterns(group) {
  festival = [];
  const points = [];
  const paper = new THREE.SphereGeometry(0.29, 10, 8);
  const shades = [0xff9b75, 0xffdc74, 0xffbdc4].map(
    (color) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.38 }),
  );
  const at = (i) => {
    const a = (i / 35) * Math.PI * 2 - Math.PI / 5;
    return new THREE.Vector3(
      6.38 * Math.cos(a),
      4.35 - 0.75 * Math.sin(((i % 7) * Math.PI) / 7),
      6.38 * Math.sin(a),
    );
  };
  for (let i = 0; i < 35; i++) {
    const p = at(i);
    points.push(p);
    if (i % 7 === 0)
      festivalPart(group, new THREE.CylinderGeometry(0.081, 0.12, 4.45, 8), C.wood, p.x, 2.2, p.z);
    const lantern = mesh(paper, shades[i % 3], false);
    lantern.position.copy(at(i + 0.5));
    lantern.position.y -= 0.34;
    lantern.scale.y = 1.19;
    festival.push(lantern);
    group.add(lantern);
  }
  const wire = new THREE.CatmullRomCurve3(points, true);
  festivalPart(group, new THREE.TubeGeometry(wire, 100, 0.029, 5, true), C.wood, 0, 0, 0);
  group.userData.serving = save.completed.includes(10);
  if (group.userData.serving) {
    for (const sign of [-1, 1]) {
      const z = sign * 0.86;
      festivalPart(
        group,
        new THREE.CylinderGeometry(0.33, 0.44, 0.81, 10),
        sign < 0 ? C.mint : C.rose,
        3.56,
        0.68,
        z,
      );
      ellipsoid(group, [0.4, 0.4, 0.4], [3.56, 1.32, z], 0xf2c69f);
      ellipsoid(group, [0.43, 0.25, 0.42], [3.5, 1.54, z], sign < 0 ? 0x80513f : 0xc58a51);
      for (const side of [-1, 1])
        ellipsoid(group, [0.035, 0.043, 0.035], [3.93, 1.32, z + side * 0.13], C.ink);
    }
  }
}
