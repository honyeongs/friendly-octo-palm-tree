// One transport per AudioContext. World audio fades independently of menu and reward cues.
function initAudio() {
  if (audio && audio.state !== 'closed') return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    audio.masterGain = audio.createGain();
    audio.masterGain.gain.value = 0;
    audio.masterGain.connect(audio.destination);
    audio.worldBus = audio.createGain();
    audio.worldBus.gain.value = 0;
    audio.worldBus.connect(audio.masterGain);
    engineOsc = audio.createOscillator();
    engineOsc.type = 'triangle';
    engineOsc.frequency.value = 45;
    engineGain = audio.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineGain).connect(audio.worldBus);
    engineOsc.start();
    startAmbient();
    music();
  } catch {
    audio?.close?.()?.catch(() => {});
    audio = engineOsc = engineGain = ambientGain = ambientFilter = null;
  }
}

function audioNote(bus, at, hz, level, length, wave = 'sine', endHz = hz, attack = 0.012) {
  const osc = audio.createOscillator(),
    amp = audio.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(hz, at);
  if (hz !== endHz) osc.frequency.exponentialRampToValueAtTime(endHz, at + length * 0.7);
  amp.gain.setValueAtTime(0, at);
  amp.gain.linearRampToValueAtTime(level, at + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(amp).connect(bus);
  osc.onended = () => {
    osc.disconnect();
    amp.disconnect();
  };
  osc.start(at);
  osc.stop(at + length + 0.01);
}

const parcelCues = {
  accept: [392, 523, 659],
  pickup: [523, 784],
  coin: [880, 1319],
  no: [196, 147],
  fuel: [294, 370, 440, 587],
  unlock: [392, 494, 587, 784, 988, 1175],
  gameover: [392, 330, 294, 196],
};
function tone(type) {
  if (!audio || !save.volume || audio.state !== 'running' || document.hidden) return;
  const at = audio.currentTime,
    bus = audio.masterGain;
  if (type === 'horn' || type === 'bump') {
    if (at < (audio[type + 'Until'] || 0)) return;
    audio[type + 'Until'] = at + 0.22;
    if (type === 'bump') audioNote(bus, at, 142, 0.46, 0.23, 'triangle', 42);
    else if (save.horn === 'bird') {
      audioNote(bus, at, 760, 0.28, 0.19, 'sine', 1200);
      audioNote(bus, at + 0.13, 1120, 0.25, 0.2, 'sine', 840);
    } else {
      audioNote(bus, at, 247, 0.32, 0.4, 'triangle', 240);
      audioNote(bus, at, 311, 0.21, 0.38, 'sine', 307);
    }
    return;
  }
  const slow = type === 'gameover' || type === 'unlock';
  (parcelCues[type] || [420]).forEach((hz, i) =>
    audioNote(bus, at + i * (slow ? 0.145 : 0.077), hz, 0.28, slow ? 0.82 : 0.38, 'triangle'),
  );
}

function startAmbient() {
  if (!audio || audio.surf) return;
  const buffer = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  function layer(type, frequency) {
    const filter = audio.createBiquadFilter(),
      gain = audio.createGain();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = 0.65;
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(audio.worldBus);
    return { filter, gain };
  }
  const weather = layer('lowpass', 450);
  ambientGain = weather.gain;
  ambientFilter = weather.filter;
  audio.surf = layer('bandpass', 310);
  audio.tires = layer('bandpass', 860);
  source.start();
}

const parcelAudioTargets = new WeakMap();
function syncAudio() {
  if (!audio || audio.state === 'closed') return;
  const now = audio.currentTime;
  const target = (param, value, glide = 0.09) => {
    if (parcelAudioTargets.get(param) === value) return;
    parcelAudioTargets.set(param, value);
    param.setTargetAtTime(value, now, glide);
  };
  const active = running && !paused && !mapOpen && !gameOver && !document.hidden;
  target(audio.masterGain.gain, document.hidden ? 0 : save.volume * 0.16, 0.025);
  target(audio.worldBus.gain, active ? 1 : 0, active ? 0.13 : 0.035);
  if (!active || !save.volume || audio.state !== 'running' || !car) return false;
  const { x, z } = car.position;
  const shore = Math.max(0, 1 - Math.hypot(x + 43, z + 34) / 36);
  const swell = 0.6 + 0.28 * Math.sin(now * 1.3) + 0.12 * Math.sin(now * 0.8);
  target(audio.surf.gain.gain, shore * swell * 0.38, 0.3);
  target(audio.surf.filter.frequency, 220 + 480 * swell, 0.3);
  target(ambientGain.gain, 0.025 + rain * 0.18 + nightValue * 0.012, 0.56);
  target(ambientFilter.frequency, 410 + rain * 2450, 0.56);
  const velocity = Math.abs(speed);
  target(engineOsc.frequency, 45 + velocity * 5);
  target(engineGain.gain, 0.028 + velocity * 0.005);
  target(audio.tires.gain.gain, velocity * (0.007 + rain * 0.006));
  return true;
}

const parcelChords = [
  [130.81, 164.81, 196, 246.94],
  [110, 130.81, 164.81, 196],
  [87.31, 130.81, 174.61, 220],
  [98, 146.83, 196, 246.94],
];
function music() {
  if (!audio || audio.parcelTimer != null) return;
  const ctx = audio,
    bus = ctx.worldBus;
  let beat = 0,
    next = 0;
  function pulse() {
    if (audio !== ctx || ctx.state === 'closed') {
      clearInterval(ctx.parcelTimer);
      document.removeEventListener('visibilitychange', syncAudio);
      return;
    }
    if (!syncAudio()) {
      next = 0;
      return;
    }
    const now = ctx.currentTime;
    if (next > now + 0.12) return;
    // Skip stale beats after a suspended tab. Never queue a catch-up burst.
    const at = Math.max(now + 0.005, next);
    const { x, z, y } = car.position;
    const port = x < -20 && z < -14,
      hill = y > 2;
    const night = nightValue > 0.5;
    const pond = spot('park');
    const celebration = night && festival.length && Math.hypot(x - pond.x - 2, z - pond.z + 2) < 32;
    const step = beat % 8;
    const chord = parcelChords[Math.floor(beat / 8)];
    const phrase = celebration
      ? [0, 2, 3, 2, 1, 3, 2, 1]
      : night
        ? [0, -1, 2, 3, -1, 1, 2, -1]
        : [0, 1, 2, -1, 3, 2, 1, -1];
    if (step === 0) audioNote(bus, at, chord[0], 0.11, 2.4);
    if (phrase[step] >= 0) {
      const hz = chord[phrase[step]] * 2;
      if (port) audioNote(bus, at, hz, 0.13, 0.78, 'triangle', hz * 1.006, 0.055);
      else if (hill) audioNote(bus, at, hz * 2, 0.095, 1.7, 'sine', hz * 2, 0.1);
      else audioNote(bus, at, hz, 0.135, night ? 1.9 : 1.1, night ? 'sine' : 'triangle');
      if (celebration || hill) audioNote(bus, at, hz * 3, 0.035, 0.38);
    }
    if (celebration && step % 2 === 0) audioNote(bus, at, 145, 0.19, 0.19, 'sine', 64);
    if (beat % 16 === 0 && !night && rain < 0.2 && !port) {
      audioNote(bus, at, 1610, 0.029, 0.23, 'sine', 2250);
      audioNote(bus, at + 0.21, 2140, 0.023, 0.18, 'sine', 1780);
    }
    next = at + (celebration ? 0.29 : night ? 0.57 : 0.43);
    beat = (beat + 1) % 32;
  }
  document.addEventListener('visibilitychange', syncAudio);
  ctx.parcelTimer = setInterval(pulse, 80);
  pulse();
}
