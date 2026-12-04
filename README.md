# claudecodeui-visual-editor

> **Visual Editor plugin for ClaudecodeUI** — Canvas visual bidireccional para componentes Next.js/Tailwind con sync en vivo, design tokens, device frames y MCP para Claude Code.

![Visual Editor Demo](https://img.shields.io/badge/Plugin-ClaudecodeUI-blue?style=for-the-badge&logo=visualstudiocode)
![Next.js](https://img.shields.io/badge/Next.js-14-black?style=for-the-badge&logo=next.js)
![Tailwind](https://img.shields.io/badge/Tailwind-CSS-38B2AC?style=for-the-badge&logo=tailwind-css)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?style=for-the-badge&logo=typescript)
![MCP](https://img.shields.io/badge/MCP-Ready-green?style=for-the-badge)

## ✨ Características

| Feature | Descripción |
|---------|-------------|
| **🎨 Canvas Visual** | Iframe con device frames (móvil, tablet, desktop) para previsualizar componentes reales |
| **🔄 Sync Bidireccional** | Editas en el canvas → se actualiza el código • Editas código → se actualiza el canvas |
| **🔧 Inspector de Props** | Panel lateral para editar props, variantes, colores con controles nativos |
| **🎨 Design Tokens** | Extracción automática de tokens (Tailwind, CSS vars, theme.json, shadcn) con editor visual |
| **📦 Multi-Proyecto** | Un plugin, múltiples proyectos — detecta y cambia entre proyectos automáticamente |
| **🤖 MCP para Claude Code** | Herramientas MCP nativas: `list_components`, `apply_edit`, `update_design_token`, `preview_component` |
| **⚡ Hot Reload** | Cambios en código → refresh automático en el canvas |
| **🎯 Element Picker** | Click en cualquier elemento del canvas → inspector muestra sus props |

## 🚀 Instalación Rápida

### 1. En ClaudecodeUI
```
Settings → Plugins → "Install from Git"
→ https://github.com/AYeison/claudecodeui-visual-editor
→ Click Install
```

### 2. En tu terminal (para Claude Code)
```bash
# El plugin expone un MCP server en stdio
claude mcp add visual-editor -- node ~/.claude-code-ui/plugins/visual-editor/dist/backend/index.js
```

### 3. ¡Listo!
Abre cualquier proyecto Next.js en ClaudecodeUI → Tab "Visual Editor" → Empieza a editar visualmente.

## 🏗️ Arquitectura

```
┌─────────────────────────────────────────────────────────────────┐
│  CLAUDECODEUI (Browser)                                         │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Plugin Tab: "Visual Editor" (React)                      │   │
│  │ - Project Selector | Canvas (iframe) | Inspector        │   │
│  └──────────────────────────┬──────────────────────────────┘   │
│                             │ WebSocket                           │
│                             ▼                                    │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Plugin Backend (Node.js)                                 │   │
│  │ - ProjectManager | DevServerManager | FileWatcher       │   │
│  │ - ComponentScanner | DesignTokenExtractor | SyncEngine  │   │
│  │ - MCP Server (stdio) | RPC Handlers                      │   │
│  └──────────────────────────┬──────────────────────────────┘   │
│                             │                                    │
│              ┌──────────────┼──────────────┐                    │
│              ▼              ▼              ▼                    │
│       ┌──────────┐   ┌──────────┐   ┌──────────┐               │
│       │Project A │   │Project B │   │Project C │               │
│       │/src/comp │   │/components│  │/ui       │               │
│       └──────────┘   └──────────┘   └──────────┘               │
└─────────────────────────────────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│  CLAUDE CODE (Terminal) — MCP Connection                        │
│  Tools: get_project_context, list_components, apply_edit,       │
│         update_design_token, preview_component, scan_project    │
└─────────────────────────────────────────────────────────────────┘
```

## 🛠️ Desarrollo Local

```bash
# Clonar
git clone https://github.com/AYeison/claudecodeui-visual-editor
cd claudecodeui-visual-editor

# Instalar dependencias
npm install

# Desarrollo (backend + visual editor core)
npm run dev

# Build completo
npm run build

# Solo frontend
npm run build:frontend

# Solo backend
npm run build:backend

# Solo visual editor core
npm run build:visual-editor
```

## 📁 Estructura del Proyecto

```
claudecodeui-visual-editor/
├── manifest.json                 # Plugin manifest para ClaudecodeUI
├── package.json
├── tsconfig.json
├── src/
│   ├── frontend/                 # React Tab (ClaudecodeUI plugin)
│   │   ├── entry.tsx            # Punto de entrada
│   │   ├── VisualEditorTab.tsx  # Tab principal
│   │   ├── Canvas.tsx           # Iframe canvas
│   │   ├── Inspector.tsx        # Panel de props
│   │   ├── TokenPanel.tsx       # Design tokens
│   │   ├── ComponentPalette.tsx # Lista de componentes
│   │   └── hooks/               # React hooks
│   ├── backend/                  # Node.js Backend
│   │   ├── index.ts             # Entry point
│   │   ├── ProjectManager.ts    # Multi-proyecto
│   │   ├── DevServerManager.ts  # Next.js dev servers
│   │   ├── FileWatcher.ts       # chokidar watchers
│   │   ├── ComponentScanner.ts  # ts-morph AST scanner
│   │   ├── DesignTokenExtractor.ts # Multi-source tokens
│   │   ├── SyncEngine.ts        # WebSocket sync
│   │   ├── MCPServer.ts         # MCP para Claude Code
│   │   ├── RPCHandlers.ts       # ClaudecodeUI RPC
│   │   └── WebSocketServer.ts   # Plugin WS server
│   └── shared/                   # Tipos y utilidades compartidas
│       ├── types.ts
│       ├── constants.ts
│       └── utils.ts
├── visual-editor-core/           # Next.js App Embebida (Canvas)
│   ├── src/
│   │   ├── app/                 # App Router
│   │   │   ├── api/             # API routes (components, render, tokens)
│   │   │   └── components/      # Canvas, DeviceFrame, ComponentRenderer
│   │   └── lib/                 # component-loader, token-resolver, iframe-bridge
│   └── public/device-frames/    # SVGs de device frames
└── scripts/                      # Build scripts
    ├── build-frontend.ts
    ├── build-backend.ts
    ├── build-visual-editor.ts
    ├── build-all.ts
    └── postinstall.ts
```

## 🤖 MCP Tools para Claude Code

Una vez conectado (`claude mcp add visual-editor ...`), tienes estas herramientas:

| Tool | Descripción | Parámetros |
|------|-------------|------------|
| `get_project_context` | Contexto completo del proyecto | `projectPath` |
| `list_projects` | Proyectos registrados | — |
| `list_components` | Componentes detectados | `projectPath`, `category?` |
| `get_component` | Info detallada de componente | `projectPath`, `componentName` |
| `apply_edit` | Editar archivo (sync bidireccional) | `projectPath`, `filePath`, `edit` |
| `get_design_tokens` | Tokens extraídos | `projectPath`, `category?` |
| `update_design_token` | Actualizar token + propagar | `projectPath`, `tokenPath`, `value` |
| `get_selected_component` | Componente seleccionado en UI | `projectPath` |
| `preview_component` | Renderizar en canvas visual | `projectPath`, `componentName`, `props?`, `deviceFrame?` |
| `scan_project` | Forzar re-escaneo | `projectPath` |
| `switch_project` | Cambiar proyecto activo | `projectPath` |

### Ejemplos de uso con Claude Code

```bash
# Ver proyectos disponibles
> get_project_context { "projectPath": "/home/user/mi-proyecto" }

# Listar botones
> list_components { "projectPath": "/home/user/mi-proyecto", "category": "button" }

# Cambiar color primary
> update_design_token { 
    "projectPath": "/home/user/mi-proyecto", 
    "tokenPath": "colors.primary.500", 
    "value": "#1e40af" 
  }

# Previsualizar Button con variant outline
> preview_component { 
    "projectPath": "/home/user/mi-proyecto", 
    "componentName": "Button", 
    "props": { "variant": "outline", "size": "lg" },
    "deviceFrame": "mobile"
  }

# Editar componente directamente
> apply_edit { 
    "projectPath": "/home/user/mi-proyecto", 
    "filePath": "src/components/Button.tsx", 
    "edit": { "operation": "replace", "startLine": 10, "endLine": 15, "content": "  // Nuevo código..." }
  }
```

## 🎨 Design Tokens Soportados

El extractor detecta automáticamente tokens de:

| Fuente | Archivos | Tokens Extraídos |
|--------|----------|------------------|
| **Tailwind** | `tailwind.config.js/ts` | colors, spacing, radius, shadows, typography, breakpoints, zIndex, transitions |
| **CSS Variables** | `globals.css`, `variables.css`, `*.css` | --color-*, --spacing-*, --radius-*, --shadow-*, etc. |
| **Theme JSON** | `theme.json`, `design-tokens.json`, `.figma-tokens.json` | Figma Tokens / Style Dictionary format |
| **shadcn/ui** | `components.json` | Configuración de estilo, CSS variables |

### Prioridad de Merge
`tailwind` (100) > `css-vars` (90) > `shadcn` (80) > `theme-json` (70) > `figma` (60)

## 📱 Device Frames

| Frame | Dimensiones | User Agent |
|-------|-------------|------------|
| Mobile | 375×667 | iPhone 13 |
| Mobile Landscape | 667×375 | iPhone 13 |
| Tablet | 768×1024 | iPad |
| Tablet Landscape | 1024×768 | iPad |
| Desktop | 1440×900 | Chrome Desktop |
| Ultrawide | 1920×1080 | Chrome Desktop |

## ⚙️ Configuración

`manifest.json` permite configurar:

```json
{
  "config": {
    "projects": ["/ruta/proyecto1", "/ruta/proyecto2"],
    "defaultPort": 4500,
    "deviceFrames": ["mobile", "tablet", "desktop"],
    "autoScan": true,
    "tokenSources": ["tailwind", "css-vars", "theme-json", "shadcn"]
  }
}
```

Variables de entorno:
```bash
PORT=4500                    # Puerto base
PROJECTS=/path1,/path2       # Proyectos auto-registrados
DEVICE_FRAMES=mobile,desktop # Frames habilitados
AUTO_SCAN=true               # Auto-escanear al detectar
TOKEN_SOURCES=tailwind,css-vars # Fuentes de tokens
```

## 🔌 Puertos Utilizados

| Servicio | Puerto (base + offset) |
|----------|------------------------|
| Dev Server (Next.js) | `4500` + N por proyecto |
| Sync Engine WS | `4600` (base + 100) |
| Plugin WS (ClaudecodeUI) | `4700` (base + 200) |
| Visual Editor Core (Next.js) | `4800` |
| MCP Server | stdio (no puerto) |

## 🐛 Troubleshooting

### El canvas no carga componentes
1. Verifica que el proyecto tenga `next.config.js`
2. Ejecuta `scan_project` via MCP
3. Revisa logs del backend: `npm run dev:backend`

### WebSocket no conecta
1. Puerto 4600 libre?
2. Firewall/antivirus bloqueando?
3. Proyecto registrado correctamente?

### MCP no funciona en Claude Code
```bash
# Verificar conexión
claude mcp list

# Reconectar
claude mcp remove visual-editor
claude mcp add visual-editor -- node ~/.claude-code-ui/plugins/visual-editor/dist/backend/index.js
```

### Cambios no sincronizan
1. FileWatcher activo? (logs: `file:changed`)
2. Dev server corriendo? (`devServerManager` status)
3. Hot reload funcionando? (verificar HMR en consola del navegador)

## 📝 Roadmap

- [ ] **Visual Drag & Drop** — Arrastrar componentes de la paleta al canvas
- [ ] **Component Creation Wizard** — Crear componentes desde el UI
- [ ] **Storybook Integration** — Importar stories como previews
- [ ] **Figma Sync** — Bidireccional con Figma via MCP
- [ ] **Visual Regression** — Chromatic/Percy integration
- [ ] **Team Collaboration** — Cursors compartidos, comentarios
- [ ] **Design System Docs** — Generar documentación automática
- [ ] **Export to CodeSandbox/StackBlitz** — One-click playground

## 🤝 Contribuir

```bash
# Fork → Clone → Branch
git checkout -b feature/nueva-funcionalidad

# Desarrollar
npm run dev

# Test
npm run build

# PR → Review → Merge
```

## 📄 Licencia

MIT — Libre para uso personal y comercial.

## 🙏 Créditos

Inspirado en:
- **[dsh-design-studio](https://github.com/OrderG-X/dsh-design-studio)** — Design canvas para DeepSeek Harness
- **[bolt.new](https://bolt.new)** — WebContainers + visual preview
- **[Onlook](https://onlook.com)** — Visual editor over iframe
- **[shadcn/ui](https://ui.shadcn.com)** — Component patterns & tokens
- **[ClaudecodeUI](https://github.com/siteboon/claudecodeui)** — Plugin host

---

**¿Problemas?** [Abre un issue](https://github.com/tu-usuario/claudecodeui-visual-editor/issues)  
**¿Ideas?** [Discusiones](https://github.com/tu-usuario/claudecodeui-visual-editor/discussions)