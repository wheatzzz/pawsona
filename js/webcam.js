/* ============================================================
   webcam.js — Hand detection & petting interaction
   DEV MODE: press D to toggle debug overlay showing landmarks,
   curl value, detection state, and webcam feed
============================================================ */

(function () {

  /* ----------------------------------------------------------
     State
  ---------------------------------------------------------- */
  let stream       = null;
  let handModel    = null;
  let detecting    = false;
  let rafId        = null;
  let isPetting    = false;
  let petCooldown  = false;
  let devMode      = false;

  const curlHistory   = [];
  const CURL_HIST_LEN = 3;  // smaller history = more responsive
  let   curlPeak      = false;

  /* ----------------------------------------------------------
     DOM
  ---------------------------------------------------------- */
  const video    = document.getElementById('webcamFeed');
  const statusEl = document.getElementById('webcamStatus');
  let   handCursor = null;
  let   devOverlay = null;
  let   devCanvas  = null;
  let   devCtx     = null;

  /* ----------------------------------------------------------
     DEV OVERLAY
  ---------------------------------------------------------- */
  function createDevOverlay() {
    if (devOverlay) return;

    devOverlay = document.createElement('div');
    devOverlay.style.cssText = `
      position: fixed;
      bottom: 80px;
      right: 16px;
      width: 280px;
      background: rgba(0,0,0,0.82);
      border-radius: 12px;
      padding: 10px;
      z-index: 9999;
      font-family: monospace;
      font-size: 12px;
      color: #fff;
      display: none;
    `;

    // Webcam feed preview
    const videoPreview = document.createElement('video');
    videoPreview.srcObject = video.srcObject;
    videoPreview.autoplay  = true;
    videoPreview.muted     = true;
    videoPreview.playsInline = true;
    videoPreview.style.cssText = `
      width: 100%;
      border-radius: 8px;
      display: block;
      margin-bottom: 8px;
      transform: scaleX(-1);
    `;
    videoPreview.id = 'devVideoPreview';

    // Canvas for drawing landmarks on top of preview
    devCanvas = document.createElement('canvas');
    devCanvas.width  = 280;
    devCanvas.height = 157; // 16:9 at 280px wide
    devCanvas.style.cssText = `
      position: absolute;
      top: 10px;
      left: 10px;
      width: 260px;
      border-radius: 8px;
      pointer-events: none;
    `;
    devCtx = devCanvas.getContext('2d');

    // Stats panel
    const stats = document.createElement('div');
    stats.id = 'devStats';
    stats.style.cssText = `
      padding: 4px 6px;
      background: rgba(255,255,255,0.08);
      border-radius: 6px;
      line-height: 1.8;
    `;

    const closeBtn = document.createElement('button');
    closeBtn.textContent = '✕ close dev';
    closeBtn.style.cssText = `
      width: 100%;
      margin-top: 8px;
      background: rgba(255,255,255,0.1);
      border: none;
      color: #fff;
      border-radius: 6px;
      padding: 4px;
      cursor: pointer;
      font-family: monospace;
      font-size: 11px;
    `;
    closeBtn.addEventListener('click', toggleDev);

    const wrap = document.createElement('div');
    wrap.style.position = 'relative';
    wrap.appendChild(videoPreview);
    wrap.appendChild(devCanvas);

    devOverlay.appendChild(wrap);
    devOverlay.appendChild(stats);
    devOverlay.appendChild(closeBtn);
    document.body.appendChild(devOverlay);
  }

  function toggleDev() {
    devMode = !devMode;
    if (!devOverlay) createDevOverlay();
    devOverlay.style.display = devMode ? 'block' : 'none';

    // Sync video preview source
    if (devMode && video.srcObject) {
      const preview = document.getElementById('devVideoPreview');
      if (preview) preview.srcObject = video.srcObject;
    }
  }

  function updateDevStats(data) {
    if (!devMode || !devOverlay) return;
    const stats = document.getElementById('devStats');
    if (!stats) return;

    const curlBar = '█'.repeat(Math.round(data.curl * 10)) + '░'.repeat(10 - Math.round(data.curl * 10));

    stats.innerHTML = `
      <span style="color:#aaa">hand detected:</span> <span style="color:${data.detected ? '#4f4' : '#f44'}">${data.detected ? '✓ YES' : '✗ NO'}</span><br>
      <span style="color:#aaa">palm down:</span>     <span style="color:${data.palmDown ? '#4f4' : '#f44'}">${data.palmDown ? '✓' : '✗'}</span><br>
      <span style="color:#aaa">hand flat:</span>     <span style="color:${data.flat ? '#4f4' : '#f44'}">${data.flat ? '✓' : '✗'}</span><br>
      <span style="color:#aaa">curl:</span>          <span style="color:#ff9">${curlBar} ${(data.curl * 100).toFixed(0)}%</span><br>
      <span style="color:#aaa">curl peak:</span>     <span style="color:${data.peak ? '#f90' : '#aaa'}">${data.peak ? '⚡ CONTRACTING' : 'waiting'}</span><br>
      <span style="color:#aaa">state:</span>         <span style="color:${data.petting ? '#f90' : '#4af'}">${data.petting ? '🐾 PETTING!' : data.hovering ? '✋ hovering' : 'idle'}</span>
    `.replace(/\s+/g, ' ');
  }

  function drawLandmarks(landmarks) {
    if (!devMode || !devCtx || !landmarks) return;

    const vw = video.videoWidth  || 640;
    const vh = video.videoHeight || 480;
    const cw = devCanvas.width;
    const ch = devCanvas.height;

    devCtx.clearRect(0, 0, cw, ch);

    // Connections between landmarks
    const connections = [
      [0,1],[1,2],[2,3],[3,4],       // thumb
      [0,5],[5,6],[6,7],[7,8],       // index
      [0,9],[9,10],[10,11],[11,12],  // middle
      [0,13],[13,14],[14,15],[15,16],// ring
      [0,17],[17,18],[18,19],[19,20],// pinky
      [5,9],[9,13],[13,17],          // palm
    ];

    devCtx.strokeStyle = 'rgba(100,220,255,0.6)';
    devCtx.lineWidth   = 1.5;

    connections.forEach(([a, b]) => {
      const lA = landmarks[a];
      const lB = landmarks[b];
      // Mirror X to match video preview
      const ax = (1 - lA[0] / vw) * cw;
      const ay = (lA[1] / vh) * ch;
      const bx = (1 - lB[0] / vw) * cw;
      const by = (lB[1] / vh) * ch;
      devCtx.beginPath();
      devCtx.moveTo(ax, ay);
      devCtx.lineTo(bx, by);
      devCtx.stroke();
    });

    // Draw dots at each landmark
    landmarks.forEach((lm, i) => {
      const x = (1 - lm[0] / vw) * cw;
      const y = (lm[1] / vh) * ch;
      devCtx.beginPath();
      devCtx.arc(x, y, i === 0 ? 4 : 2.5, 0, Math.PI * 2);
      devCtx.fillStyle = i === 0 ? '#ff0' : '#4af';
      devCtx.fill();
    });
  }

  /* ----------------------------------------------------------
     Hand cursor
  ---------------------------------------------------------- */
  function createHandCursor() {
    if (handCursor) return;
    const space = document.getElementById('interactiveSpace');
    if (!space) return;
    handCursor = document.createElement('img');
    handCursor.id  = 'handCursor';
    handCursor.src = 'assets/hand_open.png';
    handCursor.style.cssText = `
      position: absolute;
      width: 120px;
      height: auto;
      pointer-events: none;
      display: none;
      z-index: 50;
      transform: translate(-40%, -30%);
      transition: left 0.05s linear, top 0.05s linear;
    `;
    space.appendChild(handCursor);
  }

  function showCursor(x, y) {
    if (!handCursor) return;
    handCursor.style.display = 'block';
    handCursor.style.left    = x + 'px';
    handCursor.style.top     = y + 'px';
  }

  function hideCursor() {
    if (!handCursor) return;
    handCursor.style.display = 'none';
  }

  function setCursorPetting(active) {
    if (!handCursor) return;
    handCursor.src = active
      ? 'assets/hand_pet.gif?t=' + Date.now()
      : 'assets/hand_open.png';
  }

  /* ----------------------------------------------------------
     Landmark math
  ---------------------------------------------------------- */
  function dist(a, b) {
    return Math.sqrt(Math.pow(a[0]-b[0],2) + Math.pow(a[1]-b[1],2));
  }

  function isPalmDown(lm) {
    // Use knuckle bases (MCP joints) not fingertips
    // so curling fingers doesn't break the palm-down check
    // MCP landmarks: 5=index, 9=middle, 13=ring, 17=pinky
    const avgMcpY = (lm[5][1] + lm[9][1] + lm[13][1] + lm[17][1]) / 4;
    return lm[0][1] < avgMcpY - 10; // wrist above knuckle bases
  }

  function isHandFlat(lm) {
    // Relaxed check — just needs to not be a full fist
    // Use MCP to fingertip distance; even slightly extended counts
    const tips = [lm[8], lm[12], lm[16], lm[20]];
    const avg  = tips.reduce((s, t) => s + dist(lm[0], t), 0) / tips.length;
    return avg > 40; // lowered from 60 — partial extension counts
  }

  function measureCurl(lm) {
    const pairs = [
      [lm[8], lm[5]], [lm[12], lm[9]],
      [lm[16], lm[13]], [lm[20], lm[17]],
    ];
    const avg = pairs.reduce((s, [t, m]) => s + dist(t, m), 0) / pairs.length;
    return 1 - Math.min(avg / 100, 1);
  }

  function mapToSpace(vx, vy) {
    const space = document.getElementById('interactiveSpace');
    if (!space) return { x: 0, y: 0 };
    const sw = space.offsetWidth;
    const sh = space.offsetHeight;
    const vw = video.videoWidth  || 640;
    const vh = video.videoHeight || 480;
    // Mirror X so hand movement feels natural (webcam is front-facing)
    return {
      x: (1 - vx / vw) * sw,
      y: (vy / vh) * sh,
    };
  }

  /* ----------------------------------------------------------
     Detection loop
  ---------------------------------------------------------- */
  async function detectionLoop() {
    if (!detecting || !handModel) return;

    try {
      const predictions = await handModel.estimateHands(video);
      const detected    = predictions.length > 0;

      if (detected) {
        const lm   = predictions[0].landmarks;
        const curl = measureCurl(lm);

        // Map palm centre to space coords
        const palmX = (lm[0][0] + lm[9][0]) / 2;
        const palmY = (lm[0][1] + lm[9][1]) / 2;
        const { x, y } = mapToSpace(palmX, palmY);

        // Update curl history
        curlHistory.push(curl);
        if (curlHistory.length > CURL_HIST_LEN) curlHistory.shift();
        const curlAvg = curlHistory.reduce((a, b) => a + b, 0) / curlHistory.length;

        // Draw landmarks in dev mode
        drawLandmarks(lm);
        updateDevStats({ detected, palmDown: true, flat: true, curl: curlAvg, peak: curlPeak, petting: isPetting, hovering: true });

        // Any hand detected = show cursor, no pose requirements
        showCursor(x, y);

        // Check which cat the hand is over and freeze it
        const cat = getCatUnderCursor(x, y);
        if (cat && cat !== window._frozenCat) {
          freezeCat(cat);
        } else if (!cat && window._frozenCat) {
          unfreezeCat(window._frozenCat);
        }

        // Trigger pet when curl crosses threshold — needs a deliberate squeeze
        if (curlAvg > 0.28 && !petCooldown) {
          triggerPet(x, y);
        }

        // Track release so next squeeze registers cleanly
        if (curlAvg < 0.20) curlPeak = false;

      } else {
        drawLandmarks(null);
        updateDevStats({ detected: false, palmDown: false, flat: false, curl: 0, peak: false, petting: isPetting, hovering: false });
        hideCursor();
        curlHistory.length = 0;
        curlPeak = false;
        if (window._frozenCat) unfreezeCat(window._frozenCat);
      }

    } catch (err) { /* continue */ }

    rafId = requestAnimationFrame(detectionLoop);
  }

  /* ----------------------------------------------------------
     Find which cat the hand cursor is over
     Uses screen coordinates of the cursor img element itself
     for accurate matching
  ---------------------------------------------------------- */
  function getCatUnderCursor(cx, cy) {
    if (!window._liveCats || window._liveCats.length === 0) return null;
    const space = document.getElementById('interactiveSpace');
    if (!space) return null;
    const spaceRect = space.getBoundingClientRect();

    // cx/cy are in space-local coords (0,0 = top-left of interactive space)
    // cat.x / cat.y are also space-local, set when spawned/moved
    // Use a generous hitbox — 192px cat display size
    const CAT_W = 192;
    const CAT_H = 192;

    for (const cat of window._liveCats) {
      if (!cat.el) continue;
      if (cx >= cat.x &&
          cx <= cat.x + CAT_W &&
          cy >= cat.y &&
          cy <= cat.y + CAT_H) {
        return cat;
      }
    }
    return null;
  }

  /* ----------------------------------------------------------
     Cat freeze — stops walking, sits and wags tail when hovered
  ---------------------------------------------------------- */
  window._frozenCat = null;

  function freezeCat(cat) {
    if (window._frozenCat && window._frozenCat !== cat) {
      unfreezeCat(window._frozenCat);
    }
    window._frozenCat = cat;

    // Stop walking
    if (cat.walkInterval) {
      clearInterval(cat.walkInterval);
      cat.walkInterval = null;
    }
    clearTimeout(cat._walkEndTimer);

    // Switch to hover state — sitting with excited tail wag
    if (cat.rig) cat.rig.setState('hover');
  }

  function unfreezeCat(cat) {
    if (!cat) return;
    window._frozenCat = null;
    stopPurr();
    stopPettingBounce(cat);
    if (cat.rig) cat.rig.setState('idle');
    if (window._restartCatWalking) window._restartCatWalking(cat);
  }

  /* ----------------------------------------------------------
     Purr sound
  ---------------------------------------------------------- */
  const purrSound = new Audio('assets/purr.mp3');
  purrSound.volume = 0.6;
  purrSound.loop   = true; // loop while petting

  function playPurr() {
    purrSound.currentTime = 0;
    purrSound.play().catch(() => {});
  }

  function stopPurr() {
    purrSound.pause();
    purrSound.currentTime = 0;
  }

  /* ----------------------------------------------------------
     Petting bounce — rapid up/down like the meme
     Fast frequency, big amplitude so it's clearly visible
  ---------------------------------------------------------- */
  function startPettingBounce(cat) {
    if (!cat || !cat.el) return;
    stopPettingBounce(cat);

    const startY = cat.y;
    let   frame  = 0;

    cat._bounceAnim = setInterval(() => {
      frame++;
      // Fast, large oscillation — clearly visible rapid pat
      const offsetY = Math.sin(frame * 0.55) * 22;
      cat.el.style.top = (startY + offsetY) + 'px';
    }, 16);
  }

  function stopPettingBounce(cat) {
    if (!cat) return;
    if (cat._bounceAnim) {
      clearInterval(cat._bounceAnim);
      cat._bounceAnim = null;
    }
    if (cat.el) cat.el.style.top = cat.y + 'px';
  }

  /* ----------------------------------------------------------
     Pet trigger
     - Only fires if hand is over a specific cat
     - Plays bounce + sound + purr text + pet rig state
     - After 2s returns to hover (hand still present)
  ---------------------------------------------------------- */
  function triggerPet(cx, cy) {
    if (petCooldown) return;

    const cat = window._frozenCat || getCatUnderCursor(cx, cy);
    if (!cat) return; // hand not over any cat — ignore

    petCooldown = true;
    isPetting   = true;

    // Swap cursor to GIF
    setCursorPetting(true);

    // Rig → pet animation
    if (cat.rig) cat.rig.setState('pet');

    // Rapid bounce
    startPettingBounce(cat);

    // Sound
    playPurr();

    // Purr text bubble
    if (cat.reactionEl) {
      cat.reactionEl.textContent = 'purrrr ♡';
      cat.reactionEl.classList.remove('show');
      void cat.reactionEl.offsetWidth;
      cat.reactionEl.classList.add('show');
      cat.reactionEl.addEventListener('animationend',
        () => cat.reactionEl.classList.remove('show'), { once: true });
    }

    // After 2s — stop bounce, return to hover state
    setTimeout(() => {
      stopPettingBounce(cat);
      stopPurr();
      if (cat.rig) cat.rig.setState('hover');
      isPetting = false;
      setCursorPetting(false);
    }, 2000);

    // Cooldown so it doesn't retrigger instantly
    setTimeout(() => { petCooldown = false; }, 2500);
  }

  /* ----------------------------------------------------------
     Status
  ---------------------------------------------------------- */
  function setStatus(text, active) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.classList.toggle('visible', active);
  }

  /* ----------------------------------------------------------
     startWebcam / stopWebcam
  ---------------------------------------------------------- */
  window.startWebcam = async function () {
    setStatus('Starting...', false);
    createHandCursor();
    createDevOverlay();

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' },
        audio: false,
      });
      video.srcObject = stream;
      await video.play();

      // Sync dev preview
      const preview = document.getElementById('devVideoPreview');
      if (preview) preview.srcObject = stream;

      setStatus('Loading model...', false);
      if (!handModel) {
        handModel = await window.handpose.load({ detectionConfidence: 0.8 });
      }

      setStatus('● live — show flat hand', true);
      detecting = true;
      detectionLoop();

    } catch (err) {
      console.warn('Pawsona webcam error:', err);
      setStatus('Webcam unavailable', false);
    }
  };

  window.stopWebcam = function () {
    detecting = false;
    if (rafId)   { cancelAnimationFrame(rafId); rafId = null; }
    if (stream)  { stream.getTracks().forEach(t => t.stop()); stream = null; }
    video.srcObject = null;
    hideCursor();
    stopPurr();
    if (window._frozenCat) unfreezeCat(window._frozenCat);
    curlHistory.length = 0;
    curlPeak = isPetting = petCooldown = false;
    setStatus('', false);
    if (devMode) toggleDev();
  };

  /* ----------------------------------------------------------
     Keyboard: D to toggle dev overlay
  ---------------------------------------------------------- */
  document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if ((e.key === 'd' || e.key === 'D') && !e.ctrlKey) {
      // Only open dev if webcam is running
      if (detecting) toggleDev();
    }
  });

})();