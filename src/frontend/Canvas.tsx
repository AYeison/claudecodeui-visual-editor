// Canvas - Iframe canvas con device frames

import { useRef, useEffect, useState, useCallback } from 'react';
import { DeviceFrame } from './DeviceFrame';
import { useIframeSync } from './hooks/useIframeSync';

interface CanvasProps {
  projectPath: string | undefined;
  selectedComponent: any;
  onComponentSelect: (component: any) => void;
  sidebarOpen: string | null;
  onSidebarToggle: (sidebar: string | null) => void;
}

export function Canvas({ projectPath, selectedComponent, onComponentSelect, sidebarOpen, onSidebarToggle }: CanvasProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deviceFrame, setDeviceFrame] = useState<'mobile' | 'tablet' | 'desktop'>('mobile');

  const { sendToIframe, onIframeMessage } = useIframeSync(iframeRef);

  // Cargar componente cuando se selecciona
  useEffect(() => {
    if (selectedComponent && projectPath) {
      loadComponent(selectedComponent.name, selectedComponent.previewProps);
    }
  }, [selectedComponent, projectPath]);

  // Cambiar device frame
  const handleDeviceFrameChange = useCallback((frame: 'mobile' | 'tablet' | 'desktop') => {
    setDeviceFrame(frame);
    sendToIframe({ type: 'setDeviceFrame', frame });
  }, [sendToIframe]);

  // Recibir mensajes del iframe
  useEffect(() => {
    const unsub = onIframeMessage('element:selected', (payload: any) => {
      if (payload.component) {
        onComponentSelect(payload.component);
        onSidebarToggle('inspector');
      }
    });
    return unsub;
  }, [onIframeMessage, onComponentSelect, onSidebarToggle]);

  useEffect(() => {
    const unsub = onIframeMessage('component:mounted', () => {
      setLoading(false);
    });
    return unsub;
  }, [onIframeMessage]);

  const loadComponent = async (componentName: string, props: any = {}) => {
    if (!projectPath) return;

    try {
      setLoading(true);
      setError(null);

      // Obtener HTML del backend via API
      const response = await fetch(`/api/plugins/visual-editor/render?projectPath=${encodeURIComponent(projectPath)}&component=${componentName}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ props, deviceFrame }),
      });

      if (!response.ok) throw new Error('Error cargando componente');

      const html = await response.text();

      if (iframeRef.current) {
        iframeRef.current.srcdoc = html;
      }
    } catch (err) {
      console.error('Error cargando componente:', err);
      setError(err instanceof Error ? err.message : 'Error desconocido');
      setLoading(false);
    }
  };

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
            <button
              onClick={() => selectedComponent && loadComponent(selectedComponent.name, selectedComponent.previewProps)}
              className="mt-2 px-3 py-1 text-sm bg-primary text-primary-foreground rounded hover:bg-primary/90"
            >
              Reintentar
            </button>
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
    </div>
  );
}