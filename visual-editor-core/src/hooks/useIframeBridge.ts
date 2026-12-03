// useIframeBridge - Hook para comunicación con iframe

import { useEffect, useRef, useCallback } from 'react';

interface UseIframeSyncReturn {
  sendToIframe: (message: any) => void;
  onIframeMessage: (type: string, handler: (payload: any) => void) => () => void;
}

export function useIframeBridge(iframeRef: React.RefObject<HTMLIFrameElement>): UseIframeSyncReturn {
  const handlersRef = useRef<Map<string, Set<(payload: any) => void>>>(new Map());

  // Enviar mensaje al iframe
  const sendToIframe = useCallback((message: any) => {
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage(message, '*');
    }
  }, [iframeRef]);

  // Registrar handler para mensajes del iframe
  const onIframeMessage = useCallback((type: string, handler: (payload: any) => void) => {
    if (!handlersRef.current.has(type)) {
      handlersRef.current.set(type, new Set());
    }
    handlersRef.current.get(type)!.add(handler);

    return () => {
      handlersRef.current.get(type)?.delete(handler);
    };
  }, []);

  // Listener global
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      // Verificar que viene de nuestro iframe
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) {
        return;
      }

      const message = event.data;
      if (!message?.type) return;

      const handlers = handlersRef.current.get(message.type) || [];
      handlers.forEach(handler => {
        try {
          handler(message.payload);
        } catch (error) {
          console.error(`Error en handler iframe ${message.type}:`, error);
        }
      });
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [iframeRef]);

  return {
    sendToIframe,
    onIframeMessage,
  };
}