// MCPServer - Servidor MCP para Claude Code

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from '@modelcontextprotocol/sdk/types.js';
import { ProjectContext, ComponentInfo, DesignTokens, FileEdit, ComponentProp, ComponentVariant } from '@shared/types';
import { MCP_TOOLS } from '@shared/constants';
import { generateId } from '@shared/utils';

export class MCPServer {
  private server: Server;
  private projectManager: any; // ProjectManager reference
  private syncEngine: any; // SyncEngine reference

  constructor(projectManager: any, syncEngine: any) {
    this.projectManager = projectManager;
    this.syncEngine = syncEngine;

    this.server = new Server(
      {
        name: 'claudecodeui-visual-editor',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupHandlers();
  }

  private setupHandlers(): void {
    // Listar herramientas disponibles
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: this.getToolDefinitions(),
      };
    });

    // Ejecutar herramienta
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        const result = await this.executeTool(name, args);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ success: false, error: error instanceof Error ? error.message : String(error) }, null, 2),
            },
          ],
          isError: true,
        };
      }
    });
  }

  private getToolDefinitions(): Tool[] {
    return [
      {
        name: MCP_TOOLS.GET_PROJECT_CONTEXT,
        description: 'Obtiene el contexto completo de un proyecto (componentes, tokens, configuración)',
        inputSchema: {
          type: 'object',
          properties: {
            projectPath: { type: 'string', description: 'Ruta absoluta al proyecto' },
          },
          required: ['projectPath'],
        },
      },
      {
        name: MCP_TOOLS.LIST_PROJECTS,
        description: 'Lista todos los proyectos registrados en el visual editor',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      {
        name: MCP_TOOLS.LIST_COMPONENTS,
        description: 'Lista todos los componentes detectados en un proyecto',
        inputSchema: {
          type: 'object',
          properties: {
            projectPath: { type: 'string', description: 'Ruta absoluta al proyecto' },
            category: { type: 'string', description: 'Filtrar por categoría (button, input, card, etc.)' },
          },
          required: ['projectPath'],
        },
      },
      {
        name: MCP_TOOLS.GET_COMPONENT,
        description: 'Obtiene información detallada de un componente específico',
        inputSchema: {
          type: 'object',
          properties: {
            projectPath: { type: 'string', description: 'Ruta absoluta al proyecto' },
            componentName: { type: 'string', description: 'Nombre del componente' },
          },
          required: ['projectPath', 'componentName'],
        },
      },
      {
        name: MCP_TOOLS.APPLY_EDIT,
        description: 'Aplica una edición a un archivo del proyecto (sync bidireccional)',
        inputSchema: {
          type: 'object',
          properties: {
            projectPath: { type: 'string', description: 'Ruta absoluta al proyecto' },
            filePath: { type: 'string', description: 'Ruta relativa del archivo dentro del proyecto' },
            edit: {
              type: 'object',
              properties: {
                operation: { type: 'string', enum: ['replace', 'insert', 'delete', 'create'] },
                content: { type: 'string' },
                startLine: { type: 'number' },
                endLine: { type: 'number' },
                selector: { type: 'string' },
              },
              required: ['operation'],
            },
          },
          required: ['projectPath', 'filePath', 'edit'],
        },
      },
      {
        name: MCP_TOOLS.GET_DESIGN_TOKENS,
        description: 'Obtiene todos los design tokens extraídos del proyecto',
        inputSchema: {
          type: 'object',
          properties: {
            projectPath: { type: 'string', description: 'Ruta absoluta al proyecto' },
            category: { type: 'string', description: 'Filtrar por categoría (colors, spacing, radius, etc.)' },
          },
          required: ['projectPath'],
        },
      },
      {
        name: MCP_TOOLS.UPDATE_DESIGN_TOKEN,
        description: 'Actualiza un design token y propaga el cambio',
        inputSchema: {
          type: 'object',
          properties: {
            projectPath: { type: 'string', description: 'Ruta absoluta al proyecto' },
            tokenPath: { type: 'string', description: 'Path del token (ej: colors.primary.500)' },
            value: { type: 'string', description: 'Nuevo valor' },
          },
          required: ['projectPath', 'tokenPath', 'value'],
        },
      },
      {
        name: MCP_TOOLS.GET_SELECTED_COMPONENT,
        description: 'Obtiene el componente actualmente seleccionado en el editor visual',
        inputSchema: {
          type: 'object',
          properties: {
            projectPath: { type: 'string', description: 'Ruta absoluta al proyecto' },
          },
          required: ['projectPath'],
        },
      },
      {
        name: MCP_TOOLS.PREVIEW_COMPONENT,
        description: 'Renderiza un componente en el editor visual con props específicas',
        inputSchema: {
          type: 'object',
          properties: {
            projectPath: { type: 'string', description: 'Ruta absoluta al proyecto' },
            componentName: { type: 'string', description: 'Nombre del componente' },
            props: { type: 'object', description: 'Props para el preview' },
            deviceFrame: { type: 'string', description: 'Device frame (mobile, tablet, desktop)' },
          },
          required: ['projectPath', 'componentName'],
        },
      },
      {
        name: MCP_TOOLS.SCAN_PROJECT,
        description: 'Fuerza un re-escaneo completo del proyecto',
        inputSchema: {
          type: 'object',
          properties: {
            projectPath: { type: 'string', description: 'Ruta absoluta al proyecto' },
          },
          required: ['projectPath'],
        },
      },
      {
        name: MCP_TOOLS.SWITCH_PROJECT,
        description: 'Cambia el proyecto activo en el editor visual',
        inputSchema: {
          type: 'object',
          properties: {
            projectPath: { type: 'string', description: 'Ruta absoluta al proyecto' },
          },
          required: ['projectPath'],
        },
      },
    ];
  }

  private async executeTool(name: string, args: any): Promise<any> {
    switch (name) {
      case MCP_TOOLS.GET_PROJECT_CONTEXT:
        return this.getProjectContext(args.projectPath);

      case MCP_TOOLS.LIST_PROJECTS:
        return this.listProjects();

      case MCP_TOOLS.LIST_COMPONENTS:
        return this.listComponents(args.projectPath, args.category);

      case MCP_TOOLS.GET_COMPONENT:
        return this.getComponent(args.projectPath, args.componentName);

      case MCP_TOOLS.APPLY_EDIT:
        return this.applyEdit(args.projectPath, args.filePath, args.edit);

      case MCP_TOOLS.GET_DESIGN_TOKENS:
        return this.getDesignTokens(args.projectPath, args.category);

      case MCP_TOOLS.UPDATE_DESIGN_TOKEN:
        return this.updateDesignToken(args.projectPath, args.tokenPath, args.value);

      case MCP_TOOLS.GET_SELECTED_COMPONENT:
        return this.getSelectedComponent(args.projectPath);

      case MCP_TOOLS.PREVIEW_COMPONENT:
        return this.previewComponent(args.projectPath, args.componentName, args.props, args.deviceFrame);

      case MCP_TOOLS.SCAN_PROJECT:
        return this.scanProject(args.projectPath);

      case MCP_TOOLS.SWITCH_PROJECT:
        return this.switchProject(args.projectPath);

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  }

  // ========== Implementaciones de herramientas ==========

  private async getProjectContext(projectPath: string): Promise<any> {
    const context = this.projectManager.getProjectContext(projectPath);
    if (!context) {
      throw new Error(`Proyecto no encontrado: ${projectPath}. Proyectos disponibles: ${this.projectManager.getAllProjects().map(p => p.path).join(', ')}`);
    }
    return { success: true, data: context };
  }

  private async listProjects(): Promise<any> {
    const projects = this.projectManager.getAllProjects();
    return {
      success: true,
      data: projects.map(p => ({
        path: p.path,
        name: p.name,
        port: p.port,
        url: p.devServerUrl,
        status: p.status,
        componentCount: p.components.length,
        lastScanned: p.lastScanned,
      }))
    };
  }

  private async listComponents(projectPath: string, category?: string): Promise<any> {
    const context = this.projectManager.getProjectContext(projectPath);
    if (!context) {
      throw new Error(`Proyecto no encontrado: ${projectPath}`);
    }

    let components = context.components;
    if (category) {
      components = components.filter(c => c.category === category);
    }

    return {
      success: true,
      data: components.map(c => ({
        name: c.name,
        displayName: c.displayName,
        path: c.relativePath,
        category: c.category,
        propsCount: c.props.length,
        variantsCount: c.variants.length,
        description: c.description,
      })),
    };
  }

  private async getComponent(projectPath: string, componentName: string): Promise<any> {
    const context = this.projectManager.getProjectContext(projectPath);
    if (!context) {
      throw new Error(`Proyecto no encontrado: ${projectPath}`);
    }

    const component = context.components.find(c => c.name === componentName);
    if (!component) {
      throw new Error(`Componente no encontrado: ${componentName}`);
    }

    return { success: true, data: component };
  }

  private async applyEdit(projectPath: string, filePath: string, edit: FileEdit): Promise<any> {
    const context = this.projectManager.getProjectContext(projectPath);
    if (!context) {
      throw new Error(`Proyecto no encontrado: ${projectPath}`);
    }

    const absolutePath = path.join(projectPath, filePath);

    // Aplicar edición
    await this.applyFileEdit(absolutePath, edit);

    // Notificar cambio via sync engine
    this.syncEngine.notifyFileChange(projectPath, filePath, 'change');

    return { success: true, data: { filePath, applied: true } };
  }

  private async applyFileEdit(absolutePath: string, edit: FileEdit): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');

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
        } else if (edit.selector) {
          // TODO: Implementar reemplazo basado en selector/AST
          newContent = edit.content || '';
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
  }

  private async getDesignTokens(projectPath: string, category?: string): Promise<any> {
    const context = this.projectManager.getProjectContext(projectPath);
    if (!context) {
      throw new Error(`Proyecto no encontrado: ${projectPath}`);
    }

    let tokens = context.tokens;
    if (category) {
      // Filtrar por categoría
      const filtered: any = {};
      filtered[category] = tokens[category as keyof typeof tokens];
      tokens = filtered as any;
    }

    return { success: true, data: tokens };
  }

  private async updateDesignToken(projectPath: string, tokenPath: string, value: string): Promise<any> {
    const context = this.projectManager.getProjectContext(projectPath);
    if (!context) {
      throw new Error(`Proyecto no encontrado: ${projectPath}`);
    }

    // Determinar qué archivo modificar basado en la fuente del token
    const source = context.tokens.rawSources.find(s =>
      s.tokens.colors?.some((c: any) => c.tailwindPath === tokenPath) ||
      s.tokens.spacing?.some((s: any) => s.tailwindPath === tokenPath) ||
      s.tokens.radius?.some((r: any) => r.tailwindPath === tokenPath) ||
      s.tokens.shadows?.some((s: any) => s.tailwindPath === tokenPath)
    );

    if (!source) {
      throw new Error(`No se encontró la fuente para el token: ${tokenPath}`);
    }

    // Aplicar cambio al archivo fuente
    await this.applyTokenChange(projectPath, source.path, tokenPath, value);

    // Re-extraer tokens
    const tokenResult = await this.projectManager['tokenExtractor'].extractTokens(projectPath);
    context.tokens = tokenResult.tokens;

    // Notificar cambio
    this.syncEngine.notifyTokenChange(projectPath, tokenResult.tokens);

    return { success: true, data: { tokenPath, value, source: source.path } };
  }

  private async applyTokenChange(projectPath: string, sourcePath: string, tokenPath: string, value: string): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');

    const absolutePath = path.join(projectPath, sourcePath);
    const content = await fs.readFile(absolutePath, 'utf-8');

    // TODO: Implementar actualización inteligente basada en tipo de archivo
    // Por ahora, hacer reemplazo simple
    let newContent = content;

    if (sourcePath.endsWith('.css') || sourcePath.endsWith('.scss')) {
      // CSS variable
      const varName = tokenPath.replace(/\./g, '-').replace('colors-', '--color-');
      const regex = new RegExp(`(${varName}\\s*:\\s*)[^;]+`, 'g');
      newContent = content.replace(regex, `$1${value}`);
    } else if (sourcePath.includes('tailwind.config')) {
      // Tailwind config - más complejo, requeriría AST
      console.warn('Actualización de tailwind.config no implementada completamente');
    }

    await fs.writeFile(absolutePath, newContent, 'utf-8');
  }

  private async getSelectedComponent(projectPath: string): Promise<any> {
    // Pedir al sync engine el componente seleccionado
    try {
      const result = await this.syncEngine.request(projectPath, 'getSelectedComponent', {}, 3000);
      return { success: true, data: result };
    } catch {
      return { success: true, data: null };
    }
  }

  private async previewComponent(projectPath: string, componentName: string, props: Record<string, any> = {}, deviceFrame: string = 'mobile'): Promise<any> {
    const context = this.projectManager.getProjectContext(projectPath);
    if (!context) {
      throw new Error(`Proyecto no encontrado: ${projectPath}`);
    }

    const component = context.components.find(c => c.name === componentName);
    if (!component) {
      throw new Error(`Componente no encontrado: ${componentName}`);
    }

    // Enviar al visual editor para renderizar
    await this.syncEngine.request(projectPath, 'renderComponent', {
      componentName,
      props: { ...component.previewProps, ...props },
      deviceFrame,
    }, 5000);

    return { success: true, data: { componentName, props, deviceFrame } };
  }

  private async scanProject(projectPath: string): Promise<any> {
    const context = this.projectManager.getProjectContext(projectPath);
    if (!context) {
      throw new Error(`Proyecto no encontrado: ${projectPath}`);
    }

    // Trigger full scan
    await this.projectManager['performFullScan'](projectPath);

    return { success: true, data: { message: 'Escaneo completado', projectPath } };
  }

  private async switchProject(projectPath: string): Promise<any> {
    const context = await this.projectManager.switchProject(projectPath);
    if (!context) {
      throw new Error(`No se pudo cambiar al proyecto: ${projectPath}`);
    }

    this.syncEngine.notifyProjectSwitch(projectPath);

    return { success: true, data: context };
  }

  async start(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.log('MCP Server started on stdio');
  }

  async stop(): Promise<void> {
    await this.server.close();
  }
}

// Importar path al final para evitar conflictos
import * as path from 'path';