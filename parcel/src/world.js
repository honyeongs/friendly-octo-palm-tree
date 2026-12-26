function groundHeight(x, z) {
  const start = THREE.MathUtils.lerp(30, 14, THREE.MathUtils.smoothstep(-z, 65, 94));
  return 12 * THREE.MathUtils.smoothstep(x, start, 49) * THREE.MathUtils.smoothstep(-z, 25, 58);
}
const TERRAIN_STEP = 1.5,
  terrainGrid = new Map();
function authoredTerrainHeight(x, z) {
  let h = groundHeight(x, z);
  for (const s of spots) {
    if (s.x < 30 || s.z > -22 || (!s.id.startsWith('home') && s.id !== 'fuel')) continue;
    const edge = Math.max(Math.abs(x - s.x) - 5, Math.abs(z - (s.z + 3)) - 8),
      blend = 1 - THREE.MathUtils.smoothstep(edge, 0, 4);
    if (blend > 0) h = THREE.MathUtils.lerp(h, groundHeight(s.x, s.z + 3), blend);
  }
  return h;
}
function gridHeight(gx, gz) {
  const key = gx + ',' + gz;
  if (!terrainGrid.has(key))
    terrainGrid.set(
      key,
      authoredTerrainHeight(WORLD.x + gx * TERRAIN_STEP, WORLD.z + gz * TERRAIN_STEP),
    );
  return terrainGrid.get(key);
}
function terrainHeight(x, z) {
  const gx = (x - WORLD.x) / TERRAIN_STEP,
    gz = (z - WORLD.z) / TERRAIN_STEP,
    ix = Math.floor(gx),
    iz = Math.floor(gz),
    u = gx - ix,
    v = gz - iz,
    h00 = gridHeight(ix, iz),
    h10 = gridHeight(ix + 1, iz),
    h01 = gridHeight(ix, iz + 1),
    h11 = gridHeight(ix + 1, iz + 1);
  return u + v <= 1
    ? h00 + (h10 - h00) * u + (h01 - h00) * v
    : h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
}
function placeOnGround(object, x, z, offset = 0) {
  object.position.set(x, terrainHeight(x, z) + offset, z);
  object.userData.groundConformed = true;
  return object;
}
function clipGroundPolygon(polygon, distance) {
  const result = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i],
      b = polygon[(i + 1) % polygon.length],
      da = distance(a),
      db = distance(b),
      insideA = da >= -1e-8,
      insideB = db >= -1e-8;
    if (insideA) result.push(a);
    if (insideA !== insideB) {
      const t = da / (da - db);
      result.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    }
  }
  return result;
}
function appendGroundPolygon(polygon, height, vertices, indices) {
  const minX = Math.floor((Math.min(...polygon.map((p) => p.x)) - WORLD.x) / TERRAIN_STEP),
    maxX = Math.floor((Math.max(...polygon.map((p) => p.x)) - WORLD.x) / TERRAIN_STEP),
    minZ = Math.floor((Math.min(...polygon.map((p) => p.z)) - WORLD.z) / TERRAIN_STEP),
    maxZ = Math.floor((Math.max(...polygon.map((p) => p.z)) - WORLD.z) / TERRAIN_STEP);
  for (let ix = minX; ix <= maxX; ix++)
    for (let iz = minZ; iz <= maxZ; iz++) {
      const x0 = WORLD.x + ix * TERRAIN_STEP,
        z0 = WORLD.z + iz * TERRAIN_STEP,
        x1 = x0 + TERRAIN_STEP,
        z1 = z0 + TERRAIN_STEP;
      let part = polygon;
      for (const plane of [(p) => p.x - x0, (p) => x1 - p.x, (p) => p.z - z0, (p) => z1 - p.z]) {
        part = clipGroundPolygon(part, plane);
        if (part.length < 3) break;
      }
      if (part.length < 3) continue;
      // Split along exactly the same diagonal as the terrain mesh, not just at sample points.
      for (const side of [-1, 1]) {
        const half = clipGroundPolygon(
          part,
          (p) => side * (TERRAIN_STEP - (p.x - x0) - (p.z - z0)),
        );
        if (half.length < 3) continue;
        const base = vertices.length / 3;
        half.forEach((p) => vertices.push(p.x, terrainHeight(p.x, p.z) + height, p.z));
        for (let i = 1; i < half.length - 1; i++) indices.push(base, base + i, base + i + 1);
      }
    }
}
function groundPatch(w, d, x, z, color, offset = 0.025) {
  const vertices = [],
    indices = [];
  appendGroundPolygon(
    [
      { x: x - w / 2, z: z - d / 2 },
      { x: x + w / 2, z: z - d / 2 },
      { x: x + w / 2, z: z + d / 2 },
      { x: x - w / 2, z: z + d / 2 },
    ],
    offset,
    vertices,
    indices,
  );
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const patch = mesh(geometry, mat(color), false);
  patch.material.side = THREE.DoubleSide;
  patch.receiveShadow = true;
  patch.userData.groundConformed = true;
  scene.add(patch);
  return patch;
}
function planarDistance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
function makeTerrain() {
  const vertices = [],
    colors = [],
    indices = [],
    rx = Math.ceil(WORLD.rx / TERRAIN_STEP),
    rz = Math.ceil(WORLD.rz / TERRAIN_STEP),
    columns = rx * 2 + 1;
  for (let iz = -rz; iz <= rz; iz++)
    for (let ix = -rx; ix <= rx; ix++) {
      let dx = ix * TERRAIN_STEP,
        dz = iz * TERRAIN_STEP;
      const r = Math.hypot(dx / WORLD.rx, dz / WORLD.rz);
      if (r > 1) {
        dx /= r;
        dz /= r;
      }
      const x = WORLD.x + dx,
        z = WORLD.z + dz,
        h = r > 1 ? authoredTerrainHeight(x, z) : gridHeight(ix, iz);
      vertices.push(x, h - 0.02, z);
      const color = new THREE.Color(0x99be7b).lerp(new THREE.Color(0x76a578), h / 18);
      const mottling =
        0.5 +
        0.22 * Math.sin(0.29 * x + 0.2 * z) +
        0.19 * Math.cos(0.35 * z - 0.15 * x) +
        0.09 * Math.sin(x * 1.8 + z);
      color.lerp(new THREE.Color(0xc1d78e), mottling * 0.66);
      color.lerp(new THREE.Color(0xeacb96), THREE.MathUtils.smoothstep(r, 0.911, 0.976));
      colors.push(color.r, color.g, color.b);
      if (ix < rx && iz < rz) {
        const j = (iz + rz) * columns + ix + rx;
        indices.push(j, j + columns, j + 1, j + 1, j + columns, j + columns + 1);
      }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = mat(0xffffff);
  material.vertexColors = true;
  material.side = THREE.DoubleSide;
  const land = mesh(geometry, material, false);
  land.receiveShadow = true;
  land.userData.groundConformed = true;
  scene.add(land);
  scene.userData.terrain = land;
}
function makeHillStation() {
  const s = spot('fuel'),
    g = new THREE.Group();
  s.group = g;
  g.userData.facadeRefined = true;
  g.userData.kind = 'fuel';
  const add = (w, h, d, x, y, z, color) => {
    const o = roundedBox(w, h, d, 0.12, color);
    o.position.set(x, y, z);
    g.add(o);
    return o;
  };
  add(9, 0.25, 8, 0, 0.1, 0, 0xc9c5b7);
  add(7.2, 3.4, 4.5, 0, 1.85, 0, C.mint);
  add(8, 0.25, 5.3, 0, 3.7, 0, C.cream);
  add(1.3, 2.4, 0.1, -2.4, 1.45, 2.3, C.wood);
  for (const x of [0.2, 2.1]) {
    const win = add(1.5, 1.5, 0.1, x, 2, 2.3, 0x8ab4bf);
    win.userData.window = true;
  }
  const label = flatSign('SOLBARAM · ⛽', 6, 0.7);
  label.position.set(0, 3.4, 2.6);
  g.add(label);
  add(12, 0.28, 7, 0, 4.8, 6, C.cream);
  add(12, 0.5, 0.25, 0, 4.65, 9.5, C.mint);
  for (const x of [-5.5, 5.5]) {
    add(0.25, 4.6, 0.25, x, 2.3, 3.5, C.cream);
    colliders.push({ x: s.x + x, z: s.z + 3.5, r: 0.25 });
  }
  for (const x of [-4.3, 4.3]) {
    add(1.2, 1.8, 0.9, x, 1, 4.5, C.rose);
    add(0.88, 0.6, 0.12, x, 1.35, 5.02, C.cream);
    const meter = flatSign('2 🪙 / L', 0.85, 0.26);
    meter.position.set(x, 1.35, 5.1);
    g.add(meter);
    const hose = mesh(new THREE.TorusGeometry(0.58, 0.06, 6, 16, Math.PI * 1.4), mat(C.ink));
    hose.position.set(x + 0.65, 0.9, 4.55);
    g.add(hose);
    colliders.push({ x: s.x + x, z: s.z + 4.5, r: 0.65 });
  }
  const sign = flatSign('언덕 주유소 · 정상 12 m', 7, 0.7);
  sign.position.set(-7, 3.4, 2);
  g.add(sign);
  add(0.16, 3.5, 0.16, -7, 1.6, 2, C.wood);
  placeOnGround(g, s.x, s.z);
  scene.add(g);
  colliders.push({ x: s.x, z: s.z, r: 4.6 });
  groundPatch(16, 12, s.zone.x, s.zone.z - 3, 0xd7d2c1, 0.05);
  addRoad(
    [
      [s.x, s.z + 3],
      [s.zone.x, s.zone.z],
    ],
    3,
    0xd7d2c1,
    0.03,
    false,
  );
}
function makeWalkingPark() {
  const g = new THREE.Group();
  g.userData.groundConformed = true;
  scene.add(g);
  scene.userData.parkObstacles = [];
  const lawn = mesh(new THREE.CircleGeometry(15, 64), mat(0x91b47b), false);
  lawn.rotation.x = -Math.PI / 2;
  lawn.scale.y = 0.76;
  lawn.position.set(86, 0.025, 14);
  g.add(lawn);
  const pathPoints = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    pathPoints.push([86 + Math.cos(a) * 10, 14 + Math.sin(a) * 7]);
  }
  addRoad(pathPoints, 2.2, 0xe2d6bf, 0.045, false);
  addRoad(
    [
      [79, 33],
      [79, 26],
      [82, 21],
    ],
    2.2,
    0xe2d6bf,
    0.05,
    false,
  );
  const basin = mesh(new THREE.CylinderGeometry(2.2, 2.4, 0.55, 32), mat(0xd3c7a9));
  basin.position.set(86, 0.3, 14);
  g.add(basin);
  colliders.push({ x: 86, z: 14, r: 2.5 });
  const water = mesh(new THREE.CircleGeometry(2.1, 32), mat(C.water));
  water.rotation.x = -Math.PI / 2;
  water.position.set(86, 0.6, 14);
  g.add(water);
  ellipsoid(g, [0.4, 0.85, 0.4], [86, 1.2, 14], C.cream);
  for (const [x, z] of [
    [77, 7],
    [95, 8],
    [87, 4],
    [76, 17],
    [96, 19],
    [86, 25],
  ]) {
    addTree(x, z, 0.9, true);
  }
  for (const [x, z, angle] of [
    [82, 10, 1],
    [90, 18, -2],
  ]) {
    const bench = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const slat = roundedBox(2.8, 0.15, 0.3, 0.035, C.wood);
      slat.position.set(0, 0.7, i * 0.32);
      bench.add(slat);
    }
    const back = roundedBox(2.8, 0.65, 0.15, 0.06, C.wood);
    back.position.set(0, 1.1, -0.1);
    bench.add(back);
    for (const side of [-1, 1]) {
      const leg = roundedBox(0.15, 0.7, 0.8, 0.03, C.ink);
      leg.position.set(side, 0.35, 0.3);
      bench.add(leg);
    }
    bench.position.set(x, 0, z);
    bench.rotation.y = angle;
    g.add(bench);
    colliders.push({ x, z, r: 1.5 });
    scene.userData.parkObstacles.push(bench);
  }
  const sign = flatSign('솔바람 산책 공원 · 보행자 전용', 6, 0.65);
  sign.position.set(83, 2.1, 26);
  g.add(sign);
  const post = roundedBox(0.16, 2.1, 0.16, 0.03, C.wood);
  post.position.set(83, 1, 26);
  g.add(post);
  // Bollards and a planted verge keep the entrance separate from the loading bay.
  for (const x of [76, 82]) {
    const bollard = roundedBox(0.3, 1, 0.3, 0.07, C.cream);
    bollard.position.set(x, 0.5, 26);
    g.add(bollard);
    colliders.push({ x, z: 26, r: 0.25 });
  }
  const names = ['하나', '누리', '이든', '보라', '준'];
  names.forEach((name, i) => {
    const a = (i / 5) * Math.PI * 2;
    addResident(
      name,
      86 + Math.cos(a) * 10,
      14 + Math.sin(a) * 7,
      [C.peach, C.yellow, C.mint, C.rose, 0xa4b8ce][i],
    );
    const resident = residents.at(-1);
    resident.userData.walker = true;
    resident.userData.walkIndex = i;
    resident.userData.phase = a;
  });
}
function makeExpandedDistrictDetails() {
  const newHomes = spots.filter((s) => s.id.startsWith('home') && Number(s.id.slice(4)) >= 7);
  for (const s of newHomes) {
    groundPatch(12, 12, s.x, s.z, 0x96b780);
    addLamp(s.x + 5.7, s.z + 1);
    const treeX = s.x - 6.8,
      treeZ = s.z - 4;
    if (roadDistance(treeX, treeZ) > 6) addTree(treeX, treeZ, 0.8, Number(s.id.slice(4)) % 2 === 0);
    const variant = Number(s.id.slice(4)) % 3;
    if (variant === 0) {
      const chimney = s.group.getObjectByName('chimney');
      if (chimney) {
        chimney.scale.y = 1.25;
        chimney.position.y += 0.2;
      }
    } else if (variant === 1) {
      const dormer = roundedBox(2, 1.2, 1.5, 0.2, C.cream);
      dormer.position.set(0, 6.5, 1.4);
      s.group.add(dormer);
    } else {
      const balcony = roundedBox(3.3, 0.18, 1.4, 0.06, C.wood);
      balcony.position.set(0, 4, 3.8);
      s.group.add(balcony);
    }
  }
  for (const [x, z] of [
    [52, -34],
    [54, -46],
    [65, -55],
    [82, -84],
    [103, -88],
    [110, -43],
    [48, -76],
    [36, -77],
    [48, -103],
    [63, -106],
    [86, -101],
    [112, -28],
    [116, -48],
    [104, 41],
    [71, 45],
    [-80, -45],
    [-67, -82],
    [-37, -83],
    [-70, 43],
    [-46, 63],
  ]) {
    if (
      roadDistance(x, z) > 7 &&
      spots.every(
        (s) => Math.hypot(s.x - x, s.z - z) > 8 && Math.hypot(s.zone.x - x, s.zone.z - z) > 8,
      )
    )
      addTree(x, z, 0.9, x > 60 && z > 0);
  }
  for (const [text, x, z] of [
    ['↑ 솔바람 주택가 · 오르막 주의', 52, -20],
    ['⛽ 정상 주유소 →', 60, -55],
    ['🌳 산책 공원 →', 61, 35],
  ]) {
    const sign = flatSign(text, 5, 0.65);
    placeOnGround(sign, x, z, 2.1);
    scene.add(sign);
    const post = roundedBox(0.15, 2.2, 0.15, 0.03, C.wood);
    placeOnGround(post, x, z, 1);
    scene.add(post);
  }
  const orchard = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 8, 6), mat(C.rose), 36);
  for (let i = 0; i < 36; i++) {
    const x = 67 + Math.sin(i * 2.4) * 1.8,
      z = -50 + Math.cos(i * 2.4) * 1.6;
    tempDummy.position.set(x, terrainHeight(x, z) + 2.5 + (i % 3) * 0.4, z);
    tempDummy.rotation.set(0, 0, 0);
    tempDummy.scale.setScalar(1);
    tempDummy.updateMatrix();
    orchard.setMatrixAt(i, tempDummy.matrix);
  }
  scene.add(orchard);
  addTree(67, -50, 0.8);
  scene.userData.newHomeIds = newHomes.map((s) => s.id);
}
function makeWorld() {
  const hemi = new THREE.HemisphereLight(0xfff4db, 0x71846e, 1.8);
  scene.add(hemi);
  scene.userData.hemi = hemi;
  const sun = new THREE.DirectionalLight(0xffe1b1, 2.5);
  sun.position.set(-40, 100, 35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -150;
  sun.shadow.camera.right = sun.shadow.camera.top = 150;
  sun.shadow.camera.far = 330;
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.055;
  sun.shadow.radius = 3;
  scene.add(sun);
  scene.userData.sun = sun;
  skyDome = mesh(
    new THREE.SphereGeometry(280, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(0x94cddd) },
        bottom: { value: new THREE.Color(0xf9e9c9) },
      },
      vertexShader:
        'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'uniform vec3 top;uniform vec3 bottom;varying vec3 v;void main(){float h=smoothstep(-.1,.65,normalize(v).y);gl_FragColor=vec4(mix(bottom,top,h),1.);}',
    }),
    false,
  );
  scene.add(skyDome);
  const waterMat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, night: { value: 0 } },
    vertexShader:
      'varying vec3 p;uniform float time;void main(){p=position;vec3 q=position;q.z+=sin(q.x*.19+time)*.08+cos(q.y*.16+time*.8)*.06;gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);}',
    fragmentShader:
      'varying vec3 p;uniform float time;uniform float night;void main(){float r=length(vec2((p.x-25.)/105.,(-p.y+22.)/103.));float waves=sin(p.x*.8+sin(p.y*.4+time)+time)*.025;float foam=(1.-smoothstep(1.03,1.085,r))*smoothstep(1.012,1.033,r)*(.45+.25*sin(r*160.-time*1.6));vec3 c=mix(vec3(.31,.64,.70),vec3(.075,.19,.30),night);gl_FragColor=vec4(c+waves+foam*.6,1.);}',
  });
  const ocean = mesh(new THREE.PlaneGeometry(540, 540, 80, 80), waterMat, false);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -0.55;
  scene.add(ocean);
  scene.userData.ocean = ocean;
  const base = mesh(new THREE.CylinderGeometry(WORLD.rx + 2, WORLD.rx + 4, 2, 128), mat(0xdccca1));
  base.scale.z = WORLD.rz / WORLD.rx;
  base.position.set(WORLD.x, -1.2, WORLD.z);
  scene.add(base);
  // Districts: all doors face south, with a separate parking apron eight metres ahead.
  Object.assign(spot('post'), { x: -32, z: 23 });
  Object.assign(spot('bakery'), { x: -16, z: 3 });
  Object.assign(spot('flower'), { x: 0, z: 0 });
  Object.assign(spot('cafe'), { x: 17, z: 1 });
  Object.assign(spot('book'), { x: 32, z: 0 });
  Object.assign(spot('harbor'), { x: -40, z: -30, unlock: 3 });
  Object.assign(spot('lighthouse'), { x: -54, z: -27 });
  Object.assign(spot('park'), { x: 47, z: 15 });
  Object.assign(spot('home1'), { x: 2, z: 30 });
  Object.assign(spot('home2'), { x: 19, z: 31 });
  Object.assign(spot('home3'), { x: 37, z: 32 });
  Object.assign(spot('home4'), { x: 44, z: -28, unlock: 2 });
  Object.assign(spot('home5'), { x: 25, z: -32, unlock: 2 });
  Object.assign(spot('home6'), { x: 7, z: -30, unlock: 2 });
  spots.push(
    {
      id: 'bridgework',
      name: '돌다리 남쪽 작업장',
      x: 23,
      z: -8,
      c: C.cream,
      icon: '🔧',
      unlock: 1,
      zone: { x: 23, z: -8 },
    },
    {
      id: 'marketwork',
      name: '항구 시장 남쪽 입구',
      x: -40,
      z: -15,
      c: C.cream,
      icon: '🔑',
      unlock: 1,
      zone: { x: -40, z: -15 },
    },
  );
  spots.forEach((s) => {
    s.zone = s.zone || { x: s.x, z: s.z + 8 };
    s.unlock = s.unlock || 1;
  });
  makeTerrain();
  addRoad(
    [
      [-32, 31],
      [-24, 28],
      [-23, 19],
      [-16, 11],
      [0, 8],
      [17, 9],
      [32, 8],
      [38, 11],
      [39, 20],
      [47, 23],
      [48, 42],
      [37, 40],
      [19, 39],
      [2, 38],
      [-20, 38],
      [-32, 31],
    ],
    8,
  );
  addRoad(
    [
      [-23, 19],
      [-30, 10],
      [-35, -9],
      [-40, -15],
      [-49, -15],
      [-54, -19],
    ],
    8,
  );
  addRoad(
    [
      [-40, -15],
      [-40, -22],
    ],
    8,
  );
  addRoad(
    [
      [8, 8],
      [8, -2],
      [12, -5],
      [17, -6],
      [17, -20],
      [25, -24],
      [44, -20],
    ],
    8,
  );
  addRoad(
    [
      [17, -20],
      [7, -22],
    ],
    8,
  );
  addRoad(
    [
      [13, -5.6],
      [22, -5.6],
      [23, -8],
    ],
    6.5,
  );
  addRoad(
    [
      [-24, 28],
      [-20, 32],
      [-15, 38],
    ],
    7.5,
  );
  addRoad(
    [
      [8, 8],
      [8, 20],
      [10, 32],
      [14, 38],
    ],
    7.5,
  );
  addRoad(
    [
      [44, -20],
      [53, -24],
      [60, -30],
      [61, -38],
      [61, -48],
      [66, -60],
      [58, -68],
      [58, -78],
      [71, -85],
      [91, -80],
      [105, -78],
      [108, -57],
      [93, -38],
      [73, -38],
      [61, -38],
    ],
    9,
  );
  addRoad(
    [
      [58, -78],
      [53, -82],
      [47, -84],
    ],
    8,
    C.road,
    ROAD_Y,
    true,
    'dirt',
  );
  addRoad(
    [
      [66, -60],
      [73, -56],
      [83, -56],
      [86, -68],
      [74, -77],
      [58, -68],
    ],
    9,
  );
  addRoad(
    [
      [47, 23],
      [62, 29],
      [79, 33],
      [95, 31],
      [103, 26],
    ],
    9,
  );
  for (const [x, z] of [
    [108, -57],
    [47, -84],
    [103, 26],
  ]) {
    const circle = mesh(new THREE.CircleGeometry(5.5, 36), mat(C.road), false);
    circle.rotation.x = -Math.PI / 2;
    placeOnGround(circle, x, z, 0.023);
    scene.add(circle);
  }
  for (const s of spots) {
    if (['park', 'meadow', 'fuel', 'lighthouse', 'bridgework', 'marketwork'].includes(s.id))
      continue;
    (s.id.startsWith('home') ? addCottage : addBuilding)(s);
    decorateBuilding(s);
  }
  makeOuterDistricts();
  const pond = mesh(new THREE.CircleGeometry(6.5, 40), mat(0x72bfc4, 0.25));
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(49, 0.025, 13);
  scene.add(pond);
  scene.userData.pond = pond;
  colliders.push({ x: 49, z: 13, r: 6.6 });
  for (let i = 0; i < 4; i++) {
    const d = new THREE.Group();
    ellipsoid(d, [0.45, 0.28, 0.3], [0, 0.28, 0], C.cream);
    ellipsoid(d, [0.21, 0.24, 0.21], [0, 0.53, 0.3], C.yellow);
    ellipsoid(d, [0.13, 0.06, 0.18], [0, 0.5, 0.51], C.peach);
    d.position.set(47 + i, 0, 13 + Math.sin(i));
    d.userData.duck = true;
    scene.add(d);
    boatGroups.push(d);
  }
  // Creek separates the north-eastern district; the bridge is its sole driveable crossing.
  const stream = addRoad(
    [
      [-5, -130],
      [-5, -66],
      [-5, -40],
      [-2, -23],
      [7, -15],
      [17, -13],
      [35, -14],
      [55, -12],
      [78, -16],
      [110, -20],
      [141, -24],
    ],
    creekWidth,
    0x78b9c0,
    0.035,
    false,
  );
  creekSamples = stream.userData.curve.getPoints(520);
  const bridge = new THREE.Group();
  const deck = roundedBox(8.8, 0.3, 10, 0.2, 0xb9b4a5);
  deck.position.set(17, 0.08, -13);
  bridge.add(deck);
  for (const x of [12.6, 21.4]) {
    const rail = roundedBox(0.3, 0.7, 10, 0.1, 0xc9c3b3);
    rail.position.set(x, 0.7, -13);
    bridge.add(rail);
  }
  scene.add(bridge);
  scene.userData.bridge = bridge;
  gateGroups = [makeGate(17, -9.3, 8.8), makeGate(-40, -18, 12)];
  fenceLine(-46, -18, -46, -35);
  fenceLine(-34, -18, -34, -35);
  fenceLine(-46, -35, -34, -35);
  fenceLine(-46, -18, -34, -18, 3);
  fenceLine(12.6, -9.3, 21.4, -9.3, 2);
  for (const s of spots.filter((s) => s.id.endsWith('work'))) {
    const x = s.zone.x + 3.6,
      z = s.zone.z;
    const sign = flatSign(s.id === 'bridgework' ? '다리 수리 자재' : '항구 시장 입구', 3, 0.5);
    sign.position.set(x, 1.8, z);
    scene.add(sign);
    const post = roundedBox(0.12, 1.8, 0.12, 0.02, C.wood);
    post.position.set(x, 0.9, z);
    scene.add(post);
  }

  for (let i = 0; i < 5; i++) {
    const b = new THREE.Group();
    ellipsoid(b, [1.7, 0.45, 0.72], [0, 0, 0], i % 2 ? C.rose : C.cream);
    const mast = mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.6, 8), mat(C.wood));
    mast.position.y = 1;
    b.add(mast);
    const sail = mesh(new THREE.ConeGeometry(1, 1.8, 3), mat(C.cream));
    sail.scale.z = 0.08;
    sail.position.set(0.35, 1, 0);
    b.add(sail);
    b.position.set(-85 - i * 0.6, -0.15, -23 + i * 3.3);
    scene.add(b);
    boatGroups.push(b);
  }
  addRoad(
    [
      [-54, -19],
      [-62, -18],
    ],
    1.6,
    0xd4ceb9,
    0.029,
    false,
  );
  addRoad(
    [
      [-62, -18],
      [-87, -18],
    ],
    2.8,
    0xb48c65,
    0.15,
    false,
  );
  for (let x = -63; x >= -87; x -= 3) {
    for (const z of [-19.5, -16.5]) {
      const post = roundedBox(0.2, 1.4, 0.2, 0.04, C.wood);
      post.position.set(x, 0.3, z);
      scene.add(post);
    }
  }
  const lh = spot('lighthouse');
  const tower = mesh(new THREE.CylinderGeometry(1.6, 2.4, 10, 24), mat(C.cream));
  tower.position.set(lh.x, 5, lh.z);
  scene.add(tower);
  colliders.push({ x: lh.x, z: lh.z, r: 2.4 });
  for (const y of [3, 7]) {
    const stripe = mesh(
      new THREE.CylinderGeometry(y === 3 ? 2.18 : 1.86, y === 3 ? 2.28 : 1.96, 0.85, 24),
      mat(C.rose),
    );
    stripe.position.set(lh.x, y, lh.z);
    scene.add(stripe);
  }
  const cap = mesh(new THREE.ConeGeometry(2.2, 1.8, 24), mat(C.rose));
  cap.position.set(lh.x, 11, lh.z);
  scene.add(cap);
  const towerDoor = roundedBox(1.2, 2.1, 0.15, 0.15, 0x78695b);
  towerDoor.position.set(lh.x, 1.1, lh.z + 2.35);
  scene.add(towerDoor);
  const towerWindow = mesh(new THREE.CircleGeometry(0.42, 20), mat(0x73969e));
  towerWindow.position.set(lh.x, 7.9, lh.z + 1.91);
  scene.add(towerWindow);
  lighthouseBeam = new THREE.SpotLight(0xffe9a5, 0, 80, 0.18, 0.55);
  lighthouseBeam.position.set(lh.x, 10, lh.z);
  scene.add(lighthouseBeam, lighthouseBeam.target);
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2,
      r = 57 + Math.sin(i * 3) * 9,
      x = Math.cos(a) * r,
      z = Math.sin(a) * r * 0.78;
    if (
      Math.hypot(x + 32, z - 34) > 10 &&
      spots.every(
        (s) => Math.hypot(s.x - x, s.z - z) > 8 && Math.hypot(s.zone.x - x, s.zone.z - z) > 8,
      ) &&
      roadDistance(x, z) > 7
    )
      addTree(x, z, 0.8 + (i % 4) * 0.12, i % 5 === 0);
  }
  for (const [x, z] of [
    [-22, 5],
    [-7, 4],
    [27, 4],
    [54, 18],
    [8, 44],
    [29, 46],
    [-46, -24],
  ])
    addLamp(x, z);
  const residentPlaces = [
    [-20, 5],
    [-3, 5],
    [35, 5],
    [-49, -25],
    [25, -4],
    [-58, -27],
    [55, 20],
  ];
  people.forEach((p, i) =>
    addResident(p[0], ...residentPlaces[i], [C.peach, C.mint, C.rose, C.yellow][i % 4]),
  );
  makeHillStation();
  makeWalkingPark();
  makeExpandedDistrictDetails();
  addOuterResidents();
  for (let i = 0; i < 9; i++) {
    const cloud = new THREE.Group();
    for (let j = 0; j < 4; j++)
      ellipsoid(cloud, [2.5, 1.1, 1.5], [j * 2, Math.sin(j) * 0.5, 0], C.cream);
    cloud.position.set(-70 + i * 18, 32 + (i % 3) * 4, -50 + (i % 4) * 20);
    cloud.userData.speed = 0.4;
    scene.add(cloud);
    smokes.push(cloud);
  }
  stars = pointField(260, 0xfff2c4, 0.28, 150, 35, 85);
  fireflies = pointField(55, 0xffec80, 0.15, 60, 0.5, 5);
  setupVillage();
  makeTownProjects();
  makeDetails();
  makeVerge();
  makeWeather();
  makeTraffic();
  for (const [x, z, sx, sy, sz] of [
    [-27, -61, 5, 3, 5],
    [-65, -59, 11, 5, 7],
    [114, 2, 6, 3, 8],
    [-66, 17, 7, 4, 10],
  ]) {
    const hill = ellipsoid(scene, [sx, sy, sz], [x, -1, z], 0x8caf7b);
    colliders.push({ x, z, r: Math.min(sx, sz) * 0.75 });
  }

  // Static props and buildings use the same height field as wheels, roads and route paint.
  for (const o of scene.children) {
    if (
      o.userData.groundConformed ||
      o.userData.curve ||
      o.isLight ||
      o.isPoints ||
      o.isInstancedMesh ||
      o === base ||
      o === ocean ||
      o === skyDome ||
      o.position.y > 25
    )
      continue;
    o.position.y += terrainHeight(o.position.x, o.position.z);
  }
  scene.traverse((o) => {
    if (o.userData.window || o.userData.lamp) glows.push(o);
  });
  cameraObstacles = [
    ...spots.filter((s) => s.group).map((s) => s.group),
    ...trees,
    tower,
    cap,
    ...scene.userData.parkObstacles,
  ];
}
// Sub-metre surface samples are indexed once, independently of the frame rate.
const roadCells = new Map();
function indexSurface(curve, width, kind) {
  const radius = width / 2;
  for (const p of curve.getSpacedPoints(Math.ceil(curve.getLength() / 0.65))) {
    for (let i = Math.floor((p.x - radius) / 6); i <= Math.floor((p.x + radius) / 6); i++) {
      for (let j = Math.floor((p.z - radius) / 6); j <= Math.floor((p.z + radius) / 6); j++) {
        const key = i * 1000 + j;
        if (!roadCells.has(key)) roadCells.set(key, []);
        roadCells.get(key).push({ x: p.x, z: p.z, r2: radius * radius, kind });
      }
    }
  }
}
function surfaceAt(x, z) {
  const samples = roadCells.get(Math.floor(x / 6) * 1000 + Math.floor(z / 6)) || [];
  for (const p of samples)
    if ((x - p.x) ** 2 + (z - p.z) ** 2 <= p.r2)
      return save?.paved && p.kind === 'dirt' ? 'road' : p.kind;
  if (spots.some((s) => Math.hypot(x - s.zone.x, z - s.zone.z) < 3.25)) return 'road';
  return 'grass';
}
function addRoad(points, width, color = C.road, y = ROAD_Y, track = true, kind = 'road') {
  if (kind === 'dirt') color = 0xc6a27c;
  y += scene.children.filter((o) => o.userData.curve).length * 0.0008;
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], y, p[1])));
  const vertices = [],
    idx = [],
    n = Math.max(points.length * 14, Math.ceil(curve.getLength() / 0.8));
  let previous;
  for (let i = 0; i <= n; i++) {
    const p = curve.getPoint(i / n),
      t = curve.getTangent(i / n),
      normal = new THREE.Vector3(-t.z, 0, t.x).normalize(),
      left = p.clone().addScaledVector(normal, -width / 2),
      right = p.clone().addScaledVector(normal, width / 2);
    if (previous)
      appendGroundPolygon([previous.left, previous.right, right, left], y, vertices, idx);
    previous = { left, right };
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const road = mesh(g, mat(color));
  road.material.side = THREE.DoubleSide;
  road.castShadow = false;
  road.material.depthWrite = false;
  road.renderOrder = 1;
  scene.add(road);
  road.userData.curve = curve;
  curve.userData = { width, kind };
  if (track) indexSurface(curve, width, kind);
  if (track) {
    road.userData.paved = true;
    road.receiveShadow = true;
    const colors = [];
    for (let i = 0; i < vertices.length; i += 3) {
      const x = vertices[i],
        z = vertices[i + 2];
      const mix =
        0.905 +
        0.047 * Math.sin(3.4 * x + z) * Math.sin(z * 1.7) +
        0.046 * Math.cos(z * 0.5 - x * 0.69);
      colors.push(mix, mix, mix);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    road.material.vertexColors = true;
  }
  if (track) roadCurves.push(curve);
  return road;
}
function makeVerge() {
  const batch = (geometry, items, material = mat(0xffffff)) => {
    if (!items.length) return;
    const field = new THREE.InstancedMesh(geometry, material, items.length);
    const o = new THREE.Object3D();
    items.forEach(([x, y, z, w, h, d, angle, color], i) => {
      o.position.set(x, terrainHeight(x, z) + y, z);
      o.rotation.y = angle;
      o.scale.set(w, h, d);
      o.updateMatrix();
      field.setMatrixAt(i, o.matrix);
      field.setColorAt(i, new THREE.Color(color));
    });
    field.receiveShadow = true;
    field.computeBoundingSphere();
    scene.add(field);
    return field;
  };
  const stones = [],
    hedge = [],
    tufts = [],
    blossom = [],
    patches = [];
  const random = (() => {
    let s = 531;
    return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  })();
  for (const curve of roadCurves) {
    const width = curve.userData.width,
      count = Math.floor(curve.getLength() / 1.2);
    for (let i = 1; i < count; i++) {
      const center = curve.getPointAt(i / count),
        v = curve.getTangentAt(i / count);
      if (spots.some((s) => planarDistance(center, s.zone) < 4.6)) continue;
      for (const sign of [-1, 1]) {
        const offset = width * 0.5 + 0.13;
        const x = center.x + sign * v.z * offset,
          z = center.z - sign * v.x * offset;
        if (
          surfaceAt(x, z) !== 'grass' ||
          Math.abs(terrainHeight(x, z) - terrainHeight(center.x, center.z)) > 0.35
        )
          continue;
        if (z > -10 && x < 50)
          stones.push([
            x,
            0.035,
            z,
            0.37,
            0.105,
            1.13,
            Math.atan2(v.x, v.z),
            i % 3 ? 0xe2c9a9 : 0xd3b899,
          ]);
        else
          for (let k = 0; k < 4; k++)
            tufts.push([
              x + random() * 0.4,
              0.08,
              z + random() * 0.45,
              0.09,
              0.12 + random() * 0.23,
              0.075,
              random() * 6,
              0x82a75a,
            ]);
      }
    }
  }
  // A low planted edge frames the path and keeps the entrance and sight lines clear.
  for (let j = 0; j < 67; j++) {
    const a = (j * 2 * Math.PI) / 67,
      x = 86 + 13.45 * Math.cos(a),
      z = 14 + 10.25 * Math.sin(a);
    if ((z > 19 && x > 76 && x < 84) || j % 15 < 2 || surfaceAt(x, z) !== 'grass') continue;
    hedge.push([x, 0.31, z, 1.12, 0.53 + random() * 0.27, 0.93, a, j % 2 ? 0x5e935e : 0x71a064]);
    for (let i = 0; i < 6; i++)
      blossom.push([
        x + random() - 0.5,
        0.84 + random() * 0.2,
        z + random() - 0.5,
        0.135,
        0.13,
        0.15,
        a,
        [0xffc3bb, 0xffedcb, 0xf6c464][j % 3],
      ]);
  }
  for (let n = 0; n < 430; n++) {
    const x = WORLD.x + (random() * 2 - 1) * 99,
      z = WORLD.z + (random() * 2 - 1) * 96;
    if (
      Math.hypot((x - WORLD.x) / WORLD.rx, (z - WORLD.z) / WORLD.rz) > 0.92 ||
      surfaceAt(x, z) !== 'grass' ||
      !canDrive(x, z) ||
      spots.some((s) => planarDistance(s, { x, z }) < 8)
    )
      continue;
    for (let i = 0; i < 11; i++) {
      const u = x + random() * 2 - 1,
        v = z + random() * 2 - 1;
      tufts.push([
        u,
        0.1,
        v,
        0.085,
        0.12 + random() * 0.3,
        0.09,
        random() * 6,
        i % 2 ? 0x8db36c : 0xbbcd71,
      ]);
      if (i < 3 && n % 3 === 0)
        blossom.push([u, 0.24, v, 0.11, 0.08, 0.12, 0, n % 2 ? 0xffda87 : 0xfff8d6]);
    }
  }
  for (const [x, z] of [
    [-20, 28],
    [12, 9],
    [21, 8],
    [36, 39],
    [74, 32],
    [95, 30],
    [58, -73],
    [68, -38],
    [-34, -5],
    [-42, -15],
  ]) {
    if (surfaceAt(x, z) === 'road') patches.push([x, 0.077, z, 1.17, 0.018, 0.47, 0.33, 0x93b4b6]);
  }
  batch(new THREE.BoxGeometry(), stones);
  batch(new THREE.IcosahedronGeometry(1, 1), hedge);
  batch(new THREE.IcosahedronGeometry(1, 0), blossom);
  scene.userData.verge = batch(new THREE.ConeGeometry(1, 1, 4), tufts);
  scene.userData.puddles = batch(
    new THREE.SphereGeometry(1, 18, 6),
    patches,
    new THREE.MeshStandardMaterial({
      roughness: 0.14,
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
    }),
  );
  scene.userData.puddles.renderOrder = 2;
  scene.userData.puddles.visible = false;
  const jets = [];
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 6; j++) jets.push([86, 1, 14, 0.085, 0.16, 0.085, i, 0.0 + 0xb6ecf2]);
  scene.userData.jets = batch(new THREE.IcosahedronGeometry(1, 1), jets);
}
function updateTownWater() {
  const { jets, puddles } = scene.userData;
  puddles.visible = rain > 0.3;
  if (!jets || releaseTestDriving) return;
  jets.visible = save.quality !== 'low' && planarDistance(car.position, { x: 86, z: 14 }) < 60;
  if (!jets.visible) return;
  for (let i = 0; i < jets.count; i++) {
    const t = (simTime * 0.88 + (i % 6) / 6) % 1,
      a = (Math.floor(i / 6) * Math.PI) / 4;
    tempDummy.position.set(
      86 + Math.sin(a) * t * 1.68,
      0.64 + (1 - t) * 0.92 + 5.4 * t * (1 - t),
      14 + Math.cos(a) * t * 1.68,
    );
    tempDummy.scale.set(0.075, 0.11, 0.075);
    tempDummy.rotation.set(0, 0, 0);
    tempDummy.updateMatrix();
    jets.setMatrixAt(i, tempDummy.matrix);
  }
  jets.instanceMatrix.needsUpdate = true;
}
function roadDistance(x, z) {
  let min = 1000;
  roadCurves.forEach((c) => {
    for (let i = 0; i <= 60; i++) {
      const p = c.getPoint(i / 60);
      min = Math.min(min, Math.hypot(x - p.x, z - p.z));
    }
  });
  return min;
}
function makeGate(x, z, width) {
  const g = new THREE.Group();
  for (const a of [-1, 1]) {
    const p = roundedBox(0.24, 1.5, 0.25, 0.04, C.wood);
    p.position.set((a * width) / 2, 0.75, 0);
    g.add(p);
  }
  const rail = roundedBox(width, 0.35, 0.25, 0.06, C.peach);
  rail.position.y = 1;
  g.add(rail);
  const sign = labelSprite('수리 중 · 배달로 함께 열어요', 5);
  sign.position.y = 2;
  g.add(sign);
  g.position.set(x, 0, z);
  scene.add(g);
  return g;
}
function canDrive(x, z, ignoreTraffic = false) {
  if (Math.hypot((x - WORLD.x) / (WORLD.rx - 3), (z - WORLD.z) / (WORLD.rz - 3)) > 1) return false;
  const onBridge =
    save.chapter >= 2 &&
    x > bridgeRect.minX + CAR_R &&
    x < bridgeRect.maxX - CAR_R &&
    z > bridgeRect.minZ &&
    z < bridgeRect.maxZ;
  if (!onBridge && creekBlocksDrive(x, z)) return false;
  for (const f of fenceSegments) {
    if (f.until && save.chapter >= f.until) continue;
    if (segmentDistance(x, z, f.a, f.b) < CAR_R + 0.12) return false;
  }
  if (nearbyColliders(x, z).some((c) => Math.hypot(x - c.x, z - c.z) < c.r + CAR_R)) return false;
  return true;
}
function segmentDistance(x, z, a, b) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    l = dx * dx + dz * dz,
    t = l ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l)) : 0;
  return Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
}
function polyDistance(x, z, points) {
  let d = Infinity;
  for (let i = 1; i < points.length; i++)
    d = Math.min(d, segmentDistance(x, z, points[i - 1], points[i]));
  return d;
}
function fenceLine(x1, z1, x2, z2, until = 0) {
  const a = new THREE.Vector3(x1, 0, z1),
    b = new THREE.Vector3(x2, 0, z2);
  fenceSegments.push({ a, b, until });
  if (until) return;
  const group = new THREE.Group(),
    length = a.distanceTo(b),
    angle = Math.atan2(x2 - x1, z2 - z1);
  for (let i = 0; i <= Math.ceil(length); i++) {
    const p = roundedBox(0.16, 1.15, 0.16, 0.035, C.cream);
    p.position.set(0, 0.57, (i / Math.ceil(length) - 0.5) * length);
    group.add(p);
  }
  const rail = roundedBox(0.12, 0.18, length, 0.03, C.cream);
  rail.position.y = 0.8;
  group.add(rail);
  group.position.copy(a).lerp(b, 0.5);
  group.rotation.y = angle;
  scene.add(group);
}
