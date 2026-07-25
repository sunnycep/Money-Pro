// seed.js — first-run defaults

const DEFAULT_EXPENSE_CATEGORIES = [
  { name: 'Food & Groceries', sub: ['Groceries', 'Restaurants', 'Tea & Snacks'] },
  { name: 'Transport', sub: ['Fuel', 'Rickshaw/CNG', 'Vehicle Maintenance'] },
  { name: 'Housing', sub: ['Rent', 'Utilities', 'Maintenance'] },
  { name: 'Health', sub: ['Pharmacy', 'Doctor', 'Insurance'] },
  { name: 'Family', sub: ['Education', 'Allowance', 'Gifts'] },
  { name: 'Bills & Subscriptions', sub: ['Mobile/Internet', 'Subscriptions'] },
  { name: 'Shopping', sub: [] },
  { name: 'Loan/Credit Payment', sub: [] },
  { name: 'Other Expense', sub: [] },
];

const DEFAULT_INCOME_CATEGORIES = [
  { name: 'Salary', sub: [] },
  { name: 'Business', sub: [] },
  { name: 'Investment', sub: [] },
  { name: 'Gift Received', sub: [] },
  { name: 'Other Income', sub: [] },
];

async function seedIfEmpty() {
  const existing = await DB.getAll('categories');
  if (existing.length) return;

  for (const group of DEFAULT_EXPENSE_CATEGORIES) {
    const parent = await DB.put('categories', { type: 'expense', name: group.name, parentId: null, id: DB.uuid() });
    for (const sub of group.sub) {
      await DB.put('categories', { type: 'expense', name: sub, parentId: parent.id, id: DB.uuid() });
    }
  }
  for (const group of DEFAULT_INCOME_CATEGORIES) {
    const parent = await DB.put('categories', { type: 'income', name: group.name, parentId: null, id: DB.uuid() });
    for (const sub of group.sub) {
      await DB.put('categories', { type: 'income', name: sub, parentId: parent.id, id: DB.uuid() });
    }
  }

  const accounts = await DB.getAll('accounts');
  if (!accounts.length) {
    await DB.put('accounts', { id: DB.uuid(), name: 'Cash', type: 'cash', openingBalance: 0, creditLimit: null });
  }
}

window.seedIfEmpty = seedIfEmpty;
