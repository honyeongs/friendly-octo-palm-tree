const fleetModels = [
  { id: 'van', name: '우체국 밴', price: 0, note: '기본형 · 평지에서 가장 빠른 차' },
  { id: 'mini', name: '골목 미니', price: 100, note: '가속 +22% · 제동 +15% · 최고 속도 −12%' },
  {
    id: 'truck',
    name: '솔바람 트럭',
    price: 160,
    note: '짐이 무겁거나 경사가 가파를수록 유리 · 평지 최고 속도 −6%',
  },
];

function normaliseFleet(state) {
  const owned = Array.isArray(state.ownedVehicles) ? state.ownedVehicles : [];
  state.ownedVehicles = fleetModels
    .filter((model) => model.id === 'van' || owned.includes(model.id))
    .map((model) => model.id);
  if (!state.ownedVehicles.includes(state.vehicle)) state.vehicle = 'van';
}

// All three share the same wheelbase, tank and cargo slots. The truck's low gear
// reduces the load and slope penalties without letting an uphill run beat a flat one.
function fleetHandling(profile, equipment, climb, slots) {
  if (equipment.vehicle === 'mini') {
    profile.limit *= 0.88;
    profile.acceleration *= 1.22;
    profile.braking *= 1.15;
  } else if (equipment.vehicle === 'truck') {
    const load = (1 + slots * 0.025) / (1 + slots * 0.004);
    profile.limit *= (0.94 * (1 + climb * 2.6)) / (1 + climb * 1.25);
    profile.acceleration *= (0.92 * load * (1 + climb * 2.5)) / (1 + climb * 1.15);
    profile.braking *= load;
  }
  return profile;
}

// Only the upper coachwork changes. The animated wipers, lamps, mirrors, cat,
// wheel arches and parcel meshes stay attached to their original objects.
function makeFleetBody(id) {
  const group = new THREE.Group();
  group.name = id + 'Body';
  const paint = carVisual.getObjectByName('paint').material;
  const truck = id === 'truck';
  const dark = 0x315960,
    honey = 0xe5a44c,
    glass = 0x537b81;
  function panel(name, color, size, x, y, z, r = 0.035) {
    const part = roundedBox(...size, r, color === paint ? C.mint : color);
    if (color === paint) {
      part.material.dispose();
      part.material = paint;
    }
    part.name = name;
    part.position.set(x, y, z);
    group.add(part);
    return part;
  }
  const roof = truck ? dark : honey;
  panel('shortCab', truck ? paint : C.cream, [2.55, 0.86, 1.58], 0, 2.48, 0.97, 0.18);
  panel('windshield', glass, [2.19, 0.6, 0.07], 0, 2.47, 1.86, 0.08);
  panel('cabRoof', roof, [2.77, 0.14, 1.94], 0, 2.98, 0.98, 0.065);
  panel('backWindow', glass, [1.92, 0.51, 0.055], 0, 2.54, 0.074, 0.07);
  for (const side of [-1, 1]) {
    panel('cabWindow', 0x608c92, [0.06, 0.58, 1.23], side * 1.365, 2.47, 0.96, 0.025);
    panel('sideSill', roof, [0.07, 0.065, 1.6], side * 1.39, 2.13, 0.97, 0.02);
    panel('visor', C.cream, [0.34, 0.07, 0.18], side * 0.9, 2.87, 1.93, 0.025);
  }
  if (truck) {
    // High-sided canvas box with a cream shutter, steel bindings and a postal crest.
    panel('freightBox', dark, [2.78, 1.23, 2.12], 0, 2.72, -1.16, 0.085);
    panel('shutter', C.cream, [2.36, 1.02, 0.06], 0, 2.71, -2.28);
    for (const y of [2.35, 2.55, 2.75, 2.95, 3.15])
      panel('shutterSlat', 0xd9cdaf, [2.27, 0.019, 0.02], 0, y, -2.322, 0.008);
    for (const side of [-1, 1]) {
      const x = side * 1.44;
      panel('sideCanvas', C.cream, [0.046, 0.98, 1.92], x, 2.72, -1.16, 0.018);
      panel('freightStripe', honey, [0.05, 0.16, 1.92], x + side * 0.032, 2.56, -1.16, 0.02);
      for (const z of [-2.06, -1.16, -0.26])
        panel('binding', dark, [0.07, 1.17, 0.065], x + side * 0.048, 2.75, z, 0.02);
      panel('cornerGuard', honey, [0.115, 1.02, 0.09], 1.29 * side, 2.72, -2.26);
      panel('latch', dark, [0.085, 0.88, 0.045], 0.91 * side, 2.71, -2.34, 0.02);
      panel('latchHandle', honey, [0.22, 0.07, 0.03], 0.85 * side, 2.57, -2.38, 0.018);
    }
    panel('postalSeal', 0xb34f35, [1.07, 0.68, 0.018], 0, 2.72, -2.34, 0.042);
    panel('mail', C.cream, [0.69, 0.4, 0.01], 0, 2.72, -2.37, 0.021);
    for (const side of [-1, 1])
      panel(
        'envelopeFlap',
        0xb34f35,
        [0.39, 0.043, 0.01],
        side * 0.158,
        2.79,
        -2.39,
        0.01,
      ).rotation.z = side * 0.57;
  } else {
    // Open pickup bed, individual timber planks and a striped tailgate.
    for (let i = -3; i <= 3; i++)
      panel(
        'bedPlank',
        i % 2 ? 0xb37a4c : 0xc8915e,
        [0.354, 0.06, 2.08],
        i * 0.36,
        2.156,
        -1.09,
        0.012,
      );
    panel('tailgate', paint, [2.63, 0.42, 0.13], 0, 2.27, -2.19, 0.05);
    panel('tailCap', honey, [2.75, 0.07, 0.15], 0, 2.51, -2.19, 0.025);
    panel('tailHandle', dark, [0.52, 0.1, 0.04], 0, 2.34, -2.29);
    for (const side of [-1, 1]) {
      panel('bedSide', paint, [0.16, 0.42, 2.17], 1.27 * side, 2.28, -1.1, 0.06);
      panel('bedStripe', C.cream, [0.04, 0.12, 2.02], side * 1.39, 2.29, -1.1, 0.018);
      for (let i = 0; i < 3; i++)
        panel(
          'tailStripe',
          C.cream,
          [0.12, 0.26, 0.03],
          side * (0.57 + i * 0.23),
          2.28,
          -2.29,
          0.015,
        ).rotation.z = side * 0.43;
    }
  }
  for (const side of [-1, 1])
    panel(
      'cargoRail',
      truck ? C.wood : honey,
      [0.14, 0.11, 2.14],
      side * 1.27,
      truck ? 3.41 : 2.52,
      -1.14,
      0.035,
    );
  carVisual.add(group);
  return group;
}

function applyFleet() {
  normaliseFleet(save);
  const data = carVisual.userData,
    id = save.vehicle;
  if (data.vehicle === id) return;
  if (!data.fleet) {
    data.fleet = new Map();
    const trim = carVisual.getObjectByName('coachwork');
    const original = new Set(['rearGlass', 'rackRail', 'rackSlat', 'creamRoof', 'rearPane']);
    data.vanParts = [
      ...data.vanCab,
      ...[...carVisual.children, ...trim.children].filter((part) => original.has(part.name)),
    ];
  }
  const van = id === 'van',
    truck = id === 'truck';
  for (const part of data.vanParts) part.visible = van;
  if (!van && !data.fleet.has(id)) data.fleet.set(id, makeFleetBody(id));
  for (const [model, body] of data.fleet) body.visible = model === id;
  // The existing parcels are arranged three across, two rows deep, with a second layer.
  // Move their parent to preserve the pickup animation and avoid touching active orders.
  const scale = van ? 1 : 0.92;
  const floor = van ? 3.172 : truck ? 3.38 : 2.196;
  parcelGroup.scale.set(van ? 0.95 : scale, scale, scale);
  parcelGroup.position.set(0, floor - 2.948 * scale, van ? 0 : -0.54);
  rackFlowers.scale.set(1, 1, van ? 1 : 0.71);
  rackFlowers.position.set(van ? 0 : -0.11, van ? 0 : truck ? 0.17 : -0.72, van ? 0 : -1.04);
  data.vehicle = id;
}

function selectVehicle(id) {
  const model = fleetModels.find((entry) => entry.id === id);
  if (
    !model ||
    id === save.vehicle ||
    !running ||
    gameOver ||
    $('#garage').classList.contains('hidden') ||
    Math.abs(speed) > 0.12 ||
    planarDistance(car.position, spot('post').zone) >= 2.75
  )
    return false;
  const purchased = !save.ownedVehicles.includes(id);
  if (purchased && save.coins < model.price) return false;
  if (purchased) {
    save.coins -= model.price;
    save.ownedVehicles.push(id);
  }
  save.vehicle = id;
  applyCosmetics();
  persist();
  tone(purchased ? 'coin' : 'accept');
  updateHUD();
  renderFleet();
  $('#fleetStatus').focus({ preventScroll: true });
  return true;
}

function fleetIllustration(id) {
  const paint = save.paint === 'peach' ? '#eeab7b' : '#79bba4';
  const cab =
    id === 'van'
      ? '<rect x="13" y="10" width="71" height="25" rx="8" fill="#fff7db"/><path d="M19 16h19v12H19zm25 0h14v12H44zm20 0h12l4 12H64Z" fill="#507680"/><path d="M24 6h48" stroke="#a57047" stroke-width="4"/>'
      : '<path d="M56 32V12h22l8 20" fill="#fff7db"/><path d="M61 17h14l5 11H61Z" fill="#507680"/><path d="M55 12h25" stroke-width="4" stroke="' +
        (id === 'truck' ? '#315960' : '#e5a44c') +
        '"/>';
  const bed =
    id === 'truck'
      ? '<rect x="9" y="5" width="45" height="31" rx="3" fill="#315960"/><path fill="#fff7db" d="M13 9h37v19H13Z"/><path stroke="#e5a44c" stroke-width="4" d="M13 23H50"/><path d="M32 8v22" stroke="#315960" stroke-width="4"/>'
      : id === 'mini'
        ? '<path d="M21 15h18v16H21Z" fill="#c38c59"/><path d="M30 15v10" stroke="#fff0cc" stroke-width="4"/><rect x="10" y="24" width="44" height="11" fill="' +
          paint +
          '"/><path d="M9 24h46" stroke="#e5a44c" stroke-width="3"/>'
        : '';
  return (
    '<svg aria-hidden="true" viewBox="0 0 100 56" width="80" height="45">' +
    '<ellipse cx="50" cy="49" rx="46" ry="4" fill="#214e4926"/>' +
    cab +
    bed +
    '<rect x="9" y="30" width="82" height="15" rx="5" fill="' +
    paint +
    '"/>' +
    '<path stroke="#fff4d3" stroke-width="5" d="M85 35h6"/><path stroke="#ac492f" stroke-width="4" d="M9 35h4"/>' +
    '<g fill="#fffbef" stroke="#304947" stroke-width="5"><circle cx="25" cy="44" r="6"/><circle cx="74" cy="44" r="6"/></g></svg>'
  );
}

function renderFleet() {
  normaliseFleet(save);
  let picker = $('#fleetPicker');
  if (!picker) {
    picker = document.createElement('section');
    picker.id = 'fleetPicker';
    picker.setAttribute('aria-label', '차량 선택');
    $('#garageItems').before(picker);
  }
  const current = fleetModels.find((model) => model.id === save.vehicle);
  picker.innerHTML =
    '<style>' +
    '#fleetPicker {margin:0 0 16px}' +
    '#fleetPicker .fleetRow {display:flex;align-items:center;gap:10px;padding:8px 2px;border-bottom:1px dashed #d6cfb7}' +
    '#fleetPicker .fleetRow div {flex:1;min-width:0}' +
    '#fleetPicker small {display:block;line-height:1.55;font-size:12px}' +
    '#fleetPicker button {padding:9px;font-size:13px;min-width:78px;min-height:42px}' +
    '#fleetPicker button:disabled {background:#ede7d8;color:#685e4e;box-shadow:none}' +
    '#fleetPicker [aria-pressed=true]:disabled {color:#17544c;background:#c9eadc}' +
    '#fleetStatus {display:block;background:#e5f1e6;padding:9px 12px;border-radius:10px;font-size:14px}' +
    '@media(max-width:460px){#fleetPicker svg {width:53px}#fleetPicker .fleetRow {gap:6px}}' +
    '</style><b id="fleetStatus" tabindex="-1" role="status">' +
    current.name +
    ' 운행 중 · 보유 ' +
    save.coins +
    ' 동전</b>' +
    fleetModels
      .map(({ id, name, price, note }) => {
        const active = id === save.vehicle,
          owned = save.ownedVehicles.includes(id);
        const short = !owned && save.coins < price;
        const label = active ? '운행 중' : owned ? '교체' : price + ' 동전';
        return (
          '<div class="fleetRow">' +
          fleetIllustration(id) +
          '<div><b>' +
          name +
          '</b><small>' +
          note +
          '</small>' +
          (short
            ? '<small class="warningNote">' + (price - save.coins) + ' 동전 부족</small>'
            : '') +
          '</div><button data-vehicle="' +
          id +
          '" aria-label="' +
          name +
          ' ' +
          label +
          (owned ? '' : '에 구매 후 교체') +
          '" aria-pressed="' +
          active +
          '"' +
          (short || active ? ' disabled' : '') +
          '>' +
          label +
          '</button></div>'
        );
      })
      .join('') +
    '<small>구매하면 바로 교체해요. 화물과 연료, 구매한 장비는 모든 차량이 공유해요.</small>';
  for (const button of picker.querySelectorAll('[data-vehicle]'))
    button.onclick = () => selectVehicle(button.dataset.vehicle);
}
