// Bays are part of the road centreline. Keep a nine metre setback from every door.
const outerDistricts = [
  { id: 'forest', name: '여울 숲속 공방', x: -36, z: -56, c: 0x799e87, icon: '🪵', host: '나루' },
  { id: 'camp', name: '솔숲 야영장', x: -26, z: -85, c: 0xe29c62, icon: '⛺', host: '산이' },
  { id: 'farm', name: '해솔 농장', x: 10, z: 52, c: 0xc96a58, icon: '🌾', host: '해솔' },
  {
    id: 'coast',
    name: '조개 해변 안내소',
    x: 35,
    z: 72,
    c: 0x60b9be,
    icon: '🐚',
    host: '바다',
    facing: Math.PI,
  },
  {
    id: 'mill',
    name: '달맞이 풍차',
    x: 24,
    z: -55,
    c: 0xd6976c,
    icon: '🌻',
    host: '다온',
    facing: -Math.PI / 2,
    unlock: 2,
  },
  {
    id: 'observatory',
    name: '별빛 천문대',
    x: 58,
    z: -113,
    c: 0x7e93bf,
    icon: '🔭',
    host: '별이',
    unlock: 2,
  },
];

function makeOuterDistricts() {
  const route = (points, width = 9, kind = 'road') =>
    addRoad(points, width, C.road, ROAD_Y, true, kind);
  // Stay on the west bank. The workshop and campsite share a single forest circuit.
  route([
    [-35, -9],
    [-25, -12],
    [-18, -21],
    [-15, -31],
    [-15, -42],
  ]);
  route(
    [
      [-15, -42],
      [-23, -46],
      [-36, -47],
      [-44, -49],
      [-48, -56],
      [-45, -64],
      [-37, -71],
      [-26, -76],
      [-18, -75],
      [-14, -68],
      [-14, -56],
      [-15, -42],
    ],
    8.5,
    'dirt',
  );
  // The south coast connects the existing town loop to the park entrance.
  route([
    [-8, 38],
    [-5, 48],
    [2, 57],
    [10, 61],
    [22, 63],
    [35, 63],
    [47, 62],
    [58, 57],
    [65, 47],
    [65, 37],
    [62, 29],
  ]);
  // Both highland entrances lie north of the repaired bridge.
  route(
    [
      [17, -20],
      [16, -32],
      [15, -44],
      [15, -55],
      [15, -69],
      [16, -80],
    ],
    9,
    'dirt',
  );
  route([
    [16, -80],
    [17, -91],
    [23, -99],
    [35, -104],
    [46, -104],
    [58, -104],
    [69, -104],
    [78, -101],
    [81, -94],
    [81, -87],
    [80, -83],
  ]);

  scene.userData.outerDistrictIds = outerDistricts.map((s) => s.id);
  for (const site of outerDistricts) {
    const s = { unlock: 1, facing: 0, ...site };
    s.zone = {
      x: s.x + Math.round(9 * Math.sin(s.facing)),
      z: s.z + Math.round(9 * Math.cos(s.facing)),
    };
    spots.push(s);
    const group = placeOnGround(new THREE.Group(), s.x, s.z);
    group.name = s.name;
    group.rotation.y = s.facing;
    Object.assign(group.userData, { facadeRefined: true, kind: s.id });
    s.group = group;
    scene.add(group);
    addRoad(
      [
        [s.x, s.z],
        [s.zone.x, s.zone.z],
      ],
      2.2,
      0xe1d1ae,
      0.018,
      false,
    );
    makeDistrictLandmark(s);
  }
}

// Add after the original residents and before makeDetails fits limbs and animations.
function addOuterResidents() {
  for (const { id } of outerDistricts) {
    const s = spot(id);
    const pos = s.group.localToWorld(new THREE.Vector3(id === 'forest' ? -4.8 : 4.8, 0, 1.95));
    addResident(s.host, pos.x, pos.z, s.c);
    const host = residents.at(-1);
    host.rotation.y = s.facing;
    host.userData.site = id;
  }
}

function makeDistrictLandmark(s) {
  const g = s.group,
    ivory = C.cream,
    timber = 0x83563d;
  const add = (object, x, y, z) => {
    object.position.set(x, y, z);
    g.add(object);
    return object;
  };
  const solid = (x, z, r) => {
    const p = g.localToWorld(new THREE.Vector3(x, 0, z));
    colliders.push({ x: p.x, z: p.z, r });
  };
  const drum = (x, y, z, top, base, h, color, sides = 16) =>
    add(mesh(new THREE.CylinderGeometry(top, base, h, sides), mat(color)), x, y, z);
  const trim = [],
    windows = [];
  const board = (x, y, z, w, h, d, color, roll = 0) => trim.push([x, y, z, w, h, d, color, roll]);
  const pane = (x, y, z, width, height) => {
    board(x, y, z, width + 0.22, height + 0.22, 0.16, ivory);
    windows.push([x, y, z + 0.1, width, height, 0.1, 0x92c7cf, 0]);
    board(x, y, z + 0.17, 0.08, height, 0.07, ivory);
    board(x, y, z + 0.17, width, 0.08, 0.07, ivory);
  };
  const label = (height, depth, width = 4) => {
    board(0, height, depth, width + 0.14, 0.85, 0.15, timber);
    add(flatSign(s.name, width, 0.72), 0, height, depth + 0.09);
  };
  const door = (z) => {
    board(0, 1.3, z, 1.65, 2.6, 0.18, ivory);
    board(0, 1.21, z + 0.09, 1.41, 2.42, 0.15, timber);
    board(0.48, 1, z + 0.21, 0.12, 0.12, 0.1, C.yellow);
    pane(0, 1.8, z + 0.17, 0.82, 0.65);
  };
  const pine = (x, z, h) => {
    drum(x, h * 0.23, z, 0.18, 0.3, h * 0.46, timber, 7);
    for (let i = 0; i < 3; i++)
      drum(
        x,
        h * (0.43 + i * 0.19),
        z,
        0,
        h * (0.31 - 0.051 * i),
        h * 0.44,
        [0x3f765e, 0x528763, 0x75a273][i],
        8,
      );
    solid(x, z, 0.52);
  };

  if (s.id === 'forest' || s.id === 'farm') {
    const barn = s.id === 'farm',
      height = barn ? 5.1 : 4.25;
    add(roundedBox(6.8, height, 5, 0.14, s.c), 0, height / 2, 0);
    for (const x of [-1.6, 1.6]) solid(x, 0, 2.73);
    const roof = add(pitchedRoof(barn ? 0x565f66 : 0x416454), 0, height, 0);
    roof.scale.set(0.94, barn ? 0.98 : 0.69, 0.84);
    for (let side of [-1, 1]) {
      const rise = 2.6 * roof.scale.y;
      board(
        2 * side,
        height + rise / 2,
        3.17,
        Math.hypot(4, rise),
        0.23,
        0.16,
        ivory,
        -side * Math.atan2(rise, 4),
      );
      board(3.32 * side, height / 2, 2.54, 0.2, height, 0.16, ivory);
      pane(side * 2.35, 2.12, 2.58, 1.13, 1.39);
    }
    if (barn) {
      for (let side of [-1, 1]) {
        board(side * 0.76, 1.65, 2.65, 1.47, 3.3, 0.18, timber);
        board(side * 0.76, 1.65, 2.77, 0.16, 3.54, 0.09, ivory, -side * 0.41);
      }
      pane(0, 5.91, 3.17, 1.22, 0.94);
      label(4.1, 2.69);
      drum(-5.05, 3.3, -0.7, 1.38, 1.38, 6.6, 0xc8ccc0);
      drum(-5.05, 7.2, -0.7, 0, 1.55, 1.2, 0x596970);
      for (const y of [0.5, 2.4, 4.3, 6.2]) drum(-5.05, y, -0.7, 1.41, 1.41, 0.12, ivory);
      solid(-5.05, -0.7, 1.4);
      for (const x of [4.55, 6.1]) {
        board(x, 0.07, -1.6, 1.29, 0.19, 4.3, 0x986848);
        for (const z of [-3.1, -2.1, -1.1, -0.1]) {
          ellipsoid(g, [0.47, 0.36, 0.46], [x, 0.43, z], 0xe99b43);
          board(x, 0.8, z, 0.14, 0.23, 0.15, 0x658241, 0.32);
        }
      }
    } else {
      door(2.58);
      label(3.56, 2.76);
      for (let i = 0; i < 9; i++) board(0, 0.34 + i * 0.45, -2.52, 7.03, 0.39, 0.17, 0x9e7055);
      pine(-5.5, -2.4, 7.8);
      pine(-8.2, -1.3, 5.8);
      for (const [x, y] of [
        [4.3, 0.47],
        [5.23, 0.47],
        [4.76, 1.26],
      ]) {
        drum(x, y, 0, 0.46, 0.46, 3.9, timber, 10).rotation.x = Math.PI / 2;
        drum(x, y, 1.96, 0.36, 0.36, 0.04, 0xe4bf8d).rotation.x = Math.PI / 2;
      }
      solid(4.76, 0.94, 1.06);
      solid(4.76, -0.94, 1.06);
    }
  } else if (s.id === 'camp') {
    const tent = add(pitchedRoof(s.c), 0, 0.1, 0);
    tent.scale.set(0.82, 1.63, 0.83);
    const flap = add(pitchedRoof(0x654b3a), 0, 0.1, 3.12);
    flap.scale.set(0.39, 1.13, 0.014);
    for (const side of [-1, 1]) {
      board(1.74 * side, 2.2, 3.2, 0.14, 5.6, 0.17, ivory, side * 0.69);
      board(side * 1.73, 1.69, 3.34, 0.13, 3.38, 0.13, timber);
      solid(side * 1.3, 0, 2.77);
    }
    label(3.33, 3.34, 3.6);
    pine(-5.7, -2.1, 7.9);
    pine(-7.7, 1.1, 5.6);
    pine(5.7, -2.4, 6.5);
    const fire = drum(-5.1, 0.48, 2.15, 0.15, 0.55, 0.82, 0xff9e4f, 7);
    fire.userData.lamp = true;
    solid(-5.1, 2.15, 1.12);
    for (let j = 0; j < 9; j++) {
      const a = (j * 2 * Math.PI) / 9;
      drum(
        -5.1 + 0.92 * Math.cos(a),
        0.18,
        2.15 + 0.92 * Math.sin(a),
        0.28,
        0.34,
        0.4,
        0x998b7f,
        7,
      );
    }
  } else if (s.id === 'coast') {
    add(roundedBox(5.6, 3.5, 4, 0.12, s.c), 0, 1.8, 0);
    solid(0, 0, 3);
    board(0, 3.63, 0, 6.2, 0.32, 4.7, ivory);
    pane(0, 1.95, 2.08, 4.55, 1.42);
    board(0, 1.19, 2.3, 4.98, 0.22, 0.81, timber);
    for (let i = -4; i <= 4; i++) {
      const stripe = i % 2 ? ivory : 0xe77563;
      board(i * 0.64, 3.16, 2.58, 0.64, 0.16, 1.24, stripe);
      board(i * 0.64, 2.98, 3.16, 0.64, 0.31, 0.12, stripe);
    }
    label(3.99, 2.31, 4.65);
    for (const side of [-1, 1]) {
      const x = side * 6.2;
      drum(x, 1.49, -1.1, 0.07, 0.1, 3, ivory, 8);
      drum(x, 3.26, -1.1, 0.11, 1.91, 0.89, side === 1 ? C.yellow : C.rose, 10);
      board(x, 0.45, -0.23, 2.25, 0.17, 0.76, ivory);
      for (const dx of [-0.82, 0.82]) board(x + dx, 0.22, -0.23, 0.15, 0.44, 0.6, timber);
      solid(x, -0.51, 1.16);
    }
    const buoy = add(
      mesh(new THREE.TorusGeometry(0.51, 0.15, 8, 20), mat(0xea614b)),
      -2.17,
      1.14,
      2.85,
    );
    buoy.rotation.z = 0.28;
  } else if (s.id === 'mill') {
    drum(0, 3.95, 0, 2.36, 3.18, 7.9, 0xf4dfb9);
    drum(0, 8.86, 0, 0.35, 2.92, 2.32, 0xa95245);
    drum(0, 3.97, 0, 2.91, 2.96, 0.28, timber);
    solid(0, 0, 3.18);
    door(3.09);
    label(3.26, 2.94);
    const rotor = add(new THREE.Group(), 0, 7.24, 3.33);
    scene.userData.millRotor = rotor;
    drum(0, 7.24, 2.93, 0.38, 0.38, 1.64, timber).rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Group();
      blade.rotation.z = (Math.PI * i) / 2;
      const spar = mesh(new THREE.BoxGeometry(0.15, 4.02, 0.17), mat(timber));
      spar.position.y = 2.01;
      const sail = mesh(new THREE.BoxGeometry(0.88, 2.8, 0.12), mat(ivory));
      sail.position.set(0.49, 2.5, 0);
      blade.add(spar, sail);
      rotor.add(blade);
    }
    for (let i = 0; i < 3; i++) {
      const bale = drum(
        -4.65,
        i === 2 ? 2.23 : 0.82,
        i === 2 ? 0 : i ? 0.83 : -0.83,
        0.82,
        0.82,
        2.04,
        C.yellow,
        12,
      );
      bale.rotation.z = Math.PI / 2;
    }
    solid(-4.65, 0, 1.46);
  } else if (s.id === 'observatory') {
    drum(0, 2.44, 0, 3.66, 3.66, 4.88, 0xe4dccc, 24);
    solid(0, 0, 3.66);
    door(3.63);
    label(3.46, 3.66);
    const dome = new THREE.SphereGeometry(3.67, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    add(mesh(dome, mat(s.c)), 0, 4.88, 0);
    for (const y of [0.32, 4.21, 4.94]) drum(0, y, 0, 3.79, 3.79, 0.24, 0x4c617f, 24);
    const tube = add(new THREE.Group(), 0, 4.9, 0);
    tube.rotation.set(0.86, -0.48, 0, 'YXZ');
    for (const [length, r, y, color] of [
      [3.2, 0.68, 4.15, ivory],
      [0.53, 0.84, 5.65, C.ink],
      [0.1, 0.69, 5.93, C.sky],
    ]) {
      const part = mesh(new THREE.CylinderGeometry(r, r, length, 18), mat(color, 0.35));
      part.position.y = y;
      if (color === C.sky) part.userData.lamp = true;
      tube.add(part);
    }
    for (const side of [-1, 1]) {
      const glass = mesh(new THREE.CircleGeometry(0.55, 16), mat(C.sky));
      const rim = mesh(new THREE.TorusGeometry(0.56, 0.1, 8, 16), mat(0x4c617f));
      glass.userData.window = true;
      for (const p of [glass, rim]) {
        add(p, side * 2.51, 2.32, 2.78);
        p.rotation.y = side * 0.73;
      }
    }
  }
  // Batch boards per building so camera fading stays local to this landmark.
  for (const parts of [trim, windows]) {
    if (!parts.length) continue;
    const batch = new THREE.InstancedMesh(new THREE.BoxGeometry(), mat(0xffffff), parts.length);
    parts.forEach(([x, y, z, w, h, d, color, angle], i) => {
      tempDummy.position.set(x, y, z);
      tempDummy.rotation.set(0, 0, angle);
      tempDummy.scale.set(w, h, d);
      tempDummy.updateMatrix();
      batch.setMatrixAt(i, tempDummy.matrix);
      batch.setColorAt(i, new THREE.Color(color));
    });
    batch.userData.window = parts === windows;
    batch.castShadow = batch.receiveShadow = true;
    g.add(batch);
  }
}

function updateOuterDistricts() {
  const rotor = scene.userData.millRotor;
  if (rotor) rotor.rotation.z = 0.42 + simTime * 0.26;
}
