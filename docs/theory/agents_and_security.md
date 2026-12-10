# Agents and trust boundaries

The local host can read and write a workspace, run a project's preview command, and connect to a configured model provider. Treat it as a local privileged service. It binds to loopback by default and checks request origin, host and a per-launch API token. The page that carries the token is only served to a browser that opened the launch link, so other programs on the computer cannot fetch it; see the [security model](../operations/security.md).

The Design Agent can use project and personal instructions and skills as context and proposes edits for review. Model output can be wrong or incomplete; inspect the proposed changes before applying them. Model availability depends on the configured provider and whether the model is loaded.

Running an imported project's preview executes that project's code. Framework learning instead scans source text and produces a declarative plugin description; it does not run the examples. See the [security notes](../operations/security.md) and [MCP reference](../features/mcp.md) for other integration boundaries.
