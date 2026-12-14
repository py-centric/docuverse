#!/usr/bin/env bun
/**
 * Build-time ingestion for Docuverse.
 *
 * Source of truth: Markdown with YAML frontmatter under content/projects/<project>/.
 * Also supports external documentation: Sphinx (objects.inv), Zensical (zensical.toml),
 * Cargo (target/doc), OpenAPI 3.1 (openapi.json).
 * Output: typed src/data/generatedContent.ts consumed by the SPA.
 *
 * Usage:
 *   bun scripts/ingest-content.ts
 *   bun scripts/ingest-content.ts --out src/data/generatedContent.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadContent, loadContentWithExternal, renderGeneratedModule } from '../src/server/contentPipeline';

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const outFile =
  outIndex >= 0 && args[outIndex + 1]
    ? path.resolve(process.cwd(), args[outIndex + 1])
    : path.resolve(process.cwd(), 'src/data/generatedContent.ts');

const useExternal = args.includes('--external');

async function main() {
  let bundle;
  if (useExternal) {
    bundle = await loadContentWithExternal();
  } else {
    bundle = loadContent();
  }

  if (bundle.projects.length === 0) {
    console.error('No projects found under content/projects. Nothing written.');
    process.exit(1);
  }

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, renderGeneratedModule(bundle), 'utf8');

  const docCount = bundle.docs.length;
  const diagramCount = bundle.diagrams.length;
  console.log(
    `Ingested ${bundle.projects.length} projects, ${docCount} documents, ${diagramCount} diagrams -> ${path.relative(
      process.cwd(),
      outFile
    )}`
  );
}

main().catch((err) => {
  console.error('Ingestion failed:', err);
  process.exit(1);
});