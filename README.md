# Code Mirror — Self-Hosted Monaco Editor + Cloudflare Pages GitHub Proxy

Browse **all** your GitHub repositories (public & private) in a fast, VS Code-style Monaco Editor hosted on your own Cloudflare Pages domain — with **zero direct browser requests to `github.com` or external CDNs**.

- **Zero noticeable cold start**: Powered by Cloudflare Pages Functions (V8 Isolates, ~0–5 ms startup).
- **Multi-Repo & Branch Switcher**: Press `Ctrl+K` to jump between any of your repositories (`nusamart`, `AllKos`, etc.) and switch branches live.
- **Firewall-friendly**: All Monaco workers, CSS, and GitHub API calls are served from your custom domain (`/api/*`).
- **Secure by default**: `GITHUB_TOKEN` stays encrypted on Cloudflare Edge, restricted by `ALLOWED_OWNERS`, with optional `ACCESS_PIN` or Cloudflare Zero Trust Access.

## Deploy to Cloudflare Pages (3 Steps)

1. **Connect Repo in Cloudflare Dashboard**
   - Go to **Workers & Pages** -> **Create** -> **Pages** -> **Connect to Git**.
   - Select this repository (`code-mirror`).
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - Cloudflare automatically detects and deploys `functions/api/*` alongside `dist/`.

2. **Configure Environment Variables (Settings -> Environment Variables)**
   - `GITHUB_TOKEN` *(Encrypted Secret, Recommended)*: Fine-grained GitHub PAT with **Read-only** access to **Contents** and **Metadata** (enables **private repos**, **5,000 req/hr**, and **Code Search**).
   - `DEFAULT_OWNER`: `XenchinRyu7`
   - `DEFAULT_REPO`: `nusamart`
   - `ALLOWED_OWNERS`: `XenchinRyu7` *(comma-separated list of allowed owners, or `*` for any)*
   - `ACCESS_PIN` *(Optional Secret)*: If set, prompts for a PIN before unlocking the viewer.

3. **Mask with Your Custom Domain**
   - In Cloudflare Pages -> **Custom domains** -> **Set up a custom domain** (e.g. `code.yourdomain.com`).
   - *(Optional)* Add **Cloudflare Zero Trust -> Access** on that domain for SSO/OTP login protection.

## Keyboard Shortcuts

- `Ctrl+K` / `Cmd+K` — Switch Repository
- `Ctrl+P` / `Cmd+P` — Quick Open File
- `Ctrl+Shift+F` — Search Code in Active Repo
- `Ctrl+B` — Toggle Sidebar
