// useProject - Hook para gestión de proyectos

import { useState, useEffect, useCallback } from 'react';
import { useWebSocket } from './useWebSocket';

interface Project {
  path: string;
  name: string;
  port: number;
  url: string;
  status: string;
  componentCount: number;
  tokenCount: number;
  lastScanned: number;
}

interface UseProjectReturn {
  projects: Project[];
  currentProject: Project | null;
  setCurrentProject: (project: Project | null) => void;
  loading: boolean;
  refreshProjects: () => void;
}

export function useProject(): UseProjectReturn {
  const [projects, setProjects] = useState<Project[]>([]);
  const [currentProject, setCurrentProjectState] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);

  const { send, onMessage } = useWebSocket(currentProject?.path);

  // Cargar proyectos iniciales
  useEffect(() => {
    const unsub = onMessage('projectsList', (data: any) => {
      setProjects(data.projects || []);
      setLoading(false);

      // Auto-seleccionar primer proyecto si no hay ninguno
      if (!currentProject && data.projects?.length > 0) {
        setCurrentProjectState(data.projects[0]);
      }
    });

    send({ type: 'getProjects' });

    return unsub;
  }, [send, onMessage, currentProject]);

  // Escuchar actualizaciones de proyectos
  useEffect(() => {
    const unsubscribers = [
      onMessage('project:registered', (data: any) => {
        setProjects(prev => {
          if (prev.some(p => p.path === data.project.path)) return prev;
          return [...prev, data.project];
        });
      }),
      onMessage('project:updated', (data: any) => {
        setProjects(prev => prev.map(p => p.path === data.project.path ? data.project : p));
        if (currentProject?.path === data.project.path) {
          setCurrentProjectState(data.project);
        }
      }),
      onMessage('project:removed', (data: any) => {
        setProjects(prev => prev.filter(p => p.path !== data.projectPath));
        if (currentProject?.path === data.projectPath) {
          setCurrentProjectState(null);
        }
      }),
    ];

    return () => unsubscribers.forEach(unsub => unsub());
  }, [onMessage, currentProject]);

  const setCurrentProject = useCallback((project: Project | null) => {
    setCurrentProjectState(project);
  }, []);

  const refreshProjects = useCallback(() => {
    setLoading(true);
    send({ type: 'getProjects' });
  }, [send]);

  return {
    projects,
    currentProject,
    setCurrentProject,
    loading,
    refreshProjects,
  };
}