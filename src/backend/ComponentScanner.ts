// ComponentScanner - Escaneo y análisis de componentes

import * as path from 'path';
import * as fs from 'fs/promises';
import { Project, SourceFile, SyntaxKind, Node, PropertySignature, TypeAliasDeclaration, InterfaceDeclaration } from 'ts-morph';
import { glob } from 'glob';
import { ComponentInfo, ComponentProp, ComponentVariant, ComponentSlot, ComponentExample, DesignTokens } from '@shared/types';
import { COMPONENT_SCAN_PATTERNS } from '@shared/constants';
import { normalizePath, getProjectName } from '@shared/utils';

export class ComponentScanner {
  private project: Project;
  private componentCache = new Map<string, ComponentInfo>();

  constructor() {
    this.project = new Project({
      compilerOptions: {
        target: 99, // Latest
        module: 99, // ESNext
        jsx: 4, // React JSX
        allowJs: true,
        skipLibCheck: true,
        strict: false,
        noEmit: true,
      },
      skipAddingFilesFromTsConfig: true,
      skipFileDependencyResolution: true,
    });
  }

  async scanProject(projectPath: string): Promise<{ components: ComponentInfo[]; tokens: DesignTokens; scanDurationMs: number; errors: string[] }> {
    const startTime = Date.now();
    const errors: string[] = [];
    const components: ComponentInfo[] = [];

    try {
      // Encontrar archivos de componentes
      const componentFiles = await this.findComponentFiles(projectPath);

      // Procesar cada archivo
      for (const filePath of componentFiles) {
        try {
          const component = await this.scanFile(projectPath, filePath);
          if (component) {
            components.push(component);
            this.componentCache.set(filePath, component);
          }
        } catch (error) {
          errors.push(`${normalizePath(filePath, projectPath)}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }

    } catch (error) {
      errors.push(`Error general: ${error instanceof Error ? error.message : String(error)}`);
    }

    return {
      components,
      tokens: this.getEmptyTokens(),
      scanDurationMs: Date.now() - startTime,
      errors,
    };
  }

  async scanFile(projectPath: string, filePath: string): Promise<ComponentInfo | null> {
    const relativePath = normalizePath(filePath, projectPath);

    // Verificar si es un archivo de componente válido
    if (!this.isComponentFile(filePath)) {
      return null;
    }

    try {
      const sourceFile = this.project.addSourceFileAtPath(filePath);
      const components = this.extractComponents(sourceFile, filePath, relativePath, projectPath);

      // Retornar el primer componente exportado (principal)
      return components[0] || null;
    } catch (error) {
      console.error(`Error escaneando ${relativePath}:`, error);
      return null;
    }
  }

  private async findComponentFiles(projectPath: string): Promise<string[]> {
    const files: string[] = [];

    for (const pattern of COMPONENT_SCAN_PATTERNS) {
      const found = await glob(pattern, {
        cwd: projectPath,
        absolute: true,
        nodir: true,
        ignore: ['**/node_modules/**', '**/.next/**', '**/.git/**', '**/dist/**'],
      });
      files.push(...found);
    }

    // Deduplicar
    return [...new Set(files)];
  }

  private isComponentFile(filePath: string): boolean {
    const ext = path.extname(filePath);
    if (!['.tsx', '.ts', '.jsx', '.js'].includes(ext)) return false;

    const fileName = path.basename(filePath);
    // Ignorar archivos de test, config, etc.
    if (fileName.includes('.test.') || fileName.includes('.spec.') ||
        fileName.includes('.config.') || fileName.includes('.stories.')) {
      return false;
    }
    return true;
  }

  private extractComponents(sourceFile: SourceFile, filePath: string, relativePath: string, projectPath: string): ComponentInfo[] {
    const components: ComponentInfo[] = [];

    // Buscar exportaciones por defecto y nombradas
    const defaultExport = sourceFile.getDefaultExportSymbol();
    const namedExports = sourceFile.getExportSymbols();

    // Procesar exportación por defecto
    if (defaultExport) {
      const declarations = defaultExport.getDeclarations();
      for (const decl of declarations) {
        const comp = this.extractComponentFromDeclaration(decl, filePath, relativePath, projectPath, true);
        if (comp) components.push(comp);
      }
    }

    // Procesar exportaciones nombradas
    for (const exp of namedExports) {
      const declarations = exp.getDeclarations();
      for (const decl of declarations) {
        const comp = this.extractComponentFromDeclaration(decl, filePath, relativePath, projectPath, false);
        if (comp) components.push(comp);
      }
    }

    // Si no hay exports, buscar componentes en el archivo (para archivos con múltiples componentes)
    if (components.length === 0) {
      const fcDeclarations = sourceFile.getVariableDeclarations().filter(d =>
        d.getInitializer()?.getKind() === SyntaxKind.ArrowFunction ||
        d.getInitializer()?.getKind() === SyntaxKind.FunctionExpression
      );

      for (const decl of fcDeclarations) {
        const comp = this.extractComponentFromDeclaration(decl, filePath, relativePath, projectPath, false);
        if (comp) components.push(comp);
      }

      const funcDeclarations = sourceFile.getFunctions();
      for (const func of funcDeclarations) {
        const comp = this.extractComponentFromDeclaration(func, filePath, relativePath, projectPath, false);
        if (comp) components.push(comp);
      }
    }

    return components;
  }

  private extractComponentFromDeclaration(
    declaration: Node,
    filePath: string,
    relativePath: string,
    projectPath: string,
    isDefault: boolean
  ): ComponentInfo | null {
    // Obtener el nombre del componente
    let name = '';
    let props: ComponentProp[] = [];
    let description = '';

    if (declaration.getKind() === SyntaxKind.VariableDeclaration) {
      name = declaration.getName();
      const initializer = declaration.getInitializer();
      if (initializer) {
        props = this.extractPropsFromComponent(initializer);
        description = this.extractJSDoc(declaration);
      }
    } else if (declaration.getKind() === SyntaxKind.FunctionDeclaration) {
      name = declaration.getName() || '';
      props = this.extractPropsFromComponent(declaration);
      description = this.extractJSDoc(declaration);
    } else if (declaration.getKind() === SyntaxKind.ArrowFunction ||
               declaration.getKind() === SyntaxKind.FunctionExpression) {
      // Para arrow functions asignadas a variables, el nombre viene de la variable
      const parent = declaration.getParent();
      if (parent?.getKind() === SyntaxKind.VariableDeclaration) {
        name = parent.getName();
      } else if (parent?.getKind() === SyntaxKind.ExportAssignment) {
        name = path.basename(filePath, path.extname(filePath));
      }
      props = this.extractPropsFromComponent(declaration);
      description = this.extractJSDoc(declaration);
    }

    if (!name) return null;

    // Filtrar: solo componentes que parecen componentes React (props, JSX, etc.)
    if (!this.looksLikeReactComponent(declaration, props)) return null;

    // Extraer variantes, slots, ejemplos
    const variants = this.extractVariants(declaration, props);
    const slots = this.extractSlots(declaration);
    const examples = this.extractExamples(sourceFile, name);
    const previewProps = this.generatePreviewProps(props, variants);
    const category = this.categorizeComponent(name, props);

    return {
      name,
      displayName: name,
      path: filePath,
      relativePath,
      props,
      variants,
      slots,
      previewProps,
      category,
      description,
      examples,
    };
  }

  private looksLikeReactComponent(node: Node, props: ComponentProp[]): boolean {
    // Heurísticas para detectar componentes React
    const text = node.getText();

    // Debe tener props o usar JSX
    const hasProps = props.length > 0;
    const hasJSX = text.includes('<') && text.includes('>') &&
                   (text.includes('jsx') || text.includes('TSX') || text.includes('.tsx') ||
                    text.includes('return (') || text.includes('=> ('));
    const hasHooks = text.includes('useState') || text.includes('useEffect') ||
                     text.includes('useContext') || text.includes('useRef') ||
                     text.includes('useMemo') || text.includes('useCallback');
    const isForwardRef = text.includes('forwardRef');
    const isMemo = text.includes('memo(');

    return hasProps || hasJSX || hasHooks || isForwardRef || isMemo;
  }

  private extractPropsFromComponent(node: Node): ComponentProp[] {
    const props: ComponentProp[] = [];

    // Buscar parámetros de la función/componente
    let params: Node[] = [];

    if (node.getKind() === SyntaxKind.ArrowFunction ||
        node.getKind() === SyntaxKind.FunctionExpression ||
        node.getKind() === SyntaxKind.FunctionDeclaration) {
      const func = node.asKindOrThrow(SyntaxKind.ArrowFunction) ||
                   node.asKindOrThrow(SyntaxKind.FunctionExpression) ||
                   node.asKindOrThrow(SyntaxKind.FunctionDeclaration);
      params = func.getParameters();
    } else if (node.getKind() === SyntaxKind.VariableDeclaration) {
      const initializer = node.getInitializer();
      if (initializer && (initializer.getKind() === SyntaxKind.ArrowFunction ||
                          initializer.getKind() === SyntaxKind.FunctionExpression)) {
        const func = initializer.asKindOrThrow(SyntaxKind.ArrowFunction) ||
                     initializer.asKindOrThrow(SyntaxKind.FunctionExpression);
        params = func.getParameters();
      }
    }

    for (const param of params) {
      // Buscar destructuring de props
      if (param.getKind() === SyntaxKind.Parameter) {
        const paramNode = param.asKindOrThrow(SyntaxKind.Parameter);
        const name = paramNode.getName();

        // Si es destructuring: ({ prop1, prop2 }: PropsType) => ...
        if (paramNode.getStructure().name.includes('{')) {
          const type = paramNode.getType();
          const propsType = type.getApparentType();
          const properties = propsType.getProperties();

          for (const prop of properties) {
            props.push(this.extractPropFromProperty(prop));
          }
        } else {
          // Props object simple
          const type = paramNode.getType();
          const properties = type.getProperties();

          for (const prop of properties) {
            props.push(this.extractPropFromProperty(prop));
          }
        }
      }
    }

    // También buscar interface Props / type Props
    this.extractPropsFromTypeAliases(node, props);

    return this.deduplicateProps(props);
  }

  private extractPropsFromTypeAliases(node: Node, existingProps: ComponentProp[]): void {
    const sourceFile = node.getSourceFile();

    // Buscar interfaces y type aliases relacionados con Props
    const interfaces = sourceFile.getInterfaces();
    const typeAliases = sourceFile.getTypeAliases();

    for (const iface of interfaces) {
      const name = iface.getName();
      if (name.toLowerCase().includes('prop') || name.endsWith('Props')) {
        for (const prop of iface.getProperties()) {
          existingProps.push(this.extractPropFromProperty(prop));
        }
      }
    }

    for (const alias of typeAliases) {
      const name = alias.getName();
      if (name.toLowerCase().includes('prop') || name.endsWith('Props')) {
        const type = alias.getType();
        const properties = type.getProperties();
        for (const prop of properties) {
          existingProps.push(this.extractPropFromProperty(prop));
        }
      }
    }
  }

  private extractPropFromProperty(prop: any): ComponentProp {
    const name = prop.getName();
    const isOptional = prop.hasQuestionToken?.() || false;
    const type = prop.getType?.() || prop.getTypeNode?.();
    const typeStr = type?.getText?.() || 'any';

    // Detectar valor por defecto
    let defaultValue: any;
    const initializer = prop.getInitializer?.();
    if (initializer) {
      try {
        defaultValue = eval(initializer.getText()); // Cuidado: solo para valores simples
      } catch {
        defaultValue = initializer.getText();
      }
    }

    // Determinar control type
    let controlType: ComponentProp['controlType'] = 'text';
    let options: ComponentProp['options'] = [];

    const typeLower = typeStr.toLowerCase();
    if (typeLower === 'boolean' || typeLower === 'true' || typeLower === 'false') {
      controlType = 'boolean';
    } else if (typeStr.includes('|') && !typeStr.includes('ReactNode')) {
      // Union type -> select
      controlType = 'select';
      options = typeStr.split('|').map((t: string) => ({
        label: t.trim().replace(/['"]/g, ''),
        value: t.trim().replace(/['"]/g, ''),
      }));
    } else if (typeLower.includes('color')) {
      controlType = 'color';
    } else if (typeLower === 'number') {
      controlType = 'number';
    } else if (typeLower.includes('object') || typeLower.includes('record') || typeLower.includes('{')) {
      controlType = 'object';
    }

    return {
      name,
      type: typeStr,
      required: !isOptional,
      default: defaultValue,
      controlType,
      options: options.length > 0 ? options : undefined,
    };
  }

  private deduplicateProps(props: ComponentProp[]): ComponentProp[] {
    const seen = new Set<string>();
    return props.filter(p => {
      if (seen.has(p.name)) return false;
      seen.add(p.name);
      return true;
    });
  }

  private extractVariants(declaration: Node, props: ComponentProp[]): ComponentVariant[] {
    const variants: ComponentVariant[] = [];
    const text = declaration.getText();

    // Buscar props que parezcan variantes (variant, size, color, type, kind, etc.)
    const variantPropNames = ['variant', 'size', 'color', 'type', 'kind', 'appearance', 'style', 'theme', 'mode'];

    for (const prop of props) {
      if (variantPropNames.includes(prop.name.toLowerCase()) ||
          (prop.options && prop.options.length > 0)) {

        // Extraer opciones del tipo union o del default
        let options: { label: string; value: string; props: Record<string, any> }[] = [];

        if (prop.options) {
          options = prop.options.map(o => ({ label: o.label, value: o.value, props: { [prop.name]: o.value } }));
        } else if (prop.type.includes('|')) {
          const values = prop.type.split('|').map(t => t.trim().replace(/['"]/g, ''));
          options = values.map(v => ({ label: v, value: v, props: { [prop.name]: v } }));
        }

        if (options.length > 0) {
          variants.push({
            name: prop.name,
            type: 'single',
            options,
            default: prop.default?.toString() || options[0]?.value,
          });
        }
      }
    }

    // Buscar patrones de cva / class-variance-authority
    if (text.includes('cva(') || text.includes('classVarianceAuthority') || text.includes('variants:')) {
      // Intentar extraer variantes de cva (más complejo, requeriría evaluación)
      // Por ahora, detectamos que usa cva
      if (!variants.some(v => v.name === 'variant')) {
        variants.push({
          name: 'variant',
          type: 'single',
          options: [
            { label: 'default', value: 'default', props: { variant: 'default' } },
            { label: 'primary', value: 'primary', props: { variant: 'primary' } },
            { label: 'secondary', value: 'secondary', props: { variant: 'secondary' } },
            { label: 'outline', value: 'outline', props: { variant: 'outline' } },
            { label: 'ghost', value: 'ghost', props: { variant: 'ghost' } },
          ],
          default: 'default',
        });
      }
    }

    return variants;
  }

  private extractSlots(declaration: Node): ComponentSlot[] {
    const slots: ComponentSlot[] = [];
    const text = declaration.getText();

    // Detectar children prop
    const hasChildren = text.includes('children') || text.includes('{children}') || text.includes('props.children');
    if (hasChildren) {
      slots.push({
        name: 'children',
        description: 'Contenido principal del componente',
        required: false,
      });
    }

    // Detectar slots nombrados (comunes en Radix, shadcn, etc.)
    const slotPatterns = [
      /\{([A-Z][a-zA-Z]*)\}\s*=/g, // {Title} =
      /<([A-Z][a-zA-Z]*)\s*\/>/g, // <Title />
      /slot\s*=\s*["']([^"']+)["']/g, // slot="title"
    ];

    // Buscar en JSX children
    const jsxElements = this.findJSXElements(declaration);
    for (const el of jsxElements) {
      const slotName = el.getAttribute('slot')?.getValue?.();
      if (slotName && !slots.some(s => s.name === slotName)) {
        slots.push({
          name: slotName,
          description: `Slot: ${slotName}`,
          required: false,
        });
      }
    }

    return slots;
  }

  private findJSXElements(node: Node): any[] {
    const elements: any[] = [];

    node.forEachChild(child => {
      if (child.getKind() === SyntaxKind.JsxElement || child.getKind() === SyntaxKind.JsxSelfClosingElement) {
        elements.push(child);
      }
      elements.push(...this.findJSXElements(child));
    });

    return elements;
  }

  private extractExamples(sourceFile: SourceFile, componentName: string): ComponentExample[] {
    const examples: ComponentExample[] = [];

    // Buscar archivos de historias (.stories.tsx) o ejemplos en el mismo archivo
    // Por ahora, generamos ejemplos básicos basados en variants
    return examples;
  }

  private generatePreviewProps(props: ComponentProp[], variants: ComponentVariant[]): Record<string, any> {
    const preview: Record<string, any> = {};

    // Valores por defecto de props requeridas
    for (const prop of props) {
      if (prop.required && prop.default !== undefined) {
        preview[prop.name] = prop.default;
      } else if (prop.required) {
        // Generar valor de ejemplo basado en tipo
        preview[prop.name] = this.generateExampleValue(prop);
      }
    }

    // Aplicar defaults de variants
    for (const variant of variants) {
      if (variant.default && !preview[variant.name]) {
        preview[variant.name] = variant.default;
      }
    }

    return preview;
  }

  private generateExampleValue(prop: ComponentProp): any {
    const type = prop.type.toLowerCase();

    if (type === 'string') return prop.name.includes('label') || prop.name.includes('title') ? 'Ejemplo' : 'Valor';
    if (type === 'number') return 0;
    if (type === 'boolean') return false;
    if (type.includes('color')) return '#3b82f6';
    if (type.includes('on') && type.includes('click')) return () => {};
    if (prop.options && prop.options.length > 0) return prop.options[0].value;

    return null;
  }

  private categorizeComponent(name: string, props: ComponentProp[]): ComponentInfo['category'] {
    const nameLower = name.toLowerCase();

    if (nameLower.includes('button') || nameLower.includes('btn')) return 'button';
    if (nameLower.includes('input') || nameLower.includes('textarea') || nameLower.includes('select') || nameLower.includes('field')) return 'input';
    if (nameLower.includes('card')) return 'card';
    if (nameLower.includes('nav') || nameLower.includes('menu') || nameLower.includes('tab') || nameLower.includes('breadcrumb') || nameLower.includes('pagination')) return 'navigation';
    if (nameLower.includes('alert') || nameLower.includes('toast') || nameLower.includes('modal') || nameLower.includes('dialog') || nameLower.includes('tooltip') || nameLower.includes('popover')) return 'feedback';
    if (nameLower.includes('table') || nameLower.includes('list') || nameLower.includes('grid') || nameLower.includes('chart') || nameLower.includes('stat') || nameLower.includes('badge') || nameLower.includes('avatar')) return 'data-display';
    if (nameLower.includes('container') || nameLower.includes('wrapper') || nameLower.includes('layout') || nameLower.includes('flex') || nameLower.includes('grid') || nameLower.includes('stack') || nameLower.includes('spacer') || nameLower.includes('divider')) return 'layout';

    return 'custom';
  }

  private extractJSDoc(node: Node): string {
    const jsDocs = node.getJsDocs();
    if (jsDocs.length > 0) {
      return jsDocs[0].getComment().trim();
    }
    return '';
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

  getCachedComponent(filePath: string): ComponentInfo | null {
    return this.componentCache.get(filePath) || null;
  }

  clearCache(): void {
    this.componentCache.clear();
    this.project.getSourceFiles().forEach(sf => this.project.removeSourceFile(sf));
  }
}