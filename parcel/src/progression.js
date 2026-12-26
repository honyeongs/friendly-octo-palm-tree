// Progress belongs to this run. Paid equipment and post office fixtures survive a crash.
function tankSize(state = save) {
  return state.tank ? 85 : FUEL_CAPACITY;
}
function normaliseProgress(n) {
  for (const k of ['economy', 'tank', 'tires', 'brakes']) n[k] = n[k] === true;
  n.officeLevel = [1, 2].includes(n.officeLevel) ? n.officeLevel : 0;
  const bounded = (v) => (Number.isSafeInteger(v) ? Math.min(100000, Math.max(0, v)) : 0);
  n.friends = people.map((_, i) => bounded(n.friends?.[i]));
  n.explored = spots
    .filter((s) => Array.isArray(n.explored) && n.explored.includes(s.id) && s.unlock <= n.chapter)
    .map((s) => s.id);
  n.stamps = scene.userData.outerDistrictIds.filter(
    (id) => n.mainDone >= 15 && Array.isArray(n.stamps) && n.stamps.includes(id),
  );
  n.rounds = bounded(n.rounds);
  n.precise = bounded(n.precise);
  n.intact = bounded(n.intact);
  n.nightRuns = bounded(n.nightRuns);
}
function reputation() {
  const total = save.mainDone + save.regularDone;
  return total >= 30 ? 3 : total >= 15 ? 2 : total >= 5 ? 1 : 0;
}
function milestones() {
  return [
    ['첫 인사', '첫 배달', save.mainDone + save.regularDone, 1],
    ['금손 기사', '정밀 주차', save.precise, 5],
    ['조심조심', '깨지기 쉬운 물품 무사 배달', save.intact, 3],
    ['달빛 우편', '야간 보너스', save.nightRuns, 3],
    [
      '일곱 친구',
      '모든 주민에게 세 번씩 배달',
      (save.friends || []).filter((n) => n >= 3).length,
      7,
    ],
    ['섬 탐험가', '정차 구역 방문', (save.explored || []).length, spots.length],
    ['우체국장', '주요 이야기', save.mainDone, 15],
    ['섬 일주', '엔딩 이후 외곽 6곳 배달', save.rounds, 1],
  ];
}
function visitPlace(s) {
  if (!s || Math.abs(speed) > 0.12) return;
  save.explored ??= [];
  if (save.explored.includes(s.id)) return;
  save.explored = [...save.explored, s.id];
  if (!serviceOrder() && scene.userData.outerDistrictIds.includes(s.id))
    notify('새로운 장소 · ' + s.name);
}
function recordDelivery(o, parking, extra) {
  const earned = milestones().map(([, , v, n]) => v >= n);
  save.friends ??= people.map(() => 0);
  save.stamps ??= [];
  const i = o.person || 0,
    known = save.friends[i] || 0;
  save.friends[i] = known + 1;
  if (parking) save.precise = (save.precise || 0) + 1;
  if (o.kind === 'fragile' && !o.damaged) save.intact = (save.intact || 0) + 1;
  if (o.kind === 'night' && extra) save.nightRuns = (save.nightRuns || 0) + 1;
  let tip = (known >= 5 ? 5 : known >= 3 ? 3 : 0) + reputation() * 2;
  let round = false;
  if (
    !o.main &&
    save.mainDone === 15 &&
    scene.userData.outerDistrictIds.includes(o.to) &&
    !save.stamps.includes(o.to)
  ) {
    save.stamps.push(o.to);
    if (save.stamps.length === 6) {
      save.stamps = [];
      save.rounds = (save.rounds || 0) + 1;
      tip += 120;
      round = true;
    }
  }
  return { tip, round, earned };
}
function showMilestones(progress) {
  const titles = milestones()
    .filter(([, , v, n], i) => !progress.earned[i] && v >= n)
    .map((m) => m[0]);
  if (titles.length) return ' · 도장 획득 ' + titles.join(', ');
  return progress.round ? ' · 섬 일주 성공!' : '';
}
function tourOffer(pool) {
  if (save.mainDone !== 15) return;
  const missing = scene.userData.outerDistrictIds.filter((id) => !save.stamps?.includes(id));
  if (orders.some((o) => !o.main && o.state === 'new' && missing.includes(o.to))) return;
  return pool.find((p) => missing.includes(p[1]) && !orders.some((o) => o.to === p[1]));
}
function renderJournal() {
  let journal = $('#journal');
  if (!journal) {
    journal = document.createElement('section');
    journal.id = 'journal';
    $('#pause .modalCard h2').after(journal);
  }
  const level = reputation(),
    rank = ['견습', '동네 배달부', '섬 우편지기', '배달 명인'][level];
  const stamps = milestones();
  const visits = save.explored || [];
  journal.innerHTML =
    '<p>' +
    seasons[seasonIndex()][0] +
    ' · ' +
    seasons[seasonIndex()][1] +
    ' · 다음 계절까지 ' +
    (3 - ((save.day - 1) % 3)) +
    '일' +
    (winter() ? ' · 눈길 제동 주의' : '') +
    '</p>' +
    rangeText() +
    accounts() +
    album() +
    '<strong>' +
    rank +
    ' · 평판 ' +
    level +
    '/3</strong><p>배달 ' +
    (save.mainDone + save.regularDone) +
    '건 · ' +
    (level === 3
      ? '최고 등급'
      : '다음 등급까지 ' + ([5, 15, 30][level] - save.mainDone - save.regularDone) + '건') +
    ' · 매번 +' +
    2 * level +
    ' 동전</p>' +
    (save.mainDone === 15
      ? '<div class="tourCard"><b>섬 일주 ' +
        (1 + (save.rounds || 0)) +
        '회차 · 완주 +120</b><p>외곽 여섯 곳에 한 번씩 배달하세요.</p>' +
        scene.userData.outerDistrictIds
          .map(
            (id) =>
              '<span class="' +
              (save.stamps?.includes(id) ? 'inked' : '') +
              '">' +
              spot(id).name +
              '</span>',
          )
          .join('') +
        '</div>'
      : '') +
    '<details><summary>배달 수첩 · 도장 ' +
    stamps.filter(([, , v, n]) => v >= n).length +
    '/' +
    stamps.length +
    '</summary>' +
    stamps
      .map(
        ([title, desc, v, n]) =>
          '<div class="milestone"><b>' +
          (v >= n ? '✓ ' : '') +
          title +
          '</b><small>' +
          desc +
          ' ' +
          Math.min(v || 0, n) +
          '/' +
          n +
          '</small></div>',
      )
      .join('') +
    '</details>' +
    '<details><summary>이웃과의 친밀도</summary><p>같은 주민에게 3회 배달하면 다음부터 +3, 5회 배달하면 다음부터 +5 동전</p>' +
    people
      .map(
        ([name], i) =>
          '<div class="milestone"><b>' +
          name +
          '</b><span>' +
          '♥'.repeat(Math.min(save.friends?.[i] || 0, 5)) +
          ' ' +
          (save.friends?.[i] || 0) +
          '회</span></div>',
      )
      .join('') +
    '</details>' +
    '<details><summary>방문한 장소 ' +
    visits.length +
    '/' +
    spots.length +
    '</summary><p>각 장소의 원 안에 정차하면 기록돼요.</p>' +
    spots
      .map(
        (s) =>
          '<span class="' +
          (visits.includes(s.id) ? 'inked' : '') +
          '">' +
          (s.unlock <= save.chapter ? s.name : '잠김') +
          '</span>',
      )
      .join('') +
    '</details>';
}
