import { invoke } from '@tauri-apps/api/core';

export type CloneProtocolPreference = 'https' | 'ssh';
export type PreferredCliTool = 'git' | 'gh';

export interface DocuverseDesktopPreferences {
  workspaceDirectory: string;
  cloneDirectory: string;
  cloneProtocol: CloneProtocolPreference;
  preferredCliTool: PreferredCliTool;
  defaultBranch: string;
  scanLimit: number;
  confirmBeforeClone: boolean;
  offlineMode: boolean;
  cloudEnrichment: boolean;
}

export interface MarkdownFileEntry {
  path: string;
  relativePath: string;
  title: string;
  sizeBytes: number;
  modifiedMs: number;
}

export interface WorkspaceScanResult {
  root: string;
  files: MarkdownFileEntry[];
  totalFiles: number;
  truncated: boolean;
}

export interface MarkdownFileContent {
  path: string;
  relativePath: string;
  title: string;
  sizeBytes: number;
  content: string;
}

export interface CloneRequest {
  repoFullName: string;
  host: string;
  destinationRoot: string;
  protocol: CloneProtocolPreference;
  branch?: string;
}

export interface CloneResult {
  success: boolean;
  path: string;
  stdout: string;
  stderr: string;
  durationMs: number;
}

export const PREFERENCES_STORAGE_KEY = 'docuverse_desktop_preferences_v1';
export const DEFAULT_WORKSPACE_DIRECTORY = '~/Projects/docuverse-workspace';
export const DEFAULT_CLONE_DIRECTORY = '~/Projects/docuverse-repos';
export const DEFAULT_SCAN_LIMIT = 500;

export function isTauriRuntime(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const candidate = window as unknown as Record<string, unknown>;
  return Boolean(candidate.__TAURI_INTERNALS__ || candidate.__TAURI__);
}

export function createDefaultPreferences(isDesktop = false): DocuverseDesktopPreferences {
  return {
    workspaceDirectory: isDesktop ? DEFAULT_WORKSPACE_DIRECTORY : '',
    cloneDirectory: isDesktop ? DEFAULT_CLONE_DIRECTORY : '',
    cloneProtocol: 'https',
    preferredCliTool: 'git',
    defaultBranch: 'main',
    scanLimit: DEFAULT_SCAN_LIMIT,
    confirmBeforeClone: true,
    offlineMode: isDesktop,
    cloudEnrichment: !isDesktop,
  };
}

function sanitizeDirectory(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 4096 || trimmed.includes('\0')) return fallback;
  return trimmed;
}

function sanitizeBranch(value: unknown): string {
  if (typeof value !== 'string') return 'main';
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 120) return 'main';
  if (trimmed.includes('..') || trimmed.startsWith('/') || trimmed.endsWith('/')) return 'main';
  return /^[A-Za-z0-9._/-]+$/.test(trimmed) ? trimmed : 'main';
}

export function sanitizePreferences(
  raw: unknown,
  isDesktop = false,
): DocuverseDesktopPreferences {
  const defaults = createDefaultPreferences(isDesktop);
  if (!raw || typeof raw !== 'object') return defaults;
  const value = raw as Record<string, unknown>;
  const scanLimit =
    typeof value.scanLimit === 'number' && Number.isFinite(value.scanLimit)
      ? Math.min(2000, Math.max(50, Math.round(value.scanLimit)))
      : defaults.scanLimit;
  return {
    workspaceDirectory: sanitizeDirectory(value.workspaceDirectory, defaults.workspaceDirectory),
    cloneDirectory: sanitizeDirectory(value.cloneDirectory, defaults.cloneDirectory),
    cloneProtocol: value.cloneProtocol === 'ssh' ? 'ssh' : 'https',
    preferredCliTool: value.preferredCliTool === 'gh' ? 'gh' : 'git',
    defaultBranch: sanitizeBranch(value.defaultBranch),
    scanLimit,
    confirmBeforeClone:
      typeof value.confirmBeforeClone === 'boolean'
        ? value.confirmBeforeClone
        : defaults.confirmBeforeClone,
    offlineMode:
      typeof value.offlineMode === 'boolean' ? value.offlineMode : defaults.offlineMode,
    cloudEnrichment:
      typeof value.cloudEnrichment === 'boolean'
        ? value.cloudEnrichment
        : defaults.cloudEnrichment,
  };
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export function loadStoredPreferences(
  storage?: StorageLike | null,
  isDesktop = false,
): DocuverseDesktopPreferences {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!target) return createDefaultPreferences(isDesktop);
    const raw = target.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) return createDefaultPreferences(isDesktop);
    return sanitizePreferences(JSON.parse(raw), isDesktop);
  } catch {
    return createDefaultPreferences(isDesktop);
  }
}

export function saveStoredPreferences(
  preferences: DocuverseDesktopPreferences,
  storage?: StorageLike | null,
  isDesktop = false,
): DocuverseDesktopPreferences {
  const sanitized = sanitizePreferences(preferences, isDesktop);
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    target?.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Best effort. The Rust preference file is authoritative on desktop.
  }
  return sanitized;
}

export async function loadPreferences(): Promise<DocuverseDesktopPreferences> {
  const isDesktop = isTauriRuntime();
  if (isDesktop) {
    try {
      const stored = await invoke<unknown>('load_preferences');
      const sanitized = sanitizePreferences(stored, true);
      saveStoredPreferences(sanitized, undefined, true);
      return sanitized;
    } catch {
      return loadStoredPreferences(undefined, true);
    }
  }
  return loadStoredPreferences(undefined, false);
}

export async function savePreferences(
  preferences: DocuverseDesktopPreferences,
): Promise<DocuverseDesktopPreferences> {
  const isDesktop = isTauriRuntime();
  const sanitized = sanitizePreferences(preferences, isDesktop);
  saveStoredPreferences(sanitized, undefined, isDesktop);
  if (isDesktop) {
    await invoke('save_preferences', { preferences: sanitized });
  }
  return sanitized;
}

export async function chooseDirectory(
  title: string,
  currentDirectory: string,
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const { open } = await import('@tauri-apps/plugin-dialog');
  const selected = await open({
    directory: true,
    multiple: false,
    title,
    defaultPath: currentDirectory || undefined,
  });
  return typeof selected === 'string' ? selected : null;
}

export async function scanMarkdownWorkspace(
  root: string,
  limit = DEFAULT_SCAN_LIMIT,
): Promise<WorkspaceScanResult> {
  if (!isTauriRuntime()) {
    throw new Error('Workspace scanning is available only in the desktop application.');
  }
  return invoke<WorkspaceScanResult>('scan_markdown_workspace', { root, limit });
}

export async function cloneRepository(request: CloneRequest): Promise<CloneResult> {
  if (!isTauriRuntime()) {
    throw new Error('Native clone is available only in the desktop application.');
  }
  return invoke<CloneResult>('clone_repository', { request });
}

export async function readMarkdownFile(
  root: string,
  filePath: string,
): Promise<MarkdownFileContent> {
  if (!isTauriRuntime()) {
    throw new Error('Reading local Markdown files is available only in the desktop application.');
  }
  return invoke<MarkdownFileContent>('read_markdown_file', { root, file_path: filePath });
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}
