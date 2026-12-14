/**
 * OpenAPI 3.1 documentation ingestion adapter.
 * Parses openapi.json for paths/schemas summary.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import type {
  IngestionAdapter,
  IngestionResult,
  OpenApiDocument,
  OpenApiOperation,
  OpenApiSchema,
} from './types';
import type { DocPage, DocSection, ProjectRepo, ProjectVersion, DiagramItem, ApiEndpoint, ApiParam } from '../../types/docs';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function toIsoDate(value: unknown, fallback: string): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string') {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  return fallback;
}

function findOpenApiSpec(root: string): string | null {
  const candidates = [
    'openapi.json',
    'openapi.yaml',
    'openapi.yml',
    'swagger.json',
    'swagger.yaml',
    'swagger.yml',
    'api.json',
    'api.yaml',
    'api.yml',
    'spec.json',
    'spec.yaml',
    'spec.yml',
  ];

  for (const candidate of candidates) {
    const fullPath = path.join(root, candidate);
    if (fs.existsSync(fullPath)) return fullPath;
  }

  // Search in common subdirectories
  const subdirs = ['spec', 'specs', 'api', 'docs', 'openapi', '.'];
  for (const subdir of subdirs) {
    const dir = path.join(root, subdir);
    if (!fs.existsSync(dir)) continue;
    for (const candidate of candidates) {
      const fullPath = path.join(dir, candidate);
      if (fs.existsSync(fullPath)) return fullPath;
    }
  }

  return null;
}

function loadOpenApiSpec(filePath: string): OpenApiDocument | null {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    if (filePath.endsWith('.json')) {
      return JSON.parse(content) as OpenApiDocument;
    }
    return parseYaml(content) as OpenApiDocument;
  } catch {
    return null;
  }
}

function resolveRef(spec: OpenApiDocument, ref: string): OpenApiSchema | null {
  if (!ref.startsWith('#/components/schemas/')) return null;
  const schemaName = ref.replace('#/components/schemas/', '');
  return spec.components?.schemas?.[schemaName] || null;
}

function schemaToMarkdown(schema: OpenApiSchema, spec: OpenApiDocument, depth = 0): string {
  if (depth > 5) return '... (max depth reached)';
  const indent = '  '.repeat(depth);

  if (schema.ref) {
    const resolved = resolveRef(spec, schema.ref);
    if (resolved) return schemaToMarkdown(resolved, spec, depth);
    return `${indent}- \`${schema.ref}\` (reference)`;
  }

  if (schema.type === 'object' && schema.properties) {
    const lines = ['{'];
    for (const [propName, propSchema] of Object.entries(schema.properties)) {
      const required = schema.required?.includes(propName) ? ' (required)' : '';
      lines.push(`${indent}  ${propName}${required}: ${schemaToMarkdown(propSchema, spec, depth + 1).trim()}`);
    }
    lines.push(`${indent}}`);
    return lines.join('\n');
  }

  if (schema.type === 'array' && schema.items) {
    return `Array<${schemaToMarkdown(schema.items, spec, depth + 1).trim()}>`;
  }

  if (schema.enum) {
    return `enum [${schema.enum.map(e => JSON.stringify(e)).join(', ')}]`;
  }

  const typeParts = [schema.type || 'unknown'];
  if (schema.format) typeParts.push(`format: ${schema.format}`);
  return `\`${typeParts.join(', ')}\``;
}

function extractParameters(operation: OpenApiOperation, spec: OpenApiDocument): ApiParam[] {
  const params: ApiParam[] = [];
  if (!operation.parameters) return params;

  for (const param of operation.parameters) {
    // Map OpenAPI parameter locations to our ApiParam type
    const paramIn = param.in === 'cookie' ? 'header' : param.in;
    if (!['path', 'query', 'header', 'body'].includes(paramIn)) continue;

    const paramSchema = param.schema || { type: 'string' };
    params.push({
      name: param.name,
      in: paramIn as ApiParam['in'],
      type: schemaToMarkdown(paramSchema, spec).replace(/^`|`$/g, ''),
      required: param.required || false,
      description: param.description || '',
      example: param.example !== undefined ? String(param.example) : '',
    });
  }
  return params;
}

function buildApiEndpoints(
  spec: OpenApiDocument,
  projectId: string,
  projectVersion: string
): ApiEndpoint[] {
  const endpoints: ApiEndpoint[] = [];

  for (const [route, methods] of Object.entries(spec.paths || {})) {
    for (const [method, operation] of Object.entries(methods)) {
      if (!['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'].includes(method)) continue;

      const op = operation as OpenApiOperation;
      const params = extractParameters(op, spec);
      const auth = op.security
        ? op.security.map(s => Object.keys(s).join(', ')).join('; ')
        : 'Bearer token';

      const endpointId = `${projectId}-${method}-${slugify(route)}`;

      endpoints.push({
        id: endpointId,
        projectId,
        version: projectVersion,
        method: method.toUpperCase() as ApiEndpoint['method'],
        path: route,
        summary: op.summary || `${method.toUpperCase()} ${route}`,
        description: op.description || '',
        sourceEngine: 'openapi',
        sourceOrigin: route,
        auth,
        deprecated: op.deprecated || false,
        params,
        requestExample: op.parameters?.find(p => (p.in as string) === 'body' || (p.in as string) === 'cookie')?.example
          ? JSON.stringify(op.parameters.find(p => (p.in as string) === 'body' || (p.in as string) === 'cookie')?.example, null, 2)
          : undefined,
        responseStatus: 200,
        responseExample: op.responses?.['200']?.content?.['application/json']?.example
          ? JSON.stringify(op.responses['200'].content['application/json'].example, null, 2)
          : op.responses?.['200']?.description || 'Success',
        relatedDocId: undefined,
      });
    }
  }

  return endpoints;
}

function buildSchemaDocs(
  spec: OpenApiDocument,
  projectId: string,
  projectVersion: string
): DocPage[] {
  const docs: DocPage[] = [];
  const schemas = spec.components?.schemas || {};

  for (const [schemaName, schema] of Object.entries(schemas).slice(0, 100)) {
    const docId = `${projectId}-schema-${slugify(schemaName)}`;
    const markdown = [
      `# Schema: ${schemaName}`,
      '',
      schema.description || '',
      '',
      '## Definition',
      '',
      '```json',
      JSON.stringify(schema, null, 2).slice(0, 5000),
      '```',
    ].join('\n');

    const sections: DocSection[] = [{
      id: slugify(schemaName),
      heading: `Schema: ${schemaName}`,
      body: markdown,
    }];

    docs.push({
      id: docId,
      projectId,
      engine: 'openapi',
      category: 'Schema Reference',
      title: `Schema: ${schemaName}`,
      path: `components/schemas/${schemaName}`,
      readTimeMin: 1,
      symbols: [schemaName],
      tags: ['openapi', 'schema'],
      outboundRefs: [],
      sensitivity: 'public',
      snapshots: {
        [projectVersion]: {
          version: projectVersion,
          updatedAt: new Date().toISOString().slice(0, 10),
          commitSha: 'openapi-import',
          summary: schema.description?.slice(0, 260) || `OpenAPI schema ${schemaName}`,
          sections,
          rawSource: markdown,
          rawFormat: 'md',
        },
      },
    });
  }

  return docs;
}

function buildOperationDocs(
  spec: OpenApiDocument,
  projectId: string,
  projectVersion: string
): DocPage[] {
  const docs: DocPage[] = [];

  for (const [route, methods] of Object.entries(spec.paths || {})) {
    for (const [method, operation] of Object.entries(methods)) {
      if (!['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'].includes(method)) continue;

      const op = operation as OpenApiOperation;
      const endpointId = `${projectId}-${method}-${slugify(route)}`;
      const title = `${method.toUpperCase()} ${route}`;
      const summary = op.summary || title;

      const params = extractParameters(op, spec);
      const paramTable = params.length > 0
        ? ['| Parameter | In | Type | Required | Description |',
           '|-----------|-----|------|----------|-------------|',
           ...params.map(p => `| ${p.name} | ${p.in} | ${p.type} | ${p.required ? 'Yes' : 'No'} | ${p.description} |`),
           ''].join('\n')
        : 'No parameters.';

      const markdown = [
        `# ${title}`,
        '',
        op.description || summary,
        '',
        '## Parameters',
        '',
        paramTable,
        '',
        '## Responses',
        '',
        ...Object.entries(op.responses || {}).map(([status, response]) => [
          `### ${status}`,
          '',
          response.description || '',
          response.content?.['application/json']?.example
            ? ['```json', JSON.stringify(response.content['application/json'].example, null, 2), '```'].join('\n')
            : '',
        ]).flat().filter(Boolean).join('\n'),
      ].join('\n');

      const sections: DocSection[] = [{
        id: slugify(title),
        heading: title,
        body: markdown,
      }];

      docs.push({
        id: endpointId,
        projectId,
        engine: 'openapi',
        category: 'API Reference',
        title,
        path: route,
        readTimeMin: 2,
        symbols: [op.operationId || endpointId],
        tags: ['openapi', 'api', method.toLowerCase()],
        outboundRefs: [],
        sensitivity: 'public',
        snapshots: {
          [projectVersion]: {
            version: projectVersion,
            updatedAt: new Date().toISOString().slice(0, 10),
            commitSha: 'openapi-import',
            summary,
            sections,
            rawSource: markdown,
            rawFormat: 'md',
          },
        },
      });
    }
  }

  return docs;
}

function buildApiDiagram(
  spec: OpenApiDocument,
  projectId: string,
  projectVersion: string
): DiagramItem {
  let mermaidCode = 'graph LR\n';
  const paths = Object.keys(spec.paths || {}).slice(0, 20);

  for (const route of paths) {
    const routeId = slugify(route);
    mermaidCode += `  ${routeId}["${route}"]\n`;
    const methods = spec.paths[route] || {};
    for (const method of Object.keys(methods)) {
      const methodId = `${routeId}-${method}`;
      mermaidCode += `  ${methodId}["${method.toUpperCase()}"]\n`;
      mermaidCode += `  ${routeId} --> ${methodId}\n`;
    }
  }

  return {
    id: `${projectId}-api-overview`,
    title: `${spec.info.title} API Overview`,
    projectId,
    kind: 'architecture',
    version: projectVersion,
    description: 'Auto-generated API endpoint diagram from OpenAPI spec',
    updatedAt: new Date().toISOString().slice(0, 10),
    mermaidCode,
    linkedDocIds: [],
    tags: ['openapi', 'api', 'overview'],
  };
}

export const openapiAdapter: IngestionAdapter = {
  engine: 'openapi',
  name: 'OpenAPI 3.1 (openapi.json)',

  detect(root: string): boolean {
    return findOpenApiSpec(root) !== null;
  },

  async ingest(root: string, projectId: string): Promise<IngestionResult> {
    const warnings: string[] = [];
    const docs: DocPage[] = [];
    const diagrams: DiagramItem[] = [];

    const specPath = findOpenApiSpec(root);
    if (!specPath) {
      warnings.push('No OpenAPI spec found');
      return { project: {}, docs, diagrams, warnings };
    }

    const spec = loadOpenApiSpec(specPath);
    if (!spec) {
      warnings.push('Failed to parse OpenAPI spec');
      return { project: {}, docs, diagrams, warnings };
    }

    if (spec.openapi && !spec.openapi.startsWith('3.')) {
      warnings.push(`OpenAPI version ${spec.openapi} detected; adapter optimized for 3.1`);
    }

    const projectVersion = spec.info?.version || 'v1.0.0';
    const apiTitle = spec.info?.title || projectId;

    // Build operation docs
    const operationDocs = buildOperationDocs(spec, projectId, projectVersion);
    docs.push(...operationDocs);

    // Build schema docs
    const schemaDocs = buildSchemaDocs(spec, projectId, projectVersion);
    docs.push(...schemaDocs);

    // Build API overview diagram
    diagrams.push(buildApiDiagram(spec, projectId, projectVersion));

    const project: Partial<ProjectRepo> = {
      id: projectId,
      name: apiTitle,
      slug: `openapi/${projectId}`,
      engine: 'openapi',
      language: 'OpenAPI 3.1',
      repositoryUrl: '',
      defaultBranch: 'main',
      description: spec.info?.description || `OpenAPI documentation for ${apiTitle}`,
      maintainers: ['OpenAPI Import'],
      versions: [{
        version: projectVersion,
        releasedAt: new Date().toISOString().slice(0, 10),
        status: 'latest',
        commitSha: 'import',
        docCoverage: 100,
        breakingChanges: 0,
      }],
      latestVersion: projectVersion,
      modulesTracked: Object.keys(spec.paths || {}).length,
      lastSyncedAt: `${new Date().toISOString().slice(0, 10)} 00:00 UTC`,
    };

    return { project, docs, diagrams, warnings };
  },
};