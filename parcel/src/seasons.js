const seasons = [
  ['봄', '꽃마중', 'flower', 'park', '벚꽃 화관', 1, 0xffbdd6],
  ['여름', '바다 축제', 'cafe', 'coast', '보냉 상자에 담은 아이스크림', 6, 0xffea9d],
  ['가을', '수확제', 'farm', 'bakery', '햇사과 한 상자', 0, 0xe38933],
  ['겨울', '성탄 장터', 'post', 'camp', '크리스마스 선물', 4, 0xf1faff],
];
function seasonIndex(day = save.day) {
  return Math.floor((day - 1) / 3) % 4;
}
function winter() {
  return seasonIndex() === 3;
}
let landscape = -1,
  baseLawn;
function changeSeason() {
  const k = seasonIndex();
  if (k === landscape) return;
  landscape = k;
  const colors = scene.userData.terrain.geometry.attributes.color;
  baseLawn ??= colors.array.slice();
  const tint = new THREE.Color([0xb9dc85, 0x69b370, 0xdbaa53, 0xe3eff6][k]);
  for (let i = 0; i < colors.count; i++) {
    const offset = i * 3;
    const c = new THREE.Color().fromArray(baseLawn, offset).lerp(tint, [0.15, 0.34, 0.6, 0.91][k]);
    colors.setXYZ(i, c.r, c.g, c.b);
  }
  colors.needsUpdate = true;
  for (const tree of trees) {
    const leaves = tree.getObjectByName('staticTrim').geometry.attributes.color;
    tree.userData.orig ??= leaves.array.slice();
    for (let i = 0; i < leaves.count; i++) {
      const c = new THREE.Color().fromArray(tree.userData.orig, i * 3);
      if (c.g > c.r || c.b > 0.25)
        c.lerp(
          new THREE.Color([0xffbbcc, 0x5b9855, tree.id % 2 ? 0xe49c47 : 0xc9623a, 0xe4edf7][k]),
          [0.16, 0.35, 0.83, 0.87][k],
        );
      leaves.setXYZ(i, c.r, c.g, c.b);
    }
    leaves.needsUpdate = true;
  }
  for (const s of spots.filter(
    (s) => s.id.startsWith('home') || ['post', 'bakery', 'flower', 'book'].includes(s.id),
  )) {
    const roof = s.group.children[1];
    roof.userData.original ??= roof.material.color.clone();
    roof.material.color
      .copy(roof.userData.original)
      .lerp(new THREE.Color(0xf1f7ff), winter() ? 0.88 : 0);
  }
  for (const road of scene.children.filter((o) => o.userData.paved)) {
    road.material.color.set(
      winter() ? 0x96acb9 : road.userData.curve.userData.kind === 'dirt' ? 0xc89966 : C.road,
    );
  }
  petalPoints.material.color.set(seasons[k][6]);
  petalPoints.material.size = winter() ? 0.2 : 0.135;
  rainPoints.material.color.set(winter() ? 0xffffff : 0xcbe5eb);
  rainPoints.material.size = winter() ? 0.23 : 0.065;
  flowerInstances.visible = !winter();
  scene.getObjectByName('flowerStems').visible = !winter();
}
function seasonalOffer() {
  const [season, event, from, to, item, person] = seasons[seasonIndex()];
  if (
    orders.some((o) => o.from === from && o.to === to) ||
    orders.filter((o) => !o.main && o.state === 'new').length >= 5 ||
    save.fairDay === save.day
  )
    return;
  orders.push(
    configureContract({
      id: nextOrderId++,
      main: false,
      from,
      to,
      item,
      person,
      tip: 51,
      age: 0,
      state: 'new',
    }),
  );
}
function fairInfo(o) {
  return seasons.find((row) => o.item === row[4]);
}
function seasonalGrip(profile, season, equipment) {
  if (season === 3) {
    const grip = equipment.tires ? 0.91 : 0.7;
    profile.grip *= grip;
    profile.braking *= grip;
    profile.limit *= 0.9;
  }
  return profile;
}
