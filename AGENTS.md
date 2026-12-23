# Agent / AI context — lelelemonade.github.io

Concise orientation for coding assistants working in this repository.

## What this is

Personal site for **Zhongli** ([zhongli.dev](https://zhongli.dev)), deployed as a **static** GitHub Pages site via GitHub Actions. Human-oriented overview lives in [README.md](./README.md).

## Stack

| Area | Choice |
|------|--------|
| UI | React 19, TypeScript |
| Build | Vite 6 (`@vitejs/plugin-react`) |
| Styling / components | MUI v7 (`@mui/material`, Emotion) + Tailwind CSS v4 (`@tailwindcss/vite`) |
| Routing | `react-router-dom` v7 |
| Animations | Framer Motion |
| Markdown | `react-markdown`, `remark-gfm`, `rehype-raw` |
| Stickers / uploads | `@aws-sdk/client-s3` (+ presigner) against **Cloudflare R2** — see below |

## Commands

- **Dev:** `pnpm dev` (Vite default, typically `http://localhost:5173`)
- **Production build:** `pnpm build` → output in `dist/`
- **Preview build:** `pnpm preview`
- **Lint:** `pnpm lint`

CI uses **Node 26.15.1** and `pnpm install --frozen-lockfile` (see `.github/workflows/deploy.yml`).

## Routing and hosting

- The app uses **`HashRouter`**, not `BrowserRouter` (`src/main.tsx`). URLs look like `/#/blog`, `/#/news`, etc. This avoids GitHub Pages path issues on user/organization sites.
- Vite **`base` is `'./'`** (`vite.config.ts`) so asset URLs work when the site is served from a subpath or relative hosting.

## Entry points and layouts

Vite is configured with **three HTML entry points** (`vite.config.ts` → `rollupOptions.input`):

1. **`index.html`** → `src/main.tsx`, root `#root`. Full site; **service workers are unregistered** on load (see `main.tsx`).
2. **`stickers.html`** → `src/stickers-main.tsx`, root `#stickers-root`. On load, empty hash is forced to `#/stickers`. **Registers** `stickers-sw.js` (network-first HTML) via `initAppUpdates`.
3. **`languages.html`** → `src/languages-main.tsx`, root `#languages-root`. On load, empty hash is forced to `#/languages`. **Registers** `languages-sw.js` the same way.

Deploy freshness (iOS Home Screen): build emits `version.json` + bakes `__APP_VERSION__` (`scripts/versionPlugin.ts`). `src/utils/appUpdate.ts` polls that marker on focus/visibility and hard-reloads when a newer deploy is out. Sticky cache-first SW shells were the usual reason refresh looked broken.

All mount the same **`App`** and router tree; only bootstrap and SW behavior differ.

## Source map (where to edit)

| Path | Role |
|------|------|
| `src/App.tsx` | Route table: `/`, `blog`, `blog/:id`, `news`, `news/:id`, `stickers`, `languages`, `languages/:id`, `gallery`, catch-all |
| `src/utils/languagesApi.ts` | Languages D1 API client (`api.zhongli.dev/languages/*`) |
| `src/content/languages/` | Static “how I learn” method markdown |
| `src/layouts/MainLayout.tsx` | Shared chrome around pages |
| `src/pages/*.tsx` | Page components |
| `src/components/*.tsx` | Reusable UI (e.g. `MarkdownRenderer`, `StickerCard`, `UploadDialog`) |
| `src/hooks/useTheme.ts` | Theme / light–dark behavior |
| `src/context/AnalyticsContext.tsx` | Analytics wiring |
| `src/index.css` | Global styles + Tailwind v4 theme tokens |
| `src/utils/markdownLoader.ts` | Blog/news: `import.meta.glob` over markdown, YAML frontmatter |
| `src/utils/s3Service.ts` | R2 list/upload for stickers (temporary creds from Cloudflare Worker) |
| `src/utils/stickerLoader.ts` | Sticker loading helpers |
| `src/utils/galleryLoader.ts` | Gallery: resolves the static software catalog + bundled logo URLs |
| `src/content/gallery/` | Recommended-software catalog (`index.ts`), vocabularies (`types.ts`), `logos/` — see its `README.md` |
| `src/content/blogs/*.md` | Blog posts (filename = post `id` in routes) |
| `src/content/news/*.md` | News posts (same idea) |
| `public/` | Static assets served as-is |

## Content (blog / news)

- Markdown files under `src/content/blogs/` and `src/content/news/`.
- **Frontmatter** at the top (`---` … `---`) is parsed in `markdownLoader.ts`; fields like `title`, `date`, `excerpt` are expected.
- Post **slug** in the URL is the **file name without `.md`**.

## Stickers and Cloudflare R2

- Storage is **Cloudflare R2** (`storage-zhongli`), not Amazon S3. The browser still uses `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` because R2 speaks the S3 API; there is no Amazon AWS backend for stickers.
- Creds API is the Cloudflare Worker in `api-zhongli` (`https://api.zhongli.dev`). No Lambda / STS.
- `src/utils/s3Service.ts` fetches **read-only** temp credentials from `POST https://api.zhongli.dev/api-zhongli` for list/view, and **write** credentials from `POST https://api.zhongli.dev/write` only when an admin session exists.
- `src/utils/authService.ts` silently probes for a local platform passkey on Stickers (`mediation: 'silent'`, `transports: ['internal']` only — never hybrid QR for visitors). Upload FAB shows only after success; session in `localStorage` (`zhongli_admin_session_v1`). Owner unlock without a session: **Shift+click** the Stickers heading (interactive, still no hybrid).
- Passkey **public** verifier + session HMAC live as Worker/GitHub secrets in `api-zhongli` — never commit private keys or `SESSION_SECRET`.
- When changing R2 or API behavior, keep error handling and caching behavior in `s3Service.ts` consistent with existing patterns.

## Deployment

- Push to **`main`** triggers GitHub Actions: build, upload `dist/` with `actions/upload-pages-artifact@v5`, deploy with `actions/deploy-pages@v5` (Pages source: **GitHub Actions**, not the `gh-pages` branch).

## Agent skills (required)

Managed by [`npx skills`](https://skills.sh) — see `skills-lock.json`. Canonical installs live under `.agents/skills/`; Claude/Cursor dirs symlink there.

| Skill | Source | When |
|-------|--------|------|
| **Apple Design** | `emilkowalski/skills` → [`.agents/skills/apple-design/SKILL.md`](./.agents/skills/apple-design/SKILL.md) | **Always** for UI, motion, layout, gallery, and interaction work. Cursor rule [`.cursor/rules/apple-design.mdc`](./.cursor/rules/apple-design.mdc) sets `alwaysApply: true`. This install carries a small **project-constraint overlay** (skip the empty greeting when loaded as an always-on rule); re-apply that section after `npx skills update apple-design`. |
| **Web Animation Design** | `vercel-labs/open-agents` → [`.agents/skills/web-animation-design/SKILL.md`](./.agents/skills/web-animation-design/SKILL.md) | **Always** for easing, timing, CSS transitions, and animation performance. Cursor rule [`.cursor/rules/web-animation-design.mdc`](./.cursor/rules/web-animation-design.mdc) sets `alwaysApply: true`. Use alongside Apple Design: springs for interactive motion, this skill’s easing/duration blueprint for fixed-timing CSS. Re-apply the project-constraint overlay after `npx skills update web-animation-design`. |
| Frontend design | `anthropics/skills` → [`.agents/skills/frontend-design/SKILL.md`](./.agents/skills/frontend-design/SKILL.md) | Distinctive visual design for new or reshaped UI (typography, palette, anti-template direction). |
| Apple Web App | `joe-bell/skills` → [`.agents/skills/apple-web-app/SKILL.md`](./.agents/skills/apple-web-app/SKILL.md) | iPhone/iPad Home Screen + Safari (and Mac Dock) web-app UX: safe areas, theme color, icons/splash, scroll roots, installed navigation. |
| Gallery add | local `./skills/gallery-add` → [`.agents/skills/gallery-add/SKILL.md`](./.agents/skills/gallery-add/SKILL.md) | Adding or refreshing recommended software. Edit the source under `skills/gallery-add/`, then `npx skills add ./skills --skill gallery-add -a '*' -y --no-gitignore`. |
| React performance | `vercel-labs/agent-skills` → [`.agents/skills/vercel-react-best-practices/`](./.agents/skills/vercel-react-best-practices/) | Writing/reviewing React performance-sensitive code |

```bash
npx skills list
npx skills update            # refresh lock-tracked skills
npx skills install           # restore from skills-lock.json
```

Use `src/utils/motion.ts` (`appleSpring`, `pressScale`) instead of inventing new transition constants.

## Feature workflow (required)

For features/fixes that change the repo, follow the gated flow in [`.cursor/rules/feature-workflow.mdc`](./.cursor/rules/feature-workflow.mdc) (`alwaysApply: true`):

1. **Clarify** unclear scope before any edits (prefer `AskQuestion`; else lettered options in chat).
2. Work in a **separate git worktree** + branch; commit there.
3. When finished, offer a **Create PR** confirmation and wait — only then push/`gh pr create`.
4. After related PRs are merged, offer a **remove worktrees** confirmation; on yes, remove those worktrees/branches and return to the main checkout.

## Conventions for changes

- Match existing **MUI + Framer** patterns and component structure in nearby files.
- Follow the **Apple Design** + **Web Animation Design** skills: springs for interactive motion, ease-out/ease for fixed CSS timing, pointer-down feedback, reduced-motion, transform/opacity-only when practical, typography tracking by size, restraint.
- Gallery suites nest sub-apps under `apps` in `src/content/gallery/index.ts` — prefer that over flattening sibling cards for a product family.
- Prefer **focused diffs**; avoid unrelated refactors or new docs unless requested.
- After substantive UI or route changes, run **`pnpm build`** locally to catch TypeScript/Vite errors.
