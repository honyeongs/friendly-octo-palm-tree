function cargoSlots() {
  return orders.reduce((count, o) => count + (o.state === 'cargo' ? o.slots || 1 : 0), 0);
}
let lastBump = -10;
function onParcelImpact(force) {
  if (force < 2.1 || simTime - lastBump < 0.6) return;
  lastBump = simTime;
  tone('bump');
  for (const o of orders) if (o.state === 'cargo' && o.kind === 'fragile') o.damaged = true;
  for (let i = 0; i < 5; i++)
    spawnParticle(car.position.x, car.position.y + 0.65, car.position.z, C.yellow, 0.36);
}
function spawnOrders() {
  for (const i of pendingStory(save).reverse()) {
    if (orders.some((o) => o.main && o.mainIndex === i)) continue;
    const p = storyOrders[i];
    orders.unshift({
      id: nextOrderId++,
      main: true,
      mainIndex: i,
      ...p,
      tip: 38,
      state: 'new',
      age: 0,
    });
  }
  changeSeason();
  seasonalOffer();
  studioOffer();
  requestAid();
  refreshNightShift();
  // Always keep a separate offer board. Held parcels should not consume offer slots.
  const candidates = dailyTemplates(save.day, save.chapter);
  while (orders.filter((o) => !o.main && o.kind !== 'night' && o.state === 'new').length < 5) {
    const pool = candidates.filter((p) => !orders.some((o) => o.from === p[0] && o.to === p[1]));
    if (!pool.length) break;
    const far = pool.filter(
        (p) =>
          (spot(p[0]).x > 46 && spot(p[0]).z < -30) || (spot(p[1]).x > 46 && spot(p[1]).z < -30),
      ),
      wantFar =
        save.chapter >= 2 &&
        !orders.some((o) => !o.main && (spot(o.to).z < -40 || spot(o.from).z < -40)),
      p =
        tourOffer(pool) ||
        (wantFar && far.length ? far : pool)[
          save.regularIndex++ % (wantFar && far.length ? far.length : pool.length)
        ];
    const distance = Math.hypot(
      spot(p[0]).zone.x - spot(p[1]).zone.x,
      spot(p[0]).zone.z - spot(p[1]).zone.z,
    );
    orders.push({
      id: nextOrderId++,
      main: false,
      from: p[0],
      to: p[1],
      item: goods[p[2]],
      person: p[3],
      tip: 22 + p[2] + Math.floor(distance / 12),
      state: 'new',
      age: 0,
      day: save.day,
    });
  }
  orders.forEach(configureContract);
  renderOrders();
  updateMarker();
  persist();
}
function dailyTemplates(day, chapter) {
  const eligible = regularTemplates.filter(
    (p) => spot(p[0]).unlock <= chapter && spot(p[1]).unlock <= chapter,
  );
  return eligible
    .map((p, i) => ({ p, rank: Math.sin((i + 1) * 127.1 + day * 311.7) * 43758.5453 }))
    .sort((a, b) => a.rank - Math.floor(a.rank) - (b.rank - Math.floor(b.rank)))
    .map((x) => x.p);
}
function nextDay() {
  save.day++;
  orders = orders.filter((o) => o.main || o.state !== 'new');
  if (!['fuel', 'garage'].includes(selectedId) && !orders.some((o) => o.id === selectedId))
    selectedId = null;
  spawnOrders();
  notify(save.day + '일째 · 새로운 이웃의 주문이 도착했어요');
}
function renderOrders() {
  const queueOpen = $('#orders .orderQueue')?.open || false;
  const card = (o) =>
    '<div class="order ' +
    (o.state === 'accepted' ? 'active' : o.state === 'cargo' ? 'cargo' : '') +
    '"><div class="route">' +
    (o.main
      ? '⭐ 주요 ' + (o.mainIndex + 1) + '/15'
      : rescue(o)
        ? '긴급 지원'
        : fairInfo(o)?.[1] || '✉ 일반') +
    ' · ' +
    people[o.person || 0][0] +
    '<span class="tip">+' +
    o.tip +
    '🪙</span></div><div class="item">' +
    spot(o.from).name +
    ' → ' +
    (o.kind === 'secret' && o.state !== 'cargo'
      ? '봉인된 주소'
      : (o.kind === 'tour' && !o.visited ? '빵집 → ' : '') + spot(o.to).name) +
    '</div><b>' +
    escapeHTML(o.item) +
    '</b><div class="item" id="condition-' +
    o.id +
    '"></div><div class="item">' +
    (o.state === 'new'
      ? escapeHTML(o.note || (o.slots || 1) + '칸 · ' + spot(o.from).name + '에서 수령')
      : o.state === 'accepted'
        ? collectionLabel(o.from)
        : '배달 구역에 정차하세요') +
    '</div>' +
    (shopHours[o.from] && o.state !== 'cargo'
      ? '<div class="shopSchedule" data-shop="' + o.from + '"></div>'
      : '') +
    '<button data-id="' +
    o.id +
    '">' +
    (o.state === 'new' ? '수락하기' : selectedId === o.id ? '안내 중' : '길 안내') +
    '</button></div>';
  const current = orders
    .filter((o) => o.main || o.state !== 'new')
    .sort((a, b) => (b.id === selectedId) - (a.id === selectedId));
  const available = orders.filter((o) => !o.main && o.state === 'new');
  $('#orders').innerHTML =
    '<div class="focusLabel">' +
    seasons[seasonIndex()][0] +
    ' · ' +
    save.day +
    '일째 · 일반 배달 ' +
    save.regularDone +
    '건 완료</div>' +
    current.map(card).join('') +
    (current.length
      ? ''
      : '<p class="emptyQueue">잠깐 쉬어도 괜찮아요.<br>새 주문을 펼쳐 다음 배달을 골라보세요.</p>') +
    (available.length
      ? '<details class="orderQueue" ' +
        (queueOpen ? 'open' : '') +
        '><summary>새 주문 ' +
        available.length +
        '개 보기</summary>' +
        available.map(card).join('') +
        '</details>'
      : '');

  $$('.order button').forEach(
    (b) =>
      (b.onclick = () => {
        const o = orders.find((o) => o.id === +b.dataset.id);
        if (o.state === 'new') accept(o.id);
        else {
          selectedId = o.id;
          renderOrders();
          updateMarker();
          if (innerWidth <= 760 && !$('.phone').classList.contains('compact'))
            $('#phoneToggle').click();
          updateNavigation();
          persist();
        }
      }),
  );
  refreshContracts();
  updateVillage(true);
  updateHUD();
}
function accept(id) {
  if (!running || paused || mapOpen) return;
  const o = orders.find((x) => x.id === id);
  if (!o || o.state !== 'new') return;
  if (!o.main && orders.filter((x) => !x.main && x.state !== 'new').length >= save.capacity + 1) {
    notify('진행 중인 동네 배달을 먼저 마쳐 주세요.');
    return;
  }
  o.state = 'accepted';
  o.age = 0;
  selectedId = id;
  if (innerWidth <= 760 && !$('.phone').classList.contains('compact')) $('#phoneToggle').click();
  tone('accept');
  spawnOrders();
  if (!releaseTestDriving) updateNavigation();
  notify(spot(o.from).name + ' 앞 원 안에서 정차하세요');
}
function activeTarget() {
  const o =
    orders.find((o) => o.id === selectedId && o.state !== 'new') ||
    orders.find((o) => o.state === 'cargo') ||
    orders.find((o) => o.state === 'accepted');
  return o && spot(o.state === 'cargo' ? deliveryStop(o) : o.from);
}
function updateMarker() {
  zoneMarkers.forEach((g, id) => {
    const a = orders.some((o) => o.state === 'accepted' && o.from === id),
      b = orders.some((o) => o.state === 'cargo' && deliveryStop(o) === id),
      fuel = id === 'fuel' && save.chapter >= 2;
    g.visible = a || b || id === 'post' || fuel;
    g.children[1].visible = a || b || fuel || selectedId === 'garage';
    g.children[2].visible = a || b || selectedId === 'garage' || selectedId === 'fuel';
    g.children[0].material.color.set(b ? 0x176951 : a ? 0x205b91 : fuel ? 0x99732e : 0x708273);
    g.children[2].material.color.set(b ? C.mint : C.yellow);
    const text = b ? '배달 · 정차' : a ? '수령 · 정차' : fuel ? '⛽ 주유 · 정차' : '차고 · 정차';
    if (g.userData.label !== text) {
      const replacement = labelSprite(text, 2.4);
      g.children[1].material.map.dispose();
      g.children[1].material.dispose();
      g.children[1].material = replacement.material;
      g.userData.label = text;
    }
  });
}
function spot(id) {
  return spots.find((s) => s.id === id);
}
function interact() {
  if (walk && !paused && !mapOpen) return handOver();
  if (!running || paused || mapOpen || Math.abs(speed) > 0.12) return;
  if (nearSpot?.id === 'fuel') openFuelStation();
  else if (nearSpot?.id === 'post' && !serviceOrder()) openGarage();
  else if (nearSpot && !serviceOrder())
    bubble(nearSpot.name + ' · ' + lines[spots.indexOf(nearSpot) % 7]);
}
function addParcel() {
  syncParcels();
}
function complete(o) {
  if (!orders.includes(o) || o.state !== 'cargo') return;
  const bonus = Math.max(0, 12 - Math.floor(o.age / 40) * 3);
  const parking = planarDistance(car.position, spot(o.to).zone) <= 1.0 ? 3 : 0;
  const extra = extraPay(o) + (o.inPerson ? 8 : 0);
  const progress = recordDelivery(o, parking, extra);
  settle(o.tip + bonus + parking + extra + progress.tip, '배달');
  orders.splice(orders.indexOf(o), 1);
  if (o.from === 'home6') save.printDay = save.day;
  if (rescue(o)) save.rescueDay = save.day;
  if (fairInfo(o)) save.fairDay = save.day;
  if (!o.main) save.regularDone++;
  save.deliveryLog.unshift({ day: save.day, item: o.item, to: spot(o.to).name, main: !!o.main });
  save.deliveryLog = save.deliveryLog.slice(0, 50);
  if (o.main) {
    if (!pendingStory(save).includes(o.mainIndex)) throw Error('주요 주문 순서 불일치');
    save.completed.push(o.mainIndex);
    save.mainDone++;
    syncFestival();
    const chapter = Math.min(5, 1 + Math.floor(save.mainDone / 3));
    if (chapter !== save.chapter) {
      save.chapter = chapter;
      if (chapter === 5) gameTime = 0.81;
      unlockWorld();
      showLetter(chapter - 1);
    }
    if (save.mainDone === 15) {
      $('#letterFrom').textContent = '마지막 편지 · 우리 마을의 배달부';
      $('#letterText').textContent =
        '열다섯 번의 배달이 마을을 다시 이어 주었어요. Little Parcel Co.의 문은 앞으로도 열려 있어요. 다음은 섬 일주예요. 외곽 여섯 곳에 한 번씩 배달할 때마다 120동전을 드려요. 메뉴의 배달 수첩에서 진행을 확인하세요.';
      setModal('letter');
    }
  }
  residents
    .filter((r) => r.userData.site === o.to || r.userData.name === people[o.person || 0][0])
    .forEach((r) => (r.userData.waveUntil = simTime + 3));
  syncParcels();
  confetti();
  tone(o.main && save.mainDone % 3 === 0 ? 'unlock' : 'coin');
  bubble(people[o.person || 0][0] + ': ' + (o.main ? storyThanks(o) : lines[o.person || 0]));
  if (selectedId === o.id) selectedId = null;
  spawnOrders();
  notify(
    '배달 완료! +' +
      (o.tip + bonus + parking + extra + progress.tip) +
      '🪙' +
      showMilestones(progress) +
      (progress.tip ? ' · 이웃과 섬 보너스 +' + progress.tip : '') +
      (extra ? ' · 특별 보너스 +' + extra : '') +
      (parking ? ' · 정밀 주차 +3' : '') +
      (bonus ? ' · 신속 배달 +' + bonus : ''),
  );
  persist();
}
function unlockWorld() {
  syncTown();
  syncFinds();
  scene.userData.bridge.visible = save.chapter >= 2;
  gateGroups[0].visible = save.chapter < 2;
  gateGroups[1].visible = save.chapter < 3;
  const h = spot('harbor');
  if (h.group) {
    h.group.visible = true;
    const shutter = h.group.getObjectByName('marketShutter');
    if (shutter) shutter.visible = save.chapter < 3;
  }
  navCache.clear();
  routeTarget = '';
  syncFestival();
}
function serviceOrder() {
  if (!nearSpot) return null;
  return (
    orders.find((o) => o.state === 'cargo' && deliveryStop(o) === nearSpot.id) ||
    orders.find((o) => o.state === 'accepted' && o.from === nearSpot.id && fitsParcel(o)) ||
    orders.find((o) => o.state === 'accepted' && o.from === nearSpot.id) ||
    null
  );
}
function updateService(dt) {
  if (gameOver) return;
  const o = serviceOrder();
  const showWalk = canCarry(o);
  if ($('#walkButton').hidden === showWalk) $('#walkButton').hidden = !showWalk;
  if (showWalk && $('#walkButton').textContent !== 'F · 직접 전달')
    $('#walkButton').textContent = 'F · 직접 전달';
  if (canCarry(o) && save.doorMode) {
    $('#prompt').classList.remove('hidden');
    $('#prompt').textContent = 'F · 내려서 직접 전달 (+8)';
    stopTimer = 0;
    return;
  }
  if (!o) {
    stopTimer = 0;
    serviceId = null;
    $('#prompt').classList.toggle('hidden', !['post', 'fuel'].includes(nearSpot?.id));
    if (nearSpot?.id === 'post') $('#prompt').textContent = 'E · 우체국 차고';
    if (nearSpot?.id === 'fuel')
      $('#prompt').textContent =
        Math.abs(speed) > 0.12
          ? '⛽ 원 안에 정차한 뒤 E · 주유'
          : 'E · 주유하기 · 1 L = ' + priceToday() + ' 동전';
    return;
  }
  $('#prompt').classList.remove('hidden');
  if (o.state === 'accepted' && !fitsParcel(o)) {
    stopTimer = 0;
    $('#prompt').textContent = '🚐 빈칸이 부족해요 · 다른 물품을 먼저 배달해 주세요';
    return;
  }
  if (serviceId !== o.id) {
    stopTimer = 0;
    serviceId = o.id;
  }
  if (Math.abs(speed) > 0.12) {
    stopTimer = 0;
    $('#prompt').textContent = '브레이크를 밟고 원 안에 완전히 정차하세요';
    return;
  }
  stopTimer += dt;
  $('#prompt').textContent =
    (o.state === 'cargo' && deliveryStop(o) === o.to ? '배달하는 중' : '물품을 싣는 중') +
    ' · ' +
    Math.min(100, Math.floor((stopTimer / STOP_SECONDS) * 100)) +
    '%';
  if (stopTimer >= STOP_SECONDS) {
    stopTimer = 0;
    serviceId = null;
    if (o.state === 'cargo' && o.kind === 'tour' && !o.visited) {
      o.visited = true;
      tone('pickup');
      renderOrders();
      updateMarker();
      persist();
      notify('피크닉 빵도 실었어요 · ' + spot(o.to).name + '으로 가요');
    } else if (o.state === 'cargo') complete(o);
    else {
      o.state = 'cargo';
      o.age = 0;
      syncParcels();
      tone('pickup');
      if (selectedId !== 'fuel') selectedId = o.id;
      renderOrders();
      updateMarker();
      persist();
      notify(
        (shopOpen(o.from) ? '' : '무인함 · ') +
          o.item +
          ' 수령 완료 · ' +
          spot(deliveryStop(o)).name +
          '으로 가요',
      );
    }
  }
}
function storyThanks(o) {
  if (o.kind === 'festival')
    return save.mainDone === 12 ? '모두 모였어! 이제 우리의 축제야.' : '연못이 점점 근사해지는걸!';
  return (
    {
      bridge: '마지막 석재까지 도착했어. 다리를 열자!',
      market: '간판과 열쇠가 왔구나. 시장을 다시 열겠네!',
      lighthouse: '렌즈가 꼭 맞아! 오늘 밤부터 등대가 빛날 거야.',
      festival: '등불 준비 끝! 이제 우리 모두의 축제야.',
      ending: '우리의 마음을 이어 주어서 고마워.',
    }[o.event] ||
    o.note ||
    lines[o.person || 0]
  );
}
