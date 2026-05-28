/* ============================================================
   rig.js — Pawsona puppet rig v4

   TWO SKELETON LAYOUTS:
   
   SITTING (idle, pet, hiss) — front-facing:
     Head:    centred above body, pivot at bottom-centre of head
     Body:    centre of canvas, anchor at centre
     lb_leg:  bottom-left of body, BEHIND body (drawn first)
     rb_leg:  bottom-right of body, BEHIND body (drawn first)
     lf_leg:  bottom-centre-left, IN FRONT of body
     rf_leg:  bottom-centre-right, IN FRONT of body
     tail:    top-right of body, diagonal upward-right, pivot bottom-left

   WALKING (walk state) — side-facing:
     Body:    horizontal, centre of canvas
     Head:    left edge of body, slightly above centre, pivot bottom-centre of head
              so neck sits naturally on body's left-top
     lb_leg:  bottom of body, back-left, BEHIND body
     rb_leg:  bottom of body, back-right, BEHIND body
     lf_leg:  bottom of body, front-left, IN FRONT of body
     rf_leg:  bottom of body, front-right, IN FRONT of body
     tail:    right edge of body, diagonal upward-right, pivot bottom-left

   DRAW ORDERS:
     Sitting: lb_leg → rb_leg → tail → body → lf_leg → rf_leg → head
     Walking: lb_leg → rb_leg → tail → body → lf_leg → rf_leg → head

   OUTPUT CANVAS: 240×240
============================================================ */

(function () {

  /* ----------------------------------------------------------
     SITTING SKELETON
     Front-facing. Body centred. Head on top.
     Back legs behind body (wider, outside).
     Front legs in front (closer together, inside).
     Tail top-right, angled upward.
  ---------------------------------------------------------- */
  const SIT = {
    body: {
      anchorX: 120, anchorY: 138,
      w: 100, h: 90,
      pivotX: 0.5, pivotY: 0.5,
      restAngle: 0,
    },
    head: {
      // Bottom-centre of head overlaps INTO body top by ~15px — tight neck join
      anchorX: 120, anchorY: 108,
      w: 90,  h: 80,
      pivotX: 0.5, pivotY: 1.0,
      restAngle: 0,
    },
    // Back legs — wider apart, behind body, heavily overlapping body bottom
    lb_leg: {
      anchorX: 88,  anchorY: 162,
      w: 30, h: 65,
      pivotX: 0.5, pivotY: 0.0,
      restAngle: -4,
    },
    rb_leg: {
      anchorX: 152, anchorY: 162,
      w: 30, h: 65,
      pivotX: 0.5, pivotY: 0.0,
      restAngle: 4,
    },
    // Front legs — closer together, in front of body, heavily overlapping
    lf_leg: {
      anchorX: 108, anchorY: 162,
      w: 28, h: 62,
      pivotX: 0.5, pivotY: 0.0,
      restAngle: -2,
    },
    rf_leg: {
      anchorX: 132, anchorY: 162,
      w: 28, h: 62,
      pivotX: 0.5, pivotY: 0.0,
      restAngle: 2,
    },
    tail: {
      // Upper-right of body, angled up-right, pivots from base
      anchorX: 165, anchorY: 120,
      w: 22, h: 75,
      pivotX: 0.5, pivotY: 1.0,
      restAngle: 35,
    },
  };

  /* ----------------------------------------------------------
     WALKING SKELETON
     Side-facing. Body horizontal. Head at left, slightly above.
     Back legs behind body. Front legs in front.
     Tail at right end, angled upward.
  ---------------------------------------------------------- */
  const WALK = {
    body: {
      anchorX: 130, anchorY: 140,
      w: 110, h: 72,
      pivotX: 0.5, pivotY: 0.5,
      restAngle: 0,
    },
    head: {
      // Head overlaps body top-left — neck naturally hidden under body edge
      anchorX: 80,  anchorY: 125,
      w: 82, h: 72,
      pivotX: 0.5, pivotY: 0.85,
      restAngle: 5,
    },
    // Back legs — right side of body, behind
    lb_leg: {
      anchorX: 160, anchorY: 170,
      w: 26, h: 54,
      pivotX: 0.5, pivotY: 0.0,
      restAngle: 2,
    },
    rb_leg: {
      anchorX: 178, anchorY: 170,
      w: 26, h: 54,
      pivotX: 0.5, pivotY: 0.0,
      restAngle: 6,
    },
    // Front legs — left side of body, in front
    lf_leg: {
      anchorX: 90,  anchorY: 170,
      w: 26, h: 54,
      pivotX: 0.5, pivotY: 0.0,
      restAngle: -6,
    },
    rf_leg: {
      anchorX: 110, anchorY: 170,
      w: 26, h: 54,
      pivotX: 0.5, pivotY: 0.0,
      restAngle: -2,
    },
    tail: {
      // Right end of body, angled upward
      anchorX: 183, anchorY: 135,
      w: 20, h: 68,
      pivotX: 0.5, pivotY: 1.0,
      restAngle: 30,
    },
  };

  /* ----------------------------------------------------------
     DRAW ORDERS
  ---------------------------------------------------------- */
  const SIT_ORDER  = ['lb_leg','rb_leg','tail','body','lf_leg','rf_leg','head'];
  const WALK_ORDER = ['lb_leg','rb_leg','tail','body','lf_leg','rf_leg','head'];

  /* ----------------------------------------------------------
     ANIMATIONS
     Returns DELTA degrees added to restAngle. t = seconds.
     
     Sitting animations use SIT skeleton.
     Walk animation uses WALK skeleton.
  ---------------------------------------------------------- */
  const ANIMS = {

    idle: {
      // Gentle breathing, slow tail sway, subtle leg shifts
      body:   t =>  Math.sin(t * 0.8)  *  1.5,
      head:   t =>  Math.sin(t * 0.6)  *  2,
      tail:   t =>  Math.sin(t * 1.0)  * 10,
      lf_leg: t =>  Math.sin(t * 0.8)  *  2,
      rf_leg: t =>  Math.sin(t * 0.8 + Math.PI) * 2,
      lb_leg: t =>  Math.sin(t * 0.7)  *  1.5,
      rb_leg: t =>  Math.sin(t * 0.7 + Math.PI) * 1.5,
    },

    // Hand is hovering over cat — sits still, tail wags 180 degrees
    hover: {
      body:   t =>  Math.sin(t * 1.2)  *  2,
      head:   t =>  Math.sin(t * 1.0)  *  4,
      tail:   t =>  Math.sin(t * 4.0)  * 55,  // restAngle 35 ± 55 = -20 to 90 deg sweep
      lf_leg: t =>  Math.sin(t * 1.0)  *  3,
      rf_leg: t =>  Math.sin(t * 1.0 + Math.PI) * 3,
      lb_leg: t =>  0,
      rb_leg: t =>  0,
    },

    walk: {
      // Full gait — legs alternate in pairs
      // Front-left and back-right swing together, opposite to front-right/back-left
      body:   t =>  Math.sin(t * 4.5) *  2.5,
      head:   t =>  Math.sin(t * 4.5) *  3,    // slight forward nod with stride
      tail:   t =>  Math.sin(t * 3.5) * 20,    // swings opposite to body
      lf_leg: t =>  Math.sin(t * 4.5)             * 30,
      rf_leg: t =>  Math.sin(t * 4.5 + Math.PI)   * 30,
      lb_leg: t =>  Math.sin(t * 4.5 + Math.PI)   * 26,  // in phase with rf
      rb_leg: t =>  Math.sin(t * 4.5)             * 26,  // in phase with lf
    },

    pet: {
      // Happy sitting — fast tail wag, body rises and bounces,
      // front paws knead, head tilts side to side
      body:   t =>  Math.sin(t * 5)   *  5 - 4,
      head:   t =>  Math.sin(t * 3.5) *  8,
      tail:   t =>  Math.sin(t * 7)   * 32 + 8,
      lf_leg: t =>  Math.sin(t * 5)             * 20 + 16,
      rf_leg: t =>  Math.sin(t * 5 + Math.PI)   * 20 + 16,
      lb_leg: t =>  Math.sin(t * 4)   *  5,
      rb_leg: t =>  Math.sin(t * 4 + Math.PI)   *  5,
    },

    hiss: {
      // Aggressive sitting — body shakes, tail hard up,
      // front legs brace wide, head pulls back
      body:   _t => (Math.random() - 0.5) * 7,
      head:   _t => (Math.random() - 0.5) * 5 - 10,
      tail:   t  =>  Math.sin(t * 14) * 5 - 55,   // hard up
      lf_leg: _t => -22 + (Math.random() - 0.5) * 4,
      rf_leg: _t =>  22 + (Math.random() - 0.5) * 4,
      lb_leg: _t => -10 + (Math.random() - 0.5) * 3,
      rb_leg: _t =>  10 + (Math.random() - 0.5) * 3,
    },

    yell: {
      // FULL CHAOS — front legs windmill in the air, body convulses,
      // head thrashes side to side, tail whips violently
      body:   _t => (Math.random() - 0.5) * 14,
      head:   t  =>  Math.sin(t * 9)  * 18 + (Math.random() - 0.5) * 6,
      tail:   t  =>  Math.sin(t * 11) * 50,         // full wild sweep
      lf_leg: t  =>  Math.sin(t * 8)             * 70 - 40,  // swings way up high
      rf_leg: t  =>  Math.sin(t * 8 + Math.PI)   * 70 - 40,  // alternates
      lb_leg: _t => (Math.random() - 0.5) * 18,
      rb_leg: _t => (Math.random() - 0.5) * 18,
    },
  };

  /* ----------------------------------------------------------
     State durations before auto-returning to idle
  ---------------------------------------------------------- */
  const DURATIONS = { pet: 2500, hiss: 3200 };

  /* ----------------------------------------------------------
     Per-canvas registry
  ---------------------------------------------------------- */
  const rigs = new WeakMap();

  /* ----------------------------------------------------------
     getTightCrop(canvas) → canvas
     Finds the bounding box of non-transparent pixels and returns
     a new canvas cropped tightly to that content.
     If canvas is blank, returns the original unchanged.
  ---------------------------------------------------------- */
  function getTightCrop(sourceCanvas) {
    const ctx    = sourceCanvas.getContext('2d', { willReadFrequently: true });
    const w      = sourceCanvas.width;
    const h      = sourceCanvas.height;
    const data   = ctx.getImageData(0, 0, w, h).data;

    let minX = w, minY = h, maxX = 0, maxY = 0;
    let found = false;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const alpha = data[(y * w + x) * 4 + 3];
        if (alpha > 10) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          found = true;
        }
      }
    }

    if (!found) return sourceCanvas; // blank — return as-is

    // Add a small padding so edges aren't clipped
    const PAD = 4;
    minX = Math.max(0, minX - PAD);
    minY = Math.max(0, minY - PAD);
    maxX = Math.min(w - 1, maxX + PAD);
    maxY = Math.min(h - 1, maxY + PAD);

    const cropW = maxX - minX;
    const cropH = maxY - minY;

    if (cropW < 2 || cropH < 2) return sourceCanvas;

    const cropped    = document.createElement('canvas');
    cropped.width    = cropW;
    cropped.height   = cropH;
    cropped.getContext('2d').drawImage(sourceCanvas, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
    return cropped;
  }

  /* ----------------------------------------------------------
     loadParts(partDataURLs) → Promise<ImageBitmaps>
     Tight-crops each part before creating the bitmap so the
     user's drawing fills the bone fully when rendered.
  ---------------------------------------------------------- */
  function loadParts(partDataURLs) {
    const bitmaps  = {};
    const promises = Object.entries(partDataURLs).map(([key, url]) =>
      new Promise((resolve, reject) => {
        const img  = new Image();
        img.onload = () => {
          // Draw onto offscreen canvas so we can pixel-read it
          const tmp    = document.createElement('canvas');
          tmp.width    = img.width  || 400;
          tmp.height   = img.height || 400;
          tmp.getContext('2d').drawImage(img, 0, 0);

          // Tight-crop to actual content
          const cropped = getTightCrop(tmp);

          createImageBitmap(cropped)
            .then(bmp => { bitmaps[key] = bmp; resolve(); })
            .catch(reject);
        };
        img.onerror = reject;
        img.src     = url;
      })
    );
    return Promise.all(promises).then(() => bitmaps);
  }

  /* ----------------------------------------------------------
     drawBone — renders one part scaled to fill bone size exactly,
     rotated around its pivot. User's drawing always fills the bone
     regardless of how small or off-centre they drew it.
  ---------------------------------------------------------- */
  function drawBone(ctx, bone, bitmap, deltaAngle) {
    const totalAngle = (bone.restAngle + deltaAngle) * Math.PI / 180;
    ctx.save();
    ctx.translate(bone.anchorX, bone.anchorY);
    ctx.rotate(totalAngle);
    // Always draw at full bone w/h — bitmap is stretched to fit
    ctx.drawImage(
      bitmap,
      -bone.w * bone.pivotX,
      -bone.h * bone.pivotY,
      bone.w,
      bone.h
    );
    ctx.restore();
  }

  /* ----------------------------------------------------------
     buildRig(canvas, partDataURLs, initialState) → handle
  ---------------------------------------------------------- */
  window.buildRig = function (canvas, partDataURLs, initialState) {
    stopRig(canvas);

    const ctx     = canvas.getContext('2d');
    const startT  = performance.now();
    let   state   = initialState || 'idle';
    let   running = true;
    let   rafId;
    let   bitmaps = null;

    loadParts(partDataURLs).then(loaded => {
      bitmaps = loaded;

      function loop(now) {
        if (!running) return;
        rafId = requestAnimationFrame(loop);

        const t      = (now - startT) / 1000;
        const anim   = ANIMS[state]  || ANIMS.idle;
        const isWalk = state === 'walk';
        const SK     = isWalk ? WALK    : SIT;
        const ORDER  = isWalk ? WALK_ORDER : SIT_ORDER;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Scale and centre rig to fit any canvas size
        // Skeleton is designed for 240×240
        const DESIGN = 240;
        const scale  = Math.min(canvas.width, canvas.height) / DESIGN;
        const offX   = (canvas.width  - DESIGN * scale) / 2;
        const offY   = (canvas.height - DESIGN * scale) / 2;

        ctx.save();
        ctx.translate(offX, offY);
        ctx.scale(scale, scale);

        ORDER.forEach(key => {
          const bone   = SK[key];
          const bitmap = bitmaps[key];
          if (!bone || !bitmap) return;
          const delta = anim[key] ? anim[key](t) : 0;
          drawBone(ctx, bone, bitmap, delta);
        });

        ctx.restore();
      }

      rafId = requestAnimationFrame(loop);
    }).catch(err => {
      console.warn('Pawsona: rig load failed', err);
    });

    const handle = {
      setState: s  => { state = ANIMS[s] ? s : 'idle'; },
      getState: () => state,
      stop:     ()  => { running = false; if (rafId) cancelAnimationFrame(rafId); },
    };

    rigs.set(canvas, handle);
    return handle;
  };

  /* ----------------------------------------------------------
     triggerCatState
  ---------------------------------------------------------- */
  window.triggerCatState = function (canvas, partDataURLs, state) {
    const rig = rigs.get(canvas);
    if (rig) {
      rig.setState(state);
    } else if (partDataURLs) {
      window.buildRig(canvas, partDataURLs, state);
    }
    const dur = DURATIONS[state];
    if (dur) {
      setTimeout(() => {
        const r = rigs.get(canvas);
        if (r) r.setState('idle');
      }, dur);
    }
  };

  /* ----------------------------------------------------------
     renderCatOnCanvas — legacy / gallery interface
  ---------------------------------------------------------- */
  window.renderCatOnCanvas = function (canvas, partsOrString, state) {
    if (typeof partsOrString === 'string') {
      fallbackAnimate(canvas, partsOrString);
      return;
    }
    window.buildRig(canvas, partsOrString, state || 'idle');
  };

  /* ----------------------------------------------------------
     stopRig
  ---------------------------------------------------------- */
  function stopRig(canvas) {
    const r = rigs.get(canvas);
    if (r) r.stop();
    rigs.delete(canvas);
  }

  /* ----------------------------------------------------------
     Fallback plain bob for legacy flat-image cats
  ---------------------------------------------------------- */
  function fallbackAnimate(canvas, imageDataURL) {
    const ctx = canvas.getContext('2d');
    const img = new Image();
    let f = 0;
    img.onload = () => {
      (function loop() {
        requestAnimationFrame(loop);
        f++;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2 + Math.sin(f * 0.03) * 2);
        ctx.drawImage(img, -canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height);
        ctx.restore();
      })();
    };
    img.src = imageDataURL;
  }

})();