// postinstall.ts - Auto-build al instalar el plugin

import { execSync } from 'child_process';
import * as path from 'path';
import { fileURLToPath } from 'url';
import * as fs from 'fs/promises';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

async function postInstall() {
  console.log('🔧 claudecodeui-visual-editor postinstall...');

  try {
    // Verificar si ya existe build
    const distFrontend = path.join(ROOT_DIR, 'dist', 'frontend', 'entry.js');
    const distBackend = path.join(ROOT_DIR, 'dist', 'backend', 'index.js');

    const frontendExists = await fs.access(distFrontend).then(() => true).catch(() => false);
    const backendExists = await fs.access(distBackend).then(() => true).catch(() => false);

    if (frontendExists && backendExists) {
      console.log('✅ Build ya existe, saltando...');
      return;
    }

    console.log('🏗️ Building plugin...');
    execSync('npm run build', { cwd: ROOT_DIR, stdio: 'inherit' });

    console.log('✅ Postinstall complete');
  } catch (error) {
    console.warn('⚠️ Postinstall build failed (puedes ejecutar `npm run build` manualmente):', error);
    // No fallar la instalación
  }
}

postInstall();