// ProjectManager - Gestión multi-proyecto

import { EventEmitter } from 'events';
import * as path from 'path';
import * as fs from 'fs/promises';
import { glob } from 'glob';
import { ProjectContext, DesignTokens, ComponentInfo, DeviceFrame, DEFAULT_DEVICE_FRAMES } from '@shared/types';
import { BackendConfig, DEFAULT_BACKEND_CONFIG, DevServerInfo, ProjectManagerEvents } from './types';
import { DevServerManager } from './DevServerManager';
import { FileWatcher } from './FileWatcher';
import { ComponentScanner } from './ComponentScanner';
import { DesignTokenExtractor } from './DesignTokenExtractor';
import { SyncEngine } from './SyncEngine';
import { getProjectName, normalizePath, getPackageManager, getDevCommand, fileExists } from '@shared/utils';
import { generateId, debounce } from '@shared/utils';

export class ProjectManager extends EventEmitter {
  private projects = new Map<string, ProjectContext>();
  private config: BackendConfig;
  private devServerManager: DevServerManager;
  private fileWatcher: FileWatcher;
  private componentScanner: ComponentScanner;
  private tokenExtractor: DesignTokenExtractor;
  private syncEngine: SyncEngine;
  private scanTimers = new Map<string, NodeJS.Timeout>();
  private visualEditorCorePath: string;

  constructor(
    config: Partial<BackendConfig>,
    visualEditorCorePath: string,
    devServerManager: DevServerManager,
    fileWatcher: FileWatcher,
    componentScanner: ComponentScanner,
    tokenExtractor: DesignTokenExtractor,
    syncEngine: SyncEngine
  ) {
    super();
    this.config = { ...DEFAULT_BACKEND_CONFIG, ...config } as BackendConfig;
    this.visualEditorCorePath = visualEditorCorePath;
    this.devServerManager = devServerManager;
    this.fileWatcher = fileWatcher;
    this.componentScanner = componentScanner;
    this.tokenExtractor = tokenExtractor;
    this.syncEngine = syncEngine;

    this.setupEventListeners();
  }

  private setupEventListeners(): void {
    // Dev server events
    this.devServerManager.on('server:started', (projectPath, info) => {
      const project = this.projects.get(projectPath);
      if (project) {
        project.port = info.port;
        project.devServerUrl = info.url;
        project.status = 'ready';
        this.emit('project:updated', project);
      }
    });

    this.devServerManager.on('server:error', (projectPath, error) => {
      const project = this.projects.get(projectPath);
      if (project) {
        project.status = 'error';
        project.error = error.message;
        this.emit('project:error', projectPath, error);
      }
    });

    // File watcher events
    this.fileWatcher.on('file:changed', (projectPath, filePath, eventType) => {
      this.handleFileChange(projectPath, filePath, eventType);
    });

    // Sync engine events
    this.syncEngine.on('sync:outgoing', (message) => {
      this.broadcastToFrontend(message);
    });
  }

  async registerProject(projectPath: string): Promise<ProjectContext> {
    const absolutePath = path.resolve(projectPath);

    // Verificar si ya existe
    const existing = this.projects.get(absolutePath);
    if (existing) return existing;

    // Validar que es un proyecto Next.js
    const isNextjs = await this.validateNextjsProject(absolutePath);
    if (!isNextjs) {
      throw new Error(`El proyecto en ${absolutePath} no parece ser un proyecto Next.js válido`);
    }

    // Crear contexto inicial
    const context: ProjectContext = {
      path: absolutePath,
      name: getProjectName(absolutePath),
      port: 0, // Se asignará al arrancar dev server
      devServerUrl: '',
      framework: 'nextjs',
      router: 'unknown',
      typescript: false,
      tailwind: false,
      tailwindVersion: 'unknown',
      componentPaths: [],
      tokens: this.getEmptyTokens(),
      components: [],
      lastScanned: 0,
      status: 'scanning',
    };

    this.projects.set(absolutePath, context);
    this.emit('project:registered', context);

    // Iniciar escaneo y dev server en paralelo
    this.startProjectServices(absolutePath);

    return context;
  }

  private async validateNextjsProject(projectPath: string): Promise<boolean> {
    const nextConfigFiles = [
      'next.config.js',
      'next.config.ts',
      'next.config.mjs',
    ];

    for (const file of nextConfigFiles) {
      if (await fileExists(path.join(projectPath, file))) {
        return true;
      }
    }
    return false;
  }

  private async startProjectServices(projectPath: string): Promise<void> {
    const context = this.projects.get(projectPath);
    if (!context) return;

    try {
      // 1. Detectar configuración del proyecto
      await this.detectProjectConfig(projectPath);

      // 2. Arrancar dev server
      const port = await this.findAvailablePort(this.config.defaultPort!);
      await this.devServerManager.startServer(projectPath, port);

      // 3. Iniciar file watcher
      await this.fileWatcher.watchProject(projectPath);

      // 4. Escanear componentes y tokens inicial
      await this.performFullScan(projectPath);

      // 5. Programar escaneos periódicos
      this.schedulePeriodicScan(projectPath);

    } catch (error) {
      context.status = 'error';
      context.error = error instanceof Error ? error.message : String(error);
      this.emit('project:error', projectPath, error instanceof Error ? error : new Error(String(error)));
    }
  }

  private async detectProjectConfig(projectPath: string): Promise<void> {
    const context = this.projects.get(projectPath);
    if (!context) return;

    // Detectar TypeScript
    context.typescript = await fileExists(path.join(projectPath, 'tsconfig.json'));

    // Detectar router (App vs Pages)
    const appDir = path.join(projectPath, 'src', 'app');
    const pagesDir = path.join(projectPath, 'pages');
    const srcPagesDir = path.join(projectPath, 'src', 'pages');

    if (await fileExists(appDir) || await fileExists(path.join(projectPath, 'app'))) {
      context.router = 'app';
    } else if (await fileExists(pagesDir) || await fileExists(srcPagesDir)) {
      context.router = 'pages';
    }

    // Detectar Tailwind
    const tailwindConfigs = ['tailwind.config.js', 'tailwind.config.ts', 'tailwind.config.mjs'];
    for (const config of tailwindConfigs) {
      if (await fileExists(path.join(projectPath, config))) {
        context.tailwind = true;
        // Detectar versión v4
        const configContent = await fs.readFile(path.join(projectPath, config), 'utf-8');
        if (configContent.includes('@tailwindcss/postcss') || configContent.includes('tailwindcss@4')) {
          context.tailwindVersion = 'v4';
        } else {
          context.tailwindVersion = 'v3';
        }
        break;
      }
    }

    // Rutas de componentes por defecto
    context.componentPaths = [
      'src/components',
      'components',
      'ui',
      'src/ui',
    ].map(p => path.join(projectPath, p));
  }

  private async performFullScan(projectPath: string): Promise<void> {
    const context = this.projects.get(projectPath);
    if (!context) return;

    context.status = 'scanning';
    this.emit('scan:progress', projectPath, { stage: 'components', current: 0, total: 2 });

    try {
      // Escanear componentes
      const scanResult = await this.componentScanner.scanProject(projectPath);
      context.components = scanResult.components;
      context.lastScanned = Date.now();

      this.emit('scan:progress', projectPath, { stage: 'tokens', current: 1, total: 2 });

      // Extraer tokens
      const tokenResult = await this.tokenExtractor.extractTokens(projectPath);
      context.tokens = tokenResult.tokens;

      context.status = 'ready';
      this.emit('project:updated', context);
      this.emit('scan:complete', projectPath, scanResult.components, tokenResult.tokens);

    } catch (error) {
      context.status = 'error';
      context.error = error instanceof Error ? error.message : String(error);
      this.emit('project:error', projectPath, error instanceof Error ? error : new Error(String(error)));
    }
  }

  private schedulePeriodicScan(projectPath: string): void {
    const existingTimer = this.scanTimers.get(projectPath);
    if (existingTimer) clearInterval(existingTimer);

    const timer = setInterval(() => {
      this.performFullScan(projectPath);
    }, this.config.scanIntervalMs);

    this.scanTimers.set(projectPath, timer);
  }

  private async handleFileChange(projectPath: string, filePath: string, eventType: 'add' | 'change' | 'unlink'): Promise<void> {
    const context = this.projects.get(projectPath);
    if (!context) return;

    const relativePath = normalizePath(filePath, projectPath);

    // Determinar qué escanear basado en el archivo
    const isComponent = this.isComponentFile(relativePath, context.componentPaths.map(cp => normalizePath(cp, projectPath)));
    const isTokenFile = this.isTokenFile(relativePath);

    if (isComponent) {
      // Re-escanear solo este componente
      await this.componentScanner.scanFile(projectPath, filePath);
    }

    if (isTokenFile) {
      // Re-extraer tokens
      const tokenResult = await this.tokenExtractor.extractTokens(projectPath);
      context.tokens = tokenResult.tokens;
      this.syncEngine.broadcast({
        type: 'token-change',
        projectPath,
        payload: { tokens: tokenResult.tokens },
        timestamp: Date.now(),
      });
    }

    // Notificar cambio
    this.syncEngine.broadcast({
      type: 'file-change',
      projectPath,
      payload: { filePath: relativePath, eventType },
      timestamp: Date.now(),
    });
  }

  private isComponentFile(relativePath: string, componentPaths: string[]): boolean {
    return componentPaths.some(cp => relativePath.startsWith(cp.replace(/\\/g, '/'))) &&
           /\.(tsx|ts|jsx|js)$/.test(relativePath);
  }

  private isTokenFile(relativePath: string): boolean {
    const tokenPatterns = [
      'tailwind.config',
      'theme.json',
      'design-tokens',
      '.figma-tokens',
      'components.json',
      'globals.css',
      'variables.css',
      'tokens.css',
    ];
    return tokenPatterns.some(pattern => relativePath.includes(pattern)) &&
           /\.(js|ts|json|css|scss)$/.test(relativePath);
  }

  private async findAvailablePort(startPort: number): Promise<number> {
    let port = startPort;
    const usedPorts = Array.from(this.projects.values()).map(p => p.port);

    while (usedPorts.includes(port)) {
      port++;
    }
    return port;
  }

  private getEmptyTokens(): DesignTokens {
    return {
      colors: [],
      spacing: [],
      radius: [],
      shadows: [],
      typography: [],
      breakpoints: [],
      zIndex: [],
      transitions: [],
      rawSources: [],
    };
  }

  async unregisterProject(projectPath: string): Promise<void> {
    const absolutePath = path.resolve(projectPath);

    // Detener timers
    const timer = this.scanTimers.get(absolutePath);
    if (timer) {
      clearInterval(timer);
      this.scanTimers.delete(absolutePath);
    }

    // Detener servicios
    await this.devServerManager.stopServer(absolutePath);
    await this.fileWatcher.unwatchProject(absolutePath);

    // Eliminar contexto
    this.projects.delete(absolutePath);
    this.emit('project:removed', absolutePath);
  }

  async switchProject(projectPath: string): Promise<ProjectContext | null> {
    const absolutePath = path.resolve(projectPath);
    const context = this.projects.get(absolutePath);

    if (!context) {
      // Intentar registrar si no existe
      try {
        return await this.registerProject(absolutePath);
      } catch {
        return null;
      }
    }

    return context;
  }

  getProjectContext(projectPath: string): ProjectContext | null {
    return this.projects.get(path.resolve(projectPath)) || null;
  }

  getAllProjects(): ProjectContext[] {
    return Array.from(this.projects.values());
  }

  getActiveProject(): ProjectContext | null {
    // El proyecto "activo" es el primero registrado o el último accedido
    // En una implementación real, esto vendría de ClaudecodeUI
    return this.getAllProjects()[0] || null;
  }

  private broadcastToFrontend(message: any): void {
    // El SyncEngine maneja el broadcast real
    this.syncEngine.broadcast(message);
  }

  async dispose(): Promise<void> {
    // Limpiar todos los timers
    for (const timer of this.scanTimers.values()) {
      clearInterval(timer);
    }
    this.scanTimers.clear();

    // Detener todos los proyectos
    for (const projectPath of this.projects.keys()) {
      await this.unregisterProject(projectPath);
    }

    this.removeAllListeners();
  }
}