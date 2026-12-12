import { useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { BookOpen, ExternalLink, FileText, ShieldCheck } from 'lucide-react';
import { GENERATED_DOC_PAGES, GENERATED_PROJECTS } from '../data/generatedContent';
import type { DocPage, ProjectRepo } from '../types/docs';

interface PublicBundle {
  projects: ProjectRepo[];
  docs: DocPage[];
}

export function DocuversePublicLanding() {
  const [bundle, setBundle] = useState<PublicBundle>({
    projects: GENERATED_PROJECTS,
    docs: GENERATED_DOC_PAGES.filter((doc) => doc.sensitivity === 'public'),
  });
  const [selectedId, setSelectedId] = useState<string>(
    GENERATED_DOC_PAGES.find((doc) => doc.sensitivity === 'public')?.id ?? ''
  );

  useEffect(() => {
    let active = true;
    fetch('/api/public/content')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PublicBundle | null) => {
        if (!active || !data?.docs?.length) return;
        setBundle({ projects: data.projects, docs: data.docs });
        setSelectedId((current) =>
          data.docs.some((doc) => doc.id === current) ? current : data.docs[0].id
        );
      })
      .catch(() => {
        // Keep the generated public fallback.
      });
    return () => {
      active = false;
    };
  }, []);

  const selected = bundle.docs.find((doc) => doc.id === selectedId) ?? bundle.docs[0];
  const project = selected
    ? bundle.projects.find((item) => item.id === selected.projectId)
    : undefined;
  const snapshot = selected
    ? selected.snapshots[project?.latestVersion ?? ''] ??
      Object.values(selected.snapshots)[0]
    : undefined;

  const html = useMemo(() => {
    if (!snapshot) return '';
    const body = snapshot.sections
      .map((section) => `## ${section.heading}\n\n${section.body}`)
      .join('\n\n');
    const raw = marked.parse(body, { async: false }) as string;
    return DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } });
  }, [snapshot]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="mx-auto max-w-6xl px-6 py-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-lg font-bold tracking-tight">Docuverse</div>
          <p className="text-[11px] text-slate-400">Public documentation preview</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] text-cyan-300">
          <ShieldCheck className="w-3.5 h-3.5" /> Public pages
        </span>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-20">
        <section className="max-w-3xl pt-6 pb-10">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            Documentation for the FOSS intake.
          </h1>
          <p className="mt-3 text-sm text-slate-300 leading-relaxed">
            Public overviews for Docuverse, Axiom Forge, and OSS Radar are open. Architecture,
            security, and production-readiness records are internal and require a PyCentric
            session.
          </p>
          <p className="mt-4 text-xs text-slate-400">
            Use <strong className="text-slate-200">Sign in</strong> at the top right for the
            RBAC workspace.
          </p>
        </section>

        <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
          <aside className="rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden">
            <div className="px-4 py-3 border-b border-white/10 text-xs font-semibold text-slate-300 inline-flex items-center gap-2">
              <BookOpen className="w-4 h-4" /> Public documents
            </div>
            <ul className="divide-y divide-white/10 max-h-[520px] overflow-y-auto">
              {bundle.docs.map((doc) => (
                <li key={doc.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(doc.id)}
                    className={`w-full text-left px-4 py-3 text-xs hover:bg-white/5 ${
                      selected?.id === doc.id ? 'bg-cyan-500/10 text-cyan-200' : 'text-slate-300'
                    }`}
                  >
                    <span className="block font-semibold truncate">{doc.title}</span>
                    <span className="block text-[11px] text-slate-500 truncate">
                      {bundle.projects.find((item) => item.id === doc.projectId)?.name} ·{' '}
                      {doc.category}
                    </span>
                  </button>
                </li>
              ))}
              {bundle.docs.length === 0 && (
                <li className="px-4 py-8 text-center text-xs text-slate-500">
                  No public documents yet.
                </li>
              )}
            </ul>
          </aside>

          <article className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 min-h-[520px]">
            {selected && snapshot ? (
              <>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                  <FileText className="w-3.5 h-3.5" />
                  <span>{project?.name}</span>
                  <span>·</span>
                  <span>{selected.category}</span>
                  <span>·</span>
                  <span className="font-mono">{selected.path}</span>
                </div>
                <h2 className="mt-2 text-2xl font-bold tracking-tight">{selected.title}</h2>
                <p className="mt-2 text-sm text-slate-400">{snapshot.summary}</p>
                <div
                  className="doc-markdown mt-5 text-sm text-slate-300"
                  dangerouslySetInnerHTML={{ __html: html }}
                />
                <div className="mt-8 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-xs text-cyan-100">
                  This is a public overview. Sign in to read the internal architecture,
                  security, and production-readiness documents.
                </div>
              </>
            ) : (
              <div className="h-full flex flex-col items-center justify-center gap-2 text-center text-slate-400">
                <BookOpen className="w-8 h-8 text-slate-600" />
                <p className="text-sm">Select a public document.</p>
              </div>
            )}
          </article>
        </div>

        <p className="mt-8 text-[11px] text-slate-500 inline-flex items-center gap-1.5">
          <ExternalLink className="w-3 h-3" /> Built by PyCentric. Internal records are
          tenant-scoped and require RBAC.
        </p>
      </main>
    </div>
  );
}