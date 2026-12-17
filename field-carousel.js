(() => {
 'use strict';
 const carousel=document.querySelector('.field-carousel');if(!carousel)return;
 const track=carousel.querySelector('.field-track'),cards=[...track.children],buttons=cards.map(c=>c.querySelector('.field-select'));
 const compact=matchMedia('(max-width:767px)'),reduced=matchMedia('(prefers-reduced-motion:reduce)');
 let active=0,frame;
 function select(index,scroll=false){
  active=(index+cards.length)%cards.length;
  cards.forEach((card,i)=>{card.classList.toggle('is-active',i===active);buttons[i].setAttribute('aria-expanded',String(i===active));const link=card.querySelector('.field-details a');link.tabIndex=compact.matches||i===active?0:-1;});
  carousel.querySelector('output').value=`${active+1} / ${cards.length}`;
  if(scroll&&compact.matches)track.scrollTo({left:cards[active].offsetLeft-track.offsetLeft,behavior:reduced.matches?'instant':'smooth'});
 }
 buttons.forEach((button,i)=>{
  button.addEventListener('click',()=>select(i,true));
  button.addEventListener('focus',()=>{if(!compact.matches)select(i);});
  button.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&!compact.matches&&!carousel.contains(document.activeElement))select(i);});
  button.addEventListener('keydown',e=>{const next=e.key==='ArrowRight'?i+1:e.key==='ArrowLeft'?i-1:e.key==='Home'?0:e.key==='End'?cards.length-1:null;if(next===null)return;e.preventDefault();select(next,true);buttons[active].focus({preventScroll:true});});
 });
 carousel.querySelector('.field-prev').addEventListener('click',()=>select(active-1,true));
 carousel.querySelector('.field-next').addEventListener('click',()=>select(active+1,true));
 track.addEventListener('scroll',()=>{if(!compact.matches)return;cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{const origin=track.getBoundingClientRect().left;let nearest=0;cards.forEach((card,i)=>{if(Math.abs(card.getBoundingClientRect().left-origin)<Math.abs(cards[nearest].getBoundingClientRect().left-origin))nearest=i;});select(nearest);});},{passive:true});
 const restore=()=>{select(active);if(compact.matches)track.scrollTo({left:cards[active].offsetLeft-track.offsetLeft,behavior:'instant'});};
 carousel.classList.add('is-ready');select(0);compact.addEventListener('change',restore);window.addEventListener('resize',restore,{passive:true});document.addEventListener('site:languagelayout',restore);
})();
