// app.js — AZV Ledger main application

const App = {
  state: {
    accounts: [],
    categories: [],
    transactions: [],
    budgets: [],
    route: 'dashboard',
    calendarCursor: new Date(),
  },
  Settings: { currencySymbol: '৳', pinHash: null },

  async boot() {
    await seedIfEmpty();
    await this.reloadAll();
    this.Settings.currencySymbol = await DB.getSetting('currencySymbol', '৳');
    this.Settings.pinHash = await DB.getSetting('pinHash', null);
    window.Settings = this.Settings;

    await Drive.init();
    Drive.onStatusChange = (text, kind) => this.showSyncStatus(text, kind);
    window.addEventListener('drive-synced', () => this.reloadAll().then(() => this.render()));

    if (this.Settings.pinHash) {
      this.showLockScreen();
    } else {
      this.render();
    }

    window.addEventListener('hashchange', () => { this.state.route = location.hash.slice(1) || 'dashboard'; this.render(); });
    Drive.sync({ silent: true });
  },

  async reloadAll() {
    this.state.accounts = await DB.getAll('accounts');
    this.state.categories = await DB.getAll('categories');
    this.state.transactions = (await DB.getAll('transactions')).sort((a, b) => b.date - a.date);
    this.state.budgets = await DB.getAll('budgets');
  },

  showSyncStatus(text, kind) {
    const badge = document.getElementById('sync-badge');
    if (!badge) return;
    badge.textContent = text;
    badge.className = `sync-badge sync-${kind}`;
    clearTimeout(this._syncBadgeTimer);
    this._syncBadgeTimer = setTimeout(() => { badge.textContent = ''; badge.className = 'sync-badge'; }, 4000);
  },

  // ---------- derived data ----------

  accountBalance(accountId) {
    const acc = this.state.accounts.find(a => a.id === accountId);
    if (!acc) return 0;
    let bal = acc.openingBalance || 0;
    for (const t of this.state.transactions) {
      if (t.type === 'income' && t.accountId === accountId) bal += t.amount;
      else if (t.type === 'expense' && t.accountId === accountId) bal -= t.amount;
      else if (t.type === 'transfer') {
        if (t.accountId === accountId) bal -= t.amount;
        if (t.toAccountId === accountId) bal += t.amount;
      }
    }
    return bal;
  },

  totalNetWorth() {
    return this.state.accounts.reduce((sum, a) => sum + this.accountBalance(a.id), 0);
  },

  categoryName(id) {
    const c = this.state.categories.find(c => c.id === id);
    return c ? c.name : '—';
  },

  topLevelCategories(type) {
    return this.state.categories.filter(c => c.type === type && !c.parentId);
  },

  subCategories(parentId) {
    return this.state.categories.filter(c => c.parentId === parentId);
  },

  // resolves a subcategory to its top-level parent (for budget roll-up)
  topParentOf(catId) {
    const c = this.state.categories.find(c => c.id === catId);
    if (!c) return null;
    return c.parentId ? c.parentId : c.id;
  },

  monthTransactions(ym) {
    return this.state.transactions.filter(t => Util.monthKey(t.date) === ym);
  },

  spentForCategory(topCatId, ym) {
    return this.monthTransactions(ym)
      .filter(t => t.type === 'expense' && this.topParentOf(t.categoryId) === topCatId)
      .reduce((s, t) => s + t.amount, 0);
  },

  // ---------- routing / render ----------

  render() {
    const route = this.state.route;
    document.querySelectorAll('.navbtn').forEach(b => b.classList.toggle('active', b.dataset.route === route));
    const main = document.getElementById('main');
    const renderers = {
      dashboard: Views.dashboard,
      transactions: Views.transactions,
      accounts: Views.accounts,
      budgets: Views.budgets,
      reports: Views.reports,
      calendar: Views.calendar,
      settings: Views.settings,
    };
    main.innerHTML = '';
    (renderers[route] || Views.dashboard).call(Views, main);
  },

  showLockScreen() {
    const overlay = Util.el(`<div class="lock-overlay">
      <div class="lock-card">
        <div class="lock-mark">AZV</div>
        <h2>Enter PIN</h2>
        <input type="password" inputmode="numeric" maxlength="8" id="pin-input" class="pin-input" autofocus />
        <div class="lock-error" id="pin-error"></div>
        <button class="btn primary" id="pin-submit">Unlock</button>
      </div>
    </div>`);
    document.body.appendChild(overlay);
    const input = overlay.querySelector('#pin-input');
    const tryUnlock = async () => {
      const hash = await Util.sha256(input.value);
      if (hash === this.Settings.pinHash) {
        overlay.remove();
        this.render();
      } else {
        overlay.querySelector('#pin-error').textContent = 'Wrong PIN, try again.';
        input.value = '';
      }
    };
    overlay.querySelector('#pin-submit').onclick = tryUnlock;
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') tryUnlock(); });
  },

  // ---------- transaction modal ----------

  openTransactionModal(existing = null) {
    Modals.transactionForm(existing);
  },
};

window.App = App;
window.addEventListener('DOMContentLoaded', () => App.boot());
