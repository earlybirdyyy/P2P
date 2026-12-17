/* The two stills share their photo's SVG/image plane, including its crop and depth. */
(() => {
  'use strict';
  const SETTINGS = Object.freeze({ initialHold: .12, finalHold: .985, fps: 24, radius: 165, follow: 55, fade: 100 });
  function endpointFor({ enhanced, state, requested, visual, time, endTime, scroll, start, end, staticTop }) {
    if (!enhanced) return ['static', 'failed'].includes(state) && scroll <= staticTop + 1 ? 'final' : 'none';
    if (scroll > end + 1) return 'none';
    if (requested <= SETTINGS.initialHold && visual <= SETTINGS.initialHold && time <= .5 / SETTINGS.fps) return 'initial';
    if (scroll >= start - 1 && requested >= SETTINGS.finalHold && visual >= SETTINGS.finalHold && Math.abs(time - endTime) <= .75 / SETTINGS.fps) return 'final';
    return 'none';
  }
  if (typeof module === 'object' && module.exports) { module.exports = { endpointFor, SETTINGS }; return; }
  const hero = document.querySelector('.mountain-hero');
  if (!hero) return;
  const chapter = hero.closest('.mountain-chapter');
  const video = hero.querySelector('.mountain-video');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pairs = Object.fromEntries(['initial', 'final'].map(name => [name, {
    svg: hero.querySelector(name === 'initial' ? '.mountain-intro-reveal' : '.mountain-view'),
    circle: hero.querySelector(`[data-reveal-circle="${name}"]`),
    layers: [...hero.querySelectorAll(`[data-reveal-layer="${name}"]`)],
    image: hero.querySelector(`[data-wireframe="${name}"]`), ready: false, loading: false
  }]));
  let endpoint = 'none', inside = false, raf = 0, last = 0, alpha = 0, x = 0, y = 0, clientX = 0, clientY = 0, positioned = false;
  const allowed = () => fine.matches && !reduced.matches;
  function clear() {
    cancelAnimationFrame(raf); raf = 0; last = 0; alpha = 0; positioned = false;
    for (const pair of Object.values(pairs)) {
      pair.layers.forEach(layer => { layer.style.opacity = '0'; });
      pair.circle.setAttribute('r', '0');
    }
    hero.dataset.revealVisible = 'false';
  }
  function load(name) {
    const pair = pairs[name];
    if (!allowed() || pair.loading || pair.ready) return;
    pair.loading = true;
    // Only the active endpoint is requested; subsequent visits reuse the same decoded asset.
    const image = new Image();
    image.decoding = 'async';
    image.src = pair.image.dataset.src;
    image.decode().then(() => {
      pair.decoded = image;
      pair.ready = true;
      pair.image.setAttribute('href', image.src);
      if (endpoint === name && inside) schedule();
    }).catch(() => { /* Keep the photograph if an optional wireframe cannot load. */ });
  }
  function updateEndpoint() {
    const box = hero.getBoundingClientRect();
    const enhanced = chapter.classList.contains('intro-enabled');
    const next = endpointFor({ enhanced, state: hero.dataset.intro,
      requested: Number(hero.dataset.playbackProgress || 0), visual: Number(hero.dataset.progress || 0),
      time: video.currentTime || 0, endTime: Math.max(0, (video.duration || 4) - 1 / SETTINGS.fps),
      scroll: scrollY, start: Number(hero.dataset.introStart || chapter.offsetTop - document.querySelector('.header').offsetHeight),
      end: Number(hero.dataset.introEnd || 0), staticTop: box.top + scrollY });
    if (next !== endpoint) {
      clear(); endpoint = next; hero.dataset.revealEndpoint = endpoint;
    }
    if (endpoint !== 'none' && allowed()) {
      load(endpoint);
      if (inside) schedule();
    } else clear();
  }
  function draw(now) {
    raf = 0;
    if (!allowed() || endpoint === 'none') { clear(); return; }
    const pair = pairs[endpoint];
    if (!pair.ready) return;
    const matrix = pair.svg.getScreenCTM();
    if (!matrix) { clear(); return; }
    const point = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
    const bounds = pair.svg.getBoundingClientRect();
    const inImage = inside && clientX >= bounds.left && clientX <= bounds.right && clientY >= bounds.top && clientY <= bounds.bottom;
    const target = inImage ? 1 : 0;
    const dt = last ? Math.min(50, now - last) : 16;
    last = now;
    if (!positioned) { x = point.x; y = point.y; positioned = true; }
    const follow = 1 - Math.exp(-dt / SETTINGS.follow);
    x += (point.x - x) * follow; y += (point.y - y) * follow;
    alpha += (target - alpha) * (1 - Math.exp(-dt / SETTINGS.fade));
    if (Math.abs(alpha - target) < .002) alpha = target;
    const scale = Math.max(.01, Math.hypot(matrix.a, matrix.b));
    const radius = Math.min(SETTINGS.radius, hero.clientWidth * .2) / scale;
    pair.circle.setAttribute('cx', x.toFixed(2)); pair.circle.setAttribute('cy', y.toFixed(2));
    pair.circle.setAttribute('r', (radius * (.82 + .18 * alpha)).toFixed(2));
    pair.layers.forEach(layer => { layer.style.opacity = alpha.toFixed(3); });
    hero.dataset.revealVisible = String(alpha > .01);
    if (alpha !== target || Math.abs(x - point.x) + Math.abs(y - point.y) > .05) schedule();
    else last = 0;
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(draw); }
  hero.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || !allowed()) return;
    inside = true; clientX = event.clientX; clientY = event.clientY;
    if (endpoint !== 'none') schedule();
  }, { passive: true });
  hero.addEventListener('pointerleave', () => { inside = false; if (endpoint !== 'none') schedule(); });
  hero.addEventListener('mountainintrochange', updateEndpoint);
  hero.addEventListener('mountainintroframe', updateEndpoint);
  window.addEventListener('scroll', updateEndpoint, { passive: true });
  window.addEventListener('resize', () => { clear(); inside = false; updateEndpoint(); }, { passive: true });
  window.addEventListener('blur', () => { inside = false; clear(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { inside = false; clear(); } });
  for (const query of [fine, reduced]) query.addEventListener('change', () => { clear(); inside = false; updateEndpoint(); });
  updateEndpoint();
})();
