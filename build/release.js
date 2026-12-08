// Publishes this version of Sanctum on GitHub: `npm run release`
//   1. checks that the version is new and that every change is committed
//   2. pushes the code, builds the Windows and Mac installers and uploads them to a GitHub release
//      (with latest.yml, which installed Windows copies read to find the update)
//   3. adds the notes for this version from CHANGELOG.md
// Needs the GitHub CLI (`gh`) signed in to an account that can write to the repository.
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const pkg = require('../package.json');
const tag = 'v' + pkg.version;
const { owner, repo } = pkg.build.publish[0];
const run = (cmd, args, opts = {}) => (execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }) || '').trim(); // null when the output goes straight to the screen
const stop = (msg) => {
  console.error('\n✗ ' + msg + '\n');
  process.exit(1);
};

if (run('git', ['status', '--porcelain'])) stop('Some changes are not committed yet. Commit them first (git add -A && git commit -m "…"), then run npm run release again.');
let exists = true;
try {
  run('gh', ['release', 'view', tag, '--repo', `${owner}/${repo}`]);
} catch {
  exists = false;
}
if (exists) stop(`Sanctum ${pkg.version} is already released. Raise "version" in package.json (for example to the next number), add a "## ${pkg.version.replace(/\d+$/, (n) => +n + 1)}" section to CHANGELOG.md, commit, and run this again.`);

const log = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
const m = new RegExp(`^## ${pkg.version.replace(/\./g, '\\.')}\\b.*$([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm').exec(log);
if (!m || !m[1].trim()) stop(`CHANGELOG.md has no "## ${pkg.version}" section. Write a few lines about what changed; they show in Sanctum's update notice.`);
const notes = m[1].trim();

console.log(`Publishing Sanctum ${pkg.version} to github.com/${owner}/${repo} …`);
run('git', ['push', '-u', 'origin', 'HEAD'], { stdio: 'inherit' });
const token = run('gh', ['auth', 'token']);
const built = spawnSync('npx', ['electron-builder', '--mac', '--win', '--publish', 'always'], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, GH_TOKEN: token }, shell: process.platform === 'win32' });
if (built.status !== 0) stop('The build or the upload failed (see above). Nothing was announced; fix it and run npm run release again.');

run('gh', ['release', 'edit', tag, '--repo', `${owner}/${repo}`, '--title', `Sanctum ${pkg.version}`, '--notes', notes, '--draft=false', '--latest']);
console.log(`\n✓ Sanctum ${pkg.version} is out: https://github.com/${owner}/${repo}/releases/tag/${tag}`);
console.log('  Installed copies see it the next time they start (or Settings → Updates → Check now).\n');
