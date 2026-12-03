'use client';

import { useEffect, useState } from 'react';

export function HotReloadClient() {
  const [connected, setConnected] = useState(false);
  const [lastReload, setLastReload] = useState<Date | null>(null);

  useEffect(() => {
    // Conectar al WebSocket del backend para hot reload
    const ws = new WebSocket('ws://localhost:3100'); // Puerto base + 100

    ws.onopen = () => {
      setConnected(true);
      console.log('Hot reload WS connected');
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        if (message.type === 'hot-reload') {
          setLastReload(new Date());
          // Recargar la página completa o solo el iframe
          window.location.reload();
        }
      } catch (e) {
        console.error('Hot reload message error:', e);
      }
    };

    ws.onclose = () => {
      setConnected(false);
      // Reintentar conexión
      setTimeout(() => {
        window.location.reload();
      }, 3000);
    };

    ws.onerror = () => {
      setConnected(false);
    };

    return () => {
      ws.close();
    };
  }, []);

  // Solo mostrar indicador visual si se recargó recientemente
  if (!lastReload || Date.now() - lastReload.getTime() > 3000) {
    return null;
  }

  return (
    <div className="hot-reload-indicator">
      🔄 Recargado {lastReload.toLocaleTimeString()}
    </div>
  );
}