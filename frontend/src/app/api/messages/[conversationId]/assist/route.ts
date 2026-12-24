import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getMessagingThread } from '@blinkera/database/conversations';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const assistSchema = z.object({
  mode: z.enum(['summarize', 'draft_reply']),
  locale: z.enum(['en', 'ar']).default('en')
});

async function callGeminiIfConfigured(prompt: string): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.35, maxOutputTokens: 450 }
        }),
        signal: AbortSignal.timeout(12_000)
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text || null;
  } catch {
    return null;
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ conversationId: string }> }
) {
  const { conversationId } = await context.params;
  if (!z.uuid().safeParse(conversationId).success) {
    return NextResponse.json({ error: 'Invalid conversation id.' }, { status: 400 });
  }

  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const active = await readActiveOrganization();
  const orgId = active.status === 'ready' ? active.organizationId : null;

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }
  const parsed = assistSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid assist request.' }, { status: 400 });
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const res = await getMessagingThread(db, {
    userId: access.userId,
    conversationId,
    organizationId: orgId
  });
  if (res.status !== 'ok') {
    return NextResponse.json({ error: 'Conversation unavailable.' }, { status: 403 });
  }

  const recent = res.thread.messages
    .filter((m) => !m.deletedAt && m.visibility === 'customer_visible')
    .slice(-16);

  const isAr = parsed.data.locale === 'ar';
  const transcript = recent
    .map((m) => `${m.authorName}: ${m.body}`)
    .join('\n');

  const prompt =
    parsed.data.mode === 'summarize'
      ? `You are Blinkera's B2B marketplace assistant. Summarize this conversation in ${isAr ? 'concise Arabic' : 'concise English'} using 3-4 short bullet points covering: current topic, open questions, and next action. Do not invent facts.\n\nSubject: ${res.thread.conversation.subject}\nTranscript:\n${transcript}`
      : `You are Blinkera's B2B marketplace assistant. Draft a single polite, concise, professional reply in ${isAr ? 'Arabic' : 'English'} that the current user can review and edit before sending. Return ONLY the draft reply text.\n\nSubject: ${res.thread.conversation.subject}\nTranscript:\n${transcript}`;

  const aiOutput = await callGeminiIfConfigured(prompt);
  if (aiOutput) {
    return NextResponse.json({
      source: 'ai',
      mode: parsed.data.mode,
      text: aiOutput
    });
  }

  // Honest structured fallback when no AI key is active (never claims to be AI)
  const lastExternal = [...recent].reverse().find((m) => m.authorUserId !== access.userId) ?? recent[recent.length - 1];
  if (parsed.data.mode === 'summarize') {
    const bulletCount = recent.length;
    const summaryText = isAr
      ? `• الموضوع: ${res.thread.conversation.subject}\n• عدد الرسائل الحديثة: ${bulletCount}\n• آخر رسالة (${lastExternal?.authorName ?? 'الطرف الآخر'}): "${(lastExternal?.body ?? '').slice(0, 140)}"`
      : `• Topic: ${res.thread.conversation.subject}\n• Recent messages: ${bulletCount}\n• Latest message (${lastExternal?.authorName ?? 'Participant'}): "${(lastExternal?.body ?? '').slice(0, 140)}"`;
    return NextResponse.json({
      source: 'structured_fallback',
      mode: 'summarize',
      text: summaryText
    });
  }

  const draft = isAr
    ? `شكراً لتواصلك بخصوص "${res.thread.conversation.subject}". تم استلام رسالتك وجاري المراجعة، وسنوافيك بالتفاصيل الكاملة قريباً.`
    : `Thanks for your update regarding "${res.thread.conversation.subject}". We have received your message and will follow up with the exact next steps shortly.`;

  return NextResponse.json({
    source: 'structured_fallback',
    mode: 'draft_reply',
    text: draft
  });
}
