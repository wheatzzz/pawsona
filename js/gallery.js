/* ============================================================
   gallery.js — Persistent storage + shelter rendering
   Handles both new parts-based cats and legacy flat-image cats.
============================================================ */

(function () {

  const STORAGE_KEY = 'pawsona_cats_v1';

  window.loadCatsFromStorage = function () {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  };

  function loadCats() {
    return window.loadCatsFromStorage();
  }

  function saveCats(cats) {
    try {
      const serialised = JSON.stringify(cats);
      // Warn if approaching localStorage limit (~5MB)
      if (serialised.length > 4_000_000) {
        console.warn(`Pawsona: storage is large (${(serialised.length/1024/1024).toFixed(1)}MB) — older cats may not save`);
      }
      localStorage.setItem(STORAGE_KEY, serialised);
    } catch (e) {
      console.error('Pawsona: localStorage full — cat not saved', e);
      alert('Storage is full! Visit the Cat Shelter and clear some cats to make room.');
    }
  }

  window.addCatToGallery = function (catData) {
    const cats = loadCats();
    cats.push(catData);
    saveCats(cats);
  };

  window.clearAllCats = function () {
    localStorage.removeItem(STORAGE_KEY);
  };

  /* ----------------------------------------------------------
     Animate a canvas — defers until rig.js is confirmed ready
  ---------------------------------------------------------- */
  function animateCanvas(canvas, catData) {
    function tryRender() {
      if (catData.parts && typeof catData.parts === 'object' && catData.parts.body) {
        if (window.renderCatOnCanvas) {
          window.renderCatOnCanvas(canvas, catData.parts, 'idle');
          return true;
        }
      }
      if (catData.imageData) {
        simpleBob(canvas, catData.imageData);
        return true;
      }
      return false;
    }

    // Try immediately — works if rig.js already loaded
    if (tryRender()) return;

    // rig.js not ready yet — retry after scripts finish loading
    window.addEventListener('load', () => tryRender(), { once: true });
  }

  function simpleBob(canvas, imageDataURL) {
    const ctx = canvas.getContext('2d');
    const img = new Image();
    let f = 0;
    img.onload = () => {
      (function loop() {
        requestAnimationFrame(loop);
        f++;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2 + Math.sin(f * 0.03) * 1.5);
        ctx.drawImage(img, -canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height);
        ctx.restore();
      })();
    };
    img.src = imageDataURL;
  }

  /* ----------------------------------------------------------
     Zoom modal
  ---------------------------------------------------------- */
  function openZoomModal(catData) {
    const existing = document.getElementById('catZoomModal');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'catZoomModal';
    overlay.className = 'zoom-modal-overlay';

    const modal = document.createElement('div');
    modal.className = 'zoom-modal';

    const closeBtn = document.createElement('button');
    closeBtn.className = 'zoom-modal-close';
    closeBtn.textContent = '✕';

    const canvas = document.createElement('canvas');
    canvas.width  = 240;
    canvas.height = 240;
    canvas.className = 'zoom-modal-canvas';

    const nameEl = document.createElement('h2');
    nameEl.className   = 'zoom-modal-name';
    nameEl.textContent = catData.name;

    const dateEl = document.createElement('p');
    dateEl.className   = 'zoom-modal-date';
    dateEl.textContent = new Date(catData.date).toLocaleDateString('en-AU', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });

    modal.appendChild(closeBtn);
    modal.appendChild(canvas);
    modal.appendChild(nameEl);
    modal.appendChild(dateEl);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    animateCanvas(canvas, catData);

    requestAnimationFrame(() => requestAnimationFrame(() => overlay.classList.add('open')));

    function close() {
      overlay.classList.remove('open');
      overlay.addEventListener('transitionend', () => overlay.remove(), { once: true });
    }
    closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
    document.addEventListener('keydown', function h(e) {
      if (e.key === 'Escape') { close(); document.removeEventListener('keydown', h); }
    });
  }

  /* ----------------------------------------------------------
     Build gallery card
  ---------------------------------------------------------- */
  function buildCard(catData) {
    const card = document.createElement('div');
    card.className = 'cat-card';

    const wrap = document.createElement('div');
    wrap.className = 'cat-card-canvas-wrap';

    const canvas = document.createElement('canvas');
    canvas.width  = 180;
    canvas.height = 180;
    wrap.appendChild(canvas);

    const info = document.createElement('div');
    info.className = 'cat-card-info';

    const nameEl = document.createElement('p');
    nameEl.className   = 'cat-card-name';
    nameEl.textContent = catData.name;

    const dateEl = document.createElement('p');
    dateEl.className   = 'cat-card-date';
    dateEl.textContent = new Date(catData.date).toLocaleDateString('en-AU', {
      day: 'numeric', month: 'short', year: 'numeric'
    });

    info.appendChild(nameEl);
    info.appendChild(dateEl);
    card.appendChild(wrap);
    card.appendChild(info);

    animateCanvas(canvas, catData);
    card.addEventListener('click', () => openZoomModal(catData));

    return card;
  }

  /* ----------------------------------------------------------
     Render shelter grid
  ---------------------------------------------------------- */
  function renderShelter() {
    const grid       = document.getElementById('galleryGrid');
    const emptyState = document.getElementById('galleryEmpty');
    const countEl    = document.getElementById('shelterCount');

    if (!grid) return;

    grid.querySelectorAll('.cat-card').forEach(c => c.remove());

    const cats = loadCats();
    const n    = cats.length;

    if (countEl) {
      countEl.textContent = n === 0 ? 'No cats yet'
        : n === 1 ? '1 cat lives here'
        : `${n} cats live here`;
    }

    if (n === 0) {
      if (emptyState) emptyState.hidden = false;
      return;
    }

    if (emptyState) emptyState.hidden = true;
    cats.slice().reverse().forEach(cat => grid.appendChild(buildCard(cat)));
  }

  function wireShelterClearBtn() {
    const btn = document.getElementById('btnShelterClear');
    if (!btn) return;
    btn.addEventListener('click', () => {
      if (!confirm('Clear ALL cats? Cannot be undone.')) return;
      window.clearAllCats();
      renderShelter();
    });
  }

  /* ----------------------------------------------------------
     Self-init on shelter page — waits for window load so all
     deferred scripts (rig.js) are ready before rendering
  ---------------------------------------------------------- */
  function init() {
    renderShelter();
    wireShelterClearBtn();
  }

  if (document.readyState === 'complete') {
    init();
  } else {
    window.addEventListener('load', init, { once: true });
  }

})();