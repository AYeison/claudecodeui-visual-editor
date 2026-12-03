// Tipos específicos del backend

import { ProjectContext, DesignTokens, ComponentInfo, SyncMessage, DeviceFrame, DEFAULT_DEVICE_FRAMES } from '@shared/types';
import { PluginConfig } from '@shared/types';

export interface DevServerInfo {
  port: number;
  url: string;
  process: any; // child_process
  startTime: number;
  status: 'starting' | 'running' | 'stopped' | 'error';
  error?: string;
}

export interface ProjectManagerEvents {
  'project:registered': (context: ProjectContext) => void;
  'project:updated': (context: ProjectContext) => void;
  'project:removed': (projectPath: string) => void;
  'project:error': (projectPath: string, error: Error) => void;
  'scan:progress': (projectPath: string, progress: { stage: string; current: number; total: number }) => void;
  'scan:complete': (projectPath: string, components: ComponentInfo[], tokens: DesignTokens) => void;
}

export interface DevServerManagerEvents {
  'server:started': (projectPath: string, info: DevServerInfo) => void;
  'server:stopped': (projectPath: string) => void;
  'server:error': (projectPath: string, error: Error) => void;
  'server:stdout': (projectPath: string, data: string) => void;
  'server:stderr': (projectPath: string, data: string) => void;
}

export interface FileWatcherEvents {
  'file:changed': (projectPath: string, filePath: string, eventType: 'add' | 'change' | 'unlink') => void;
  'file:error': (projectPath: string, error: Error) => void;
}

export interface SyncEngineEvents {
  'sync:outgoing': (message: SyncMessage) => void;
  'sync:incoming': (message: SyncMessage) => void;
  'sync:error': (error: Error) => void;
}

export interface BackendConfig extends PluginConfig {
  visualEditorCorePath: string;
  maxProjects: number;
  scanIntervalMs: number;
  healthCheckIntervalMs: number;
}

export const DEFAULT_BACKEND_CONFIG: Partial<BackendConfig> = {
  maxProjects: 10,
  scanIntervalMs: 30000,
  healthCheckIntervalMs: 30000,
  deviceFrames: DEFAULT_DEVICE_FRAMES.map(df => df.id),
};

export interface ComponentScanResult {
  components: ComponentInfo[];
  tokens: DesignTokens;
  scanDurationMs: number;
  errors: string[];
}

export interface TokenExtractionResult {
  tokens: DesignTokens;
  sources: { type: string; path: string; success: boolean; error?: string }[];
  durationMs: number;
}