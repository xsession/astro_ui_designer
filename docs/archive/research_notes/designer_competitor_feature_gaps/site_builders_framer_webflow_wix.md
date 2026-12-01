# Site builders 2026: Framer, Webflow, Wix Studio — feature inventory vs our Designer baseline

Research date: 2026-11-30. About 16 searches and fetches. Primary sources: vendor changelogs, press releases and blogs. Secondary sources: CMSWire, TechRadar, alternativeto, agency recaps. Several webflow.com blog pages failed to fetch (HTTP header overflow), so some Webflow Conf 2026 detail comes from agency recaps (we-r.co, eightfold.io).

## Q1. Standout 2026 features per tool, especially those absent from our baseline

### Takeaway
In 2026 all three vendors moved toward agent-first platforms:
- **Built-in AI agents.** Each tool now has its own agent: Framer Agents, Webflow AI Assistant plus Source, and Wix Aria 2.0.
- **MCP servers for external coding agents.**
- **Git-like branching.** Framer has it now; Webflow's version reaches beta in late 2026.
- **Marketing features we lack.** All three bundle hosting, CMS editing, A/B testing and analytics.

Wix Studio Two (Nov 2026) is the closest conceptual match to our product. It combines a canvas, React code, and import/export of standard React projects.

### Cited Findings

**Framer**
- **Framer 3.0 (June 18, 2026).** Agents are built into the canvas. They can access and edit pages, components, CMS content, styles, SEO settings and publishing setup. They can:
  - generate full pages and turn screenshots into layouts
  - handle responsive breakpoints
  - write custom components
  - manage CMS collections
  - audit sites for SEO, accessibility, broken links and inconsistent styling
  - Each change must be reviewed and approved before publishing. — [alternativeto](https://alternativeto.net/news/2026/6/framer-3-0-launches-ai-agents-branching-external-agents-and-a-redesigned-community/)
- **Framer 3.0 Branching.** Teams test changes in isolated versions of a site, then review, compare and merge them before publishing. — [alternativeto](https://alternativeto.net/news/2026/6/framer-3-0-launches-ai-agents-branching-external-agents-and-a-redesigned-community/)
- **Framer 3.0 External Agents.** Framer connects to Claude Code, Codex, Cursor and Gemini CLI. — [alternativeto](https://alternativeto.net/news/2026/6/framer-3-0-launches-ai-agents-branching-external-agents-and-a-redesigned-community/)
- **Community redesign.** It now has a Marketplace, Gallery, Awards, Social Feed, Members and Contests. — [alternativeto](https://alternativeto.net/news/2026/6/framer-3-0-launches-ai-agents-branching-external-agents-and-a-redesigned-community/)
- **2026 release timeline** (per search summaries of the changelog and Releasebot; dates from an aggregator):
  - Feb: Dynamic Filters for collection lists, and the Server API
  - Plugins 4.1: Branching and Publishing APIs for plugins
  - July: Shaders accept video input
  - Sept: Skills
  - Oct: Framer MCP, which lets AI tools work on the canvas, manage CMS content and publish
  - Nov: Image and Shader Generation
  - — [Releasebot](https://releasebot.io/updates/framer), [Framer July update](https://www.framer.com/updates/july-update-2026)
- **Changelog, Nov 2026:**
  - **Nov 24: Automations, Connectors, Slack Agent.** Agent workflows run on a schedule or on events such as publishing or form submissions. Connectors link to Slack, Notion and Ahrefs.
  - **Nov 12: Image and Shader Generation.** Agent can also edit images on the canvas.
  - **Nov 3: Convert Update.** Agent creates, edits and analyzes funnels and A/B tests. Adds country-based overlay triggers.
  - **Nov 2: Harness 2.** The agent harness was rebuilt, and it extends to external agents via MCP.
  - — [Framer changelog](https://www.framer.com/changelog)
- **Site-teams page.** Separate Design, CMS and optimization agents, plus MCP, Automations, Connectors, Slack Agent and Skills. A/B testing tracks layout variants by views, events, conversion and lift, and lets you publish the winner. Also shows:
  - pageview and unique-visitor analytics
  - per-locale completion percentages
  - a branch UI (Main plus named branches)
  - 99.99% uptime claim
  - Core Web Vitals panel
  - 1200x630 social preview images
  - — [Framer site teams](https://www.framer.com/solutions/site-teams/)
- **On-Page Editing (Jan 8).** Added drag and drop, real-time localization support and customization options. — [CMSWire](https://www.cmswire.com/digital-experience/framer-expands-on-page-editing-with-drag-and-drop-localization)

**Webflow**
- **Webflow Conf 2025 (Sept 17–18, 2025)**, per an agency recap:
  - AI Assistant chatbot in the Designer
  - AI web app generation ("Lovable-like"), deployable to Webflow Cloud
  - one-click AI SEO (metadata, alt text, structured data)
  - Code Components: React components imported into the Designer and edited via props
  - Component Canvas, which previews changes across all variants
  - GSAP engine: per-breakpoint animations and reduced-motion support
  - real-time multiplayer editing with presence
  - comment-only links for people without an account
  - per-form settings and an anti-spam inbox
  - Analyze & Optimize: conversion tracking and LLM traffic insights
  - Cloudflare infrastructure
  - — [Digidop recap](https://www.digidop.com/blog/recap-of-webflow-conf-2025)
- **Next-gen CMS.** Enterprise-only in Jan 2026; all sites migrated by Apr 9, 2026. New limits:
  - 40 collection lists per page
  - 10 nested lists per page
  - 100 items per nested list
  - 3 nesting levels
  - — [CMSWire](https://www.cmswire.com/digital-experience/webflow-opens-next-gen-cms-to-all-customers-and-bets-big-on-ai-search-visibility)
- **AEO, private beta (Apr 13, 2026).** Webflow Analyze tracks brand citations in AI answer engines and the prompts that trigger them. Agents recommend fixes and push approved changes. — [CMSWire](https://www.cmswire.com/digital-experience/webflow-opens-next-gen-cms-to-all-customers-and-bets-big-on-ai-search-visibility)
- **Webflow Conf 2026 Designer features (shipped Sept 2, 2026):**
  - visual editing (Style panel, canvas text) of AI-generated code components
  - "send element to Assistant" for scoped prompts
  - Components in the CMS: components inside rich text or CMS items, configured by props
  - **Breakpoint canvas**: all breakpoints in one view, plus a focus mode
  - — [we-r.co](https://www.we-r.co/en/blog/nouveautes-designer-webflow-conf-2026)
- **Webflow Conf 2026, coming soon:**
  - native popovers (modals, tooltips, banners, menus) using anchor positioning and the top layer, with no JavaScript; sliders, tabs and accordions planned later
  - default components for slots
  - agentic translation that propagates copy updates across locales
  - style props for components (constrained color and size options)
  - — [we-r.co](https://www.we-r.co/en/blog/nouveautes-designer-webflow-conf-2026)
- **Earlier localization and component work:**
  - Localize: per-language tone and formality settings, localized custom code, and component property translation
  - component visibility controls and slot restrictions
  - Webflow says it shipped 151 improvements since Conf 2025
  - — [we-r.co](https://www.we-r.co/en/blog/nouveautes-designer-webflow-conf-2026)
- **Webflow's performance claims:** copy up to 98% faster, published-site rendering up to 43% faster, publishing up to 80% faster. These are vendor figures, not independently checked. — [we-r.co](https://www.we-r.co/en/blog/nouveautes-designer-webflow-conf-2026)
- **Webflow Conf 2026 platform announcements:**
  - **Source:** an agentic and visual workspace combining code, design and martech. Limited research preview.
  - **Releases:** whole-site branching and merge. Beta later in 2026.
  - **MCP 2.1:** gives agents access to GSAP interactions.
  - **Campaigns:** landing pages generated from a brief using live-site styles, with audience or keyword variants, pushed to Google Ads.
  - **Assets:** AI image variations.
  - **Agent Instructions** (AI-generated guidelines for agents)
  - **Agent Presence** (indicator showing what an agent is editing)
  - — [Eightfold recap](https://www.eightfold.io/blog/webflow-conf-2026-recap)
- **Source details.** One outlet reports Source is a desktop app that can connect to any existing codebase, not only Webflow sites. Agent changes are tracked in the site activity log. — [CMSWire](https://www.cmswire.com/digital-experience/webflow-launches-source-agentic-workspace-for-marketers/), [Diginomica](https://diginomica.com/new-workspace-marketing-webflow-takes-agentic-ides-source)
- **Other 2026 releases:** Webflow MCP 2.0 (July 2026, with governance features for AI site building), a Claude connector, and a ChatGPT/Codex integration. — [CMSWire MCP 2.0](https://www.cmswire.com/digital-experience/webflow-mcp-20-brings-governance-to-ai-site-building/), [CMSWire Codex](https://www.cmswire.com/digital-experience/webflow-brings-site-automation-to-chatgpt-codex/)

**Wix Studio**
- **Studio Two (announced Nov 2, 2026).** An "AI-native" editor:
  - **Aria 2.0 agent** generates and refines designs, creates custom components, writes code and business logic, and connects data.
  - **Skills** save standards and workflows so Aria applies them across projects.
  - **Canvas:** infinite canvas with advanced animations, variables, site styles and automatic responsiveness.
  - **Code:** Aria generates and edits React components. There is a browser-based VS Code environment and "vibe coding."
  - **Import/export:** projects export as standard React projects for Claude, Codex, Cursor or any IDE, and can be brought back for visual refinement. External components can be imported.
  - **Deployment:** on Wix infrastructure or outside Wix.
  - **MCP** lets agents manage Stores and Bookings.
  - **Rollout:** Wix Partners get it first.
  - — [Wix press release](https://www.wix.com/press-room/home/post/wix-introduces-studio-two-a-truly-open-ai-native-visual-editor-for-professional-web-creation)
- **Other Wix AI:**
  - Aria inside the Studio Workspace (learns agency processes)
  - Automations Agent (Apr 16, 2026): builds workflows from prompts
  - Alfred: AI phone agent that answers calls from site content
  - CMS in Wix Harmony (Nov 19, 2026)
  - — [Wix updates](https://www.wix.com/updates), [DestinationCRM](https://www.destinationcrm.com/Articles/ReadArticle.aspx?ArticleID=177327)
- **Wix Studio core features** (TechRadar, Feb 2026):
  - custom breakpoints and "Responsive AI"
  - no-code CMS with collections, scheduled content, multi-author workflows, and dynamic pages from one template
  - custom CSS, API management, AI code assistant, full developer platform on Business Elite
  - real-time co-editing, on-canvas comments, role-based permissions
  - multi-client workspace hub and mobile app
  - **client kits** (brand assets and guidelines) and a **content mode** for controlled client edits
  - eCommerce: inventory, orders, returns, refunds, gift cards, loyalty, dropshipping
  - translation into 180+ languages
  - SSL, PCI DSS Level 1, SOC 2 Type 2
  - Figma-to-Studio plugin
  - — [TechRadar](https://www.techradar.com/pro/website-building/wix-studio-review)

### Inferences
- **Clear gaps vs our baseline:**
  1. Managed hosting/publishing with CDN and uptime SLA.
  2. Branching/merge of the whole site (Framer now; Webflow beta). Our history panel is linear.
  3. A/B testing, funnels, analytics, conversion tracking, and AEO (AI-search citation) analytics.
  4. Forms backend with spam filtering, and automations triggered by form submissions.
  5. A non-technical editor mode: Framer On-Page Editing, Wix content mode and client kits, Webflow Edit mode.
  6. Real-time multiplayer editing and comment-only guest links. We are single-user.
  7. Built-in agents with a review/approve gate, plus Skills and Agent Instructions. Our MCP is a server only; no in-app agent UI was verified in our baseline.
  8. AI image, shader and texture generation.
  9. Agentic translation that propagates locale updates; Webflow adds tone and formality settings per language.
  10. Components placed inside CMS rich text.
  11. Native popovers built on anchor positioning and the top layer.
  12. A breakpoint canvas showing all breakpoints side by side.
  13. Shaders, including video input.
  14. eCommerce and bookings.
  15. A marketplace, community and awards ecosystem.
  16. Connectors (Slack, Notion, Ahrefs) and a Slack agent.
- **Where we already overlap or lead:** code export/round-trip (Astro, React, Vue, Svelte, HTML), DTCG tokens, an animation timeline with scroll and inView triggers, i18n, content collections with REST/GraphQL descriptors, accessibility/SEO/contrast audits, and a local MCP server.
- **Wix Studio Two's React export/import loop is the direct competitor** to our source round-trip. Webflow's code components (React imported, then visually edited) are another.
- **Cheap wins for us:**
  - a side-by-side breakpoint canvas
  - native popover/anchor-positioning primitives
  - an approve/reject diff gate for MCP/agent edits, like Framer's "review each change"
  - a local "branching" feature implemented via git
  - "Agent Instructions"/Skills files for local LLMs
  - per-breakpoint animations and a reduced-motion toggle, as in Webflow's GSAP update

### Gaps
- I could not fetch Webflow's official 2026 keynote pages (header overflow errors), so Webflow details rely on agency recaps.
- I did not verify these from primary sources in 2026:
  - Webflow Localization pricing and locale limits
  - Webflow Optimize (A/B and personalization) specifics
  - Webflow Ecommerce changes
  - DevLink status
  - Webflow Cloud (Next.js/Astro app hosting) details
  - Webflow roles and permissions tiers
- I did not verify these Framer features from primary sources: forms (native form submissions exist, and the changelog mentions form-submission triggers), roles and permissions, interaction details (scroll effects, page transitions), Framer Localization limits, and pricing.
- I did not verify these Wix features: Velo status in Studio Two, Wix interactions details (scroll-driven, page transitions), the app market, and roles granularity.

## Q2. How each handles CMS, interactions, localization, SEO, forms, publishing/staging, roles, A/B testing, AI

### Takeaway
- **CMS:** All three offer hosted, editor-friendly CMS with dynamic template pages. Webflow has the deepest relational CMS. Framer and Wix layer agents on top.
- **Staging:** Branching is the 2026 staging story.
- **A/B testing:** Native in Framer, and in Webflow via Optimize/Analyze.
- **SEO:** Has shifted toward AEO (visibility in AI answer engines).

### Cited Findings
- **CMS**
  - Webflow: 3-level nested collections; 40 collection lists per page (next-gen CMS) — [CMSWire](https://www.cmswire.com/digital-experience/webflow-opens-next-gen-cms-to-all-customers-and-bets-big-on-ai-search-visibility)
  - Webflow: components embedded in CMS items and rich text (Sept 2026) — [we-r.co](https://www.we-r.co/en/blog/nouveautes-designer-webflow-conf-2026)
  - Framer: CMS agent; collection variables such as {{Title}} — [Framer](https://www.framer.com/solutions/site-teams/)
  - Framer: Dynamic Filters (Feb 2026); A/B testing of CMS pages (search summary of the changelog) — [Releasebot](https://releasebot.io/updates/framer)
  - Wix: collections, scheduled content, multi-author workflows, dynamic pages — [TechRadar](https://www.techradar.com/pro/website-building/wix-studio-review)
- **Interactions**
  - Webflow: GSAP-based, per-breakpoint, reduced-motion support — [Digidop](https://www.digidop.com/blog/recap-of-webflow-conf-2025)
  - Webflow: MCP 2.1 exposes GSAP interactions to agents — [Eightfold](https://www.eightfold.io/blog/webflow-conf-2026-recap)
  - Framer: shaders, with video input (July 2026) — [Framer July update](https://www.framer.com/updates/july-update-2026)
  - Wix: "advanced animations" on the Studio Two canvas — [Wix PR](https://www.wix.com/press-room/home/post/wix-introduces-studio-two-a-truly-open-ai-native-visual-editor-for-professional-web-creation)
- **Localization**
  - Webflow: agentic translation; tone and formality per locale; localized custom code — [we-r.co](https://www.we-r.co/en/blog/nouveautes-designer-webflow-conf-2026)
  - Framer: per-locale completion tracking — [Framer](https://www.framer.com/solutions/site-teams/)
  - Framer: localization in On-Page Editing — [CMSWire](https://www.cmswire.com/digital-experience/framer-expands-on-page-editing-with-drag-and-drop-localization)
  - Wix: 180+ languages — [TechRadar](https://www.techradar.com/pro/website-building/wix-studio-review)
- **SEO/AEO**
  - Webflow: one-click AI metadata, alt text and structured data — [Digidop](https://www.digidop.com/blog/recap-of-webflow-conf-2025)
  - Webflow: AEO citation tracking — [CMSWire](https://www.cmswire.com/digital-experience/webflow-opens-next-gen-cms-to-all-customers-and-bets-big-on-ai-search-visibility)
  - Framer: optimization agent for metadata; Core Web Vitals panel — [Framer](https://www.framer.com/solutions/site-teams/)
- **Forms**
  - Webflow: per-form settings and spam inbox — [Digidop](https://www.digidop.com/blog/recap-of-webflow-conf-2025)
  - Framer: form submissions can trigger agent automations — [Framer changelog](https://www.framer.com/changelog)
- **Publishing and staging**
  - Framer: Branching — [alternativeto](https://alternativeto.net/news/2026/6/framer-3-0-launches-ai-agents-branching-external-agents-and-a-redesigned-community/)
  - Webflow: Releases (beta, late 2026) — [Eightfold](https://www.eightfold.io/blog/webflow-conf-2026-recap)
  - Wix: deploy on Wix or elsewhere — [Wix PR](https://www.wix.com/press-room/home/post/wix-introduces-studio-two-a-truly-open-ai-native-visual-editor-for-professional-web-creation)
- **Roles and collaboration**
  - Webflow: real-time co-editing; comment-only links — [Digidop](https://www.digidop.com/blog/recap-of-webflow-conf-2025)
  - Wix: role-based permissions; content mode — [TechRadar](https://www.techradar.com/pro/website-building/wix-studio-review)
- **A/B testing**
  - Framer: variants scored by lift, and the agent creates and analyzes tests — [Framer changelog](https://www.framer.com/changelog), [Framer](https://www.framer.com/solutions/site-teams/)
  - Webflow: conversion tracking in Analyze & Optimize — [Digidop](https://www.digidop.com/blog/recap-of-webflow-conf-2025)
  - Webflow: Campaigns generates audience and keyword variants — [Eightfold](https://www.eightfold.io/blog/webflow-conf-2026-recap)

### Inferences
- **Branching is the new norm for staging.** We could offer git-backed branches, since we already work with codebases.
- **Agent governance is a differentiator.** Competitors pair it with agents: review gates, Agent Presence, and activity-log entries for agent changes.

### Gaps
- I found no reliable 2026 detail on page transitions or scroll-driven animation specifics for Framer or Wix.
- Framer's per-seat role tiers are not verified.

## Q3. What users praise and criticize

### Takeaway
- **Framer:** praised for speed on small marketing sites; criticized for per-site pricing at agency scale.
- **Webflow:** praised for CMS and SEO depth; criticized for complexity and slow fixes for designer bugs.
- **Wix Studio:** praised for client handoff and its responsive editor; criticized for its learning curve and legacy components.

### Cited Findings
- Framer's per-site pricing "gets expensive fast" past 2 sites. The source is a competitor's alternatives guide. — [Pixpa](https://www.pixpa.com/blog/best-framer-alternatives)
- Webflow is described as the strongest mix of design control, CMS depth and SEO; Wix Studio as easiest for client operations but less precise. — [Startupik](https://startupik.com/framer-vs-webflow-vs-wix-studio-which-website-builder-wins/?amp=1)
- Wix Studio cons:
  - limited low-level code control
  - third-party integration issues
  - steep learning curve
  - outdated classic-editor components can hurt responsiveness
  - — [TechRadar](https://www.techradar.com/pro/website-building/wix-studio-review)
- Webflow Conf 2026 reactions were mixed. Some called it underwhelming and criticized slow delivery and neglected designer bugs. — search summary of coverage of [Webflow Conf 2026](https://www.cmswire.com/digital-experience/why-webflow-faces-a-pivotal-moment-in-its-digital-experience-evolution/)
- G2 "Meets Requirements" scores: Framer 8.4 (122 reviews), Wix Studio 8.9 (57 reviews). These are small samples. — [G2](https://www.g2.com/compare/framer-vs-wix-studio)

### Inferences
- Lock-in, pricing and hosted-only workflows are common complaints. Our local, export-first model answers these, and it is a positioning strength.
- Wix Studio Two's React export (and Webflow Source connecting to any codebase) narrows that advantage.

### Gaps
- Most comparison sources are vendor or affiliate content. I found no independent large-sample user survey for 2026.
