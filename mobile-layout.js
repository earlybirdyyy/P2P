(() => {
  'use strict';
  const header = document.querySelector('[data-site-header]');
  if (!header) return;
  const toggle = header.querySelector('.site-menu-toggle');
  const label = toggle.querySelector('.site-menu-label');
  const navigation = header.querySelector('nav');
  const compactQuery = matchMedia('(max-width: 767px), (max-width: 1023px) and (max-height: 500px)');
  const message=(key,fallback)=>window.SiteI18n?.has(key)?SiteI18n.t(key):fallback;
  const updateLabel=()=>{const open=toggle.getAttribute('aria-expanded')==='true';label.dataset.i18nKey=open?'shared.menu.close':'shared.menu.open';label.textContent=message(label.dataset.i18nKey,open?'Close':'Menu');};
  label.setAttribute('data-i18n-dynamic','menu');
  // Small viewport units stay steady when mobile browser controls show and hide.
  const viewport = document.createElement('div');
  viewport.setAttribute('aria-hidden', 'true');
  viewport.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100svh;visibility:hidden;pointer-events:none';
  document.body.append(viewport);
  let headerHeight = 0;
  let availableHeight = 0;
  let compact = compactQuery.matches;
  let frame = 0;
  let toneFrame = 0;
  let visibilityFrame=0,lastScroll=Math.max(0,scrollY),direction=0,directionStart=lastScroll;
  function showHeader(){header.classList.remove('site-header-hidden');}
  function updateHeaderVisibility(){
    visibilityFrame=0;
    // Clamp elastic overscroll so the top/bottom bounce cannot reverse the header.
    const y=Math.max(0,Math.min(scrollY,document.documentElement.scrollHeight-innerHeight));
    const delta=y-lastScroll,nextDirection=Math.sign(delta);
    if(nextDirection&&nextDirection!==direction){direction=nextDirection;directionStart=lastScroll;}
    lastScroll=y;
    if(y<=headerHeight||header.classList.contains('site-nav-open')||header.querySelector(':focus-visible'))return showHeader();
    if(Math.abs(y-directionStart)>=12)header.classList.toggle('site-header-hidden',direction>0);
  }
  function scheduleHeaderVisibility(){if(!visibilityFrame)visibilityFrame=requestAnimationFrame(updateHeaderVisibility);}
  function resetHeaderVisibility(){lastScroll=Math.max(0,scrollY);direction=0;directionStart=lastScroll;showHeader();}
  header.addEventListener('focusin',showHeader);
  addEventListener('scroll',scheduleHeaderVisibility,{passive:true});
  addEventListener('pageshow',resetHeaderVisibility);
  addEventListener('resize',resetHeaderVisibility,{passive:true});
  const slideLinks=[...navigation.querySelectorAll('a')].filter(link=>['index.html','services.html','works.html','about.html','index.html#contact'].includes(link.getAttribute('href')));
  const slide=document.createElement('span');slide.className='site-nav-slide';slide.setAttribute('aria-hidden','true');navigation.append(slide);navigation.classList.add('has-nav-slide');
  slideLinks.forEach(link=>link.classList.add('nav-slide-link'));
  let slideFrame=0,hoveredLink=null;
  const selectedLink=()=>slideLinks.find(link=>link.getAttribute('aria-current')==='page')||null;
  function updateSlide(activatedLink){
    slideFrame=0;
    const focusedLink=slideLinks.find(link=>link===document.activeElement&&link.matches(':focus-visible'));
    const target=activatedLink||(!compactQuery.matches&&(hoveredLink||focusedLink))||selectedLink();
    const box=target?.getBoundingClientRect(),navBox=navigation.getBoundingClientRect();
    const visible=box&&box.width>0&&box.height>0&&getComputedStyle(navigation).display!=='none'&&!(compactQuery.matches&&target.classList.contains('nav-contact'));
    slideLinks.forEach(link=>link.classList.toggle('is-slide-target',!!visible&&link===target));
    slide.style.opacity=visible?'1':'0';
    if(!visible)return;
    slide.style.width=box.width+'px';slide.style.height=box.height+'px';
    slide.style.transform=`translate(${box.left-navBox.left+navigation.scrollLeft-navigation.clientLeft}px,${box.top-navBox.top+navigation.scrollTop-navigation.clientTop}px)`;
  }
  function scheduleSlide(){if(!slideFrame)slideFrame=requestAnimationFrame(()=>updateSlide());}
  function syncContactSelection(){
    // Contact is an existing homepage anchor, so its hash is the active-state source.
    if(!location.pathname.endsWith('/')&&!location.pathname.endsWith('/index.html'))return;
    const contact=location.hash==='#contact';
    slideLinks.filter(link=>['index.html','index.html#contact'].includes(link.getAttribute('href'))).forEach(link=>{
      if((link.getAttribute('href')==='index.html#contact')===contact)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
    });
    hoveredLink=null;scheduleSlide();
  }
  slideLinks.forEach(link=>{
    link.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch'&&!compactQuery.matches){hoveredLink=link;scheduleSlide();}});
    link.addEventListener('click',event=>{
      if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      updateSlide(link);
    });
  });
  document.addEventListener('click',event=>{
    // The hero's Contact handoff uses pushState, which does not emit hashchange.
    if(event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey&&event.target.closest('a')?.hash==='#contact')setTimeout(syncContactSelection,0);
  });
  navigation.addEventListener('pointerleave',()=>{hoveredLink=null;scheduleSlide();});
  navigation.addEventListener('focusin',()=>{hoveredLink=null;scheduleSlide();});
  navigation.addEventListener('focusout',scheduleSlide);
  navigation.addEventListener('scroll',scheduleSlide,{passive:true});
  addEventListener('hashchange',syncContactSelection);
  addEventListener('pageshow',()=>{hoveredLink=null;syncContactSelection();scheduleSlide();});
  document.addEventListener('site:languagelayout',scheduleSlide);
  addEventListener('resize',scheduleSlide,{passive:true});
  new MutationObserver(scheduleSlide).observe(header,{attributes:true,attributeFilter:['class']});
  new MutationObserver(scheduleSlide).observe(navigation,{subtree:true,attributes:true,attributeFilter:['aria-current']});
  const slideObserver=new ResizeObserver(scheduleSlide);slideObserver.observe(navigation);slideLinks.forEach(link=>slideObserver.observe(link));
  document.fonts?.ready.then(scheduleSlide);syncContactSelection();scheduleSlide();

  function updateSurfaceTone() {
    toneFrame = 0;
    // A paused cinematic film declares its frame tone; CSS backgrounds cannot describe its pixels.
    if (header.dataset.mediaTone) { header.dataset.surfaceTone = header.dataset.mediaTone; return; }
    // Highlights uses a light opening film, then switches to its dark project film.
    if (header.classList.contains('works-header') && document.documentElement.classList.contains('enhanced')) {
      header.dataset.surfaceTone = header.classList.contains('on-dark') ? 'dark' : 'light';
      return;
    }
    const box = header.getBoundingClientRect();
    const x = Math.min(innerWidth - 1, Math.max(0, box.left + box.width / 2));
    const y = Math.min(innerHeight - 1, Math.max(0, box.top + box.height / 2));
    const beneath = document.elementsFromPoint(x, y).find(element => !header.contains(element));
    if (!beneath) return;
    let surface = beneath;
    while (surface) {
      const color = getComputedStyle(surface).backgroundColor.match(/[\d.]+/g)?.map(Number);
      if (color?.length >= 3 && (color.length < 4 || color[3] > .5)) {
        const [red, green, blue] = color;
        header.dataset.surfaceTone = (red * .2126 + green * .7152 + blue * .0722) > 150 ? 'light' : 'dark';
        return;
      }
      surface = surface.parentElement;
    }
  }

  function scheduleSurfaceTone() {
    if (!toneFrame) toneFrame = requestAnimationFrame(updateSurfaceTone);
  }

  window.SiteLayout = Object.freeze({
    get compact() { return compact; },
    get headerHeight() { return headerHeight; },
    get availableHeight() { return availableHeight; }
  });

  function closeMenu(returnFocus = false) {
    const wasOpen = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', 'false');
    header.classList.remove('site-nav-open');
    updateLabel();
    if (wasOpen && returnFocus) toggle.focus({preventScroll:true});
  }

  function measure() {
    frame = 0;
    if(window.SiteI18n?.changing)return;
    const nextCompact = compactQuery.matches;
    const nextHeader = Math.round(header.getBoundingClientRect().height * 100) / 100;
    const nextAvailable = Math.max(1, Math.round(viewport.getBoundingClientRect().height - nextHeader));
    if (nextCompact === compact && nextHeader === headerHeight && nextAvailable === availableHeight) return;
    if (compact !== nextCompact) closeMenu();
    compact = nextCompact;
    headerHeight = nextHeader;
    availableHeight = nextAvailable;
    document.documentElement.style.setProperty('--site-header-height', `${headerHeight}px`);
    document.dispatchEvent(new CustomEvent('site:layoutchange', {
      detail: { compact, headerHeight, availableHeight }
    }));
  }

  function scheduleMeasure() {
    if (!frame) frame = requestAnimationFrame(measure);
    scheduleSurfaceTone();
  }

  toggle.addEventListener('click', () => {
    if (toggle.getAttribute('aria-expanded') === 'true') return closeMenu(true);
    toggle.setAttribute('aria-expanded', 'true');
    header.classList.add('site-nav-open');
    showHeader();
    updateLabel();
  });
  navigation.addEventListener('click', event => {
    if (event.target.closest('a')) closeMenu();
  });
  document.addEventListener('pointerdown', event => {
    if (!header.contains(event.target)) closeMenu();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      event.preventDefault();
      closeMenu(true);
    }
  });
  document.documentElement.classList.add('site-layout-ready');
  updateLabel();
  document.addEventListener('site:languagechange',updateLabel);
  document.addEventListener('site:languagelayout',measure);
  measure();
  updateSurfaceTone();
  addEventListener('scroll', scheduleSurfaceTone, { passive: true });
  addEventListener('resize', scheduleMeasure, { passive: true });
  compactQuery.addEventListener('change', scheduleMeasure);
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(scheduleMeasure);
    observer.observe(header);
    observer.observe(viewport);
  }
  document.fonts?.ready.then(scheduleMeasure);
  if (header.classList.contains('works-header')) {
    new MutationObserver(scheduleSurfaceTone).observe(header, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(scheduleSurfaceTone).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }
})();
