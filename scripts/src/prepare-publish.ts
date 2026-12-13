import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { getFolderNames } from './utils/getFolderNames.ts';
import { getProjectRoot } from './utils/getProjectRoot.ts';
import { readPackageJson } from './utils/readPackageJson.ts';

// Get the root directory
const ROOT_DIR = getProjectRoot();

// Create frameworks directory path
const FRAMEWORKS_DIR = path.join(ROOT_DIR, 'frameworks');

/**
 * Publish package type.
 */
interface PublishPackage {
  framework: string;
  distTag: string;
}

/**
 * Finds the framework packages to publish and writes them to the output of
 * the current GitHub Actions step.
 */
async function preparePublish() {
  // Get tags of current commit to only publish its releases
  const tags = execFileSync('git', ['tag', '--points-at', 'HEAD'], {
    cwd: ROOT_DIR,
    encoding: 'utf-8',
  }).split('\n');

  const packages: PublishPackage[] = [];

  for (const framework of getFolderNames(FRAMEWORKS_DIR)) {
    // Read framework package.json
    const frameworkPackage = readPackageJson(
      path.join(FRAMEWORKS_DIR, framework, 'package.json')
    );

    // If package cannot be read or is private, skip it
    if (!frameworkPackage || frameworkPackage.private) {
      continue;
    }

    // If version has no release tag at current commit, skip package
    const { name, version } = frameworkPackage;
    if (!tags.includes(`v${version}-${framework}`)) {
      continue;
    }

    // Look up version in npm registry
    const response = await fetch(
      `https://registry.npmjs.org/${encodeURIComponent(name)}/${version}`
    );

    // If version is already published, skip package
    if (response.ok) {
      console.log(`⏭️  Skipping ${name}@${version}: Already published`);
      continue;
    }

    // If lookup failed for another reason than a missing version, throw error
    if (response.status !== 404) {
      throw new Error(
        `Could not look up ${name}@${version} on npm: ${response.status}`
      );
    }

    // Resolve dist-tag from version: stable releases and the v1.0.0 release
    // candidates go to "latest"; all other prereleases (e.g. later rc, beta,
    // next) publish under their own tag so they never override a stable
    const [base, prerelease] = version.split('-');
    const id = prerelease?.split('.')[0];
    const distTag = !id || (base === '1.0.0' && id === 'rc') ? 'latest' : id;

    console.log(`📦 Publishing ${name}@${version} with tag "${distTag}"`);
    packages.push({ framework, distTag });
  }

  // Write packages to output of GitHub Actions step
  fs.appendFileSync(
    process.env.GITHUB_OUTPUT!,
    `packages=${JSON.stringify(packages)}\n`
  );
}

// Run the script
preparePublish();
