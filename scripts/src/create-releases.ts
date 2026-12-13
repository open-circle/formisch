import { execSync } from 'child_process';
import dotenv from 'dotenv';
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

  // Get GitHub client and config
  const octokit = getGitHubClient();
  const { owner, repo } = getGitHubConfig();

  // Get latest commit of main branch on GitHub
  const { data: branch } = await octokit.repos.getBranch({
    owner,
    repo,
    branch: 'main',
  });

  // Get local commit and uncommitted framework changes
  const commit = execSync('git rev-parse HEAD', {
    cwd: ROOT_DIR,
    encoding: 'utf-8',
  }).trim();
  const changes = execSync('git status --porcelain -- frameworks', {
    cwd: ROOT_DIR,
    encoding: 'utf-8',
  }).trim();

  // If local state differs from main branch, throw error, because releases
  // are tagged at the local commit and use its changelogs
  if (commit !== branch.commit.sha || changes) {
    throw new Error(
      'Local commit must be the latest commit of main without uncommitted framework changes'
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

  // Collect releases of all frameworks before creating them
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

    // Finally, add release to batch
    releases.push({
      commit,
      tagName,
      releaseName: `v${frameworkPackage.version} (@formisch/${framework})`,
      body: releaseBody,
    });
  }

  // If a tag already exists at another commit, throw error before creating
  // any release, because GitHub ignores the target commit of existing tags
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

  // Create each GitHub release sequentially
  for (const release of releases) {
    // Create GitHub release
    const success = await createGitHubRelease(release);

    // Track results of release creation
    if (success) {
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

  // If a release failed, throw error to not publish an incomplete batch
  if (failedCount) {
    throw new Error(
      'Release creation failed. Fix the errors and rerun the script.'
    );
  }

  // Start publish workflow once for all releases of the batch. It runs at the
  // commit of the tag, so the batch is unaffected if main advances.
  const [ref] = createdTags;
  if (ref) {
    try {
      await octokit.actions.createWorkflowDispatch({
        owner,
        repo,
        workflow_id: 'publish.yml',
        ref,
      });
    } catch (error) {
      throw new Error(
        `Could not start publish workflow. Retry with: gh workflow run publish.yml --repo ${owner}/${repo} --ref ${ref}`,
        { cause: error }
      );
    }
    console.log(
      `\n🚢 Started publish workflow. Approve the release once CI has passed: https://github.com/${owner}/${repo}/actions/workflows/publish.yml`
    );
  }

  console.log('\n✨ Done!');
}

// Run release creation script
createReleases();
