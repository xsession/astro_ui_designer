const DEFAULT_BASE_URL = 'http://127.0.0.1:1234/v1';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function baseUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Enter an HTTP(S) model server URL, including its API path.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Use an HTTP(S) model server URL without credentials, query parameters, or fragments.');
  }
  return url;
}

export async function requestAgentProvider(route, data, { env = process.env, signal } = {}) {
  const configUrl = baseUrl(env.LLM_BASE_URL || DEFAULT_BASE_URL).href.replace(/\/+$/, '');
  const url = baseUrl(String(data.baseUrl || '').trim() || configUrl);
  const base = url.href.replace(/\/+$/, '');
  if (base !== configUrl && !LOCAL_HOSTS.has(url.hostname)) {
    throw new Error('Enter a loopback URL or configure LLM_BASE_URL before starting the designer.');
  }
  const key = base === configUrl && (env.LLM_API_KEY || env.AUD_LLM_API_KEY);
  const headers = key ? { Authorization: `Bearer ${key}` } : {};
  const listModels = route === 'agent/models';
  let init = { headers, redirect: 'manual' };
  if (!listModels) {
    if (!Array.isArray(data.messages) || data.messages.length === 0) throw new Error('Agent messages are required.');
    const tools = Array.isArray(data.tools) && data.tools.length ? data.tools : undefined;
    init = {
      ...init,
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: String(data.model || env.LLM_MODEL || 'qwen3.8-27b'),
        messages: data.messages,
        tools,
        tool_choice: tools ? 'auto' : undefined,
        temperature: 0.3,
        max_tokens: 2048,
        stream: false,
      }),
    };
  }
  const millis = Number(env.AUD_LLM_TIMEOUT_MS) || 300000;
  const timeout = AbortSignal.timeout(Math.max(1, Math.min(millis, 3600000)));
  init.signal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    const endpoint = listModels ? 'models' : 'chat/completions';
    const response = await fetch(`${base}/${endpoint}`, init);
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      throw new Error('The model server redirected the request. Use its direct API URL.');
    }
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      throw new Error(`Model server HTTP ${response.status}${detail ? `: ${detail}` : ''}`);
    }
    const payload = await response.json();
    if (listModels) {
      const models = payload.data || payload.models;
      if (!Array.isArray(models)) throw new Error('The model server did not return a model list.');
      return { models: models.map(model => model.id || model.name).filter(Boolean) };
    }
    const message = payload.choices?.[0]?.message;
    if (!message || typeof message !== 'object') throw new Error('The model server did not return an assistant message.');
    return { message };
  } catch (error) {
    if (timeout.aborted) throw new Error('The model did not answer in time.');
    if (error.cause?.code === 'ECONNREFUSED') throw new Error(`No model server at ${base}. Start your model server and load a model.`);
    throw error;
  }
}
