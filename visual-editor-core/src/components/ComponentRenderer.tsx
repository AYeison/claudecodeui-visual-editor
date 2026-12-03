'use client';

import React, { useEffect, useRef, useState } from 'react';

interface ComponentRendererProps {
  componentCode: string;
  props: Record<string, any>;
  deviceFrame: 'mobile' | 'tablet' | 'desktop';
  onElementSelect?: (component: any, bounds: DOMRect) => void;
  onElementHover?: (bounds: DOMRect) => void;
}

export function ComponentRenderer({
  componentCode,
  props,
  deviceFrame,
  onElementSelect,
  onElementHover
}: ComponentRendererProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const componentRef = useRef<any>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    // Crear un contenedor aislado para el componente
    const container = containerRef.current;
    container.innerHTML = '';

    try {
      // Evaluar el código del componente
      // En producción, esto se haría del lado del servidor
      const Component = evalComponentCode(componentCode);
      if (!Component) {
        throw new Error('No se pudo evaluar el componente');
      }

      // Renderizar con React
      const root = createReactRoot(container);
      const element = React.createElement(Component, props);
      root.render(element);

      componentRef.current = Component;

      // Configurar detección de elementos para hover/click
      setupElementDetection(container);

    } catch (err) {
      console.error('Error renderizando componente:', err);
      setError(err instanceof Error ? err.message : 'Error desconocido');
      container.innerHTML = `
        <div style="padding: 16px; color: red; font-family: monospace;">
          <strong>Error renderizando componente:</strong><br/>
          ${err instanceof Error ? err.message : String(err)}
        </div>
      `;
    }
  }, [componentCode, props, deviceFrame]);

  const evalComponentCode = (code: string): any => {
    // En el iframe, el código ya viene como módulo evaluado
    // Aquí solo retornamos el componente exportado
    try {
      // El código se inyecta como script, buscar export default
      const moduleExports = (window as any).__COMPONENT_EXPORTS__;
      if (moduleExports?.default) return moduleExports.default;
      if (moduleExports) return Object.values(moduleExports)[0];
    } catch {}
    return null;
  };

  const createReactRoot = (container: HTMLElement): any => {
    // Usar createRoot de React 18
    if ((window as any).ReactDOM?.createRoot) {
      return (window as any).ReactDOM.createRoot(container);
    }
    // Fallback para React 17
    return {
      render: (element: any) => (window as any).ReactDOM.render(element, container),
      unmount: () => (window as any).ReactDOM.unmountComponentAtNode(container),
    };
  };

  const setupElementDetection = (container: HTMLElement) => {
    // Inyectar script de detección en el iframe
    const script = document.createElement('script');
    script.textContent = `
      (function() {
        let selectedElement = null;
        let hoveredElement = null;

        function getComponentInfo(element) {
          // Buscar data attributes que identifiquen el componente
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
          return {
            x: rect.left - containerRect.left,
            y: rect.top - containerRect.top,
            width: rect.width,
            height: rect.height,
          };
        }

        function sendMessage(type, payload) {
          parent.postMessage({ type, payload }, '*');
        }

        // Click para seleccionar
        document.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();

          const info = getComponentInfo(e.target as Element);
          if (info) {
            sendMessage('element:selected', { component: info, bounds: getBounds(e.target as Element) });
          }
        }, true);

        // Hover
        document.addEventListener('mouseover', (e) => {
          const info = getComponentInfo(e.target as Element);
          if (info && e.target !== hoveredElement) {
            hoveredElement = e.target as Element;
            sendMessage('element:hovered', { bounds: getBounds(hoveredElement) });
          }
        }, true);

        document.addEventListener('mouseout', (e) => {
          if (e.target === hoveredElement) {
            hoveredElement = null;
            sendMessage('element:hovered', { bounds: null });
          }
        }, true);

        // Notificar que el componente se montó
        sendMessage('component:mounted', { timestamp: Date.now() });
      })();
    `;
    container.appendChild(script);
  };

  if (error) {
    return (
      <div className="flex items-center justify-center h-full p-4 text-center text-destructive">
        <pre className="text-sm whitespace-pre-wrap">{error}</pre>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-full"
      data-testid="component-renderer"
    />
  );
}

// Para uso en el iframe (server-side)
export function createComponentRendererHTML(componentCode: string, props: Record<string, any>, deviceFrame: string): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <script src="https://unpkg.com/react@18/umd/react.production.min.js" crossorigin></script>
  <script src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js" crossorigin></script>
  <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
  <script src="https://cdn.tailwindcss.com"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: system-ui, -apple-system, sans-serif; }
    #root { width: 100%; height: 100%; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script type="text/babel" data-presets="react,typescript">
    ${componentCode}

    // Renderizar
    const Component = typeof __COMPONENT__ !== 'undefined' ? __COMPONENT__ : (typeof Component !== 'undefined' ? Component : null);
    if (Component) {
      const root = ReactDOM.createRoot(document.getElementById('root'));
      root.render(React.createElement(Component, ${JSON.stringify(props)}));

      // Marcar elemento raíz para detección
      setTimeout(() => {
        const rootEl = document.getElementById('root');
        if (rootEl?.firstElementChild) {
          rootEl.firstElementChild.dataset.componentName = Component.displayName || Component.name || 'Component';
          rootEl.firstElementChild.dataset.componentProps = '${JSON.stringify(props).replace(/'/g, "\\'")}';
        }
      }, 100);
    }
  </script>
  <script>
    // Detection script (same as above)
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