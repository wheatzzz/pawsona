/* ============================================================
   drawing.js — Freehand drawing canvas with undo, eraser,
   brush size, colour picker, and template toggle.
   Exposes: window.getDrawingDataURL(), window.clearDrawing()
============================================================ */

(function () {

  const canvas  = document.getElementById('drawingCanvas');
  const ctx     = canvas.getContext('2d');
  const template = document.getElementById('templateOverlay');
  const toggleTemplateBtn = document.getElementById('btnToggleTemplate');
  const brushSizeInput    = document.getElementById('brushSize');
  const brushColourInput  = document.getElementById('brushColour');
  const eraserBtn         = document.getElementById('btnEraser');
  const undoBtn           = document.getElementById('btnUndo');
  const clearBtn          = document.getElementById('btnClear');

  /* --- State --- */
  let painting   = false;
  let isEraser   = false;
  let history    = [];          // array of ImageData snapshots for undo
  const MAX_HIST = 20;

  /* --- Initial canvas fill (transparent) --- */
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  /* --- Save snapshot to history --- */
  function saveSnapshot() {
    if (history.length >= MAX_HIST) history.shift();
    history.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
  }

  /* --- Get canvas coords from mouse or touch event --- */
  function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width  / rect.width;
    const scaleY = canvas.height / rect.height;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top)  * scaleY,
    };
  }

  /* --- Start stroke --- */
  function startDraw(e) {
    e.preventDefault();
    saveSnapshot();
    painting = true;
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    // Place a dot for single clicks
    ctx.arc(x, y, brushSize() / 2, 0, Math.PI * 2);
    ctx.fillStyle = isEraser ? 'rgba(0,0,0,0)' : brushColourInput.value;
    if (isEraser) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  /* --- Continue stroke --- */
  function draw(e) {
    if (!painting) return;
    e.preventDefault();
    const { x, y } = getPos(e);
    ctx.lineWidth   = brushSize();
    ctx.lineCap     = 'round';
    ctx.lineJoin    = 'round';

    if (isEraser) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.restore();
    } else {
      ctx.strokeStyle = brushColourInput.value;
      ctx.globalCompositeOperation = 'source-over';
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y);
    }
  }

  /* --- End stroke --- */
  function endDraw(e) {
    if (!painting) return;
    painting = false;
    ctx.beginPath();
  }

  /* --- Brush size helper --- */
  function brushSize() {
    return parseInt(brushSizeInput.value, 10);
  }

  /* --- Event listeners (mouse) --- */
  canvas.addEventListener('mousedown',  startDraw);
  canvas.addEventListener('mousemove',  draw);
  canvas.addEventListener('mouseup',    endDraw);
  canvas.addEventListener('mouseleave', endDraw);

  /* --- Event listeners (touch) --- */
  canvas.addEventListener('touchstart', startDraw, { passive: false });
  canvas.addEventListener('touchmove',  draw,      { passive: false });
  canvas.addEventListener('touchend',   endDraw);

  /* --- Eraser toggle --- */
  eraserBtn.addEventListener('click', () => {
    isEraser = !isEraser;
    eraserBtn.classList.toggle('active', isEraser);
    eraserBtn.textContent = isEraser ? 'Drawing' : 'Eraser';
  });

  /* --- Undo --- */
  undoBtn.addEventListener('click', () => {
    if (history.length === 0) return;
    ctx.putImageData(history.pop(), 0, 0);
  });

  /* --- Clear --- */
  clearBtn.addEventListener('click', () => {
    saveSnapshot();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  });

  /* --- Template toggle --- */
  let templateVisible = true;
  toggleTemplateBtn.addEventListener('click', () => {
    templateVisible = !templateVisible;
    template.classList.toggle('hidden', !templateVisible);
    toggleTemplateBtn.textContent = templateVisible ? 'Hide guide' : 'Show guide';
  });

  /* ----------------------------------------------------------
     Public API
  ---------------------------------------------------------- */

  /**
   * Returns the drawing as a base64 PNG data URL.
   * Used by main.js on submit.
   */
  window.getDrawingDataURL = function () {
    // Check if anything has been drawn (not just a blank canvas)
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const hasContent = pixels.some((v, i) => i % 4 === 3 && v > 0); // check alpha channel
    if (!hasContent) return null;
    return canvas.toDataURL('image/png');
  };

  /**
   * Clears the canvas (called after successful submit).
   */
  window.clearDrawing = function () {
    history = [];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Reset eraser state
    isEraser = false;
    eraserBtn.classList.remove('active');
    eraserBtn.textContent = 'Eraser';
  };

})();