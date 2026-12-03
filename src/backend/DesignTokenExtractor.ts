// DesignTokenExtractor - Extracción y normalización de design tokens de múltiples fuentes

import * as path from 'path';
import * as fs from 'fs/promises';
import * as postcss from 'postcss';
import postcssValueParser from 'postcss-value-parser';
import { glob } from 'glob';
import { DesignTokens, TokenSource, ColorToken, SpacingToken, RadiusToken, ShadowToken, TypographyToken, BreakpointToken, ZIndexToken, TransitionToken } from '@shared/types';
import { TOKEN_SOURCE_PATTERNS } from '@shared/constants';
import { readJsonFile, findFirstFile, normalizePath, fileExists } from '@shared/utils';

export class DesignTokenExtractor {
  private tokenCache = new Map<string, DesignTokens>();

  async extractTokens(projectPath: string, sources?: string[]): Promise<{ tokens: DesignTokens; sources: { type: string; path: string; success: boolean; error?: string }[]; durationMs: number }> {
    const startTime = Date.now();
    const results: { type: string; path: string; success: boolean; error?: string }[] = [];
    const allTokens: DesignTokens = this.getEmptyTokens();

    const sourceTypes = sources || Object.keys(TOKEN_SOURCE_PATTERNS);

    for (const sourceType of sourceTypes) {
      const patterns = TOKEN_SOURCE_PATTERNS[sourceType as keyof typeof TOKEN_SOURCE_PATTERNS];
      if (!patterns) continue;

      for (const pattern of patterns) {
        try {
          const filePath = await findFirstFile([pattern], projectPath);
          if (!filePath) {
            results.push({ type: sourceType, path: pattern, success: false, error: 'Archivo no encontrado' });
            continue;
          }

          const relativePath = normalizePath(filePath, projectPath);
          let extracted: Partial<DesignTokens> = {};

          switch (sourceType) {
            case 'tailwind':
              extracted = await this.extractFromTailwindConfig(filePath, projectPath);
              break;
            case 'css-vars':
              extracted = await this.extractFromCSSVariables(filePath, projectPath);
              break;
            case 'theme-json':
              extracted = await this.extractFromThemeJSON(filePath);
              break;
            case 'shadcn':
              extracted = await this.extractFromShadcnConfig(filePath);
              break;
            case 'figma':
              extracted = await this.extractFromFigmaTokens(filePath);
              break;
          }

          // Merge con prioridad
          this.mergeTokens(allTokens, extracted, sourceType, relativePath);
          results.push({ type: sourceType, path: relativePath, success: true });

        } catch (error) {
          results.push({
            type: sourceType,
            path: pattern,
            success: false,
            error: error instanceof Error ? error.message : String(error)
          });
        }
      }
    }

    // Post-procesamiento: normalizar, deduplicar, generar shades
    this.normalizeTokens(allTokens);
    this.generateColorShades(allTokens);

    const durationMs = Date.now() - startTime;
    return { tokens: allTokens, sources: results, durationMs };
  }

  // ========== Tailwind Config ==========

  private async extractFromTailwindConfig(configPath: string, projectPath: string): Promise<Partial<DesignTokens>> {
    const content = await fs.readFile(configPath, 'utf-8');

    // Evaluar el config de forma segura
    const config = this.evaluateTailwindConfig(content, configPath);
    if (!config) return {};

    const tokens: Partial<DesignTokens> = {};

    // Colores
    if (config.theme?.extend?.colors || config.theme?.colors) {
      const colors = { ...config.theme.colors, ...config.theme?.extend?.colors };
      tokens.colors = this.parseTailwindColors(colors);
    }

    // Espaciado
    if (config.theme?.extend?.spacing || config.theme?.spacing) {
      const spacing = { ...config.theme.spacing, ...config.theme?.extend?.spacing };
      tokens.spacing = this.parseTailwindSpacing(spacing);
    }

    // Border radius
    if (config.theme?.extend?.borderRadius || config.theme?.borderRadius) {
      const radius = { ...config.theme.borderRadius, ...config.theme?.extend?.borderRadius };
      tokens.radius = this.parseTailwindRadius(radius);
    }

    // Sombras
    if (config.theme?.extend?.boxShadow || config.theme?.boxShadow) {
      const shadows = { ...config.theme.boxShadow, ...config.theme?.extend?.boxShadow };
      tokens.shadows = this.parseTailwindShadows(shadows);
    }

    // Tipografía
    if (config.theme?.extend?.fontFamily || config.theme?.fontFamily ||
        config.theme?.extend?.fontSize || config.theme?.fontSize) {
      tokens.typography = this.parseTailwindTypography(config.theme);
    }

    // Breakpoints
    if (config.theme?.extend?.screens || config.theme?.screens) {
      const screens = { ...config.theme.screens, ...config.theme?.extend?.screens };
      tokens.breakpoints = this.parseTailwindBreakpoints(screens);
    }

    // Z-index
    if (config.theme?.extend?.zIndex || config.theme?.zIndex) {
      const zIndex = { ...config.theme.zIndex, ...config.theme?.extend?.zIndex };
      tokens.zIndex = this.parseTailwindZIndex(zIndex);
    }

    // Transiciones
    if (config.theme?.extend?.transitionDuration || config.theme?.transitionDuration ||
        config.theme?.extend?.transitionTimingFunction || config.theme?.transitionTimingFunction) {
      tokens.transitions = this.parseTailwindTransitions(config.theme);
    }

    return tokens;
  }

  private evaluateTailwindConfig(content: string, configPath: string): any {
    try {
      // Crear un contexto de evaluación seguro
      const module = { exports: {} };
      const require = (name: string) => {
        if (name === 'path') return path;
        if (name === 'fs') return fs;
        // Permitir require de archivos locales
        if (name.startsWith('.')) {
          const resolvedPath = path.resolve(path.dirname(configPath), name);
          return require(resolvedPath);
        }
        return {};
      };

      // Ejecutar el config
      const func = new Function('module', 'exports', 'require', 'path', 'fs', content);
      func(module, module.exports, require, path, fs);

      return module.exports.default || module.exports;
    } catch (error) {
      // Fallback: intentar parsear como JSON
      try {
        return JSON.parse(content);
      } catch {
        console.warn(`No se pudo evaluar tailwind.config: ${error}`);
        return null;
      }
    }
  }

  private parseTailwindColors(colors: Record<string, any>): ColorToken[] {
    const tokens: ColorToken[] = [];

    for (const [name, value] of Object.entries(colors)) {
      if (typeof value === 'string') {
        // Color simple
        tokens.push({
          name,
          value,
          tailwindPath: `colors.${name}`,
          category: this.categorizeColor(name),
        });
      } else if (typeof value === 'object' && value !== null) {
        // Color con shades: { 50: '#fff', 100: '#f0f0f0', ... }
        const shades: Record<string, string> = {};
        for (const [shade, shadeValue] of Object.entries(value)) {
          if (typeof shadeValue === 'string') {
            shades[shade] = shadeValue;
          }
        }

        if (Object.keys(shades).length > 0) {
          tokens.push({
            name,
            value: shades[500] || shades[DEFAULT_SHADE] || Object.values(shades)[0],
            tailwindPath: `colors.${name}`,
            category: this.categorizeColor(name),
            shades,
            opacity: true,
          });
        }
      }
    }

    return tokens;
  }

  private parseTailwindSpacing(spacing: Record<string, any>): SpacingToken[] {
    const tokens: SpacingToken[] = [];

    for (const [name, value] of Object.entries(spacing)) {
      if (typeof value === 'string') {
        const px = this.parseSpacingToPx(value);
        tokens.push({
          name,
          value,
          px,
          rem: px / 16,
          tailwindPath: `spacing.${name}`,
        });
      }
    }

    return tokens;
  }

  private parseTailwindRadius(radius: Record<string, any>): RadiusToken[] {
    const tokens: RadiusToken[] = [];

    for (const [name, value] of Object.entries(radius)) {
      if (typeof value === 'string') {
        tokens.push({
          name,
          value,
          tailwindPath: `borderRadius.${name}`,
        });
      }
    }

    return tokens;
  }

  private parseTailwindShadows(shadows: Record<string, any>): ShadowToken[] {
    const tokens: ShadowToken[] = [];

    for (const [name, value] of Object.entries(shadows)) {
      if (typeof value === 'string') {
        tokens.push({
          name,
          value,
          tailwindPath: `boxShadow.${name}`,
        });
      }
    }

    return tokens;
  }

  private parseTailwindTypography(theme: any): TypographyToken[] {
    const tokens: TypographyToken[] = [];

    // Font families
    const fontFamilies = { ...theme.fontFamily, ...theme.extend?.fontFamily };
    for (const [name, value] of Object.entries(fontFamilies)) {
      if (Array.isArray(value)) {
        tokens.push({
          name,
          fontFamily: value.join(', '),
          fontSize: '1rem',
          fontWeight: 400,
          lineHeight: 1.5,
          tailwindPath: `fontFamily.${name}`,
        });
      }
    }

    // Font sizes
    const fontSizes = { ...theme.fontSize, ...theme.extend?.fontSize };
    for (const [name, value] of Object.entries(fontSizes)) {
      let fontSize = '1rem';
      let fontWeight = 400;
      let lineHeight = 1.5;
      let letterSpacing = '0';

      if (Array.isArray(value)) {
        fontSize = value[0];
        if (value[1] && typeof value[1] === 'object') {
          lineHeight = value[1].lineHeight || lineHeight;
          fontWeight = value[1].fontWeight || fontWeight;
          letterSpacing = value[1].letterSpacing || letterSpacing;
        } else if (typeof value[1] === 'string') {
          lineHeight = value[1];
        }
      } else if (typeof value === 'string') {
        fontSize = value;
      }

      tokens.push({
        name,
        fontFamily: 'inherit',
        fontSize,
        fontWeight,
        lineHeight,
        letterSpacing,
        tailwindPath: `fontSize.${name}`,
      });
    }

    return tokens;
  }

  private parseTailwindBreakpoints(screens: Record<string, any>): BreakpointToken[] {
    const tokens: BreakpointToken[] = [];

    for (const [name, value] of Object.entries(screens)) {
      if (typeof value === 'string') {
        const minWidth = this.parseBreakpointToPx(value);
        tokens.push({
          name,
          value,
          minWidth,
          tailwindPath: `screens.${name}`,
        });
      }
    }

    // Ordenar por minWidth
    return tokens.sort((a, b) => a.minWidth - b.minWidth);
  }

  private parseTailwindZIndex(zIndex: Record<string, any>): ZIndexToken[] {
    const tokens: ZIndexToken[] = [];

    for (const [name, value] of Object.entries(zIndex)) {
      if (typeof value === 'number' || typeof value === 'string') {
        tokens.push({
          name,
          value,
          tailwindPath: `zIndex.${name}`,
        });
      }
    }

    return tokens;
  }

  private parseTailwindTransitions(theme: any): TransitionToken[] {
    const tokens: TransitionToken[] = [];

    const durations = { ...theme.transitionDuration, ...theme.extend?.transitionDuration };
    const timings = { ...theme.transitionTimingFunction, ...theme.extend?.transitionTimingFunction };

    for (const [name, value] of Object.entries(durations)) {
      if (typeof value === 'string') {
        tokens.push({
          name: `duration-${name}`,
          value,
          tailwindPath: `transitionDuration.${name}`,
        });
      }
    }

    for (const [name, value] of Object.entries(timings)) {
      if (typeof value === 'string') {
        tokens.push({
          name: `ease-${name}`,
          value,
          tailwindPath: `transitionTimingFunction.${name}`,
        });
      }
    }

    return tokens;
  }

  // ========== CSS Variables ==========

  private async extractFromCSSVariables(cssPath: string, projectPath: string): Promise<Partial<DesignTokens>> {
    const content = await fs.readFile(cssPath, 'utf-8');
    const tokens: Partial<DesignTokens> = {};

    // Parsear CSS con PostCSS
    const root = postcss.parse(content);

    root.walkDecls(decl => {
      if (decl.prop.startsWith('--')) {
        const name = decl.prop.slice(2); // Quitar --
        const value = decl.value.trim();

        // Categorizar por nombre
        if (this.isColorVariable(name, value)) {
          if (!tokens.colors) tokens.colors = [];
          tokens.colors.push({
            name,
            value,
            cssVar: `--${name}`,
            category: this.categorizeColor(name),
          });
        } else if (this.isSpacingVariable(name)) {
          if (!tokens.spacing) tokens.spacing = [];
          const px = this.parseSpacingToPx(value);
          tokens.spacing.push({
            name,
            value,
            px,
            rem: px / 16,
            cssVar: `--${name}`,
          });
        } else if (this.isRadiusVariable(name)) {
          if (!tokens.radius) tokens.radius = [];
          tokens.radius.push({
            name,
            value,
            cssVar: `--${name}`,
          });
        } else if (this.isShadowVariable(name)) {
          if (!tokens.shadows) tokens.shadows = [];
          tokens.shadows.push({
            name,
            value,
            cssVar: `--${name}`,
          });
        } else if (this.isTypographyVariable(name)) {
          if (!tokens.typography) tokens.typography = [];
          tokens.typography.push({
            name,
            fontFamily: value,
            fontSize: '1rem',
            fontWeight: 400,
            lineHeight: 1.5,
            cssVar: `--${name}`,
          });
        } else if (this.isBreakpointVariable(name)) {
          if (!tokens.breakpoints) tokens.breakpoints = [];
          tokens.breakpoints.push({
            name,
            value,
            minWidth: this.parseBreakpointToPx(value),
            cssVar: `--${name}`,
          });
        } else if (this.isZIndexVariable(name)) {
          if (!tokens.zIndex) tokens.zIndex = [];
          tokens.zIndex.push({
            name,
            value: parseInt(value) || value,
            cssVar: `--${name}`,
          });
        } else if (this.isTransitionVariable(name)) {
          if (!tokens.transitions) tokens.transitions = [];
          tokens.transitions.push({
            name,
            value,
            cssVar: `--${name}`,
          });
        }
      }
    });

    return tokens;
  }

  private isColorVariable(name: string, value: string): boolean {
    const colorPatterns = ['color', 'bg', 'background', 'border', 'text', 'accent', 'primary', 'secondary', 'success', 'warning', 'error', 'danger', 'info', 'muted', 'surface'];
    const isColorName = colorPatterns.some(p => name.toLowerCase().includes(p));
    const isColorValue = /^(#|rgb|hsl|oklab|oklch)/i.test(value.trim());
    return isColorName || isColorValue;
  }

  private isSpacingVariable(name: string): boolean {
    return ['space', 'gap', 'padding', 'margin', 'inset', 'offset'].some(p => name.toLowerCase().includes(p));
  }

  private isRadiusVariable(name: string): boolean {
    return ['radius', 'rounded', 'corner'].some(p => name.toLowerCase().includes(p));
  }

  private isShadowVariable(name: string): boolean {
    return ['shadow', 'elevation', 'depth'].some(p => name.toLowerCase().includes(p));
  }

  private isTypographyVariable(name: string): boolean {
    return ['font', 'type', 'text', 'leading', 'tracking'].some(p => name.toLowerCase().includes(p));
  }

  private isBreakpointVariable(name: string): boolean {
    return ['breakpoint', 'screen', 'container', 'width'].some(p => name.toLowerCase().includes(p));
  }

  private isZIndexVariable(name: string): boolean {
    return ['z-index', 'zindex', 'layer', 'level'].some(p => name.toLowerCase().includes(p));
  }

  private isTransitionVariable(name: string): boolean {
    return ['transition', 'duration', 'easing', 'timing', 'animation'].some(p => name.toLowerCase().includes(p));
  }

  // ========== Theme JSON ==========

  private async extractFromThemeJSON(filePath: string): Promise<Partial<DesignTokens>> {
    const data = await readJsonFile<any>(filePath);
    if (!data) return {};

    const tokens: Partial<DesignTokens> = {};

    // Formato Figma Tokens / Style Dictionary
    if (data.color) {
      tokens.colors = this.parseThemeColors(data.color);
    }
    if (data.spacing) {
      tokens.spacing = this.parseThemeSpacing(data.spacing);
    }
    if (data.borderRadius || data.radius) {
      tokens.radius = this.parseThemeRadius(data.borderRadius || data.radius);
    }
    if (data.shadow || data.boxShadow) {
      tokens.shadows = this.parseThemeShadows(data.shadow || data.boxShadow);
    }
    if (data.typography || data.fontFamily || data.fontSize) {
      tokens.typography = this.parseThemeTypography(data);
    }
    if (data.breakpoint || data.screen) {
      tokens.breakpoints = this.parseThemeBreakpoints(data.breakpoint || data.screen);
    }
    if (data.zIndex) {
      tokens.zIndex = this.parseThemeZIndex(data.zIndex);
    }
    if (data.transition || data.animation) {
      tokens.transitions = this.parseThemeTransitions(data.transition || data.animation);
    }

    return tokens;
  }

  private parseThemeColors(colors: any): ColorToken[] {
    const tokens: ColorToken[] = [];

    const flatten = (obj: any, prefix = ''): Record<string, string> => {
      const result: Record<string, string> = {};
      for (const [key, value] of Object.entries(obj)) {
        const newKey = prefix ? `${prefix}.${key}` : key;
        if (typeof value === 'string') {
          result[newKey] = value;
        } else if (typeof value === 'object' && value !== null && !value.value) {
          Object.assign(result, flatten(value, newKey));
        } else if (value && typeof value === 'object' && value.value) {
          result[newKey] = value.value;
        }
      }
      return result;
    };

    const flatColors = flatten(colors);
    for (const [name, value] of Object.entries(flatColors)) {
      tokens.push({
        name: name.replace(/\./g, '-'),
        value,
        category: this.categorizeColor(name),
      });
    }

    return tokens;
  }

  private parseThemeSpacing(spacing: any): SpacingToken[] {
    const tokens: SpacingToken[] = [];

    const flatten = (obj: any, prefix = ''): Record<string, string> => {
      const result: Record<string, string> = {};
      for (const [key, value] of Object.entries(obj)) {
        const newKey = prefix ? `${prefix}.${key}` : key;
        if (typeof value === 'string' || typeof value === 'number') {
          result[newKey] = String(value);
        } else if (typeof value === 'object' && value !== null) {
          Object.assign(result, flatten(value, newKey));
        }
      }
      return result;
    };

    const flat = flatten(spacing);
    for (const [name, value] of Object.entries(flat)) {
      const px = this.parseSpacingToPx(value);
      tokens.push({
        name: name.replace(/\./g, '-'),
        value,
        px,
        rem: px / 16,
      });
    }

    return tokens;
  }

  private parseThemeRadius(radius: any): RadiusToken[] {
    const tokens: RadiusToken[] = [];

    const flatten = (obj: any, prefix = ''): Record<string, string> => {
      const result: Record<string, string> = {};
      for (const [key, value] of Object.entries(obj)) {
        const newKey = prefix ? `${prefix}.${key}` : key;
        if (typeof value === 'string') {
          result[newKey] = value;
        } else if (typeof value === 'object' && value !== null) {
          Object.assign(result, flatten(value, newKey));
        }
      }
      return result;
    };

    const flat = flatten(radius);
    for (const [name, value] of Object.entries(flat)) {
      tokens.push({
        name: name.replace(/\./g, '-'),
        value,
      });
    }

    return tokens;
  }

  private parseThemeShadows(shadows: any): ShadowToken[] {
    const tokens: ShadowToken[] = [];

    const flatten = (obj: any, prefix = ''): Record<string, string> => {
      const result: Record<string, string> = {};
      for (const [key, value] of Object.entries(obj)) {
        const newKey = prefix ? `${prefix}.${key}` : key;
        if (typeof value === 'string') {
          result[newKey] = value;
        } else if (typeof value === 'object' && value !== null) {
          Object.assign(result, flatten(value, newKey));
        }
      }
      return result;
    };

    const flat = flatten(shadows);
    for (const [name, value] of Object.entries(flat)) {
      tokens.push({
        name: name.replace(/\./g, '-'),
        value,
      });
    }

    return tokens;
  }

  private parseThemeTypography(data: any): TypographyToken[] {
    const tokens: TypographyToken[] = [];

    // Font families
    if (data.fontFamily) {
      const flat = this.flattenTokens(data.fontFamily);
      for (const [name, value] of Object.entries(flat)) {
        tokens.push({
          name: name.replace(/\./g, '-'),
          fontFamily: value,
          fontSize: '1rem',
          fontWeight: 400,
          lineHeight: 1.5,
        });
      }
    }

    // Font sizes
    if (data.fontSize) {
      const flat = this.flattenTokens(data.fontSize);
      for (const [name, value] of Object.entries(flat)) {
        tokens.push({
          name: name.replace(/\./g, '-'),
          fontFamily: 'inherit',
          fontSize: value,
          fontWeight: 400,
          lineHeight: 1.5,
        });
      }
    }

    // Font weights
    if (data.fontWeight) {
      const flat = this.flattenTokens(data.fontWeight);
      for (const [name, value] of Object.entries(flat)) {
        tokens.push({
          name: `weight-${name.replace(/\./g, '-')}`,
          fontFamily: 'inherit',
          fontSize: '1rem',
          fontWeight: parseInt(value) || value,
          lineHeight: 1.5,
        });
      }
    }

    // Line heights
    if (data.lineHeight) {
      const flat = this.flattenTokens(data.lineHeight);
      for (const [name, value] of Object.entries(flat)) {
        tokens.push({
          name: `leading-${name.replace(/\./g, '-')}`,
          fontFamily: 'inherit',
          fontSize: '1rem',
          fontWeight: 400,
          lineHeight: parseFloat(value) || value,
        });
      }
    }

    return tokens;
  }

  private parseThemeBreakpoints(breakpoints: any): BreakpointToken[] {
    const tokens: BreakpointToken[] = [];

    const flat = this.flattenTokens(breakpoints);
    for (const [name, value] of Object.entries(flat)) {
      tokens.push({
        name: name.replace(/\./g, '-'),
        value,
        minWidth: this.parseBreakpointToPx(value),
      });
    }

    return tokens.sort((a, b) => a.minWidth - b.minWidth);
  }

  private parseThemeZIndex(zIndex: any): ZIndexToken[] {
    const tokens: ZIndexToken[] = [];

    const flat = this.flattenTokens(zIndex);
    for (const [name, value] of Object.entries(flat)) {
      tokens.push({
        name: name.replace(/\./g, '-'),
        value: parseInt(value) || value,
      });
    }

    return tokens;
  }

  private parseThemeTransitions(transitions: any): TransitionToken[] {
    const tokens: TransitionToken[] = [];

    const flat = this.flattenTokens(transitions);
    for (const [name, value] of Object.entries(flat)) {
      tokens.push({
        name: name.replace(/\./g, '-'),
        value,
      });
    }

    return tokens;
  }

  private flattenTokens(obj: any, prefix = ''): Record<string, any> {
    const result: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
      const newKey = prefix ? `${prefix}.${key}` : key;
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        result[newKey] = value;
      } else if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        Object.assign(result, this.flattenTokens(value, newKey));
      }
    }
    return result;
  }

  // ========== Shadcn Config ==========

  private async extractFromShadcnConfig(filePath: string): Promise<Partial<DesignTokens>> {
    const data = await readJsonFile<any>(filePath);
    if (!data) return {};

    // shadcn/ui usa tailwind config, pero puede tener info de estilo
    const tokens: Partial<DesignTokens> = {};

    if (data.style) {
      // new-york, default, etc.
    }

    if (data.tailwind?.cssVariables) {
      // Indica que usa CSS variables
    }

    return tokens;
  }

  // ========== Figma Tokens ==========

  private async extractFromFigmaTokens(filePath: string): Promise<Partial<DesignTokens>> {
    const data = await readJsonFile<any>(filePath);
    if (!data) return {};

    // Formato Figma Tokens plugin
    return this.extractFromThemeJSON(filePath);
  }

  // ========== Utilidades de parsing ==========

  private parseSpacingToPx(value: string): number {
    const trimmed = value.trim();

    if (trimmed.endsWith('px')) {
      return parseFloat(trimmed);
    }
    if (trimmed.endsWith('rem')) {
      return parseFloat(trimmed) * 16;
    }
    if (trimmed.endsWith('em')) {
      return parseFloat(trimmed) * 16;
    }
    if (/^\d+$/.test(trimmed)) {
      return parseInt(trimmed);
    }

    // Intentar evaluar expresiones simples
    try {
      return eval(trimmed) * (trimmed.includes('rem') ? 16 : 1);
    } catch {
      return 0;
    }
  }

  private parseBreakpointToPx(value: string): number {
    const trimmed = value.trim();

    if (trimmed.endsWith('px')) {
      return parseFloat(trimmed);
    }
    if (trimmed.endsWith('rem')) {
      return parseFloat(trimmed) * 16;
    }
    if (trimmed.endsWith('em')) {
      return parseFloat(trimmed) * 16;
    }

    return parseFloat(trimmed) || 0;
  }

  private categorizeColor(name: string): ColorToken['category'] {
    const lower = name.toLowerCase();

    if (lower.includes('primary') || lower.includes('brand')) return 'primary';
    if (lower.includes('secondary')) return 'secondary';
    if (lower.includes('success') || lower.includes('green')) return 'success';
    if (lower.includes('warning') || lower.includes('yellow') || lower.includes('amber') || lower.includes('orange')) return 'warning';
    if (lower.includes('error') || lower.includes('danger') || lower.includes('red') || lower.includes('destructive')) return 'error';
    if (lower.includes('info') || lower.includes('blue') || lower.includes('cyan') || lower.includes('sky')) return 'error'; // info -> error category
    if (lower.includes('muted') || lower.includes('gray') || lower.includes('grey') || lower.includes('neutral') || lower.includes('stone') || lower.includes('slate') || lower.includes('zinc')) return 'neutral';
    if (lower.includes('surface') || lower.includes('background') || lower.includes('bg') || lower.includes('canvas')) return 'surface';

    return 'custom';
  }

  // ========== Merge & Normalize ==========

  private mergeTokens(target: DesignTokens, source: Partial<DesignTokens>, sourceType: string, sourcePath: string): void {
    const priority = this.getSourcePriority(sourceType);

    // Agregar fuente
    target.rawSources.push({
      type: sourceType as any,
      path: sourcePath,
      priority,
      tokens: source as any,
    });

    // Merge por categoría con prioridad
    if (source.colors) {
      target.colors = this.mergeTokenArrays(target.colors, source.colors, priority);
    }
    if (source.spacing) {
      target.spacing = this.mergeTokenArrays(target.spacing, source.spacing, priority);
    }
    if (source.radius) {
      target.radius = this.mergeTokenArrays(target.radius, source.radius, priority);
    }
    if (source.shadows) {
      target.shadows = this.mergeTokenArrays(target.shadows, source.shadows, priority);
    }
    if (source.typography) {
      target.typography = this.mergeTokenArrays(target.typography, source.typography, priority);
    }
    if (source.breakpoints) {
      target.breakpoints = this.mergeTokenArrays(target.breakpoints, source.breakpoints, priority);
    }
    if (source.zIndex) {
      target.zIndex = this.mergeTokenArrays(target.zIndex, source.zIndex, priority);
    }
    if (source.transitions) {
      target.transitions = this.mergeTokenArrays(target.transitions, source.transitions, priority);
    }
  }

  private getSourcePriority(sourceType: string): number {
    const priorities: Record<string, number> = {
      tailwind: 100,
      'css-vars': 90,
      shadcn: 80,
      'theme-json': 70,
      figma: 60,
      manual: 50,
    };
    return priorities[sourceType] || 0;
  }

  private mergeTokenArrays<T extends { name: string }>(target: T[], source: T[], priority: number): T[] {
    const map = new Map<string, { token: T; priority: number }>();

    // Agregar existentes
    for (const token of target) {
      map.set(token.name, { token, priority: 0 });
    }

    // Merge con source (prioridad más alta gana)
    for (const token of source) {
      const existing = map.get(token.name);
      if (!existing || priority > existing.priority) {
        map.set(token.name, { token, priority });
      }
    }

    return Array.from(map.values()).map(v => v.token);
  }

  private normalizeTokens(tokens: DesignTokens): void {
    // Deduplicar por nombre en cada categoría
    tokens.colors = this.deduplicateByName(tokens.colors);
    tokens.spacing = this.deduplicateByName(tokens.spacing);
    tokens.radius = this.deduplicateByName(tokens.radius);
    tokens.shadows = this.deduplicateByName(tokens.shadows);
    tokens.typography = this.deduplicateByName(tokens.typography);
    tokens.breakpoints = this.deduplicateByName(tokens.breakpoints);
    tokens.zIndex = this.deduplicateByName(tokens.zIndex);
    tokens.transitions = this.deduplicateByName(tokens.transitions);
  }

  private deduplicateByName<T extends { name: string }>(array: T[]): T[] {
    const seen = new Set<string>();
    return array.filter(item => {
      if (seen.has(item.name)) return false;
      seen.add(item.name);
      return true;
    });
  }

  private generateColorShades(tokens: DesignTokens): void {
    for (const color of tokens.colors) {
      if (color.shades && Object.keys(color.shades).length > 0) continue;

      // Generar shades básicas si tenemos un color base
      if (color.value && !color.shades) {
        color.shades = this.generateShadesFromBase(color.value);
      }
    }
  }

  private generateShadesFromBase(baseColor: string): Record<string, string> {
    // Generar escala de 50-950 usando interpolación simple
    // En producción se usaría una librería como chroma.js
    const shades: Record<string, string> = {};

    // Por ahora, solo retornamos el color base
    // TODO: Implementar generación real de shades
    shades[500] = baseColor;

    return shades;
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

  // Constantes
  private static readonly DEFAULT_SHADE = '500';
}

const DEFAULT_SHADE = '500';