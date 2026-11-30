# Open WebUI (via mcpo)

Open WebUI talks to OpenAPI tool servers. `mcpo` wraps the MCP server:

```bash
uvx mcpo --port 8765 -- node integrations/local-llm/mcp/server.mjs --project ./designer-project.json --init
```

Then in Open WebUI → Settings → Tools, add `http://127.0.0.1:8765`, choose your local Qwen model, and paste `integrations/local-llm/prompts/system.md` as the system prompt.
