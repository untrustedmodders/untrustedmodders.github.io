# plugify.net

Documentation site for [Plugify](https://github.com/untrustedmodders/plugify), published at https://plugify.net.

Built with Nuxt and the [shadcn-docs-nuxt](https://github.com/ZTL-UwU/shadcn-docs-nuxt) theme. Pages live in `content/` (English) and `content/ru/` (Russian).

## Development

Requires Node.js 22.21+ or 24.11+ (see `.nvmrc`).

```bash
npm ci
npm run dev
```

The dev server runs on http://localhost:3000.

## Checks

```bash
npm run check
```

Runs, in order:

- `check:manifests` validates every `.pplugin` / `.pmodule` / `.pconfig` example in the docs against the Plugify JSON schemas;
- `check:i18n` checks that every English page has a Russian counterpart with the same structure (known gaps are listed in `scripts/i18n-baseline.json`);
- `generate` builds the static site into `.output/public`;
- `check:links` checks that every internal link resolves in the built site.

## Deployment

Pushing to `main` runs `.github/workflows/deploy.yml`: the checks above, then deployment to GitHub Pages. Pull requests run the same checks without deploying.

A new release of [plugify-builds](https://github.com/untrustedmodders/plugify-builds) starts the same workflow. When the release is stable and the `DISCORD_WEBHOOK` secret is set, `scripts/notify-discord.mjs` announces it in Discord after the deployment. Run the script without the secret to print the message instead of sending it. The `Announce a build in Discord` workflow posts an announcement by hand, or edits an existing one when it is given the id of the Discord message.
