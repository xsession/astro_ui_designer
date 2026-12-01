# Design-to-code tools (Locofy, Anima, TeleportHQ): 2026 feature inventory vs our baseline

Research date: 2026-11-30. About 14 tool calls. Primary sources were vendor docs (locofy.ai/docs, animaapp.com/llms.txt) and Product Hunt. Third-party comparisons (designrevision, uxmagic) are lower confidence and sometimes contradict the vendor docs; conflicts are flagged inline.

## What standout features does each tool offer in 2026 that our baseline lacks?

### Takeaway
The three tools have moved in different directions. In 2026, Locofy and Anima are both agentic: they ship MCP servers and CLIs that feed Figma designs into Claude Code or Cursor, they map designs to the user's existing code components, they sync to GitHub, and they host or deploy previews. TeleportHQ stays a visual builder with hosting and multi-framework export, and it has little visible 2026 activity. Our baseline lacks every one of these features: native Figma API import, GitHub sync, hosted preview links, an MCP/agent integration, Tailwind output, and Next.js/Angular/React Native output.

### Cited Findings

**Locofy**
- **2026 relaunch:** On 2026-06-18 Locofy relaunched as "design-to-code agents", which it describes as an "Agentic frontend layer between Figma and Cursor & Claude". It combines "proprietary design-aware models" with LLMs and runs from the CLI, Cursor, Claude Code and similar tools. — [Product Hunt launch](https://www.producthunt.com/p/locofy-ai/locofy-design-to-code-agents); [PH post](https://www.producthunt.com/posts/locofy-design-to-code-agents)
- **Four workflows:** Figma/Penpot plugin (for designers), Locofy CLI (developers), Locofy MCP (AI agents and copilots), and Import from URL (paste a Figma frame URL, no plugin needed). — [Locofy Docs quickstart](https://www.locofy.ai/docs/quickstart/)
- **MCP support:** The MCP server works in Cursor, Claude Code, Windsurf, Gemini CLI and GitHub Copilot. The IDE's agent merges Locofy output into the existing codebase "respecting the base code, file structure, and conventions" rather than overwriting it. It requires Agent mode. — [Locofy MCP quickstart](https://www.locofy.ai/docs/mcp/quickstart/)
- **Large Design Models (LDMs):** Locofy's LDMs read "components, design systems, variables, layout structures, responsive patterns, and visual hierarchy" and auto-optimize assets, tagging, responsiveness and components. Responsiveness is then refined by prompts covering stacking, grid reflow, typography scaling, mobile nav and touch targets. — [Locofy MCP quickstart](https://www.locofy.ai/docs/mcp/quickstart/)
- **Usage metering:** Locofy meters usage in "LDMtokens", consumed by Lightning runs and Agent Mode prompts. — [Locofy CLI quickstart](https://www.locofy.ai/docs/cli/quickstart/)
- **Locofy Lightning:** A one-click Figma plugin powered by LDMs, launched January 2024. — [TechCrunch](https://techcrunch.com/2024/01/15/locofy-lightning/)
- **Penpot plugin:** A Locofy Lightning plugin exists for Penpot. Its listing names React, HTML/CSS, Angular, Next.js, Gatsby and Vue. — [Penpot Hub](https://penpot.app/penpothub/plugins/locofy)
- **GitHub sync:** Pushes from the "Sync / Export / Deploy" button to a chosen repo, branch and subfolder (useful for monorepos). It shows a conflict-resolution UI ("Complete Merge & Push"), can sync individual components incrementally, and previews the file structure before the push. — [Locofy GitHub sync docs](https://locofy.ai/docs/export-and-deployment/sync-with-github); [Individual components](https://locofy.ai/docs/export-and-deployment/exporting-and-syncing-individual-components)
- **Deploy and preview:** One-click deploy to Netlify, Vercel or GitHub Pages. The preview panel runs the live generated code, and a shareable prototype mode supports interactive navigation. — [Locofy deploy docs](https://locofy.ai/docs/export-and-deployment/deploy) (from the search summary of the docs; the page was not fetched directly)

**Anima**
- **AI Playground:** Paste a Figma link to get a runnable code project with an in-browser preview, then iterate by "vibe coding" (natural-language edits). One-click publish to a live URL; built-in databases are created automatically when the app needs storage; projects can be pushed to GitHub or downloaded. — [Anima llms.txt](https://animaapp.com/llms.txt); [Smashing Magazine, 2025-04](https://smashingmagazine.com/2025/04/anima-playground-figma-designs-live-apps/)
- **MCP and agent skill:** The MCP server (`https://public-api.animaapp.com/v1/mcp`) connects Claude Code, Cursor and similar agents to Playgrounds and Figma designs. Anima also publishes an Agent Skill (SKILL.md) and supports parallel UI variant generation. — [Anima llms.txt](https://animaapp.com/llms.txt); [Anima agentic blog](https://www.animaapp.com/blog/agentic/ai-agents-can-now-design-explore-and-publish-apps-with-anima/)
- **API/SDK:** `@animaapp/anima-sdk` and `@animaapp/anima-sdk-react` provide programmatic Figma-to-code and website-to-code. Anima is SOC 2 Type II certified, with Bolt.new as launch partner. — [Anima llms.txt](https://animaapp.com/llms.txt); [anima-sdk GitHub](https://github.com/AnimaApp/anima-sdk)
- **Imports beyond Figma:**
  - Multi-screen Figma prototype import with links preserved.
  - Copy back to Figma (bidirectional).
  - Website cloning from any public URL; the Chrome extension handles private pages.
  - A Chrome "Capture Elements" tool grabs HTML/CSS from any site.
  - Brand matching from a URL (colors, typography).
  - Figma to HTML email (table-based, inline CSS).
  - Adobe XD export.

  — [Anima llms.txt](https://animaapp.com/llms.txt)
- **Frontier (VS Code extension):** Maps the codebase's existing components and conventions and reuses them; supports TypeScript and Next.js. — [Anima llms.txt](https://animaapp.com/llms.txt) (cites the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=AnimaApp.vscode-anima))
- **Pricing (per llms.txt, unverified on the live pricing page):** Free ($0, 1 project, up to 5 screens), Starter $25/seat/mo, Pro $50/seat/mo, Business $50 with SSO, Enterprise/API custom. — [Anima llms.txt](https://animaapp.com/llms.txt). This conflicts with [designrevision](https://designrevision.com/blog/teleporthq-alternative-design-to-code-tools.md), which lists "$24/mo, Business $60, Enterprise $180/seat".

**TeleportHQ**
- **Figma plugin:** "TeleportHQ - Design to Code" exports frames as a new project. Layers it cannot convert are listed in the plugin; masks are a known limitation. — [TeleportHQ help](https://help.teleporthq.io/en/article/using-the-figma-to-code-plugin-zwoku4/)
- **Plugin feature page:** Lists instant code generation, an assets inventory, export to CodeSandbox, deploy to Vercel, and AI website/landing-page/UI generators (named only in the nav, no details given). — [TeleportHQ Figma plugin page](https://teleporthq.io/figma-export-to-html-plugin)
- **Workflow friction:** Designs must be imported into TeleportHQ's own editor before export, which is an extra step compared with Locofy and Anima. Hosting comes with form-submission caps (2,000/mo on Professional). — [designrevision 2026](https://designrevision.com/blog/teleporthq-alternative-design-to-code-tools.md) (third party, undated beyond "2026")
- **Open source:** The open-source code generators (teleport-code-generators, announced 2019) show "minimal GitHub activity" and no v1.0. — [designrevision 2026](https://designrevision.com/blog/teleporthq-alternative-design-to-code-tools.md)
- **Pricing:** Free 7-day trial (no downloads), then $18/editor/mo or $9/editor/mo billed annually. — [uxmagic review](https://uxmagic.ai/blog/teleporthq-review)

### Inferences
- These features are absent from our baseline:
  - Native Figma API/plugin import, both by URL and by plugin.
  - An MCP server or CLI that lets coding agents pull designs.
  - Mapping designs to existing code components.
  - GitHub push/sync with conflict resolution.
  - One-click deploy or hosted share links (Netlify/Vercel/GitHub Pages, or Anima's own hosting).
  - Website/URL cloning to code.
  - HTML email output.
  - Natural-language AI iteration over generated code.
  - React Native / Next.js / Angular output.
- **Penpot overlap:** Locofy has a Penpot plugin, so Penpot import is no longer unique to us. Our Penpot v3 JSON import plus Penpot export (round-trip) still appears unmatched among these three.
- **Possible gaps in their coverage:** None of the three appears to output Astro or Svelte, or to import Draw.io or source projects (QML/Tkinter/LVGL, etc.). These are potential differentiators, but they are inferred from the absence of evidence and were not confirmed.
- **MCP as the 2026 pattern:** Both active leaders (Locofy, Anima) pivoted to MCP and agents in 2025–2026. A cheap, high-value counterpart for us would be a local MCP server exposing our document model or export to agents, which fits our existing local-LLM agent work.

### Gaps
- No official 2026 changelog for TeleportHQ was found. Its 2026 activity level and AI feature details are unverified.
- Locofy's current framework/styling matrix is not on the quickstart pages fetched. Its pricing page was not retrieved.
- Locofy XD support: not found. Older Locofy marketing mentioned Adobe XD, but the current docs list only Figma and Penpot.

## Which output frameworks/styling systems are most demanded?

### Takeaway
React and HTML/CSS are universal across all three. Next.js, Vue and Angular are common second-tier targets, and React Native is Locofy-only. For styling, Tailwind is now standard: Locofy and Anima both offer it, and Anima pairs it with shadcn/MUI/AntD/Chakra. Flutter support is disputed. No hard market demand data was found.

### Cited Findings

**Locofy**
- **Frameworks:** The Penpot listing names React, HTML/CSS, Angular, Next.js, Gatsby and Vue. Earlier listings name React, React Native, HTML-CSS, Next.js and Gatsby. — [Penpot Hub](https://penpot.app/penpothub/plugins/locofy); [Product Hunt Locofy Pro](https://www.producthunt.com/products/locofy-ai/launches/locofy-pro)
- **Conflicting claims:**
  - [designrevision](https://designrevision.com/blog/teleporthq-alternative-design-to-code-tools.md) claims Locofy supports Flutter and does not support Vue/Nuxt. That contradicts the Penpot Hub listing, which includes Vue.
  - The Flutter claim was not confirmed in Locofy docs. Treat it as unverified.
- **Styling:** CSS, Tailwind CSS and CSS Modules, plus file-naming configuration. Styling is a "Code Generation" setting that can be changed per project, and Tailwind can be switched on for existing projects. — [Locofy styling docs](https://www.locofy.ai/docs/export-and-deployment/project-settings/using-styling-css/); [Locofy blog](https://locofy.ai/blog/5-ways-to-handle-css-in-react)
- **Not confirmed:** A styled-components option was not confirmed in the docs found. The design-system docs show Tailwind v3 and v4 and MUI theming in a wrapper. — [Locofy design system overview](https://www.locofy.ai/docs/mcp/design-system/overview/)

**Anima**
- **Frameworks:** React, HTML and Vue; TypeScript and Next.js via the Frontier extension. — [Anima llms.txt](https://animaapp.com/llms.txt)
- **Styling and UI libraries:** Tailwind, MUI, shadcn and Chakra in the plugin. The Playground offers shadcn, MUI, AntD or none. — [Anima llms.txt](https://animaapp.com/llms.txt); [Anima Figma page](https://animaapp.com/figma)
- **Conflicting claim:** designrevision says Anima uses "inline styles" and has no Next.js. That is outdated or contradicted by Anima's own llms.txt.

**TeleportHQ**
- **Frameworks:** HTML/CSS, React, Next, Vue, Nuxt and Angular. — [TeleportHQ plugin page](https://teleporthq.io/figma-export-to-html-plugin)
- **Count conflict:** A review counts nine frameworks, including Gatsby, Gridsome and Preact. — [uxmagic](https://uxmagic.ai/blog/teleporthq-review)
- **Styling and mobile:** Its styling is described as "dependency-free", with inline/scoped styles. It has no React Native or Flutter output. — [designrevision](https://designrevision.com/blog/teleporthq-alternative-design-to-code-tools.md)

**Market context**
- A July 2026 industry article names only React, Vue and HTML as typical targets. It has no demand data. — [Managed Code, 2026-07-09](https://www.managed-code.com/blog-post/design-to-code-ai-tools-2026)

### Inferences
- **Highest-leverage additions for us:** Tailwind output, because both leaders ship it and it is the shadcn default; Next.js, which is a small delta from our React SFC export; and component-library-aware output (shadcn/MUI).
- **Lower priority:** Angular, React Native and Flutter appear in fewer tools.
- **Possible demand signals:** Two signals may reflect user demand: Anima added Next.js/TS through Frontier, and Locofy documents both Tailwind v3 and v4. These are weak signals.

### Gaps
- No survey or usage statistics on which export targets users choose most were found.

## How do they map design elements to existing code components?

### Takeaway
Locofy uses an explicit, config-driven mapping. The developer runs `locofy push` with a `locofy.config.json`, the designer maps Figma components and props in the plugin, and generation then swaps in the real code components with wired props. This feature is Enterprise-only. Anima takes three routes: codebase scanning (Frontier), Figma-to-npm design-system generation (Design System Sync), and library-targeted generation (shadcn/MUI/AntD). TeleportHQ has no documented mapping to an existing codebase.

### Cited Findings
- **Locofy mapping flow:**
  1. The developer runs `locofy init` and defines mappings in `locofy.config.json` (component path, `figmaComponentName`, prop names), then runs `locofy push`.
  2. The designer maps components and props in the Figma plugin's Design Mode. Figma components must use text, boolean and variant properties.
  3. `locofy convert` or MCP then replaces the mapped Figma components with the user's code components and auto-wires props.

  — [Locofy design system overview](https://www.locofy.ai/docs/mcp/design-system/overview/)
- **Locofy mapping options:** Manual prop mapping for components that are not auto-mapped, and `mapFn` for complex, derived or array props. A single `wrapper` path mounts the generated UI inside the user's root, with global CSS, fonts, Tailwind and providers/themes. — [Locofy design system overview](https://www.locofy.ai/docs/mcp/design-system/overview/)
- **Locofy plan restriction:** Custom component mapping is available only on Enterprise plans and legacy annual subscriptions, not on monthly Free/Hobby/Pro plans. — [Locofy design system overview](https://www.locofy.ai/docs/mcp/design-system/overview/)
- **Anima:**
  - Design System Sync (Enterprise) converts Figma components, variants and tokens into React components, publishes them as an npm package, and generates Storybook docs.
  - Frontier scans the codebase and reuses existing components and conventions.
  - Personalization comes through custom instructions, presets or code samples.

  — [Anima llms.txt](https://animaapp.com/llms.txt); [Anima DS blog](https://www.animaapp.com/blog/design-systems/vibe-code-with-your-figma-design-system)
- **Anima MUI/AntD targeting:** Anima generates MUI- or AntD-based code from any Figma design. — [Anima blog](https://animaapp.com/blog/design-to-code/transform-any-figma-design-into-high-quality-mui-or-antd-code-with-anima/)
- **Why mapping matters:** A team found that naive Figma Dev Mode MCP output ignored the design system, hard-coded colors and overrode typography, because the model did not know which components and tokens existed. This is the problem explicit mapping solves. — [Managed Code, 2026-07-09](https://www.managed-code.com/blog-post/design-to-code-ai-tools-2026)
- **TeleportHQ:** designrevision makes no design-system mapping claims for TeleportHQ. — [designrevision](https://designrevision.com/blog/teleporthq-alternative-design-to-code-tools.md)

### Inferences
- **A low-cost version for us:** A component registry, a JSON config that maps our element types or named components to import paths and prop names, used during React/Vue/Svelte/Astro export. It would be a meaningful step and fits a local tool. Locofy's gating of this feature to Enterprise suggests users value it highly.

### Gaps
- Locofy's specific Storybook integration was not confirmed in the 2026 docs. Older materials mention it, and designrevision cites "Storybook version compatibility issues".

## What do users praise/criticize about generated code quality?

### Takeaway
Users praise speed, visual fidelity and component splitting. The common criticism is that output quality depends entirely on how well the Figma file is structured (auto-layout versus absolute positioning). Other recurring complaints: non-semantic markup with generic divs, nested and interactive components needing manual work, and long files. TeleportHQ's code is praised as clean, but the tool is criticized for export bugs and poor support.

### Cited Findings

**Locofy**
- **Praise:** Time savings, usable and sometimes production-ready code, and user control over the output.
- **Criticism:** Code "isn't semantic", some HTML tags and frameworks are unsupported, spacing and alignment need manual fixes, the responsive workflow is confusing, and tutorials are weak. These are mostly reviews from 2–3 years ago.

— [Product Hunt reviews](https://www.producthunt.com/posts/locofy-design-to-code-agents)
- **Tagging accuracy:** AI tagging "can misidentify custom components in complex designs". — [designrevision](https://designrevision.com/blog/teleporthq-alternative-design-to-code-tools.md)

**Anima**
- **Mixed evaluation:** An August 2025 evaluation scored code quality 3–4/5: readable and component-split, but nested components were sometimes missing, which left one large file. — [Evojam review 2025-08](https://evojam.squarespace.com/technology-blog/2025/8/27/automating-user-interface-implementation-ai-tools-review) (from the search snippet)
- **Reviewer complaints:** Generated code often needs cleanup before production use. Capterra users found the code very long and asked for a low-code view. — [G2](https://www.g2.com/products/anima-app-anima/reviews); [Capterra](https://www.capterra.com/p/240303/Anima/reviews/) (from the search summary)
- **Design-structure dependence:** Absolute positioning in Figma is the main quality problem, and auto-layout designs give noticeably better output. — [Kombai comparison](https://kombai.com/figma/figma-mcp-vs-anima-vs-kombai/) (a competitor's page, so possibly biased)
- **Vendor claim:** Anima claims its code has no unnecessary wrapper divs. This is not independently verified. — [Anima Figma-to-React](https://www.animaapp.com/figma-to-react)

**TeleportHQ**
- **Praise:** Reviewers praise code cleanliness, and React components are logically named.
- **Criticism:**
  - Output degrades on nested interactive components.
  - Trustpilot rating is about 2.2/5, with export bugs and slow support.
  - Steep learning curve.

— [designrevision](https://designrevision.com/blog/teleporthq-alternative-design-to-code-tools.md)
- **Positioning default:** TeleportHQ defaults to absolute positioning when the Figma file lacks auto-layout. — [uxmagic](https://uxmagic.ai/blog/teleporthq-review)

**General (all tools)**
- These tools "inherit design problems, they do not fix them". Figma's own AI output is described as not accessible, semantic or clean enough to ship. — [Managed Code, 2026-07-09](https://www.managed-code.com/blog-post/design-to-code-ai-tools-2026)

### Inferences
- **Our opening:** The common complaints suggest an opening for us. Semantic tag selection, flex/grid inference instead of absolute positioning, and our stable `data-ui-id` selectors and clean global CSS would answer the most common complaints.
- **Lesson from the leaders:** Locofy and Anima both rely on a post-generation AI refinement loop to fix the code they generate. Their own generated code is not clean enough without it.

### Gaps
- No independent, systematic 2026 benchmark comparing code quality across the three tools was found.
- designrevision's claimed statistics ("70% of positive reviews cite code quality", Trustpilot 2.2) were not verified against the primary review sites.
