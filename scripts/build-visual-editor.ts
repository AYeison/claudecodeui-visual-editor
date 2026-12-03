// build-visual-editor.ts - Build del visual editor core (Next.js)

import { execSync } from 'child_process';
import * as path from 'path';
import * as fs from 'fs/promises';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VISUAL_EDITOR_DIR = path.resolve(__dirname, '../../visual-editor-core');
const OUT_DIR = path.resolve(__dirname, '../dist/visual-editor-core');

async function buildVisualEditor() {
  console.log('🔨 Building visual editor core (Next.js)...');

  // Verificar que existe el directorio
  try {
    await fs.access(VISUAL_EDITOR_DIR);
  } catch {
    console.error('❌ visual-editor-core directory not found:', VISUAL_EDITOR_DIR);
    process.exit(1);
  }

  // Instalar dependencias si no existen
  const nodeModules = path.join(VISUAL_EDITOR_DIR, 'node_modules');
  try {
    await fs.access(nodeModules);
  } catch {
    console.log('📦 Installing visual editor core dependencies...');
    execSync('npm install', { cwd: VISUAL_EDITOR_DIR, stdio: 'inherit' });
  }

  // Build Next.js
  console.log('🏗️ Running next build...');
  execSync('npm run build', { cwd: VISUAL_EDITOR_DIR, stdio: 'inherit' });

  // Copiar build standalone a dist
  const standaloneDir = path.join(VISUAL_EDITOR_DIR, '.next', 'standalone');
  const staticDir = path.join(VISUAL_EDITOR_DIR, '.next', 'static');
  const publicDir = path.join(VISUAL_EDITOR_DIR, 'public');

  await fs.rm(OUT_DIR, { recursive: true, force: true });
  await fs.mkdir(OUT_DIR, { recursive: true });

  // Copiar standalone
  await copyRecursive(standaloneDir, OUT_DIR);

  // Copiar static
  await copyRecursive(staticDir, path.join(OUT_DIR, '.next', 'static'));

  // Copiar public
  await copyRecursive(publicDir, path.join(OUT_DIR, 'public'));

  console.log('✅ Visual editor core built to', OUT_DIR);
}

async function copyRecursive(src: string, dest: string): Promise<void> {
  try {
    await fs.access(src);
  } catch {
    console.warn(`⚠️ Source not found: ${src}`);
    return;
  }

  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });

  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      await copyRecursive(srcPath, destPath);
    } else {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

buildVisualEditor().catch((error) => {
  console.error('❌ Build failed:', error);
  process.exit(1);
});