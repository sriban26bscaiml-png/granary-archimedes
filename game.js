/* Granary Archimedes — HTML5 Canvas Logic Puzzle Game */
(() => {
  'use strict';

  // ---- Audio (procedural Web Audio foley) ----
  const AudioFX = {
    ctx: null,
    enabled: true,
    ensure() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    },
    thud(heavy = 1) {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(125 - Math.min(40, heavy * 6), t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    },
    clink() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      [880, 1320].forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t + i * 0.015);
        gain.gain.setValueAtTime(0.08, t + i * 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22 + i * 0.04);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t + i * 0.015);
        osc.stop(t + 0.28 + i * 0.04);
      });
    },
    splash() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const bufSize = Math.floor(ctx.sampleRate * 0.26);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.35));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(650, t);
      filter.frequency.exponentialRampToValueAtTime(1600, t + 0.18);
      filter.Q.value = 1.4;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      noise.connect(filter).connect(gain).connect(ctx.destination);
      noise.start(t);
    },
    win() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      [392, 493.88, 587.33, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const st = t + i * 0.09;
        osc.frequency.setValueAtTime(freq, st);
        gain.gain.setValueAtTime(0.11, st);
        gain.gain.exponentialRampToValueAtTime(0.001, st + 0.55);
        osc.connect(gain).connect(ctx.destination);
        osc.start(st);
        osc.stop(st + 0.58);
      });
    },
    lastBounceAt: 0,
    bounce(pitchMult = 1) {
      const now = performance.now();
      if (now - this.lastBounceAt < 90) return;
      this.lastBounceAt = now;
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const base = (520 + Math.random() * 160) * pitchMult;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.35, t + 0.09);
      gain.gain.setValueAtTime(0.06, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    },
  };

  // ---- Level Definitions ----
  // Kinds: 'grain' (sack), 'brass' (weight), 'marble' (block), 'cedar' (crate, floats), 'amphora' (clay jar)
  // For buoyancy: item floats if mass < volume (density < 1), otherwise sinks.
  const LEVELS = [
    {
      id: 1,
      title: 'First Balance',
      mode: 'balance',
      hint: 'Drag the 2 kg Water Parcel onto R1 (right side, d=1) to match the 2 kg Grain Sack at L1.',
      fixed: [
        { slot: 'L1', kind: 'grain', label: 'Grain', mass: 2, volume: 2 },
      ],
      items: [
        { id: 'l1-a', kind: 'water', label: 'Water', mass: 2, volume: 2 },
      ],
      goals: {
        balance: true,
        minPlacedOnBeam: 1,
        upperCisternTarget: 3,
      },
      tip: 'Tutorial: Balance the beam with the 2 kg Water Parcel AND guide 3 water parcels into the upper cistern!',
    },
    {
      id: 2,
      title: 'The Fulcrum Trick',
      mode: 'balance',
      hint: 'Place the 2 kg Water Parcel at R3 (2 × 3 = 6) and steer 4 water parcels past the bumper walls & cogged auger hoppers into the upper cistern.',
      fixed: [
        { slot: 'L1', kind: 'grain', label: 'Grain', mass: 6, volume: 4 },
      ],
      items: [
        { id: 'l2-a', kind: 'water', label: 'Water', mass: 2, volume: 2 },
        { id: 'l2-b', kind: 'water', label: 'Water', mass: 1, volume: 1 },
      ],
      goals: {
        balance: true,
        minPlacedOnBeam: 1,
        upperCisternTarget: 4,
      },
      tip: 'Level 2: Complex pathways! Balance the beam AND guide 4 water parcels past the extra bumpers & auger hoppers.',
    },
    {
      id: 3,
      title: 'Eureka! Displacement',
      mode: 'cistern',
      hint: 'Drop items into the water cistern so displaced volume equals 5 L. Remember: floating wood displaces less than its full volume!',
      fixed: [],
      items: [
        { id: 'l3-a', kind: 'water', label: 'Water', mass: 2, volume: 2 },
        { id: 'l3-b', kind: 'water', label: 'Water', mass: 3, volume: 3 },
        { id: 'l3-c', kind: 'cedar', label: 'Cedar', mass: 1, volume: 3 },
        { id: 'l3-d', kind: 'brass', label: 'Brass', mass: 3, volume: 1 },
      ],
      goals: {
        waterTarget: 5,
        waterTol: 0.15,
      },
      tip: 'Sinking items displace their full Volume (V). Floating items displace only their Mass (m).',
    },
    {
      id: 4,
      title: 'Twin Scales of Syracuse',
      mode: 'balance',
      hint: 'Place the 3 kg Brass at R2 (τ = 6) and the 2 kg Grain at R3 (τ = 6) to balance 12 on the left — or use both sides!',
      fixed: [
        { slot: 'L3', kind: 'grain', label: 'Grain', mass: 4, volume: 3 },
      ],
      items: [
        { id: 'l4-a', kind: 'water', label: 'Water', mass: 3, volume: 3 },
        { id: 'l4-b', kind: 'water', label: 'Water', mass: 2, volume: 2 },
        { id: 'l4-c', kind: 'water', label: 'Water', mass: 1, volume: 1 },
      ],
      goals: {
        balance: true,
        minPlacedOnBeam: 2,
      },
      tip: 'Use at least 2 movable items to equalize the total torque on both sides.',
    },
    {
      id: 5,
      title: 'Grain & Cistern',
      mode: 'both',
      hint: 'Balance 6 kg at L1 (τ = 6) using the 2 kg Brass at R3, and drop the 3 L Amphora + 3 L Marble? Wait: check the cistern target of 6 L!',
      fixed: [
        { slot: 'L1', kind: 'grain', label: 'Grain', mass: 6, volume: 4 },
      ],
      items: [
        { id: 'l5-a', kind: 'brass', label: 'Brass', mass: 2, volume: 1 },
        { id: 'l5-b', kind: 'amphora', label: 'Amphora', mass: 4, volume: 3 },
        { id: 'l5-c', kind: 'marble', label: 'Marble', mass: 5, volume: 3 },
        { id: 'l5-d', kind: 'cedar', label: 'Cedar', mass: 1, volume: 4 },
      ],
      goals: {
        balance: true,
        waterTarget: 6,
        waterTol: 0.15,
        minPlacedOnBeam: 1,
      },
      tip: 'Solve both challenges together: level the beam AND hit the 6 L water mark.',
    },
    {
      id: 6,
      title: 'Grand Archimedes Granary',
      mode: 'both',
      hint: 'Balance the 5 kg Grain at L2 (τ = 10) using 2 kg Brass at R2 (4) and 3 kg Marble at R2? No, one per slot! Try 2 kg at R2 (4) + 2 kg at R3 (6) = 10, then sink Marble + Amphora + Brass for 7 L!',
      fixed: [
        { slot: 'L2', kind: 'grain', label: 'Grain', mass: 5, volume: 4 },
      ],
      items: [
        { id: 'l6-a', kind: 'brass', label: 'Brass', mass: 2, volume: 1 },
        { id: 'l6-b', kind: 'grain', label: 'Grain', mass: 2, volume: 2 },
        { id: 'l6-c', kind: 'marble', label: 'Marble', mass: 6, volume: 3 },
        { id: 'l6-d', kind: 'amphora', label: 'Amphora', mass: 5, volume: 3 },
        { id: 'l6-e', kind: 'brass', label: 'Brass', mass: 4, volume: 1 },
        { id: 'l6-f', kind: 'cedar', label: 'Cedar', mass: 1, volume: 3 },
      ],
      goals: {
        balance: true,
        waterTarget: 7,
        waterTol: 0.15,
        minPlacedOnBeam: 2,
      },
      tip: 'The final test: balance torque τ = 10 on the right AND displace exactly 7 L in the cistern.',
    },
  ];

  // ---- DOM References ----
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const levelSubtitle = document.getElementById('level-subtitle');
  const goalStrip = document.getElementById('goal-strip');
  const hudLevelBadge = document.getElementById('hud-level-badge');
  const hudWaterBar = document.getElementById('hud-water-bar');
  const hudWaterPct = document.getElementById('hud-water-pct');
  const hudTimer = document.getElementById('hud-timer');
  const hudStatusBadge = document.getElementById('hud-status-badge');
  const statusTip = document.getElementById('status-tip');
  const hintToast = document.getElementById('hint-toast');
  const hintText = document.getElementById('hint-text');

  const startOverlay = document.getElementById('start-overlay');
  const levelsOverlay = document.getElementById('levels-overlay');
  const levelsGrid = document.getElementById('levels-grid');
  const winOverlay = document.getElementById('win-overlay');
  const winTitle = document.getElementById('win-title');
  const winMessage = document.getElementById('win-message');
  const winStars = document.getElementById('win-stars');
  const winScore = document.getElementById('win-score');
  const loseOverlay = document.getElementById('lose-overlay');

  // ---- State ----
  let width = 1000;
  let height = 600;
  let dpr = 1;

  let currentLevelIdx = 0;
  let completedStars = JSON.parse(localStorage.getItem('granary_archimedes_stars') || '{}');
  let hintsUsedThisLevel = 0;
  let gameStarted = false;
  let levelWon = false;
  let levelLost = false;
  let timeRemaining = 90;
  let winDelayTimer = 0;

  let items = []; // active movable + fixed items
  let dragging = null; // { item, offsetX, offsetY }

  // Interactive Archimedes screw-pumps state
  let screwPumps = [
    { id: 'lower', angleOffset: 0, spinAngle: 0, spinVel: 0, pumpBoost: 0 },
    { id: 'upper', angleOffset: 0, spinAngle: 0, spinVel: 0, pumpBoost: 0 },
  ];
  let screwDrag = null; // { pump, mode: 'spin' | 'align', lastAngle }
  let hoveredScrew = null; // { pump, mode }
  const keysDown = new Set();

  // Ambient rebounding water parcels & angled bumper walls
  let streamParcels = [];
  let streamSpawnTimer = 0;
  let upperCisternCollected = 0;
  let rippleRings = [];
  let bumperFlashes = [0, 0, 0, 0];

  function triggerReboundFX(x, y, color = '#7ee8ff', pitch = 1) {
    spawnSplash(x, y, 7);
    rippleRings.push({ x, y, r: 6, maxR: 28, age: 0, life: 0.42, color });
    AudioFX.bounce(pitch);
  }
  function getBumperWalls() {
    const upperY = height * 0.27;
    const midY = height * 0.47;
    const all = [
      // Upper-left angled deflector redirecting parcels down-right across the upper terrace
      { x1: width * 0.14, y1: upperY - 4, x2: width * 0.22, y2: upperY + 34 },
      // Mid-right angled deflector bouncing parcels toward the Archimedes cistern / lower channel
      { x1: width * 0.72, y1: midY - 22, x2: width * 0.81, y2: midY + 14 },
      // Lower-left angled rebound wall bouncing parcels into the mid-channel
      { x1: width * 0.13, y1: midY + 32, x2: width * 0.21, y2: midY - 2 },
    ];
    // Level 1 uses a single gentle bumper wall; Level 2+ introduces all 3 angled deflectors
    if (currentLevelIdx === 0) return [all[0]];
    if (currentLevelIdx === 1) {
      return [
        ...all,
        // Extra upper-mid angled deflector for Level 2's more complicated rebound pathway
        { x1: width * 0.56, y1: upperY + 38, x2: width * 0.65, y2: upperY + 12 },
      ];
    }
    return all;
  }

  // Cogged auger hoppers acting as moving obstacles that block incorrect water pathways
  function getAugerHoppers() {
    const upperY = height * 0.27;
    const midY = height * 0.47;
    const all = [
      {
        x: width * 0.46 + Math.sin(waterWaveTime * 1.15) * 44,
        y: upperY + 18,
        railX1: width * 0.46 - 44,
        railY1: upperY + 18,
        railX2: width * 0.46 + 44,
        railY2: upperY + 18,
        r: 22,
        spinDir: 1,
      },
      {
        x: width * 0.56,
        y: midY + 12 + Math.sin(waterWaveTime * 1.4 + 1.2) * 28,
        railX1: width * 0.56,
        railY1: midY + 12 - 28,
        railX2: width * 0.56,
        railY2: midY + 12 + 28,
        r: 24,
        spinDir: -1,
      },
      {
        x: width * 0.27 + Math.cos(waterWaveTime * 1.05 + 0.6) * 34,
        y: midY + 28,
        railX1: width * 0.27 - 34,
        railY1: midY + 28,
        railX2: width * 0.27 + 34,
        railY2: midY + 28,
        r: 20,
        spinDir: 1,
      },
    ];
    // Progressively introduce auger hopper obstacles after Level 1
    if (currentLevelIdx === 0) return [];
    if (currentLevelIdx === 1) return [all[0], all[1]];
    if (currentLevelIdx === 2) return [all[0], all[1]];
    return all;
  }

  // Physics animation state
  let beamAngle = 0;
  let beamVel = 0;
  let waterDisplay = 0; // liters displayed
  let waterWaveTime = 0;
  let waterRipple = 0;
  let particles = [];
  let hoveredSlot = null;
  let hoveredCistern = false;

  // Layout geometry computed on resize
  let layout = {};

  const SLOTS = [
    { id: 'L3', side: -1, dist: 3 },
    { id: 'L2', side: -1, dist: 2 },
    { id: 'L1', side: -1, dist: 1 },
    { id: 'R1', side: 1, dist: 1 },
    { id: 'R2', side: 1, dist: 2 },
    { id: 'R3', side: 1, dist: 3 },
  ];

  // ---- Resize & Layout ----
  function computeLayout() {
    const rect = canvas.parentElement.getBoundingClientRect();
    width = Math.max(320, rect.width);
    height = Math.max(320, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const lvl = LEVELS[currentLevelIdx];
    const hasCistern = lvl.mode === 'cistern' || lvl.mode === 'both';
    const hasBeam = lvl.mode === 'balance' || lvl.mode === 'both';

    const trayH = Math.min(118, Math.max(92, height * 0.2));
    const trayY = height - trayH - 12;
    const playH = trayY - 18;

    const beamCenterX = hasCistern ? width * 0.37 : width * 0.5;
    const beamWidth = hasCistern ? Math.min(470, width * 0.58) : Math.min(580, width * 0.78);
    const fulcrumY = playH * 0.62 + 12;
    const step = (beamWidth * 0.44) / 3;

    const cisternW = hasBeam ? Math.min(200, width * 0.22) : Math.min(260, width * 0.46);
    const cisternH = Math.min(290, playH * 0.72);
    const cisternX = hasBeam ? Math.max(width * 0.74, beamCenterX + beamWidth * 0.5 + 36) : width * 0.5 - cisternW * 0.5;
    const cisternY = playH * 0.5 - cisternH * 0.42 + 12;

    layout = {
      hasBeam,
      hasCistern,
      beamCenterX,
      beamWidth,
      fulcrumY,
      step,
      cisternX: Math.min(width - cisternW - 28, cisternX),
      cisternY,
      cisternW,
      cisternH,
      maxLiters: 10,
      baseWaterL: 2.5,
      trayX: Math.max(20, width * 0.06),
      trayY,
      trayW: width - Math.max(40, width * 0.12),
      trayH,
    };
  }

  function getSlotWorldPos(slotId, angle = beamAngle) {
    const s = SLOTS.find((x) => x.id === slotId);
    const localX = s.side * s.dist * layout.step;
    const localY = -12;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return {
      x: layout.beamCenterX + localX * cos - localY * sin,
      y: layout.fulcrumY - 26 + localX * sin + localY * cos,
    };
  }

  function getTrayPositions() {
    const trayItems = items.filter((it) => !it.fixed && it.location === 'tray');
    const gap = 14;
    const itemW = 74;
    const totalW = trayItems.length * itemW + Math.max(0, trayItems.length - 1) * gap;
    let startX = layout.trayX + (layout.trayW - totalW) * 0.5;
    const y = layout.trayY + layout.trayH * 0.5 + 6;
    trayItems.forEach((it) => {
      it.homeX = startX + itemW * 0.5;
      it.homeY = y;
      if (!dragging || dragging.item !== it) {
        it.x += (it.homeX - it.x) * 0.25;
        it.y += (it.homeY - it.y) * 0.25;
      }
      startX += itemW + gap;
    });
  }

  // ---- Level Loading ----
  function loadLevel(idx) {
    currentLevelIdx = (idx + LEVELS.length) % LEVELS.length;
    const lvl = LEVELS[currentLevelIdx];
    levelWon = false;
    levelLost = false;
    timeRemaining = currentLevelIdx === 0 ? 90 : 120;
    winDelayTimer = 0;
    hintsUsedThisLevel = 0;
    beamAngle = 0;
    beamVel = 0;
    waterDisplay = 0;
    waterRipple = 0;
    particles = [];
    dragging = null;
    upperCisternCollected = 0;
    hintToast.classList.add('hidden');
    winOverlay.classList.add('hidden');
    loseOverlay.classList.add('hidden');

    items = [];
    // Fixed items on beam
    lvl.fixed.forEach((f, i) => {
      items.push({
        id: `fixed-${i}`,
        kind: f.kind,
        label: f.label,
        mass: f.mass,
        volume: f.volume,
        fixed: true,
        location: 'beam',
        slot: f.slot,
        x: 0,
        y: 0,
        homeX: 0,
        homeY: 0,
        bobPhase: Math.random() * Math.PI * 2,
      });
    });

    // Movable items
    lvl.items.forEach((it, i) => {
      items.push({
        ...it,
        fixed: false,
        location: 'tray',
        slot: null,
        x: width * 0.5 + (i - lvl.items.length / 2) * 80,
        y: height - 80,
        homeX: 0,
        homeY: 0,
        cisternIndex: 0,
        bobPhase: Math.random() * Math.PI * 2,
      });
    });

    computeLayout();
    getTrayPositions();
    items.forEach((it) => {
      if (it.location === 'tray') {
        it.x = it.homeX;
        it.y = it.homeY;
      }
    });

    levelSubtitle.textContent = `Level ${lvl.id} — ${lvl.title}`;
    statusTip.textContent = lvl.tip;
    updateGoalsUI();
  }

  // ---- Physics Calculations ----
  function computeTorques() {
    let left = 0;
    let right = 0;
    let placedMovable = 0;
    items.forEach((it) => {
      if (it.location === 'beam' && it.slot) {
        const s = SLOTS.find((x) => x.id === it.slot);
        if (s.side < 0) left += it.mass * s.dist;
        else right += it.mass * s.dist;
        if (!it.fixed) placedMovable++;
      }
    });
    return { left, right, diff: right - left, placedMovable };
  }

  function computeDisplacement() {
    let total = 0;
    items.forEach((it) => {
      if (it.location === 'cistern') {
        // Archimedes' principle: floating objects displace water equal to their mass (since water density = 1 kg/L);
        // sinking objects displace their full volume.
        total += Math.min(it.mass, it.volume);
      }
    });
    return total;
  }

  function checkGoals() {
    const lvl = LEVELS[currentLevelIdx];
    const t = computeTorques();
    const disp = computeDisplacement();
    const results = [];
    let allMet = true;

    if (lvl.goals.balance) {
      const balanced = Math.abs(t.diff) < 0.01 && t.placedMovable >= (lvl.goals.minPlacedOnBeam || 0);
      results.push({
        label: `Scale: L ${t.left} vs R ${t.right}`,
        done: balanced,
      });
      if (!balanced) allMet = false;
    }

    if (typeof lvl.goals.waterTarget === 'number') {
      const ok = Math.abs(disp - lvl.goals.waterTarget) <= (lvl.goals.waterTol || 0.15);
      results.push({
        label: `Cistern: ${disp.toFixed(1)} / ${lvl.goals.waterTarget} L`,
        done: ok,
      });
      if (!ok) allMet = false;
    }

    if (typeof lvl.goals.upperCisternTarget === 'number') {
      const count = Math.min(upperCisternCollected, lvl.goals.upperCisternTarget);
      const ok = upperCisternCollected >= lvl.goals.upperCisternTarget;
      results.push({
        label: `Upper Cistern: ${count} / ${lvl.goals.upperCisternTarget}`,
        done: ok,
      });
      if (!ok) allMet = false;
    }

    return { results, allMet };
  }

  function updateGoalsUI() {
    const lvl = LEVELS[currentLevelIdx];
    const { results, allMet } = checkGoals();
    const disp = computeDisplacement();

    // Update level badge
    hudLevelBadge.textContent = `${lvl.id} / ${LEVELS.length}`;

    // Compute unified water progress percentage
    let progress = 0;
    let parts = 0;
    if (typeof lvl.goals.waterTarget === 'number' && lvl.goals.waterTarget > 0) {
      progress += Math.min(1, disp / lvl.goals.waterTarget);
      parts++;
    }
    if (typeof lvl.goals.upperCisternTarget === 'number' && lvl.goals.upperCisternTarget > 0) {
      progress += Math.min(1, upperCisternCollected / lvl.goals.upperCisternTarget);
      parts++;
    }
    if (parts === 0) {
      progress = allMet ? 1 : 0;
    } else {
      progress /= parts;
    }
    const pct = Math.round(progress * 100);
    hudWaterBar.style.width = `${pct}%`;
    hudWaterPct.textContent = `${pct}%`;

    // Update completion status pill
    hudStatusBadge.classList.remove('complete', 'failed');
    if (levelLost) {
      hudStatusBadge.textContent = "Time's Up";
      hudStatusBadge.classList.add('failed');
    } else if (levelWon || allMet) {
      hudStatusBadge.textContent = 'Complete!';
      hudStatusBadge.classList.add('complete');
    } else {
      hudStatusBadge.textContent = 'In Progress';
    }

    goalStrip.innerHTML = results
      .map(
        (r) =>
          `<div class="goal-pill ${r.done ? 'done' : ''}"><span class="dot"></span><span>${r.label}</span></div>`
      )
      .join('');
  }

  // ---- Particles ----
  function spawnDust(x, y, color = '#e9c46a', count = 10) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 25 + Math.random() * 65;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        r: 2 + Math.random() * 3,
        life: 0.45 + Math.random() * 0.25,
        age: 0,
        color,
        gravity: 90,
      });
    }
  }

  function spawnSplash(x, y, count = 16) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * 32,
        y,
        vx: (Math.random() - 0.5) * 140,
        vy: -90 - Math.random() * 120,
        r: 2.5 + Math.random() * 3.5,
        life: 0.55 + Math.random() * 0.3,
        age: 0,
        color: i % 3 === 0 ? '#d8f4ff' : '#4db3d6',
        gravity: 360,
      });
    }
  }

  // ---- Input Handling ----
  function getPointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  function hitTestItem(px, py) {
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (it.fixed) continue;
      if (Math.hypot(px - it.x, py - it.y) <= 34) {
        return it;
      }
    }
    return null;
  }

  function findNearestSlot(px, py) {
    if (!layout.hasBeam) return null;
    let best = null;
    let bestDist = 52;
    SLOTS.forEach((s) => {
      const occupied = items.some((it) => it.location === 'beam' && it.slot === s.id && (!dragging || it !== dragging.item));
      if (occupied) return;
      const p = getSlotWorldPos(s.id);
      const d = Math.hypot(px - p.x, py - p.y);
      if (d < bestDist) {
        bestDist = d;
        best = s.id;
      }
    });
    return best;
  }

  function isInsideCistern(px, py) {
    if (!layout.hasCistern) return false;
    return (
      px >= layout.cisternX - 10 &&
      px <= layout.cisternX + layout.cisternW + 10 &&
      py >= layout.cisternY - 24 &&
      py <= layout.cisternY + layout.cisternH + 10
    );
  }

  function getScrewGeometry(idx) {
    const upperY = height * 0.27;
    const midY = height * 0.47;
    const lowY = layout.trayY - 22;
    const base =
      idx === 0
        ? { x1: width * 0.04, y1: lowY + 4, x2: width * 0.16, y2: midY + 12 }
        : { x1: width * 0.88, y1: midY + 10, x2: width * 0.96, y2: upperY + 16 };
    const dx = base.x2 - base.x1;
    const dy = base.y2 - base.y1;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx) + screwPumps[idx].angleOffset;
    const gearX = base.x1 + Math.cos(angle) * (len - 4);
    const gearY = base.y1 + Math.sin(angle) * (len - 4);
    return { x1: base.x1, y1: base.y1, len, angle, gearX, gearY };
  }

  function hitTestScrew(px, py) {
    for (let i = 0; i < screwPumps.length; i++) {
      const g = getScrewGeometry(i);
      if (Math.hypot(px - g.gearX, py - g.gearY) <= 22) {
        return { pump: screwPumps[i], idx: i, mode: 'spin', geom: g };
      }
      // Distance to line segment of screw trough
      const dx = px - g.x1;
      const dy = py - g.y1;
      const cos = Math.cos(-g.angle);
      const sin = Math.sin(-g.angle);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      if (lx >= 0 && lx <= g.len && Math.abs(ly) <= 20) {
        return { pump: screwPumps[i], idx: i, mode: 'align', geom: g };
      }
    }
    return null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!gameStarted || levelWon) return;
    const p = getPointerPos(e);
    const it = hitTestItem(p.x, p.y);
    if (it) {
      canvas.setPointerCapture(e.pointerId);
      canvas.classList.add('dragging');
      dragging = {
        item: it,
        offsetX: p.x - it.x,
        offsetY: p.y - it.y,
      };
      it.prevLocation = it.location;
      it.prevSlot = it.slot;
      it.location = 'drag';
      it.slot = null;
      updateGoalsUI();
      return;
    }

    const sc = hitTestScrew(p.x, p.y);
    if (sc) {
      canvas.setPointerCapture(e.pointerId);
      canvas.classList.add('dragging');
      const refX = sc.mode === 'spin' ? sc.geom.gearX : sc.geom.x1;
      const refY = sc.mode === 'spin' ? sc.geom.gearY : sc.geom.y1;
      screwDrag = {
        pump: sc.pump,
        idx: sc.idx,
        mode: sc.mode,
        lastAngle: Math.atan2(p.y - refY, p.x - refX),
      };
      if (sc.mode === 'spin') AudioFX.clink();
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = getPointerPos(e);
    if (screwDrag) {
      const g = getScrewGeometry(screwDrag.idx);
      const refX = screwDrag.mode === 'spin' ? g.gearX : g.x1;
      const refY = screwDrag.mode === 'spin' ? g.gearY : g.y1;
      const curAngle = Math.atan2(p.y - refY, p.x - refX);
      let delta = curAngle - screwDrag.lastAngle;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;
      screwDrag.lastAngle = curAngle;

      if (screwDrag.mode === 'spin') {
        screwDrag.pump.spinAngle += delta;
        screwDrag.pump.spinVel = delta * 18;
        screwDrag.pump.pumpBoost = Math.min(2.5, screwDrag.pump.pumpBoost + Math.abs(delta) * 1.6);
      } else {
        screwDrag.pump.angleOffset = Math.max(-0.55, Math.min(0.55, screwDrag.pump.angleOffset + delta));
      }
      return;
    }

    if (!dragging) {
      hoveredScrew = hitTestScrew(p.x, p.y);
      canvas.style.cursor = hoveredScrew ? (hoveredScrew.mode === 'spin' ? 'pointer' : 'grab') : 'grab';
      return;
    }
    dragging.item.x = p.x - dragging.offsetX;
    dragging.item.y = p.y - dragging.offsetY;
    hoveredSlot = findNearestSlot(dragging.item.x, dragging.item.y);
    hoveredCistern = !hoveredSlot && isInsideCistern(dragging.item.x, dragging.item.y);
  });

  function releaseDrag() {
    if (screwDrag) {
      screwDrag = null;
      canvas.classList.remove('dragging');
      return;
    }
    if (!dragging) return;
    const it = dragging.item;
    const slot = findNearestSlot(it.x, it.y);
    if (slot) {
      it.location = 'beam';
      it.slot = slot;
      const pos = getSlotWorldPos(slot);
      it.x = pos.x;
      it.y = pos.y;
      if (it.kind === 'brass') AudioFX.clink();
      else AudioFX.thud(it.mass);
      spawnDust(pos.x, pos.y + 12, it.kind === 'grain' ? '#f1c967' : '#d6c3a5', 10);
    } else if (isInsideCistern(it.x, it.y)) {
      it.location = 'cistern';
      const inWater = items.filter((x) => x.location === 'cistern');
      it.cisternIndex = inWater.length - 1;
      waterRipple = Math.min(1.6, waterRipple + 0.9);
      AudioFX.splash();
      const wl = layout.baseWaterL + computeDisplacement();
      const waterY = layout.cisternY + layout.cisternH - (wl / layout.maxLiters) * (layout.cisternH - 18);
      spawnSplash(it.x, Math.max(layout.cisternY + 20, waterY), 18);
    } else {
      it.location = 'tray';
      it.slot = null;
    }

    dragging = null;
    hoveredSlot = null;
    hoveredCistern = false;
    canvas.classList.remove('dragging');
    updateGoalsUI();
  }

  canvas.addEventListener('pointerup', releaseDrag);
  canvas.addEventListener('pointercancel', releaseDrag);

  // ---- Drawing Helpers ----
  function drawBackground() {
    // Warm sunlit Mediterranean sky
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, '#c8e4ef');
    skyGrad.addColorStop(0.28, '#f0e2c3');
    skyGrad.addColorStop(0.62, '#e6cb9c');
    skyGrad.addColorStop(1, '#cba972');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    // Distant rolling hills
    ctx.fillStyle = 'rgba(138, 158, 118, 0.34)';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.42);
    ctx.quadraticCurveTo(width * 0.22, height * 0.28, width * 0.48, height * 0.38);
    ctx.quadraticCurveTo(width * 0.78, height * 0.24, width, height * 0.36);
    ctx.lineTo(width, height * 0.8);
    ctx.lineTo(0, height * 0.8);
    ctx.closePath();
    ctx.fill();

    // ---- Upper Terrace (left & right stone retaining walls) ----
    const upperY = height * 0.27;
    const midY = height * 0.47;
    const lowY = layout.trayY - 22;

    // Upper terrace wall
    ctx.fillStyle = '#d9c49e';
    ctx.fillRect(0, upperY, width, midY - upperY);
    ctx.fillStyle = '#efe0c0';
    ctx.fillRect(0, upperY - 6, width, 8);
    ctx.strokeStyle = 'rgba(110, 86, 60, 0.22)';
    ctx.lineWidth = 1;
    for (let x = 0; x < width; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, upperY);
      ctx.lineTo(x, midY);
      ctx.stroke();
    }

    // ---- Upper Cisterns perched on the upper terrace ----
    function drawUpperCistern(cx, cy, cw, ch) {
      // Stone basin body
      ctx.fillStyle = '#cfc0a3';
      roundRect(cx, cy, cw, ch, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(92, 70, 46, 0.38)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Rim cap
      ctx.fillStyle = '#e7d7b8';
      ctx.fillRect(cx - 4, cy - 4, cw + 8, 7);
      // Shimmering water surface inside top rim
      ctx.fillStyle = 'rgba(54, 160, 204, 0.72)';
      ctx.fillRect(cx + 5, cy + 4, cw - 10, ch * 0.34);
      const shim = Math.sin(waterWaveTime * 3 + cx * 0.05) * 2;
      ctx.fillStyle = 'rgba(215, 245, 255, 0.65)';
      ctx.fillRect(cx + 10 + shim, cy + 7, cw * 0.45, 3);
    }
    drawUpperCistern(width * 0.04, upperY - 38, Math.min(130, width * 0.14), 38);
    const ucX = width * 0.78;
    const ucW = Math.min(150, width * 0.16);
    drawUpperCistern(ucX, upperY - 42, ucW, 42);
    const ucTarget = LEVELS[currentLevelIdx].goals.upperCisternTarget;
    if (typeof ucTarget === 'number') {
      const ucDone = upperCisternCollected >= ucTarget;
      ctx.save();
      ctx.font = '800 10.5px "Cinzel", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = ucDone ? '#2f5a29' : '#8a5912';
      ctx.fillText(
        `GOAL ${Math.min(upperCisternCollected, ucTarget)}/${ucTarget}`,
        ucX + ucW * 0.5,
        upperY - 50
      );
      ctx.restore();
    }

    // ---- Terracotta & Limestone Granary Silos ----
    function drawSilo(sx, baseY, sw, sh) {
      // Cylinder body
      const sGrad = ctx.createLinearGradient(sx, 0, sx + sw, 0);
      sGrad.addColorStop(0, '#c8b08a');
      sGrad.addColorStop(0.38, '#efe1c4');
      sGrad.addColorStop(1, '#b59a72');
      ctx.fillStyle = sGrad;
      ctx.fillRect(sx, baseY - sh, sw, sh);
      ctx.strokeStyle = 'rgba(92, 70, 46, 0.32)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(sx, baseY - sh, sw, sh);

      // Horizontal reinforcing bands
      ctx.fillStyle = 'rgba(138, 102, 56, 0.35)';
      ctx.fillRect(sx, baseY - sh * 0.66, sw, 4);
      ctx.fillRect(sx, baseY - sh * 0.33, sw, 4);

      // Conical terracotta dome roof
      ctx.fillStyle = '#c05e3e';
      ctx.beginPath();
      ctx.moveTo(sx - 6, baseY - sh);
      ctx.quadraticCurveTo(sx + sw * 0.5, baseY - sh - sw * 0.52, sx + sw + 6, baseY - sh);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(84, 34, 20, 0.4)';
      ctx.stroke();

      // Tiny arched grain window
      ctx.fillStyle = 'rgba(72, 50, 28, 0.45)';
      ctx.beginPath();
      ctx.arc(sx + sw * 0.5, baseY - sh * 0.5, 6, Math.PI, 0);
      ctx.lineTo(sx + sw * 0.5 + 6, baseY - sh * 0.5 + 10);
      ctx.lineTo(sx + sw * 0.5 - 6, baseY - sh * 0.5 + 10);
      ctx.closePath();
      ctx.fill();
    }

    // Back row of silos on upper terrace
    drawSilo(width * 0.21, upperY + 2, 52, 84);
    drawSilo(width * 0.28, upperY + 2, 42, 66);
    drawSilo(width * 0.62, upperY + 2, 58, 92);

    // ---- Slanted Wooden Grain Elevator / Archimedes Screw Chute ----
    ctx.save();
    ctx.translate(width * 0.21 + 52, upperY - 40);
    ctx.rotate(0.42);
    ctx.fillStyle = '#8d5b32';
    ctx.fillRect(0, -6, 98, 12);
    ctx.strokeStyle = 'rgba(66, 39, 16, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0, -6, 98, 12);
    // Moving golden grain helix ticks
    ctx.fillStyle = 'rgba(242, 201, 107, 0.72)';
    const helixOffset = (waterWaveTime * 28) % 16;
    for (let hx = helixOffset; hx < 94; hx += 16) {
      ctx.fillRect(hx, -4, 5, 8);
    }
    ctx.restore();

    // ---- Middle Terrace Retaining Wall & Arches ----
    ctx.fillStyle = '#ceb489';
    ctx.fillRect(0, midY, width, lowY - midY);
    ctx.fillStyle = '#e7d4b1';
    ctx.fillRect(0, midY - 5, width, 7);

    // Recessed limestone arches along mid-terrace
    ctx.save();
    ctx.fillStyle = 'rgba(255, 248, 232, 0.26)';
    const archW = 126;
    const count = Math.ceil(width / (archW + 36)) + 1;
    for (let i = 0; i < count; i++) {
      const ax = i * (archW + 36) - 18;
      const ay = midY + 18;
      ctx.beginPath();
      ctx.moveTo(ax, lowY);
      ctx.lineTo(ax, ay + archW * 0.42);
      ctx.arc(ax + archW * 0.5, ay + archW * 0.42, archW * 0.5, Math.PI, 0, false);
      ctx.lineTo(ax + archW, lowY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // ---- Flowing Water Channels (Aqueduct & Sluice) ----
    function drawWaterChannel(y, h, dir = 1) {
      // Stone channel bed
      ctx.fillStyle = '#a8967a';
      ctx.fillRect(0, y - 4, width, h + 8);
      // Cerulean flowing water
      ctx.fillStyle = 'rgba(42, 154, 198, 0.78)';
      ctx.fillRect(0, y, width, h);
      // Animated flow streaks
      ctx.strokeStyle = 'rgba(218, 246, 255, 0.55)';
      ctx.lineWidth = 2;
      const shift = (waterWaveTime * 42 * dir) % 64;
      for (let x = -64 + shift; x < width + 64; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, y + h * 0.5);
        ctx.lineTo(x + 26, y + h * 0.5);
        ctx.stroke();
      }
    }
    drawWaterChannel(upperY + 12, 10, 1);
    drawWaterChannel(midY + 6, 12, -1);

    // Vertical waterfall chute from right upper cistern to mid channel
    const wfX = width * 0.78 + 26;
    ctx.fillStyle = 'rgba(62, 174, 218, 0.65)';
    ctx.fillRect(wfX, upperY, 12, midY - upperY + 14);
    ctx.fillStyle = 'rgba(225, 249, 255, 0.55)';
    const dropShift = (waterWaveTime * 68) % 24;
    for (let wy = upperY + dropShift; wy < midY + 8; wy += 24) {
      ctx.fillRect(wfX + 3, wy, 6, 10);
    }

    // ---- Rotating Archimedes Screw-Pumps lifting water parcels ----
    function drawArchimedesScrew(idx, baseSpeed = 1.6) {
      const pump = screwPumps[idx];
      const g = getScrewGeometry(idx);
      const isHov = hoveredScrew && hoveredScrew.idx === idx;
      const activeMode = screwDrag && screwDrag.idx === idx ? screwDrag.mode : isHov ? hoveredScrew.mode : null;

      ctx.save();
      ctx.translate(g.x1, g.y1);
      ctx.rotate(g.angle);

      // Highlight outline when hovering or aligning
      if (activeMode === 'align') {
        ctx.strokeStyle = '#ffe58f';
        ctx.lineWidth = 5;
        roundRect(-2, -15, g.len + 4, 30, 8);
        ctx.stroke();
      }

      // Wooden trough cylinder
      const tGrad = ctx.createLinearGradient(0, -14, 0, 14);
      tGrad.addColorStop(0, '#9c6638');
      tGrad.addColorStop(0.5, '#734520');
      tGrad.addColorStop(1, '#522e12');
      ctx.fillStyle = tGrad;
      roundRect(0, -13, g.len, 26, 6);
      ctx.fill();
      ctx.strokeStyle = '#3d220d';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Inner dark channel glass strip
      ctx.fillStyle = 'rgba(20, 62, 84, 0.55)';
      ctx.fillRect(6, -8, g.len - 12, 16);

      // Clip interior for rotating spiral + lifted water parcels
      ctx.save();
      ctx.beginPath();
      ctx.rect(6, -9, g.len - 12, 18);
      ctx.clip();

      // Rotating helical screw blades driven by base speed + manual mouse rotation
      const totalPhase = (waterWaveTime * baseSpeed * 20 + pump.spinAngle * 14) % 22;
      const bladeOffset = totalPhase < 0 ? totalPhase + 22 : totalPhase;
      ctx.strokeStyle = '#d8a648';
      ctx.lineWidth = 4;
      for (let sx = -22 + bladeOffset; sx < g.len + 22; sx += 22) {
        ctx.beginPath();
        ctx.moveTo(sx, -10);
        ctx.quadraticCurveTo(sx + 8, 0, sx + 16, 10);
        ctx.stroke();
      }

      // Lifted water parcels traveling up the screw into the channel
      const pRaw = (waterWaveTime * baseSpeed * 24 + pump.spinAngle * 18) % 44;
      const parcelPhase = pRaw < 0 ? pRaw + 44 : pRaw;
      for (let px = -12 + parcelPhase; px < g.len + 12; px += 44) {
        const wGrad = ctx.createRadialGradient(px - 2, -2, 1, px, 0, 8);
        wGrad.addColorStop(0, '#aef0ff');
        wGrad.addColorStop(1, '#2296c9');
        ctx.fillStyle = wGrad;
        ctx.beginPath();
        ctx.arc(px, 0, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Brass mounting bands
      ctx.fillStyle = '#d49a35';
      ctx.fillRect(g.len * 0.25 - 3, -14, 6, 28);
      ctx.fillRect(g.len * 0.75 - 3, -14, 6, 28);

      // Pivot bolt at base
      ctx.fillStyle = '#f2c96b';
      ctx.beginPath();
      ctx.arc(4, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5c3c0e';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Rotating top gear / crank wheel (interactive spin handle)
      ctx.save();
      ctx.translate(g.len - 4, 0);
      if (activeMode === 'spin') {
        ctx.fillStyle = 'rgba(255, 229, 143, 0.35)';
        ctx.beginPath();
        ctx.arc(0, 0, 17, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.rotate(waterWaveTime * baseSpeed * 1.4 + pump.spinAngle);
      ctx.strokeStyle = activeMode === 'spin' ? '#ffd970' : '#c98e27';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(12, 0);
      ctx.moveTo(0, -12);
      ctx.lineTo(0, 12);
      ctx.stroke();
      ctx.restore();

      ctx.restore();

      // Small contextual label when hovered
      if (activeMode) {
        ctx.save();
        ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(44, 33, 22, 0.85)';
        const label = activeMode === 'spin' ? 'Drag to spin screw' : 'Drag to adjust angle';
        const lx = g.x1 + Math.cos(g.angle) * (g.len * 0.5);
        const ly = g.y1 + Math.sin(g.angle) * (g.len * 0.5) - 24;
        ctx.fillText(label, lx, ly);
        ctx.restore();
      }
    }

    // Left lower-to-mid screw-pump & upper-terrace screw-pump
    drawArchimedesScrew(0, 0.9);
    drawArchimedesScrew(1, 1.1);

    // ---- Angled Bumper Walls (redirecting water parcels via indirect rebounds) ----
    const bumpers = getBumperWalls();
    bumpers.forEach((b, bIdx) => {
      const dx = b.x2 - b.x1;
      const dy = b.y2 - b.y1;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const flash = bumperFlashes[bIdx] || 0;
      ctx.save();
      ctx.translate(b.x1, b.y1);
      ctx.rotate(ang);
      if (flash > 0.02) {
        ctx.shadowColor = '#ffe58f';
        ctx.shadowBlur = 14 * flash;
      }
      // Stone bumper body
      ctx.fillStyle = flash > 0.05 ? '#dfd0b4' : '#c8b493';
      roundRect(0, -6, len, 12, 4);
      ctx.fill();
      ctx.strokeStyle = flash > 0.05 ? '#f5b942' : '#6b4e2b';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Burnished brass bounce plate along top edge
      ctx.strokeStyle = flash > 0.05 ? '#fff3b8' : '#e5a93c';
      ctx.lineWidth = flash > 0.05 ? 4 : 3;
      ctx.beginPath();
      ctx.moveTo(4, -4);
      ctx.lineTo(len - 4, -4);
      ctx.stroke();
      ctx.restore();
    });

    // ---- Moving Cogged Auger Hoppers (obstacles blocking incorrect water pathways) ----
    const hoppers = getAugerHoppers();
    hoppers.forEach((h) => {
      // Draw subtle guide rail showing the hopper's automatic patrol path
      ctx.save();
      ctx.strokeStyle = 'rgba(139, 94, 42, 0.45)';
      ctx.lineWidth = 4;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(h.railX1, h.railY1);
      ctx.lineTo(h.railX2, h.railY2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.save();
      ctx.translate(h.x, h.y);

      // Funnel hopper silhouette behind cog
      ctx.fillStyle = '#6c5842';
      ctx.beginPath();
      ctx.moveTo(-h.r * 0.9, -h.r * 1.15);
      ctx.lineTo(h.r * 0.9, -h.r * 1.15);
      ctx.lineTo(h.r * 0.52, h.r * 0.2);
      ctx.lineTo(-h.r * 0.52, h.r * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#3b2c1d';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Rotating toothed cogwheel / auger gear
      ctx.rotate(waterWaveTime * 1.45 * h.spinDir);
      const teeth = 8;
      ctx.fillStyle = '#8b5e2a';
      ctx.strokeStyle = '#3d240b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let t = 0; t < teeth; t++) {
        const a0 = (t / teeth) * Math.PI * 2;
        const a1 = a0 + 0.18;
        const a2 = a0 + 0.42;
        const a3 = a0 + 0.6;
        const rIn = h.r * 0.72;
        const rOut = h.r * 1.05;
        if (t === 0) ctx.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
        else ctx.lineTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
        ctx.lineTo(Math.cos(a1) * rOut, Math.sin(a1) * rOut);
        ctx.lineTo(Math.cos(a2) * rOut, Math.sin(a2) * rOut);
        ctx.lineTo(Math.cos(a3) * rIn, Math.sin(a3) * rIn);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Center bronze hub & axle
      ctx.fillStyle = '#d49a35';
      ctx.beginPath();
      ctx.arc(0, 0, h.r * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#3b2814';
      ctx.beginPath();
      ctx.arc(0, 0, h.r * 0.16, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    });

    // ---- Animated Stream Water Parcels bouncing off angled bumpers ----
    streamParcels.forEach((sp) => {
      ctx.save();
      const g = ctx.createRadialGradient(sp.x - 2, sp.y - 2, 1, sp.x, sp.y, 7);
      g.addColorStop(0, '#c6f4ff');
      g.addColorStop(0.55, '#34a9d8');
      g.addColorStop(1, '#146287');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    });

    // Main stone floor strip
    ctx.fillStyle = '#c29e6c';
    ctx.fillRect(0, lowY, width, height - lowY);
    ctx.fillStyle = 'rgba(255, 245, 224, 0.35)';
    ctx.fillRect(0, lowY, width, 4);

    // Soft sunlit rays
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#fff5d1';
    for (let i = 0; i < 3; i++) {
      const bx = width * (0.1 + i * 0.3);
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx + 110, 0);
      ctx.lineTo(bx + 260, height);
      ctx.lineTo(bx + 120, height);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTray() {
    const { trayX, trayY, trayW, trayH } = layout;
    ctx.save();
    // Drop shadow
    ctx.fillStyle = 'rgba(58, 39, 18, 0.18)';
    roundRect(trayX, trayY + 6, trayW, trayH, 16);
    ctx.fill();

    // Limestone tray
    const grad = ctx.createLinearGradient(0, trayY, 0, trayY + trayH);
    grad.addColorStop(0, '#f3e3c3');
    grad.addColorStop(1, '#dfc497');
    ctx.fillStyle = grad;
    roundRect(trayX, trayY, trayW, trayH, 16);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(110, 86, 60, 0.35)';
    ctx.stroke();

    ctx.fillStyle = '#6e563c';
    ctx.font = '700 11px "Cinzel", Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('GRAIN ELEVATOR BASIN — WATER PARCELS', trayX + 18, trayY + 20);
    ctx.restore();
  }

  function drawBeam() {
    if (!layout.hasBeam) return;
    const { beamCenterX, fulcrumY, beamWidth } = layout;
    const t = computeTorques();
    const balanced = Math.abs(t.diff) < 0.01 && t.placedMovable >= (LEVELS[currentLevelIdx].goals.minPlacedOnBeam || 0);

    // Pedestal base
    ctx.save();
    ctx.fillStyle = '#8b6f4e';
    ctx.beginPath();
    ctx.moveTo(beamCenterX - 58, layout.trayY - 20);
    ctx.lineTo(beamCenterX + 58, layout.trayY - 20);
    ctx.lineTo(beamCenterX + 38, fulcrumY + 62);
    ctx.lineTo(beamCenterX - 38, fulcrumY + 62);
    ctx.closePath();
    ctx.fill();

    // Fulcrum triangle
    const fGrad = ctx.createLinearGradient(beamCenterX - 32, fulcrumY - 24, beamCenterX + 32, fulcrumY + 62);
    fGrad.addColorStop(0, balanced ? '#6fa062' : '#d89b32');
    fGrad.addColorStop(1, balanced ? '#3d6b34' : '#8a5a12');
    ctx.fillStyle = fGrad;
    ctx.beginPath();
    ctx.moveTo(beamCenterX, fulcrumY - 24);
    ctx.lineTo(beamCenterX + 38, fulcrumY + 62);
    ctx.lineTo(beamCenterX - 38, fulcrumY + 62);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(44, 33, 22, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Tilted beam
    ctx.save();
    ctx.translate(beamCenterX, fulcrumY - 26);
    ctx.rotate(beamAngle);

    // Beam shadow
    ctx.fillStyle = 'rgba(44, 33, 22, 0.2)';
    roundRect(-beamWidth * 0.5, 4, beamWidth, 18, 6);
    ctx.fill();

    // Cedar wooden beam
    const bGrad = ctx.createLinearGradient(0, -10, 0, 12);
    bGrad.addColorStop(0, '#a36b3c');
    bGrad.addColorStop(0.5, '#865229');
    bGrad.addColorStop(1, '#683d1c');
    ctx.fillStyle = bGrad;
    roundRect(-beamWidth * 0.5, -10, beamWidth, 20, 6);
    ctx.fill();
    ctx.strokeStyle = '#472811';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Brass endcaps
    ctx.fillStyle = '#d49a35';
    ctx.fillRect(-beamWidth * 0.5 - 2, -10, 12, 20);
    ctx.fillRect(beamWidth * 0.5 - 10, -10, 12, 20);

    // Distance notch markers & slots
    SLOTS.forEach((s) => {
      const lx = s.side * s.dist * layout.step;
      ctx.fillStyle = hoveredSlot === s.id ? '#fff1b8' : 'rgba(255, 240, 200, 0.8)';
      ctx.beginPath();
      ctx.arc(lx, -10, hoveredSlot === s.id ? 9 : 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#472811';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Distance label under beam
      ctx.fillStyle = '#fff5dc';
      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`d=${s.dist}`, lx, 28);
    });

    // Fulcrum pivot pin
    ctx.fillStyle = '#f2c96b';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5c3c0e';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();

    // Torque readout pills beneath fulcrum
    const badgeY = fulcrumY + 78;
    ctx.font = '700 12.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = balanced ? '#2f5a29' : '#4a3520';
    ctx.fillText(`Left τ = ${t.left}    |    Right τ = ${t.right}`, beamCenterX, badgeY);

    ctx.restore();
  }

  function drawCistern() {
    if (!layout.hasCistern) return;
    const { cisternX, cisternY, cisternW, cisternH, maxLiters, baseWaterL } = layout;
    const lvl = LEVELS[currentLevelIdx];
    const targetDisp = lvl.goals.waterTarget;
    const disp = computeDisplacement();
    const totalL = baseWaterL + waterDisplay;
    const waterH = Math.min(cisternH - 10, (totalL / maxLiters) * (cisternH - 18));
    const waterTopY = cisternY + cisternH - waterH;

    ctx.save();
    // Stone tank back wall
    ctx.fillStyle = '#d9ccb2';
    roundRect(cisternX - 10, cisternY - 6, cisternW + 20, cisternH + 16, 12);
    ctx.fill();
    ctx.strokeStyle = hoveredCistern ? '#4db3d6' : 'rgba(92, 70, 46, 0.4)';
    ctx.lineWidth = hoveredCistern ? 3 : 2;
    ctx.stroke();

    // Inside tank background
    ctx.fillStyle = '#f4f8fa';
    ctx.fillRect(cisternX, cisternY, cisternW, cisternH);

    // Clip to cistern interior for water
    ctx.save();
    ctx.beginPath();
    ctx.rect(cisternX, cisternY, cisternW, cisternH);
    ctx.clip();

    // Water body with wavy surface
    const wGrad = ctx.createLinearGradient(0, waterTopY, 0, cisternY + cisternH);
    wGrad.addColorStop(0, 'rgba(62, 168, 209, 0.86)');
    wGrad.addColorStop(1, 'rgba(24, 107, 145, 0.94)');
    ctx.fillStyle = wGrad;
    ctx.beginPath();
    ctx.moveTo(cisternX, cisternY + cisternH);
    for (let x = 0; x <= cisternW; x += 6) {
      const wave =
        Math.sin(x * 0.06 + waterWaveTime * 4) * (1.8 + waterRipple * 5) +
        Math.cos(x * 0.1 - waterWaveTime * 2.8) * (waterRipple * 2.5);
      ctx.lineTo(cisternX + x, waterTopY + wave);
    }
    ctx.lineTo(cisternX + cisternW, cisternY + cisternH);
    ctx.closePath();
    ctx.fill();

    // Draw items inside cistern behind glass sheen
    const inWater = items.filter((it) => it.location === 'cistern');
    inWater.forEach((it, idx) => {
      const floats = it.mass < it.volume;
      const cols = Math.min(3, Math.max(1, inWater.length));
      const col = idx % cols;
      const spacing = cisternW / (cols + 1);
      it.x = cisternX + spacing * (col + 1);
      const bob = floats ? Math.sin(waterWaveTime * 2.4 + it.bobPhase) * 3 : 0;
      const targetY = floats
        ? waterTopY + 6 + bob
        : cisternY + cisternH - 28 - Math.floor(idx / cols) * 42;
      it.y += (targetY - it.y) * 0.18;
      drawItem(it);
    });

    // Water highlight line
    ctx.strokeStyle = 'rgba(220, 248, 255, 0.8)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x <= cisternW; x += 6) {
      const wave =
        Math.sin(x * 0.06 + waterWaveTime * 4) * (1.8 + waterRipple * 5) +
        Math.cos(x * 0.1 - waterWaveTime * 2.8) * (waterRipple * 2.5);
      if (x === 0) ctx.moveTo(cisternX + x, waterTopY + wave);
      else ctx.lineTo(cisternX + x, waterTopY + wave);
    }
    ctx.stroke();
    ctx.restore();

    // Graduated displacement marks (ΔV relative to baseWaterL)
    ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'right';
    for (let l = 1; l <= 7; l++) {
      const my = cisternY + cisternH - ((baseWaterL + l) / maxLiters) * (cisternH - 18);
      if (my < cisternY + 12) continue;
      ctx.strokeStyle = 'rgba(44, 33, 22, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cisternX, my);
      ctx.lineTo(cisternX + 12, my);
      ctx.stroke();
      ctx.fillStyle = '#5c4630';
      ctx.fillText(`+${l}L`, cisternX - 14, my + 3);
    }

    // Golden target line
    if (typeof targetDisp === 'number') {
      const ty = cisternY + cisternH - ((baseWaterL + targetDisp) / maxLiters) * (cisternH - 18);
      const hit = Math.abs(disp - targetDisp) <= (lvl.goals.waterTol || 0.15);
      ctx.strokeStyle = hit ? '#4b7a44' : '#d6901c';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(cisternX - 6, ty);
      ctx.lineTo(cisternX + cisternW + 6, ty);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = hit ? '#2f5a29' : '#8f5c11';
      ctx.font = '800 11px "Cinzel", Georgia, serif';
      ctx.textAlign = 'left';
      ctx.fillText(`TARGET +${targetDisp}L`, cisternX + cisternW + 14, ty + 4);
    }

    // Title & Live readout
    ctx.fillStyle = '#4a3520';
    ctx.font = '700 11.5px "Cinzel", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('ARCHIMEDES CISTERN', cisternX + cisternW * 0.5, cisternY - 14);
    ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`Displaced: +${disp.toFixed(1)} L`, cisternX + cisternW * 0.5, cisternY + cisternH + 26);

    ctx.restore();
  }

  function drawItem(it) {
    ctx.save();
    ctx.translate(it.x, it.y);
    const isDrag = dragging && dragging.item === it;
    if (isDrag) {
      ctx.scale(1.08, 1.08);
      ctx.shadowColor = 'rgba(44, 33, 22, 0.28)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 6;
    }

    // Visual per item kind
    if (it.kind === 'water') {
      // Sealed shimmering water parcel at bottom of grain elevator
      const wGrad = ctx.createRadialGradient(-6, -6, 4, 0, 2, 26);
      wGrad.addColorStop(0, '#9be8ff');
      wGrad.addColorStop(0.55, '#2fa4d4');
      wGrad.addColorStop(1, '#146287');
      ctx.fillStyle = wGrad;
      roundRect(-22, -17, 44, 37, 12);
      ctx.fill();
      ctx.strokeStyle = '#0e4561';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Glossy highlight arc
      ctx.strokeStyle = 'rgba(235, 252, 255, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-14, -7);
      ctx.quadraticCurveTo(-8, -13, 0, -11);
      ctx.stroke();
      // Brass neck stopper & binding strap
      ctx.fillStyle = '#d49a35';
      ctx.fillRect(-7, -23, 14, 7);
      ctx.strokeStyle = '#5c3c0e';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-7, -23, 14, 7);
      ctx.fillStyle = 'rgba(212, 154, 53, 0.85)';
      ctx.fillRect(-22, -3, 44, 4);
    } else if (it.kind === 'grain') {
      // Golden burlap grain sack
      ctx.fillStyle = '#d9a441';
      ctx.beginPath();
      ctx.moveTo(-22, 20);
      ctx.quadraticCurveTo(-26, -6, -12, -16);
      ctx.lineTo(12, -16);
      ctx.quadraticCurveTo(26, -6, 22, 20);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#7c5518';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Tied sack top
      ctx.fillStyle = '#c28b2c';
      ctx.beginPath();
      ctx.moveTo(-10, -16);
      ctx.lineTo(-14, -24);
      ctx.lineTo(14, -24);
      ctx.lineTo(10, -16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (it.kind === 'brass') {
      // Trapezoid brass weight with ring
      ctx.fillStyle = '#cfa037';
      ctx.beginPath();
      ctx.moveTo(-22, 20);
      ctx.lineTo(-15, -14);
      ctx.lineTo(15, -14);
      ctx.lineTo(22, 20);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#66480f';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -19, 6, Math.PI, 0, false);
      ctx.stroke();
    } else if (it.kind === 'marble') {
      // Carved stone block
      ctx.fillStyle = '#d8d2c7';
      roundRect(-22, -18, 44, 38, 6);
      ctx.fill();
      ctx.strokeStyle = '#6e675d';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Marble vein
      ctx.strokeStyle = 'rgba(130, 122, 110, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-14, -8);
      ctx.lineTo(2, 4);
      ctx.lineTo(16, -2);
      ctx.stroke();
    } else if (it.kind === 'cedar') {
      // Buoyant cedar wood crate
      ctx.fillStyle = '#b57b45';
      roundRect(-23, -18, 46, 36, 4);
      ctx.fill();
      ctx.strokeStyle = '#5e3918';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-23, -18);
      ctx.lineTo(23, 18);
      ctx.moveTo(23, -18);
      ctx.lineTo(-23, 18);
      ctx.strokeStyle = 'rgba(94, 57, 24, 0.35)';
      ctx.stroke();
    } else if (it.kind === 'amphora') {
      // Terracotta amphora jar
      ctx.fillStyle = '#c46441';
      ctx.beginPath();
      ctx.ellipse(0, 2, 18, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6e2c18';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillRect(-7, -23, 14, 10);
      ctx.strokeRect(-7, -23, 14, 10);
    }

    // Mass badge
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#241910';
    ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${it.mass}kg`, 0, 2);

    // Volume sub-badge
    ctx.font = '700 9.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = it.kind === 'cedar' ? '#3b240f' : 'rgba(36, 25, 16, 0.8)';
    ctx.fillText(`${it.volume}L`, 0, 14);

    // Pin indicator for fixed items
    if (it.fixed) {
      ctx.fillStyle = '#4a3520';
      ctx.font = '700 9px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('LOCKED', 0, -28);
    }

    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // ---- Main Loop ----
  let lastTime = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    // Beam spring physics
    const t = computeTorques();
    const targetAngle = Math.max(-0.24, Math.min(0.24, t.diff * 0.03));
    const stiffness = 28;
    const damping = 5.6;
    const acc = (targetAngle - beamAngle) * stiffness - beamVel * damping;
    beamVel += acc * dt;
    beamAngle += beamVel * dt;

    // Water smooth interpolation & ripples
    const disp = computeDisplacement();
    waterDisplay += (disp - waterDisplay) * Math.min(1, dt * 6);
    waterWaveTime += dt;
    waterRipple = Math.max(0, waterRipple - dt * 1.1);

    // Screw-pump keyboard + coasting physics
    const spinAccel = 14;
    if (gameStarted) {
      if (keysDown.has('a') || keysDown.has('arrowleft')) screwPumps[0].spinVel -= spinAccel * dt;
      if (keysDown.has('d') || keysDown.has('arrowright')) screwPumps[0].spinVel += spinAccel * dt;
      if (keysDown.has('j') || keysDown.has('arrowdown')) screwPumps[1].spinVel -= spinAccel * dt;
      if (keysDown.has('l') || keysDown.has('arrowup')) screwPumps[1].spinVel += spinAccel * dt;
    }
    screwPumps.forEach((p) => {
      if (!screwDrag || screwDrag.pump !== p) {
        p.spinVel = Math.max(-10, Math.min(10, p.spinVel));
        p.spinAngle += p.spinVel * dt;
        p.spinVel *= Math.pow(0.22, dt);
        p.pumpBoost = Math.max(0, p.pumpBoost - dt * 0.8);
      }
    });

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    // Update water movement system carrying parcels through the elevator & channels
    streamSpawnTimer += dt;
    if (streamSpawnTimer >= 0.85) {
      streamSpawnTimer = 0;
      const upperY = height * 0.27;
      const lowY = layout.trayY - 22;
      // Alternate spawning from the lower elevator basin and the upper terrace
      if (streamParcels.length % 2 === 0) {
        streamParcels.push({
          x: width * 0.05,
          y: lowY - 6,
          vx: 58,
          vy: -135,
          life: 8.5,
          age: 0,
        });
      } else {
        streamParcels.push({
          x: width * 0.12,
          y: upperY - 24,
          vx: 76 + Math.random() * 18,
          vy: 28,
          life: 8.5,
          age: 0,
        });
      }
      if (streamParcels.length > 12) streamParcels.shift();
    }
    const activeBumpers = getBumperWalls();
    const upperY = height * 0.27;
    const midY = height * 0.47;
    const wfX = width * 0.78 + 26;
    for (let i = streamParcels.length - 1; i >= 0; i--) {
      const sp = streamParcels[i];
      sp.age += dt;
      if (sp.age >= sp.life || sp.y > height + 20 || sp.x < -20 || sp.x > width + 20) {
        streamParcels.splice(i, 1);
        continue;
      }

      // Gravity baseline
      sp.vy += 170 * dt;

      // Water movement system: channel currents & elevator lift zones
      if (sp.y >= upperY + 4 && sp.y <= upperY + 26) {
        // Upper terrace channel flows right toward the waterfall & upper cistern
        sp.vx += (92 - sp.vx) * Math.min(1, dt * 4);
        sp.vy += (12 - sp.vy) * Math.min(1, dt * 5);
      } else if (sp.y >= midY - 2 && sp.y <= midY + 22) {
        // Middle terrace channel flows left toward the lower screw-pump
        sp.vx += (-88 - sp.vx) * Math.min(1, dt * 3.5);
        sp.vy += (10 - sp.vy) * Math.min(1, dt * 5);
      }
      // Waterfall chute guides parcels straight down to the middle terrace channel
      if (sp.x >= wfX - 10 && sp.x <= wfX + 22 && sp.y >= upperY && sp.y <= midY + 14) {
        sp.vx += ((wfX + 6 - sp.x) * 4 - sp.vx * 2) * dt;
        sp.vy = Math.min(165, sp.vy + 110 * dt);
      }

      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;

      // Check collection inside the right upper cistern
      const ucX = width * 0.78;
      const ucW = Math.min(150, width * 0.16);
      if (sp.x >= ucX && sp.x <= ucX + ucW && sp.y >= upperY - 44 && sp.y <= upperY + 14) {
        upperCisternCollected++;
        spawnSplash(sp.x, upperY - 22, 10);
        if (gameStarted && !levelWon) updateGoalsUI();
        streamParcels.splice(i, 1);
        continue;
      }

      // Vector reflection off angled bumper walls (with restitution + friction)
      for (let bIdx = 0; bIdx < activeBumpers.length; bIdx++) {
        const b = activeBumpers[bIdx];
        const dx = b.x2 - b.x1;
        const dy = b.y2 - b.y1;
        const lenSq = dx * dx + dy * dy;
        const t = Math.max(0, Math.min(1, ((sp.x - b.x1) * dx + (sp.y - b.y1) * dy) / lenSq));
        const cx = b.x1 + t * dx;
        const cy = b.y1 + t * dy;
        const distX = sp.x - cx;
        const distY = sp.y - cy;
        const dist = Math.hypot(distX, distY);
        const minDist = 12;
        if (dist < minDist && dist > 0.001) {
          const nx = distX / dist;
          const ny = distY / dist;
          const vn = sp.vx * nx + sp.vy * ny;
          if (vn < 0) {
            const tx = -ny;
            const ty = nx;
            const vt = sp.vx * tx + sp.vy * ty;
            const restitution = 0.84;
            const friction = 0.94;
            sp.vx = tx * vt * friction - nx * vn * restitution;
            sp.vy = ty * vt * friction - ny * vn * restitution;
            sp.x = cx + nx * (minDist + 0.5);
            sp.y = cy + ny * (minDist + 0.5);
            bumperFlashes[bIdx] = 1;
            triggerReboundFX(sp.x, sp.y, '#ffe58f', 1.1);
          }
        }
      }

      // Collision detection against dynamic rotating Archimedes screw-pumps
      for (let sIdx = 0; sIdx < screwPumps.length; sIdx++) {
        const pump = screwPumps[sIdx];
        const g = getScrewGeometry(sIdx);
        const sx2 = g.x1 + Math.cos(g.angle) * g.len;
        const sy2 = g.y1 + Math.sin(g.angle) * g.len;
        const dx = sx2 - g.x1;
        const dy = sy2 - g.y1;
        const lenSq = dx * dx + dy * dy;
        const t = Math.max(0, Math.min(1, ((sp.x - g.x1) * dx + (sp.y - g.y1) * dy) / lenSq));
        const cx = g.x1 + t * dx;
        const cy = g.y1 + t * dy;
        const distX = sp.x - cx;
        const distY = sp.y - cy;
        const dist = Math.hypot(distX, distY);
        const minDist = 19; // screw trough half-height (13) + parcel radius (6)
        if (dist < minDist && dist > 0.001) {
          const nx = distX / dist;
          const ny = distY / dist;
          const ax = Math.cos(g.angle);
          const ay = Math.sin(g.angle);
          const vn = sp.vx * nx + sp.vy * ny;
          if (vn < 0) {
            sp.vx = (sp.vx - 1.72 * vn * nx) * 0.9;
            sp.vy = (sp.vy - 1.72 * vn * ny) * 0.9;
          }
          // Rotating screw imparts tangential thrust along its helical axis
          const thrust = (pump.spinVel * 26 + 48) * dt;
          sp.vx += ax * thrust;
          sp.vy += ay * thrust;
          sp.x = cx + nx * (minDist + 0.5);
          sp.y = cy + ny * (minDist + 0.5);
          spawnSplash(sp.x, sp.y, 2);
        }
      }

      // Collision detection against cogged auger hopper obstacles
      const hoppers = getAugerHoppers();
      for (const h of hoppers) {
        const dx = sp.x - h.x;
        const dy = sp.y - h.y;
        const dist = Math.hypot(dx, dy);
        const minDist = h.r + 6;
        if (dist < minDist && dist > 0.001) {
          const nx = dx / dist;
          const ny = dy / dist;
          const vn = sp.vx * nx + sp.vy * ny;
          if (vn < 0) {
            sp.vx = (sp.vx - 1.85 * vn * nx) * 0.92;
            sp.vy = (sp.vy - 1.85 * vn * ny) * 0.92;
          }
          // Tangential kick from spinning cog teeth
          const kick = 55 * h.spinDir * dt;
          sp.vx += -ny * kick;
          sp.vy += nx * kick;
          sp.x = h.x + nx * (minDist + 0.6);
          sp.y = h.y + ny * (minDist + 0.6);
          spawnSplash(sp.x, sp.y, 3);
        }
      }
    }

    // Water parcel <-> water parcel elastic collision resolution
    for (let i = 0; i < streamParcels.length; i++) {
      for (let j = i + 1; j < streamParcels.length; j++) {
        const a = streamParcels[i];
        const b = streamParcels[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = 12.5;
        if (dist < minDist && dist > 0.001) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.5;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
          const dvx = b.vx - a.vx;
          const dvy = b.vy - a.vy;
          const relVel = dvx * nx + dvy * ny;
          if (relVel < 0) {
            const impulse = -0.9 * relVel;
            a.vx -= nx * impulse;
            a.vy -= ny * impulse;
            b.vx += nx * impulse;
            b.vy += ny * impulse;
          }
        }
      }
    }

    // Update item positions
    getTrayPositions();
    items.forEach((it) => {
      if (it.location === 'beam' && it.slot) {
        const pos = getSlotWorldPos(it.slot);
        it.x = pos.x;
        it.y = pos.y - 20;
      }
    });

    // Render scene
    drawBackground();
    drawTray();
    drawBeam();
    drawCistern();

    // Draw tray & beam items (cistern items are drawn clipped inside drawCistern)
    items.forEach((it) => {
      if (it.location !== 'cistern' && (!dragging || dragging.item !== it)) {
        drawItem(it);
      }
    });
    // Draw dragging item on top
    if (dragging) drawItem(dragging.item);

    // Decay bumper wall flashes & update expanding ripple rings
    for (let i = 0; i < bumperFlashes.length; i++) {
      bumperFlashes[i] = Math.max(0, bumperFlashes[i] - dt * 3.5);
    }
    for (let i = rippleRings.length - 1; i >= 0; i--) {
      const rr = rippleRings[i];
      rr.age += dt;
      if (rr.age >= rr.life) {
        rippleRings.splice(i, 1);
      } else {
        rr.r = 6 + (rr.age / rr.life) * (rr.maxR - 6);
      }
    }

    // Draw particles
    particles.forEach((p) => {
      const a = 1 - p.age / p.life;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Draw expanding rebound ripple rings
    rippleRings.forEach((rr) => {
      const a = 1 - rr.age / rr.life;
      ctx.save();
      ctx.globalAlpha = a * 0.75;
      ctx.strokeStyle = rr.color;
      ctx.lineWidth = 2.5 * a;
      ctx.beginPath();
      ctx.arc(rr.x, rr.y, rr.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });

    // Countdown timer & lose condition
    if (gameStarted && !levelWon && !levelLost) {
      timeRemaining = Math.max(0, timeRemaining - dt);
      const mins = Math.floor(timeRemaining / 60);
      const secs = Math.floor(timeRemaining % 60);
      hudTimer.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
      if (timeRemaining <= 0) {
        levelLost = true;
        AudioFX.thud(4);
        updateGoalsUI();
        loseOverlay.classList.remove('hidden');
      }
    }

    // Check victory condition
    if (gameStarted && !levelWon && !levelLost && !dragging) {
      const { allMet } = checkGoals();
      if (allMet) {
        winDelayTimer += dt;
        if (winDelayTimer > 0.65) {
          levelWon = true;
          const stars = hintsUsedThisLevel === 0 ? 3 : hintsUsedThisLevel === 1 ? 2 : 1;
          const score = stars * 250 + upperCisternCollected * 50 + (currentLevelIdx + 1) * 100;
          completedStars[currentLevelIdx] = Math.max(completedStars[currentLevelIdx] || 0, stars);
          localStorage.setItem('granary_archimedes_stars', JSON.stringify(completedStars));
          AudioFX.win();
          winTitle.textContent = `Level ${LEVELS[currentLevelIdx].id} Complete!`;
          winMessage.textContent =
            currentLevelIdx === LEVELS.length - 1
              ? 'You have mastered every scale and cistern in the Grand Granary of Syracuse!'
              : `Splendid! "${LEVELS[currentLevelIdx].title}" is solved.`;
          winStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
          winScore.textContent = `${score} pts`;
          winOverlay.classList.remove('hidden');
          renderLevelsGrid();
        }
      } else {
        winDelayTimer = 0;
      }
    }

    requestAnimationFrame(frame);
  }

  // ---- UI Bindings ----
  function renderLevelsGrid() {
    levelsGrid.innerHTML = '';
    LEVELS.forEach((lvl, i) => {
      const stars = completedStars[i] || 0;
      const btn = document.createElement('button');
      btn.className = `level-tile ${i === currentLevelIdx ? 'current' : ''}`;
      btn.innerHTML = `
        <span class="level-tile-num">LEVEL ${lvl.id}</span>
        <span class="level-tile-name">${lvl.title}</span>
        <span class="level-tile-stars">${stars ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '☆☆☆'}</span>
      `;
      btn.addEventListener('click', () => {
        loadLevel(i);
        levelsOverlay.classList.add('hidden');
        startOverlay.classList.add('hidden');
        gameStarted = true;
      });
      levelsGrid.appendChild(btn);
    });
  }

  document.getElementById('btn-play').addEventListener('click', () => {
    AudioFX.ensure();
    startOverlay.classList.add('hidden');
    gameStarted = true;
  });

  document.getElementById('btn-start-levels').addEventListener('click', () => {
    renderLevelsGrid();
    levelsOverlay.classList.remove('hidden');
  });

  document.getElementById('btn-reset').addEventListener('click', () => loadLevel(currentLevelIdx));
  document.getElementById('btn-replay').addEventListener('click', () => loadLevel(currentLevelIdx));
  document.getElementById('btn-retry-lose').addEventListener('click', () => loadLevel(currentLevelIdx));
  document.getElementById('btn-lose-levels').addEventListener('click', () => {
    loseOverlay.classList.add('hidden');
    renderLevelsGrid();
    levelsOverlay.classList.remove('hidden');
  });
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(currentLevelIdx + 1));

  document.getElementById('btn-hint').addEventListener('click', () => {
    hintsUsedThisLevel++;
    hintText.textContent = LEVELS[currentLevelIdx].hint;
    hintToast.classList.remove('hidden');
  });
  document.getElementById('btn-close-hint').addEventListener('click', () => {
    hintToast.classList.add('hidden');
  });

  document.getElementById('btn-levels').addEventListener('click', () => {
    renderLevelsGrid();
    levelsOverlay.classList.remove('hidden');
  });
  document.getElementById('btn-close-levels').addEventListener('click', () => {
    levelsOverlay.classList.add('hidden');
  });

  const btnSound = document.getElementById('btn-sound');
  btnSound.addEventListener('click', () => {
    AudioFX.enabled = !AudioFX.enabled;
    btnSound.textContent = AudioFX.enabled ? '🔊' : '🔇';
  });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    keysDown.add(k);
    if (k === 'r') {
      if (gameStarted) loadLevel(currentLevelIdx);
    }
  });

  window.addEventListener('keyup', (e) => {
    keysDown.delete(e.key.toLowerCase());
  });

  window.addEventListener('resize', () => {
    computeLayout();
  });

  // Init
  loadLevel(0);
  renderLevelsGrid();
  requestAnimationFrame(frame);
})();
