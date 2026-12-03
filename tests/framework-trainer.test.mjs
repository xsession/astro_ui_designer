import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { learnFromExamples, validateTrainedPlugin, importTrained, generateTrained, parseElements, detectSyntax, guessType, exportRules } from '../standalone/js/framework-trainer.js';
import { saveLearnedPlugin, readLearnedPlugins, removeLearnedPlugin, restoreLearnedPlugins, validateLearnedPlugin } from '../standalone/js/framework-learning.js';
import { resolveRoundTripAdapter, importWithRoundTripAdapter, generateWithRoundTripAdapter, unregisterRoundTripAdapter, getRoundTripAdapter } from '../standalone/js/roundtrip-adapter-sdk.js';
import { neutralToDesignerProject, designerProjectToNeutral } from '../standalone/js/roundtrip-conversion.js';
import { createProject, createNode, allNodes } from '../standalone/js/model.js';
import '../standalone/js/roundtrip-builtins.js';

const flatten = (n, out = []) => { for (const c of n.children || []) { out.push(`${c.layout?.kind || c.type}:${c.text || ''}`); flatten(c, out); } return out; };
const learn = (files, opts) => { const { draft, report } = learnFromExamples(files, opts); return { spec: validateTrainedPlugin(draft), report }; };
const typeOf = (spec, name) => spec.elements.find(e => e.name === name)?.type;

// --- Flutter (nested constructor calls, named children params, child text) ---
const flutter = [{ filename: 'lib/main.dart', content: `import 'package:flutter/material.dart';
class Shop extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Shop')),
      body: Column(
        children: [
          const Text('Welcome back', style: TextStyle(fontSize: 24)),
          TextField(decoration: InputDecoration(hintText: 'Email')),
          Row(children: [
            ElevatedButton(onPressed: () {}, child: const Text('Buy')),
            Checkbox(value: true, onChanged: (v) {}),
          ]),
          Image.asset('logo.png'),
        ],
      ),
    );
  }
}` }];
let { spec, report } = learn(flutter, { label: 'Flutter' });
assert.equal(report.syntax, 'code');
assert.equal(spec.id, 'learned.flutter');
assert.deepEqual(spec.extensions, ['.dart']);
assert.ok(spec.markers.includes('package:flutter/material.dart'));
assert.equal(typeOf(spec, 'Column'), 'column');
assert.equal(typeOf(spec, 'Row'), 'row');
assert.equal(typeOf(spec, 'ElevatedButton'), 'button');
assert.equal(typeOf(spec, 'TextStyle'), 'ignore', 'style objects are ignored');
assert.equal(typeOf(spec, 'InputDecoration'), 'ignore', 'parameter-only constructors are ignored');
assert.equal(typeOf(spec, 'Image'), 'image', 'named constructors like Image.asset are widgets');
assert.ok(!spec.elements.some(e => e.name === 'Shop' || e.name === 'StatelessWidget'), 'class declarations are not widgets');
const btn = spec.elements.find(e => e.name === 'ElevatedButton');
assert.equal(btn.template, "ElevatedButton(onPressed: () {}, child: const Text('{text}'))", 'templates come from the examples, required arguments included');
assert.equal(spec.elements.find(e => e.name === 'Image').template, "Image.asset('{src}')");
let doc = importTrained(flutter, spec);
assert.deepEqual(flatten(doc.root), ['container:', 'container:', 'text:Shop', 'column:', 'text:Welcome back', 'input:', 'row:', 'button:Buy', 'checkbox:', 'image:']);
assert.equal(doc.root.children[0].children[1].children.at(-1).attrs.src, 'logo.png');

// export a designer page with the Flutter plugin
const p = createProject(); p.name = 'Demo';
const col = createNode('column'), row = createNode('row');
col.children.push(createNode('heading', { props: { text: "Hi 'there'", level: '1' } }), row);
row.children.push(createNode('button', { props: { text: 'Go' } }), createNode('input', { props: { placeholder: 'Mail' } }));
p.pages[0].root.children.push(col);
let out = generateTrained(designerProjectToNeutral(p), spec);
const code = Object.values(out.files)[0];
assert.ok(Object.keys(out.files)[0].endsWith('.dart'));
assert.match(code, /^import 'package:flutter\/material.dart';/, 'file template keeps the example shell');
assert.match(code, /body: Column\(children: \[/);
assert.match(code, /Text\('Hi \\'there\\''\)/, 'text is escaped for the example quote style');
assert.match(code, /Row\(children: \[\n\s+ElevatedButton\(onPressed: \(\) \{\}, child: const Text\('Go'\)\),\n\s+TextField\(/);
assert.equal(new Set([...code].filter(c => '([{'.includes(c))).size > 0 && [...code].filter(c => c === '(').length, [...code].filter(c => c === ')').length, 'balanced parentheses');

// --- Jetpack Compose (trailing lambdas) ---
const compose = [{ filename: 'Main.kt', content: `import androidx.compose.material3.*
@Composable
fun Greeting(name: String) {
    Column(modifier = Modifier.padding(16.dp)) {
        Text("Hello")
        Row {
            Button(onClick = { }) { Text("OK") }
            OutlinedTextField(value = "", onValueChange = {}, label = { Text("Name") })
        }
    }
}` }];
({ spec } = learn(compose, { label: 'Compose' }));
doc = importTrained(compose, spec);
assert.deepEqual(flatten(doc.root), ['column:', 'text:Hello', 'row:', 'button:OK', 'input:Name']);
assert.equal(spec.elements.find(e => e.name === 'Button').template, 'Button(onClick = { }) { Text("{text}") }');
out = Object.values(generateTrained(designerProjectToNeutral(p), spec).files)[0];
assert.match(out, /fun Greeting\(name: String\) \{\n    Column\(modifier = Modifier\.padding\(16\.dp\)\) \{/);

// --- SwiftUI ---
const swift = [{ filename: 'ContentView.swift', content: `import SwiftUI
struct ContentView: View {
    var body: some View {
        VStack(spacing: 8) {
            Text("Settings")
            HStack { Toggle("Wi-Fi", isOn: $wifi); Button("Save") { save() } }
        }
    }
}` }];
({ spec } = learn(swift));
assert.equal(spec.label, 'SwiftUI', 'label defaults to the import marker');
assert.ok(!spec.elements.some(e => e.name === 'View'), '`some View` and `: View` are not widgets');
assert.deepEqual(flatten(importTrained(swift, spec).root), ['column:', 'text:Settings', 'row:', 'checkbox:Wi-Fi', 'button:Save']);

// --- XAML / Avalonia (markup, attribute text, orientation variants) ---
const xaml = [{ filename: 'MainWindow.axaml', content: `<Window xmlns="https://github.com/avaloniaui" Title="Demo">
  <StackPanel Orientation="Vertical" Spacing="8">
    <TextBlock Text="Login &amp; more"/>
    <TextBox Watermark="User"/>
    <StackPanel Orientation="Horizontal"><Button Content="Sign in"/><Button>Cancel</Button></StackPanel>
    <Grid.RowDefinitions><RowDefinition/></Grid.RowDefinitions>
  </StackPanel>
</Window>` }];
assert.equal(detectSyntax(xaml), 'markup');
({ spec } = learn(xaml, { label: 'Avalonia' }));
assert.ok(!spec.elements.some(e => e.name === 'RowDefinition' || e.name === 'Grid.RowDefinitions'), 'XAML property elements are skipped');
assert.equal(spec.elements.find(e => e.name === 'TextBlock').textAttr, 'Text');
assert.match(spec.elements.find(e => e.name === 'StackPanel').rowTemplate, /Orientation="Horizontal"/, 'horizontal containers get their own template');
assert.deepEqual(flatten(importTrained(xaml, spec).root).slice(0, 4), ['container:', 'container:', 'text:Login & more', 'input:User']);
out = Object.values(generateTrained(designerProjectToNeutral(p), spec).files)[0];
assert.match(out, /^<Window xmlns="https:\/\/github.com\/avaloniaui" Title="Demo">/);
assert.match(out, /<StackPanel Orientation="Horizontal">\n\s+<Button Content="Go"\/>/, 'rows use the horizontal variant');
assert.match(out, /Text="Hi 'there'"/);

// --- GTK .ui (object/property structure) ---
const gtk = [{ filename: 'window.ui', content: `<?xml version="1.0"?>
<interface>
  <object class="GtkWindow" id="win">
    <child>
      <object class="GtkBox"><property name="orientation">vertical</property>
        <child><object class="GtkLabel"><property name="label">Hello GTK</property></object></child>
        <child><object class="GtkButton"><property name="label">Quit</property></object></child>
      </object>
    </child>
  </object>
</interface>` }];
({ spec } = learn(gtk, { label: 'GTK 4' }));
assert.deepEqual(flatten(importTrained(gtk, spec).root), ['container:', 'container:', 'container:', 'text:Hello GTK', 'button:Quit']);
assert.equal(spec.elements.find(e => e.name === 'GtkLabel').template, '<child><object class="GtkLabel"><property name="label">{text}</property></object></child>');
out = Object.values(generateTrained(designerProjectToNeutral(p), spec).files)[0];
assert.match(out, /<object class="GtkButton"><property name="label">Go<\/property><\/object>/);
assert.equal((out.match(/<object/g) || []).length, (out.match(/<\/object>/g) || []).length, 'balanced objects');

// --- Swing (imperative: variables and parent.add) ---
const swing = [{ filename: 'App.java', content: `import javax.swing.*;
public class App {
  public static void main(String[] a) {
    JFrame frame = new JFrame("Demo");
    JPanel panel = new JPanel();
    JLabel label = new JLabel("Name:");
    JButton ok = new JButton("OK");
    panel.add(label);
    panel.add(ok);
    frame.add(panel);
  }
}` }];
({ spec, report } = learn(swing, { label: 'Swing' }));
assert.ok(report.imperative);
assert.deepEqual(flatten(importTrained(swing, spec).root), ['container:', 'container:', 'text:Name:', 'button:OK']);
assert.equal(spec.elements.find(e => e.name === 'JButton').template, 'JButton {var} = new JButton("{text}");\n{parent}.add({var});');
out = Object.values(generateTrained(designerProjectToNeutral(p), spec).files)[0];
assert.match(out, /JFrame frame = new JFrame\("Demo"\);/, 'the app root keeps its example variable');
assert.match(out, /JButton (\w+) = new JButton\("Go"\);\n\s+(\w+)\.add\(\1\);/);
assert.match(out, /^\s{2}\}\n\}\n$/m);

// --- Tkinter (parent as first constructor argument) ---
const tk = [{ filename: 'app.py', content: `import tkinter as tk
root = tk.Tk()
frame = tk.Frame(root)
title = tk.Label(frame, text="Hello Tk")
frame.pack()
title.pack()
root.mainloop()
` }];
({ spec } = learn(tk, { label: 'Tkinter' }));
assert.deepEqual(flatten(importTrained(tk, spec).root), ['container:', 'container:', 'text:Hello Tk']);
out = Object.values(generateTrained(designerProjectToNeutral(p), spec).files)[0];
assert.match(out, /^import tkinter as tk\nroot = tk\.Tk\(\)\n/);
assert.match(out, /(\w+) = tk\.Label\((\w+), text="Hi 'there'"\)\n\1\.pack\(\)/);
assert.match(out, /root\.mainloop\(\)\n$/, 'lines after the UI are kept');

// --- validation: data only ---
assert.throws(() => validateTrainedPlugin({ ...spec, id: 'astro' }), /Invalid plugin id/);
assert.throws(() => validateTrainedPlugin({ ...spec, elements: [{ name: 'x;alert(1)', type: 'text' }] }), /Invalid widget name/);
assert.throws(() => validateTrainedPlugin({ ...spec, elements: [{ name: 'Btn', type: 'script' }] }), /Invalid type/);
assert.throws(() => validateTrainedPlugin({ ...spec, extensions: ['dart'] }), /extension/);
assert.throws(() => learnFromExamples([]), /at least one example/);
assert.throws(() => learnFromExamples([{ filename: 'x.txt', content: 'just words here' }]), /No widget constructors/);
assert.equal(guessType('ElevatedButton'), 'button');
assert.equal(guessType('LazyColumn'), 'column');
assert.ok(parseElements('a = 1', { syntax: 'code' }).length === 0);

// --- storage, activation and the round-trip adapter path ---
const storage = { values: new Map(), getItem(k) { return this.values.get(k) || null; }, setItem(k, v) { this.values.set(k, v); } };
({ spec } = learn(flutter, { label: 'Flutter' }));
saveLearnedPlugin(spec, storage);
assert.equal(readLearnedPlugins(storage)[0].version, 2, 'v2 plugins are stored next to v1 plugins');
assert.equal(validateLearnedPlugin(spec).id, spec.id);
assert.equal(resolveRoundTripAdapter(flutter)?.id, spec.id, 'detected by extension and marker');
assert.equal(resolveRoundTripAdapter([{ filename: 'x.dart', content: 'void main() {}' }])?.id ?? null, null, 'files without the marker are not claimed');
const ndoc = await importWithRoundTripAdapter(spec.id, { files: flutter });
const designer = neutralToDesignerProject(ndoc, { name: 'Imported' });
const types = allNodes(designer.pages[0].root).map(n => n.type);
assert.ok(types.includes('column') && types.includes('row') && types.includes('button') && types.includes('checkbox'), 'row/column layout survives into designer nodes');
assert.ok(allNodes(designer.pages[0].root).some(n => n.props?.text === 'Buy'));
const gen = await generateWithRoundTripAdapter(spec.id, { document: designerProjectToNeutral(p) });
assert.ok(Object.keys(gen)[0].endsWith('.dart'));
unregisterRoundTripAdapter(spec.id);
restoreLearnedPlugins(storage);
assert.ok(getRoundTripAdapter(spec.id), 'restored on the next start');
removeLearnedPlugin(spec.id, storage);
assert.equal(getRoundTripAdapter(spec.id), null);
assert.ok(exportRules(spec).column && exportRules(spec).button);

// --- app wiring ---
const app = readFileSync(new URL('../standalone/js/app.js', import.meta.url), 'utf8');
assert.ok(app.includes("{id:'workspace.trainFramework'") && app.includes("'workspace.trainFramework','workspace.learnFramework'"), 'Sync menu entry');
assert.ok(app.includes("'project.exportTrained'"), 'Export entry');
assert.ok(app.includes('activateBundledPlugins();return true}'), 'plugins stored in a project activate when it is opened');
const server = readFileSync(new URL('../integrations/local-llm/mcp/server.mjs', import.meta.url), 'utf8');
assert.ok(server.includes("t.startsWith('plugin:')"), 'MCP export with a project plugin');

console.log('framework-trainer.test.mjs passed');
