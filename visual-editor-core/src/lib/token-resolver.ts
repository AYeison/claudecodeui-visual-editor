// token-resolver.ts - Resolución de design tokens a valores CSS

export interface DesignTokens {
  colors: ColorToken[];
  spacing: SpacingToken[];
  radius: RadiusToken[];
  shadows: ShadowToken[];
  typography: TypographyToken[];
  breakpoints: BreakpointToken[];
}

export interface ColorToken {
  name: string;
  value: string;
  cssVar?: string;
  tailwindPath?: string;
  category: string;
  shades?: Record<string, string>;
}

export interface SpacingToken {
  name: string;
  value: string;
  px: number;
  rem: number;
  tailwindPath?: string;
}

export interface RadiusToken {
  name: string;
  value: string;
  tailwindPath?: string;
}

export interface ShadowToken {
  name: string;
  value: string;
  tailwindPath?: string;
}

export interface TypographyToken {
  name: string;
  fontFamily: string;
  fontSize: string;
  fontWeight: number | string;
  lineHeight: string | number;
  letterSpacing?: string;
  tailwindPath?: string;
}

export interface BreakpointToken {
  name: string;
  value: string;
  minWidth: number;
  tailwindPath?: string;
}

export class TokenResolver {
  private tokens: DesignTokens;
  private cssVarMap = new Map<string, string>();

  constructor(tokens: DesignTokens) {
    this.tokens = tokens;
    this.buildCssVarMap();
  }

  private buildCssVarMap(): void {
    // Mapear tokens a variables CSS
    for (const color of this.tokens.colors) {
      if (color.cssVar) {
        this.cssVarMap.set(color.tailwindPath || `colors.${color.name}`, color.cssVar);
        if (color.shades) {
          for (const [shade, value] of Object.entries(color.shades)) {
            this.cssVarMap.set(`${color.tailwindPath || `colors.${color.name}`}.${shade}`, `${color.cssVar}-${shade}`);
          }
        }
      }
    }

    for (const spacing of this.tokens.spacing) {
      if (spacing.tailwindPath) {
        this.cssVarMap.set(spacing.tailwindPath, `--spacing-${spacing.name}`);
      }
    }

    for (const radius of this.tokens.radius) {
      if (radius.tailwindPath) {
        this.cssVarMap.set(radius.tailwindPath, `--radius-${radius.name}`);
      }
    }

    for (const shadow of this.tokens.shadows) {
      if (shadow.tailwindPath) {
        this.cssVarMap.set(shadow.tailwindPath, `--shadow-${shadow.name}`);
      }
    }
  }

  // Resolver valor de token a CSS
  resolveColor(path: string): string {
    // Buscar en tailwind path
    const cssVar = this.cssVarMap.get(path);
    if (cssVar) return `var(${cssVar})`;

    // Buscar por nombre
    const color = this.tokens.colors.find(c => c.tailwindPath === path || c.name === path);
    if (color) return color.value;

    // Buscar shade
    const parts = path.split('.');
    if (parts.length >= 3 && parts[0] === 'colors') {
      const basePath = parts.slice(0, -1).join('.');
      const shade = parts[parts.length - 1];
      const baseColor = this.tokens.colors.find(c => c.tailwindPath === basePath);
      if (baseColor?.shades?.[shade]) {
        return baseColor.shades[shade];
      }
    }

    return path; // Retornar tal cual si no se encuentra
  }

  resolveSpacing(path: string): string {
    const cssVar = this.cssVarMap.get(path);
    if (cssVar) return `var(${cssVar})`;

    const spacing = this.tokens.spacing.find(s => s.tailwindPath === path || s.name === path);
    if (spacing) return spacing.value;

    return path;
  }

  resolveRadius(path: string): string {
    const cssVar = this.cssVarMap.get(path);
    if (cssVar) return `var(${cssVar})`;

    const radius = this.tokens.radius.find(r => r.tailwindPath === path || r.name === path);
    if (radius) return radius.value;

    return path;
  }

  resolveShadow(path: string): string {
    const cssVar = this.cssVarMap.get(path);
    if (cssVar) return `var(${cssVar})`;

    const shadow = this.tokens.shadows.find(s => s.tailwindPath === path || s.name === path);
    if (shadow) return shadow.value;

    return path;
  }

  // Generar CSS variables para inyectar en el iframe
  generateCSSVariables(): string {
    const lines: string[] = ['/* Design Tokens CSS Variables */', ':root {'];

    for (const color of this.tokens.colors) {
      if (color.cssVar) {
        lines.push(`  ${color.cssVar}: ${color.value};`);
        if (color.shades) {
          for (const [shade, value] of Object.entries(color.shades)) {
            lines.push(`  ${color.cssVar}-${shade}: ${value};`);
          }
        }
      }
    }

    for (const spacing of this.tokens.spacing) {
      if (spacing.tailwindPath) {
        lines.push(`  --spacing-${spacing.name}: ${spacing.value};`);
      }
    }

    for (const radius of this.tokens.radius) {
      if (radius.tailwindPath) {
        lines.push(`  --radius-${radius.name}: ${radius.value};`);
      }
    }

    for (const shadow of this.tokens.shadows) {
      if (shadow.tailwindPath) {
        lines.push(`  --shadow-${shadow.name}: ${shadow.value};`);
      }
    }

    lines.push('}');
    return lines.join('\n');
  }

  // Generar Tailwind config extendido
  generateTailwindExtend(): Record<string, any> {
    const extend: Record<string, any> = {};

    if (this.tokens.colors.length > 0) {
      extend.colors = {};
      for (const color of this.tokens.colors) {
        if (color.shades) {
          extend.colors[color.name] = color.shades;
        } else {
          extend.colors[color.name] = color.value;
        }
      }
    }

    if (this.tokens.spacing.length > 0) {
      extend.spacing = {};
      for (const spacing of this.tokens.spacing) {
        extend.spacing[spacing.name] = spacing.value;
      }
    }

    if (this.tokens.radius.length > 0) {
      extend.borderRadius = {};
      for (const radius of this.tokens.radius) {
        extend.borderRadius[radius.name] = radius.value;
      }
    }

    if (this.tokens.shadows.length > 0) {
      extend.boxShadow = {};
      for (const shadow of this.tokens.shadows) {
        extend.boxShadow[shadow.name] = shadow.value;
      }
    }

    if (this.tokens.typography.length > 0) {
      extend.fontFamily = {};
      extend.fontSize = {};
      for (const typo of this.tokens.typography) {
        if (typo.tailwindPath?.startsWith('fontFamily.')) {
          const name = typo.tailwindPath.replace('fontFamily.', '');
          extend.fontFamily[name] = typo.fontFamily;
        }
        if (typo.tailwindPath?.startsWith('fontSize.')) {
          const name = typo.tailwindPath.replace('fontSize.', '');
          extend.fontSize[name] = [typo.fontSize, { lineHeight: typo.lineHeight, fontWeight: typo.fontWeight }];
        }
      }
    }

    if (this.tokens.breakpoints.length > 0) {
      extend.screens = {};
      for (const bp of this.tokens.breakpoints) {
        extend.screens[bp.name] = bp.value;
      }
    }

    return extend;
  }

  // Obtener todos los tokens como objeto plano para el inspector
  getFlatTokens(): Record<string, any> {
    const flat: Record<string, any> = {};

    for (const color of this.tokens.colors) {
      flat[`color.${color.name}`] = color.value;
      if (color.shades) {
        for (const [shade, value] of Object.entries(color.shades)) {
          flat[`color.${color.name}.${shade}`] = value;
        }
      }
    }

    for (const spacing of this.tokens.spacing) {
      flat[`spacing.${spacing.name}`] = spacing.value;
    }

    for (const radius of this.tokens.radius) {
      flat[`radius.${radius.name}`] = radius.value;
    }

    for (const shadow of this.tokens.shadows) {
      flat[`shadow.${shadow.name}`] = shadow.value;
    }

    return flat;
  }
}

// Función helper para crear resolver desde tokens del backend
export function createTokenResolver(tokens: DesignTokens): TokenResolver {
  return new TokenResolver(tokens);
}