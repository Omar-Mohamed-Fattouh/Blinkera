import { describe, expect, it } from 'vitest';
import { parseProjectBudgetAmount, parseProjectBudgetCurrency } from '../shared/domain/src/platform-pricing';

describe('localized project budgets', () => {
  it.each([
    ['EGP 50,000', '50000.00', 'EGP'],
    ['٤٥٠٠٠٠ جنيه', '450000.00', 'EGP'],
    ['۱۲۳۴٫۵ ج.م', '1234.50', 'EGP'],
    ['500,000 جنيه إجمالي · 80–120 ألف للمرحلة 1', '500000.00', 'EGP'],
    ['1.5 مليون جنيه', '1500000.00', 'EGP'],
    ['250 ألف جنيه', '250000.00', 'EGP'],
    ['80–120 ألف جنيه', '80000.00', 'EGP'],
    ['USD 12,000', '12000.00', 'USD'],
    ['$2,500.50', '2500.50', 'USD'],
    ['3,000 يورو', '3000.00', 'EUR'],
    ['2000 جنيه إسترليني', '2000.00', 'GBP'],
    ['4000 ريال سعودي', '4000.00', 'SAR'],
    ['50000', '50000.00', null]
  ])('reads %s', (input, amount, currency) => {
    expect(parseProjectBudgetAmount(input)).toBe(amount);
    expect(parseProjectBudgetCurrency(input)).toEqual({ currency });
  });

  it('rejects mixed currencies, negative budgets, and unsupported precision', () => {
    expect(parseProjectBudgetCurrency('1000 EGP or 100 USD')).toHaveProperty('error');
    expect(parseProjectBudgetCurrency('1000 KWD')).toHaveProperty('error');
    expect(parseProjectBudgetAmount('-500 EGP')).toHaveProperty('error');
  });
});
