import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import {
  buildJsonTreeFromValue,
  collectExpandableNodeIds,
  type JsonSchemaTreeNode,
} from '../utils/apiResponseSchemas';

interface JsonSchemaTreeProps {
  data: unknown;
  rootLabel?: string;
  defaultExpandDepth?: number;
  testIdPrefix?: string;
}

function getInitialExpandedIds(
  node: JsonSchemaTreeNode,
  maxDepth: number,
  depth = 0
): Set<string> {
  const result = new Set<string>();
  if (
    (node.type === 'object' || node.type === 'array') &&
    node.children &&
    node.children.length > 0 &&
    depth < maxDepth
  ) {
    result.add(node.id);
    for (const child of node.children) {
      for (const id of getInitialExpandedIds(child, maxDepth, depth + 1)) {
        result.add(id);
      }
    }
  }
  return result;
}

function formatLeafValue(node: JsonSchemaTreeNode): { text: string; className: string } {
  if (node.type === 'string') {
    return {
      text: `"${String(node.value ?? '')}"`,
      className: 'text-emerald-700 dark:text-emerald-400',
    };
  }
  if (node.type === 'number') {
    return {
      text: String(node.value),
      className: 'text-blue-700 dark:text-blue-400 tabular-nums',
    };
  }
  if (node.type === 'boolean') {
    return {
      text: String(node.value),
      className: 'text-amber-700 dark:text-amber-400',
    };
  }
  return {
    text: 'null',
    className: 'text-slate-500 dark:text-slate-400 italic',
  };
}

function JsonTreeBranch({
  node,
  depth,
  expandedIds,
  onToggle,
  testIdPrefix,
}: {
  node: JsonSchemaTreeNode;
  depth: number;
  expandedIds: Set<string>;
  onToggle: (id: string) => void;
  testIdPrefix: string;
}) {
  const isContainer = node.type === 'object' || node.type === 'array';
  const hasChildren = Boolean(node.children && node.children.length > 0);
  const isExpanded = expandedIds.has(node.id);

  if (isContainer) {
    const openChar = node.type === 'array' ? '[' : '{';
    const closeChar = node.type === 'array' ? ']' : '}';
    const countLabel =
      node.type === 'array'
        ? `${node.itemCount ?? 0} ${(node.itemCount ?? 0) === 1 ? 'item' : 'items'}`
        : `${node.itemCount ?? 0} ${(node.itemCount ?? 0) === 1 ? 'key' : 'keys'}`;

    return (
      <div className="font-mono text-xs leading-relaxed">
        <div
          className="flex items-center gap-1.5 py-0.5 rounded hover:bg-slate-200/50 dark:hover:bg-white/[0.05] px-1 -mx-1"
          style={{ paddingLeft: `${depth * 14 + 4}px` }}
        >
          {hasChildren ? (
            <button
              type="button"
              onClick={() => onToggle(node.id)}
              aria-expanded={isExpanded}
              aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${node.key}`}
              data-testid={`${testIdPrefix}-toggle-${node.id}`}
              className="inline-flex items-center gap-1 text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] rounded"
            >
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
              )}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {node.key}
              </span>
            </button>
          ) : (
            <span className="pl-4 font-semibold text-slate-900 dark:text-slate-100">
              {node.key}
            </span>
          )}

          <span className="text-slate-400 dark:text-slate-500">:</span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {node.type} · {countLabel}
          </span>
          {!isExpanded && (
            <span className="text-slate-400 dark:text-slate-500">
              {openChar}…{closeChar}
            </span>
          )}
        </div>

        {isExpanded && hasChildren && (
          <div
            data-testid={`${testIdPrefix}-children-${node.id}`}
            className="border-l border-slate-200/80 dark:border-slate-800 ml-3"
          >
            {node.children!.map((child) => (
              <JsonTreeBranch
                key={child.id}
                node={child}
                depth={depth + 1}
                expandedIds={expandedIds}
                onToggle={onToggle}
                testIdPrefix={testIdPrefix}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  const formatted = formatLeafValue(node);

  return (
    <div
      className="font-mono text-xs leading-relaxed flex flex-wrap items-baseline gap-1.5 py-0.5 px-1 -mx-1 rounded hover:bg-slate-200/40 dark:hover:bg-white/[0.04]"
      style={{ paddingLeft: `${depth * 14 + 20}px` }}
    >
      <span className="font-medium text-slate-800 dark:text-slate-200">{node.key}</span>
      <span className="text-slate-400 dark:text-slate-500">:</span>
      <span className={`break-all ${formatted.className}`}>{formatted.text}</span>
      <span className="text-[10px] text-slate-400 dark:text-slate-500 ml-auto shrink-0">
        {node.type}
      </span>
    </div>
  );
}

export function JsonSchemaTree({
  data,
  rootLabel = 'payload',
  defaultExpandDepth = 3,
  testIdPrefix = 'json-tree',
}: JsonSchemaTreeProps) {
  const rootNode = useMemo(
    () => buildJsonTreeFromValue(data, rootLabel, 'root'),
    [data, rootLabel]
  );

  const allExpandableIds = useMemo(() => collectExpandableNodeIds(rootNode), [rootNode]);

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() =>
    getInitialExpandedIds(rootNode, defaultExpandDepth)
  );

  useEffect(() => {
    setExpandedIds(getInitialExpandedIds(rootNode, defaultExpandDepth));
  }, [rootNode, defaultExpandDepth]);

  const handleToggle = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleExpandAll = () => {
    setExpandedIds(new Set(allExpandableIds));
  };

  const handleCollapseAll = () => {
    setExpandedIds(new Set(['root']));
  };

  return (
    <div data-testid={testIdPrefix} className="space-y-2">
      {allExpandableIds.length > 1 && (
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/70 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="font-mono tabular-nums">
            {allExpandableIds.length} collapsible {allExpandableIds.length === 1 ? 'node' : 'nodes'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExpandAll}
              data-testid={`${testIdPrefix}-expand-all`}
              className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-[var(--accent)] transition-colors whitespace-nowrap"
            >
              <ChevronsUpDown className="w-3 h-3" />
              Expand all
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={handleCollapseAll}
              data-testid={`${testIdPrefix}-collapse-all`}
              className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-[var(--accent)] transition-colors whitespace-nowrap"
            >
              <ChevronsDownUp className="w-3 h-3" />
              Collapse all
            </button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <JsonTreeBranch
          node={rootNode}
          depth={0}
          expandedIds={expandedIds}
          onToggle={handleToggle}
          testIdPrefix={testIdPrefix}
        />
      </div>
    </div>
  );
}
