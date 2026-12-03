// WebSocketServer - Servidor WebSocket para comunicación con frontend del plugin

import { WebSocketServer, WebSocket } from 'ws';
import { RPCRequest, RPCResponse, RPC_METHODS, WS_EVENTS } from '@shared/constants';
import { ProjectContext, SyncMessage } from '@shared/types';
import { RPCHandlers } from './RPCHandlers';
import { ProjectManager } from './ProjectManager';
import { SyncEngine } from './SyncEngine';
import { generateId } from '@shared/utils';

export class PluginWebSocketServer {
  private wss: WebSocketServer | null = null;
  private clients = new Set<WebSocket>();
  private rpcHandlers: RPCHandlers;
  private projectManager: ProjectManager;
  private syncEngine: SyncEngine;

  constructor(
    private port: number,
    projectManager: ProjectManager,
    syncEngine: SyncEngine
  ) {
    this.projectManager = projectManager;
    this.syncEngine = syncEngine;
    this.rpcHandlers = new RPCHandlers(projectManager, syncEngine);

    // Escuchar eventos del sync engine para broadcast
    this.syncEngine.on('sync:outgoing', (message: SyncMessage) => {
      this.broadcast(message);
    });
  }

  async start(): Promise<void> {
    this.wss = new WebSocketServer({ port: this.port });

    this.wss.on('connection', (ws: WebSocket, req) => {
      console.log('Nueva conexión WebSocket desde frontend plugin');
      this.clients.add(ws);

      // Enviar lista de proyectos al conectar
      this.sendProjectsList(ws);

      ws.on('message', async (data) => {
        try {
          const message = JSON.parse(data.toString());
          await this.handleMessage(ws, message);
        } catch (error) {
          console.error('Error procesando mensaje WS:', error);
          this.sendError(ws, 'Invalid message format');
        }
      });

      ws.on('close', () => {
        this.clients.delete(ws);
      });

      ws.on('error', (error) => {
        console.error('WS client error:', error);
        this.clients.delete(ws);
      });
    });

    this.wss.on('error', (error) => {
      console.error('WSS error:', error);
    });

    console.log(`Plugin WebSocket server running on port ${this.port}`);
  }

  private async handleMessage(ws: WebSocket, message: any): Promise<void> {
    // RPC request
    if (message.id && message.method) {
      const request: RPCRequest = message;
      const response = await this.rpcHandlers.handleRequest(request);
      this.send(ws, response);
      return;
    }

    // Otros mensajes del frontend
    switch (message.type) {
      case 'getProjects':
        this.sendProjectsList(ws);
        break;
      case 'switchProject':
        await this.handleSwitchProject(ws, message.projectPath);
        break;
      case 'ping':
        this.send(ws, { type: 'pong', timestamp: Date.now() });
        break;
      default:
        console.warn('Tipo de mensaje desconocido:', message.type);
    }
  }

  private async handleSwitchProject(ws: WebSocket, projectPath: string): Promise<void> {
    try {
      const context = await this.projectManager.switchProject(projectPath);
      if (context) {
        this.syncEngine.notifyProjectSwitch(projectPath);
        this.send(ws, { type: 'projectSwitched', project: context });
      } else {
        this.sendError(ws, `No se pudo cambiar al proyecto: ${projectPath}`);
      }
    } catch (error) {
      this.sendError(ws, error instanceof Error ? error.message : String(error));
    }
  }

  private sendProjectsList(ws: WebSocket): void {
    const projects = this.projectManager.getAllProjects();
    this.send(ws, {
      type: 'projectsList',
      projects: projects.map(p => ({
        path: p.path,
        name: p.name,
        port: p.port,
        url: p.devServerUrl,
        status: p.status,
        componentCount: p.components.length,
        lastScanned: p.lastScanned,
      })),
    });
  }

  private broadcast(message: any): void {
    const data = JSON.stringify(message);
    for (const ws of this.clients) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(data);
      }
    }
  }

  private send(ws: WebSocket, message: any): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  private sendError(ws: WebSocket, error: string): void {
    this.send(ws, { type: 'error', message: error });
  }

  // Métodos para notificar eventos desde backend
  notifyProjectRegistered(context: ProjectContext): void {
    this.broadcast({
      type: WS_EVENTS.PROJECT_REGISTERED,
      project: {
        path: context.path,
        name: context.name,
        port: context.port,
        url: context.devServerUrl,
        status: context.status,
        componentCount: context.components.length,
        lastScanned: context.lastScanned,
      },
    });
  }

  notifyProjectUpdated(context: ProjectContext): void {
    this.broadcast({
      type: WS_EVENTS.PROJECT_UPDATED,
      project: {
        path: context.path,
        name: context.name,
        port: context.port,
        url: context.devServerUrl,
        status: context.status,
        componentCount: context.components.length,
        lastScanned: context.lastScanned,
      },
    });
  }

  notifyProjectRemoved(projectPath: string): void {
    this.broadcast({
      type: WS_EVENTS.PROJECT_REMOVED,
      projectPath,
    });
  }

  notifyScanProgress(projectPath: string, progress: { stage: string; current: number; total: number }): void {
    this.broadcast({
      type: WS_EVENTS.SCAN_PROGRESS,
      projectPath,
      progress,
    });
  }

  notifyScanComplete(projectPath: string, components: any[], tokens: any): void {
    this.broadcast({
      type: WS_EVENTS.SCAN_COMPLETE,
      projectPath,
      components: components.map(c => ({
        name: c.name,
        category: c.category,
        path: c.relativePath,
      })),
      tokenCount: tokens.colors.length + tokens.spacing.length + tokens.radius.length,
    });
  }

  notifyError(projectPath: string, error: Error): void {
    this.broadcast({
      type: WS_EVENTS.ERROR,
      projectPath,
      error: { message: error.message, stack: error.stack },
    });
  }

  async stop(): Promise<void> {
    for (const ws of this.clients) {
      ws.close(1001, 'Server shutting down');
    }
    this.clients.clear();

    if (this.wss) {
      await new Promise<void>((resolve) => {
        this.wss!.close(() => resolve());
      });
      this.wss = null;
    }
  }
}