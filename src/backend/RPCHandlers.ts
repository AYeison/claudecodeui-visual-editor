// RPCHandlers - Handlers para RPC desde ClaudecodeUI frontend

import { RPCRequest, RPCResponse, RPC_METHODS } from '@shared/constants';
import { ProjectContext, ComponentInfo, DesignTokens, SyncMessage } from '@shared/types';
import { ProjectManager } from './ProjectManager';
import { SyncEngine } from './SyncEngine';

export class RPCHandlers {
  constructor(
    private projectManager: ProjectManager,
    private syncEngine: SyncEngine
  ) {}

  async handleRequest(request: RPCRequest): Promise<RPCResponse> {
    try {
      let result: any;

      switch (request.method) {
        case RPC_METHODS.GET_PROJECTS:
          result = await this.getProjects();
          break;
        case RPC_METHODS.GET_PROJECT_CONTEXT:
          result = await this.getProjectContext(request.params.projectPath);
          break;
        case RPC_METHODS.START_PROJECT:
          result = await this.startProject(request.params.projectPath);
          break;
        case RPC_METHODS.STOP_PROJECT:
          result = await this.stopProject(request.params.projectPath);
          break;
        case RPC_METHODS.SCAN_COMPONENTS:
          result = await this.scanComponents(request.params.projectPath);
          break;
        case RPC_METHODS.EXTRACT_TOKENS:
          result = await this.extractTokens(request.params.projectPath);
          break;
        case RPC_METHODS.APPLY_FILE_EDIT:
          result = await this.applyFileEdit(request.params.projectPath, request.params.filePath, request.params.edit);
          break;
        case RPC_METHODS.UPDATE_TOKEN:
          result = await this.updateToken(request.params.projectPath, request.params.tokenPath, request.params.value);
          break;
        default:
          throw new Error(`Método RPC desconocido: ${request.method}`);
      }

      return {
        id: request.id,
        result,
      };
    } catch (error) {
      return {
        id: request.id,
        error: {
          code: -32603,
          message: error instanceof Error ? error.message : String(error),
        },
      };
    }
  }

  private async getProjects(): Promise<any> {
    const projects = this.projectManager.getAllProjects();
    return projects.map(p => ({
      path: p.path,
      name: p.name,
      port: p.port,
      url: p.devServerUrl,
      status: p.status,
      componentCount: p.components.length,
      tokenCount: p.tokens.colors.length + p.tokens.spacing.length + p.tokens.radius.length,
      lastScanned: p.lastScanned,
    }));
  }

  private async getProjectContext(projectPath: string): Promise<any> {
    const context = this.projectManager.getProjectContext(projectPath);
    if (!context) {
      throw new Error(`Proyecto no encontrado: ${projectPath}`);
    }
    return context;
  }

  private async startProject(projectPath: string): Promise<any> {
    const context = await this.projectManager.registerProject(projectPath);
    return { success: true, project: context };
  }

  private async stopProject(projectPath: string): Promise<any> {
    await this.projectManager.unregisterProject(projectPath);
    return { success: true };
  }

  private async scanComponents(projectPath: string): Promise<any> {
    const context = this.projectManager.getProjectContext(projectPath);
    if (!context) {
      throw new Error(`Proyecto no encontrado: ${projectPath}`);
    }
    // El escaneo se hace automáticamente, pero podemos forzar
    return { success: true, components: context.components };
  }

  private async extractTokens(projectPath: string): Promise<any> {
    const context = this.projectManager.getProjectContext(projectPath);
    if (!context) {
      throw new Error(`Proyecto no encontrado: ${projectPath}`);
    }
    return { success: true, tokens: context.tokens };
  }

  private async applyFileEdit(projectPath: string, filePath: string, edit: any): Promise<any> {
    const context = this.projectManager.getProjectContext(projectPath);
    if (!context) {
      throw new Error(`Proyecto no encontrado: ${projectPath}`);
    }

    // Aplicar edición
    const fs = await import('fs/promises');
    const path = await import('path');
    const absolutePath = path.join(projectPath, filePath);

    await fs.mkdir(path.dirname(absolutePath), { recursive: true });

    let content = '';
    const fileExists = await fs.access(absolutePath).then(() => true).catch(() => false);

    if (fileExists) {
      content = await fs.readFile(absolutePath, 'utf-8');
    }

    let newContent = content;

    switch (edit.operation) {
      case 'create':
        newContent = edit.content || '';
        break;
      case 'replace':
        if (edit.startLine !== undefined && edit.endLine !== undefined) {
          const lines = content.split('\n');
          lines.splice(edit.startLine - 1, edit.endLine - edit.startLine + 1, edit.content || '');
          newContent = lines.join('\n');
        } else {
          newContent = edit.content || '';
        }
        break;
      case 'insert':
        if (edit.startLine !== undefined) {
          const lines = content.split('\n');
          lines.splice(edit.startLine - 1, 0, edit.content || '');
          newContent = lines.join('\n');
        } else {
          newContent = content + (edit.content || '');
        }
        break;
      case 'delete':
        if (edit.startLine !== undefined && edit.endLine !== undefined) {
          const lines = content.split('\n');
          lines.splice(edit.startLine - 1, edit.endLine - edit.startLine + 1);
          newContent = lines.join('\n');
        } else {
          newContent = '';
        }
        break;
    }

    await fs.writeFile(absolutePath, newContent, 'utf-8');

    // Notificar via sync engine
    this.syncEngine.notifyFileChange(projectPath, filePath, 'change');

    return { success: true };
  }

  private async updateToken(projectPath: string, tokenPath: string, value: string): Promise<any> {
    const context = this.projectManager.getProjectContext(projectPath);
    if (!context) {
      throw new Error(`Proyecto no encontrado: ${projectPath}`);
    }

    // Buscar fuente del token
    const source = context.tokens.rawSources.find(s =>
      s.tokens.colors?.some((c: any) => c.tailwindPath === tokenPath) ||
      s.tokens.spacing?.some((s: any) => s.tailwindPath === tokenPath) ||
      s.tokens.radius?.some((r: any) => r.tailwindPath === tokenPath) ||
      s.tokens.shadows?.some((s: any) => s.tailwindPath === tokenPath)
    );

    if (!source) {
      throw new Error(`No se encontró la fuente para el token: ${tokenPath}`);
    }

    // Aplicar cambio
    await this.applyTokenChange(projectPath, source.path, tokenPath, value);

    // Re-extraer y notificar
    const tokenResult = await this.projectManager['tokenExtractor'].extractTokens(projectPath);
    context.tokens = tokenResult.tokens;
    this.syncEngine.notifyTokenChange(projectPath, tokenResult.tokens);

    return { success: true, source: source.path };
  }

  private async applyTokenChange(projectPath: string, sourcePath: string, tokenPath: string, value: string): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');

    const absolutePath = path.join(projectPath, sourcePath);
    const content = await fs.readFile(absolutePath, 'utf-8');

    let newContent = content;

    if (sourcePath.endsWith('.css') || sourcePath.endsWith('.scss')) {
      const varName = tokenPath.replace(/\./g, '-').replace('colors-', '--color-');
      const regex = new RegExp(`(${varName}\\s*:\\s*)[^;]+`, 'g');
      newContent = content.replace(regex, `$1${value}`);
    } else if (sourcePath.includes('tailwind.config')) {
      console.warn('Actualización de tailwind.config requiere AST');
    }

    await fs.writeFile(absolutePath, newContent, 'utf-8');
  }
}