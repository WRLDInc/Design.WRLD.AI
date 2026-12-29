# Deploying design.wrld.ai

How `WRLDInc/Design.WRLD.AI` becomes <https://design.wrld.ai>: a Cloudflare Worker with static assets. The first deploy is done by hand. Once Workers Builds is connected, it builds and deploys each push to `main`. Without that connection, a push only runs the checks, and `npm run deploy` publishes.

```mermaid
flowchart LR
  repo["GitHub<br/>WRLDInc/Design.WRLD.AI<br/>branch main"]
  builds["Workers Builds<br/>npm run build<br/>npx wrangler deploy"]
  worker["Worker wrldaidesign<br/>serves dist/ and _headers"]
  site(["https://design.wrld.ai"])
  checks["GitHub Actions<br/>test and build"]
  repo -->|push| builds -->|publishes| worker -->|custom domain| site
  repo -.->|push or pull request| checks
```

The GitHub Actions checks and Workers Builds run separately. A failing check does not stop a deploy, so merge to `main` through a pull request with green checks.

## What ships

| Item | Value |
| --- | --- |
| Cloudflare account | WRLD Inc. |
| Zone | `wrld.ai`, active |
| Worker name | `wrldaidesign` |
| Custom domain | `design.wrld.ai` |
| Config | [`wrangler.jsonc`](../wrangler.jsonc) |
| Build | `npm run build` runs [`scripts/build_site.mjs`](../scripts/build_site.mjs) and writes `dist/` |
| Worker script | None. Assets only |

Only what the build script lists, plus `deploy/`, reaches `dist/`. That keeps `.git`, the brand board, scripts, tests and docs off the public site. The only public address is the custom domain: `workers_dev` and `preview_urls` are both off.

## First deploy

The first deploy creates the Worker. It is done once, by hand, before connecting the repository. If **Workers & Pages** already lists `wrldaidesign`, skip to the next section.

1. In the `wrld.ai` zone, under **DNS** > **Records**, check that nothing already uses the name `design`. Cloudflare cannot add a custom domain over an existing `CNAME`. A deploy run from a script also answers Wrangler's conflict questions with yes, so it can take over a record or a domain without asking.
2. From a clean checkout of `main`, signed in to the WRLD Inc. account:

   ```bash
   npm ci
   npm run build
   npx wrangler deploy --dry-run
   npx wrangler deploy
   ```

3. The output lists `design.wrld.ai` as a custom domain. Cloudflare creates the DNS record and the certificate. Allow a few minutes for the certificate, then run the [live checks](#live-checks).

## Connect Workers Builds (once)

Commit and push `wrangler.jsonc` and `package-lock.json` to `main` first.

In the Cloudflare dashboard, in the WRLD Inc. account: **Workers & Pages** > **wrldaidesign** > **Settings** > **Builds** > **Connect**. This connects the existing Worker. Do not use **Create application**, which makes a new one.

Choose GitHub. If `WRLDInc` or the repository is missing from the list, select **Add GitHub account** and install the *Cloudflare Workers and Pages* app on the organization for this repository only. That needs an owner of the organization or a GitHub Apps manager.

| Field | Enter |
| --- | --- |
| Git account | `WRLDInc` |
| Git repository | `WRLDInc/Design.WRLD.AI` |
| Git branch (production) | `main` |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Root directory | `/` |
| API token | Keep the one Cloudflare generates |
| Build variables and secrets | `NODE_VERSION` = `22`, the version the checks use. No secrets |

Then, under **Settings** > **Builds** > **Branch control**, clear **Enable Preview Builds** and leave any **Set up Worker Previews** banner alone. Branches other than `main` then do not build in Cloudflare. GitHub Actions still checks pull requests.

Do not add `CLOUDFLARE_API_TOKEN` or `CLOUDFLARE_ACCOUNT_ID` as build variables. Workers Builds supplies its own credential.

Connecting does not build anything by itself. Push a commit to `main` to start the first build.

## Check that a push deployed

This needs Workers Builds to be connected.

1. On GitHub, open the status icon next to the commit on `main`. It has one check run from the tests and one from Cloudflare. **Details** on the Cloudflare one opens the build.
2. In the dashboard: **Workers & Pages** > **wrldaidesign** > **Deployments**. The active deployment's time should match the push. **View build history**, at the bottom of that tab, has the logs, kept for 90 days.
3. Load the page or file you changed. Browsers keep tokens, stylesheets and `assets/` for an hour and fonts for a year, so allow for the cache. A changed font needs a new file name.

## Roll back

In the dashboard: **Workers & Pages** > **wrldaidesign** > **Deployments**, then the three dots beside the last good version and **Rollback**. From a terminal signed in to the account:

```bash
npx wrangler deployments list
npx wrangler rollback <version-id>
```

A rollback changes what is served, not the repository. The next deploy, by push or by hand, publishes the newest code again, so revert the bad commit (`git revert`) and push.

## The name must not change

`name` in `wrangler.jsonc` must stay `wrldaidesign`, matching the Worker in the dashboard. A different name makes the Cloudflare build fail or be overridden, and a deploy from a laptop would create a second Worker and move `design.wrld.ai` onto it. To move to a new name: create the new Worker, reconnect the repository to it and move the domain deliberately. The same file owns the domain binding, so do not edit the custom domain in the dashboard.

## Live checks

Run after the first deploy and after any change to `wrangler.jsonc` or `deploy/_headers`.

```bash
curl -sI https://design.wrld.ai/ | head -1                                   # 200
for path in /.git/config /wrangler.jsonc /source/WRLD_AI_Mockups.jpg /_headers; do
  curl -s -o /dev/null -w "%{http_code} $path\n" "https://design.wrld.ai$path"  # 404
done
curl -sI https://design.wrld.ai/tokens/tokens.json | grep -i -E 'access-control-allow-origin|cache-control'
```

The last command shows `access-control-allow-origin: *` and one `cache-control` line with `max-age=3600` written once. A doubled value means two rules in `deploy/_headers` overlap.

## Later: branch previews

Not set up, so that the custom domain stays the only public address. The pinned Wrangler supports them. To add them: add `"previews": {}` to `wrangler.jsonc`, set `preview_urls` to `true` (update `tests/deploy.test.mjs`), then enable preview builds with the preview command `npx wrangler preview`. Preview addresses are public. `deploy/_headers` already keeps `workers.dev` preview addresses out of search results.

## Cloudflare references

- [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) and its [configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)
- [Build branches](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/)
- [Custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
- [Rollbacks](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)
