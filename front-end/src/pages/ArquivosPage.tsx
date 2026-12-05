import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  ArrowUp,
  CaretRight,
  Database,
  Desktop,
  DownloadSimple,
  Eye,
  FolderPlus,
  FolderSimple,
  ListBullets,
  MagnifyingGlass,
  PencilSimple,
  SidebarSimple,
  SortAscending,
  SortDescending,
  SquaresFour,
  Trash,
  UploadSimple,
  X,
} from '@phosphor-icons/react';
import { toast } from 'sonner';
import type { Arquivo } from '@/types/api';
import { arquivosApi } from '@/api/arquivos.api';
import { getApiErrorMessage } from '@/api/client';
import {
  ARQUIVOS_QUERY_KEY,
  useArquivos,
  useDeleteArquivo,
  useStorageInfo,
} from '@/hooks/useArquivos';
import { useCategorias } from '@/hooks/useCategorias';
import {
  formatBytes,
  formatDateTime,
  getFileTypeLabel,
  getStorageUsedPercentage,
  normalizeFolderPath,
} from '@/utils/format';
import {
  buildBreadcrumbs,
  buildFolderTree,
  getFolderContents,
  getParentFolder,
  type FolderItem,
} from '@/utils/folders';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ConfirmDialog, EmptyState } from '@/components/ui/EmptyState';
import { UploadFileModal } from '@/components/arquivos/UploadFileModal';
import { EditFileModal } from '@/components/arquivos/EditFileModal';
import { FilePreviewModal } from '@/components/arquivos/FilePreviewModal';
import { ExplorerFolderTree } from '@/components/arquivos/ExplorerFolderTree';
import { ExplorerDetailsPane } from '@/components/arquivos/ExplorerDetailsPane';
import { renderFileIcon } from '@/components/arquivos/fileIcon';

type SortKey = 'name' | 'date' | 'type' | 'size';
type SortDir = 'asc' | 'desc';

type SelectedItem =
  | { kind: 'file'; id: number }
  | { kind: 'folder'; fullPath: string }
  | null;

interface ContextMenuState {
  x: number;
  y: number;
  target: { kind: 'file'; file: Arquivo } | { kind: 'folder'; folder: FolderItem };
}

export function ArquivosPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: arquivos = [], isLoading, isFetching } = useArquivos();
  const { data: storageInfo, isLoading: loadingStorage } = useStorageInfo();
  const { data: categorias = [] } = useCategorias();
  const deleteMutation = useDeleteArquivo();

  const [history, setHistory] = useState<string[]>(['']);
  const [historyIndex, setHistoryIndex] = useState(0);
  const currentFolder = history[historyIndex] ?? '';

  const [virtualFolders, setVirtualFolders] = useState<string[]>([]);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [showDetailsPane, setShowDetailsPane] = useState(true);

  const [selectedItem, setSelectedItem] = useState<SelectedItem>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewing, setPreviewing] = useState<Arquivo | null>(null);
  const [editing, setEditing] = useState<Arquivo | null>(null);
  const [deleting, setDeleting] = useState<Arquivo | null>(null);

  useEffect(() => {
    if (searchParams.get('upload') === '1') {
      setUploadOpen(true);
      searchParams.delete('upload');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [contextMenu]);

  const isFiltering = Boolean(search.trim() || selectedCategory !== 'all');

  const navigateToFolder = (nextFolder: string) => {
    const normalized = normalizeFolderPath(nextFolder);
    setSelectedItem(null);
    setContextMenu(null);
    if (normalized === currentFolder && !isFiltering) return;
    setSearch('');
    setSelectedCategory('all');
    const nextHistory = history.slice(0, historyIndex + 1);
    if (nextHistory[nextHistory.length - 1] !== normalized) {
      nextHistory.push(normalized);
      setHistory(nextHistory);
      setHistoryIndex(nextHistory.length - 1);
    }
  };

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;
  const canGoUp = !isFiltering && currentFolder !== '';

  const goBack = () => {
    if (!canGoBack) return;
    setSelectedItem(null);
    setHistoryIndex((i) => i - 1);
  };

  const goForward = () => {
    if (!canGoForward) return;
    setSelectedItem(null);
    setHistoryIndex((i) => i + 1);
  };

  const goUp = () => {
    if (!canGoUp) return;
    navigateToFolder(getParentFolder(currentFolder));
  };

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ARQUIVOS_QUERY_KEY });
  };

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeFolderPath(newFolderName).replace(/\//g, '');
    if (!cleaned || cleaned === '.' || cleaned === '..') {
      toast.error('Informe um nome de pasta válido.');
      return;
    }
    const fullPath = currentFolder ? `${currentFolder}/${cleaned}` : cleaned;
    if (!virtualFolders.includes(fullPath)) {
      setVirtualFolders((prev) => [...prev, fullPath]);
    }
    setNewFolderName('');
    setCreatingFolder(false);
    setSelectedItem({ kind: 'folder', fullPath });
    toast.success(`Pasta "${cleaned}" criada. Envie um arquivo para salvá-la no servidor.`);
  };

  const totalUsedBytes = useMemo(
    () => arquivos.reduce((acc, item) => acc + (item.tamanho || 0), 0),
    [arquivos],
  );
  const availableBytes = storageInfo?.disponivel_bytes;
  const totalDeviceBytes = storageInfo?.total_bytes;
  const deviceUsedPercentage = useMemo(
    () => getStorageUsedPercentage(storageInfo),
    [storageInfo],
  );

  const categoryMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const cat of categorias) {
      map.set(cat.id, cat.nome);
    }
    return map;
  }, [categorias]);

  const folderTree = useMemo(
    () => buildFolderTree(arquivos, virtualFolders),
    [arquivos, virtualFolders],
  );

  const { subfolders, visibleFiles } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filteredAll = arquivos.filter((file) => {
      if (selectedCategory !== 'all' && String(file.categoria_id) !== selectedCategory) {
        return false;
      }
      if (q) {
        return (
          file.nome.toLowerCase().includes(q) ||
          file.descricao.toLowerCase().includes(q) ||
          file.caminho.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const raw = isFiltering
      ? { subfolders: [] as FolderItem[], files: filteredAll }
      : getFolderContents(filteredAll, currentFolder, virtualFolders);

    const dirMultiplier = sortDir === 'asc' ? 1 : -1;

    const sortedFolders = [...raw.subfolders].sort((a, b) => {
      if (sortKey === 'name') {
        return a.name.localeCompare(b.name, 'pt-BR') * dirMultiplier;
      }
      if (sortKey === 'size') {
        return (a.fileCount - b.fileCount) * dirMultiplier;
      }
      return a.name.localeCompare(b.name, 'pt-BR');
    });

    const sortedFiles = [...raw.files].sort((a, b) => {
      if (sortKey === 'name') {
        return a.nome.localeCompare(b.nome, 'pt-BR') * dirMultiplier;
      }
      if (sortKey === 'date') {
        return (
          (new Date(a.data_alteracao).getTime() - new Date(b.data_alteracao).getTime()) *
          dirMultiplier
        );
      }
      if (sortKey === 'type') {
        return (
          getFileTypeLabel(a.nome).localeCompare(getFileTypeLabel(b.nome), 'pt-BR') *
          dirMultiplier
        );
      }
      return (a.tamanho - b.tamanho) * dirMultiplier;
    });

    return { subfolders: sortedFolders, visibleFiles: sortedFiles };
  }, [
    arquivos,
    currentFolder,
    virtualFolders,
    search,
    selectedCategory,
    isFiltering,
    sortKey,
    sortDir,
  ]);

  const breadcrumbs = useMemo(() => buildBreadcrumbs(currentFolder), [currentFolder]);

  const selectedFile = useMemo(() => {
    if (selectedItem?.kind !== 'file') return null;
    return visibleFiles.find((f) => f.id_arquivo === selectedItem.id) ?? null;
  }, [selectedItem, visibleFiles]);

  const selectedFolder = useMemo(() => {
    if (selectedItem?.kind !== 'folder') return null;
    return subfolders.find((f) => f.fullPath === selectedItem.fullPath) ?? null;
  }, [selectedItem, subfolders]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return null;
    return sortDir === 'asc' ? (
      <SortAscending size={13} className="inline ml-1" aria-hidden="true" />
    ) : (
      <SortDescending size={13} className="inline ml-1" aria-hidden="true" />
    );
  };

  const handleDownload = async (arquivo: Arquivo) => {
    try {
      const blob = await arquivosApi.fetchBlob(arquivo.id_arquivo, false);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = arquivo.nome;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(`Download iniciado: ${arquivo.nome}`);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Erro ao baixar arquivo.'));
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deleteMutation.mutateAsync(deleting.id_arquivo);
      toast.success(`Arquivo "${deleting.nome}" excluído.`);
      if (selectedItem?.kind === 'file' && selectedItem.id === deleting.id_arquivo) {
        setSelectedItem(null);
      }
      setDeleting(null);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Erro ao excluir arquivo.'));
    }
  };

  const openFileContextMenu = (e: MouseEvent, file: Arquivo) => {
    e.preventDefault();
    setSelectedItem({ kind: 'file', id: file.id_arquivo });
    setContextMenu({
      x: Math.min(e.clientX, window.innerWidth - 200),
      y: Math.min(e.clientY, window.innerHeight - 200),
      target: { kind: 'file', file },
    });
  };

  const openFolderContextMenu = (e: MouseEvent, folder: FolderItem) => {
    e.preventDefault();
    setSelectedItem({ kind: 'folder', fullPath: folder.fullPath });
    setContextMenu({
      x: Math.min(e.clientX, window.innerWidth - 200),
      y: Math.min(e.clientY, window.innerHeight - 120),
      target: { kind: 'folder', folder },
    });
  };

  const totalItemsCount = subfolders.length + visibleFiles.length;

  return (
    <div className="space-y-4">
      {/* Header + Server Storage Indicator */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Explorador de Arquivos</h1>
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Gerencie suas pastas e arquivos no MPS como no Explorador do Windows.
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 sm:min-w-[320px]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary)]/12 text-[var(--color-primary)]">
              <Database size={16} weight="duotone" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
                <span>
                  <span className="text-[var(--color-muted-foreground)]">Usado: </span>
                  <strong className="font-semibold text-[var(--color-foreground)]">
                    {isLoading ? '—' : formatBytes(totalUsedBytes)}
                  </strong>
                </span>
                <span>
                  <span className="text-[var(--color-muted-foreground)]">Disponível: </span>
                  <strong className="font-semibold text-[var(--color-foreground)]">
                    {loadingStorage
                      ? '—'
                      : availableBytes !== undefined
                        ? formatBytes(availableBytes)
                        : 'Indisponível'}
                  </strong>
                </span>
              </div>
              {totalDeviceBytes !== undefined && totalDeviceBytes > 0 && deviceUsedPercentage !== null && (
                <div className="mt-1.5 flex items-center gap-2">
                  <div
                    className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--color-surface-subtle)]"
                    role="progressbar"
                    aria-valuenow={deviceUsedPercentage}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Uso de disco do servidor"
                  >
                    <div
                      className="h-full rounded-full bg-[var(--color-primary)] transition-all"
                      style={{ width: `${deviceUsedPercentage}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-mono text-[var(--color-muted-foreground)]">
                    {formatBytes(totalDeviceBytes)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Windows Explorer Window Shell */}
      <div className="jjk-seal-top flex flex-col overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-sm">
        {/* 1. Command Toolbar (Ribbon) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)]/60 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" onClick={() => setUploadOpen(true)}>
              <UploadSimple size={15} weight="bold" aria-hidden="true" />
              Enviar Arquivo
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setCreatingFolder((v) => !v);
                setNewFolderName('');
              }}
            >
              <FolderPlus size={15} aria-hidden="true" />
              Nova Pasta
            </Button>

            {selectedFile && (
              <>
                <span className="mx-1 h-5 w-px bg-[var(--color-border)]" aria-hidden="true" />
                <Button size="sm" variant="ghost" onClick={() => setPreviewing(selectedFile)}>
                  <Eye size={15} aria-hidden="true" />
                  <span className="hidden sm:inline">Abrir</span>
                </Button>
                <Button size="sm" variant="ghost" onClick={() => handleDownload(selectedFile)}>
                  <DownloadSimple size={15} aria-hidden="true" />
                  <span className="hidden sm:inline">Baixar</span>
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(selectedFile)}>
                  <PencilSimple size={15} aria-hidden="true" />
                  <span className="hidden sm:inline">Editar</span>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-[var(--color-destructive)] hover:bg-[var(--color-destructive)]/10"
                  onClick={() => setDeleting(selectedFile)}
                >
                  <Trash size={15} aria-hidden="true" />
                  <span className="hidden sm:inline">Excluir</span>
                </Button>
              </>
            )}

            {selectedFolder && !selectedFile && (
              <>
                <span className="mx-1 h-5 w-px bg-[var(--color-border)]" aria-hidden="true" />
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => navigateToFolder(selectedFolder.fullPath)}
                >
                  <FolderSimple size={15} aria-hidden="true" />
                  Abrir pasta
                </Button>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <div className="inline-flex rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Modo detalhes"
                aria-pressed={viewMode === 'table'}
                className={`rounded-md px-2 py-1 text-xs font-medium inline-flex items-center gap-1 transition-colors ${
                  viewMode === 'table'
                    ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)]'
                    : 'text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
                }`}
              >
                <ListBullets size={14} aria-hidden="true" />
                <span className="hidden sm:inline">Detalhes</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Modo ícones"
                aria-pressed={viewMode === 'grid'}
                className={`rounded-md px-2 py-1 text-xs font-medium inline-flex items-center gap-1 transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)]'
                    : 'text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
                }`}
              >
                <SquaresFour size={14} aria-hidden="true" />
                <span className="hidden sm:inline">Ícones</span>
              </button>
            </div>

            <Button
              size="icon"
              variant={showDetailsPane ? 'secondary' : 'ghost'}
              className="hidden xl:inline-flex h-8 w-8"
              onClick={() => setShowDetailsPane((v) => !v)}
              aria-label="Alternar painel de detalhes"
              title="Painel de detalhes"
            >
              <SidebarSimple size={16} aria-hidden="true" />
            </Button>
          </div>
        </div>

        {/* Inline New Folder Bar */}
        {creatingFolder && (
          <form
            onSubmit={handleCreateFolder}
            className="flex flex-wrap items-center gap-2 border-b border-[var(--color-border)] bg-[var(--color-primary)]/5 px-3 py-2"
          >
            <FolderPlus size={16} className="text-[var(--color-primary)]" aria-hidden="true" />
            <input
              type="text"
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder={`Nova pasta em ${currentFolder ? `/${currentFolder}` : 'Raiz'}...`}
              aria-label="Nome da nova pasta"
              className="h-8 flex-1 min-w-[180px] rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-xs text-[var(--color-foreground)] focus:border-[var(--color-primary)] focus:outline-none"
            />
            <Button type="submit" size="sm">
              Criar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setCreatingFolder(false)}
              aria-label="Cancelar nova pasta"
            >
              <X size={14} aria-hidden="true" />
            </Button>
          </form>
        )}

        {/* 2. Navigation + Address Bar + Search */}
        <div className="flex flex-col gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 lg:flex-row lg:items-center">
          <div className="flex flex-1 items-center gap-1.5 min-w-0">
            <div className="flex items-center gap-0.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                disabled={!canGoBack}
                onClick={goBack}
                aria-label="Voltar"
                title="Voltar"
              >
                <ArrowLeft size={15} aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                disabled={!canGoForward}
                onClick={goForward}
                aria-label="Avançar"
                title="Avançar"
              >
                <ArrowRight size={15} aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                disabled={!canGoUp}
                onClick={goUp}
                aria-label="Pasta acima"
                title="Pasta acima"
              >
                <ArrowUp size={15} aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={handleRefresh}
                aria-label="Atualizar"
                title="Atualizar"
              >
                <ArrowsClockwise
                  size={15}
                  className={isFetching ? 'animate-spin' : ''}
                  aria-hidden="true"
                />
              </Button>
            </div>

            {/* Address Breadcrumb Bar */}
            <nav
              aria-label="Barra de endereço"
              className="flex flex-1 min-w-0 items-center gap-1 overflow-x-auto rounded-md border border-[var(--color-border)] bg-[var(--color-surface-subtle)]/40 px-2.5 py-1 text-xs"
            >
              <button
                type="button"
                onClick={() => navigateToFolder('')}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded px-1.5 py-0.5 font-medium transition-colors ${
                  !isFiltering && currentFolder === ''
                    ? 'text-[var(--color-primary)]'
                    : 'text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface)] hover:text-[var(--color-foreground)]'
                }`}
              >
                <Desktop size={14} weight="duotone" aria-hidden="true" />
                <span>MPS</span>
              </button>

              {isFiltering ? (
                <div className="flex items-center gap-1 text-[var(--color-muted-foreground)]">
                  <CaretRight size={12} aria-hidden="true" />
                  <span className="truncate font-medium text-[var(--color-foreground)]">
                    Resultados da pesquisa
                  </span>
                </div>
              ) : (
                breadcrumbs.map((crumb) => (
                  <div key={crumb.path} className="flex shrink-0 items-center gap-1">
                    <CaretRight
                      size={12}
                      className="text-[var(--color-muted-foreground)]"
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      onClick={() => navigateToFolder(crumb.path)}
                      className={`rounded px-1.5 py-0.5 font-medium transition-colors ${
                        crumb.path === currentFolder
                          ? 'text-[var(--color-primary)]'
                          : 'text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface)] hover:text-[var(--color-foreground)]'
                      }`}
                    >
                      {crumb.label}
                    </button>
                  </div>
                ))
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Filtrar por categoria"
              className="h-8 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-xs text-[var(--color-foreground)] focus:border-[var(--color-primary)] focus:outline-none"
            >
              <option value="all">Todas categorias</option>
              {categorias.map((cat) => (
                <option key={cat.id} value={String(cat.id)}>
                  {cat.nome}
                </option>
              ))}
            </select>

            <div className="relative flex-1 sm:w-56">
              <MagnifyingGlass
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--color-muted-foreground)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Pesquisar em ${currentFolder || 'MPS'}...`}
                aria-label="Pesquisar arquivos"
                className="h-8 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] pl-8 pr-2.5 text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)]/70 focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* 3. Main Explorer Split View (Tree + Content + Details Pane) */}
        <div className="flex min-h-[460px]">
          <ExplorerFolderTree
            tree={folderTree}
            currentFolder={currentFolder}
            isFiltering={isFiltering}
            onSelectFolder={navigateToFolder}
          />

          <div
            className="flex-1 min-w-0 overflow-auto p-3"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedItem(null);
            }}
          >
            {isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-10 animate-pulse rounded-md bg-[var(--color-surface-subtle)]"
                  />
                ))}
              </div>
            ) : totalItemsCount === 0 ? (
              <div className="py-10">
                <EmptyState
                  icon={<FolderSimple size={24} weight="duotone" />}
                  title={isFiltering ? 'Nenhum item encontrado' : 'Esta pasta está vazia'}
                  description={
                    isFiltering
                      ? 'Nenhum arquivo corresponde aos filtros atuais.'
                      : 'Arraste ou envie arquivos para esta pasta para começar.'
                  }
                  action={
                    !isFiltering ? (
                      <Button size="sm" onClick={() => setUploadOpen(true)}>
                        <UploadSimple size={15} aria-hidden="true" />
                        Enviar arquivo
                      </Button>
                    ) : undefined
                  }
                />
              </div>
            ) : viewMode === 'table' ? (
              <div className="overflow-x-auto">
                <table className="w-full select-none text-left text-xs sm:text-sm">
                  <thead className="border-b border-[var(--color-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                    <tr>
                      <th className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => toggleSort('name')}
                          className="hover:text-[var(--color-foreground)]"
                        >
                          Nome{renderSortIcon('name')}
                        </button>
                      </th>
                      <th className="px-3 py-2 hidden lg:table-cell">
                        <button
                          type="button"
                          onClick={() => toggleSort('date')}
                          className="hover:text-[var(--color-foreground)]"
                        >
                          Data de modificação{renderSortIcon('date')}
                        </button>
                      </th>
                      <th className="px-3 py-2 hidden md:table-cell">
                        <button
                          type="button"
                          onClick={() => toggleSort('type')}
                          className="hover:text-[var(--color-foreground)]"
                        >
                          Tipo{renderSortIcon('type')}
                        </button>
                      </th>
                      <th className="px-3 py-2 hidden sm:table-cell text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('size')}
                          className="hover:text-[var(--color-foreground)]"
                        >
                          Tamanho{renderSortIcon('size')}
                        </button>
                      </th>
                      <th className="px-3 py-2 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]/60">
                    {subfolders.map((folder) => {
                      const isSelected =
                        selectedItem?.kind === 'folder' &&
                        selectedItem.fullPath === folder.fullPath;
                      return (
                        <tr
                          key={`folder:${folder.fullPath}`}
                          onClick={() =>
                            setSelectedItem({ kind: 'folder', fullPath: folder.fullPath })
                          }
                          onDoubleClick={() => navigateToFolder(folder.fullPath)}
                          onContextMenu={(e) => openFolderContextMenu(e, folder)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[var(--color-primary)]/12'
                              : 'hover:bg-[var(--color-surface-subtle)]/70'
                          }`}
                        >
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FolderSimple
                                size={20}
                                weight="fill"
                                className="shrink-0 text-amber-500"
                                aria-hidden="true"
                              />
                              <span className="truncate font-medium text-[var(--color-foreground)]">
                                {folder.name}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-2 hidden lg:table-cell text-xs text-[var(--color-muted-foreground)]">
                            —
                          </td>
                          <td className="px-3 py-2 hidden md:table-cell text-xs text-[var(--color-muted-foreground)]">
                            Pasta de arquivos
                          </td>
                          <td className="px-3 py-2 hidden sm:table-cell text-right text-xs text-[var(--color-muted-foreground)]">
                            {folder.fileCount} {folder.fileCount === 1 ? 'item' : 'itens'}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigateToFolder(folder.fullPath);
                              }}
                            >
                              Abrir
                            </Button>
                          </td>
                        </tr>
                      );
                    })}

                    {visibleFiles.map((file) => {
                      const isSelected =
                        selectedItem?.kind === 'file' && selectedItem.id === file.id_arquivo;
                      const catName =
                        categoryMap.get(file.categoria_id) ?? `#${file.categoria_id}`;
                      return (
                        <tr
                          key={`file:${file.id_arquivo}`}
                          onClick={() =>
                            setSelectedItem({ kind: 'file', id: file.id_arquivo })
                          }
                          onDoubleClick={() => setPreviewing(file)}
                          onContextMenu={(e) => openFileContextMenu(e, file)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[var(--color-primary)]/12'
                              : 'hover:bg-[var(--color-surface-subtle)]/70'
                          }`}
                        >
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="shrink-0">{renderFileIcon(file.nome, 19)}</span>
                              <div className="min-w-0">
                                <p className="max-w-[200px] sm:max-w-[300px] truncate font-medium text-[var(--color-foreground)]">
                                  {file.nome}
                                </p>
                                {isFiltering && (
                                  <p className="truncate font-mono text-[10px] text-[var(--color-muted-foreground)]">
                                    /{file.caminho}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2 hidden lg:table-cell text-xs text-[var(--color-muted-foreground)] whitespace-nowrap">
                            {formatDateTime(file.data_alteracao)}
                          </td>
                          <td className="px-3 py-2 hidden md:table-cell text-xs text-[var(--color-muted-foreground)] whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span>{getFileTypeLabel(file.nome)}</span>
                              <Badge variant="primary">{catName}</Badge>
                            </div>
                          </td>
                          <td className="px-3 py-2 hidden sm:table-cell text-right font-mono text-xs text-[var(--color-muted-foreground)] whitespace-nowrap">
                            {formatBytes(file.tamanho)}
                          </td>
                          <td
                            className="px-3 py-2"
                            onClick={(e) => e.stopPropagation()}
                            onDoubleClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center justify-end gap-0.5">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                aria-label={`Visualizar ${file.nome}`}
                                title="Visualizar"
                                onClick={() => setPreviewing(file)}
                              >
                                <Eye size={15} aria-hidden="true" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                aria-label={`Baixar ${file.nome}`}
                                title="Baixar"
                                onClick={() => handleDownload(file)}
                              >
                                <DownloadSimple size={15} aria-hidden="true" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                aria-label={`Editar ${file.nome}`}
                                title="Editar"
                                onClick={() => setEditing(file)}
                              >
                                <PencilSimple size={15} aria-hidden="true" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-[var(--color-destructive)] hover:bg-[var(--color-destructive)]/10 hover:text-[var(--color-destructive)]"
                                aria-label={`Excluir ${file.nome}`}
                                title="Excluir"
                                onClick={() => setDeleting(file)}
                              >
                                <Trash size={15} aria-hidden="true" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              /* Grid / Large Icons View */
              <div className="grid select-none gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {subfolders.map((folder) => {
                  const isSelected =
                    selectedItem?.kind === 'folder' &&
                    selectedItem.fullPath === folder.fullPath;
                  return (
                    <div
                      key={`grid-folder:${folder.fullPath}`}
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        setSelectedItem({ kind: 'folder', fullPath: folder.fullPath })
                      }
                      onDoubleClick={() => navigateToFolder(folder.fullPath)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') navigateToFolder(folder.fullPath);
                      }}
                      onContextMenu={(e) => openFolderContextMenu(e, folder)}
                      className={`group flex cursor-pointer flex-col items-center rounded-lg border p-3 text-center transition-colors ${
                        isSelected
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                          : 'border-transparent hover:border-[var(--color-border)] hover:bg-[var(--color-surface-subtle)]/70'
                      }`}
                    >
                      <FolderSimple
                        size={44}
                        weight="fill"
                        className="text-amber-500"
                        aria-hidden="true"
                      />
                      <p className="mt-2 w-full truncate text-xs font-medium text-[var(--color-foreground)]">
                        {folder.name}
                      </p>
                      <p className="text-[11px] text-[var(--color-muted-foreground)]">
                        {folder.fileCount} {folder.fileCount === 1 ? 'item' : 'itens'}
                      </p>
                    </div>
                  );
                })}

                {visibleFiles.map((file) => {
                  const isSelected =
                    selectedItem?.kind === 'file' && selectedItem.id === file.id_arquivo;
                  return (
                    <div
                      key={`grid-file:${file.id_arquivo}`}
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        setSelectedItem({ kind: 'file', id: file.id_arquivo })
                      }
                      onDoubleClick={() => setPreviewing(file)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setPreviewing(file);
                      }}
                      onContextMenu={(e) => openFileContextMenu(e, file)}
                      className={`group flex cursor-pointer flex-col items-center rounded-lg border p-3 text-center transition-colors ${
                        isSelected
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                          : 'border-transparent hover:border-[var(--color-border)] hover:bg-[var(--color-surface-subtle)]/70'
                      }`}
                    >
                      <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[var(--color-surface-subtle)]">
                        {renderFileIcon(file.nome, 30)}
                      </div>
                      <p className="mt-2 w-full truncate text-xs font-medium text-[var(--color-foreground)]">
                        {file.nome}
                      </p>
                      <p className="font-mono text-[10px] text-[var(--color-muted-foreground)]">
                        {formatBytes(file.tamanho)}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {showDetailsPane && (
            <ExplorerDetailsPane
              selectedFile={selectedFile}
              selectedFolder={selectedFolder}
              categoryName={selectedFile ? categoryMap.get(selectedFile.categoria_id) : undefined}
              onPreview={setPreviewing}
              onDownload={handleDownload}
              onEdit={setEditing}
              onDelete={setDeleting}
              onOpenFolder={navigateToFolder}
            />
          )}
        </div>

        {/* 4. Status Bar */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] bg-[var(--color-surface-subtle)]/60 px-3 py-1.5 text-[11px] text-[var(--color-muted-foreground)]">
          <div className="flex items-center gap-2">
            <span>
              {totalItemsCount} {totalItemsCount === 1 ? 'item' : 'itens'} ({subfolders.length}{' '}
              {subfolders.length === 1 ? 'pasta' : 'pastas'}, {visibleFiles.length}{' '}
              {visibleFiles.length === 1 ? 'arquivo' : 'arquivos'})
            </span>
            {selectedFile && (
              <>
                <span aria-hidden="true">|</span>
                <span className="font-medium text-[var(--color-foreground)]">
                  1 selecionado ({formatBytes(selectedFile.tamanho)})
                </span>
              </>
            )}
            {selectedFolder && !selectedFile && (
              <>
                <span aria-hidden="true">|</span>
                <span className="font-medium text-[var(--color-foreground)]">
                  Pasta "{selectedFolder.name}" selecionada
                </span>
              </>
            )}
          </div>
          <span className="font-mono hidden sm:inline">
            {isFiltering ? 'Filtro ativo' : `MPS:/${currentFolder}`}
          </span>
        </footer>
      </div>

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          role="menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-50 w-48 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-1 shadow-lg text-xs"
        >
          {contextMenu.target.kind === 'folder' ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                if (contextMenu.target.kind === 'folder') {
                  navigateToFolder(contextMenu.target.folder.fullPath);
                }
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--color-surface-subtle)]"
            >
              <FolderSimple size={14} className="text-amber-500" />
              Abrir pasta
            </button>
          ) : (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  if (contextMenu.target.kind === 'file') {
                    setPreviewing(contextMenu.target.file);
                  }
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--color-surface-subtle)]"
              >
                <Eye size={14} />
                Visualizar
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  if (contextMenu.target.kind === 'file') {
                    handleDownload(contextMenu.target.file);
                  }
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--color-surface-subtle)]"
              >
                <DownloadSimple size={14} />
                Baixar
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  if (contextMenu.target.kind === 'file') {
                    setEditing(contextMenu.target.file);
                  }
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--color-surface-subtle)]"
              >
                <PencilSimple size={14} />
                Editar detalhes
              </button>
              <div className="my-1 border-t border-[var(--color-border)]" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  if (contextMenu.target.kind === 'file') {
                    setDeleting(contextMenu.target.file);
                  }
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[var(--color-destructive)] hover:bg-[var(--color-destructive)]/10"
              >
                <Trash size={14} />
                Excluir
              </button>
            </>
          )}
        </div>
      )}

      <UploadFileModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        defaultFolder={currentFolder}
      />

      <EditFileModal arquivo={editing} onClose={() => setEditing(null)} />

      <FilePreviewModal
        arquivo={previewing}
        categoryName={previewing ? categoryMap.get(previewing.categoria_id) : undefined}
        onClose={() => setPreviewing(null)}
        onDownload={handleDownload}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        title="Excluir arquivo"
        description={`Tem certeza que deseja excluir permanentemente "${deleting?.nome}"? O arquivo será removido do disco e do banco de dados.`}
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
