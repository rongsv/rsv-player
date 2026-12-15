#pragma once
#include <atomic>
#include <vector>
#include <string>
#include <algorithm>
#include <cstdint>
#include <cstdio>
#include <thread>
#include <chrono>
// Trace storage is allocated/prefaulted before capture. Only numeric stores on
// producer threads. A separate control thread writes the file after capture ends.
struct FrameTraceEvent { uint64_t us,stage,seq,a,b,c; };
static_assert(sizeof(FrameTraceEvent)==48,"Trace wire layout");
class FrameTrace {
 std::vector<FrameTraceEvent> events;
 std::atomic<bool> active{false};std::atomic<uint64_t> writers{0},used{0},overflow{0};
public:
 static uint64_t now(){return std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::steady_clock::now().time_since_epoch()).count();}
 void record(uint64_t stage,uint64_t seq=0,uint64_t a=0,uint64_t b=0,uint64_t c=0){
  if(!active.load(std::memory_order_relaxed))return;writers.fetch_add(1);
  if(active.load(std::memory_order_acquire)){const auto i=used.fetch_add(1);if(i<events.size())events[i]={now(),stage,seq,a,b,c};else overflow.fetch_add(1);}writers.fetch_sub(1);
 }
 void start(){disable();events.assign(65536,{});used=0;overflow=0;active.store(true,std::memory_order_release);}
 void disable(){active=false;while(writers.load())std::this_thread::yield();}
 uint64_t save(const std::string& file){disable();const auto count=std::min<uint64_t>(used.load(),events.size());FILE* out=std::fopen(file.c_str(),"wb");if(!out)return UINT64_MAX;const auto n=std::fwrite(events.data(),sizeof(FrameTraceEvent),count,out);std::fclose(out);return n==count?overflow.load():UINT64_MAX;}
};
