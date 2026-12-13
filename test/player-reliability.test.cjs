const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=file=>fs.readFileSync(file,'utf8');
function audioHarness(){
 let resolveModule,failModule,loads=0,resumes=0,monitorCalls=0;
 const gain=()=>({gain:{value:1},connect(){}}),context={window:{nativeAudio:{meter(){},write(){}}},AudioContext:class{constructor(){this.state='running';this.destination={};this.audioWorklet={addModule:()=>{loads++;return new Promise((r,j)=>{resolveModule=r;failModule=j;});}};}createGain(){return gain();}createMediaElementSource(){return{connect(){}};}async resume(){resumes++;this.state='running';}},AudioWorkletNode:class{constructor(){this.port={};}connect(){}}};
 vm.createContext(context);vm.runInContext(read('public/media-player/engine.js'),context);
 const player=Object.create(context.window.SponsorPlayer.prototype);Object.assign(player,{audioMode:'native',musicNodes:[{}],slots:[{video:{}}],vb:{},configureMonitoring(){monitorCalls++;return new Promise(()=>{});}});
 return{player,resolve:()=>resolveModule(),reject:()=>failModule(Error('Load failed')),get loads(){return loads;},get resumes(){return resumes;},get monitorCalls(){return monitorCalls;}};
}
test('concurrent audio startup shares one completed graph and does not wait for monitoring discovery',async()=>{
 const h=audioHarness();let finished=0;const first=h.player.audio().then(()=>finished++),second=h.player.audio().then(()=>finished++);
 assert.equal(h.loads,1);await Promise.resolve();assert.equal(finished,0);h.resolve();await Promise.all([first,second]);assert.equal(finished,2);assert.equal(h.monitorCalls,1);
 h.player.context.state='suspended';await h.player.audio();assert.equal(h.player.context.state,'running');assert.equal(h.loads,1);
});
test('failed worklet startup can retry without recreating media element sources',async()=>{
 const h=audioHarness(),first=h.player.audio();const graph=h.player.context;h.reject();await assert.rejects(first,/Load failed/);const retry=h.player.audio();assert.equal(h.loads,2);h.resolve();await retry;assert.equal(h.player.context,graph);assert.ok(h.player.capture);
});
test('native meter reports actual captured stereo samples without changing PCM blocks',()=>{
 let Processor;const messages=[],context={sampleRate:48000,AudioWorkletProcessor:class{constructor(){this.port={postMessage:m=>messages.push(m)};}},registerProcessor:(_name,value)=>Processor=value};vm.createContext(context);vm.runInContext(read('public/media-player/audio-capture.js'),context);const processor=new Processor();
 for(let n=0;n<24;n++)processor.process([[new Float32Array(128).fill(.25),new Float32Array(128).fill(-.5)]]);
 assert.equal(messages.length,3);for(const message of messages){const pcm=new Int16Array(message.pcm);assert.equal(pcm.length,2048);assert.equal(pcm[0],8192);assert.equal(pcm[1],-16383);}assert.deepEqual(Array.from(messages.at(-1).peak),[.25,.5]);
});
test('rundown timer follows manual fade instead of remaining film duration',()=>{
 const node={},context={state:{mediaSession:{mode:'video',durationMs:100000,playing:true,startedAt:1000,fading:true,fadeStartedAt:10000}},Date:{now:()=>11000},$:()=>node};vm.createContext(context);const source=read('public/controller.js'),start=source.indexOf('function paintVbTimer()'),end=source.indexOf('setInterval(paintVbTimer',start);vm.runInContext(source.slice(start,end)+'paintVbTimer();',context);assert.equal(node.textContent,'FADE 0:01');
 context.state.mediaSession.mode='empty';context.paintVbTimer();assert.equal(node.hidden,true);
});
test('reopening settings cannot be blanked by a queued close event or a stale child',()=>{
 let close;const frames=[];const dialog={open:false,addEventListener:(_event,fn)=>close=fn,showModal(){this.open=true;},close(){this.open=false;}},old={replaceWith(frame){frames.push(frame);}};
 const context={document:{getElementById:id=>id==='sponsorSettings'?dialog:id==='settingsFrame'?old:{},createElement:()=>({replaceWith(frame){frames.push(frame);}})}};vm.createContext(context);const source=read('public/workspace.js'),start=source.indexOf("const settingsDialog="),end=source.indexOf("document.getElementById('closeSettings')",start);vm.runInContext(source.slice(start,end),context);
 context.openSettings('first','First');context.closeSettings();context.openSettings('second','Second');close();assert.equal(frames.at(-1).src,'second');assert.equal(frames.length,2);assert.equal(dialog.open,true);
});
test('settings fetch failure is visible and retryable, and missing project is explained',async()=>{
 const nodes=Object.fromEntries(['message','retrySettings','settingsContent'].map(id=>[id,{}]));const listeners={},context={URLSearchParams,location:{search:'?project=gone&rundown=show'},document:{getElementById:id=>nodes[id]},addEventListener:(event,fn)=>listeners[event]=fn,fetch:async()=>{throw Error('Offline');},AbortSignal:{timeout:()=>({})},parent:{postMessage(){}}};vm.createContext(context);vm.runInContext(read('public/sponsor-settings.js'),context);await context.loadSettings();assert.match(nodes.message.textContent,/Offline/);assert.equal(nodes.retrySettings.hidden,false);assert.throws(()=>context.scope({projects:[]}),/Project no longer exists/);
});
