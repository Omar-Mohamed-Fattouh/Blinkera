import { readProviderFile } from '@blinkera/database/provider-ecosystem';
import { ecoActor, ecoDb, ecoError } from '@/lib/server/provider-eco-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ fileId: string }> }) {
  try {
    const { fileId } = await context.params;
    const actor = await ecoActor(null, true);
    const file = await readProviderFile(ecoDb(), actor, fileId);
    const download = new URL(request.url).searchParams.get('download') === '1';
    const inline = !download && (file.mimeType.startsWith('image/') || file.mimeType.startsWith('video/'));
    const ascii = file.fileName.replace(/[^\x20-\x7e]|["\\]/g, '_');
    return new Response(new Uint8Array(file.bytes), {
      headers: {
        'Content-Type': file.mimeType,
        'Content-Length': String(file.bytes.byteLength),
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cross-Origin-Resource-Policy': 'same-origin'
      }
    });
  } catch (error) {
    return ecoError(error);
  }
}
