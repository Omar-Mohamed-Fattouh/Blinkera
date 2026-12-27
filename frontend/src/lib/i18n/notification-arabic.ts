import { notificationBody, notificationTitle, type TranslateFn } from './notification-copy';

const titles: Record<string, string> = {
  'New proposal submitted': 'تم إرسال عرض جديد',
  'Revised proposal submitted': 'تم إرسال عرض معدّل',
  'Provider clarification question': 'سؤال استيضاح من مقدم الخدمة',
  'Provider question or response': 'سؤال أو رد من مقدم الخدمة',
  'New matched opportunity': 'فرصة جديدة تناسب نشاطك',
  'Invitation to an opportunity': 'دعوة لتقديم عرض على فرصة',
  'Provider verification submitted': 'طلب توثيق جديد من مقدم خدمة',
  'Shortlisted proposal available': 'عرض مرشح جاهز لمراجعتك',
  'Proposal shortlisted': 'تم ترشيح عرضك للمشتري',
  'New negotiation message': 'رسالة تفاوض جديدة',
  'Agreement update: accept': 'تمت الموافقة على الاتفاق',
  'Agreement update: complete': 'تأكيد اكتمال العمل',
  'Agreement update: reject': 'تم رفض الاتفاق',
  'Agreement update: cancel': 'تم إلغاء الاتفاق',
  'Platform payment received': 'تم استلام رسوم المنصة',
  'Opportunity published': 'تم نشر الفرصة',
  'Agreement awaiting your review': 'اتفاق بانتظار مراجعتك وموافقتك',
  'New question or response about an opportunity': 'سؤال أو رد جديد بخصوص فرصة',
  'Provider verification update': 'تحديث على توثيق مقدم الخدمة',
  'Support ticket created': 'تم إنشاء تذكرة دعم',
  'New engagement dispute': 'نزاع جديد بشأن تنفيذ عمل',
  'Support ticket updated': 'تم تحديث تذكرة دعم',
  'Proposal rejected': 'تم رفض العرض',
  'Blinkera requested clarification': 'بلينكيرا تطلب توضيحاً',
  'New engagement support request': 'طلب دعم جديد بشأن تنفيذ عمل',
  'New review received': 'وصل تقييم جديد',
  'Proposal under review': 'العرض قيد المراجعة',
  'Proposal submitted': 'تم إرسال العرض',
  'Proposal withdrawn': 'تم سحب العرض',
  'Confirm completed project facts': 'تأكيد بيانات مشروع مكتمل',
  'Provider account status changed': 'تغيير في حالة حساب مقدم الخدمة',
  'Blinkera corrected your provider profile': 'بلينكيرا صححت بيانات ملفك'
};

const entities: Record<string, string> = {
  profile: 'الملف التعريفي',
  identity: 'بيانات النشاط',
  overview: 'النبذة المهنية',
  specializations: 'التخصصات',
  locations: 'المواقع',
  offerings: 'المنتجات والخدمات',
  capabilities: 'القدرات',
  capacity: 'الطاقة المتاحة',
  availability: 'التوافر',
  commercial: 'التفضيلات التجارية',
  experience: 'الخبرات',
  portfolio: 'الأعمال السابقة',
  testimonials: 'آراء العملاء',
  documents: 'المستندات'
};

const decisions: Record<string, string> = {
  'under review': 'قيد المراجعة',
  verified: 'تم التوثيق',
  rejected: 'مرفوض',
  'requires renewal': 'يحتاج إلى تجديد',
  flag: 'تم وضع علامة للمراجعة',
  unflag: 'تمت إزالة علامة المراجعة'
};

const supportStatuses: Record<string, string> = {
  NEW: 'جديدة',
  OPEN: 'مفتوحة',
  ASSIGNED: 'تم إسنادها',
  IN_PROGRESS: 'قيد المعالجة',
  WAITING_FOR_CUSTOMER: 'بانتظار رد العميل',
  RESOLVED: 'تم حلها',
  CLOSED: 'مغلقة',
  ESCALATED: 'تم تصعيدها'
};

function lookup(map: Record<string, string>, key: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined;
}

function arabicBody(title: string, body: string): string {
  if (title === 'Provider verification update') {
    const match = body.match(/^([a-z]+): ([a-z ]+?)(?: — ([\s\S]*))?$/);
    if (match) {
      const entity = lookup(entities, match[1]!) ?? match[1]!;
      const decision = lookup(decisions, match[2]!) ?? match[2]!;
      return `${entity}: ${decision}${match[3] ? ` — ${match[3]}` : ''}`;
    }
  }
  if (title === 'Platform payment received') {
    const match = body.match(/^Blinkera received your platform fee \((.+)\)\. This is not a project budget payment\.$/);
    if (match) return `استلمت بلينكيرا رسوم المنصة (${match[1]}). هذه الرسوم منفصلة عن ميزانية المشروع.`;
  }
  if (title === 'Confirm completed project facts' &&
      body === 'The provider added a completed engagement to its work history. You can confirm the project facts.') {
    return 'أضاف مقدم الخدمة عملاً مكتملاً إلى سجل أعماله. يمكنك تأكيد بيانات المشروع.';
  }
  if (title === 'Support ticket updated') {
    const match = body.match(/^([\s\S]*) → ([A-Z_]+)$/);
    if (match) return `${match[1]} (${lookup(supportStatuses, match[2]!) ?? match[2]})`;
  }
  return body;
}

export function localizeNotification(
  t: TranslateFn,
  locale: string,
  row: { kind: string; title: string; body: string }
): { title: string; body: string } {
  const translated = locale === 'ar' ? lookup(titles, row.title) : undefined;
  return {
    title: translated ?? notificationTitle(t, row.kind, row.title),
    body: translated
      ? (t.has(`bodies.${row.kind}`) && row.kind !== 'payment_updated'
          ? notificationBody(t, row.kind, row.body)
          : arabicBody(row.title, row.body))
      : notificationBody(t, row.kind, row.body)
  };
}
