import fs from 'node:fs';
import path from 'node:path';
import { buildRegistry, writeRegistry } from '../src/server/registry';

interface Args {
  manifests: string[];
  config: string;
  out: string;
  module: string;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    manifests: [],
    config: 'docs.registry.json',
    out: 'content/registry/projects.json',
    module: 'src/data/generatedRegistry.ts',
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--manifest') {
      args.manifests.push(argv[++index] ?? '');
    } else if (arg === '--config') {
      args.config = argv[++index] ?? args.config;
    } else if (arg === '--out') {
      args.out = argv[++index] ?? args.out;
    } else if (arg === '--module') {
      args.module = argv[++index] ?? args.module;
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        [
          'Usage: bun scripts/register-docs.ts [options]',
          '',
          '  --manifest <path>  Register one docs.manifest.json (repeatable)',
          '  --config <path>    Registry config (default: docs.registry.json)',
          '  --out <path>       Registry JSON output (default: content/registry/projects.json)',
          '  --module <path>    Generated TypeScript module (default: src/data/generatedRegistry.ts)',
        ].join('\n'),
      );
      process.exit(0);
    }
  }
  return args;
}

function readConfigManifests(configPath: string): string[] {
  if (!fs.existsSync(configPath)) return [];
  const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { manifests?: string[] };
  const base = path.dirname(path.resolve(configPath));
  return (parsed.manifests ?? []).map((manifest) => path.resolve(base, manifest));
}

const args = parseArgs(process.argv.slice(2));
const manifests =
  args.manifests.length > 0
    ? args.manifests.map((manifest) => path.resolve(manifest))
    : readConfigManifests(args.config);

if (manifests.length === 0) {
  console.error(
    `No manifests found. Add docs.manifest.json files to ${args.config} or pass --manifest.`,
  );
  process.exit(1);
}

try {
  const registry = buildRegistry(manifests);
  writeRegistry(registry, path.resolve(args.out), path.resolve(args.module));
  const summary = registry.projects.map((project) => ({
    id: project.project.id,
    name: project.project.name,
    sources: project.sources.map((source) => `${source.id}:${source.status}`),
    architectureNodes: project.architecture?.nodeCount ?? 0,
    markdownFiles: project.markdown?.totalFiles ?? 0,
    openapiOperations: project.openapi?.operationCount ?? 0,
    adrs: project.adrs?.total ?? 0,
  }));
  console.log(
    JSON.stringify(
      {
        status: 'ok',
        out: path.resolve(args.out),
        module: path.resolve(args.module),
        projects: summary,
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
