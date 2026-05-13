/* ============================================================
   gallery.js
   - Saves cats to localStorage
   - Self-initialises on shelter.html (detects page by galleryGrid)
   - No external renderShelter() call needed in shelter.html
   Exposes:
     window.addCatToGallery(catData)
     window.clearAllCats()
============================================================ */

(function () {

  const STORAGE_KEY = 'pawsona_cats_v1';

  /* ----------------------------------------------------------
     Storage helpers
  ---------------------------------------------------------- */
  function loadCats() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveCats(cats) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cats));
    } catch (e) {
      console.warn('Pawsona: save failed', e);
    }
  }

  /* ----------------------------------------------------------
     Public API
  ---------------------------------------------------------- */
  window.addCatToGallery = function (catData) {
    const cats = loadCats();
    cats.push(catData);
    saveCats(cats);
  };

  window.clearAllCats = function () {
    localStorage.removeItem(STORAGE_KEY);
  };

  /* ----------------------------------------------------------
     Idle bob animation
  ---------------------------------------------------------- */
  function idleAnimate(canvas, imageDataURL) {
    const ctx = canvas.getContext('2d');
    const img = new Image();
    let frame = 0;
    img.onload = function () {
      (function loop() {
        requestAnimationFrame(loop);
        frame++;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        var bob = Math.sin(frame * 0.03) * 1.5;
        ctx.translate(canvas.width / 2, canvas.height / 2 + bob);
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
    var existing = document.getElementById('catZoomModal');
    if (existing) existing.remove();

    var overlay = document.createElement('div');
    overlay.id = 'catZoomModal';
    overlay.className = 'zoom-modal-overlay';

    var modal = document.createElement('div');
    modal.className = 'zoom-modal';

    var closeBtn = document.createElement('button');
    closeBtn.className = 'zoom-modal-close';
    closeBtn.textContent = '✕';
    closeBtn.setAttribute('aria-label', 'Close');

    var canvas = document.createElement('canvas');
    canvas.width  = 500;
    canvas.height = 500;
    canvas.className = 'zoom-modal-canvas';

    var nameEl = document.createElement('h2');
    nameEl.className = 'zoom-modal-name';
    nameEl.textContent = catData.name;

    var dateEl = document.createElement('p');
    dateEl.className = 'zoom-modal-date';
    dateEl.textContent = new Date(catData.date).toLocaleDateString('en-AU', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });

    modal.appendChild(closeBtn);
    modal.appendChild(canvas);
    modal.appendChild(nameEl);
    modal.appendChild(dateEl);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    idleAnimate(canvas, catData.imageData);

    // Animate in — must happen after append so transition fires
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        overlay.classList.add('open');
      });
    });

    function close() {
      overlay.classList.remove('open');
      overlay.addEventListener('transitionend', function () {
        overlay.remove();
      }, { once: true });
    }

    closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) close();
    });
    document.addEventListener('keydown', function handler(e) {
      if (e.key === 'Escape') {
        close();
        document.removeEventListener('keydown', handler);
      }
    });
  }

  /* ----------------------------------------------------------
     Build a single gallery card
  ---------------------------------------------------------- */
  function buildCard(catData) {
    var card = document.createElement('div');
    card.className = 'cat-card';
    card.style.cursor = 'pointer';

    var wrap = document.createElement('div');
    wrap.className = 'cat-card-canvas-wrap';

    var canvas = document.createElement('canvas');
    canvas.width  = 180;
    canvas.height = 180;
    wrap.appendChild(canvas);

    var info = document.createElement('div');
    info.className = 'cat-card-info';

    var nameEl = document.createElement('p');
    nameEl.className = 'cat-card-name';
    nameEl.textContent = catData.name;

    var dateEl = document.createElement('p');
    dateEl.className = 'cat-card-date';
    dateEl.textContent = new Date(catData.date).toLocaleDateString('en-AU', {
      day: 'numeric', month: 'short', year: 'numeric'
    });

    info.appendChild(nameEl);
    info.appendChild(dateEl);
    card.appendChild(wrap);
    card.appendChild(info);

    idleAnimate(canvas, catData.imageData);
    card.addEventListener('click', function () { openZoomModal(catData); });

    return card;
  }

  /* ----------------------------------------------------------
     Render shelter grid
     Called internally — self-triggered on DOMContentLoaded
     when galleryGrid is present on the page.
  ---------------------------------------------------------- */
  function renderShelter() {
    var grid       = document.getElementById('galleryGrid');
    var emptyState = document.getElementById('galleryEmpty');
    var countEl    = document.getElementById('shelterCount');

    if (!grid) return; // not on shelter page

    // Remove any previously rendered cards
    var existing = grid.querySelectorAll('.cat-card');
    existing.forEach(function (c) { c.remove(); });

    var cats = loadCats();
    var n    = cats.length;

    if (countEl) {
      countEl.textContent = n === 0
        ? 'No cats yet'
        : n === 1 ? '1 cat lives here'
        : n + ' cats live here';
    }

    if (n === 0) {
      if (emptyState) emptyState.hidden = false;
      return;
    }

    if (emptyState) emptyState.hidden = true;

    // Newest first
    cats.slice().reverse().forEach(function (cat) {
      grid.appendChild(buildCard(cat));
    });
  }

  /* ----------------------------------------------------------
     Self-initialise on shelter page
     Waits for DOMContentLoaded so the grid element exists
  ---------------------------------------------------------- */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      renderShelter();
      wireShelterClearBtn();
    });
  } else {
    // DOM already ready (script loaded late / defer)
    renderShelter();
    wireShelterClearBtn();
  }

  function wireShelterClearBtn() {
    var btn = document.getElementById('btnShelterClear');
    if (!btn) return;
    btn.addEventListener('click', function () {
      if (!confirm('Clear ALL cats from storage? This cannot be undone.')) return;
      window.clearAllCats();
      renderShelter();
    });
  }

  // Also expose for index.html's dev clear button
  window._renderShelter = renderShelter;

})();