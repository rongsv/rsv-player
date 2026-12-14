const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function launchEnvironment(environment,data){const env={...environment,RSV_DATA_HOME:data};for(const key of ['ELECTRON_RUN_AS_NODE','NODE_CHANNEL_FD','NODE_CHANNEL_SERIALIZATION_MODE','NODE_OPTIONS','NODE_PATH','RSV_PUBLIC_ROOT','RSV_MEDIA_DIR'])delete env[key];return env;}
async function waitForParentExit(pid,{alive=value=>{try{process.kill(value,0);return true;}catch(e){if(e.code==='ESRCH')return false;throw e;}},pause=delay,timeoutMs=120000,now=Date.now}={}){
 if(!Number.isSafeInteger(pid)||pid<=1||pid===process.pid)throw Error('Invalid updater parent process');const deadline=now()+timeoutMs;while(alive(pid)){if(now()>=deadline)throw Error('Previous app process has not exited; refusing to launch a second instance');await pause(250);}
}
async function appHealth(port){try{const r=await fetch(`http://127.0.0.1:${port}/api/app/health`,{signal:AbortSignal.timeout(1000)});return r.ok?await r.json():null;}catch{return null;}}
async function relaunchApp({runtime,data,port,expectedVersion},{spawnProcess=spawn,environment=process.env,probe=appHealth,pause=delay,now=Date.now,timeoutMs=30000}={}){
 fs.mkdirSync(data,{recursive:true});const logFile=path.join(data,'update-relaunch.log'),fd=fs.openSync(logFile,'a');let child;
 try{child=spawnProcess(runtime,[],{cwd:data,env:launchEnvironment(environment,data),detached:true,stdio:['ignore',fd,fd]});}finally{fs.closeSync(fd);}
 let failure;child.once('error',e=>failure=e);child.once('exit',(code,signal)=>failure=Error(`New app exited (${code??signal})`));child.unref();
 const deadline=now()+timeoutMs;
 while(now()<deadline){if(failure)throw Error(failure.message+'; see '+logFile);const health=await probe(port);if(health?.pid===child.pid&&health.version===expectedVersion)return health;await pause(250);}
 throw Error(`App process ${child.pid} did not confirm version ${expectedVersion}; see ${logFile}`);
}
module.exports={launchEnvironment,waitForParentExit,relaunchApp};
