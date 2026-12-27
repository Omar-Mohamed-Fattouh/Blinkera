'use client';

import { useId, useState } from 'react';
import { Check, FileText, FolderClosed, LockKeyhole, MessageSquare, ReceiptText } from 'lucide-react';

export function PublicProductPreview({ locale }: { locale: string }) {
  const ar = locale === 'ar';
  const l = (en: string, arabic: string) => (ar ? arabic : en);
  const [active, setActive] = useState(0);
  const id = useId();

  const tabs = [
    { label: l('Project details', 'تفاصيل المشروع'), icon: FileText },
    { label: l('Supplier offers', 'عروض الموردين'), icon: ReceiptText },
    { label: l('Conversation', 'المحادثة'), icon: MessageSquare }
  ];

  return (
    <div className="pw-preview">
      <div className="pw-preview-top">
        <div className="pw-preview-name">
          <FolderClosed aria-hidden="true" />
          <strong>{l('Furniture for a new café', 'أثاث لمقهى جديد')}</strong>
        </div>
        <span className="pw-preview-example">{l('Example project', 'مثال توضيحي')}</span>
      </div>

      <div className="pw-preview-layout">
        <div className="pw-preview-side">
          <p className="pw-preview-side-title">{l('Project workspace', 'مساحة المشروع')}</p>
          <div
            role="tablist"
            aria-label={l('Example project sections', 'أقسام المشروع التوضيحي')}
            className="pw-preview-tabs"
          >
            {tabs.map((tab, index) => {
              const Icon = tab.icon;
              return (
                <button
                  key={index}
                  id={`${id}-tab-${index}`}
                  type="button"
                  role="tab"
                  aria-selected={active === index}
                  aria-controls={`${id}-panel`}
                  tabIndex={active === index ? 0 : -1}
                  className={active === index ? 'is-active' : ''}
                  onClick={() => setActive(index)}
                  onKeyDown={(event) => {
                    let next = index;
                    if (event.key === 'ArrowDown' || event.key === (ar ? 'ArrowLeft' : 'ArrowRight')) {
                      next = (index + 1) % tabs.length;
                    } else if (event.key === 'ArrowUp' || event.key === (ar ? 'ArrowRight' : 'ArrowLeft')) {
                      next = (index - 1 + tabs.length) % tabs.length;
                    } else if (event.key === 'Home') {
                      next = 0;
                    } else if (event.key === 'End') {
                      next = tabs.length - 1;
                    } else {
                      return;
                    }
                    event.preventDefault();
                    setActive(next);
                    document.getElementById(`${id}-tab-${next}`)?.focus();
                  }}
                >
                  <Icon aria-hidden="true" />
                  {tab.label}
                </button>
              );
            })}
          </div>
          <div className="pw-preview-private">
            <LockKeyhole aria-hidden="true" />
            <span>{l('Your private notes stay with your project.', 'تبقى ملاحظاتك الخاصة داخل مشروعك.')}</span>
          </div>
        </div>

        <div
          className="pw-preview-content"
          id={`${id}-panel`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${active}`}
          tabIndex={0}
        >
          {active === 0 ? (
            <>
              <div className="pw-preview-content-head">
                <div>
                  <h3>{l('Project details', 'تفاصيل المشروع')}</h3>
                  <p>{l('Describe what you need and review it before it is shared.', 'وضّح ما تحتاجه وراجعه قبل مشاركته.')}</p>
                </div>
                <span className="pw-status">{l('Ready for review', 'جاهز للمراجعة')}</span>
              </div>
              <dl className="pw-preview-fields">
                <div>
                  <dt>{l('Category', 'التصنيف')}</dt>
                  <dd>{l('Manufacturing', 'التصنيع')}</dd>
                </div>
                <div>
                  <dt>{l('Location', 'الموقع')}</dt>
                  <dd>{l('Cairo', 'القاهرة')}</dd>
                </div>
                <div>
                  <dt>{l('Budget', 'الميزانية')}</dt>
                  <dd>{l('EGP 120,000', '120,000 جنيه')}</dd>
                </div>
                <div>
                  <dt>{l('Timeline', 'المدة')}</dt>
                  <dd>{l('4–6 weeks', '4–6 أسابيع')}</dd>
                </div>
              </dl>
              <div className="pw-preview-requirements">
                <h4>{l('Requirements', 'المتطلبات')}</h4>
                <ul>
                  <li><Check aria-hidden="true" />{l('Ten wooden tables and forty chairs', 'عشر طاولات خشبية وأربعون كرسيًا')}</li>
                  <li><Check aria-hidden="true" />{l('A custom service counter', 'كاونتر خدمة مُصمّم حسب الطلب')}</li>
                  <li><Check aria-hidden="true" />{l('Delivery and installation', 'التوصيل والتركيب')}</li>
                </ul>
              </div>
            </>
          ) : null}

          {active === 1 ? (
            <>
              <div className="pw-preview-content-head">
                <div>
                  <h3>{l('Supplier offers', 'عروض الموردين')}</h3>
                  <p>{l('Compare prices, delivery times, and terms in one place.', 'قارن الأسعار ومواعيد التسليم والشروط في مكان واحد.')}</p>
                </div>
              </div>
              <div className="pw-preview-table-wrap">
                <table className="pw-preview-table">
                  <thead>
                    <tr>
                      <th>{l('Offer', 'العرض')}</th>
                      <th>{l('Price', 'السعر')}</th>
                      <th>{l('Delivery', 'التسليم')}</th>
                      <th>{l('Installation', 'التركيب')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>{l('Supplier A', 'المورد أ')}</strong></td>
                      <td>{l('EGP 108,000', '108,000 جنيه')}</td>
                      <td>{l('5 weeks', '5 أسابيع')}</td>
                      <td>{l('Included', 'مشمول')}</td>
                    </tr>
                    <tr>
                      <td><strong>{l('Supplier B', 'المورد ب')}</strong></td>
                      <td>{l('EGP 116,000', '116,000 جنيه')}</td>
                      <td>{l('4 weeks', '4 أسابيع')}</td>
                      <td>{l('Included', 'مشمول')}</td>
                    </tr>
                    <tr>
                      <td><strong>{l('Supplier C', 'المورد ج')}</strong></td>
                      <td>{l('EGP 99,000', '99,000 جنيه')}</td>
                      <td>{l('6 weeks', '6 أسابيع')}</td>
                      <td>{l('Separate', 'منفصل')}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="pw-preview-footnote">{l('The Blinkera team reviews recommendations. You choose the supplier.', 'يراجع فريق Blinkera التوصيات، وأنت تختار المورد.')}</p>
            </>
          ) : null}

          {active === 2 ? (
            <>
              <div className="pw-preview-content-head">
                <div>
                  <h3>{l('Conversation', 'المحادثة')}</h3>
                  <p>{l('Keep questions and files together with your project.', 'اجمع الأسئلة والملفات مع مشروعك.')}</p>
                </div>
              </div>
              <div className="pw-preview-chat">
                <div className="pw-chat-message">
                  <span>{l('Blinkera team', 'فريق Blinkera')}</span>
                  <p>{l('You have received three offers. Would you like to ask any questions before comparing them?', 'وصلتك ثلاثة عروض. هل تريد طرح أي أسئلة قبل مقارنتها؟')}</p>
                </div>
                <div className="pw-chat-message is-own">
                  <span>{l('You', 'أنت')}</span>
                  <p>{l('Does the first offer include installation at the café?', 'هل يشمل العرض الأول التركيب داخل المقهى؟')}</p>
                </div>
                <div className="pw-chat-message">
                  <span>{l('Blinkera team', 'فريق Blinkera')}</span>
                  <p>{l('Yes. Delivery and installation are both included in that offer.', 'نعم، يشمل هذا العرض التوصيل والتركيب.')}</p>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
      <div className="pw-preview-progress">
        <span className="pw-preview-progress-label">{l('Project progress', 'تقدّم المشروع')}</span>
        <ol>
          {[
            l('Draft', 'المسودة'),
            l('Review', 'المراجعة'),
            l('Offers', 'العروض'),
            l('Agreement', 'الاتفاقية')
          ].map((stage, index) => {
            const current = active === 0 ? 1 : 2;
            return (
              <li key={stage} className={index < current ? 'is-done' : index === current ? 'is-current' : ''} aria-current={index === current ? 'step' : undefined}>
                <span>{index < current ? <Check aria-hidden="true" /> : index + 1}</span>
                {stage}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
