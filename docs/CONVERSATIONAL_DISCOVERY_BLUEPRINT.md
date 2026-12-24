# Blinkera — Conversational Business Discovery & Live Business Brief Blueprint

**آخر تحديث:** 2026-12-23  
**النطاق:** تحويل رحلة Business Discovery إلى شات تفاعلي ذكي (Chat-First) بدون انتقال مفاجئ بين الشاشات + سجل محادثات جانبي قابل للطي + وثيقة مشروع حيّة (Live Structured Business Brief) مربوطة مباشرةً بمحرك المتطلبات، إنشاء المشروع، وبوابة رسوم الخدمة (Stripe Payment Element) قبل الإرسال للـ Ops.

---

## 1. النظرة العامة والمعمارية (End-to-End Architecture)

بدلاً من فورم أسئلة ثابتة ومملة، العميل بيدخل على `/discover` ويتكلم بشكل طبيعي بالعربي أو الإنجليزي (بأي طول وبدون حد للحروف، ومع إمكانية رفع ملفات حتى 10 MB). مع كل رسالة:
1. المحرك بيستخرج البيانات تلقائياً ويحدث **6 أقسام منظمة (26 حقل)** في الـ **Live Business Brief** لحظياً.
2. بيحسب مقياسين منفصلين بوضوح:
   - **Information Completeness (%)**: نسبة اكتمال المعلومات.
   - **Project Readiness**: جاهزية المشروع الفعلية (`not_ready` / `needs_confirmation` / `ready_for_review`) مع كشف أي حقول إلزامية ناقصة أو تناقضات (Contradictions).
3. العميل يقدر يعدّل أو يؤكد أي حقل **Inline** بضغطة زر.
4. لما يكون الـ Brief جاهز، يضغط **Confirm Brief & Create Project** → النظام ينشئ الشركة Inline لو مش موجودة → يولّد ويعتمد الـ Blueprint → ينشئ الـ Project والـ Requirements → يحوّله لصفحة المشروع ومنها لدفع رسوم الخدمة عبر **Stripe Payment Element** قبل الإرسال للـ Ops.

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         BUYER JOURNEY (/discover)                       │
└─────────────────────────────────────────────────────────────────────────┘
                                     │
         1. POST /api/discover/start (JSON — في نفس الشاشة بدون Redirect)
                                     ▼
                  createConversationalDiscoverySession()
                  ├─ runAiWorkflow('business_discovery_chat')
                  ├─ حفظ في ai_discovery_sessions + ai_discovery_messages
                  └─ تحديث الـ URL بصمت عبر window.history.replaceState
                                     │
                                     ▼
                 [/discover/[sessionId]] (Seamless Chat + Brief)
         ┌───────────────────────────┴───────────────────────────┐
         │                                                       │
         ▼                                                       ▼
  POST /api/discover/[id]/message                 PATCH /api/discover/[id]/brief
  ├─ JSON أو multipart/form-data                  ├─ تعديل Inline (حتى 20,000 حرف)
  ├─ نص مفتوح (حد أمان 100,000 حرف)              ├─ تأكيد حقل → customer_confirmed
  ├─ مرفقات حتى 10MB + استخراج نص                └─ إرجاع brief + metrics فوراً
  ├─ Live Gemini (مع Failover تلقائي + Cooldown)
  └─ حفظ في ai_discovery_messages + brief_json
                                     │
         3. Confirm Brief & Create Project
                                     ▼
             confirmBriefAndCreateProjectAction (Server Action)
             ├─ فحص readiness.readyToProceed + عدم وجود contradictions
             ├─ إنشاء الشركة Inline لو المستخدم بدون Organization
             ├─ liveBriefToBusinessBlueprint() + approveBusinessBlueprint()
             ├─ createProjectFromBlueprintSession() → Project + Requirements
             └─ linkDiscoverySessionToProject() → Redirect /projects/[id]
                                     │
                                     ▼
        [/projects/[id]] → [/projects/[id]/pay] (Stripe Payment Element)
                                     │
                     (Webhook Verified Paid Fee Gate)
                                     ▼
                          Submit to Ops (مفتوح)
```

---

## 2. خريطة الملفات (Files Created & Modified)

| الطبقة | الملف | الدور |
|---|---|---|
| **Domain** | `shared/domain/src/conversational-discovery.ts` | Schemas (Zod)، 6 أقسام / 26 حقل، محرك الاستخراج ثنائي اللغة EN/AR، حساب Completeness vs Readiness، كشف التناقضات، التحويل لـ Blueprint |
| **Domain** | `shared/domain/src/discovery-intelligence.ts` | محرك الـ Insights (`generateBusinessInsights`) وسياق الأسئلة (`buildQuestionContext`) |
| **Domain** | `shared/domain/package.json` | إضافة export: `"./conversational-discovery": "./src/conversational-discovery.ts"` |
| **Database** | `database/drizzle/0039_conversational_discovery.sql` | Migration: إضافة `brief_json` و `project_id` على `ai_discovery_sessions` + إنشاء جدول `ai_discovery_messages` |
| **Database** | `database/src/schema.ts` | تعريف Drizzle لجدول `aiDiscoveryMessages` والأعمدة الجديدة |
| **Database** | `database/src/ai-discovery.ts` | CRUD كامل للجلسات والرسائل وتعديل الحقول والحذف الآمن والربط بالمشروع مع عزل ملكية `userId` |
| **AI** | `ai/src/conversational-discovery.ts` | محرك `runConversationalDiscoveryTurn` + `buildWelcomeDiscoveryMessage` + Post-LLM Invariant + Guided Fallback |
| **AI** | `ai/src/providers/gemini.ts` | Automatic Model Failover + 3-minute Health Cooldown + احترام حد 10s الأدنى لـ Google GenAI |
| **AI** | `ai/src/config.ts` | إضافة `geminiFallbackModels` (`GEMINI_FALLBACK_MODELS`) |
| **AI** | `ai/src/pricing.ts` | إضافة تسعير تقديري لـ `gemini-3.1-flash-lite` و `gemini-flash-lite-latest` |
| **AI** | `ai/src/prompt-registry.ts` | تسجيل إصدارات الـ Prompt: `business-discovery.chat.v2` و **`business-discovery.chat.v3`** (تم التحقق منه على Gemini الحقيقي) |
| **AI** | `ai/src/orchestrator.ts` | ربط workflow `business_discovery_chat` في `runAiWorkflow` |
| **API** | `frontend/src/app/api/discover/start/route.ts` | بدء جلسة جديدة وإرجاع الرد JSON مباشرة للبقاء في نفس شاشة الشات |
| **API** | `frontend/src/app/api/discover/[sessionId]/message/route.ts` | استقبال الرسائل والمرفقات (JSON / multipart)، وتعديل آخر رسالة (PATCH)، وحفظ التحديث |
| **API** | `frontend/src/app/api/discover/[sessionId]/brief/route.ts` | تعديل أو تأكيد أي حقل Inline في الـ Live Brief |
| **Actions** | `frontend/src/lib/server/discovery-actions.ts` | `startDiscoveryAction`، `deleteDiscoverySessionAction`، `generateBlueprintAction`، `confirmBriefAndCreateProjectAction` |
| **UI** | `frontend/src/components/discovery/DiscoveryChatHome.tsx` | واجهة الشات الحديثة Full-Bleed + History Drawer القابل للطي + إكمال المحادثة في نفس الشاشة |
| **UI** | `frontend/src/components/discovery/DiscoverySessionList.tsx` | تعريف نوع `DiscoverySessionCardItem` ومكوّن بطاقات الجلسات والحذف الآمن |
| **UI** | `frontend/src/components/discovery/ConversationalDiscoveryWorkspace.tsx` | مساحة العمل الكاملة للجلسة (الشات + الجاهزية + الـ Live Brief + المرفقات + تعديل الرسائل) |
| **UI** | `frontend/src/app/[locale]/discover/page.tsx` | صفحة البداية `/discover` بـ `DashboardShell flush` + `DiscoveryChatHome` |
| **UI** | `frontend/src/app/[locale]/discover/[sessionId]/page.tsx` | تحميل الجلسة والرسائل والـ Brief وتمريرها للواجهة بوضع `flush` |
| **UI/Shell** | `frontend/src/components/DashboardShell.tsx` & `DashTopbarTools.tsx` | إضافة `flush?: boolean` وإزالة البحث الوهمي `⌘K` |
| **CSS** | `frontend/src/app/globals.css` | نظام تصميم `.dch-*` الحديث و`.dash-content-flush` وتوحيد `.cd-*` مع دعم كامل لـ RTL/LTR |
| **i18n** | `frontend/messages/en.json` & `frontend/messages/ar.json` | ترجمة كاملة للـ `ConversationalDiscovery` namespace |
| **Tests** | `tests/conversational-discovery.test.ts` & `tests/ai-gemini-config.test.ts` | اختبارات شاملة للـ Discovery + Ownership + PGlite + Service Fee Gate + Gemini Failover |

---

## 3. طبقة الـ Domain (`shared/domain/src/conversational-discovery.ts`)

### 3.1 هيكل الحقل (`BriefField`) والـ 6 أقسام (`LiveBusinessBrief`)

كل حقل داخل الـ Brief بيحمل قيمته، حالته، مصدره (Provenance)، وقيمته السابقة لو حصل تعديل:

```ts
export const briefFieldStatuses = [
  'confirmed',
  'suggested',
  'inferred',
  'missing',
  'needs_clarification',
  'optional'
] as const;

export const briefFieldProvenances = [
  'customer_confirmed',
  'ai_suggested',
  'inferred',
  'unknown',
  'requires_confirmation',
  'document_derived'
] as const;

export const briefFieldSchema = z.object({
  value: z.string().max(20_000).default(''),
  status: z.enum(briefFieldStatuses).default('missing'),
  provenance: z.enum(briefFieldProvenances).default('unknown'),
  confidence: z.number().int().min(0).max(100).nullable().default(null),
  sourceMessageId: z.string().max(80).nullable().default(null),
  sourceAttachmentId: z.string().max(80).nullable().default(null),
  updatedAt: z.string().max(64).default(() => new Date().toISOString()),
  previousValue: z.string().max(20_000).nullable().default(null)
});
```

**الأقسام الـ 6 (26 حقل):**
1. **`overview`**: `objective`, `businessType`, `industry`, `targetMarket`, `location`
2. **`productOrService`**: `description`, `categories`, `technicalSpecs`, `qualityExpectations`, `customization`
3. **`budgetAndResources`**: `estimatedBudget`, `availableResources`, `budgetAllocation`, `financialConstraints`
4. **`executionRequirements`**: `requiredServices`, `requiredSuppliers`, `productionRequirements`, `operationalRequirements`, `dependencies`
5. **`timeline`**: `expectedLaunchDate`, `deliveryDates`, `milestones`
6. **`additionalInfo`**: `preferences`, `constraints`, `risks`, `unresolvedDecisions`

### 3.2 الفرق بين Information Completeness و Project Readiness
- **Information Completeness (`0..100%`)**: بيقيس كمية البيانات المعبّأة عبر الأقسام الـ 6.
- **Project Readiness**: بيمنع إنشاء مشروع غير مكتمل أو فيه تناقض:
  - `not_ready`: فيه حقول إلزامية (`mandatoryMissing`) لسه فاضية.
  - `needs_confirmation`: البيانات الأساسية موجودة، لكن فيه حقول مقترحة من الـ AI (`needsConfirmation`) أو تناقضات (`unresolvedContradictions`) محتاجة تأكيد العميل.
  - `ready_for_review` (`readyToProceed: true`): كل الإلزامي موجود ومؤكد ومفيش تناقضات مفتوحة → زر إنشاء المشروع بيفتح.

### 3.3 حماية الحقائق المؤكدة وكشف التناقضات (`applyBriefPatches`)
- لو الحقل موجود بحالة `customer_confirmed` وجاله Patch من الـ AI بحالة `ai_suggested` أو `inferred` → **يتم رفضه تلقائياً** عشان الـ AI ما يمسحش كلام العميل.
- لو العميل نفسه كتب قيمة جديدة مختلفة عن القيمة المؤكدة السابقة (مثلاً غيّر الميزانية من `40,000 EGP` إلى `80,000 EGP`):
  - النظام يحتفظ بالقيمة القديمة في `previousValue`.
  - يضيف سجل في `brief.contradictions` ويحول حالة الحقل إلى `needs_clarification` لحد ما العميل يضغط **Confirm**.

---

## 4. طبقة قاعدة البيانات (`database/`)

### 4.1 الـ Migration (`database/drizzle/0039_conversational_discovery.sql`)

```sql
ALTER TABLE "ai_discovery_sessions"
  ADD COLUMN IF NOT EXISTS "brief_json" text,
  ADD COLUMN IF NOT EXISTS "project_id" uuid REFERENCES "projects"("id") ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS "ai_discovery_messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "ai_discovery_sessions"("id") ON DELETE CASCADE,
  "role" varchar(24) NOT NULL,
  "content" text NOT NULL,
  "metadata_json" text NOT NULL DEFAULT '{}',
  "attachment_id" uuid REFERENCES "ai_discovery_documents"("id") ON DELETE SET NULL,
  "adapter" varchar(32),
  "prompt_version" varchar(80),
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "ai_discovery_messages_role_check" CHECK ("role" IN ('user', 'assistant', 'system'))
);

CREATE INDEX IF NOT EXISTS "ai_discovery_messages_session_idx"
  ON "ai_discovery_messages" ("session_id", "created_at");
```

> **ملاحظة:** عمود `content` في `ai_discovery_messages` نوعه Postgres `text` — يعني مفتوح تماماً بدون أي حد لعدد الحروف.

### 4.2 الدوال الأساسية في `database/src/ai-discovery.ts`
- `createConversationalDiscoverySession`: تحفظ الجلسة + الرسائل الأولية + سجلات `ai_usage_records`.
- `getConversationalDiscoverySession`: تتحقق إن `session.userId === input.userId` (عزل تام بين المستخدمين)، وترجع الرسائل بترتيب `createdAt` + الـ `brief` والـ `metrics` + المستندات المرفوعة.
- `listDiscoverySessionsForUser`: تجلب آخر 20–50 جلسة للمستخدم شاملة `briefJson` و`projectId` لعرضها في الـ History Drawer.
- `deleteDiscoverySessionForUser`: تحذف الجلسة بعد التأكد من ملكية `userId`، وترفض الحذف (`linked_to_project`) لو الجلسة مربوطة بمشروع فعلي.
- `appendConversationalDiscoveryTurn`: تحفظ رسالة العميل + رد المستشار + تحديث `brief_json`, `stage`, `completeness_score`, `answers_json` + `ai_usage_records`.
- `replaceLatestDiscoveryTurn`: تستبدل آخر Turn عند تعديل العميل لآخر رسالة.
- `updateDiscoveryBriefField`: تعدل أو تؤكد حقل معين في `brief_json` وتعيد حساب الـ metrics.
- `linkDiscoverySessionToProject`: تسجل `project_id` على الجلسة بعد إنشاء المشروع.

---

## 5. طبقة الـ AI والـ Gemini Resilient Failover (`ai/`)

### 5.1 حماية تأكيد البيانات بعد الـ LLM (`ai/src/conversational-discovery.ts`)
حتى لو الموديل حاول يرجّع `status: "confirmed"` لحقل هو مقترحه، الكود بيفلتر الـ patches بعد رجوع الـ JSON:
- أي patch مصدره `ai_suggested` أو `inferred` أو `document_derived` **يُجبر** أن تكون حالته `suggested` أو `inferred` ولا يُسمح له أبداً بحالة `confirmed`.
- أي رسالة من العميل يمر أولاً بـ `extractStructuredPatchesFromMessage` (Deterministic Baseline) ثم يُدمج مع استخراج الـ LLM.

### 5.2 الـ Automatic Model Failover + 3-Minute Cooldown (`ai/src/providers/gemini.ts`)

لما Google رجّعت `503 High Demand` على `gemini-3.8-flash`، بنينا نظام Failover ذكي يعمل تلقائياً لكل workflows في Blinkera:

```ts
const DEFAULT_GEMINI_FALLBACK_MODELS = ['gemini-3.1-flash-lite', 'gemini-flash-lite-latest'] as const;
const MODEL_COOLDOWN_MS = 3 * 60 * 1000;
const modelCooldownUntil = new Map<string, number>();

function isRetryableGeminiError(message: string): boolean {
  return /429|500|502|503|504|RESOURCE_EXHAUSTED|UNAVAILABLE|DEADLINE_EXCEEDED|timeout|abort|ECONNRESET|ETIMEDOUT/i.test(message);
}

function isModelFailoverGeminiError(message: string): boolean {
  return /404|NOT_FOUND/i.test(message) || isRetryableGeminiError(message);
}
```

**كيف يشتغل:**
1. يحاول الموديل الأساسي (`GEMINI_MODEL`) بمهلة تفاعلية `12_000 ms` و `maxRetries: 0` (مع ضمان حد أدنى `10_000 ms` في `GoogleGenAI` لأن Google بترفض أقل من 10s بـ HTTP 400).
2. لو الموديل الأساسي رجّع `503`/`504`/`404`/Timeout:
   - يدخل الموديل في **Cooldown لمدة 3 دقائق**.
   - يتحول فوراً لـ `gemini-3.1-flash-lite` (اللي بيرد في **~1.1 ثانية**).
   - يسجّل **الموديل الفعلي اللي رد** في `ai_usage_records` عشان التكلفة والتقارير تفضل حقيقية 100%.
3. لو كل موديلات Gemini واقفة، ينزل لـ **Guided Deterministic Fallback** ثنائي اللغة (عربي/إنجليزي) ويظهر `fallbackReason` بصدق للمستخدم بدون أي تزييف.

---

## 6. طبقة الـ APIs و Server Actions (`frontend/src/`)

### 6.1 بدء المحادثة بدون Redirect (`POST /api/discover/start/route.ts`)
- يتحقق من `readVerifiedAccount()` و`checkDiscoveryRateLimit()` (15 طلب / دقيقة).
- يتحقق من `{ message, locale }` عبر Zod.
- يشغّل `runAiWorkflow('business_discovery_chat', ...)` ويحفظ الجلسة والرسائل في Postgres.
- يرجّع `{ ok, sessionId, title, adapter, reply, messages }` مباشرة عشان العميل يفضل في نفس شاشة الشات الحديثة.

### 6.2 إرسال رسالة + مرفق أو تعديل آخر رسالة (`POST` / `PATCH /api/discover/[sessionId]/message/route.ts`)
- يدعم `application/json` و `multipart/form-data`.
- بدون حد 4,000 حرف (حد الأمان للسيرفر `100_000` حرف).
- يدعم رفع ملفات حتى **10 MB** (PDF, DOCX, TXT, CSV, PNG, JPG, WEBP)، يخزنها عبر `createLocalAttachmentStore`، يستخرج نصها عبر `extractDocumentText`، ويربطها بجدول `ai_discovery_documents`.
- `PATCH` يسمح بتعديل آخر رسالة أرسلها المستخدم وإعادة توليد رد المستشار والـ Brief عبر `replaceLatestDiscoveryTurn`.

### 6.3 تعديل / تأكيد حقل Inline (`PATCH /api/discover/[sessionId]/brief/route.ts`)
- يستقبل `{ section, field, value?, confirm? }` (حتى `20_000` حرف لكل حقل).
- يحفظ التحديث عبر `updateDiscoveryBriefField` ويرجع `{ brief, metrics }` فوراً لتحديث الواجهة.

### 6.4 إنشاء المشروع وحذف المسودات (`frontend/src/lib/server/discovery-actions.ts`)
- `deleteDiscoverySessionAction`: يحذف مسودة غير مربوطة بمشروع ويعمل `revalidatePath` لـ `/en/discover` و`/ar/discover`.
- `confirmBriefAndCreateProjectAction`:
  1. يتحقق من `metrics.projectReadiness.readyToProceed`.
  2. لو المشتري بدون شركة (`no_organization`) ينشئها Inline عبر `createCustomerWorkspaceInline`.
  3. يولّد الـ Blueprint من `briefJson` ويعتمده ثم ينشئ المشروع عبر `createProjectFromBlueprintSession`.
  4. يربط `project_id` بالجلسة ويحوّل لـ `/projects/[projectId]` (حيث يدفع المشتري رسوم الخدمة عبر Stripe Payment Element ثم يرسل المشروع للـ Ops).

---

## 7. النواتج الفعلية المُختبرة (Verified Live Outputs)

### 7.1 نتيجة Live Gemini باللغة الإنجليزية (Failover تلقائي من `gemini-3.8-flash` إلى `gemini-3.1-flash-lite`)
```json
{
  "adapter": "gemini",
  "modelUsed": "gemini-3.1-flash-lite",
  "fallbackReason": null,
  "completeness": 56,
  "readiness": "not_ready",
  "changedFields": [
    "budgetAndResources.estimatedBudget",
    "overview.location",
    "overview.industry",
    "productOrService.categories",
    "overview.businessType",
    "productOrService.technicalSpecs",
    "overview.objective",
    "productOrService.description"
  ],
  "reply": "That is an exciting goal for a Cairo-based brand. With a budget of 40,000 EGP for 250 units, you are looking at an average production cost of 160 EGP per hoodie...",
  "followUpChips": [
    "I have a design sketch",
    "What is a tech pack?",
    "How to choose fabric?",
    "I need help with branding"
  ]
}
```

### 7.2 نتيجة Live Gemini باللغة العربية (جولتين متتاليتين مع اختبار سرعة الـ Cooldown)
- **Turn 1 (Failover من `gemini-3.8-flash` → `gemini-3.1-flash-lite`):**
  - الرد: *"بداية ممتازة! ميزانية 40 ألف جنيه لـ 250 قطعة هودي تعني أن تكلفة القطعة الواحدة (شاملة القماش، التصنيع، والطباعة) يجب أن تكون في حدود 160 جنيه..."*
- **Turn 2 (مباشرة عبر الـ 3-minute Cooldown):**
  - **الزمن:** **`1,169 ms` (1.17 ثانية فقط!)**
  - `completeness`: **`71%`**

---

## 8. مصفوفة الاختبارات وبوابات الجودة (Tests & Quality Gates)

| الفحص / الاختبار | الأمر | النتيجة |
|---|---|---|
| **Domain Typecheck** | `pnpm --filter @blinkera/domain typecheck` | ✅ 0 errors |
| **AI Typecheck** | `pnpm --filter @blinkera/ai typecheck` | ✅ 0 errors |
| **Web Typecheck** | `pnpm --filter @blinkera/web typecheck` | ✅ 0 errors |
| **Web Lint** | `pnpm --filter @blinkera/web lint` | ✅ 0 errors (3 pre-existing warnings) |
| **Gemini Config & Failover Tests** | `pnpm exec vitest run --isolate=false tests/ai-gemini-config.test.ts` | ✅ **5/5 passed** |
| **Conversational Discovery Suite** | `pnpm exec vitest run --isolate=false tests/conversational-discovery.test.ts` | ✅ **8/8 passed** |
| **Legacy Discovery & Fee Gate Suites** | `tests/business-discovery.test.ts`, `tests/blueprint-project.integration.test.ts`, `tests/buyer-service-fee-gate.test.ts` | ✅ **21/21 passed** |
| **Local Postgres Migration** | `pnpm db:migrate` (`0039_conversational_discovery.sql`) | ✅ مطبّقة على `127.0.0.1:5433/blinkera` |

---

## 9. السجل الكامل للتطور والمراجعات (Product & Engineering Chronicle — 2026-12-23)

القسم ده بيوثّق بصدق وبالتفصيل الكامل كل خطوة حصلت أثناء مراجعة وتطوير التجربة فعلياً على المتصفح، كل غلطة اتكشفت، إزاي اتصلحت، وليه غيّرنا اتجاه التصميم أكتر من مرة.

### 9.1 المرحلة الأولى: إصلاح مشاكل الـ Layout والـ UX في `/discover/[sessionId]`

1. **قصّ الـ Composer في أسفل الشات (Composer Clipping):**
   - **السبب الجذري:** الـ `.cd-chat-pane` ما كانش محكوم بارتفاع viewport، والـ `.cd-chat-feed` بدون `min-h-0 flex-1`، وكان فيه `scrollIntoView()` بيزق الصفحة كلها.
   - **الحل:** `flex flex-col` مع `min-h-0 flex-1` للـ feed و`shrink-0` للـ composer، واستبدال `scrollIntoView()` بـ `feedRef.current.scrollTo(...)`.
2. **إزالة شريط البحث الوهمي `⌘K` في الـ Topbar (`DashTopbarTools.tsx`):**
   - كان `readOnly` ولا يفعل شيئاً. أزلناه بالكامل ومعه `searchLabel`/`searchPlaceholder` من `DashboardShell.tsx`.
3. **خروج شارة `Ready for review` بره الكارت (Pill Overflow):**
   - حوّلنا شبكة الـ metrics لعمود واحد (`grid-cols-1`) وأضفنا `flex-wrap` على `.cd-metric-head`.
4. **خلط العربي والإنجليزي (RTL/LTR Mixing):**
   - أضفنا `dir="auto"` على كل الرسائل وعناوين الجلسات وحقول الإدخال و`rtl:rotate-180` على الأسهم.
5. **تكرار الهيدرز (Double Header):**
   - مرّرنا `hero={false}` و`pageHead={false}` ثم `flush` لـ `DashboardShell` وأخفينا الهيدر المكرر داخل الشات.
6. **تنظيف قائمة الجلسات السابقة (`DiscoverySessionList.tsx` + `discover/page.tsx`):**
   - إصلاح مفتاح الترجمة من `industries.*` إلى `industryLabels.*`.
   - إضافة `cleanFallbackTitle()` و`cleanSnippet()` لتنظيف نصوص القالب القديم (`Project title: ...`).
   - إصلاح مقارنة الـ `stage` لأن قاعدة البيانات تخزّنها `UPPERCASE`.
   - إضافة الحذف الآمن للمسودات مع تأكيد Inline ومنع حذف الجلسات المربوطة بمشروع.

### 9.2 المرحلة الثانية: تجربة الـ Discovery Studio (ولماذا فشل ورفضناه!)

حاولنا نبني "Discovery Studio" على `/discover` فيه مربع كتابة + لوحة جانبية بتحسب 6 أبعاد (`0/6`) + قالب جاهز:
- **مشكلة التقدم الوهمي (Fake Progress):** إدراج القالب الفاضي كان بيحسب الأسطر الفاضية كأنها متغطية، ولما العميل كتب كلمات مفرّقة زي `"egypt 2 week 950 egp 500 unit product material"` العداد وصل `6/6`! حتى بعد `meaningfulText()` و`substantiveText()` (اشتراط 4 كلمات في السطر + `\b`)، **الفكرة نفسها كانت غلط**: العميل مش المفروض يتقيّم بعداد كلمات مفتاحية.
- **مشكلة حصر المجالات:** العميل سأل *"هل دول بس اللي موجودين في الحياة؟"* — لازم يكتب أي مشروع في أي مجال بحرية تامة.
- **الزحمة البصرية:** كارت ضخم + لوحة `0/6` + قائمة `Continue` تحتهم خلّت الصفحة قديمة ومزدحمة.

**القرار الجذري:** إلغاء الـ Studio والـ `0/6` meter وقائمة الـ Continue اللي تحت الشات بالكامل، والتحول 100% لواجهة شات حديثة (Chat-First) مع History Drawer جانبي.

### 9.3 المرحلة الثالثة: توحيد `/discover` — الشات الحديث بدون Redirect (`DiscoveryChatHome.tsx`)

| # | الملاحظة / الخطأ | السبب الجذري | الإصلاح الفعلي |
|---|---|---|---|
| 1 | **Build Error في Tailwind v4:** `Cannot apply unknown utility class 'group'` | في Tailwind v4 لا يجوز استخدام `group` داخل `@apply` | استبدالها بـ `.dch-history-item:hover .dch-delete-btn { @apply opacity-100; }` |
| 2 | **فراغات رمادي حول الكارت (Boxed Canvas)** | `.dash-content` كان بيفرض padding و`max-width` | إضافة `flush?: boolean` في `DashboardShell.tsx` مع `.dash-content-flush { @apply m-0 max-w-none p-0; }` |
| 3 | **نقطة خضرا بدل لوجو Blinkera + كلمة `building`** | placeholder dot وعنوان ضيق لا يناسب التوريد والخدمات | استخدام `<BrandLogo label="Blinkera" size="lg" showWordmark={false} />` وعنوان `How can I help with your business today?` |
| 4 | **مربعين جوه بعض في الـ Composer + `Enter to send` + إطار حاد** | قواعد `textarea` العامة في `globals.css` | تصفير `border/outline/box-shadow/background` على `.dch-textarea` بـ `!important`، إزالة سطر `Enter to send`، وتنعيم `.dch-composer` بـ soft ambient shadow |
| 5 | **تغيّر تصميم الشات عند إرسال أول رسالة** | `startDiscoveryAction` كان بيعمل Redirect لصفحة تانية بتصميم مختلف | إنشاء `POST /api/discover/start` (JSON) وإكمال المحادثة **في نفس الشاشة** مع Optimistic UI وTyping Indicator وتحديث الـ URL بصمت عبر `window.history.replaceState` |

---

## 10. معمارية الشات الموحّد (Seamless Single-Canvas Chat Flow)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                 /discover  (DiscoveryChatHome.tsx — Full-Bleed)              │
├──────────────────────────────────────────────────────────────────────────────┤
│  [≡ History (N)]  (Slide-over Drawer: Search + New Chat + Sessions + Delete) │
│                                                                              │
│  ┌─ State 1: Empty / Welcome ──────────────────────────────────────────────┐ │
│  │                     [Blinkera Logo]                                     │ │
│  │          "How can I help with your business today?"                     │ │
│  │       ┌────────────────────────────────────────────────────┐            │ │
│  │       │ Describe your project idea, goal, or sourcing...   │            │ │
│  │       │                                               [↑]  │            │ │
│  │       └────────────────────────────────────────────────────┘            │ │
│  │    [Manufacture a product] [Open a space] [Build app] [Source]          │ │
│  └─────────────────────────────────────────────────────────────────────────┘ │
│                                    │                                         │
│                     User sends 1st message (NO REDIRECT!)                    │
│                     POST /api/discover/start  (JSON)                         │
│                     window.history.replaceState → /discover/[sessionId]      │
│                                    ▼                                         │
│  ┌─ State 2: Active Conversation (EXACT SAME SCREEN & DESIGN) ─────────────┐ │
│  │  ┌──────────────────────────────────────────────────────────────────┐   │ │
│  │  │                                   [I want to make 100 t-shirts]  │   │ │
│  │  │  [Logo] Great — let's scope this properly. What fabric weight... │   │ │
│  │  │                                            [Cotton, Cairo, 50k]  │   │ │
│  │  │  [Logo] (animated typing dots while waiting for Gemini...)       │   │ │
│  │  └──────────────────────────────────────────────────────────────────┘   │ │
│  │  ┌──────────────────────────────────────────────────────────────────┐   │ │
│  │  │ Reply to Blinkera…                                          [↑]  │   │ │
│  │  └──────────────────────────────────────────────────────────────────┘   │ │
│  │                     POST /api/discover/[sessionId]/message (JSON)       │ │
│  └─────────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 11. التشخيص الصريح لمشكلة "الصورة اكتملت" المبكرة (Premature Readiness Bug)

أثناء الاختبار الحقيقي بمحادثة واقعية:
- العميل كتب: `"hi"` → `"making t shirts"` → `"basic"` → `"egypt"` → `"100 unit"` → `"because my budget too small"` → `"50000"` → `"i have my logo"`.
- **النتيجة الخاطئة:** الواجهة أظهرت فجأة كارت **"The picture is complete — Your consultant has confirmed every detail with you"** عند نسبة **66%** فقط!

**السبب الجذري في `shared/domain/src/conversational-discovery.ts` (666–673):**

```ts
let readinessStatus: DiscoveryReadinessStatus = 'not_ready';
if (mandatoryMissing.length === 0 && unresolvedContradictions.length === 0) {
  readinessStatus = mandatoryNeedsConfirmation.length === 0
    ? 'ready_for_review'
    : 'needs_confirmation';
}
const readyToProceed = readinessStatus === 'ready_for_review';
```

- الـ Rule بيفحص بس إن الخانات الإلزامية "فيها أي نص" — فكلمة `"basic"` و`"egypt"` و`"50000"` ملوا الخانات، رغم إن المستشار ما سألش عن نوع القماش ووزنه (GSM)، المقاسات والألوان، طريقة الطباعة للـ Logo (سلك سكرين / DTF / تطريز)، العينات، الجدول الزمني، ولا مكان التسليم.
- وكمان أول ما `readyToProceed` بقى `true`، الـ layout في `ConversationalDiscoveryWorkspace.tsx` كان بيتغير فجأة (`showRail = workspaceUnlocked && railOpen`).

---

## 12. محرك الذكاء التحليلي (Discovery Intelligence v2 — `shared/domain/src/discovery-intelligence.ts`)

### 12.1 محرك الـ Insights (`generateBusinessInsights`)
قواعد تحليلية تفحص الـ Brief وتطلّع تنبيهات مصنّفة (`critical` / `high` / `medium` / `low`):
- **No Budget Allocation:** مشروع فيه أكتر من مرحلة تنفيذية بدون تقسيم للميزانية.
- **Target Launch Timeline:** منتج وميزانية موجودين بدون موعد إطلاق أو milestones.
- **Low MOQ / Small Batch:** تنبيه في التصنيع لما الكمية صغيرة (مثل 100 قطعة) لتوجيه العميل لورش متخصصة بدل المصانع الكبيرة.
- **التناقضات والمخاطر:** تنبيهات فورية لأي تعارض في `brief.contradictions`.

### 12.2 سياق الأسئلة التفاعلي (`buildQuestionContext`)
يدعم 5 أزرار مساعدة سياقية: `Why does this matter?`، `Explain this`، `Suggest alternatives`، `Compare options`، `Help me decide`.

### 12.3 معادلة الـ Metrics (Multi-Level Readiness 2.0)

```ts
// 60% وزن للحقول الإلزامية + 32% للحقول الاختيارية + 8% للخصائص الديناميكية للمجال
const informationCompleteness = dynamicAttrs.length > 0
  ? Math.round(mandatoryCoverage * 60 + optionalCoverage * 32 + dynamicCoverage * 8)
  : Math.round(mandatoryCoverage * 60 + optionalCoverage * 40);

// خصم 15 نقطة لكل تناقض مفتوح بحد أقصى 45 نقطة
const contradictionPenalty = Math.min(unresolvedContradictions.length * 15, 45);
const readinessScore = Math.max(0, Math.min(100, Math.round(readinessBase - contradictionPenalty)));
```

### 12.4 ملفات المجالات (`IndustryProfile`)
7 ملفات يتم اكتشافها تلقائياً من النص الحر: `general`, `manufacturing`, `software`, `construction`, `food`, `retail`, `services` (وقابلة للتوسيع مستقبلاً إلى `healthcare`, `education`, `real_estate`, `logistics`, `agriculture`).

---

## 13. الأمان، عزل المستخدمين، والـ Rate Limiting

1. **Authentication:** كل API route وServer Action بتبدأ بـ `readVerifiedAccount()` وترفض غير المصادق بـ `401`.
2. **Ownership Isolation (منع IDOR):** كل استعلام في `database/src/ai-discovery.ts` بيفلتر بـ `and(eq(aiDiscoverySessions.id, sessionId), eq(aiDiscoverySessions.userId, userId))`.
3. **Sliding-Window Rate Limiting (`frontend/src/lib/server/discovery-rate-limit.ts`):** يرجّع `HTTP 429` مع `Retry-After` عند تجاوز الحد.
4. **Input Validation (Zod):** فحص UUIDs وأطوال النصوص وأنواع الملفات (`MAX_ATTACHMENT_BYTES = 10 MB`).
5. **Post-LLM Invariant:** الـ AI لا يستطيع أبداً وسم أي اقتراح منه كـ `customer_confirmed`.
6. **حماية المشاريع القائمة:** `deleteDiscoverySessionForUser` يمنع حذف أي جلسة مربوطة بـ `projectId`.

---

## 14. مثال عملي كامل End-to-End + عينة حقيقية من `brief_json`

### السيناريو: براند ملابس رجالي — أول تشغيلة تصنيع بولو قطن
- **العميل:** *"عايز أعمل أول تشغيلة لبراند ملابس رجالي في القاهرة: 1,200 قطعة بولو قطن مصري تقيل (320 GSM) بـ 6 ألوان ومقاسات S-XXL. محتاج مصنع تريكو وتقفيل، وتغليف فاخر. الميزانية حوالي 950,000 جنيه والميعاد المستهدف خلال 8 أسابيع."*

### ما يُحفظ فعلياً في `brief_json`:
```json
{
  "title": "Egyptian Long-Staple Knit Polo Production (1,200 Units)",
  "industryProfile": "manufacturing",
  "overview": {
    "objective": {
      "value": "Manufacture a first commercial production run of 1,200 heavyweight oversized knit polo shirts",
      "status": "confirmed",
      "provenance": "customer_confirmed",
      "confidence": 95
    },
    "location": {
      "value": "Cairo, Egypt",
      "status": "confirmed",
      "provenance": "customer_confirmed",
      "confidence": 98
    }
  },
  "productOrService": {
    "technicalSpecs": {
      "value": "320 GSM Egyptian cotton, 6 colorways, sizes S-XXL, luxury packaging",
      "status": "confirmed",
      "provenance": "customer_confirmed",
      "confidence": 92
    }
  },
  "budgetAndResources": {
    "estimatedBudget": {
      "value": "950,000 EGP",
      "status": "confirmed",
      "provenance": "customer_confirmed",
      "confidence": 96
    }
  },
  "timeline": {
    "expectedLaunchDate": {
      "value": "8 weeks",
      "status": "confirmed",
      "provenance": "customer_confirmed",
      "confidence": 90
    }
  },
  "requirements": [
    {
      "id": "req-1",
      "title": "Knitwear & Garment Manufacturing (1,200 units)",
      "priority": "critical",
      "status": "confirmed"
    },
    {
      "id": "req-2",
      "title": "Tech Pack & Pre-Production Sampling",
      "priority": "high",
      "status": "suggested",
      "missingInformation": "Confirm whether Tech Pack is ready or needs to be created"
    }
  ],
  "contradictions": []
}
```

---

## 15. سجل الاختبارات البصرية وبيئة التشغيل (Playwright & Windows)

- **Playwright:** تشغيل Chrome/Edge المحلي (`channel: 'chrome'` مع fallback إلى `msedge`) + Better Auth session cookie محلي للتحقق من الشاشات على الديسكتوب والموبايل.
- **PowerShell 5.1:** استخدام `; if ($LASTEXITCODE -eq 0) { ... }` بدل `&&`.
- **الذاكرة:** تشغيل `typecheck` ثم `lint` بالتتابع لتجنب V8 OOM على Windows.
- **Git vs Cursor:** `git status --short` = 54 ملف (منهم تعديلات قديمة من شغل سابق في `account/`, `projects/`, `support/`, `tests/`). تحذير: عدم الضغط على `Undo All`.

---

## 16. جدول المقارنة: قبل التطوير vs بعد التطوير

| الجانب | قبل التطوير | بعد التطوير (الحالي) |
|---|---|---|
| **صفحة البداية `/discover`** | فورم تقليدي أو Studio زحمة بـ `0/6` meter وقائمة `Continue` تحتها | واجهة شات حديثة Full-Bleed بلوجو Blinkera و4 اقتراحات هادئة فقط |
| **سجل المحادثات (History)** | كروت كبيرة مرصوصة تحت الصفحة | زرار **History** يفتح Drawer جانبي قابل للطي فيه بحث + محادثة جديدة + حذف آمن |
| **بدء المحادثة** | Redirect لصفحة تانية بتصميم مختلف | `POST /api/discover/start` (JSON) بيكمّل المحادثة **في نفس الشاشة** مع تحديث الـ URL بصمت |
| **مربع الكتابة (Composer)** | مربعين جوه بعض + `Enter to send` + إطار حاد | مربع واحد ناعم بـ soft ambient shadow وحدود شبه شفافة وزر إرسال دائري |
| **استقرار Gemini** | أعطال `503` كانت توقف أو تأخر الرد | Failover تلقائي لـ `gemini-3.1-flash-lite` + 3-min Cooldown (~1.17s) |

---

## 17. حالة تنفيذ AI Consultant v3 (Implemented & Verified)

1. **Prompt `business-discovery.chat.v3`** في `ai/src/prompt-registry.ts` و`ai/src/conversational-discovery.ts` — **مُنفَّذ ومُتحقَّق منه على Gemini الحقيقي**:
   - يولّد **معايير ديناميكية مخصصة لأي مشروع أو صناعة** عبر `upsertDynamicCriteria` مع منع الـ AI من تأكيد اقتراحاته بنفسه أو الكتابة فوق حقائق العميل المؤكدة.
   - يدعم تعدد النوايا (`detectedIntents`)، التعديل المقصود (`intentionalCorrection` → `direction_changed`)، والملخص الجاري (`conversationSummary`).
   - يربط الجاهزية بـ `stageReadiness` ويمنع الجاهزية المبكرة عند وجود معايير حرجة ناقصة أو `aiMissingReason`.
2. **واجهة `DiscoveryChatHome.tsx` و`ConversationalDiscoveryWorkspace.tsx` — مُنفَّذة**:
   - شات في شاشة واحدة مع **History Drawer**، **إرفاق ملفات** (حتى 10 MB)، و**Live Brief Drawer** يعرض الـ Stage Readiness والمعايير الديناميكية ونصيحة المستشار.
   - تحديث رسالة الجاهزية في `ConversationalDiscoveryWorkspace.tsx` لتعكس الجاهزية الفعلية بدون مبالغة، وتنظيف تحذيرات `eslint-disable` (0 warnings).
3. **التزامن والأمان — مُنفَّذ ومُختبَر**:
   - قفل تزامن متفائل (`expectedUpdatedAt` + `db.transaction` → HTTP 409) على كل من `POST /api/discover/[sessionId]/message` و`PATCH /api/discover/[sessionId]/brief` مع اختبار وحدة للتعارض في `tests/discovery-consultant-v3.test.ts`.

---

## 18. التشريح التفصيلي لمكوّن `DiscoveryChatHome.tsx` (Seamless Chat-First Engine)

المكوّن ده هو القلب الجديد لصفحة `/discover`، ومصمم عشان يدي العميل تجربة ChatGPT / Claude بالظبط من غير أي انتقال مفاجئ لصفحة تانية:

### 18.1 الـ State Machine الداخلية
المكوّن بيدير حالتين أساسيتين بسلاسة تامة داخل نفس الـ DOM:
- **الحالة 1 (`!hasStarted` — `messages.length === 0`):**
  - يعرض `<BrandLogo label="Blinkera" size="lg" showWordmark={false} />` في نص الشاشة.
  - عنوان ترحيبي شامل (`How can I help with your business today?` / `إزاي أقدر أساعدك في مشروعك النهارده؟`).
  - مربع كتابة عايم (`.dch-composer`) بيتمدّد تلقائياً لحد `220px` مع الكتابة (`autoResize`).
  - 4 اقتراحات سريعة هادئة (`.dch-suggestion-pill`) بتملأ الـ textarea وتركّز الـ cursor في آخر النص بدون إرسال إجباري.
- **الحالة 2 (`hasStarted` — `messages.length > 0`):**
  - بيختفي الـ Hero ويظهر شريط المحادثة (`.dch-thread`) في نص الشاشة (`max-w-[740px]`) مع Auto-scroll ناعم عبر `feedRef.current.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })`.
  - مربع الكتابة بينزل تحت (`.dch-dock`) بنفس التصميم الناعم بالظبط.

### 18.2 تدفق إرسال الرسالة (`handleSend`) — Optimistic UI + Silent URL Sync
```ts
// 1. إضافة رسالة العميل فوراً (Optimistic UI) وإظهار مؤشر الكتابة (Typing Dots)
const optimisticUser: ChatMessage = { id: `opt-${Date.now()}`, role: 'user', content };
setMessages((prev) => [...prev, optimisticUser]);
setSending(true);

// 2. لو دي أول رسالة (activeSessionId === null):
const res = await fetch('/api/discover/start', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ message: content, locale: isAr ? 'ar' : 'en' })
});

// 3. تحديث الـ URL بصمت من غير ما الصفحة تعمل reload أو تغيّر التصميم
window.history.replaceState(null, '', `/${locale}/discover/${data.sessionId}`);

// 4. إضافة الجلسة الجديدة فوراً لأعلى قائمة الـ History Drawer
setSessions((prev) => [newSessionCard, ...prev]);

// 5. من الرسالة التانية وطالع:
await fetch(`/api/discover/${activeSessionId}/message`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ message: content })
});
```

### 18.3 سجل المحادثات الجانبي (Slide-over History Drawer)
- مقفول افتراضياً عشان الشاشة تفضل شات صافي 100%.
- بيتفتح من زرار `History (N)` فوق على الجنب مع خلفية شفافة (`dch-backdrop`) تقفله لما تدوس برّه.
- فيه:
  - زرار **New discovery** بيصفّر `activeSessionId` و`messages` ويرجّع الـ URL لـ `/${locale}/discover`.
  - شريط بحث فوري بيفلتر حسب العنوان، الملخص، المكان، والميزانية.
  - نقطة حالة ملونة لكل محادثة: أخضر (`approved`)، فيروزي (`ready`)، أصفر (`in_progress`).
  - حذف آمن للمسودات بتأكيد Inline (`Delete` / `Cancel`) مع إخفاء زرار الحذف تلقائياً لأي جلسة مربوطة بمشروع فعلي (`!session.projectId`).

---

## 19. التشريح التفصيلي لمكوّن `ConversationalDiscoveryWorkspace.tsx`

المكوّن ده هو مساحة العمل الكاملة اللي بتشتغل لما العميل يفتح جلسة محفوظة من `/discover/[sessionId]` أو يراجع الـ Brief النهائي:

1. **الـ 3 أوضاع (Workspace Modes):**
   - **Conversation:** عمود الشات الرئيسي مع إمكانية تعديل آخر رسالة بعتها المستخدم (`Edit message` → `PATCH /api/discover/[sessionId]/message`) وإعادة توليد رد المستشار والـ Brief.
   - **Blueprint (Live Brief):** عرض الـ 6 أقسام (26 حقل) مع تعديل وتأكيد Inline لكل حقل (`PATCH /api/discover/[sessionId]/brief`)، عرض `previousValue` عند أي تعديل، قائمة `Extracted Requirements`، وقائمة `Uploaded Documents`.
   - **Insights:** عرض التنبيهات التحليلية المولّدة من `generateBusinessInsights` مصنّفة حسب الخطورة.
2. **معالجة الأخطاء وإعادة المحاولة (`Retry`):**
   - لو انقطع الاتصال أو فشل الطلب، بيظهر شريط خطأ واضح مع زرار `Retry` بيعيد إرسال `lastFailedPayload` (سواء نص أو ملف مرفق) بدون ما العميل يكتب كلامه من الأول.
3. **إشعار حماية الـ Prompt Injection:**
   - لو المحرك رصد محاولة تلاعب بالـ Prompt، بيظهر تنبيه `injectionNotice` واضح للمستخدم.

---

## 20. نظام الـ CSS ودروس Tailwind v4 (`frontend/src/app/globals.css`)

أثناء توحيد التصميم، طبقنا 3 قواعد هندسية مهمة في `globals.css`:

1. **وضع Full-Bleed (`dash-content-flush`):**
   ```css
   .dash-content-flush {
     @apply m-0 max-w-none p-0;
   }
   ```
   بيُلغي الـ `padding` والـ `max-width` الافتراضيين بتوع `DashboardShell` عشان الشات يملا المساحة من الحرف للحرف.
2. **تصفير قواعد `textarea` العامة داخل الـ Composer:**
   ```css
   .dch-textarea {
     border: 0 !important;
     outline: none !important;
     box-shadow: none !important;
     background: transparent !important;
     border-radius: 0 !important;
     padding: 0.25rem 0.25rem 0 !important;
   }
   ```
   ده اللي منع ظهور "مربعين جوه بعض" في الـ Composer.
3. **قاعدة Tailwind v4 مع `group`:**
   في Tailwind v4، كتابة `@apply group` داخل ملف CSS بتضرب `CssSyntaxError: Cannot apply unknown utility class 'group'`. الحل الصحيح دايماً هو استخدام CSS selector عادي:
   ```css
   .dch-history-item:hover .dch-delete-btn {
     @apply opacity-100;
   }
   ```

---

## 21. سجل الأخطاء الكامل والدروس المستفادة (Complete Bug & Post-Mortem Registry)

الجدول ده بيسجّل بصدق كل غلطة حصلت خلال رحلة التطوير وإزاي اتصلحت بشكل جذري:

| # | المشكلة / الخطأ | فين حصلت | السبب الجذري | الحل الدائم |
|---|---|---|---|---|
| 1 | قصّ الـ Composer تحت الشاشة ونطّ الصفحة عند الإرسال | `ConversationalDiscoveryWorkspace.tsx` | غياب `min-h-0 flex-1` واستخدام `scrollIntoView()` | تثبيت ارتفاع الـ pane واستخدام `feedRef.current.scrollTo()` |
| 2 | شريط بحث وهمي `⌘K` في الهيدر | `DashTopbarTools.tsx` | عنصر `readOnly` ديكوري بدون وظيفة | إزالته بالكامل مع الـ props بتاعته |
| 3 | خروج شارة `Ready for review` بره الكارت | `globals.css` | شبكة عمودين ضيقة بدون `flex-wrap` | تحويلها لعمود واحد + `flex-wrap` |
| 4 | ظهور مفاتيح i18n خام (`industries.manufacturing`) | `discover/page.tsx` | اسم المفتاح في `en.json` هو `industryLabels.*` | تصحيح المسار إلى `tChat('industryLabels.<profile>')` |
| 5 | نصوص قالب مكررة في عناوين الجلسات | `discover/page.tsx` | عرض `ideaText` خام بدون تنظيف | إضافة `cleanFallbackTitle()` و`cleanSnippet()` |
| 6 | فشل مقارنة الـ `stage` في تصنيف الجلسات | `discover/page.tsx` | Postgres بتخزن `stage` بحروف كبيرة `UPPERCASE` | تحويلها بـ `.toUpperCase()` قبل المقارنة |
| 7 | `brief.commercial` غير موجود + `normalizeLiveBusinessBrief` غير مصدّر | `discover/page.tsx` | اختلاف أسماء الخصائص في الـ domain schema | استخدام `budgetAndResources.estimatedBudget` و`liveBusinessBriefSchema.safeParse` |
| 8 | تقدم وهمي `6/6` من كلمات مفرّقة في الـ Studio | `DiscoveryStartStudio.tsx` | regex بسيط بيقبل كلمات مفردة والقالب الفاضي | إلغاء فكرة الـ Studio والـ `0/6` meter بالكامل والتحول لـ Chat-First |
| 9 | `Cannot apply unknown utility class 'group'` | `globals.css` | حظر `group` داخل `@apply` في Tailwind v4 | استبدالها بـ `.dch-history-item:hover .dch-delete-btn` |
| 10 | فراغات رمادي حول شاشة الشات + نقطة خضرا بدل اللوجو | `DiscoveryChatHome.tsx` | `DashboardShell` padding + placeholder dot | إضافة `flush` prop + `<BrandLogo size="lg" />` |
| 11 | مربعين جوه بعض في الـ Composer + إطار أخضر حاد | `globals.css` | قواعد `textarea` العامة في المشروع | تصفير border/shadow بـ `!important` وتنعيم `.dch-composer` |
| 12 | تغيّر شكل الشات عند إرسال أول رسالة | `discover/page.tsx` | `startDiscoveryAction` بيعمل Redirect لصفحة تانية | بناء `POST /api/discover/start` وإكمال الشات في نفس الشاشة |
| 13 | خطأ TypeScript في `POST /api/discover/start` (`limit` و`usage.record`) | `api/discover/start/route.ts` | الخاصية اسمها `maxRequests` و`record` لازم تكون `async` | تصحيحها لـ `maxRequests: 15` و`async record(...)` |
| 14 | إعلان "الصورة اكتملت" عند 66% بمجرد `"basic / egypt / 50000"` | `conversational-discovery.ts` | `readyToProceed` مربوط بملء الخانات الإلزامية فقط | توثيق السبب الجذري وتصميم **Prompt v3** ليكون الـ AI هو صاحب قرار الاكتمال |
| 15 | `Error: No space left on device` أثناء الكتابة في ملف التوثيق | قرص `C:` | امتلاء المساحة أدى لتفريغ الملف أثناء `StrReplace` | إبلاغ المستخدم فوراً وبعد تفريغ المساحة إعادة كتابة الملف بالكامل |

---

## 22. دورة حياة البيانات عبر الـ 8 جداول في PostgreSQL

```
1. ai_discovery_sessions      ──► تحفظ الجلسة، stage، completeness_score، brief_json، project_id
2. ai_discovery_messages      ──► تحفظ كل رسائل العميل والمستشار (text مفتوح) + metadata_json + adapter
3. ai_discovery_documents     ──► تحفظ الملفات المرفوعة (حتى 10MB) + النص المستخرج
4. ai_usage_records           ──► تسجّل الموديل الفعلي اللي رد (بعد الـ Failover)، الـ tokens، التكلفة، والزمن
5. business_blueprints        ──► الـ Blueprint المولّد والمعتمد من العميل قبل إنشاء المشروع
6. projects                   ──► المشروع الفعلي المنشأ بعد اعتماد الـ Brief
7. project_requirements       ──► المتطلبات التفصيلية المستخرجة من الـ Brief ومربوطة بالمشروع
8. payment_intents / invoices ──► بوابة رسوم الخدمة (Stripe Payment Element) — لازم تبقى Verified Paid قبل Submit to Ops
```

---

## 23. التصميم التفصيلي للـ AI Consultant v3 (`business-discovery.chat.v3`)

عشان ننهي مشكلة "الصورة اكتملت" المبكرة للأبد، ده الـ Output Contract المستهدف للـ Prompt الجديد في المرحلة الجاية:

```ts
export const dynamicCriterionSchema = z.object({
  id: z.string(),
  label: z.string(),             // مثال: "نوع القماش والوزن (GSM)"
  status: z.enum(['missing', 'partial', 'covered']),
  notes: z.string().default('')  // ما تم جمعه أو ما ينقص تحديداً
});

export const consultantV3DecisionSchema = z.object({
  dynamicCriteria: z.array(dynamicCriterionSchema).min(3).max(6),
  consultantAdvice: z.string().nullable(), // نصيحة استشارية عملية قبل الإقفال
  consultantReadyToFinalize: z.boolean(),  // الـ AI فقط يحدد هل الصورة اكتملت فعلاً
  missingReason: z.string().nullable()     // سبب صريح لو لسه غير مكتمل
});
```

**قواعد التشغيل الصارمة في v3:**
1. لا يُسمح بـ `consultantReadyToFinalize: true` إلا إذا كانت **كل** الـ `dynamicCriteria` في حالة `covered`.
2. في كل رد، يسأل المستشار **سؤال واحد أو اتنين بالكتير**، بلهجة طبيعية (عربي أو إنجليزي حسب لغة العميل)، وما يكررش أي سؤال اتجاوب.
3. قبل ما يعلن الاكتمال، لازم يقدّم **نصيحة استشارية حقيقية** (مثلاً: تحذير من MOQ صغير، اقتراح بديل أوفر، أو تنبيه على جدول زمني ضيق).
4. في الـ UI (`DiscoveryChatHome.tsx`)، يفضل الشات ثابت ومريح طول المحادثة، ولما `consultantReadyToFinalize === true` فقط يظهر زر هادئ وواضح: **عرض ملف المشروع النهائي (View final project brief)**.

