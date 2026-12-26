const contractKinds = {
  aid: ['긴급 구호', '수령 후 120초 이내 +30 · 늦어도 전달 가능', 120, 30],
  standard: ['일반', '시간 제한 없이 안전하게 도착하세요'],
  fresh: ['신선', '수령 후 90초 안에 도착하면 +10', 90, 10],
  express: ['급행', '수령 후 60초 안에 도착하면 +18', 60, 18],
  fragile: ['취급 주의', '강한 충돌 없이 도착하면 +14'],
  bulk: ['대형', '두 칸을 비워 두세요 · 운송료 +16'],
  night: ['야간', '저녁 6시부터 새벽 6시 사이 도착 +20'],
  secret: ['비밀 편지', '수령하면 편지에 숨겨진 주소가 보여요 · +10'],
  tour: ['경유', '빵집을 들러 피크닉 빵도 실어 주세요 · +22'],
  festival: ['축제', '세 가게에서 모아 한 번에 배달해 보세요'],
};
function pendingStory(n) {
  if (n.mainDone >= 15) return [];
  if (n.mainDone >= 9 && n.mainDone < 12)
    return [9, 10, 11].filter((i) => !n.completed.includes(i));
  return [n.mainDone];
}
function contractFor(o) {
  if (rescue(o)) return 'aid';
  if (fairInfo(o)) return o.item === seasons[1][4] ? 'fresh' : 'standard';
  // The four calendar events rotate independently from the story.
  if (!o.main) {
    const specialty = { 14: 'fresh', 15: 'bulk', 16: 'fragile', 17: 'fragile', 18: 'bulk' }[
      goods.indexOf(o.item)
    ];
    if (specialty) return specialty;
  }
  if (o.main)
    return [9, 10, 11].includes(o.mainIndex)
      ? 'festival'
      : { 2: 'bulk', 4: 'fragile', 8: 'fragile' }[o.mainIndex] || 'standard';
  if (o.from === 'post' && o.to === 'lighthouse') return 'night';
  if (o.from === 'post' && o.to === 'meadow') return 'tour';
  if (o.from === 'home9' && o.to === 'post') return 'secret';
  return (
    [
      'fresh',
      'standard',
      'express',
      'standard',
      'standard',
      'fresh',
      'fragile',
      'standard',
      'fragile',
      'bulk',
    ][goods.indexOf(o.item)] || 'standard'
  );
}
function configureContract(o) {
  o.kind = contractFor(o);
  o.slots = o.kind === 'bulk' ? 2 : 1;
  return o;
}
function fitsParcel(o) {
  return cargoSlots() + (o.slots || 1) <= save.capacity;
}
function isNightShift(t) {
  return t >= 0.75 || t < 0.25;
}
function deliveryStop(o) {
  return o.kind === 'tour' && !o.visited ? 'bakery' : o.to;
}
function extraPay(o) {
  const rule = contractKinds[o.kind] || contractKinds.standard;
  if (rule[2]) return o.age <= rule[2] ? rule[3] : 0;
  return (
    {
      fragile: o.damaged ? 0 : 14,
      bulk: 16,
      night: isNightShift(gameTime) ? 20 : 0,
      secret: 10,
      tour: o.visited ? 22 : 0,
      festival:
        cargoSlots() >= 2 &&
        orders.some((q) => q !== o && q.kind === 'festival' && q.state === 'cargo')
          ? 12
          : 0,
    }[o.kind] || 0
  );
}
function refreshContracts() {
  for (const o of orders) {
    const el = document.getElementById('condition-' + o.id);
    if (!el) continue;
    const [label, desc, limit] = contractKinds[o.kind] || contractKinds.standard;
    let info = desc;
    if (o.state === 'cargo') {
      if (limit)
        info = extraPay(o)
          ? '보너스 남은 시간 ' + Math.ceil(limit - o.age) + '초 · +' + extraPay(o)
          : '기본 보상으로 배달 가능';
      if (o.damaged) info = '포장 손상 · 기본 보상으로 배달 가능';
      if (o.kind === 'tour')
        info = o.visited ? '빵 수령 완료 · 초원으로 출발' : '경유지 · 빵집에 정차하세요';
      if (o.kind === 'secret') info = '봉투 안의 주소는 우체국이에요';
    }
    const text = label + ' · ' + info;
    if (el.textContent !== text) el.textContent = text;
  }
}
function refreshNightShift() {
  if (!isNightShift(gameTime)) {
    orders = orders.filter((o) => o.kind !== 'night' || o.state !== 'new');
  } else if (save.chapter >= 3 && !orders.some((o) => o.kind === 'night')) {
    orders.push(
      configureContract({
        id: nextOrderId++,
        main: false,
        from: 'post',
        to: 'lighthouse',
        item: '야간 당직자의 따뜻한 수프',
        person: 5,
        age: 0,
        state: 'new',
        tip: 38,
      }),
    );
  }
}
