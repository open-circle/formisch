import dotenv from 'dotenv';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  createGitHubRelease,
  extractReleaseBody,
  getFolderNames,
  getGitHubClient,
  getGitHubConfig,
  getProjectRoot,
  hasGitHubRelease,
  readPackageJson,
  type ReleaseConfig,
} from './utils/index.ts';

// Load environment variables
dotenv.config({ path: '.env.local', override: true });

// Get the root directory
const ROOT_DIR = getProjectRoot();

// Rate limiting delay between API calls (ms)
const API_DELAY_MS = 1000;

// Create core package path
const CORE_PACKAGE_PATH = path.join(
  ROOT_DIR,
  'packages',
  'core',
  'package.json'
);

// Create methods package path
const METHODS_PACKAGE_PATH = path.join(
  ROOT_DIR,
  'packages',
  'methods',
  'package.json'
);

// Create frameworks directory path
const FRAMEWORKS_DIR = path.join(ROOT_DIR, 'frameworks');

/**
 * Generates release body for a framework package by reading its changelog.
 *
 * @param frameworkName The name of the framework.
 * @param frameworkVersion The version of the framework.
 *
 * @returns The release body content or null.
 */
function generateReleaseBody(
  frameworkName: string,
  frameworkVersion: string
): string | null {
  try {
    // Create changelog path
    const changelogPath = path.join(
      FRAMEWORKS_DIR,
      frameworkName,
      'CHANGELOG.md'
    );

    // Check if changelog exists
    if (!fs.existsSync(changelogPath)) {
      console.log(`⚠️  Skipping ${frameworkName}: CHANGELOG.md not found`);
      return null;
    }

    // Read changelog content
    const changelogContent = fs.readFileSync(changelogPath, 'utf-8');

    // Extract version content from changelog
    const versionContent = extractReleaseBody(
      changelogContent,
      frameworkVersion
    );

    // If no version content found, return null
    if (versionContent === null) {
      console.log(
        `⚠️  Skipping ${frameworkName}: Version ${frameworkVersion} not found or empty in changelog`
      );
      return null;
    }

    // Return extracted version content
    return versionContent;

    // Handle unexpected errors
  } catch (error) {
    console.warn(
      `⚠️  Skipping ${frameworkName}: Could not read changelog: ${error}`
    );
    return null;
  }
}

/**
 * Creates framework releases.
 */
async function createReleases() {
  console.log('🚀 Starting framework release creation...\n');

  // Use the same commit for the local changelogs, release tags and workflow.
  const octokit = getGitHubClient();
  const { owner, repo } = getGitHubConfig();
  const { data: branch } = await octokit.repos.getBranch({
    owner,
    repo,
    branch: 'main',
  });
  const gitOptions = { cwd: ROOT_DIR, encoding: 'utf8' } as const;
  const commit = execSync('git rev-parse HEAD', gitOptions).trim();
  if (
    commit !== branch.commit.sha ||
    execSync('git status --porcelain -- frameworks', gitOptions).trim()
  ) {
    throw new Error(
      'Run from the latest main commit with clean framework files.'
    );
  }

  // Read package versions
  const corePackage = readPackageJson(CORE_PACKAGE_PATH);
  const methodsPackage = readPackageJson(METHODS_PACKAGE_PATH);

  // If core or methods package cannot be read, throw error
  if (!corePackage || !methodsPackage) {
    throw new Error('Could not read core or methods package.json files');
  }

  console.log(`📦 Core version: ${corePackage.version}`);
  console.log(`📦 Methods version: ${methodsPackage.version}\n`);

  // Discover framework packages
  const frameworks = getFolderNames(FRAMEWORKS_DIR);
  console.log(
    `🔍 Found ${frameworks.length} framework(s): ${frameworks.join(', ')}\n`
  );

  const releases: ReleaseConfig[] = [];
  let skippedCount = 0;

  // Collect the entire batch before creating any releases.
  for (const framework of frameworks) {
    // Create framework package path
    const frameworkPackagePath = path.join(
      FRAMEWORKS_DIR,
      framework,
      'package.json'
    );

    // If package.json does not exist, skip release
    if (!fs.existsSync(frameworkPackagePath)) {
      console.log(`⚠️  Skipping ${framework}: package.json not found`);
      skippedCount++;
      continue;
    }

    // Read framework package.json
    const frameworkPackage = readPackageJson(frameworkPackagePath);

    // If framework package.json cannot be read, skip release
    if (!frameworkPackage) {
      console.log(`⚠️  Skipping ${framework}: Could not read package.json`);
      skippedCount++;
      continue;
    }

    // If framework package is private, skip release, because it is published
    // as part of another package (e.g. `frameworks/solid-2` as `@formisch/solid/v2`)
    if (frameworkPackage.private) {
      console.log(`⏭️  Skipping ${framework}: Package is private`);
      skippedCount++;
      continue;
    }

    // Construct tag name for release
    const tagName = `v${frameworkPackage.version}-${framework}`;

    // If release already exists, skip release
    const exists = await hasGitHubRelease(tagName);
    if (exists) {
      console.log(`⏭️  Skipping ${tagName}: Release already exists`);
      skippedCount++;
      continue;
    }

    // Extract release notes from changelog
    const releaseBody = generateReleaseBody(
      framework,
      frameworkPackage.version
    );

    // If release notes could not be extracted, skip release
    if (!releaseBody) {
      console.log(
        `⏭️  Skipping ${tagName}: Could not extract release notes from changelog`
      );
      skippedCount++;
      continue;
    }

    releases.push({
      commit,
      tagName,
      releaseName: `v${frameworkPackage.version} (@formisch/${framework})`,
      body: releaseBody,
    });
  }

  // GitHub ignores target_commitish for existing tags. Check the full batch
  // before attaching a release to any of them.
  if (releases.length) {
    const tags = await octokit.paginate(octokit.repos.listTags, {
      owner,
      repo,
      per_page: 100,
    });
    for (const { tagName } of releases) {
      const tag = tags.find(({ name }) => name === tagName);
      if (tag && tag.commit.sha !== commit) {
        throw new Error(
          `Tag ${tagName} does not point to ${commit}. No releases were created.`
        );
      }
    }
  }

  const createdTags: string[] = [];
  let failedCount = 0;
  for (const release of releases) {
    if (await createGitHubRelease(release)) {
      createdTags.push(release.tagName);
    } else {
      failedCount++;
    }

    // Wait to respect API rate limits
    await new Promise((resolve) => setTimeout(resolve, API_DELAY_MS));
  }

  // Display final results
  console.log('\n📊 Summary:');
  console.log(`   ✅ Created: ${createdTags.length}`);
  console.log(`   ⏭️  Skipped: ${skippedCount}`);
  console.log(`   ❌ Failed: ${failedCount}`);
  if (failedCount) {
    throw new Error(
      'Release creation failed. Fix the errors and rerun before publishing.'
    );
  }

  // Recheck the tags in case they changed during release creation.
  for (const tag of createdTags) {
    const { data } = await octokit.repos.getCommit({
      owner,
      repo,
      ref: `refs/tags/${tag}`,
    });
    if (data.sha !== commit) {
      throw new Error(
        `Tag ${tag} does not point to ${commit}. Publishing stopped.`
      );
    }
  }

  // One protected tag pins the entire batch, even if main advances.
  const ref = createdTags[0];
  if (ref) {
    try {
      await octokit.actions.createWorkflowDispatch({
        owner,
        repo,
        workflow_id: 'publish.yml',
        ref,
      });
    } catch (error) {
      console.error(
        `Retry with: gh workflow run publish.yml --repo ${owner}/${repo} --ref ${ref}`
      );
      throw error;
    }
    console.log(
      `Approve the release deployment after CI: https://github.com/${owner}/${repo}/actions/workflows/publish.yml`
    );
  }
  console.log('\n✨ Done!');
}

// Run release creation script
createReleases().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
