import type { StorageInfo } from '@/types/api';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exponent);
  return `${value.toFixed(exponent === 0 ? 0 : value >= 100 ? 0 : 1)} ${units[exponent]}`;
}

export function formatDateTime(isoDate: string): string {
  if (!isoDate) return '—';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

export function getFileExtension(filename: string): string {
  const parts = filename.split('.');
  if (parts.length < 2) return '';
  return parts[parts.length - 1].toLowerCase();
}

const FILE_TYPE_LABELS: Record<string, string> = {
  pdf: 'Documento PDF',
  txt: 'Documento de Texto',
  md: 'Arquivo Markdown',
  doc: 'Documento Word',
  docx: 'Documento Word',
  csv: 'Planilha CSV',
  xls: 'Planilha Excel',
  xlsx: 'Planilha Excel',
  png: 'Imagem PNG',
  jpg: 'Imagem JPEG',
  jpeg: 'Imagem JPEG',
  gif: 'Imagem GIF',
  webp: 'Imagem WebP',
  svg: 'Imagem SVG',
  zip: 'Arquivo Compactado ZIP',
  rar: 'Arquivo Compactado RAR',
  gz: 'Arquivo Compactado GZ',
  tar: 'Arquivo TAR',
  mp4: 'Vídeo MP4',
  mp3: 'Áudio MP3',
  json: 'Arquivo JSON',
  go: 'Código Go',
  ts: 'Código TypeScript',
  tsx: 'Código React TSX',
  js: 'Código JavaScript',
  html: 'Página HTML',
  css: 'Folha de Estilo CSS',
};

export function getFileTypeLabel(filename: string): string {
  const ext = getFileExtension(filename);
  if (!ext) return 'Arquivo';
  return FILE_TYPE_LABELS[ext] ?? `Arquivo ${ext.toUpperCase()}`;
}

export type PreviewKind = 'image' | 'pdf' | 'text' | 'unsupported';

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico']);
const TEXT_EXTENSIONS = new Set(['txt', 'md', 'json', 'csv', 'xml', 'log', 'go', 'ts', 'tsx', 'js', 'css', 'html', 'yml', 'yaml']);

export function getPreviewKind(filename: string): PreviewKind {
  const ext = getFileExtension(filename);
  if (IMAGE_EXTENSIONS.has(ext)) return 'image';
  if (ext === 'pdf') return 'pdf';
  if (TEXT_EXTENSIONS.has(ext)) return 'text';
  return 'unsupported';
}

export function isValidFilename(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || trimmed === '.' || trimmed === '..') return false;
  if (trimmed.includes('/') || trimmed.includes('\\')) return false;
  return true;
}

export function normalizeFolderPath(raw: string): string {
  return raw
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .replace(/\/{2,}/g, '/');
}

/**
 * Calcula o percentual de uso de disco do dispositivo servidor a partir de StorageInfo.
 */
export function getStorageUsedPercentage(storageInfo: StorageInfo | null | undefined): number | null {
  const total = storageInfo?.total_bytes;
  const available = storageInfo?.disponivel_bytes;
  if (!total || total <= 0 || available === undefined) {
    return null;
  }
  const usedOnDevice = storageInfo?.utilizado_bytes ?? Math.max(0, total - available);
  return Math.min(100, Math.max(0, Math.round((usedOnDevice / total) * 100)));
}
