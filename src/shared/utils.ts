// Utilidades compartidas

import { glob } from 'glob';
import * as path from 'path';
import * as fs from 'fs/promises';
import { fileURLToPath } from 'url';

export function getDirname(importMetaUrl: string): string {
  return path.dirname(fileURLToPath(importMetaUrl));
}

export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function readJsonFile<T>(filePath: string): Promise<T | null> {
  try {
    const content = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(content);
  } catch {
    return null;
  }
}

export async function writeJsonFile(filePath: string, data: any): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

export async function findFiles(pattern: string, cwd: string): Promise<string[]> {
  return glob(pattern, { cwd, absolute: true, nodir: true });
}

export async function findFirstFile(patterns: string[], cwd: string): Promise<string | null> {
  for (const pattern of patterns) {
    const files = await findFiles(pattern, cwd);
    if (files.length > 0) return files[0];
  }
  return null;
}

export function debounce<T extends (...args: any[]) => any>(
  fn: T,
  ms: number
): (...args: Parameters<T>) => void {
  let timeoutId: NodeJS.Timeout | null = null;
  return (...args: Parameters<T>) => {
    if (timeoutId) clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), ms);
  };
}

export function throttle<T extends (...args: any[]) => any>(
  fn: T,
  ms: number
): (...args: Parameters<T>) => void {
  let lastCall = 0;
  return (...args: Parameters<T>) => {
    const now = Date.now();
    if (now - lastCall >= ms) {
      lastCall = now;
      fn(...args);
    }
  };
}

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

export function parseTailwindColorPath(tailwindPath: string): { base: string; shade?: string } {
  // "colors.primary.500" -> { base: "colors.primary", shade: "500" }
  const parts = tailwindPath.split('.');
  if (parts.length >= 3 && parts[0] === 'colors') {
    return { base: parts.slice(0, -1).join('.'), shade: parts[parts.length - 1] };
  }
  return { base: tailwindPath };
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60000)}m ${((ms % 60000) / 1000).toFixed(0)}s`;
}

export function isNextjsProject(projectPath: string): Promise<boolean> {
  return fileExists(path.join(projectPath, 'next.config.js')) ||
         fileExists(path.join(projectPath, 'next.config.ts')) ||
         fileExists(path.join(projectPath, 'next.config.mjs'));
}

export function getProjectName(projectPath: string): string {
  return path.basename(projectPath);
}

export function normalizePath(filePath: string, projectRoot: string): string {
  const relative = path.relative(projectRoot, filePath);
  return relative.replace(/\\/g, '/');
}

export async function getPackageManager(projectPath: string): Promise<'npm' | 'yarn' | 'pnpm' | 'bun'> {
  if (await fileExists(path.join(projectPath, 'pnpm-lock.yaml'))) return 'pnpm';
  if (await fileExists(path.join(projectPath, 'yarn.lock'))) return 'yarn';
  if (await fileExists(path.join(projectPath, 'bun.lockb'))) return 'bun';
  return 'npm';
}

export function getDevCommand(packageManager: 'npm' | 'yarn' | 'pnpm' | 'bun'): string {
  switch (packageManager) {
    case 'pnpm': return 'pnpm dev';
    case 'yarn': return 'yarn dev';
    case 'bun': return 'bun dev';
    default: return 'npm run dev';
  }
}

export function getInstallCommand(packageManager: 'npm' | 'yarn' | 'pnpm' | 'bun'): string {
  switch (packageManager) {
    case 'pnpm': return 'pnpm install';
    case 'yarn': return 'yarn install';
    case 'bun': return 'bun install';
    default: return 'npm install';
  }
}