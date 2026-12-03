// DevServerManager - Gestión de servidores de desarrollo por proyecto

import { EventEmitter } from 'events';
import { spawn, ChildProcess } from 'child_process';
import * as path from 'path';
import * as fs from 'fs/promises';
import { DevServerInfo, DevServerManagerEvents } from './types';
import { getPackageManager, getDevCommand, fileExists } from '@shared/utils';
import { generateId } from '@shared/utils';

export class DevServerManager extends EventEmitter {
  private servers = new Map<string, DevServerInfo>();
  private visualEditorCorePath: string;

  constructor(visualEditorCorePath: string) {
    super();
    this.visualEditorCorePath = visualEditorCorePath;
  }

  async startServer(projectPath: string, port: number): Promise<DevServerInfo> {
    const existing = this.servers.get(projectPath);
    if (existing && existing.status === 'running') {
      return existing;
    }

    // Detectar package manager
    const packageManager = await getPackageManager(projectPath);
    const devCommand = getDevCommand(packageManager);

    // Preparar variables de entorno
    const env = {
      ...process.env,
      PORT: String(port),
      NODE_ENV: 'development',
      // Asegurar que Next.js use el puerto correcto
      NEXT_TELEMETRY_DISABLED: '1',
    };

    // Crear proceso
    const childProcess = spawn(devCommand, {
      cwd: projectPath,
      env,
      shell: true,
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: false,
    });

    const info: DevServerInfo = {
      port,
      url: `http://localhost:${port}`,
      process: childProcess,
      startTime: Date.now(),
      status: 'starting',
    };

    this.servers.set(projectPath, info);
    this.emit('server:started', projectPath, info);

    // Configurar listeners
    childProcess.stdout?.on('data', (data) => {
      const output = data.toString();
      this.emit('server:stdout', projectPath, output);

      // Detectar cuando el servidor está listo
      if (this.isServerReady(output) && info.status === 'starting') {
        info.status = 'running';
        this.emit('server:started', projectPath, info);
      }
    });

    childProcess.stderr?.on('data', (data) => {
      const output = data.toString();
      this.emit('server:stderr', projectPath, output);

      // Verificar errores de puerto en uso
      if (output.includes('EADDRINUSE') || output.includes('port') && output.includes('already in use')) {
        info.status = 'error';
        info.error = `Puerto ${port} ya en uso`;
        this.emit('server:error', projectPath, new Error(info.error));
      }
    });

    childProcess.on('exit', (code, signal) => {
      info.status = 'stopped';
      this.emit('server:stopped', projectPath);
      this.servers.delete(projectPath);

      if (code !== 0 && code !== null) {
        this.emit('server:error', projectPath, new Error(`Proceso terminó con código ${code}, señal ${signal}`));
      }
    });

    childProcess.on('error', (error) => {
      info.status = 'error';
      info.error = error.message;
      this.emit('server:error', projectPath, error);
    });

    // Timeout de seguridad
    setTimeout(() => {
      if (info.status === 'starting') {
        info.status = 'error';
        info.error = 'Timeout iniciando servidor de desarrollo';
        this.emit('server:error', projectPath, new Error(info.error));
      }
    }, 60000);

    return info;
  }

  private isServerReady(output: string): boolean {
    const readyPatterns = [
      'ready - started server on',
      'Local:',
      'Listening on',
      'Server ready',
      'compiled successfully',
      '✓ Ready in',
    ];
    return readyPatterns.some(pattern => output.includes(pattern));
  }

  async stopServer(projectPath: string): Promise<void> {
    const info = this.servers.get(projectPath);
    if (!info) return;

    // Intentar terminación graceful
    if (info.process && !info.process.killed) {
      info.process.kill('SIGTERM');

      // Force kill después de 5 segundos
      setTimeout(() => {
        if (info.process && !info.process.killed) {
          info.process.kill('SIGKILL');
        }
      }, 5000);
    }

    this.servers.delete(projectPath);
    this.emit('server:stopped', projectPath);
  }

  async restartServer(projectPath: string): Promise<DevServerInfo> {
    const info = this.servers.get(projectPath);
    const port = info?.port || 3001;
    await this.stopServer(projectPath);
    // Pequeña pausa para liberar puerto
    await new Promise(resolve => setTimeout(resolve, 500));
    return this.startServer(projectPath, port);
  }

  getServerInfo(projectPath: string): DevServerInfo | null {
    return this.servers.get(projectPath) || null;
  }

  getAllServers(): DevServerInfo[] {
    return Array.from(this.servers.values());
  }

  async healthCheck(projectPath: string): Promise<boolean> {
    const info = this.servers.get(projectPath);
    if (!info || info.status !== 'running') return false;

    try {
      const response = await fetch(`${info.url}/api/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(3000),
      });
      return response.ok;
    } catch {
      // Fallback: verificar que el proceso sigue vivo
      return info.process && !info.process.killed;
    }
  }

  getVisualEditorUrl(projectPath: string): string {
    const info = this.servers.get(projectPath);
    if (!info) return '';
    // El visual editor core corre en el mismo puerto pero en ruta /visual-editor
    // O en un puerto separado si se configura así
    return `${info.url}/visual-editor`;
  }

  async dispose(): Promise<void> {
    for (const projectPath of this.servers.keys()) {
      await this.stopServer(projectPath);
    }
    this.removeAllListeners();
  }
}