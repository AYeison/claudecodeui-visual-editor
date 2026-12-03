// FileWatcher - Vigilancia de archivos por proyecto

import { EventEmitter } from 'events';
import * as chokidar from 'chokidar';
import * as path from 'path';
import { FileWatcherEvents } from './types';
import { debounce, normalizePath } from '@shared/utils';

export class FileWatcher extends EventEmitter {
  private watchers = new Map<string, chokidar.FSWatcher>();
  private debouncedHandlers = new Map<string, Function>();

  async watchProject(projectPath: string, customPatterns?: string[]): Promise<void> {
    if (this.watchers.has(projectPath)) {
      await this.unwatchProject(projectPath);
    }

    const patterns = customPatterns || [
      '**/*.{tsx,ts,jsx,js,json,css,scss,sass}',
      '!**/node_modules/**',
      '!**/.next/**',
      '!**/.git/**',
      '!**/dist/**',
      '!**/build/**',
      '!**/coverage/**',
      '!**/*.log',
    ];

    const watcher = chokidar.watch(patterns, {
      cwd: projectPath,
      ignored: [
        '**/node_modules/**',
        '**/.next/**',
        '**/.git/**',
        '**/dist/**',
        '**/build/**',
      ],
      persistent: true,
      ignoreInitial: true,
      followSymlinks: false,
      depth: 10,
      awaitWriteFinish: {
        stabilityThreshold: 100,
        pollInterval: 50,
      },
    });

    // Debounce handler por proyecto
    const debouncedHandler = debounce((eventType: 'add' | 'change' | 'unlink', filePath: string) => {
      this.emit('file:changed', projectPath, filePath, eventType);
    }, 300);

    this.debouncedHandlers.set(projectPath, debouncedHandler);

    watcher.on('add', (filePath) => {
      debouncedHandler('add', filePath);
    });

    watcher.on('change', (filePath) => {
      debouncedHandler('change', filePath);
    });

    watcher.on('unlink', (filePath) => {
      debouncedHandler('unlink', filePath);
    });

    watcher.on('error', (error) => {
      this.emit('file:error', projectPath, error);
    });

    watcher.on('ready', () => {
      // Watcher listo
    });

    this.watchers.set(projectPath, watcher);
  }

  async unwatchProject(projectPath: string): Promise<void> {
    const watcher = this.watchers.get(projectPath);
    if (watcher) {
      await watcher.close();
      this.watchers.delete(projectPath);
    }

    const handler = this.debouncedHandlers.get(projectPath);
    if (handler) {
      this.debouncedHandlers.delete(projectPath);
    }
  }

  isWatching(projectPath: string): boolean {
    return this.watchers.has(projectPath);
  }

  getWatchedPaths(projectPath: string): string[] {
    const watcher = this.watchers.get(projectPath);
    if (!watcher) return [];
    return watcher.getWatched().map(p => path.resolve(projectPath, p)).flat();
  }

  async dispose(): Promise<void> {
    for (const projectPath of this.watchers.keys()) {
      await this.unwatchProject(projectPath);
    }
    this.removeAllListeners();
  }
}