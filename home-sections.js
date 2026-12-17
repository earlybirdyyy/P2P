/* Animate UI roles: selection, disclosure, feedback and continuity; powered by the existing GSAP. */
(() => {
  'use strict';
  const root=document.querySelector('.home-content');
  if(!root)return;
  const messengerShortcut=document.querySelector('.messenger-shortcut');
  if(messengerShortcut&&'IntersectionObserver' in window){
    const hero=document.querySelector('.mountain-chapter'),contact=root.querySelector('#contact'),footer=document.querySelector('.home-footer');
    const visible=new Set([hero]);
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){if(entry.isIntersecting)visible.add(entry.target);else visible.delete(entry.target);}
      messengerShortcut.hidden=visible.size>0;
    });
    [hero,contact,footer].forEach(section=>observer.observe(section));
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const live=!!(window.gsap&&window.ScrollTrigger);
  const motion={swap:.28,enter:.55,stagger:.08,disclosure:.25,shift:16};
  const header=document.querySelector('.header');
  const headerOffset=()=>['sticky','fixed'].includes(getComputedStyle(header).position)?header.offsetHeight+16:24;
  const measureHeader=()=>{if(!window.SiteI18n?.changing)root.style.setProperty('--hp-header-offset',headerOffset()+'px');};
  measureHeader();
  window.addEventListener('resize',measureHeader,{passive:true});
  document.querySelector('.corporate-hero').addEventListener('mountainintrochange',measureHeader);
  const resize=()=>{if(window.SiteI18n?.changing)return;window.Stage?.lenis?.resize();if(live)ScrollTrigger.refresh();};
  let refreshTimer;
  const scheduleRefresh=()=>{if(window.SiteI18n?.changing)return;clearTimeout(refreshTimer);refreshTimer=setTimeout(resize,150);};
  const jumpTo=y=>window.Stage?.lenis?Stage.lenis.scrollTo(y,{immediate:true}):window.scrollTo({top:y,behavior:'instant'});
  document.addEventListener('site:languagewillchange',()=>{
    clearTimeout(refreshTimer);
  });
  document.addEventListener('site:languagelayout',()=>{
    measureHeader();resize();
  });
  // Pin spacing is finalized after fonts. Keep incoming section links on their target.
  let interacted=false;
  ['wheel','touchstart','pointerdown','keydown'].forEach(type=>window.addEventListener(type,()=>{interacted=true;},{once:true,passive:true}));
  const restoreAnchor=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(interacted||!location.hash)return;
    let target;try{target=document.getElementById(decodeURIComponent(location.hash.slice(1)));}catch{return;}
    if(!target||!root.contains(target))return;
    resize();jumpTo(Math.max(0,target.getBoundingClientRect().top+scrollY-headerOffset()));
  }));
  if(document.readyState==='complete')document.fonts.ready.then(restoreAnchor);
  else window.addEventListener('load',()=>document.fonts.ready.then(restoreAnchor),{once:true});
  // Purpose choices stay useful without the animation libraries.
  const purposeOptions=root.querySelector('.purpose-options');
  const purposeButtons=[...root.querySelectorAll('.purpose-option')];
  const answers=[...root.querySelectorAll('.purpose-answer')];
  root.querySelector('.purpose-answers').setAttribute('aria-live','polite');
  purposeButtons.forEach((button,i)=>button.addEventListener('click',()=>{
    const wasHidden=answers[i].hidden;
    purposeButtons.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
    answers.forEach((answer,j)=>{answer.hidden=j!==i;});
    if(getComputedStyle(purposeOptions).flexWrap==='nowrap'){
      purposeOptions.style.setProperty('--purpose-end-space',`${Math.max(0,purposeOptions.clientWidth-purposeButtons[purposeButtons.length-1].offsetWidth)}px`);
      const left=button.getBoundingClientRect().left-purposeOptions.getBoundingClientRect().left+purposeOptions.scrollLeft;
      purposeOptions.scrollTo({left,behavior:reduced.matches?'instant':'smooth'});
    }
    if(live&&!reduced.matches&&wasHidden)gsap.fromTo(answers[i],{opacity:0,y:8},{opacity:1,y:0,duration:motion.swap,ease:'power2.out',clearProps:'opacity,transform',overwrite:true});
    scheduleRefresh();
  }));
  answers.forEach((answer,i)=>{answer.hidden=i!==0;});
  // Native details semantics are preserved. Retarget height on fast repeated presses.
  root.querySelectorAll('.hp-disclosure').forEach(details=>{
    const summary=details.querySelector('summary');
    let targetOpen=details.open,animation=null;
    summary.addEventListener('click',event=>{
      if(!live||reduced.matches){animation?.kill();animation=null;details.style.removeProperty('height');details.style.removeProperty('overflow');targetOpen=details.open;return;}
      event.preventDefault();
      const start=details.getBoundingClientRect().height;
      targetOpen=!targetOpen;
      animation?.kill();
      details.style.height='auto';details.open=true;
      const end=targetOpen?details.getBoundingClientRect().height:summary.getBoundingClientRect().height;
      animation=gsap.fromTo(details,{height:start},{height:end,duration:motion.disclosure,ease:'power2.out',overwrite:true,onComplete:()=>{
        details.open=targetOpen;details.style.removeProperty('height');details.style.removeProperty('overflow');scheduleRefresh();
      }});
      details.style.overflow='hidden';
    });
    details.addEventListener('toggle',()=>{if(!animation?.isActive()){targetOpen=details.open;scheduleRefresh();}});
    document.addEventListener('site:languagewillchange',()=>{
      if(!animation?.isActive())return;
      animation.kill();animation=null;details.open=targetOpen;
      details.style.removeProperty('height');details.style.removeProperty('overflow');
    });
    reduced.addEventListener('change',()=>{
      if(!reduced.matches)return;
      animation?.kill();animation=null;details.open=targetOpen;
      details.style.removeProperty('height');details.style.removeProperty('overflow');resize();
    });
  });
  if(!live)return;
  gsap.registerPlugin(ScrollTrigger);
  const media=gsap.matchMedia();
  media.add('(prefers-reduced-motion: no-preference)',()=>{
    root.classList.add('hp-motion');
    root.querySelectorAll('[data-enter]').forEach(el=>gsap.from(el,{y:motion.shift,opacity:0,duration:motion.enter,ease:'power2.out',clearProps:'opacity,transform',scrollTrigger:{trigger:el,start:'top 91%',once:true}}));
    root.querySelectorAll('.work-image').forEach(el=>{
      const phone=matchMedia('(max-width:767px)').matches;
      gsap.from(el,{...(phone?{}:{clipPath:'inset(8% 0 0 0)'}),opacity:.4,y:phone?8:16,duration:phone ? .4 : .6,ease:'power2.out',clearProps:'opacity,transform,clipPath',scrollTrigger:{trigger:el,start:'top 92%',once:true}});
    });
    const workMedia=gsap.matchMedia();
    workMedia.add('(min-width:768px)',()=>{
      gsap.fromTo('.work-photo-1',{y:12},{y:-12,ease:'none',scrollTrigger:{trigger:'.work-gallery',start:'top bottom',end:'bottom top',scrub:.35},clearProps:'transform'});
    });
    return()=>{
      workMedia.revert();root.classList.remove('hp-motion');
    };
  });
  reduced.addEventListener('change',()=>{
    if(!reduced.matches)return;
    gsap.killTweensOf(root.querySelectorAll('*'));
    gsap.set(root.querySelectorAll('.atlas-copy>*,[data-enter],.work-image,.work-photo-1'),{clearProps:'opacity,transform,clipPath'});
    gsap.set(root.querySelectorAll('[data-art-part],[data-work-layer]'),{clearProps:'opacity'});
    gsap.set(root.querySelectorAll('[data-art-part="boundary"]>path'),{clearProps:'strokeDasharray,strokeDashoffset'});
    requestAnimationFrame(resize);
  });
  document.fonts.ready.then(scheduleRefresh);
  // Images reserve their dimensions; their downloads do not change trigger geometry.
  window.addEventListener('resize',scheduleRefresh,{passive:true});
})();
