/* Shared native scrolling controls. The brand ring rotates independently of its arrow. */
(() => {
 'use strict';
 const root=document.documentElement,reduced=matchMedia('(prefers-reduced-motion:reduce)'),controls=[];
 let frame=0,serial=0,refreshPicker=()=>{};
 const text=(key,fallback,params)=>window.SiteI18n?.has(key)?SiteI18n.t(key,params):fallback;
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;refreshPicker();controls.forEach(update);});};
 function motion(c){
  if(!c.spin)return;c.spin.playbackRate=c.hover?1.35:1;
  if(reduced.matches||c.dragging||!c.visible||document.hidden)c.spin.pause();else if(c.spin.playState!=='running')c.spin.play();
 }
 function surface(c){
  if(c.page){c.node.classList.add('on-dark');return;}
  let e=c.source;
  while(e){const n=getComputedStyle(e).backgroundColor.match(/[\d.]+/g)?.map(Number);if(n?.length>=3&&(n.length<4||n[3]>.5)){c.node.classList.toggle('on-dark',n[0]*.2126+n[1]*.7152+n[2]*.0722<145);c.node.style.setProperty('--logo-surface',`rgb(${n.slice(0,3).join(' ')})`);return;}e=e.parentElement;}
  c.node.classList.remove('on-dark');
 }
 function measure(c){
  return c.page?Math.max(0,root.scrollHeight-innerHeight):Math.max(0,c.axis==='x'?c.source.scrollWidth-c.source.clientWidth:c.source.scrollHeight-c.source.clientHeight);
 }
 function update(c){
  const s=c.source,b=s.getBoundingClientRect(),style=getComputedStyle(s),menu=document.querySelector('[data-site-header].site-nav-open');
  const active=measure(c)>2&&(c.page||(/auto|scroll/.test(c.axis==='x'?style.overflowX:style.overflowY)&&b.width>0&&b.height>0));
  c.node.hidden=!active;
  if(!c.page)s.classList.toggle('logo-scroll-source-'+c.axis,active);
  if(c.purpose)s.classList.toggle('has-logo-scroll',active);
  let visible=active&&getComputedStyle(c.node).display!=='none'&&(!menu||menu.contains(c.node));
  if(c.axis==='y'&&!c.page){
   const header=document.querySelector('[data-site-header]'),top=Math.max(8,b.top+4,header?header.getBoundingClientRect().bottom+4:0),bottom=Math.min(innerHeight-8,b.bottom-4);
   visible=visible&&bottom-top>=64&&b.left<innerWidth&&b.right>0;
   Object.assign(c.node.style,{left:`${b.right-32}px`,top:`${top}px`,height:`${Math.max(0,bottom-top)}px`});
  }else if(!c.page){const box=c.node.getBoundingClientRect();visible=visible&&box.bottom>0&&box.top<innerHeight&&box.width>0;}
  if(c.axis==='y')c.node.style.visibility=visible?'visible':'hidden';
  c.visible=visible;
  const max=measure(c),position=c.page?scrollY:c.axis==='x'?s.scrollLeft:s.scrollTop,value=max?Math.min(100,Math.max(0,position/max*100)):0;
  if(!c.dragging)c.input.value=String(value);
  c.node.style.setProperty('--logo-progress',value/100);
  c.input.setAttribute('aria-label',text(c.key,c.label));
  const percent=Math.round(value);c.input.setAttribute('aria-valuetext',text('shared.scroll.percent',percent+'% scrolled',{percent}));
  surface(c);motion(c);
 }
 function attach(source,{axis='x',page=false,key,label,host,before,purpose=false,owner}={}){
  const node=document.createElement('div');node.className=`logo-scroll logo-scroll-${axis}${page?' logo-page-scroll':''}${purpose?' purpose-scroll':''}`;
  owner=owner||source.id||'logo-region-'+(++serial);node.dataset.owner=owner;
  node.innerHTML=`<div class="logo-scroll-rail" aria-hidden="true"><span class="logo-scroll-fill"></span><span class="logo-scroll-logo"><img class="logo-scroll-ring${purpose?' purpose-scroll-ring':''}" src="assets/brand/scroll-ring.svg" alt=""><img class="logo-scroll-arrow${purpose?' purpose-scroll-arrow':''}" src="assets/brand/scroll-arrow.svg" alt=""></span></div><input type="range" min="0" max="100" step="0.1" value="0" data-lenis-prevent>`;
  const input=node.querySelector('input');input.setAttribute('data-i18n-aria-label',key);
  if(!page){source.dataset.logoScrollOwner=owner;if(!source.id)source.id=owner;input.setAttribute('aria-controls',source.id);}
  if(axis==='y'&&!page){source.style.setProperty('--logo-original-padding',getComputedStyle(source).paddingRight);source.setAttribute('data-lenis-prevent','');}
  if(host)host.insertBefore(node,before||null);else if(page)document.body.append(node);else if(axis==='x')source.after(node);else (source.closest('[data-site-header]')||document.body).append(node);
  const spin=node.querySelector('.logo-scroll-ring').animate?.([{transform:'rotate(0deg)'},{transform:'rotate(360deg)'}],{duration:18000,iterations:Infinity});
  const c={source,node,input,axis,page,key,label,spin,purpose,dragging:false,visible:false,hover:false};controls.push(c);
  input.addEventListener('input',()=>{
   const position=measure(c)*Number(input.value)/100;
   if(page){const detail={top:position,handled:false};dispatchEvent(new CustomEvent('site:scrollrequest',{detail}));if(!detail.handled){if(window.Stage?.lenis)Stage.lenis.scrollTo(position,{immediate:true,force:true});else scrollTo({top:position,behavior:'instant'});}}
   else source.scrollTo({...axis==='x'?{left:position}:{top:position},behavior:'instant'});
   schedule();
  });
  input.addEventListener('pointerdown',()=>{c.dragging=true;source.classList.add('logo-scroll-dragging');motion(c);});
  input.addEventListener('focus',()=>{if(axis==='x')source.classList.add('logo-scroll-dragging');});
  input.addEventListener('blur',()=>{if(!c.dragging)source.classList.remove('logo-scroll-dragging');schedule();});
  node.addEventListener('pointerenter',()=>{c.hover=true;motion(c);});node.addEventListener('pointerleave',()=>{c.hover=false;motion(c);});
  if(!page){source.addEventListener('scroll',schedule,{passive:true});source.addEventListener('input',schedule);new ResizeObserver(schedule).observe(source);const observer=new MutationObserver(schedule);observer.observe(source,{attributes:true,attributeFilter:['style','hidden']});if(source.parentElement)observer.observe(source.parentElement,{attributes:true,attributeFilter:['class','style','hidden']});}
  update(c);return c;
 }
 function projectPicker(select){
  const button=document.createElement('button'),panel=document.createElement('div'),list=document.createElement('div');
  button.type='button';button.className='project-picker-toggle';button.setAttribute('aria-haspopup','listbox');button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls','project-picker-list');button.dataset.i18nAriaLabel='works.navigation.choose';button.dataset.i18nInvariant='Selected project location and collection number';
  panel.className='project-picker-panel';panel.hidden=true;
  list.id='project-picker-list';list.className='project-picker-list';list.tabIndex=0;list.setAttribute('role','listbox');list.dataset.i18nAriaLabel='works.navigation.choose';
  const options=[...select.options].map((option,i)=>{const item=document.createElement('div');item.id='project-picker-option-'+i;item.setAttribute('role','option');item.dataset.i18nInvariant='Project location and collection number';item.textContent=option.textContent;item.addEventListener('click',()=>choose(i));list.append(item);return item;});
  panel.append(list);document.body.append(panel);select.after(button);
  const rail=attach(list,{axis:'y',owner:'highlights-project-list',key:'works.navigation.choose',label:'Choose a project',host:panel});
  rail.node.classList.add('project-picker-scroll');select.classList.add('project-native-select');
  let active=0,search='',searchTime=0;
  const close=(restore=false)=>{panel.hidden=true;button.setAttribute('aria-expanded','false');if(restore)button.focus({preventScroll:true});schedule();};
  const focusOption=index=>{const available=options.map((_,i)=>i).filter(i=>!select.options[i].disabled&&!select.options[i].hidden);if(!available.length)return;const direction=index<active?-1:1;active=available.includes(index)?index:direction<0?available.filter(i=>i<=index).at(-1)??available[0]:available.find(i=>i>=index)??available.at(-1);list.setAttribute('aria-activedescendant',options[active].id);options.forEach((item,i)=>item.classList.toggle('is-focused',i===active));const item=options[active];if(item.offsetTop<list.scrollTop)list.scrollTop=item.offsetTop;else if(item.offsetTop+item.offsetHeight>list.scrollTop+list.clientHeight)list.scrollTop=item.offsetTop+item.offsetHeight-list.clientHeight;};
  function choose(index){if(select.options[index].disabled||select.options[index].hidden)return;select.value=select.options[index].value;close(true);select.dispatchEvent(new Event('change',{bubbles:true}));schedule();}
  const position=()=>{
   const b=button.getBoundingClientRect(),header=document.querySelector('[data-site-header]').getBoundingClientRect(),top=Math.max(8,header.bottom+8);
   const mobileAtlas=button.closest('.atlas-navigation')&&matchMedia('(max-width:767px), (max-width:1023px) and (max-height:500px)').matches;
   const below=mobileAtlas&&innerHeight-b.bottom-16>b.top-top-8;
   const height=Math.min(320,Math.max(96,below?innerHeight-b.bottom-16:b.top-top-8)),width=Math.min(Math.max(240,b.width+32),innerWidth-48);
   for(const [key,value] of Object.entries({width:width+'px',left:Math.max(8,Math.min(b.left,innerWidth-40-width))+'px',top:(below?b.bottom+8:Math.max(top,b.top-height-8))+'px'}))if(panel.style[key]!==value)panel.style[key]=value;
   if(list.style.maxHeight!==height+'px')list.style.maxHeight=height+'px';
  };
  const open=()=>{position();panel.hidden=false;button.setAttribute('aria-expanded','true');focusOption(select.selectedIndex);list.focus({preventScroll:true});schedule();};
  refreshPicker=()=>{const selected=select.selectedOptions[0]?.textContent||'';if(button.textContent!==selected)button.textContent=selected;button.setAttribute('aria-label',text('works.navigation.choose','Choose a project'));list.setAttribute('aria-label',text('works.navigation.choose','Choose a project'));options.forEach((item,i)=>{item.hidden=select.options[i].hidden||select.options[i].disabled;if(item.textContent!==select.options[i].textContent)item.textContent=select.options[i].textContent;item.setAttribute('aria-selected',String(i===select.selectedIndex));});if(!panel.hidden){if(getComputedStyle(button).visibility==='hidden'||button.closest('[inert]'))close();else position();}};
  button.addEventListener('click',()=>panel.hidden?open():close());
  button.addEventListener('keydown',event=>{if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();open();if(event.key==='Home')focusOption(0);if(event.key==='End')focusOption(options.length-1);}});
  list.addEventListener('keydown',event=>{const index=event.key==='ArrowDown'?active+1:event.key==='ArrowUp'?active-1:event.key==='Home'?0:event.key==='End'?options.length-1:null;if(index!==null){event.preventDefault();focusOption(index);return;}if(event.key==='Enter'||event.key===' '){event.preventDefault();choose(active);return;}if(event.key.length===1&&!event.ctrlKey&&!event.metaKey){search=performance.now()-searchTime<700?search+event.key:event.key;searchTime=performance.now();const found=options.findIndex((item,i)=>!select.options[i].disabled&&!select.options[i].hidden&&item.textContent.replace(/^\d+\.\s*/,'').toLocaleLowerCase().startsWith(search.toLocaleLowerCase()));if(found>=0)focusOption(found);}});
  document.addEventListener('keydown',event=>{if(panel.hidden)return;if(event.key==='Escape'){event.preventDefault();close(true);}else if(event.key==='Tab')close(true);});
  document.addEventListener('pointerdown',event=>{if(!panel.hidden&&!panel.contains(event.target)&&!button.contains(event.target))close();});
  select.addEventListener('change',schedule);select.addEventListener('atlas:refresh',schedule);refreshPicker();
 }
 const release=()=>{controls.forEach(c=>{c.dragging=false;if(document.activeElement!==c.input)c.source.classList.remove('logo-scroll-dragging');});schedule();};
 addEventListener('pointerup',release);addEventListener('pointercancel',release);addEventListener('blur',release);
 addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule,{passive:true});addEventListener('pageshow',schedule);addEventListener('load',schedule);
 document.addEventListener('site:languagechange',schedule);document.addEventListener('site:languagelayout',schedule);document.addEventListener('visibilitychange',()=>controls.forEach(motion));reduced.addEventListener('change',()=>controls.forEach(motion));
 // Reserve the page rail before deferred scene controllers measure their layouts.
 attach(root,{page:true,axis:'y',owner:'page',key:'shared.scroll.page',label:'Scroll this page'});root.classList.add('logo-page-ready');
 new ResizeObserver(schedule).observe(document.body);document.fonts.ready.then(schedule);
 const initialize=()=>{
  const choices=document.querySelector('.purpose-options');if(choices)attach(choices,{purpose:true,owner:'purpose-options',key:'home.purpose.scroll',label:'Scroll survey choices'});
  const services=document.querySelector('.atlas-tabs');if(services)attach(services,{owner:'atlas-tabs',key:'shared.scroll.services',label:'Scroll services',host:document.querySelector('.atlas-controls'),before:document.querySelector('.atlas-next')?.closest('.morph-arrow-slot')||document.querySelector('.atlas-next')});
  const projects=document.querySelector('.field-track');if(projects)attach(projects,{owner:'field-track',key:'shared.scroll.projects',label:'Scroll project photos',host:document.querySelector('.field-controls'),before:document.querySelector('.field-controls output')});
  const nav=document.querySelector('#site-navigation');if(nav)attach(nav,{axis:'y',owner:'site-navigation',key:'shared.scroll.menu',label:'Scroll navigation links'});
  document.querySelectorAll('.service-family-body').forEach(source=>attach(source,{axis:'y',key:'shared.scroll.details',label:'Scroll service details'}));
  document.querySelectorAll('textarea').forEach(source=>attach(source,{axis:'y',key:source.id==='inquiry-summary'?'shared.scroll.summary':'shared.scroll.description',label:source.id==='inquiry-summary'?'Scroll request summary':'Scroll project description'}));
  const projectSelect=document.querySelector('#project-select');if(projectSelect)projectPicker(projectSelect);
  schedule();
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initialize,{once:true});else initialize();
})();
