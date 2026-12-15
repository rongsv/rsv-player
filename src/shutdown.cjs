// Electron does not await an async before-quit listener. Hold the first quit
// until native outputs finish, then allow exactly one final quit through.
function installShutdown(app,{begin,stop,onError=console.error}){
 let pending,finished=false;
 app.on('before-quit',event=>{
  if(finished)return;
  event.preventDefault();if(pending)return;
  pending=Promise.resolve().then(begin).then(stop).catch(onError).finally(()=>{finished=true;app.quit();});
 });
}
module.exports={installShutdown};
