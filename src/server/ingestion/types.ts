/**
 * Shared types for documentation ingestion adapters.
 */
import type { DocEngine, DocPage, ProjectRepo, ProjectVersion, DiagramItem } from '../../types/docs';

export interface IngestionAdapter {
  readonly engine: DocEngine;
  readonly name: string;
  detect(root: string): boolean;
  ingest(root: string, projectId: string): Promise<IngestionResult>;
}

export interface IngestionResult {
  project: Partial<ProjectRepo>;
  docs: DocPage[];
  diagrams: DiagramItem[];
  warnings: string[];
}

export interface SphinxInventoryEntry {
  name: string;
  type: string;
  version: string;
  path: string;
  displayName: string;
}

export interface ZensicalManifest {
  schemaVersion: string;
  project: {
    id: string;
    name: string;
    version: string;
    engine: 'zensical';
    language: string;
    repositoryUrl?: string;
    defaultBranch?: string;
    description?: string;
    maintainers?: string[];
  };
  site: {
    baseUrl?: string;
    navigation: Array<{
      title: string;
      path: string;
      children?: Array<{ title: string; path: string }>;
    }>;
  };
}

export interface CargoDocIndex {
  crate: string;
  version: string;
  items: CargoDocItem[];
}

export interface CargoDocItem {
  id: string;
  crate: string;
  name: string;
  kind: 'struct' | 'enum' | 'trait' | 'fn' | 'macro' | 'type' | 'module' | 'constant' | 'static';
  path: string;
  signature?: string;
  docs?: string;
  stability?: 'stable' | 'unstable' | 'feature-gated';
  feature?: string;
  items?: CargoDocItem[];
}

export interface OpenApiDocument {
  openapi: string;
  info: {
    title: string;
    version: string;
    description?: string;
  };
  paths: Record<string, Record<string, OpenApiOperation>>;
  components?: {
    schemas?: Record<string, OpenApiSchema>;
  };
}

export interface OpenApiOperation {
  operationId?: string;
  summary?: string;
  description?: string;
  parameters?: OpenApiParameter[];
  responses?: Record<string, OpenApiResponse>;
  deprecated?: boolean;
  security?: Array<Record<string, string[]>>;
}

export interface OpenApiParameter {
  name: string;
  in: 'path' | 'query' | 'header' | 'cookie';
  required?: boolean;
  schema?: OpenApiSchema;
  description?: string;
  example?: unknown;
}

export interface OpenApiResponse {
  description: string;
  content?: Record<string, { schema?: OpenApiSchema; example?: unknown }>;
}

export interface OpenApiSchema {
  type?: string;
  format?: string;
  ref?: string;
  properties?: Record<string, OpenApiSchema>;
  items?: OpenApiSchema;
  enum?: unknown[];
  required?: string[];
  description?: string;
  example?: unknown;
}