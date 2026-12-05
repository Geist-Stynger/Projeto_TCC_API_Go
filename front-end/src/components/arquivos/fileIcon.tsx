import {
  File as FileIcon,
  FileCode,
  FileImage,
  FilePdf,
  FileText,
} from '@phosphor-icons/react';
import { getFileExtension } from '@/utils/format';

export function renderFileIcon(filename: string, size = 20) {
  const ext = getFileExtension(filename);
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) {
    return (
      <FileImage
        size={size}
        weight="duotone"
        className="text-emerald-600 dark:text-emerald-400"
        aria-hidden="true"
      />
    );
  }
  if (ext === 'pdf') {
    return (
      <FilePdf
        size={size}
        weight="duotone"
        className="text-red-600 dark:text-red-400"
        aria-hidden="true"
      />
    );
  }
  if (['go', 'ts', 'tsx', 'js', 'json', 'html', 'css', 'yml', 'yaml'].includes(ext)) {
    return (
      <FileCode
        size={size}
        weight="duotone"
        className="text-violet-600 dark:text-violet-400"
        aria-hidden="true"
      />
    );
  }
  if (['txt', 'md', 'csv', 'log', 'doc', 'docx'].includes(ext)) {
    return (
      <FileText
        size={size}
        weight="duotone"
        className="text-blue-600 dark:text-blue-400"
        aria-hidden="true"
      />
    );
  }
  return (
    <FileIcon
      size={size}
      weight="duotone"
      className="text-[var(--color-muted-foreground)]"
      aria-hidden="true"
    />
  );
}
