#pragma once
#include <array>
#include <vector>
#include <cstdint>
// Caller holds the engine mutex. All pixel storage is allocated before playback;
// enqueue/select only exchange buffers, never allocate in the scheduling callback.
class GraphicsQueue {
  struct Frame { std::vector<uint8_t> pixels; uint64_t version=0,receivedNs=0; };
  std::array<Frame,4> frames;
  size_t head=0,count=0;
  bool priming=true,waited=false;
public:
  uint64_t shed=0,peak=0,lastDelayNs=0,maxDelayNs=0;
  size_t depth() const { return count; }
  size_t capacity() const { return frames.size(); }
  void allocate(size_t bytes){ for(auto& frame:frames)frame.pixels.resize(bytes); }
  void enqueue(std::vector<uint8_t>& pixels,uint64_t version,uint64_t nowNs){
    if(count==frames.size()){head=(head+1)%frames.size();--count;++shed;}
    auto& frame=frames[(head+count)%frames.size()];frame.pixels.swap(pixels);frame.version=version;frame.receivedNs=nowNs;
    ++count;if(count>peak)peak=count;
  }
  bool select(std::vector<uint8_t>& latest,uint64_t& version,uint64_t nowNs){
    if(!count){priming=true;waited=false;return false;}
    // Prime by no more than one callback, even for a solitary static update.
    if(priming&&count==1&&!waited){waited=true;return false;}
    priming=false;auto& frame=frames[head];latest.swap(frame.pixels);version=frame.version;
    lastDelayNs=nowNs>=frame.receivedNs?nowNs-frame.receivedNs:0;if(lastDelayNs>maxDelayNs)maxDelayNs=lastDelayNs;
    head=(head+1)%frames.size();--count;return true;
  }
};
