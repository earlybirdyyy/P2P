(() => {
 'use strict';
 const clamp=p=>Math.max(0,Math.min(1,p)),range=(p,a,b)=>{const t=clamp((p-a)/(b-a));return t*t*(3-2*t);};
 function depthPose(progress,x,y,small){
  x=Math.max(-1,Math.min(1,x));y=Math.max(-1,Math.min(1,y));
  const depth=1-range(progress,.6,.76),phase=range(progress,0,.72);
  return {depth,x:x*(small?3:10)*depth,y:(-phase*6+y*(small?2:6))*depth,z:Math.sin(phase*Math.PI)*(small?8:22)*depth,
   rx:((phase-.5)*(small?2:3)+y*(small?.35:.6))*depth,ry:(Math.sin(phase*Math.PI)*(small?.3:.8)+x*(small?.6:2))*depth,
   cx:-x*(small?2:4)*depth,cy:(phase*6-y*3)*depth};
 }
 if(typeof module==='object'&&module.exports){module.exports={depthPose};return;}
 const intro=document.querySelector('.drone-intro'),video=intro?.querySelector('video'),projects=document.querySelector('#projects'),header=document.querySelector('[data-site-header]'),stage=intro?.querySelector('.drone-stage');
 if(!video||!projects)return;
 const fps=30;
 const compact=matchMedia('(max-width:767px), (max-width:1023px) and (max-height:500px)'),motion=matchMedia('(prefers-reduced-motion: reduce)'),fine=matchMedia('(hover:hover) and (pointer:fine)');
 const abort=new AbortController(),on=(el,name,fn,options={})=>el.addEventListener(name,fn,{...options,signal:abort.signal});
 const projectHash=()=>{try{return location.hash==='#projects'||!!document.getElementById(decodeURIComponent(location.hash.slice(1)))?.matches('.atlas-static .project-chapter');}catch{return false;}};
 let enabled=false,failed=false,busy=false,dead=false,suspended=false,frame=0,resizeFrame=0,presentedFrame=0;
 let start=0,travel=1,progress=0,target=0,last=179/fps,decoded=0,viewportWidth=0,viewportHeight=0;
 let directPending=!!location.hash&&location.hash!=='#top',skipped=false;
 let pointerX=0,pointerY=0,depthFrame=0,lastDepth='';
 const mobilePlayback=window.mobileIntroPlayback(video,compact,fps,
  ()=>enabled&&!failed&&!suspended&&!motion.matches&&{start,end:start+travel},
  ratio=>ratio,time=>{decoded=time;video.dataset.decoded=time.toFixed(3);},()=>schedule(),()=>load(),intro.querySelector('.drone-reverse'));
 function drawDepth(reset=false){
  intro.classList.toggle('depth-settled',reset||progress>=.76);
  const pose=depthPose(reset?1:progress,pointerX,pointerY,compact.matches||viewportWidth<=viewportHeight);
  const key=Object.values(pose).map(value=>value.toFixed(3)).join(',');if(key===lastDepth)return;lastDepth=key;
  for(const [name,value]of Object.entries(pose))intro.style.setProperty('--drone-'+name,value.toFixed(3)+(name==='rx'||name==='ry'?'deg':name==='depth'?'':'px'));
 }
 function resetPointer(){pointerX=pointerY=0;if(enabled&&!suspended)drawDepth();}
 function movePointer(event){
  if(!enabled||suspended||!fine.matches||event.pointerType!=='mouse'||progress>=.76)return;
  pointerX=event.clientX/viewportWidth*2-1;pointerY=event.clientY/viewportHeight*2-1;
  if(!depthFrame)depthFrame=requestAnimationFrame(()=>{depthFrame=0;if(enabled&&!suspended)drawDepth();});
 }
 // One in-flight seek. Forward and reverse input replace the same pending target.
 function pump(){
  if(!enabled||dead||suspended||mobilePlayback.active||busy||video.seeking||video.readyState<2||Math.abs(video.currentTime-target)<.5/fps)return;
  busy=true;video.currentTime=target;
 }
 function decodedFrame(){
  busy=false;decoded=video.currentTime;
  if(video.readyState>=2){intro.classList.add('has-frame');video.dataset.decoded=decoded.toFixed(3);}
  draw();pump();
 }
 function watchPresentation(){
  if(!video.requestVideoFrameCallback||dead||suspended||!enabled)return;
  presentedFrame=video.requestVideoFrameCallback((now,metadata)=>{
   video.dataset.presented=metadata.mediaTime.toFixed(3);video.dataset.presentedAt=now.toFixed(1);watchPresentation();
  });
 }
 function stopMedia(){
  mobilePlayback.stop();
  video.cancelVideoFrameCallback?.(presentedFrame);presentedFrame=0;busy=false;video.pause();
  if(video.hasAttribute('src')){video.removeAttribute('src');video.load();}
  intro.classList.remove('has-frame');decoded=0;
  delete video.dataset.presented;delete video.dataset.presentedAt;delete video.dataset.decoded;
 }
 function load(){
  if(!enabled||dead||suspended)return;
  const src=compact.matches?video.dataset.mobile:video.dataset.desktop;
  if(video.getAttribute('src')===src)return;
  stopMedia();video.muted=true;video.preload='auto';watchPresentation();video.src=src;video.load();
 }
 function draw(){
  if(!enabled)return;
  drawDepth();
  intro.style.setProperty('--drone-copy',String(1-range(progress,.035,.19)));
  // First lens-contact frame in the two 30 fps edits.
  const impactFrame=compact.matches?179:176;
  const atImpact=Math.round(target*fps)>=impactFrame;
  if(!atImpact)skipped=false;
  const showProjects=atImpact&&(skipped||Math.round(decoded*fps)>=impactFrame||(progress===1&&!video.hasAttribute('src')));
  intro.classList.toggle('projects-visible',showProjects);
  projects.inert=!showProjects;
  const dark=showProjects||decoded/last>.98;
  intro.style.setProperty('--drone-link',dark?'#f4f7f8':'#102b3b');
  // The header cannot infer a video's changing light/dark frame from its CSS background.
  if(header){header.dataset.mediaTone=dark?'dark':'light';header.dataset.surfaceTone=header.dataset.mediaTone;}
  intro.querySelector('.drone-skip').style.visibility=showProjects?'hidden':'';
 }
 function update(){
  frame=0;if(!enabled||dead||suspended)return;
  progress=clamp((scrollY-start)/travel);target=Math.round(progress*Math.round(last*fps))/fps;
  video.dataset.target=target.toFixed(3);intro.dataset.progress=progress.toFixed(4);draw();
  // Direct project links prioritize the gallery; scrolling back initiates the film.
  if(progress<1&&!directPending)load();pump();
 }
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(update);};
 function measure(){
  resizeFrame=0;if(dead||suspended)return;
  const headerHeight=header?.getBoundingClientRect().height||0;
  const nextHeight=Math.round(compact.matches?parseFloat(getComputedStyle(stage,'::before').height):document.documentElement.clientHeight-headerHeight),nextWidth=innerWidth;
  const canEnable=!failed&&!motion.matches&&!!video.canPlayType('video/mp4')&&(!compact.matches||nextHeight<=document.documentElement.clientHeight-headerHeight+1);
  if(nextWidth===viewportWidth&&nextHeight===viewportHeight&&enabled===canEnable)return;
  const introTop=intro.getBoundingClientRect().top+scrollY;
  const wasEnabled=enabled,oldProgress=progress,oldTop=projects.getBoundingClientRect().top,wasBelow=wasEnabled&&scrollY>=start+travel;
  const wasInside=wasEnabled&&scrollY>start&&scrollY<start+travel;
  viewportWidth=nextWidth;viewportHeight=nextHeight;enabled=canEnable;
  intro.classList.toggle('is-enhanced',enabled);intro.dataset.state=failed?'failed':enabled?'active':'static';
  if(enabled){
   // Keep the film's scroll speed and place the gallery at the lens on contact.
   start=introTop-headerHeight;travel=nextHeight*3.9;
   intro.style.setProperty('--drone-height',nextHeight+'px');intro.style.setProperty('--drone-travel',travel+'px');
   intro.dataset.start=String(start);intro.dataset.travel=String(travel);
   if(wasInside)scrollTo({top:start+travel*oldProgress,behavior:'instant'});
   else if(wasBelow)scrollBy({top:projects.getBoundingClientRect().top-oldTop,behavior:'instant'});
   update();
  }else{
   cancelAnimationFrame(depthFrame);depthFrame=0;pointerX=pointerY=0;drawDepth(true);
   stopMedia();projects.inert=false;intro.querySelector('.drone-skip').style.visibility='';if(header)delete header.dataset.mediaTone;
   if(wasBelow)scrollBy({top:projects.getBoundingClientRect().top-oldTop,behavior:'instant'});
   else if(wasInside)projects.scrollIntoView({behavior:'instant',block:'start'});
  }
 }
 const resize=()=>{cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(measure);};
 function skip(event){
  mobilePlayback.stop();
  if(event)event.preventDefault();
  projects.inert=false;
  if(enabled){skipped=true;progress=1;target=last;draw();video.dataset.target=last.toFixed(3);pump();}
  scrollTo({top:projects.getBoundingClientRect().top+scrollY,behavior:'instant'});
  if(event){projects.focus({preventScroll:true});history.replaceState(null,'','#projects');}
 }
 on(intro.querySelector('.drone-skip'),'click',skip);
 on(video,'loadedmetadata',()=>{
  if(!Number.isFinite(video.duration)||video.duration<=0){failed=true;measure();return;}
  last=Math.max(0,(Math.ceil(video.duration*fps)-1)/fps);update();
 });
 on(video,'loadeddata',decodedFrame);on(video,'seeked',decodedFrame);
 on(video,'canplay',pump);on(video,'progress',pump);
 on(video,'error',()=>{if(video.hasAttribute('src')){failed=true;measure();}});
 on(window,'scroll',schedule,{passive:true});on(window,'resize',resize,{passive:true});on(compact,'change',resize);on(motion,'change',resize);
 on(stage,'pointermove',movePointer,{passive:true});on(stage,'pointerleave',resetPointer);on(window,'blur',resetPointer);on(fine,'change',resetPointer);
 on(window,'hashchange',()=>{if(projectHash())skip();});
 on(window,'pagehide',event=>{
  suspended=true;cancelAnimationFrame(frame);cancelAnimationFrame(resizeFrame);cancelAnimationFrame(depthFrame);frame=resizeFrame=depthFrame=0;pointerX=pointerY=0;drawDepth(true);stopMedia();
  if(!event.persisted){dead=true;abort.abort();}
 });
 on(window,'pageshow',()=>{
  suspended=false;viewportWidth=0;measure();
  if(directPending){if(projectHash())skip();directPending=false;schedule();}
 });
 // Authored poster/static content work before enhancement, including file previews.
 measure();
})();
