# Local LLM integration (e.g. `qwen3.8-27b` in LM Studio)

Paths in this guide are relative to the repository’s `integrations/local-llm/` directory unless stated otherwise.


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

### Review a draft in the designer

1. Start a local OpenAI-compatible model server and load a model. Open the designer from its launcher or from VS Code.
2. Select an element and choose **Ask Design Agent…** from its context menu, or open the panel from **View → Open Design Agent**.
3. In **Model connection**, leave the URL blank for the server default (`http://127.0.0.1:1234/v1`, or `LLM_BASE_URL`). For Ollama enter `http://127.0.0.1:11434/v1`. Use **Find models** to discover model IDs. Set any API key through `LLM_API_KEY` in the launch environment.
4. Send a request. Use the change list to review properties and **Visual comparison** to switch between Before and After for affected pages or components. You can send a follow-up before applying the draft.
5. Choose **Apply changes** to add one Undo step, or **Discard** to clear the draft. If you edit the live project while a draft is open, discard the stale draft and send a new request.

The editor sends the prompt, document and selection identifiers, and the model's tool results to the configured server. The visual comparison uses a sandbox and omits network-loaded assets.

### Project and personal instructions and skills

| Scope | Instructions loaded on every request | Skills you can select |
|---|---|---|
| Project | `AGENTS.md` at the connected workspace root | `.agents/skills/<id>/SKILL.md` |
| Personal | `~/.config/astro-ui-designer/AGENTS.md` | `~/.config/astro-ui-designer/skills/<id>/SKILL.md` |

Set `AUD_AGENT_HOME` to use a different personal folder. The default follows `XDG_CONFIG_HOME` when set. The CLI uses the folder containing the `--project` file as its project root. Project guidance takes precedence over personal guidance, and a project skill replaces a personal skill with the same folder name.

Use **Instructions and skills** in the Design Agent to see which instruction files are active and select up to four skills. The Design Agent reloads the files when you send a request. The selected Markdown and both instruction files are included in the prompt sent to the configured model.

For example, put a brief design convention such as “Use the project color tokens for interactive controls” in `AGENTS.md`. To make a reusable skill, save this as `.agents/skills/review-forms/SKILL.md`:

```markdown
---
name: review-forms
description: Check labels, focus order, and validation feedback.
---
Inspect the selected form. Check that every input has a visible label.
Keep the submission behavior and verify it with the simulator.
```

For personal skills, use the same file layout under the personal `skills` directory. Use lowercase letters, numbers, and hyphens in skill folder names. Skill bodies and instruction files are limited to 4,000 characters each. The agent skips symbolic links inside these directories and reads only the named Markdown files.

```bash
npm run agent -- --project ./my-ui/designer-project.json --list-skills
npm run agent -- --project ./my-ui/designer-project.json --skill review-forms --task "Review the checkout form"
```

### Watch an external agent work (Agent Link)

1. `npm start`, then **Sync → Open Workspace** and type the folder that contains `designer-project.json`, or pick it with **Browse…**.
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
