function normaliseSave(input) {
  const n = { ...defaults, ...input },
    number = (v, d, min, max) =>
      Number.isFinite(Number(v)) ? THREE.MathUtils.clamp(Number(v), min, max) : d;
  n.mainDone = Math.floor(number(n.mainDone, 0, 0, 15));
  n.chapter = Math.min(5, 1 + Math.floor(n.mainDone / 3));
  n.completed = Array.from({ length: n.mainDone }, (_, i) => i);
  if ([10, 11].includes(n.mainDone) && Array.isArray(input.completed)) {
    const partial = [...new Set(input.completed.filter((i) => [9, 10, 11].includes(i)))];
    if (partial.length === n.mainDone - 9) n.completed = [...n.completed.slice(0, 9), ...partial];
  }
  n.coins = Math.floor(number(n.coins, 0, 0, 1000000));
  n.capacity = [3, 5, 8].includes(n.capacity) ? n.capacity : 3;
  normaliseFleet(n);
  normaliseProgress(n);
  n.hasPeach = n.paint === 'peach' || n.hasPeach === true;
  n.engine = n.engine === 1.3 ? 1.3 : 1;
  n.fuel =
    typeof n.fuel === 'number' && Number.isFinite(n.fuel)
      ? THREE.MathUtils.clamp(n.fuel, 0, tankSize(n))
      : tankSize(n);
  n.day = Math.floor(number(n.day, 1, 1, 100000));
  readAccounts(n);
  for (const k of ['calm', 'contrast', 'largePrint']) n[k] = n[k] === true;
  n.souvenirs = coves
    .map((c, i) => i)
    .filter(
      (i) => Array.isArray(n.souvenirs) && n.souvenirs.includes(i) && coves[i][4] <= n.chapter,
    );
  for (const [key] of improvements) n[key] = n[key] === true;
  n.regularDone = Math.floor(number(n.regularDone, 0, 0, 100000));
  n.deliveryLog = (Array.isArray(n.deliveryLog) ? n.deliveryLog : [])
    .filter((x) => x && typeof x === 'object')
    .slice(0, 50)
    .map((x) => ({
      day: Math.floor(number(x.day, 1, 1, 100000)),
      item: String(x.item || '배달 물품').slice(0, 100),
      to: String(x.to || '이웃').slice(0, 100),
      main: !!x.main,
    }));
  n.volume = number(n.volume, 0.55, 0, 1);
  n.camSense = number(n.camSense, 1, 0.5, 1.5);
  n.quality = ['high', 'medium', 'low'].includes(n.quality) ? n.quality : 'high';
  n.paint = n.paint === 'peach' ? 'peach' : 'mint';
  n.rack = n.rack === 'flower' ? 'flower' : 'wood';
  n.horn = n.horn === 'bird' ? 'bird' : 'soft';
  n.regularIndex = Math.floor(number(n.regularIndex, 0, 0, 100000));
  const unique = new Set();
  const main = new Set();
  let cargo = 0;
  n.orders = (Array.isArray(n.orders) ? n.orders : [])
    .filter(
      (o) =>
        o &&
        typeof o === 'object' &&
        spot(o.from) &&
        spot(o.to) &&
        ['new', 'accepted', 'cargo'].includes(o.state),
    )
    .slice(0, 20)
    .flatMap((o, i) => {
      if (o.main && (main.has(o.mainIndex) || !pendingStory(n).includes(o.mainIndex))) return [];
      if (o.main) main.add(o.mainIndex);
      let id = Number.isSafeInteger(o.id) && o.id > 0 && o.id < 1e12 ? o.id : i + 1;
      while (unique.has(id)) id++;
      unique.add(id);
      const safe = {
        id,
        main: !!o.main,
        from: o.from,
        to: o.to,
        item: String(o.item || '배달 물품').slice(0, 100),
        person: Math.floor(number(o.person, 0, 0, people.length - 1)),
        tip: Math.floor(number(o.tip, 22, 0, 100)),
        state: o.state,
        age: number(o.age, 0, 0, 86400),
      };
      if (o.main) Object.assign(safe, { mainIndex: o.mainIndex }, storyOrders[o.mainIndex]);
      if (spot(safe.from).unlock > n.chapter || spot(safe.to).unlock > n.chapter) return [];
      configureContract(safe);
      if (safe.state === 'cargo') {
        if (cargo + safe.slots > n.capacity) safe.state = 'accepted';
        else cargo += safe.slots;
        safe.visited = safe.kind === 'tour' && !!o.visited;
        safe.damaged = safe.kind === 'fragile' && !!o.damaged;
      }
      return [safe];
    });
  n.position =
    Array.isArray(n.position) && n.position.length === 2 && n.position.every(Number.isFinite)
      ? n.position
      : null;
  n.yaw = number(n.yaw, 2.53, -100000, 100000);
  n.gameTime = number(n.gameTime, 0.29, 0, 1);
  n.iso = !!n.iso;
  n.introSeen = !!n.introSeen;
  n.selectedId =
    Number.isSafeInteger(n.selectedId) ||
    n.selectedId === 'garage' ||
    (n.selectedId === 'fuel' && n.chapter >= 2)
      ? n.selectedId
      : null;
  n.fuelReturnId =
    n.selectedId === 'fuel' &&
    (n.fuelReturnId === 'garage' ||
      n.orders.some((o) => o.id === n.fuelReturnId && o.state !== 'new'))
      ? n.fuelReturnId
      : null;
  n.doorMode = n.doorMode === true;
  n.version = 4;
  return n;
}
function applySave() {
  boardVan();
  gameOver = false;
  save = normaliseSave(save);
  orders = save.orders.map((o) => ({ ...o }));
  nextOrderId = Math.max(0, ...orders.map((o) => o.id)) + 1;
  if (
    save.position &&
    canDrive(save.position[0], save.position[1], true) &&
    !residentCollision(
      { x: save.position[0], z: save.position[1] },
      { x: save.position[0], z: save.position[1] },
      save.yaw,
      save.yaw,
    )
  )
    placeOnGround(car, save.position[0], save.position[1]);
  else {
    placeOnGround(car, -32, 34);
    save.yaw = 2.53;
  }
  yaw = save.yaw;
  cameraHeading = yaw;
  car.rotation.y = yaw;
  speed = 0;
  steer = 0;
  serviceId = null;
  stopTimer = 0;
  nearSpot = null;
  routeTarget = '';
  cameraLift = 0;
  gameTime = save.gameTime;
  iso = save.iso;
  selectedId = save.selectedId;
  $('#volume').value = save.volume;
  $('#quality').value = save.quality;
  $('#camSense').value = save.camSense;
  $('#start').textContent =
    save.mainDone || orders.some((o) => o.state !== 'new') ? '이어서 배달하기' : '배달 시작하기';
  dressCourier();
  syncOptions();
  applyCosmetics();
  syncParcels();
  unlockWorld();
  gameTime = save.gameTime;
  updateHUD();
}
function savePayload() {
  return {
    ...save,
    version: 4,
    orders: orders.map((o) => ({ ...o })),
    position: gameOver ? [-32, 34] : car ? [car.position.x, car.position.z] : null,
    yaw: gameOver ? 2.53 : yaw,
    gameTime,
    iso,
    selectedId,
  };
}
function refreshSaveStatus() {
  const status = $('#saveStatus');
  status.hidden = !(storageProblem || loadNotice);
  status.textContent = storageProblem || loadNotice;
  if (storageRecovered) {
    status.hidden = false;
    status.textContent =
      '이전 자동 저장에서 진행을 복구했어요. 메뉴에서 저장 파일을 백업해 주세요.';
  }
}
function persist(storage = null) {
  if (training) return false;
  try {
    storage = storage || localStorage;
    const payload = JSON.stringify(savePayload()),
      old = storage.getItem(SAVE_KEY);
    if (old) {
      try {
        JSON.parse(old);
        storage.setItem(SAVE_KEY + '.backup', old);
      } catch (e) {}
    }
    storage.setItem(SAVE_KEY, payload);
    if (gameOver) storage.setItem(SAVE_KEY + '.backup', payload);
    storageProblem = '';
    refreshSaveStatus();
    return true;
  } catch (e) {
    storageProblem = '자동 저장에 실패했어요. 메뉴 → 저장 파일 내려받기로 진행을 보관해 주세요.';
    refreshSaveStatus();
    return false;
  }
}
function exportSave() {
  const data = new Blob([JSON.stringify(savePayload(), null, 2)], { type: 'application/json' }),
    url = URL.createObjectURL(data),
    link = document.createElement('a');
  link.href = url;
  link.download = 'Little-Parcel-save.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notify('현재 진행을 저장 파일로 내려받았어요');
}
async function importSave(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    if (file.size > 200000) throw Error('파일이 너무 큽니다');
    const data = JSON.parse(await file.text());
    if (
      !data ||
      typeof data !== 'object' ||
      Array.isArray(data) ||
      !Number.isInteger(data.mainDone) ||
      !Array.isArray(data.orders)
    )
      throw Error('형식');
    if (!confirm('저장 파일의 진행으로 현재 배달을 바꿀까요?')) return;
    save = normaliseSave(data);
    applySave();
    renderJournal();
    navCache.clear();
    spawnOrders();
    updateMarker();
    setQuality();
    persist();
    notify('저장 파일을 불러왔어요');
  } catch (e) {
    notify('올바른 Little Parcel 저장 파일을 선택해 주세요');
  } finally {
    event.target.value = '';
  }
}
function recoverVehicle() {
  boardVan();
  const candidates = navGraph
    .map((n) => n.p)
    .filter((p) => canDrive(p.x, p.z, true) && !residentCollision(p, p));
  candidates.sort((a, b) => a.distanceToSquared(car.position) - b.distanceToSquared(car.position));
  const destination = candidates[0] || new THREE.Vector3(-32, 0, 34);
  car.position.copy(destination);
  speed = 0;
  steer = 0;
  keys = {};
  stopTimer = 0;
  routeTarget = '';
  persist();
  notify('가까운 안전한 길로 이동했어요. 물품과 동전은 그대로예요');
}
