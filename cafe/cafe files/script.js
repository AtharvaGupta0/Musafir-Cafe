/**
 * AURA ROASTERS — HIGH FIDELITY SCROLL CINEMA
 * Frame-by-Frame Scroll Driven Animation Engine
 */

(function () {
  'use strict';

  // --- CONFIGURATION ---
  const SHOT1_COUNT = 118;
  const SHOT2_COUNT = 112;
  const TOTAL_FRAMES = SHOT1_COUNT + SHOT2_COUNT; // 230 frames
  const LERP_FACTOR = 0.14; // Smoothness factor for canvas frame interpolation

  // Paths
  const SHOT1_PATH = (idx) => `frames/shot1/ezgif-frame-${String(idx).padStart(3, '0')}.jpg`;
  const SHOT2_PATH = (idx) => `frames/shot2/ezgif-frame-${String(idx).padStart(3, '0')}.jpg`;

  // DOM Elements
  const preloader = document.getElementById('preloader');
  const progressBarFill = document.getElementById('progress-bar-fill');
  const progressPercent = document.getElementById('progress-percent');
  const progressDetail = document.getElementById('progress-detail');
  const scrollTrack = document.getElementById('scroll-track');
  const canvasViewport = document.getElementById('canvas-viewport');
  const canvas = document.getElementById('video-canvas');
  const ctx = canvas.getContext('2d', { alpha: false });

  // HUD & UI Elements
  const hudPhaseBadge = document.getElementById('phase-label');
  const hudPressure = document.getElementById('hud-pressure');
  const hudFrame = document.getElementById('hud-frame');
  const storyCards = document.querySelectorAll('.story-card');
  const scrubTrack = document.getElementById('scrub-track');
  const scrubProgress = document.getElementById('scrub-progress');
  const scrubHandle = document.getElementById('scrub-handle');
  const timelineShotLabel = document.getElementById('timeline-shot-label');
  const timelineFrameCounter = document.getElementById('timeline-frame-counter');
  const autoplayBtn = document.getElementById('autoplay-btn');
  const playIcon = document.getElementById('play-icon');
  const playText = document.getElementById('play-text');
  const speedBtn = document.getElementById('speed-btn');
  const resetBtn = document.getElementById('reset-btn');
  const audioToggle = document.getElementById('audio-toggle');
  const audioText = document.getElementById('audio-text');
  const restartScrollBtn = document.getElementById('restart-scroll-btn');
  const tabAll = document.getElementById('tab-all');
  const tabShot1 = document.getElementById('tab-shot1');
  const tabShot2 = document.getElementById('tab-shot2');

  // State Variables
  const frames = [];
  let loadedCount = 0;
  let targetFrame = 0;
  let currentFrame = 0;
  let lastDrawnFrame = -1;
  let isCanvasSized = false;
  let activeMode = 'all'; // 'all', '1', '2'
  let isAutoPlaying = false;
  let autoPlaySpeed = 2.0;
  let isAudioPlaying = false;
  let isScrubbing = false;

  // --- AUDIO SYNTHESIZER (Web Audio API) ---
  let audioCtx = null;
  let ambientGainNode = null;
  let isAudioInitialized = false;

  function initAmbientAudio() {
    if (isAudioInitialized) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioContext();

      // Master Gain
      ambientGainNode = audioCtx.createGain();
      ambientGainNode.gain.setValueAtTime(0.0001, audioCtx.currentTime);
      ambientGainNode.connect(audioCtx.destination);

      // Pink Noise Buffer for warm ambient coffeehouse atmosphere
      const bufferSize = audioCtx.sampleRate * 2;
      const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;

      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.035;
        b6 = white * 0.115926;
      }

      const whiteNoise = audioCtx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      // Lowpass Filter for warm acoustic feel
      const lowpass = audioCtx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(380, audioCtx.currentTime);

      whiteNoise.connect(lowpass);
      lowpass.connect(ambientGainNode);
      whiteNoise.start();

      // Soft harmonic resonant drone (Warm 110Hz A2 note)
      const osc = audioCtx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, audioCtx.currentTime);

      const oscGain = audioCtx.createGain();
      oscGain.gain.setValueAtTime(0.03, audioCtx.currentTime);

      osc.connect(oscGain);
      oscGain.connect(ambientGainNode);
      osc.start();

      isAudioInitialized = true;
    } catch (e) {
      console.warn('Web Audio not supported or blocked:', e);
    }
  }

  function toggleAudio() {
    if (!isAudioInitialized) {
      initAmbientAudio();
    }
    if (!audioCtx) return;

    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    isAudioPlaying = !isAudioPlaying;

    if (isAudioPlaying) {
      ambientGainNode.gain.cancelScheduledValues(audioCtx.currentTime);
      ambientGainNode.gain.setTargetAtTime(0.18, audioCtx.currentTime, 0.5);
      audioToggle.classList.add('audio-active');
      audioText.textContent = 'Sound: Café Ambience';
    } else {
      ambientGainNode.gain.cancelScheduledValues(audioCtx.currentTime);
      ambientGainNode.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.3);
      audioToggle.classList.remove('audio-active');
      audioText.textContent = 'Sound: Muted';
    }
  }

  // --- FRAME PRELOADING ENGINE ---
  function preloadAllFrames() {
    let frameList = [];

    // Shot 1: 118 frames
    for (let i = 1; i <= SHOT1_COUNT; i++) {
      frameList.push({
        shot: 1,
        shotIndex: i,
        globalIndex: i - 1,
        src: SHOT1_PATH(i)
      });
    }

    // Shot 2: 112 frames
    for (let i = 1; i <= SHOT2_COUNT; i++) {
      frameList.push({
        shot: 2,
        shotIndex: i,
        globalIndex: SHOT1_COUNT + i - 1,
        src: SHOT2_PATH(i)
      });
    }

    frameList.forEach((item, index) => {
      const img = new Image();
      img.src = item.src;
      
      const onComplete = () => {
        frames[index] = img;
        loadedCount++;
        const pct = Math.round((loadedCount / TOTAL_FRAMES) * 100);
        progressBarFill.style.width = `${pct}%`;
        progressPercent.textContent = `${pct}%`;
        progressDetail.textContent = `Loading frame assets (${loadedCount} / ${TOTAL_FRAMES})...`;

        // Render first frame as soon as available
        if (index === 0 && !lastDrawnFrame) {
          drawFrame(0);
        }

        if (loadedCount >= TOTAL_FRAMES) {
          finishPreloader();
        }
      };

      img.onload = onComplete;
      img.onerror = () => {
        console.warn(`Failed to load frame ${item.src}`);
        onComplete();
      };
    });
  }

  function finishPreloader() {
    setTimeout(() => {
      preloader.classList.add('fade-out');
      resizeCanvas();
      drawFrame(0);
    }, 400);
  }

  // --- CANVAS SIZING & DRAWING ---
  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvasViewport.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.scale(dpr, dpr);
    isCanvasSized = true;

    // Force re-render of current frame
    if (frames[Math.round(currentFrame)]) {
      renderImageCover(frames[Math.round(currentFrame)], width, height);
    }
  }

  function renderImageCover(img, cw, ch) {
    if (!img || !img.complete || img.naturalWidth === 0) return;

    const imgWidth = img.naturalWidth;
    const imgHeight = img.naturalHeight;

    // Aspect ratio "cover"
    const hRatio = cw / imgWidth;
    const vRatio = ch / imgHeight;
    const ratio = Math.max(hRatio, vRatio);

    const renderWidth = imgWidth * ratio;
    const renderHeight = imgHeight * ratio;
    const offsetX = (cw - renderWidth) / 2;
    const offsetY = (ch - renderHeight) / 2;

    ctx.drawImage(img, offsetX, offsetY, renderWidth, renderHeight);
  }

  function drawFrame(frameIdx) {
    const clampedIdx = Math.max(0, Math.min(TOTAL_FRAMES - 1, Math.round(frameIdx)));
    const img = frames[clampedIdx];
    if (img && img.complete) {
      const rect = canvasViewport.getBoundingClientRect();
      renderImageCover(img, rect.width, rect.height);
      lastDrawnFrame = clampedIdx;
    }
  }

  // --- SCROLL CALCULATION & TIMELINE ---
  function calculateScroll() {
    const rect = scrollTrack.getBoundingClientRect();
    const totalScrollable = scrollTrack.offsetHeight - window.innerHeight;

    if (totalScrollable <= 0) return 0;

    // fraction 0.0 to 1.0 within the scrollTrack
    const scrolled = -rect.top;
    const fraction = Math.max(0, Math.min(1, scrolled / totalScrollable));
    return fraction;
  }

  function updateTimelineAndHUD(frameIdx, fraction) {
    const clampedFrame = Math.max(0, Math.min(TOTAL_FRAMES - 1, Math.round(frameIdx)));
    const isShot1 = clampedFrame < SHOT1_COUNT;

    // Frame counter
    const currentFrameInShot = isShot1 ? (clampedFrame + 1) : (clampedFrame - SHOT1_COUNT + 1);
    const maxFrameInShot = isShot1 ? SHOT1_COUNT : SHOT2_COUNT;

    timelineShotLabel.textContent = isShot1 ? 'SHOT 1: BEAN BURST' : 'SHOT 2: ESPRESSO POUR';
    timelineFrameCounter.textContent = `Frame ${String(currentFrameInShot).padStart(3, '0')} of ${maxFrameInShot}`;
    hudFrame.textContent = `${String(clampedFrame + 1).padStart(3, '0')} / ${TOTAL_FRAMES}`;

    // HUD Phase label & Pressure simulation
    if (isShot1) {
      hudPhaseBadge.textContent = 'SHOT 01 // THE MICRO-GRIND FRACTURE';
      hudPressure.textContent = '0.0 BAR';
    } else {
      hudPhaseBadge.textContent = 'SHOT 02 // 9-BAR HYDROSTATIC EXTRACTION';
      // Ramps up smoothly from 3.0 BAR to 9.2 BAR
      const shot2Progress = (clampedFrame - SHOT1_COUNT) / SHOT2_COUNT;
      const barPressure = shot2Progress < 0.15 
        ? (3.0 + (shot2Progress / 0.15) * 6.2).toFixed(1) 
        : '9.2';
      hudPressure.textContent = `${barPressure} BAR`;
    }

    // Scrubber update
    const totalPct = (clampedFrame / (TOTAL_FRAMES - 1)) * 100;
    scrubProgress.style.width = `${totalPct}%`;
    scrubHandle.style.left = `${totalPct}%`;

    // Dynamic Story Cards
    storyCards.forEach(card => {
      const start = parseFloat(card.dataset.start);
      const end = parseFloat(card.dataset.end);
      if (fraction >= start && fraction <= end) {
        card.classList.add('active');
      } else {
        card.classList.remove('active');
      }
    });
  }

  // --- ANIMATION LOOP (LERP FOR BUTTERY SMOOTH 60FPS) ---
  function animationLoop() {
    // Determine target frame according to active mode
    const scrollFraction = calculateScroll();

    if (activeMode === 'all') {
      targetFrame = scrollFraction * (TOTAL_FRAMES - 1);
    } else if (activeMode === '1') {
      targetFrame = scrollFraction * (SHOT1_COUNT - 1);
    } else if (activeMode === '2') {
      targetFrame = SHOT1_COUNT + scrollFraction * (SHOT2_COUNT - 1);
    }

    // Physics Lerp interpolation
    const diff = targetFrame - currentFrame;
    if (Math.abs(diff) > 0.001) {
      currentFrame += diff * LERP_FACTOR;
    } else {
      currentFrame = targetFrame;
    }

    const frameToDraw = Math.round(currentFrame);
    if (frameToDraw !== lastDrawnFrame) {
      drawFrame(frameToDraw);
      updateTimelineAndHUD(frameToDraw, scrollFraction);
    }

    // Auto-Play Scroll Driver
    if (isAutoPlaying) {
      const maxScroll = scrollTrack.offsetHeight - window.innerHeight;
      if (window.scrollY < maxScroll) {
        window.scrollBy(0, autoPlaySpeed);
      } else {
        stopAutoPlay();
      }
    }

    requestAnimationFrame(animationLoop);
  }

  // --- AUTO PLAY CONTROLS ---
  function startAutoPlay() {
    isAutoPlaying = true;
    autoplayBtn.classList.add('playing');
    playIcon.textContent = '❚❚';
    playText.textContent = 'Pause';
  }

  function stopAutoPlay() {
    isAutoPlaying = false;
    autoplayBtn.classList.remove('playing');
    playIcon.textContent = '▶';
    playText.textContent = 'Auto Play';
  }

  function toggleAutoPlay() {
    if (isAutoPlaying) {
      stopAutoPlay();
    } else {
      // If at bottom, reset to top
      const maxScroll = scrollTrack.offsetHeight - window.innerHeight;
      if (window.scrollY >= maxScroll - 10) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      startAutoPlay();
    }
  }

  // Speed Toggle
  const speeds = [1.5, 2.5, 4.0];
  let speedIdx = 0;
  function cycleSpeed() {
    speedIdx = (speedIdx + 1) % speeds.length;
    autoPlaySpeed = speeds[speedIdx];
    speedBtn.textContent = `${(autoPlaySpeed / 2.5).toFixed(1)}x`;
  }

  // --- SCRUBBER INTERACTION ---
  function handleScrub(e) {
    const rect = scrubTrack.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clickX = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const fraction = clickX / rect.width;

    const totalScrollable = scrollTrack.offsetHeight - window.innerHeight;
    const targetY = scrollTrack.offsetTop + fraction * totalScrollable;

    window.scrollTo({
      top: targetY,
      behavior: 'auto'
    });
  }

  // --- SHOT NAVIGATION ---
  function scrollToShot(shotNumber) {
    const totalScrollable = scrollTrack.offsetHeight - window.innerHeight;
    let targetFraction = 0;

    if (shotNumber === 1) {
      targetFraction = 0;
    } else if (shotNumber === 2) {
      targetFraction = (SHOT1_COUNT / TOTAL_FRAMES) + 0.02; // jump right into shot 2
    }

    window.scrollTo({
      top: scrollTrack.offsetTop + targetFraction * totalScrollable,
      behavior: 'smooth'
    });
  }

  function setMode(mode) {
    activeMode = mode;
    tabAll.classList.toggle('active', mode === 'all');
    tabShot1.classList.toggle('active', mode === '1');
    tabShot2.classList.toggle('active', mode === '2');

    if (mode === '1') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (mode === '2') {
      const totalScrollable = scrollTrack.offsetHeight - window.innerHeight;
      window.scrollTo({
        top: scrollTrack.offsetTop + (SHOT1_COUNT / TOTAL_FRAMES) * totalScrollable,
        behavior: 'smooth'
      });
    }
  }

  // --- EVENT LISTENERS ---
  window.addEventListener('resize', () => {
    resizeCanvas();
  });

  // User manual scroll disables auto-play gracefully if scrolling backwards
  window.addEventListener('wheel', () => {
    if (isAutoPlaying) {
      stopAutoPlay();
    }
  }, { passive: true });

  window.addEventListener('touchstart', () => {
    if (isAutoPlaying) {
      stopAutoPlay();
    }
  }, { passive: true });

  // Key navigation
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      toggleAutoPlay();
    }
  });

  // Scrubber drag / click
  scrubTrack.addEventListener('mousedown', (e) => {
    isScrubbing = true;
    handleScrub(e);
  });

  window.addEventListener('mousemove', (e) => {
    if (isScrubbing) {
      handleScrub(e);
    }
  });

  window.addEventListener('mouseup', () => {
    isScrubbing = false;
  });

  scrubTrack.addEventListener('touchstart', (e) => {
    isScrubbing = true;
    handleScrub(e);
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (isScrubbing) {
      handleScrub(e);
    }
  }, { passive: true });

  window.addEventListener('touchend', () => {
    isScrubbing = false;
  });

  // Buttons
  autoplayBtn.addEventListener('click', toggleAutoPlay);
  speedBtn.addEventListener('click', cycleSpeed);
  resetBtn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  restartScrollBtn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  audioToggle.addEventListener('click', toggleAudio);

  tabAll.addEventListener('click', () => setMode('all'));
  tabShot1.addEventListener('click', () => setMode('1'));
  tabShot2.addEventListener('click', () => setMode('2'));

  // Export functions to window for footer quick links
  window.scrollToShot = scrollToShot;
  window.toggleAutoPlay = toggleAutoPlay;

  // --- INITIALIZE ---
  resizeCanvas();
  preloadAllFrames();
  requestAnimationFrame(animationLoop);

})();
