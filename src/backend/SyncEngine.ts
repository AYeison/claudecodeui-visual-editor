// SyncEngine - Motor de sincronización bidireccional

import { EventEmitter } from 'events';
import { WebSocketServer, WebSocket } from 'ws';
import { SyncMessage, ProjectContext, ComponentInfo, DesignTokens, FileEdit } from '@shared/types';
import { WS_EVENTS, IFRAME_MESSAGES } from '@shared/constants';
import { generateId } from '@shared/utils';

export class SyncEngine extends EventEmitter {
  private wss: WebSocketServer | null = null;
  private clients = new Map<string, Set<WebSocket>>(); // projectPath -> Set<WebSocket>
  private projectContexts = new Map<string, ProjectContext>();
  private pendingRequests = new Map<string, { resolve: Function; reject: Function; timeout: NodeJS.Timeout }>();

  constructor(private port: number = 3002) {
    super();
  }

  async start(): Promise<void> {
    this.wss = new WebSocketServer({ port: this.port });

    this.wss.on('connection', (ws: WebSocket, req) => {
      const projectPath = this.extractProjectPath(req);
      if (!projectPath) {
        ws.close(4000, 'Project path required');
        return;
      }

      this.registerClient(projectPath, ws);

      ws.on('message', (data) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleMessage(projectPath, ws, message);
        } catch (error) {
          console.error('Error parsing WS message:', error);
        }
      });

      ws.on('close', () => {
        this.unregisterClient(projectPath, ws);
      });

      ws.on('error', (error) => {
        console.error('WS error:', error);
        this.unregisterClient(projectPath, ws);
      });

      // Enviar estado actual al conectar
      const context = this.projectContexts.get(projectPath);
      if (context) {
        this.send(ws, {
          type: 'project:state',
          projectPath,
          payload: { context },
          timestamp: Date.now(),
        });
      }
    });

    this.wss.on('error', (error) => {
      console.error('WSS error:', error);
      this.emit('sync:error', error);
    });

    console.log(`SyncEngine WebSocket server running on port ${this.port}`);
  }

  private extractProjectPath(req: any): string | null {
    // Extraer projectPath de query params o headers
    const url = new URL(req.url, `http://localhost:${this.port}`);
    return url.searchParams.get('projectPath');
  }

  private registerClient(projectPath: string, ws: WebSocket): void {
    if (!this.clients.has(projectPath)) {
      this.clients.set(projectPath, new Set());
    }
    this.clients.get(projectPath)!.add(ws);
  }

  private unregisterClient(projectPath: string, ws: WebSocket): void {
    const set = this.clients.get(projectPath);
    if (set) {
      set.delete(ws);
      if (set.size === 0) {
        this.clients.delete(projectPath);
      }
    }
  }

  private handleMessage(projectPath: string, ws: WebSocket, message: any): void {
    // Manejar respuestas a requests
    if (message.id && this.pendingRequests.has(message.id)) {
      const { resolve, reject, timeout } = this.pendingRequests.get(message.id)!;
      clearTimeout(timeout);
      this.pendingRequests.delete(message.id);

      if (message.error) {
        reject(new Error(message.error.message));
      } else {
        resolve(message.result);
      }
      return;
    }

    // Manejar eventos entrantes
    switch (message.type) {
      case IFRAME_MESSAGES.COMPONENT_MOUNTED:
        this.emit('component:mounted', projectPath, message.payload);
        break;
      case IFRAME_MESSAGES.COMPONENT_UNMOUNTED:
        this.emit('component:unmounted', projectPath, message.payload);
        break;
      case IFRAME_MESSAGES.ELEMENT_SELECTED:
        this.broadcastToProject(projectPath, {
          type: 'component:selected',
          projectPath,
          payload: message.payload,
          timestamp: Date.now(),
        }, ws); // No enviar al origen
        break;
      case IFRAME_MESSAGES.PROPS_CHANGED:
        this.handlePropsChanged(projectPath, message.payload);
        break;
      case IFRAME_MESSAGES.STYLE_CHANGED:
        this.handleStyleChanged(projectPath, message.payload);
        break;
      case IFRAME_MESSAGES.REQUEST_RENDER:
        this.emit('render:requested', projectPath, message.payload);
        break;
      case 'rpc':
        this.handleRPC(projectPath, ws, message);
        break;
    }

    this.emit('sync:incoming', message);
  }

  private handlePropsChanged(projectPath: string, payload: any): void {
    // Emitir para que el backend procese y aplique al archivo
    this.emit('props:changed', projectPath, payload);
  }

  private handleStyleChanged(projectPath: string, payload: any): void {
    this.emit('style:changed', projectPath, payload);
  }

  private handleRPC(projectPath: string, ws: WebSocket, message: any): void {
    // RPC desde frontend hacia backend
    this.emit('rpc:request', projectPath, message.payload, (result: any, error?: Error) => {
      this.send(ws, {
        id: message.id,
        result,
        error: error ? { message: error.message } : undefined,
      });
    });
  }

  // ========== API Pública ==========

  broadcast(message: SyncMessage): void {
    const projectClients = this.clients.get(message.projectPath);
    if (!projectClients) return;

    const data = JSON.stringify(message);
    for (const ws of projectClients) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(data);
      }
    }
    this.emit('sync:outgoing', message);
  }

  broadcastToProject(projectPath: string, message: SyncMessage, exclude?: WebSocket): void {
    const projectClients = this.clients.get(projectPath);
    if (!projectClients) return;

    const data = JSON.stringify(message);
    for (const ws of projectClients) {
      if (ws !== exclude && ws.readyState === WebSocket.OPEN) {
        ws.send(data);
      }
    }
  }

  send(ws: WebSocket, message: any): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  async request(projectPath: string, method: string, params: any, timeoutMs: number = 5000): Promise<any> {
    const projectClients = this.clients.get(projectPath);
    if (!projectClients || projectClients.size === 0) {
      throw new Error(`No clients connected for project: ${projectPath}`);
    }

    const id = generateId();
    const ws = projectClients.values().next().value; // Tomar primer cliente

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error('Request timeout'));
      }, timeoutMs);

      this.pendingRequests.set(id, { resolve, reject, timeout });

      this.send(ws, { id, method, params });
    });
  }

  // ========== Métodos de conveniencia para eventos específicos ==========

  notifyFileChange(projectPath: string, filePath: string, eventType: 'add' | 'change' | 'unlink'): void {
    this.broadcast({
      type: 'file-change',
      projectPath,
      payload: { filePath, eventType },
      timestamp: Date.now(),
    });
  }

  notifyTokenChange(projectPath: string, tokens: DesignTokens): void {
    this.broadcast({
      type: 'token-change',
      projectPath,
      payload: { tokens },
      timestamp: Date.now(),
    });
  }

  notifyComponentSelect(projectPath: string, component: ComponentInfo | null, elementPath?: string): void {
    this.broadcast({
      type: 'component-select',
      projectPath,
      payload: { component, elementPath },
      timestamp: Date.now(),
    });
  }

  notifyComponentUpdate(projectPath: string, componentName: string, props: Record<string, any>): void {
    this.broadcast({
      type: 'component-update',
      projectPath,
      payload: { componentName, props },
      timestamp: Date.now(),
    });
  }

  notifyHotReload(projectPath: string): void {
    this.broadcast({
      type: 'hot-reload',
      projectPath,
      payload: {},
      timestamp: Date.now(),
    });
  }

  notifyProjectSwitch(projectPath: string): void {
    this.broadcast({
      type: 'project-switch',
      projectPath,
      payload: { projectPath },
      timestamp: Date.now(),
    });
  }

  notifyError(projectPath: string, error: Error): void {
    this.broadcast({
      type: 'error',
      projectPath,
      payload: { message: error.message, stack: error.stack },
      timestamp: Date.now(),
    });
  }

  setProjectContext(projectPath: string, context: ProjectContext): void {
    this.projectContexts.set(projectPath, context);
  }

  getProjectContext(projectPath: string): ProjectContext | undefined {
    return this.projectContexts.get(projectPath);
  }

  getConnectedClients(projectPath: string): number {
    return this.clients.get(projectPath)?.size || 0;
  }

  async stop(): Promise<void> {
    // Cerrar todas las conexiones
    for (const [projectPath, clients] of this.clients) {
      for (const ws of clients) {
        ws.close(1001, 'Server shutting down');
      }
    }
    this.clients.clear();

    // Cerrar servidor
    if (this.wss) {
      await new Promise<void>((resolve) => {
        this.wss!.close(() => resolve());
      });
      this.wss = null;
    }

    this.removeAllListeners();
  }
}