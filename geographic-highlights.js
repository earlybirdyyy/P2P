/* One selection owner; SVG paths, camera, labels, markers and scale share WGS84. */
(() => {
 'use strict';
 const root=document.documentElement,projects=window.AtlasProjects,geo=window.AtlasGeo,data=window.AtlasGeography,d3=window.d3,i18n=window.SiteI18n;
 const $=s=>document.querySelector(s),svg=$('.atlas-geography'),region=$('.atlas-map-region'),gallery=$('.atlas-photo-gallery'),content=$('.atlas-content'),select=$('#project-select'),province=$('#atlas-province'),service=$('#atlas-service');
 if(!projects?.length||!window.AtlasProjectLocations||!geo||!data?.barangays||!d3||!i18n){const status=$('#atlas-map-status');if(status){status.dataset.i18n='atlas.map.failed';status.textContent=i18n?.t('atlas.map.failed')||'The geographic map is unavailable. All project photographs and details remain below.';}return;}
 const t=(key,params)=>i18n.t(key,params),NS='http://www.w3.org/2000/svg',motion=matchMedia('(prefers-reduced-motion: reduce)'),abort=new AbortController(),signal=abort.signal;
 const on=(node,event,fn,options={})=>node.addEventListener(event,fn,{...options,signal});
 const node=(tag,attrs={},parent)=>{const el=document.createElementNS(NS,tag);for(const [k,v]of Object.entries(attrs))el.setAttribute(k,v);if(parent)parent.append(el);return el;};
 let active=0,visible=projects.map((_,i)=>i),revision=0,raf=0,resizeFrame=0,travel=false,width=800,height=700,camera={k:1,x:0,y:0},base,current,path,lightPhoto=0,lightOrigin=null,pan=null;
 let groupNodes=[],animations=[],previousSize=null,finishCamera=null,lastBoundary=null,pendingSelection=false,photoActive=0,photoFrame=0,galleryFrame=0,galleryWidth=0;
 const compact=matchMedia('(max-width:767px)');
 const mobileLayout=matchMedia('(max-width:767px), (max-width:1023px) and (max-height:500px)');
 function placeNavigation(){
  const navigation=$('.atlas-navigation');
  if(mobileLayout.matches)region.before(navigation);else $('.atlas-right-column').append(navigation);
 }
 const factIcons={
  'home.purpose-answer-0.relocation-survey':'assets/services/icons/relocation.svg',
  'home.purpose-answer-1.subdivision-survey':'assets/services/icons/subdivision.svg',
  'home.purpose-answer-2.consolidation-survey':'assets/services/icons/consolidation.svg',
  'works.maopi-daraga.segregation-survey':'assets/services/icons/subdivision.svg',
  'works.project.lotPlan':'assets/project-icons/lot-plan.png',
  'works.project.monumentation':'assets/project-icons/boundary.png'
 };
 const nearbyCache=new Map();
 const feature=(level,code)=>data[level].features.find(f=>f.properties.psgc===code);
 const locate=p=>{const result=geo.validateProject(p,data);return result.errors.length?null:geo.locationFor(p);};
 const projected=p=>{const xy=base(p);return [xy[0]*camera.k+camera.x,xy[1]*camera.k+camera.y];};
 const fromHash=()=>{try{return projects.findIndex(p=>p.id===decodeURIComponent(location.hash.slice(1)));}catch{return -1;}};
 function dynamic(el,key,params={},english=false){el.dataset.i18nDynamic='atlas';el.dataset.i18nKey=key;el.dataset.i18nParams=JSON.stringify(params);el.textContent=i18n.t(key,params,english?'en':i18n.language);}
 function cancel(){revision++;cancelAnimationFrame(raf);raf=0;finishCamera?.(false);finishCamera=null;animations.forEach(a=>a.cancel());animations=[];content.classList.remove('is-arriving');travel=false;pendingSelection=false;$('.atlas-place-labels').style.opacity='1';if(gallery.dataset.project&&gallery.dataset.project!==projects[active].id){photos();text();}}
 function visibleOptions(){[...select.options].forEach((o,i)=>{o.hidden=!visible.includes(i);o.disabled=o.hidden;});select.dispatchEvent(new Event('atlas:refresh'));}
 function nav(){select.value=String(active);$('.project-previous').disabled=visible.indexOf(active)<=0;$('.project-next').disabled=visible.indexOf(active)>=visible.length-1;select.dispatchEvent(new Event('atlas:refresh'));}
 function breadcrumbs(p,list){
  const crumbs=[p.location.region,p.location.province,p.location.municipality,p.location.barangay];
  list.replaceChildren(...crumbs.filter(Boolean).map((place,index)=>{const li=document.createElement('li');li.textContent=place.trim();li.lang='en';li.dataset.i18nInvariant='Sourced administrative place name';if(index===crumbs.length-1)li.setAttribute('aria-current','location');return li;}));
 }
 function projectInfo(p,card){
  const find=s=>card.querySelector(s),point=locate(p),validation=geo.validateProject(p,data);
  dynamic(find('.atlas-province'),p.provinceKey);dynamic(find('h2'),p.titleKey,{},true);
  find('.atlas-location-note').hidden=Boolean(point)&&!validation.warnings.length;
  if(!point)dynamic(find('.atlas-location-note'),'atlas.location.unverified');
  if(validation.warnings.length)dynamic(find('.atlas-location-note'),'atlas.location.boundaryWarning');
  for(const [key,items] of [['services',p.services],['deliverables',p.deliverables]]){
   const ul=find('.atlas-'+key);ul.replaceChildren(...items.map(item=>{const li=document.createElement('li'),icon=new Image(),label=document.createElement('span');icon.className='atlas-fact-icon';icon.src=factIcons[item.key];icon.alt='';icon.width=24;icon.height=24;label.dataset.i18n=item.key;label.textContent=t(item.key);li.append(icon,label);return li;}));
  }
 }
 function reservePagination(){
  // Measure Matanag in the current layout so shorter projects cannot lift the navigation.
  const reference=projects[1];
  for(const selector of ['.atlas-heading','.atlas-info-card']){
   const original=$(selector),copy=original.cloneNode(true),w=original.getBoundingClientRect().width;if(!w)continue;
   copy.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));copy.inert=true;copy.setAttribute('aria-hidden','true');
   Object.assign(copy.style,{position:'absolute',left:'0',top:'0',width:w+'px',minHeight:'0',visibility:'hidden',pointerEvents:'none'});
   if(selector==='.atlas-heading')breadcrumbs(reference,copy.querySelector('.atlas-breadcrumb ol'));else projectInfo(reference,copy);
   document.body.append(copy);original.style.minHeight=copy.getBoundingClientRect().height+'px';copy.remove();
  }
 }
 function text(){
  const p=projects[active];projectInfo(p,$('.atlas-info-card'));breadcrumbs(p,$('.atlas-breadcrumb ol'));
  $('.atlas-counter').textContent=String(active+1).padStart(2,'0')+' / '+projects.length;
  reservePagination();
  photoLabels();
  groupNodes.forEach(({el,indices})=>{const params=indices.length>1?{count:indices.length,place:projects[indices[0]].location.barangay}:{number:indices[0]+1,project:projects[indices[0]].title};dynamic(el.querySelector('title'),indices.length>1?'atlas.marker.group':'atlas.marker.choose',params);});
  const level=$('.atlas-view-level');dynamic(level,level.dataset.i18nKey||'atlas.map.regional');
  dynamic($('.atlas-announcement'),'atlas.announcement',{number:active+1,total:projects.length,project:p.title});
  if($('.atlas-lightbox').open)lightboxText();
 }
 function photoLabels(){const p=projects[active];gallery.querySelectorAll('button').forEach((button,i)=>{const selected=i===photoActive;button.classList.toggle('is-active',selected);button.setAttribute('aria-pressed',String(selected));dynamic(button.querySelector('.sr-only'),selected||compact.matches?'atlas.photos.open':'atlas.photos.select',{number:i+1,project:p.title});button.querySelector('img').alt=t(p.photos[i].altKey);});}
 function sizePhotos(){
  const cards=[...gallery.children],w=gallery.clientWidth;if(cards.length!==3||!w)return;
  const inset=14,available=Math.max(0,w-24-cards.length*inset),cap=Math.max(180,innerHeight*.78);
  const widths=cards.map((_,i)=>compact.matches?w*.9:inset+available*(i===photoActive?3.4:1)/5.4);
  const ratioFor=im=>(im.naturalWidth||Number(im.getAttribute('width')))/(im.naturalHeight||Number(im.getAttribute('height')));
  const heights=cards.map((card,i)=>Math.max(44,Math.min((widths[i]-inset)/ratioFor(card.querySelector('img')),cap)+inset));
  const height=compact.matches?heights[photoActive]:Math.min(cap,...cards.map(card=>(available*3.4/5.4)/ratioFor(card.querySelector('img'))))+inset;gallery.style.height=height.toFixed(2)+'px';
  const reference=projects[1].photos[0];gallery.style.minHeight=compact.matches?Math.max(44,Math.min((w*.9-inset)/(reference.width/reference.height),cap)+inset).toFixed(2)+'px':'0px';
  cards.forEach((card,i)=>{const h=compact.matches?Math.min(heights[i],height):height,im=card.querySelector('img');card.style.height=h.toFixed(2)+'px';im.style.width=(compact.matches?Math.min(widths[i]-inset,(h-inset)*ratioFor(im)):(h-inset)*ratioFor(im)).toFixed(2)+'px';im.style.height=compact.matches?'auto':(h-inset).toFixed(2)+'px';});
 }
 function schedulePhotos(){cancelAnimationFrame(galleryFrame);galleryFrame=requestAnimationFrame(sizePhotos);}
 function selectPhoto(index,scroll=false){photoActive=index;photoLabels();sizePhotos();if(scroll&&compact.matches)gallery.scrollTo({left:gallery.children[index].offsetLeft,behavior:motion.matches?'instant':'smooth'});}
 function photos(){
  const p=projects[active];cancelAnimationFrame(photoFrame);photoActive=0;gallery.replaceChildren();gallery.dataset.project=p.id;
  p.photos.forEach((photo,i)=>{
   const button=document.createElement('button');button.type='button';button.className='atlas-photo';
   const image=new Image();image.width=photo.width;image.height=photo.height;image.decoding='async';image.src=photo.src;image.alt=t(photo.altKey);image.dataset.i18nAlt=photo.altKey;
   const label=document.createElement('span');label.className='sr-only';dynamic(label,'atlas.photos.open',{number:i+1,project:p.title});
   const number=document.createElement('span');number.className='atlas-photo-index';number.setAttribute('aria-hidden','true');number.dataset.i18nInvariant='Photograph number';number.textContent='0'+(i+1);
   const error=document.createElement('span');error.className='atlas-photo-error';error.dataset.i18n='atlas.photos.failed';error.textContent=t('atlas.photos.failed');error.hidden=true;
   image.addEventListener('load',schedulePhotos,{once:true});
   image.addEventListener('error',()=>{error.hidden=false;image.style.visibility='hidden';schedulePhotos();},{once:true});
   button.append(image,label,number,error);
   // Layout-only pointer enters must not override a keyboard selection.
   button.addEventListener('pointermove',event=>{if(event.pointerType==='mouse'&&!compact.matches&&photoActive!==i)selectPhoto(i);});
   button.addEventListener('focus',()=>{if(!compact.matches&&button.matches(':focus-visible'))selectPhoto(i);});
   button.addEventListener('click',()=>{if(!compact.matches&&photoActive!==i){selectPhoto(i);return;}selectPhoto(i);openPhoto(i,button);});
   button.addEventListener('keydown',event=>{const next=event.key==='ArrowRight'?(i+1)%3:event.key==='ArrowLeft'?(i+2)%3:event.key==='Home'?0:event.key==='End'?2:null;if(next===null)return;event.preventDefault();selectPhoto(next,true);gallery.children[next].focus({preventScroll:true});});gallery.append(button);
  });
  gallery.scrollLeft=0;photoLabels();sizePhotos();
 }
 function markers(){
  const host=$('.atlas-markers');host.replaceChildren();groupNodes=[];const groups=new Map();
  visible.forEach(index=>{const point=locate(projects[index]);if(!point)return;const key=point.coordinates.join(',');if(!groups.has(key))groups.set(key,{point,indices:[]});groups.get(key).indices.push(index);});
  for(const group of groups.values()){
   const el=node('g',{role:'button',tabindex:'0','aria-labelledby':'atlas-marker-'+group.indices[0]},host);node('title',{id:'atlas-marker-'+group.indices[0]},el);const hit=node('circle',{r:23,fill:'transparent',stroke:'none'},el);
   // Source ring center (1064,719) and arrow tip (1383,332), relative to the shared (574,312) viewBox.
   const ring=node('image',{href:'assets/brand/scroll-ring.svg',x:-490,y:-407,width:900,height:930,class:'atlas-marker-ring'},el);
   const arrow=node('image',{href:'assets/brand/scroll-arrow.svg',x:-809,y:-20,width:900,height:930,transform:`rotate(135) scale(${30/930})`,class:'atlas-marker-arrow'},el);
   if(group.indices.length>1){const count=node('text',{x:17,y:21,class:'atlas-marker-count','aria-hidden':'true','data-i18n-invariant':'Number of projects at one barangay reference'},el);count.textContent=group.indices.length;}
   const activate=()=>{const i=group.indices.includes(active)?group.indices[(group.indices.indexOf(active)+1)%group.indices.length]:group.indices[0];choose(i,{history:true});};
   el.addEventListener('click',event=>{event.stopPropagation();activate();});el.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();activate();}});
   groupNodes.push({...group,el,ring,arrow,hit});
  }
 }
 function renderPaths(){
  const create=(level,selector)=>{const host=$(selector);host.replaceChildren();for(const f of data[level].features){const el=node('path',{d:path(f),'data-psgc':f.properties.psgc},host);if(level==='barangays')el.dataset.municipality=f.properties.municipalityCode;}};
  create('provinces','.atlas-provinces');create('municipalities','.atlas-municipalities');create('barangays','.atlas-barangays');
 }
 function mapLabels(){
  const host=$('.atlas-place-labels');host.replaceChildren();const p=projects[active],point=locate(p),selected=point?feature('barangays',p.psgc.barangay):null,occupied=[];
  let list=data.provinces.features.map(f=>({feature:f,type:'province'}));
  if(camera.k>2)list=data.municipalities.features.map(f=>({feature:f,type:'municipality'}));
  if(camera.k>7&&selected){if(!nearbyCache.has(p.psgc.barangay))nearbyCache.set(p.psgc.barangay,geo.neighbors(selected,data.barangays.features,10));list=[{feature:selected,type:'selected'},...nearbyCache.get(p.psgc.barangay).map(n=>({feature:n.feature,type:'barangay'}))];}
  for(const item of list){
   const f=item.feature,point=item.type==='selected'?locate(p).coordinates:d3.geoCentroid(f),xy=projected(point);
   if(xy[0]<24||xy[0]>width-24||xy[1]<145||xy[1]>height-85)continue;
   const label=f.properties.name,box={x:xy[0]-label.length*3.5,y:xy[1]-8,w:label.length*7,h:20};
   const markerOverlap=groupNodes.some(g=>{const m=projected(g.point.coordinates);return Math.abs(m[0]-xy[0])<box.w/2+24&&Math.abs(m[1]-xy[1])<38;});
   if(item.type==='selected'||markerOverlap){xy[1]+=xy[1]>height-140?-44:45;box.y=xy[1]-8;}
   if(item.type==='selected'){xy[0]=Math.max(box.w/2+12,Math.min(width-box.w/2-12,xy[0]));box.x=xy[0]-box.w/2;}
   if(box.x<12||box.x+box.w>width-12||box.y+box.h>height-70)continue;
   if(occupied.some(b=>box.x<b.x+b.w+8&&box.x+box.w>b.x-8&&box.y<b.y+b.h+5&&box.y+box.h>b.y-5))continue;
   occupied.push(box);const el=node('text',{x:xy[0],y:xy[1],'text-anchor':'middle',class:item.type==='selected'?'is-selected':item.type==='province'?'is-province':'','data-i18n-invariant':'Sourced geographic place name'},host);el.textContent=label;
  }
 }
 function paint({labels=true}={}){
  $('.atlas-world').setAttribute('transform',`translate(${camera.x},${camera.y}) scale(${camera.k})`);
  current=d3.geoMercator().scale(base.scale()*camera.k).translate([base.translate()[0]*camera.k+camera.x,base.translate()[1]*camera.k+camera.y]);
  svg.dataset.scale=current.scale();svg.dataset.translate=JSON.stringify(current.translate());
  const localCode=projects[active].psgc.barangay,point=locate(projects[active]);
  svg.dataset.local=String(Boolean(point)&&camera.k>7);
  $('.atlas-barangays').style.display=camera.k>3?'':'none';$('.atlas-municipalities').style.display=camera.k>1.3?'':'none';
  if(lastBoundary!==localCode){const selected=feature('barangays',localCode);if(selected&&!nearbyCache.has(localCode))nearbyCache.set(localCode,geo.neighbors(selected,data.barangays.features,10));const nearby=new Set((nearbyCache.get(localCode)||[]).map(n=>n.feature.properties.psgc));$('.atlas-barangays').querySelectorAll('path').forEach(el=>{el.classList.toggle('is-selected',el.dataset.psgc===localCode);el.classList.toggle('is-nearby',nearby.has(el.dataset.psgc));});$('.atlas-municipalities').querySelectorAll('path').forEach(el=>el.classList.toggle('is-context',el.dataset.psgc===projects[active].psgc.municipality));lastBoundary=localCode;}
  for(const g of groupNodes){const xy=projected(g.point.coordinates),isActive=g.indices.includes(active);g.el.setAttribute('transform',`translate(${xy[0]},${xy[1]})`);g.el.classList.toggle('is-active',isActive);g.el.setAttribute('aria-pressed',String(isActive));g.el.style.display=xy[0]<-25||xy[0]>width+25||xy[1]<-25||xy[1]>height+25?'none':'';g.ring.setAttribute('transform',`scale(${(isActive?38:28)/930})`);}
  const connector=$('.atlas-connector');
  if(point&&width>=450){const xy=projected(point.coordinates);connector.hidden=false;connector.setAttribute('d',xy[0]>=0&&xy[0]<=width&&xy[1]>=85&&xy[1]<height-50?`M${xy[0]},${xy[1]} L${Math.min(width-35,xy[0]+50)},${Math.max(88,xy[1]-28)} H${width-8}`:'');}else connector.setAttribute('d','');
  const scale=geo.scaleFor(current,width,height-28),distance=$('.atlas-distance');distance.setAttribute('transform',`translate(24,${height-58})`);distance.querySelector('path').setAttribute('d',`M0,-4 V0 H${scale.pixels} V-4`);const scaleText=distance.querySelector('text');scaleText.setAttribute('x',0);scaleText.setAttribute('y',-10);scaleText.dataset.i18nInvariant='Projection-derived kilometre scale';scaleText.textContent=scale.km+' km';
  $('.atlas-north').setAttribute('transform',`translate(${width-25},${height-72})`);
  if(labels)mapLabels();
 }
 function fit(f,padding=.73){const b=path.bounds(f),bw=b[1][0]-b[0][0],bh=b[1][1]-b[0][1],k=Math.max(1,Math.min(1800,padding*width/bw,padding*(height-210)/bh));return {k,x:width/2-k*(b[0][0]+b[1][0])/2,y:(height+60)/2-k*(b[0][1]+b[1][1])/2};}
 function targetFor(p){return fit((locate(p)&&feature('barangays',p.psgc.barangay))||feature('municipalities',p.psgc.municipality)||data.provinces);}
 function nameView(overview=false){const p=projects[active],point=locate(p);overview=overview||!p.psgc.municipality;$('.atlas-view-name').textContent=overview?'Bicol Region':point?p.location.barangay:p.location.municipality;dynamic($('.atlas-view-level'),overview?'atlas.map.regional':point?'atlas.map.local':'atlas.map.municipal');}
 function cameraTo(target,token,instant=false){
  if(instant||motion.matches){camera=target;paint();return Promise.resolve(true);}
  const source=camera,view=c=>[(width/2-c.x)/c.k,(height/2-c.y)/c.k,width/c.k];
  const interpolate=d3.interpolateZoom(view(source),view(target)),duration=Math.min(1600,Math.max(900,Math.abs(interpolate.duration))),start=performance.now();travel=true;$('.atlas-place-labels').style.opacity='0';
  return new Promise(resolve=>{finishCamera=resolve;const tick=now=>{if(token!==revision){resolve(false);return;}const progress=Math.min(1,(now-start)/duration),v=interpolate(d3.easeCubicInOut(progress)),k=width/v[2];camera={k,x:width/2-v[0]*k,y:height/2-v[1]*k};paint({labels:false});if(progress<1)raf=requestAnimationFrame(tick);else{raf=0;travel=false;finishCamera=null;camera=target;paint();$('.atlas-place-labels').style.opacity='1';resolve(true);}};raf=requestAnimationFrame(tick);});
 }
 function animateCards(enter=true){if(motion.matches)return;const items=[...gallery.children,$('.atlas-info-card')];animations=items.map((el,i)=>el.animate(enter?[{opacity:0,transform:'translateY(15px)'},{opacity:1,transform:'translateY(0)'}]:[{opacity:1},{opacity:0}],{duration:enter?400:220,delay:enter?i*65:0,easing:'cubic-bezier(.22,1,.36,1)',fill:enter?'backwards':'forwards'}));}
 async function choose(index,{history=false,instant=false,overview=false}={}){
  if(!projects[index])return;
  cancel();const token=revision;const changed=index!==active;active=index;pendingSelection=true;$('.atlas-workspace').dataset.project=projects[index].id;
  if(!visible.includes(index)){province.value='';service.value='';visible=projects.map((_,i)=>i);visibleOptions();}
  content.hidden=false;$('.atlas-empty').hidden=true;
  if(history&&location.hash!=='#'+projects[index].id)window.history.pushState(null,'','#'+projects[index].id);
  nav();markers();text();nameView(overview);
  if(changed&&!instant&&!motion.matches){animateCards(false);await new Promise(resolve=>setTimeout(resolve,220));if(token!==revision)return;content.classList.add('is-arriving');animations.forEach(a=>a.cancel());animations=[];}
  photos();text();paint();
  const done=await cameraTo(overview?{k:1,x:0,y:0}:targetFor(projects[active]),token,instant);
  if(done&&token===revision){pendingSelection=false;content.classList.remove('is-arriving');animateCards();const next=projects[visible[visible.indexOf(active)+1]];if(next&&!navigator.connection?.saveData)next.photos.forEach(p=>{const image=new Image();image.fetchPriority='low';image.src=p.src;});}
 }
 function filters(){
  cancel();visible=projects.map((_,i)=>i).filter(i=>(!province.value||projects[i].province===province.value)&&(!service.value||projects[i].services.some(s=>s.key===service.value)));visibleOptions();
  if(!visible.length){content.hidden=true;$('.atlas-empty').hidden=false;markers();paint();return;}
  choose(visible.includes(active)?active:visible[0],{history:true});
 }
 function resize(){
  const box=region.getBoundingClientRect();if(box.width<1||box.height<1)return;
  const settleSelection=pendingSelection,oldCenter=current?.invert([width/2,height/2]),oldScale=current?.scale();
  width=box.width;height=box.height;svg.setAttribute('viewBox',`0 0 ${width} ${height}`);svg.querySelector('clipPath rect').setAttribute('width',width);svg.querySelector('clipPath rect').setAttribute('height',height);
  base=d3.geoMercator().fitExtent([[24,60],[width-24,height-60]],data.provinces);path=d3.geoPath(base);
  if(previousSize&&oldCenter){const k=oldScale/base.scale(),xy=base(oldCenter);camera={k,x:width/2-xy[0]*k,y:height/2-xy[1]*k};}else camera={k:1,x:0,y:0};
  cancel();if(settleSelection){camera=targetFor(projects[active]);photos();}lastBoundary=null;renderPaths();markers();text();paint();previousSize={width,height};
 }
 function openPhoto(index,origin){lightPhoto=index;lightOrigin=origin;lightboxText();$('.atlas-lightbox').showModal();$('.atlas-lightbox-close').focus();}
 function lightboxText(){const image=$('.atlas-lightbox img'),p=projects[active],photo=p.photos[lightPhoto];image.src=photo.src;image.alt=t(photo.altKey);image.dataset.i18nAlt=photo.altKey;$('.atlas-lightbox-count').textContent=(lightPhoto+1)+' / 3';$('.atlas-lightbox-previous').disabled=lightPhoto===0;$('.atlas-lightbox-next').disabled=lightPhoto===2;$('.atlas-lightbox .atlas-photo-error').hidden=true;}
 function manual(change){cancel();camera=change;paint();}
 function zoom(factor,point=[width/2,height/2]){const k=Math.max(.7,Math.min(1800,camera.k*factor)),ratio=k/camera.k;manual({k,x:point[0]-(point[0]-camera.x)*ratio,y:point[1]-(point[1]-camera.y)*ratio});}
 try{
  for(const value of [...new Set(projects.map(p=>p.province))]){const option=new Option(value,value);option.dataset.i18n=projects.find(p=>p.province===value).provinceKey;province.append(option);}
  const services=new Map(projects.flatMap(p=>p.services).map(s=>[s.key,s]));for(const [key,item]of services){const option=new Option(t(key),key);option.dataset.i18n=key;service.append(option);}
  document.querySelectorAll('.atlas-filters,.atlas-map-controls,.atlas-navigation').forEach(el=>el.hidden=false);
  placeNavigation();on(mobileLayout,'change',placeNavigation);
  content.hidden=false;root.classList.add('atlas-ready');resize();$('#atlas-map-status').closest('.atlas-map-message').hidden=true;
  const initial=fromHash();choose(initial>=0?initial:0,{instant:true,overview:initial<0});
  on(select,'change',()=>choose(Number(select.value),{history:true}));
  on($('.project-previous'),'click',()=>choose(visible[visible.indexOf(active)-1],{history:true}));
  on($('.project-next'),'click',()=>choose(visible[visible.indexOf(active)+1],{history:true}));
  on(province,'change',filters);on(service,'change',filters);on($('#atlas-clear'),'click',()=>{province.value='';service.value='';filters();});
  document.querySelectorAll('[data-map-action]').forEach(button=>on(button,'click',()=>{if(button.dataset.mapAction==='reset'){cancel();photos();text();nav();nameView(true);cameraTo({k:1,x:0,y:0},revision);}else zoom(button.dataset.mapAction==='in'?1.7:1/1.7);}));
  on(gallery,'scroll',()=>{if(!compact.matches)return;cancelAnimationFrame(photoFrame);photoFrame=requestAnimationFrame(()=>{let nearest=0;[...gallery.children].forEach((card,i)=>{if(Math.abs(card.offsetLeft-gallery.scrollLeft)<Math.abs(gallery.children[nearest].offsetLeft-gallery.scrollLeft))nearest=i;});selectPhoto(nearest);});},{passive:true});
  on(compact,'change',()=>{photoLabels();sizePhotos();if(compact.matches)gallery.scrollTo({left:gallery.children[photoActive]?.offsetLeft||0,behavior:'instant'});});
  on(window,'popstate',()=>{const i=fromHash();choose(i>=0?i:0,{overview:i<0});});on(window,'hashchange',()=>{const i=fromHash();if(i>=0&&i!==active)choose(i);});
  on(document,'site:languagewillchange',event=>{event.detail.sceneOwned=true;});on(document,'site:languagechange',()=>{text();nav();paint();});
  const observer=new ResizeObserver(()=>{cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(resize);});observer.observe(region);
  // Height animation must not retrigger its own measurements.
  const galleryObserver=new ResizeObserver(entries=>{const w=entries[0].contentRect.width;if(w!==galleryWidth){galleryWidth=w;schedulePhotos();}});galleryObserver.observe(gallery);on(window,'resize',schedulePhotos);
  document.fonts.ready.then(()=>{if(!signal.aborted){reservePagination();schedulePhotos();}});
  on(svg,'wheel',event=>{if(!event.ctrlKey&&!event.metaKey)return;event.preventDefault();const box=svg.getBoundingClientRect();zoom(event.deltaY<0?1.16:1/1.16,[event.clientX-box.left,event.clientY-box.top]);},{passive:false});
  on(svg,'keydown',event=>{if(event.target!==svg)return;const offsets={ArrowLeft:[55,0],ArrowRight:[-55,0],ArrowUp:[0,55],ArrowDown:[0,-55]};if(offsets[event.key]){event.preventDefault();const [x,y]=offsets[event.key];manual({...camera,x:camera.x+x,y:camera.y+y});}else if(['+','=','-'].includes(event.key)){event.preventDefault();zoom(event.key==='-'?1/1.5:1.5);}});
  on(svg,'pointerdown',event=>{if(event.target.closest('[role=button]'))return;cancel();pan={id:event.pointerId,x:event.clientX,y:event.clientY,camera:{...camera}};svg.setPointerCapture(event.pointerId);svg.classList.add('is-panning');});
  on(svg,'pointermove',event=>{if(pan?.id!==event.pointerId)return;camera={...pan.camera,x:pan.camera.x+event.clientX-pan.x,y:pan.camera.y+event.clientY-pan.y};paint();});
  const end=()=>{pan=null;svg.classList.remove('is-panning');};on(svg,'pointerup',end);on(svg,'pointercancel',end);
  on($('.atlas-lightbox-close'),'click',()=>$('.atlas-lightbox').close());on($('.atlas-lightbox'),'close',()=>{if(lightOrigin?.isConnected)lightOrigin.focus({preventScroll:true});});on($('.atlas-lightbox img'),'error',()=>{$('.atlas-lightbox .atlas-photo-error').hidden=false;});
  on($('.atlas-lightbox-previous'),'click',()=>{lightPhoto=Math.max(0,lightPhoto-1);lightboxText();});on($('.atlas-lightbox-next'),'click',()=>{lightPhoto=Math.min(2,lightPhoto+1);lightboxText();});on($('.atlas-lightbox'),'keydown',event=>{if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();lightPhoto=Math.max(0,Math.min(2,lightPhoto+(event.key==='ArrowLeft'?-1:1)));lightboxText();}});
  on(motion,'change',()=>{if(travel){cancel();camera=targetFor(projects[active]);photos();text();paint();}});
  on(window,'pagehide',event=>{if(event.persisted)return;cancel();cancelAnimationFrame(resizeFrame);cancelAnimationFrame(photoFrame);cancelAnimationFrame(galleryFrame);observer.disconnect();galleryObserver.disconnect();abort.abort();});
 }catch(error){cancel();root.classList.remove('atlas-ready');console.error('Geographic Highlights could not initialize:',error);const status=$('#atlas-map-status');status.dataset.i18n='atlas.map.failed';status.textContent=t('atlas.map.failed');}
})();
