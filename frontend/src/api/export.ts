import { apiGet } from './client';

export async function downloadBackupExport(fallbackDateStr: string): Promise<string> {
  const payload = await apiGet<Record<string, unknown>>('/api/export', {
    timeoutMs: 30_000,
    retryOnColdStart: true,
  });

  const exportedAt = typeof payload.exported_at === 'string' ? payload.exported_at : '';
  const datePart = /^\d{4}-\d{2}-\d{2}/.test(exportedAt) ? exportedAt.slice(0, 10) : fallbackDateStr;
  const filename = `sankalpa-export-${datePart}.json`;

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const objectUrl = URL.createObjectURL(blob);

  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 1_000);
  }

  return filename;
}
