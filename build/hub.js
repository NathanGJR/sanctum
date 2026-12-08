// Builds the Sanctum Hub web page into dist/hub: `npm run hub`.
// The page is static (any web host serves it, such as GitHub Pages); its data is in the church's own Supabase
// project (hub/setup.sql). The project's address and public key come from hub/config.json, or from the
// SANCTUM_HUB_URL and SANCTUM_HUB_KEY environment variables, and go into config.js beside the page.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'hub');
const OUT = path.join(ROOT, 'dist', 'hub');

/** The public key only: a secret key would give anyone who opens the page the run of the whole project. */
function checkKey(key) {
  if (/^sb_secret_/.test(key)) throw new Error('That is the secret key. Use the publishable (or anon) key: Supabase → Project Settings → API Keys.');
  const parts = key.split('.');
  if (parts.length === 3) {
    let role = '';
    try {
      role = JSON.parse(Buffer.from(parts[1], 'base64url').toString()).role;
    } catch {}
    if (role && role !== 'anon') throw new Error(`That key is for "${role}". Use the anon (public) key.`);
  }
}

function main() {
  let cfg = {};
  const file = path.join(SRC, 'config.json');
  if (fs.existsSync(file)) cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
  const url = (process.env.SANCTUM_HUB_URL || cfg.url || '').trim().replace(/\/+$/, '');
  const key = (process.env.SANCTUM_HUB_KEY || cfg.key || '').trim();
  if (url && !/^https:\/\/[a-z0-9-]+\.supabase\.co$|^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url)) throw new Error(`The hub address should look like https://abcdefgh.supabase.co, not ${url}`);
  if (key) checkKey(key);

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, 'vendor'), { recursive: true });
  for (const f of ['index.html', 'hub.css', 'hub.js']) fs.copyFileSync(path.join(SRC, f), path.join(OUT, f));
  fs.copyFileSync(require.resolve('@supabase/supabase-js/dist/umd/supabase.js'), path.join(OUT, 'vendor', 'supabase.js'));
  const pub = { url, key };
  fs.writeFileSync(path.join(OUT, 'config.js'), `window.SANCTUM_HUB = ${JSON.stringify(pub)};\n`);
  fs.writeFileSync(path.join(OUT, 'config.json'), JSON.stringify(pub) + '\n'); // Sanctum reads this to connect
  console.log(url ? `✓ Sanctum Hub for ${url}: ${path.relative(ROOT, OUT)}` : `✓ Sanctum Hub (not connected to a Supabase project yet): ${path.relative(ROOT, OUT)}`);
}

try {
  main();
} catch (e) {
  console.error('✗ ' + e.message);
  process.exit(1);
}
