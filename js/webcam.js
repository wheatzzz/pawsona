/* ============================================================
   webcam.js — Webcam, hand tracking & eye detection
   Week 1–2: Stubs only (nothing breaks without webcam)
   Week 3: Full TensorFlow Handpose + MediaPipe FaceMesh wiring
   Exposes: window.startWebcam(catData), window.stopWebcam()
============================================================ */

(function () {

  const video       = document.getElementById('webcamFeed');
  const statusEl    = document.getElementById('webcamStatus');

  let stream        = null;
  let handModel     = null;
  let activeCat     = null;
  let detecting     = false;
  let eyeClosedSince = null;
  const HISS_THRESHOLD_MS = 3000; // 3 seconds eyes closed = hiss

  /* ----------------------------------------------------------
     startWebcam — called when user clicks "Interact"
  ---------------------------------------------------------- */
  window.startWebcam = async function (catData) {
    activeCat = catData;
    setStatus('Starting webcam...', false);

    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      video.srcObject = stream;
      await video.play();
      setStatus('Webcam active — show your hand to pet 🖐', true);

      // Load models (Week 3 — these will be uncommented then)
      // await loadHandModel();
      // await loadFaceModel();
      // startDetectionLoop();

      // For Week 1–2: just confirm webcam works
      console.log('Pawsona: webcam running. Hand/face detection active in Week 3.');

    } catch (err) {
      console.warn('Pawsona: webcam error', err);
      setStatus('Webcam unavailable — use the Pet button instead', false);
    }
  };

  /* ----------------------------------------------------------
     stopWebcam
  ---------------------------------------------------------- */
  window.stopWebcam = function () {
    detecting = false;
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
      stream = null;
    }
    video.srcObject = null;
    activeCat = null;
    eyeClosedSince = null;
    setStatus('Webcam off', false);
  };

  /* ----------------------------------------------------------
     Status helper
  ---------------------------------------------------------- */
  function setStatus(msg, active) {
    statusEl.textContent = msg;
    statusEl.classList.toggle('active', active);
  }

  /* ----------------------------------------------------------
     WEEK 3 — Hand detection (TensorFlow Handpose)
     Uncomment and wire up in Week 3 sprint
  ---------------------------------------------------------- */
  /*
  async function loadHandModel() {
    setStatus('Loading hand model...', false);
    handModel = await handpose.load();
    setStatus('Hand model ready', true);
  }

  async function detectHands() {
    if (!handModel || !detecting) return;
    const predictions = await handModel.estimateHands(video);
    if (predictions.length > 0) {
      const landmarks = predictions[0].landmarks;
      const stroke = detectStrokeGesture(landmarks);
      if (stroke === 'slow') {
        if (window.triggerCatState && activeCat) {
          const canvas = document.getElementById('modalCanvas');
          window.triggerCatState(canvas, activeCat.imageData, 'pet');
        }
      }
    }
  }

  function detectStrokeGesture(landmarks) {
    // landmarks[9] = middle of palm
    // Check for horizontal movement between frames
    // Returns 'slow', 'fast', or null
    // Full implementation in Week 3
    return null;
  }
  */

  /* ----------------------------------------------------------
     WEEK 3 — Eye detection (MediaPipe FaceMesh)
     Uncomment and wire up in Week 3 sprint
  ---------------------------------------------------------- */
  /*
  async function loadFaceModel() {
    // MediaPipe FaceMesh setup
    // Full implementation in Week 3
  }

  function checkEyesClosed(faceLandmarks) {
    // Eye aspect ratio using landmarks 159,145 (left eye) 386,374 (right eye)
    // If EAR < 0.2 for both eyes → eyes closed
    // If closed for > HISS_THRESHOLD_MS → trigger hiss
    const now = Date.now();
    const eyesClosed = true; // replace with real EAR check

    if (eyesClosed) {
      if (!eyeClosedSince) eyeClosedSince = now;
      if (now - eyeClosedSince >= HISS_THRESHOLD_MS) {
        triggerHiss();
        eyeClosedSince = null; // reset so it doesn't fire continuously
      }
    } else {
      eyeClosedSince = null;
    }
  }

  function triggerHiss() {
    if (!activeCat) return;
    const canvas = document.getElementById('modalCanvas');
    if (window.triggerCatState) {
      window.triggerCatState(canvas, activeCat.imageData, 'hiss');
    }
    // Play hiss sound
    if (window.playSound) window.playSound('hiss');
  }
  */

  /* ----------------------------------------------------------
     WEEK 3 — Detection loop
  ---------------------------------------------------------- */
  /*
  function startDetectionLoop() {
    detecting = true;
    async function loop() {
      if (!detecting) return;
      await detectHands();
      // await detectFace();
      requestAnimationFrame(loop);
    }
    loop();
  }
  */

})();