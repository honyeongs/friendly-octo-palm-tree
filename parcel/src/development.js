const improvements = [
  ['studio', 135, '바닷바람집 빈 점포 수리 · 엽서 공방과 새 이웃', 2],
  ['paved', 180, '흙길 포장 · 연료 절약과 속도 개선', 2],
  ['loft', 45, '우체국 다락방 · 꽃창과 독서등', 1],
];
let artist, shutters, studioTrim, loftTrim;
function makeTownProjects() {
  addResident('나리', 11.6, -26.8, 0xca715c);
  artist = residents.at(-1);
  artist.userData.site = 'home6';
  const closed = officeDetails('vacant');
  for (const x of [-2, 2])
    for (let j = 0; j < 6; j++)
      closed.boxes.push([x, 2.51 + j * 0.26, 3.51, 1.7, 0.24, 0.12, 0x826954]);
  shutters = closed.finish();
  const studio = officeDetails('studio');
  for (let i = -5; i <= 5; i++)
    studio.boxes.push([i * 0.5, 4.13, 3.74, 0.5, 0.25, 1.08, i % 2 ? 0x297d81 : C.cream]);
  for (const side of [-1, 1]) {
    studio.boxes.push([side * 2, 2.36, 3.56, 1.9, 0.14, 0.48, C.wood]);
    for (let j = -1; j <= 1; j++)
      studio.boxes.push(
        [side * 2 + j * 0.49, 2.72, 3.63, 0.45, 0.58, 0.07, [0xfcc56b, 0xf59683, 0x7bc3aa][j + 1]],
        [side * 2 + j * 0.49, 2.55, 3.68, 0.34, 0.1, 0.04, C.cream],
      );
  }
  studioTrim = studio.finish();
  const sign = labelSprite('나리의 엽서 공방', 4.6);
  sign.position.set(0, 6.55, 3.94);
  studioTrim.add(sign);
  const room = officeDetails('loft');
  for (const side of [-1, 1]) {
    room.boxes.push(
      [side * 3.54, 3.1, 0, 0.34, 2.1, 2.9, C.wood],
      [side * 3.74, 3.1, 0, 0.13, 1.8, 2.55, 0xffdf96],
      [side * 3.83, 3.1, 0, 0.08, 1.8, 0.12, C.wood],
      [side * 3.87, 2.1, 0, 0.74, 0.32, 3, 0x428173],
    );
    for (let j = -2; j <= 2; j++)
      room.buds.push([side * 4, 2.42, j * 0.5, 0.23, 0.22, 0.23, j % 2 ? C.rose : C.cream]);
  }
  loftTrim = room.finish();
}
function syncTown() {
  artist.visible = !!save.studio;
  for (const [id, part, show] of [
    ['home6', shutters, !save.studio],
    ['home6', studioTrim, save.studio],
    ['post', loftTrim, save.loft],
  ]) {
    const house = spot(id).group;
    if (show && !part.parent) house.add(part);
    if (!show) part.removeFromParent();
    delete house.userData.cameraBounds;
  }
  refreshRoadPaint();
}
function refreshRoadPaint() {
  for (const road of scene.children.filter((o) => o.userData.paved)) {
    const dirt = road.userData.curve.userData.kind === 'dirt' && !save.paved;
    road.material.color.set(winter() ? (dirt ? 0xb6b4ab : 0x96acb9) : dirt ? 0xc89966 : C.road);
  }
}
function studioOffer() {
  if (
    !save.studio ||
    save.chapter < 2 ||
    save.printDay === save.day ||
    orders.some((o) => o.from === 'home6')
  )
    return;
  orders.push(
    configureContract({
      id: nextOrderId++,
      main: false,
      from: 'home6',
      to: 'book',
      item: '나리의 바다 엽서 세트',
      tip: 46,
      state: 'new',
      person: 2,
      age: 0,
    }),
  );
}
function inOffice() {
  return (
    running &&
    !gameOver &&
    !walk &&
    !$('#garage').classList.contains('hidden') &&
    Math.abs(speed) < 0.12 &&
    planarDistance(car.position, spot('post').zone) <= 2.75
  );
}
function invest(key) {
  const row = improvements.find((r) => r[0] === key);
  if (!row || !inOffice() || save[key] || save.chapter < row[3] || !settle(-row[1], '마을'))
    return false;
  save[key] = true;
  syncTown();
  spawnOrders();
  openGarage();
  updateHUD();
  tone('coin');
  return true;
}
function renderLoft() {
  const panel = $('#loft') || document.createElement('details');
  panel.id = 'loft';
  if (!panel.parentNode) $('#garageScroll').prepend(panel);
  const latest = save.deliveryLog[0];
  panel.innerHTML =
    '<summary>내 다락방 · 마을 공사 · 다음 날로</summary><p>' +
    (latest
      ? '✉ ' +
        escapeHTML(latest.to) +
        '에서 온 편지<br>“' +
        escapeHTML(latest.item) +
        ' 잘 받았어요. 다음에 또 들러 주세요!”'
      : '첫 배달을 마치면 이웃의 편지가 도착해요.') +
    '</p>' +
    improvements
      .map(
        ([key, cost, label, ch]) =>
          '<button data-town="' +
          key +
          '" ' +
          (save[key] || save.chapter < ch || save.coins < cost ? 'disabled' : '') +
          '>' +
          label +
          ' · ' +
          (save[key] ? '완료' : save.chapter < ch ? '다리 수리 후' : cost + ' 동전') +
          '</button>',
      )
      .join('') +
    '<p>잠을 자면 내일 아침이 돼요. 맡은 주문은 유지됩니다.</p><button id="sleepHere">침대에서 자기 · ' +
    (save.day + 1) +
    '일째로</button>';
  panel.querySelectorAll('[data-town]').forEach((b) => (b.onclick = () => invest(b.dataset.town)));
  $('#sleepHere').onclick = () => {
    if (!inOffice()) return;
    const today = (save.ledger || []).filter((row) => row.day === save.day);
    const net = today.reduce((n, row) => n + row.amount, 0);
    const count = save.deliveryLog.filter((row) => row.day === save.day).length;
    const summary =
      save.day +
      '일째 결산 · 배달 ' +
      count +
      '건 · 순수입 ' +
      (net > 0 ? '+' : '') +
      net +
      ' 동전';
    gameTime = 0.29;
    nextDay();
    openGarage();
    const result = document.createElement('p');
    result.textContent = summary;
    result.setAttribute('role', 'status');
    $('#loft summary').after(result);
    updateHUD();
  };
}
