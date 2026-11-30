# Local LLM integration (e.g. `qwen3.8-27b` in LM Studio)

This folder lets a **locally hosted model** design UIs in Universal UI Designer through a small MCP server. It's built for mid-size local models: few tools, short text results, forgiving arguments, and errors that suggest the fix.

| Piece | Path | What it does |
|---|---|---|
| MCP server | `mcp/server.mjs` | 16 compact tools over stdio: `catalog`, `outline`, `inspect`, `page`, `add`, `update`, `remove`, `move`, `wire`, `variable`, `batch`, `events`, `check`, `simulate`, `export`, `undo` (about 5.6 KB of schemas in total). |
| Skill | `skills/universal-ui-designer/` | The `SKILL.md` workflow plus `references/recipes.md` and `references/events.md`. |
| System prompt | `prompts/system.md` | About 250 words; paste it into any chat client. |
| Agent runner | `agent.mjs` | A zero-dependency CLI that connects any OpenAI-compatible server to the MCP tools. |
| Client configs | `configs/` | LM Studio `mcp.json`, generic MCP JSON, a Qwen-Agent script, Open WebUI via `mcpo`. |

## Quick start with LM Studio

1. In LM Studio, load **qwen3.8-27b** and start the local server (Developer tab → *Start server*, default `http://127.0.0.1:1234/v1`). A context length of 16k–32k is plenty.
2. Run the agent on a project file. It is created if missing.

```bash
npm run agent -- --project ./my-ui/designer-project.json --task "Create a landing page with a hero, three feature cards and a contact form"
```

Run it without `--task` for an interactive session (`ui>` prompt; `exit` to quit).

**Ollama** instead: `LLM_BASE_URL=http://127.0.0.1:11434/v1 LLM_MODEL=<your tag> npm run agent -- …`. **llama.cpp** / **vLLM**: point `LLM_BASE_URL` at their `/v1` endpoint.

### Watch the agent work in the designer (Agent link)

1. `npm start`, then **Sync → Open workspace by path…** and choose the folder that contains `designer-project.json`.
2. **Sync → Toggle Agent Link**. The Sync chip shows **⚡ Agent**.
3. Run the agent (or any MCP client) on that same file. Its edits appear on the canvas within about 1.5 s, and your own edits in the designer are saved back to the file for the agent. If both sides change at once, you get a warning with **Use agent version**, and nothing is overwritten without you.

### Using LM Studio's own chat with the tools

Copy `configs/lmstudio-mcp.json` into LM Studio's `mcp.json` (Program → Install → Edit mcp.json) and replace the two absolute paths. Then paste `prompts/system.md` as the system prompt.

## Agent runner options

| Flag / env | Default | Purpose |
|---|---|---|
| `--base-url` / `LLM_BASE_URL` | `http://127.0.0.1:1234/v1` | OpenAI-compatible endpoint |
| `--model` / `LLM_MODEL` | `qwen3.8-27b` | model id as the server knows it |
| `LLM_API_KEY` | — | Bearer token, if your server needs one |
| `--project` / `AUD_PROJECT` | `./designer-project.json` | project file |
| `--max-steps` | 24 | tool-loop limit per task |
| `--temperature` | 0.3 | lower = steadier tool use |
| `--max-tokens` | 2048 | per reply |
| `--context-chars` | 48000 | history budget; older tool results are trimmed first |
| `--no-think` | off | adds `/no_think` to user turns, for models that support that switch |
| `--log FILE` | — | JSONL trace of every tool call |
| `AUD_MCP_MAX_CHARS` | 6000 | cap on each tool result |

What the runner handles for local models:

- **Tool calls in any of three forms:** native `tool_calls`, `<tool_call>{…}</tool_call>` blocks in the reply text, or JSON code blocks.
- **Broken arguments** are repaired: code fences, trailing commas, single quotes, `True`/`None`, double-encoded strings.
- **Reasoning** (`<think>…</think>`) is never sent back to the model, which saves context.
- **Repeated identical calls** are stopped after two, and a step limit caps the loop.

## Why these tools are cheap for a local model

- **`batch`** builds a whole section, including its behaviour, in one call. `"as":"hero"` names a node and `"$hero"` refers to it later. It's atomic: if any op fails, nothing is saved, and the error says which op and why.
- **`outline`** returns one line per node (`id type "name" text=…`) instead of JSON.
- **Forgiving input:** arguments accept aliases (`nodeId`, `parent_id`, `h1`→heading, `div`→container), styles as an object or `"color: red; padding: 8px"`, and kebab- or camelCase keys.
- **Helpful errors** name the closest valid type, id or page.
- **`simulate`** runs clicks and inputs in one call and reports the page, state and changed text.
- **`undo`** restores the file from a ring of 20 backups in `.aud-backups/`.

## Verify

`npm test` includes `tests/local-llm.test.mjs`. It runs the real agent against a scripted OpenAI-compatible mock (native and text tool calls, malformed arguments, `<think>` blocks) and the real MCP server, then checks the saved project.
