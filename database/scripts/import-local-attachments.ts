import { readdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { parseDatabaseEnvironment } from '@blinkera/config/env';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../frontend/.local-attachments'
);

async function walk(dir: string, base = ''): Promise<Array<{ rel: string; full: string }>> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out: Array<{ rel: string; full: string }> = [];
  for (const entry of entries) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await walk(full, rel)));
      continue;
    }
    if (!entry.isFile()) continue;
    if (entry.name.endsWith('.meta.json') || entry.name.endsWith('.json')) continue;
    out.push({ rel: rel.replaceAll('\\', '/'), full });
  }
  return out;
}

function guessMime(rel: string, current: string): string {
  if (current !== 'application/octet-stream') return current;
  if (/\.jpe?g$/i.test(rel)) return 'image/jpeg';
  if (/\.png$/i.test(rel)) return 'image/png';
  if (/\.webp$/i.test(rel)) return 'image/webp';
  if (/\.gif$/i.test(rel)) return 'image/gif';
  if (/\.pdf$/i.test(rel)) return 'application/pdf';
  return current;
}

async function main() {
  const { DATABASE_URL } = parseDatabaseEnvironment(process.env);
  const sql = postgres(DATABASE_URL, { max: 1 });
  const files = await walk(root);
  let imported = 0;

  for (const file of files) {
    const bytes = await readFile(file.full);
    if (bytes.length <= 0 || bytes.length > 10_485_760) continue;

    let mimeType = 'application/octet-stream';
    let fileName = path.basename(file.rel);
    for (const metaPath of [`${file.full}.meta.json`, `${file.full.replace(/\.[^.]+$/, '')}.json`]) {
      try {
        const meta = JSON.parse(await readFile(metaPath, 'utf8')) as {
          mimeType?: string;
          fileName?: string;
        };
        if (meta.mimeType) mimeType = meta.mimeType;
        if (meta.fileName) fileName = meta.fileName;
        break;
      } catch {
        // optional sidecar
      }
    }
    mimeType = guessMime(file.rel, mimeType);

    await sql`
      INSERT INTO stored_attachments (storage_key, mime_type, file_name, size_bytes, content)
      VALUES (${file.rel}, ${mimeType}, ${fileName}, ${bytes.length}, ${bytes})
      ON CONFLICT (storage_key) DO UPDATE SET
        mime_type = EXCLUDED.mime_type,
        file_name = EXCLUDED.file_name,
        size_bytes = EXCLUDED.size_bytes,
        content = EXCLUDED.content,
        updated_at = now()
    `;
    imported += 1;
    console.log(JSON.stringify({ event: 'attachment.imported', storageKey: file.rel, bytes: bytes.length }));
  }

  await sql.end({ timeout: 5 });

  if (files.length > 0 || imported >= 0) {
    await rm(root, { recursive: true, force: true });
    console.log(JSON.stringify({ event: 'attachment.local_root_removed', root, imported }));
  }
}

main().catch((error) => {
  console.error(JSON.stringify({
    event: 'attachment.import_failed',
    message: error instanceof Error ? error.message : String(error)
  }));
  process.exit(1);
});
