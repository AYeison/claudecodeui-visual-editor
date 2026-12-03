// VisualEditorTab - Componente principal de la tab del plugin

import { useEffect, useState, useRef, useCallback } from 'react';
import { ProjectSelector } from './ProjectSelector';
import { Canvas } from './Canvas';
import { Inspector } from './Inspector';
import { TokenPanel } from './TokenPanel';
import { ComponentPalette } from './ComponentPalette';
import { useWebSocket } from './hooks/useWebSocket';
import { useProject } from './hooks/useProject';

export function VisualEditorTab() {
  const [activeView, setActiveView] = useState<'canvas' | 'tokens' | 'components'>('canvas');
  const [sidebarOpen, setSidebarOpen] = useState<'palette' | 'inspector' | 'tokens' | null>('palette');

  const {
    projects,
    currentProject,
    setCurrentProject,
    loading: projectsLoading
  } = useProject();

  const {
    send,
    onMessage,
    connected,
    components,
    setComponents,
    tokens,
    setTokens,
    selectedComponent,
    setSelectedComponent,
  } = useWebSocket(currentProject?.path);

  // Cargar proyectos al montar
  useEffect(() => {
    send({ type: 'getProjects' });
  }, [send]);

  // Manejar mensajes del backend
  useEffect(() => {
    const unsubscribers = [
      onMessage('projectsList', (data: any) => {
        // Los proyectos vienen del hook useProject via RPC
      }),
      onMessage('project:registered', (data: any) => {
        // Se maneja en useProject
      }),
      onMessage('project:updated', (data: any) => {
        // Se maneja en useProject
      }),
      onMessage('scan:complete', (data: any) => {
        setComponents(data.components);
        setTokens({}); // Los tokens vienen en otro mensaje
      }),
      onMessage('tokens:updated', (data: any) => {
        setTokens(data.tokens);
      }),
      onMessage('component:selected', (data: any) => {
        setSelectedComponent(data.component);
      }),
      onMessage('error', (data: any) => {
        console.error('Backend error:', data.error);
      }),
    ];

    return () => {
      unsubscribers.forEach(unsub => unsub());
    };
  }, [onMessage, setComponents, setTokens, setSelectedComponent]);

  // Cuando cambia el proyecto activo
  useEffect(() => {
    if (currentProject) {
      send({ type: 'switchProject', projectPath: currentProject.path });
    }
  }, [currentProject, send]);

  if (projectsLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="loading-spinner mx-auto mb-4" />
          <p className="text-muted-foreground">Cargando proyectos...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header Toolbar */}
      <header className="h-10 border-b border-border bg-background/80 backdrop-blur-sm flex items-center justify-between px-3 z-10">
        <div className="flex items-center gap-3">
          <ProjectSelector
            projects={projects}
            currentProject={currentProject}
            onChange={setCurrentProject}
            loading={projectsLoading}
          />

          <div className="flex items-center gap-1 border-l border-border pl-3 ml-2 h-6">
            <button
              onClick={() => setActiveView('canvas')}
              className={`px-3 py-1 text-sm rounded transition-colors ${
                activeView === 'canvas'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-accent'
              }`}
            >
              Canvas
            </button>
            <button
              onClick={() => setActiveView('components')}
              className={`px-3 py-1 text-sm rounded transition-colors ${
                activeView === 'components'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-accent'
              }`}
            >
              Componentes
            </button>
            <button
              onClick={() => setActiveView('tokens')}
              className={`px-3 py-1 text-sm rounded transition-colors ${
                activeView === 'tokens'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-accent'
              }`}
            >
              Tokens
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <ConnectionIndicator connected={connected} />
          {currentProject && (
            <span className="text-xs text-muted-foreground px-2 py-1 bg-muted rounded">
              {currentProject.name}
            </span>
          )}
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Sidebar - Component Palette */}
        <aside className={`w-64 border-r border-border bg-background transition-width overflow-y-auto ${
          sidebarOpen === 'palette' ? 'block' : 'hidden lg:block'
        }`}>
          <ComponentPalette
            components={components}
            selectedComponent={selectedComponent}
            onSelect={setSelectedComponent}
            onClose={() => setSidebarOpen(null)}
          />
        </aside>

        {/* Canvas / Tokens View */}
        <main className="flex-1 flex flex-col overflow-hidden relative min-w-0">
          {activeView === 'canvas' && (
            <Canvas
              projectPath={currentProject?.path}
              selectedComponent={selectedComponent}
              onComponentSelect={setSelectedComponent}
              sidebarOpen={sidebarOpen}
              onSidebarToggle={setSidebarOpen}
            />
          )}

          {activeView === 'tokens' && (
            <TokenPanel
              tokens={tokens}
              projectPath={currentProject?.path}
              onTokenChange={(path, value) => {
                send({ type: 'updateToken', tokenPath: path, value });
              }}
            />
          )}

          {activeView === 'components' && (
            <ComponentsListView
              components={components}
              selectedComponent={selectedComponent}
              onSelect={setSelectedComponent}
            />
          )}
        </main>

        {/* Right Sidebar - Inspector / Tokens */}
        <aside className={`w-80 border-l border-border bg-background transition-width overflow-y-auto ${
          sidebarOpen === 'inspector' || sidebarOpen === 'tokens' ? 'block' : 'hidden xl:block'
        }`}>
          {sidebarOpen === 'inspector' && selectedComponent && (
            <Inspector
              component={selectedComponent}
              tokens={tokens}
              onPropsChange={(props) => {
                send({ type: 'updateProps', component: selectedComponent.name, props });
              }}
              onClose={() => setSidebarOpen(null)}
            />
          )}

          {sidebarOpen === 'tokens' && (
            <TokenPanel
              tokens={tokens}
              projectPath={currentProject?.path}
              onTokenChange={(path, value) => {
                send({ type: 'updateToken', tokenPath: path, value });
              }}
              onClose={() => setSidebarOpen(null)}
            />
          )}
        </aside>
      </div>

      {/* Mobile sidebar toggles */}
      <div className="lg:hidden border-t border-border bg-background p-2 flex gap-2">
        <button
          onClick={() => setSidebarOpen(sidebarOpen === 'palette' ? null : 'palette')}
          className={`flex-1 py-2 px-3 text-sm rounded transition-colors ${
            sidebarOpen === 'palette' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'
          }`}
        >
          📦 Componentes
        </button>
        <button
          onClick={() => setSidebarOpen(sidebarOpen === 'inspector' ? null : 'inspector')}
          className={`flex-1 py-2 px-3 text-sm rounded transition-colors ${
            sidebarOpen === 'inspector' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'
          }`}
          disabled={!selectedComponent}
        >
          🔧 Inspector
        </button>
        <button
          onClick={() => setSidebarOpen(sidebarOpen === 'tokens' ? null : 'tokens')}
          className={`flex-1 py-2 px-3 text-sm rounded transition-colors ${
            sidebarOpen === 'tokens' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'
          }`}
        >
          🎨 Tokens
        </button>
      </div>
    </div>
  );
}

// Componentes auxiliares
function ConnectionIndicator({ connected }: { connected: boolean }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'}`} />
      <span className="text-xs text-muted-foreground">
        {connected ? 'Conectado' : 'Desconectado'}
      </span>
    </div>
  );
}

function ComponentsListView({ components, selectedComponent, onSelect }: any) {
  return (
    <div className="flex-1 overflow-y-auto p-4">
      <h2 className="text-lg font-medium mb-4">Componentes del proyecto</h2>
      <div className="space-y-2">
        {components.map((comp: any) => (
          <button
            key={comp.name}
            onClick={() => onSelect(comp)}
            className={`w-full text-left p-3 rounded-lg border transition-colors ${
              selectedComponent?.name === comp.name
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border hover:border-primary/50 hover:bg-accent'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-medium">{comp.displayName || comp.name}</span>
              <span className="text-xs text-muted-foreground capitalize">{comp.category}</span>
            </div>
            <div className="text-xs text-muted-foreground mt-1 truncate">{comp.relativePath}</div>
          </button>
        ))}
      </div>
    </div>
  );
}