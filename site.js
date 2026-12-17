// Shared scrolling stays initialized independently of any below-hero scene.
(() => {
  if (!window.Stage) return;
  Stage.smooth();
  Stage.init();
})();
