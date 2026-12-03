// iframe-bridge.ts - Comunicación bidireccional iframe ↔ parent

type MessageHandler = (data: any, origin: string) => void;

interface IframeMessage {
  type: string;
  payload: any;
  timestamp: number;
}

export class IframeBridge {
  private handlers = new Map<string, MessageHandler[]>();
  private targetOrigin: string;
  private iframe: HTMLIFrameElement | null = null;

  constructor(targetOrigin: string = '*') {
    this.targetOrigin = targetOrigin;
    this.setupListener();
  }

  setIframe(iframe: HTMLIFrameElement): void {
    this.iframe = iframe;
  }

  private setupListener(): void {
    window.addEventListener('message', (event) => {
      // Verificar origen si no es '*'
      if (this.targetOrigin !== '*' && event.origin !== this.targetOrigin) {
        return;
      }

      const message = event.data as IframeMessage;
      if (!message?.type) return;

      const handlers = this.handlers.get(message.type) || [];
      for (const handler of handlers) {
        try {
          handler(message.payload, event.origin);
        } catch (error) {
          console.error(`Error en handler ${message.type}:`, error);
        }
      }
    });
  }

  // Registrar handler para un tipo de mensaje
  on(type: string, handler: MessageHandler): () => void {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, []);
    }
    this.handlers.get(type)!.push(handler);

    // Retornar función de cleanup
    return () => {
      const handlers = this.handlers.get(type) || [];
      const index = handlers.indexOf(handler);
      if (index > -1) handlers.splice(index, 1);
    };
  }

  // Enviar mensaje al iframe
  send(type: string, payload: any): void {
    if (!this.iframe?.contentWindow) {
      console.warn('Iframe no disponible para enviar mensaje');
      return;
    }

    const message: IframeMessage = {
      type,
      payload,
      timestamp: Date.now(),
    };

    this.iframe.contentWindow.postMessage(message, this.targetOrigin);
  }

  // Métodos de conveniencia
  requestRender(componentName: string, props: Record<string, any>, deviceFrame: string): void {
    this.send('render:request', { componentName, props, deviceFrame });
  }

  updateProps(props: Record<string, any>): void {
    this.send('updateProps', props);
  }

  setDeviceFrame(frame: 'mobile' | 'tablet' | 'desktop'): void {
    this.send('setDeviceFrame', { frame });
  }

  selectElement(elementData: any): void {
    this.send('element:select', elementData);
  }

  // Cleanup
  destroy(): void {
    this.handlers.clear();
    this.iframe = null;
  }
}

// Hook para React
export function useIframeBridge(targetOrigin: string = '*') {
  const bridgeRef = { current: new IframeBridge(targetOrigin) };

  return {
    bridge: bridgeRef.current,
    setIframe: (iframe: HTMLIFrameElement) => bridgeRef.current.setIframe(iframe),
    send: (type: string, payload: any) => bridgeRef.current.send(type, payload),
    on: (type: string, handler: MessageHandler) => bridgeRef.current.on(type, handler),
  };
}

// Tipos de mensajes estándar
export const IFRAME_MESSAGE_TYPES = {
  // Parent -> Iframe
  RENDER_REQUEST: 'render:request',
  UPDATE_PROPS: 'updateProps',
  SET_DEVICE_FRAME: 'setDeviceFrame',
  ELEMENT_SELECT: 'element:select',

  // Iframe -> Parent
  COMPONENT_MOUNTED: 'component:mounted',
  COMPONENT_UNMOUNTED: 'component:unmounted',
  ELEMENT_SELECTED: 'element:selected',
  ELEMENT_HOVERED: 'element:hovered',
  PROPS_CHANGED: 'props:changed',
  STYLE_CHANGED: 'style:changed',
  RENDER_COMPLETE: 'render:complete',
  ERROR: 'error',
} as const;