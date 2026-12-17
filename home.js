(() => {
  'use strict';
  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);
  const mm = gsap.matchMedia();
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    // Keep photo and ridge aligned; only the lettering moves between them.
    const hero = document.querySelector('.corporate-hero');
    const view = hero.querySelector('.mountain-view');
    const title = hero.querySelector('.mountain-scroll .mountain-title');
    const chapter = hero.closest('.mountain-chapter');
    const depthStart = () => chapter?.classList.contains('intro-enabled')
      ? chapter.offsetTop + chapter.offsetHeight - hero.offsetHeight - document.querySelector('.header').offsetHeight
      : hero.getBoundingClientRect().top + scrollY;
    const depth = gsap.timeline({scrollTrigger:{trigger:hero,start:depthStart,end:()=>depthStart()+hero.offsetHeight,scrub:.45,invalidateOnRefresh:true}});
    depth.to('.mountain-scroll',{y:32,scale:1.035,ease:'none'},0)
      .to(title,{y:-48,ease:'none'},0)
      .to('.mountain-light',{opacity:.25,ease:'none'},0);
    const resetDepth = () => {
      if (hero.dataset.intro !== 'active') return;
      depth.scrollTrigger.getTween()?.progress(1);
      depth.progress(0);
    };
    hero.addEventListener('mountainintrochange', resetDepth);
    // Pointer motion is event-driven and settles to rest; no perpetual render loop.
    const pointer = gsap.matchMedia();
    pointer.add('(hover: hover) and (pointer: fine)', () => {
      const options={duration:.65,ease:'power2.out'};
      const reset=()=>{
        if(hero.dataset.intro === 'active'){
          gsap.killTweensOf(view);gsap.killTweensOf(title,'x');
          gsap.set(view,{rotationX:0,rotationY:0,x:0,y:0});gsap.set(title,{x:0});
        }else{gsap.to(view,{rotationX:0,rotationY:0,x:0,y:0,...options,overwrite:'auto'});gsap.to(title,{x:0,...options,overwrite:'auto'})}
      };
      const move=event=>{
        if(hero.dataset.intro === 'active'){reset();return;}
        const box=hero.getBoundingClientRect();
        const x=Math.max(-1,Math.min(1,((event.clientX-box.left)/box.width-.5)*2));
        const y=Math.max(-1,Math.min(1,((event.clientY-box.top)/box.height-.5)*2));
        gsap.to(view,{rotationX:-y*.7,rotationY:x*1.1,x:x*5,y:y*4,...options,overwrite:'auto'});
        gsap.to(title,{x:-x*18,...options,overwrite:'auto'});
      };
      hero.addEventListener('pointermove',move,{passive:true});
      hero.addEventListener('pointerleave',reset);
      hero.addEventListener('mountainintrochange',reset);
      return ()=>{hero.removeEventListener('pointermove',move);hero.removeEventListener('pointerleave',reset);hero.removeEventListener('mountainintrochange',reset)};
    });
    return () => {pointer.revert();hero.removeEventListener('mountainintrochange',resetDepth)};
  });
  document.fonts.ready.then(()=>ScrollTrigger.refresh());
})();
