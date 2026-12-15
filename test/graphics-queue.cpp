#include "../native/graphics-queue.hpp"
#include "../native/frame-trace.hpp"
#include <cassert>
#include <iostream>
#include <algorithm>
int main(int argc,char** argv){
 assert(argc>1);{FrameTrace trace;trace.record(20,1);trace.start();for(int i=0;i<66000;i++)trace.record(107,i);assert(trace.save(argv[1])==464);trace.record(20,2);}
 {GraphicsQueue q;q.allocate(4);std::vector<uint8_t> incoming(4,7),latest(4);uint64_t version=0;q.enqueue(incoming,1,1000000);assert(!q.select(latest,version,20000000));assert(q.select(latest,version,40000000));assert(version==1&&latest[0]==7&&q.depth()==0);assert(!q.select(latest,version,60000000));assert(version==1);incoming[0]=8;q.enqueue(incoming,2,61000000);assert(!q.select(latest,version,80000000));assert(q.select(latest,version,100000000));assert(version==2);}
 {GraphicsQueue q;q.allocate(4);std::vector<uint8_t> incoming(4),latest(4);uint64_t version=0;for(int i=1;i<=10;i++){incoming[0]=i;q.enqueue(incoming,i,i*1000000);}assert(q.depth()==4&&q.shed==6&&q.peak==4);for(int i=7;i<=10;i++){assert(q.select(latest,version,(i-6)*20000000));assert(version==uint64_t(i)&&latest[0]==i);}assert(q.depth()==0);assert(!q.select(latest,version,100000000));assert(version==10);}
 // Ordered renderer ingress alternates 35/5 ms: average 50 fps, jittered
 // against 20 ms SDI callbacks. No physical hardware is involved in this model.
 int latestRepeats=0,fifoRepeats=0;uint64_t latestVersion=0,displayedLatest=0,fifoVersion=0,displayedFifo=0;GraphicsQueue q;q.allocate(4);std::vector<uint8_t> pixels(4),selected(4);int received=0;
 for(int tick=1;tick<=603;tick++){
  const uint64_t now=uint64_t(tick)*20000000;
  while(received<600){const uint64_t arrival=uint64_t(received*20+(received%2?25:10))*1000000;if(arrival>now)break;++received;latestVersion=received;pixels[0]=received%256;q.enqueue(pixels,received,arrival);}
  q.select(selected,fifoVersion,now);
  if(tick>3&&tick<=600){if(displayedLatest==latestVersion)latestRepeats++;if(displayedFifo==fifoVersion)fifoRepeats++;}
  displayedLatest=latestVersion;displayedFifo=fifoVersion;
 }
 assert(latestRepeats>100);assert(fifoRepeats==0);assert(q.depth()==0);assert(q.shed==0);assert(q.maxDelayNs<=40000000);
 std::cout<<"{\"simulation\":true,\"animationCallbacks\":597,\"latestRepeats\":"<<latestRepeats<<",\"fifoRepeats\":"<<fifoRepeats<<",\"queueShed\":"<<q.shed<<",\"maxQueueDelayMs\":"<<q.maxDelayNs/1000000.0<<"}\n";
}
