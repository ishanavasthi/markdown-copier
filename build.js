const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

const distDir = path.join(__dirname, 'dist');

async function build() {
  // Clean and create dist directory
  if (fs.existsSync(distDir)) {
    fs.rmSync(distDir, { recursive: true });
  }
  fs.mkdirSync(distDir, { recursive: true });

  // Bundle TypeScript entry points
  await esbuild.build({
    entryPoints: [
      path.join(__dirname, 'src', 'content.ts'),
      path.join(__dirname, 'src', 'background.ts'),
      path.join(__dirname, 'src', 'popup', 'popup.ts'),
    ],
    bundle: true,
    outdir: distDir,
    format: 'iife',
    platform: 'browser',
    target: 'chrome96',
    minify: true,
    sourcemap: true,
  });

  // Copy popup HTML & CSS
  const popupDist = path.join(distDir, 'popup');
  fs.mkdirSync(popupDist, { recursive: true });
  fs.copyFileSync(
    path.join(__dirname, 'src', 'popup', 'popup.html'),
    path.join(popupDist, 'popup.html')
  );
  fs.copyFileSync(
    path.join(__dirname, 'src', 'popup', 'popup.css'),
    path.join(popupDist, 'popup.css')
  );

  // Copy manifest
  fs.copyFileSync(
    path.join(__dirname, 'manifest.json'),
    path.join(distDir, 'manifest.json')
  );

  // Copy icons
  const iconsSrc = path.join(__dirname, 'icons');
  const iconsDest = path.join(distDir, 'icons');
  if (fs.existsSync(iconsSrc)) {
    fs.mkdirSync(iconsDest, { recursive: true });
    for (const file of fs.readdirSync(iconsSrc)) {
      fs.copyFileSync(path.join(iconsSrc, file), path.join(iconsDest, file));
    }
  }

  console.log('✅ Build complete: dist/');
}

build().catch(err => {
  console.error(err);
  process.exit(1);
});
