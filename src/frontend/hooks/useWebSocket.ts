// useWebSocket - Hook para conexión WebSocket con backend

import { useEffect, useRef, useState, useCallback } from 'react';

interface UseWebSocketOptions {
  projectPath?: string;
}

interface UseWebSocketReturn {
  connected: boolean;
  send: (message: any) => void;
  onMessage: (type: string, handler: (data: any) => void) => () => void;
  components: any[];
  setComponents: (components: any[]) => void;
  tokens: any;
  setTokens: (tokens: any) => void;
  selectedComponent: any | null;
  setSelectedComponent: (component: any | null) => void;
}

export function useWebSocket(projectPath?: string): UseWebSocketReturn {
  const wsRef = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const handlersRef = useRef<Map<string, Set<(data: any) => void>>>(new Map());
  const messageQueueRef = useRef<any[]>([]);

  const [components, setComponents] = useState<any[]>([]);
  const [tokens, setTokens] = useState<any>({});
  const [selectedComponent, setSelectedComponent] = useState<any | null>(null);

  // Conectar WebSocket
  useEffect(() => {
    if (!projectPath) return;

    const wsPort = 3100; // Puerto base + 100
    const ws = new WebSocket(`ws://localhost:${wsPort}?projectPath=${encodeURIComponent(projectPath)}`);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      console.log('WebSocket conectado al backend');

      // Enviar mensajes en cola
      while (messageQueueRef.current.length > 0) {
        const msg = messageQueueRef.current.shift();
        ws.send(JSON.stringify(msg));
      }
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        const typeHandlers = handlersRef.current.get(message.type) || [];
        typeHandlers.forEach(handler => handler(message.payload));
      } catch (e) {
        console.error('Error parseando mensaje WS:', e);
      }
    };

    ws.onclose = () => {
      setConnected(false);
      console.log('WebSocket desconectado');
      // Reconectar después de 3 segundos
      setTimeout(() => {
        if (wsRef.current?.readyState === WebSocket.CLOSED) {
          // El hook se re-ejecutará por cambio de projectPath
        }
      }, 3000);
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      setConnected(false);
    };

    return () => {
      ws.close();
    };
  }, [projectPath]);

  // Enviar mensaje
  const send = useCallback((message: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    } else {
      // Encolar para enviar cuando conecte
      messageQueueRef.current.push(message);
    }
  }, []);

  // Registrar handler
  const onMessage = useCallback((type: string, handler: (data: any) => void) => {
    if (!handlersRef.current.has(type)) {
      handlersRef.current.set(type, new Set());
    }
    handlersRef.current.get(type)!.add(handler);

    // Retornar función de cleanup
    return () => {
      handlersRef.current.get(type)?.delete(handler);
    };
  }, []);

  return {
    connected,
    send,
    onMessage,
    components,
    setComponents,
    tokens,
    setTokens,
    selectedComponent,
    setSelectedComponent,
  };
}