// build-frontend.js - Build del frontend React para ClaudecodeUI

const { build } = require('esbuild');
const path = require('path');
const fs = require('fs/promises');

const SRC_DIR = path.resolve(__dirname, '../src/frontend');
const OUT_DIR = path.resolve(__dirname, '../dist/frontend');

async function buildFrontend() {
  console.log('🔨 Building frontend...');

  // Limpiar directorio de salida
  await fs.rm(OUT_DIR, { recursive: true, force: true });
  await fs.mkdir(OUT_DIR, { recursive: true });

  await build({
    entryPoints: [path.join(SRC_DIR, 'entry.tsx')],
    bundle: true,
    outfile: path.join(OUT_DIR, 'entry.js'),
    format: 'iife', // ClaudecodeUI espera IIFE
    globalName: 'visualEditorPlugin',
    platform: 'browser',
    target: 'es2020',
    sourcemap: true,
    minify: true,
    treeShaking: true,
    external: ['react', 'react-dom'], // ClaudecodeUI provee React
    loader: {
      '.tsx': 'tsx',
      '.ts': 'ts',
      '.css': 'css',
    },
    define: {
      'process.env.NODE_ENV': '"production"',
    },
    banner: {
      js: '/* claudecodeui-visual-editor plugin */',
    },
  });

  // Copiar manifest.json al dist
  const manifestPath = path.resolve(__dirname, '..', 'manifest.json');
  await fs.copyFile(manifestPath, path.join(OUT_DIR, 'manifest.json'));

  console.log('✅ Frontend built to', OUT_DIR);
}

buildFrontend().catch((err) => {
  console.error('❌ Frontend build failed:', err);
  process.exit(1);
});