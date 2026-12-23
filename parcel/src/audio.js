function initAudio() {
  if (audio) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    audio.masterGain = audio.createGain();
    audio.masterGain.gain.value = save.volume * 0.16;
    audio.masterGain.connect(audio.destination);
    engineOsc = audio.createOscillator();
    const g = audio.createGain();
    engineOsc.type = 'triangle';
    engineOsc.frequency.value = 55;
    g.gain.value = 0.035;
    engineGain = g;
    engineOsc.connect(g).connect(audio.masterGain);
    engineOsc.start();
    startAmbient();
    music();
  } catch (e) {
    audio = null;
  }
}
function tone(type) {
  if (!audio) return;
  const o = audio.createOscillator(),
    g = audio.createGain();
  o.connect(g).connect(audio.masterGain);
  let f =
    type === 'coin'
      ? 880
      : type === 'horn'
        ? save.horn === 'bird'
          ? 760
          : 240
        : type === 'no'
          ? 130
          : type === 'pickup'
            ? 520
            : type === 'bump'
              ? 80
              : 420;
  o.type = type === 'horn' ? 'sine' : 'triangle';
  o.frequency.setValueAtTime(f, audio.currentTime);
  if (type === 'coin') o.frequency.exponentialRampToValueAtTime(1320, audio.currentTime + 0.16);
  g.gain.setValueAtTime(0.6, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + (type === 'horn' ? 0.35 : 0.22));
  o.start();
  o.stop(audio.currentTime + 0.4);
}
function music() {
  if (!audio) return;
  const chords = [
    [130.81, 164.81, 196, 246.94],
    [110, 130.81, 164.81, 196],
    [87.31, 130.81, 174.61, 220],
    [98, 146.83, 196, 246.94],
  ];
  let beat = 0;
  setInterval(() => {
    if (!running || paused || !audio) return;
    const chord = chords[Math.floor(beat / 8) % 4],
      f = chord[beat % 4],
      o = audio.createOscillator(),
      g = audio.createGain();
    o.type = 'triangle';
    o.frequency.value = f * (beat % 8 > 3 ? 2 : 1);
    g.gain.setValueAtTime(0.001, audio.currentTime);
    g.gain.linearRampToValueAtTime(0.12, audio.currentTime + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 1.4);
    o.connect(g).connect(audio.masterGain);
    o.start();
    o.stop(audio.currentTime + 1.5);
    if (beat % 16 === 0 && nightValue < 0.5) {
      const bird = audio.createOscillator(),
        bg = audio.createGain();
      bird.frequency.setValueAtTime(1700, audio.currentTime);
      bird.frequency.exponentialRampToValueAtTime(2300, audio.currentTime + 0.12);
      bg.gain.setValueAtTime(0.04, audio.currentTime);
      bg.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.3);
      bird.connect(bg).connect(audio.masterGain);
      bird.start();
      bird.stop(audio.currentTime + 0.31);
    }
    beat++;
  }, 480);
}
function startAmbient() {
  const buffer = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate),
    data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last = (last + Math.random() * 0.04 - 0.02) * 0.98;
    data[i] = last;
  }
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  ambientFilter = audio.createBiquadFilter();
  ambientFilter.type = 'lowpass';
  ambientFilter.frequency.value = 450;
  ambientGain = audio.createGain();
  ambientGain.gain.value = 0.04;
  source.connect(ambientFilter).connect(ambientGain).connect(audio.masterGain);
  source.start();
}
