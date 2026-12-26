const fuelLegCache = new Map();
function forecastFuel(points) {
  if (!points.length) return Infinity;
  let litres = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    const surface = surfaceAt((a.x + b.x) * 0.5, (a.z + b.z) * 0.5);
    const friction = surface === 'grass' ? 1.3 : surface === 'dirt' ? 1.12 : 1;
    litres += FUEL_PER_METRE * (planarDistance(a, b) * friction + 3.8 * Math.max(0, b.y - a.y));
  }
  return litres * (save.economy ? 0.8 : 1);
}
function fuelBetween(from, to) {
  if (from.id === to.id) return 0;
  const key = [save.chapter, save.economy, !!save.paved, from.id, to.id].join('/');
  if (!fuelLegCache.has(key))
    fuelLegCache.set(key, forecastFuel(findRoadRoute(from.zone, to.zone)));
  return fuelLegCache.get(key);
}
function fuelEstimate(target) {
  const delivery =
    orders.find((o) => o.id === selectedId && o.state !== 'new') ||
    orders.find((o) => o.state === 'cargo') ||
    orders.find((o) => o.state === 'accepted');
  const pickup = delivery?.state === 'accepted' && selectedId !== 'garage' && selectedId !== 'fuel';
  const touring =
    delivery?.kind === 'tour' && !delivery.visited && !['garage', 'fuel'].includes(selectedId);
  const last = pickup || touring ? spot(delivery.to) : target;
  const viaStation = save.chapter >= 2 && last.id !== 'fuel';
  const cost =
    forecastFuel(routePoints) +
    (touring
      ? fuelBetween(target, spot('bakery')) + fuelBetween(spot('bakery'), last)
      : pickup
        ? fuelBetween(target, last)
        : 0) +
    (viaStation ? fuelBetween(last, spot('fuel')) : 0);
  if (!Number.isFinite(cost)) return '';
  const reserve = save.fuel - cost;
  const label = viaStation
    ? selectedId === 'garage'
      ? '차고 → 주유소'
      : '배달 → 주유소'
    : last.id === 'fuel'
      ? '주유소 도착'
      : '배달 완료';
  const warning = save.chapter < 2 ? '다리 수리 우선' : viaStation ? '먼저 주유 권장' : '잔량 주의';
  return (
    '<span class="gradeTag' +
    (reserve < 4 ? ' warningNote' : '') +
    '">' +
    label +
    ' 예상 ' +
    (reserve < 0 ? (-reserve).toFixed(1) + ' L 부족' : reserve.toFixed(1) + ' L 남음') +
    (reserve < 4 ? ' · ' + warning : '') +
    '</span>'
  );
}
function updateFuelHUD() {
  if (!$('#fuel')) return;
  $('#fuelMeter').max = tankSize();
  const value = save.fuel.toFixed(1) + ' / ' + tankSize() + ' L';
  if ($('#fuel').textContent !== value) {
    $('#fuel').textContent = value;
    $('#fuelMeter').value = save.fuel;
  }
  $('#fuelPill').classList.toggle('low', save.fuel <= 24);
  $('#fuelPill').classList.toggle('critical', save.fuel <= 10);
  if (save.fuel <= 24 && !lowFuelWarned && running && !gameOver) {
    lowFuelWarned = true;
    notify(
      save.chapter < 2
        ? '⛽ 주요 배달 ' + (3 - save.mainDone) + '건으로 다리를 열어야 주유할 수 있어요.'
        : '⛽ 연료 24 L 이하 · 다음 배달 전 주유소까지 갈 수 있는지 확인하세요.',
    );
  }
  if (save.fuel > 24) lowFuelWarned = false;
}
function beginFuelRoute() {
  if (!running || paused || mapOpen) return;
  if (save.chapter < 2) {
    notify('주요 배달 ' + (3 - save.mainDone) + '건을 더 마치면 돌다리와 정상 주유소가 열려요.');
    return;
  }
  if (selectedId !== 'fuel') save.fuelReturnId = selectedId;
  selectedId = 'fuel';
  routeTarget = '';
  renderOrders();
  updateMarker();
  updateNavigation();
  persist();
  notify('강 건너 정상 주유소 · 정차 후 E 또는 차고 / 주유 버튼을 누르세요.');
}
function finishFuelRoute() {
  if (selectedId !== 'fuel') return;
  const previous = save.fuelReturnId;
  selectedId =
    previous === 'garage'
      ? 'garage'
      : ((
          orders.find((o) => o.id === previous && o.state !== 'new') ||
          orders.find((o) => o.state === 'cargo') ||
          orders.find((o) => o.state === 'accepted')
        )?.id ?? null);
  save.fuelReturnId = null;
  routeTarget = '';
  renderOrders();
  updateMarker();
  updateNavigation();
}
function fuelPurchaseQuote(litres) {
  const amount = Math.max(0, Math.min(litres, tankSize() - save.fuel));
  return { amount, cost: Math.ceil(amount * priceToday() - 1e-7) };
}
function renderFuelStation() {
  $('#fuelStation .modalCard>p').textContent =
    '오늘 1 L = ' + priceToday() + ' 동전 · 결제액은 동전 단위로 올림';
  $('#fuelQuote').textContent =
    '남은 연료 ' +
    save.fuel.toFixed(1) +
    ' / ' +
    tankSize() +
    ' L · 보유 동전 ' +
    save.coins +
    ' 🪙';
  for (const [id, litres, label] of [
    ['fuelFive', 5, '5 L 충전'],
    ['fuelTen', 10, '10 L 충전'],
    ['fuelFull', tankSize(), '가득 충전'],
  ]) {
    const q = fuelPurchaseQuote(litres),
      b = $('#' + id);
    b.textContent = label + ' · ' + q.cost + ' 🪙';
    b.disabled = q.amount < 0.01 || save.coins < q.cost;
  }
  if (save.coins < fuelPurchaseQuote(5).cost && save.fuel < tankSize() - 0.01)
    $('#fuelQuote').textContent += ' · 동전이 부족해요. 배달 보상을 모아 주세요.';
}
function openFuelStation() {
  if (
    !running ||
    gameOver ||
    save.chapter < 2 ||
    Math.abs(speed) > 0.12 ||
    planarDistance(car.position, spot('fuel').zone) >= 2.75
  )
    return false;
  renderFuelStation();
  setModal('fuelStation');
  $('#fuelClose').focus();
  return true;
}
function refuel(litres) {
  if (
    !running ||
    gameOver ||
    $('#fuelStation').classList.contains('hidden') ||
    Math.abs(speed) > 0.12 ||
    planarDistance(car.position, spot('fuel').zone) >= 2.75
  )
    return false;
  if (!Number.isFinite(litres) || litres <= 0) return false;
  const q = fuelPurchaseQuote(litres);
  if (q.amount < 0.01 || save.coins < q.cost) {
    tone('no');
    renderFuelStation();
    return false;
  }
  settle(-q.cost, '주유');
  save.fuel = Math.min(tankSize(), save.fuel + q.amount);
  finishFuelRoute();
  updateHUD();
  renderFuelStation();
  persist();
  tone('fuel');
  notify(q.amount.toFixed(1) + ' L 충전 · ' + q.cost + ' 동전 결제');
  return true;
}
