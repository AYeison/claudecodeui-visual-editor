// Constantes compartidas

export const PLUGIN_NAME = 'visual-editor';
export const PLUGIN_VERSION = '1.0.0';

export const WS_PORT_OFFSET = 100; // Puerto WS = devServerPort + 100
export const MCP_PORT_OFFSET = 200; // Puerto MCP = devServerPort + 200

export const COMPONENT_SCAN_PATTERNS = [
  'src/components/**/*.{tsx,ts,jsx,js}',
  'components/**/*.{tsx,ts,jsx,js}',
  'ui/**/*.{tsx,ts,jsx,js}',
  'src/ui/**/*.{tsx,ts,jsx,js}',
  'src/app/**/*.{tsx,ts}', // App Router components
];

export const TOKEN_SOURCE_PATTERNS = {
  tailwind: [
    'tailwind.config.{js,ts,json}',
    'tailwind.config.{js,ts}',
  ],
  'css-vars': [
    '**/*.css',
    '**/*.scss',
    '**/*.sass',
  ],
  'theme-json': [
    'theme.json',
    'design-tokens.json',
    '.figma-tokens.json',
  ],
  shadcn: [
    'components.json',
  ],
};

export const FILE_WATCH_DEBOUNCE_MS = 300;
export const DEV_SERVER_START_TIMEOUT_MS = 60000;
export const DEV_SERVER_HEALTH_CHECK_INTERVAL_MS = 5000;

export const MCP_TOOLS = {
  GET_PROJECT_CONTEXT: 'get_project_context',
  LIST_PROJECTS: 'list_projects',
  LIST_COMPONENTS: 'list_components',
  GET_COMPONENT: 'get_component',
  APPLY_EDIT: 'apply_edit',
  GET_DESIGN_TOKENS: 'get_design_tokens',
  UPDATE_DESIGN_TOKEN: 'update_design_token',
  GET_SELECTED_COMPONENT: 'get_selected_component',
  PREVIEW_COMPONENT: 'preview_component',
  SCAN_PROJECT: 'scan_project',
  SWITCH_PROJECT: 'switch_project',
} as const;

export const RPC_METHODS = {
  GET_PROJECTS: 'get_projects',
  GET_PROJECT_CONTEXT: 'get_project_context',
  START_PROJECT: 'start_project',
  STOP_PROJECT: 'stop_project',
  SCAN_COMPONENTS: 'scan_components',
  EXTRACT_TOKENS: 'extract_tokens',
  APPLY_FILE_EDIT: 'apply_file_edit',
  UPDATE_TOKEN: 'update_token',
} as const;

export const WS_EVENTS = {
  PROJECT_REGISTERED: 'project:registered',
  PROJECT_UPDATED: 'project:updated',
  PROJECT_REMOVED: 'project:removed',
  FILE_CHANGED: 'file:changed',
  TOKENS_UPDATED: 'tokens:updated',
  COMPONENT_SELECTED: 'component:selected',
  COMPONENT_UPDATED: 'component:updated',
  HOT_RELOAD: 'hot:reload',
  ERROR: 'error',
  SCAN_PROGRESS: 'scan:progress',
  SCAN_COMPLETE: 'scan:complete',
} as const;

export const IFRAME_MESSAGES = {
  COMPONENT_MOUNTED: 'component:mounted',
  COMPONENT_UNMOUNTED: 'component:unmounted',
  ELEMENT_SELECTED: 'element:selected',
  ELEMENT_HOVERED: 'element:hovered',
  PROPS_CHANGED: 'props:changed',
  STYLE_CHANGED: 'style:changed',
  REQUEST_RENDER: 'render:request',
  RENDER_COMPLETE: 'render:complete',
  ERROR: 'error',
} as const;

export const CATEGORY_ICONS: Record<string, string> = {
  button: '🔘',
  input: '⌨️',
  card: '📇',
  navigation: '🧭',
  feedback: '💬',
  'data-display': '📊',
  layout: '📐',
  custom: '🧩',
};

export const CATEGORY_COLORS: Record<string, string> = {
  button: '#3b82f6',
  input: '#10b981',
  card: '#f59e0b',
  navigation: '#8b5cf6',
  feedback: '#ec4899',
  'data-display': '#06b6d4',
  layout: '#84cc16',
  custom: '#6b7280',
};