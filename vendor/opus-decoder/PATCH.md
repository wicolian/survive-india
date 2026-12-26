# Local changes to opus-decoder 0.1.1

Source and README from the published crate, [upstream revision 82fe31d](https://github.com/TadeuszWolfGang/Rusopus/tree/82fe31d5d8e5aa6b94f1fc2e306d39c69f27e6e8).
Both upstream licences are included. The manifest uses the published edition and a local README path. Benchmarks and external test suites are omitted.

In src/lib.rs, check the redundancy length against the frame before taking
its suffix in both hybrid directions and the SILK path. Return BadPacket
when it does not fit. The Worker cannot recover from a panic in Wasm.
Keep the edge voice note regression when upgrading or removing this patch.

In src/celt/vq.rs, use an explicit wrapping shift for the byte collapse
mask. This keeps the release behaviour when a band has more than eight
blocks and avoids a debug overflow on ordinary encoded tones.

In src/celt/kiss_fft.rs and src/celt/mdct.rs, replace the forward transform.
The published one is a plain DFT that calls sin_cos in its inner loop, so a
note of 11.9 seconds took 5.0 s of CPU in Wasm and blocked the other rides of
the isolate. KissFft now makes its twiddles once and runs a mixed radix FFT in
double precision: 0.19 s for the first note and 0.05 s for the next ones,
measured in Node. Over 19 notes in SILK, hybrid and CELT modes the samples
differ from the published decoder by at most 1 step of 16 bits. Compare both
again when upgrading.

Sizes in use: 60, 120, 240 and 480 points. The profile is that of the Worker
(opt-level s, lto), on an 8 core Graviton machine.
