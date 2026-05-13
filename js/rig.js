/* ============================================================
   rig.js — Cat animation rig
   Manages per-canvas animation loops.
   Each canvas gets its own RAF loop keyed by a WeakMap.

   States: idle | pet | hiss
   Week 3: walk state with cycle frames added here.

   Exposes:
     window.renderCatOnCanvas(canvas, imageDataURL, state)
     window.triggerCatState(canvas, imageDataURL, state)
============================================================ */

(function () {

  // WeakMap so we don't leak memory when canvas elements are removed
  const animLoops = new WeakMap();

  /* ----------------------------------------------------------
     renderCatOnCanvas
     Starts (or restarts) the animation loop for a given canvas.
  ---------------------------------------------------------- */
  window.renderCatOnCanvas = function (canvas, imageDataURL, state) {
    state = state || 'idle';

    // Cancel existing loop on this canvas
    stopLoop(canvas);

    const ctx = canvas.getContext('2d');
    const img = new Image();

    img.onload = () => {
      let frame = 0;
      let running = true;

      function loop() {
        if (!running) return;
        const id = requestAnimationFrame(loop);
        animLoops.set(canvas, { id, running: () => running, stop: () => { running = false; cancelAnimationFrame(id); } });

        frame++;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();

        const transforms = getTransforms(state, frame);

        ctx.translate(canvas.width / 2, canvas.height / 2 + transforms.offsetY);
        ctx.scale(transforms.scaleX, transforms.scaleY);

        ctx.drawImage(img, -canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height);
        ctx.restore();
      }

      loop();
    };

    img.src = imageDataURL;
  };

  /* ----------------------------------------------------------
     triggerCatState
     Switches a canvas to a new state for a duration,
     then returns to idle.
     Called by main.js (button) and webcam.js (detection).
  ---------------------------------------------------------- */
  window.triggerCatState = function (canvas, imageDataURL, state) {
    window.renderCatOnCanvas(canvas, imageDataURL, state);

    const durations = {
      pet:  2200,
      hiss: 3000,
    };

    const dur = durations[state];
    if (dur) {
      setTimeout(() => {
        window.renderCatOnCanvas(canvas, imageDataURL, 'idle');
      }, dur);
    }
  };

  /* ----------------------------------------------------------
     getTransforms — returns per-frame transform values for each state
     This is where the walk cycle will live in Week 3.
  ---------------------------------------------------------- */
  function getTransforms(state, frame) {
    switch (state) {

      case 'idle':
        return {
          offsetY: Math.sin(frame * 0.025) * 2,   // slow gentle bob
          scaleX:  1,
          scaleY:  1,
        };

      case 'pet':
        return {
          offsetY: Math.sin(frame * 0.09) * 4 - 3, // happy bounce, slight lift
          scaleX:  1 + Math.sin(frame * 0.12) * 0.018,
          scaleY:  1 + Math.sin(frame * 0.12) * 0.018,
        };

      case 'hiss':
        return {
          offsetY: (Math.random() - 0.5) * 3,       // jittery shake
          scaleX:  1.07,                             // puffed up
          scaleY:  1.07,
        };

      case 'walk':
        // Week 3: replace with actual walk cycle frames from segmented rig
        // For now, a subtle side-to-side sway while moving
        return {
          offsetY: Math.abs(Math.sin(frame * 0.15)) * -3, // slight hop each stride
          scaleX:  1,
          scaleY:  1,
        };

      default:
        return { offsetY: 0, scaleX: 1, scaleY: 1 };
    }
  }

  /* ----------------------------------------------------------
     stopLoop — cancel the RAF loop on a canvas
  ---------------------------------------------------------- */
  function stopLoop(canvas) {
    const existing = animLoops.get(canvas);
    if (existing) existing.stop();
    animLoops.delete(canvas);
  }

})();