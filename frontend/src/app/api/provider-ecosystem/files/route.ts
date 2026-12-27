import { uploadProviderFile } from '@blinkera/database/provider-ecosystem';
import {
  checkEcoOrigin, EcoHttpError, ecoActor, ecoDb, ecoError, ecoJson, readEcoBody
} from '@/lib/server/provider-eco-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    checkEcoOrigin(request);
    const contentType = request.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().startsWith('multipart/form-data')) {
      throw new EcoHttpError(415, 'Expected a file upload.');
    }
    await ecoActor();
    const body = await readEcoBody(request, 4 * 1024 * 1024 + 64 * 1024);
    let form: FormData;
    try {
      form = await new Response(body, { headers: { 'content-type': contentType } }).formData();
    } catch {
      throw new EcoHttpError(400, 'Invalid file upload.');
    }
    const organizationId = form.get('organizationId');
    const actor = await ecoActor(typeof organizationId === 'string' ? organizationId : null);
    if (!actor) throw new EcoHttpError(401, 'Sign in to continue.');
    const file = form.get('file');
    if (!(file instanceof File)) throw new EcoHttpError(400, 'Choose a file to upload.');
    let metadata: unknown;
    try {
      metadata = JSON.parse(String(form.get('metadata') ?? '{}'));
    } catch {
      throw new EcoHttpError(400, 'Invalid file details.');
    }
    const result = await uploadProviderFile(ecoDb(), actor, metadata, {
      name: file.name,
      bytes: new Uint8Array(await file.arrayBuffer()),
      type: file.type
    });
    return ecoJson({ data: result });
  } catch (error) {
    return ecoError(error);
  }
}
