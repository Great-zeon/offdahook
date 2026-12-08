const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = __dirname;
const dist = path.join(root, 'dist');
const build = spawnSync(process.execPath, ['scripts/build-site.js'], { cwd: root, encoding: 'utf8' });
assert.equal(build.status, 0, build.stderr || build.stdout);

const publicPages = fs.readdirSync(root).filter(file => file.endsWith('.html'));
for (const page of publicPages) {
  assert.ok(fs.existsSync(path.join(dist, page)), `Missing published page: ${page}`);
}

const forbiddenFiles = [
  'package.json',
  '.env.example',
  'schema.sql',
  'OFF_DA_HOOK_CORRECTED_DATABASE_SCHEMA.sql',
  'netlify.toml',
  'vercel.json',
  'test_checkout_api.js',
  'OFF_DA_HOOK_FINAL_PRODUCTION_READINESS_REPORT.md'
];
for (const file of forbiddenFiles) {
  assert.equal(fs.existsSync(path.join(dist, file)), false, `Internal file was published: ${file}`);
}
for (const directory of ['api', 'netlify', 'scripts']) {
  assert.equal(fs.existsSync(path.join(dist, directory)), false, `Internal directory was published: ${directory}`);
}

function assertAssetExists(reference, page) {
  const clean = reference.split(/[?#]/, 1)[0].replace(/^\/+/, '');
  if (!clean.startsWith('assets/')) return;
  assert.ok(fs.existsSync(path.join(dist, clean)), `Missing asset ${clean} referenced by ${page}`);
}

function assertLocalFileExists(reference, page) {
  const clean = reference.split(/[?#]/, 1)[0];
  if (!clean || clean.startsWith('/') || /^(?:https?:|\/\/|data:|mailto:|tel:|#)/i.test(clean)) return;
  if (/\.(?:html|css|js|xml|txt|ico)$/i.test(clean)) {
    assert.ok(fs.existsSync(path.join(dist, clean)), `Missing local file ${clean} referenced by ${page}`);
  }
}

const attributePattern = /\b(src|href|poster|content)\s*=\s*(["'])(.*?)\2/gi;
for (const page of publicPages) {
  const source = fs.readFileSync(path.join(dist, page), 'utf8');
  for (const match of source.matchAll(attributePattern)) {
    const attribute = match[1].toLowerCase();
    const value = match[3];
    if (attribute === 'content' && !/^(?:https?:|\/)?assets\//i.test(value)) continue;
    if (/^(?:https?:|\/\/|data:|mailto:|tel:|#)/i.test(value)) {
      const selfHosted = value.match(/^https?:\/\/(?:www\.)?offdahookhairsalon\.com\/(assets\/[^?#]+)/i);
      if (selfHosted) assertAssetExists(selfHosted[1], page);
      continue;
    }
    assertAssetExists(value, page);
    assertLocalFileExists(value, page);
  }

  for (const video of source.matchAll(/<video\b([^>]*)>/gi)) {
    assert.match(video[1], /\bpreload=["']none["']/i, `${page} video should not fetch media before playback`);
  }
}

const css = fs.readFileSync(path.join(dist, 'styles.css'), 'utf8');
for (const match of css.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)) {
  assertAssetExists(match[2], 'styles.css');
}

const mainSource = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
for (const match of mainSource.matchAll(/['"](assets\/shop\/[^'"]+)['"]/g)) {
  assert.ok(fs.existsSync(path.join(dist, match[1])), `Missing storefront product image: ${match[1]}`);
}

let bytes = 0;
function measure(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const current = path.join(directory, entry.name);
    if (entry.isDirectory()) measure(current);
    else bytes += fs.statSync(current).size;
  }
}
measure(dist);
assert.ok(bytes < 100 * 1024 * 1024, `Publish artifact is unexpectedly large: ${(bytes / 1024 / 1024).toFixed(1)} MiB`);

console.log(`PASS: ${publicPages.length} pages, local assets, source-file exclusions, and video preloads verified (${(bytes / 1024 / 1024).toFixed(1)} MiB).`);
