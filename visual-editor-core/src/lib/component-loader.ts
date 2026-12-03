// component-loader.ts - API client para renderizado de componentes (NO usa ts-morph)

import * as fs from 'fs/promises';
import * as path from 'path';

interface ComponentInfo {
  name: string;
  displayName: string;
  path: string;
  relativePath: string;
  props: any[];
  variants: any[];
  previewProps: Record<string, any>;
  category: string;
  description?: string;
}

// El visual-editor-core NO escanea componentes - eso lo hace el backend
// Este archivo solo proporciona funciones de renderizado y utilidades

export async function scanProjectComponents(projectPath: string): Promise<ComponentInfo[]> {
  // En el core, NO hacemos escaneo - delegamos al backend via API
  // Esta función es solo para compatibilidad, retorna array vacío
  // Los componentes reales vienen del backend via WebSocket/RPC
  return [];
}

export async function renderComponent(
  projectPath: string,
  componentName: string,
  props: Record<string, any> = {},
  deviceFrame: string = 'mobile'
): Promise<string> {
  // En el core, el renderizado se hace via API del backend
  // Esta función se llama desde las API routes
  throw new Error('renderComponent debe llamarse desde API route, no directamente');
}

// Funciones auxiliares para generar HTML de preview (usadas por API routes)
export function generateComponentHTML(
  sourceCode: string,
  component: ComponentInfo,
  props: Record<string, any>,
  deviceFrame: string
): string {
  const componentCode = extractComponentCode(sourceCode, component.name);

  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${component.displayName} Preview</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://unpkg.com/react@18/umd/react.production.min.js" crossorigin></script>
  <script src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js" crossorigin></script>
  <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: system-ui, -apple-system, sans-serif; min-height: 100vh; }
    #root { width: 100%; height: 100%; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script type="text/babel" data-presets="react,typescript">
    ${componentCode}

    // Renderizar
    const Component = typeof ${component.name} !== 'undefined' ? ${component.name} :
                      (typeof __COMPONENT__ !== 'undefined' ? __COMPONENT__ : null);

    if (Component) {
      const root = ReactDOM.createRoot(document.getElementById('root'));
      const mergedProps = { ...${JSON.stringify(component.previewProps)}, ...${JSON.stringify(props)} };
      root.render(React.createElement(Component, mergedProps));

      // Marcar para detección
      setTimeout(() => {
        const rootEl = document.getElementById('root');
        if (rootEl?.firstElementChild) {
          rootEl.firstElementChild.dataset.componentName = '${component.name}';
          rootEl.firstElementChild.dataset.componentPath = '${component.relativePath.replace(/\\/g, '/')}';
          rootEl.firstElementChild.dataset.componentDisplayName = '${component.displayName}';
          rootEl.firstElementChild.dataset.componentCategory = '${component.category}';
          rootEl.firstElementChild.dataset.componentProps = '${JSON.stringify({ ...component.previewProps, ...props }).replace(/'/g, "\\'")}';
        }
      }, 100);
    } else {
      document.getElementById('root').innerHTML = '<div style="padding: 16px; color: red;">Componente no encontrado: ${component.name}</div>';
    }
  </script>
  <script>
    // Detection script
    (function() {
      let hoveredElement = null;
      function getComponentInfo(element) {
        let current = element;
        while (current && current !== document.body) {
          if (current.dataset?.componentName) {
            return {
              componentName: current.dataset.componentName,
              componentPath: current.dataset.componentPath,
              props: JSON.parse(current.dataset.componentProps || '{}'),
              displayName: current.dataset.componentDisplayName,
              category: current.dataset.componentCategory,
            };
          }
          current = current.parentElement;
        }
        return null;
      }
      function getBounds(element) {
        const rect = element.getBoundingClientRect();
        const containerRect = document.body.getBoundingClientRect();
        return { x: rect.left - containerRect.left, y: rect.top - containerRect.top, width: rect.width, height: rect.height };
      }
      function sendMessage(type, payload) { parent.postMessage({ type, payload }, '*'); }
      document.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        const info = getComponentInfo(e.target);
        if (info) sendMessage('element:selected', { component: info, bounds: getBounds(e.target) });
      }, true);
      document.addEventListener('mouseover', (e) => {
        const info = getComponentInfo(e.target);
        if (info && e.target !== hoveredElement) {
          hoveredElement = e.target; sendMessage('element:hovered', { bounds: getBounds(hoveredElement) });
        }
      }, true);
      document.addEventListener('mouseout', (e) => {
        if (e.target === hoveredElement) { hoveredElement = null; sendMessage('element:hovered', { bounds: null }); }
      }, true);
      sendMessage('component:mounted', { timestamp: Date.now() });
    })();
  </script>
</body>
</html>
  `;
}

function extractComponentCode(sourceCode: string, componentName: string): string {
  // Extraer el componente específico del archivo
  if (sourceCode.length < 10000) return sourceCode;

  const lines = sourceCode.split('\n');
  let startLine = -1;
  let found = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes(`export default`) && (line.includes(componentName) || line.includes('function') || line.includes('=>'))) {
      startLine = i;
      found = true;
      break;
    }
    if (line.includes(`export const ${componentName}`) || line.includes(`export function ${componentName}`)) {
      startLine = i;
      found = true;
      break;
    }
  }

  if (!found) return sourceCode;
  return lines.slice(startLine).join('\n');
}