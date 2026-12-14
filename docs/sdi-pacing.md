# Key/fill frame pacing (v0.1.43)

The key/fill helper previously selected the newest received image on each scheduling
callback. Two images arriving between callbacks could overwrite one another, leaving
an identical image at the following callback despite an average 50 fps renderer rate.

Key/fill now uses four preallocated FIFO slots, swaps pixel buffers without copying
or allocating in the scheduler, and primes by at most one callback after idle. A lone
static update is consumed by the second callback, even when no further paints arrive.
The queue drains when painting stops. Overflow discards the oldest pending image,
keeping the output near real time. Fill-only conversion/playback, PCM audio and
premultiplied/straight alpha conversion retain their existing paths.

At 1080p50 the intentional priming tick is 20 ms. Normal animation buffering adds
roughly one frame; backlog is capped at four pending frames (up to four ticks to
drain at normal callback cadence), in addition to the existing three-frame SDI
scheduling pool. These are design bounds, not measured click-to-cable latency.
A missing renderer frame or a hardware scheduling stall can still cause a repeat.

## Software verification on the development Mac

- Native helper rebuilt with the installed DeckLink SDK.
- 118 tests passed; syntax/environment checks passed. No device was connected.
- Native queue tests: solitary update, idle/resume, FIFO ordering, four-frame capacity,
  oldest-frame shedding, tail draining and byte preservation.
- Synthetic ordered ingress alternating 35/5 ms, with 20 ms scheduling callbacks:
  597 animation callbacks; latest-only repeated 299, FIFO repeated 0; queue shed 0;
  maximum receive-to-selection queue delay 30 ms. This is a deterministic software
  model, not an SDI before/after measurement. It does not reproduce OS/driver timing.
- Existing fill-only, audio capture, alpha conversion and project sync regression
  tests pass. Actual VB/STK video/audio and external key/fill remain hardware tests.

## Metrics and physical verification

The helper retains `completed`, `received`, `repeated`, `late`, `dropped`, and adds:

- `graphicsFIFO`: pacing enabled (key/fill only).
- `queueDepth`, `queuePeak`: current/maximum pending images, at most four.
- `queueShed`: images discarded at FIFO overflow; distinct from device `dropped`.
- `queueLastMs`, `queueMaxMs`: measured ingress-to-selection time inside the FIFO,
  excluding pipe transport, rendering, and scheduled SDI output lead.

`repeated` retains its pre-existing meaning: selected image version reused at the
scheduling callback. It is not a pixel-content comparison and includes idle holds.
The callback prepares a pooled frame for a future SDI tick. Counter samples must
therefore account for the scheduling lead when separating animation from idle.

The operator-provided v0.1.42 baseline is 46 repeats / 603 output frames (worst
interval 11 / 51), zero late/dropped, zero renderer superseded. No physical after
result is available on the development Mac. On the affected Mac, repeat four takes
of the same graphic at 1080p50, external key/fill, premultiplied alpha. Record all
counter deltas and queue telemetry during entrance/exit separately from idle/holds;
measure click-to-cable latency externally. Confirm no new late/dropped frames, check
single-frame clears/static takes, and smoke-test VB/STK video plus audio.

For an A/B comparison with the same build, launch the app with
`RSV_GFX_PACING=latest` to disable this FIFO on the GFX helper. Quit the existing app
first. Omit that environment variable for normal FIFO operation. This switch is
for diagnosis and does not modify saved project/output settings.
