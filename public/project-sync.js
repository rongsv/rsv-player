let syncBusy=false;
const syncRequest=async input=>{const response=await fetch('/api/project-sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}),data=await response.json();if(!response.ok)throw Error(data.error||'Project sync failed');return data;};
function syncMessage(text){$('syncMessage').textContent=text;}
async function readSyncFolder(){
 const folder=$('syncFolder').value.trim(),result=await syncRequest({action:'status',projectId,folder});localStorage.setItem('rsv-sync-folder',folder);
 $('syncRemote').replaceChildren(...result.projects.map(p=>new Option(`${p.name} · ${new Date(p.updatedAt).toLocaleString()}`,p.projectId)));if(projectId)$('syncRemote').value=projectId;
 syncMessage(result.projects.length?'Folder ready. Choose Publish on the editing Mac, Pull on the show Mac.':'No published projects here yet. Publish from the editing Mac first.');
}
async function syncWork(action){
 if(syncBusy)return;const id=action==='publish'?projectId:($('syncRemote').value||projectId);if(!id){syncMessage(action==='publish'?'Open a project before publishing.':'Read the folder and choose a project first.');return;}
 if(action==='pull'&&$('syncReplace').checked&&!confirm('Replace this local project with the Drive version? A backup will be saved.'))return;
 const folder=$('syncFolder').value.trim();syncBusy=true;const controls=[...$('syncDialog').querySelectorAll('button,input,select')];controls.forEach(b=>b.disabled=true);syncMessage(action==='pull'?'Downloading from Google Drive as needed… Leave the app and Drive open; the first Pull can take a while.':'Checking and copying changed files… Leave the app open.');
 const progressTimer=setInterval(async()=>{try{const r=await fetch('/api/project-sync/progress'),p=await r.json();if(syncBusy&&p.busy&&p.progress)syncMessage((p.progress.message||'Syncing…')+(p.progress.total?` (${p.progress.completed+1}/${p.progress.total})`:'')+'. Leave Google Drive running.');}catch{}},1000);
 try{const result=await syncRequest({action,projectId:id,folder,replaceLocal:$('syncReplace').checked});localStorage.setItem('rsv-sync-folder',folder);syncMessage(`${action==='publish'?'Published':'Pulled'}: ${result.copiedFiles} files copied, ${result.reusedFiles} reused (${(result.bytesCopied/1048576).toFixed(1)} MB copied). ${action==='publish'?'Wait for Google Drive to finish uploading before pulling on the other Mac.':'Local project ready.'}`);if(action==='pull'){location.href=`projects.html?project=${encodeURIComponent(result.projectId)}`;}}
 catch(error){syncMessage(error.message);}finally{clearInterval(progressTimer);syncBusy=false;controls.forEach(b=>b.disabled=false);$('syncPublish').disabled=!projectId;}
}
$('projectSync').onclick=async()=>{$('syncDialog').showModal();$('syncPublish').disabled=!projectId;$('syncReplace').checked=false;try{const result=await syncRequest({action:'status',projectId});$('syncFolder').value=result.connection?.folder||localStorage.getItem('rsv-sync-folder')||'';if($('syncFolder').value)await readSyncFolder();else syncMessage('Choose the RSV Player Sync folder inside your local Google Drive.');}catch(error){syncMessage(error.message);}};
$('syncBrowse').onclick=async()=>{try{const result=await syncRequest({action:'choose-folder'});if(result.folder){$('syncFolder').value=result.folder;await readSyncFolder();}}catch(error){syncMessage(error.message);}};
$('syncRead').onclick=()=>readSyncFolder().catch(error=>syncMessage(error.message));$('syncPublish').onclick=()=>syncWork('publish');$('syncPull').onclick=()=>syncWork('pull');$('syncClose').onclick=()=>$('syncDialog').close();$('syncDialog').addEventListener('cancel',e=>{if(syncBusy)e.preventDefault();});
