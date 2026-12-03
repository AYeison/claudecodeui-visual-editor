// build-backend.js - Build del backend Node.js

const { build } = require('esbuild');
const path = require('path');
const fs = require('fs/promises');

const SRC_DIR = path.resolve(__dirname, '../src/backend');
const OUT_DIR = path.resolve(__dirname, '../dist/backend');

async function buildBackend() {
  console.log('🔨 Building backend...');

  // Limpiar directorio de salida
  await fs.rm(OUT_DIR, { recursive: true, force: true });
  await fs.mkdir(OUT_DIR, { recursive: true });

  await build({
    entryPoints: [path.join(SRC_DIR, 'main.ts')],
    bundle: true,
    outfile: path.join(OUT_DIR, 'index.js'),
    format: 'esm',
    platform: 'node',
    target: 'node18',
    sourcemap: true,
    minify: true,
    treeShaking: true,
    external: [
      '@modelcontextprotocol/sdk',
      'ws',
      'chokidar',
      'ts-morph',
      'postcss',
      'postcss-value-parser',
      'glob',
      'portfinder',
      'tree-kill',
      'yaml',
      'zod',
    ],
    banner: {
      js: '#!/usr/bin/env node\n/* claudecodeui-visual-editor backend */',
    },
    define: {
      'process.env.NODE_ENV': '"production"',
    },
  });

  console.log('✅ Backend built to', OUT_DIR);
}

buildBackend().catch((err) => {
  console.error('❌ Backend build failed:', err);
  process.exit(1);
});