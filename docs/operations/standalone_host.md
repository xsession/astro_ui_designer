# Standalone host

`npm start` runs `launch-designer.mjs`, serving the designer and scoped APIs on `http://127.0.0.1:8766` (`ASTRO_UI_DESIGNER_HOST`, `ASTRO_UI_DESIGNER_PORT`; every setting is listed in [Security](security.md#local-host-access)). Workspace operations include open/browse/rescan/read/write, Git status/diff/stage/commit, preview start/stop and round-trip inspect/plan/apply/watch/preview operations. Treat the host as a local privileged boundary: bind conservatively and do not expose it to untrusted networks without a separate authentication/threat model.
