import { useState } from 'react';
import {
  CaretDown,
  CaretRight,
  Desktop,
  FolderOpen,
  FolderSimple,
} from '@phosphor-icons/react';
import type { FolderTreeNode } from '@/utils/folders';

interface ExplorerFolderTreeProps {
  tree: FolderTreeNode[];
  currentFolder: string;
  isFiltering: boolean;
  onSelectFolder: (folderPath: string) => void;
}

interface TreeBranchProps {
  node: FolderTreeNode;
  depth: number;
  currentFolder: string;
  isFiltering: boolean;
  expandedPaths: Record<string, boolean>;
  onToggleExpand: (path: string) => void;
  onSelectFolder: (folderPath: string) => void;
}

function TreeBranch({
  node,
  depth,
  currentFolder,
  isFiltering,
  expandedPaths,
  onToggleExpand,
  onSelectFolder,
}: TreeBranchProps) {
  const hasChildren = node.children.length > 0;
  const isCurrentOrAncestor =
    currentFolder === node.fullPath || currentFolder.startsWith(`${node.fullPath}/`);
  const isExpanded = expandedPaths[node.fullPath] ?? isCurrentOrAncestor;
  const isSelected = !isFiltering && currentFolder === node.fullPath;

  return (
    <div>
      <div
        className={`group flex items-center gap-1 rounded-md py-1 pr-2 text-xs transition-colors ${
          isSelected
            ? 'bg-[var(--color-primary)]/12 font-semibold text-[var(--color-primary)]'
            : 'text-[var(--color-foreground)] hover:bg-[var(--color-surface-subtle)]'
        }`}
        style={{ paddingLeft: `${depth * 14 + 6}px` }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand(node.fullPath);
            }}
            aria-label={isExpanded ? `Recolher ${node.name}` : `Expandir ${node.name}`}
            className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
          >
            {isExpanded ? <CaretDown size={11} /> : <CaretRight size={11} />}
          </button>
        ) : (
          <span className="w-4 shrink-0" aria-hidden="true" />
        )}

        <button
          type="button"
          onClick={() => onSelectFolder(node.fullPath)}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
        >
          {isSelected || isExpanded ? (
            <FolderOpen
              size={15}
              weight="fill"
              className="shrink-0 text-amber-500"
              aria-hidden="true"
            />
          ) : (
            <FolderSimple
              size={15}
              weight="fill"
              className="shrink-0 text-amber-500"
              aria-hidden="true"
            />
          )}
          <span className="truncate">{node.name}</span>
          <span className="ml-auto text-[10px] text-[var(--color-muted-foreground)]">
            {node.fileCount}
          </span>
        </button>
      </div>

      {hasChildren && isExpanded && (
        <div>
          {node.children.map((child) => (
            <TreeBranch
              key={child.fullPath}
              node={child}
              depth={depth + 1}
              currentFolder={currentFolder}
              isFiltering={isFiltering}
              expandedPaths={expandedPaths}
              onToggleExpand={onToggleExpand}
              onSelectFolder={onSelectFolder}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function ExplorerFolderTree({
  tree,
  currentFolder,
  isFiltering,
  onSelectFolder,
}: ExplorerFolderTreeProps) {
  const [expandedPaths, setExpandedPaths] = useState<Record<string, boolean>>({});

  const toggleExpand = (path: string) => {
    setExpandedPaths((prev) => ({
      ...prev,
      [path]: !(prev[path] ?? (currentFolder === path || currentFolder.startsWith(`${path}/`))),
    }));
  };

  const isRootSelected = !isFiltering && currentFolder === '';

  return (
    <aside
      aria-label="Árvore de pastas"
      className="hidden md:flex md:w-56 lg:w-64 shrink-0 flex-col border-r border-[var(--color-border)] bg-[var(--color-surface-subtle)]/35 p-2.5 overflow-y-auto"
    >
      <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
        Navegação
      </p>

      <button
        type="button"
        onClick={() => onSelectFolder('')}
        className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-xs transition-colors ${
          isRootSelected
            ? 'bg-[var(--color-primary)]/12 font-semibold text-[var(--color-primary)]'
            : 'text-[var(--color-foreground)] hover:bg-[var(--color-surface-subtle)]'
        }`}
      >
        <Desktop size={15} weight="duotone" className="shrink-0" aria-hidden="true" />
        <span className="truncate">Este Servidor (MPS)</span>
      </button>

      <div className="mt-1 space-y-0.5">
        {tree.length === 0 ? (
          <p className="px-6 py-2 text-[11px] text-[var(--color-muted-foreground)]">
            Nenhuma subpasta
          </p>
        ) : (
          tree.map((node) => (
            <TreeBranch
              key={node.fullPath}
              node={node}
              depth={1}
              currentFolder={currentFolder}
              isFiltering={isFiltering}
              expandedPaths={expandedPaths}
              onToggleExpand={toggleExpand}
              onSelectFolder={onSelectFolder}
            />
          ))
        )}
      </div>
    </aside>
  );
}
