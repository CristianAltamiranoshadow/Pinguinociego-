/**
 * Penguin Jump - Main Game Engine
 * Side-scrolling platformer with full audio/haptic accessibility.
 */
(function () {
  'use strict';

  // ─── CONSTANTS ─────────────────────────────────────────────────────────────
  const W = 800, H = 500;
  const GRAVITY = 0.55;
  const JUMP_FORCE = -13;
  const PENGUIN_W = 36, PENGUIN_H = 44;
  const PENGUIN_X = 140;  // fixed horizontal position
  const PLATFORM_H = 18;
  const GROUND_Y = H - 80;
  const MAX_HEALTH = 100;
  const INVINCIBILITY_TIME = 90; // frames
  const SCORE_PER_SECOND = 1;
  const SCORE_PER_FISH = 50;
  const FISH_TO_NEXT_LEVEL = 10;
  const STEP_INTERVAL = 18; // frames between footstep sounds

  // ─── STATE ──────────────────────────────────────────────────────────────────
  let canvas, ctx;
  let gameState = 'menu'; // menu | playing | paused | gameover | levelcomplete | scores | settings
  let raf = null;

  let settings = {
    volume: 0.8, musicVolume: 0.4, sfxVolume: 1.0,
    hapticEnabled: true, hapticIntensity: 1.0,
    soundSpeed: 1.0, proximityWarningDistance: 300
  };

  let levels = [];
  let currentLevelIndex = 0;
  let levelConfig = null;

  // game vars
  let penguin, platforms, obstacles, enemies, fish, particles;
  let score, health, fishCollected, frameCount, scrollSpeed;
  let invincibilityFrames, stepCounter, leftKeyHeld, rightKeyHeld;
  let lastWarningFrame, lastEnemyWarningFrame;
  let bgStars = [];

  // ─── SCREEN MANAGER ─────────────────────────────────────────────────────────
  const Screen = {
    all: ['menu', 'game', 'gameover', 'levelcomplete', 'scores', 'settings'],
    show(name) {
      Screen.all.forEach(s => {
        const el = document.getElementById(s + '-screen');
        if (el) el.classList.toggle('active', s === name);
      });
      gameState = name === 'game' ? 'playing' : name;
    }
  };

  // ─── LEVEL CONFIG ──────────────────────────────────────────────────────────
  const DEFAULT_LEVELS = [
    { id:1, speed:3,   obstacleFrequency:0.008, enemyFrequency:0,     platformGap:{min:150,max:250}, platformHeight:{min:1,max:2}, collectibleFrequency:0.015 },
    { id:2, speed:4,   obstacleFrequency:0.012, enemyFrequency:0.003, platformGap:{min:180,max:300}, platformHeight:{min:1,max:3}, collectibleFrequency:0.012 },
    { id:3, speed:5,   obstacleFrequency:0.016, enemyFrequency:0.006, platformGap:{min:200,max:350}, platformHeight:{min:1,max:3}, collectibleFrequency:0.010 },
    { id:4, speed:6,   obstacleFrequency:0.020, enemyFrequency:0.010, platformGap:{min:220,max:400}, platformHeight:{min:2,max:4}, collectibleFrequency:0.008 },
    { id:5, speed:7,   obstacleFrequency:0.025, enemyFrequency:0.015, platformGap:{min:250,max:450}, platformHeight:{min:2,max:4}, collectibleFrequency:0.007 },
  ];

  // ─── PENGUIN ────────────────────────────────────────────────────────────────
  function createPenguin() {
    return {
      x: PENGUIN_X,
      y: GROUND_Y - PENGUIN_H,
      vy: 0,
      vx: 0,
      onGround: false,
      facingRight: true,
      animFrame: 0,
      animTimer: 0,
    };
  }

  // ─── PLATFORMS ──────────────────────────────────────────────────────────────
  function generateInitialPlatforms() {
    const plats = [];
    // Ground-level starting platform
    plats.push({ x: 0, y: GROUND_Y, w: 500, h: PLATFORM_H, type: 'ground' });
    // Generate ahead
    let nextX = 520;
    while (nextX < W + 400) {
      nextX += generatePlatformSegment(plats, nextX);
    }
    return plats;
  }

  function randBetween(min, max) {
    return min + Math.random() * (max - min);
  }

  function generatePlatformSegment(plats, startX) {
    const cfg = levelConfig;
    const gap = randBetween(cfg.platformGap.min, cfg.platformGap.max);
    const platformW = randBetween(120, 240);
    const heightTiers = cfg.platformHeight.max - cfg.platformHeight.min + 1;
    const heightTier = Math.floor(Math.random() * heightTiers) + cfg.platformHeight.min;
    const y = GROUND_Y - (heightTier - 1) * 80;
    plats.push({ x: startX, y, w: platformW, h: PLATFORM_H, type: 'platform' });
    return gap + platformW;
  }

  // ─── OBSTACLES ──────────────────────────────────────────────────────────────
  function createObstacle(x, platformY) {
    const types = ['spike', 'wall', 'ice'];
    const type = types[Math.floor(Math.random() * types.length)];
    return {
      x,
      y: platformY - 28,
      w: type === 'wall' ? 16 : 24,
      h: type === 'wall' ? 40 : 28,
      type,
      warned: false
    };
  }

  // ─── ENEMIES ────────────────────────────────────────────────────────────────
  function createEnemy(x, platformY) {
    const type = Math.random() < 0.5 ? 'crab' : 'bird';
    return {
      x,
      y: type === 'bird' ? platformY - 80 : platformY - 30,
      w: 32,
      h: 28,
      vx: type === 'bird' ? -1.5 : -1.0,
      vy: 0,
      type,
      animTimer: 0,
      warned: false
    };
  }

  // ─── FISH COLLECTIBLES ──────────────────────────────────────────────────────
  function createFish(x, y) {
    return {
      x, y: y - 35,
      w: 22, h: 16,
      collected: false,
      bobTimer: Math.random() * Math.PI * 2
    };
  }

  // ─── PARTICLES ──────────────────────────────────────────────────────────────
  function spawnParticles(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const speed = 1.5 + Math.random() * 2.5;
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1,
        life: 40 + Math.random() * 20,
        maxLife: 60,
        color,
        r: 3 + Math.random() * 3
      });
    }
  }

  // ─── COLLISION ──────────────────────────────────────────────────────────────
  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x &&
           a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // ─── INIT GAME ──────────────────────────────────────────────────────────────
  function initGame() {
    currentLevelIndex = 0;
    score = 0;
    health = MAX_HEALTH;
    fishCollected = 0;
    startLevel();
  }

  function startLevel() {
    levelConfig = levels[currentLevelIndex] || DEFAULT_LEVELS[currentLevelIndex] || DEFAULT_LEVELS[DEFAULT_LEVELS.length - 1];
    scrollSpeed = levelConfig.speed;
    frameCount = 0;
    invincibilityFrames = 0;
    stepCounter = 0;
    leftKeyHeld = false;
    rightKeyHeld = false;
    lastWarningFrame = -999;
    lastEnemyWarningFrame = -999;
    penguin = createPenguin();
    platforms = generateInitialPlatforms();
    obstacles = [];
    enemies = [];
    fish = [];
    particles = [];
    updateHUD();
    AudioSystem.sounds.levelStart();
    Haptics.patterns.levelStart();
    announce(`Nivel ${levelConfig.id}. ¡Comienza el juego! Mueve al pingüino con A y D. Salta con Espacio.`);
  }

  // ─── UPDATE ─────────────────────────────────────────────────────────────────
  function update() {
    if (gameState !== 'playing') return;
    frameCount++;

    // Scroll world
    const scroll = scrollSpeed;
    platforms.forEach(p => { p.x -= scroll; });
    obstacles.forEach(o => { o.x -= scroll; });
    enemies.forEach(e => { e.x -= scroll; });
    fish.forEach(f => { f.x -= scroll; });

    // Generate new content
    spawnContent();

    // Update penguin physics
    updatePenguin();

    // Update enemies
    updateEnemies();

    // Update particles
    updateParticles();

    // Proximity warnings
    checkProximityWarnings();

    // Score tick
    if (frameCount % 60 === 0) {
      score += SCORE_PER_SECOND;
      updateHUD();
    }

    // Level progression: check if enough fish collected
    if (fishCollected >= FISH_TO_NEXT_LEVEL) {
      completeLevelflow();
      return;
    }

    // Cleanup off-screen objects
    cleanup();
  }

  function updatePenguin() {
    // Horizontal movement
    if (leftKeyHeld) { penguin.vx = -3; penguin.facingRight = false; }
    else if (rightKeyHeld) { penguin.vx = 3; penguin.facingRight = true; }
    else penguin.vx *= 0.7;

    // Apply gravity
    penguin.vy += GRAVITY;

    // Move
    penguin.x += penguin.vx;
    penguin.y += penguin.vy;

    // Clamp x to screen
    if (penguin.x < 20) {
      penguin.x = 20;
      penguin.vx = 0;
      AudioSystem.sounds.wallHit();
      Haptics.patterns.wallHit();
    }
    if (penguin.x + PENGUIN_W > W - 20) {
      penguin.x = W - 20 - PENGUIN_W;
      penguin.vx = 0;
    }

    // Platform collision
    const prevOnGround = penguin.onGround;
    penguin.onGround = false;
    for (const plat of platforms) {
      const pw = { x: penguin.x, y: penguin.y, w: PENGUIN_W, h: PENGUIN_H };
      if (rectsOverlap(pw, plat)) {
        const penFeet = penguin.y + PENGUIN_H;
        const prevFeet = penFeet - penguin.vy;
        if (prevFeet <= plat.y + 2 && penguin.vy >= 0) {
          penguin.y = plat.y - PENGUIN_H;
          if (!prevOnGround && penguin.vy > 3) {
            const heightTier = Math.round((GROUND_Y - plat.y) / 80) + 1;
            AudioSystem.sounds.land(heightTier);
            Haptics.patterns.land(heightTier);
          }
          penguin.vy = 0;
          penguin.onGround = true;
        }
      }
    }

    // Fall off screen = damage
    if (penguin.y > H + 50) {
      takeDamage(30);
      respawnPenguin();
    }

    // Footsteps
    if (penguin.onGround && (leftKeyHeld || rightKeyHeld)) {
      stepCounter++;
      if (stepCounter >= STEP_INTERVAL) {
        stepCounter = 0;
        if (leftKeyHeld) {
          AudioSystem.sounds.stepLeft();
          Haptics.patterns.step();
        } else {
          AudioSystem.sounds.stepRight();
          Haptics.patterns.step();
        }
      }
    } else {
      stepCounter = 0;
    }

    // Invincibility countdown
    if (invincibilityFrames > 0) invincibilityFrames--;

    // Obstacle collision
    if (invincibilityFrames === 0) {
      for (const obs of obstacles) {
        const pw = { x: penguin.x + 4, y: penguin.y + 4, w: PENGUIN_W - 8, h: PENGUIN_H - 4 };
        if (rectsOverlap(pw, obs)) {
          takeDamage(25);
          break;
        }
      }
      // Enemy collision
      for (const en of enemies) {
        const pw = { x: penguin.x + 4, y: penguin.y + 4, w: PENGUIN_W - 8, h: PENGUIN_H - 4 };
        if (rectsOverlap(pw, en)) {
          takeDamage(20);
          break;
        }
      }
    }

    // Fish collection
    for (const f of fish) {
      if (!f.collected) {
        const pw = { x: penguin.x, y: penguin.y, w: PENGUIN_W, h: PENGUIN_H };
        if (rectsOverlap(pw, f)) {
          f.collected = true;
          fishCollected++;
          score += SCORE_PER_FISH;
          AudioSystem.sounds.collectFish();
          Haptics.patterns.collectFish();
          spawnParticles(f.x + f.w / 2, f.y + f.h / 2, '#4fc3f7', 10);
          announce(`¡Pez recogido! Puntos: ${score}`);
          updateHUD();
          // Achievement every 5 fish
          if (fishCollected % 5 === 0) {
            AudioSystem.sounds.achievement();
            Haptics.patterns.achievement();
            announce(`¡Logro! ${fishCollected} peces recogidos.`);
          }
        }
      }
    }
  }

  function updateEnemies() {
    for (const en of enemies) {
      en.x += en.vx;
      en.animTimer++;
      if (en.type === 'bird') {
        en.y += Math.sin(en.animTimer * 0.05) * 0.8; // hovering
      }
    }
  }

  function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.1;
      p.life--;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function takeDamage(amount) {
    if (invincibilityFrames > 0) return;
    health = Math.max(0, health - amount);
    invincibilityFrames = INVINCIBILITY_TIME;
    AudioSystem.sounds.damage();
    Haptics.patterns.damage();
    updateHUD();
    announce(`Daño recibido. Salud: ${health}%`);
    if (health <= 0) {
      triggerGameOver();
    }
  }

  function respawnPenguin() {
    const platOnScreen = platforms.find(p => p.x < W * 0.4 && p.x + p.w > W * 0.2);
    if (platOnScreen) {
      penguin.x = platOnScreen.x + 20;
      penguin.y = platOnScreen.y - PENGUIN_H;
    } else {
      penguin.x = PENGUIN_X;
      penguin.y = GROUND_Y - PENGUIN_H;
    }
    penguin.vy = 0;
    penguin.vx = 0;
  }

  function spawnContent() {
    const cfg = levelConfig;
    const lastPlat = platforms[platforms.length - 1];
    // Extend platforms as the world scrolls
    if (lastPlat && lastPlat.x < W + 300) {
      const gapW = randBetween(cfg.platformGap.min, cfg.platformGap.max);
      const platW = randBetween(120, 220);
      const heightTiers = cfg.platformHeight.max - cfg.platformHeight.min + 1;
      const tier = Math.floor(Math.random() * heightTiers) + cfg.platformHeight.min;
      const y = GROUND_Y - (tier - 1) * 80;
      const newX = lastPlat.x + lastPlat.w + gapW;
      platforms.push({ x: newX, y, w: platW, h: PLATFORM_H, type: 'platform' });

      // Maybe spawn obstacle on this platform
      if (Math.random() < cfg.obstacleFrequency * 100) {
        obstacles.push(createObstacle(newX + platW * 0.5, y));
      }
      // Maybe spawn enemy
      if (Math.random() < cfg.enemyFrequency * 100) {
        enemies.push(createEnemy(newX + platW * 0.3, y));
      }
      // Maybe spawn fish
      if (Math.random() < cfg.collectibleFrequency * 100) {
        const fishX = newX + 20 + Math.random() * (platW - 40);
        fish.push(createFish(fishX, y));
      }
    }

    // Fish bob animation
    fish.forEach(f => { f.bobTimer += 0.05; });
  }

  function checkProximityWarnings() {
    const warningDist = settings.proximityWarningDistance;
    // Check obstacles
    for (const obs of obstacles) {
      if (obs.x > penguin.x && obs.x < penguin.x + warningDist) {
        const proximity = 1 - (obs.x - penguin.x) / warningDist;
        if (frameCount - lastWarningFrame > 30) {
          lastWarningFrame = frameCount;
          AudioSystem.sounds.obstacleWarning(proximity * 0.8);
          Haptics.patterns.proximityWarning(proximity);
        }
      }
    }
    // Check enemies
    for (const en of enemies) {
      if (en.x > penguin.x && en.x < penguin.x + warningDist * 1.2) {
        if (frameCount - lastEnemyWarningFrame > 40) {
          lastEnemyWarningFrame = frameCount;
          const pan = Math.min(0.9, (en.x - penguin.x) / warningDist);
          if (en.type === 'bird') AudioSystem.sounds.enemyType2(pan);
          else AudioSystem.sounds.enemyType1(pan);
        }
      }
    }
    // Check gaps: if next platform far away
    if (platforms.length > 1) {
      for (let i = 0; i < platforms.length - 1; i++) {
        const curr = platforms[i];
        const next = platforms[i + 1];
        const gapStart = curr.x + curr.w;
        const gapEnd = next.x;
        if (gapStart > penguin.x && gapStart < penguin.x + warningDist * 0.7) {
          const proximity = 1 - (gapStart - penguin.x) / (warningDist * 0.7);
          if (proximity > 0.5 && frameCount - lastWarningFrame > 45) {
            lastWarningFrame = frameCount;
            AudioSystem.sounds.gapWarning(0.3);
          }
        }
      }
    }
  }

  function cleanup() {
    const leftEdge = -200;
    platforms = platforms.filter(p => p.x + p.w > leftEdge);
    obstacles = obstacles.filter(o => o.x + o.w > leftEdge);
    enemies = enemies.filter(e => e.x + e.w > leftEdge);
    fish = fish.filter(f => !f.collected && f.x + f.w > leftEdge);
  }

  function updateHUD() {
    document.getElementById('hud-score').textContent = `PUNTOS: ${score}`;
    document.getElementById('hud-level').textContent = `NIVEL: ${(levelConfig && levelConfig.id) || 1}  🐟${fishCollected}/${FISH_TO_NEXT_LEVEL}`;
    const hearts = '❤️'.repeat(Math.ceil(health / 34)).padEnd(3, '🖤');
    document.getElementById('hud-lives').textContent = `VIDA: ${hearts}`;
    const hb = document.getElementById('health-bar');
    hb.style.width = health + '%';
    hb.style.background = health > 50 ? '#66bb6a' : health > 25 ? '#ffd54f' : '#ef5350';
  }

  // ─── GAME OVER / LEVEL COMPLETE ─────────────────────────────────────────────
  function triggerGameOver() {
    gameState = 'gameover';
    AudioSystem.sounds.die();
    AudioSystem.sounds.gameOver();
    Haptics.patterns.die();
    AudioSystem.stopMusic();
    announce(`Fin del juego. Puntuación final: ${score}. Nivel alcanzado: ${(levelConfig && levelConfig.id) || 1}.`);
    API.saveScore(score, (levelConfig && levelConfig.id) || 1, 'Jugador');
    document.getElementById('go-score').textContent = `Puntuación: ${score}`;
    document.getElementById('go-level').textContent = `Nivel alcanzado: ${(levelConfig && levelConfig.id) || 1}`;
    Screen.show('gameover');
    cancelAnimationFrame(raf);
  }

  function completeLevelflow() {
    gameState = 'levelcomplete';
    AudioSystem.sounds.levelComplete();
    Haptics.patterns.levelComplete();
    const lvlId = (levelConfig && levelConfig.id) || 1;
    announce(`¡Nivel ${lvlId} completado! Puntuación: ${score}.`);
    document.getElementById('lc-info').textContent = `Nivel ${lvlId} completado · ${fishCollected} peces recogidos`;
    document.getElementById('lc-score').textContent = `Puntuación: ${score}`;
    if (currentLevelIndex >= (levels.length || DEFAULT_LEVELS.length) - 1) {
      document.getElementById('btn-next-level').textContent = '¡JUEGO COMPLETADO!';
    } else {
      document.getElementById('btn-next-level').textContent = 'SIGUIENTE NIVEL';
    }
    Screen.show('levelcomplete');
    cancelAnimationFrame(raf);
  }

  // ─── DRAW ────────────────────────────────────────────────────────────────────
  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#07121f');
    grad.addColorStop(1, '#0d1f3c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Stars
    drawStars();

    // Platforms
    for (const plat of platforms) {
      drawPlatform(plat);
    }

    // Fish
    for (const f of fish) {
      if (!f.collected) drawFish(f);
    }

    // Obstacles
    for (const obs of obstacles) {
      drawObstacle(obs);
    }

    // Enemies
    for (const en of enemies) {
      drawEnemy(en);
    }

    // Particles
    drawParticles();

    // Penguin
    drawPenguin();

    // Gap indicators (visual hint)
    drawGapIndicators();
  }

  function drawStars() {
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    for (const s of bgStars) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlatform(plat) {
    // Ice/snow platform
    ctx.fillStyle = plat.type === 'ground' ? '#1a3a5c' : '#1e4976';
    ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
    // Snow top
    ctx.fillStyle = plat.type === 'ground' ? '#4a9cc7' : '#81d4fa';
    ctx.fillRect(plat.x, plat.y, plat.w, 4);
    // Side shading
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(plat.x, plat.y + plat.h - 4, plat.w, 4);
  }

  function drawFish(f) {
    const bob = Math.sin(f.bobTimer) * 3;
    const x = f.x, y = f.y + bob;
    ctx.save();
    ctx.fillStyle = '#4fc3f7';
    ctx.beginPath();
    ctx.ellipse(x + f.w * 0.45, y + f.h / 2, f.w * 0.45, f.h * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tail
    ctx.fillStyle = '#81d4fa';
    ctx.beginPath();
    ctx.moveTo(x + f.w, y + f.h / 2);
    ctx.lineTo(x + f.w * 1.4, y);
    ctx.lineTo(x + f.w * 1.4, y + f.h);
    ctx.closePath();
    ctx.fill();
    // Eye
    ctx.fillStyle = '#1a1a2e';
    ctx.beginPath();
    ctx.arc(x + 6, y + f.h * 0.4, 2, 0, Math.PI * 2);
    ctx.fill();
    // Glow
    ctx.shadowBlur = 12;
    ctx.shadowColor = '#4fc3f7';
    ctx.strokeStyle = 'rgba(79,195,247,0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 2, y - 2, f.w + 4, f.h + 4);
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  function drawObstacle(obs) {
    ctx.save();
    if (obs.type === 'spike') {
      ctx.fillStyle = '#b0bec5';
      // Draw spikes (triangles)
      const spikeCount = 3;
      const sw = obs.w / spikeCount;
      for (let i = 0; i < spikeCount; i++) {
        ctx.beginPath();
        ctx.moveTo(obs.x + i * sw, obs.y + obs.h);
        ctx.lineTo(obs.x + i * sw + sw / 2, obs.y);
        ctx.lineTo(obs.x + (i + 1) * sw, obs.y + obs.h);
        ctx.closePath();
        ctx.fill();
      }
    } else if (obs.type === 'wall') {
      ctx.fillStyle = '#455a64';
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.fillStyle = '#546e7a';
      ctx.fillRect(obs.x + 2, obs.y + 2, obs.w - 4, 6);
    } else {
      ctx.fillStyle = 'rgba(100,180,255,0.7)';
      ctx.strokeStyle = '#81d4fa';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(obs.x + obs.w / 2, obs.y);
      ctx.lineTo(obs.x + obs.w, obs.y + obs.h);
      ctx.lineTo(obs.x, obs.y + obs.h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEnemy(en) {
    ctx.save();
    if (en.type === 'crab') {
      ctx.fillStyle = '#ef5350';
      ctx.fillRect(en.x, en.y + 8, en.w, en.h - 8);
      // Claws
      ctx.fillStyle = '#e53935';
      ctx.fillRect(en.x - 8, en.y + 12, 10, 8);
      ctx.fillRect(en.x + en.w - 2, en.y + 12, 10, 8);
      // Eyes
      ctx.fillStyle = 'white';
      ctx.fillRect(en.x + 6, en.y + 10, 5, 5);
      ctx.fillRect(en.x + en.w - 11, en.y + 10, 5, 5);
      ctx.fillStyle = '#1a1a2e';
      ctx.fillRect(en.x + 8, en.y + 11, 3, 3);
      ctx.fillRect(en.x + en.w - 9, en.y + 11, 3, 3);
    } else {
      // Bird
      ctx.fillStyle = '#78909c';
      ctx.beginPath();
      ctx.ellipse(en.x + en.w / 2, en.y + en.h / 2, en.w / 2, en.h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Wing flap
      const wingAng = Math.sin(en.animTimer * 0.15) * 0.4;
      ctx.fillStyle = '#546e7a';
      ctx.save();
      ctx.translate(en.x + en.w / 2, en.y + en.h / 2);
      ctx.rotate(wingAng);
      ctx.fillRect(-en.w / 2 - 8, -4, en.w + 16, 8);
      ctx.restore();
      // Beak
      ctx.fillStyle = '#ffcc02';
      ctx.fillRect(en.x, en.y + en.h / 2 - 3, 8, 6);
    }
    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      const alpha = p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPenguin() {
    const p = penguin;
    const blink = invincibilityFrames > 0 && Math.floor(frameCount / 5) % 2 === 0;
    if (blink) return;

    ctx.save();
    ctx.translate(p.x + PENGUIN_W / 2, p.y + PENGUIN_H / 2);
    if (!p.facingRight) ctx.scale(-1, 1);

    // Body
    ctx.fillStyle = '#1a237e';
    ctx.beginPath();
    ctx.ellipse(0, 4, PENGUIN_W / 2, PENGUIN_H / 2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Belly
    ctx.fillStyle = '#e3f2fd';
    ctx.beginPath();
    ctx.ellipse(2, 6, PENGUIN_W / 3, PENGUIN_H / 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.fillStyle = '#1a237e';
    ctx.beginPath();
    ctx.arc(2, -PENGUIN_H / 2 + 10, 14, 0, Math.PI * 2);
    ctx.fill();

    // Eye white
    ctx.fillStyle = 'white';
    ctx.beginPath();
    ctx.arc(9, -PENGUIN_H / 2 + 7, 5, 0, Math.PI * 2);
    ctx.fill();
    // Pupil
    ctx.fillStyle = '#1a1a2e';
    ctx.beginPath();
    ctx.arc(10, -PENGUIN_H / 2 + 7, 3, 0, Math.PI * 2);
    ctx.fill();
    // Shine
    ctx.fillStyle = 'white';
    ctx.beginPath();
    ctx.arc(11, -PENGUIN_H / 2 + 6, 1, 0, Math.PI * 2);
    ctx.fill();

    // Beak
    ctx.fillStyle = '#ffb300';
    ctx.beginPath();
    ctx.moveTo(14, -PENGUIN_H / 2 + 9);
    ctx.lineTo(20, -PENGUIN_H / 2 + 12);
    ctx.lineTo(14, -PENGUIN_H / 2 + 15);
    ctx.closePath();
    ctx.fill();

    // Flippers
    ctx.fillStyle = '#0d47a1';
    const flipperY = p.onGround ? 2 : Math.sin(frameCount * 0.2) * 4;
    ctx.fillRect(-PENGUIN_W / 2 - 6, flipperY, 8, 18);

    // Feet
    ctx.fillStyle = '#ffb300';
    if (p.onGround) {
      const footAnim = p.onGround && (leftKeyHeld || rightKeyHeld) ? Math.sin(frameCount * 0.3) * 4 : 0;
      ctx.fillRect(-8, PENGUIN_H / 2 - 4, 12, 8);
      ctx.fillRect(4, PENGUIN_H / 2 - 4 + footAnim, 12, 8);
    }

    ctx.restore();
  }

  function drawGapIndicators() {
    // Draw small downward arrows before gaps as visual cues
    ctx.save();
    ctx.fillStyle = 'rgba(255,200,0,0.5)';
    for (let i = 0; i < platforms.length - 1; i++) {
      const curr = platforms[i];
      const next = platforms[i + 1];
      const gapStart = curr.x + curr.w;
      if (gapStart > 0 && gapStart < W) {
        ctx.beginPath();
        ctx.moveTo(gapStart + 10, curr.y - 12);
        ctx.lineTo(gapStart + 16, curr.y - 4);
        ctx.lineTo(gapStart + 4, curr.y - 4);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // ─── GAME LOOP ───────────────────────────────────────────────────────────────
  function loop() {
    update();
    draw();
    if (gameState === 'playing') {
      raf = requestAnimationFrame(loop);
    }
  }

  function startGame() {
    AudioSystem.init();
    AudioSystem.resume();
    initGame();
    Screen.show('game');
    AudioSystem.startMusic();
    raf = requestAnimationFrame(loop);
  }

  function pauseGame() {
    if (gameState !== 'playing') return;
    gameState = 'paused';
    cancelAnimationFrame(raf);
    document.getElementById('pause-overlay').classList.add('visible');
    announce('Juego pausado. Presiona P para continuar.');
  }

  function resumeGame() {
    if (gameState !== 'paused') return;
    gameState = 'playing';
    document.getElementById('pause-overlay').classList.remove('visible');
    raf = requestAnimationFrame(loop);
    announce('Juego reanudado.');
  }

  // ─── INPUT ───────────────────────────────────────────────────────────────────
  document.addEventListener('keydown', (e) => {
    AudioSystem.resume();
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') leftKeyHeld = true;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') rightKeyHeld = true;
    if ((e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') && !e.repeat) {
      e.preventDefault();
      if (gameState === 'playing' && penguin && penguin.onGround) {
        penguin.vy = JUMP_FORCE;
        penguin.onGround = false;
        AudioSystem.sounds.jump();
        Haptics.patterns.jump();
      }
    }
    if (e.code === 'KeyP' && !e.repeat) {
      if (gameState === 'playing') pauseGame();
      else if (gameState === 'paused') resumeGame();
    }
    if (e.code === 'Escape') {
      if (gameState === 'playing') pauseGame();
    }
  });

  document.addEventListener('keyup', (e) => {
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') leftKeyHeld = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') rightKeyHeld = false;
  });

  // ─── SETTINGS ────────────────────────────────────────────────────────────────
  function bindRangeInput(id, valId, format, key) {
    const el = document.getElementById(id);
    const valEl = document.getElementById(valId);
    if (!el) return;
    el.addEventListener('input', () => {
      valEl.textContent = format(parseFloat(el.value));
      settings[key] = parseFloat(el.value);
      AudioSystem.applySettings(settings);
      Haptics.applySettings(settings);
      AudioSystem.sounds.settingChange();
    });
  }

  function loadSettingsUI() {
    document.getElementById('setting-volume').value = settings.volume;
    document.getElementById('val-volume').textContent = Math.round(settings.volume * 100) + '%';
    document.getElementById('setting-music').value = settings.musicVolume;
    document.getElementById('val-music').textContent = Math.round(settings.musicVolume * 100) + '%';
    document.getElementById('setting-sfx').value = settings.sfxVolume;
    document.getElementById('val-sfx').textContent = Math.round(settings.sfxVolume * 100) + '%';
    document.getElementById('setting-speed').value = settings.soundSpeed;
    document.getElementById('val-speed').textContent = settings.soundSpeed.toFixed(1) + 'x';
    document.getElementById('setting-haptic').checked = settings.hapticEnabled;
    document.getElementById('setting-haptic-intensity').value = settings.hapticIntensity;
    document.getElementById('val-haptic').textContent = settings.hapticIntensity.toFixed(1) + 'x';
    document.getElementById('setting-warning').value = settings.proximityWarningDistance;
    document.getElementById('val-warning').textContent = settings.proximityWarningDistance + 'px';
  }

  function gatherSettingsFromUI() {
    return {
      volume: parseFloat(document.getElementById('setting-volume').value),
      musicVolume: parseFloat(document.getElementById('setting-music').value),
      sfxVolume: parseFloat(document.getElementById('setting-sfx').value),
      soundSpeed: parseFloat(document.getElementById('setting-speed').value),
      hapticEnabled: document.getElementById('setting-haptic').checked,
      hapticIntensity: parseFloat(document.getElementById('setting-haptic-intensity').value),
      proximityWarningDistance: parseFloat(document.getElementById('setting-warning').value),
    };
  }

  // ─── SCORES UI ───────────────────────────────────────────────────────────────
  async function showScores() {
    Screen.show('scores');
    const data = await API.getScores();
    const container = document.getElementById('scores-content');
    if (!data || !data.highScores || data.highScores.length === 0) {
      container.innerHTML = '<div class="scores-empty">No hay puntuaciones todavía.<br>¡Juega para registrar la primera!</div>';
      announce('Sin puntuaciones aún.');
      return;
    }
    const rows = data.highScores.map((s, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${escapeHTML(s.playerName || 'Jugador')}</td>
        <td>${s.score}</td>
        <td>Nivel ${s.level}</td>
        <td>${new Date(s.date).toLocaleDateString('es')}</td>
      </tr>`).join('');
    container.innerHTML = `
      <table class="scores-table" aria-label="Tabla de puntuaciones">
        <thead><tr>
          <th>#</th><th>Jugador</th><th>Puntos</th><th>Nivel</th><th>Fecha</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
    announce(`${data.highScores.length} puntuaciones cargadas. Mejor: ${data.highScores[0].score} puntos.`);
  }

  function escapeHTML(str) {
    return str.replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  }

  // ─── SNOW PARTICLES ─────────────────────────────────────────────────────────
  function initSnow() {
    const container = document.getElementById('snow-container');
    for (let i = 0; i < 25; i++) {
      const el = document.createElement('span');
      el.className = 'snowflake';
      el.textContent = '❄';
      el.style.left = Math.random() * 100 + '%';
      el.style.animationDuration = (4 + Math.random() * 6) + 's';
      el.style.animationDelay = (-Math.random() * 10) + 's';
      el.style.fontSize = (0.6 + Math.random() * 0.8) + 'rem';
      container.appendChild(el);
    }
  }

  function initBgStars() {
    bgStars = [];
    for (let i = 0; i < 80; i++) {
      bgStars.push({
        x: Math.random() * W,
        y: Math.random() * H * 0.6,
        r: 0.5 + Math.random() * 1.2
      });
    }
  }

  // ─── BOOT ────────────────────────────────────────────────────────────────────
  async function boot() {
    canvas = document.getElementById('game-canvas');
    ctx = canvas.getContext('2d');
    initSnow();
    initBgStars();

    // Load settings from backend
    const savedSettings = await API.getSettings();
    if (savedSettings) {
      settings = { ...settings, ...savedSettings };
      AudioSystem.applySettings(settings);
      Haptics.applySettings(settings);
    }
    loadSettingsUI();

    // Load levels
    const savedLevels = await API.getLevels();
    if (savedLevels && savedLevels.length) levels = savedLevels;
    else levels = DEFAULT_LEVELS;

    // Top score in menu
    const scoresData = await API.getScores();
    if (scoresData && scoresData.highScores && scoresData.highScores.length > 0) {
      document.getElementById('menu-top-score').textContent =
        `🏆 Mejor puntuación: ${scoresData.highScores[0].score} pts`;
    }

    // Bind settings inputs
    bindRangeInput('setting-volume', 'val-volume', v => Math.round(v*100)+'%', 'volume');
    bindRangeInput('setting-music', 'val-music', v => Math.round(v*100)+'%', 'musicVolume');
    bindRangeInput('setting-sfx', 'val-sfx', v => Math.round(v*100)+'%', 'sfxVolume');
    bindRangeInput('setting-speed', 'val-speed', v => v.toFixed(1)+'x', 'soundSpeed');
    bindRangeInput('setting-haptic-intensity', 'val-haptic', v => v.toFixed(1)+'x', 'hapticIntensity');
    bindRangeInput('setting-warning', 'val-warning', v => v+'px', 'proximityWarningDistance');
    document.getElementById('setting-haptic').addEventListener('change', (e) => {
      settings.hapticEnabled = e.target.checked;
      Haptics.applySettings(settings);
      AudioSystem.sounds.settingChange();
    });

    // Bind buttons
    document.getElementById('btn-play').addEventListener('click', () => {
      AudioSystem.init();
      AudioSystem.sounds.menuSelect();
      startGame();
    });
    document.getElementById('btn-scores').addEventListener('click', () => {
      AudioSystem.sounds.menuSelect();
      showScores();
    });
    document.getElementById('btn-settings').addEventListener('click', () => {
      AudioSystem.sounds.menuSelect();
      loadSettingsUI();
      Screen.show('settings');
    });
    document.getElementById('btn-save-settings').addEventListener('click', async () => {
      const s = gatherSettingsFromUI();
      settings = { ...settings, ...s };
      AudioSystem.applySettings(settings);
      Haptics.applySettings(settings);
      await API.saveSettings(settings);
      AudioSystem.sounds.menuSelect();
      announce('Configuración guardada.');
      Screen.show('menu');
    });
    document.getElementById('btn-reset-settings').addEventListener('click', async () => {
      await API.resetSettings();
      const def = await API.getSettings();
      if (def) { settings = { ...settings, ...def }; loadSettingsUI(); }
      AudioSystem.sounds.menuSelect();
      announce('Configuración restablecida.');
    });
    document.getElementById('btn-back-settings').addEventListener('click', () => {
      AudioSystem.sounds.menuSelect();
      Screen.show('menu');
    });
    document.getElementById('btn-back-scores').addEventListener('click', () => {
      AudioSystem.sounds.menuSelect();
      Screen.show('menu');
    });
    document.getElementById('btn-replay').addEventListener('click', () => {
      AudioSystem.sounds.menuSelect();
      startGame();
    });
    document.getElementById('btn-go-menu').addEventListener('click', () => {
      AudioSystem.sounds.menuSelect();
      AudioSystem.startMusic();
      Screen.show('menu');
    });
    document.getElementById('btn-resume').addEventListener('click', () => {
      resumeGame();
    });
    document.getElementById('btn-quit').addEventListener('click', () => {
      gameState = 'menu';
      document.getElementById('pause-overlay').classList.remove('visible');
      cancelAnimationFrame(raf);
      AudioSystem.stopMusic();
      Screen.show('menu');
    });
    document.getElementById('btn-next-level').addEventListener('click', () => {
      AudioSystem.sounds.menuSelect();
      if (currentLevelIndex < levels.length - 1) {
        currentLevelIndex++;
        fishCollected = 0;
        startLevel();
        Screen.show('game');
        AudioSystem.startMusic();
        raf = requestAnimationFrame(loop);
      } else {
        // All levels done - back to menu
        Screen.show('menu');
        announce('¡Felicidades! Has completado todos los niveles.');
      }
    });

    Screen.show('menu');
    announce('Bienvenido a Penguin Jump. Juego de plataformas para ciegos. Pulsa Jugar para comenzar.');
  }

  window.addEventListener('DOMContentLoaded', boot);
})();
