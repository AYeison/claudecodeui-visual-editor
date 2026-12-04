// build-all.js - Build completo del plugin

const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs/promises');

const ROOT_DIR = path.resolve(__dirname, '..');

async function buildAll() {
  console.log('🚀 Building claudecodeui-visual-editor plugin...\n');

  try {
    // 1. Build frontend
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    execSync('node scripts/build-frontend.cjs', {
      cwd: ROOT_DIR,
      stdio: 'inherit'
    });

    // 2. Build backend
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    execSync('node scripts/build-backend.cjs', {
      cwd: ROOT_DIR,
      stdio: 'inherit'
    });

    // 3. Build visual editor core
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    execSync('npm run build', {
      cwd: path.join(ROOT_DIR, 'visual-editor-core'),
      stdio: 'inherit'
    });

    // 4. Copiar standalone a dist
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📦 Copiando visual-editor-core standalone a dist...');
    await copyVisualEditorCore();

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ Plugin built successfully!');
    console.log('📦 Output: dist/');
    console.log('   ├── frontend/entry.js (ClaudecodeUI plugin)');
    console.log('   ├── backend/index.js (Node.js server)');
    console.log('   └── visual-editor-core/ (Next.js standalone)');

  } catch (error) {
    console.error('\n❌ Build failed:', error.message);
    process.exit(1);
  }
}

async function copyVisualEditorCore() {
  const coreStandalone = path.join(ROOT_DIR, 'visual-editor-core', '.next', 'standalone');
  const coreStatic = path.join(ROOT_DIR, 'visual-editor-core', '.next', 'static');
  const distCoreDir = path.join(ROOT_DIR, 'dist', 'visual-editor-core');
  const distCoreStatic = path.join(distCoreDir, '.next', 'static');

  await fs.rm(distCoreDir, { recursive: true, force: true });
  await fs.mkdir(distCoreDir, { recursive: true });
  await fs.mkdir(distCoreStatic, { recursive: true });

  await copyRecursive(coreStandalone, distCoreDir);
  await copyRecursive(coreStatic, distCoreStatic);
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

buildAll();