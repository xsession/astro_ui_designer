# Source and round-trip editing

Round-trip editing connects a visual node to the source that produced it. It is intentionally conservative: a visible design change does not by itself prove which source expression should change.

![Round-trip workflow](../c4/diagrams/roundtrip.svg)

## The flow

1. The workspace scanner reads supported files within the chosen folder.
2. An adapter detects a framework and imports source into a neutral UI representation.
3. The designer creates visual nodes and records source identities, paths and fingerprints when the adapter can identify them.
4. A visual change becomes a proposed patch. The editor checks the mapped source and its fingerprint, then presents a review before applying supported changes.
5. Source changes can be reconciled or reimported according to the adapter's capabilities. Conflicting edits require review.

A **live workspace** has host-backed access to its folder. A browser file snapshot is a copy: it can be inspected and edited in the designer, but it does not automatically write back to the original files.

A **learned framework plugin** is currently a static importer. It has no source-write adapter, so reviewed source patches and automatic live synchronization are disabled. Reimport to pick up source changes.

See the [backend matrix](../reference/roundtrip_backends_generated.md) for the built-in adapters and the [import tutorial](../tutorials/import_project.md) for a practical walkthrough.
