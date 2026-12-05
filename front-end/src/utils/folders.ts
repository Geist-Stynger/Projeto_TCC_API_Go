import type { Arquivo } from '@/types/api';

/**
 * Extracts the parent folder path from a file's stored `caminho` (e.g. "docs/2026/tcc.pdf" -> "docs/2026").
 * Files stored in the root return "".
 */
export function getParentFolder(caminho: string): string {
  const normalized = caminho.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const lastSlash = normalized.lastIndexOf('/');
  if (lastSlash === -1) return '';
  return normalized.slice(0, lastSlash);
}

export interface FolderItem {
  name: string;
  fullPath: string;
  fileCount: number;
}

export interface FolderTreeNode {
  name: string;
  fullPath: string;
  fileCount: number;
  children: FolderTreeNode[];
}

function normalizeFolder(raw: string): string {
  return raw.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
}

/**
 * Returns the immediate child folders and files inside `currentFolder`.
 */
export function getFolderContents(
  arquivos: Arquivo[],
  currentFolder: string,
  extraFolders: string[] = [],
): {
  subfolders: FolderItem[];
  files: Arquivo[];
} {
  const normalizedCurrent = normalizeFolder(currentFolder);
  const prefix = normalizedCurrent ? `${normalizedCurrent}/` : '';

  const folderCounts = new Map<string, number>();
  const files: Arquivo[] = [];

  for (const arquivo of arquivos) {
    const parent = getParentFolder(arquivo.caminho);

    if (parent === normalizedCurrent) {
      files.push(arquivo);
      continue;
    }

    if (prefix === '' ? parent !== '' : parent.startsWith(prefix)) {
      const remainder = prefix ? parent.slice(prefix.length) : parent;
      const nextSegment = remainder.split('/')[0];
      if (nextSegment) {
        const childFullPath = normalizedCurrent ? `${normalizedCurrent}/${nextSegment}` : nextSegment;
        folderCounts.set(childFullPath, (folderCounts.get(childFullPath) ?? 0) + 1);
      }
    }
  }

  for (const folder of extraFolders) {
    const normalizedExtra = normalizeFolder(folder);
    if (!normalizedExtra) continue;
    if (prefix === '' || normalizedExtra.startsWith(prefix)) {
      const remainder = prefix ? normalizedExtra.slice(prefix.length) : normalizedExtra;
      const nextSegment = remainder.split('/')[0];
      if (nextSegment) {
        const childFullPath = normalizedCurrent ? `${normalizedCurrent}/${nextSegment}` : nextSegment;
        if (!folderCounts.has(childFullPath)) {
          folderCounts.set(childFullPath, 0);
        }
      }
    }
  }

  const subfolders = Array.from(folderCounts.entries())
    .map(([fullPath, fileCount]) => ({
      name: fullPath.split('/').pop() ?? fullPath,
      fullPath,
      fileCount,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  return { subfolders, files };
}

/**
 * Builds a hierarchical folder tree from all stored files and optional virtual folders.
 */
export function buildFolderTree(
  arquivos: Arquivo[],
  extraFolders: string[] = [],
): FolderTreeNode[] {
  const counts = new Map<string, number>();

  const ensureAncestors = (folderPath: string, incrementLeaf: boolean) => {
    const normalized = normalizeFolder(folderPath);
    if (!normalized) return;
    const parts = normalized.split('/');
    for (let i = 0; i < parts.length; i++) {
      const current = parts.slice(0, i + 1).join('/');
      if (!counts.has(current)) {
        counts.set(current, 0);
      }
      if (incrementLeaf) {
        counts.set(current, (counts.get(current) ?? 0) + 1);
      }
    }
  };

  for (const arquivo of arquivos) {
    ensureAncestors(getParentFolder(arquivo.caminho), true);
  }
  for (const extra of extraFolders) {
    ensureAncestors(extra, false);
  }

  const nodeMap = new Map<string, FolderTreeNode>();
  const roots: FolderTreeNode[] = [];

  const sortedPaths = Array.from(counts.keys()).sort((a, b) => {
    const depthDiff = a.split('/').length - b.split('/').length;
    return depthDiff !== 0 ? depthDiff : a.localeCompare(b, 'pt-BR');
  });

  for (const fullPath of sortedPaths) {
    const name = fullPath.split('/').pop() ?? fullPath;
    const node: FolderTreeNode = {
      name,
      fullPath,
      fileCount: counts.get(fullPath) ?? 0,
      children: [],
    };
    nodeMap.set(fullPath, node);

    const parentPath = getParentFolder(fullPath);
    if (parentPath && nodeMap.has(parentPath)) {
      nodeMap.get(parentPath)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortRecursive = (nodes: FolderTreeNode[]) => {
    nodes.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    for (const node of nodes) {
      sortRecursive(node.children);
    }
  };
  sortRecursive(roots);

  return roots;
}

/**
 * Builds breadcrumb segments for a folder path (e.g. "a/b" -> [{ label: "a", path: "a" }, { label: "b", path: "a/b" }]).
 */
export function buildBreadcrumbs(folderPath: string): { label: string; path: string }[] {
  const normalized = folderPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!normalized) return [];
  const parts = normalized.split('/');
  return parts.map((part, index) => ({
    label: part,
    path: parts.slice(0, index + 1).join('/'),
  }));
}
