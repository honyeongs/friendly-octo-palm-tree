const shopHours = {
  bakery: [6, 17],
  flower: [8, 19],
  book: [9, 21],
  cafe: [7, 22],
  harbor: [5, 16],
};
function shopOpen(id, t = gameTime) {
  const h = shopHours[id];
  return !h || (t * 24 >= h[0] && t * 24 < h[1]);
}
function collectionLabel(id) {
  return shopOpen(id) ? '수령 구역에 정차하세요' : '영업 종료 · 무인함에서 수령';
}
const pets = [],
  commuters = [];
function setupVillage() {
  for (const [i, x] of [23, -7].entries()) {
    const z = i ? 9 : 8.5;
    for (let k = -3; k <= 3; k++) {
      const stripe = mesh(new THREE.PlaneGeometry(3, 0.58), mat(0xfff8df), false);
      stripe.rotation.x = -Math.PI / 2;
      placeOnGround(stripe, x, z + k * 1.1, 0.095);
      scene.add(stripe);
    }
    const a = { x, z: z + 8 },
      b = { x, z: z - 6 };
    addResident(i ? '보리' : '하늘', a.x, a.z, i ? C.mint : C.peach);
    const person = residents.at(-1);
    person.userData.commute = { a, b, u: 0, start: 7 + i, end: 17 + i };
    commuters.push(person);
  }
  for (const id of Object.keys(shopHours)) {
    const s = spot(id),
      locker = roundedBox(0.84, 1.32, 0.65, 0.07, 0x3a756a);
    locker.position.set(2.83, 0.72, 3.93);
    s.group.add(locker);
    const slot = roundedBox(0.57, 0.09, 0.05, 0.02, C.ink);
    slot.position.set(0, 0.29, 0.39);
    locker.add(slot);
    const lamp = ellipsoid(locker, [0.1, 0.1, 0.05], [0, -0.2, 0.39], C.yellow);
    s.lockerLamp = lamp;
  }
  for (const [x, z, dog] of [
    [-35, 17, false],
    [31, 23, true],
    [83, 12, true],
    [-38, -60, false],
  ]) {
    const g = new THREE.Group(),
      fur = dog ? 0xb57745 : 0xe8aa61;
    ellipsoid(g, [0.36, 0.36, 0.63], [0, 0.58, 0], fur);
    ellipsoid(g, [0.38, 0.39, 0.36], [0, 0.96, 0.5], fur);
    for (const side of [-1, 1]) {
      const ear = mesh(new THREE.ConeGeometry(0.16, dog ? 0.32 : 0.39, 6), mat(0x7d5038));
      ear.position.set(0.23 * side, dog ? 1.08 : 1.33, 0.48);
      ear.rotation.z = dog ? 2.6 * side : 0;
      g.add(ear);
      ellipsoid(g, [0.045, 0.054, 0.04], [side * 0.15, 1.02, 0.825], C.ink);
      for (const sign of [-1, 1])
        ellipsoid(g, [0.095, 0.22, 0.1], [0.19 * side, 0.23, sign * 0.33], C.cream);
    }
    ellipsoid(g, [0.15, 0.12, 0.13], [0, 0.9, 0.84], C.cream);
    ellipsoid(g, [0.05, 0.04, 0.04], [0, 0.93, 0.96], C.ink);
    const tail = ellipsoid(g, [0.08, 0.4, 0.09], [0, 0.9, -0.59], fur);
    g.scale.setScalar(dog ? 0.96 : 0.76);
    scene.add(g);
    pets.push({ g, x, z, tail });
  }
}
function walkToWork(r, dt) {
  const m = r.userData.commute,
    goal = gameTime * 24 >= m.start && gameTime * 24 < m.end ? 1 : 0;
  const waiting = m.u === 0 || m.u === 1;
  const center = { x: m.a.x, z: (m.a.z + m.b.z) * 0.5 };
  const blocked =
    waiting &&
    ((car && planarDistance(car.position, center) < 17 + Math.abs(speed) * 2) ||
      traffic.some((v) => planarDistance(v.position, center) < 13));
  const step = blocked ? 0 : THREE.MathUtils.clamp(goal - m.u, -dt * 0.13, dt * 0.13);
  const z = THREE.MathUtils.lerp(m.a.z, m.b.z, m.u + step);
  if (car && Math.hypot(car.position.x - m.a.x, car.position.z - z) < 4) return;
  m.u += step;
  r.position.set(m.a.x, 0, z);
  r.rotation.y = step > 0 ? Math.PI : 0;
  r.userData.striding = step !== 0;
}
let previousHour = -1;
function updateVillage(force = false) {
  const hour = Math.floor(gameTime * 24),
    changed = force || previousHour !== hour;
  previousHour = hour;
  if (changed)
    for (const id in shopHours) {
      const s = spot(id);
      s.lockerLamp.material.emissive.setHex(shopOpen(id) ? 0x196039 : 0xffaa18);
    }
  for (const { g, x, z, tail } of pets) {
    const t = 0.42 * simTime + x;
    placeOnGround(
      g,
      x + 1.45 * Math.sin(t),
      z + 0.54 * Math.cos(t),
      0.04 * Math.abs(Math.sin(5 * t)),
    );
    g.rotation.y = Math.atan2(1.45 * Math.cos(t), -0.54 * Math.sin(t));
    tail.rotation.z = 0.5 * Math.sin(7 * t);
  }
  if (!changed) return;
  for (const el of $$('[data-shop]')) {
    const id = el.dataset.shop,
      h = shopHours[id],
      label =
        spot(id).name + ' · ' + h[0] + '–' + h[1] + '시 · ' + (shopOpen(id) ? '영업 중' : '무인함');
    if (el.textContent !== label) el.textContent = label;
  }
}
