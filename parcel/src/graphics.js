const geom = (type, ...a) => new THREE[type](...a),
  mat = (color, rough = 0.85) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02 });
function mesh(g, m, shadow = true) {
  const o = new THREE.Mesh(g, m);
  o.castShadow = shadow;
  o.receiveShadow = shadow;
  return o;
}
// Keep each building and tree separate so culling and camera fades stay local.
// Only rigid opaque trim with matching material properties can share a draw call.
function batchScenery() {
  let before = 0,
    after = 0;
  const batch = (group, skip) => {
    const parts = group.children
      .slice(skip)
      .filter(
        (o) =>
          o.isMesh &&
          !o.isInstancedMesh &&
          o.visible &&
          !o.name &&
          o.children.length === 0 &&
          o.castShadow &&
          o.receiveShadow &&
          o.material.isMeshStandardMaterial &&
          !o.material.map &&
          !o.material.transparent &&
          !o.material.vertexColors &&
          o.material.side === THREE.FrontSide &&
          !o.userData.window &&
          !o.userData.lamp &&
          o.material.roughness === 0.85 &&
          o.material.metalness === 0.02 &&
          o.material.emissive.getHex() === 0 &&
          o.geometry.attributes.normal,
      );
    if (parts.length < 3) return;
    const input = parts.map((part) => {
      part.updateMatrix();
      const geo = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
      geo.deleteAttribute('uv');
      geo.applyMatrix4(part.matrix);
      const colors = new Float32Array(geo.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) part.material.color.toArray(colors, i);
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      return geo;
    });
    const merged = mergeGeometries(input);
    input.forEach((g) => g.dispose());
    if (!merged) return;
    const material = mat(0xffffff);
    material.vertexColors = true;
    const trim = mesh(merged, material);
    trim.name = 'staticTrim';
    group.add(trim);
    group.remove(...parts);
    before += parts.length;
    after++;
  };
  for (const tree of trees) batch(tree, 0);
  for (const s of spots)
    if (s.group && !scene.userData.outerDistrictIds.includes(s.id) && s.id !== 'fuel')
      batch(s.group, 6);
  scene.userData.batches = { before, after };
}
function roundedBox(w, h, d, r = 0.25, color = C.cream) {
  const s = geom('Shape');
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: d,
    bevelEnabled: true,
    curveSegments: Math.max(w, h) > 2 ? 6 : 3,
    bevelSegments: 2,
    steps: 1,
    bevelSize: r * 0.45,
    bevelThickness: r * 0.45,
  });
  g.center();
  return mesh(g, mat(color));
}
function pitchedRoof(color) {
  const outline = new THREE.Shape();
  outline.moveTo(-4.25, 0);
  outline.lineTo(0, 2.6);
  outline.lineTo(4.25, 0);
  outline.closePath();
  const geometry = new THREE.ExtrudeGeometry(outline, {
    depth: 7.5,
    bevelEnabled: false,
    steps: 1,
  });
  geometry.translate(0, 0, -3.75);
  return mesh(geometry, mat(color));
}
function addBuilding(s) {
  const g = new THREE.Group(),
    body = roundedBox(7, 5.2, 6, 0.65, s.c);
  body.position.y = 2.8;
  g.add(body);
  const roof = pitchedRoof(s.id === 'post' ? 0x709f8d : 0xb5786d);
  roof.position.y = 5.7;
  g.add(roof);
  const door = roundedBox(1.35, 2.5, 0.22, 0.18, 0x8e664d);
  door.position.set(0, 1.45, 3.15);
  g.add(door);
  for (const x of [-2, 2]) {
    const win = roundedBox(1.25, 1.25, 0.18, 0.2, 0xffe8a0);
    win.position.set(x, 3.15, 3.18);
    win.userData.window = true;
    g.add(win);
  }
  const sign = roundedBox(4.5, 0.8, 0.22, 0.18, 0xfff3d8);
  sign.position.set(0, 5.05, 3.4);
  g.add(sign);
  g.position.set(s.x, 0, s.z);
  scene.add(g);
  colliders.push({ x: s.x, z: s.z, r: 4.5 });
  s.group = g;
  return g;
}
function addCottage(s) {
  const g = addBuilding(s);
  const fence = mat(0xfff7e6);
  for (const i of [-5, -4, -3, 3, 4, 5]) {
    const p = roundedBox(0.18, 1.05, 0.18, 0.05, 0xfff7e6);
    p.position.set(i * 0.75, 0.5, 5);
    g.add(p);
  }
  for (const side of [-1, 1]) {
    const rail = roundedBox(2.1, 0.15, 0.15, 0.04, 0xfff7e6);
    rail.position.set(side * 3, 0.65, 5);
    g.add(rail);
  }
  const mailbox = roundedBox(0.65, 0.55, 0.65, 0.18, s.c);
  mailbox.position.set(4, 0.9, 4.4);
  g.add(mailbox);
}
function addTree(x, z, scale = 1, pink = false) {
  const g = new THREE.Group();
  const trunk = mesh(geom('CylinderGeometry', 0.38, 0.55, 3.1, 9), mat(C.wood));
  trunk.position.y = 1.5;
  g.add(trunk);
  for (let i = 0; i < 5; i++) {
    const crown = mesh(
      geom('IcosahedronGeometry', 1.7, 2),
      mat(pink ? 0xf0b9bb : i % 2 ? 0x91b976 : 0x83ab6b),
    );
    crown.scale.set(1.15, 1, 0.95);
    crown.position.set(
      Math.cos(i * 1.26) * 1.05,
      3.5 + Math.sin(i * 2.1) * 0.4,
      Math.sin(i * 1.26) * 0.8,
    );
    g.add(crown);
  }
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);
  g.userData.phase = Math.random() * 6;
  scene.add(g);
  trees.push(g);
  colliders.push({ x, z, r: 1.5 * scale });
}
function addLamp(x, z) {
  const g = new THREE.Group();
  const pole = mesh(geom('CylinderGeometry', 0.1, 0.14, 3.7, 8), mat(0x53675e));
  pole.position.y = 1.85;
  g.add(pole);
  const glow = mesh(
    geom('SphereGeometry', 0.38, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xffd87e, emissive: 0xffb63f, emissiveIntensity: 0.2 }),
  );
  glow.position.y = 3.65;
  glow.userData.lamp = true;
  g.add(glow);
  g.position.set(x, 0, z);
  scene.add(g);
  colliders.push({ x, z, r: 0.25 });
}
function addResident(name, x, z, c) {
  const g = new THREE.Group();
  const index = residents.length;
  const skin = [0xf2c69f, 0xe4ad8c, 0xba8066, 0xd29c76][index % 4];
  const hair = [0x765341, 0x9f5741, 0x443736, 0x68625e, 0xb97e4d][index % 5];
  const trim = [0xfff6de, 0xb05461, 0x476977, 0x40576f, 0x945647, 0x50677e, 0x679779][index % 7];
  const body = mesh(geom('CapsuleGeometry', 0.54, 0.48, 4, 10), mat(c));
  body.position.y = 1.24;
  g.add(body);
  const face = new THREE.Group();
  face.position.y = 2.31;
  g.add(face);
  ellipsoid(face, [0.66, 0.65, 0.63], [0, 0, 0], skin);
  const eyes = [];
  for (const side of [-1, 1]) {
    eyes.push(ellipsoid(face, [0.059, 0.085, 0.055], [side * 0.22, 0.02, 0.59], C.ink));
    ellipsoid(face, [0.092, 0.056, 0.035], [side * 0.34, -0.1, 0.53], 0xe98e82);
    ellipsoid(face, [0.145, 0.31, 0.23], [side * 0.53, 0.18, 0.15], hair);
    if (index === 2) {
      const rim = mesh(new THREE.TorusGeometry(0.179, 0.022, 5, 14), mat(C.ink), false);
      rim.position.set(side * 0.2, 0.015, 0.644);
      face.add(rim);
    }
  }
  const smile = mesh(new THREE.TorusGeometry(0.107, 0.022, 5, 12, 2.0), mat(0x78493b), false);
  smile.position.set(0, -0.11, 0.615);
  smile.rotation.z = -Math.PI / 2 - 1;
  face.add(smile);
  ellipsoid(face, [0.685, 0.57, 0.59], [0, 0.16, -0.135], hair);
  ellipsoid(face, [0.46, 0.185, 0.215], [-0.15, 0.4, 0.38], hair).rotation.z = 0.24;
  if (index === 0) {
    for (const sx of [-0.36, 0, 0.36])
      ellipsoid(face, [0.37, 0.38, 0.56], [sx, 0.77 - Math.abs(sx) * 0.24, 0], C.cream);
  } else if (index % 3 === 1 && index !== 4) {
    for (const sx of [-0.58, 0.58]) ellipsoid(face, [0.25, 0.26, 0.23], [sx, 0.41, -0.18], hair);
    ellipsoid(face, [0.17, 0.15, 0.14], [0.5, 0.46, 0.31], C.yellow);
  } else if (index !== 2) {
    const hat = index === 4 ? C.yellow : index === 3 ? C.cream : trim;
    ellipsoid(face, [0.69, 0.37, 0.69], [0, 0.5, 0], hat);
    ellipsoid(face, [0.73, 0.074, 0.79], [0, 0.48, 0.12], hat);
    ellipsoid(face, [0.11, 0.11, 0.11], [0, 0.69, 0.6], index === 3 ? trim : C.cream);
  }
  ellipsoid(g, [0.55, 0.13, 0.53], [0, 1.71, 0], trim);
  const bib = roundedBox(0.64, 0.66, 0.09, 0.08, trim);
  bib.position.set(0, 1.17, 0.49);
  if (index > 1) bib.scale.y = 0.36;
  g.add(bib);
  const canopy = new THREE.Group();
  const cap = mesh(new THREE.SphereGeometry(1.15, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2), mat(c));
  cap.material.side = THREE.DoubleSide;
  cap.scale.y = 0.4;
  cap.position.set(0.03, 3.65, 0);
  const staff = mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.68, 6), mat(C.wood), false);
  staff.position.set(-0.69, 2.54, 0.18);
  canopy.add(cap, staff);
  canopy.visible = false;
  g.add(canopy);
  g.position.set(x, 0, z);
  g.userData = {
    name,
    origin: new THREE.Vector3(x, 0, z),
    phase: Math.random() * 9,
    face,
    eyes,
    smile,
    canopy,
    skin,
  };
  scene.add(g);
  residents.push(g);
}
function ellipsoid(parent, scale, pos, color) {
  const o = mesh(new THREE.SphereGeometry(1, 12, 9), mat(color));
  o.scale.set(...scale);
  o.position.set(...pos);
  parent.add(o);
  return o;
}
function labelSprite(text, size = 3) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff9e9';
  ctx.beginPath();
  ctx.roundRect(4, 4, 504, 88, 24);
  ctx.fill();
  ctx.fillStyle = '#50665b';
  ctx.font = 'bold 31px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 48, 485);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false }));
  sprite.scale.set(size, (size * 96) / 512, 1);
  return sprite;
}
function decorateBuilding(s) {
  const g = s.group;
  g.userData.kind = s.id;
  // Distinct silhouettes and shop-specific furnishings share the same safe loading apron.
  const board = flatSign(s.name.replace('Little Parcel 우체국', 'Little Parcel Co.'), 5, 0.65);
  board.position.set(0, 5.12, 3.7);
  g.add(board);
  const box = (w, h, d, x, y, z, color) => {
    const b = roundedBox(w, h, d, Math.min(0.15, h * 0.2), color);
    b.position.set(x, y, z);
    g.add(b);
    return b;
  };
  const display = (x, width = 2) => {
    const glass = box(width, 1.8, 0.13, x, 2.15, 3.43, 0x5b898b);
    glass.userData.window = true;
    box(width + 0.18, 0.16, 0.42, x, 1.15, 3.55, C.cream);
    return glass;
  };
  if (s.id === 'bakery') {
    g.children[1].scale.set(1.05, 0.8, 1);
    const dormer = roundedBox(1.7, 1.4, 1, 0.2, C.cream);
    dormer.position.set(0, 6.4, 2.2);
    g.add(dormer);
    const roundWindow = mesh(new THREE.CircleGeometry(0.42, 20), mat(0x6d9090));
    roundWindow.position.set(0, 6.4, 2.75);
    g.add(roundWindow);
    display(-2);
    display(2);
    for (let i = 0; i < 6; i++) {
      const bread = ellipsoid(
        g,
        [0.29, 0.15, 0.19],
        [-2.65 + (i % 3) * 0.6, 1.5 + Math.floor(i / 3) * 0.5, 3.57],
        0xd9a66b,
      );
      bread.rotation.z = 0.15;
    }
    const basket = box(1.5, 0.6, 0.9, -4.7, 0.5, 2.9, C.wood);
    for (let i = 0; i < 3; i++)
      ellipsoid(g, [0.13, 0.58, 0.13], [-5.15 + i * 0.35, 1, 2.9], 0xeac594);
    const breadSign = ellipsoid(g, [0.75, 0.3, 0.15], [0, 6.2, 3.55], 0xe2b16b);
  } else if (s.id === 'flower') {
    g.children[1].material.color.set(0x879e76);
    const greenhouse = box(2.8, 2.5, 3, -4.5, 1.45, -0.3, 0xc2dbcc);
    greenhouse.material.transparent = true;
    greenhouse.material.opacity = 0.65;
    for (const x of [-3, -2, 2, 3]) {
      const i = x + 3;
      const pot = mesh(new THREE.CylinderGeometry(0.27, 0.2, 0.48, 12), mat(0xc1856e));
      pot.position.set(x, 0.3, 4.3);
      g.add(pot);
      for (let j = 0; j < 3; j++)
        ellipsoid(
          g,
          [0.14, 0.16, 0.14],
          [x + Math.sin(j * 2) * 0.17, 0.8 + j * 0.09, 4.3],
          i % 2 ? C.rose : C.yellow,
        );
    }
    const arch = mesh(new THREE.TorusGeometry(1.1, 0.14, 8, 20, Math.PI), mat(0x6c936a));
    arch.position.set(0, 2.5, 3.8);
    g.add(arch);
  } else if (s.id === 'cafe') {
    g.children[1].scale.y = 0.58;
    const cafeBadge = flatSign('☕', 0.8, 0.6);
    cafeBadge.position.set(0, 5.95, 3.25);
    g.add(cafeBadge);
    display(-2, 2.25);
    display(2, 2.25);
    const terrace = box(4, 0.18, 5, 5.8, 0.1, 0.1, 0xb8a388);
    for (const z of [-1.3, 1.5]) {
      const table = mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.13, 20), mat(C.wood));
      table.position.set(5.8, 1, z);
      g.add(table);
      box(0.15, 0.9, 0.15, 5.8, 0.5, z, C.ink);
      for (const x of [4.8, 6.8]) {
        box(0.5, 0.12, 0.55, x, 0.5, z, C.mint);
        box(0.5, 0.65, 0.12, x, 0.8, z - 0.25, C.mint);
      }
      const cup = mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.22, 12), mat(C.cream));
      cup.position.set(5.8, 1.16, z);
      g.add(cup);
    }
    const umbrella = mesh(new THREE.ConeGeometry(2.2, 0.75, 16), mat(C.cream));
    umbrella.position.set(5.8, 3.6, 0);
    g.add(umbrella);
    box(0.09, 3.4, 0.09, 5.8, 1.7, 0, C.wood);
    colliders.push({ x: s.x + 5.8, z: s.z, r: 2.05 });
  } else if (s.id === 'book') {
    g.children[1].scale.y = 1.12;
    g.children[1].material.color.set(0x657d94);
    display(-2);
    display(2);
    for (const x of [-2, 2])
      for (let i = 0; i < 5; i++)
        box(
          0.25,
          0.5 + (i % 2) * 0.13,
          0.22,
          x - 0.65 + i * 0.32,
          1.65,
          3.56,
          [C.rose, C.yellow, C.mint][i % 3],
        );
    box(1.6, 1.55, 0.65, -4.5, 0.85, 2.8, C.wood);
    for (let i = 0; i < 6; i++)
      box(0.18, 0.55, 0.38, -5 + i * 0.21, 1, 3, [C.peach, C.sky, C.cream][i % 3]);
    const dormer = roundedBox(1.7, 1.4, 1.3, 0.2, C.cream);
    dormer.position.set(0, 6.5, 1.8);
    g.add(dormer);
  } else if (s.id === 'post') {
    g.children[1].scale.set(1.06, 0.85, 1.02);
    const clockFace = mesh(new THREE.CircleGeometry(0.65, 24), mat(C.cream));
    clockFace.position.set(0, 7.85, 3.52);
    g.add(clockFace);
    box(0.06, 0.43, 0.04, 0, 8, 3.58, C.ink);
    box(0.38, 0.06, 0.04, 0.17, 7.85, 3.58, C.ink);
    box(0.85, 1.25, 0.7, -4.5, 0.75, 3, C.rose);
    const mail = flatSign('POST', 0.65, 0.22);
    mail.position.set(-4.5, 1.05, 3.41);
    g.add(mail);
    const garageRoof = mesh(new THREE.ConeGeometry(2.8, 1.1, 4), mat(C.mint));
    garageRoof.rotation.y = Math.PI / 4;
    garageRoof.position.set(5.9, 3.3, 0);
    g.add(garageRoof);
    for (const x of [4.2, 7.6]) box(0.2, 3, 0.2, x, 1.5, 0, C.wood);
  } else if (s.id === 'harbor') {
    g.children[1].scale.y = 0.65;
    const shutter = box(6.3, 2.9, 0.22, 0, 2, 3.5, 0x95aaa3);
    shutter.name = 'marketShutter';
    for (const x of [-2.3, 2.3]) {
      box(1.3, 0.7, 1, x, 0.5, 4.25, C.wood);
      for (let j = 0; j < 3; j++)
        ellipsoid(g, [0.25, 0.15, 0.15], [x - 0.4 + j * 0.36, 0.96, 4.25], 0x9fbabd);
    }
  }
  if (!s.id.startsWith('home')) {
    const length = s.id === 'flower' ? 4.4 : 6.3;
    for (let i = 0; i < 7; i++) {
      const awning = box(
        length / 7,
        0.14,
        1.25,
        -length / 2 + ((i + 0.5) * length) / 7,
        4.08,
        3.8,
        i % 2 ? s.c : C.cream,
      );
      awning.rotation.x = 0.16;
    }
  } else {
    const number = Number(s.id.slice(4));
    const roofs = [
      0xb76a5c, 0x597c71, 0xb36979, 0x5f7787, 0xc58b5c, 0x668991, 0xb15b47, 0x897299, 0xc77f5f,
      0x53687f, 0x567c67, 0xa67048,
    ];
    g.children[1].scale.y = [0.78, 1.08, 0.91, 1.2][number % 4];
    g.children[1].material.color.set(roofs[number - 1] ?? 0x8c7764);
    const shutter = box(0.35, 1.3, 0.15, -2.85, 3.15, 3.4, 0x86a48d);
    box(0.35, 1.3, 0.15, 2.85, 3.15, 3.4, 0x86a48d);
  }
  const chimney = box(0.7, 1.7, 0.7, 2, 7, 0, 0xb17b65);
  chimney.name = 'chimney';
  puffs.push({ x: s.x + 2, z: s.z, y: terrainHeight(s.x, s.z) + 7.7, phase: Math.random() * 8 });
  refineFacade(s, box);
  cladBuilding(s);
}
// Local batches keep each house's trim together during camera fades.
function cladBuilding(s) {
  const g = s.group,
    roof = g.children[1],
    home = s.id.startsWith('home');
  const number = home ? Number(s.id.slice(4)) : 0;
  const trim = [],
    panes = [],
    ivory = 0xffefd4;
  const accent = home ? roof.material.color.getHex() : 0x637c70;
  const board = (x, y, z, w, h, d, color, roll = 0) => trim.push([x, y, z, w, h, d, color, roll]);
  const halfWidth = 3.8 * g.children[0].scale.x;
  const glass = number % 2 ? 0x70969b : 0x658798;
  for (const side of [-1, 1]) {
    // Side windows and sills under a deep projecting eave.
    const x = side * (halfWidth + 0.055);
    board(x, 0.57, 0, 0.1, 0.55, 5.66, accent);
    board(x, 5.42, 0, 0.22, 0.22, 6.38, ivory);
    for (const z of [-1.38, 1.38]) {
      if (s.id === 'flower' && side === -1) continue;
      board(x, 2.72, z, 0.14, 1.97, 1.74, ivory);
      panes.push([x + side * 0.1, 2.72, z, 0.08, 1.7, 1.48, glass, 0]);
      board(x + side * 0.16, 2.72, z, 0.07, 1.74, 0.075, ivory);
      board(x + side * 0.16, 3, z, 0.07, 0.088, 1.5, ivory);
      board(x, 1.72, z, 0.5, 0.16, 1.94, accent);
    }
    const bx = side * 1.83;
    board(bx, 2.85, -3.34, 1.91, 2.04, 0.15, ivory);
    panes.push([bx, 2.85, -3.44, 1.68, 1.83, 0.08, glass, 0]);
    board(bx, 2.85, -3.5, 0.09, 1.85, 0.07, ivory);
    board(bx, 3.15, -3.5, 1.74, 0.09, 0.07, ivory);
    board(bx, 1.81, -3.49, 2.12, 0.25, 0.52, accent);
    board(bx, 2.04, -3.57, 1.7, 0.27, 0.3, 0x699465);
    for (let j = -1; j <= 1; j++)
      board(bx + j * 0.46, 2.19, -3.6, 0.23, 0.19, 0.2, j === 0 ? C.yellow : C.peach, 0.3 * j);
    if (home) {
      board(side * 2, 3.16, 3.41, 1.36, 0.087, 0.075, ivory);
      board(side * 2, 3.16, 3.41, 0.08, 1.33, 0.075, ivory);
      board(side * 0.78, 1.48, 3.37, 0.14, 2.84, 0.16, ivory);
    }
  }
  board(0, 0.6, -3.34, 6.55, 0.59, 0.14, accent);
  board(0, 5.37, -3.35, 6.9, 0.24, 0.2, ivory);
  if (home) {
    board(0, 2.91, 3.37, 1.72, 0.16, 0.16, ivory);
    board(0, 2.17, 3.38, 0.86, 0.66, 0.08, glass);
    board(0.42, 1.33, 3.48, 0.14, 0.14, 0.15, C.yellow);
    board(4, 0.34, 4.4, 0.15, 0.66, 0.15, C.wood);
    board(4, 1, 4.82, 0.45, 0.075, 0.05, C.ink);
    if (number % 3 === 2 && number >= 7) {
      for (const x of [-1.45, -0.73, 0, 0.73, 1.45]) board(x, 4.36, 4.42, 0.08, 0.6, 0.08, ivory);
      board(0, 4.65, 4.42, 3.08, 0.09, 0.1, accent);
    }
  }
  if (roof.visible) {
    const rise = 2.6 * roof.scale.y,
      span = 4.25 * roof.scale.x;
    const depth = 7.5 * roof.scale.z;
    for (const side of [-1, 1]) {
      const slope = -side * Math.atan2(rise, span);
      for (const end of [-1, 1])
        board(
          (side * span) / 2,
          5.7 + rise / 2,
          end * (depth / 2 + 0.04),
          Math.hypot(span, rise) + 0.15,
          0.17,
          0.19,
          ivory,
          slope,
        );
      for (let i = 1; i < 6; i++)
        board(
          (side * span * i) / 6,
          5.72 + rise * (1 - i / 6),
          0,
          0.11,
          0.072,
          depth,
          roof.material.color.clone().multiplyScalar(0.82).getHex(),
          slope,
        );
      board(side * span, 5.67, 0, 0.18, 0.19, depth + 0.12, ivory);
    }
    board(0, 5.74 + rise, 0, 0.25, 0.19, depth + 0.29, accent);
    if (home && rise > 2.2) {
      for (const end of [-1, 1]) {
        board(0, 6.62, end * 3.8, 1.3, 1.16, 0.14, ivory);
        panes.push([0, 6.62, end * 3.9, 1.08, 0.94, 0.07, glass, 0]);
        board(0, 6.62, end * 3.96, 0.08, 0.94, 0.07, ivory);
      }
    }
  }
  for (const parts of [trim, panes]) {
    const batch = new THREE.InstancedMesh(new THREE.BoxGeometry(), mat(0xffffff), parts.length);
    const dummy = new THREE.Object3D();
    parts.forEach(([x, y, z, w, h, d, color, roll], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(w, h, d);
      dummy.rotation.z = roll;
      dummy.updateMatrix();
      batch.setMatrixAt(i, dummy.matrix);
      batch.setColorAt(i, new THREE.Color(color));
    });
    batch.userData.window = parts === panes;
    batch.receiveShadow = true;
    // The underlying walls and roof already participate in visibility tests.
    batch.raycast = () => {};
    g.add(batch);
  }
}
function refineFacade(s, box) {
  const g = s.group,
    roof = g.children[1];
  const baseColor =
    s.id === 'book'
      ? 0x677f87
      : s.id === 'flower'
        ? 0x769a7c
        : s.id === 'post'
          ? 0x628977
          : 0xd2ac85;
  box(6.7, 0.55, 0.1, 0, 0.55, 3.32, baseColor);
  for (const x of [-3.3, 3.3]) box(0.22, 4.6, 0.16, x, 2.75, 3.38, C.cream);
  // Shopfront framing remains inside the original collision footprint.
  if (!s.id.startsWith('home')) for (const win of g.children.slice(3, 5)) win.visible = false;
  if (s.id === 'bakery') {
    for (const x of [-2, 2]) {
      for (const edge of [-1.1, 1.1]) box(0.1, 1.95, 0.12, x + edge, 2.15, 3.55, C.cream);
      box(2.3, 0.1, 0.14, x, 3.16, 3.55, C.cream);
      box(0.08, 1.8, 0.14, x, 2.15, 3.6, C.cream);
    }
    for (let i = 0; i < 5; i++) box(6.5, 0.045, 0.055, 0, 3.6 + i * 0.22, 3.35, 0xe8d0ac);
    box(1.75, 0.18, 1.25, 0, 0.12, 3.78, 0xc8b59b);
  } else if (s.id === 'flower') {
    roof.scale.set(1.03, 0.32, 1);
    roof.material.color.set(0x738f72);
    g.children[5].material.color.set(0xe4ebd8);
    for (const x of [-2, 2]) {
      const pane = box(1.55, 1.65, 0.12, x, 2.7, 3.44, 0x789c91);
      pane.userData.window = true;
      box(1.7, 0.13, 0.16, x, 1.85, 3.54, C.cream);
      for (const z of [-0.65, 0.65]) box(0.08, 1.8, 0.14, x + z, 2.7, 3.54, C.cream);
    }
    for (const x of [-5.85, -4.5, -3.15]) box(0.09, 2.6, 0.1, x, 1.5, 1.27, C.cream);
    for (const y of [0.4, 1.5, 2.7]) box(2.8, 0.09, 0.1, -4.5, y, 1.27, C.cream);
    const glassRoof = pitchedRoof(0xa9cbb3);
    glassRoof.scale.set(0.38, 0.35, 0.43);
    glassRoof.position.set(-4.5, 2.8, -0.3);
    g.add(glassRoof);
    for (const x of [-3.15, 3.15])
      for (let i = 0; i < 4; i++)
        ellipsoid(g, [0.16, 0.22, 0.07], [x, 1.9 + i * 0.5, 3.58], 0x74966b);
  } else if (s.id === 'cafe') {
    roof.visible = false;
    const hip = mesh(new THREE.ConeGeometry(5.2, 1.65, 4), mat(0x7b8d88));
    hip.rotation.y = Math.PI / 4;
    hip.scale.z = 0.93;
    hip.position.y = 6.4;
    g.add(hip);
    box(7.4, 0.22, 6.35, 0, 5.65, 0, C.cream);
    for (const x of [-2, 2]) {
      box(2.4, 0.1, 0.16, x, 3.15, 3.58, C.cream);
      box(0.1, 1.8, 0.16, x, 2.15, 3.58, C.cream);
    }
    for (const x of [-2.1, 2.1])
      for (let i = 0; i < 6; i++) box(2.35, 0.055, 0.08, x, 0.85 + i * 0.19, 3.35, 0xd0b58e);
  } else if (s.id === 'book') {
    roof.scale.set(0.91, 1.25, 0.96);
    g.children[0].scale.x = 0.92;
    for (const x of [-2, 2]) {
      box(0.12, 2.05, 0.15, x - 1.05, 2.15, 3.57, C.cream);
      box(0.12, 2.05, 0.15, x + 1.05, 2.15, 3.57, C.cream);
      box(2.2, 0.1, 0.15, x, 3.18, 3.57, C.cream);
      box(2.2, 0.1, 0.15, x, 2.1, 3.58, C.cream);
    }
    for (const x of [-2.7, 2.7]) box(0.16, 4.3, 0.12, x, 2.8, 3.4, 0x617980);
    for (const x of [-1, 1]) {
      const round = mesh(new THREE.CircleGeometry(0.34, 20), mat(0x709293));
      round.position.set(x * 1.8, 6.35, 3.7);
      g.add(round);
    }
  } else if (s.id === 'post') {
    for (const x of [-2.1, 2.1])
      for (let i = 0; i < 8; i++) box(2.35, 0.055, 0.08, x, 0.95 + i * 0.4, 3.35, 0x80a891);
    for (const x of [-2, 2]) {
      const frame = mesh(new THREE.RingGeometry(0.6, 0.74, 24), mat(C.cream));
      frame.position.set(x, 3.05, 3.52);
      g.add(frame);
      const pane = mesh(new THREE.CircleGeometry(0.6, 24), mat(0x73979b));
      pane.position.set(x, 3.05, 3.5);
      pane.userData.window = true;
      g.add(pane);
      box(0.075, 1.2, 0.1, x, 3.05, 3.55, C.cream);
      box(1.2, 0.075, 0.1, x, 3.05, 3.55, C.cream);
    }
    box(1.85, 1.7, 1.5, 0, 7.65, 2.5, C.cream);
    const cap = mesh(new THREE.ConeGeometry(1.4, 0.85, 4), mat(0x628977));
    cap.rotation.y = Math.PI / 4;
    cap.position.set(0, 8.9, 2.5);
    g.add(cap);
    const slots = box(0.6, 0.09, 0.08, -4.5, 1.37, 3.42, C.ink);
    slots.name = 'postboxSlot';
  } else if (s.id.startsWith('home')) {
    const index = +s.id.slice(4);
    for (const x of [-2, 2]) {
      box(1.5, 0.3, 0.5, x, 2.34, 3.56, 0xb08d6b);
      for (let i = 0; i < 4; i++)
        ellipsoid(
          g,
          [0.13, 0.12, 0.13],
          [x - 0.48 + i * 0.32, 2.6, 3.6],
          index % 2 ? C.rose : C.yellow,
        );
    }
    if (index % 2) {
      box(2.5, 0.18, 1.5, 0, 3.5, 3.9, 0x86a28e);
      for (const x of [-1.1, 1.1]) box(0.12, 3.3, 0.12, x, 1.65, 4.42, C.cream);
    }
  }
  g.userData.facadeRefined = true;
}
function pointField(count, color, size, spread, y0, y1) {
  const pos = [];
  for (let i = 0; i < count; i++) {
    const x = WORLD.x + (Math.random() - 0.5) * spread * 2,
      z = WORLD.z + (Math.random() - 0.5) * spread * 1.8;
    pos.push(x, y0 + Math.random() * (y1 - y0) + (y0 < 5 ? terrainHeight(x, z) : 0), z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const p = new THREE.Points(
    g,
    new THREE.PointsMaterial({ color, size, transparent: true, opacity: 0, depthWrite: false }),
  );
  scene.add(p);
  return p;
}
function makeDetails() {
  flowerInstances = new THREE.InstancedMesh(flowerGeometry(), mat(C.rose), 480);
  const beds = [
    [-21, 1],
    [-11, 1],
    [-5, -1],
    [5, -1],
    [12, -2],
    [22, -2],
    [27, -1],
    [37, -1],
    [-3, 29],
    [7, 29],
    [14, 30],
    [24, 30],
    [32, 31],
    [42, 31],
    [55, 18],
    [-36, 22],
    [-27, 22],
    [2, -31],
    [12, -31],
    [20, -33],
    [30, -33],
    [39, -29],
    [49, -29],
    [-51, -28],
  ];
  const stems = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.014, 0.019, 0.3, 5),
    mat(0x5d865b),
    480,
  );
  stems.name = 'flowerStems';
  for (let i = 0; i < 480; i++) {
    const center = beds[i % beds.length],
      a = i * 2.399,
      r = 0.18 + (((i * 7) % 17) / 17) * 0.9,
      x = center[0] + Math.cos(a) * r,
      z = center[1] + Math.sin(a) * r;
    tempDummy.position.set(x, 0.48, z);
    tempDummy.scale.set(0.95, 0.42, 0.95);
    tempDummy.rotation.set(0, a, 0);
    tempDummy.updateMatrix();
    flowerInstances.setMatrixAt(i, tempDummy.matrix);
    flowerInstances.setColorAt(i, new THREE.Color([C.rose, C.cream, C.yellow][i % 3]));
    tempDummy.position.set(x, 0.33, z);
    tempDummy.scale.setScalar(1);
    tempDummy.updateMatrix();
    stems.setMatrixAt(i, tempDummy.matrix);
  }
  scene.add(flowerInstances, stems);
  for (const [x, z] of beds) {
    const bed = roundedBox(2.6, 0.18, 2.2, 0.25, 0x92795e);
    bed.position.set(x, 0.07, z);
    scene.add(bed);
    ellipsoid(scene, [1.1, 0.23, 0.85], [x, 0.23, z], 0x7fa16a);
  }
  makePlannedGardens();
  makePostalGreen();
  for (const [x, z] of [
    [0, 23],
    [8, 23],
    [55, 22],
    [-59, -25],
  ]) {
    const b = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const slat = roundedBox(2.8, 0.13, 0.24, 0.035, C.wood);
      slat.position.set(0, 0.75, i * 0.3);
      b.add(slat);
    }
    const back = roundedBox(2.8, 0.6, 0.15, 0.05, C.wood);
    back.position.set(0, 1.15, -0.1);
    b.add(back);
    for (const a of [-1, 1]) {
      const leg = roundedBox(0.15, 0.7, 0.7, 0.04, C.ink);
      leg.position.set(a, 0.35, 0.2);
      b.add(leg);
    }
    b.position.set(x, 0, z);
    scene.add(b);
    colliders.push({ x, z: z + 0.2, r: 1.35 });
    const pad = mesh(new THREE.CircleGeometry(2, 24), mat(0xded4ba));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(x, 0.026, z);
    scene.add(pad);
  }
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    ellipsoid(g, [0.17, 0.15, 0.25], [0, 0, 0], C.cream);
    for (const x of [-1, 1]) ellipsoid(g, [0.22, 0.035, 0.12], [x * 0.2, 0.06, 0], C.ink);
    g.position.set(
      ...[
        [-50, 0.22, -16],
        [52, 0.22, 22],
        [-25, 0.22, 17],
        [9, 0.22, 26],
        [43, 0.22, -24],
        [29, 0.22, 43],
      ][i],
    );
    g.userData.home = g.position.clone();
    g.userData.fly = 0;
    scene.add(g);
    birds.push(g);
  }
  for (let i = 0; i < 12; i++) {
    const b = new THREE.Group();
    for (const x of [-1, 1])
      ellipsoid(b, [0.15, 0.035, 0.2], [x * 0.12, 0, 0], i % 2 ? C.yellow : C.rose);
    b.position.set(
      ...[
        [-5, 1.5, 0],
        [5, 1.5, 0],
        [55, 1.5, 18],
        [7, 1.5, 29],
      ][i % 4],
    );
    b.userData.home = b.position.clone();
    b.userData.phase = i;
    scene.add(b);
    butterflies.push(b);
  }
  const cat = new THREE.Group();
  ellipsoid(cat, [0.6, 0.2, 0.3], [0, 0, 0], 0xdca477);
  ellipsoid(cat, [0.24, 0.23, 0.24], [0.5, 0.04, 0], 0xdca477);
  for (const x of [0.4, 0.65]) {
    const e = mesh(new THREE.ConeGeometry(0.09, 0.2, 3), mat(0xdca477));
    e.position.set(x, 0.24, 0);
    cat.add(e);
  }
  cat.position.set(0, 0.99, 23.25);
  scene.add(cat);
  for (let i = 0; i < 36; i++) {
    const rock = mesh(new THREE.IcosahedronGeometry(0.5 + (i % 3) * 0.15, 1), mat(0xb0b4a0));
    const a = (i / 36) * Math.PI * 2;
    rock.position.set(
      WORLD.x + Math.cos(a) * (WORLD.rx - 1),
      0.1,
      WORLD.z + Math.sin(a) * (WORLD.rz - 1),
    );
    rock.scale.y = 0.7;
    scene.add(rock);
  }
  for (let i = 0; i < 4; i++) {
    const barrel = mesh(new THREE.CylinderGeometry(0.45, 0.4, 0.95, 12), mat(C.wood));
    barrel.position.set(-44.7, 0.48, -25 + i * 0.95);
    scene.add(barrel);
    const band = mesh(new THREE.TorusGeometry(0.44, 0.045, 6, 16), mat(C.ink));
    band.rotation.x = Math.PI / 2;
    band.position.copy(barrel.position);
    scene.add(band);
  }
  // Bunting belongs to the square, attached to two visible timber posts.
  for (const x of [-2, 10]) {
    const pole = roundedBox(0.18, 4.8, 0.18, 0.04, C.wood);
    pole.position.set(x, 2.4, 17);
    scene.add(pole);
    colliders.push({ x, z: 17, r: 0.18 });
  }
  const cordPoints = [];
  for (let i = 0; i <= 16; i++) {
    const x = -2 + i * 0.75,
      y = 4.8 - Math.sin((i / 16) * Math.PI) * 0.6;
    cordPoints.push(new THREE.Vector3(x, y, 17));
    if (i && i < 16) {
      const flag = mesh(
        new THREE.ConeGeometry(0.2, 0.4, 3),
        mat([C.peach, C.mint, C.yellow][i % 3]),
      );
      flag.rotation.z = Math.PI;
      flag.scale.z = 0.07;
      flag.position.set(x, y - 0.2, 17);
      scene.add(flag);
    }
  }
  scene.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(cordPoints),
      new THREE.LineBasicMaterial({ color: C.wood }),
    ),
  );

  residents.forEach((r) => {
    r.userData.legs = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 0.5, 1.57, 0);
      ellipsoid(arm, [0.17, 0.34, 0.17], [side * 0.08, -0.2, 0], r.children[0].material.color);
      ellipsoid(arm, [0.14, 0.15, 0.14], [side * 0.12, -0.5, 0.04], r.userData.skin);
      r.add(arm);
      if (side === 1) r.userData.arm = arm;
      else r.userData.leftArm = arm;
      const leg = new THREE.Group();
      leg.position.set(side * 0.23, 0.7, 0);
      ellipsoid(leg, [0.15, 0.38, 0.15], [0, -0.2, 0], 0x65776c);
      ellipsoid(leg, [0.17, 0.13, 0.24], [0, -0.54, 0.07], 0x685044);
      r.add(leg);
      r.userData.legs.push(leg);
    }
  });
}
function spawnParticle(x, y, z, color, life) {
  if (particles.length > 100) return;
  const p = mesh(
    new THREE.CircleGeometry(0.12, 5),
    new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
    }),
    false,
  );
  p.position.set(x, y, z);
  scene.add(p);
  particles.push({
    mesh: p,
    life,
    v: new THREE.Vector3(
      (Math.random() - 0.5) * 3,
      1 + Math.random() * 2,
      (Math.random() - 0.5) * 3,
    ),
  });
}
function makeWeather() {
  rainPoints = pointField(650, 0xcbe5eb, 0.065, 125, 0, 30);
  petalPoints = pointField(180, 0xf4babf, 0.12, 120, 0, 15);
  rippleMesh = new THREE.InstancedMesh(
    new THREE.RingGeometry(0.8, 1, 20),
    new THREE.MeshBasicMaterial({
      color: 0xd1e8e2,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    28,
  );
  scene.add(rippleMesh);
}
const rainHeights = [];
function updateWeather(dt) {
  weatherTimer -= dt;
  if (weatherTimer <= 0) {
    weatherTimer = releaseTestDriving ? 105 : 70 + Math.random() * 70;
    rain = rain ? 0 : 1;
  }
  rainPoints.material.opacity = winter() ? 0.93 : rain * 0.7;
  petalPoints.material.opacity = rain ? 0.1 : 0.7;
  rippleMesh.visible = !!rain && !winter();
  // Weather state, grip and timers run even when no particles need drawing.
  rainPoints.visible = !!rain || winter();

  const a = rainPoints.geometry.attributes.position;
  for (
    let i = 0;
    rainPoints.visible && i < Math.min(a.count, rainPoints.geometry.drawRange.count);
    i++
  ) {
    let y = a.getY(i) - dt * (winter() ? 2.3 : 12);
    const ground = (rainHeights[i] ??= terrainHeight(a.getX(i), a.getZ(i)));
    if (y < ground) y = ground + 30;
    a.setY(i, y);
  }
  if (rainPoints.visible) a.needsUpdate = true;
  const b = petalPoints.geometry.attributes.position;
  for (let i = 0; i < b.count; i++) {
    const x = ((b.getX(i) - WORLD.x + dt * 0.7 + 120) % 240) - 120 + WORLD.x,
      ground = terrainHeight(x, b.getZ(i));
    b.setXYZ(i, x, b.getY(i) < ground ? ground + 15 : b.getY(i) - dt * 0.4, b.getZ(i));
  }
  b.needsUpdate = true;
  if (!rain) return;
  for (let i = 0; i < 28; i++) {
    const k = (simTime * 0.5 + i * 0.13) % 1;
    tempDummy.position.set(-25 + (i % 7) * 8, 0.065, 17 + Math.floor(i / 7) * 5);
    tempDummy.rotation.set(-Math.PI / 2, 0, 0);
    tempDummy.scale.setScalar(k * 0.6);
    tempDummy.updateMatrix();
    rippleMesh.setMatrixAt(i, tempDummy.matrix);
  }
  rippleMesh.instanceMatrix.needsUpdate = true;
}
function updateNature(dt) {
  for (const resident of residents) {
    const { phase, walker, canopy, eyes, smile, leftArm, face, waveUntil } = resident.userData;
    const nearby = planarDistance(resident.position, car.position) < 10;
    const chatting = nearby && !walker && Math.abs(speed) < 1;
    const t = simTime + phase;
    if (!walker && nearby) {
      const angle = Math.atan2(
        car.position.x - resident.position.x,
        car.position.z - resident.position.z,
      );
      const delta = angle - resident.rotation.y;
      resident.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-3 * dt));
    }
    canopy.visible = !!rain && !winter();
    leftArm.rotation.x = rain ? -0.4 : walker ? Math.sin(t * 5) * 0.32 : -0.12;
    face.rotation.x = chatting ? 0.1 * Math.sin(t * 4) : 0;
    face.rotation.z = waveUntil > simTime ? 0.16 : Math.sin(t * 1.3) * 0.036;
    smile.scale.y = chatting ? 1 + Math.sin(t * 9) * 0.38 : 1;
    for (const eye of eyes) eye.scale.y = t % 3.38 < 0.12 ? 0.012 : 0.085;
  }
  birds.forEach((b, i) => {
    if (Math.hypot(b.position.x - car.position.x, b.position.z - car.position.z) < 6)
      b.userData.fly = 4;
    b.userData.fly = Math.max(0, b.userData.fly - dt);
    const h = b.userData.home;
    b.position.y = THREE.MathUtils.lerp(b.position.y, b.userData.fly > 0 ? 4 : 0.22, dt * 2);
    b.position.x = h.x + Math.sin(simTime + i) * b.userData.fly;
    b.children
      .slice(1)
      .forEach((w, j) => (w.rotation.z = Math.sin(simTime * 15) * (j ? 1 : -1) * 0.6));
  });
  butterflies.forEach((b, i) => {
    b.position.y = 1.5 + Math.sin(simTime + i) * 0.4;
    b.position.z = b.userData.home.z + Math.sin(simTime * 0.4 + i) * 1.3;
    b.children.forEach((w, j) => (w.rotation.z = Math.sin(simTime * 17 + i) * (j ? 1 : -1)));
  });
  if (save.quality !== 'low' && Math.random() < dt * 5) {
    const c = puffs[Math.floor(Math.random() * puffs.length)];
    if (c) spawnParticle(c.x, c.y, c.z, 0xe1dfd2, 2);
  }
  parcelGroup.children.forEach((p) => {
    const age = simTime - p.userData.birth;
    p.scale.setScalar(
      age < 0.5 ? Math.max(0.1, 1 + Math.sin(age * 9) * Math.exp(-age * 8) * 0.25) : 1,
    );
  });
}
function flatSign(text, w, h) {
  const sprite = labelSprite(text, w),
    texture = sprite.material.map;
  const sign = mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide }),
    false,
  );
  sprite.material.dispose();
  return sign;
}
function flowerGeometry() {
  const g = new THREE.BufferGeometry(),
    pos = [],
    norm = [],
    idx = [];
  for (let petal = 0; petal < 5; petal++) {
    const a = (petal / 5) * Math.PI * 2,
      cx = Math.cos(a) * 0.095,
      cz = Math.sin(a) * 0.095,
      base = pos.length / 3;
    pos.push(cx, 0.055, cz);
    norm.push(0, 1, 0);
    for (let j = 0; j <= 8; j++) {
      const q = (j / 8) * Math.PI * 2;
      pos.push(cx + Math.cos(q) * 0.09, 0, cz + Math.sin(q) * 0.09);
      norm.push(0, 1, 0);
      if (j < 8) idx.push(base, base + j + 2, base + j + 1);
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setIndex(idx);
  return g;
}
function makePlannedGardens() {
  // Small defined gardens leave the main road and all delivery aprons open.
  for (const s of spots.filter((s) => s.id.startsWith('home'))) {
    for (const side of [-1, 1]) {
      const hedge = roundedBox(3.8, 1.1, 1, 0.35, 0x87a274);
      hedge.position.set(s.x + side * 2.4, 0.5, s.z - 4.4);
      scene.add(hedge);
      colliders.push({ x: s.x + side * 2.4, z: s.z - 4.4, r: 1 });
    }
    addRoad(
      [
        [s.x, s.z + 3.8],
        [s.zone.x, s.zone.z],
      ],
      1.3,
      0xddd6bf,
      0.028,
      false,
    );
  }
  const plaza = mesh(new THREE.CircleGeometry(4.7, 40), mat(0xe2d7bd));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(4, 0.027, 21);
  scene.add(plaza);
  const basin = mesh(new THREE.CylinderGeometry(1.7, 1.8, 0.45, 24), mat(0xd1c9b2));
  basin.position.set(4, 0.25, 21);
  scene.add(basin);
  colliders.push({ x: 4, z: 21, r: 1.8 });
  const water = mesh(new THREE.CircleGeometry(1.48, 32), mat(0x82c0c4));
  water.rotation.x = -Math.PI / 2;
  water.position.set(4, 0.5, 21);
  scene.add(water);
  ellipsoid(scene, [0.4, 0.65, 0.4], [4, 0.9, 21], C.cream);
  for (const [x, z] of [
    [-9, 23],
    [12, 23],
    [-39, 35],
    [55, 37],
  ])
    addTree(x, z, 0.8, true);
  // Pedestrian paths visually link the square, shops and homes.
  addRoad(
    [
      [-16, 8],
      [-10, 18],
      [4, 21],
      [17, 16],
      [32, 5],
    ],
    1.6,
    0xd4ceb9,
    0.029,
    false,
  );
  for (const s of spots.filter((s) =>
    ['post', 'bakery', 'flower', 'cafe', 'book'].includes(s.id),
  )) {
    addRoad(
      [
        [s.x - 3.5, s.z + 5.3],
        [s.x + 3.5, s.z + 5.3],
      ],
      2,
      0xd8cfb7,
      0.03,
      false,
    );
    addRoad(
      [
        [s.x, s.z + 5],
        [s.zone.x, s.zone.z],
      ],
      1.7,
      0xd8cfb7,
      0.031,
      false,
    );
  }
}
function makePostalGreen() {
  const anchors = [
    [-44, 40, 2.4],
    [-39, 45, 2],
    [-25, 47, 2.4],
    [-17, 47, 1.8],
  ];
  scene.userData.visualGardens = [];
  const petals = new THREE.InstancedMesh(flowerGeometry(), mat(C.rose), 96);
  let instance = 0;
  for (const [x, z, r] of anchors) {
    if (
      roadDistance(x, z) < r + 5 ||
      spots.some((s) => Math.hypot(s.zone.x - x, s.zone.z - z) < r + 6) ||
      !canDrive(x, z, true)
    )
      continue;
    scene.userData.visualGardens.push({ x, z, r });
    const lawn = mesh(new THREE.CircleGeometry(r * 1.8, 36), mat(0x96b67d), false);
    lawn.rotation.x = -Math.PI / 2;
    lawn.scale.y = 0.86;
    lawn.position.set(x, 0.027, z);
    scene.add(lawn);
    const soil = mesh(new THREE.CylinderGeometry(r, r, 0.12, 32), mat(0x967e62));
    soil.position.set(x, 0.08, z);
    scene.add(soil);
    const rim = mesh(new THREE.TorusGeometry(r, 0.075, 6, 32), mat(0xc5b59a));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, 0.16, z);
    scene.add(rim);
    for (let j = 0; j < 3; j++)
      ellipsoid(
        scene,
        [r * 0.46, 0.46, r * 0.4],
        [x + Math.cos(j * 2.1) * r * 0.34, 0.43, z + Math.sin(j * 2.1) * r * 0.34],
        j % 2 ? 0x83a16c : 0x769862,
      );
    colliders.push({ x, z, r: r * 0.65 });
    for (let i = 0; i < 24; i++) {
      const a = i * 2.399,
        d = r * (0.65 + (0.2 * (i % 3)) / 2);
      tempDummy.position.set(x + Math.cos(a) * d, 0.35, z + Math.sin(a) * d);
      tempDummy.rotation.set(0, a, 0);
      tempDummy.scale.set(1.9, 0.8, 1.9);
      tempDummy.updateMatrix();
      petals.setMatrixAt(instance, tempDummy.matrix);
      petals.setColorAt(instance++, new THREE.Color([C.rose, C.cream, C.yellow][i % 3]));
    }
  }
  petals.count = instance;
  scene.add(petals);
  addRoad(
    [
      [-34, 36],
      [-40, 39],
      [-43, 42],
      [-39, 47],
      [-29, 45],
      [-20, 44],
    ],
    1.5,
    0xd5cab2,
    0.04,
    false,
  );
  const bench = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const slat = roundedBox(2.5, 0.13, 0.23, 0.035, C.wood);
    slat.position.set(0, 0.72, i * 0.28);
    bench.add(slat);
  }
  const back = roundedBox(2.5, 0.6, 0.12, 0.04, C.wood);
  back.position.set(0, 1.1, -0.1);
  bench.add(back);
  for (const x of [-1, 1]) {
    const leg = roundedBox(0.13, 0.65, 0.65, 0.03, C.ink);
    leg.position.set(x, 0.32, 0.2);
    bench.add(leg);
  }
  bench.position.set(-44, 0, 43.5);
  bench.rotation.y = 0.5;
  scene.add(bench);
  colliders.push({ x: -44, z: 43.5, r: 1.4 });
  const sign = flatSign('우체국 쉼터', 2, 0.4);
  sign.position.set(-41.5, 1.25, 41);
  scene.add(sign);
  const pole = roundedBox(0.12, 1.3, 0.12, 0.025, C.wood);
  pole.position.set(-41.5, 0.65, 41);
  scene.add(pole);
  colliders.push({ x: -41.5, z: 41, r: 0.13 });
  for (const [x, z] of [
    [-47, 37],
    [-20, 50],
  ])
    if (roadDistance(x, z) > 8 && spots.every((s) => Math.hypot(s.zone.x - x, s.zone.z - z) > 10))
      addTree(x, z, 0.65, true);
}
