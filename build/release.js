// Publishes this version of Sanctum on GitHub: `npm run release`
//   1. checks that the version is new and that every change is committed
//   2. tags the commit (v1.2.3), pushes it, and opens a draft release with the notes from CHANGELOG.md
//   3. builds the Windows and Mac installers and uploads them to that draft
//      (with latest.yml, which installed Windows copies read to find the update)
//   4. publishes the release, so installed copies see it
// If the build or an upload fails, the draft stays hidden: fix the problem and run it again.
// Needs the GitHub CLI (`gh`) signed in to an account that can write to the repository.
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const pkg = require('../package.json');
const tag = 'v' + pkg.version;
const { owner, repo } = pkg.build.publish[0];
const R = ['--repo', `${owner}/${repo}`];
const run = (cmd, args, opts = {}) => (execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }) || '').trim(); // null when the output goes straight to the screen
const tryRun = (cmd, args) => {
  try {
    return run(cmd, args);
  } catch {
    return null;
  }
};
const stop = (msg) => {
  console.error('\n✗ ' + msg + '\n');
  process.exit(1);
};

if (run('git', ['status', '--porcelain'])) stop('Some changes are not committed yet. Commit them first (git add -A && git commit -m "…"), then run npm run release again.');

const found = tryRun('gh', ['release', 'view', tag, ...R, '--json', 'isDraft', '--jq', '.isDraft']);
if (found === 'false') stop(`Sanctum ${pkg.version} is already released. Raise "version" in package.json (for example to ${pkg.version.replace(/\d+$/, (n) => +n + 1)}), add a "## ${pkg.version.replace(/\d+$/, (n) => +n + 1)}" section to CHANGELOG.md, commit, and run this again.`);

const log = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
const m = new RegExp(`^## ${pkg.version.replace(/\./g, '\\.')}\\b.*$([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm').exec(log);
if (!m || !m[1].trim()) stop(`CHANGELOG.md has no "## ${pkg.version}" section. Write a few lines about what changed; they show in Sanctum's update notice.`);
const notes = m[1].trim();

console.log(`Publishing Sanctum ${pkg.version} to github.com/${owner}/${repo} …`);

// The tag marks exactly which code this version is.
const head = run('git', ['rev-parse', 'HEAD']);
const tagged = tryRun('git', ['rev-parse', '-q', '--verify', `refs/tags/${tag}^{commit}`]);
if (tagged && tagged !== head) stop(`The tag ${tag} already points at another commit. If that version was never released, remove the tag (git tag -d ${tag}) and run this again.`);
if (!tagged) run('git', ['tag', '-a', tag, '-m', `Sanctum ${pkg.version}`]);
run('git', ['push', '-u', 'origin', 'HEAD'], { stdio: 'inherit' });
run('git', ['push', 'origin', `refs/tags/${tag}`], { stdio: 'inherit' });

// A hidden draft first, so the installers all go into one release and nobody sees it half-made.
if (found === 'true') run('gh', ['release', 'edit', tag, ...R, '--title', `Sanctum ${pkg.version}`, '--notes', notes]);
else run('gh', ['release', 'create', tag, ...R, '--draft', '--verify-tag', '--title', `Sanctum ${pkg.version}`, '--notes', notes]);

const token = run('gh', ['auth', 'token']);
const built = spawnSync('npx', ['electron-builder', '--mac', '--win', '--publish', 'always'], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, GH_TOKEN: token }, shell: process.platform === 'win32' });
if (built.status !== 0) stop('The build or an upload failed (see above). The release is still a hidden draft; fix it and run npm run release again.');

const want = [`Sanctum-${pkg.version}-win.exe`, `Sanctum-${pkg.version}-mac.dmg`, 'latest.yml'];
const have = run('gh', ['release', 'view', tag, ...R, '--json', 'assets', '--jq', '.assets[].name']).split('\n');
const missing = want.filter((f) => !have.includes(f));
if (missing.length) stop(`These did not reach the release: ${missing.join(', ')}. It is still a hidden draft; run npm run release again.`);

run('gh', ['release', 'edit', tag, ...R, '--draft=false', '--latest']);
console.log(`\n✓ Sanctum ${pkg.version} is out: https://github.com/${owner}/${repo}/releases/tag/${tag}`);
console.log('  Installed copies see it the next time they look (or Settings → Updates → Check now).\n');
