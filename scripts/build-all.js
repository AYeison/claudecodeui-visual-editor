// build-all.js - Build completo del plugin

const { execSync } = require('child_process');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');

async function buildAll() {
  console.log('🚀 Building claudecodeui-visual-editor plugin...\n');

  try {
    // 1. Build frontend
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    execSync('node scripts/build-frontend.js', {
      cwd: ROOT_DIR,
      stdio: 'inherit'
    });

    // 2. Build backend
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    execSync('node scripts/build-backend.js', {
      cwd: ROOT_DIR,
      stdio: 'inherit'
    });

    // 3. Build visual editor core
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    execSync('npm run build', {
      cwd: path.join(ROOT_DIR, 'visual-editor-core'),
      stdio: 'inherit'
    });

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

buildAll();