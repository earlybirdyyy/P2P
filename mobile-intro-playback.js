/* Move the existing pinned scene with its film, releasing ordinary scrolling at either end. */
window.mobileIntroPlayback = function (video, phone, fps, bounds, progressAt, onFrame, resumeScrub, ensureMedia, reverseVideo) {
  let direction = 0, raf = 0, lastTick = 0, time = 0, manual = false;
  let touch = null, listeners, writtenY = null, returning = false;
  const lastTime = () => (Math.ceil(video.duration * fps) - 1) / fps;
  let usingReverse = false, reverseStarted = false, reverseAttempt = 0;
  function releaseReverse() {
    reverseAttempt++;
    usingReverse = false;
    reverseStarted = false;
    reverseVideo.pause();
    reverseVideo.hidden = true;
    reverseVideo.playbackRate = 1;
    if (time !== null && video.readyState >= 1) video.currentTime = time;
  }
  function tickReverse(last) {
    if (reverseVideo.error) {
      releaseReverse();
      return;
    }
    if (reverseVideo.readyState < 2) return;
    // Match the scroll position across the two edits, including mid-flight turns.
    if (!reverseStarted) {
      reverseVideo.currentTime = (1 - time / last) * reverseVideo.duration;
      reverseStarted = true;
      const attempt = reverseAttempt;
      reverseVideo.play().catch(() => {
        if (usingReverse && attempt === reverseAttempt) releaseReverse();
      });
    }
    if (reverseVideo.seeking || reverseVideo.readyState < 2) return;
    reverseVideo.hidden = false;
    time = reverseVideo.ended ? 0 : last * Math.max(0, 1 - reverseVideo.currentTime / reverseVideo.duration);
  }
  function stop() {
    if (usingReverse) releaseReverse();
    if (direction) {
      video.pause();
      video.playbackRate = 1;
    }
    direction = 0;
    cancelAnimationFrame(raf);
    writtenY = null;
  }
  function tick(now) {
    const range = bounds();
    if (!range || document.hidden || !phone.matches) { stop(); return; }
    if (writtenY !== null && Math.abs(scrollY - writtenY) > 3) {
      stop();
      resumeScrub();
      return;
    }
    const elapsed = Math.min((now - lastTick) / 1000, .1);
    lastTick = now;
    if (video.readyState >= 2 && Number.isFinite(video.duration)) {
      const last = lastTime();
      if (time === null) time = last;
      if (usingReverse) tickReverse(last);
      else if (manual) {
        time = Math.max(0, Math.min(last, time + direction * elapsed * video.playbackRate));
        const frameTime = Math.round(time * fps) / fps;
        if (!video.seeking && Math.abs(frameTime - video.currentTime) > .45 / fps) video.currentTime = frameTime;
      } else time = Math.min(last, video.currentTime);
      const finished = direction > 0 ? time >= last : time <= 0;
      const progress = finished ? (direction > 0 ? 1 : 0) : progressAt(time / last);
      const y = Math.round(range.start + progress * (range.end - range.start));
      if (window.Stage?.lenis) Stage.lenis.scrollTo(y, { immediate:true });
      else scrollTo({ top:y, behavior:'instant' });
      writtenY = scrollY;
      onFrame(usingReverse ? time : video.currentTime);
      if (finished && (usingReverse || !manual || !video.seeking && Math.abs(video.currentTime - time) < .5 / fps)) {
        stop();
        if (Math.abs(video.currentTime - time) > .001) video.currentTime = time;
        return;
      }
    }
    raf = requestAnimationFrame(tick);
  }
  function play(next, enteringFromEnd) {
    if (direction === next) return;
    stop();
    ensureMedia?.();
    direction = next;
    time = enteringFromEnd ? null : video.currentTime;
    lastTick = performance.now();
    manual = next < 0;
    usingReverse = manual && !!reverseVideo && !reverseVideo.error;
    if (usingReverse && !reverseVideo.hasAttribute('src')) {
      reverseVideo.muted = true;
      reverseVideo.preload = 'auto';
      reverseVideo.src = reverseVideo.dataset.src;
      reverseVideo.load();
    }
    if (!manual) video.play().catch(() => { if (direction === 1 && video.paused) manual = true; });
    raf = requestAnimationFrame(tick);
  }
  function gesture(event, dx, dy, fresh) {
    if (!dy || Math.abs(dx) > Math.abs(dy) || event.ctrlKey ||
        event.target.closest?.('select,input,textarea,[role="listbox"],[role="dialog"]')) return;
    const range = bounds(), next = Math.sign(dy);
    returning = !!range && next < 0 && scrollY > range.end + 2 && (!event.cancelable || scrollY + dy > range.end);
    if (!range || returning || !event.cancelable || scrollY < range.start - 2) return;
    if (!direction && (next < 0 ? scrollY <= range.start + 1 : scrollY >= range.end - 1)) return;
    event.preventDefault();
    event.stopPropagation();
    if (direction === next && fresh && event.target.closest?.('.mountain-hero,.drone-stage')) {
      video.playbackRate = Math.min(2, video.playbackRate + .5);
      if (usingReverse) reverseVideo.playbackRate = video.playbackRate;
    }
    play(next, next < 0 && scrollY >= range.end - 1);
  }
  function bind() {
    stop();
    listeners?.abort();
    if (!phone.matches) return;
    listeners = new AbortController();
    const options = { capture:true, passive:false, signal:listeners.signal };
    let lastWheel = -Infinity, touchDirection = 0;
    window.addEventListener('wheel', e => {
      // A trackpad sends several wheel events during one continuous scroll.
      const fresh = e.timeStamp - lastWheel > 180;
      lastWheel = e.timeStamp;
      gesture(e, e.deltaX, e.deltaY, fresh);
    }, options);
    // A native fling can enter the hero after the last touchmove.
    window.addEventListener('scroll', () => {
      if (!returning) return;
      const range = bounds();
      if (!range || scrollY > range.end) return;
      returning = false;
      play(-1, true);
    }, { ...options, passive:true });
    window.addEventListener('touchstart', e => {
      touch = e.touches.length === 1 ? e.touches[0] : null;
      touchDirection = 0;
    }, { ...options, passive:true });
    window.addEventListener('touchmove', e => {
      if (!touch || e.touches.length !== 1) { touch = null; return; }
      const current = e.touches[0], dx = touch.clientX - current.clientX, dy = touch.clientY - current.clientY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 2) return;
      touch = current;
      gesture(e, dx, dy, touchDirection !== Math.sign(dy));
      if (e.defaultPrevented) touchDirection = Math.sign(dy);
    }, options);
    window.addEventListener('pagehide', stop, options);
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); }, options);
  }
  phone.addEventListener('change', bind);
  bind();
  return { stop, get active() { return direction !== 0; } };
};
