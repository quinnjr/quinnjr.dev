#!/usr/bin/env node
/**
 * Script to create a git tag for the version in package.json
 * Usage: node scripts/create-version-tag.mjs [version]
 * If version is not provided, it will read from package.json
 */

import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const packageJsonPath = './package.json';

/**
 * Get version from package.json
 */
function getVersionFromPackage() {
  try {
    const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf-8'));
    return packageJson.version;
  } catch (error) {
    console.error('Error reading package.json:', error.message);
    process.exit(1);
  }
}

/**
 * Check if tag already exists
 */
function tagExists(tag) {
  try {
    execSync(`git rev-parse -q --verify "refs/tags/${tag}" > /dev/null 2>&1`, {
      encoding: 'utf-8',
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Create the git tag for a bare version (e.g. "2.6.0").
 *
 * Takes the VERSION and returns the tag name, rather than taking a tag name.
 * The caller used to prepend `v` itself and pass the result here, where it was
 * prepended a second time — so the tag created was `vv2.6.0` while the push
 * that followed asked for `v2.6.0` and failed with "src refspec does not
 * match any". The `vv1.7.1` tag in this repository is that bug reaching the
 * remote. Owning the whole name in one place is what stops the two halves
 * disagreeing again.
 *
 * @param {string} version Bare semver, no leading `v`.
 * @returns {string|null} The tag name if it was created, or null if it existed.
 */
function createTag(version) {
  const tagName = `v${version}`;

  if (tagExists(tagName)) {
    console.log(`Tag ${tagName} already exists, skipping.`);
    return null;
  }

  try {
    execSync(`git tag -a "${tagName}" -m "Release version ${version}"`, {
      encoding: 'utf-8',
      stdio: 'inherit',
    });
    console.log(`✓ Created tag: ${tagName}`);
    return tagName;
  } catch (error) {
    console.error(`Error creating tag: ${error.message}`);
    process.exit(1);
  }
}

/**
 * Push tag to remote
 */
function pushTag(tag) {
  try {
    execSync(`git push origin "${tag}"`, {
      encoding: 'utf-8',
      stdio: 'inherit',
    });
    console.log(`✓ Pushed tag: ${tag}`);
  } catch (error) {
    console.error(`Error pushing tag: ${error.message}`);
    process.exit(1);
  }
}

/**
 * Check if the current commit is a merge from a release or hotfix branch.
 *
 * Hotfixes merge into main with a merge commit for the same reason releases
 * do, and need a tag to publish just the same. Only `release/` used to be
 * recognised, so the first hotfix through (v2.9.1) had to be tagged by hand.
 * A hotfix branch name need not carry a version (`hotfix/security-patch`), so
 * its pattern accepts any name; the version comes from package.json either way.
 */
function isReleaseMerge() {
  try {
    // Get the merge commit message
    const commitMessage = execSync('git log -1 --pretty=%B', {
      encoding: 'utf-8',
    }).trim();

    // Check if it mentions a release or hotfix branch
    const releasePattern = /(?:Merge|merge).*(?:release\/v?\d+\.\d+\.\d+|hotfix\/\S+)/i;
    if (releasePattern.test(commitMessage)) {
      return true;
    }

    // Also check if any parent commit is from a release or hotfix branch
    const parents = execSync('git log -1 --pretty=%P', {
      encoding: 'utf-8',
    })
      .trim()
      .split(/\s+/);

    for (const parent of parents) {
      if (!parent) continue;
      try {
        const branchNames = execSync(
          `git branch -r --contains ${parent} | grep -E '(release|hotfix)/' || true`,
          { encoding: 'utf-8' }
        ).trim();
        if (branchNames) {
          return true;
        }
      } catch {
        // Continue checking other parents
      }
    }

    return false;
  } catch (error) {
    console.warn(`Warning: Could not determine if this is a release merge: ${error.message}`);
    // Fail closed. The caller's success path tags AND pushes, and pushing a
    // `v*.*.*` tag is what triggers the release workflow — so guessing "yes"
    // on an unrelated git failure publishes a release from an arbitrary
    // commit. Not tagging is recoverable by re-running; an erroneous pushed
    // tag is not.
    return false;
  }
}

/**
 * Refuse to tag a commit that is not contained in `origin/main`.
 *
 * Releases are cut from `main`, and nothing enforced that: v2.6.0 was tagged
 * from `develop`, and `main` had to be force-reset onto the tag afterwards to
 * reconcile it. The tag was well-formed, so neither the script nor CI noticed —
 * only a human comparing branches would.
 *
 * Checked against the REMOTE ref on purpose. A stale local `main` would happily
 * vouch for a commit the remote has never seen, which is the same class of
 * mistake with an extra step.
 *
 * Fails closed, for the reason `isReleaseMerge` documents: pushing a `v*` tag
 * is what triggers the release workflow, so an unrelated git failure must not
 * read as approval.
 *
 * @returns {boolean} True when HEAD is an ancestor of origin/main.
 */
function isOnMain() {
  try {
    execSync('git fetch origin main --quiet', { encoding: 'utf-8' });
    execSync('git merge-base --is-ancestor HEAD origin/main', { encoding: 'utf-8' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Main function
 */
function main() {
  const version = process.argv[2] || getVersionFromPackage();

  // Validate version format
  const semverRegex = /^\d+\.\d+\.\d+(-[a-zA-Z0-9.-]+)?(\+[a-zA-Z0-9.-]+)?$/;
  if (!semverRegex.test(version)) {
    console.error(`Invalid version format: ${version}`);
    console.error('Version must follow semantic versioning (e.g., 1.2.3)');
    process.exit(1);
  }

  // Releases are cut from `main`. Checked before the release-merge heuristic
  // because it is the cheaper and less ambiguous of the two.
  if (!isOnMain()) {
    console.error(
      'Refusing to tag: HEAD is not contained in origin/main. Releases are cut from main — ' +
        'merge the release or hotfix branch into main first, then re-run.'
    );
    process.exit(1);
  }

  // Check if this appears to be a release or hotfix merge
  if (!isReleaseMerge()) {
    console.log('This does not appear to be a merge from a release or hotfix branch, skipping tag creation.');
    process.exit(0);
  }

  const tagName = createTag(version);

  if (tagName) {
    pushTag(tagName);
    console.log(`\n✓ Successfully created and pushed tag: ${tagName}`);
  } else {
    console.log(`\nTag v${version} already exists, nothing to do.`);
  }
}

main();

