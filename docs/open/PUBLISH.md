# Check and publish on GitHub, for free

For the owner of this repository, or of a copy of it. Both workflows are off while the repository is private.

## Check

[check.yml](../../.github/workflows/check.yml) looks at every pull request: types and the short tests (`npm test`), with about 200 MB of the 3.6 GB of game data. It uses no secret and cannot publish, so it is safe for pull requests from strangers. The long check loads the whole game, runs every test and builds it. It runs after each change on `main`, by hand, or when you give a pull request the label `full test`. Use the label for changes in `assets/` or `maps/`.

Under Settings, Actions, General, choose "Require approval for all external contributors". Then nobody can start runs without your click.

## Publish

[publish.yml](../../.github/workflows/publish.yml) runs only when you start it by hand, on `main`, as the owner. Set it up once:

1. In Cloudflare, create a new, empty Pages project for direct upload: `npx wrangler@4.177.0 pages project create my-lima --production-branch main`. **Use a new project.** This copy has no guest band, no room server and no visitor counter. Published over the official game, it would replace it without them.
2. In Cloudflare, create an API token with one permission: Account, Cloudflare Pages, Edit.
3. On GitHub, under Settings, Secrets and variables, Actions, add the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` and the variable `PAGES_PROJECT` with the project's name. Until the variable exists, the workflow does nothing.

Then, for every release:

1. Actions, Publish, Run workflow, step `preview`. It tests and builds the game, uploads it to `https://preview.<project>.pages.dev` and compares every file there with the build. At the end it prints a fingerprint.
2. **Play the preview yourself, on a computer and a phone.** GitHub's free machines have no graphics card, so no test there sees the picture.
3. Run it again with step `live` and the fingerprint. It publishes only if the new build is exactly the one on the preview address. Afterwards it compares every file on the live site.

If a comparison fails after `live`, the run says so. Go back in Cloudflare: Workers & Pages, your project, Deployments, choose the previous one, Rollback. The workflow does not do this by itself.

The same steps work on your own computer after `npm run build`, without any secret on GitHub:

```sh
npx wrangler@4.177.0 login
node tools/open/publish.mjs preview --project my-lima
node tools/open/publish.mjs live --project my-lima --fingerprint <printed by preview>
```

## Limits

A run stops before the upload if the build breaks a limit of Cloudflare's free plan: 20,000 files, 25 MiB for one file ([source](https://developers.cloudflare.com/pages/platform/limits/)). The game is close to the first one: about 19,000 files.

## What it costs

Nothing, as long as the repository is public and the standard machines are used ([GitHub's rules](https://docs.github.com/en/billing/concepts/product-billing/github-actions)). The 3.6 GB of game data are ordinary files in this repository, so a run gets them with a normal checkout. The workflows keep no artifact and no cache and do not use Git LFS. Those are the parts that could cost money.

| | Public repository | Private repository, if you switched it on |
| --- | --- | --- |
| Short check | about 4 to 8 minutes, free | about 6 to 12 minutes |
| Long check | about 15 to 30 minutes, free | about 30 to 45 minutes |
| Publish, preview and live together | about 50 to 90 minutes, free | about 90 to 140 minutes |

These are estimates. Nothing has run on GitHub yet. The included amount for private repositories on the free plan is 12 US dollars a month. That is 2,000 minutes on the smallest standard Linux machine, for all your private repositories together.
