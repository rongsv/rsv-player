// Keep the host alive until the downloaded update is verified and staged.
function waitForUpdater(child,{ready,error,timeoutMs=900000}){
 let finished=false;const finish=(fn,value)=>{if(finished)return;finished=true;clearTimeout(timer);fn(value);};
 const timer=setTimeout(()=>{child.kill();finish(error,Error('The updater did not become ready. The app was kept running.'));},timeoutMs);timer.unref?.();
 child.on('message',message=>{if(message?.type==='rsv-updater-ready')finish(ready);});
 child.once('error',e=>finish(error,e));child.once('exit',code=>finish(error,Error(`Updater exited before handoff (${code}). See update.log for details. The app was kept running.`)));
}
module.exports={waitForUpdater};
