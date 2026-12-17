/* Authored service articles are the source model; this enhancement adds synchronized discovery. */
(() => {
 'use strict';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),compact=matchMedia('(max-width:767px)');
 const tabs=[...document.querySelectorAll('.service-tab')],panels=tabs.map(tab=>document.querySelector(tab.hash));
 const list=document.querySelector('.service-tabs'),categories=[...document.querySelectorAll('[data-category]')],groups=[...document.querySelectorAll('.service-tab-group')];
 const i18n=window.SiteI18n,catalog=window.SiteI18nCatalog;
 // Keep the complete authored English articles if the translation catalog could not load.
 if(!catalog)return;
 const categoryTargets={'land-surveying':'relocation','water-surveying':'hydrographic','aerial-gis':'aerial','technical-assistance':'consultation',other:'consultation',verification:'consultation','as-built':'consultation','construction-layout':'consultation'};
 const t=key=>i18n?.t(key)||catalog?.messages.en[key]||key;
 const element=(tag,classes='',key)=>{const el=document.createElement(tag);el.className=classes;if(key){el.dataset.i18n=key;el.textContent=t(key);}return el;};
 const icon=(drawing='m5 12 4 4L19 6')=>{const el=document.createElementNS('http://www.w3.org/2000/svg','svg');el.setAttribute('viewBox','0 0 24 24');el.setAttribute('aria-hidden','true');const path=document.createElementNS(el.namespaceURI,'path');path.setAttribute('d',drawing);el.append(path);return el;};
 const image=(photo,altKey)=>{const el=document.createElement('img');el.src=photo.src;el.width=photo.width||800;el.height=photo.height||600;el.loading='lazy';el.decoding='async';el.dataset.i18nAlt=altKey||photo.altKey;el.alt=t(el.dataset.i18nAlt);return el;};
 const linkFor=title=>'index.html?service='+encodeURIComponent(title)+'#contact';
 let active=0,selectionMotion;
 const model=panels.map((panel,index)=>{
  const tab=tabs[index],group=tab.closest('[data-service-group]').dataset.serviceGroup,titleKey=tab.querySelector('span').dataset.i18n;
  const title=catalog?.messages.en[titleKey]||tab.querySelector('span').textContent;
  const family=group==='land-surveying'?'land':group==='water-surveying'?'water':group==='aerial-gis'?'aerial':'guidance';
  const project=(window.AtlasProjects||[]).find(p=>p.services.some(service=>service.text.toLowerCase()===title.toLowerCase()));
  const desc=panel.querySelector('.service-description'),heading=desc.querySelector('h3'),lead=[...desc.children].find(el=>el.matches('p:not(.copy-emphasis):not(.service-panel-category)'));
  const sourceList=desc.querySelector('ul'),scope=desc.querySelector('.scope-note'),oldAction=desc.querySelector('.inquiry-link');
  const blocks=[...desc.children],benefit=index<4?blocks.filter(el=>el.tagName==='P').at(-1):null;
  const strap=desc.querySelector('.copy-emphasis');
  const category=desc.querySelector('.service-panel-category');
  const main=element('div','svc-service-main');
  if(category)main.append(category);main.append(heading);if(strap)main.append(strap);if(lead)main.append(lead);
  if(index<4&&benefit&&benefit!==lead){const box=element('div','svc-benefit');box.append(benefit);main.append(box);}
  const accordions=element('div','svc-accordions');
  const included=element('div'),requirements=element('div'),ideal=element('div');
  if(index<3){
   included.append(element('p','','services.redesign.included.land'));
   if(sourceList)ideal.append(sourceList);
  }else if(sourceList)included.append(sourceList);
  if(scope)requirements.append(scope);
  else requirements.append(element('p','','services.redesign.requirements.land'));
  requirements.append(element('p','','services.redesign.requirements.scope'));
  if(!ideal.children.length)ideal.append(element('p','','services.redesign.ideal.'+family));
  if(!included.children.length)included.append(element('p','','services.redesign.included.'+family));
  for(const [kind,content]of [['included',included],['requirements',requirements],['ideal',ideal]]){
   const section=element('section','service-accordion'),button=element('button','','services.redesign.'+kind);
   button.type='button';button.id=panel.id+'-'+kind+'-toggle';button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls',panel.id+'-'+kind);
   const region=element('div','svc-accordion-region');region.id=panel.id+'-'+kind;region.setAttribute('role','region');region.setAttribute('aria-labelledby',button.id);region.setAttribute('inert','');
   const inner=element('div');inner.append(content);region.append(inner);section.append(button,region);accordions.append(section);
   button.addEventListener('click',()=>{const open=button.getAttribute('aria-expanded')!=='true';button.setAttribute('aria-expanded',String(open));region.classList.toggle('is-open',open);region.toggleAttribute('inert',!open);});
  }
  main.append(accordions);
  const inquiry=element('a','svc-button svc-selected-inquiry','services.redesign.request');inquiry.href=linkFor(title);inquiry.dataset.serviceInquiry='';main.append(inquiry);
  // Preserve supplementary source paragraphs without repeating the visible service introduction.
  const extra=blocks.filter(el=>el.parentNode===desc&&el!==oldAction&&!el.matches('.copy-emphasis')&&el!==heading&&el!==lead&&el!==category);
  for(const el of extra){if(el.tagName==='P'&&el.textContent.trim().endsWith(':'))continue;included.append(el);}
  desc.replaceChildren(main);
  const side=element('aside','svc-service-side'),deliverables=element('section','svc-deliverable-card');
  const deliveryHeading=element('h4');deliveryHeading.append(icon('M6 3h8l4 4v14H6ZM14 3v5h4M9 12h6M9 16h6'),element('span','','services.redesign.deliverables'));deliverables.append(deliveryHeading);
  const outputs=element('ul');
  const serviceOutputs={
   hydrographic:['services.hydrographic.water-body-and-shoreline-mapping','services.hydrographic.underwater-features-and-depth-information'],
   bathymetric:['services.bathymetric.water-depth-measurements','services.bathymetric.underwater-contours-and-profiles'],
   gis:['services.gis.layered-spatial-maps','services.gis.organization-of-location-based-records'],
   aerial:['services.aerial.site-imagery-and-mapping','services.aerial.terrain-and-visible-feature-documentation'],
   topographic:['services.topographic.ground-elevations','services.topographic.slopes-and-contours'],
   route:['services.redesign.outputs.route'],
   consultation:['services.redesign.outputs.consultation'],
   titling:['services.titling.survey-related-documentation','services.titling.guidance-on-technical-requirements'],
   'court-commissioner':['services.court-commissioner.technical-measurements-and-findings','services.court-commissioner.survey-reports-within-the-assigned-scope']
  };
  const outputKeys=project?project.deliverables.map(d=>d.key):serviceOutputs[panel.id]||['services.redesign.outputs.agreed'];
  outputKeys.forEach(key=>{const li=element('li');li.append(icon(),element('span','',key));outputs.append(li);});
  deliverables.append(outputs,element('p','','services.redesign.outputs.scope'));side.append(deliverables);
  if(project&&!['relocation','subdivision','consolidation'].includes(panel.id)){
   const card=element('a','service-related-project');card.href='works.html#'+project.id;card.append(image(project.photos[0]));
   const copy=element('div');copy.append(element('span','svc-project-label','services.redesign.project'));
   const name=element('h4','',project.titleKey);name.lang='en';copy.append(name,element('p','',titleKey),element('span','svc-project-action','services.redesign.viewProject'));card.append(copy);side.append(card);
  }
  panel.append(side);
  panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',tab.id);panel.tabIndex=0;
  return {panel,tab,group,title,titleKey,family,leadKey:lead?.dataset.i18n,project};
 });
 const comparison=element('section','svc-comparison'),intro=element('div');
 intro.append(element('h3','','services.redesign.compareTitle'),element('p','','services.redesign.compareCopy'));
 const options=element('div','svc-comparison-options');comparison.append(intro,options);
 document.querySelector('.explorer-layout').after(comparison);
 const comparePairs={relocation:['relocation','subdivision'],subdivision:['subdivision','consolidation'],consolidation:['consolidation','subdivision'],topographic:['topographic','route'],route:['route','topographic'],hydrographic:['hydrographic','bathymetric'],bathymetric:['bathymetric','hydrographic'],aerial:['aerial','gis'],gis:['gis','aerial'],consultation:['consultation','titling'],titling:['titling','consultation'],'court-commissioner':['court-commissioner','consultation']};
 const shortKeys={relocation:'services.redesign.compare.relocation',subdivision:'services.redesign.compare.subdivision',consolidation:'services.redesign.compare.consolidation',topographic:'services.redesign.compare.topographic',route:'services.redesign.compare.route',hydrographic:'services.redesign.compare.hydrographic',bathymetric:'services.redesign.compare.bathymetric',aerial:'services.redesign.compare.aerial',gis:'services.redesign.compare.gis',consultation:'services.redesign.compare.consultation',titling:'services.redesign.compare.titling','court-commissioner':'services.redesign.compare.court'};
 function choose(index,{history=false,animate=true}={}){
  if(index<0)return;
  selectionMotion?.cancel();active=index;
  const selected=model[index];
  model.forEach((item,i)=>{item.tab.setAttribute('aria-selected',String(i===index));item.tab.tabIndex=i===index?0:-1;item.panel.hidden=i!==index;});
  groups.forEach(group=>group.hidden=group.dataset.serviceGroup!==selected.group);
  categories.forEach(card=>card.setAttribute('aria-pressed',String(card.dataset.category===selected.group)));
  document.querySelectorAll('[data-service-inquiry]').forEach(link=>link.href=linkFor(selected.title));
  options.replaceChildren();
  for(const id of comparePairs[selected.panel.id]){
   const item=model.find(item=>item.panel.id===id),link=element('a');link.href='#'+id;link.append(element('h4','',item.titleKey),element('p','',shortKeys[id]));
   link.addEventListener('click',event=>{event.preventDefault();choose(model.indexOf(item),{history:true});focusTab(model.indexOf(item));});options.append(link);
  }
  i18n?.apply(document.querySelector('main'));
  updateStatus();
  if(history&&location.hash!=='#'+selected.panel.id)window.history.pushState(null,'','#'+selected.panel.id);
  if(animate&&!reduced.matches)selectionMotion=selected.panel.animate([{opacity:.45,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:240,easing:'cubic-bezier(.2,.8,.2,1)'});
 }
 function updateStatus(){const status=document.querySelector('.svc-selection-status');status.dataset.i18nDynamic='services';status.dataset.i18nKey='services.redesign.selected';status.textContent=i18n?.t('services.redesign.selected',{service:model[active].title})||model[active].title;}
 function focusTab(index){const tab=model[index].tab;tab.focus({preventScroll:true});tab.scrollIntoView({block:'center',behavior:'instant'});}
 list.setAttribute('role','tablist');list.setAttribute('aria-orientation','vertical');
 tabs.forEach((tab,index)=>{
  tab.setAttribute('role','tab');tab.setAttribute('aria-controls',panels[index].id);
  tab.addEventListener('click',event=>{event.preventDefault();choose(index,{history:true});if(compact.matches&&event.detail>0)document.querySelector('.service-panels').scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'});});
  tab.addEventListener('keydown',event=>{
   let next;
   if(event.key==='Home')next=0;if(event.key==='End')next=tabs.length-1;
   if(['ArrowDown','ArrowRight'].includes(event.key))next=(index+1)%tabs.length;
   if(['ArrowUp','ArrowLeft'].includes(event.key))next=(index+tabs.length-1)%tabs.length;
   if(event.key===' '){event.preventDefault();choose(index,{history:true});}
   if(next!==undefined){event.preventDefault();choose(next,{history:true});focusTab(next);}
  });
 });
 categories.forEach(card=>{
  card.setAttribute('role','button');
  const select=event=>{event.preventDefault();const index=model.findIndex(item=>item.group===card.dataset.category);choose(index,{history:true});};
  card.addEventListener('click',select);card.addEventListener('keydown',event=>{if(event.key===' '){select(event);}});
 });
 document.querySelector('.return-services').addEventListener('click',event=>{event.preventDefault();focusTab(active);});
 function fromHash(){
  let id;try{id=decodeURIComponent(location.hash.slice(1));}catch{return;}
  const index=model.findIndex(item=>item.panel.id===(categoryTargets[id]||id));if(index>=0)choose(index,{animate:false});else if(!id)choose(0,{animate:false});
 }
 rootReady();
 function rootReady(){document.documentElement.classList.add('services-interactive');choose(0,{animate:false});fromHash();}
 window.addEventListener('popstate',fromHash);window.addEventListener('hashchange',fromHash);
 document.addEventListener('site:languagechange',updateStatus);
 reduced.addEventListener('change',()=>selectionMotion?.cancel());
 if(window.gsap&&!reduced.matches){
  gsap.from('.svc-hero-inner > *',{y:14,opacity:0,duration:.65,stagger:.08,ease:'power3.out',clearProps:'all'});
  gsap.from('.svc-hero-image img',{opacity:.4,scale:1.025,duration:.9,ease:'power3.out',clearProps:'all'});
 }
})();
