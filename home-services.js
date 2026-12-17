/* One selection model for scroll chapters, previews and keyboard navigation. */
(() => {
 'use strict';
 const clamp=value=>Math.max(0,Math.min(1,value));
 const chapterAt=progress=>Math.round(clamp(progress)*3);
 const chapterProgress=index=>Math.max(0,Math.min(3,index))/3;
 if(typeof module==='object'&&module.exports){module.exports={chapterAt,chapterProgress};return;}
 const section=document.querySelector('.hp-services');if(!section)return;
 const atlas=section.querySelector('.atlas'),stage=section.querySelector('.service-stage');
 const tabs=[...section.querySelectorAll('.atlas-tab')],panels=[...atlas.querySelectorAll('.atlas-panel')];
 const previous=atlas.querySelector('.atlas-prev'),next=atlas.querySelector('.atlas-next');
 const previews=atlas.querySelector('.service-previews'),fill=section.querySelector('.atlas-track span');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),desktop=matchMedia('(min-width:1024px) and (min-height:600px)');
 const live=!!(window.gsap&&window.ScrollTrigger);
 let selected=-1,timeline=null,trigger=null,reading=false,readingPositions=[],readingTweens=[],readingFrame=0,resizeTimer=0,changing=false,resetting=false,refreshing=false,savedProgress=null,stopped=false;
 const offset=()=>Math.ceil(document.querySelector('.header').getBoundingClientRect().height)+20;
 const moveTo=y=>{
  if(window.Stage?.lenis)Stage.lenis.scrollTo(y,{immediate:reduced.matches,duration:.65});
  else scrollTo({top:y,behavior:reduced.matches?'instant':'smooth'});
 };
 const previewButtons=Array.from({length:3},()=>{
  const button=document.createElement('button');button.type='button';button.className='service-preview';
  previews.append(button);button.addEventListener('click',()=>navigate(Number(button.dataset.chapter)));return button;
 });
 function updatePreviews(){
  tabs.map((_,i)=>i).filter(i=>i!==selected).forEach((i,slot)=>{
   const button=previewButtons[slot],image=tabs[i].querySelector('template').content.querySelector('img').cloneNode(true);
   const previousChildren=[...button.children].filter(child=>!child.classList.contains('service-preview-ghost')).map(child=>child.cloneNode(true));
   if(live)gsap.killTweensOf([...button.children]);
   image.alt='';image.removeAttribute('data-i18n-alt');image.sizes='64px';image.loading='lazy';
   const media=document.createElement('span');media.className='service-preview-media';media.setAttribute('aria-hidden','true');media.append(image);
   const label=tabs[i].querySelector('.atlas-tab-label').cloneNode(true);label.className='service-preview-label';
   label.querySelector('span:last-child').remove();
   // The existing rich template needs its decorative arrow slot for localization parity.
   const arrow=document.createElement('span');arrow.className='service-preview-arrow';arrow.setAttribute('aria-hidden','true');arrow.textContent='↗';arrow.dataset.i18nInvariant='Decorative direction';
   const arrowSlot=tabs[i].querySelector('.atlas-tab-label>span:last-child').cloneNode(true);arrowSlot.hidden=true;label.append(arrowSlot);
   button.dataset.chapter=String(i);button.setAttribute('aria-controls',panels[i].id);button.replaceChildren(media,label,arrow);
   if(live&&!reduced.matches&&!stopped&&previousChildren.length){
    const current=[...button.children],ghost=document.createElement('span');ghost.className='service-preview-ghost';ghost.setAttribute('aria-hidden','true');ghost.append(...previousChildren);button.append(ghost);
    gsap.fromTo(current,{opacity:0},{opacity:1,duration:.24,ease:'power2.out',clearProps:'opacity'});
    gsap.to(ghost,{opacity:0,duration:.24,ease:'power2.out',onComplete:()=>ghost.remove()});
   }
  });
  window.SiteI18n?.apply(previews);
 }
 function select(index,force=false){
  if(index===selected&&!force)return;
  if(!reading&&panels[selected]?.contains(document.activeElement))tabs[index].focus({preventScroll:true});
  selected=index;atlas.dataset.category=String(index);
  panels.forEach((panel,i)=>{panel.dataset.active=String(i===index);panel.inert=!reading&&i!==index;panel.setAttribute('aria-hidden',String(!reading&&i!==index));panel.setAttribute('role',reading?'region':'tabpanel');});
  tabs.forEach((tab,i)=>{tab.setAttribute('role',reading?'button':'tab');tab.setAttribute(reading?'aria-pressed':'aria-selected',String(i===index));tab.removeAttribute(reading?'aria-selected':'aria-pressed');tab.tabIndex=reading||i===index?0:-1;});
  section.querySelector('.atlas-tabs').setAttribute('role',reading?'group':'tablist');
  previous.disabled=index===0;next.disabled=index===3;
  if(!trigger)fill.style.transform=`scaleY(${index/3})`;
  updatePreviews();
 }
 function synchronize(){
  if(changing||resetting||refreshing||stopped||!timeline)return;
  const progress=timeline.progress();section.dataset.presentedProgress=progress.toFixed(5);fill.style.transform=`scaleY(${progress})`;select(chapterAt(progress));
 }
 function navigate(index){
  index=Math.max(0,Math.min(3,index));
  if(trigger){moveTo(trigger.start+(trigger.end-trigger.start)*chapterProgress(index));return;}
  if(reading)moveTo(readingPositions[index]-offset());
 }
 tabs.forEach((tab,index)=>{
  tab.setAttribute('role','tab');tab.addEventListener('click',()=>navigate(index));
  tab.addEventListener('keydown',event=>{
   const keys={ArrowRight:(index+1)%4,ArrowDown:(index+1)%4,ArrowLeft:(index+3)%4,ArrowUp:(index+3)%4,Home:0,End:3};
   if(keys[event.key]===undefined)return;event.preventDefault();navigate(keys[event.key]);tabs[keys[event.key]].focus({preventScroll:true});
  });
 });
 section.querySelector('.atlas-tabs').setAttribute('role','tablist');
 panels.forEach(panel=>{panel.hidden=false;panel.setAttribute('role','tabpanel');});
 previous.addEventListener('click',()=>navigate(selected-1));next.addEventListener('click',()=>navigate(selected+1));
 atlas.classList.add('is-interactive');section.classList.add('service-ready');
 const hashIndex=()=>panels.findIndex(panel=>'#'+panel.id===location.hash);
 select(Math.max(0,hashIndex()));
 if(live){
  let refreshFocus=null;
  // ScrollTrigger temporarily reparents pins during any scene's geometry refresh.
  ScrollTrigger.addEventListener('refreshInit',()=>{refreshing=true;refreshFocus=stage.contains(document.activeElement)?document.activeElement:null;});
  ScrollTrigger.addEventListener('refresh',()=>{refreshing=false;if(refreshFocus?.isConnected&&!stopped)refreshFocus.focus({preventScroll:true});refreshFocus=null;measureReading();updateReading();synchronize();});
 }
 function measureReading(){if(reading)readingPositions=panels.map(panel=>panel.getBoundingClientRect().top+scrollY);}
 function updateReading(){
  if(!reading||changing||resetting||refreshing||stopped)return;
  const line=scrollY+offset()+Math.max(0,innerHeight-offset())*.3;
  const index=readingPositions.reduce((current,top,i)=>top<=line?i:current,0);
  select(index);
  const progress=clamp((line-readingPositions[0])/(readingPositions[3]-readingPositions[0]));
  fill.style.transform=`scaleY(${progress})`;section.dataset.presentedProgress=progress.toFixed(5);
 }
 window.addEventListener('scroll',()=>{if(!reading||readingFrame)return;readingFrame=requestAnimationFrame(()=>{readingFrame=0;updateReading();});},{passive:true});
 function clearPin(){
  resetting=true;
  reading=false;cancelAnimationFrame(readingFrame);readingFrame=0;
  readingTweens.forEach(tween=>{tween.scrollTrigger?.kill();tween.kill();});readingTweens=[];
  trigger?.kill();trigger=null;timeline?.kill();timeline=null;section.classList.remove('service-pinned');
  section.classList.remove('service-reading');
  if(live)gsap.set(panels.flatMap(panel=>[panel,panel.querySelector('.atlas-copy'),...panel.querySelectorAll('.atlas-copy>*,.atlas-services li,.atlas-figure,.service-feature-image')]),{clearProps:'opacity,transform,clipPath,visibility,zIndex'});
  fill.style.transform=`scaleY(${selected/3})`;
  resetting=false;
 }
 function setup(){
  if(stopped||changing)return;
  const focused=document.activeElement;
  const restoreFocus=()=>{if(focused!==document.body&&focused?.isConnected&&!focused.closest('[inert]')&&document.activeElement!==focused)focused.focus({preventScroll:true});};
  const before=stage.getBoundingClientRect();
  const previousMode=section.dataset.scrollMode;
  const preserve=savedProgress??(trigger?.isActive?timeline.progress():previousMode&&before.top<innerHeight&&before.bottom>offset()?chapterProgress(selected):null);
  clearPin();
  // Content fit, not screen width alone, decides whether the complete chapter can pin.
  const height=stage.getBoundingClientRect().height;
  if(!live||reduced.matches||!desktop.matches||height>innerHeight-offset()-16){
   reading=true;section.dataset.scrollMode='reading';section.classList.add('service-reading');select(selected,true);measureReading();
   if(live&&!reduced.matches)readingTweens=panels.map(panel=>gsap.fromTo(panel.querySelector('.atlas-figure'),{opacity:.7,y:12},{opacity:1,y:0,ease:'none',scrollTrigger:{trigger:panel,start:'top 94%',end:'top 60%',scrub:.25}}));
   window.Stage?.lenis?.resize();
   if(preserve!==null&&previousMode==='pinned'){const y=readingPositions[Math.round(preserve*3)]-offset();window.Stage?.lenis?.scrollTo(y,{immediate:true});scrollTo({top:y,behavior:'instant'});}
   updateReading();restoreFocus();return;
  }
  section.dataset.scrollMode='pinned';section.classList.add('service-pinned');
  gsap.registerPlugin(ScrollTrigger);
  gsap.set(panels,{opacity:0,zIndex:index=>index+1});gsap.set(panels[0],{opacity:1});
  timeline=gsap.timeline({paused:true,onUpdate:synchronize});
  for(let i=1;i<4;i++){
   const start=i-.78;
   // An opaque previous frame supports the incoming dissolve in either direction.
   timeline.to(panels[i],{opacity:1,duration:.56,ease:'sine.inOut'},start)
    .to(panels[i-1].querySelector('.atlas-copy'),{y:-6,opacity:.15,duration:.06,ease:'power2.out'},start+.24)
    .fromTo(panels[i].querySelector('.service-feature-image'),{yPercent:1},{yPercent:0,duration:.56,ease:'sine.inOut'},start)
    .fromTo(panels[i].querySelector('.atlas-copy'),{y:8,opacity:0},{y:0,opacity:1,duration:.18,ease:'power2.out'},start+.24);
  }
  timeline.to({}, {duration:.22},2.78);
  trigger=ScrollTrigger.create({id:'home-service-chapters',trigger:stage,start:()=>`top top+=${offset()}`,end:()=>'+='+Math.round(innerHeight*2.1),pin:stage,pinSpacing:true,invalidateOnRefresh:true,animation:timeline,scrub:.32});
  // Animation-backed triggers may defer their first measurement to the next frame.
  trigger.refresh();
  if(preserve!==null){
   const y=trigger.start+(trigger.end-trigger.start)*preserve;
   window.Stage?.lenis?.scrollTo(y,{immediate:true});scrollTo({top:y,behavior:'instant'});ScrollTrigger.update();
   trigger.getTween()?.progress(1);
  }
  timeline.progress(trigger.progress);select(chapterAt(trigger.progress),true);synchronize();
  if(preserve===null&&hashIndex()>=0)requestAnimationFrame(()=>navigate(hashIndex()));
  window.Stage?.lenis?.resize();
  restoreFocus();
 }
 const schedule=()=>{
  resetting=true;clearTimeout(resizeTimer);
  resizeTimer=setTimeout(()=>{
   setup();
   section.dispatchEvent(new Event('services:layout'));
  },180);
 };
 window.addEventListener('resize',schedule,{passive:true});reduced.addEventListener('change',setup);
 window.addEventListener('hashchange',()=>{const index=hashIndex();if(index>=0)navigate(index);});
 document.addEventListener('site:languagewillchange',event=>{changing=true;savedProgress=trigger?.isActive?timeline.progress():null;trigger?.getTween()?.pause();if(trigger?.isActive)event.detail.sceneOwned=true;clearTimeout(resizeTimer);});
 document.addEventListener('site:languagelayout',()=>{
  changing=false;setup();
  savedProgress=null;
 });
 // Warm the four existing images before the first pinned transition, not at page load.
 if('IntersectionObserver'in window){const observer=new IntersectionObserver(entries=>{if(!entries.some(entry=>entry.isIntersecting))return;panels.forEach(panel=>{panel.querySelector('img').loading='eager';});observer.disconnect();},{rootMargin:'100% 0px'});observer.observe(section);}
 document.fonts.ready.then(setup);
 window.addEventListener('load',schedule,{once:true});
 window.addEventListener('pagehide',()=>{stopped=true;clearTimeout(resizeTimer);clearPin();});
 window.addEventListener('pageshow',event=>{if(event.persisted){stopped=false;setup();}});
})();
