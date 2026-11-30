# Deploying

The site is published to GitHub Pages by `.github/workflows/deploy.yml`. It deploys on every push to `main`, once a day, and whenever someone runs it from the Actions tab.

## One-time setup

In the repository on GitHub:

1. **Pages.** Settings → Pages → Build and deployment → Source: **GitHub Actions**.
2. **Pull requests from workflows.** Settings → Actions → General → Workflow permissions → tick **Allow GitHub Actions to create and approve pull requests**. The monthly data refresh needs this to open its pull request.
3. **YouTube key (optional).** Settings → Secrets and variables → Actions → New repository secret named `YOUTUBE_API_KEY`. The talks collector uses it to find individual keynote videos inside CCN's 2022–2024 playlists. Without it those talks link to the playlist. Never commit the key or put it in a file.
4. **Corrections address (optional).** Settings → Secrets and variables → Actions → Variables → `CORRECTIONS_URL`, for example `mailto:someone@example.org` or a form's link. It sets every "Corrections" link on the site. The default is `mailto:tm3636@columbia.edu`.

Then run **Deploy site** from the Actions tab, or push to `main`. The site appears at `https://<owner>.github.io/<repository>/`.

## Limits

GitHub Pages sites can be at most 1 GB. The built site is about 600 MB. That covers about 9,000 pages, after `scripts/prune-export.mjs` removes Next's prefetch files. Each new meeting adds roughly 60 MB. `npm run build` prints how much the prune step removed; `du -sh apps/web/out` shows the total.

## A custom domain

To serve the site from a domain such as `hub.ccneuro.org`:

1. Settings → Pages → Custom domain: enter the domain and save.
2. At the domain's DNS provider, add a `CNAME` record pointing the subdomain to `<owner>.github.io`.
3. Run **Deploy site** again. The workflow reads the base path from the Pages configuration, so on a custom domain the site is built without the `/<repository>` prefix. No code changes are needed.

## Moving the repository to the CCN organisation

1. Settings → General → Danger zone → **Transfer ownership**, to the CCN organisation. GitHub redirects the old repository URL.
2. In the new location, repeat the one-time setup above. Secrets and variables move with the repository, but check that the Pages source and workflow permissions are still set.
3. Run **Deploy site**. Without a custom domain, the address changes to `https://<organisation>.github.io/<repository>/`. Old `tmendki.github.io` links do not redirect, so set up a custom domain first if links are already shared.

## Building and checking locally

```bash
cd apps/web
npm run build                                   # out/ as served from a domain root
NEXT_PUBLIC_BASE_PATH=/ccneuro-hub npm run build  # out/ as served from /ccneuro-hub/
npm run serve                                   # serves out/ (root builds only)
```

To check a build that uses a base path, serve a folder that contains `out/` under that name, for example a folder with a `ccneuro-hub` link to `out`.
