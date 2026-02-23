/**
 * Audio system for Penguin Jump using Web Audio API.
 * All sounds are procedurally generated - no external files needed.
 */
const AudioSystem = (() => {
  let ctx = null;
  let masterGain = null;
  let musicGain = null;
  let sfxGain = null;
  let musicOscillators = [];
  let musicPlaying = false;
  let settings = {
    volume: 0.8,
    musicVolume: 0.4,
    sfxVolume: 1.0,
    soundSpeed: 1.0
  };

  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = ctx.createGain();
    masterGain.gain.value = settings.volume;
    masterGain.connect(ctx.destination);

    musicGain = ctx.createGain();
    musicGain.gain.value = settings.musicVolume;
    musicGain.connect(masterGain);

    sfxGain = ctx.createGain();
    sfxGain.gain.value = settings.sfxVolume;
    sfxGain.connect(masterGain);
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  function applySettings(s) {
    settings = { ...settings, ...s };
    if (masterGain) masterGain.gain.value = settings.volume;
    if (musicGain) musicGain.gain.value = settings.musicVolume;
    if (sfxGain) sfxGain.gain.value = settings.sfxVolume;
  }

  // Play a tone with an envelope
  function tone(freq, duration, type = 'sine', pan = 0, gainMult = 1) {
    if (!ctx) return;
    resume();
    const dur = duration / settings.soundSpeed;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const panner = ctx.createStereoPanner();
    osc.type = type;
    osc.frequency.value = freq;
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.3 * gainMult, ctx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(panner);
    panner.connect(sfxGain);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + dur);
  }

  // Noise burst
  function noise(duration, pan = 0, gainMult = 1) {
    if (!ctx) return;
    resume();
    const dur = duration / settings.soundSpeed;
    const bufLen = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    const panner = ctx.createStereoPanner();
    gain.gain.setValueAtTime(0.25 * gainMult, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    panner.pan.value = pan;
    source.connect(gain);
    gain.connect(panner);
    panner.connect(sfxGain);
    source.start();
    source.stop(ctx.currentTime + dur);
  }

  // Sweep between two frequencies
  function sweep(f1, f2, duration, type = 'sine', pan = 0) {
    if (!ctx) return;
    resume();
    const dur = duration / settings.soundSpeed;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const panner = ctx.createStereoPanner();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(f2, ctx.currentTime + dur);
    panner.pan.value = pan;
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(panner);
    panner.connect(sfxGain);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + dur);
  }

  // --- SOUND EFFECTS ---

  const sounds = {
    stepLeft() {
      tone(180, 0.08, 'square', -0.3, 0.5);
      noise(0.05, -0.3, 0.3);
    },
    stepRight() {
      tone(160, 0.08, 'square', 0.3, 0.5);
      noise(0.05, 0.3, 0.3);
    },
    jump() {
      sweep(220, 440, 0.25, 'sine', 0);
    },
    land(height = 1) {
      const vol = Math.min(1, 0.5 + height * 0.2);
      tone(80, 0.15, 'triangle', 0, vol);
      noise(0.1, 0, vol * 0.8);
    },
    wallHit() {
      noise(0.12, 0, 1.0);
      tone(100, 0.15, 'sawtooth', 0, 0.8);
    },
    damage() {
      sweep(300, 80, 0.4, 'sawtooth', 0);
      noise(0.3, 0, 0.9);
    },
    die() {
      [300, 250, 180, 120].forEach((f, i) => {
        setTimeout(() => tone(f, 0.35, 'sawtooth', 0, 0.9), i * 150);
      });
    },
    collectFish() {
      [523, 659, 784, 1047].forEach((f, i) => {
        setTimeout(() => tone(f, 0.18, 'sine', 0, 0.7), i * 70);
      });
    },
    enemyWarning(pan) {
      tone(440, 0.12, 'square', pan, 0.6);
      setTimeout(() => tone(440, 0.12, 'square', pan, 0.6), 200);
    },
    obstacleWarning(pan) {
      sweep(300, 500, 0.15, 'triangle', pan);
    },
    levelStart() {
      [261, 329, 392, 523].forEach((f, i) => {
        setTimeout(() => tone(f, 0.3, 'sine', 0, 0.8), i * 120);
      });
    },
    levelComplete() {
      [523, 659, 784, 880, 1047].forEach((f, i) => {
        setTimeout(() => tone(f, 0.4, 'sine', 0, 0.9), i * 130);
      });
      setTimeout(() => tone(1047, 0.8, 'sine', 0, 1.0), 700);
    },
    gameOver() {
      [440, 349, 294, 220].forEach((f, i) => {
        setTimeout(() => tone(f, 0.5, 'sawtooth', 0, 0.8), i * 200);
      });
    },
    achievement() {
      [784, 988, 1175, 1568].forEach((f, i) => {
        setTimeout(() => tone(f, 0.35, 'sine', 0, 0.9), i * 100);
      });
    },
    pointScore() {
      tone(880, 0.1, 'sine', 0, 0.5);
    },
    // Proximity warning: pan from right (1.0) to center as danger grows
    proximityWarning(proximity) {
      // proximity: 0 = far, 1 = very close
      const pan = 0.9 - proximity * 0.9;
      const freq = 200 + proximity * 400;
      tone(freq, 0.1, 'triangle', pan, proximity * 0.8);
    },
    // Different sounds per enemy type
    enemyType1(pan) { tone(330, 0.15, 'square', pan, 0.7); },
    enemyType2(pan) {
      sweep(220, 440, 0.15, 'sawtooth', pan);
    },
    gapWarning(pan) {
      [200, 200].forEach((f, i) => {
        setTimeout(() => tone(f, 0.2, 'triangle', pan, 0.7), i * 180);
      });
    },
    menuSelect() { tone(523, 0.1, 'sine', 0, 0.5); },
    menuMove() { tone(440, 0.07, 'sine', 0, 0.3); },
    settingChange() { tone(660, 0.08, 'sine', 0, 0.4); }
  };

  // --- BACKGROUND MUSIC ---
  // Simple procedural looping melody
  const MELODY = [
    [261, 0.4], [329, 0.2], [392, 0.2], [329, 0.2],
    [261, 0.4], [220, 0.2], [261, 0.4], [0, 0.4],
    [329, 0.4], [392, 0.2], [440, 0.2], [392, 0.2],
    [329, 0.4], [261, 0.2], [220, 0.4], [0, 0.4],
  ];

  let melodyTimeout = null;
  let melodyIndex = 0;

  function playMelodyNote() {
    if (!musicPlaying || !ctx) return;
    const [freq, dur] = MELODY[melodyIndex % MELODY.length];
    melodyIndex++;
    if (freq > 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq * 0.5; // lower octave
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur * 0.9);
      osc.connect(gain);
      gain.connect(musicGain);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + dur);
    }
    melodyTimeout = setTimeout(playMelodyNote, dur * 1000);
  }

  function startMusic() {
    if (musicPlaying) return;
    if (!ctx) init();
    musicPlaying = true;
    melodyIndex = 0;
    playMelodyNote();
  }

  function stopMusic() {
    musicPlaying = false;
    if (melodyTimeout) clearTimeout(melodyTimeout);
  }

  return { init, resume, applySettings, sounds, startMusic, stopMusic };
})();

/**
 * Haptics system using Vibration API
 */
const Haptics = (() => {
  let enabled = true;
  let intensity = 1.0;

  function isSupported() {
    return 'vibrate' in navigator;
  }

  function vibrate(pattern) {
    if (!enabled || !isSupported()) return;
    const scaled = Array.isArray(pattern)
      ? pattern.map(v => Math.round(v * intensity))
      : Math.round(pattern * intensity);
    navigator.vibrate(scaled);
  }

  function applySettings(s) {
    if (typeof s.hapticEnabled !== 'undefined') enabled = s.hapticEnabled;
    if (typeof s.hapticIntensity !== 'undefined') intensity = s.hapticIntensity;
  }

  const patterns = {
    step: () => vibrate(15),
    jump: () => vibrate(30),
    land: (height = 1) => vibrate(Math.round(20 + height * 15)),
    wallHit: () => vibrate([30, 20, 30]),
    damage: () => vibrate([80, 30, 80]),
    die: () => vibrate([200, 50, 200, 50, 200]),
    collectFish: () => vibrate(40),
    levelStart: () => vibrate([50, 30, 50, 30, 100]),
    levelComplete: () => vibrate([100, 30, 100, 30, 200]),
    achievement: () => vibrate([60, 20, 60, 20, 120]),
    proximityWarning: (proximity) => {
      if (proximity > 0.7) vibrate(Math.round(50 * proximity));
    }
  };

  return { applySettings, patterns, isSupported };
})();
