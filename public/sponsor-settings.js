let state,mode='edit',dragCue=null;const query=new URLSearchParams(location.search),$=id=>document.getElementById(id),el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
function options(select,items,value){select.replaceChildren(...items.map(i=>new Option(i.name,i.id)));select.value=value;}
function scope(full){const p=full.projects.find(p=>p.id===query.get('project'));if(!p)throw Error('Project no longer exists');const r=p.rundowns.find(r=>r.id===query.get('rundown'));if(!r)throw Error('Show no longer exists');return{...full,projectId:p.id,rundownId:r.id,rundown:query.get('lane')==='sponsor'&&!r.unified?r.sponsorCues||[]:r.cues};}
async function send(input){const r=await fetch('/api/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...input,rundownId:query.get('rundown'),lane:query.get('lane')})}),d=await r.json();if(!r.ok){$('message').textContent=d.error;return null;}state=scope(d);$('message').textContent='Saved';render();return state;}
function render(){const cue=state.rundown.find(c=>c.id===query.get('cue'));if(!cue){$('message').textContent='Cue no longer exists';return;}const card=el('article');card.append(el('div',undefined,'cue-top'));$('settingsContent').replaceChildren(card);sponsorOpen.add(cue.id);renderSpecialSettings(cue,card);}
function showSettingsError(error){$('message').textContent='Could not load sponsor settings: '+error.message;$('retrySettings').hidden=false;}
async function loadSettings(){
 $('message').textContent='Loading sponsor settings…';$('retrySettings').hidden=true;
 try{
  const read=async url=>{const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error(`Request failed (${r.status})`);return r.json();};
  const [full,assets]=await Promise.all([read('/api/state'),read('/api/media')]);
  mediaAssets=assets;state=scope(full);render();$('message').textContent='';
 }catch(error){showSettingsError(error);}
}
$('retrySettings').onclick=loadSettings;
addEventListener('error',e=>showSettingsError(e.error||Error(e.message||'Page failed to load')));
addEventListener('unhandledrejection',e=>{showSettingsError(e.reason||Error('Request failed'));});
loadSettings();
addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();parent.postMessage({type:'html-player-close-settings'},location.origin);}});
