const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),vm=require('node:vm'),{createServer}=require('../src/server.cjs');
test('media renderer receives no GFX-only state updates, but does receive media changes',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,packets=[];let request,response;
 const command=async input=>{const r=await fetch(base+'/api/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});const data=await r.json();assert.equal(r.status,200,data.error);return data;};
 try{
  await new Promise(resolve=>{request=http.get(base+'/api/events?slim=1&media=1',r=>{response=r;r.on('data',chunk=>{packets.push(chunk.toString());resolve();});});});assert.deepEqual(JSON.parse(packets[0].split('data: ')[1]),{mediaSession:null});
  await command({action:'play',id:'super'});await command({action:'stop',id:'super'});await new Promise(r=>setTimeout(r,40));assert.equal(packets.length,1);
  const state=await command({action:'special-add',kind:'empty'}),cue=state.rundown.at(-1);await command({action:'play',id:cue.id});await new Promise(r=>setTimeout(r,40));assert.equal(packets.length,2);assert.ok(JSON.parse(packets[1].split('data: ')[1]).mediaSession);assert.equal(Object.keys(JSON.parse(packets[1].split('data: ')[1])).length,1);
 }finally{response?.destroy();request?.destroy();server.closeAllConnections();await new Promise(r=>server.close(r));}
});
test('rundown redraws reuse still thumbnails instead of allocating video decoders per take',async()=>{
 const videos=[],context={document:{createElement:type=>{if(type==='canvas')return{getContext:()=>({drawImage(){}}),toDataURL:()=> 'data:image/jpeg;cached'};const video={pause(){},removeAttribute(){},load(){}};videos.push(video);return video;}},setTimeout,clearTimeout};vm.createContext(context);const source=fs.readFileSync('public/sponsor-editor.js','utf8'),start=source.indexOf('const videoThumbnails='),end=source.indexOf('function renderVbCue',start);vm.runInContext(source.slice(start,end),context);
 const first=context.videoThumbnail('/film.mp4'),second=context.videoThumbnail('/film.mp4');assert.equal(first,second);assert.equal(videos.length,1);videos[0].onloadeddata();assert.equal(await first,'data:image/jpeg;cached');assert.equal(await context.videoThumbnail('/film.mp4'),'data:image/jpeg;cached');assert.equal(videos.length,1);
});
