# Code-connected visual builders: Plasmic, Builder.io (Visual Copilot / Fusion), Onlook, Subframe (state as of late 2026)

Research date: 2026-11-30. About 18 tool calls. Primary sources are official docs, pricing pages, READMEs and forum posts. Independent reviews are thin and mostly anecdotal. The main shift in 2025–2026: Onlook and Subframe have both become **local desktop apps that drive the user's own coding agent (Claude Code / Codex)** against a real repo and dev server. Builder.io's Fusion has become a **cloud AI agent that edits connected Git repos and opens PRs**. Plasmic is still a hosted Studio plus headless CMS, with code components registered through an "app host".

## What standout features does each tool offer in 2026 that our baseline lacks?

### Takeaway
The features competitors have that we lack fall into six groups:
- live rendering of the user's own registered React components inside the editor (Plasmic, Builder)
- PR creation, plus bots that apply reviewer comments (Builder Fusion, Onlook)
- multi-user collaboration: comments, roles, multiplayer, branching (Plasmic, Builder, Subframe)
- a hosted CMS with marketer features: scheduling, A/B tests, targeting (Plasmic, Builder)
- cloud or bring-your-own-subscription AI agents, with Figma/image-to-UI (all four)
- infinite-canvas "live app" editing that works with any framework through the dev server (Onlook, Subframe Browser)

### Cited Findings

**Plasmic**
- Code components are custom React components from your codebase, used in Plasmic Studio like built-in ones. You set up an "app host" page in your app (e.g. `/plasmic-host`) that runs Studio inside your React app, so Studio can render your components. — [Plasmic docs: code components](https://docs.plasmic.app/learn/code-components/)
- Supporting features include custom prop controls, global contexts, `registerToken` (registering code tokens), and data features. — [Plasmic docs](https://docs.plasmic.app/learn/code-components/)
- `registerComponent` takes a component plus metadata. Codegen-only fields include `importPath`, which is used in the generated code's imports. — [Code components API ref](https://docs.plasmic.app/learn/code-components-ref/)
- Plasmic also ships a built-in component store (data integrations, effects, widgets) that needs no registration. — [Plasmic docs](https://docs.plasmic.app/learn/code-components/)
- Pricing (yearly billing):
  - Free: $0, 3 collaborators, unlimited projects and headless CMS, Plasmic hosting with custom domains, deploy to third-party servers
  - Starter: $39/mo
  - Pro: $103/mo, 4–10 collaborators, unlimited Plasmic AI (Beta)
  - Scale: $399/mo, 8–30 collaborators, **content creator mode, A/B testing, scheduled content, custom targeting**
  - Enterprise: custom roles, SSO, **white-labeling and embedding**
  - The feature list also includes multiplayer, comments, branching, code generation, localization, RBAC, and version history (14–180 days by tier).
  - — [Plasmic pricing](https://www.plasmic.app/pricing)
- Jan 20, 2026 release: keyframe animations with presets; auto-saved versions (latest 50, restorable); copy/paste styles; `calc()` in style values; aspect-ratio lock; "replace all links to a page"; `plasmic status` CLI command (sync status and package updates); a cookie-banner component. — [Plasmic newsletter, Jan 20 2026](https://plasmic.substack.com/p/animations-auto-saved-versions-new)
- Earlier product updates covered CMS enumeration fields, a text editor, and GraphQL improvements. — [Plasmic forum](https://forum.plasmic.app/t/product-updates-cms-enumeration-field-text-editor-graphql-improvements-and-more/9549)

**Builder.io**
- Classic headless CMS and visual editor:
  - `Builder.registerComponent(component, options)` (Gen 2 SDK: pass a `customComponents` array to `<Content>`). Options include `inputs`, which define the editable props; only props listed there are editable.
  - `models` scopes a component to specific content models. A "components-only mode" restricts editors to custom components. `hideFromInsertMenu` handles deprecation.
  - Builder Devtools can register components "with the flip of a switch".
  - Frameworks: React, Next.js, Remix, Svelte, Vue, Qwik, React Native, Angular, Swift. React Server Components can't be registered.
  - Components stay in your codebase.
  - — [Builder docs: custom components](https://www.builder.io/c/docs/custom-components-intro)
- Fusion / Builder Code Projects:
  - Connects GitHub, GitLab, Bitbucket, and Azure DevOps; each repo becomes a Project.
  - A design-system repo can be added as a second repo. Enterprise adds `builder index-repo` to auto-index components ("design system intelligence").
  - The AI takes Figma designs, screenshots, PDFs, and MCP servers as context. An "Attempt to Fix" button debugs errors.
  - Direct visual edits via the Insert and Layers tabs are implemented in code by the AI.
  - Rules live in `.builder/rules/*.mdc` and `AGENTS.md`.
  - Commit Mode "Pull Requests" plus **Send PR**. Teammates comment in the PR and mention @builder-bot to request changes.
  - — [Builder docs: get started Fusion](https://www.builder.io/c/docs/get-started-fusion); [Fusion projects overview](https://www.builder.io/c/docs/fusion-projects-overview)
- Fusion 1.0 was announced Nov 6, 2025 as an AI agent connecting product, design, and code. It supports React, Next.js, Svelte, Vue, and Angular. Reviewers tag @builderio-bot in the PR and the bot applies the changes. — [Builder blog: introducing Fusion](https://builder.io/blog/introducing-fusion); [Fusion toolbar docs](https://www.builder.io/c/docs/fusion-toolbar)
- Pricing:
  - Free: $0, 60 agent credits/mo (max 15/day), 1 design system
  - Pro: $24/user/mo, 500 credits with rollover, up to 3 design systems, on-demand $25 per 500 credits, built-in MCP servers, custom domains
  - Team: $40/user/mo, roles Admin/Developer/Designer/Editor, **Builder Agent in Slack and JIRA**, custom MCP servers, commenting, peer reviews, password-protected previews
  - Enterprise: unlimited design systems plus design system intelligence, Azure DevOps/GitLab Enterprise, privacy mode, SSO, "faster development environments"
  - — [Builder pricing](https://www.builder.io/pricing)

**Onlook**
- Now an Electron desktop app (React 19, React Flow, Zustand, CodeMirror). It runs the user's dev server and shells locally (node-pty) and shows the live app on an infinite canvas with mobile, tablet, and desktop frames side by side.
- Other features:
  - inline chat on double-clicked elements
  - the agent arranges variations, states, and flows on the canvas
  - reference images
  - parallel projects as tabs
  - "Artifacts" (HTML sketches kept outside the repo)
  - export to HTML/PNG/JPEG/PDF
  - MCP connectors
  - safe worktree copies (the original folder is untouched)
  - Git tracking of every change
  - **one-press pull requests "checks through merge"**
- Onlook ships no model of its own: it uses the user's Claude Code or ChatGPT/Codex account. Code is Apache 2.0. No Linux build yet.
- — [Onlook README](https://raw.githubusercontent.com/onlook-dev/onlook/HEAD/README.md)
- Launch HN (YC W25) dated Nov 19, 2026: "works with any framework the dev server supports". — [HN summary via zeli.app](https://zeli.app/story/50562320)
- Earlier (2024–25) Onlook was positioned as a visual editor for Next.js + Tailwind that maps DOM edits to code and reads `tailwind.config` and CSS variables. — [onlook.com/for/nextjs](https://onlook.com/for/nextjs); [YC company page](https://www.ycombinator.com/companies/onlook)

**Subframe**
- Now organized as Canvas + Browser + Agent + Desktop app (macOS/Windows).
- **Browser:** preview the local app or any website, "Inspect" to edit or comment on the running app and send changes to the agent, and **capture a page or element as an editable design**.
- **Agent:** uses Subframe AI credits or a Claude Code/Codex subscription. It can read, edit, and run a connected local codebase. An MCP server lets Claude Code, Cursor, and Codex connect.
- **Design system:**
  - components with subcomponents, props and slots, variants, and hover/active/focus states
  - "Import existing design system" (theme, components, and icons from code)
  - token import from Tailwind config, CSS, or JSON
  - theme export to Tailwind config
  - dark mode and accessibility
- **Develop:** a CLI syncs components into code (now as directories), runs non-interactively in CI and agents, and can **publish components to NPM**. Framework guides cover Next.js, Vite, **Astro**, monorepos, and manual install.
- **Other:** prototypes with annotations and interactions; "Image to design" (screenshots, Figma exports, web pages); design docs as agent context; comments, sharing, version history; team roles; Okta SSO.
- — [Subframe docs index (llms.txt)](https://docs.subframe.com/llms.txt); [Subframe docs intro](https://docs.subframe.com)
- Subframe says the code is generated programmatically, not by AI. Pricing per its own comparison: Free (1 project per a third-party listing), Pro $29/mo per editor with "unlimited AI". An older page lists Enterprise at $75/full seat/mo or $35 for Dev Mode only. — [Subframe: best React UI builders](https://www.subframe.com/tips/best-react-ui-builders); [postmake listing](https://postmake.io/tools/subframe)

### Inferences
- Gaps compared with our baseline:
  - live rendering of arbitrary registered code components (Plasmic, Builder)
  - PR creation plus bot-driven PR iteration (Builder, Onlook)
  - multi-user features: comments, roles, multiplayer, branching (Plasmic, Builder, Subframe)
  - a hosted marketer CMS with scheduling, A/B tests, and targeting (Plasmic Scale; Builder classic)
  - Slack/JIRA agent entry points (Builder Team)
  - publishing a design system as an NPM package (Subframe)
  - capturing any live website or page as an editable design (Subframe Browser)
  - an infinite canvas of multiple device frames and AI-generated variations (Onlook)
  - "design system intelligence" repo indexing (Builder Enterprise)
- The "bring your own Claude Code/Codex subscription" pattern (Onlook, Subframe) is close to our local MCP plus agent runner. Our difference is local LLMs only. Supporting cloud coding-agent CLIs as optional runners would match them.
- Subframe's Astro install guide makes it the most direct overlap with our Astro focus. Its sync is design→code only, with generated components.

### Gaps
- Builder.io's marketer features (A/B testing, targeting, scheduling, publish workflow) were not confirmed from a 2026 page. They are known from older material but uncited here.
- Whether Builder Fusion runs in cloud containers or locally (e.g. a CLI launch) was not confirmed.
- Current Subframe pricing could not be verified on subframe.com/pricing, so the figures come from vendor comparison pages and third parties.

## How do they register/render real code components, sync with repos, and create PRs?

### Takeaway
There are two models:
- **Registration with a runtime host** (Plasmic app host; Builder `registerComponent`/`customComponents`). Your compiled components render live in the editor, and you expose props through declared inputs.
- **Running your real dev server** (Onlook, Subframe Browser, Builder Fusion). The editor shows the actual app, and an AI agent writes the source edits. Git branches and PRs are the hand-off.

Subframe also has a third model: one-way design→code sync of generated components via CLI.

### Cited Findings
- Plasmic: registration calls must run before `<PlasmicHost/>` loads in Studio and wherever `<PlasmicComponent/>` renders. After deploying the host changes, you reload the project in Studio. — [Plasmic: registering code components](https://docs.plasmic.app/learn/registering-code-components)
- Plasmic offers two integration modes: the loader (runtime fetch) and codegen (`plasmic sync` generates components into the repo; the Jan 2026 release added `plasmic status`). — [Codegen guide](https://docs.plasmic.app/learn/codegen-components/); [Jan 2026 newsletter](https://plasmic.substack.com/p/animations-auto-saved-versions-new)
- Plasmic community complaints:
  - Registration is painful or tedious. — [forum: improving registration](https://forum.plasmic.app/t/improving-component-registration-process/4563); [forum: making registration easier](https://forum.plasmic.app/t/making-code-component-registration-easier/328)
  - Components disappeared after a rename and sync. — [forum report](https://forum.plasmic.app/t/plasmic-support-report-code-components-not-appearing-after-renaming/11250)
  - Users asked whether components can be synced back into the original codebase. — [forum](https://forum.plasmic.app/t/can-you-sync-code-components-back-into-the-original-codebase/1289)
- Builder: only props declared in `inputs` are editable. The registering file must be imported where `Content` renders. — [Builder custom components](https://www.builder.io/c/docs/custom-components-intro)
- Builder Fusion: repos are connected through the Git provider. Visual and AI edits become code, delivered through "Send PR" with PR descriptions. A bot applies reviewer instructions. — [Builder get-started Fusion](https://www.builder.io/c/docs/get-started-fusion); [Fusion projects overview](https://www.builder.io/c/docs/fusion-projects-overview)
- Builder claims Visual Copilot reuses existing code components when they're available. An independent reviewer confirmed it reused an existing button but found setup and component mapping time-consuming. — [Mobile App Daily review](https://mobileappdaily.com/product-review/builder-io)
- An older Product Hunt comment said visual editing worked only on pages created in Builder (possibly outdated). — [Product Hunt Fusion](https://www.producthunt.com/p/builder-io/fusion-362)
- Onlook: the agent edits the real files in a worktree copy, Git tracks changes, and PRs are opened in one press. The README does not describe how canvas elements map to source. — [Onlook README](https://raw.githubusercontent.com/onlook-dev/onlook/HEAD/README.md)
- Onlook's Claude Code workflow page describes a `/onlook` command to open UI on the canvas, while listing "Onlook MCP for Claude Code" as coming soon. Cursor and Codex integrations are marked "coming soon". — [Onlook workflow: Claude Code](https://www.onlook.com/workflows/claude-code); [Onlook workflows](https://onlook.com/workflows)
- Subframe: the CLI syncs design-system components into code (as directories) and can run in CI or agents. "Import existing design system" brings theme, components, and icons from code. "Making live edits" in the Browser sends changes to the agent, which implements them in the codebase. — [Subframe llms.txt](https://docs.subframe.com/llms.txt)

### Inferences
- Our data-ui-id source mapping with deterministic round-trip is more precise than the agent-mediated approach (Onlook, Subframe Browser, Fusion visual edits). Their advantage is broad framework coverage "for free" via the dev server, plus PR hand-off.
- A Plasmic-style "app host" route (our canvas loads the user's Vite dev server and registers component metadata/props) is the established pattern for "live code components". Its known pain point is registration boilerplate, which Builder Devtools' auto-registration tries to remove.

### Gaps
- Subframe's exact sync mechanics (whether code edits ever flow back, and override conventions) could not be fetched: the docs page returned 404.
- No source confirms whether Builder Devtools auto-registration is still offered in 2026.

## What AI capabilities do they have and how are they integrated?

### Takeaway
All four now center on AI agents:
- Builder sells its own credit-metered agent, with Figma, screenshots, and MCP as context, plus Slack/JIRA entry points.
- Onlook relies entirely on the user's Claude Code or Codex.
- Subframe offers either its own credits or Claude Code/Codex, plus an MCP server.
- Plasmic has an in-Studio "Plasmic AI" generator (beta).

### Cited Findings
- Plasmic AI (beta, paid plans): generates sections, full pages, and tokens from text or image prompts. It imports tokens from images, JSON, or CSV, and uses existing tokens by default. The announcement post is dated Aug 20, 2025, though a forum listing showed Jan 19, 2026 (date conflict). — [Plasmic forum: Plasmic AI beta](https://forum.plasmic.app/t/beta-plasmic-ai-is-now-available-for-paid-plans/10915)
- A 2026 Product Hunt reviewer claimed Plasmic lacks built-in AI, which contradicts the above. — [Product Hunt review](https://www.producthunt.com/@ritvikdubey27/reviews)
- Builder Fusion:
  - The agent takes prompts plus Figma, screenshots, PDFs, and MCP context; "Attempt to Fix" debugs errors; rule files steer it.
  - Credits: 60/mo free, 500/mo on Pro and Team, $25 per extra 500.
  - — [Builder get-started Fusion](https://www.builder.io/c/docs/get-started-fusion); [Builder pricing](https://www.builder.io/pricing)
- Onlook: "We don't ship our own model." It uses the user's Claude Code or Codex. The agent can ask clarifying questions and generate variations on the canvas. — [Onlook README](https://raw.githubusercontent.com/onlook-dev/onlook/HEAD/README.md); [HN summary](https://zeli.app/story/50562320)
- Subframe:
  - Agent chat generates designs and updates pages, components, and the theme; supports quick edits, image-to-design, and @-context.
  - Prototypes use AI-generated code.
  - It connects to Claude Code or Codex or uses Subframe credits, and exposes an MCP server.
  - — [Subframe llms.txt](https://docs.subframe.com/llms.txt)

### Inferences
- None of these runs local or offline LLMs as a first-class option. Our local-LLM agent runner is a differentiator for privacy and offline use. However, the market default is now "use your Claude Code/Codex subscription", so supporting those CLIs as runners is a likely expectation.

### Gaps
- No quantitative quality benchmarks of AI output for any of the four tools were found.

## What do users praise/criticize?

### Takeaway
Praise:
- editing real code and existing sites visually (Onlook)
- clean code output and reuse of existing components (Builder)
- generous unlimited-CMS and free tiers (Plasmic)

Criticism:
- registration boilerplate and sync bugs (Plasmic)
- setup effort, hallucinations, support, and a 2.5 Trustpilot score (Builder)
- account/onboarding friction and "why not just use the coding agent" skepticism (Onlook)
- React+Tailwind lock-in and canvas performance on large projects (Subframe)

### Cited Findings
- Onlook HN: praised as "a real-time figma" for wrapping and editing an existing site. Criticized because an account was required and sign-up failed on macOS ("Can't verify the user is human"), because AI designs look alike, and with the question of why a design tool is needed beyond Codex or a coding agent. — [HN summary via zeli.app](https://zeli.app/story/50562320)
- Builder: Visual Copilot praised for clean code; setup and component mapping called time-consuming. — [Mobile App Daily](https://mobileappdaily.com/product-review/builder-io)
- Builder: Product Hunt reviewers cite hallucinations, the need for prompt skill, and onboarding and support issues. — [Product Hunt reviews](https://www.producthunt.com/products/builder-io/reviews)
- Builder: Trustpilot score 2.5/5. — [Trustpilot](https://nl.trustpilot.com/review/builder.io)
- Builder: G2 notes a learning curve. — [G2](https://www.g2.com/products/builder-io/reviews)
- Plasmic: registration is "painful", and components went missing after a rename. — [forum](https://forum.plasmic.app/t/improving-component-registration-process/4563); [forum](https://forum.plasmic.app/t/plasmic-support-report-code-components-not-appearing-after-renaming/11250)
- Subframe: feels limited outside React + Tailwind; canvas performance degrades on large projects. — [UXMagic review (competitor-authored)](https://uxmagic.ai/blog/subframe-review); [G2 Subframe](https://www.g2.com/products/subframe/reviews)

### Inferences
- Users repeatedly ask "why not just use the agent". This suggests that precise, deterministic visual editing, which is our round-trip model, plus review and rollback is the value that differentiates a builder from a plain coding agent.

### Gaps
- Few independent, dated 2026 reviews exist. The Subframe critique comes from a competitor (UXMagic). No HN discussion of Fusion or Subframe from 2026 was found.
