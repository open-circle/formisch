# Formisch Scripts

Maintenance and automation scripts for the Formisch repository.

## Setup

1. Run `pnpm install` at the repository root.
2. Use a [GitHub token](https://github.com/settings/personal-access-tokens) for a repository administrator with **Contents** and **Actions** set to **Read and write** for `open-circle/formisch`. The script creates protected tags and dispatches the publish workflow.
3. Copy `scripts/.env.local.example` to `scripts/.env.local` and set `GITHUB_PERSONAL_ACCESS_TOKEN`.

## Scripts

### Check Versions

```bash
pnpm check-versions
```

Displays current versions of all packages in the monorepo.

### Create Releases

Run from a clean, up-to-date checkout of `main`.

```bash
pnpm create-releases
```

Creates a GitHub release for each public framework package whose version has a changelog entry but no release yet. If any release was created, it starts the [Publish](https://github.com/open-circle/formisch/actions/workflows/publish.yml) workflow once for the whole batch.

The workflow finds all framework packages with a release tag at the same commit and skips versions that are already on npm. Once CI has passed, select **Review deployments** and approve the `release` environment. The packages are then published in parallel.

#### Retry

If release creation fails, fix the error and rerun `pnpm create-releases`. If the workflow fails or was not started, start it manually with any release tag of the batch.

```bash
gh workflow run publish.yml --repo open-circle/formisch --ref <tag>
```

A workflow run only covers the release tags at the commit of `<tag>`. If the tags of a batch are spread over several commits, start it once per commit. The same applies to tags and releases created by hand.
