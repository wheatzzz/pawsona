/* ============================================================
   main.js — Pawsona
   - Panel toggles open/closed via tab button
   - Each submission adds a new cat entity to the space
   - Pet All / Hiss affects every cat simultaneously
   - Cats walk around the space (basic walk loop, full rig Week 3)
   - Dev clear button wipes localStorage
============================================================ */

document.addEventListener('DOMContentLoaded', () => {

  /* ----------------------------------------------------------
     Elements
  ---------------------------------------------------------- */
  const drawingPanel    = document.getElementById('drawingPanel');
  const panelTab        = document.getElementById('panelTab');
  const panelTabIcon    = document.getElementById('panelTabIcon');
  const interactiveSpace = document.getElementById('interactiveSpace');
  const spaceEmpty      = document.getElementById('spaceEmpty'); // may be null (element removed)
  const stageControls   = document.getElementById('stageControls');
  const catNameInput    = document.getElementById('catName');
  const submitBtn       = document.getElementById('btnSubmit');
  const btnPetAll       = document.getElementById('btnPetAll');
  const btnWebcam       = document.getElementById('btnWebcam');
  const webcamPill      = document.getElementById('webcamPill');
  const btnFullscreen   = document.getElementById('btnFullscreen');
  const btnDevClear     = document.getElementById('btnDevClear');

  /* ----------------------------------------------------------
     State
  ---------------------------------------------------------- */
  let panelOpen  = true;
  let webcamOn   = false;

  // All live cat entities on screen
  // Each entry: { id, name, imageData, el, canvas, walkInterval }
  const liveCats = [];

  /* ----------------------------------------------------------
     PANEL TOGGLE
  ---------------------------------------------------------- */
  function setPanelOpen(open) {
    panelOpen = open;
    drawingPanel.classList.toggle('closed', !open);
    panelTab.classList.toggle('panel-closed', !open);
    interactiveSpace.classList.toggle('panel-closed', !open);
    panelTabIcon.textContent = open ? '✕' : '✏️';
  }

  panelTab.addEventListener('click', () => setPanelOpen(!panelOpen));

  // Panel starts open
  setPanelOpen(true);

  /* ----------------------------------------------------------
     FULLSCREEN PANEL TOGGLE
  ---------------------------------------------------------- */
  let panelFullscreen = false;

  btnFullscreen.addEventListener('click', () => {
    panelFullscreen = !panelFullscreen;
    drawingPanel.classList.toggle('fullscreen', panelFullscreen);
    interactiveSpace.classList.toggle('panel-closed', panelFullscreen); // hide space behind
    btnFullscreen.textContent    = panelFullscreen ? '⤡' : '⤢';
    btnFullscreen.title          = panelFullscreen ? 'Exit fullscreen' : 'Expand drawing canvas';
  });

  /* ----------------------------------------------------------
     SUBMIT — add a new cat to the space
  ---------------------------------------------------------- */
  submitBtn.addEventListener('click', () => {
    const name = catNameInput.value.trim();
    if (!name) {
      catNameInput.focus();
      catNameInput.placeholder = 'Give your cat a name first!';
      return;
    }

    const imageData = window.getDrawingDataURL ? window.getDrawingDataURL() : null;
    if (!imageData) {
      const wrap = document.querySelector('.canvas-wrap');
      wrap.style.borderColor = 'var(--orange)';
      setTimeout(() => { wrap.style.borderColor = ''; }, 900);
      return;
    }

    const catData = { name, imageData, date: new Date().toISOString() };

    // Persist to gallery
    if (window.addCatToGallery) window.addCatToGallery(catData);

    // Spawn in the space
    spawnCat(catData);

    // Reset form
    catNameInput.value = '';
    catNameInput.placeholder = 'Name your cat...';
    if (window.clearDrawing) window.clearDrawing();

    // Close panel so user can see their cat appear
    setPanelOpen(false);
  });

  /* ----------------------------------------------------------
     SPAWN CAT — create a .cat-entity in the interactive space
  ---------------------------------------------------------- */
  function spawnCat(catData) {
    if (spaceEmpty) spaceEmpty.hidden = true;
    stageControls.hidden = false;

    const spaceW = interactiveSpace.offsetWidth;
    const spaceH = interactiveSpace.offsetHeight;
    const catSize = 160;

    // Random starting position, kept within bounds
    const startX = randomBetween(20, Math.max(20, spaceW - catSize - 20));
    const startY = randomBetween(20, Math.max(20, spaceH - catSize - 60));

    // Build entity element
    const entity = document.createElement('div');
    entity.className = 'cat-entity';
    entity.style.left = startX + 'px';
    entity.style.top  = startY + 'px';

    const canvas = document.createElement('canvas');
    canvas.width  = 200;
    canvas.height = 200;

    const nameLabel = document.createElement('span');
    nameLabel.className = 'cat-entity-name';
    nameLabel.textContent = catData.name;

    const reactionEl = document.createElement('span');
    reactionEl.className = 'cat-reaction';

    entity.appendChild(reactionEl);
    entity.appendChild(canvas);
    entity.appendChild(nameLabel);
    interactiveSpace.appendChild(entity);

    // Render idle animation via rig.js
    if (window.renderCatOnCanvas) {
      window.renderCatOnCanvas(canvas, catData.imageData, 'idle');
    } else {
      fallbackDraw(canvas, catData.imageData);
    }

    // Store reference
    const catEntry = {
      id: Date.now() + Math.random(),
      name: catData.name,
      imageData: catData.imageData,
      el: entity,
      canvas,
      reactionEl,
      walkInterval: null,
      x: startX,
      y: startY,
    };

    liveCats.push(catEntry);

    // Start walking
    startWalking(catEntry);
  }

  /* ----------------------------------------------------------
     WALKING — cats roam the interactive space
     Each cat picks a new random destination every few seconds
     and smoothly transitions there via CSS transition.
     Week 3: replace the idle animation with a walk cycle here.
  ---------------------------------------------------------- */
  function startWalking(cat) {
    function pickNewDestination() {
      const spaceW  = interactiveSpace.offsetWidth;
      const spaceH  = interactiveSpace.offsetHeight;
      const catSize = 160;

      const newX = randomBetween(10, Math.max(10, spaceW - catSize - 10));
      const newY = randomBetween(10, Math.max(10, spaceH - catSize - 50));

      // Flip direction based on horizontal movement
      const goingLeft = newX < cat.x;
      cat.el.classList.toggle('facing-left', goingLeft);

      cat.x = newX;
      cat.y = newY;

      cat.el.style.left = newX + 'px';
      cat.el.style.top  = newY + 'px';
    }

    // Pick first destination after a short random delay so
    // cats don't all move at the same time
    const initialDelay = randomBetween(500, 3000);
    setTimeout(() => {
      pickNewDestination();
      // Then walk every 4–8 seconds
      cat.walkInterval = setInterval(() => {
        pickNewDestination();
      }, randomBetween(4000, 8000));
    }, initialDelay);
  }

  /* ----------------------------------------------------------
     TRIGGER REACTION on all cats
  ---------------------------------------------------------- */
  function triggerAll(state) {
    const reactions = {
      pet:  'purrrr ♡',
      hiss: 'HSSSS!!',
    };

    liveCats.forEach(cat => {
      // Animate via rig.js
      if (window.triggerCatState) {
        window.triggerCatState(cat.canvas, cat.imageData, state);
      }

      // Show reaction bubble
      const text = reactions[state] || '';
      if (text) {
        cat.reactionEl.textContent = text;
        cat.reactionEl.classList.remove('show');
        void cat.reactionEl.offsetWidth; // force reflow
        cat.reactionEl.classList.add('show');
        cat.reactionEl.addEventListener('animationend', () => {
          cat.reactionEl.classList.remove('show');
        }, { once: true });
      }
    });
  }

  // Expose so webcam.js can call it
  window.triggerReaction = triggerAll;

  /* ----------------------------------------------------------
     PET ALL button
  ---------------------------------------------------------- */
  btnPetAll.addEventListener('click', () => {
    if (liveCats.length === 0) return;
    triggerAll('pet');
  });

  /* ----------------------------------------------------------
     WEBCAM toggle
  ---------------------------------------------------------- */
  btnWebcam.addEventListener('click', async () => {
    if (webcamOn) {
      if (window.stopWebcam) window.stopWebcam();
      webcamOn = false;
      webcamPill.hidden = true;
      btnWebcam.classList.remove('active');
      btnWebcam.textContent = '👁 Webcam';
    } else {
      if (window.startWebcam) await window.startWebcam();
      webcamOn = true;
      webcamPill.hidden = false;
      btnWebcam.classList.add('active');
      btnWebcam.textContent = '👁 Stop webcam';
    }
  });

  /* ----------------------------------------------------------
     DEV CLEAR — wipes all cats from localStorage and the space
  ---------------------------------------------------------- */
  btnDevClear.addEventListener('click', () => {
    if (!confirm('Clear ALL cats from storage? This cannot be undone.')) return;

    localStorage.removeItem('pawsona_cats_v1');

    liveCats.forEach(cat => {
      clearInterval(cat.walkInterval);
      cat.el.remove();
    });
    liveCats.length = 0;

    if (spaceEmpty) spaceEmpty.hidden = false;
    stageControls.hidden = true;
    webcamPill.hidden = true;

    console.log('Pawsona: all cats cleared.');
  });

  /* ----------------------------------------------------------
     Keyboard shortcut — P to pet all
  ---------------------------------------------------------- */
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'p' || e.key === 'P') && liveCats.length > 0) {
      triggerAll('pet');
    }
  });

  /* ----------------------------------------------------------
     Helpers
  ---------------------------------------------------------- */
  function randomBetween(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function fallbackDraw(canvas, imageDataURL) {
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.src = imageDataURL;
  }

});