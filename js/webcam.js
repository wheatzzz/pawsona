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

  // ── Face / absence detection ──────────────────────────────
  let faceModel          = null;
  let faceDetecting      = false;
  let faceRafId          = null;
  let eyesClosedSince    = null;   // timestamp when both eyes first closed
  let faceGoneSince      = null;   // timestamp when face first disappeared
  let yellActive         = false;
  let yellSwearInterval  = null;
  const YELL_TRIGGER_MS  = 5000;  // 5 seconds

  /* ----------------------------------------------------------
     DOM
  ---------------------------------------------------------- */
  const video    = document.getElementById('webcamFeed');
  const statusEl = document.getElementById('webcamStatus');
  let   handCursor = null;
  let   devOverlay    = null;
  let   devCanvas     = null;   // hand landmark canvas
  let   devCtx        = null;
  let   faceDevCanvas = null;   // face landmark canvas
  let   faceDevCtx    = null;
  let   _lastFaceDevData = {};  // latest face stats for rendering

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
      width: 310px;
      background: rgba(10,10,14,0.92);
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 14px;
      padding: 12px;
      z-index: 9999;
      font-family: monospace;
      font-size: 12px;
      color: #fff;
      display: none;
      backdrop-filter: blur(6px);
      box-shadow: 0 8px 32px rgba(0,0,0,0.5);
      max-height: 90vh;
      overflow-y: auto;
    `;

    // ── Header ──────────────────────────────────────────────
    const header = document.createElement('div');
    header.style.cssText = `
      display: flex; align-items: center; justify-content: space-between;
      margin-bottom: 10px;
    `;
    const title = document.createElement('span');
    title.textContent = '🐾 Pawsona Dev';
    title.style.cssText = 'font-weight: bold; font-size: 13px; color: #f90;';

    const closeBtn = document.createElement('button');
    closeBtn.textContent = '✕';
    closeBtn.style.cssText = `
      background: rgba(255,255,255,0.1); border: none; color: #aaa;
      border-radius: 6px; padding: 2px 7px; cursor: pointer;
      font-family: monospace; font-size: 12px;
    `;
    closeBtn.addEventListener('click', toggleDev);
    header.appendChild(title);
    header.appendChild(closeBtn);

    // ── SECTION: Webcam feed + landmark canvases ─────────────
    const feedSection = document.createElement('div');
    feedSection.style.cssText = 'position: relative; margin-bottom: 8px;';

    const videoPreview = document.createElement('video');
    videoPreview.id          = 'devVideoPreview';
    videoPreview.autoplay    = true;
    videoPreview.muted       = true;
    videoPreview.playsInline = true;
    videoPreview.style.cssText = `
      width: 100%; border-radius: 8px; display: block;
      transform: scaleX(-1);
    `;

    // Hand landmark canvas
    devCanvas = document.createElement('canvas');
    devCanvas.width  = 310;
    devCanvas.height = 174;
    devCanvas.style.cssText = `
      position: absolute; top: 0; left: 0;
      width: 100%; height: 100%;
      border-radius: 8px; pointer-events: none;
    `;
    devCtx = devCanvas.getContext('2d');

    // Face landmark canvas (on top of hand canvas)
    faceDevCanvas = document.createElement('canvas');
    faceDevCanvas.width  = 310;
    faceDevCanvas.height = 174;
    faceDevCanvas.style.cssText = `
      position: absolute; top: 0; left: 0;
      width: 100%; height: 100%;
      border-radius: 8px; pointer-events: none;
    `;
    faceDevCtx = faceDevCanvas.getContext('2d');

    feedSection.appendChild(videoPreview);
    feedSection.appendChild(devCanvas);
    feedSection.appendChild(faceDevCanvas);

    // ── SECTION: Hand detection stats ───────────────────────
    const handLabel = document.createElement('div');
    handLabel.textContent = '✋  Hand Detection';
    handLabel.style.cssText = `
      color: #4af; font-size: 10px; font-weight: bold;
      letter-spacing: 0.08em; text-transform: uppercase;
      margin: 8px 0 4px;
    `;

    const handStats = document.createElement('div');
    handStats.id = 'devStats';
    handStats.style.cssText = `
      padding: 6px 8px;
      background: rgba(255,255,255,0.05);
      border: 1px solid rgba(100,180,255,0.15);
      border-radius: 8px;
      line-height: 2;
    `;

    // ── SECTION: Face detection stats ───────────────────────
    const faceLabel = document.createElement('div');
    faceLabel.textContent = '👁  Face Detection';
    faceLabel.style.cssText = `
      color: #f90; font-size: 10px; font-weight: bold;
      letter-spacing: 0.08em; text-transform: uppercase;
      margin: 10px 0 4px;
    `;

    const faceStats = document.createElement('div');
    faceStats.id = 'devFaceStats';
    faceStats.style.cssText = `
      padding: 6px 8px;
      background: rgba(255,255,255,0.05);
      border: 1px solid rgba(255,150,0,0.2);
      border-radius: 8px;
      line-height: 2;
    `;

    // ── Assemble ─────────────────────────────────────────────
    devOverlay.appendChild(header);
    devOverlay.appendChild(feedSection);
    devOverlay.appendChild(handLabel);
    devOverlay.appendChild(handStats);
    devOverlay.appendChild(faceLabel);
    devOverlay.appendChild(faceStats);
    document.body.appendChild(devOverlay);
  }

  function toggleDev() {
    devMode = !devMode;
    if (!devOverlay) createDevOverlay();
    devOverlay.style.display = devMode ? 'block' : 'none';

    if (devMode) {
      // Sync video preview
      const preview = document.getElementById('devVideoPreview');
      if (preview && video.srcObject) preview.srcObject = video.srcObject;
      // Seed face stats with last known values so panel isn't blank
      if (Object.keys(_lastFaceDevData).length) updateFaceDevStats(_lastFaceDevData);
    }
  }

  function updateDevStats(data) {
    if (!devMode || !devOverlay) return;
    const stats = document.getElementById('devStats');
    if (!stats) return;

    const curlPct = Math.round(data.curl * 100);
    const curlBar = makeBar(curlPct, 100, 10, '#ff9', '#333');
    const stateCol   = data.petting ? '#f90' : data.hovering ? '#4af' : '#888';
    const stateLabel = data.petting ? '🐾 PETTING!' : data.hovering ? '✋ hovering' : '— idle';

    stats.innerHTML =
      row('hand detected', data.detected ? '✓ YES' : '✗ NO', data.detected ? '#4f4' : '#f44') +
      row('curl',          curlBar + ' ' + curlPct + '%',     '#ff9') +
      row('curl peak',     data.peak ? '⚡ CONTRACTING' : 'waiting', data.peak ? '#f90' : '#666') +
      row('state',         stateLabel, stateCol);
  }

  function updateFaceDevStats(data) {
    _lastFaceDevData = data;
    if (!devMode || !devOverlay) return;
    const stats = document.getElementById('devFaceStats');
    if (!stats) return;

    const leftPct  = Math.round((data.leftEAR  || 0) * 1000) / 10;
    const rightPct = Math.round((data.rightEAR || 0) * 1000) / 10;
    const thresh   = Math.round(EYE_CLOSE_THRESH * 1000) / 10;

    const leftBar  = makeBar(leftPct,  50, 8, data.leftClosed  ? '#f44' : '#4f4', '#333');
    const rightBar = makeBar(rightPct, 50, 8, data.rightClosed ? '#f44' : '#4f4', '#333');

    // Countdown: how many ms until yell triggers
    let countdownStr = '—';
    const now = Date.now();
    if (data.eyesClosedSince) {
      const elapsed = now - data.eyesClosedSince;
      const remaining = Math.max(0, YELL_TRIGGER_MS - elapsed);
      countdownStr = remaining > 0
        ? '👁 eyes closed — ' + (remaining / 1000).toFixed(1) + 's'
        : '⏱ threshold reached';
    } else if (data.faceGoneSince) {
      const elapsed = now - data.faceGoneSince;
      const remaining = Math.max(0, YELL_TRIGGER_MS - elapsed);
      countdownStr = remaining > 0
        ? '🚶 away — ' + (remaining / 1000).toFixed(1) + 's'
        : '⏱ threshold reached';
    }

    const yellCol   = data.yellActive ? '#f44' : '#888';
    const yellLabel = data.yellActive ? '😾 YELLING!!' : '— calm';

    stats.innerHTML =
      row('face detected',  data.faceDetected ? '✓ YES' : '✗ NO',    data.faceDetected ? '#4f4' : '#f44') +
      row('left EAR',       leftBar  + ' ' + leftPct.toFixed(1)  + (data.leftClosed  ? '  😑' : '  👁'), data.leftClosed  ? '#f44' : '#4f4') +
      row('right EAR',      rightBar + ' ' + rightPct.toFixed(1) + (data.rightClosed ? '  😑' : '  👁'), data.rightClosed ? '#f44' : '#4f4') +
      row('threshold',      thresh.toFixed(1) + ' (EAR)',             '#aaa') +
      row('trigger in',     countdownStr,                              '#ff9') +
      row('yell state',     yellLabel,                                 yellCol);
  }

  // ── Helpers ──────────────────────────────────────────────────
  function row(label, value, colour) {
    return '<span style="color:#666">' + label + ':</span> ' +
           '<span style="color:' + colour + '">' + value + '</span><br>';
  }

  function makeBar(value, max, segments, fillCol, emptyCol) {
    const filled = Math.round((value / max) * segments);
    const empty  = segments - filled;
    return '<span style="color:' + fillCol  + '">' + '█'.repeat(Math.max(0, filled)) + '</span>' +
           '<span style="color:' + emptyCol + '">' + '░'.repeat(Math.max(0, empty))  + '</span>';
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
     Face landmarks on dev canvas
     Draws eye contours + nose bridge highlight.
     Landmarks use normalised {x,y,z} (FaceMesh format).
  ---------------------------------------------------------- */
  function drawFaceLandmarks(landmarks) {
    if (!devMode || !faceDevCtx || !landmarks) {
      if (faceDevCtx) faceDevCtx.clearRect(0, 0, faceDevCanvas.width, faceDevCanvas.height);
      return;
    }

    const cw = faceDevCanvas.width;
    const ch = faceDevCanvas.height;
    faceDevCtx.clearRect(0, 0, cw, ch);

    // FaceMesh normalised landmarks: x,y in [0,1] relative to image
    // Mirror X to match mirrored video preview
    function px(lm) { return { x: (1 - lm.x) * cw, y: lm.y * ch }; }

    // Key eye contour indices (MediaPipe FaceMesh refined)
    const leftEyeIdxs  = [33,246,161,160,159,158,157,173,133,155,154,153,145,144,163,7];
    const rightEyeIdxs = [263,466,388,387,386,385,384,398,362,382,381,380,374,373,390,249];

    function drawEyeContour(idxs, closed, hue) {
      faceDevCtx.beginPath();
      idxs.forEach((idx, i) => {
        const p = px(landmarks[idx]);
        i === 0 ? faceDevCtx.moveTo(p.x, p.y) : faceDevCtx.lineTo(p.x, p.y);
      });
      faceDevCtx.closePath();
      faceDevCtx.strokeStyle = closed ? 'rgba(255,80,80,0.9)' : 'rgba(80,220,120,0.9)';
      faceDevCtx.lineWidth   = 1.5;
      faceDevCtx.stroke();
      if (closed) {
        faceDevCtx.fillStyle = 'rgba(255,80,80,0.18)';
        faceDevCtx.fill();
      }
    }

    const leftClosed  = _lastFaceDevData.leftClosed;
    const rightClosed = _lastFaceDevData.rightClosed;
    drawEyeContour(leftEyeIdxs,  leftClosed,  '#4f4');
    drawEyeContour(rightEyeIdxs, rightClosed, '#4f4');

    // Nose tip dot
    const nose = px(landmarks[1]);
    faceDevCtx.beginPath();
    faceDevCtx.arc(nose.x, nose.y, 3, 0, Math.PI * 2);
    faceDevCtx.fillStyle = 'rgba(255,200,50,0.8)';
    faceDevCtx.fill();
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

    // Stop walking intervals
    if (cat.walkInterval) {
      clearInterval(cat.walkInterval);
      cat.walkInterval = null;
    }
    clearTimeout(cat._walkEndTimer);
    clearTimeout(cat._reactionTimer);

    // Snap CSS position to wherever the cat currently is so the
    // in-progress transition doesn't keep sliding it.
    const currentLeft = parseFloat(cat.el.style.left) || cat.x;
    const currentTop  = parseFloat(cat.el.style.top)  || cat.y;
    cat.el.style.transition = 'none';
    cat.el.style.left = currentLeft + 'px';
    cat.el.style.top  = currentTop  + 'px';
    cat.x = currentLeft;
    cat.y = currentTop;
    // Re-enable transition on next frame (for unfreeze slide-away)
    requestAnimationFrame(() => { cat.el.style.transition = ''; });

    if (cat.rig) cat.rig.setState('hover');
  }

  function unfreezeCat(cat) {
    if (!cat) return;
    window._frozenCat = null;
    stopPurr();
    stopPettingBounce(cat);
    setCursorPetting(false);
    isPetting = false;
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

    // Always derive cat from actual cursor position — never blindly use
    // _frozenCat, since the hand may have moved away since it was frozen.
    const cat = getCatUnderCursor(cx, cy);
    if (!cat) return;

    petCooldown = true;
    isPetting   = true;

    setCursorPetting(true);
    if (cat.rig) cat.rig.setState('pet');
    startPettingBounce(cat);

    // Start purr — it is looped, so it keeps playing until stopPurr() is
    // called explicitly (in unfreezeCat when the hand leaves the cat).
    // Do NOT schedule a stopPurr here.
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

    // After a short window, reset the pet rig back to hover so
    // repeated squeezes each feel like a fresh pat.
    // Purr and bounce keep going — only the rig state resets.
    setTimeout(() => {
      if (cat.rig && cat === window._frozenCat) cat.rig.setState('hover');
      isPetting = false;
      setCursorPetting(false);
    }, 1800);

    // Short cooldown before the next squeeze can register
    setTimeout(() => { petCooldown = false; }, 900);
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
     Screech sound
  ---------------------------------------------------------- */
  const screechSound = new Audio('assets/screech.mp3');
  screechSound.volume = 0.8;
  screechSound.loop   = true;

  function playScreech() {
    screechSound.currentTime = 0;
    screechSound.play().catch(() => {});
  }

  function stopScreech() {
    screechSound.pause();
    screechSound.currentTime = 0;
  }

  /* ----------------------------------------------------------
     SWEAR BUBBLES
  ---------------------------------------------------------- */
  const SWEAR_SYMBOLS = ['@#$%!', '*&@!!', '!#@$', '%@#!', '&*$!', '#@!!', '$%^&', '!@#$%'];

  function spawnSwearBubble(cat) {
    if (!cat || !cat.el) return;
    const bubble = document.createElement('div');
    bubble.className = 'swear-bubble';
    bubble.textContent = SWEAR_SYMBOLS[Math.floor(Math.random() * SWEAR_SYMBOLS.length)];
    const ox = (Math.random() - 0.5) * 220;
    const oy = (Math.random() - 0.5) * 180 - 60;
    bubble.style.setProperty('--ox', ox + 'px');
    bubble.style.setProperty('--oy', oy + 'px');
    cat.el.appendChild(bubble);
    bubble.addEventListener('animationend', () => bubble.remove(), { once: true });
  }

  function startSwearBubbles() {
    if (yellSwearInterval) return;
    yellSwearInterval = setInterval(() => {
      if (!window._liveCats) return;
      window._liveCats.forEach(cat => {
        if (Math.random() < 0.6) spawnSwearBubble(cat);
      });
    }, 380);
  }

  function stopSwearBubbles() {
    clearInterval(yellSwearInterval);
    yellSwearInterval = null;
    document.querySelectorAll('.swear-bubble').forEach(b => b.remove());
  }

  /* ----------------------------------------------------------
     YELL STATE
  ---------------------------------------------------------- */
  function startYell() {
    if (yellActive) return;
    yellActive = true;
    playScreech();
    startSwearBubbles();
    if (!window._liveCats) return;

    const space  = document.getElementById('interactiveSpace');
    const spaceW = space ? space.offsetWidth  : 600;
    const spaceH = space ? space.offsetHeight : 400;
    const cats   = window._liveCats;
    const n      = cats.length;

    // Cat display size at 2.5× scale = 192 * 2.5 = 480px
    // Use the unscaled footprint (192px) for slot maths — CSS scale doesn't
    // affect layout, so we space by the visual scaled width + a gap.
    const CAT_SCALED = 192 * 3.125;  // visual width after CSS scale
    const GAP        = 32;          // breathing room between cats
    const totalW     = n * CAT_SCALED + (n - 1) * GAP;
    const startX     = (spaceW - totalW) / 2;   // left edge of first slot
    const centreY    = spaceH / 2 - 96;          // vertically centred (unscaled anchor)

    cats.forEach((cat, i) => {
      clearInterval(cat.walkInterval);
      cat.walkInterval = null;
      clearTimeout(cat._walkEndTimer);

      // Slot centre in visual space, then convert to unscaled anchor position.
      // The CSS transform-origin is 50% 50% of the 192px canvas, so the anchor
      // point stays at the top-left of the unscaled element.
      const slotCentreX = startX + i * (CAT_SCALED + GAP) + CAT_SCALED / 2;
      const posX = slotCentreX - 96;   // 96 = half of 192px unscaled canvas

      cat.el.style.transition = 'none';
      cat.el.style.left = posX + 'px';
      cat.el.style.top  = centreY + 'px';
      cat.x = posX;
      cat.y = centreY;
      cat.el.classList.add('yelling');
      if (cat.rig) cat.rig.setState('yell');
    });
  }

  function stopYell() {
    if (!yellActive) return;
    yellActive = false;
    stopScreech();
    stopSwearBubbles();
    if (!window._liveCats) return;
    window._liveCats.forEach(cat => {
      cat.el.classList.remove('yelling');
      // Restore transition after a tick so the snap back is instant
      requestAnimationFrame(() => {
        cat.el.style.transition = '';
      });
      if (cat.rig) cat.rig.setState('idle');
      if (window._restartCatWalking) {
        setTimeout(() => window._restartCatWalking(cat), 300);
      }
    });
  }

  /* ----------------------------------------------------------
     FACE DETECTION — EAR (Eye Aspect Ratio) via FaceMesh
     Left eye:  upper=159, lower=145, left=33,  right=133
     Right eye: upper=386, lower=374, left=263, right=362
  ---------------------------------------------------------- */
  const EYE_CLOSE_THRESH = 0.18;

  function eyeAspectRatio(lm, upperIdx, lowerIdx, leftIdx, rightIdx) {
    const upper = lm[upperIdx], lower = lm[lowerIdx];
    const lft   = lm[leftIdx],  rgt   = lm[rightIdx];
    if (!upper || !lower || !lft || !rgt) return 1;
    const eyeH = Math.hypot(upper.x - lower.x, upper.y - lower.y, upper.z - lower.z);
    const eyeW = Math.hypot(lft.x   - rgt.x,   lft.y  - rgt.y,   lft.z  - rgt.z);
    return eyeW > 0 ? eyeH / eyeW : 1;
  }

  function handleFaceResults(results) {
    const now   = Date.now();
    const faces = results.multiFaceLandmarks;

    if (!faces || faces.length === 0) {
      eyesClosedSince = null;
      if (!faceGoneSince) faceGoneSince = now;

      updateFaceDevStats({
        faceDetected: false, leftEAR: 0, rightEAR: 0,
        leftClosed: false, rightClosed: false,
        eyesClosedSince: null, faceGoneSince,
        yellActive,
      });
      drawFaceLandmarks(null);

      if (now - faceGoneSince >= YELL_TRIGGER_MS) startYell();
      return;
    }

    faceGoneSince = null;

    const lm       = faces[0];
    const leftEAR  = eyeAspectRatio(lm, 159, 145, 33,  133);
    const rightEAR = eyeAspectRatio(lm, 386, 374, 263, 362);
    const leftClosed  = leftEAR  < EYE_CLOSE_THRESH;
    const rightClosed = rightEAR < EYE_CLOSE_THRESH;
    const closed      = leftClosed && rightClosed;

    updateFaceDevStats({
      faceDetected: true, leftEAR, rightEAR,
      leftClosed, rightClosed,
      eyesClosedSince, faceGoneSince: null,
      yellActive,
    });
    drawFaceLandmarks(lm);

    if (closed) {
      if (!eyesClosedSince) eyesClosedSince = now;
      if (now - eyesClosedSince >= YELL_TRIGGER_MS) startYell();
    } else {
      eyesClosedSince = null;
      if (yellActive) stopYell();
    }
  }

  async function startFaceDetection() {
    if (faceDetecting) return;
    faceDetecting = true;

    if (!faceModel) {
      try {
        faceModel = new window.FaceMesh({
          locateFile: file =>
            `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
        });
        faceModel.setOptions({
          maxNumFaces:            1,
          refineLandmarks:        true,
          minDetectionConfidence: 0.5,
          minTrackingConfidence:  0.5,
        });
        faceModel.onResults(handleFaceResults);
        await faceModel.initialize().catch(() => {});
      } catch (err) {
        console.warn('Pawsona: FaceMesh init failed', err);
        faceDetecting = false;
        return;
      }
    }

    async function faceLoop() {
      if (!faceDetecting) return;
      try {
        if (video.readyState >= 2) await faceModel.send({ image: video });
      } catch (_) {}
      faceRafId = requestAnimationFrame(faceLoop);
    }
    faceRafId = requestAnimationFrame(faceLoop);
  }

  function stopFaceDetection() {
    faceDetecting = false;
    if (faceRafId) { cancelAnimationFrame(faceRafId); faceRafId = null; }
    eyesClosedSince = null;
    faceGoneSince   = null;
    stopYell();
  }

  /* ----------------------------------------------------------
     Wrap startWebcam / stopWebcam to include face detection
  ---------------------------------------------------------- */
  const _origStart = window.startWebcam;
  window.startWebcam = async function () {
    await _origStart();
    startFaceDetection();
  };

  const _origStop = window.stopWebcam;
  window.stopWebcam = function () {
    stopFaceDetection();
    _origStop();
  };

  /* ----------------------------------------------------------
     Keyboard: D to toggle dev overlay
  ---------------------------------------------------------- */
  document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    // D = toggle dev overlay (works whenever webcam is active)
    if ((e.key === 'd' || e.key === 'D') && !e.ctrlKey) {
      if (detecting || faceDetecting) toggleDev();
    }
  });

})();