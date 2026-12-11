# Security model

## Assets and boundaries

- user project files and Git working tree;
- designer project model and recovery snapshots;
- local preview processes;
- MCP project mutations and exports;
- imported untrusted source text.

## Core controls

- path containment for host/MCP outputs;
- no arbitrary imported-code execution in simulation;
- reviewed/fingerprinted round-trip source patches;
- VS Code workspace trust for privileged operations;
- semantic MCP tool surface rather than generic shell;
- preservation of unsupported source instead of unsafe transformation.

## Local host access

The host started by `start_designer`, `npm start` or the desktop app can read and write the workspace and run its preview command, so it does not trust a request just because it comes from the same computer.

- **Launch link.** The designer page is served only to a browser that presents this start's token: through the one-time link the launcher opens, or the `…/?token=…` link printed in the terminal. The browser then holds a session cookie for that port. Any other client gets a locked page that contains no secret.
- **API token.** Every `/api/*` call must carry the token in the `X-AUD-Token` header and come from the designer's own origin. The token changes on each start.
- **Loopback only.** The host refuses to start on a non-loopback address unless `ASTRO_UI_DESIGNER_ALLOW_REMOTE=1` is set. Setting it exposes file access to the network; use it only behind your own authentication.
- **Content-Security-Policy.** The page may run scripts only from the host itself, so markup that arrives in a project file cannot run code.
- **Frames.** Only the designer's own origin may show it in a frame. A host application on the same computer, such as an IDE or a lab tool that embeds the designer, is allowed by naming its origins in `ASTRO_UI_DESIGNER_EMBED_ORIGINS`; only loopback `http` origins are accepted, so a page on the network can never frame it. The embedding application still has to open the frame with the launch link.
- **Imported SVG.** Raw SVG from project files, Draw.io and other design imports is reduced to an allowlist of drawing elements and attributes before it is shown or exported.
- **Workspace paths.** File requests are resolved through symbolic links before the containment check, and files are written through a temporary file and a rename.

| Setting | Effect |
|---|---|
| `ASTRO_UI_DESIGNER_HOST` | Address to listen on (default `127.0.0.1`; see `ASTRO_UI_DESIGNER_ALLOW_REMOTE`). |
| `ASTRO_UI_DESIGNER_PORT` | Port of the browser host (default `8766`). |
| `ASTRO_UI_DESIGNER_DESKTOP_PORT` | Port of the host the desktop app starts (default `18766`). |
| `ASTRO_UI_DESIGNER_EMBED_ORIGINS` | Space-separated loopback origins, such as `http://127.0.0.1:8713`, whose pages may show the designer in a frame. Without it, only the designer itself may. |
| `ASTRO_UI_DESIGNER_TOKEN` | Use this token instead of a random one. For hosts that start the server themselves, such as the desktop app. |
| `ASTRO_UI_DESIGNER_TRUST_LOCAL_CLIENTS=1` | Serve the page to any local client without the launch link. For automated tools on a development machine only. |
| `ASTRO_UI_DESIGNER_ALLOW_REMOTE=1` | Allow `ASTRO_UI_DESIGNER_HOST` to be a non-loopback address. |
| `ASTRO_UI_DESIGNER_E2E=1` | Serve the browser test scenarios and allow scripted answers to the folder picker. Never set it for normal use. |

## Future remote MCP/host warning

Local stdio/localhost assumptions are not a remote-security design. Any network-exposed transport requires explicit authentication, authorization, origin/CORS/CSRF review, rate limiting and current MCP authorization requirements.
