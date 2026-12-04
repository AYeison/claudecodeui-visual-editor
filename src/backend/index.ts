// Backend Entry Point - Plugin Server Principal

import * as path from 'path';
import { fileURLToPath } from 'url';
import { ProjectManager } from './ProjectManager';
import { DevServerManager } from './DevServerManager';
import { FileWatcher } from './FileWatcher';
import { ComponentScanner } from './ComponentScanner';
import { DesignTokenExtractor } from './DesignTokenExtractor';
import { SyncEngine } from './SyncEngine';
import { MCPServer } from './MCPServer';
import { PluginWebSocketServer } from './WebSocketServer';
import { BackendConfig, DEFAULT_BACKEND_CONFIG } from './types';
import { getDirname } from '@shared/utils';

const __dirname = getDirname(import.meta.url);
const VISUAL_EDITOR_CORE_PATH = path.resolve(__dirname, '../../visual-editor-core');

class VisualEditorBackend {
  private config: BackendConfig;
  private projectManager: ProjectManager;
  private devServerManager: DevServerManager;
  private fileWatcher: FileWatcher;
  private componentScanner: ComponentScanner;
  private tokenExtractor: DesignTokenExtractor;
  private syncEngine: SyncEngine;
  private mcpServer: MCPServer;
  private wsServer: PluginWebSocketServer;
  private isShuttingDown = false;

  constructor(config: Partial<BackendConfig> = {}) {
    this.config = { ...DEFAULT_BACKEND_CONFIG, ...config } as BackendConfig;

    // Inicializar servicios
    this.devServerManager = new DevServerManager(VISUAL_EDITOR_CORE_PATH);
    this.fileWatcher = new FileWatcher();
    this.componentScanner = new ComponentScanner();
    this.tokenExtractor = new DesignTokenExtractor();
    this.syncEngine = new SyncEngine(this.config.defaultPort + 100); // WS port offset

    this.projectManager = new ProjectManager(
      this.config,
      VISUAL_EDITOR_CORE_PATH,
      this.devServerManager,
      this.fileWatcher,
      this.componentScanner,
      this.tokenExtractor,
      this.syncEngine
    );

    this.mcpServer = new MCPServer(this.projectManager, this.syncEngine);
    this.wsServer = new PluginWebSocketServer(
      this.config.defaultPort + 200, // Plugin WS port offset
      this.projectManager,
      this.syncEngine
    );

    this.setupEventForwarding();
    this.setupShutdownHandlers();
  }

  private setupEventForwarding(): void {
    // Forward project events to WS server
    this.projectManager.on('project:registered', (context) => {
      this.wsServer.notifyProjectRegistered(context);
      this.syncEngine.setProjectContext(context.path, context);
    });

    this.projectManager.on('project:updated', (context) => {
      this.wsServer.notifyProjectUpdated(context);
      this.syncEngine.setProjectContext(context.path, context);
    });

    this.projectManager.on('project:removed', (projectPath) => {
      this.wsServer.notifyProjectRemoved(projectPath);
    });

    this.projectManager.on('project:error', (projectPath, error) => {
      this.wsServer.notifyError(projectPath, error);
    });

    this.projectManager.on('scan:progress', (projectPath, progress) => {
      this.wsServer.notifyScanProgress(projectPath, progress);
    });

    this.projectManager.on('scan:complete', (projectPath, components, tokens) => {
      this.wsServer.notifyScanComplete(projectPath, components, tokens);
    });
  }

  private setupShutdownHandlers(): void {
    const shutdown = async (signal: string) => {
      if (this.isShuttingDown) return;
      this.isShuttingDown = true;
      console.log(`\nRecibido ${signal}, cerrando backend...`);
      await this.stop();
      process.exit(0);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('uncaughtException', async (error) => {
      console.error('Uncaught exception:', error);
      await this.stop();
      process.exit(1);
    });
    process.on('unhandledRejection', async (reason) => {
      console.error('Unhandled rejection:', reason);
      await this.stop();
      process.exit(1);
    });
  }

  async start(): Promise<void> {
    console.log('Iniciando Visual Editor Backend...');
    console.log(`Visual Editor Core: ${VISUAL_EDITOR_CORE_PATH}`);

    // Iniciar servidores
    await this.syncEngine.start();
    await this.wsServer.start();
    await this.mcpServer.start();

    // Auto-registrar proyectos desde config
    for (const projectPath of this.config.projects || []) {
      try {
        await this.projectManager.registerProject(projectPath);
      } catch (error) {
        console.error(`Error registrando proyecto ${projectPath}:`, error);
      }
    }

    // Si no hay proyectos en config, esperar a que ClaudecodeUI envíe el proyecto activo
    if (!this.config.projects || this.config.projects.length === 0) {
      console.log('Esperando proyecto activo desde ClaudecodeUI...');
    }

    console.log('Backend iniciado correctamente');
    console.log(`- Sync Engine WS: puerto ${this.config.defaultPort + 100}`);
    console.log(`- Plugin WS: puerto ${this.config.defaultPort + 200}`);
    console.log(`- MCP Server: stdio`);

    // Notificar a ClaudecodeUI que el servidor está listo
    // cloudcli espera esta línea en stdout para saber que el plugin server está listo
    process.stdout.write(JSON.stringify({
      ready: true,
      port: this.config.defaultPort + 200, // Plugin WS port
      syncPort: this.config.defaultPort + 100,
      mcp: 'stdio'
    }) + '\n');
  }

  async stop(): Promise<void> {
    console.log('Deteniendo backend...');

    await this.projectManager.dispose();
    await this.devServerManager.dispose();
    await this.fileWatcher.dispose();
    await this.syncEngine.stop();
    await this.wsServer.stop();
    await this.mcpServer.stop();

    console.log('Backend detenido');
  }

  // API para ClaudecodeUI RPC
  getProjectManager(): ProjectManager {
    return this.projectManager;
  }

  getSyncEngine(): SyncEngine {
    return this.syncEngine;
  }
}

export { VisualEditorBackend, VISUAL_EDITOR_CORE_PATH };