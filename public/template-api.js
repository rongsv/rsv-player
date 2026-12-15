// Familiar HTML template lifecycle. This adapter passes JSON text to update().
let playoutKeyboard=false,playGeneration=0,templateTrace=false;
function traceTemplate(stage,value=0){if(templateTrace)parent.postMessage({type:'html-player-template-trace',stage,value,us:performance.now()*1000,origin:performance.timeOrigin},'*');}
// Custom timeline engines can call this at their hold point.
window.htmlPlayerReady=()=>{traceTemplate(208);parent.postMessage({type:'html-player-template-ready'},'*');};
let traceTemplateRaf,traceRafCount=0;const traceRafTimes=new Float64Array(10);
function flushTemplateRaf(){if(!traceRafCount)return;parent.postMessage({type:'html-player-template-raf',origin:performance.timeOrigin,times:traceRafTimes.slice(0,traceRafCount)},'*');traceRafCount=0;}
function setTemplateTrace(enabled){if(enabled===templateTrace)return;templateTrace=enabled;cancelAnimationFrame(traceTemplateRaf);if(enabled){const pulse=()=>{traceRafTimes[traceRafCount++]=performance.now()*1000;if(traceRafCount===10)flushTemplateRaf();traceTemplateRaf=requestAnimationFrame(pulse);};traceTemplateRaf=requestAnimationFrame(pulse);}else flushTemplateRaf();}
async function playToHold(){
 const token=++playGeneration;
 try{
  traceTemplate(205);const result=window.play?.();traceTemplate(206);await result;traceTemplate(207);
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const finite=document.getAnimations().filter(animation=>Number.isFinite(animation.effect?.getComputedTiming().endTime));
  await Promise.all(finite.map(animation=>animation.finished));
  if(token===playGeneration&&!window.htmlPlayerManualReady)window.htmlPlayerReady();
 }catch(error){if(token===playGeneration)console.warn('Template play did not reach hold',error);}
}

addEventListener('keydown',event=>{if(playoutKeyboard&&(event.code==='Space'||event.key===' ')){event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)parent.postMessage({type:'html-player-template-space'},'*');}},true);
addEventListener('keyup',event=>{if(playoutKeyboard&&(event.code==='Space'||event.key===' ')){event.preventDefault();event.stopImmediatePropagation();}},true);
const superFontSizes=new WeakMap();
function superBackdropGradient(opacity){const a=Math.max(0,Math.min(100,Number(opacity)||0))/100;return `radial-gradient(ellipse closest-side,rgba(0,0,0,${a}) 0%,rgba(0,0,0,${a*.94}) 25%,rgba(0,0,0,${a*.58}) 55%,rgba(0,0,0,${a*.16}) 80%,transparent 100%)`;}
function applySuperBackdrop(root,sizes){
 const gradient=superBackdropGradient(sizes.superBackdropEnabled?(sizes.superBackdropOpacity??25):0),existing=[...root.querySelectorAll('#backdrop .row-shadow')];
 if(existing.length){for(const shadow of existing)shadow.style.background=gradient;return;}
 const graphic=root.querySelector('#graphic,#super,#bug');if(!graphic)return;
 let backdrop=graphic.querySelector('.rsv-super-backdrop');
 if(!sizes.superBackdropEnabled){if(backdrop)backdrop.style.display='none';return;}
 if(!backdrop){backdrop=document.createElement('div');backdrop.className='rsv-super-backdrop';Object.assign(backdrop.style,{position:'absolute',inset:'0',pointerEvents:'none',zIndex:'-1'});graphic.style.isolation='isolate';graphic.prepend(backdrop);}
 backdrop.style.display='';
 // Layout only on preparation/data changes, never in a per-frame loop.
 requestAnimationFrame(()=>document.fonts.ready.then(()=>{
  const scale=(sizes.superSize??100)/100,origin=graphic.getBoundingClientRect();backdrop.replaceChildren();
  for(const row of graphic.querySelectorAll('#name,#title,#subtitle,#text,h1,p')){
   if(!row.textContent||row.hidden||!row.getClientRects().length)continue;
   const range=document.createRange();range.selectNodeContents(row);const rect=range.getBoundingClientRect();if(!rect.width||!rect.height)continue;
   const shadow=document.createElement('div');Object.assign(shadow.style,{position:'absolute',left:`${(rect.left-origin.left)/scale-150}px`,top:`${(rect.top-origin.top)/scale-80}px`,width:`${rect.width/scale+300}px`,height:`${rect.height/scale+160}px`,background:gradient});backdrop.append(shadow);
  }
 }));
}
function applySuperSizing(data){
 const sizes=data?._superSizing;if(!sizes)return;
 const overall=(sizes.superSize??100)/100;
 const pair=document.querySelectorAll('.side');
 const roots=pair.length?[...pair].map(host=>host.shadowRoot):[document];
 for(const root of roots){if(!root)continue;applySuperBackdrop(root,sizes);const layout=root.querySelector('[data-layout]')?.dataset.layout||document.body.dataset.layout;
 const rows=layout==='title-name'?['title','name']:['name','title'];
 rows.forEach((id,index)=>{const node=root.querySelector('#'+id);if(!node)return;if(!superFontSizes.has(node))superFontSizes.set(node,parseFloat(getComputedStyle(node).fontSize));const preferred=superFontSizes.get(node)*(sizes[index?'line2Size':'line1Size']??100)/100;node.style.fontSize=preferred+'px';if(index===1)node.dataset.preferredLineSize=preferred;});}
 if(pair.length){pair.forEach((host,index)=>{host.style.transformOrigin=`${index?1780:140}px 974px`;host.style.transform=`scale(${overall})`;});}
 else{Object.assign(document.body.style,{width:'1920px',height:'1080px',transformOrigin:'140px 974px',transform:`scale(${overall})`});}
}
addEventListener('message',event=>{
 if(event.source!==parent||event.data?.type!=='html-player')return;
 const {method,data,requestId}=event.data;if(event.data.trace!==undefined)setTemplateTrace(Boolean(event.data.trace));
 if(method==='prepare'){
  (async()=>{
   traceTemplate(214);applySuperSizing(data);window.update?.(JSON.stringify(data));traceTemplate(215);
   await document.fonts.ready;
   await Promise.all([...document.images].map(image=>image.decode?.().catch(()=>{})));
   // Operator previews must not wait on animation frames in hidden iframes.
   if(!data?._operatorPreview)await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   parent.postMessage({type:'html-player-template-prepared',requestId},'*');
  })().catch(error=>console.warn('Template preparation failed',error));
  return;
 }
 if(method==='update')traceTemplate(214);
 if(method==='update'||method==='preview')applySuperSizing(data);
 if(method==='preview'){
  playoutKeyboard=false;
  if(typeof window.update==='function')window.update(JSON.stringify(data));
  // Templates with JavaScript timelines can expose preview() to seek their hold point.
  if(typeof window.preview==='function')window.preview(JSON.stringify(data));
  else {
   if(typeof window.play==='function')window.play();
   requestAnimationFrame(()=>requestAnimationFrame(()=>{
    for(const animation of document.getAnimations()){
     const timing=animation.effect?.getComputedTiming();
     if(Number.isFinite(timing?.endTime)){try{animation.finish();}catch{}}
     else{animation.currentTime=1000;animation.pause();}
    }
   }));
  }
  return;
 }
 if(!['play','stop','update','next'].includes(method))return;
 if(method==='play'){playoutKeyboard=true;playToHold();return;}
 if(method==='stop')++playGeneration;
 if(method==='stop')traceTemplate(209,window.htmlPlayerStopDuration||600);
 if(method==='stop')parent.postMessage({type:'html-player-template-stopping',durationMs:window.htmlPlayerStopDuration||600},'*');
 if(typeof window[method]==='function')window[method](method==='update'?JSON.stringify(data):undefined);if(method==='stop')traceTemplate(210);if(method==='update')traceTemplate(215);
});
