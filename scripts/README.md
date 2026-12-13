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

The script creates a GitHub release for each new public framework version with release notes. It then starts [Publish](https://github.com/open-circle/formisch/actions/workflows/publish.yml) once using the first new tag. If there are no new releases, it skips dispatch.

Publish checks all public framework releases tagged at that commit and skips versions already on npm. If any remain, CI runs once. Select **Review deployments** and approve the `release` environment for the batch. The packages publish in parallel.

### Retry a batch

If release creation fails, fix the error and rerun `pnpm create-releases`. That covers the whole batch only if the rerun creates a release and all tags point to the same commit.

Each Publish run covers one commit. If `main` advanced between attempts, the rerun covers the new commit. Start Publish once for each earlier commit with unpublished packages. If dispatch or publishing failed, or the rerun created no releases, use the same command. Replace `<tag>` with one release tag from the commit you want to publish.

```bash
gh workflow run publish.yml --repo open-circle/formisch --ref <tag>
```

Creating a release in the GitHub UI also requires a separate dispatch for its tag.
