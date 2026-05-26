/* ============================================================
   main.js — Pawsona
   Updated for 7-part slide drawing system.
   On submit: gets partDataURLs from drawing.js, passes to rig.
   Each cat entity stores parts separately from imageData.
============================================================ */

document.addEventListener('DOMContentLoaded', () => {

  /* ----------------------------------------------------------
     Elements
  ---------------------------------------------------------- */
  const drawingPanel     = document.getElementById('drawingPanel');
  const panelTab         = document.getElementById('panelTab');
  const panelTabIcon     = document.getElementById('panelTabIcon');
  const interactiveSpace = document.getElementById('interactiveSpace');
  const stageControls    = document.getElementById('stageControls');
  const catNameInput     = document.getElementById('catName');
  const submitBtn        = document.getElementById('btnSubmit');
  const btnPetAll        = document.getElementById('btnPetAll');
  const btnWebcam        = document.getElementById('btnWebcam');
  const webcamPill       = document.getElementById('webcamPill');
  const btnFullscreen    = document.getElementById('btnFullscreen');
  const btnDevClear      = document.getElementById('btnDevClear');

  /* ----------------------------------------------------------
     State
  ---------------------------------------------------------- */
  let panelOpen       = true;
  let panelFullscreen = false;
  let webcamOn        = false;
  const liveCats      = [];
  window._liveCats    = liveCats; // exposed for webcam.js hit detection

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
  setPanelOpen(true);

  /* ----------------------------------------------------------
     FULLSCREEN PANEL
  ---------------------------------------------------------- */
  btnFullscreen.addEventListener('click', () => {
    panelFullscreen = !panelFullscreen;
    drawingPanel.classList.toggle('fullscreen', panelFullscreen);
    interactiveSpace.classList.toggle('panel-closed', panelFullscreen);
    btnFullscreen.textContent = panelFullscreen ? '⤡' : '⤢';
    btnFullscreen.title       = panelFullscreen ? 'Exit fullscreen' : 'Expand canvas';
  });

  /* ----------------------------------------------------------
     SUBMIT — called from preview screen
     Gets part dataURLs from drawing.js, builds rig, spawns cat
  ---------------------------------------------------------- */
  submitBtn.addEventListener('click', () => {
    const name = catNameInput.value.trim();
    if (!name) {
      catNameInput.focus();
      catNameInput.placeholder = 'Give your cat a name first!';
      return;
    }

    // Get individual part dataURLs from drawing.js
    const parts = window.getPartDataURLs ? window.getPartDataURLs() : null;
    if (!parts) {
      alert('Draw your cat first!');
      return;
    }

    submitBtn.disabled    = true;
    submitBtn.textContent = 'Building...';

    const catData = {
      name,
      parts,                          // { head, body, lf_leg, ... }
      imageData: parts.body || null,  // flat fallback for gallery thumbnail
      date: new Date().toISOString(),
    };

    // Save to gallery
    if (window.addCatToGallery) window.addCatToGallery(catData);

    // Spawn in interactive space
    spawnCat(catData);

    // Reset
    catNameInput.value        = '';
    catNameInput.placeholder  = 'Name your cat...';
    submitBtn.disabled        = false;
    submitBtn.textContent     = 'Add to world →';
    if (window.clearAllParts) window.clearAllParts();
    setPanelOpen(false);
  });

  /* ----------------------------------------------------------
     SPAWN CAT
  ---------------------------------------------------------- */
  function spawnCat(catData) {
    stageControls.hidden = false;

    const spaceW  = interactiveSpace.offsetWidth  || 600;
    const spaceH  = interactiveSpace.offsetHeight || 400;
    const catSize = 192;

    const startX = randomBetween(20, Math.max(20, spaceW - catSize - 20));
    const startY = randomBetween(20, Math.max(20, spaceH - catSize - 60));

    const entity = document.createElement('div');
    entity.className  = 'cat-entity';
    entity.style.left = startX + 'px';
    entity.style.top  = startY + 'px';

    // Canvas sized to match rig output (240×240)
    const canvas   = document.createElement('canvas');
    canvas.width   = 240;
    canvas.height  = 240;

    const nameLabel = document.createElement('span');
    nameLabel.className   = 'cat-entity-name';
    nameLabel.textContent = catData.name;

    const reactionEl = document.createElement('span');
    reactionEl.className = 'cat-reaction';

    entity.appendChild(reactionEl);
    entity.appendChild(canvas);
    entity.appendChild(nameLabel);
    interactiveSpace.appendChild(entity);

    // Build rig — passes parts object to rig.js
    let rig = null;
    if (catData.parts && window.buildRig) {
      rig = window.buildRig(canvas, catData.parts, 'idle');
    } else if (window.renderCatOnCanvas) {
      window.renderCatOnCanvas(canvas, catData.imageData, 'idle');
    }

    const catEntry = {
      id:           Date.now() + Math.random(),
      name:         catData.name,
      parts:        catData.parts,
      imageData:    catData.imageData,
      el:           entity,
      canvas,
      rig,
      reactionEl,
      walkInterval: null,
      x:            startX,
      y:            startY,
      _walkEndTimer:    null,
      _reactionTimer:   null,
    };

    liveCats.push(catEntry);
    startWalking(catEntry);
  }

  /* ----------------------------------------------------------
     WALKING
  ---------------------------------------------------------- */
  // Exposed so webcam.js can restart a frozen cat's walk
  window._restartCatWalking = function (cat) {
    startWalking(cat);
  };

  function startWalking(cat) {
    function pickDestination() {
      const spaceW  = interactiveSpace.offsetWidth  || 600;
      const spaceH  = interactiveSpace.offsetHeight || 400;
      const catSize = 192;

      const newX = randomBetween(10, Math.max(10, spaceW - catSize - 10));
      const newY = randomBetween(10, Math.max(10, spaceH - catSize - 50));

      cat.el.classList.toggle('facing-left', newX < cat.x);
      cat.x = newX;
      cat.y = newY;
      cat.el.style.left = newX + 'px';
      cat.el.style.top  = newY + 'px';

      setRigState(cat, 'walk');
      clearTimeout(cat._walkEndTimer);
      cat._walkEndTimer = setTimeout(() => setRigState(cat, 'idle'), 12200); // matches 12s CSS transition
    }

    setTimeout(() => {
      pickDestination();
      cat.walkInterval = setInterval(pickDestination, randomBetween(14000, 22000)); // slow lazy roaming
    }, randomBetween(600, 3000));
  }

  /* ----------------------------------------------------------
     Set rig state on a cat
  ---------------------------------------------------------- */
  function setRigState(cat, state) {
    if (cat.rig) {
      cat.rig.setState(state);
    } else if (window.triggerCatState) {
      window.triggerCatState(cat.canvas, cat.parts || cat.imageData, state);
    }
  }

  /* ----------------------------------------------------------
     TRIGGER ALL — pet or hiss every cat on screen
  ---------------------------------------------------------- */
  function triggerAll(state) {
    const reactions = { pet: 'purrrr ♡', hiss: 'HSSSS!!' };

    liveCats.forEach(cat => {
      setRigState(cat, state);

      clearTimeout(cat._reactionTimer);
      cat._reactionTimer = setTimeout(
        () => setRigState(cat, 'idle'),
        state === 'hiss' ? 3200 : 2500
      );

      const text = reactions[state];
      if (text) {
        cat.reactionEl.textContent = text;
        cat.reactionEl.classList.remove('show');
        void cat.reactionEl.offsetWidth;
        cat.reactionEl.classList.add('show');
        cat.reactionEl.addEventListener('animationend',
          () => cat.reactionEl.classList.remove('show'), { once: true });
      }
    });
  }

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
     DEV CLEAR
  ---------------------------------------------------------- */
  btnDevClear.addEventListener('click', () => {
    if (!confirm('Clear ALL cats? Cannot be undone.')) return;
    localStorage.removeItem('pawsona_cats_v1');
    liveCats.forEach(cat => {
      clearInterval(cat.walkInterval);
      clearTimeout(cat._walkEndTimer);
      clearTimeout(cat._reactionTimer);
      if (cat.rig) cat.rig.stop();
      cat.el.remove();
    });
    liveCats.length = 0;
    stageControls.hidden = true;
    webcamPill.hidden    = true;
    if (webcamOn && window.stopWebcam) window.stopWebcam();
    webcamOn = false;
  });

  /* ----------------------------------------------------------
     RESTORE CATS ON PAGE LOAD
     Reads saved cats from localStorage and spawns them back
     into the interactive space so they survive refresh.
  ---------------------------------------------------------- */
  function restoreSavedCats() {
    if (!window.loadCatsFromStorage) return;
    const saved = window.loadCatsFromStorage();
    if (saved.length === 0) return;

    // Stagger spawns slightly so they don't all pile on top of each other
    saved.forEach((catData, i) => {
      setTimeout(() => spawnCat(catData), i * 120);
    });
  }

  restoreSavedCats();

  /* ----------------------------------------------------------
     Keyboard shortcuts
  ---------------------------------------------------------- */
  document.addEventListener('keydown', e => {
    if ((e.key === 'p' || e.key === 'P') && liveCats.length > 0) triggerAll('pet');
    if ((e.key === 'h' || e.key === 'H') && liveCats.length > 0) triggerAll('hiss');
  });

  function randomBetween(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

});