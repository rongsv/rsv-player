// Manual, content-addressed project snapshots. Cloud software transports the folder;
// playout always uses verified local copies, never files streamed from Drive.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {readSettings,writeSettings}=require('./settings.cjs');
const FORMAT='rsv-project-sync',VERSION=1;
const stable=value=>value&&typeof value==='object'?Array.isArray(value)?value.map(stable):Object.fromEntries(Object.keys(value).sort().filter(k=>value[k]!==undefined).map(k=>[k,stable(value[k])])):value;
const canonical=value=>JSON.stringify(stable(value));
const digest=value=>crypto.createHash('sha256').update(canonical(value)).digest('hex');
async function hashFile(file){const hash=crypto.createHash('sha256');for await(const chunk of fs.createReadStream(file))hash.update(chunk);return hash.digest('hex');}
function safePath(base,relative){if(typeof relative!=='string'||relative.includes('\\')||relative.split('/').some(p=>!p||p==='.'||p==='..')||path.isAbsolute(relative))throw Error('Unsafe sync file path');const target=path.resolve(base,relative);if(!target.startsWith(path.resolve(base)+path.sep))throw Error('Unsafe sync file path');return target;}
function noLinks(base,target){let current=path.resolve(base);for(const part of path.relative(current,target).split(path.sep)){current=path.join(current,part);if(fs.existsSync(current)&&fs.lstatSync(current).isSymbolicLink())throw Error('Sync destination must not contain symbolic links');}}
function folderPath(folder){if(typeof folder!=='string'||!path.isAbsolute(folder)||folder==='/'||folder.includes('\0'))throw Error('Choose an absolute local Google Drive folder path');return path.resolve(folder);}
function references(project){const ids=new Set();const visit=value=>{if(!value||typeof value!=='object')return;for(const[k,v]of Object.entries(value)){if((k==='assetId'||k==='logoAssetId')&&v)ids.add(v);else visit(v);}};visit(project);for(const key of ['background','logo','heading'])if(project.sponsor?.[key])ids.add(project.sponsor[key]);return [...ids].sort();}
async function atomicJSON(file,value){await fs.promises.mkdir(path.dirname(file),{recursive:true});const temp=file+'.'+crypto.randomUUID()+'.tmp';await fs.promises.writeFile(temp,JSON.stringify(value,null,2)+'\n');await fs.promises.rename(temp,file);}
function projectContent(snapshot){const project=structuredClone(snapshot.project);for(const show of project.rundowns){delete show.selectedId;delete show.sponsorSelectedId;}return{project,timing:snapshot.timing,media:snapshot.media,files:snapshot.files};}
class ProjectSync{
 constructor({library,publicRoot,settingsFile,backupRoot,downloadWaitMs=900000,retryDelayMs=2000}){Object.assign(this,{library,publicRoot,settingsFile,backupRoot,downloadWaitMs,retryDelayMs});this.busy=false;this.progress=null;}
 connection(id){return readSettings(this.settingsFile).projectSync?.[id]||null;}
 remember(id,value){const settings=readSettings(this.settingsFile);settings.projectSync={...settings.projectSync,[id]:value};writeSettings(this.settingsFile,settings);}
 headFile(folder,id){if(!/^[\w-]+$/.test(id))throw Error('Invalid project identity');return path.join(folderPath(folder),'projects',id,'HEAD.json');}
 async head(folder,id){try{const h=JSON.parse(await fs.promises.readFile(this.headFile(folder,id),'utf8'));if(h.format!==FORMAT||h.version!==VERSION||!/^[a-f0-9]{64}$/.test(h.revision))throw Error('Invalid project sync head');return h;}catch(e){if(e.code==='ENOENT')return null;throw e;}}
 async list(folder){folder=folderPath(folder);let dirs;try{dirs=await fs.promises.readdir(path.join(folder,'projects'),{withFileTypes:true});}catch(e){if(e.code==='ENOENT')return[];throw e;}const result=[];for(const entry of dirs){if(!entry.isDirectory()||!/^\w[\w-]*$/.test(entry.name))continue;const id=entry.name,h=await this.head(folder,id);if(h)result.push({...h,projectId:id});}return result;}
 async capture(state,id){
  const project=state.projects.find(p=>p.id===id);if(!project)throw Error('Unknown project');
  const files={},sources={},media={};
  const add=async(relative,source)=>{const stat=await fs.promises.lstat(source);if(!stat.isFile()||stat.isSymbolicLink())throw Error('Sync requires regular local files: '+relative);files[relative]={sha256:await hashFile(source),bytes:stat.size};sources[relative]=source;};
  for(const id of references(project)){const a=this.library.assets[id];if(!a||a.status!=='ready'||!a.file)throw Error('Project media is not ready: '+id);media[id]=structuredClone(a);for(const key of ['file','original'])if(a[key])await add(`media/${id}/${a[key]}`,safePath(this.library.root,`${id}/${a[key]}`));}
  const walk=async(dir,prefix)=>{if(!fs.existsSync(dir))return;for(const entry of (await fs.promises.readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){if(entry.name==='.DS_Store')continue;const file=path.join(dir,entry.name),relative=prefix+'/'+entry.name;if(entry.isDirectory())await walk(file,relative);else await add(relative,file);}};
  await walk(path.join(this.publicRoot,'templates'),'templates');await walk(path.join(this.publicRoot,'assets'),'public-assets');
  const active=state.projectId===id,snapshot={format:FORMAT,version:VERSION,project:structuredClone(project),timing:structuredClone(state.timing),rundownId:active?state.rundownId:project.rundowns[0]?.id,selectedId:active?state.selectedId:null,media,files};
  return{snapshot,sources,revision:digest(projectContent(snapshot))};
 }
 async waitForDownload(read,label){
  const deadline=Date.now()+this.downloadWaitMs;
  for(;;){this.progress={...this.progress,phase:'downloading',file:label,message:'Waiting for Google Drive to download / verify '+label};try{return await read();}catch(error){if(!(error instanceof SyntaxError)&&!['ENOENT','EIO','EBUSY','ETIMEDOUT','EAGAIN','ENETDOWN','ENETUNREACH','ECONNRESET','EINTR','ENXIO','EDRIVEPENDING'].includes(error.code))throw error;if(Date.now()>=deadline)throw Error('Google Drive has not finished downloading '+label+'. Check that Drive is running and connected, then Pull again. Your local project was not replaced.');await new Promise(r=>setTimeout(r,this.retryDelayMs));}}
 }
 async exclusive(fn){if(this.busy)throw Error('A project sync is already running');this.busy=true;this.progress={phase:'checking',message:'Checking project files'};try{return await fn();}finally{this.busy=false;}}
 async publish(state,id,folder){return this.exclusive(async()=>{
  folder=folderPath(folder);const old=await this.head(folder,id),connection=this.connection(id),capture=await this.capture(state,id),{snapshot,sources,revision}=capture;
  if(old&&old.revision!==revision&&(connection?.folder!==folder||connection?.revision!==old.revision))throw Error('Cloud project changed on another Mac. Pull it before publishing; nothing was overwritten.');
  let copiedFiles=0,reusedFiles=0,bytesCopied=0;
  for(const[relative,file]of Object.entries(snapshot.files)){const target=path.join(folder,'objects',file.sha256);if(fs.existsSync(target)&&await hashFile(target)===file.sha256){reusedFiles++;continue;}await fs.promises.mkdir(path.dirname(target),{recursive:true});const temp=target+'.'+crypto.randomUUID()+'.tmp';try{await fs.promises.copyFile(sources[relative],temp);if(await hashFile(temp)!==file.sha256)throw Error('File changed during sync: '+relative);await fs.promises.rename(temp,target);}finally{await fs.promises.rm(temp,{force:true});}copiedFiles++;bytesCopied+=file.bytes;}
  // Only publish HEAD after all referenced immutable objects and metadata exist.
  const current=await this.head(folder,id);if(current?.revision!==old?.revision)throw Error('Cloud project changed during upload. Retry after pulling.');
  const revisionFile=path.join(folder,'projects',id,'revisions',revision+'.json');if(!fs.existsSync(revisionFile))await atomicJSON(revisionFile,snapshot);
  const head={format:FORMAT,version:VERSION,revision,name:snapshot.project.name,updatedAt:new Date().toISOString()};await atomicJSON(this.headFile(folder,id),head);
  this.remember(id,{folder,revision,localRevision:revision,lastPublishedAt:head.updatedAt});return{projectId:id,revision,copiedFiles,reusedFiles,bytesCopied};
 });}
 async pull(state,id,folder,{replaceLocal=false}={}){return this.exclusive(async()=>{
  folder=folderPath(folder);const head=await this.head(folder,id);if(!head)throw Error('No published project found in that folder');
  const snapshot=await this.waitForDownload(async()=>JSON.parse(await fs.promises.readFile(path.join(folder,'projects',id,'revisions',head.revision+'.json'),'utf8')),'project snapshot');
  if(snapshot.format!==FORMAT||snapshot.version!==VERSION||snapshot.project?.id!==id||!Array.isArray(snapshot.project.templates)||!snapshot.project.rundowns?.length||digest(projectContent(snapshot))!==head.revision)throw Error('Invalid or incomplete project snapshot');
  const existing=state.projects.find(p=>p.id===id),connection=this.connection(id);
  if(existing&&!replaceLocal){const local=await this.capture(state,id);if(local.revision!==head.revision&&(connection?.folder!==folder||connection?.localRevision!==local.revision))throw Error('Local project has unpublished changes. Publish them first, or choose Replace local changes (a backup is kept).');}
  const plans=[];let checked=0;const total=Object.keys(snapshot.files||{}).length;
  for(const[relative,info]of Object.entries(snapshot.files||{})){
   if(!/^[a-f0-9]{64}$/.test(info.sha256)||!Number.isSafeInteger(info.bytes)||info.bytes<0)throw Error('Invalid sync checksum');
   const parts=relative.split('/');let destination;
   if(parts[0]==='media'&&parts.length===3)destination=safePath(this.library.root,parts.slice(1).join('/'));
   else if(parts[0]==='templates')destination=safePath(path.join(this.publicRoot,'templates'),parts.slice(1).join('/'));
   else if(parts[0]==='public-assets')destination=safePath(path.join(this.publicRoot,'assets'),parts.slice(1).join('/'));
   else throw Error('Unknown project file location');
   noLinks(parts[0]==='media'?this.library.root:this.publicRoot,destination);
   this.progress={phase:'checking',file:relative,completed:checked++,total,message:'Checking / downloading '+relative};
   if(fs.existsSync(destination)&&await hashFile(destination)===info.sha256){plans.push({reuse:true});continue;}
   const source=path.join(folder,'objects',info.sha256);await this.waitForDownload(async()=>{const checksum=await hashFile(source),stat=await fs.promises.stat(source);if(stat.size!==info.bytes||checksum!==info.sha256){const error=Error('Drive file is incomplete');error.code='EDRIVEPENDING';throw error;}},relative);
   plans.push({relative,source,destination,info});
  }
  for(const assetId of references(snapshot.project)){const asset=snapshot.media?.[assetId];if(!asset||!snapshot.files[`media/${assetId}/${asset.file}`])throw Error('Snapshot is missing referenced media: '+assetId);}
  const backup=path.join(this.backupRoot,new Date().toISOString().replace(/[:.]/g,'-')+'-'+crypto.randomUUID());await fs.promises.mkdir(backup,{recursive:true});
  await atomicJSON(path.join(backup,'state.json'),state);await atomicJSON(path.join(backup,'library.json'),this.library.assets);
  let copiedFiles=0,reusedFiles=0,bytesCopied=0;
  for(const plan of plans){this.progress={phase:'installing',completed:copiedFiles+reusedFiles,total:plans.length,message:'Installing verified local files'};if(plan.reuse){reusedFiles++;continue;}const{relative,source,destination,info}=plan;if(fs.existsSync(destination)){const save=safePath(backup,'files/'+relative);await fs.promises.mkdir(path.dirname(save),{recursive:true});await fs.promises.copyFile(destination,save);}await fs.promises.mkdir(path.dirname(destination),{recursive:true});const temp=destination+'.'+crypto.randomUUID()+'.tmp';try{await fs.promises.copyFile(source,temp);if(await hashFile(temp)!==info.sha256)throw Error('Drive file changed while downloading; retry');await fs.promises.rename(temp,destination);}finally{await fs.promises.rm(temp,{force:true});}copiedFiles++;bytesCopied+=info.bytes;}
  for(const[assetId,asset]of Object.entries(snapshot.media))this.library.assets[assetId]={...asset,id:assetId,status:'ready',url:`/media/${assetId}/${asset.file}`};this.library.save();
  const next=structuredClone(state),index=next.projects.findIndex(p=>p.id===id);if(index<0)next.projects.push(snapshot.project);else next.projects[index]=snapshot.project;
  next.projectId=id;next.rundownId=snapshot.project.rundowns.some(r=>r.id===snapshot.rundownId)?snapshot.rundownId:snapshot.project.rundowns[0].id;next.selectedId=snapshot.selectedId||null;next.timing=snapshot.timing;next.layers={};next.mediaSession=null;next.sponsorLock=null;next.revision++;
  // Caller commits state before checkpointing, so a failed persistence is retryable.
  return{state:next,checkpoint:{folder,revision:head.revision,localRevision:head.revision,lastPulledAt:new Date().toISOString()},result:{projectId:id,name:snapshot.project.name,revision:head.revision,copiedFiles,reusedFiles,bytesCopied,backup}};
 });}
}
module.exports={ProjectSync,hashFile,references,safePath,projectContent};
