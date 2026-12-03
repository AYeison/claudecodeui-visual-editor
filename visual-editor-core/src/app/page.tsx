'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { Canvas } from '@/components/Canvas';
import { DeviceFrameSelector } from '@/components/DeviceFrameSelector';
import { HotReloadClient } from '@/components/HotReloadClient';
import { useIframeBridge } from '@/hooks/useIframeBridge';

export default function VisualEditorPage() {
  const [projectPath, setProjectPath] = useState<string>('');
  const [deviceFrame, setDeviceFrame] = useState<'mobile' | 'tablet' | 'desktop'>('mobile');
  const [components, setComponents] = useState<any[]>([]);
  const [selectedComponent, setSelectedComponent] = useState<any>(null);
  const [tokens, setTokens] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const canvasMethodsRef = useRef<{ reload: () => void; setDeviceFrame: (frame: 'mobile' | 'tablet' | 'desktop') => void; loadComponent: (componentName: string, props?: Record<string, any>) => Promise<void> } | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  // Extraer projectPath de query params
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const path = params.get('projectPath');
    if (path) {
      setProjectPath(path);
    }
  }, []);

  // Conectar WebSocket al backend
  useEffect(() => {
    if (!projectPath) return;

    const wsPort = 3100; // Puerto base + offset
    const ws = new WebSocket(`ws://localhost:${wsPort}?projectPath=${encodeURIComponent(projectPath)}`);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('Conectado al backend');
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        handleMessage(message);
      } catch (e) {
        console.error('Error parseando mensaje:', e);
      }
    };

    ws.onerror = (err) => {
      console.error('WS error:', err);
      setError('Error de conexión con el backend');
    };

    ws.onclose = () => {
      console.log('WS desconectado');
    };

    return () => {
      ws.close();
    };
  }, [projectPath]);

  const handleMessage = useCallback((message: any) => {
    switch (message.type) {
      case 'project:state':
        if (message.payload.context) {
          const ctx = message.payload.context;
          setComponents(ctx.components || []);
          setTokens(ctx.tokens || {});
          setLoading(false);
        }
        break;
      case 'component:selected':
        setSelectedComponent(message.payload.component);
        break;
      case 'hot-reload':
        // Recargar iframe
        if (iframeRef.current) {
          iframeRef.current.src = iframeRef.current.src;
        }
        break;
      case 'tokens:updated':
        setTokens(message.payload.tokens);
        break;
      case 'scan:complete':
        setComponents(message.components || []);
        setLoading(false);
        break;
      case 'error':
        setError(message.payload.message);
        break;
    }
  }, []);

  // Enviar mensaje al iframe
  const sendToIframe = useCallback((message: any) => {
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage(message, '*');
    }
  }, []);

  // Recibir mensajes del iframe
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;

      const message = event.data;
      if (!message?.type) return;

      switch (message.type) {
        case 'component:mounted':
        case 'element:selected':
        case 'props:changed':
        case 'style:changed':
          // Reenviar al backend
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify(message));
          }
          break;
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Cargar componente en iframe
  const loadComponent = useCallback(async (componentName: string, props: any = {}) => {
    if (!projectPath) return;

    try {
      const response = await fetch(`/api/render?projectPath=${encodeURIComponent(projectPath)}&component=${componentName}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ props }),
      });

      const html = await response.text();

      // Usar el método reload del canvas para recargar
      canvasMethodsRef.current?.reload();
      // El srcdoc se maneja internamente en Canvas
    } catch (err) {
      console.error('Error cargando componente:', err);
    }
  }, [projectPath]);

  // Seleccionar componente
  const handleComponentSelect = useCallback((component: any) => {
    setSelectedComponent(component);
    canvasMethodsRef.current?.loadComponent(component.name, component.previewProps);
  }, []);

  // Cambiar device frame
  const handleDeviceFrameChange = useCallback((frame: 'mobile' | 'tablet' | 'desktop') => {
    setDeviceFrame(frame);
    // Notificar al canvas via ref
    canvasMethodsRef.current?.setDeviceFrame(frame);
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="loading-spinner" />
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-gray-100 dark:bg-gray-900">
      {/* Toolbar */}
      <header className="h-14 border-b border-border bg-background/80 backdrop-blur-sm flex items-center justify-between px-4 z-10">
        <div className="flex items-center gap-4">
          <h1 className="text-lg font-semibold">Visual Editor</h1>
          <DeviceFrameSelector
            currentFrame={deviceFrame}
            onChange={handleDeviceFrameChange}
          />
        </div>
        <div className="flex items-center gap-2">
          {projectPath && (
            <span className="text-sm text-muted-foreground truncate max-w-[200px]">
              {projectPath.split('/').pop()}
            </span>
          )}
        </div>
      </header>

      {/* Main content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar - Component Palette */}
        <aside className="w-72 border-r border-border bg-background overflow-y-auto p-4 hidden lg:block">
          <h2 className="text-sm font-medium text-muted-foreground mb-3 uppercase tracking-wider">
            Componentes
          </h2>
          <div className="space-y-2">
            {components.map((comp) => (
              <button
                key={comp.name}
                onClick={() => handleComponentSelect(comp)}
                className={`w-full text-left p-3 rounded-lg border transition-colors ${
                  selectedComponent?.name === comp.name
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border hover:border-primary/50 hover:bg-accent'
                }`}
              >
                <div className="font-medium">{comp.displayName || comp.name}</div>
                <div className="text-xs text-muted-foreground">{comp.relativePath}</div>
                <div className="flex gap-1 mt-1">
                  {comp.variants?.slice(0, 3).map((v: any) => (
                    <span key={v.value} className="px-1.5 py-0.5 text-xs bg-muted rounded">{v.label}</span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        </aside>

        {/* Canvas */}
        <main className="flex-1 flex flex-col overflow-hidden relative">
          <Canvas
            ref={canvasMethodsRef}
            deviceFrame={deviceFrame}
            projectPath={projectPath}
            onComponentSelect={handleComponentSelect}
          />
        </main>

        {/* Inspector Sidebar */}
        <aside className="w-80 border-l border-border bg-background overflow-y-auto p-4 hidden xl:block">
          {selectedComponent ? (
            <ComponentInspector
              component={selectedComponent}
              tokens={tokens}
              onPropsChange={(props: Record<string, any>) => {
                sendToIframe({ type: 'updateProps', props });
                if (wsRef.current?.readyState === WebSocket.OPEN) {
                  wsRef.current.send(JSON.stringify({
                    type: 'props:changed',
                    projectPath,
                    payload: { component: selectedComponent.name, props },
                    timestamp: Date.now(),
                  }));
                }
              }}
            />
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              <p>Selecciona un componente para editar sus props</p>
            </div>
          )}
        </aside>
      </div>

      {/* Hot Reload Client */}
      <HotReloadClient />
    </div>
  );
}

// Componente Inspector
function ComponentInspector({ component, tokens, onPropsChange }: any) {
  const [props, setProps] = useState(component.previewProps || {});

  useEffect(() => {
    setProps(component.previewProps || {});
  }, [component]);

  const handlePropChange = (name: string, value: any) => {
    const newProps = { ...props, [name]: value };
    setProps(newProps);
    onPropsChange(newProps);
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-medium">{component.displayName || component.name}</h3>
        <p className="text-sm text-muted-foreground">{component.relativePath}</p>
      </div>

      {/* Variants */}
      {component.variants?.map((variant: any) => (
        <div key={variant.name} className="space-y-2">
          <label className="text-sm font-medium capitalize">{variant.name}</label>
          <div className="flex flex-wrap gap-1">
            {variant.options.map((opt: any) => (
              <button
                key={opt.value}
                onClick={() => handlePropChange(variant.name, opt.value)}
                className={`px-3 py-1.5 text-sm rounded-lg border transition-colors ${
                  props[variant.name] === opt.value
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'border-border hover:border-primary/50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      ))}

      {/* Props */}
      {component.props?.filter((p: any) => !['children', 'className'].includes(p.name)).map((prop: any) => (
        <div key={prop.name} className="space-y-1">
          <label className="text-sm font-medium capitalize">{prop.name}</label>
          <PropInput
            prop={prop}
            value={props[prop.name]}
            onChange={(v: any) => handlePropChange(prop.name, v)}
            tokens={tokens}
          />
        </div>
      ))}

      {/* Design Tokens Quick Access */}
      {tokens.colors?.length > 0 && (
        <div className="pt-4 border-t border-border">
          <h4 className="text-sm font-medium text-muted-foreground mb-2">Colores rápidos</h4>
          <div className="grid grid-cols-4 gap-1">
            {tokens.colors
              .filter((c: any) => c.category === 'primary' || c.category === 'secondary')
              .slice(0, 8)
              .map((color: any) => (
                <button
                  key={color.name}
                  onClick={() => handlePropChange('color', color.value)}
                  className="aspect-square rounded border-2 border-transparent hover:border-primary transition-colors"
                  style={{ backgroundColor: color.value }}
                  title={color.name}
                />
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

function PropInput({ prop, value, onChange, tokens }: any) {
  switch (prop.controlType) {
    case 'boolean':
      return (
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={!!value}
            onChange={(e) => onChange(e.target.checked)}
            className="w-4 h-4 rounded border-border text-primary focus:ring-primary"
          />
          <span className="text-sm">{value ? 'Activado' : 'Desactivado'}</span>
        </label>
      );
    case 'select':
      return (
        <select
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary"
        >
          <option value="">Seleccionar...</option>
          {prop.options?.map((opt: any) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      );
    case 'color':
      return (
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={value || '#3b82f6'}
            onChange={(e) => onChange(e.target.value)}
            className="w-8 h-8 rounded border border-border cursor-pointer"
          />
          <input
            type="text"
            value={value || ''}
            onChange={(e) => onChange(e.target.value)}
            className="flex-1 px-3 py-2 text-sm border border-border rounded-lg bg-background"
            placeholder="#hex or css var"
          />
        </div>
      );
    case 'number':
      return (
        <input
          type="number"
          value={value || ''}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary"
          placeholder={prop.default?.toString()}
        />
      );
    default:
      return (
        <input
          type="text"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary"
          placeholder={prop.default?.toString() || prop.type}
        />
      );
  }
}