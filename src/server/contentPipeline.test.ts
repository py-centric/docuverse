import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadContent, parseMarkdownSections, renderGeneratedModule } from './contentPipeline';

const DOC = `# Sample Guide

Intro paragraph.

## Architecture

System body with **bold** text.

\`\`\`mermaid
flowchart LR
  A --> B
\`\`\`

### Details

Subsection body.

## Operations

Operational body.
`;

describe('content pipeline', () => {
  it('splits headings, subsections, and mermaid blocks', () => {
    const parsed = parseMarkdownSections(DOC);
    assert.equal(parsed.sections.length, 3);
    assert.equal(parsed.sections[0].heading, 'Overview');
    assert.equal(parsed.sections[1].heading, 'Architecture');
    assert.equal(parsed.sections[1].subsections?.length, 1);
    assert.equal(parsed.sections[1].subsections?.[0].heading, 'Details');
    assert.equal(parsed.mermaidBlocks.length, 1);
    assert.match(parsed.mermaidBlocks[0].code, /flowchart LR/);
    assert.ok(!parsed.sections[1].body.includes('flowchart'));
  });

  it('loads a project, document, and diagram from disk', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'docuverse-content-'));
    const projectDir = path.join(root, 'projects', 'sample');
    fs.mkdirSync(projectDir, { recursive: true });
    fs.writeFileSync(
      path.join(projectDir, 'project.md'),
      `---\nid: sample\nname: Sample Project\nengine: zensical\nlanguage: TypeScript\nversion: v1.0.0\n---\n# Sample\n`
    );
    fs.writeFileSync(
      path.join(projectDir, 'guide.md'),
      `---\nid: guide\ntitle: Sample Guide\ncategory: Architecture\ntags:\n  - sample\nsensitivity: internal\n---\n${DOC}`
    );

    const bundle = loadContent(root);
    assert.equal(bundle.projects.length, 1);
    assert.equal(bundle.projects[0].name, 'Sample Project');
    assert.equal(bundle.docs.length, 1);
    assert.equal(bundle.docs[0].title, 'Sample Guide');
    assert.equal(bundle.docs[0].snapshots['v1.0.0'].sections.length, 3);
    assert.equal(bundle.diagrams.length, 1);
    assert.match(bundle.diagrams[0].mermaidCode, /A --> B/);

    const moduleText = renderGeneratedModule(bundle);
    assert.match(moduleText, /GENERATED_PROJECTS/);
    assert.match(moduleText, /Sample Guide/);
  });
});