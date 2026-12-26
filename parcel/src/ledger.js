const categories = ['배달', '주유', '정비', '장비', '차량', '마을', '특별'];
function settle(amount, category) {
  if (!Number.isInteger(amount) || !categories.includes(category) || save.coins + amount < 0)
    return false;
  if (!amount) return true;
  save.coins += amount;
  save.ledger ??= [];
  save.ledger.unshift({ amount, category, day: save.day });
  save.ledger.length = Math.min(save.ledger.length, 120);
  return true;
}
function readAccounts(n) {
  n.damage = Number.isInteger(n.damage) ? THREE.MathUtils.clamp(n.damage, 0, 8) : 0;
  n.ledger = (Array.isArray(n.ledger) ? n.ledger : [])
    .filter(
      (v) =>
        v &&
        categories.includes(v.category) &&
        Number.isSafeInteger(v.amount) &&
        Math.abs(v.amount) <= 1000000 &&
        Number.isInteger(v.day) &&
        v.day > 0 &&
        v.day <= n.day,
    )
    .slice(0, 120)
    .map(({ amount, category, day }) => ({ amount, category, day }));
}
function priceToday(day = save.day) {
  return [2, 1.8, 2.2, 2, 1.9, 2.1][(day - 1) % 6];
}
function accounts() {
  const rows = save.ledger || [],
    today = rows.filter((r) => r.day === save.day);
  const income = today.reduce((n, r) => n + Math.max(0, r.amount), 0),
    expense = today.reduce((n, r) => n - Math.min(0, r.amount), 0);
  return (
    '<details id="accounts"><summary>오늘 수입 +' +
    income +
    ' · 지출 −' +
    expense +
    ' · 잔액 ' +
    save.coins +
    '</summary><p>주유 1 L당 ' +
    priceToday() +
    ' 동전 · 수리비 ' +
    (save.damage || 0) * 5 +
    ' 동전</p><div style="max-height:145px;overflow:auto">' +
    (rows
      .map(
        (r) =>
          '<div class="milestone">' +
          r.day +
          '일 · ' +
          r.category +
          '<b>' +
          (r.amount > 0 ? '+' : '') +
          r.amount +
          '</b></div>',
      )
      .join('') || '아직 거래 내역이 없어요.') +
    '</div></details>'
  );
}
let lastDent = -10;
function dent(impact) {
  if (impact < 3 || simTime - lastDent < 1) return;
  lastDent = simTime;
  save.damage = Math.min(8, (save.damage || 0) + 1);
  notify('차량 손상 · 최고 속도 −' + save.damage * 2 + '% · 우체국 차고에서 수리');
}
function repair() {
  if (
    !save.damage ||
    !running ||
    gameOver ||
    $('#garage').classList.contains('hidden') ||
    planarDistance(car.position, spot('post').zone) > 2.75 ||
    !settle(-5 * save.damage, '정비')
  )
    return false;
  save.damage = 0;
  persist();
  openGarage();
  updateHUD();
  tone('coin');
  return true;
}
