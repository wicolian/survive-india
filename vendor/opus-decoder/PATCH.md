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
