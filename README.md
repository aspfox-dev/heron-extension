# Heron

A Chrome extension that gives GitHub a cross-repository PR review dashboard — plus diff preview hover cards, an issue-to-task copy button, and review comment templates.

GitHub's native interface has no single place to see all the PRs waiting for your review across multiple repositories. Heron fixes that.

## Features

- **Review dashboard** — see every PR awaiting your review, grouped by repository, with author, age, labels, and comment count
- **Diff preview hover cards** — hover a "Files changed" link on any PR page to see a compact file-list summary without leaving the page
- **Copy as task** — one click to copy an issue as a Markdown / Notion / Linear task card to your clipboard
- **Review comment templates** — _(Phase 2)_ reusable comment snippets triggered by file patterns

## Tech stack

| Layer | Tooling |
|---|---|
| Extension platform | Manifest V3 |
| Language | TypeScript (strict) |
| Build | Vite + CRXJS |
| UI (popup / options) | React 18 + Tailwind CSS |
| UI (content scripts) | Vanilla DOM — no framework |
| Tests | Vitest |
| Lint / format | ESLint + Prettier |

## Development setup

### Prerequisites

- Node.js ≥ 20
- A GitHub OAuth App (see below)

### Install

```bash
npm install
```

### Configure the GitHub OAuth App

1. Go to [github.com/settings/developers](https://github.com/settings/developers) → **OAuth Apps** → **New OAuth App**
2. Fill in any name and homepage URL. Leave **Authorization callback URL** blank (device flow doesn't use it).
3. Copy the **Client ID** and paste it into `src/shared/constants.ts`:

```typescript
export const GITHUB_CLIENT_ID = 'your_client_id_here';
```

The extension uses GitHub's [device authorization flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#device-flow) — there is no client secret and no redirect URI required.

### Run in dev mode (with hot reload)

```bash
npm run dev
```

Load the extension:

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** → select the `dist/` folder

### Build for production

```bash
npm run build
```

### Run tests

```bash
npm test
```

### Generate real icons

The build uses placeholder solid-colour PNGs. To replace them with the real SVG-derived icons:

```bash
npm install --save-dev sharp
node scripts/generate-icons.mjs
```

## Project structure

```
src/
├── background/      Service worker — alarms, message routing, OAuth device flow
├── content/         Content scripts — SPA nav detection, dashboard, hover cards, issue actions
├── popup/           React popup — sign-in flow, review list
├── options/         React options page
├── api/             GitHub REST client with typed responses and caching
├── storage/         Typed chrome.storage wrapper
├── license/         LemonSqueezy license stub (Phase 2)
└── shared/          Constants, message types, utilities
```

## Security notes

- The GitHub token is stored in `chrome.storage.local` (encrypted by the OS keychain on Chrome). It is never sent to any server other than `api.github.com`.
- The extension requests only `repo` and `read:user` scopes — the minimum needed to read PRs and verify identity.
- Host permissions are scoped to `github.com` and `api.github.com` only.
- There is no `client_secret`. Device flow is designed for public clients.

## License

MIT
