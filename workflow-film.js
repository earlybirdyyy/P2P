/* Desktop scrubs the 24 fps film; compact touch and wheel gestures play whole chapters. */
(() => {
  'use strict';
  const CONFIG = Object.freeze({ fps: 24, frames: 192, secondsPerStep: 2 });
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  function frameAtScroll(y, boundaries) {
    let step = 0;
    while (step < 3 && y >= boundaries[step + 1]) step++;
    const progress = clamp((y - boundaries[step]) / Math.max(1, boundaries[step + 1] - boundaries[step]), 0, 1);
    return clamp((step + progress) * CONFIG.fps * CONFIG.secondsPerStep, 0, CONFIG.frames - 1);
  }
  function scrollAtFrame(frame, boundaries) {
    const position=clamp(frame / (CONFIG.fps * CONFIG.secondsPerStep),0,4);
    const step=Math.min(3,Math.floor(position));
    return boundaries[step]+(position-step)*(boundaries[step+1]-boundaries[step]);
  }
  // One seek in flight; new scroll input replaces the pending target in either direction.
  function createSeeker(video, onComplete) {
    let target = 0, busy = false, dead = false;
    const pump = () => {
      if (dead || busy || video.seeking || video.readyState < 2 || Math.abs(video.currentTime - target) < .5 / CONFIG.fps) return;
      busy = true; video.currentTime = target;
    };
    const finish = () => { if (!dead) { busy = false; onComplete(video.currentTime); pump(); } };
    video.addEventListener('seeked', finish);
    video.addEventListener('loadeddata', pump);
    return {
      request(time) { if (!dead) { target = time; pump(); } },
      destroy() { dead = true; video.removeEventListener('seeked', finish); video.removeEventListener('loadeddata', pump); }
    };
  }
  if (typeof module === 'object' && module.exports) { module.exports = { CONFIG, frameAtScroll, scrollAtFrame, createSeeker }; return; }
  const process = document.querySelector('#process'), figure = process?.querySelector('.workflow-film');
  const video = figure?.querySelector('.workflow-video');
  if (!process || !figure || !video) return;
  const reverseVideo = figure.querySelector('.workflow-video-reverse');
  const services = document.querySelector('.hp-services');
  const list = process.querySelector('.workflow-steps'), steps = [...list.children];
  const caption = figure.querySelector('#workflow-current'), bar = figure.querySelector('.workflow-progress span');
  const status = figure.querySelector('.workflow-film-status');
  const compactQuery = matchMedia('(max-width:767px), (max-width:1023px) and (max-height:500px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const original = steps.map(step => ({ aria:step.getAttribute('aria-hidden'), inert:step.hasAttribute('inert'), current:step.classList.contains('is-current') }));
  const figureMount = document.createComment('workflow figure'), listMount = document.createComment('workflow steps');
  figure.before(figureMount); list.before(listMount);
  const initialCaption = caption.textContent;
  const message=(key,fallback,locale)=>window.SiteI18n?.has(key)?window.SiteI18n.t(key,{},locale):fallback;
  caption.dataset.i18nDynamic='workflow.caption';
  status.dataset.i18nDynamic='workflow.status';
  status.dataset.i18nKey='motion.workflow.preparing';
  let languageState=null, layoutState=null, languagePending=false;
  const localize=()=>{
    const heading=enabled && previousStep>=0?steps[previousStep].querySelector('h3'):null;
    caption.dataset.i18nKey=heading?.dataset.i18n || 'motion.workflow.caption';
    caption.textContent=heading?heading.textContent:message('motion.workflow.caption',initialCaption,'en');
    status.textContent=message('motion.workflow.preparing','Loading view…');
  };
  let dead = false, failed = false, started = false, stage = null, trigger = null, seeker = null;
  let boundaries = [], target = 0, duration = (CONFIG.frames - 1) / CONFIG.fps, previousStep = -1;
  let compact = false, enabled = false, timer = 0, refreshing = false, fingerprint = '', locallyActive = false;
  let measuredWidth = innerWidth, measuredHeight = innerHeight;
  let chapter = null, displayedTime = 0, gestureListeners = null;
  const chapterStops = [0, ...steps.map((_, index) => (index + 1) * CONFIG.fps * CONFIG.secondsPerStep - 1)];
  const reverseStops = [...chapterStops].reverse();
  const isCompact = () => window.SiteLayout?.compact ?? compactQuery.matches;
  const topOffset = () => {
    if (Number.isFinite(window.SiteLayout?.headerHeight)) return window.SiteLayout.headerHeight + 12;
    const header = document.querySelector('.header');
    return header && ['fixed','sticky'].includes(getComputedStyle(header).position) ? header.getBoundingClientRect().height + 12 : 24;
  };
  const availableHeight = () => Number.isFinite(window.SiteLayout?.availableHeight) ? window.SiteLayout.availableHeight - 24 : innerHeight - topOffset() - 12;
  const restoreSteps = () => steps.forEach((step,i) => {
    step.classList.toggle('is-current',original[i].current);
    if (original[i].aria === null) step.removeAttribute('aria-hidden'); else step.setAttribute('aria-hidden',original[i].aria);
    step.toggleAttribute('inert',original[i].inert);
  });
  const showStep = index => {
    previousStep = index;
    caption.textContent = steps[index].querySelector('h3').textContent;
    caption.dataset.i18nKey=steps[index].querySelector('h3').dataset.i18n || 'motion.workflow.caption';
    steps.forEach((step,i) => {
      step.classList.toggle('is-current',i === index);
      if (compact && enabled) { step.setAttribute('aria-hidden',String(i !== index)); step.toggleAttribute('inert',i !== index); }
    });
  };
  // seeked/currentTime is a decode-complete proxy, not proof of screen presentation.
  const completed = (time, reversing = false) => {
    if (dead || !enabled || window.SiteI18n?.changing) return;
    displayedTime = time;
    figure.classList.add('has-frame');
    figure.classList.toggle('is-reversing', reversing);
    figure.dataset.time = time.toFixed(3);
    figure.dataset.frame = String(Math.round(time * CONFIG.fps) + 1);
    const index = Math.min(3,Math.floor(time / CONFIG.secondsPerStep));
    if (index !== previousStep) showStep(index);
    bar.style.transform = 'scaleX(' + clamp(time / duration,0,1) + ')';
    status.hidden = !!chapter || Math.abs(time - target) < 1 / CONFIG.fps;
  };
  const cancelChapter = () => {
    if (!chapter) return;
    cancelAnimationFrame(chapter.raf);
    chapter.media.pause();
    chapter = null;
  };
  const request = () => {
    if (!enabled || !boundaries.length || refreshing || languagePending || window.SiteI18n?.changing || innerWidth !== measuredWidth || innerHeight !== measuredHeight) return;
    if (chapter) {
      if (Math.abs(scrollY - chapter.y) <= 4) return;
      cancelChapter();
    }
    locallyActive = scrollY >= boundaries[0] && scrollY <= boundaries[4];
    target = Math.min(duration,Math.round(frameAtScroll(scrollY,boundaries)) / CONFIG.fps);
    figure.dataset.targetTime = target.toFixed(3);
    if (!video.hasAttribute('src')) return;
    const hasTargetFrame = figure.classList.contains('has-frame') && Math.abs(displayedTime - target) < .5 / CONFIG.fps;
    if (hasTargetFrame && !seeker) return;
    seeker ??= createSeeker(video, completed);
    if (!hasTargetFrame && !video.seeking && Math.abs(video.currentTime - target) < .5 / CONFIG.fps && video.readyState >= 2) completed(video.currentTime);
    seeker.request(target);
  };
  const jumpToFrame = frame => {
    const y = scrollAtFrame(frame, boundaries);
    window.Stage?.lenis?.scrollTo(y, { immediate: true });
    window.scrollTo({ top: y, behavior: 'instant' });
    window.ScrollTrigger?.update();
    request();
  };
  const loadReverse = () => {
    if (!reverseVideo || reverseVideo.hasAttribute('src')) return;
    reverseVideo.preload = 'auto';
    reverseVideo.src = reverseVideo.dataset.src;
  };
  const playChapter = direction => {
    const from = Math.round(frameAtScroll(scrollY, boundaries));
    // In a held chapter, the picture and scroll position refer to the same frame.
    const to = direction > 0 ? chapterStops.find(frame => frame > from) : reverseStops.find(frame => frame < from);
    const reversing = direction < 0;
    const media = reversing ? reverseVideo : video;
    if (to === undefined || !media || media.error || !video.hasAttribute('src')) return false;
    if (reversing) loadReverse();
    const mediaFrame = frame => (reversing ? CONFIG.frames - 1 - frame : frame) / CONFIG.fps;
    const startTime = mediaFrame(from), stopTime = mediaFrame(to);
    seeker?.destroy();
    seeker = null;
    const playing = { media, y: scrollY, raf: 0, settling: false, lastFrame: -1 };
    chapter = playing;
    status.hidden = true;
    const tick = () => {
      if (chapter !== playing) return;
      if (!media.seeking && media.readyState >= 2) {
        if (!playing.settling && (media.currentTime >= stopTime || media.ended)) {
          media.pause();
          playing.settling = true;
          if (Math.abs(media.currentTime - stopTime) > .001) media.currentTime = stopTime;
        }
        if (!media.seeking && playing.settling) {
          completed(to / CONFIG.fps, reversing);
          chapter = null;
          jumpToFrame(to);
          return;
        }
        if (!media.seeking && media.currentTime >= startTime) {
          const frame = Math.floor(media.currentTime * CONFIG.fps);
          if (frame !== playing.lastFrame) {
            playing.lastFrame = frame;
            const visibleFrame = clamp(frame, Math.round(startTime * CONFIG.fps), Math.round(stopTime * CONFIG.fps));
            completed((reversing ? CONFIG.frames - 1 - visibleFrame : visibleFrame) / CONFIG.fps, reversing);
          }
        }
      }
      playing.raf = requestAnimationFrame(tick);
    };
    const fallBack = () => {
      if (chapter !== playing) return;
      cancelChapter();
      jumpToFrame(to);
    };
    playing.fallBack = fallBack;
    if (Math.abs(media.currentTime - startTime) > .001) media.currentTime = startTime;
    media.play().catch(fallBack);
    playing.raf = requestAnimationFrame(tick);
    return true;
  };
  const bindGestures = () => {
    gestureListeners?.abort();
    if (!compact || !enabled) return;
    gestureListeners = new AbortController();
    const options = { capture: true, passive: false, signal: gestureListeners.signal };
    let touch = null, lastWheel = -Infinity, wheelClaimed = false;
    const takeGesture = (event, dy) => {
      if (!event.cancelable || refreshing || languagePending ||
          event.target.closest?.('button, a, input, select, textarea, [role="dialog"], [role="listbox"]')) return false;
      const above = scrollY < boundaries[0] - 2 && (dy < 0 || scrollY + dy < boundaries[0]);
      const below = scrollY > boundaries[4] + 2 && (dy > 0 || scrollY + dy > boundaries[4]);
      if (above || below) return false;
      if (!chapter && !playChapter(Math.sign(dy))) return false;
      event.preventDefault();
      event.stopPropagation();
      return true;
    };
    window.addEventListener('touchstart', event => {
      touch = event.touches.length === 1 ? { point: event.touches[0], consumed: false } : null;
    }, { ...options, passive: true });
    window.addEventListener('touchmove', event => {
      if (!touch || event.touches.length !== 1) { touch = null; return; }
      if (touch.consumed) { event.preventDefault(); return; }
      const { clientX, clientY } = event.touches[0];
      const dx = touch.point.clientX - clientX, dy = touch.point.clientY - clientY;
      if (Math.abs(dy) >= 6 && Math.abs(dy) > Math.abs(dx)) touch.consumed = takeGesture(event, dy);
    }, options);
    window.addEventListener('wheel', event => {
      if (event.ctrlKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      if (event.timeStamp - lastWheel > 180) wheelClaimed = takeGesture(event, event.deltaY);
      if (wheelClaimed) event.preventDefault();
      lastWheel = event.timeStamp;
    }, options);
  };
  const unmount = () => {
    cancelChapter();
    gestureListeners?.abort();
    gestureListeners = null;
    trigger?.kill(); trigger = null;
    if (stage) { figureMount.after(figure); listMount.after(list); stage.remove(); stage = null; }
    process.classList.remove('workflow-compact','workflow-film-layout');
    process.style.removeProperty('height'); process.style.removeProperty('--workflow-top');
    restoreSteps(); previousStep = -1;
  };
  const stopMedia = () => {
    seeker?.destroy(); seeker = null;
    video.pause();
    if (video.hasAttribute('src')) { video.removeAttribute('src'); video.load(); }
    if (reverseVideo?.hasAttribute('src')) { reverseVideo.removeAttribute('src'); reverseVideo.load(); }
    figure.classList.remove('has-frame','workflow-film-motion','is-reversing'); status.hidden = true;
  };
  const staticLayout = () => {
    enabled = false; unmount(); process.classList.add('workflow-static');
    figure.classList.remove('workflow-film-motion','has-frame');
    localize(); bar.style.removeProperty('transform'); status.hidden = true;
  };
  const startMedia = () => {
    if (!enabled || !started || window.SiteI18n?.changing) return;
    const src = compact ? video.dataset.mobile : video.dataset.desktop;
    if (video.getAttribute('src') !== src) {
      seeker?.destroy(); seeker = createSeeker(video,completed);
      figure.classList.remove('has-frame','is-reversing'); status.hidden = false;
      video.src = src; video.preload = 'auto'; video.load();
    }
    request();
  };
  const measureBounds = () => {
    if (!enabled) return;
    if (compact) {
      const start = process.getBoundingClientRect().top + scrollY - topOffset();
      const interval = Number(process.dataset.interval);
      boundaries = Array.from({length:5},(_,i) => start + i * interval);
    } else {
      boundaries = steps.map(step => step.getBoundingClientRect().top + scrollY - innerHeight * .5);
      boundaries.push(steps.at(-1).getBoundingClientRect().bottom + scrollY - innerHeight * .5);
    }
    process.dataset.start = String(boundaries[0]); process.dataset.end = String(boundaries[4]);
  };
  const afterServicesLayout = () => {
    if (!enabled || !locallyActive || chapter || languagePending ||
        innerWidth !== measuredWidth || innerHeight !== measuredHeight) return;
    // The earlier Services pin can change the section's position after a viewport resize.
    const frame = target * CONFIG.fps;
    measureBounds();
    if (Math.abs(scrollAtFrame(frame, boundaries) - scrollY) > 2) jumpToFrame(frame);
  };
  function rebuild() {
    timer = 0;
    if (dead || refreshing || window.SiteI18n?.changing) return;
    const nextCompact = isCompact(), top = topOffset();
    // Ignore duplicate header/resize notifications from an unchanged viewport.
    const nextFingerprint = [innerWidth,innerHeight,top,availableHeight(),nextCompact,reduced.matches,...steps.map(step => {
      const r = step.querySelector('div').getBoundingClientRect(); return r.width + ':' + r.height;
    })].join('|');
    if (nextFingerprint === fingerprint) return;
    const preserved=languageState || layoutState;
    const wasActive = preserved?.active ?? locallyActive;
    const savedFrame = preserved?.frame ?? (chapter ? displayedTime : target)*CONFIG.fps;
    const displayedStep=previousStep>=0?previousStep:Math.min(3,Math.floor((video.currentTime || 0)/CONFIG.secondsPerStep));
    refreshing = true; unmount(); compact = nextCompact;
    measuredWidth = innerWidth; measuredHeight = innerHeight;
    process.classList.remove('workflow-static');
    enabled = !failed && !reduced.matches && !!window.gsap && !!window.ScrollTrigger && !!video.canPlayType('video/mp4');
    if (enabled && compact) {
      process.classList.add('workflow-compact');
      process.style.setProperty('--workflow-top',top + 'px');
      stage = document.createElement('div'); stage.className = 'workflow-stage';
      process.append(stage); stage.append(figure,list);
      showStep(displayedStep);
      const height = Math.ceil(stage.getBoundingClientRect().height);
      const available = availableHeight();
      if (height > available || available <= 0) staticLayout();
      else {
        const interval = Math.max(280,available * .65);
        process.dataset.interval = String(interval);
        process.style.height = Math.ceil(height + interval * 4) + 'px';
      }
    }
    if (!enabled) {
      staticLayout();
      if (failed || reduced.matches || !window.gsap || !window.ScrollTrigger) stopMedia();
    } else {
      showStep(displayedStep);
      figure.classList.add('workflow-film-motion'); process.classList.add('workflow-film-layout');
      measureBounds();
      trigger = ScrollTrigger.create({ trigger:process, start:() => boundaries[0], end:() => boundaries[4], onUpdate:request,
        onRefresh:() => { if (innerWidth === measuredWidth && innerHeight === measuredHeight) { measureBounds(); request(); } } });
    }
    window.Stage?.lenis?.resize();
    // Refresh once per actual geometry change, never from onRefresh or ResizeObserver itself.
    window.ScrollTrigger?.refresh();
    if (enabled) {
      measureBounds();
      if (wasActive) {
        const y = scrollAtFrame(savedFrame,boundaries);
        window.Stage?.lenis?.scrollTo(y,{immediate:true}); window.scrollTo({top:y,behavior:'instant'});
      }
      layoutState=null;
    } else if(wasActive && !failed && !reduced.matches) {
      layoutState={active:true,frame:savedFrame};
      const step=steps[Math.min(3,Math.floor(savedFrame/(CONFIG.fps*CONFIG.secondsPerStep)))];
      const y=step.getBoundingClientRect().top+scrollY-topOffset();
      window.Stage?.lenis?.scrollTo(y,{immediate:true});window.scrollTo({top:y,behavior:'instant'});
      locallyActive=false;
    }
    languageState=null;languagePending=false;
    refreshing = false;
    // Capture the post-mount dimensions so our own DOM movement does not cause another rebuild.
    fingerprint = [innerWidth,innerHeight,topOffset(),availableHeight(),isCompact(),reduced.matches,...steps.map(step => {
      const r = step.querySelector('div').getBoundingClientRect(); return r.width + ':' + r.height;
    })].join('|');
    if (!compact && reverseVideo?.hasAttribute('src')) {
      reverseVideo.removeAttribute('src'); reverseVideo.load();
    }
    bindGestures(); localize(); startMedia(); request();
  }
  const schedule = () => { if (!dead && !window.SiteI18n?.changing) { clearTimeout(timer); timer = setTimeout(rebuild,100); } };
  const languageWillChange=event=>{
    clearTimeout(timer);languagePending=true;
    if(enabled && (locallyActive || chapter)){languageState??={active:true,frame:chapter ? displayedTime*CONFIG.fps : frameAtScroll(scrollY,boundaries)};event.detail.sceneOwned=true;}
    else if(layoutState){
      // Native scrolling rounds CSS pixels; a preceding step's subpixel edge is not the reading step.
      const index=steps.findIndex(step=>{const box=step.getBoundingClientRect();return box.top<innerHeight && box.bottom>topOffset()+1;});
      if(index>=0){
        if(Math.floor(layoutState.frame/(CONFIG.fps*CONFIG.secondsPerStep))!==index)layoutState={active:true,frame:index*CONFIG.fps*CONFIG.secondsPerStep};
        event.detail.sceneOwned=true;
      } else layoutState={...layoutState,active:false};
    }
  };
  const languageLayout=()=>{fingerprint='';rebuild();};
  document.addEventListener('site:languagewillchange',languageWillChange);
  document.addEventListener('site:languagechange',localize);
  document.addEventListener('site:languagelayout',languageLayout);
  const ready = () => {
    if (dead || !enabled) return;
    duration = Math.min((CONFIG.frames - 1) / CONFIG.fps,Math.max(1 / CONFIG.fps,video.duration - 1 / CONFIG.fps));
    if (!chapter) request();
  };
  const error = () => { failed = true; fingerprint = ''; rebuild(); };
  const reverseError = () => { if (chapter?.media === reverseVideo) chapter.fallBack(); };
  const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) { started = true; startMedia(); }
    if (compact && enabled && entries.some(entry => entry.target === process && entry.isIntersecting)) loadReverse();
  },{rootMargin:'0px'}) : null;
  observer?.observe(services || process); observer?.observe(process);
  if (!observer) started = true;
  const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
  steps.forEach(step => resizeObserver?.observe(step.querySelector('div')));
  video.addEventListener('loadeddata',ready); video.addEventListener('error',error);
  reverseVideo?.addEventListener('error',reverseError);
  window.addEventListener('resize',schedule,{passive:true});
  services?.addEventListener('services:layout',afterServicesLayout);
  document.addEventListener('site:layoutchange',schedule);
  compactQuery.addEventListener('change',schedule); reduced.addEventListener('change',schedule);
  const cleanup = () => {
    if (dead) return;
    dead = true; clearTimeout(timer); observer?.disconnect(); resizeObserver?.disconnect();
    window.removeEventListener('resize',schedule); document.removeEventListener('site:layoutchange',schedule);
    services?.removeEventListener('services:layout',afterServicesLayout);
    document.removeEventListener('site:languagewillchange',languageWillChange);
    document.removeEventListener('site:languagechange',localize);document.removeEventListener('site:languagelayout',languageLayout);
    compactQuery.removeEventListener('change',schedule); reduced.removeEventListener('change',schedule);
    video.removeEventListener('loadeddata',ready); video.removeEventListener('error',error);
    reverseVideo?.removeEventListener('error',reverseError);
    unmount(); stopMedia(); process.classList.remove('workflow-static');
    caption.dataset.i18nKey='motion.workflow.caption';caption.textContent = message('motion.workflow.caption',initialCaption,'en'); bar.style.removeProperty('transform');
    ['start','end','interval'].forEach(key => delete process.dataset[key]);
    ['time','frame','targetTime'].forEach(key => delete figure.dataset[key]);
    figureMount.remove(); listMount.remove();
  };
  // A persisted page remains live when restored from the browser back/forward cache.
  window.addEventListener('pagehide',event => { if (!event.persisted) cleanup(); });
  rebuild();
  document.fonts?.ready.then(() => { fingerprint = ''; schedule(); });
})();
