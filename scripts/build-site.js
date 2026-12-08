const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dist');
const pages = fs.readdirSync(root)
  .filter(file => file.toLowerCase().endsWith('.html'));
const publicFiles = [
  ...pages,
  'styles.css',
  'main.js',
  'sw.js',
  '_headers',
  'favicon.ico',
  'robots.txt',
  'sitemap.xml',
  'sitemap-images.xml'
].map(file => path.join(root, file)).filter(file => fs.existsSync(file));

const referenceSources = [
  ...publicFiles,
  path.join(root, 'schema.sql'),
  path.join(root, 'OFF_DA_HOOK_CORRECTED_DATABASE_SCHEMA.sql'),
  path.join(root, 'assets/shop/products.json')
].filter(file => fs.existsSync(file));

function copyFile(source, relativePath) {
  const destination = path.resolve(output, relativePath);
  if (!destination.startsWith(`${output}${path.sep}`)) {
    throw new Error(`Refusing to copy outside the publish directory: ${relativePath}`);
  }
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

function copyDirectory(sourceDirectory, relativeDirectory, options = {}) {
  if (!fs.existsSync(sourceDirectory)) return;
  for (const entry of fs.readdirSync(sourceDirectory, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    const source = path.join(sourceDirectory, entry.name);
    const relative = path.posix.join(relativeDirectory, entry.name);
    if (entry.isDirectory()) {
      copyDirectory(source, relative, options);
    } else if (entry.isFile() && !(options.excludeJson && entry.name.toLowerCase().endsWith('.json'))) {
      copyFile(source, relative);
    }
  }
}

function collectReferencedAssets() {
  const references = new Set();
  const pattern = /(?:https?:\/\/[^\s"'<>]+\/)?\/?(assets\/[A-Za-z0-9_.~/%+-]+\.(?:avif|gif|jpe?g|png|svg|webp|mp4|webm|json|woff2?|ttf|ico))/gi;

  for (const source of referenceSources) {
    const text = fs.readFileSync(source, 'utf8');
    for (const match of text.matchAll(pattern)) {
      const reference = match[1].replace(/[?#].*$/, '').replace(/^\/+/, '');
      const normalized = path.posix.normalize(reference);
      if (normalized.startsWith('assets/') && !normalized.split('/').includes('..')) {
        const absolutePath = path.join(root, normalized);
        if (fs.existsSync(absolutePath) && fs.statSync(absolutePath).isFile()) {
          references.add(normalized);
        }
      }
    }
  }
  return references;
}

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });

for (const file of publicFiles) {
  copyFile(file, path.basename(file));
}

for (const asset of collectReferencedAssets()) {
  copyFile(path.join(root, asset), asset);
}

// Keep all salon product media available to products created from the dashboard.
copyDirectory(path.join(root, 'assets/shop'), 'assets/shop', { excludeJson: true });

let fileCount = 0;
let totalBytes = 0;
function measure(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const current = path.join(directory, entry.name);
    if (entry.isDirectory()) measure(current);
    else if (entry.isFile()) {
      fileCount += 1;
      totalBytes += fs.statSync(current).size;
    }
  }
}
measure(output);
console.log(`Built ${fileCount} public files (${(totalBytes / 1024 / 1024).toFixed(1)} MiB) into dist/.`);
