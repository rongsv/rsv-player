// Capture on Chromium's audio rendering thread, independently of graphics/layout.
class PlayoutCapture extends AudioWorkletProcessor {
 constructor(){super();this.pcm=new Int16Array(2048);this.frames=0;this.peaks=[0,0];this.meterFrames=0;}
 process(inputs){
  const channels=inputs[0],left=channels?.[0];if(!left)return true;const right=channels[1]||left;
  for(let i=0;i<left.length;i++){
   this.peaks[0]=Math.max(this.peaks[0],Math.abs(left[i]));this.peaks[1]=Math.max(this.peaks[1],Math.abs(right[i]));this.meterFrames++;
   this.pcm[this.frames*2]=Math.round(Math.max(-1,Math.min(1,left[i]))*32767);
   this.pcm[this.frames*2+1]=Math.round(Math.max(-1,Math.min(1,right[i]))*32767);
   if(++this.frames===1024){const peak=this.meterFrames>=sampleRate/20?this.peaks:null;this.port.postMessage({pcm:this.pcm.buffer,peak},[this.pcm.buffer]);if(peak){this.peaks=[0,0];this.meterFrames=0;}this.pcm=new Int16Array(2048);this.frames=0;}
  }
  return true;
 }
}
registerProcessor('playout-capture',PlayoutCapture);
