function makeMarker() {
  spots.forEach((s) => {
    const apron = mesh(new THREE.PlaneGeometry(5.8, 5.4), mat(0xd6cbb5), false);
    apron.rotation.x = -Math.PI / 2;
    placeOnGround(apron, s.zone.x, s.zone.z, 0.055);
    scene.add(apron);
    for (const side of [-1, 1])
      for (const z of [-1.9, 0, 1.9]) {
        const dash = mesh(new THREE.PlaneGeometry(0.12, 0.65), mat(C.cream), false);
        dash.rotation.x = -Math.PI / 2;
        placeOnGround(dash, s.zone.x + side * 2.45, s.zone.z + z, 0.061);
        scene.add(dash);
      }
    const paint = flatSign(s.id === 'fuel' ? '⛽ 주유 정차' : '배달 정차', 2, 0.35);
    paint.rotation.x = -Math.PI / 2;
    placeOnGround(paint, s.zone.x, s.zone.z + 2, 0.063);
    scene.add(paint);
    const g = new THREE.Group();
    const ring = mesh(
      new THREE.RingGeometry(2.63, 2.96, 48),
      new THREE.MeshBasicMaterial({ color: 0x205b91, side: THREE.DoubleSide }),
      false,
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.125;
    g.add(ring);
    const icon = labelSprite('정차 · 배달', 2.4);
    icon.position.y = 0.9;
    g.add(icon);
    const shaft = mesh(
      new THREE.CylinderGeometry(0.5, 1.8, 15, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: C.yellow,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      false,
    );
    shaft.position.y = 7.5;
    g.add(shaft);
    const edge = mesh(
      new THREE.RingGeometry(2.52, 3.08, 48),
      new THREE.MeshBasicMaterial({ color: 0xfffcf0, side: THREE.DoubleSide }),
      false,
    );
    edge.rotation.x = -Math.PI / 2;
    edge.position.y = 0.12;
    g.add(edge);
    const center = flatSign('P · 정차', 1.75, 0.45);
    center.rotation.x = -Math.PI / 2;
    center.position.set(0, 0.13, 0);
    g.add(center);
    placeOnGround(g, s.zone.x, s.zone.z);
    g.visible = false;
    scene.add(g);
    zoneMarkers.set(s.id, g);
  });
  marker = new THREE.Group();
}
function setupExpandedHUD() {
  const fuel = document.createElement('span');
  fuel.id = 'fuelPill';
  fuel.className = 'pill';
  fuel.innerHTML =
    '⛽ <b id="fuel">60.0 / 60 L</b><meter id="fuelMeter" min="0" max="60" value="60" aria-label="남은 연료"></meter>';
  $('.topbar').append(fuel);
  const button = document.createElement('button');
  button.id = 'fuelNavBtn';
  button.textContent = '주유소 안내';
  $('#quickActions').prepend(button);
  const interaction = document.createElement('button');
  interaction.id = 'touchInteract';
  interaction.textContent = '차고 / 주유 · E';
  interaction.setAttribute('aria-label', '차고 및 주유소 상호작용');
  $('#touchDrive').append(interaction);
  $('.titleNote').innerHTML =
    '숲길에서 천문대까지 · 배달 차량 3종 · 낮과 밤의 주문<br>주민 충돌 / 연료 고갈 시 게임 오버<br><span class="warningNote">미션 내역·동전·물품 초기화</span> · 진행 자동 저장';
  $('#help').innerHTML =
    'WASD / 방향키 · 운전　Space · 브레이크<br>E · 차고 / 주유소　Q/R · 좌우 신호　H · 경적　C · 시점　M · 지도<br>오르막: 감속·연료 소비 증가 · ⛽ 주유 단가 매일 변동<br>⚠ 주민 충돌 / 연료 고갈: 미션·동전 초기화';
  const log = document.createElement('details');
  log.innerHTML = '<summary>배달 내역 보기</summary><div id="deliveryLog"></div>';
  $('#pause .modalCard').append(log);
  const legend = document.createElement('p');
  legend.className = 'mapLegend';
  legend.textContent =
    '내 차 ▲　안내 경로 ┄　⛽ 정상 주유소　🔒 미개방　·　지도를 누르면 확대됩니다';
  $('#map').insertBefore(legend, $('.mapGrid'));
}
function showLetter(i) {
  const s = story[i];
  $('#letterFrom').textContent = i + 1 + '장 · ' + s.title;
  $('#letterText').innerHTML =
    '<b>' +
    s.from +
    '</b><br><br>' +
    s.text +
    '<br><br>✨ ' +
    s.unlock +
    (i === 0
      ? '<br><br>① 오른쪽 주요 주문의 수락하기를 눌러요.<br>② 안내선을 따라 빵집 앞 정차 구역으로 가요.<br>③ 브레이크로 완전히 멈추면 물품이 실려요.<br>④ 목적지에서도 정차하면 배달 완료!<br><small>WASD / 방향키 · 운전, Space · 브레이크<br>터치 화면에서는 아래 운전 버튼을 사용해요.<br>⚠ 주민과 충돌하면 게임 오버입니다.</small>'
      : '');
  setModal('letter');
}
function confetti() {
  for (let i = 0; i < 28; i++)
    spawnParticle(
      car.position.x,
      3,
      car.position.z,
      [C.rose, C.yellow, C.peach, C.mint][i % 4],
      2.5,
    );
}
function addEvents() {
  addEventListener('keydown', (e) => {
    if (e.target.matches('input,select,textarea') && e.code !== 'Escape') return;
    if (
      running &&
      !paused &&
      ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)
    )
      e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Escape') {
      togglePause();
      return;
    }
    if (!running || paused) return;
    if (e.code === 'KeyM') {
      toggleMap();
      return;
    }
    if (mapOpen) return;
    keys[e.code] = true;
    if (e.code === 'KeyF') toggleWalking();
    if (e.code === 'KeyE') interact();
    if (e.code === 'KeyQ' || e.code === 'KeyR') toggleSignal(e.code === 'KeyQ' ? 1 : -1);
    if (e.code === 'KeyH') tone('horn');
    if (e.code === 'KeyC') {
      iso = !iso;
      persist();
      notify(iso ? '아이소메트릭 카메라' : '추적 카메라');
    }
  });
  addEventListener('keyup', (e) => (keys[e.code] = false));
  addEventListener('blur', () => {
    keys = {};
    if (running && !paused) setModal('pause');
  });
  addEventListener('resize', () => {
    frameRequested = true;
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
  });
  $('#start').onclick = startGame;
  $('#pauseBtn').onclick = togglePause;
  $('#mapBtn').onclick = toggleMap;
  $('#cameraBtn').onclick = () => {
    if (running && !paused && !mapOpen) {
      iso = !iso;
      persist();
    }
  };
  $('#phoneToggle').onclick = () => {
    const phone = $('.phone'),
      compact = phone.classList.toggle('compact');
    $('#phoneToggle').textContent = compact ? '주문' : '접기';
    $('#phoneToggle').setAttribute('aria-expanded', String(!compact));
  };
  for (const button of $$('[data-drive]')) {
    button.onpointerdown = (e) => {
      if (!running || paused || mapOpen) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      keys[button.dataset.drive] = true;
    };
    button.onpointerup =
      button.onpointercancel =
      button.onlostpointercapture =
        () => {
          keys[button.dataset.drive] = false;
        };
  }
  $('#touchHorn').onclick = () => tone('horn');
  $('#rescueBtn').onclick = () => {
    recoverVehicle();
    setModal(null);
  };
  $('#exportBtn').onclick = exportSave;
  $('#importBtn').onclick = () => $('#saveFile').click();
  $('#saveFile').onchange = importSave;
  $('#gameOverRestart').onclick = restartDrive;
  $('#gameOverTitle').onclick = () => {
    resetCrash();
    spawnOrders();
    $('#titleBtn').onclick();
    $('#start').textContent = '배달 시작하기';
  };
  $('#fuelFive').onclick = () => refuel(5);
  $('#fuelTen').onclick = () => refuel(10);
  $('#fuelFull').onclick = () => refuel(tankSize());
  $('#fuelClose').onclick = () => {
    finishFuelRoute();
    setModal(null);
    persist();
  };
  $('#fuelNavBtn').onclick = beginFuelRoute;
  $('#touchInteract').onclick = () => {
    if (!running || paused || mapOpen) return;
    if (Math.abs(speed) > 0.12) {
      notify('브레이크를 밟고 완전히 정차한 뒤 눌러 주세요.');
      return;
    }
    interact();
  };
  addEventListener('visibilitychange', () => {
    if (document.hidden && !releaseTestDriving) {
      keys = {};
      persist();
      if (running && !paused) setModal('pause');
    }
  });
  $('#resume').onclick = () => setModal(null);
  $('#saveBtn').onclick = () => {
    if (persist()) notify('진행 상황을 저장했어요');
    else notify('저장하지 못했어요. 저장 파일을 내려받아 주세요.');
  };
  $('#titleBtn').onclick = () => {
    persist();
    boardVan();
    running = false;
    speed = steer = 0;
    setModal(null);
    $('#hud').classList.add('hidden');
    $('#title').classList.remove('hidden');
    $('#title').inert = false;
    $('#start').textContent = '이어서 배달하기';
    $('#start').focus({ preventScroll: true });
  };
  $('#garageBtn').onclick = () => {
    if (!running || paused) return;
    if (nearSpot?.id === 'post' && Math.abs(speed) < 0.12) openGarage();
    else {
      selectedId = 'garage';
      updateMarker();
      notify('우체국 앞 정차 구역에서 E를 눌러 차고에 들어가세요');
    }
  };
  $('#garageClose').onclick = () => {
    if (selectedId === 'garage') {
      selectedId = null;
      routeTarget = '';
      updateMarker();
      updateNavigation();
      persist();
    }
    setModal(null);
  };
  $('#letterNext').onclick = () => setModal(null);
  $('.mapClose').onclick = toggleMap;
  $('#volume').oninput = (e) => {
    save.volume = +e.target.value;
    syncAudio();
    persist();
  };
  $('#quality').onchange = (e) => {
    save.quality = e.target.value;
    setQuality();
    persist();
  };
  $('#camSense').oninput = (e) => {
    save.camSense = +e.target.value;
    persist();
  };
  $('#resetSave').onclick = () => {
    if (confirm('현재 배달 진행을 지우고 처음부터 시작할까요?')) {
      save = { ...defaults, completed: [], orders: [] };
      orders = [];
      car.position.set(-32, 0, 34);
      yaw = 2.53;
      gameTime = 0.29;
      selectedId = null;
      if (persist()) location.reload();
      else notify('초기화 내용을 저장하지 못했어요. 파일로 백업한 뒤 다시 시도해 주세요.');
    }
  };
  addEventListener('pagehide', () => persist());
  setInterval(() => {
    if (running) persist();
  }, 10000);
}
function startGame() {
  running = true;
  setModal(null);
  if (audio?.state === 'suspended') audio.resume().catch(() => {});
  $('#title').classList.add('hidden');
  $('#title').inert = true;
  $('#hud').classList.remove('hidden');
  $('#hud').inert = false;
  if (innerWidth <= 760) {
    $('.phone').classList.add('compact');
    $('#phoneToggle').textContent = '주문';
    $('#phoneToggle').setAttribute('aria-expanded', 'false');
  }
  cameraHeading = yaw;
  cameraLift = 0;
  const focus = car.position.clone().add(new THREE.Vector3(0, 1.9, 0)),
    desired = car.position
      .clone()
      .add(
        iso
          ? new THREE.Vector3(-23, 29, 25)
          : new THREE.Vector3(-Math.sin(yaw) * 15, 11, -Math.cos(yaw) * 15),
      );
  camera.position.copy(safeCameraPosition(focus, desired));
  drawDash();
  initAudio();
  if (save.fuel <= 0) {
    endDrive('fuel');
    return;
  }
  if (save.mainDone === 0 && !save.introSeen) {
    save.introSeen = true;
    showLetter(0);
    $('#letterText').insertAdjacentHTML(
      'beforeend',
      '<br><br><b>⛽ 출발 연료 ' +
        tankSize() +
        ' L · 주유 단가 매일 변동</b><br>다리 수리 후 강 건너 정상 주유소에서 충전하세요. 주유소 안내 버튼으로 경로를 볼 수 있어요.<br><small class="warningNote">주민 충돌 / 연료 고갈 시 미션 내역·동전·물품이 초기화됩니다.</small>',
    );
  }
  if (!orders.some((o) => o.state !== 'new'))
    notify(
      save.mainDone === 15
        ? '이웃의 새 주문을 펼쳐 자유롭게 배달해 보세요'
        : '주요 주문을 수락하고 흰 테두리 안내선을 따라가세요',
    );
  $('#help').classList.remove('hidden');
  setTimeout(() => $('#help').classList.add('hidden'), 15000);
}
function togglePause() {
  if (!running || gameOver) return;
  if (mapOpen) {
    toggleMap();
    return;
  }
  if (paused && !$('#fuelStation').classList.contains('hidden')) return $('#fuelClose').click();
  if (paused && !$('#garage').classList.contains('hidden')) return $('#garageClose').click();
  setModal(paused ? null : 'pause');
}
function toggleMap() {
  if (!running || paused) return;
  mapOpen = !mapOpen;
  syncAudio();
  keys = {};
  $('#map').classList.toggle('hidden', !mapOpen);
  if (mapOpen) {
    updateNavigation();
    if (!routePoints.length) drawMap();
    $('.mapClose').focus({ preventScroll: true });
  }
}
function garageStock() {
  const office = save.officeLevel || 0;
  return [
    [
      'capacity',
      '적재 공간',
      save.capacity === 8 ? '8칸' : save.capacity === 3 ? '3 → 5칸' : '5 → 8칸',
      save.capacity === 3 ? 90 : 180,
      save.capacity === 8,
    ],
    ['engine', '엔진 튜닝', '최고 속도 +30%', 120, save.engine > 1],
    ['tank', '대용량 탱크', '연료 한도 60 → 85 L', 145, save.tank],
    ['economy', '절약형 연료 펌프', '연료 소비 20% 감소', 135, save.economy],
    ['tires', '전천후 타이어', '빗길과 흙길 접지력 향상', 80, save.tires],
    ['brakes', '강화 브레이크', '제동력 +35%', 75, save.brakes],
    ['paint', '복숭아색 페인트', '민트색과 자유롭게 교체', 45, save.hasPeach],
    ['rack', '꽃무늬 루프랙', '적재함 꽃 장식', 55, save.rack === 'flower'],
    ['horn', '새소리 경적', '맑은 지저귐', 40, save.horn === 'bird'],
    [
      'officeLevel',
      '우체국 ' + Math.min(office + 1, 2) + '단계',
      office ? '황동 시계탑 · 삼색 지붕과 깃발' : '꽃 화단 · 새 우편함',
      office ? 210 : 120,
      office === 2,
    ],
  ];
}
function openGarage() {
  if ($('#garage').classList.contains('hidden')) $('#garageScroll').scrollTop = 0;
  $('#garageItems').innerHTML = garageStock()
    .map(([k, a, b, c, owned]) => {
      const swap = k === 'paint' && owned;
      return (
        '<div class="shopItem"><b>' +
        a +
        '</b><br><small>' +
        b +
        '</small><button data-k="' +
        k +
        '" ' +
        (!swap && (owned || save.coins < c) ? 'disabled' : '') +
        '>' +
        (swap
          ? save.paint === 'mint'
            ? '복숭아색으로'
            : '민트색으로'
          : owned
            ? '보유 중'
            : c + ' 동전') +
        '</button></div>'
      );
    })
    .join('');
  $$('#garageItems button').forEach((b) => (b.onclick = () => buy(b.dataset.k)));
  if (save.damage) {
    const repairButton = document.createElement('button');
    repairButton.textContent =
      '차체 수리 · ' + save.damage * 5 + ' 동전 (속도 +' + save.damage * 2 + '%)';
    repairButton.disabled = save.coins < save.damage * 5;
    repairButton.onclick = repair;
    $('#garageItems').prepend(repairButton);
  }
  renderFleet();
  renderLoft();
  setModal('garage');
}
function buy(k) {
  const item = garageStock().find((item) => item[0] === k);
  if (!item) return false;
  const swap = k === 'paint' && item[4];
  if (item[4] && !swap) return false;
  const cost = swap ? 0 : item[3];
  if (save.coins < cost) {
    tone('no');
    return false;
  }
  settle(-cost, k === 'officeLevel' ? '마을' : '장비');
  if (k === 'capacity') save.capacity = save.capacity === 3 ? 5 : 8;
  else if (k === 'engine') save.engine = 1.3;
  else if (k === 'officeLevel') save.officeLevel = (save.officeLevel || 0) + 1;
  else if (k === 'paint') {
    save.hasPeach = true;
    save.paint = save.paint === 'peach' ? 'mint' : 'peach';
  } else save[k] = { rack: 'flower', horn: 'bird' }[k] || true;
  applyCosmetics();
  persist();
  tone('coin');
  openGarage();
  updateHUD();
  return true;
}

function updateHUD() {
  $('#coins').textContent = save.coins;
  const count = cargoSlots();
  $('#cargo').textContent =
    count + ' / ' + save.capacity + (count === save.capacity ? ' 🚐 가득 참' : '');
  $('#chapter').textContent = save.chapter + '장 · ' + save.mainDone + '/15';
  const mins = Math.floor(gameTime * 1440);
  $('#clock').textContent =
    String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
  updateFuelHUD();
  if ($('#deliveryLog'))
    $('#deliveryLog').innerHTML = save.deliveryLog.length
      ? save.deliveryLog
          .map(
            (o) =>
              '<div class="logLine">' +
              o.day +
              '일 · ' +
              escapeHTML(o.item) +
              ' → ' +
              escapeHTML(o.to) +
              '</div>',
          )
          .join('')
      : '아직 완료한 배달이 없어요.';
}
function escapeHTML(value) {
  return String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}

function notify(s) {
  const n = $('#notice');
  n.textContent = s;
  n.classList.remove('hidden');
  clearTimeout(n._t);
  n._t = setTimeout(() => n.classList.add('hidden'), 3200);
}
function bubble(s) {
  const b = document.createElement('div');
  b.className = 'bubble';
  b.textContent = s;
  document.body.append(b);
  setTimeout(() => b.remove(), 3500);
}
function setModal(id) {
  if (id === 'pause') renderJournal();
  if (gameOver && id !== 'gameOver') return;
  ['pause', 'garage', 'letter', 'gameOver', 'fuelStation'].forEach((x) => {
    $('#' + x).classList.toggle('hidden', x !== id);
    $('#' + x).inert = x !== id;
  });
  frameRequested = true;
  paused = !!id;
  keys = {};
  $('#hud').inert = !!id || !running;
  if (id && !$('#' + id).contains(document.activeElement)) {
    const focus = {
      garage: '#garageClose',
      pause: '#resume',
      letter: '#letterNext',
      fuelStation: '#fuelClose',
      gameOver: '#gameOverRestart',
    }[id];
    if (focus) $(focus).focus({ preventScroll: true });
  } else if (!id && running) renderer.domElement.focus({ preventScroll: true });
  if (id) {
    mapOpen = false;
    $('#map').classList.add('hidden');
  }
  syncAudio();
}
function setQuality() {
  frameRequested = true;
  const ratio = Math.min(
    devicePixelRatio,
    save.quality === 'high' ? 1.5 : save.quality === 'medium' ? 1.1 : 0.75,
  );
  renderer.setPixelRatio(ratio);
  composer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = save.quality !== 'low';
  composer.passes[1].enabled = save.quality !== 'low';
  if (flowerInstances) {
    flowerInstances.count = save.quality === 'low' ? 140 : 480;
    const stems = scene.getObjectByName('flowerStems');
    if (stems) stems.count = flowerInstances.count;
  }
  if (rainPoints) rainPoints.geometry.setDrawRange(0, save.quality === 'low' ? 150 : 650);
}
function drawMap() {
  const grid = $('.mapGrid');
  grid.innerHTML =
    '<canvas id="mapCanvas" role="img" aria-label="보들섬 도로와 배달 경로"></canvas>';
  const c = $('#mapCanvas');
  c.width = 900;
  grid.classList.remove('zoomed');
  grid.scrollTop = 0;
  grid.scrollLeft = 0;
  c.onclick = (e) => {
    const b = c.getBoundingClientRect(),
      x = (e.clientX - b.left) / b.width,
      y = (e.clientY - b.top) / b.height;
    const zoomed = grid.classList.toggle('zoomed');
    if (zoomed) {
      grid.scrollLeft = c.clientWidth * x - grid.clientWidth / 2;
      grid.scrollTop = c.clientHeight * y - grid.clientHeight / 2;
    } else {
      grid.scrollLeft = grid.scrollTop = 0;
    }
  };
  c.height = 620;
  const ctx = c.getContext('2d'),
    scale = 2.65,
    p = (x, z) => [450 + (x - WORLD.x) * scale, 310 + (z - WORLD.z) * scale];
  ctx.fillStyle = '#85bdc8';
  ctx.fillRect(0, 0, 900, 620);
  ctx.fillStyle = '#b5cd97';
  ctx.beginPath();
  ctx.ellipse(450, 310, WORLD.rx * scale, WORLD.rz * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  const [hx, hy] = p(79, -73);
  ctx.fillStyle = '#91b381';
  ctx.beginPath();
  ctx.ellipse(hx, hy, 95, 91, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4f6954';
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('솔바람 언덕 · 정상 12 m', hx, hy - 100);
  const [px, py] = p(86, 14);
  ctx.fillStyle = '#88ad74';
  ctx.beginPath();
  ctx.ellipse(px, py, 41, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#6bafbd';
  ctx.lineWidth = creekWidth * scale;
  ctx.beginPath();
  creekSamples.forEach((v, i) => {
    const [x, y] = p(v.x, v.z);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.stroke();
  ctx.strokeStyle = '#ead8b7';
  roadCurves.forEach((curve) => {
    ctx.lineWidth = curve.userData.width * scale;
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const v = curve.getPoint(i / 140);
      const [x, y] = p(v.x, v.z);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
  });
  ctx.strokeStyle = '#387f71';
  ctx.lineWidth = 5;
  ctx.setLineDash([8, 5]);
  ctx.beginPath();
  routePoints.forEach((v, i) => {
    const [rx, ry] = p(v.x, v.z);
    i ? ctx.lineTo(rx, ry) : ctx.moveTo(rx, ry);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  const reserved = [[hx - 84, hy - 116, 168, 20]];
  spots
    .slice()
    .sort((a, b) => Number(b.id === routeTarget) - Number(a.id === routeTarget))
    .forEach((s) => {
      const [x, y] = p(s.zone.x, s.zone.z);
      ctx.fillStyle =
        s.unlock > save.chapter ? '#77796d' : zoneMarkers.get(s.id).visible ? '#b07834' : '#50695b';
      ctx.beginPath();
      ctx.arc(x, y, s.id === 'fuel' ? 7 : 4, 0, 7);
      ctx.fill();
      ctx.font = (s.id === 'fuel' ? 'bold 13px' : '11px') + ' sans-serif';
      ctx.textAlign = 'center';
      const labels = {
        forest: '숲속 공방',
        camp: '야영장',
        farm: '해솔 농장',
        coast: '해변 안내소',
        mill: '풍차',
        observatory: '천문대',
        post: '우체국',
        bakery: '빵집',
        flower: '꽃집',
        cafe: '카페',
        book: '서점',
        bridgework: '다리 작업장',
        marketwork: '시장 입구',
        fuel: '⛽ 주유소',
        meadow: '산책 공원',
        park: '연못 공원',
      };
      const text =
        (s.unlock > save.chapter ? '🔒 ' : '') + (labels[s.id] || s.name.replace('오두막', '집'));
      const w = ctx.measureText(text).width + 9;
      const choices = [
        [0, -17],
        [0, 18],
        [w / 2 + 10, -3],
        [-w / 2 - 10, -3],
        [0, 34],
        [0, -34],
        [w / 2 + 13, -22],
        [-w / 2 - 13, 22],
      ];
      const [dx, dy] =
        choices.find(
          ([a, b]) =>
            !reserved.some(
              ([left, top, width, height]) =>
                x + a + w / 2 > left &&
                x + a - w / 2 < left + width &&
                y + b + 9 > top &&
                y + b - 9 < top + height,
            ),
        ) || choices[0];
      reserved.push([x + dx - w / 2, y + dy - 9, w, 18]);
      ctx.strokeStyle = '#537260';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.stroke();
      ctx.fillStyle = s.id === routeTarget ? '#186351' : '#fff9e8';
      ctx.beginPath();
      ctx.roundRect(x + dx - w / 2, y + dy - 8, w, 16, 5);
      ctx.fill();
      ctx.fillStyle = s.id === routeTarget ? 'white' : '#284744';
      ctx.fillText(text, x + dx, y + dy + 4);
    });
  const [x, y] = p(car.position.x, car.position.z);
  ctx.translate(x, y);
  ctx.rotate(Math.PI - yaw);
  ctx.fillStyle = '#c84f3a';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(9, 10);
  ctx.lineTo(0, 6);
  ctx.lineTo(-9, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}
