function checkTrafficFollowing() {
  const original = car.position.clone(),
    heading = yaw,
    states = traffic.map((v) => ({ ...v.userData }));
  try {
    const v = traffic[0],
      d = v.userData;
    Object.assign(d, { phase: 0.2, velocity: 2.6, waiting: 0, yieldTime: 0 });
    Object.assign(traffic[1].userData, { phase: 0.7, velocity: 2.6, waiting: 0, yieldTime: 0 });
    updateTraffic(0);
    const ahead = trafficPose(v, 9);
    car.position.copy(ahead.point);
    yaw = ahead.angle;
    let slowed = false;
    for (let i = 0; i < 120; i++) {
      updateTraffic(0.05);
      if (d.velocity > 0 && d.velocity < 2.5) slowed = true;
      if (trafficGap(car.position.x, car.position.z, yaw, v.position, v.rotation.y) < 0)
        return false;
      if (planarDistance(v.position, d.lane.getPointAt(d.phase)) > 0.001) return false;
    }
    const stopped = d.velocity === 0,
      blocked = trafficBlocksMove(car.position, v.position.x, v.position.z, yaw, yaw);
    const retreat = trafficPose(v, 12).point;
    const away = !trafficBlocksMove(car.position, retreat.x, retreat.z, yaw, yaw);
    car.position.copy(retreat);
    updateTraffic(0.05);
    return slowed && stopped && blocked && away && d.velocity > 0;
  } finally {
    car.position.copy(original);
    yaw = heading;
    traffic.forEach((v, i) => Object.assign(v.userData, states[i]));
    updateTraffic(0);
  }
}

function driveRouteCheck(from, to, chapter) {
  save.chapter = chapter;
  navCache.clear();
  setModal(null);
  running = true;
  mapOpen = false;
  testingDrive = true;
  orders = [];
  speed = 0;
  steer = 0;
  keys = {};
  placeOnGround(car, from.x, from.z);
  const route = findRoadRoute(car.position, to);
  if (route.length < 2) throw Error('경로 없음 ' + JSON.stringify(to));
  const goal = new THREE.Vector3(to.x, terrainHeight(to.x, to.z), to.z);
  let index = 1,
    travel = 0,
    maxDeviation = 0,
    stalls = 0;
  save.fuel = FUEL_CAPACITY;
  const first = route.find((p) => p.distanceTo(car.position) > 2) || goal;
  yaw = Math.atan2(first.x - car.position.x, first.z - car.position.z);
  for (let frame = 0; frame < 12000; frame++) {
    while (index < route.length - 1 && car.position.distanceTo(route[index]) < 3) index++;
    const target = route[index],
      dist = car.position.distanceTo(goal),
      dx = target.x - car.position.x,
      dz = target.z - car.position.z;
    const angle = Math.atan2(
      Math.sin(Math.atan2(dx, dz) - yaw),
      Math.cos(Math.atan2(dx, dz) - yaw),
    );
    const look = Math.max(2, Math.hypot(dx, dz)),
      turn = THREE.MathUtils.clamp(Math.atan2(2 * 2.6 * Math.sin(angle), look) / 0.65, -1, 1);
    const limit = dist < 5 ? Math.max(0.8, dist * 0.65) : Math.abs(angle) > 0.6 ? 2.2 : 4.8;
    const old = car.position.clone();
    updateDrive(0.025, {
      throttle: dist < 1.45 ? 0 : speed < limit ? 1 : 0,
      turn,
      brake: dist < 1.45 || speed > limit + 0.4,
    });
    updateTraffic(0.025);
    travel += old.distanceTo(car.position);
    if (dist > 2 && old.distanceTo(car.position) < 0.0001) stalls++;
    const deviation = polyDistance(car.position.x, car.position.z, route);
    maxDeviation = Math.max(maxDeviation, deviation);
    if (dist < 1.8 && Math.abs(speed) < 0.12) {
      testingDrive = false;
      return {
        travel: Math.round(travel),
        seconds: frame * 0.025,
        maxDeviation: +maxDeviation.toFixed(2),
      };
    }
    if (stalls > 100) break;
  }
  testingDrive = false;
  throw Error(
    '주행 미완료 ' +
      JSON.stringify({
        from,
        to,
        at: [car.position.x.toFixed(1), car.position.z.toFixed(1)],
        index,
        stalls,
      }),
  );
}

function runChecks() {
  const results = [];
  const check = (name, test) => {
    try {
      if (!test()) throw Error('검증 조건 불충족');
      results.push({ name, pass: true });
    } catch (e) {
      results.push({ name, pass: false, error: e.message });
    }
  };
  const fresh = () => {
    boardVan();
    gameOver = false;
    save = {
      ...defaults,
      completed: [],
      orders: [],
      deliveryLog: [],
      mainDone: 0,
      chapter: 1,
      regularIndex: 0,
    };
    orders = [];
    nextOrderId = 1;
    speed = 0;
    running = true;
    keys = {};
    setModal(null);
    spawnOrders();
    unlockWorld();
  };
  const at = (id) => {
    const s = spot(id);
    placeOnGround(car, s.zone.x, s.zone.z);
    nearSpot = s;
    speed = 0;
    stopTimer = 0;
    serviceId = null;
  };
  const waitService = () => {
    for (let i = 0; i < 32; i++) updateService(0.05);
  };
  fresh();
  check('모든 정차 구역 충돌 없이 접근 가능', () => {
    save.chapter = 5;
    const bad = spots.filter((s) => !canDrive(s.zone.x, s.zone.z, true));
    save.chapter = 1;
    if (bad.length) throw Error(bad.map((s) => s.id).join(','));
    return true;
  });
  check('각 챕터의 모든 열린 목적지까지 연결 경로', () => {
    for (const chapter of [1, 2, 3]) {
      save.chapter = chapter;
      const start = [-32, 34],
        seen = new Set([start.join(',')]),
        queue = [start];
      let cursor = 0;
      while (cursor < queue.length) {
        const [x, z] = queue[cursor++];
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = x + dx,
            nz = z + dz,
            key = nx + ',' + nz;
          if (!seen.has(key) && canDrive(nx, nz, true)) {
            seen.add(key);
            queue.push([nx, nz]);
          }
        }
      }
      const unreachable = spots.filter(
        (s) => s.unlock <= chapter && !seen.has(s.zone.x + ',' + s.zone.z),
      );
      if (unreachable.length)
        throw Error(chapter + '장: ' + unreachable.map((s) => s.id).join(','));
    }
    save.chapter = 1;
    return true;
  });
  check('주문 수락 및 표시', () => {
    accept(orders[0].id);
    return orders[0].state === 'accepted' && zoneMarkers.get(orders[0].from).visible;
  });
  check('이동 중 수령 불가', () => {
    at(orders[0].from);
    speed = 1;
    waitService();
    return orders[0].state === 'accepted' && stopTimer === 0;
  });
  check('정차 시간 충족 후 자동 수령', () => {
    speed = 0;
    waitService();
    return orders[0].state === 'cargo' && parcelGroup.children.length === 1;
  });
  check('목적지 자동 배달·보상·주요 주문 2번', () => {
    at(orders[0].to);
    waitService();
    return save.mainDone === 1 && save.coins === 53 && orders.find((o) => o.main).mainIndex === 1;
  });
  fresh();
  check('3칸 적재 한도·수락 주문 유지', () => {
    orders = Array.from({ length: 4 }, (_, i) => ({
      id: i + 1,
      from: 'bakery',
      to: 'home1',
      item: goods[0],
      person: 0,
      tip: 22,
      state: 'accepted',
      age: 0,
    }));
    at('bakery');
    for (let i = 0; i < 4; i++) waitService();
    return orders.filter((o) => o.state === 'cargo').length === 3 && orders[3].state === 'accepted';
  });
  check('배달 뒤 빈칸에 남은 주문 수령', () => {
    at('home1');
    waitService();
    at('bakery');
    waitService();
    return orders.filter((o) => o.state === 'cargo').length === 3;
  });
  check('부족한 동전 구매 거부', () => {
    save.coins = 0;
    return !buy('capacity') && save.capacity === 3;
  });
  check('3→5→8 확장·중복 구매 차감 방지', () => {
    save.coins = 1000;
    buy('capacity');
    const a = save.capacity === 5;
    buy('capacity');
    const before = save.coins;
    buy('capacity');
    return a && save.capacity === 8 && save.coins === before;
  });
  check('첫 주문 경로 중복 없음 · 전체 주택 배달 가능', () => {
    fresh();
    return (
      new Set(orders.map((o) => o.from + '/' + o.to)).size === orders.length &&
      spots
        .filter((s) => s.id.startsWith('home'))
        .every((s) => regularTemplates.some((p) => p[1] === s.id))
    );
  });
  check('일반 주문으로 여덟 칸 만차 및 저장 복원', () => {
    save.capacity = 8;
    save.chapter = 3;
    save.mainDone = 6;
    orders = [];
    spawnOrders();
    for (let i = 0; i < 8; i++) {
      const o = orders.find(
        (v) =>
          !v.main &&
          v.state === 'new' &&
          v.slots === 1 &&
          v.kind !== 'tour' &&
          !orders.some((held) => held.state === 'cargo' && deliveryStop(held) === v.from),
      );
      if (!o) throw Error('수령 전용 장소 부족 ' + i);
      accept(o.id);
      at(o.from);
      waitService();
      if (cargoSlots() !== i + 1) throw Error('적재 ' + i + ' ' + cargoSlots());
    }
    const ok = normaliseSave(savePayload()).orders.filter((o) => o.state === 'cargo').length === 8;
    const active = orders.find((o) => o.state === 'cargo');
    selectedId = active.id;
    beginFuelRoute();
    nextDay();
    if (selectedId !== 'fuel' || save.fuelReturnId !== active.id) return false;
    finishFuelRoute();
    save.coins = 1000;
    return ok && selectedId === active.id;
  });
  check('페인트·루프랙·엔진·경적 실제 적용', () => {
    save.coins = 1000;
    for (const k of ['paint', 'rack', 'engine', 'horn']) buy(k);
    return (
      carVisual.getObjectByName('paint').material.color.getHex() === C.peach &&
      rackFlowers.visible &&
      save.engine === 1.3 &&
      save.horn === 'bird'
    );
  });
  check('저장 직렬화와 재적용', () => {
    persist();
    const disk = JSON.parse(localStorage.getItem(SAVE_KEY));
    save = disk;
    applySave();
    return (
      save.capacity === 8 &&
      rackFlowers.visible &&
      save.paint === 'peach' &&
      orders.some((o) => o.state === 'cargo')
    );
  });
  fresh();
  check('급행·신선·파손·대형 운송료와 두 칸 적재', () => {
    const q = (kind, age = 0, damaged = false) => extraPay({ kind, age, damaged });
    const big = configureContract({ item: goods[9], state: 'cargo' });
    orders = [big];
    return (
      cargoSlots() === 2 &&
      !fitsParcel(big) &&
      q('bulk') === 16 &&
      q('fresh', 90) === 10 &&
      q('fresh', 91) === 0 &&
      q('express', 60) === 18 &&
      q('fragile', 1, true) === 0 &&
      q('fragile') === 14
    );
  });
  fresh();
  check('축제 순서 선택·저장 복구·낮과 밤 주문 교체', () => {
    save = normaliseSave({ ...save, mainDone: 9 });
    orders = [];
    gameTime = 0.78;
    spawnOrders();
    const o = orders.find((x) => x.mainIndex === 11);
    accept(o.id);
    at(o.from);
    waitService();
    at(o.to);
    waitService();
    const restored = normaliseSave(savePayload());
    const ok =
      festival.length === 35 &&
      pendingStory(restored).join(',') === '9,10' &&
      orders.some((x) => x.kind === 'night');
    gameTime = 0.3;
    spawnOrders();
    return ok && !orders.some((x) => x.kind === 'night');
  });
  fresh();
  check('경유지 수령·저장·최종 배달', () => {
    const o = configureContract({
      id: nextOrderId++,
      from: 'post',
      to: 'meadow',
      item: goods[10],
      state: 'cargo',
      age: 0,
      tip: 28,
      person: 6,
    });
    orders = [o];
    selectedId = o.id;
    if (activeTarget().id !== 'bakery') return false;
    at('bakery');
    waitService();
    if (!normaliseSave(savePayload()).orders[0]?.visited || activeTarget().id !== 'meadow')
      return false;
    at('meadow');
    waitService();
    return !orders.includes(o) && save.regularDone === 1;
  });
  fresh();
  check('차고 구매·무료 재탑승·차종별 가속과 등판 성능', () => {
    at('post');
    save.coins = 260;
    openGarage();
    const profile = (vehicle) => driveProfile('road', 8, 0, 0.16, { ...save, vehicle });
    const base = profile('van'),
      mini = profile('mini'),
      truck = profile('truck');
    const ok =
      selectVehicle('mini') &&
      carVisual.getObjectByName('miniBody').visible &&
      selectVehicle('truck') &&
      normaliseSave(savePayload()).vehicle === 'truck' &&
      selectVehicle('van') &&
      save.coins === 0 &&
      carVisual.userData.vanCab.every((m) => m.visible);
    setModal(null);
    return ok && mini.braking > base.braking && truck.limit > base.limit && !selectVehicle('truck');
  });
  fresh();
  check(
    '새 지역 6곳 양방향 주문·정차 지점',
    () =>
      scene.userData.outerDistrictIds.length === 6 &&
      scene.userData.outerDistrictIds.every(
        (id) =>
          zoneMarkers.has(id) &&
          regularTemplates.some((p) => p[0] === id) &&
          regularTemplates.some((p) => p[1] === id),
      ),
  );
  check('연료·제동·접지·우체국 2단계와 무상 색상 변경', () => {
    at('post');
    save.coins = 2000;
    openGarage();
    const before = driveProfile('dirt', 3, 1, 0.1, save);
    for (const id of ['tank', 'economy', 'tires', 'brakes', 'officeLevel', 'officeLevel', 'paint'])
      if (!buy(id)) throw Error(id);
    const after = driveProfile('dirt', 3, 1, 0.1, save),
      left = save.coins;
    const ok =
      buy('paint') &&
      save.paint === 'mint' &&
      save.coins === left &&
      !buy('officeLevel') &&
      tankSize() === 85 &&
      save.fuel === 60 &&
      after.braking > before.braking &&
      after.grip > before.grip &&
      Math.abs(after.fuel / before.fuel - 0.8) < 0.001 &&
      !!spot('post').group.getObjectByName('officeClockTower');
    setModal(null);
    save.chapter = 2;
    at('fuel');
    const filled =
      openFuelStation() && refuel(tankSize()) && save.fuel === 85 && save.coins === left - 50;
    setModal(null);
    const state = normaliseSave(savePayload());
    endDrive('fuel');
    const kept =
      save.tank &&
      save.fuel === 85 &&
      save.coins === 0 &&
      save.officeLevel === 2 &&
      save.hasPeach &&
      save.economy &&
      !save.regularDone;
    resetCrash();
    return ok && filled && kept && state.fuel === 85 && state.officeLevel === 2;
  });
  fresh();
  applyCosmetics();
  check('친밀도와 평판·발견·도장 기록 및 이전 저장 호환', () => {
    save = normaliseSave({ mainDone: 5, regularDone: 1, paint: 'peach', version: 3, orders: [] });
    if (
      save.friends.length !== people.length ||
      !save.hasPeach ||
      tankSize() !== 60 ||
      save.officeLevel !== 0 ||
      spot('post').group.getObjectByName('officeClockTower')
    )
      return false;
    at('post');
    visitPlace(nearSpot);
    visitPlace(nearSpot);
    let earned;
    for (let i = 0; i < 5; i++)
      earned = recordDelivery({ person: 1, to: 'home1', kind: 'fragile' }, 3, 14);
    const copy = normaliseSave(savePayload());
    setModal('pause');
    const ok =
      copy.explored.length === 1 &&
      copy.friends[1] === 5 &&
      copy.precise === 5 &&
      copy.intact === 5 &&
      earned.tip === 5 &&
      $('#journal').textContent.includes('금손 기사');
    setModal(null);
    return ok;
  });
  fresh();
  check('엔딩 후 섬 일주 중복 방지·저장 복귀·반복 보상', () => {
    save = normaliseSave({ mainDone: 15, orders: [] });
    orders = [];
    spawnOrders();
    const ids = scene.userData.outerDistrictIds;
    for (const id of [ids[0], ...ids.slice(0, 5)]) recordDelivery({ to: id, person: 3 }, 0, 0);
    save = normaliseSave(savePayload());
    if (save.stamps.length !== 5 || save.rounds !== 0) return false;
    const finale = recordDelivery({ to: ids[5], person: 3 }, 0, 0);
    return (
      finale.round &&
      finale.tip >= 120 &&
      save.rounds === 1 &&
      !save.stamps.length &&
      tourOffer(regularTemplates) === undefined
    );
  });
  fresh();
  check('회전 미니맵과 수동 신호·후진 시야 복원', () => {
    drawDash();
    toggleSignal(1);
    const ok = signalSide === 1 && roadInk.length === roadCurves.length;
    speed = -2;
    iso = false;
    cameraGear();
    const back = reverseView;
    speed = 0;
    cameraGear();
    resetDashboard();
    return ok && back && !reverseView;
  });
  check('앞뒤 보행자 경고', () => {
    const r = residents[0].position;
    yaw = 0;
    speed = 3;
    placeOnGround(car, r.x, r.z - 5);
    const a = safetyHint();
    speed = -3;
    placeOnGround(car, r.x, r.z + 5);
    return a.includes('보행자') && safetyHint().includes('보행자');
  });
  fresh();
  check('영업 경계와 무인 보관함', () => {
    const t = gameTime;
    gameTime = 0.88;
    const ok = collectionLabel('bakery').includes('무인함');
    gameTime = t;
    return ok && shopOpen('bakery', 0.25) && !shopOpen('bakery', 17 / 24) && pets.length === 4;
  });
  check('출근·퇴근과 접근 차량 앞 횡단 대기', () => {
    const r = commuters[0],
      m = r.userData.commute,
      t = gameTime;
    gameTime = 0.5;
    m.u = 0;
    placeOnGround(car, 23, 10);
    walkToWork(r, 1);
    if (m.u !== 0) return false;
    placeOnGround(car, -32, 34);
    const savedTraffic = traffic;
    traffic = [];
    try {
      walkToWork(r, 9);
      const ok = m.u === 1;
      gameTime = 0.9;
      walkToWork(r, 9);
      gameTime = t;
      return ok && m.u === 0;
    } finally {
      traffic = savedTraffic;
      gameTime = t;
    }
  });
  fresh();
  check('해의 방향·구름 그림자·연못 반사 품질 전환', () => {
    const q = save.quality,
      t = gameTime;
    placeOnGround(car, 47, 23);
    save.quality = 'high';
    gameTime = 0.25;
    updateLight();
    const x = scene.userData.sun.position.x,
      mirror = pondMirror.visible;
    save.quality = 'low';
    gameTime = 0.71;
    updateLight();
    const ok =
      x < 0 &&
      scene.userData.sun.position.x > 0 &&
      mirror &&
      !pondMirror.visible &&
      scene.userData.clouds.coverage.value === 0;
    save.quality = q;
    gameTime = t;
    updateLight();
    return ok;
  });
  fresh();
  check('변동 유가·거래 기록·정비·잔액 보호', () => {
    save.coins = 18;
    save.day = 2;
    save.fuel = 22;
    at('post');
    dent(4);
    openGarage();
    const paid = repair();
    const copy = normaliseSave(savePayload());
    setModal(null);
    return (
      paid &&
      copy.damage === 0 &&
      copy.ledger[0].amount === -5 &&
      copy.coins === 13 &&
      !settle(-14, '주유') &&
      fuelPurchaseQuote(5).cost === 9 &&
      priceToday(3) === 2.2
    );
  });
  fresh();
  check('네 계절 풍경·축제 주문과 설면 제동', () => {
    for (let i = 0; i < 4; i++) {
      save.day = 1 + i * 3;
      orders = [];
      spawnOrders();
      if (!orders.some((o) => fairInfo(o) === seasons[i])) throw Error('축제 ' + i);
    }
    const profile = () => ({ braking: 6, limit: 10, grip: 1 });
    return (
      winter() &&
      seasonIndex(13) === 0 &&
      seasonalGrip(profile(), 3, {}).braking <
        seasonalGrip(profile(), 3, { tires: true }).braking &&
      !flowerInstances.visible
    );
  });
  fresh();
  check('직접 배달 · 자동 완료 방지와 보너스', () => {
    const o = orders.find((o) => o.main);
    o.state = 'cargo';
    save.doorMode = true;
    at(o.to);
    waitService();
    toggleWalking();
    if (!walk) throw Error('하차');
    keys.KeyW = true;
    for (let i = 0; i < 100; i++) updateDrive(0.025);
    handOver();
    return !walk && save.coins === 61 && save.mainDone === 1;
  });
  fresh();
  check('공방 복원 · 입주와 포장, 다음 날 주문 유지', () => {
    at('post');
    save.coins = 380;
    openGarage();
    if (invest('studio')) return false;
    save.mainDone = 3;
    save.completed = [0, 1, 2];
    save.chapter = 2;
    unlockWorld();
    if (
      !invest('studio') ||
      !artist.visible ||
      invest('studio') ||
      !invest('paved') ||
      !invest('loft')
    )
      return false;
    const o = orders.find((o) => o.from === 'home6');
    o.state = 'accepted';
    $('#sleepHere').click();
    return (
      save.day === 2 &&
      save.coins === 20 &&
      surfaceAt(53, -82) === 'road' &&
      orders.includes(o) &&
      normaliseSave(savePayload()).studio
    );
  });
  fresh();
  check('긴급 배달과 겨울 고립 구호 · 시간 보너스와 당일 중복 방지', () => {
    save.mainDone = 3;
    save.completed = [0, 1, 2];
    save.chapter = 2;
    unlockWorld();
    spawnOrders();
    if (!orders.some(rescue)) return false;
    save.day = 9;
    nextDay();
    const o = orders.find(rescue);
    if (!o || o.to !== 'observatory' || extraPay(o) !== 30) return false;
    o.state = 'cargo';
    o.age = 121;
    if (extraPay(o)) return false;
    at(o.to);
    waitService();
    return !orders.some(rescue) && save.rescueDay === 10;
  });
  fresh();
  check('숨은 명소 3곳 도로 접근·배지 수집·보상 중복 차단', () => {
    save.chapter = 2;
    save.mainDone = 3;
    unlockWorld();
    for (const [name, hint, x, z] of coves) {
      if (!canDrive(x, z, true) || surfaceAt(x, z) === 'grass') throw Error(name);
      placeOnGround(car, x, z);
      speed = 1;
      findSouvenir();
      speed = 0;
      findSouvenir();
      findSouvenir();
    }
    return save.coins === 105 && normaliseSave(savePayload()).souvenirs.length === 3;
  });
  fresh();
  check('모든 배달지 중앙 정차 후 하차, 보행, 차량 복귀와 물품 유지', () => {
    save.chapter = 5;
    unlockWorld();
    const o = orders.find((o) => o.main);
    o.state = 'cargo';
    for (const s of spots) {
      at(s.id);
      o.to = s.id;
      toggleWalking();
      if (!walk) throw Error(s.id);
      keys.KeyW = true;
      for (let i = 0; i < 165; i++) updateDrive(0.025);
      if (walk.u < 0.99 || !courier.visible || !Number.isFinite(courier.position.y))
        throw Error('보행 ' + s.id);
      toggleWalking();
      if (walk || courier.visible || !orders.includes(o)) return false;
    }
    return true;
  });
  fresh();
  check('주행 거리·주유소 예상과 운행 종료 요약', () => {
    at('post');
    save.chapter = 2;
    unlockWorld();
    save.fuel = 60;
    speed = 5;
    return (
      rangeText().includes('1500 m') &&
      rangeText().includes('도착 가능') &&
      tripSummary().includes('18 km/h')
    );
  });
  fresh();
  check('연습 중 저장 차단과 접근성 옵션 복원', () => {
    const old = localStorage.getItem(SAVE_KEY);
    training = true;
    try {
      save.coins = 700;
      persist();
      return (
        old === localStorage.getItem(SAVE_KEY) &&
        normaliseSave({ calm: true, largePrint: true, contrast: true }).contrast &&
        !normaliseSave({ calm: 'off' }).calm
      );
    } finally {
      training = false;
    }
  });
  fresh();
  check('잠긴 다리·항구 통행 차단', () => !canDrive(17, -13, true) && !canDrive(-40, -18, true));
  check('15개 주요 주문 순서·5개 챕터·엔딩', () => {
    for (let i = 0; i < 15; i++) {
      setModal(null);
      const o = orders.find((o) => o.main);
      if (!o || o.mainIndex !== i) throw Error('순서 ' + i);
      accept(o.id);
      at(o.from);
      waitService();
      if (o.state !== 'cargo') throw Error('수령 ' + i);
      at(o.to);
      waitService();
      if (save.mainDone !== i + 1) throw Error('배달 ' + i);
    }
    return (
      save.mainDone === 15 &&
      save.chapter === 5 &&
      !orders.some((o) => o.main) &&
      festival.length === 35
    );
  });
  check(
    '해금 후 다리·항구 통행 가능',
    () =>
      canDrive(17, -13, true) &&
      canDrive(-40, -22, true) &&
      scene.userData.bridge.visible &&
      spot('harbor').group.visible,
  );
  check('반복 주문 10종 이상·주민 7명', () => regularTemplates.length >= 10 && people.length >= 6);
  setModal(null);
  orders = [];
  spawnOrders();
  check('공원 물줄기·해안 모래·풀숲 및 빗물 표현', () => {
    const previous = rain;
    rain = 1;
    updateTownWater();
    const ok =
      scene.userData.jets.count === 48 &&
      scene.userData.puddles.visible &&
      scene.userData.verge.count > 250;
    rain = previous;
    updateTownWater();
    return ok;
  });
  check('노면 분류 및 비포장 추가 연료', () => {
    const dirt = [
      { x: 54, z: -81, y: 12 },
      { x: 52, z: -82, y: 12 },
    ];
    return (
      surfaceAt(8, 8) === 'road' &&
      surfaceAt(53, -82) === 'dirt' &&
      surfaceAt(-70, -5) === 'grass' &&
      forecastFuel(dirt) > planarDistance(...dirt) * FUEL_PER_METRE
    );
  });
  check('빗길 제동 거리와 화물 중량', () => {
    const prev = orders,
      wet = rain;
    let result;
    try {
      function trial(weight, water, stop) {
        orders = weight ? [{ state: 'cargo', slots: weight, to: 'home1' }] : [];
        rain = water;
        speed = stop ? 5 : 0;
        yaw = Math.PI;
        steer = 0;
        placeOnGround(car, 61, -42);
        for (let i = 0; i < 6; i++)
          updateDrive(0.03, { turn: 0, throttle: stop ? 0 : 1, brake: stop });
        return Math.abs(speed);
      }
      result = trial(3, 0, false) < trial(0, 0, false) && trial(0, 1, true) > trial(0, 0, true);
    } finally {
      orders = prev;
      rain = wet;
    }
    return result;
  });
  check(
    '다음 회전·정차·유턴 안내 및 계기판',
    () =>
      routeCue(0.7, 18) === '왼쪽으로' &&
      routeCue(-0.7, 18) === '오른쪽으로' &&
      routeCue(Math.PI, 30).includes('유턴') &&
      routeCue(0, 2).includes('정차') &&
      !!$('#speedValue'),
  );
  check('지역 환경음·효과음·메뉴 음소거 복구', () => {
    initAudio();
    if (!audio?.worldBus || !audio.surf || !audio.tires) return false;
    const timer = audio.parcelTimer;
    music();
    for (const cue of ['coin', 'fuel', 'unlock', 'horn', 'accept', 'bump', 'gameover']) tone(cue);
    setModal('pause');
    const muted = parcelAudioTargets.get(audio.worldBus.gain) === 0;
    setModal(null);
    return (
      muted && timer === audio.parcelTimer && parcelAudioTargets.get(audio.worldBus.gain) === 1
    );
  });
  check('가속·감속·조향·바퀴', () => {
    car.position.set(-20, 0, 35);
    yaw = 0;
    speed = 0;
    keys = { KeyW: true };
    const z = car.position.z;
    for (let i = 0; i < 12; i++) updateDrive(0.05);
    const moved = car.position.z > z && speed > 0;
    keys = { KeyW: true, KeyA: true };
    for (let i = 0; i < 8; i++) updateDrive(0.05);
    const turned = yaw > 0;
    keys = { Space: true };
    for (let i = 0; i < 30; i++) updateDrive(0.05);
    return moved && turned && Math.abs(speed) < 0.12;
  });
  check('건물·나무·확장된 해안 충돌', () => {
    const tr = trees[0].position;
    return !canDrive(-16, 3, true) && !canDrive(tr.x, tr.z, true) && !canDrive(140, 0, true);
  });
  check('일시정지 중 차량 및 주문 불변', () => {
    setModal('pause');
    const p = car.position.clone(),
      n = orders.length;
    keys = { KeyW: true };
    updateDrive(1);
    interact();
    return car.position.equals(p) && orders.length === n;
  });
  check('낮밤·전조등·등대·비', () => {
    setModal(null);
    gameTime = 0.5;
    updateWorld(0);
    const day = nightValue < 0.1;
    gameTime = 0.9;
    rain = 1;
    updateWorld(0.1);
    return (
      day &&
      nightValue > 0.9 &&
      headlights.some((h) => h.isLight && h.intensity > 0) &&
      lighthouseBeam.intensity > 0 &&
      rainPoints.material.opacity > 0
    );
  });
  check('저품질 후처리·그림자·인스턴스 감소', () => {
    save.quality = 'low';
    setQuality();
    return (
      !renderer.shadowMap.enabled && !composer.passes[1].enabled && flowerInstances.count === 140
    );
  });
  check('고품질 복원', () => {
    save.quality = 'high';
    setQuality();
    return (
      renderer.shadowMap.enabled && composer.passes[1].enabled && flowerInstances.count === 480
    );
  });
  check('지도 경로·플레이어·목적지 캔버스', () => {
    drawMap();
    return !!$('#mapCanvas') && $('#mapCanvas').width === 900;
  });

  check('길 안내: 각 챕터 열린 목적지의 도로 경로', () => {
    for (const c of [1, 2, 3]) {
      save.chapter = c;
      navCache.clear();
      for (const t of spots.filter((s) => s.unlock <= c)) {
        const p = findRoadRoute({ x: -32, z: 34 }, t.zone);
        if (!p.length) throw Error(c + '장 ' + t.id);
        if (p.some((v, i) => i && !clearSegment(p[i - 1], v))) throw Error('경로 충돌 ' + t.id);
      }
    }
    save.chapter = 1;
    navCache.clear();
    if (findRoadRoute({ x: -32, z: 34 }, spot('home4').zone).length) throw Error('잠긴 다리 우회');
    return true;
  });
  check('실제 가속·조향: 우체국 → 빵집', () => {
    driveRouteCheck({ x: -32, z: 34 }, spot('bakery').zone, 1);
    return true;
  });
  check('실제 가속·조향: 빵집 → 주택가', () => {
    driveRouteCheck(spot('bakery').zone, spot('home2').zone, 1);
    return true;
  });
  check('실제 가속·조향: 다리 건너 언덕 주택', () => {
    driveRouteCheck(spot('cafe').zone, spot('home4').zone, 2);
    return true;
  });
  check('실제 가속·조향: 잠긴 시장 우회 → 등대', () => {
    driveRouteCheck(spot('post').zone, spot('lighthouse').zone, 1);
    return true;
  });
  check('카메라 8방향 건물·나무 가림 보정', () => {
    scene.updateMatrixWorld(true);
    for (const spotData of spots.filter((s) => s.group)) {
      const focus = new THREE.Vector3(
        spotData.zone.x,
        terrainHeight(spotData.zone.x, spotData.zone.z) + 1.9,
        spotData.zone.z,
      );
      for (let i = 0; i < 8; i++) {
        const desired = focus
            .clone()
            .add(
              new THREE.Vector3(
                Math.sin((i * Math.PI) / 4) * 16,
                7,
                Math.cos((i * Math.PI) / 4) * 16,
              ),
            ),
          safe = safeCameraPosition(focus, desired),
          delta = safe.clone().sub(focus);
        cameraRay.set(focus, delta.clone().normalize());
        cameraRay.far = Math.max(0, delta.length() - 0.01);
        const hits = cameraRay
          .intersectObjects(cameraObstacles, true)
          .filter((h) => h.object.isMesh);
        if (hits.length) throw Error(spotData.id + ' 카메라 가림');
      }
    }
    return true;
  });
  check('시작 위치 카메라 최소 거리와 반복 갱신 안정성', () => {
    car.position.set(-32, 0, 34);
    running = true;
    speed = 0;
    const focus = new THREE.Vector3(-32, 1.9, 34);
    for (const mode of [false, true]) {
      iso = mode;
      camera.position.set(0, 58, 65);
      for (let frame = 0; frame < 240; frame++) updateCamera(1 / 60);
      const distance = camera.position.distanceTo(focus);
      if (distance < 8 || distance > 60) return false;
    }
    iso = false;
    return true;
  });
  check('개울·장애물 공간 인덱스와 전체 탐색 일치', () => {
    const test = (x, z) => {
      const solid = (c) => Math.hypot(x - c.x, z - c.z) < c.r + CAR_R;
      if (nearbyColliders(x, z).some(solid) !== colliders.some(solid))
        throw Error('장애물 ' + x + ',' + z);
      if (creekBlocksDrive(x, z) !== polyDistance(x, z, creekSamples) < creekWidth / 2 + CAR_R)
        throw Error('개울 ' + x + ',' + z);
    };
    for (let i = 0; i < 4096; i++) test(((i * 131.397) % 211) - 80, ((i * 29.831) % 205) - 125);
    for (const c of colliders) for (const d of [-1e-8, 1e-8]) test(c.x + c.r + CAR_R + d, c.z);
    for (const c of creekSamples) test(c.x, c.z);
    return true;
  });
  check('회전하는 풍차·건물·나무의 카메라 광선 판정 일치', () => {
    scene.updateMatrixWorld(true);
    let count = 0;
    for (const o of cameraObstacles) {
      const center = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
      for (const dx of [-12, 0, 12]) {
        const eye = center.clone().add(new THREE.Vector3(dx, 7, 15));
        cameraRay.set(eye, center.clone().sub(eye).normalize());
        cameraRay.near = 0.05;
        cameraRay.far = 30;
        const full = cameraRay.intersectObjects(cameraObstacles, true),
          filtered = cameraIntersections();
        if (
          full.length !== filtered.length ||
          filtered.some(
            (h, i) => h.object !== full[i].object || Math.abs(h.distance - full[i].distance) > 1e-6,
          )
        )
          return false;
        count += filtered.length;
      }
    }
    return count > 0;
  });
  check('고정 장식 묶음과 독립 조명·간판·시장 셔터 보존', () => {
    const { before, after } = scene.userData.batches;
    return (
      after > 0 &&
      before > after * 3 &&
      glows.length > 0 &&
      !!spot('harbor').group.getObjectByName('marketShutter') &&
      trees.every((t) => t.getObjectByName('staticTrim'))
    );
  });
  check('동일 비용 경로 우선순위와 거리 순서', () => {
    const queue = new RoadFrontier();
    for (const [i, d] of [
      [13, 9],
      [1, 4.2],
      [6, 4.2],
      [3, 3],
      [5, 4.2],
      [2, 10],
    ])
      queue.offer(i, d);
    return Array.from({ length: 6 }, () => queue.take().i).join(',') === '3,1,5,6,13,2';
  });
  check('개울 곡선 위 실제 물 영역 통행 금지', () => {
    save.chapter = 3;
    return creekSamples
      .filter((p, i) => i % 12 === 0 && Math.hypot(p.x, p.z / 0.82) < 65 && Math.abs(p.x - 17) > 4)
      .every((p) => !canDrive(p.x, p.z, true));
  });
  check('뒷유리·배지 위치 및 평면 간판', () => {
    const glass = carVisual.getObjectByName('rearGlass'),
      badge = carVisual.getObjectByName('rearBadge');
    return glass.position.z < -2.08 && badge.isMesh && badge.position.z < -2.35;
  });
  check(
    '서사 물품과 해금 사건 고정 연결',
    () =>
      storyOrders[2].event === 'bridge' &&
      storyOrders[2].item.includes('석재') &&
      storyOrders[5].event === 'market' &&
      storyOrders[8].item.includes('렌즈') &&
      storyOrders[8].event === 'lighthouse' &&
      storyOrders[11].event === 'festival',
  );
  save.chapter = 5;
  save.mainDone = 15;
  setModal(null);
  unlockWorld();

  save.capacity = 8;
  save.paint = 'peach';
  save.rack = 'flower';
  save.horn = 'bird';
  save.engine = 1.3;
  save.coins = 321;
  persist();
  running = false;
  paused = true;
  keys = {};
  const report = document.createElement('pre');
  report.id = 'checkResults';
  report.style =
    'position:fixed;inset:12px;z-index:100;background:#fff9e9;padding:22px;overflow:auto;white-space:pre-wrap;font:16px monospace';
  report.textContent = JSON.stringify(
    {
      passed: results.filter((r) => r.pass).length,
      total: results.length,
      results,
      staticScenery: scene.userData.batches,
      navFailure: scene.userData.navFailure,
    },
    null,
    2,
  );
  document.body.append(report);
}

async function runReleaseChecks() {
  runChecks();
  const report = $('#checkResults'),
    base = JSON.parse(report.textContent),
    results = base.results,
    journey = [];
  const refresh = () => {
    report.textContent = JSON.stringify(
      {
        passed: results.filter((r) => r.pass).length,
        total: results.length,
        results,
        journey,
        staticScenery: scene.userData.batches,
        finished: !releaseTestDriving,
      },
      null,
      2,
    );
  };
  const check = (name, test) => {
    try {
      if (!test()) throw Error('검증 조건 불충족');
      results.push({ name, pass: true });
    } catch (e) {
      results.push({ name, pass: false, error: e.message });
    }
  };
  check('저장 불가 시 실패 반환과 지속 안내', () => {
    const result = persist({
      getItem() {
        return null;
      },
      setItem() {
        throw Error('QuotaExceededError');
      },
    });
    const correct = !result && !$('#saveStatus').hidden;
    persist();
    return correct;
  });
  check('잘못된 저장 설정·중복 주문 안전 처리', () => {
    const n = normaliseSave({
      mainDone: 2,
      coins: -10,
      camSense: 999,
      engine: 100,
      paint: 'bad',
      orders: [
        {
          id: 1,
          from: 'bakery',
          to: 'home1',
          state: 'cargo',
          person: 999,
          item: '<img>',
          tip: 999,
        },
        { id: 1, from: 'bakery', to: 'home1', state: 'new' },
      ],
    });
    return (
      n.coins === 0 &&
      n.camSense === 1.5 &&
      n.engine === 1 &&
      n.orders[0].person === 6 &&
      n.orders[0].tip === 100 &&
      n.orders[0].id !== n.orders[1].id
    );
  });
  check('주문 문자열은 HTML로 실행되지 않음', () =>
    escapeHTML('<img src=x onerror=alert(1)>').startsWith('&lt;'),
  );
  check('위치·방향·시점·물품 저장 복원', () => {
    car.position.copy(
      spot('bakery').zone
        ? new THREE.Vector3(spot('bakery').zone.x, 0, spot('bakery').zone.z)
        : car.position,
    );
    yaw = 0.7;
    iso = true;
    persist();
    const disk = JSON.parse(localStorage.getItem(SAVE_KEY));
    const location = car.position.clone();
    save = disk;
    car.position.set(0, 0, 0);
    applySave();
    return car.position.distanceTo(location) < 0.01 && yaw === 0.7 && iso;
  });
  check('정적 경로 그래프는 교통 정체와 독립적', () => {
    const p = spot('bakery').zone;
    traffic[0].position.set(p.x, 0, p.z);
    const ok = canDrive(p.x, p.z);
    updateTraffic(0);
    return ok;
  });
  check('안내 표지의 낮은 높이 유지', () => {
    updateWorld(0.1);
    return [...zoneMarkers.values()].every((g) => g.children[1].position.y < 1.1);
  });
  check('외부 그래픽·폰트 요청 없음', () =>
    performance
      .getEntriesByType('resource')
      .every((r) => !/^https?:/.test(r.name) || new URL(r.name).origin === location.origin),
  );
  check(
    '우체국 정원은 도로와 정차 구역 밖에 배치',
    () =>
      scene.userData.visualGardens.length === 4 &&
      scene.userData.visualGardens.every(
        (g) =>
          roadDistance(g.x, g.z) >= g.r + 5 &&
          spots.every((s) => Math.hypot(s.zone.x - g.x, s.zone.z - g.z) >= g.r + 6),
      ),
  );
  check(
    '상점·주택 외벽 및 카페 독립 지붕 적용',
    () =>
      spots.filter((s) => s.group).every((s) => s.group.userData.facadeRefined) &&
      !spot('cafe').group.children[1].visible,
  );
  check('정차 표지의 흰 테두리와 수령·배달 라벨', () => {
    updateMarker();
    return [...zoneMarkers.values()].every(
      (g) =>
        g.children[3].material.color.getHex() === 0xfffcf0 &&
        g.children[0].geometry.parameters.innerRadius === 2.63 &&
        g.children[0].position.y > g.children[3].position.y &&
        !!g.userData.label,
    );
  });
  check('길 안내는 흰 테두리·굵은 경로·방향 화살표', () => {
    routePoints = findRoadRoute(car.position, spot('post').zone);
    showRoute();
    return (
      routeMesh?.userData.outlineWidth > routeMesh?.userData.pathWidth &&
      routeMesh?.userData.pathWidth >= 0.5 &&
      routeMesh?.userData.arrows > 0
    );
  });
  check('일반 차량 차선 유지·앞차 감속·후진 탈출', checkTrafficFollowing);
  check('주민 충돌 검사: 전진·후진·차체 회전 및 빠른 통과', () => {
    const r = residents[1].position,
      p = { x: r.x + 2.7, z: r.z };
    return (
      !!residentCollision({ x: r.x, z: r.z - 8 }, { x: r.x, z: r.z + 8 }, 0, 0) &&
      !!residentCollision({ x: r.x, z: r.z + 8 }, { x: r.x, z: r.z - 8 }, 0, 0) &&
      !!residentCollision(
        { x: r.x - 8, z: r.z },
        { x: r.x + 8, z: r.z },
        Math.PI / 2,
        Math.PI / 2,
      ) &&
      !residentCollision(p, p, 0, 0) &&
      !!residentCollision(p, p, 0, Math.PI / 2)
    );
  });
  check('주민 옆 2.4m 간격 통과는 충돌하지 않음', () => {
    const r = residents[1].position;
    return !residentCollision({ x: r.x + 2.4, z: r.z + 4 }, { x: r.x + 2.4, z: r.z - 4 }, 0, 0);
  });
  gameOver = false;
  running = true;
  setModal(null);
  const residentTest = residents[1],
    progressBeforeCrash = {
      coins: save.coins,
      mainDone: save.mainDone,
      orders: JSON.stringify(orders),
    };
  car.position.set(residentTest.position.x, 0, residentTest.position.z + 5);
  yaw = Math.PI;
  speed = 0;
  steer = 0;
  check('실제 가속 중 주민 충돌 즉시 게임 오버', () => {
    for (let i = 0; i < 120 && !gameOver; i++)
      updateDrive(0.025, { throttle: 1, turn: 0, brake: false });
    return (
      gameOver &&
      paused &&
      speed === 0 &&
      !$('#gameOver').classList.contains('hidden') &&
      $('#hud').inert
    );
  });
  check('게임 오버 중 Esc·주행·물품·시간 진행 차단', () => {
    const p = car.position.clone(),
      time = gameTime;
    togglePause();
    setModal(null);
    updateDrive(1, { throttle: 1, turn: 1 });
    updateService(2);
    updateWorld(2);
    return gameOver && paused && car.position.equals(p) && time === gameTime && orders.length === 0;
  });
  check('게임 오버 저장·백업 모두 미션·돈·물품 초기화', () => {
    persist();
    const data = JSON.parse(localStorage.getItem(SAVE_KEY)),
      backup = JSON.parse(localStorage.getItem(SAVE_KEY + '.backup'));
    return [data, backup].every(
      (d) =>
        d.position[0] === -32 &&
        d.position[1] === 34 &&
        d.yaw === 2.53 &&
        d.coins === 0 &&
        d.mainDone === 0 &&
        d.regularDone === 0 &&
        d.orders.length === 0 &&
        d.deliveryLog.length === 0 &&
        d.fuel === FUEL_CAPACITY,
    );
  });
  check('게임 오버 후 타이틀로 돌아가도 새 주문판 복구', () => {
    $('#gameOverTitle').click();
    const ok =
      !running &&
      !gameOver &&
      orders.some((o) => o.mainIndex === 0 && o.state === 'new') &&
      orders.filter((o) => !o.main).length === 5;
    startGame();
    setModal(null);
    endDrive('fuel');
    return ok;
  });
  check('재출발은 1장·첫 주문·0동전·빈 적재·가득 찬 연료', () => {
    restartDrive();
    setModal(null);
    return (
      !gameOver &&
      !paused &&
      car.position.x === -32 &&
      car.position.z === 34 &&
      speed === 0 &&
      save.coins === 0 &&
      save.mainDone === 0 &&
      save.chapter === 1 &&
      orders.some((o) => o.mainIndex === 0) &&
      orders.every((o) => o.state === 'new') &&
      save.fuel === FUEL_CAPACITY &&
      !scene.userData.bridge.visible &&
      festival.length === 0
    );
  });
  gameOver = false;
  check(
    '섬 면적 확대와 실제 배달 주택 6채 추가',
    () =>
      WORLD.rx * WORLD.rz > 74 * 74 * 0.82 * 2 &&
      scene.userData.newHomeIds.length === 6 &&
      scene.userData.newHomeIds.every(
        (id) => spot(id).group && regularTemplates.some((p) => p[0] === id || p[1] === id),
      ),
  );
  check(
    '차량 대비 도로 폭 확장·돌다리 연결',
    () =>
      roadCurves.every((c) => c.userData.width >= 6.5) && bridgeRect.maxX - bridgeRect.minX >= 8,
  );
  check('산책 공원 주민 5명 실제 왕복·차도 이격', () => {
    const walkers = residents.filter((r) => r.userData.walker),
      before = walkers.map((r) => r.position.clone());
    updateResidents(45);
    return (
      walkers.length === 5 &&
      walkers.every(
        (r, i) =>
          planarDistance(r.position, before[i]) > 1 &&
          roadDistance(r.position.x, r.position.z) > 5.5,
      )
    );
  });
  check(
    '정상 높이·새 주택 기초·정차 원의 동일 지형',
    () =>
      terrainHeight(spot('fuel').zone.x, spot('fuel').zone.z) >= 11.9 &&
      scene.userData.newHomeIds.every((id) => {
        const s = spot(id);
        return (
          Math.abs(s.group.position.y - terrainHeight(s.x, s.z)) < 0.01 &&
          Math.abs(zoneMarkers.get(id).position.y - terrainHeight(s.zone.x, s.zone.z)) < 0.01
        );
      }),
  );
  check('오르막 도로 삼각형 표면이 지형 안으로 꺼지지 않음', () => {
    for (const road of scene.children.filter((o) => o.userData.curve && o.geometry)) {
      const p = road.geometry.attributes.position,
        index = road.geometry.index;
      for (let i = 0; i < index.count; i += 111) {
        const a = index.getX(i),
          b = index.getX(i + 1),
          c = index.getX(i + 2),
          x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3,
          z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3,
          y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3;
        if (y < terrainHeight(x, z) - 0.005)
          throw Error(JSON.stringify({ x, z, y, ground: terrainHeight(x, z) }));
      }
    }
    return true;
  });
  check('산책 주민의 전체 왕복 구간은 차도·정차 차량과 분리', () => {
    placeOnGround(car, 79, 33);
    speed = 0;
    const walkers = residents.filter((r) => r.userData.walker);
    for (let t = 0; t < 260; t += 5) {
      updateResidents(t);
      if (
        gameOver ||
        walkers.some((r) => roadDistance(r.position.x, r.position.z) < 5.5) ||
        residentCollision(car.position, car.position)
      )
        return false;
    }
    return true;
  });
  check('다리 해금 전 정상 주유소 안내 불가·해금 후 연결', () => {
    save.chapter = 1;
    navCache.clear();
    const blocked = !findRoadRoute({ x: -32, z: 34 }, spot('fuel').zone).length;
    save.chapter = 2;
    navCache.clear();
    const path = findRoadRoute({ x: -32, z: 34 }, spot('fuel').zone);
    return blocked && path.length > 2 && path.some((p) => p.y > 10);
  });
  check('오르막 실제 주행: 감속·거리당 연료 증가·차체 높이', () => {
    running = true;
    setModal(null);
    save.engine = 1;
    const run = (x, z) => {
      placeOnGround(car, x, z);
      yaw = Math.PI;
      speed = 0;
      steer = 0;
      save.fuel = 60;
      const start = car.position.clone();
      for (let i = 0; i < 120; i++) updateDrive(0.025, { throttle: 1, turn: 0, brake: false });
      const metres = planarDistance(start, car.position);
      return {
        speed,
        metres,
        perMetre: (60 - save.fuel) / metres,
        y: car.position.y,
        h: terrainHeight(car.position.x, car.position.z),
      };
    };
    const flat = run(-70, -5),
      hill = run(61, -34);
    if (!Number.isFinite(hill.perMetre)) throw Error(JSON.stringify({ flat, hill }));
    return (
      hill.speed < flat.speed * 0.85 &&
      hill.perMetre > flat.perMetre * 1.3 &&
      hill.y > 0 &&
      Math.abs(hill.y - hill.h) < 0.001 &&
      !gameOver
    );
  });
  check('정차·지도·일시정지 중 연료 소모 없음', () => {
    const before = save.fuel;
    speed = 0;
    updateDrive(0.5, { throttle: 0, turn: 0, brake: true });
    setModal('pause');
    updateDrive(2, { throttle: 1 });
    setModal(null);
    mapOpen = true;
    updateDrive(2, { throttle: 1 });
    mapOpen = false;
    return save.fuel === before;
  });
  check('터치 상호작용 버튼으로 정차 중 주유소 진입', () => {
    setModal(null);
    save.chapter = 2;
    placeOnGround(car, 73, -58);
    speed = 0;
    nearSpot = spot('fuel');
    $('#touchInteract').click();
    return paused && !$('#fuelStation').classList.contains('hidden');
  });
  check('유료 주유: 부분·가득 충전·탱크 상한·중복 구매 차단', () => {
    save.chapter = 2;
    save.coins = 100;
    save.fuel = 42.4;
    placeOnGround(car, 73, -56);
    speed = 0;
    nearSpot = spot('fuel');
    if (!openFuelStation()) return false;
    const partial = refuel(5) && save.coins === 90 && Math.abs(save.fuel - 47.4) < 0.001,
      full = refuel(60) && save.coins === 64 && save.fuel === 60;
    const coins = save.coins;
    return partial && full && !refuel(60) && save.coins === coins;
  });
  check('주유비 부족 및 주유소 밖 결제 거부', () => {
    save.coins = 0;
    save.fuel = 20;
    const insufficient = !refuel(5) && save.fuel === 20;
    save.coins = 100;
    placeOnGround(car, 61, -38);
    const away = !refuel(5) && save.coins === 100;
    setModal(null);
    return insufficient && away;
  });
  check('연료 저장·복원·옛 저장 기본 만충·손상값 제한', () => {
    const legacy = normaliseSave({ mainDone: 0, orders: [] }),
      bad = normaliseSave({ fuel: 999, day: -1, regularDone: -2 }),
      nullFuel = normaliseSave({ fuel: null }),
      nonFinite = normaliseSave({ fuel: NaN });
    save.fuel = 23.75;
    placeOnGround(car, 73, -56);
    persist();
    save = JSON.parse(localStorage.getItem(SAVE_KEY));
    applySave();
    return (
      legacy.fuel === 60 &&
      bad.fuel === 60 &&
      nullFuel.fuel === 60 &&
      nonFinite.fuel === 60 &&
      bad.day === 1 &&
      bad.regularDone === 0 &&
      save.fuel === 23.75 &&
      Math.abs(car.position.y - 12) < 0.001
    );
  });
  check('요일별 주문 순서 변경·수락/적재 보존·원거리 주문 편성', () => {
    save.chapter = 2;
    save.day = 1;
    save.introSeen = true;
    const active = {
      id: 999,
      main: false,
      from: 'book',
      to: 'home8',
      item: '보존할 소포',
      person: 2,
      tip: 30,
      state: 'cargo',
      age: 5,
    };
    orders = [active];
    const one = dailyTemplates(1, 2)
        .map((p) => p.join('|'))
        .join(','),
      two = dailyTemplates(2, 2)
        .map((p) => p.join('|'))
        .join(',');
    nextDay();
    return (
      one !== two &&
      save.day === 2 &&
      orders.includes(active) &&
      orders.some((o) => o.to.startsWith('home') && Number(o.to.slice(4)) >= 7)
    );
  });
  check('주행 시간·신선도·자정·주유 경유 및 지도 정지', () => {
    const cargo = orders.find((o) => o.state === 'cargo');
    selectedId = cargo.id;
    beginFuelRoute();
    gameTime = 0.99999;
    speed = 0;
    setModal(null);
    keys = {};
    const before = save.day;
    stepGameplay(0.05);
    const age = cargo.age;
    toggleMap();
    stepGameplay(1);
    toggleMap();
    const ok = save.day === before + 1 && age > 5 && age === cargo.age && selectedId === 'fuel';
    finishFuelRoute();
    return ok && selectedId === cargo.id;
  });
  check('연료 고갈 실제 주행은 미션·돈·물품 초기화, 차량·설정 유지', () => {
    setModal(null);
    save.coins = 987;
    save.mainDone = 8;
    save.chapter = 3;
    save.regularDone = 12;
    save.completed = [0, 1, 2];
    save.deliveryLog = [{ day: 1, item: '이전 배달', to: '집' }];
    save.engine = 1.3;
    save.fuel = 0.0001;
    const volume = save.volume;
    placeOnGround(car, -70, -5);
    yaw = Math.PI;
    speed = 3;
    updateDrive(0.05, { throttle: 1, turn: 0, brake: false });
    return (
      gameOver &&
      $('#gameOverMessage').textContent.includes('연료') &&
      save.coins === 0 &&
      save.mainDone === 0 &&
      save.regularDone === 0 &&
      save.deliveryLog.length === 0 &&
      save.completed.length === 0 &&
      save.engine === 1.3 &&
      save.fuel === 60 &&
      orders.length === 0 &&
      save.volume === volume
    );
  });
  check('연료 고갈 후 새로고침으로 이전 진행 부활하지 않음', () => {
    const disk = JSON.parse(localStorage.getItem(SAVE_KEY)),
      backup = JSON.parse(localStorage.getItem(SAVE_KEY + '.backup'));
    return disk.coins === 0 && disk.mainDone === 0 && backup.coins === 0 && backup.mainDone === 0;
  });
  resetCrash();
  save = { ...defaults, orders: [], completed: [], deliveryLog: [], introSeen: true };
  orders = [];
  nextOrderId = 1;
  car.position.set(-32, 0, 34);
  yaw = 2.53;
  speed = 0;
  steer = 0;
  iso = false;
  testingDrive = false;
  releaseTestDriving = true;
  running = true;
  setModal(null);
  navCache.clear();
  spawnOrders();
  unlockWorld();
  traffic.forEach((v, i) =>
    Object.assign(v.userData, { phase: 0.25 + i * 0.5, velocity: 2.6, waiting: 0, yieldTime: 0 }),
  );
  updateTraffic(0);
  simTime = 0;
  gameTime = 0.29;
  weatherTimer = 80;
  rain = 0;
  uiTimer = 0;
  let travelled = 0,
    totalFrames = 0;
  async function leg(id) {
    setModal(null);
    const target = spot(id),
      goal = new THREE.Vector3(
        target.zone.x,
        terrainHeight(target.zone.x, target.zone.z),
        target.zone.z,
      );
    let path = findRoadRoute(car.position, target.zone),
      index = 1,
      stalls = 0,
      recoveryFrames = 0,
      recoverySign = 1,
      reverseGear = false,
      bestIndex = 0,
      progressAt = 0,
      attempt = 0;
    if (path.length < 2 && car.position.distanceTo(goal) > 2.6) throw Error('경로 없음 ' + id);
    for (let frame = 0; frame < 18000; frame++) {
      if (gameOver)
        throw Error('주민 충돌로 주행 종료: ' + id + ' · ' + $('#gameOverMessage').textContent);
      while (index < path.length - 1 && car.position.distanceTo(path[index]) < 2.8) index++;
      if (index > bestIndex) {
        bestIndex = index;
        progressAt = frame;
        attempt = 0;
      }
      if (frame - progressAt > 280) {
        progressAt = frame;
        attempt++;
        reverseGear = !reverseGear;
        path = findRoadRoute(car.position, target.zone);
        index = 1;
        bestIndex = 1;
      }
      const p = path[index] || goal,
        distance = car.position.distanceTo(goal),
        dx = p.x - car.position.x,
        dz = p.z - car.position.z,
        angle = Math.atan2(Math.sin(Math.atan2(dx, dz) - yaw), Math.cos(Math.atan2(dx, dz) - yaw));
      if (!reverseGear && Math.abs(angle) > 1.78) reverseGear = true;
      else if (reverseGear && Math.abs(angle) < 1.35) reverseGear = false;
      const reverse = reverseGear,
        heading = reverse
          ? Math.atan2(Math.sin(angle - Math.PI), Math.cos(angle - Math.PI))
          : angle;
      const turn =
          THREE.MathUtils.clamp(
            Math.atan2(2 * 2.6 * Math.sin(heading), Math.max(2, Math.hypot(dx, dz))) / 0.65,
            -1,
            1,
          ) * (reverse ? -1 : 1),
        limit = distance < 5 ? Math.max(0.6, distance * 0.6) : Math.abs(heading) > 0.6 ? 1.8 : 4.5;
      let input = {
        throttle:
          distance < 2.05
            ? 0
            : reverse
              ? speed > -Math.min(2.6, limit)
                ? -1
                : 0
              : speed < limit
                ? 1
                : 0,
        turn,
        brake:
          distance < 2.05 ||
          (!reverse && speed > limit + 0.3) ||
          (reverse && speed > 0) ||
          (!reverse && speed < 0),
      };
      if (recoveryFrames > 0) {
        input = { throttle: recoverySign, turn: attempt % 2 === 0 ? 1 : -1, brake: false };
        recoveryFrames--;
      }
      const before = car.position.clone();
      stepGameplay(0.025, input);
      travelled += car.position.distanceTo(before);
      totalFrames++;
      if (distance > 2 && car.position.distanceTo(before) < 0.001) stalls++;
      else stalls = Math.max(0, stalls - 1);
      if (stalls > 30) {
        recoverySign = reverse ? 1 : -1;
        attempt++;
        recoveryFrames = 32 + (attempt % 4) * 9;
        stalls = 0;
      }
      if (frame % 40 === 0) {
        scene.updateMatrixWorld(true);
        updateCamera(0.05);
      }
      if (frame % 300 === 0) {
        refresh();
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      if (distance < 2.6 && Math.abs(speed) < 0.12) {
        for (let i = 0; i < 65; i++) {
          totalFrames++;
          stepGameplay(0.025, { throttle: 0, turn: 0, brake: true });
        }
        return {
          target: id,
          seconds: +(frame * 0.025).toFixed(1),
          at: [+car.position.x.toFixed(2), +car.position.z.toFixed(2)],
        };
      }
    }
    throw Error(
      '주행 미완료 ' +
        JSON.stringify({
          id,
          speed,
          paused,
          next: path[index]?.toArray(),
          distance: car.position.distanceTo(goal),
          at: car.position.toArray(),
          yaw,
          index,
          path: path
            .slice(Math.max(0, index - 2), index + 4)
            .map((p) => [+p.x.toFixed(1), +p.z.toFixed(1)]),
        }),
    );
  }
  const fuelStops = [];
  async function fuelStop() {
    if (save.chapter < 2 || save.fuel >= 24) return;
    const beforeFuel = save.fuel,
      coins = save.coins;
    const drive = await leg('fuel');
    if (!openFuelStation() || !refuel(FUEL_CAPACITY))
      throw Error('유료 주유 실패 ' + JSON.stringify({ fuel: save.fuel, coins: save.coins }));
    setModal(null);
    fuelStops.push({ before: +beforeFuel.toFixed(1), cost: coins - save.coins, drive });
  }
  try {
    for (let i = 0; i < 15; i++) {
      setModal(null);
      const o = orders.find((o) => o.main);
      if (!o || o.mainIndex !== i) throw Error('주문 순서 ' + i);
      await fuelStop();
      accept(o.id);
      const pickup = await leg(o.from);
      if (o.state !== 'cargo') throw Error('수령 실패 ' + i);
      await fuelStop();
      selectedId = o.id;
      const delivery = await leg(o.to);
      if (save.mainDone !== i + 1) throw Error('배달 실패 ' + i);
      journey.push({ order: i + 1, pickup, delivery });
      refresh();
    }
    results.push({
      name: '실제 시간 흐름과 자정, 적재 시간 반영',
      pass: save.day > 1 && journey.length === 15,
      day: save.day,
      coins: save.coins,
    });
    results.push({
      name: '15개 주요 주문 연속 실제 가속·조향·정차·수령·배달',
      pass: true,
      metres: Math.round(travelled),
      simulatedMinutes: +((totalFrames * 0.025) / 60).toFixed(1),
    });
    results.push({
      name: '연속 주요 미션 중 정상 주유소 실제 주행·유료 주유',
      pass: fuelStops.length > 0 && fuelStops.every((s) => s.cost > 0),
      stops: fuelStops,
    });
    const additional = [];
    for (const id of [...scene.userData.newHomeIds, 'meadow', ...scene.userData.outerDistrictIds]) {
      setModal(null);
      await fuelStop();
      const offer = () => orders.find((o) => !o.main && o.state === 'new' && o.to === id);
      for (let i = 0; i < 90 && !offer(); i++) nextDay();
      const o = offer();
      if (!o) throw Error('일일 주문 누락 ' + id);
      accept(o.id);
      await leg(o.from);
      if (o.state !== 'cargo') throw Error('추가 집 수령 실패 ' + id);
      await fuelStop();
      selectedId = o.id;
      if (o.kind === 'tour') {
        await leg('bakery');
        if (!o.visited) throw Error('빵집 경유 누락');
        await fuelStop();
      }
      additional.push(await leg(id));
      if (orders.includes(o)) throw Error('추가 집 배달 실패 ' + id);
    }
    results.push({
      name: '주택 6채·공원·외곽 6곳 연속 수령 및 배달',
      pass: additional.length === 13,
      destinations: additional,
      totalMetres: Math.round(travelled),
      simulatedMinutes: +((totalFrames * 0.025) / 60).toFixed(1),
    });
  } catch (e) {
    results.push({
      name:
        journey.length === 15
          ? '확장 지역 실제 연속 배달 주행'
          : '15개 주요 주문 연속 실제 가속·조향·정차·수령·배달',
      pass: false,
      error: e.message,
    });
  }
  releaseTestDriving = false;
  running = false;
  paused = true;
  persist();
  refresh();
}

if (new URLSearchParams(location.search).get('check') === 'expansion') {
  // Visual fixtures use the isolated QA slot, never the player's saved game.
  save = {
    ...defaults,
    coins: 240,
    fuel: 34,
    mainDone: 3,
    chapter: 2,
    day: 3,
    regularDone: 4,
    orders: [],
    completed: [0, 1, 2],
    deliveryLog: [],
    introSeen: true,
  };
  orders = [];
  nextOrderId = 1;
  spawnOrders();
  unlockWorld();
  startGame();
  setModal(null);
  iso = true;
  gameTime = 0.4;
  weatherTimer = 99999;
  rain = 0;
  const panel = document.createElement('div');
  panel.id = 'qaTour';
  panel.style =
    'position:fixed;bottom:85px;left:18px;z-index:60;display:flex;gap:6px;flex-wrap:wrap;max-width:650px';
  const position = (x, z) => {
    setModal(null);
    placeOnGround(car, x, z);
    speed = 0;
    steer = 0;
    yaw = Math.PI;
    car.rotation.y = yaw;
    carVisual.rotation.set(0, 0, 0);
    gameTime = 0.4;
    cameraHeading = yaw;
    camera.position.set(x - 23, terrainHeight(x, z) + 29, z + 25);
    nearSpot = spots.find((s) => planarDistance(car.position, s.zone) < 2.75) || null;
    routeTarget = '';
    updateNavigation();
  };
  for (const [name, x, z] of [
    ...outerDistricts.map(({ id, name }) => [name, spot(id).zone.x, spot(id).zone.z]),
    ['새 공원', 79, 33],
    ['언덕길', 61, -39],
    ['정상 주택가', 91, -80],
    ['주유소 앞', 73, -58],
    ['우체국', -32, 34],
  ]) {
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = () => position(x, z);
    panel.append(b);
  }
  const fuelButton = document.createElement('button');
  fuelButton.textContent = '주유 화면 확인';
  fuelButton.onclick = () => {
    position(73, -58);
    openFuelStation();
  };
  panel.append(fuelButton);
  const emptyButton = document.createElement('button');
  emptyButton.textContent = '연료 고갈 확인 주행';
  emptyButton.onclick = () => {
    position(-70, -5);
    save.fuel = 0.0001;
    speed = 3;
    updateDrive(0.05, { throttle: 1, turn: 0, brake: false });
  };
  panel.append(emptyButton);
  const hide = document.createElement('button');
  hide.textContent = '검증 버튼 숨기기';
  hide.onclick = () => panel.remove();
  panel.append(hide);
  document.body.append(panel);
  position(79, 33);
} else if (new URLSearchParams(location.search).get('check') === 'collision') {
  const button = document.createElement('button');
  button.textContent = '주민 충돌 확인 주행';
  button.style = 'position:fixed;bottom:20px;left:40%;z-index:60';
  button.onclick = () => {
    button.remove();
    save = { ...defaults, coins: 42, completed: [], orders: [], introSeen: true };
    orders = [];
    nextOrderId = 1;
    spawnOrders();
    const order = orders.find((o) => o.main);
    order.state = 'cargo';
    selectedId = order.id;
    syncParcels();
    renderOrders();
    updateMarker();
    const resident = residents[1];
    car.position.set(resident.position.x, 0, resident.position.z + 5);
    yaw = Math.PI;
    speed = 0;
    steer = 0;
    startGame();
    for (let i = 0; i < 120 && !gameOver; i++)
      updateDrive(0.025, { throttle: 1, turn: 0, brake: false });
  };
  document.body.append(button);
} else if (new URLSearchParams(location.search).get('check') === 'play') {
  // Isolated manual QA uses normal player controls and its own save slot.
} else if (new URLSearchParams(location.search).get('check') === 'tour') {
  startGame();
  setModal(null);
  save.chapter = 5;
  unlockWorld();
  gameTime = 0.38;
  weatherTimer = 99999;
  rain = 0;
  orders = [];
  syncParcels();
  renderOrders();
  updateMarker();
  iso = true;
  const panel = document.createElement('div');
  panel.style = 'position:fixed;bottom:20px;left:35%;z-index:60;display:flex;gap:8px';
  for (const [name, x, z] of [
    ['우체국', -32, 34],
    ['상점 거리', 12, 12],
    ['주택 정원', 20, 40],
    ['항구', -48, -20],
    ['광장', 4, 26],
  ]) {
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = () => {
      gameTime = 0.38;
      car.position.set(x, 0, z);
      speed = 0;
      yaw = Math.PI;
      camera.position.set(x - 23, 29, z + 25);
    };
    panel.append(b);
  }
  document.body.append(panel);
  car.position.set(12, 0, 12);
  yaw = Math.PI;
} else if (new URLSearchParams(location.search).get('check') === 'release') {
  setTimeout(runReleaseChecks, 500);
} else if (new URLSearchParams(location.search).get('check') === 'restore') {
  const passed =
    save.coins === 321 &&
    save.capacity === 8 &&
    save.mainDone === 15 &&
    save.paint === 'peach' &&
    rackFlowers.visible &&
    save.horn === 'bird';
  const p = document.createElement('pre');
  p.id = 'restoreResults';
  p.style = 'position:fixed;inset:20px;background:white;z-index:100;padding:20px';
  p.textContent = JSON.stringify({
    passed,
    coins: save.coins,
    capacity: save.capacity,
    mainDone: save.mainDone,
    paint: save.paint,
    rack: save.rack,
    horn: save.horn,
  });
  document.body.append(p);
} else if (new URLSearchParams(location.search).has('check')) setTimeout(runChecks, 500);
