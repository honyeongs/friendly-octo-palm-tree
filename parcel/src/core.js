const runtimeURL = URL.createObjectURL(
  new Blob(
    [
      Uint8Array.from(atob(document.querySelector('#parcelRuntime').textContent.trim()), (c) =>
        c.charCodeAt(0),
      ),
    ],
    { type: 'text/javascript' },
  ),
);
const { THREE, Reflector, mergeGeometries, EffectComposer, RenderPass, UnrealBloomPass } =
  await import(runtimeURL);
URL.revokeObjectURL(runtimeURL);
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
// DATA_BLOCK
const FUEL_CAPACITY = 60,
  FUEL_PER_METRE = 0.04;
const WORLD = { x: 25, z: -22, rx: 105, rz: 103 };
const defaults = {
  camSense: 1,
  regularIndex: 0,
  completed: [],
  orders: [],
  coins: 0,
  fuel: FUEL_CAPACITY,
  day: 1,
  regularDone: 0,
  deliveryLog: [],
  capacity: 3,
  engine: 1,
  paint: 'mint',
  rack: 'wood',
  horn: 'soft',
  chapter: 1,
  mainDone: 0,
  volume: 0.55,
  quality: 'high',
};

let storageProblem = '',
  storageRecovered = false;
const CHECK_MODE = new URLSearchParams(location.search).get('check');
const SAVE_KEY =
  CHECK_MODE === 'play'
    ? 'littleParcelPreview'
    : CHECK_MODE === 'expansion'
      ? 'littleParcelExpansionPreview'
      : CHECK_MODE
        ? 'littleParcelTest'
        : 'littleParcelSave';
let save = { ...defaults };
try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error('invalid');
      save = { ...defaults, ...parsed };
    } catch (e) {
      const backup = localStorage.getItem(SAVE_KEY + '.backup');
      if (backup) {
        save = { ...defaults, ...JSON.parse(backup) };
        storageRecovered = true;
      } else
        storageProblem = '저장 파일을 읽지 못했어요. 새 진행을 저장하기 전에 파일로 백업해 주세요.';
    }
  }
} catch (e) {
  storageProblem =
    '이 브라우저에서는 자동 저장을 사용할 수 없어요. 메뉴에서 저장 파일을 내려받아 주세요.';
}

let scene,
  camera,
  renderer,
  composer,
  clock,
  car,
  carVisual,
  wheels = [],
  headlights = [],
  marker,
  beam,
  boatGroups = [],
  smokes = [],
  birds = [],
  butterflies = [],
  trees = [],
  residents = [],
  fireflies,
  stars,
  lighthouseBeam,
  festival = [],
  colliders = [];
const loadNotice = storageProblem;
let cameraHeading = 2.53,
  cameraLift = 0,
  cameraFade = new Map(),
  cameraFrame = 0,
  frameCount = 0,
  frameTime = 0,
  autoQualityAdjusted = false,
  releaseTestDriving = false;
let running = false,
  paused = false,
  mapOpen = false,
  gameOver = false,
  iso = false,
  keys = {},
  speed = 0,
  steer = 0,
  yaw = 2.53,
  gameTime = 0.29,
  weatherTimer = 80,
  rain = 0,
  orders = [],
  nextOrderId = 1,
  nearSpot = null,
  stopTimer = 0,
  audio = null,
  engineOsc = null,
  roadGrade = 0,
  lowFuelWarned = false;
let creekSamples = [],
  cameraObstacles = [],
  routePoints = [],
  routeTarget = '',
  routeOrigin = new THREE.Vector3(999, 0, 999),
  routeChapter = 0,
  routeMesh,
  navGraph = [],
  navCache = new Map(),
  testingDrive = false;
const creekWidth = 2.6,
  bridgeRect = { minX: 12.6, maxX: 21.4, minZ: -18, maxZ: -8 };
const fenceSegments = [];
const cameraRay = new THREE.Raycaster();
const ROAD_Y = 0.05,
  CAR_R = 1.55,
  STOP_SECONDS = 1.4;
let simTime = 0,
  selectedId = null,
  serviceId = null,
  skyDome,
  rainPoints,
  petalPoints,
  rippleMesh,
  flowerInstances,
  traffic = [],
  puffs = [],
  gateGroups = [],
  parcelGroup,
  rackFlowers,
  nightValue = 0,
  uiTimer = 0,
  engineGain,
  ambientGain,
  ambientFilter;
const glows = [],
  particles = [],
  zoneMarkers = new Map(),
  roadCurves = [],
  tempDummy = new THREE.Object3D();
function init() {
  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(C.sky, 90, 215);
  camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 450);
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.domElement.setAttribute('aria-label', '보들섬 3D 배달 게임');
  renderer.domElement.tabIndex = -1;
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    keys = {};
    speed = 0;
    persist();
    setModal('pause');
    showFatal('그래픽 연결이 끊겼어요. 브라우저의 다른 탭을 닫고 다시 열어 주세요.');
  });
  document.body.prepend(renderer.domElement);
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.16, 0.5, 0.9));
  clock = new THREE.Clock();
  makeWorld();
  setupLight();
  batchScenery();
  buildSpatialIndex();
  makeCar();
  makeCourier();
  makeFinds();
  makeMarker();
  setupExpandedHUD();
  courierControls();
  applySave();
  buildRoadGraph();
  setupDash();
  setupLessons();
  spawnOrders();
  addEvents();
  setQuality();
  setModal(null);
  $('#loading').classList.add('hidden');
  refreshSaveStatus();
  animate();
}
function updateWorld(dt, t) {
  if (gameOver) return;
  simTime += dt;
  const oldTime = gameTime;
  gameTime = (gameTime + dt / 480) % 1;
  if (dt > 0 && gameTime < oldTime) nextDay();
  else if (isNightShift(oldTime) !== isNightShift(gameTime)) spawnOrders();
  orders.forEach((o) => {
    if (o.state === 'cargo') o.age += dt;
  });
  const daylight = THREE.MathUtils.smoothstep(
    Math.sin((gameTime - 0.25) * Math.PI * 2),
    -0.18,
    0.45,
  );
  nightValue = 1 - daylight;
  const sky = new THREE.Color(0x9fcddd).lerp(new THREE.Color(0x192e50), nightValue),
    sunset =
      Math.exp(-Math.pow((gameTime - 0.76) / 0.055, 2)) +
      Math.exp(-Math.pow((gameTime - 0.25) / 0.055, 2));
  sky.lerp(new THREE.Color(0xe7a5a1), Math.min(0.6, sunset * 0.6));
  skyDome.material.uniforms.top.value.copy(sky);
  skyDome.material.uniforms.bottom.value.copy(sky).lerp(new THREE.Color(0xffe5b8), daylight * 0.5);
  scene.fog.color.copy(sky);
  scene.userData.sun.intensity = 0.12 + daylight * 2.4;
  scene.userData.hemi.intensity = 0.5 + daylight * 1.4;
  scene.userData.sun.color
    .set(0xffe4bd)
    .lerp(new THREE.Color(0xd9a2a0), Math.min(0.5, sunset * 0.5));
  stars.material.opacity = nightValue;
  fireflies.material.opacity = nightValue * 0.8;
  lighthouseBeam.intensity = save.chapter >= 4 ? nightValue * 35 : 0;
  lighthouseBeam.target.position.set(
    -54 + Math.cos(simTime * 0.25) * 50,
    3,
    -27 + Math.sin(simTime * 0.25) * 50,
  );
  headlights.forEach((h) => {
    if (h.isLight) h.intensity = nightValue * 22;
    else h.material.emissiveIntensity = 0.1 + nightValue * 1.8;
  });
  glows.forEach((o) => {
    o.material.emissive.set(0xffb84a);
    o.material.emissiveIntensity = nightValue * (o.userData.window ? 0.8 : 1.5);
  });
  trees.forEach((tr) => (tr.rotation.z = Math.sin(simTime * 0.8 + tr.userData.phase) * 0.012));
  updateResidents(simTime, dt);
  updateVillage();
  updateLight();
  if (gameOver) return;
  boatGroups.forEach((b, i) => {
    b.position.y = (b.userData.duck ? 0.08 : -0.12) + Math.sin(simTime + i) * 0.08;
    b.rotation.z = Math.sin(simTime * 0.7 + i) * 0.04;
  });
  smokes.forEach((c) => {
    c.position.x += c.userData.speed * dt;
    if (c.position.x > 90) c.position.x = -90;
  });
  zoneMarkers.forEach((g) => {
    g.children[1].position.y = 0.9 + Math.sin(simTime * 2) * 0.06;
  });
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
      particles.splice(i, 1);
      continue;
    }
    p.mesh.position.addScaledVector(p.v, dt);
    p.v.y -= dt * 2;
    p.mesh.rotation.z += dt;
    p.mesh.material.opacity = Math.min(1, p.life);
  }
  updateNature(dt);
  updateWeather(dt);
  updateTownWater();
  updateOuterDistricts();
  updateTraffic(dt);
  scene.userData.ocean.material.uniforms.time.value = simTime;
  scene.userData.ocean.material.uniforms.night.value = nightValue;
  uiTimer += dt;
  if (uiTimer > 0.15) {
    uiTimer = 0;
    const mins = Math.floor(gameTime * 1440);
    $('#clock').textContent =
      String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
    $('#speedValue').textContent =
      (speed < -0.12 ? 'R · ' : '') + Math.round(Math.abs(speed) * 3.6) + ' km/h';
    refreshContracts();
    updateLesson();
    updateNavigation();
    if (!releaseTestDriving) drawDash();
  }
}

function stepGameplay(dt, input = null) {
  if (!running || paused || mapOpen || gameOver) return;
  updateDrive(dt, input);
  if (!paused) updateWorld(dt);
}
let frameRequested = true;
function animate() {
  requestAnimationFrame(animate);
  const elapsed = clock.getDelta(),
    dt = Math.min(0.05, elapsed);
  if (document.hidden) return;
  if (running && !paused && !mapOpen && !releaseTestDriving) {
    const seconds = Math.min(elapsed, 0.12);
    const steps = Math.max(1, Math.ceil(seconds / 0.025));
    for (let i = 0; i < steps; i++) stepGameplay(seconds / steps);
  } else if (!running) {
    simTime += dt;
    updateWorld(0);
  }
  // The accelerated test driver advances camera samples itself, outside the display loop.
  if (releaseTestDriving) return;
  if (running && (paused || mapOpen) && !frameRequested) return;
  frameRequested = false;
  updateCamera(dt);
  if (save.quality === 'low') renderer.render(scene, camera);
  else composer.render();
  if (running && !paused && !mapOpen && elapsed < 1) {
    frameCount++;
    frameTime += elapsed;
    if (frameTime >= 8) {
      if (frameCount / frameTime < 24 && save.quality === 'high' && !autoQualityAdjusted) {
        save.quality = 'medium';
        setQuality();
        autoQualityAdjusted = true;
        notify('부드러운 운전을 위해 그래픽을 보통으로 조정했어요');
      }
      frameCount = 0;
      frameTime = 0;
    }
  }
}
