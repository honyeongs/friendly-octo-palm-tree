let training = false,
  lesson = 0;
const prefersCalm = matchMedia('(prefers-reduced-motion: reduce)');
function calmView() {
  return !!save.calm || prefersCalm.matches;
}
function syncOptions() {
  for (const key of ['contrast', 'calm', 'largePrint']) {
    document.body.classList.toggle(key, !!save[key]);
    const el = $('#' + key);
    if (el) el.checked = !!save[key];
  }
}
function startLessons() {
  if (running && !training) return;
  training = true;
  lesson = 0;
  const { volume, camSense, quality, largePrint, contrast, calm } = save;
  save = {
    ...defaults,
    volume,
    camSense,
    quality,
    largePrint,
    contrast,
    calm,
    introSeen: true,
    completed: [],
    orders: [],
    deliveryLog: [],
  };
  document.body.classList.add('training');
  applySave();
  spawnOrders();
  startGame();
  const o = orders.find((o) => o.main);
  accept(o.id);
  updateLesson();
  updateNavigation();
  $('#gameOver .warningNote').textContent = '연습을 종료해도 본편의 진행 상황은 그대로예요.';
  $('#gameOver small').textContent = '다시 연습하거나 타이틀에서 본편을 시작하세요.';
  $('#gameOverRestart').textContent = '다시 연습하기';
  $('#gameOverRestart').onclick = startLessons;
  $('#titleBtn').textContent = '연습 종료 · 타이틀로';
  $('#gameOverTitle').onclick =
    $('#titleBtn').onclick =
    $('#endLessons').onclick =
      () => location.reload();
}
function updateLesson() {
  if (!training) return;
  if (!lesson && Math.abs(speed) > 1) lesson = 1;
  if (lesson === 1 && Math.abs(speed) < 0.12) lesson = 2;
  const bread = orders.find((o) => o.mainIndex === 0);
  if (bread?.state === 'cargo') lesson = 3;
  if (save.mainDone) lesson = 4;
  const message = [
    'W 또는 ▲로 출발 · A와 D로 조향',
    'Space 또는 ■을 눌러 멈추기',
    '안내선을 따라 빵집 원 안에서 정차',
    '빵을 실었어요 · 첫 배달지 원 안에서 정차',
    '첫 배달 성공! 연습 종료 후 본편을 시작하세요',
  ][lesson];
  const el = $('#lessonCue');
  if (el.textContent !== message) el.textContent = message;
}
function setupLessons() {
  $('#start').insertAdjacentHTML('beforebegin', '<button id="practice">운전 연습</button>');
  $('#practice').onclick = startLessons;
  $('#practice').title = '첫 배달 연습 · 본편에 저장되지 않습니다';
  $('#practice').textContent = '운전 연습 · 저장 안 함';
  $('#hud').insertAdjacentHTML(
    'beforeend',
    '<div id="lesson"><span id="lessonCue" role="status"></span><button id="endLessons">연습 종료</button></div>',
  );
  $('#pause .modalCard h2').after(Object.assign(document.createElement('div'), { id: 'options' }));
  for (const [key, title] of [
    ['contrast', '고대비'],
    ['largePrint', '큰 글씨'],
    ['calm', '화면 움직임 줄이기'],
  ]) {
    const label = document.createElement('label'),
      input = document.createElement('input');
    input.id = key;
    input.type = 'checkbox';
    input.onchange = () => {
      save[key] = input.checked;
      syncOptions();
      persist();
    };
    label.append(input, title);
    $('#options').append(label);
  }
  syncOptions();
  $('#notice').setAttribute('role', 'status');
  $('#hazard').setAttribute('role', 'alert');
}
function rangeText() {
  const flat = Math.floor(save.fuel / (FUEL_PER_METRE * (save.economy ? 0.8 : 1)));
  let estimate = '다리 수리 후 주유 가능';
  if (save.chapter >= 2) {
    const cost = forecastFuel(findRoadRoute(car.position, spot('fuel').zone));
    estimate = Number.isFinite(cost)
      ? '주유소까지 약 ' +
        cost.toFixed(1) +
        ' L · ' +
        (save.fuel <= cost ? '연료 부족' : save.fuel - cost < 4 ? '잔량 주의' : '도착 가능')
      : '주유소 경로 확인 필요';
  }
  return '<p id="rangeText">평지 예상 주행 거리 ' + flat + ' m<br>' + estimate + '</p>';
}
function tripSummary() {
  const nearest = spots.reduce((a, b) =>
    planarDistance(a.zone, car.position) < planarDistance(b.zone, car.position) ? a : b,
  );
  return (
    ' ' +
    save.day +
    '일째 · ' +
    nearest.name +
    ' 부근 · ' +
    Math.round(Math.abs(speed) * 3.6) +
    ' km/h · 배달 ' +
    (save.mainDone + save.regularDone) +
    '건 · ' +
    save.coins +
    ' 동전'
  );
}
