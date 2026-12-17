/* One paused video; scroll owns the latest target, presented frames own the text. */
(() => {
  'use strict';
  const CONFIG = Object.freeze({
    fps: 24, timeout: 3000, travel: { desktop: 3, mobile: 2 },
    cues: { hold: .12, brandStart: .18, brandOut: .4, videoEnd: .78, blendEnd: .88, titleStart: .53, titleEnd: .94, copyStart: .91 },
    motion: { titleY: 240, copyY: 12, settle: .38, tilt: .8, shift: 5 },
    media: { desktop: 'assets/home/mountain-intro/mountain-1920.mp4', mobile: 'assets/home/portrait-hero/2edd5573c11a/mobile.mp4' }
  });
  const clamp = value => Math.max(0, Math.min(1, value));
  const ease = (p, a, b) => { const x = clamp((p - a) / (b - a)); return x * x * (3 - 2 * x); };
  function presentation(requested, presented, duration) {
    const c = CONFIG.cues;
    const time = clamp((requested - c.hold) / (c.videoEnd - c.hold)) * duration;
    // On rapid jumps and reversals, wait for footage before changing its captions.
    const aligned = Math.abs(time - presented) <= .75 / CONFIG.fps;
    const p = aligned ? requested : c.hold + (c.videoEnd - c.hold) * clamp(presented / duration);
    return { time, progress: p, ...visuals(p) };
  }
  function visuals(p) {
    const c = CONFIG.cues;
    const brand = 1 - ease(p, c.brandStart, c.brandOut);
    const settled = ease(p, c.copyStart, .985);
    return { brand, blend: ease(p, c.videoEnd, c.blendEnd),
      headline: ease(p, c.titleStart, c.titleStart + .1), second: ease(p, c.titleStart + .025, c.titleStart + .13),
      rise: 1 - ease(p, c.titleStart, c.titleEnd), secondRise: 1 - ease(p, c.titleStart + .025, c.titleEnd),
      copy: brand, settled, actions: Math.max(brand, settled),
      depth: 1 - ease(p, c.hold, .44) };
  }
  function createSeeker(video, onPresented, ownsFrame = () => false) {
    let target = video.currentTime || 0, busy = false, dead = false;
    const pump = () => {
      if (dead || busy || ownsFrame() || video.seeking || video.readyState < 2 || Math.abs(video.currentTime - target) < .5 / CONFIG.fps) return;
      busy = true;
      video.currentTime = target;
      if (video.dataset) video.dataset.seekTarget = String(target);
    };
    const finish = () => {
      if (dead) return;
      busy = false;
      onPresented(video.currentTime);
      pump();
    };
    video.addEventListener('seeked', finish);
    video.addEventListener('loadeddata', pump);
    return {
      request(time) { if (dead) return; target = time; pump(); },
      destroy() { dead = true; video.removeEventListener('seeked', finish); video.removeEventListener('loadeddata', pump); }
    };
  }
  if (typeof module === 'object' && module.exports) { module.exports = { CONFIG, presentation, createSeeker }; return; }
  const chapter = document.querySelector('.mountain-chapter');
  const hero = chapter?.querySelector('.mountain-hero');
  if (!hero) return;
  const video = hero.querySelector('.mountain-video');
  const layer = hero.querySelector('.mountain-intro-media');
  const plane = hero.querySelector('.mountain-intro-plane');
  const brand = hero.querySelector('.mountain-intro-brand');
  const actions = hero.querySelector('.mountain-hero-actions');
  const copy = hero.querySelector('.corporate-copy');
  const lines = hero.querySelectorAll('.mountain-title text');
  const header = document.querySelector('.header');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const phone = matchMedia('(max-width:767px), (max-width:1023px) and (max-height:500px)');
  let trigger, seeker, timer, frameRequest = 0, requested = 0, presented = 0, duration = 4;
  let disabled = false, ready = false;
  const story = { p: 0 };
  let storyTo, lastVisualTarget = -1, pointerX, pointerY;
  let layoutProgress = 0, resizeTimer = 0, readingTimer = 0;
  let measuredWidth = innerWidth, measuredHeight = innerHeight, locallyActive = false;
  let measuredHeader = header.getBoundingClientRect().height, layoutReading = null;
  let languageState=null, refreshing=false;
  const mobilePlayback = window.mobileIntroPlayback(video, phone, CONFIG.fps,
    () => trigger && !disabled && !reduced.matches && { start:trigger.start, end:trigger.end },
    ratio => CONFIG.cues.hold + ratio * (CONFIG.cues.videoEnd - CONFIG.cues.hold),
    mediaPresented,
    () => seeker?.request(presentation(requested, presented, duration).time),
    undefined, hero.querySelector('.mountain-reverse'));

  function mediaPresented(time) {
    presented = time;
    hero.dataset.presentedTime = time.toFixed(3);
    if (phone.matches) {
      // The ridge emerges around 1.6s. Finish both lines at the last playable frame.
      const frame = clamp(time / duration);
      hero.style.setProperty('--portrait-rise', String(1 - ease(frame, .39, 1)));
      hero.style.setProperty('--portrait-second-rise', String(1 - ease(frame, .43, 1)));
      hero.style.setProperty('--portrait-headline', String(ease(frame, .39, .54)));
      hero.style.setProperty('--portrait-second', String(ease(frame, .43, .59)));
    }
    schedule();
  }
  function seekPresented(time) {
    if (!mobilePlayback.active) mediaPresented(time);
  }
  const notify = () => hero.dispatchEvent(new CustomEvent('mountainintrochange'));
  const notifyFrame = () => {
    hero.dataset.playbackProgress = requested.toFixed(5);
    hero.dataset.introStart = String(trigger?.start ?? 0);
    hero.dataset.introEnd = String(trigger?.end ?? 0);
    hero.dispatchEvent(new CustomEvent('mountainintroframe'));
  };
  function render() {
    frameRequest = 0;
    if (disabled) return;
    const s = presentation(requested, presented, duration);
    if (storyTo) {
      if (Math.abs(lastVisualTarget - s.progress) > .00001) { lastVisualTarget = s.progress; storyTo(s.progress); }
    } else paint(visuals(s.progress));
  }
  function paint(s) {
    if (disabled) return;
    const m = CONFIG.motion;
    plane.style.opacity = String(1 - s.blend);
    hero.style.setProperty('--intro-depth', String(s.depth));
    brand.style.opacity = String(s.brand);
    lines.forEach((line, index) => {
      const second = index % 2;
      const visibility = second ? s.second : s.headline;
      line.style.opacity = String(visibility);
      line.style.transform = `translateY(${m.titleY * (second ? s.secondRise : s.rise)}px)`;
    });
    copy.style.opacity = String(s.copy);
    copy.style.transform = `translateY(${m.copyY * (1 - s.copy)}px)`;
    copy.inert = s.copy < .99;
    copy.setAttribute('aria-hidden', String(s.copy < .99));
    const actionOpacity = phone.matches ? 1 : s.actions;
    actions.style.opacity = String(actionOpacity);
    actions.inert = actionOpacity < .95;
    actions.setAttribute('aria-hidden', String(actionOpacity < .95));
    const progress = storyTo ? story.p : presentation(requested, presented, duration).progress;
    hero.dataset.progress = progress.toFixed(4);
    const state = s.settled >= .99 && requested >= .985 ? 'complete' : 'active';
    if (hero.dataset.intro !== state) { hero.dataset.intro = state; notify(); }
    notifyFrame();
  }
  const schedule = () => { if (!frameRequest) frameRequest = requestAnimationFrame(render); };
  function measure() {
    measuredWidth = innerWidth; measuredHeight = innerHeight;
    const h = header.getBoundingClientRect().height;
    measuredHeader = h;
    const contentHeight = phone.matches ? Math.ceil(hero.scrollHeight) : 380;
    chapter.style.setProperty('--intro-height', `${phone.matches ? contentHeight : Math.max(innerHeight - h, contentHeight)}px`);
    chapter.style.setProperty('--intro-header-height', `${h}px`);
    chapter.style.setProperty('--intro-travel', String(phone.matches ? CONFIG.travel.mobile : CONFIG.travel.desktop));
    if (phone.matches) {
      const media = hero.querySelector('.mountain-scroll').getBoundingClientRect();
      const box = hero.getBoundingClientRect();
      hero.style.setProperty('--hero-brand-left', `${media.left - box.left + media.width / 2}px`);
    } else hero.style.removeProperty('--hero-brand-left');
    return !phone.matches || contentHeight <= innerHeight - h + 1;
  }
  function finish(reason) {
    if (disabled) return;
    mobilePlayback.stop();
    disabled = true;
    clearTimeout(timer);
    clearTimeout(readingTimer);
    cancelAnimationFrame(frameRequest);
    seeker?.destroy();
    video.removeEventListener('loadeddata', loaded);
    video.removeEventListener('error', failed);
    if (storyTo) gsap.killTweensOf(story);
    if (pointerX) gsap.killTweensOf(hero, '--intro-px,--intro-py');
    hero.style.removeProperty('--intro-depth');
    hero.style.removeProperty('--intro-px');
    hero.style.removeProperty('--intro-py');
    const wasActive = chapter.classList.contains('intro-enabled');
    const oldHeight = chapter.getBoundingClientRect().height;
    const oldY = scrollY;
    const below = chapter.getBoundingClientRect().bottom <= header.getBoundingClientRect().bottom;
    trigger?.kill();
    chapter.classList.remove('intro-enabled');
    document.documentElement?.classList.remove('mountain-intro-active');
    document.body.classList.remove('mountain-intro-enabled');
    hero.dataset.intro = reason;
    for (const element of [copy, ...lines]) { element.style.removeProperty('opacity'); element.style.removeProperty('transform'); }
    copy.inert = false;
    copy.removeAttribute('aria-hidden');
    actions.style.removeProperty('opacity');
    actions.inert = false;
    actions.removeAttribute('aria-hidden');
    video.pause();
    if(reason!=='layout'){video.removeAttribute('src');video.load();}
    if (window.ScrollTrigger) {
      ScrollTrigger.refresh();
      window.Stage?.lenis?.resize();
      if (wasActive) {
        let anchor;
        try { anchor = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch {}
        const destination = Math.max(0, anchor ? anchor.getBoundingClientRect().top + scrollY - header.getBoundingClientRect().height
          : below ? oldY - oldHeight + chapter.getBoundingClientRect().height
          : hero.getBoundingClientRect().top + scrollY - header.getBoundingClientRect().height);
        window.Stage?.lenis?.scrollTo(destination, { immediate: true });
        window.scrollTo({ top: destination, behavior: 'instant' });
      }
    }
    notify();
  }
  function loaded() {
    if (disabled) return;
    ready = true; clearTimeout(timer);
    duration = Math.max(1 / CONFIG.fps, video.duration - 1 / CONFIG.fps);
    layer.classList.add('video-ready');
    if (phone.matches) seekPresented(video.currentTime);
    seeker.request(presentation(requested, presented, duration).time);
    schedule();
  }
  function failed() { if (!disabled) finish('failed'); }
  function start(restoring = false, reading = null) {
    const deepLink = location.hash && location.hash !== '#top';
    const restored = scrollY > chapter.offsetTop + 8;
    if (reduced.matches || !window.gsap || !window.ScrollTrigger || (!restoring && (deepLink || restored))) { finish('static'); return; }
    gsap.registerPlugin(ScrollTrigger);
    hero.classList.remove('hero-layout-static');
    if (!measure()) { hero.classList.add('hero-layout-static'); finish('layout'); return; }
    chapter.classList.add('intro-enabled');
    document.documentElement?.classList.add('mountain-intro-active');
    document.body.classList.add('mountain-intro-enabled');
    hero.dataset.intro = 'active';
    copy.inert = true;
    if (gsap.quickTo) storyTo = gsap.quickTo(story, 'p', { duration: CONFIG.motion.settle, ease: 'power2.out', onUpdate: () => paint(visuals(story.p)) });
    paint(visuals(0));
    render();
    trigger = ScrollTrigger.create({ trigger: chapter,
      start: () => `top top+=${header.getBoundingClientRect().height}`,
      end: () => `+=${phone.matches ? CONFIG.travel.mobile * hero.offsetHeight : CONFIG.travel.desktop * innerHeight}`,
      invalidateOnRefresh: true,
      onUpdate(self) {
        if (window.SiteI18n?.changing || languageState || refreshing || innerWidth !== measuredWidth || innerHeight !== measuredHeight || header.getBoundingClientRect().height !== measuredHeader) return;
        locallyActive = self.isActive;
        requested = self.progress;
        const target = presentation(requested, presented, duration).time;
        hero.dataset.targetTime = target.toFixed(3);
        seeker?.request(Math.min(duration, Math.round(target * CONFIG.fps) / CONFIG.fps));
        schedule();
        notifyFrame();
      }
    });
    seeker = createSeeker(video, seekPresented, () => mobilePlayback.active);
    video.addEventListener('loadeddata', loaded, { once: true });
    video.addEventListener('error', failed);
    const src=phone.matches ? CONFIG.media.mobile : CONFIG.media.desktop;
    if(!restoring || video.getAttribute('src')!==src){video.src=src;video.load();}
    else if(video.readyState>=2)loaded();
    timer = setTimeout(() => { if (!ready) finish('failed'); }, phone.matches ? 8000 : CONFIG.timeout);
    notify();
    ScrollTrigger.refresh();
    window.Stage?.lenis?.resize();
    if (restoring) {
      const restore = () => {
        const y = reading?.element.isConnected
          ? reading.element.getBoundingClientRect().top + scrollY - reading.top
          : trigger.start + layoutProgress * (trigger.end - trigger.start);
        window.Stage?.lenis?.scrollTo(y, { immediate: true }); scrollTo({ top:y, behavior:'instant' }); ScrollTrigger.update();
      };
      // Services and Process finish their 100–180ms resize rebuilds before restoring a later section.
      if (reading) { clearTimeout(readingTimer); readingTimer = setTimeout(restore, 220); } else restore();
    }
  }
  actions.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (link?.hash !== '#contact') return;
    event.preventDefault();
    finish('static');
    const target = document.getElementById('contact');
    if (!target) return;
    history.pushState(null, '', '#contact');
    const destination = target.getBoundingClientRect().top + scrollY;
    window.Stage?.lenis?.scrollTo(destination, { immediate: true });
    window.scrollTo({ top: destination, behavior: 'instant' });
    target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  });
  if (window.gsap?.quickTo && matchMedia('(hover: hover) and (pointer: fine)').matches && !reduced.matches) {
    gsap.set(hero, { '--intro-px': 0, '--intro-py': 0 });
    pointerX = gsap.quickTo(hero, '--intro-px', { duration: .7, ease: 'power2.out' });
    pointerY = gsap.quickTo(hero, '--intro-py', { duration: .7, ease: 'power2.out' });
    hero.addEventListener('pointermove', event => {
      if (disabled || hero.dataset.intro !== 'active') return;
      const box = hero.getBoundingClientRect();
      pointerX(Math.max(-1, Math.min(1, (event.clientX - box.left) / box.width * 2 - 1)));
      pointerY(Math.max(-1, Math.min(1, (event.clientY - box.top) / box.height * 2 - 1)));
    }, { passive: true });
    hero.addEventListener('pointerleave', () => { if (!disabled) { pointerX(0); pointerY(0); } });
  }
  reduced.addEventListener('change', () => { if (reduced.matches) finish('static'); });
  window.addEventListener('pageshow', event => { if (event.persisted) finish('static'); });
  window.addEventListener('hashchange', () => { if (location.hash && location.hash !== '#top') finish('static'); });
  function applyHeroLayout() {
      if(window.SiteI18n?.changing)return;
      const preserved=languageState;languageState=null;
      if (disabled) {
        if (hero.dataset.intro === 'layout' && measure() && !reduced.matches) {
          disabled = false; ready = false; presented = video.currentTime || 0; lastVisualTarget = -1;
          layer.classList.remove('video-ready'); start(true, layoutReading);
          layoutReading = null;
        }
        return;
      }
      if (!trigger) return;
      const active = preserved?.active ?? locallyActive, progress = preserved?.progress ?? requested;
      if (!measure()) { layoutProgress = progress; hero.classList.add('hero-layout-static'); finish('layout'); return; }
      refreshing=true;
      ScrollTrigger.refresh();
      const src = phone.matches ? CONFIG.media.mobile : CONFIG.media.desktop;
      if (video.getAttribute('src') !== src) {
        seeker?.destroy(); ready = false;
        seeker = createSeeker(video, seekPresented, () => mobilePlayback.active);
        video.addEventListener('loadeddata', loaded, { once:true });
        video.src = src; video.load();
      }
      if (active) {
        const y = trigger.start + progress * (trigger.end - trigger.start);
        window.Stage?.lenis?.scrollTo(y, { immediate:true }); scrollTo({ top:y, behavior:'instant' });
      }
      refreshing=false;ScrollTrigger.update();
  }
  function resizeHero() {
    if(window.SiteI18n?.changing)return;
    clearTimeout(resizeTimer);
    resizeTimer=setTimeout(applyHeroLayout,100);
  }
  document.addEventListener('site:languagewillchange',event=>{
    clearTimeout(resizeTimer);
    if(!disabled && trigger){languageState??={active:locallyActive,progress:requested};if(languageState.active)event.detail.sceneOwned=true;}
    else if(disabled && hero.dataset.intro==='layout') {
      const box=chapter.getBoundingClientRect();
      if(box.bottom>header.getBoundingClientRect().height && box.top<innerHeight)event.detail.sceneOwned=true;
    }
  });
  document.addEventListener('site:languagelayout',applyHeroLayout);
  const rememberReading = () => {
    if (window.SiteI18n?.changing || !disabled || hero.dataset.intro !== 'layout' || innerWidth !== measuredWidth || innerHeight !== measuredHeight) return;
    const top = window.SiteLayout?.headerHeight ?? header.getBoundingClientRect().height;
    if (chapter.getBoundingClientRect().bottom > top) { layoutReading = null; return; }
    const element = document.elementFromPoint(innerWidth / 2, Math.min(innerHeight - 1, top + 16))?.closest('section');
    if (element && !hero.contains(element)) layoutReading = { element, top:element.getBoundingClientRect().top };
  };
  window.addEventListener('scroll', rememberReading, { passive:true });
  const sizeObserver = new ResizeObserver(resizeHero);
  sizeObserver.observe(header);
  sizeObserver.observe(copy);
  sizeObserver.observe(actions);
  document.fonts?.ready.then(resizeHero);
  phone.addEventListener('change', resizeHero);
  document.addEventListener('site:layoutchange', resizeHero);
  window.addEventListener('resize', resizeHero, { passive: true });
  // A new gesture takes precedence over the pending orientation anchor correction.
  for (const type of ['pointerdown', 'wheel']) window.addEventListener(type, () => clearTimeout(readingTimer), { passive:true });
  // Let browser restoration and the existing anchor handler settle before adding travel.
  requestAnimationFrame(() => requestAnimationFrame(() => start()));
})();
