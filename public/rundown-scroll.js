// Keep native scroll anchoring out of DOM replacement; follow only cursor changes.
class RundownScroll {
 constructor({surface,list,transport,button,storage,key,integrated}){Object.assign(this,{surface,list,transport,button,storage,key,integrated});this.follow=storage.getItem(key)!=='false';this.lastSelection=null;this.paintButton();button.onclick=()=>{this.follow=!this.follow;storage.setItem(key,String(this.follow));this.paintButton();if(this.follow)this.reveal();};}
 paintButton(){this.button.classList.toggle('active',this.follow);this.button.setAttribute('aria-pressed',String(this.follow));this.button.title=this.follow?'Follow selected cue: on':'Follow selected cue: off';}
 bounds(){const rect=this.integrated?this.surface.getBoundingClientRect():{top:0,bottom:innerHeight};return{top:Math.max(rect.top,this.transport.getBoundingClientRect().bottom)+8,bottom:rect.bottom-8};}
 capture(){const bounds=this.bounds(),anchor=[...this.list.querySelectorAll('.cue-shell')].find(node=>node.getBoundingClientRect().bottom>bounds.top);return{top:this.surface.scrollTop,anchor:anchor?.dataset.cueId,offset:anchor?anchor.getBoundingClientRect().top-bounds.top:0};}
 restore(saved,selection){const anchor=saved.anchor&&[...this.list.querySelectorAll('.cue-shell')].find(node=>node.dataset.cueId===saved.anchor);if(anchor)this.surface.scrollTop+=anchor.getBoundingClientRect().top-this.bounds().top-saved.offset;else this.surface.scrollTop=saved.top;const changed=selection!==this.lastSelection;this.lastSelection=selection;if(this.follow&&changed)this.reveal();}
 reveal(){
  const selected=this.list.querySelector('.cue-card.selected'),target=selected?.querySelector?.('.lyric-slide.selected')||selected;if(!target)return;
  // Group headings are context, not cues. Expanded songs contribute their
  // individual slides rather than the entire song card to the previous-cue count.
  const cues=[...this.list.querySelectorAll('.cue-card, .lyric-slide')].filter(node=>!node.querySelector?.('.lyric-slide')&&node.getBoundingClientRect().height>0);
  const index=cues.indexOf(target),previous=index>0?cues[index-1]:target,bounds=this.bounds();
  this.surface.scrollTop=Math.max(0,this.surface.scrollTop+previous.getBoundingClientRect().top-bounds.top);
 }

}
if(typeof module!=='undefined')module.exports={RundownScroll};
