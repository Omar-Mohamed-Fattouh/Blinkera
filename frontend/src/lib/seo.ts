import type { Metadata } from 'next';

type PublicPage = {
  en: [title: string, description: string];
  ar: [title: string, description: string];
};

export const publicPages = {
  '': null,
  '/how-it-works': {
    en: ['How Blinkera works', 'See how Blinkera turns your business needs into structured requirements, matches you with providers, and helps you compare proposals.'],
    ar: ['كيف تعمل بلينكيرا', 'تعرّف على كيفية تحويل بلينكيرا لاحتياجات عملك إلى متطلبات منظمة، ومطابقتك مع المزودين، ومساعدتك في مقارنة العروض.']
  },
  '/for-buyers': {
    en: ['For buyers', 'Describe your business project, plan your requirements, and find qualified providers for your business with Blinkera.'],
    ar: ['للمشترين', 'صف مشروعك التجاري وخطط لمتطلباتك واعثر على مزودين مؤهلين لعملك مع بلينكيرا.']
  },
  '/for-providers': {
    en: ['For providers', 'Create a provider profile on Blinkera, receive business opportunities that match your capabilities, and send proposals to buyers.'],
    ar: ['للمزودين', 'أنشئ ملف مزود على بلينكيرا، واستقبل فرص أعمال تناسب قدراتك، وأرسل عروضك إلى المشترين.']
  },
  '/about': {
    en: ['About Blinkera', 'Learn about Blinkera, the managed B2B marketplace that helps businesses plan projects and connect with providers.'],
    ar: ['عن بلينكيرا', 'تعرّف على بلينكيرا، منصة الأعمال المُدارة التي تساعد الشركات على تخطيط مشاريعها والتواصل مع المزودين.']
  },
  '/contact': {
    en: ['Contact Blinkera', 'Find out how to contact the Blinkera team and get support with your account or business project.'],
    ar: ['تواصل مع بلينكيرا', 'تعرّف على طرق التواصل مع فريق بلينكيرا والحصول على الدعم بشأن حسابك أو مشروعك التجاري.']
  },
  '/faq': {
    en: ['Frequently asked questions', 'Answers to common questions about starting a business project, finding providers, and using Blinkera.'],
    ar: ['الأسئلة الشائعة', 'إجابات عن الأسئلة الشائعة حول بدء مشروع تجاري، والعثور على مزودين، واستخدام بلينكيرا.']
  },
  '/terms': {
    en: ['Terms of service', 'Read the terms that govern the use of Blinkera by buyers, providers, and other users.'],
    ar: ['شروط الخدمة', 'اطّلع على الشروط التي تنظم استخدام المشترين والمزودين وبقية المستخدمين لمنصة بلينكيرا.']
  },
  '/privacy': {
    en: ['Privacy policy', 'Learn how Blinkera collects, uses, and protects personal and business information.'],
    ar: ['سياسة الخصوصية', 'تعرّف على كيفية جمع بلينكيرا للمعلومات الشخصية ومعلومات الأعمال واستخدامها وحمايتها.']
  },
  '/start': {
    en: ['Start a business', 'Explore your business idea step by step and prepare a practical starting plan with Blinkera.'],
    ar: ['ابدأ مشروعك', 'استكشف فكرتك التجارية خطوة بخطوة وأعدّ خطة بداية عملية مع بلينكيرا.']
  }
} satisfies Record<string, PublicPage | null>;

export type PublicPath = keyof typeof publicPages;
export const indexablePaths = Object.keys(publicPages) as PublicPath[];

export function isIndexablePath(pathname: string): boolean {
  const match = /^\/(?:en|ar)(\/.*?)?\/?$/.exec(pathname);
  if (!match) return false;
  const path = match[1] ?? '';
  return indexablePaths.some((candidate) => candidate === path);
}

const privatePages: Record<string, [string, string]> = {
  '/login': ['Sign in', 'تسجيل الدخول'],
  '/register': ['Create an account', 'إنشاء حساب'],
  '/register/check-email': ['Verify your email', 'تأكيد البريد الإلكتروني'],
  '/join': ['Join Blinkera', 'الانضمام إلى بلينكيرا'],
  '/intake': ['Describe a business need', 'وصف احتياج تجاري'],
  '/account': ['Account and workspaces', 'الحساب ومساحات العمل'],
  '/account/company-profile': ['Company profile', 'ملف الشركة'],
  '/account/finance': ['My finances', 'حساباتي المالية'],
  '/account/preferences': ['Account preferences', 'تفضيلات الحساب'],
  '/account/profile': ['My profile', 'ملفي الشخصي'],
  '/account/verify-email': ['Verify your account', 'تأكيد الحساب'],
  '/account/password': ['Password and recovery', 'كلمة المرور واستعادتها'],
  '/account/password/reset': ['Reset password', 'إعادة تعيين كلمة المرور'],
  '/organizations/new': ['Create an organization', 'إنشاء مؤسسة'],
  '/organizations/invitations/[invitationId]': ['Organization invitation', 'دعوة إلى مؤسسة'],
  '/messages': ['Messages', 'الرسائل'],
  '/messages/[conversationId]': ['Conversation', 'المحادثة'],
  '/notifications': ['Notifications', 'الإشعارات'],
  '/support': ['Support', 'الدعم'],
  '/support/new': ['New support ticket', 'طلب دعم جديد'],
  '/support/[ticketId]': ['Support ticket', 'طلب الدعم'],
  '/billing': ['Billing', 'الفوترة'],
  '/billing/success': ['Payment confirmation', 'تأكيد الدفع'],
  '/billing/cancel': ['Checkout cancelled', 'إلغاء الدفع'],
  '/transactions/[transactionId]': ['Transaction details', 'تفاصيل المعاملة'],
  '/providers': ['Provider directory', 'دليل المزودين'],
  '/providers/[slug]': ['Provider profile', 'ملف المزود'],
  '/provider-deals': ['Proposals and deals', 'العروض والصفقات'],
  '/provider-deals/[proposalId]': ['Deal details', 'تفاصيل الصفقة'],
  '/discover': ['AI Discovery', 'الاكتشاف بالذكاء الاصطناعي'],
  '/discover/[sessionId]': ['Discovery session', 'جلسة الاكتشاف'],
  '/discover/[sessionId]/blueprint': ['Business blueprint', 'مخطط العمل'],
  '/projects': ['My projects', 'مشاريعي'],
  '/projects/new': ['Create a project', 'إنشاء مشروع'],
  '/projects/[projectId]': ['Project details', 'تفاصيل المشروع'],
  '/projects/[projectId]/edit': ['Edit project', 'تعديل المشروع'],
  '/projects/[projectId]/pay': ['Project service fee', 'رسوم خدمة المشروع'],
  '/clarifications': ['Clarifications', 'الاستفسارات'],
  '/recommendations': ['Recommendations', 'التوصيات'],
  '/negotiations': ['Negotiations', 'المفاوضات'],
  '/negotiations/[threadId]': ['Negotiation details', 'تفاصيل المفاوضة'],
  '/agreements': ['Agreements', 'الاتفاقيات'],
  '/provider': ['Provider area', 'منطقة المزود'],
  '/provider/overview': ['Provider overview', 'نظرة عامة على المزود'],
  '/provider/onboarding': ['Provider onboarding', 'إعداد حساب المزود'],
  '/provider/documents': ['Provider documents', 'مستندات المزود'],
  '/provider/portfolio': ['Provider portfolio', 'أعمال المزود'],
  '/provider/recommendations': ['Provider recommendations', 'توصيات المزود'],
  '/provider/workspace': ['Provider workspace', 'مساحة عمل المزود'],
  '/provider/workspace/[section]': ['Provider workspace section', 'قسم مساحة عمل المزود'],
  '/provider-start': ['Register as a provider', 'التسجيل كمزود'],
  '/opportunities': ['Opportunities', 'الفرص'],
  '/opportunities/[opportunityId]': ['Opportunity details', 'تفاصيل الفرصة'],
  '/proposals': ['Proposals', 'العروض'],
  '/proposals/[proposalId]': ['Proposal details', 'تفاصيل العرض'],
  '/ops': ['Operations', 'العمليات'],
  '/platform': ['Platform administration', 'إدارة المنصة'],
  '/blinkera-ceo': ['Executive overview', 'النظرة التنفيذية'],
  '/admin': ['Operations dashboard', 'لوحة العمليات'],
  '/admin/commerce': ['Commerce administration', 'إدارة التجارة'],
  '/admin/opportunities': ['Manage opportunities', 'إدارة الفرص'],
  '/admin/opportunities/[opportunityId]': ['Review opportunity', 'مراجعة الفرصة'],
  '/admin/platform': ['Platform members', 'أعضاء المنصة'],
  '/admin/proposals': ['Manage proposals', 'إدارة العروض'],
  '/admin/proposals/[proposalId]': ['Review proposal', 'مراجعة العرض'],
  '/admin/providers': ['Manage providers', 'إدارة المزودين'],
  '/admin/verification': ['Provider verification', 'التحقق من المزودين'],
  '/ops/audit': ['Audit log', 'سجل التدقيق'],
  '/ops/inbox': ['Operations inbox', 'وارد العمليات'],
  '/disputes/[disputeId]': ['Dispute details', 'تفاصيل النزاع'],
  '/finance': ['Finance administration', 'الإدارة المالية'],
  '/finance/policies/[policyId]': ['Commission policy', 'سياسة العمولة'],
  '/dev/email': ['Page not found', 'الصفحة غير موجودة']
};

export function pageMetadata(path: string) {
  return async function generateMetadata({
    params
  }: {
    params: Promise<{ locale: string }>;
  }): Promise<Metadata> {
    const { locale: requested } = await params;
    const locale = requested === 'ar' ? 'ar' : 'en';
    const brand = locale === 'ar' ? 'بلينكيرا' : 'Blinkera';
    const content = Object.prototype.hasOwnProperty.call(publicPages, path)
      ? publicPages[path as PublicPath]
      : null;

    if (!content) {
      const labels = Object.prototype.hasOwnProperty.call(privatePages, path) ? privatePages[path] : undefined;
      const title = labels ? labels[locale === 'ar' ? 1 : 0] : (locale === 'ar' ? 'مساحة العمل' : 'Workspace');
      const description = locale === 'ar'
        ? `${title} على بلينكيرا.`
        : `${title} on Blinkera.`;
      return {
        title,
        description,
        alternates: null,
        openGraph: null,
        twitter: null,
        other: {},
        robots: { index: false, follow: false, googleBot: { index: false, follow: false } }
      };
    }

    const [title, description] = content[locale];
    const canonical = `/${locale}${path}`;
    const fullTitle = `${title} · ${brand}`;
    return {
      title,
      description,
      alternates: {
        canonical,
        languages: {
          en: `/en${path}`,
          ar: `/ar${path}`,
          'x-default': `/en${path}`
        }
      },
      openGraph: {
        type: 'website',
        locale: locale === 'ar' ? 'ar_EG' : 'en_US',
        alternateLocale: locale === 'ar' ? ['en_US'] : ['ar_EG'],
        url: canonical,
        siteName: brand,
        title: fullTitle,
        description,
        images: [{ url: '/og/blinkera-og.jpg', width: 1200, height: 675, alt: fullTitle, type: 'image/jpeg' }]
      },
      twitter: {
        card: 'summary_large_image',
        title: fullTitle,
        description,
        images: ['/og/blinkera-og.jpg']
      },
      robots: {
        index: true,
        follow: true,
        googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 }
      }
    };
  };
}
