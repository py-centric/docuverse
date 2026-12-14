/**
 * Ingestion adapters for external documentation formats.
 * Exports all available adapters and a registry for dynamic loading.
 */
export type { IngestionAdapter, IngestionResult } from './types';
export type { SphinxInventoryEntry, ZensicalManifest, CargoDocIndex, OpenApiDocument } from './types';

export { sphinxAdapter } from './sphinx';
export { zensicalAdapter } from './zensical';
export { cargoAdapter } from './cargo';
export { openapiAdapter } from './openapi';

import type { IngestionAdapter, IngestionResult } from './types';
import { sphinxAdapter } from './sphinx';
import { zensicalAdapter } from './zensical';
import { cargoAdapter } from './cargo';
import { openapiAdapter } from './openapi';

export const ADAPTERS: IngestionAdapter[] = [
  sphinxAdapter,
  zensicalAdapter,
  cargoAdapter,
  openapiAdapter,
];

export const ADAPTER_MAP: Record<string, IngestionAdapter> = {
  sphinx: sphinxAdapter,
  zensical: zensicalAdapter,
  cargo: cargoAdapter,
  openapi: openapiAdapter,
};

export function getAdapter(engine: string): IngestionAdapter | undefined {
  return ADAPTER_MAP[engine];
}

export function detectEngine(root: string): IngestionAdapter | null {
  for (const adapter of ADAPTERS) {
    if (adapter.detect(root)) {
      return adapter;
    }
  }
  return null;
}

export async function ingestExternalDocs(
  root: string,
  projectId: string,
  engine?: string
): Promise<IngestionResult> {
  const adapter = engine ? getAdapter(engine) : detectEngine(root);
  if (!adapter) {
    return {
      project: {},
      docs: [],
      diagrams: [],
      warnings: [`No adapter found for ${engine || 'auto-detected engine'}`],
    };
  }

  return adapter.ingest(root, projectId);
}