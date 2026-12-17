/* Text changes are independent of media; scene controllers own timeline geometry. */
(() => {
  'use strict';
  const catalog=window.SiteI18nCatalog;
  if(!catalog?.messages?.en || !catalog?.messages?.tl) return;
  const html=document.documentElement;
  const missing=new Set();
  let language='en', revision=0, changing=false, transaction=null;
  try { const stored=localStorage.getItem('ptp.language'); if(stored==='tl')language=stored; } catch {}
  const attributes=['aria-label','aria-description','alt','title','placeholder','label','content'];
  // Display headings and brand taglines stay English; shared keys can still translate in body copy.
  const englishDisplay='h1,h2,h3,h4,h5,h6,.copy-emphasis > strong,.hero-promise,.hero-kicker,.hp-eyebrow,.mountain-title text,.hero-statement,.opening-bottom > p,.service-category-label,.service-panel-category,.workflow-subtitle,#workflow-current,.project-gallery-label,.atlas-figure figcaption > span:first-child,[data-i18n="shared.footer.promise"]';
  function lookup(key,locale=language) {
    const message=catalog.messages[locale][key] ?? catalog.messages.en[key];
    if(message===undefined || catalog.messages[locale][key]===undefined) {
      if(!missing.has(key) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) console.warn('Missing translation: '+locale+'/'+key);
      missing.add(key);
    }
    return message;
  }
  function t(key,params={},locale=language) {
    const value=lookup(key,locale==='en'||locale==='tl'?locale:language);
    const text=typeof value==='string' ? value : key;
    return text.replace(/\{([a-zA-Z][\w]*)\}/g,(token,name)=>Object.hasOwn(params,name)?String(params[name]):token);
  }
  function apply(root=document) {
    const focused=document.activeElement;
    let selection;
    try{if(typeof focused?.selectionStart==='number')selection=[focused.selectionStart,focused.selectionEnd,focused.selectionDirection];}catch{}
    for(const node of [...(root.matches?.(englishDisplay)?[root]:[]),...root.querySelectorAll(englishDisplay)])node.setAttribute('lang','en');
    const selector=['[data-i18n]','[data-i18n-rich]',...attributes.map(a=>'[data-i18n-'+a+']')].join(',');
    const nodes=[...(root.matches?.(selector)?[root]:[]),...root.querySelectorAll(selector)];
    for(const node of nodes) {
      // Dynamic renderers update their current state in the language-change event.
      if(node.hasAttribute('data-i18n-dynamic'))continue;
      const ancestor=node.closest('[lang]');
      const localLanguage=ancestor?.getAttribute('lang');
      const locale=ancestor && ancestor!==html && /^(en|tl)$/.test(localLanguage)?localLanguage:language;
      if(node.hasAttribute('data-i18n')) {
        const value=lookup(node.dataset.i18n,locale);
        if(typeof value==='string')node.textContent=value;
      }
      if(node.hasAttribute('data-i18n-rich')) {
        const value=lookup(node.dataset.i18nRich,locale);
        if(Array.isArray(value)) {
          const slots=new Map([...node.querySelectorAll('[data-i18n-slot]')].map(el=>[el.dataset.i18nSlot,el]));
          if(value.every(token=>!token.slot || slots.has(token.slot))) {
            node.replaceChildren(...value.map(token=>token.slot?slots.get(token.slot):document.createTextNode(token.text)));
          } else {missing.add(node.dataset.i18nRich+':slots');if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname))console.warn('Missing translation slot: '+node.dataset.i18nRich);}
        }
      }
      for(const attr of attributes) {
        const key=node.getAttribute('data-i18n-'+attr);
        if(key){const value=lookup(key,locale);if(typeof value==='string')node.setAttribute(attr,value);}
      }
    }
    // Moving a rich slot keeps its node/listeners, but browsers blur focused descendants.
    if(focused && focused!==document.body && focused.isConnected && document.activeElement!==focused){
      focused.focus({preventScroll:true});
      if(selection)try{focused.setSelectionRange(...selection);}catch{}
    }
  }
  function controls() {
    document.querySelectorAll('[data-language]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.language===language)));
    html.lang=language;
  }
  function readingAnchor() {
    // Keep the opening at the top when translated navigation changes header height.
    if(scrollY<=1)return null;
    const top=window.SiteLayout?.headerHeight || document.querySelector('[data-site-header]')?.getBoundingClientRect().height || 0;
    const visible=[...document.querySelectorAll('main :is(h1,h2,h3,p,summary,label),footer :is(h2,h3,p,a)')].filter(node=>!node.closest('[inert],[hidden],[aria-hidden="true"]')).map(node=>({node,top:node.getBoundingClientRect().top,bottom:node.getBoundingClientRect().bottom})).filter(item=>item.top<innerHeight && item.bottom>top && item.bottom>item.top);
    return visible.find(item=>item.top>=top) || visible[0];
  }
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  async function setLanguage(next) {
    if(next!=='en' && next!=='tl')return;
    if(next===language && !changing)return;
    const previous=language;
    if(!transaction)transaction={anchor:readingAnchor(),sceneOwned:false};
    const detail={previous,language:next,revision:++revision,sceneOwned:transaction.sceneOwned};
    changing=true;
    document.dispatchEvent(new CustomEvent('site:languagewillchange',{detail}));
    transaction.sceneOwned ||= detail.sceneOwned;
    language=next;
    try{localStorage.setItem('ptp.language',language);}catch{}
    apply(document);controls();
    document.dispatchEvent(new CustomEvent('site:languagechange',{detail}));
    await document.fonts?.ready;
    await frame();
    if(detail.revision!==revision)return;
    changing=false;
    document.dispatchEvent(new CustomEvent('site:languagelayout',{detail}));
    await frame();
    if(detail.revision!==revision)return;
    if(!transaction.sceneOwned && transaction.anchor?.node.isConnected) {
      const delta=transaction.anchor.node.getBoundingClientRect().top-transaction.anchor.top;
      if(Math.abs(delta)>1) {
        const y=scrollY+delta;
        window.Stage?.lenis?.scrollTo(y,{immediate:true});
        window.scrollTo({top:y,behavior:'instant'});
      }
    }
    transaction=null;
  }
  window.SiteI18n=Object.freeze({
    get language(){return language;},get changing(){return changing;},get revision(){return revision;},
    get missingKeys(){return [...missing];},has:key=>Object.hasOwn(catalog.messages.en,key),t,apply,setLanguage
  });
  apply(document);controls();
  document.querySelectorAll('[data-language]').forEach(button=>button.addEventListener('click',()=>setLanguage(button.dataset.language)));
  document.querySelectorAll('.language-switch').forEach(group=>{group.hidden=false;});
  html.classList.add('i18n-ready');
})();
