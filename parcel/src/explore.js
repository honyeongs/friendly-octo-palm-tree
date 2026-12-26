const coves = [
  ['달팽이 바위', '숲속 공방에서 야영장으로 가는 서쪽 굽이', -50, -56, 1, 0x399b87],
  ['진주 언덕', '해변 안내소와 큰 공원 사이의 바닷길', 67, 47, 1, 0xe67f65],
  ['별똥별 고개', '천문대 동쪽의 가장 높은 굽이', 79, -102, 2, 0x7067be],
];
const finds = [];
function makeFinds() {
  for (const [name, hint, x, z, ch, color] of coves) {
    const g = placeOnGround(new THREE.Group(), x, z, 1.55);
    const coin = mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.15, 24), mat(0xffca61));
    coin.rotation.x = Math.PI / 2;
    g.add(coin);
    for (const side of [-1, 1]) {
      const disc = mesh(new THREE.CircleGeometry(0.6, 24), mat(color));
      disc.position.z = side * 0.085;
      disc.rotation.y = side < 0 ? Math.PI : 0;
      g.add(disc);
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI) / 5;
        const petal = ellipsoid(
          g,
          [0.12, 0.24, 0.045],
          [0.22 * Math.sin(a), 0.22 * Math.cos(a), side * 0.105],
          C.cream,
        );
        petal.rotation.z = -a;
      }
    }
    scene.add(g);
    finds.push(g);
  }
}
function syncFinds() {
  finds.forEach(
    (g, i) => (g.visible = save.chapter >= coves[i][4] && !save.souvenirs?.includes(i)),
  );
}
function findSouvenir() {
  for (const [i, g] of finds.entries()) {
    if (!g.visible) continue;
    g.rotation.y = simTime * 1.4;
    if (planarDistance(car.position, g.position) > 3.4) continue;
    if (Math.abs(speed) > 0.12) {
      if (!nearSpot) {
        $('#prompt').textContent = '숨은 명소 · 멈춰서 꽃 배지 수집';
        $('#prompt').classList.remove('hidden');
      }
      continue;
    }
    save.souvenirs = [...(save.souvenirs || []), i];
    g.visible = false;
    const coins = save.souvenirs.length === coves.length ? 75 : 15;
    settle(coins, '특별');
    tone('coin');
    confetti();
    updateHUD();
    persist();
    notify(coves[i][0] + ' · 꽃 배지 ' + save.souvenirs.length + '/3 · +' + coins + ' 동전');
  }
}
function album() {
  return (
    '<details><summary>숨은 명소 · 꽃 배지 ' +
    (save.souvenirs?.length || 0) +
    '/3</summary><p>도로의 꽃 배지 옆에 정차하세요. 하나에 +15, 모두 모으면 추가로 +60 동전!</p>' +
    coves
      .map(
        ([name, hint, x, z, ch], i) =>
          '<p>' +
          (save.souvenirs?.includes(i)
            ? '✿ ' + name
            : ch > save.chapter
              ? '다리 수리 후 공개'
              : '◇ ' + hint) +
          '</p>',
      )
      .join('') +
    '</details>'
  );
}
const calls = [
  ['post', 'home7', '산마을 응급 약품', 4],
  ['farm', 'camp', '야영장 긴급 식량', 0],
  ['post', 'observatory', '폭설로 고립된 천문대의 난방 연료', 5],
];
function rescue(o) {
  return !o.main && calls.some(([a, b, c]) => o.item === c && o.from === a && o.to === b);
}
function requestAid() {
  if (save.chapter < 2 || save.rescueDay === save.day || orders.some(rescue)) return;
  const [from, to, item, person] = calls[winter() ? 2 : save.day % 2];
  orders.push(
    configureContract({
      id: nextOrderId++,
      main: false,
      from,
      to,
      item,
      person,
      age: 0,
      state: 'new',
      tip: 55,
    }),
  );
}
