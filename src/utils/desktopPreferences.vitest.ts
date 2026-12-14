import { describe, expect, it } from 'vitest';
import {
  createDefaultPreferences,
  DEFAULT_CLONE_DIRECTORY,
  DEFAULT_SCAN_LIMIT,
  DEFAULT_WORKSPACE_DIRECTORY,
  formatBytes,
  loadStoredPreferences,
  PREFERENCES_STORAGE_KEY,
  sanitizePreferences,
  saveStoredPreferences,
  type StorageLike,
} from './desktopPreferences';

function memoryStorage(initial: Record<string, string> = {}): StorageLike {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

describe('Docuverse desktop preferences', () => {
  it('defaults desktop builds to offline mode and local directories', () => {
    const defaults = createDefaultPreferences(true);
    expect(defaults.workspaceDirectory).toBe(DEFAULT_WORKSPACE_DIRECTORY);
    expect(defaults.cloneDirectory).toBe(DEFAULT_CLONE_DIRECTORY);
    expect(defaults.scanLimit).toBe(DEFAULT_SCAN_LIMIT);
    expect(defaults.offlineMode).toBe(true);
    expect(defaults.cloudEnrichment).toBe(false);
  });

  it('sanitizes invalid paths, branches, and scan limits', () => {
    const sanitized = sanitizePreferences(
      {
        workspaceDirectory: '  /srv/docs  ',
        cloneDirectory: '/srv/repos',
        cloneProtocol: 'ssh',
        preferredCliTool: 'gh',
        defaultBranch: '../main',
        scanLimit: 99999,
        confirmBeforeClone: false,
        offlineMode: false,
        cloudEnrichment: true,
        token: 'secret',
      },
      true,
    );

    expect(sanitized.workspaceDirectory).toBe('/srv/docs');
    expect(sanitized.cloneDirectory).toBe('/srv/repos');
    expect(sanitized.cloneProtocol).toBe('ssh');
    expect(sanitized.preferredCliTool).toBe('gh');
    expect(sanitized.defaultBranch).toBe('main');
    expect(sanitized.scanLimit).toBe(2000);
    expect(sanitized.confirmBeforeClone).toBe(false);
    expect(sanitized.offlineMode).toBe(false);
    expect(sanitized.cloudEnrichment).toBe(true);
    expect('token' in sanitized).toBe(false);
  });

  it('falls back when a directory is empty or contains a null byte', () => {
    const empty = sanitizePreferences({ workspaceDirectory: '  ' }, true);
    expect(empty.workspaceDirectory).toBe(DEFAULT_WORKSPACE_DIRECTORY);
    const injected = sanitizePreferences({ cloneDirectory: '/tmp/\0bad' }, true);
    expect(injected.cloneDirectory).toBe(DEFAULT_CLONE_DIRECTORY);
  });

  it('round-trips through storage and ignores malformed JSON', () => {
    const storage = memoryStorage();
    const preferences = {
      ...createDefaultPreferences(true),
      workspaceDirectory: '/srv/docs',
      defaultBranch: 'release/1.x',
    };
    saveStoredPreferences(preferences, storage, true);
    expect(storage.getItem(PREFERENCES_STORAGE_KEY)).toContain('/srv/docs');
    expect(loadStoredPreferences(storage, true)).toEqual(preferences);

    const malformed = memoryStorage({ [PREFERENCES_STORAGE_KEY]: '{not-json' });
    expect(loadStoredPreferences(malformed, true)).toEqual(createDefaultPreferences(true));
  });

  it('formats byte counts for workspace listings', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.0 MB');
  });
});
