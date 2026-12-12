import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { getFolderNames } from './utils/getFolderNames.ts';
import { readPackageJson } from './utils/readPackageJson.ts';

// Only consider releases tagged at the exact commit selected by the dispatch.
const tags = new Set(
  execFileSync('git', ['tag', '--points-at', 'HEAD'], {
    encoding: 'utf8',
  }).split('\n')
);
const packages = [];

for (const framework of getFolderNames('frameworks')) {
  const pkg = readPackageJson(`frameworks/${framework}/package.json`);
  if (!pkg || pkg.private) {
    continue;
  }
  const { name, version } = pkg;
  const tag = `v${version}-${framework}`;
  if (!tags.has(tag)) {
    continue;
  }

  // A tag alone is not a published GitHub release.
  const draft = execFileSync(
    'gh',
    ['release', 'view', tag, '--json', 'isDraft', '--jq', '.isDraft'],
    { encoding: 'utf8' }
  ).trim();
  if (draft !== 'false') {
    continue;
  }

  // Only an explicit 404 means the exact package version is missing.
  const response = await fetch(
    `https://registry.npmjs.org/${encodeURIComponent(name)}/${version}`
  );
  if (response.ok) {
    console.log(`Skipping ${name}@${version} (already published)`);
    continue;
  }
  if (response.status !== 404) {
    throw new Error(
      `Failed to look up ${name}@${version} on npm: ${response.status}`
    );
  }

  // Stable versions and the 1.0.0 release candidates use the latest tag.
  const [base, prerelease] = version.split('-');
  const channel = prerelease?.split('.')[0];
  const distTag =
    !channel || (base === '1.0.0' && channel === 'rc') ? 'latest' : channel;
  console.log(`Publishing ${name}@${version} with tag ${distTag}`);
  packages.push({ framework, distTag });
}

appendFileSync(
  process.env.GITHUB_OUTPUT!,
  `packages=${JSON.stringify(packages)}\n`
);
