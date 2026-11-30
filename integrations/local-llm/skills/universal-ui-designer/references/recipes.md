# Recipes

Each recipe is one `batch` call unless noted. Replace `ROOT` with the page root id from `outline`.

## Landing page hero + three features

```json
{"ops":[
  {"op":"add","type":"section","as":"hero","style":{"padding":"72px 24px","display":"flex","flexDirection":"column","alignItems":"center","gap":"16px","textAlign":"center"}},
  {"op":"add","parent":"$hero","type":"heading","text":"Ship UI faster","level":1},
  {"op":"add","parent":"$hero","type":"text","text":"Design visually, export real code."},
  {"op":"add","parent":"$hero","type":"button","text":"Get started","as":"cta"},
  {"op":"add","type":"section","as":"features","style":{"padding":"48px 24px"}},
  {"op":"add","parent":"$features","type":"grid","as":"cards","style":{"display":"grid","gridTemplateColumns":"repeat(3, minmax(0, 1fr))","gap":"24px"}},
  {"op":"add","parent":"$cards","type":"card","as":"c1"},
  {"op":"add","parent":"$c1","type":"heading","text":"Fast","level":3},
  {"op":"add","parent":"$c1","type":"text","text":"Instant preview."},
  {"op":"add","parent":"$cards","type":"card","as":"c2"},
  {"op":"add","parent":"$c2","type":"heading","text":"Portable","level":3},
  {"op":"add","parent":"$c2","type":"text","text":"Astro, React, Vue, Svelte."},
  {"op":"add","parent":"$cards","type":"card","as":"c3"},
  {"op":"add","parent":"$c3","type":"heading","text":"Interactive","level":3},
  {"op":"add","parent":"$c3","type":"text","text":"Events across pages."}
]}
```

Make it responsive (a second call): `update` the grid with `{"breakpoint":"mobile","style":{"gridTemplateColumns":"1fr"}}`.

## Contact form that thanks the user on the next page

1. `page {"op":"create","name":"Thanks","route":"/thanks"}`
2. batch on Home:
```json
{"ops":[
  {"op":"add","type":"form","as":"form","style":{"display":"flex","flexDirection":"column","gap":"12px","maxWidth":"420px"}},
  {"op":"add","parent":"$form","type":"label","text":"Name"},
  {"op":"add","parent":"$form","type":"input","as":"name","props":{"name":"name","placeholder":"Your name"}},
  {"op":"add","parent":"$form","type":"button","text":"Send","as":"send"},
  {"op":"wire","id":"$name","when":"input","do":"setState","value":"name={{event.value}}"},
  {"op":"wire","id":"$send","when":"click","do":"emit","value":"contact-sent","payload":"name={{state.name}}","deliver":"next"},
  {"op":"wire","id":"$send","when":"click","do":"navigate","to":"Thanks"}
]}
```
3. `outline {"page":"Thanks"}` → note the root id `ROOT`.
4. batch on Thanks:
```json
{"ops":[
  {"op":"add","parent":"ROOT","type":"heading","text":"Thanks!","as":"msg","level":1},
  {"op":"wire","id":"ROOT","when":"on:contact-sent","do":"setText","target":"$msg","value":"Thanks, {{event.name}}!"}
]}
```
5. `simulate {"steps":[{"input":"<name input id>","value":"Ada"},{"click":"<send id>"}]}` — expect the text `Thanks, Ada!`.

## Navigation bar on every page

Add a `nav` with links to each page, e.g. `{"op":"add","parent":"$nav","type":"link","text":"About","href":"/about"}`. Use `page {"op":"list"}` for the routes.

## Fix validation errors

Run `check`, then for each ERROR use `inspect` on the `@id` it names and `update`/`remove` accordingly. Run `check` again.
