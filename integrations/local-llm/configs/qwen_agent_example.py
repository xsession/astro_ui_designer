"""Run the Universal UI Designer tools with Qwen-Agent against a local OpenAI-compatible server.

    pip install -U "qwen-agent[mcp]"
    python integrations/local-llm/configs/qwen_agent_example.py "Add a pricing page with three plans"

Environment (defaults shown):
    LLM_BASE_URL=http://127.0.0.1:1234/v1   # LM Studio; Ollama: http://127.0.0.1:11434/v1
    LLM_MODEL=qwen3.8-27b
    AUD_PROJECT=./designer-project.json
"""
import os
import sys
from pathlib import Path

from qwen_agent.agents import Assistant

ROOT = Path(__file__).resolve().parents[3]
SYSTEM = (ROOT / "integrations/local-llm/prompts/system.md").read_text(encoding="utf-8")

llm_cfg = {
    "model": os.environ.get("LLM_MODEL", "qwen3.8-27b"),
    "model_server": os.environ.get("LLM_BASE_URL", "http://127.0.0.1:1234/v1"),
    "api_key": os.environ.get("LLM_API_KEY", "local"),
    "generate_cfg": {"temperature": 0.3},
}
tools = [{
    "mcpServers": {
        "universal-ui-designer": {
            "command": "node",
            "args": [str(ROOT / "integrations/local-llm/mcp/server.mjs"),
                     "--project", os.environ.get("AUD_PROJECT", "./designer-project.json"), "--init"],
        }
    }
}]

bot = Assistant(llm=llm_cfg, function_list=tools, system_message=SYSTEM)
messages = [{"role": "user", "content": " ".join(sys.argv[1:]) or "Show me the project outline."}]
for response in bot.run(messages=messages):
    pass
print(response[-1]["content"] if response else "")
