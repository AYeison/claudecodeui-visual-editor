// Frontend Entry Point - Plugin Tab para ClaudecodeUI

import React from 'react';
import { createRoot } from 'react-dom/client';
import { VisualEditorTab } from './VisualEditorTab';

// Estilos globales para el plugin
const style = document.createElement('style');
style.textContent = `
  .visual-editor-plugin {
    height: 100%;
    display: flex;
    flex-direction: column;
    background: var(--vscode-editor-background, #1e1e1e);
    color: var(--vscode-editor-foreground, #d4d4d4);
    font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif);
    font-size: var(--vscode-font-size, 13px);
  }

  .visual-editor-plugin * {
    box-sizing: border-box;
  }
`;
document.head.appendChild(style);

// Montar en el contenedor proporcionado por ClaudecodeUI
export function activate(container: HTMLElement) {
  const root = createRoot(container);
  root.render(
    <div className="visual-editor-plugin">
      <VisualEditorTab />
    </div>
  );

  return {
    dispose: () => {
      root.unmount();
      style.remove();
    }
  };
}

// Para compatibilidad con ClaudecodeUI plugin system
if (typeof window !== 'undefined') {
  (window as any).visualEditorPlugin = { activate };
}