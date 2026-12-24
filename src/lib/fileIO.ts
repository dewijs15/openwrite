/**
 * File I/O adapter. Uses native Tauri dialogs and filesystem commands on
 * Windows/Android, the File System Access API where available, and regular
 * downloads + file inputs in browsers. Every function degrades gracefully.
 */

export interface OpenedFile {
  name: string;
  path?: string;
  bytes: Uint8Array;
  mime: string;
}

export interface SavedFileResult {
  name: string;
  path?: string;
  method: 'tauri' | 'filesystem' | 'download';
  cancelled?: boolean;
}

export function isTauri(): boolean {
  return typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI__' in window);
}

export function isAndroid(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent);
}

export function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
}

export function mimeForName(name: string): string {
  const ext = name.toLowerCase().split('.').pop() || '';
  switch (ext) {
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case 'pdf':
      return 'application/pdf';
    case 'rtf':
      return 'application/rtf';
    case 'txt':
      return 'text/plain;charset=utf-8';
    case 'wrdpro':
      return 'application/json';
    case 'zip':
      return 'application/zip';
    case 'csv':
      return 'text/csv;charset=utf-8';
    case 'xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case 'png':
      return 'image/png';
    default:
      return 'application/octet-stream';
  }
}

export function bytesToBlob(bytes: Uint8Array, mime = 'application/octet-stream'): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: mime });
}

export function downloadBlob(blob: Blob, filename: string): void {
  if (typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function downloadBytes(bytes: Uint8Array, filename: string, mime = mimeForName(filename)): SavedFileResult {
  downloadBlob(bytesToBlob(bytes, mime), filename);
  return { name: filename, method: 'download' };
}

const FILE_FILTERS: Record<string, { name: string; extensions: string[] }[]> = {
  document: [
    { name: 'OpenWrite-document', extensions: ['wrdpro'] },
    { name: 'Word-document', extensions: ['docx'] },
    { name: 'RTF-document', extensions: ['rtf'] },
    { name: 'Tekstdocument', extensions: ['txt'] },
  ],
  docx: [{ name: 'Word-document', extensions: ['docx'] }],
  wrdpro: [{ name: 'OpenWrite-document', extensions: ['wrdpro'] }],
  rtf: [{ name: 'RTF-document', extensions: ['rtf'] }],
  data: [
    { name: 'Gegevensbestanden', extensions: ['csv', 'xlsx', 'xls'] },
    { name: 'Alle bestanden', extensions: ['*'] },
  ],
  any: [{ name: 'Alle bestanden', extensions: ['*'] }],
};

/** Opens a browser file picker (hidden input). */
export function pickFileBrowser(accept = '', multiple = false): Promise<File[]> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') return resolve([]);
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.style.display = 'none';
    let resolved = false;
    const finish = (files: File[]) => {
      if (resolved) return;
      resolved = true;
      input.remove();
      resolve(files);
    };
    input.addEventListener('change', () => finish(Array.from(input.files || [])));
    input.addEventListener('cancel', () => finish([]));
    document.body.appendChild(input);
    input.click();
  });
}

export async function readFileBytes(file: File): Promise<Uint8Array> {
  const buf = await file.arrayBuffer();
  return new Uint8Array(buf);
}

export async function openFileNative(filter: keyof typeof FILE_FILTERS = 'document'): Promise<OpenedFile | null> {
  if (isTauri()) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const { invoke } = await import('@tauri-apps/api/core');
    const selected = await open({ multiple: false, directory: false, filters: FILE_FILTERS[filter] ?? FILE_FILTERS.any });
    if (!selected || Array.isArray(selected)) return null;
    const path = String(selected);
    const raw = await invoke<number[] | Uint8Array>('read_binary_file', { path });
    const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
    const name = path.split(/[\\/]/).pop() || 'document';
    return { name, path, bytes, mime: mimeForName(name) };
  }
  const accept =
    filter === 'docx'
      ? '.docx'
      : filter === 'data'
        ? '.csv,.xlsx,.xls,text/csv'
        : filter === 'any'
          ? '*/*'
          : '.wrdpro,.docx,.rtf,.txt,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const [file] = await pickFileBrowser(accept, false);
  if (!file) return null;
  return { name: file.name, bytes: await readFileBytes(file), mime: file.type || mimeForName(file.name) };
}

export async function saveFileNative(opts: {
  suggestedName: string;
  bytes: Uint8Array;
  mime?: string;
  filter?: keyof typeof FILE_FILTERS;
  description?: string;
}): Promise<SavedFileResult> {
  const { suggestedName, bytes } = opts;
  const mime = opts.mime || mimeForName(suggestedName);
  if (isTauri()) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const { invoke } = await import('@tauri-apps/api/core');
    const path = await save({ defaultPath: suggestedName, filters: FILE_FILTERS[opts.filter || 'document'] ?? FILE_FILTERS.any });
    if (!path) return { name: suggestedName, method: 'tauri', cancelled: true };
    await invoke('save_binary_file', { path, data: Array.from(bytes) });
    return { name: path.split(/[\\/]/).pop() || suggestedName, path: String(path), method: 'tauri' };
  }
  const picker = (window as any).showSaveFilePicker as undefined | ((options: any) => Promise<any>);
  if (picker && typeof window !== 'undefined' && !isAndroid()) {
    try {
      const handle = await picker({
        suggestedName,
        types: [{ description: opts.description || 'Document', accept: { [mime]: [`.${suggestedName.split('.').pop() || 'bin'}`] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(bytes);
      await writable.close();
      return { name: handle.name || suggestedName, method: 'filesystem' };
    } catch (err: any) {
      if (err?.name === 'AbortError') return { name: suggestedName, method: 'filesystem', cancelled: true };
      // Fall back to a normal download when the picker is blocked.
    }
  }
  return downloadBytes(bytes, suggestedName, mime);
}

export async function shareBytesOrText(opts: { title: string; text?: string; fileName?: string; bytes?: Uint8Array; mime?: string }): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const nav = navigator as any;
  try {
    if (nav.share && opts.bytes && opts.fileName && nav.canShare) {
      const file = new File([bytesToBlob(opts.bytes, opts.mime)], opts.fileName, { type: opts.mime });
      if (nav.canShare({ files: [file] })) {
        await nav.share({ title: opts.title, text: opts.text, files: [file] });
        return 'shared';
      }
    }
    if (nav.share) {
      await nav.share({ title: opts.title, text: opts.text });
      return 'shared';
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') return 'cancelled';
  }
  if (opts.bytes && opts.fileName) {
    downloadBytes(opts.bytes, opts.fileName, opts.mime);
    return 'downloaded';
  }
  return 'cancelled';
}

export function openExternalUrl(url: string): void {
  const safe = /^(https?:|mailto:|tel:)/i.test(url) ? url : '';
  if (!safe) return;
  window.open(safe, '_blank', 'noopener,noreferrer');
}

export function isMediaFile(file: File): boolean {
  return /^image\/(png|jpeg|jpg|gif|webp|bmp|svg\+xml)$/i.test(file.type) || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(file.name);
}
