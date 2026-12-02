import { z } from 'zod';
import { promptVersionLabel } from './prompt-registry';

const extractionSchema = z.object({
  extractedText: z.string().max(50_000),
  reviewStatus: z.enum(['pending_review', 'text_ready', 'unsupported']),
  adapter: z.literal('deterministic_dev'),
  promptVersion: z.string(),
  honesty: z.string().min(8).max(500),
  warnings: z.array(z.string().max(300)).max(8)
});

export type DocumentExtractionResult = z.infer<typeof extractionSchema>;

/**
 * Text/markdown/JSON extraction only in this slice.
 * Binary PDFs/images are stored as pending_review without invented OCR content.
 */
export function extractDocumentText(input: {
  fileName: string;
  mimeType: string;
  content: string | Uint8Array;
}): DocumentExtractionResult {
  const mime = input.mimeType.toLowerCase();
  const name = input.fileName.toLowerCase();
  const asString = typeof input.content === 'string'
    ? input.content
    : Buffer.from(input.content).toString('utf8');

  const isTextual = mime.startsWith('text/')
    || mime === 'application/json'
    || mime === 'application/xml'
    || /\.(txt|md|csv|json|xml)$/.test(name);

  if (!isTextual) {
    return extractionSchema.parse({
      extractedText: '',
      reviewStatus: 'unsupported',
      adapter: 'deterministic_dev',
      promptVersion: promptVersionLabel('multimodal.extract.v1'),
      honesty:
        'Binary or non-text uploads are stored for human review. No OCR/PDF text was invented.',
      warnings: [`Unsupported automatic extraction for mime type ${input.mimeType || 'unknown'}.`]
    });
  }

  const trimmed = asString.replace(/\u0000/g, '').slice(0, 50_000).trim();
  return extractionSchema.parse({
    extractedText: trimmed,
    reviewStatus: trimmed.length > 0 ? 'text_ready' : 'pending_review',
    adapter: 'deterministic_dev',
    promptVersion: promptVersionLabel('multimodal.extract.v1'),
    honesty:
      'Extracted text is raw file content for human review before it can update discovery answers.',
    warnings: trimmed.length === 0 ? ['File contained no extractable text.'] : []
  });
}
