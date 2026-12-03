'use client';

import { useRef, useEffect, useState, forwardRef, useImperativeHandle } from 'react';
import { DeviceFrame } from './DeviceFrame';
import { ElementHighlighter } from './ElementHighlighter';

interface CanvasProps {
  deviceFrame: 'mobile' | 'tablet' | 'desktop';
  projectPath: string;
  onComponentSelect?: (component: any) => void;
  // Ref separado para métodos imperativos
  canvasRef?: React.MutableRefObject<CanvasMethods | null>;
}

interface CanvasMethods {
  reload: () => void;
  setDeviceFrame: (frame: 'mobile' | 'tablet' | 'desktop') => void;
  loadComponent: (componentName: string, props?: Record<string, any>) => Promise<void>;
}

export const Canvas = forwardRef<CanvasMethods, CanvasProps>(({ deviceFrame, projectPath, onComponentSelect, canvasRef }, ref) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const highlighterRef = useRef<HTMLDivElement>(null);

  useImperativeHandle(ref, () => ({
    reload: () => {
      if (iframeRef.current) {
        iframeRef.current.src = iframeRef.current.src;
      }
    },
    setDeviceFrame: (frame: 'mobile' | 'tablet' | 'desktop') => {
      if (iframeRef.current?.contentWindow) {
        iframeRef.current.contentWindow.postMessage({ type: 'setDeviceFrame', frame }, '*');
      }
    },
    loadComponent: async (componentName: string, props: Record<string, any> = {}) => {
      if (!projectPath) return;
      try {
        setLoading(true);
        const response = await fetch(`/api/render?projectPath=${encodeURIComponent(projectPath)}&component=${componentName}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ props, deviceFrame }),
        });
        const html = await response.text();
        if (iframeRef.current) {
          iframeRef.current.srcdoc = html;
        }
      } catch (err) {
        console.error('Error cargando componente:', err);
        setError(`Error cargando ${componentName}`);
      } finally {
        setLoading(false);
      }
    },
  }));

  // Cargar componente inicial
  useEffect(() => {
    loadDefaultComponent();
  }, [projectPath]);

  const loadDefaultComponent = async () => {
    if (!projectPath) return;

    try {
      setLoading(true);
      const response = await fetch(`/api/components?projectPath=${encodeURIComponent(projectPath)}`);
      const data = await response.json();

      if (data.components?.length > 0) {
        // Cargar el primer componente
        const firstComp = data.components[0];
        await loadComponent(firstComp.name, firstComp.previewProps || {});
      }
    } catch (err) {
      console.error('Error cargando componentes:', err);
      setError('No se pudieron cargar los componentes');
    } finally {
      setLoading(false);
    }
  };

  const loadComponent = async (componentName: string, props: any = {}) => {
    if (!projectPath) return;

    try {
      setLoading(true);
      const response = await fetch(`/api/render?projectPath=${encodeURIComponent(projectPath)}&component=${componentName}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ props, deviceFrame }),
      });

      const html = await response.text();

      if (iframeRef.current) {
        iframeRef.current.srcdoc = html;
      }
    } catch (err) {
      console.error('Error cargando componente:', err);
      setError(`Error cargando ${componentName}`);
    } finally {
      setLoading(false);
    }
  };

  // Escuchar mensajes del iframe
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;

      const message = event.data;
      if (!message?.type) return;

      switch (message.type) {
        case 'component:mounted':
          setLoading(false);
          break;
        case 'element:selected':
          if (onComponentSelect && message.payload.component) {
            onComponentSelect(message.payload.component);
          }
          // Mostrar highlighter
          if (highlighterRef.current && message.payload.bounds) {
            const bounds = message.payload.bounds;
            highlighterRef.current.style.cssText = `
              left: ${bounds.x}px;
              top: ${bounds.y}px;
              width: ${bounds.width}px;
              height: ${bounds.height}px;
              display: block;
            `;
          }
          break;
        case 'element:hovered':
          if (highlighterRef.current && message.payload.bounds) {
            const bounds = message.payload.bounds;
            highlighterRef.current.style.cssText = `
              left: ${bounds.x}px;
              top: ${bounds.y}px;
              width: ${bounds.width}px;
              height: ${bounds.height}px;
              display: block;
              border-color: rgba(59, 130, 246, 0.8);
            `;
          }
          break;
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onComponentSelect]);

  // Exponer función para cargar componente desde el padre
  useEffect(() => {
    (window as any).__loadComponent = loadComponent;
  }, [loadComponent]);

  const frameConfig = {
    mobile: { width: 375, height: 667, className: 'device-frame-mobile' },
    tablet: { width: 768, height: 1024, className: 'device-frame-tablet' },
    desktop: { width: 1440, height: 900, className: 'device-frame-desktop' },
  }[deviceFrame];

  return (
    <div className="flex-1 flex items-center justify-center p-4 overflow-auto bg-gray-100 dark:bg-gray-900 relative">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/80 backdrop-blur-sm z-10">
          <div className="loading-spinner" />
        </div>
      )}

      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/80 backdrop-blur-sm z-10 p-4 text-center">
          <div className="text-destructive">
            <p className="font-medium">Error</p>
            <p className="text-sm text-muted-foreground">{error}</p>
          </div>
        </div>
      )}

      <DeviceFrame
        deviceFrame={deviceFrame}
        className={`canvas-device-frame ${frameConfig.className}`}
      >
        <iframe
          ref={iframeRef}
          className="responsive-iframe w-full h-full"
          sandbox="allow-scripts allow-same-origin allow-forms allow-pointer-lock"
          style={{ width: '100%', height: '100%' }}
        />
      </DeviceFrame>

      {/* Element Highlighter Overlay */}
      <div
        ref={highlighterRef}
        className="element-highlight hidden"
        style={{ display: 'none', pointerEvents: 'none' }}
      />
    </div>
  );
});

Canvas.displayName = 'Canvas';