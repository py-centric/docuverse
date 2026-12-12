import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Layers,
} from 'lucide-react';
import type { DiagramItem } from '../types/docs';
import {
  type ArchitectureLayerId,
  type BreadcrumbScopeId,
  type LayerSummaryCount,
  getArchitectureLayerMeta,
  resolveRelatedLayers,
} from '../utils/diagramLayerBreadcrumbs';

export interface BreadcrumbLeafOption {
  id: string;
  label: string;
  subtitle: string;
  isPrimary?: boolean;
}

interface DiagramLayerBreadcrumbsProps {
  surfaceMode: 'mermaid' | 'canvas';
  activeScope: BreadcrumbScopeId;
  layerSummaries: LayerSummaryCount[];
  activeLeaf: BreadcrumbLeafOption | null;
  siblingLeaves: BreadcrumbLeafOption[];
  activeDiagram?: DiagramItem | null;
  onSelectScope: (scope: BreadcrumbScopeId) => void;
  onSelectLeaf: (id: string) => void;
}

export function DiagramLayerBreadcrumbs({
  surfaceMode,
  activeScope,
  layerSummaries,
  activeLeaf,
  siblingLeaves,
  onSelectScope,
  onSelectLeaf,
}: DiagramLayerBreadcrumbsProps) {
  const [openMenu, setOpenMenu] = useState<'layer' | 'leaf' | null>(null);
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  const related = resolveRelatedLayers(activeScope);
  const currentLayerMeta =
    activeScope === 'system' ? null : getArchitectureLayerMeta(activeScope);

  const handleChooseScope = (scope: BreadcrumbScopeId) => {
    setOpenMenu(null);
    onSelectScope(scope);
  };

  const handleChooseLeaf = (id: string) => {
    setOpenMenu(null);
    onSelectLeaf(id);
  };

  return (
    <nav
      ref={navRef}
      aria-label="Architecture layer breadcrumbs"
      data-testid="diagram-layer-breadcrumbs"
      data-active-scope={activeScope}
      data-surface-mode={surfaceMode}
      className="relative z-30 scroll-mt-24 px-4 py-3 rounded-[22px] glass-surface flex flex-wrap items-center justify-between gap-3"
    >
      {/* Left Zone: Hierarchical Architecture Breadcrumb Trail */}
      <ol className="flex flex-wrap items-center gap-1.5 text-xs min-w-0">
        {/* Root Crumb: System Topology */}
        <li className="flex items-center">
          <button
            type="button"
            onClick={() => handleChooseScope('system')}
            aria-current={activeScope === 'system' && !activeLeaf ? 'location' : undefined}
            data-testid="breadcrumb-root-system"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full font-semibold m3-interactive whitespace-nowrap shrink-0 ${
              activeScope === 'system'
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)]'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <span>System Topology</span>
          </button>
        </li>

        <li aria-hidden="true" className="text-slate-400 dark:text-slate-500">
          <ChevronRight className="w-3.5 h-3.5" />
        </li>

        {/* Layer Switcher Crumb */}
        <li className="relative flex items-center">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'layer'}
            aria-label={`Current architecture layer: ${
              currentLayerMeta ? currentLayerMeta.label : 'All 4 Layers'
            }. Switch architecture layer`}
            data-testid="breadcrumb-layer-trigger"
            onClick={() => setOpenMenu((curr) => (curr === 'layer' ? null : 'layer'))}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full font-semibold m3-interactive whitespace-nowrap shrink-0 ${
              currentLayerMeta
                ? 'bg-white/85 dark:bg-slate-800/90 text-slate-900 dark:text-slate-100 shadow-2xs ring-1 ring-slate-200/80 dark:ring-white/12'
                : 'glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
            }`}
          >
            <span>
              {currentLayerMeta
                ? `L${currentLayerMeta.order} · ${currentLayerMeta.label}`
                : 'All 4 Layers'}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 transition-transform duration-150 ${
                openMenu === 'layer' ? 'rotate-180' : ''
              }`}
            />
          </button>

          {openMenu === 'layer' && (
            <div
              role="menu"
              aria-label="Jump to architecture layer"
              data-testid="breadcrumb-layer-menu"
              className="absolute left-0 top-full mt-2 w-80 p-1.5 rounded-2xl glass-modal shadow-xl z-40 space-y-0.5"
            >
              <div className="px-2.5 py-1.5 border-b border-slate-200/60 dark:border-white/10">
                <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                  Architecture Layers
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Jump directly between connected pipeline layers
                </p>
              </div>

              <button
                type="button"
                role="menuitem"
                data-testid="breadcrumb-menu-layer-system"
                onClick={() => handleChooseScope('system')}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors ${
                  activeScope === 'system'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'hover:bg-slate-900/6 dark:hover:bg-white/10 text-slate-800 dark:text-slate-100'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold">System Topology (All 4 Layers)</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    End-to-end multi-repository architecture overview
                  </p>
                </div>
                {activeScope === 'system' && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>

              {layerSummaries.map(({ layer, diagramCount, nodeCount, relation }) => {
                const isSelected = activeScope === layer.id;
                return (
                  <button
                    key={layer.id}
                    type="button"
                    role="menuitem"
                    data-testid={`breadcrumb-menu-layer-${layer.id}`}
                    onClick={() => handleChooseScope(layer.id)}
                    className={`w-full flex items-start justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors ${
                      isSelected
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'hover:bg-slate-900/6 dark:hover:bg-white/10 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <span>
                          L{layer.order} · {layer.label}
                        </span>
                        {relation === 'upstream' && (
                          <span className="text-[10px] font-mono font-normal text-slate-500 dark:text-slate-400">
                            · Upstream
                          </span>
                        )}
                        {relation === 'downstream' && (
                          <span className="text-[10px] font-mono font-normal text-slate-500 dark:text-slate-400">
                            · Downstream
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                        {layer.engineLabel} ·{' '}
                        {surfaceMode === 'canvas'
                          ? `${nodeCount} ${nodeCount === 1 ? 'service' : 'services'}`
                          : `${diagramCount} ${diagramCount === 1 ? 'diagram' : 'diagrams'}`}
                      </p>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </li>

        {/* Active Diagram or Service Node Leaf Crumb */}
        {activeLeaf && (
          <>
            <li aria-hidden="true" className="text-slate-400 dark:text-slate-500">
              <ChevronRight className="w-3.5 h-3.5" />
            </li>

            <li className="relative flex items-center min-w-0">
              {siblingLeaves.length > 1 ? (
                <>
                  <button
                    type="button"
                    aria-current="page"
                    aria-haspopup="menu"
                    aria-expanded={openMenu === 'leaf'}
                    data-testid="breadcrumb-leaf-trigger"
                    onClick={() =>
                      setOpenMenu((curr) => (curr === 'leaf' ? null : 'leaf'))
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full glass-inset text-slate-900 dark:text-slate-100 font-semibold hover:bg-white/80 dark:hover:bg-white/10 m3-interactive max-w-[230px] sm:max-w-[300px]"
                  >
                    <span data-testid="breadcrumb-active-leaf" className="truncate">
                      {activeLeaf.label}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-150 ${
                        openMenu === 'leaf' ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {openMenu === 'leaf' && (
                    <div
                      role="menu"
                      aria-label={
                        surfaceMode === 'canvas'
                          ? 'Related services in this layer'
                          : 'Related diagrams in this layer'
                      }
                      data-testid="breadcrumb-leaf-menu"
                      className="absolute left-0 top-full mt-2 w-80 p-1.5 rounded-2xl glass-modal shadow-xl z-40 space-y-0.5"
                    >
                      <div className="px-2.5 py-1.5 border-b border-slate-200/60 dark:border-white/10">
                        <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                          {surfaceMode === 'canvas'
                            ? `Services in ${currentLayerMeta?.label ?? 'System Topology'}`
                            : `Diagrams touching ${currentLayerMeta?.label ?? 'System Topology'}`}
                        </p>
                      </div>
                      {siblingLeaves.map((item) => {
                        const isCurrent = item.id === activeLeaf.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            data-testid={`breadcrumb-leaf-option-${item.id}`}
                            onClick={() => handleChooseLeaf(item.id)}
                            className={`w-full flex items-start justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors ${
                              isCurrent
                                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'hover:bg-slate-900/6 dark:hover:bg-white/10 text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold truncate">{item.label}</p>
                              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                                {item.subtitle}
                              </p>
                            </div>
                            {isCurrent && <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <span
                  aria-current="page"
                  data-testid="breadcrumb-active-leaf"
                  className="px-2.5 py-1.5 font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[230px] sm:max-w-[300px]"
                >
                  {activeLeaf.label}
                </span>
              )}
            </li>
          </>
        )}
      </ol>

      {/* Right Zone: Connected Architecture Layer Pipeline Quick-Jump Strip */}
      <div
        role="group"
        aria-label="Quick jump between related architecture layers"
        data-testid="breadcrumb-layer-pipeline"
        className="flex flex-wrap items-center gap-1"
      >
        {layerSummaries.map(({ layer, relation }, idx) => {
          const isActive = activeScope === layer.id;
          const isNeighbor = relation === 'upstream' || relation === 'downstream';
          return (
            <div key={layer.id} className="flex items-center gap-1">
              {idx > 0 && (
                <ArrowRight
                  aria-hidden="true"
                  className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0"
                />
              )}
              <button
                type="button"
                onClick={() => handleChooseScope(layer.id as ArchitectureLayerId)}
                aria-pressed={isActive}
                data-testid={`breadcrumb-jump-${layer.id}`}
                data-relation={relation}
                title={
                  relation === 'upstream'
                    ? `Jump upstream to ${layer.label} (${layer.engineLabel})`
                    : relation === 'downstream'
                    ? `Jump downstream to ${layer.label} (${layer.engineLabel})`
                    : `Jump to ${layer.label} (${layer.engineLabel})`
                }
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                    : isNeighbor
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)] hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)]'
                    : 'glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
                }`}
              >
                {relation === 'upstream' && (
                  <ArrowLeft className="w-3 h-3 shrink-0" aria-hidden="true" />
                )}
                <span>{layer.label}</span>
                {relation === 'downstream' && (
                  <ArrowRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                )}
              </button>
            </div>
          );
        })}

        {(related.upstream || related.downstream) && (
          <span
            data-testid="breadcrumb-adjacency-hint"
            className="hidden 2xl:inline-flex items-center ml-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap"
          >
            {related.upstream ? `← ${related.upstream.label}` : 'Ingress'} ·{' '}
            {related.downstream ? `${related.downstream.label} →` : 'Storage'}
          </span>
        )}
      </div>
    </nav>
  );
}
