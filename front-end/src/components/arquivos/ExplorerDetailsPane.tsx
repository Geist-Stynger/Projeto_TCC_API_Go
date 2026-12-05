import {
  DownloadSimple,
  Eye,
  FolderSimple,
  Info,
  PencilSimple,
  Trash,
} from '@phosphor-icons/react';
import type { Arquivo } from '@/types/api';
import type { FolderItem } from '@/utils/folders';
import { formatBytes, formatDateTime, getFileTypeLabel } from '@/utils/format';
import { renderFileIcon } from '@/components/arquivos/fileIcon';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface ExplorerDetailsPaneProps {
  selectedFile: Arquivo | null;
  selectedFolder: FolderItem | null;
  categoryName?: string;
  onPreview: (arquivo: Arquivo) => void;
  onDownload: (arquivo: Arquivo) => void;
  onEdit: (arquivo: Arquivo) => void;
  onDelete: (arquivo: Arquivo) => void;
  onOpenFolder: (folderPath: string) => void;
}

export function ExplorerDetailsPane({
  selectedFile,
  selectedFolder,
  categoryName,
  onPreview,
  onDownload,
  onEdit,
  onDelete,
  onOpenFolder,
}: ExplorerDetailsPaneProps) {
  if (!selectedFile && !selectedFolder) {
    return (
      <aside
        aria-label="Painel de detalhes"
        className="hidden xl:flex xl:w-72 shrink-0 flex-col items-center justify-center border-l border-[var(--color-border)] bg-[var(--color-surface-subtle)]/25 p-5 text-center"
      >
        <Info size={28} weight="duotone" className="text-[var(--color-muted-foreground)]" />
        <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">
          Nenhum item selecionado
        </p>
        <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
          Clique em uma pasta ou arquivo para ver os detalhes aqui.
        </p>
      </aside>
    );
  }

  if (selectedFolder && !selectedFile) {
    return (
      <aside
        aria-label="Detalhes da pasta"
        className="hidden xl:flex xl:w-72 shrink-0 flex-col border-l border-[var(--color-border)] bg-[var(--color-surface-subtle)]/25 p-4 space-y-4 overflow-y-auto"
      >
        <div className="flex flex-col items-center text-center pt-2">
          <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500">
            <FolderSimple size={38} weight="fill" aria-hidden="true" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-[var(--color-foreground)] break-all">
            {selectedFolder.name}
          </h3>
          <p className="text-xs text-[var(--color-muted-foreground)]">Pasta de arquivos</p>
        </div>

        <dl className="space-y-2.5 border-t border-[var(--color-border)] pt-3 text-xs">
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--color-muted-foreground)]">Caminho</dt>
            <dd className="font-mono text-right text-[var(--color-foreground)] break-all">
              /{selectedFolder.fullPath}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--color-muted-foreground)]">Itens</dt>
            <dd className="font-medium text-[var(--color-foreground)]">
              {selectedFolder.fileCount} {selectedFolder.fileCount === 1 ? 'arquivo' : 'arquivos'}
            </dd>
          </div>
        </dl>

        <Button
          size="sm"
          className="w-full"
          onClick={() => onOpenFolder(selectedFolder.fullPath)}
        >
          Abrir pasta
        </Button>
      </aside>
    );
  }

  if (!selectedFile) return null;

  return (
    <aside
      aria-label="Detalhes do arquivo"
      className="hidden xl:flex xl:w-72 shrink-0 flex-col border-l border-[var(--color-border)] bg-[var(--color-surface-subtle)]/25 p-4 space-y-4 overflow-y-auto"
    >
      <div className="flex flex-col items-center text-center pt-2">
        <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)]">
          {renderFileIcon(selectedFile.nome, 36)}
        </div>
        <h3 className="mt-3 text-sm font-semibold text-[var(--color-foreground)] break-all">
          {selectedFile.nome}
        </h3>
        <p className="mt-0.5 text-xs text-[var(--color-muted-foreground)]">
          {getFileTypeLabel(selectedFile.nome)}
        </p>
        {categoryName && (
          <div className="mt-2">
            <Badge variant="primary">{categoryName}</Badge>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 border-t border-[var(--color-border)] pt-3">
        <Button size="sm" variant="outline" onClick={() => onPreview(selectedFile)}>
          <Eye size={14} aria-hidden="true" />
          Abrir
        </Button>
        <Button size="sm" variant="outline" onClick={() => onDownload(selectedFile)}>
          <DownloadSimple size={14} aria-hidden="true" />
          Baixar
        </Button>
        <Button size="sm" variant="outline" onClick={() => onEdit(selectedFile)}>
          <PencilSimple size={14} aria-hidden="true" />
          Editar
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="text-[var(--color-destructive)] hover:bg-[var(--color-destructive)]/10"
          onClick={() => onDelete(selectedFile)}
        >
          <Trash size={14} aria-hidden="true" />
          Excluir
        </Button>
      </div>

      <dl className="space-y-2.5 border-t border-[var(--color-border)] pt-3 text-xs">
        <div className="flex justify-between gap-2">
          <dt className="text-[var(--color-muted-foreground)]">Tamanho</dt>
          <dd className="font-mono text-[var(--color-foreground)]">
            {formatBytes(selectedFile.tamanho)}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-[var(--color-muted-foreground)]">Modificado em</dt>
          <dd className="text-right text-[var(--color-foreground)]">
            {formatDateTime(selectedFile.data_alteracao)}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-[var(--color-muted-foreground)]">Criado em</dt>
          <dd className="text-right text-[var(--color-foreground)]">
            {formatDateTime(selectedFile.data_criacao)}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--color-muted-foreground)]">Caminho</dt>
          <dd className="mt-0.5 font-mono text-[11px] text-[var(--color-foreground)] break-all">
            /{selectedFile.caminho}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--color-muted-foreground)]">Descrição</dt>
          <dd className="mt-0.5 text-[var(--color-foreground)] break-words">
            {selectedFile.descricao || '—'}
          </dd>
        </div>
      </dl>
    </aside>
  );
}
