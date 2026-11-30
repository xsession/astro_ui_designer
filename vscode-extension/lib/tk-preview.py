"""Run an explicitly selected Tkinter application with a local canvas bridge.

The GUI and its callbacks execute in the child process. The HTTP thread only
queues requests; all Tk operations run on the Tk event-loop thread.
"""
import http.server
import json
import os
import queue
import runpy
import secrets
import sys
import threading
import time
import tkinter as tk
import tkinter.messagebox as messagebox
from pathlib import Path
from urllib.parse import urlparse

entry = Path(sys.argv[1]).resolve()
relative = sys.argv[2]
token = secrets.token_urlsafe(32)
commands = queue.Queue(maxsize=256)
root = None
httpd = None
symbols = {}


def value(widget, key, fallback=''):
    try:
        return widget.cget(key)
    except (tk.TclError, KeyError):
        return fallback


def collect_symbols():
    found = {}
    def add(name, obj):
        if isinstance(obj, tk.Misc):
            found.setdefault(str(obj), []).append(name)
    namespace = vars(sys.modules['__main__'])
    for name, obj in list(namespace.items()):
        if name.startswith('_'):
            continue
        add(name, obj)
        if hasattr(obj, '__dict__') and not isinstance(obj, (type, tk.Misc)) and getattr(type(obj), '__module__', '') == '__main__':
            for key, child in list(vars(obj).items()):
                if not key.startswith('_'):
                    add(name + '.' + key, child)
    return {key: names[0] for key, names in found.items() if len(names) == 1}


def menu_snapshot(menu):
    result = []
    end = menu.index('end')
    if end is None:
        return result
    for index in range(min(end + 1, 200)):
        try:
            kind = menu.type(index)
            if kind == 'tearoff':
                continue
            item = {'index': index, 'kind': kind, 'label': menu.entrycget(index, 'label') if kind != 'separator' else '',
                    'state': menu.entrycget(index, 'state') if kind != 'separator' else 'normal', 'menu': str(menu)}
            if kind == 'cascade':
                path = menu.entrycget(index, 'menu')
                item['children'] = menu_snapshot(root.nametowidget(path)) if path else []
            result.append(item)
        except (tk.TclError, KeyError):
            continue
    return result


def widget_snapshot(widget, depth=0):
    if depth > 25:
        return None
    try:
        kind = widget.winfo_class()
        if kind == 'Menu' or (widget is not root and not isinstance(widget, tk.Toplevel) and not widget.winfo_manager()):
            return None
        item = {'id': str(widget), 'kind': kind, 'symbol': symbols.get(str(widget), ''), 'children': []}
        if isinstance(widget, (tk.Tk, tk.Toplevel)):
            item['title'] = widget.title()
        text = value(widget, 'text')
        variable = value(widget, 'textvariable') or value(widget, 'variable')
        if variable:
            try:
                item['variable'] = str(variable)
                item['value'] = str(widget.getvar(variable))
                if kind in ('Label', 'TLabel', 'Button', 'TButton', 'Labelframe', 'TLabelframe') and value(widget, 'textvariable'):
                    text = item['value']
            except tk.TclError:
                pass
        item['text'] = str(text)
        item['state'] = str(value(widget, 'state', 'normal'))
        manager = widget.winfo_manager()
        item['manager'] = manager
        if manager == 'pack':
            item['side'] = str(widget.pack_info().get('side', 'top'))
        if manager == 'grid':
            info = widget.grid_info()
            item['row'], item['column'] = int(info.get('row', 0)), int(info.get('column', 0))
        if kind in ('Entry', 'TEntry', 'TCombobox', 'Spinbox', 'TSpinbox'):
            item['value'] = str(widget.get())
        if kind == 'Text':
            item['value'] = widget.get('1.0', 'end-1c')
        if kind in ('TCombobox', 'Combobox'):
            item['options'] = list(widget.cget('values'))
        for child in widget.winfo_children():
            if isinstance(child, tk.Toplevel):
                continue
            child_item = widget_snapshot(child, depth + 1)
            if child_item:
                item['children'].append(child_item)
        return item
    except (tk.TclError, RuntimeError):
        return None


def snapshot():
    global symbols
    symbols = collect_symbols()
    root.update_idletasks()
    menu = value(root, 'menu')
    menus = menu_snapshot(root.nametowidget(menu)) if menu else []
    dialogs = []
    def collect_dialogs(widget):
        for child in widget.winfo_children():
            if isinstance(child, tk.Toplevel):
                try:
                    if child.state() != 'withdrawn':
                        item = widget_snapshot(child)
                        if item:
                            dialogs.append(item)
                except tk.TclError:
                    pass
            collect_dialogs(child)
    collect_dialogs(root)
    return {'entry': relative, 'root': widget_snapshot(root), 'menus': menus, 'dialogs': dialogs}


def operate(data):
    action = data.get('action')
    if action == 'snapshot':
        return snapshot()
    widget = root.nametowidget(str(data.get('id', '')))
    if action == 'invoke':
        if not isinstance(widget, (tk.Button, tk.Checkbutton, tk.Radiobutton)) and widget.winfo_class() not in ('TButton', 'TCheckbutton', 'TRadiobutton'):
            raise ValueError('This widget cannot be invoked.')
        widget.invoke()
    elif action == 'menu':
        if not isinstance(widget, tk.Menu):
            raise ValueError('Not a menu.')
        index = int(data.get('index'))
        if widget.type(index) not in ('command', 'checkbutton', 'radiobutton'):
            raise ValueError('This menu entry cannot be invoked.')
        widget.invoke(index)
    elif action == 'input':
        text = str(data.get('value', ''))[:100000]
        if widget.winfo_class() in ('Entry', 'TEntry', 'TCombobox', 'Combobox', 'Spinbox', 'TSpinbox'):
            widget.delete(0, 'end'); widget.insert(0, text)
            widget.event_generate('<<ComboboxSelected>>' if widget.winfo_class() in ('TCombobox', 'Combobox') else '<KeyRelease>')
        elif widget.winfo_class() == 'Text':
            widget.delete('1.0', 'end'); widget.insert('1.0', text); widget.event_generate('<<Modified>>')
        else:
            raise ValueError('This widget is not editable.')
    elif action == 'set-text':
        expected = str(data.get('symbol', ''))
        if not expected or symbols.get(str(widget)) != expected:
            raise ValueError('The selected widget no longer has the same source identity.')
        if value(widget, 'textvariable'):
            raise ValueError('Text is controlled by a Tk variable; edit the variable through the running widget.')
        widget.configure(text=str(data.get('value', ''))[:100000])
    elif action == 'close':
        if not isinstance(widget, tk.Toplevel):
            raise ValueError('Only dialog windows can be closed.')
        widget.event_generate('<<AUDClose>>')
        if widget.winfo_exists():
            widget.destroy()
    else:
        raise ValueError('Unknown action.')
    return {'ok': True}


def pump():
    try:
        root.after(25, pump)  # schedule before invoking a callback with a nested modal loop
        for _ in range(25):
            try:
                data, result = commands.get_nowait()
            except queue.Empty:
                break
            try:
                result.put((True, operate(data)))
            except Exception as error:
                result.put((False, str(error)))
    except tk.TclError:
        pass


def show_message(title=None, message=None, _icon=None, _type=None, **options):
    # Tcl's platform message boxes are not exposed as Tkinter widget objects.
    # A Tk Toplevel keeps the same synchronous return contract and is inspectable.
    parent = options.get('parent') or root
    dialog = tk.Toplevel(parent)
    dialog.title(str(title or options.get('title') or 'Message'))
    tk.Label(dialog, text=str(message or options.get('message') or ''), wraplength=480).pack(padx=16, pady=12)
    if options.get('detail'):
        tk.Label(dialog, text=str(options['detail']), wraplength=480).pack(padx=16)
    choices = {'ok': ['ok'], 'okcancel': ['ok', 'cancel'], 'yesno': ['yes', 'no'],
               'yesnocancel': ['yes', 'no', 'cancel'], 'retrycancel': ['retry', 'cancel'],
               'abortretryignore': ['abort', 'retry', 'ignore']}.get(_type or options.get('type') or 'ok', ['ok'])
    result = {'value': 'cancel' if 'cancel' in choices else choices[-1]}
    row = tk.Frame(dialog); row.pack(padx=12, pady=12)
    def finish(answer):
        result['value'] = answer
        dialog.destroy()
    for answer in choices:
        tk.Button(row, text=answer.title(), command=lambda answer=answer: finish(answer)).pack(side='left', padx=4)
    dialog.protocol('WM_DELETE_WINDOW', lambda: finish(result['value']))
    dialog.bind('<<AUDClose>>', lambda _event: finish(result['value']))
    dialog.wait_window()
    return result['value']


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *_args):
        pass
    def reply(self, code, payload, content_type='application/json'):
        body = payload if isinstance(payload, bytes) else json.dumps(payload).encode('utf-8')
        self.send_response(code); self.send_header('Content-Type', content_type); self.send_header('Content-Length', str(len(body))); self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(body)
    def allowed(self):
        expected = f'127.0.0.1:{httpd.server_port}'
        origin = self.headers.get('Origin')
        return self.headers.get('Host') == expected and self.headers.get('Sec-Fetch-Site') != 'cross-site' and (not origin or urlparse(origin).netloc == expected)
    def do_GET(self):
        if not self.allowed():
            return self.reply(403, {'error': 'Forbidden'})
        if self.path == '/':
            return self.reply(200, Path(__file__).with_name('tk-preview.html').read_bytes(), 'text/html; charset=utf-8')
        return self.reply(404, {'error': 'Not found'})
    def do_POST(self):
        if not self.allowed() or not secrets.compare_digest(self.headers.get('X-AUD-TK-Token', ''), token):
            return self.reply(403, {'error': 'Forbidden'})
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if size > 200000:
                raise ValueError('Request too large')
            data = json.loads(self.rfile.read(size) or b'{}')
            if not isinstance(data, dict):
                raise ValueError('Invalid request')
            result = queue.Queue(maxsize=1); commands.put((data, result), timeout=1)
            ok, payload = result.get(timeout=30)
            return self.reply(200 if ok else 400, payload if ok else {'error': payload})
        except (ValueError, queue.Full, queue.Empty) as error:
            return self.reply(400, {'error': str(error) or 'Tk application did not respond'})


def start_bridge(window):
    global root, httpd
    if root is not None:
        return
    root = window
    messagebox._show = show_message
    httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    root.after(25, pump)
    print('AUD_TK_PREVIEW:' + json.dumps({'url': f'http://127.0.0.1:{httpd.server_port}/', 'token': token}), flush=True)


original_init = tk.Tk.__init__
def tk_init(self, *args, **kwargs):
    original_init(self, *args, **kwargs)
    self.after(0, lambda: start_bridge(self))
tk.Tk.__init__ = tk_init
sys.argv = [str(entry)]
sys.path.insert(0, str(entry.parent))
try:
    runpy.run_path(str(entry), run_name='__main__')
finally:
    if httpd is not None:
        httpd.shutdown()
