# SDI frame timing capture

Available in the native desktop host, with a running GFX Blackmagic output.
Tracing is off by default. It does not restart either output or change project data.

1. Open **Monitor → Performance** (`/performance.html`) and find **SDI frame trace**.
2. Keep the usual controller/preview windows open. Put VB/STK in the state used
   during the problem (for example, holding the logo).
3. Click **Start trace** and wait for capture to begin.
4. Play and stop the same animated super four times. Leave it on screen about
   6.5 seconds per take and wait about 3 seconds after each stop.
5. Click **Stop & save**. Capture also stops automatically after 120 seconds.
6. Copy the saved directory shown on the page. It contains `summary.json`,
   `metadata.json`, `events.jsonl` and `native.bin`.

Files are local under `~/Library/Application Support/html-player/diagnostics/sdi-traces/`.
They include cue names and template paths; review before sharing. They are not
published through GitHub or project sync automatically.

The recorder correlates accepted takes, template lifecycle and RAF, Chromium paint,
bitmap conversion, pipe submission/flush, native frame arrival and SDI scheduling
with monotonic clocks and frame sequence IDs. Clock offsets use the lowest-latency
of eight round trips; the uncertainty is recorded. Bounded numeric memory buffers
are exported and analyzed in a worker after capture stops. There is no per-frame
file or console logging during playout. Overflow or missing lifecycle markers
invalidate a capture and are reported.

`summary.json` separates startup, entrance, hold, exit and idle. SDI completion
windows are shifted by measured median paint-to-completion delay. This is an
approximation near phase boundaries, not a cable latency measurement. Repeats in
idle/static holds are expected. A declared exit may include a transparent tail;
review the event span before counting those repeats as visible animation stutter.
`longestAnimationArrivalGaps` excludes gaps crossing phase/take boundaries and
compares paint, parent/template RAF, host loop, conversion and reader timings.

The HTTP equivalent is `POST /api/diagnostics/sdi-trace` with JSON
`{"action":"start"}` or `{"action":"stop"}`. `GET` returns capture status.

## 0.1.49 connected-hardware findings

Four takes, 1080p50 external premultiplied key/fill on RSV USHD Mini 1,
with VB/STK holding its logo on UltraStudio Monitor 3G. The controller was open.
These are observations on the development Mac, not measurements of the show Mac
or a recording downstream of the switcher.

| Measurement | Before preparation reuse | After |
| --- | ---: | ---: |
| SDI completions, entire capture | 1903 | 1903 |
| Complete graphics images received | 1692 | 1695 |
| Repeated image versions, including startup/idle/tail | 210 | 207 |
| Late / dropped SDI frames | 0 / 0 | 0 / 0 |
| Repeats inside first-to-last entrance paint spans | 0 / 482 | 1 / 484 |
| Repeats inside first-to-last exit paint spans | 4 / 429 | 3 / 428 |
| Warm take-to-play call, takes 2–4 | 191–198 ms | 144–162 ms |
| Longest internal animation arrival gap | 48.5 ms | 51.6 ms |
| Median paint-to-SDI completion | 96.9 ms | 90.4 ms |

No queue shedding or trace-buffer overflow occurred. Phase and active-span counts
use calibrated timestamps and a median delay estimate; their boundary attribution
has some uncertainty. Raw total repeats are not an animation-stutter score.
The largest gaps began before offscreen paint delivery while parent/template RAF
continued around 20 ms. Bitmap conversion was about 1 ms in those intervals.
The long starvation bursts reported on the show Mac were not reproduced here.

The retained change avoids preparing and updating an unchanged, already prepared
template again at take. Legacy adapters still receive their update; changed data
requires a new preparation acknowledgement. The 120 ms take buffer, animation,
FIFO, alpha and audio behavior are unchanged. No extra latency was introduced.
This improves warm startup; it does **not** establish that the remaining animation
stutter is fixed. Diagnostics are included to capture the affected Mac's bursts.

Layer promotion and detached glyph-cache warming did not consistently help and
were removed. Disabling Graphite made the first take worse (377 ms arrival gap)
and was rejected. No raster-backend override ships.

A connected VB/STK video smoke test advanced 254 SDI completions and 243,712
embedded audio sample frames over the sampled interval, with zero late/dropped
SDI frames and zero audio-pipe drops. Both meter channels remained active.
This checks delivery counters, not a listening test or downstream SDI recording.
