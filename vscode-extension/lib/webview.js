const fs = require('node:fs');
const path = require('node:path');

const workspaceBridge = `<script>
  const vscodeApi = acquireVsCodeApi();
  const pendingWorkspaceRequests = new Map();
  let requestSequence = 0;
  window.__ASTRO_UI_VSCODE__ = {
    request(path, body, signal) {
      return new Promise((resolve, reject) => {
        if (signal?.aborted) return reject(signal.reason);
        const id = String(++requestSequence);
        const abort = () => {
          pendingWorkspaceRequests.delete(id);
          vscodeApi.postMessage({ type: 'cancelWorkspaceRequest', id });
          reject(signal.reason);
        };
        signal?.addEventListener('abort', abort, { once: true });
        pendingWorkspaceRequests.set(id, { resolve, reject, cleanup: () => signal?.removeEventListener('abort', abort) });
        vscodeApi.postMessage({ type: 'workspaceRequest', id, path, body });
      });
    },
  };
  window.addEventListener('message', event => {
    const message = event.data;
    if (message?.type !== 'workspaceResponse') return;
    const request = pendingWorkspaceRequests.get(message.id);
    if (!request) return;
    pendingWorkspaceRequests.delete(message.id);
    request.cleanup();
    if (message.ok) request.resolve(message.value);
    else request.reject(new Error(message.error));
  });
</script>`;

function designerHtml(extensionPath, webview, vscodeUri) {
  const designerPath = path.join(extensionPath, 'designer');
  const base = webview.asWebviewUri(vscodeUri.file(designerPath));
  const html = fs.readFileSync(path.join(designerPath, 'index.html'), 'utf8');
  return html.replace('<head>', () => `<head><base href="${base}/">`)
    .replace('</head>', () => `${workspaceBridge}</head>`);
}

module.exports = { designerHtml };
