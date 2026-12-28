export type FeedbackKind = 'error' | 'success' | 'info' | 'warning';

const technicalPattern = new RegExp(
  [
    String.raw`\b(?:api|apis|bff|nestjs?|database|postgres(?:ql)?|drizzle|sql|localhost|endpoint|webhooks?|stack\s*trace|econn\w*|enotfound|etimedout|eai_again|prisma|supabase|backend|server|adapters?|payload|json|https?|exceptions?|typeerror|syntaxerror|referenceerror|zoderror|request[\s_-]?id|content-type|environment variables?)\b`,
    String.raw`\b(?:not configured|configuration|configured adapter|this environment)\b`,
    String.raw`\b(?:select|insert into|update|delete from)\b.+\b(?:from|where|values|set)\b`,
    String.raw`https?://|/api/|\b(?:127\.0\.0\.1|0\.0\.0\.0)\b|\bport\s*\d+\b`,
    String.raw`\bcause\s*:|\bat\s+\S+\s*\(.+:\d+`,
    String.raw`^\s*[\[{<]`,
    String.raw`\b(?:unexpected token|cannot read propert(?:y|ies)|is not a function|internal server error|failed query|duplicate key|violates .* constraint)\b`,
    String.raw`قاعدة البيانات|الخادم|واجهة برمجة التطبيقات`
  ].join('|'),
  'i'
);

const arabicMessages: Record<string, string> = {
  'Project budget is required to calculate the Blinkera service fee.': 'اكتب ميزانية المشروع لحساب رسوم خدمة بلينكيرا.',
  'Could not parse a numeric budget from the project budget field.': 'تعذّرت قراءة قيمة الميزانية. اكتب مبلغًا وعملة، مثل 50000 جنيه.',
  'Parsed budget amount is not decimal-safe.': 'اكتب ميزانية صحيحة بمنزلتين عشريتين كحد أقصى.',
  'Project budget must be greater than zero.': 'يجب أن تكون ميزانية المشروع أكبر من صفر.',
  'The project budget mentions more than one currency. Enter the total budget in a single currency.': 'ميزانية المشروع تحتوي على أكثر من عملة. اكتب إجمالي الميزانية بعملة واحدة.',
  'This currency is not supported for the Blinkera service fee. Enter the budget in EGP, USD, or EUR.': 'هذه العملة غير مدعومة لحساب رسوم خدمة بلينكيرا. اكتب الميزانية بالجنيه المصري أو الدولار أو اليورو.',
  'Pay the Blinkera service fee before sending this project to Operations.': 'ادفع رسوم خدمة بلينكيرا قبل إرسال المشروع إلى فريق العمليات.',
  'Choose whether you are starting a business or offering supply.': 'اختر ما إذا كنت تبدأ مشروعًا أو تقدّم منتجات وخدمات.',
  'Check the email and password and try again.': 'تحقّق من البريد الإلكتروني وكلمة المرور وحاول مرة أخرى.',
  'The email or password is incorrect.': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  'Verify your email before signing in.': 'أكّد بريدك الإلكتروني قبل تسجيل الدخول.',
  'An account with that email already exists. Sign in instead.': 'يوجد حساب بهذا البريد الإلكتروني بالفعل. سجّل الدخول للمتابعة.',
  'This link is invalid or has expired.': 'هذا الرابط غير صالح أو انتهت صلاحيته.',
  'The verification code could not be accepted.': 'تعذّر قبول رمز التحقق. تأكد من الرمز أو اطلب رمزًا جديدًا.',
  'Enter your email and the 6-digit code.': 'أدخل بريدك الإلكتروني ورمز التحقق المكوّن من 6 أرقام.',
  'We couldn’t send the email right now. Please try again later.': 'تعذّر إرسال البريد الإلكتروني الآن. يرجى المحاولة مرة أخرى لاحقًا.',
  'The verification code could not be sent. Check email delivery configuration.': 'تعذّر إرسال رمز التحقق. يرجى المحاولة مرة أخرى لاحقًا.',
  'A new code could not be sent. Check email delivery configuration.': 'تعذّر إرسال رمز جديد. يرجى المحاولة مرة أخرى لاحقًا.',
  'Account already exists. We sent a new verification code.': 'هذا الحساب موجود بالفعل. أرسلنا رمز تحقق جديدًا.',
  'An account with that email already exists. Sign in or request a new code.': 'يوجد حساب بهذا البريد الإلكتروني بالفعل. سجّل الدخول أو اطلب رمزًا جديدًا.',
  'That code is invalid or has expired. Request a new one.': 'الرمز غير صالح أو انتهت صلاحيته. اطلب رمزًا جديدًا.',
  'Too many attempts. Request a new code and try again.': 'محاولات كثيرة جدًا. اطلب رمزًا جديدًا وحاول مرة أخرى.',
  'That public slug is already taken. Choose another.': 'هذا الاسم العام مستخدم بالفعل. اختر اسمًا آخر.',
  'Email verified. Sign in to continue.': 'تم تأكيد البريد الإلكتروني. سجّل الدخول للمتابعة.',
  'Email verified.': 'تم تأكيد البريد الإلكتروني.',
  'Enter the 6-digit code from your email.': 'أدخل رمز التحقق المكوّن من 6 أرقام المرسل إلى بريدك الإلكتروني.',
  'Your verification session has expired. Sign in to receive a new code.': 'انتهت جلسة التحقق. سجّل الدخول لاستلام رمز جديد.',
  'A different email is now awaiting verification. Enter the code sent to the email shown here.': 'يوجد بريد إلكتروني آخر في انتظار التحقق الآن. أدخل الرمز المرسل إلى البريد المعروض هنا.',
  'A new verification code was sent.': 'تم إرسال رمز تحقق جديد.',
  'Enter the email address for the account.': 'أدخل البريد الإلكتروني الخاص بالحساب.',
  'If an account exists for that email, a new 6-digit code was sent.': 'إذا كان هناك حساب بهذا البريد الإلكتروني، فقد أُرسل رمز جديد مكوّن من 6 أرقام.',
  'If an account exists for that email, a 6-digit reset code was sent.': 'إذا كان هناك حساب بهذا البريد الإلكتروني، فقد أُرسل رمز إعادة تعيين مكوّن من 6 أرقام.',
  'Password updated. Sign in with the new password.': 'تم تحديث كلمة المرور. سجّل الدخول باستخدام كلمة المرور الجديدة.',
  'Check the account details and try again.': 'تحقّق من بيانات الحساب وحاول مرة أخرى.',
  'Check the organization details and try again.': 'تحقّق من بيانات الشركة وحاول مرة أخرى.',
  'Check the project details and try again.': 'تحقّق من تفاصيل المشروع وحاول مرة أخرى.',
  'Check the proposal fields.': 'تحقّق من بيانات العرض.',
  'Check the provider profile and try again.': 'تحقّق من ملف المورد وحاول مرة أخرى.',
  'The account could not be created.': 'تعذّر إنشاء الحساب.',
  'The organization could not be created.': 'تعذّر إنشاء الشركة.',
  'Choose a valid organization.': 'اختر شركة صالحة.',
  'This invitation link is not valid.': 'رابط الدعوة هذا غير صالح.',
  'Could not send message.': 'تعذّر إرسال الرسالة.',
  'Could not start conversation.': 'تعذّر بدء المحادثة.',
  'Could not delete session.': 'تعذّر حذف المحادثة.',
  'Could not confirm whether the project was created. Check your projects before trying again.': 'تعذّر التأكد من إنشاء المشروع. راجع مشاريعك قبل المحاولة مرة أخرى.',
  'Project status updated.': 'تم تحديث حالة المشروع.',
  'Analysis decision saved.': 'تم حفظ قرار المراجعة.',
  'Project submitted. Your analysis is ready for review.': 'تم إرسال المشروع. التحليل جاهز للمراجعة.',
  'Please enter a subject and message.': 'يرجى إدخال الموضوع والرسالة.',
  'Message cannot be empty.': 'لا يمكن أن تكون الرسالة فارغة.',
  'Attachment exceeds the 10 MB limit.': 'حجم المرفق يتجاوز الحد المسموح به وهو 10 ميجابايت.',
  'Unsupported attachment file type.': 'نوع ملف المرفق غير مدعوم.'
};

export function genericFeedback(locale: string, kind: FeedbackKind = 'error'): string {
  if (kind === 'success') {
    return locale === 'ar' ? 'تم تنفيذ طلبك بنجاح.' : 'Your request was completed successfully.';
  }
  if (kind === 'info' || kind === 'warning') {
    return locale === 'ar' ? 'يرجى المحاولة مرة أخرى بعد قليل.' : 'Please try again in a moment.';
  }
  return locale === 'ar'
    ? 'تعذّر إكمال طلبك. يرجى المحاولة مرة أخرى بعد قليل.'
    : 'We couldn’t complete your request. Please try again in a moment.';
}

export function isTechnicalMessage(message: string): boolean {
  return technicalPattern.test(message) || /\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b/.test(message);
}

export function userMessage(
  input: unknown,
  locale: string = 'en',
  kind: FeedbackKind = 'error',
  fallback?: string
): string {
  const ar = locale === 'ar';
  const l = (en: string, arabic: string) => (ar ? arabic : en);
  let raw = '';
  if (typeof input === 'string') {
    raw = input;
  } else if (input instanceof Error) {
    raw = input.message;
  } else if (input && typeof input === 'object' && 'message' in input && typeof input.message === 'string') {
    raw = input.message;
  }
  raw = raw.trim();
  const fallbackMessage = fallback ?? genericFeedback(locale, kind);
  if (!raw) return fallbackMessage;

  if (/failed to fetch|fetch failed|network\s*error|networkerror|load failed|connection (?:was )?(?:lost|refused)|econnrefused|econnreset|etimedout|signal is aborted|aborterror|the operation was aborted|timed? out|timeout/i.test(raw)) {
    return l(
      'We couldn’t connect. Check your internet connection and try again.',
      'تعذّر الاتصال. تحقّق من اتصالك بالإنترنت وحاول مرة أخرى.'
    );
  }
  if (/^(?:unauthorized|unauthenticated|authentication required|invalid session|session expired)\.?$/i.test(raw)) {
    return l('Please sign in to continue.', 'يرجى تسجيل الدخول للمتابعة.');
  }
  if (/^(?:forbidden|access denied|permission denied)\.?$/i.test(raw)) {
    return l('You don’t have permission to do this.', 'ليست لديك صلاحية لتنفيذ هذا الإجراء.');
  }
  if (/^(?:not[_ ]found|missing)\.?$/i.test(raw)) {
    return l('We couldn’t find what you were looking for.', 'لم نتمكن من العثور على ما تبحث عنه.');
  }
  if (/too many requests|rate limit/i.test(raw)) {
    return l('You’ve made too many attempts. Please wait a moment and try again.', 'لقد أجريت محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.');
  }
  if (/^(?:invalid|too small|too big|expected|unrecognized|required)\b.*(?:expected|received|input|>=|<=|type)|^(?:invalid input|invalid_type|required)$/i.test(raw)) {
    return l('Please check the information you entered and try again.', 'يرجى مراجعة المعلومات التي أدخلتها والمحاولة مرة أخرى.');
  }
  if (/^(?:invalid json(?: body| payload)?|invalid request(?: body| payload)?|invalid .* payload|content-type must be.*)\.?$/i.test(raw)) {
    return l('Please check the information you entered and try again.', 'يرجى مراجعة المعلومات التي أدخلتها والمحاولة مرة أخرى.');
  }
  if (/email delivery|password reset is unavailable/i.test(raw) && isTechnicalMessage(raw)) {
    return l('We couldn’t send the email right now. Please try again later.', 'تعذّر إرسال البريد الإلكتروني الآن. يرجى المحاولة لاحقًا.');
  }
  if (/^(?:flash\.|[a-z0-9]+(?:_[a-z0-9]+)+$)/i.test(raw) || /^(?:unavailable|error|failed|unknown)$/i.test(raw)) {
    return fallbackMessage;
  }
  if (isTechnicalMessage(raw) || raw.length > 600) {
    return fallbackMessage;
  }
  if (ar && arabicMessages[raw]) return arabicMessages[raw];
  return raw;
}

export function httpErrorMessage(status: number, locale: string = 'en'): string {
  const ar = locale === 'ar';
  if (status === 401) return ar ? 'انتهت جلستك. يرجى تسجيل الدخول مرة أخرى.' : 'Your session has expired. Please sign in again.';
  if (status === 403) return ar ? 'ليست لديك صلاحية لتنفيذ هذا الإجراء.' : 'You don’t have permission to do this.';
  if (status === 404) return ar ? 'لم نتمكن من العثور على ما تبحث عنه.' : 'We couldn’t find what you were looking for.';
  if (status === 413) return ar ? 'حجم الملف أو الطلب أكبر من المسموح به.' : 'The file or request is too large.';
  if (status === 429) return ar ? 'لقد أجريت محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.' : 'You’ve made too many attempts. Please wait a moment and try again.';
  if (status === 400 || status === 422) return ar ? 'يرجى مراجعة المعلومات التي أدخلتها والمحاولة مرة أخرى.' : 'Please check the information you entered and try again.';
  return genericFeedback(locale, 'error');
}
