// postinstall.js - Auto-build al instalar el plugin

const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs/promises');

const ROOT_DIR = path.resolve(__dirname, '..');

async function postInstall() {
  console.log('🔧 claudecodeui-visual-editor postinstall...');

  try {
    // Verificar si ya existe build completo
    const distFrontend = path.join(ROOT_DIR, 'dist', 'frontend', 'entry.js');
    const distBackend = path.join(ROOT_DIR, 'dist', 'backend', 'index.js');
    const distCore = path.join(ROOT_DIR, 'dist', 'visual-editor-core', 'server.js');

    const frontendExists = await fs.access(distFrontend).then(() => true).catch(() => false);
    const backendExists = await fs.access(distBackend).then(() => true).catch(() => false);
    const coreExists = await fs.access(distCore).then(() => true).catch(() => false);

    if (frontendExists && backendExists && coreExists) {
      console.log('✅ Build ya existe, saltando...');
      return;
    }

    console.log('🏗️ Building plugin...');
    execSync('npm run build', { cwd: ROOT_DIR, stdio: 'inherit' });

    // Copiar standalone de visual-editor-core
    const coreStandalone = path.join(ROOT_DIR, 'visual-editor-core', '.next', 'standalone');
    const coreStatic = path.join(ROOT_DIR, 'visual-editor-core', '.next', 'static');
    const distCoreDir = path.join(ROOT_DIR, 'dist', 'visual-editor-core');
    const distCoreStatic = path.join(distCoreDir, '.next', 'static');

    await fs.rm(distCoreDir, { recursive: true, force: true });
    await fs.mkdir(distCoreDir, { recursive: true });
    await fs.mkdir(distCoreStatic, { recursive: true });

    await copyRecursive(coreStandalone, distCoreDir);
    await copyRecursive(coreStatic, distCoreStatic);

    console.log('✅ Postinstall complete');
  } catch (error) {
    console.warn('⚠️ Postinstall build failed (puedes ejecutar `npm run build` manualmente):', error.message);
    // No fallar la instalación
  }
}

async function copyRecursive(src, dest) {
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

postInstall();