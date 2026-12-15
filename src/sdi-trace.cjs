const fs=require('node:fs'),path=require('node:path'),{Worker}=require('node:worker_threads'),{randomUUID}=require('node:crypto');
const now=()=>performance.now()*1000;
class SDITrace{
 constructor(root){this.root=root;this.active=false;this.waiters=new Map();this.clockRequests=new Map();this.last=null;}
 record(stage,seq=0,a=0,b=0,c=0){const s=this.session;if(!this.active||!s)return;if(s.count>=131072){s.overflow++;return;}const i=s.count++*6;s.rows[i]=now();s.rows[i+1]=stage;s.rows[i+2]=seq;s.rows[i+3]=a;s.rows[i+4]=b;s.rows[i+5]=c;}
 request(child,line,key,timeout=5000){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{this.waiters.delete(key);reject(Error('Trace control timed out: '+key));},timeout);this.waiters.set(key,value=>{clearTimeout(timer);this.waiters.delete(key);resolve(value);});child.stdio[4].write(line+'\n');});}
 control(line){const parts=line.trim().split(' ');this.waiters.get(parts[0]+':'+parts[1])?.({parts,at:now()});}
 rendererClock(value){const pending=this.clockRequests.get(value.id);if(pending){this.clockRequests.delete(value.id);pending({rendererUs:value.us,receivedUs:now()});}}
 rendererData(value){this.rendererReply?.(value);this.rendererReply=null;}
 async start(output,metadata){
  if(this.starting)throw Error('A frame trace is being prepared');this.starting=true;try{return await this.begin(output,metadata);}finally{this.starting=false;}
 }
 async begin(output,metadata){
  if(this.active||this.stopping)throw Error('A frame trace is already running');if(!output?.child?.stdio[4]?.writable)throw Error('GFX native output is not running');
  const id=Date.now()+'-'+randomUUID(),dir=path.join(this.root,id);fs.mkdirSync(dir,{recursive:true});
  metadata.rendererProblems=this.rendererProblems||[];const s=this.session={id,dir,output,metadata,rows:new Float64Array(131072*6),count:0,overflow:0,calibration:{native:[],renderer:[]},startedAt:new Date().toISOString()};
  try{
   for(let i=0;i<8;i++){
    const key=randomUUID(),sentUs=now(),reply=await this.request(output.child,'sync '+key,'sync:'+key);const sourceUs=Number(reply.parts[2]);s.calibration.native.push({offsetUs:(sentUs+reply.at)/2-sourceUs,uncertaintyUs:(reply.at-sentUs)/2});
    const rendererSentUs=now(),r=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{this.clockRequests.delete(key);reject(Error('Renderer clock sync timed out'));},3000);this.clockRequests.set(key,value=>{clearTimeout(timer);resolve(value);});output.window.webContents.send('rsv-trace-clock',key);});s.calibration.renderer.push({offsetUs:(rendererSentUs+r.receivedUs)/2-r.rendererUs,uncertaintyUs:(r.receivedUs-rendererSentUs)/2});
   }
   await this.request(output.child,'start '+id,'started:'+id);this.active=true;output.window.webContents.send('rsv-trace-enabled',true);this.record(1);this.pulse=setInterval(()=>this.record(9),10);this.autoStop=setTimeout(()=>this.stop().catch(e=>this.last={error:e.message}),120000);this.autoStop.unref?.();return{id,active:true,maxSeconds:120};
  }catch(e){this.session=null;throw e;}
 }
 command(before,after,input){if(!this.active)return;for(const layer of Object.values(after.layers)){if(layer.channel!==1)continue;const old=Object.values(before.layers).find(v=>v.instance===layer.instance&&v.channel===1);if(!old){this.record(2,layer.instance);this.session.metadata.cues??=[];this.session.metadata.cues.push({instance:layer.instance,id:layer.id,name:layer.name,template:layer.template});}if(layer.holdStartedAt&& !old?.holdStartedAt)this.record(3,layer.instance);}
  for(const layer of Object.values(before.layers))if(layer.channel===1&&!Object.values(after.layers).some(v=>v.instance===layer.instance&&v.channel===1))this.record(4,layer.instance);
 }
 async stop(){
  if(this.stopping)return this.stopping;if(!this.active)throw Error('No frame trace is active');
  this.stopping=this.finish();try{return await this.stopping;}finally{this.stopping=null;}
 }
 async finish(){const s=this.session;this.record(5);this.active=false;clearInterval(this.pulse);clearTimeout(this.autoStop);
  const errors=[];let renderer={buffer:new ArrayBuffer(0),count:0,overflow:0},nativeOverflow=0;
  const rendererDone=new Promise(resolve=>{const timer=setTimeout(()=>{this.rendererReply=null;errors.push('Renderer trace export timed out');resolve();},5000);this.rendererReply=value=>{clearTimeout(timer);renderer=value;resolve();};});
  try{s.output.window.webContents.send('rsv-trace-enabled',false);}catch(e){errors.push('Renderer unavailable: '+e.message);}
  try{const r=await this.request(s.output.child,'stop '+s.id,'saved:'+s.id);nativeOverflow=Number(r.parts[2]);if(nativeOverflow>1e6)errors.push('Native trace file export failed');}catch(e){errors.push(e.message);}await rendererDone;
  const result=await new Promise((resolve,reject)=>{const worker=new Worker(path.join(__dirname,'sdi-trace-worker.cjs'),{workerData:{dir:s.dir,host:s.rows.buffer,hostCount:s.count,renderer:renderer.buffer,rendererCount:renderer.count,metadata:{...s.metadata,calibration:s.calibration,hostOverflow:s.overflow,rendererOverflow:renderer.overflow,nativeOverflow,errors,startedAt:s.startedAt}},transferList:[s.rows.buffer,renderer.buffer]});worker.once('message',resolve);worker.once('error',reject);worker.once('exit',code=>{if(code)reject(Error('Trace analysis worker exited '+code));});});
  this.last=result;this.session=null;return result;
 }
 status(){return{active:this.active,starting:Boolean(this.starting),stopping:Boolean(this.stopping),id:this.session?.id,events:this.session?.count,overflow:this.session?.overflow,last:this.last};}
}
module.exports={SDITrace,traceNow:now};
