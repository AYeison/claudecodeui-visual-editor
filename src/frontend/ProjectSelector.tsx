// ProjectSelector - Selector de proyecto en la toolbar

import { useState, useRef, useEffect } from 'react';

interface ProjectSelectorProps {
  projects: any[];
  currentProject: any | null;
  onChange: (project: any | null) => void;
  loading: boolean;
}

export function ProjectSelector({ projects, currentProject, onChange, loading }: ProjectSelectorProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (triggerRef.current?.contains(event.target as Node)) return;
      if (menuRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        onClick={() => setOpen(!open)}
        disabled={loading || projects.length === 0}
        className="flex items-center gap-2 px-3 py-1.5 text-sm rounded-lg border border-border bg-background hover:bg-accent transition-colors disabled:opacity-50 disabled:cursor-not-allowed min-w-[200px]"
      >
        <span className="flex-1 truncate text-left">
          {loading ? 'Cargando...' : currentProject?.name || 'Seleccionar proyecto'}
        </span>
        <svg className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div
          ref={menuRef}
          className="absolute top-full left-0 right-0 mt-1 z-50 bg-background border border-border rounded-lg shadow-lg overflow-hidden max-h-60 overflow-y-auto"
        >
          {projects.length === 0 ? (
            <div className="p-4 text-center text-muted-foreground text-sm">
              No hay proyectos detectados
            </div>
          ) : (
            projects.map((project) => (
              <button
                key={project.path}
                onClick={() => { onChange(project); setOpen(false); }}
                className={`w-full px-3 py-2 text-sm text-left transition-colors ${
                  currentProject?.path === project.path
                    ? 'bg-primary/10 text-primary'
                    : 'hover:bg-accent'
                }`}
              >
                <div className="font-medium truncate">{project.name}</div>
                <div className="text-xs text-muted-foreground truncate">{project.path}</div>
                <div className="flex gap-2 mt-1 text-xs text-muted-foreground">
                  <span>{project.componentCount} componentes</span>
                  <span className={`w-2 h-2 rounded-full ${project.status === 'ready' ? 'bg-green-500' : project.status === 'error' ? 'bg-red-500' : 'bg-yellow-500'}`} />
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}