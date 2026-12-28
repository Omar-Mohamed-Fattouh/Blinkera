/**
 * Attachment object-store port.
 * Local FS is for non-production/dev. Production requires an explicit root or remains metadata-only.
 */

export type AttachmentStoreMode = 'local_fs' | 'metadata_only';

export type StoredAttachmentObject = {
  storageKey: string;
  bytes: Uint8Array;
  mimeType: string;
  fileName: string;
};

export type AttachmentStoragePort = {
  mode: AttachmentStoreMode;
  put(input: {
    storageKey: string;
    bytes: Uint8Array;
    mimeType: string;
    fileName: string;
  }): Promise<{ status: 'ok' } | { status: 'invalid'; reason: string }>;
  get(storageKey: string): Promise<
    | { status: 'ok'; object: StoredAttachmentObject }
    | { status: 'missing' }
    | { status: 'unavailable'; reason: string }
  >;
  delete?(storageKey: string): Promise<void>;
};

const SAFE_KEY = /^[a-zA-Z0-9._\/-]{8,480}$/;

export function isSafeAttachmentStorageKey(storageKey: string): boolean {
  if (!SAFE_KEY.test(storageKey)) {
    return false;
  }
  if (storageKey.includes('..') || storageKey.startsWith('/') || storageKey.includes('\\')) {
    return false;
  }
  return true;
}

export function buildLocalAttachmentStorageKey(input: {
  userId: string;
  fileName: string;
  nowMs?: number;
}): string {
  const safeName = input.fileName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'file';
  const stamp = input.nowMs ?? Date.now();
  return `local/${input.userId.slice(0, 64)}/${stamp}-${globalThis.crypto.randomUUID()}-${safeName}`;
}

export const messageAttachmentMimeTypes = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'text/plain',
  'text/csv',
  'audio/webm',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp4',
  'audio/wav',
  'audio/x-m4a',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
] as const;

const allowedMessageMimes = new Set<string>(messageAttachmentMimeTypes);
const imageMimes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

export function normalizeAttachmentMime(raw: string): string {
  return raw.split(';')[0]?.trim().toLowerCase() ?? '';
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  let result = '';
  for (let i = start; i < Math.min(bytes.length, start + length); i += 1) {
    result += String.fromCharCode(bytes[i]!);
  }
  return result;
}

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  return bytes.length >= signature.length && signature.every((value, index) => bytes[index] === value);
}

export function detectRasterImageMime(bytes: Uint8Array): string | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return 'image/webp';
  if (ascii(bytes, 0, 6) === 'GIF87a' || ascii(bytes, 0, 6) === 'GIF89a') return 'image/gif';
  return null;
}

function includesAscii(bytes: Uint8Array, needle: string): boolean {
  const first = needle.charCodeAt(0);
  outer: for (let i = 0; i <= bytes.length - needle.length; i += 1) {
    if (bytes[i] !== first) continue;
    for (let j = 1; j < needle.length; j += 1) {
      if (bytes[i + j] !== needle.charCodeAt(j)) continue outer;
    }
    return true;
  }
  return false;
}

function isSafeText(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return false;
  let text: string;
  try {
    if (startsWith(bytes, [0xff, 0xfe])) {
      text = new TextDecoder('utf-16le').decode(bytes);
    } else if (startsWith(bytes, [0xfe, 0xff])) {
      text = new TextDecoder('utf-16be').decode(bytes);
    } else {
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch {
        // Preserve legacy encodings commonly used by spreadsheet CSV exports.
        text = new TextDecoder('windows-1252').decode(bytes);
      }
    }
  } catch {
    return false;
  }
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 32 && code !== 9 && code !== 10 && code !== 12 && code !== 13) {
      return false;
    }
  }
  return !/<\s*(?:!doctype\s+html|html|head|body|script|svg|iframe|object|embed)(?:\s|\/?>)/i.test(text);
}

export function attachmentContentMatches(bytes: Uint8Array, declaredMime: string): boolean {
  const mime = normalizeAttachmentMime(declaredMime);
  if (bytes.length === 0) return false;
  if (imageMimes.has(mime)) return detectRasterImageMime(bytes) === mime;
  switch (mime) {
    case 'application/pdf':
      return ascii(bytes, 0, 5) === '%PDF-';
    case 'text/plain':
    case 'text/csv':
    case 'text/markdown':
    case 'application/json':
    case 'application/xml':
    case 'text/xml':
      return isSafeText(bytes);
    case 'audio/webm':
      return startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3]);
    case 'audio/ogg':
      return ascii(bytes, 0, 4) === 'OggS';
    case 'audio/mpeg':
      return ascii(bytes, 0, 3) === 'ID3'
        || (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0);
    case 'audio/mp4':
    case 'audio/x-m4a':
      return ascii(bytes, 4, 4) === 'ftyp';
    case 'audio/wav':
      return ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WAVE';
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      return startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])
        && includesAscii(bytes, '[Content_Types].xml')
        && includesAscii(bytes, 'word/');
    case 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
      return startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])
        && includesAscii(bytes, '[Content_Types].xml')
        && includesAscii(bytes, 'xl/');
    case 'application/msword':
    case 'application/vnd.ms-excel':
      return startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    default:
      return false;
  }
}

export function verifyMessageAttachment(
  bytes: Uint8Array,
  declaredMime: string
): { ok: true; mimeType: string } | { ok: false } {
  const mime = normalizeAttachmentMime(declaredMime);
  if (!allowedMessageMimes.has(mime) || bytes.length <= 0 || bytes.length > 10_485_760) {
    return { ok: false };
  }
  if (attachmentContentMatches(bytes, mime)) {
    return { ok: true, mimeType: mime };
  }
  // Normalize a raster image whose declared extension/type differs from its actual format.
  if (imageMimes.has(mime)) {
    const detected = detectRasterImageMime(bytes);
    if (detected) return { ok: true, mimeType: detected };
  }
  return { ok: false };
}

const discoveryTypes: Record<string, string> = {
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  xml: 'application/xml',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp'
};

const discoveryMimes = new Set([
  ...Object.values(discoveryTypes),
  'text/xml',
  'text/x-markdown',
  'image/jpg'
]);

export function resolveDiscoveryUploadMime(fileName: string, declaredMime: string): string | null {
  let mime = normalizeAttachmentMime(declaredMime);
  if (mime === 'text/x-markdown') mime = 'text/markdown';
  if (mime === 'image/jpg') mime = 'image/jpeg';
  const extension = fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : '';
  const fromExtension = Object.prototype.hasOwnProperty.call(discoveryTypes, extension)
    ? discoveryTypes[extension]!
    : null;

  if (!mime || mime === 'application/octet-stream') {
    return fromExtension;
  }
  if (!discoveryMimes.has(mime)) return null;
  // Some operating systems report CSV and Markdown files using another allowed type.
  if (
    fromExtension
    && (fromExtension === 'text/csv' || fromExtension === 'text/markdown' || fromExtension === 'text/plain')
    && (mime === 'text/plain' || mime === 'application/vnd.ms-excel' || mime === 'text/csv')
  ) {
    return fromExtension;
  }
  return mime;
}

export function attachmentContentDisposition(disposition: 'inline' | 'attachment', fileName: string): string {
  const cleaned = Array.from(fileName)
    .map((char) => {
      const code = char.charCodeAt(0);
      const loneSurrogate = char.length === 1 && code >= 0xd800 && code <= 0xdfff;
      return code < 32 || code === 127 || loneSurrogate || char === '"' || char === '\\' || char === '/' ? '_' : char;
    })
    .slice(0, 200)
    .join('') || 'attachment';
  const fallback = cleaned.replace(/[^\x20-\x7e]/g, '_');
  const encoded = encodeURIComponent(cleaned)
    .replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${disposition}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}
