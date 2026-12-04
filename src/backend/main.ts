// Main Entry Point - Auto-inicio si se ejecuta directamente

import { VisualEditorBackend, VISUAL_EDITOR_CORE_PATH } from './index';
import * as path from 'path';

async function main() {
  const backend = new VisualEditorBackend({
    projects: process.env.PROJECTS?.split(',').filter(Boolean) || [],
    defaultPort: parseInt(process.env.PORT || '4500'),
    deviceFrames: (process.env.DEVICE_FRAMES || 'mobile,tablet,desktop').split(','),
    autoScan: process.env.AUTO_SCAN !== 'false',
    tokenSources: (process.env.TOKEN_SOURCES || 'tailwind,css-vars,theme-json,shadcn').split(','),
  });

  await backend.start();
}

// Verificar si es el módulo principal (ESM)
const isMainModule = import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`;

if (isMainModule) {
  main().catch((error) => {
    console.error('Error starting backend:', error);
    process.exit(1);
  });
}