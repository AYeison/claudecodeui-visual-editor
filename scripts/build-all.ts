// build-all.ts - Build completo del plugin

import { execSync } from 'child_process';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function buildAll() {
  console.log('🚀 Building claudecodeui-visual-editor plugin...\n');

  try {
    // 1. Build frontend
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    execSync('npx tsx scripts/build-frontend.ts', {
      cwd: path.resolve(__dirname, '..'),
      stdio: 'inherit'
    });

    // 2. Build backend
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    execSync('npx tsx scripts/build-backend.ts', {
      cwd: path.resolve(__dirname, '..'),
      stdio: 'inherit'
    });

    // 3. Build visual editor core
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    execSync('npx tsx scripts/build-visual-editor.ts', {
      cwd: path.resolve(__dirname, '..'),
      stdio: 'inherit'
    });

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ Plugin built successfully!');
    console.log('📦 Output: dist/');
    console.log('   ├── frontend/entry.js (ClaudecodeUI plugin)');
    console.log('   ├── backend/index.js (Node.js server)');
    console.log('   └── visual-editor-core/ (Next.js standalone)');

  } catch (error) {
    console.error('\n❌ Build failed:', error);
    process.exit(1);
  }
}

buildAll();