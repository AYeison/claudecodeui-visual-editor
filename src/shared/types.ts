// Tipos compartidos entre frontend, backend y visual-editor-core

export interface ProjectContext {
  path: string;
  name: string;
  port: number;
  devServerUrl: string;
  framework: 'nextjs' | 'vite' | 'unknown';
  router: 'app' | 'pages' | 'unknown';
  typescript: boolean;
  tailwind: boolean;
  tailwindVersion: 'v3' | 'v4' | 'unknown';
  componentPaths: string[];
  tokens: DesignTokens;
  components: ComponentInfo[];
  lastScanned: number;
  status: 'scanning' | 'ready' | 'error';
  error?: string;
}

export interface DesignTokens {
  colors: ColorToken[];
  spacing: SpacingToken[];
  radius: RadiusToken[];
  shadows: ShadowToken[];
  typography: TypographyToken[];
  breakpoints: BreakpointToken[];
  zIndex: ZIndexToken[];
  transitions: TransitionToken[];
  // Fuentes raw para debugging
  rawSources: TokenSource[];
}

export interface TokenSource {
  type: 'tailwind' | 'css-vars' | 'theme-json' | 'shadcn' | 'figma' | 'manual';
  path: string;
  priority: number;
  tokens: Record<string, any>;
}

export interface ColorToken {
  name: string;
  value: string;
  cssVar?: string;
  tailwindPath?: string; // ej: "colors.primary.500"
  category: 'primary' | 'secondary' | 'neutral' | 'success' | 'warning' | 'error' | 'surface' | 'custom';
  shades?: Record<string, string>; // { 50: '#fff', 100: '#fff', ... }
  opacity?: boolean;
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

export interface ZIndexToken {
  name: string;
  value: number | string;
  tailwindPath?: string;
}

export interface TransitionToken {
  name: string;
  value: string;
  tailwindPath?: string;
}

export interface ComponentInfo {
  name: string;
  displayName: string;
  path: string;
  relativePath: string;
  props: ComponentProp[];
  variants: ComponentVariant[];
  slots: ComponentSlot[];
  previewProps: Record<string, any>; // Props por defecto para preview
  category: 'button' | 'input' | 'card' | 'navigation' | 'feedback' | 'data-display' | 'layout' | 'custom';
  description?: string;
  examples?: ComponentExample[];
}

export interface ComponentProp {
  name: string;
  type: string;
  required: boolean;
  default?: any;
  description?: string;
  controlType?: 'text' | 'select' | 'boolean' | 'color' | 'number' | 'object';
  options?: { label: string; value: any }[];
}

export interface ComponentVariant {
  name: string; // ej: "variant", "size", "color"
  type: 'single' | 'multiple';
  options: { label: string; value: string; props: Record<string, any> }[];
  default?: string;
}

export interface ComponentSlot {
  name: string;
  description: string;
  required: boolean;
  allowedComponents?: string[];
}

export interface ComponentExample {
  name: string;
  description: string;
  props: Record<string, any>;
  code: string;
}

export interface FileEdit {
  filePath: string;
  operation: 'replace' | 'insert' | 'delete' | 'create';
  content?: string;
  startLine?: number;
  endLine?: number;
  selector?: string; // Para edits basados en AST
}

export interface SyncMessage {
  type: 'file-change' | 'token-change' | 'component-select' | 'component-update' | 'hot-reload' | 'error' | 'project-switch';
  projectPath: string;
  payload: any;
  timestamp: number;
}

export interface MCPToolResult {
  success: boolean;
  data?: any;
  error?: string;
}

export interface RPCRequest {
  id: string;
  method: string;
  params: any;
}

export interface RPCResponse {
  id: string;
  result?: any;
  error?: { code: number; message: string };
}

export interface PluginConfig {
  projects: string[];
  defaultPort: number;
  deviceFrames: string[];
  autoScan: boolean;
  tokenSources: string[];
}

export interface DeviceFrame {
  id: string;
  name: string;
  width: number;
  height: number;
  deviceScaleFactor: number;
  userAgent?: string;
  icon: string; // SVG path
  orientation?: 'portrait' | 'landscape';
}

export const DEFAULT_DEVICE_FRAMES: DeviceFrame[] = [
  { id: 'mobile', name: 'Móvil', width: 375, height: 667, deviceScaleFactor: 2, icon: 'mobile', orientation: 'portrait' },
  { id: 'mobile-landscape', name: 'Móvil (Horizontal)', width: 667, height: 375, deviceScaleFactor: 2, icon: 'mobile', orientation: 'landscape' },
  { id: 'tablet', name: 'Tablet', width: 768, height: 1024, deviceScaleFactor: 2, icon: 'tablet', orientation: 'portrait' },
  { id: 'tablet-landscape', name: 'Tablet (Horizontal)', width: 1024, height: 768, deviceScaleFactor: 2, icon: 'tablet', orientation: 'landscape' },
  { id: 'desktop', name: 'Desktop', width: 1440, height: 900, deviceScaleFactor: 1, icon: 'desktop' },
  { id: 'wide', name: 'Ultrawide', width: 1920, height: 1080, deviceScaleFactor: 1, icon: 'desktop' },
];