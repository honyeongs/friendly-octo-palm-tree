let signalSide = 0,
  signalUntil = 0,
  reverseView = false;
const roadInk = [];
function setupDash() {
  $('#hud').insertAdjacentHTML(
    'beforeend',
    '<div id="dash"><button id="radarBtn" aria-label="전체 지도"><canvas id="radar" width="300" height="300"></canvas></button><div id="signals"><button aria-label="좌측 방향지시등">◀</button><button aria-label="우측 방향지시등">▶</button></div></div><div id="hazard" role="status" hidden></div>',
  );
  $('#radarBtn').onclick = toggleMap;
  $$('#signals button').forEach((b, i) => (b.onclick = () => toggleSignal(i ? -1 : 1)));
  for (const c of roadCurves)
    roadInk.push([c.getSpacedPoints(Math.ceil(c.getLength() / 2)), c.userData.width]);
}
function toggleSignal(side) {
  if (!running || paused || mapOpen) return;
  signalSide = signalSide === side ? 0 : side;
  signalUntil = simTime + 7;
}
function safetyHint() {
  if (Math.abs(speed) < 0.15) return '';
  const sign = Math.sign(speed),
    range = 4 + Math.abs(speed) * 1.15;
  const ahead = (p, w) => {
    const x = p.x - car.position.x,
      z = p.z - car.position.z,
      d = (x * Math.sin(yaw) + z * Math.cos(yaw)) * sign;
    return d > 0 && d < range && Math.abs(x * Math.cos(yaw) - z * Math.sin(yaw)) < w;
  };
  if (residents.some((r) => r.visible && ahead(r.position, 3))) return '⚠ 보행자 주의 · 제동';
  if (traffic.some((v) => ahead(v.position, 3.5))) return '⚠ 차량 접근 · 감속';
  if (
    !canDrive(
      car.position.x + Math.sin(yaw) * range * sign * 0.6,
      car.position.z + Math.cos(yaw) * range * sign * 0.6,
    )
  )
    return '⚠ 장애물 주의';
  return '';
}
function drawDash() {
  if (!running || gameOver) return;
  const ctx = $('#radar').getContext('2d'),
    p = car.position;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#5aabb7';
  ctx.fillRect(0, 0, 300, 300);
  ctx.save();
  ctx.translate(150, 150);
  ctx.rotate(yaw);
  ctx.scale(-4, -4);
  ctx.translate(-p.x, -p.z);
  ctx.fillStyle = '#88b299';
  ctx.beginPath();
  ctx.ellipse(WORLD.x, WORLD.z, WORLD.rx, WORLD.rz, 0, 0, Math.PI * 2);
  ctx.fill();
  function line(points, width, color) {
    ctx.beginPath();
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.lineJoin = ctx.lineCap = 'round';
    for (const v of points) ctx.lineTo(v.x, v.z);
    ctx.stroke();
  }
  function dot(v, r, c) {
    ctx.beginPath();
    ctx.arc(v.x, v.z, r, 0, 7);
    ctx.fillStyle = c;
    ctx.fill();
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 0.55;
    ctx.stroke();
  }
  for (const [pts, width] of roadInk) line(pts, width, '#f7e4bd');
  line(creekSamples, creekWidth, '#58a6be');
  line(
    [
      { x: 17, z: -18 },
      { x: 17, z: -8 },
    ],
    7,
    save.chapter >= 2 ? '#ebc496' : '#b95841',
  );
  line(routePoints, 1.6, '#12645a');
  for (const s of spots)
    if (s.id === routeTarget || (s.id === 'fuel' && save.chapter >= 2))
      dot(s.zone, 2.4, s.id === routeTarget ? '#ee7036' : '#dcac20');
  for (const v of traffic) dot(v.position, 1.65, '#3d6598');
  for (const r of residents) if (r.visible) dot(r.position, 1, '#ad3942');
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(150, 131);
  ctx.lineTo(163, 165);
  ctx.lineTo(150, 159);
  ctx.lineTo(137, 165);
  ctx.closePath();
  ctx.fillStyle = '#213f44';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'white';
  ctx.stroke();
  const hint = safetyHint() || (reverseView ? '후진 · 뒤쪽 시야' : '');
  $('#hazard').hidden = !hint;
  if ($('#hazard').textContent !== hint) $('#hazard').textContent = hint;
  if (simTime >= signalUntil) signalSide = 0;
  $$('#signals button').forEach((b, i) =>
    b.setAttribute('aria-pressed', String(signalSide === (i ? -1 : 1))),
  );
}
function resetDashboard() {
  signalSide = 0;
  reverseView = false;
  $('#hazard').hidden = true;
}
function cameraGear() {
  const next = !iso && (speed < -0.55 || (reverseView && speed < -0.08));
  if (next !== reverseView) {
    cameraHeading = yaw;
    reverseView = next;
    return true;
  }
  return false;
}
