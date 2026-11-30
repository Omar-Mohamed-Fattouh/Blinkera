# Blinkera — جرد كامل للمشروع (Full Project Inventory)

**تاريخ التحديث:** 2026-11-30  
**الغرض:** ملف واحد فيه كل حاجة اتعملت في المشروع، بالملفات، من غير ما نسيب حاجة مهمة. انسخه لأي AI / جهاز تاني تكمل منه.  
**تحذير:** المشروع **مش production-ready**. اللي تحت ده وصف صادق للحالة.

---

## 0) ملخص سريع جدًا

| البند | الحالة |
|---|---|
| المنتج | Managed B2B Marketplace / Business Brokerage اسمه Blinkera |
| الشكل الحالي | pnpm monorepo: `apps/web` (Next.js) + `apps/api` (NestJS scaffold) + packages |
| شغال ومتحقق جزئيًا | Auth/orgs، drafts، projects خاصة، provider listing، Nest `/health`+`/v1/me`+`/docs` |
| مش موجود بعد | Opportunities، proposals، AI حقيقي، payments، admin، S3، E2E Playwright، SMTP |
| Blockers | Docker مش مثبت هنا؛ مفيش email provider حقيقي؛ مفيش Paymob/OpenAI credentials |

---

## 1) أوامر الجذر والمونوريبو

### ملفات الجذر
| الملف | وظيفته |
|---|---|
| `package.json` | سكربتات: `dev`, `dev:api`, `build`, `build:web`, `build:api`, `test`, `lint`, `typecheck`, `check`, `db:*`, `worker*` |
| `pnpm-workspace.yaml` | `apps/*` + `packages/*` + overrides أمنية |
| `pnpm-lock.yaml` | قفل الاعتماديات |
| `tsconfig.json` | TypeScript جذر (للاختبارات المشتركة) |
| `vitest.config.mts` | Vitest للجذر — `include: tests/**/*.test.ts` فقط |
| `eslint.config.mjs` | ESLint (Next baseline) |
| `.gitignore` | يتجاهل `.env`, `.env.*` عدا `.env.example`، و`node_modules` و`.next`… |
| `.npmrc` | إعدادات pnpm |
| `.env.example` | قالب البيئة: Postgres، Redis، Better Auth، `EMAIL_DELIVERY`, `API_PORT`, `OPENAI_API_KEY` فاضي |
| `docker-compose.yml` | Postgres 18 + Redis 8 على loopback — **مش متحقق محليًا** (Docker مش موجود) |
| `README.md` | نظرة عامة + أوامر محلية + روابط progress |
| `AGENTS.md` | قواعد الـ agent + روابط الـ directive والـ ADRs |

### GitHub
| الملف | وظيفته |
|---|---|
| `.github/workflows/ci.yml` | CI: Postgres+Redis، migrate، seed، `check`، worker smoke، audit high |
| `.github/prompts/continue-project.prompt.md` | برومبت استمرار المشروع |

### بيئة محلية (مش في git عادةً)
| الملف | ملاحظة |
|---|---|
| `apps/web/.env` | موجود محليًا على جهاز التطوير؛ gitignored. فيه `DATABASE_URL` غالبًا على منفذ **5433** و auth outbox |

---

## 2) `apps/web` — Next.js (الواجهة + جزء كبير من منطق الأعمال الحالي)

**الحزمة:** `@blinkera/web`  
**Stack:** Next 16.4.5، React 19، Better Auth، Zod، packages المشتركة  
** thr UI:** monochrome CSS يدوي (`globals.css`) — Tailwind/shadcn لسه متأجلين (ADR 0006)

### إعداد
| الملف | الوظيفة |
|---|---|
| `apps/web/package.json` | سكربتات dev/build/lint/typecheck |
| `apps/web/next.config.mjs` | Turbopack root للمونوريبو |
| `apps/web/tsconfig.json` | TypeScript للويب |
| `apps/web/next-env.d.ts` | أنواع Next |

### الصفحات (App Router)
| المسار / الملف | ماذا يعمل |
|---|---|
| `src/app/layout.tsx` | Layout عام |
| `src/app/page.tsx` | الصفحة الرئيسية → `RequirementStudio` |
| `src/app/globals.css` | ثيم أسود/أبيض + nav + forms |
| `src/app/login/page.tsx` | تسجيل دخول |
| `src/app/register/page.tsx` | إنشاء حساب |
| `src/app/register/check-email/page.tsx` | بعد التسجيل — تحقق الإيميل |
| `src/app/account/page.tsx` | الحساب، المنظمات، الأعضاء، الدعوة |
| `src/app/account/password/page.tsx` | طلب إعادة تعيين كلمة المرور |
| `src/app/account/password/reset/page.tsx` | تنفيذ إعادة التعيين |
| `src/app/organizations/new/page.tsx` | إنشاء منظمة |
| `src/app/organizations/invitations/[invitationId]/page.tsx` | قبول دعوة |
| `src/app/projects/page.tsx` | قائمة مشاريع المنظمة النشطة |
| `src/app/projects/new/page.tsx` | إنشاء مشروع (draft خاص) |
| `src/app/projects/[projectId]/page.tsx` | تفاصيل مشروع + تغيير حالة + ربط draft |
| `src/app/provider/page.tsx` | تعديل/عرض provider profile للمنظمة |
| `src/app/providers/page.tsx` | دليل الـ listed providers (لمستخدم verified) |
| `src/app/dev/email/page.tsx` | outbox محلي (مش production؛ يحتاج flag) |

### API Routes
| الملف | الوظيفة |
|---|---|
| `src/app/api/auth/[...all]/route.ts` | Better Auth handler (GET/POST/…) |
| `src/app/api/requests/drafts/route.ts` | إنشاء/قائمة request drafts (anonymous أو org) |

### Components
| الملف | الوظيفة |
|---|---|
| `src/components/RequirementStudio.tsx` | نموذج intake + preview deterministic (مُعلن إنه مش AI) |
| `src/components/AuthShell.tsx` | هيكل صفحات الحساب/المساحة + روابط Projects/Providers |
| `src/components/WorkspaceNotice.tsx` | رسائل unconfigured / unverified / no org |

### Server libs
| الملف | الوظيفة |
|---|---|
| `src/lib/server/auth.ts` | `getAuth()` lazy + nextCookies |
| `src/lib/server/auth-actions.ts` | register/signIn/signOut/org/invite/password actions |
| `src/lib/server/draft-session.ts` | كوكي الجلسة المجهولة + hash |
| `src/lib/server/organization-session.ts` | قراءة جلسة متحققة / منظمة نشطة |
| `src/lib/server/workspace-actions.ts` | create/transition project، attach draft، save/list provider |
| `src/lib/server/logger.ts` | لوجات سيرفر منظمة |
| `src/lib/prompt-registry.ts` | سجل prompts مبكر (مش محرك AI شغّال) |
| `src/types/marketplace.ts` | أنواع مساعدة قديمة/محدودة |

---

## 3) `apps/api` — NestJS (Phase 2 scaffold)

**الحزمة:** `@blinkera/api`  
**تشغيل:** `tsx` (مش `node dist` كامل بعد بسبب packages TypeScript)  
**منفذ افتراضي:** `API_PORT=3001`

### ملفات الإعداد
| الملف | الوظيفة |
|---|---|
| `apps/api/package.json` | deps: Nest 11، swagger، auth/database/domain/config؛ سكربتات `dev/start/build/test/smoke:health` |
| `apps/api/tsconfig.json` | ESNext + Bundler + decorators |
| `apps/api/tsconfig.build.json` | إخراج `dist/` |
| `apps/api/vitest.config.ts` | اختبارات الـ API |
| `apps/api/eslint.config.mjs` | lint للـ API |
| `apps/api/scripts/health-smoke.ts` | smoke: `/health` + `/v1/me` + `/docs` |

### الكود
| الملف | الوظيفة |
|---|---|
| `src/main.ts` | bootstrap + listen على `API_PORT` |
| `src/bootstrap.ts` | `createBlinkeraApiApp()` — AppModule + Swagger على `/docs` |
| `src/app.module.ts` | يجمع Config + Auth + Health + Me |
| `src/config/config.module.ts` | Global config module |
| `src/config/api-config.service.ts` | readiness: database/auth + API port |
| `src/health/health.module.ts` | موديول الصحة |
| `src/health/health.controller.ts` | `GET /health` — status + roles + readiness |
| `src/health/health.controller.test.ts` | اختبار health بدون env |
| `src/auth/auth.module.ts` | Auth module |
| `src/auth/auth.service.ts` | Better Auth session من headers/cookies |
| `src/auth/session-auth.guard.ts` | Guard — 401 بدون session؛ يعلق user/session على الطلب |
| `src/auth/session-auth.guard.test.ts` | اختبارات الـ guard |
| `src/me/me.module.ts` | موديول الهوية |
| `src/me/me.controller.ts` | `GET /v1/me` محمي بالـ guard |

### Endpoints الحالية
| Method | Path | Auth | نتيجة متوقعة |
|---|---|---|---|
| GET | `/health` | لا | `200` + readiness |
| GET | `/v1/me` | session | بدون إعداد auth/db → `503`؛ بدون كوكي → `401`؛ مع جلسة → user/session |
| GET | `/docs` | لا | Swagger UI |

### ملاحظة تقنية مهمة
`tsx`/esbuild **مش بيطلّع** `emitDecoratorMetadata`، فـ Nest DI لازم `@Inject(...)` صريح على الـ constructors — ده اتعمل بعد ما `/health` كان بيرجع 500.

---

## 4) Packages المشتركة

### `@blinkera/domain`
| الملف | الوظيفة |
|---|---|
| `packages/domain/package.json` | exports: authorization, categories, projects, providers, requirements |
| `src/categories.ts` | 18 فئة صناعية + slugs |
| `src/requirements.ts` | schema draft + `buildRequirementDraft` + حالات request lifecycle (معظمها لسه مش مستخدمة في UI) |
| `src/projects.ts` | حالات مشروع `draft/active/completed/cancelled` + transitions |
| `src/providers.ts` | حالات profile `draft/listed` + transitions |
| `src/authorization.ts` | أدوار owner/admin/member + صلاحيات project/provider/request/org |

### `@blinkera/contracts`
| الملف | الوظيفة |
|---|---|
| `src/auth.ts` | نماذج فورم auth + `safeInvitationPath` |
| `src/requests.ts` | استجابة قائمة drafts + scope browser/organization |
| `src/projects.ts` | Zod لـ project input/transition/attach + provider profile input |

### `@blinkera/config`
| الملف | الوظيفة |
|---|---|
| `src/env.ts` | `parseDatabaseEnvironment`, worker Redis, auth read/parse, `parseApiEnvironment`, `readApiRuntimeEnvironment`, outbox flag, Redis options |

### `@blinkera/database`
| الملف | الوظيفة |
|---|---|
| `src/schema.ts` | كل جداول Drizzle |
| `src/index.ts` | `getDatabase` / `closeDatabase` (postgres.js) |
| `src/access.ts` | authorize org action، drafts org، members |
| `src/catalog.ts` | مزامنة categories idempotent |
| `src/projects.ts` | create/list/get/transition/attach draft |
| `src/providers.ts` | get/save/transition/list listed |
| `scripts/seed.ts` | seed categories |
| `drizzle.config.ts` | إعداد drizzle-kit |
| `drizzle/0000_naive_post.sql` | categories + drafts |
| `drizzle/0001_flippant_millenium_guard.sql` | Better Auth + email_messages |
| `drizzle/0002_organization_projects.sql` | projects + provider profiles + project_id على drafts |

### `@blinkera/auth`
| الملف | الوظيفة |
|---|---|
| `src/create-auth.ts` | `createBlinkeraAuth` — email/password، org plugin، outbox emails |
| `src/index.ts` | re-exports |

### `@blinkera/worker`
| الملف | الوظيفة |
|---|---|
| `src/index.ts` | تشغيل worker + جدولة يومية |
| `src/queue.ts` | BullMQ queue/connection |
| `src/smoke.ts` | smoke Redis+DB sync |

---

## 5) الاختبارات `tests/`

| الملف | يغطي إيه |
|---|---|
| `requirement-engine.test.ts` | فئات + draft deterministic |
| `authorization.test.ts` | صلاحيات الأدوار + invitation path |
| `server-env.test.ts` | DB/Redis/auth/API env + رفض إعدادات production غير آمنة |
| `database.integration.test.ts` | migrations على PGlite، drafts، catalog، عزل org |
| `auth.integration.test.ts` | تسجيل/تحقق/org drafts/password (بطيء بسبب hashing) |
| `projects.test.ts` | transitions + validation contracts |
| `projects.integration.test.ts` | عزل مشاريع، attach draft، إخفاء draft profiles، منع member من manage |

**API tests** داخل `apps/api/src/**/*.test.ts` (health + session guard).

آخر أرقام مستقرة تقريبًا: **25** اختبار جذر + **3** اختبارات API؛ smoke API ناجح بعد إصلاح DI/Swagger.

---

## 6) التوثيق `docs/` — كامل

### Progress / إدارة المشروع
| الملف | المحتوى |
|---|---|
| `docs/progress/PROJECT_STATUS.md` | لوحة المراحل 0–13 |
| `docs/progress/NEXT_TASKS.md` | المهام التالية فورًا |
| `docs/progress/IMPLEMENTATION_LOG.md` | سجل الدورات وما تحقق |
| `docs/progress/IMPLEMENTATION_ROADMAP.md` | خارطة طريق مفصّلة بالمراحل |
| `docs/progress/REQUIREMENTS_CHECKLIST.md` | checklist متطلبات الـ directive |
| `docs/progress/REPOSITORY_INSPECTION.md` | تقرير فحص Phase 0 |
| `docs/progress/roadmap.md` | تاريخ Cycles 0–4 (قديم نسبيًا؛ الـ tracker الأساسي بقى الملفات فوق) |
| `docs/progress/PROJECT_FULL_INVENTORY.md` | **هذا الملف** — الجرد الكامل |

### Product / Architecture / Security / AI / Payments
| الملف | المحتوى |
|---|---|
| `docs/product/PRD.md` | متطلبات المنتج |
| `docs/architecture/SYSTEM_DESIGN.md` | تصميم النظام الكامل |
| `docs/architecture/ARCHITECTURE_OVERVIEW.md` | نظرة معمارية هدف/حالي |
| `docs/architecture/overview.md` | نظرة أقدم + روابط للكانونikal |
| `docs/architecture/DOMAIN_MODEL.md` | نموذج النطاق |
| `docs/architecture/ERD.md` | ERD حالي + هدف (Mermaid) |
| `docs/architecture/RBAC_MATRIX.md` | مصفوفة صلاحيات |
| `docs/architecture/API_ARCHITECTURE.md` | تصميم الـ API |
| `docs/architecture/DECISIONS.md` | فهرس القرارات |
| `docs/ai/AI_ARCHITECTURE.md` | معمارية AI |
| `docs/payments/PAYMENT_FLOWS.md` | عمولات ومدفوعات Mode A/B |
| `docs/security/THREAT_MODEL.md` | نموذج تهديدات |
| `docs/engineering/database.md` | إعداد DB والـ schema |
| `docs/engineering/security.md` | حالة الأمان المنفّذة |

### ADRs
| الملف | القرار |
|---|---|
| `adr/0002-authentication-and-tenancy.md` | Better Auth + tenancy + outbox |
| `adr/0003-projects-and-provider-profiles.md` | مشاريع خاصة + listed profiles |
| `adr/0004-application-topology.md` | Next + NestJS + worker |
| `adr/0005-persistence-orm.md` | Drizzle (مش Prisma دلوقتي) |
| `adr/0006-design-system.md` | Tailwind/shadcn تدريجي |
| `adr/0007-identity-and-rbac-expansion.md` | Better Auth + توسيع أدوار لاحقًا |
| `adr/0008-project-opportunity-separation.md` | Project ≠ Opportunity ≠ Proposal |

### Directives
| الملف | المحتوى |
|---|---|
| `docs/prompts/blinkera-master-engineering-directive.md` | الـ directive الحالي (Nov 2026) |
| `docs/prompts/blinkera-master-engineering-directive.v1-marketplace-slice.md` | الأرشيف القديم |

---

## 7) ما اتعمل عبر الدورات (Timeline مختصر)

### Cycle 0–2 (أساس)
- حفظ الـ directive، monorepo، UI monochrome، drafts persisted، packages، worker categories، Compose file، CI

### Cycle 3 — Auth
- Better Auth، orgs، invitations، outbox، tenant-scoped drafts، صفحات حساب

### Cycle 4 — Projects & providers
- جداول/صلاحيات/صفحات projects + provider profiles + directory
- migration `0002`
- اختبارات domain + integration

### 2026-11-30 — Directive الجديد + Phase 0/1 docs
- فحص المستودع، PRD، system design، architecture، ERD، RBAC، API/AI/payments/threat، ADRs 0004–0008، progress files الجديدة

### 2026-11-30 — Phase 2 NestJS
- `apps/api` health → config → Better Auth guard → `/v1/me` → OpenAPI `/docs`
- إصلاح 500 (Inject) وإصلاح smoke `/docs`

### إعداد محلي للتسجيل (على الجهاز)
- Postgres محلي على **5433** + migrate/seed
- `apps/web/.env` من المثال
- التسجيل وصل لـ check-email + `/dev/email`

---

## 8) سلوك الأعمال الحالي (بصراحة)

| الميزة | الحالة |
|---|---|
| Register / login / verify (outbox) | موجود |
| Organizations + invitations | موجود؛ الحذف معطّل |
| Anonymous request drafts | موجود |
| Org-scoped drafts | موجود |
| Private projects + status machine المحدودة | موجود؛ **مش منشور لـ providers** |
| Attach draft لنفس المنظمة | موجود |
| Provider profile draft/listed | موجود؛ listing ≠ verification |
| Provider directory | موجود للمستخدم الـ verified |
| Nest API health/me/docs | موجود (scaffold) |
| AI analysis | **لا** — الـ UI بيقول إنه مش متصل |
| Opportunities / matching | **لا** |
| Proposals / scoring | **لا** |
| Payments / commissions | **لا** |
| Admin console | **لا** |
| S3 documents | **لا** |
| Real SMTP | **لا** |
| Playwright E2E | **لا** |

---

## 9) قرارات تقنية لازم أي حد يكمل يحترمها

1. **NestJS** هو هدف منطق الأعمال الحرج؛ الترحيل تدريجي من Next.  
2. **Drizzle** يبقى؛ متتحولش لـ Prisma من غير ADR جديد.  
3. **Better Auth** يبقى مصدر الجلسات للويب والـ API.  
4. **Project ≠ Opportunity ≠ Proposal**.  
5. متدّعيش AI أو payment أو production من غير verification.  
6. متتعملش صفحات ديكور من غير backend.  
7. حدّث `PROJECT_STATUS.md` و `NEXT_TASKS.md` و `IMPLEMENTATION_LOG.md` بعد كل دورة.

---

## 10) إيه اللي يتعمل بعد كده (من NEXT_TASKS)

1. توثيق/تثبيت Phase 2 (worker Nest plan، `packages/ui` Tailwind skeleton).  
2. Phase 3: `organization.kind` + توسيع RBAC + اختبارات عزل.  
3. Provider/customer management + verification.  
4. توسيع Project model (من غير publish).  
5. Opportunities + Proposals.  
6. AI الحقيقي بحدود فشل واضحة.  
7. Payments sandbox.  
8. Admin + E2E + Docker على جهاز فيه Docker + SMTP.  
9. Hardening ثم production.

---

## 11) برومبت جاهز تلصقه لـ ChatGPT / Cursor بعد الملف ده

```text
اقرأ docs/progress/PROJECT_FULL_INVENTORY.md و docs/progress/PROJECT_STATUS.md و docs/progress/NEXT_TASKS.md و docs/architecture/DECISIONS.md بالكامل.

أنت تكمل Blinkera نحو production حقيقي حسب master directive.
لا تعِد عمل الشرائح المتحققة (auth/drafts/projects/providers/api health).
ابدأ من NEXT_TASKS، اعمل vertical slices كاملة مع اختبارات، حدّث progress docs،
ولا تدّعي اكتمال أي شيء من غير verification.
Docker/email/payment credentials = blockers موثقة لو ناقصة.
```

---

## 12) قائمة الملفات المصدرية (بدون node_modules / .next / dist)

القائمة الكاملة اللي اتجمعت من المستودع وقت كتابة الملف ده موجودة في أقسام 1–5 أعلاه.  
الملفات المولَّدة/المستبعدة عمدًا من الجرد التشغيلي: `node_modules/**`, `.next/**`, `dist/**`, `coverage/**`, `packages/database/drizzle/meta/**`, `*.tsbuildinfo`, بيانات Postgres المحلية خارج الريبو.

**ملفات حساسة:** `apps/web/.env` — متترفعش على git وفيها أسرار تطوير محلية.

---

*نهاية الجرد. أي شغل جديد لازم يتسجّل في IMPLEMENTATION_LOG ويتحدّث في الملف ده أو يُشار لتاريخ تحديثه.*
