# AI App/UI Builders (Bolt, v0, Lovable, Figma Make, open-source/local alternatives): Feature Inventory vs. Our Baseline (as of late 2026)

Scope note: Research done 2026-11-30, mostly from vendor docs, changelogs and pricing pages plus 2026 third-party reviews. Third-party review sites are often affiliate-driven, and their pricing figures conflict. Wherever a vendor page exists, I used it instead.

## Q1. What standout features do these tools offer in 2026 that our baseline lacks?

### Takeaway
All three commercial leaders now offer the same core loop: a chat prompt produces a full app, you refine it in chat, you click an element in the live preview to edit it directly or to target a prompt at it, and the app deploys with a managed backend (database, auth, hosting, domains) plus Git sync. In 2026 the competition moved to design-system ingestion, drafts/branches, project and personal memory, automations, and enterprise controls. Our baseline has none of the in-app AI surfaces: no chat panel, no prompt-to-page, no select-and-prompt, no screenshot or Figma import, no backend, no hosting. Our only matching strengths are MCP/agent-tool access and local models, and among the commercial tools no vendor page I checked mentions local-model support.

### Cited Findings

**Bolt (bolt.new, StackBlitz)**
- Prompt-to-app ("type your idea… click Build now"), chat-based changes, a desktop-only code view, and a choice of which AI agent powers the build — [Bolt docs: Intro](https://support.bolt.new/building/intro-bolt.md)
- Imports: Figma designs, Google Stitch designs, GitHub repos, Lovable projects — [Bolt docs: Intro](https://support.bolt.new/building/intro-bolt.md)
- Bolt Cloud (launched 2025-08-14): a database is created automatically when the app needs one (unlimited databases). It includes a table data viewer, activity logs, edge functions, secrets, users/auth, free `bolt.host` hosting, and custom domains — [Bolt docs: Intro](https://support.bolt.new/building/intro-bolt.md); [Bolt Cloud](https://support.bolt.new/cloud/bolt-cloud); launch date per [Sacra](https://sacra.com/c/bolt-new/)
- Integrations: Supabase ("claim your database and connect it to Supabase"), Stripe, Expo (mobile), GitHub, Google SSO, MCP servers — [Bolt docs: Intro](https://support.bolt.new/building/intro-bolt.md)
- Collaboration: invite collaborators, real-time multiplayer, shared integrations. Teams adds shared prompts, team templates and controls — [Bolt docs: Intro](https://support.bolt.new/building/intro-bolt.md)
- Visual Edits: a "Select" mode in the chatbox. Hovering highlights preview elements and clicking one targets it. Version history can roll back a batch of edits. Available on free and paid plans as of 2026-09-03 — [Bolt docs: Visual edits](https://support.bolt.new/building/visual-edits); [Bolt blog: Visual Edits](https://bolt.new/blog/visual-edits). This followed the earlier "Visual Inspector" (Feb 2025) — [AlternativeTo](https://alternativeto.net/news/2025/2/bolt-introduces-the-visual-inspector)
- Design Systems (Teams plan): built from your own component library or design-system site, synced with version history, browsable as a generated Storybook, and referenced by component name in prompts — [Bolt docs: Design system intro](https://support.bolt.new/building/design-system/introduction); [Design System Agents blog](https://bolt.new/blog/bolt-design-system-agents)
- Legacy v1 agent can no longer be selected for new projects as of 2026-04-13 — [Bolt release notes](https://support.bolt.new/release-notes)

**v0 (Vercel, v0.app)**
- Prompt-to-code focused on Next.js, React, Tailwind and shadcn/ui. Accepts screenshots, mockups and Figma designs as input. Scales from components to full-stack apps — [v0 FAQ](https://v0.app/faq)
- Design Mode for direct visual tweaks. Vercel announced it as quick UI changes "without editing code or spending any credits" — [v0 FAQ](https://v0.app/faq); [Vercel community: Introducing Design Mode](https://community.vercel.com/t/introducing-design-mode-on-v0/13225)
- A VS Code-style editor sits next to the agent and preview. Previews run server code and API routes as they would in production — [v0 FAQ](https://v0.app/faq)
- Integrations: databases, AI models, external APIs, auth, environment variables via Vercel, MCP server presets — [v0 FAQ](https://v0.app/faq)
- One-click deploy to Vercel with custom domains. A project links chats to a Vercel project — [v0 FAQ](https://v0.app/faq)
- Git: optional. It creates a branch per chat with automatic commits per change, lets you create and merge PRs inside v0, and never pushes to `main` — [v0 FAQ](https://v0.app/faq); Feb-2026 Git panel per [DEV review](https://dev.to/jovan_chan_9500711396d4e6/v0-by-vercel-review-2026-ui-generation-the-credit-math-and-who-should-actually-pay-20month-31ig)
- Design Systems 2.0 (launched ~2026-06-30): import a design system once. It is saved as a "skill" in the team or personal scope and attached to any chat from the prompt bar. The older shadcn-registry approach is now "legacy" — [v0 docs: Design Systems 2.0](https://v0.app/docs/design-systems-2); [v0 docs: legacy](https://v0.app/docs/design-systems-legacy); [Product Hunt](https://www.producthunt.com/products/v0/launches/the-new-v0)
- Collaboration: shared workspaces, projects and team deployments on Plus/Business/Enterprise. Teams can also collaborate through the GitHub repo alongside tools like Cursor or Claude Code — [v0 FAQ](https://v0.app/faq)
- No local models. v0 needs an internet connection — [v0 FAQ](https://v0.app/faq)

**Lovable (lovable.dev)**
- Visual Edits (Feb 2025): edit text, sizes and styling directly in the preview without a prompt, including custom Tailwind classes. The edits stay bi-directionally linked to the source code — [Lovable blog: Introducing visual edits](https://lovable.dev/blog/introducing-visual-edits); [AlternativeTo](https://alternativeto.net/news/2025/2/lovable-s-latest-update-adds-instant-visual-edits-for-real-time-design-customization). A unified "Design View" followed in Aug 2025 (third-party source) — [Muzli guide](https://muz.li/blog/lovable-for-designers-the-complete-guide-to-building-apps-with-ai-2026/)
- Lovable Cloud backend (changelog, Sep–Nov 2026): database password rotation from chat, schema changes as Drizzle migration files with breaking changes (e.g., dropping a column) refused by default, high-load warnings and resize, a Postgres extension allowlist (pg_cron, vector, postgis…), "Sign in with Lovable", OIDC (Auth0/Okta/Entra/Keycloak), auto-created Supabase projects, form submissions saved to the database — [Lovable changelog](https://docs.lovable.dev/changelog)
- Drafts (Nov 2026): a draft gets its own backend with example data and is applied to live on accept. MCP clients can build in drafts — [Lovable changelog](https://docs.lovable.dev/changelog)
- Agent features: writes and runs tests for business-rule changes, project and personal memory, "Dreaming" (tidies memory/AGENTS.md against code), personal skills and instructions, scheduled automations, keeps building while it waits for the user to answer its questions — [Lovable changelog](https://docs.lovable.dev/changelog)
- Lovable MCP server, WebMCP tools for browser agents, custom MCP connectors, connectors for Excalidraw+, Loom and Paper (design files) — [Lovable changelog](https://docs.lovable.dev/changelog)
- Import from Replit/Bolt/Base44/v0/Manus (ZIP) or from any website URL (Wix, Squarespace, Webflow) — [Lovable changelog](https://docs.lovable.dev/changelog)
- Image editing inside the app (draw over regions, pin comments, erase, remove backgrounds, resize/extend), short-video creation, numbered comment threads with draggable pins, guest mentions on shared preview links — [Lovable changelog](https://docs.lovable.dev/changelog)
- Git: GitHub sync. Lovable work can be restored after a Git push overwrites it (a backup is saved first). Bitbucket sync — [Lovable changelog](https://docs.lovable.dev/changelog)
- Enterprise and governance: organizations, IdP group-to-role mapping, audit logs exported to a SIEM, webhooks, admin approval before backend services are enabled, credit limits per member/project — [Lovable changelog](https://docs.lovable.dev/changelog)
- No local-model support appears in the changelog entries reviewed — [Lovable changelog](https://docs.lovable.dev/changelog)

**Figma Make**
- Prompt-to-app with a code-backed result. Point-and-edit: click an element in the preview to style it, swap it, or prompt a change to it. You can move between code and canvas — [Figma Make](https://www.figma.com/make)
- "Make kits" sync npm packages, library styles and guidelines. Figma frames can be attached as context — [Figma Make](https://www.figma.com/make)
- Built-in CMS powered by Payload. Supabase connection for real data and auth — [Figma Make](https://www.figma.com/make); [Figma GA blog](https://www.figma.com/blog/figma-make-general-availability/)
- Publishing was in beta at GA and limited to full seats. A local-codebase mode (Beta) is "Coming soon" — [Figma GA blog](https://www.figma.com/blog/figma-make-general-availability/); [Figma Make](https://www.figma.com/make)
- Comments, version history, mobile comment responses — [Figma Make](https://www.figma.com/make)

**Open-source / local alternatives**
- Dyad: a local, open-source AI app builder (Mac/Windows). Works with your own API keys, local models (Ollama tag), or a ChatGPT subscription. Roughly 22.5k GitHub stars. Apache 2.0, except `src/pro`, which is under FSL 1.1 — [GitHub dyad-sh/dyad](https://github.com/dyad-sh/dyad); [Dyad blog (vendor)](https://www.dyad.sh/blog/free-lovable-alternative)
- bolt.diy: open-source, MIT-licensed version of Bolt with model choice per prompt across 19+ providers, including Ollama and LM Studio. Caveat: it relies on the WebContainer API, and commercial production use of that API needs a separate license — via search summaries of [rapidevelopers](https://www.rapidevelopers.com/blog/best-free-lovable-alternatives) and similar 2026 guides (not verified against the repo)
- Onlook: open-source (Apache 2.0) visual editor for Next.js + Tailwind. Runs locally or hosted. Toolbar edits Tailwind styles, supports direct manipulation, and has AI chat for generating and modifying components. Early-stage, with a production caution — [GitHub onlook-dev/onlook](https://github.com/onlook-dev/onlook); [It's FOSS](https://itsfoss.com/news/onlook/)
- Open Lovable and Open Design are mentioned as open-source alternatives, but I found no detail on them — [open-design.ai (marketing)](https://open-design.ai/fr/alternatives/lovable/)

**Pricing (official pages where available)**
- Bolt: Free $0 (1M tokens/month, 300K/day cap, hosting, unlimited databases, Bolt branding, up to 3 collaborators). Pro $25/month (10M+ tokens with rollover, custom domains, choice of database provider). Teams $30/member/month (design system, private NPM registry). Enterprise custom (SSO, audit logs) — [Bolt pricing](https://www.bolt.new/pricing)
- v0: Free. Premium $20/month (being sunset). Plus $30/user/month. Business $100/user/month. Enterprise. Billing is token-based against dollar credits — [v0 FAQ](https://v0.app/faq); [DEV comparison](https://dev.to/rupa_tiwari_dd308948d710f/lovable-vs-bolt-vs-v0-which-ai-app-builder-should-you-use-in-2026-15mp)
- Lovable: credit-based. Free gives 5 build credits/day (max 30/month) plus 20 Cloud credits/month. Pro and Business add monthly credits. Workspaces allow unlimited members who share credits. Dollar prices were not extractable from the page (commonly reported as ~$25/month Pro) — [Lovable pricing](https://lovable.dev/pricing); [DEV Lovable review](https://dev.to/jovan_chan_9500711396d4e6/lovable-review-2026-full-stack-react-apps-the-20-plan-and-why-credits-go-faster-than-you-think-2dcm)

### Inferences
- **Features our baseline lacks**, roughly by how many competitors have them:
  1. In-app chat panel with prompt-to-page or prompt-to-app (all)
  2. Select an element in the rendered preview, then prompt or directly edit it (Bolt, v0, Lovable, Figma Make, Onlook)
  3. Screenshot, Figma or URL import (v0, Bolt, Lovable via URL import, Figma Make)
  4. Design-system ingestion with enforcement (all four)
  5. Managed backend, auth and database (Bolt, Lovable, Figma Make via Supabase/Payload)
  6. Hosting, deploy and domains (all)
  7. Git branch/PR workflow (v0, Bolt, Lovable)
  8. Drafts or sandboxed branches with apply-on-accept (Lovable, v0 branch-per-chat)
  9. Real-time multiplayer and comment pins (Bolt, Lovable, Figma)
  10. Image editing and generation (Lovable)
  11. Agent memory, skills and AGENTS.md (Lovable)
  12. Scheduled automations (Lovable)
- **Where our baseline is ahead or differentiated:** fully local, no cloud, and any OpenAI-compatible local LLM. Of the commercial tools, v0 explicitly needs the internet, and I found no local-model support for Bolt or Lovable. The local niche is occupied by Dyad, bolt.diy and Onlook, all of which are code-first (React/Next) rather than a structured visual designer with semantic tools such as wire/simulate/check.
- MCP is now table stakes. Lovable exposes an MCP server, and Bolt and v0 consume MCP servers. Our 16-tool MCP is aligned with this trend. The gap is the in-app UX on top of it.

### Gaps
- Exact Lovable dollar prices and v0 per-plan credit amounts were not extractable from the official pages.
- I could not verify Bolt's screenshot-input support or the specific models it uses from the docs.
- The Lovable changelog was only read for Oct–Nov 2026. Earlier 2026 entries (e.g., the May 2026 "Design guidance") are unread.
- Figma Make 2026 pricing and credits were not found.

## Q2. Which AI interaction patterns are most effective (select-and-prompt, diff review, checkpoints)?

### Takeaway
The patterns that have converged across vendors are:
- **Select in preview, then prompt or edit directly**, often free of credits for direct edits.
- **Version history and rollback**, at the level of each edit batch.
- **Git branch per chat or draft, with PRs and no direct pushes to main.**
- **Drafts or sandboxes** that hold changes (even with their own database) until you accept them.
- **Guarded destructive operations**, such as refusing schema-breaking migrations by default.

### Cited Findings
- Bolt Select mode: hover to highlight, click to target an element, then prompt. Roll back a batch of edits via version history — [Bolt docs: Visual edits](https://support.bolt.new/building/visual-edits)
- Figma Make: click an element to "style it, swap it, or prompt a change" — [Figma Make](https://www.figma.com/make)
- v0 Design Mode: quick UI changes with no code editing and no credits spent — [Vercel community](https://community.vercel.com/t/introducing-design-mode-on-v0/13225)
- Lovable Visual Edits: instant edits without prompts, with a bi-directional link to source code — [Lovable blog](https://lovable.dev/blog/introducing-visual-edits)
- v0: a branch plus automatic commits per change, PR create/merge in-app, never pushes to main — [v0 FAQ](https://v0.app/faq)
- Lovable Drafts: an isolated backend with example data, applied to live on accept. Builds from MCP clients happen inside drafts — [Lovable changelog](https://docs.lovable.dev/changelog)
- Lovable: Drizzle migrations with breaking changes refused by default. Backup before a Git push overwrites work. Restore of deleted projects within 60 days — [Lovable changelog](https://docs.lovable.dev/changelog)
- Lovable: asks design questions before the first build, which replaced the earlier "design-direction previews". Keeps building while waiting for answers. Writes tests for rule changes — [Lovable changelog](https://docs.lovable.dev/changelog)
- Bolt design-system sync creates revisions, and a project can switch back to an earlier revision — [Bolt docs: Design system intro](https://support.bolt.new/building/design-system/introduction)

### Inferences
- For our designer, the highest-leverage pattern is select-and-prompt. We already have inspect/update/batch/undo tools, so a canvas selection could be passed as context to the local agent. Pairing it with a "draft/accept" changeset (our batch + undo) and a visible diff mirrors Lovable Drafts and v0 branches.
- Direct visual edits that cost no AI credits are positioned as the complement to AI edits. Our core visual editor already covers this. The gap is the AI side, not the manual side.

### Gaps
- I found no rigorous user-study evidence on which pattern is "most effective". The evidence is convergence across vendors, not measured outcomes.
- Diff-review UIs (per-change visual diffs) were not documented in detail for any vendor.

## Q3. How do they keep output consistent with a design system?

### Takeaway
Every vendor has moved from "prompt with a theme" to ingesting real component libraries. The design system becomes a versioned artifact (a project, skill or Storybook) attached to chats or projects, and generation reuses real components. Lovable additionally flags deviations such as raw colors and custom components.

### Cited Findings
- Bolt: builds the design system from your component library or design-system website. It generates UI from actual components rather than placeholders, browses them as a generated Storybook, references components by name, and syncs with revision history. Requires the Teams plan. Pre-loaded Chakra, MUI and shadcn are read-only — [Bolt docs: Design system intro](https://support.bolt.new/building/design-system/introduction). Can be attached after project start, which was previously new-project-only — [Bolt release notes](https://support.bolt.new/release-notes); per-package prompts per [Bolt pricing](https://www.bolt.new/pricing)
- v0: Design Systems 2.0 saves an imported system as a skill in the team or personal scope, attachable from the prompt bar. The legacy approach used a shadcn registry, and the docs warned that customizing base shadcn components can produce "unexpected v0 generations" because v0 is trained on the defaults — [v0 DS 2.0](https://v0.app/docs/design-systems-2); [v0 legacy](https://v0.app/docs/design-systems-legacy). A Mar-2026 community thread reports v0 auto-selects the design system from project context and was having Design Mode issues — [Vercel community](https://community.vercel.com/t/design-mode-changes-where-do-i-select-the-design-system/36398.md)
- Lovable: a design system is its own project (components, styling guidelines, install instructions), reused across the workspace. Connected projects get copies of the components and knowledge files and track the attached version, with updates accepted via chat. Deviations such as raw colors and custom components are flagged. React only. Available on all paid plans — [Lovable docs: Design systems](https://docs.lovable.dev/features/design-systems); [createwith](https://www.createwith.com/tool/lovable/updates/lovable-design-systems-bring-brand-consistency-to-every-paid-plan)
- Figma Make: Make kits sync npm packages, library styles and guidelines — [Figma Make](https://www.figma.com/make). A Sept-2025 forum user reported that Make still hallucinated despite design-system input — [Figma forum](https://forum.figma.com/share-your-feedback-26/config-2025-figma-make-is-here-let-s-hear-what-you-think-40302)
- Vercel hosted a community session titled "Why Design Systems are at odds with LLMs", which shows the problem is recognized — [Vercel community](https://community.vercel.com/t/community-session-why-design-systems-are-at-odds-with-llms/11919/2)

### Inferences
- Our designer has a structured component catalog and variables (`catalog`, `variable` tools). That is arguably a stronger basis for consistency than code-generation tools, because a model can only place catalog components and bind tokens. A `check` rule that flags raw colors and off-token values, like Lovable's deviation flagging, would be a cheap win.

### Gaps
- No quantitative data on how well design-system adherence works in practice for any vendor.

## Q4. What do users praise/criticize (quality, lock-in, cost)?

### Takeaway
Users praise speed to a working full-stack prototype and v0's UI quality. The main criticisms are unpredictable credit and token burn, usage-billed hosting on top of build credits, backend lock-in (especially Lovable Cloud), and poor support at Bolt. Complaints about code quality are secondary.

### Cited Findings
- Bolt bills tokens that grow with project size, so costs spike late in a build. Lovable credits vary per action, roughly 0.5 for styling and 1–3 for a database-backed feature — [DEV comparison](https://dev.to/devtoolpicks/lovable-vs-bolt-vs-replit-vs-v0-in-2026-best-vibe-coding-tool-for-solo-developers-d88); [DEV Lovable review](https://dev.to/jovan_chan_9500711396d4e6/lovable-review-2026-full-stack-react-apps-the-20-plan-and-why-credits-go-faster-than-you-think-2dcm)
- An app with auth, payments and realtime features can burn a month of Lovable Pro credits in a few days — [DEV comparisons (search summary)](https://dev.to/rupa_tiwari_dd308948d710f/lovable-vs-bolt-vs-v0-which-ai-app-builder-should-you-use-in-2026-15mp)
- Lovable Cloud hosting, database and in-app AI calls are billed on usage on top of build credits, with no public per-unit rate card — [Lovable review](https://baeseokjae.github.io/posts/lovable-review-2026/) (third-party)
- Reasons people leave Lovable: variable credit costs, a small free plan, and the effort of exiting Lovable Cloud — [hackceleration](https://www.hackceleration.com/labs/alternatives/lovable-alternatives) (third-party)
- Bolt's Trustpilot score was reportedly 1.4/5 across 150+ reviews in June 2026 — via search summary of [2026 comparisons](https://tech-insider.org/au/lovable-vs-bolt-new-vs-v0-2026/) (unverified)
- v0 is called the "clear winner for UI-only work" and its output is described as production-grade React. Additional v0 credits expire after one year — [NXCode comparison](https://nxcode.io/resources/news/v0-vs-bolt-vs-lovable-ai-app-builder-comparison-2025)
- Team pricing: Lovable lets unlimited members share one workspace's credits, while Bolt charges $30 per member — [Lovable pricing](https://lovable.dev/pricing); [Bolt pricing](https://www.bolt.new/pricing)
- Lock-in for v0: deploy and env-var flows assume Vercel — [DEV v0 review](https://dev.to/jovan_chan_9500711396d4e6/v0-by-vercel-review-2026-ui-generation-the-credit-math-and-who-should-actually-pay-20month-31ig)
- Figma Make: users reported publishing outdated code and hallucinations despite design-system input (Sept 2025) — [Figma forum](https://forum.figma.com/share-your-feedback-26/config-2025-figma-make-is-here-let-s-hear-what-you-think-40302)
- Local tools are pitched on cost: Dyad says you "pay your AI provider, or nothing with local models" (vendor claim) — [Dyad blog](https://www.dyad.sh/blog/free-ai-app-builders-compared)

### Inferences
- Unpredictable cost and cloud lock-in are the most consistent complaints. A fully local, no-cloud designer with predictable (zero) inference cost addresses both directly, provided local-model output quality is good enough. Structured tools such as catalog-constrained add/update reduce the demand on small models compared with free-form code generation.

### Gaps
- Most review sources are blogs, some affiliate-linked. Free-tier figures conflict across sources (e.g., Lovable's "5 messages/day" vs "30 credits/month").
- I found no primary Reddit/HN threads in this pass, so user sentiment comes from secondary summaries.
- The Trustpilot figure was not verified directly.
