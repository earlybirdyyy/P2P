/* Progressive enhancement only: all content is readable before animation starts. */
(() => {
  'use strict';
  const root=document.querySelector('.about-page main');
  if(!root||!window.gsap||!window.ScrollTrigger)return;
  gsap.registerPlugin(ScrollTrigger);
  const media=gsap.matchMedia();
  media.add('(prefers-reduced-motion: no-preference)',()=>{
    const context=gsap.context(()=>{
      root.querySelectorAll('[data-about-reveal]').forEach(el=>{
        gsap.fromTo(el,{opacity:.55,y:18},{opacity:1,y:0,duration:.55,ease:'power2.out',clearProps:'opacity,transform',scrollTrigger:{trigger:el,start:'top 96%',once:true}});
      });
      const reasons=[...root.querySelectorAll('[data-about-reason]')];
      reasons.forEach((el,index)=>{
        const activate=()=>{
          reasons.forEach(item=>item.classList.toggle('is-current',item===el));
          gsap.to('.about-datum>svg',{rotation:index*15,duration:.45,ease:'power2.out',overwrite:true});
        };
        ScrollTrigger.create({trigger:el,start:'top 65%',end:'bottom 40%',onEnter:activate,onEnterBack:activate});
      });
    },root);
    return()=>{context.revert();root.querySelectorAll('.is-current').forEach(el=>el.classList.remove('is-current'));};
  });
  const refresh=()=>{if(!window.SiteI18n?.changing)ScrollTrigger.refresh();};
  document.fonts.ready.then(refresh);
  document.addEventListener('site:languagelayout',refresh);
  document.addEventListener('site:layoutchange',refresh);
  window.addEventListener('pagehide',()=>{
    media.revert();
    document.removeEventListener('site:languagelayout',refresh);
    document.removeEventListener('site:layoutchange',refresh);
  },{once:true});
})();
