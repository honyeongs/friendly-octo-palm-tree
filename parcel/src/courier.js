let courier,
  walk = null;
const uniforms = [0x247771, 0xce5742, 0x5069a1, 0xd7983c];
function makeCourier() {
  addResident('배달부', 0, 0, uniforms[0]);
  courier = residents.pop();
  courier.visible = false;
  const d = courier.userData;
  d.legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(0.23 * side, 0.75, 0);
    courier.add(leg);
    d.legs.push(leg);
    ellipsoid(leg, [0.16, 0.38, 0.16], [0, -0.28, 0], 0x385060);
    ellipsoid(leg, [0.17, 0.15, 0.23], [0, -0.58, 0.06], C.wood);
    ellipsoid(courier, [0.17, 0.19, 0.39], [0.5 * side, 1.43, 0.29], C.cream);
  }
  const bag = roundedBox(0.96, 0.72, 0.69, 0.07, 0xd5975b);
  bag.position.set(0, 1.4, 0.72);
  courier.add(bag);
  bag.add(roundedBox(0.16, 0.73, 0.71, 0.03, C.cream));
  const cap = ellipsoid(d.face, [0.73, 0.29, 0.68], [0, 0.53, 0], uniforms[0]);
  const brim = ellipsoid(d.face, [0.7, 0.065, 0.51], [0, 0.47, 0.47], uniforms[0]);
  d.trim = [cap, brim, courier.children[0]];

  d.pin = labelSprite('E · 전달', 2.9);
  scene.add(d.pin);
  d.pin.visible = false;
}
function courierControls() {
  const menu = document.createElement('section');
  menu.id = 'uniform';
  $('#pause .modalCard h2').after(menu);
  menu.innerHTML =
    '<label><input type="checkbox" id="doorMode"> 직접 전달 · 현관에서 +8 동전</label><p>목적지 정차 후 F로 하차 · W 전진 · E 전달 · F 복귀</p>배달복 ' +
    ['청록', '산호', '남색', '노랑']
      .map((v, i) => '<button data-uniform="' + i + '">' + v + '</button>')
      .join('');
  $('#doorMode').onchange = (e) => {
    save.doorMode = e.target.checked;
    if (!save.doorMode) boardVan();
    persist();
  };
  $$('[data-uniform]').forEach(
    (b) =>
      (b.onclick = () => {
        save.uniform = +b.dataset.uniform;
        dressCourier();
        persist();
      }),
  );
  const b = document.createElement('button');
  b.id = 'walkButton';
  b.hidden = true;
  $('#hud').append(b);
  b.onclick = toggleWalking;
}
function dressCourier() {
  const i = Number.isInteger(save.uniform) && uniforms[save.uniform] ? save.uniform : 0;
  save.uniform = i;
  courier.userData.trim.forEach((m) => m.material.color.setHex(uniforms[i]));
  $('#doorMode').checked = save.doorMode === true;
  $$('[data-uniform]').forEach((b, k) => {
    b.style.borderBottom = '4px solid #' + uniforms[k].toString(16);
    b.setAttribute('aria-pressed', String(k === i));
  });
}
function boardVan() {
  walk = null;
  document.body.classList.remove('onFoot');
  courier.visible = courier.userData.pin.visible = false;
  $('#walkButton').hidden = true;
  keys = {};
  $('#touchInteract').setAttribute('aria-label', '차고 및 주유소 상호작용');
  $('#touchInteract').textContent = '차고 / 주유 · E';
}
function canCarry(o) {
  return (
    o?.state === 'cargo' &&
    deliveryStop(o) === o.to &&
    nearSpot?.id === o.to &&
    Math.abs(speed) < 0.12
  );
}
function toggleWalking() {
  if (!running || paused || mapOpen) return;
  if (walk) {
    boardVan();
    return;
  }
  const o = serviceOrder();
  if (!canCarry(o)) {
    notify('배달 목적지 원 안에 정차한 뒤 내려 주세요');
    return;
  }
  const s = nearSpot,
    dir = new THREE.Vector3(s.x - s.zone.x, 0, s.z - s.zone.z);
  if (dir.length() < 1) dir.set(1, 0, 0);
  dir.normalize();
  const side = new THREE.Vector3(-dir.z, 0, dir.x);
  const end = new THREE.Vector3(s.zone.x, 0, s.zone.z).addScaledVector(
    dir,
    Math.min(4.15, Math.max(3, Math.hypot(s.x - s.zone.x, s.z - s.zone.z) - 4.1)),
  );
  if (s.id.endsWith('work')) end.set(s.zone.x + 3.65, 0, s.zone.z + 1.2);
  if (s.id === 'park') end.set(44, 0, 20);
  if (s.id === 'meadow') end.set(80, 0, 27);
  if (s.id === 'fuel') end.set(69, 0, -60);
  if (planarDistance(end, car.position) < 3.35) {
    notify('차가 입구와 가까워요 · 원 중앙에 다시 정차하세요');
    return;
  }
  const to = end.clone().sub(car.position).setY(0).normalize();
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const start = car.position
    .clone()
    .setY(0)
    .addScaledVector(right, right.dot(to) >= 0 ? 2.24 : -2.24);
  const mid = start.clone().addScaledVector(to, Math.min(2.85, planarDistance(start, end) * 0.64));
  const path = new THREE.CatmullRomCurve3([start, mid, end]);
  walk = { o, path, u: 0, side, offset: 0, end };
  document.body.classList.add('onFoot');
  stopTimer = 0;
  serviceId = null;
  keys = {};
  speed = 0;
  courier.visible = true;
  courier.userData.pin.visible = true;
  placeOnGround(courier.userData.pin, end.x, end.z, 3.4);
  $('#touchInteract').setAttribute('aria-label', '현관 전달');
  $('#touchInteract').textContent = '현관 전달 · E';
  $('#walkButton').textContent = 'F · 차량 복귀';
  $('#walkButton').hidden = false;
  updateWalk(0);
}
function updateWalk(dt) {
  const m = walk,
    step = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  m.u = THREE.MathUtils.clamp(m.u + (step * dt * 2.7) / Math.max(1, m.path.getLength()), 0, 1);
  m.offset = THREE.MathUtils.clamp(
    m.offset +
      dt * 2 * ((keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0)),
    -0.65,
    0.65,
  );
  const p = m.path.getPointAt(m.u).addScaledVector(m.side, m.offset * Math.sin(Math.PI * m.u)),
    f = m.path.getTangentAt(m.u);
  placeOnGround(courier, p.x, p.z);
  courier.rotation.y = Math.atan2(f.x, f.z) + (step < 0 ? Math.PI : 0);
  courier.userData.legs.forEach(
    (leg, i) => (leg.rotation.x = Math.sin(m.u * 16 + i * Math.PI) * 0.53),
  );
  $('#prompt').classList.remove('hidden');
  courier.userData.pin.visible = m.u < 0.65;
  const message = m.u > 0.9 ? 'E · 물품 전달하기' : '▲ W · 표시까지 걷기';
  if ($('#prompt').textContent !== message) $('#prompt').textContent = message;
}
function handOver() {
  if (!walk || walk.u <= 0.9) {
    notify('표시된 곳까지 조금 더 걸어가세요');
    return;
  }
  const o = walk.o;
  boardVan();
  o.inPerson = true;
  tone('accept');
  complete(o);
}
