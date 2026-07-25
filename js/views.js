// views.js — screen renderers, each takes the <main> element and fills it

const Views = {

  dashboard(main) {
    const s = App.state;
    const netWorth = App.totalNetWorth();
    const ym = Util.todayISO().slice(0, 7);
    const monthTx = App.monthTransactions(ym);
    const income = monthTx.filter(t => t.type === 'income').reduce((a, t) => a + t.amount, 0);
    const expense = monthTx.filter(t => t.type === 'expense').reduce((a, t) => a + t.amount, 0);

    main.appendChild(Util.el(`
      <section class="panel hero-panel">
        <div class="hero-label">Net worth across all accounts</div>
        <div class="hero-figure">${Util.fmtMoney(netWorth)}</div>
        <div class="hero-sub">${Util.fmtMonth(ym)} · Income ${Util.fmtMoney(income)} · Expense ${Util.fmtMoney(expense)}</div>
      </section>
    `));

    const accWrap = Util.el(`<section class="panel"><h3>Accounts</h3><div class="acc-grid" id="dash-accounts"></div></section>`);
    const grid = accWrap.querySelector('#dash-accounts');
    for (const acc of s.accounts) {
      const bal = App.accountBalance(acc.id);
      grid.appendChild(Util.el(`
        <div class="acc-card acc-${acc.type}">
          <div class="acc-name">${acc.name}</div>
          <div class="acc-bal ${bal < 0 ? 'neg' : ''}">${Util.fmtMoney(bal)}</div>
          <div class="acc-type">${acc.type}${acc.creditLimit ? ' · limit ' + Util.fmtMoney(acc.creditLimit) : ''}</div>
        </div>
      `));
    }
    main.appendChild(accWrap);

    const recentWrap = Util.el(`<section class="panel"><h3>Recent activity</h3><div id="dash-recent"></div></section>`);
    recentWrap.querySelector('#dash-recent').appendChild(Views._txList(s.transactions.slice(0, 8)));
    main.appendChild(recentWrap);
  },

  transactions(main) {
    const wrap = Util.el(`
      <section class="panel">
        <div class="panel-head">
          <h3>Transactions</h3>
          <div class="row-actions">
            <select id="tx-filter-type" class="select">
              <option value="all">All</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
              <option value="transfer">Transfers</option>
            </select>
            <button class="btn" id="export-csv">Export CSV</button>
          </div>
        </div>
        <div id="tx-list"></div>
      </section>
    `);
    main.appendChild(wrap);

    const rerender = () => {
      const filter = wrap.querySelector('#tx-filter-type').value;
      const list = filter === 'all' ? App.state.transactions : App.state.transactions.filter(t => t.type === filter);
      const holder = wrap.querySelector('#tx-list');
      holder.innerHTML = '';
      holder.appendChild(Views._txList(list));
    };
    wrap.querySelector('#tx-filter-type').addEventListener('change', rerender);
    wrap.querySelector('#export-csv').addEventListener('click', () => Views._exportCSV());
    rerender();
  },

  _txList(list) {
    if (!list.length) return Util.el(`<div class="empty">No transactions yet. Tap + to add one.</div>`);
    const container = document.createElement('div');
    container.className = 'tx-list';
    for (const t of list) {
      const acc = App.state.accounts.find(a => a.id === t.accountId);
      const toAcc = t.toAccountId ? App.state.accounts.find(a => a.id === t.toAccountId) : null;
      const sign = t.type === 'income' ? '+' : t.type === 'expense' ? '-' : '';
      const label = t.type === 'transfer'
        ? `${acc ? acc.name : '—'} → ${toAcc ? toAcc.name : '—'}`
        : `${App.categoryName(t.categoryId)} · ${acc ? acc.name : '—'}`;
      const row = Util.el(`
        <div class="tx-row" data-id="${t.id}">
          <div class="tx-main">
            <div class="tx-label">${label}</div>
            <div class="tx-sub">${Util.fmtDate(t.date)}${t.note ? ' · ' + t.note : ''}</div>
          </div>
          <div class="tx-amt tx-${t.type}">${sign}${Util.fmtMoney(t.amount).replace('-', '')}</div>
        </div>
      `);
      row.addEventListener('click', () => App.openTransactionModal(t));
      container.appendChild(row);
    }
    return container;
  },

  _exportCSV() {
    const rows = App.state.transactions.map(t => [
      Util.fmtDate(t.date), t.type,
      App.state.accounts.find(a => a.id === t.accountId)?.name || '',
      t.toAccountId ? (App.state.accounts.find(a => a.id === t.toAccountId)?.name || '') : '',
      t.categoryId ? App.categoryName(t.categoryId) : '',
      t.amount.toFixed(2), t.note || '',
    ]);
    const csv = Util.toCSV(rows, ['Date', 'Type', 'Account', 'To Account', 'Category', 'Amount', 'Note']);
    Util.downloadFile(`azv-ledger-export-${Util.todayISO()}.csv`, csv);
  },

  accounts(main) {
    const wrap = Util.el(`
      <section class="panel">
        <div class="panel-head"><h3>Accounts</h3><button class="btn primary" id="add-acc">+ Account</button></div>
        <div class="acc-grid" id="acc-grid"></div>
      </section>
    `);
    main.appendChild(wrap);
    const grid = wrap.querySelector('#acc-grid');
    for (const acc of App.state.accounts) {
      const bal = App.accountBalance(acc.id);
      const card = Util.el(`
        <div class="acc-card acc-${acc.type}">
          <div class="acc-name">${acc.name}</div>
          <div class="acc-bal ${bal < 0 ? 'neg' : ''}">${Util.fmtMoney(bal)}</div>
          <div class="acc-type">${acc.type}${acc.creditLimit ? ' · limit ' + Util.fmtMoney(acc.creditLimit) : ''}</div>
        </div>
      `);
      card.addEventListener('click', () => Modals.accountForm(acc));
      grid.appendChild(card);
    }
    wrap.querySelector('#add-acc').addEventListener('click', () => Modals.accountForm(null));
  },

  budgets(main) {
    const ym = App._budgetMonth || Util.todayISO().slice(0, 7);
    App._budgetMonth = ym;
    const wrap = Util.el(`
      <section class="panel">
        <div class="panel-head">
          <h3>Budgets — ${Util.fmtMonth(ym)}</h3>
          <div class="row-actions">
            <button class="btn" id="bud-prev">‹</button>
            <button class="btn" id="bud-next">›</button>
            <button class="btn primary" id="add-bud">+ Budget</button>
          </div>
        </div>
        <div id="bud-list"></div>
      </section>
    `);
    main.appendChild(wrap);
    wrap.querySelector('#bud-prev').addEventListener('click', () => { App._budgetMonth = Views._shiftMonth(ym, -1); App.render(); });
    wrap.querySelector('#bud-next').addEventListener('click', () => { App._budgetMonth = Views._shiftMonth(ym, 1); App.render(); });
    wrap.querySelector('#add-bud').addEventListener('click', () => Modals.budgetForm(null, ym));

    const list = wrap.querySelector('#bud-list');
    const monthBudgets = App.state.budgets.filter(b => b.month === ym);
    if (!monthBudgets.length) {
      list.appendChild(Util.el(`<div class="empty">No budgets set for this month.</div>`));
    }
    for (const b of monthBudgets) {
      const spent = App.spentForCategory(b.categoryId, ym);
      const pct = b.amount > 0 ? Math.min(100, (spent / b.amount) * 100) : 0;
      const over = spent > b.amount;
      const row = Util.el(`
        <div class="bud-row" data-id="${b.id}">
          <div class="bud-top">
            <span class="bud-name">${App.categoryName(b.categoryId)}</span>
            <span class="bud-amt ${over ? 'over' : ''}">${Util.fmtMoney(spent)} / ${Util.fmtMoney(b.amount)}</span>
          </div>
          <div class="bud-bar"><div class="bud-bar-fill ${over ? 'over' : ''}" style="width:${pct}%"></div></div>
        </div>
      `);
      row.addEventListener('click', () => Modals.budgetForm(b, ym));
      list.appendChild(row);
    }
  },

  _shiftMonth(ym, delta) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  },

  reports(main) {
    const wrap = Util.el(`
      <section class="panel">
        <h3>Reports</h3>
        <div class="report-grid">
          <div class="report-card"><h4>Last 6 months — income vs expense</h4><canvas id="chart-trend" height="220"></canvas></div>
          <div class="report-card"><h4>This month — expense by category</h4><canvas id="chart-breakdown" height="220"></canvas></div>
        </div>
      </section>
    `);
    main.appendChild(wrap);
    Charts.renderTrend(wrap.querySelector('#chart-trend'));
    Charts.renderBreakdown(wrap.querySelector('#chart-breakdown'));
  },

  calendar(main) {
    const cursor = App.state.calendarCursor;
    const y = cursor.getFullYear(), m = cursor.getMonth();
    const wrap = Util.el(`
      <section class="panel">
        <div class="panel-head">
          <h3>${cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3>
          <div class="row-actions">
            <button class="btn" id="cal-prev">‹</button>
            <button class="btn" id="cal-next">›</button>
          </div>
        </div>
        <div class="cal-grid" id="cal-grid"></div>
        <div id="cal-day-detail"></div>
      </section>
    `);
    main.appendChild(wrap);
    wrap.querySelector('#cal-prev').addEventListener('click', () => { App.state.calendarCursor = new Date(y, m - 1, 1); App.render(); });
    wrap.querySelector('#cal-next').addEventListener('click', () => { App.state.calendarCursor = new Date(y, m + 1, 1); App.render(); });

    const grid = wrap.querySelector('#cal-grid');
    ['S', 'M', 'T', 'W', 'T', 'F', 'S'].forEach(d => grid.appendChild(Util.el(`<div class="cal-dow">${d}</div>`)));
    const firstDow = new Date(y, m, 1).getDay();
    const days = Util.daysInMonth(y, m + 1);
    for (let i = 0; i < firstDow; i++) grid.appendChild(Util.el(`<div class="cal-cell empty"></div>`));

    const byDay = {};
    for (const t of App.state.transactions) {
      const d = new Date(t.date);
      if (d.getFullYear() === y && d.getMonth() === m) {
        const key = d.getDate();
        byDay[key] = byDay[key] || { income: 0, expense: 0 };
        if (t.type === 'income') byDay[key].income += t.amount;
        if (t.type === 'expense') byDay[key].expense += t.amount;
      }
    }
    for (let day = 1; day <= days; day++) {
      const info = byDay[day];
      const cell = Util.el(`
        <div class="cal-cell ${info ? 'has-tx' : ''}" data-day="${day}">
          <div class="cal-daynum">${day}</div>
          ${info ? `<div class="cal-dots">${info.income ? '<span class="dot pos"></span>' : ''}${info.expense ? '<span class="dot neg"></span>' : ''}</div>` : ''}
        </div>
      `);
      cell.addEventListener('click', () => Views._showDayDetail(wrap, y, m, day));
      grid.appendChild(cell);
    }
  },

  _showDayDetail(wrap, y, m, day) {
    const dayStart = new Date(y, m, day, 0, 0, 0).getTime();
    const dayEnd = new Date(y, m, day, 23, 59, 59).getTime();
    const list = App.state.transactions.filter(t => t.date >= dayStart && t.date <= dayEnd);
    const holder = wrap.querySelector('#cal-day-detail');
    holder.innerHTML = '';
    holder.appendChild(Util.el(`<h4 class="cal-detail-head">${new Date(y, m, day).toDateString()}</h4>`));
    holder.appendChild(Views._txList(list));
  },

  settings(main) {
    const wrap = Util.el(`
      <section class="panel">
        <h3>Settings</h3>

        <div class="settings-group">
          <label>Currency symbol</label>
          <input id="set-currency" class="input" value="${App.Settings.currencySymbol}" maxlength="3" />
        </div>

        <div class="settings-group">
          <label>App PIN lock</label>
          <div class="row-actions">
            <input id="set-pin" class="input" type="password" inputmode="numeric" maxlength="8" placeholder="${App.Settings.pinHash ? 'Change PIN' : 'Set a PIN'}" />
            <button class="btn" id="set-pin-btn">${App.Settings.pinHash ? 'Update' : 'Enable'}</button>
            ${App.Settings.pinHash ? '<button class="btn danger" id="clear-pin-btn">Remove</button>' : ''}
          </div>
        </div>

        <div class="settings-group">
          <label>Google Drive backup &amp; sync</label>
          <p class="hint">Data syncs live to your own Google Drive, plus one dated backup snapshot is saved automatically each day. See the README for how to get a Client ID (free, ~5 minutes).</p>
          <input id="set-clientid" class="input" placeholder="Google OAuth Client ID" value="${Drive.clientId || ''}" />
          <div class="row-actions">
            <button class="btn" id="save-clientid">Save Client ID</button>
            <button class="btn primary" id="drive-connect">${Drive.isConnected() || localStorage.getItem('azv-drive-connected') ? 'Reconnect' : 'Connect Drive'}</button>
            <button class="btn" id="drive-backup-now">Backup now</button>
          </div>
          <div id="drive-msg" class="hint"></div>
        </div>

        <div class="settings-group">
          <label>Data</label>
          <div class="row-actions">
            <button class="btn" id="export-all-csv">Export all transactions (CSV)</button>
          </div>
        </div>
      </section>
    `);
    main.appendChild(wrap);

    wrap.querySelector('#set-currency').addEventListener('change', async (e) => {
      App.Settings.currencySymbol = e.target.value || '৳';
      await DB.setSetting('currencySymbol', App.Settings.currencySymbol);
      App.render();
    });

    wrap.querySelector('#set-pin-btn').addEventListener('click', async () => {
      const val = wrap.querySelector('#set-pin').value;
      if (!val || val.length < 4) return alert('PIN must be at least 4 digits.');
      App.Settings.pinHash = await Util.sha256(val);
      await DB.setSetting('pinHash', App.Settings.pinHash);
      App.render();
    });
    const clearBtn = wrap.querySelector('#clear-pin-btn');
    if (clearBtn) clearBtn.addEventListener('click', async () => {
      App.Settings.pinHash = null;
      await DB.setSetting('pinHash', null);
      App.render();
    });

    wrap.querySelector('#save-clientid').addEventListener('click', async () => {
      Drive.setClientId(wrap.querySelector('#set-clientid').value);
      await Drive.init();
      wrap.querySelector('#drive-msg').textContent = 'Client ID saved.';
    });
    wrap.querySelector('#drive-connect').addEventListener('click', async () => {
      try {
        await Drive.init();
        await Drive.connect();
        wrap.querySelector('#drive-msg').textContent = 'Connected. Syncing…';
        await Drive.sync();
      } catch (err) {
        wrap.querySelector('#drive-msg').textContent = 'Could not connect: ' + (err.message || err.error || 'unknown error');
      }
    });
    wrap.querySelector('#drive-backup-now').addEventListener('click', async () => {
      try {
        const name = await Drive.backupNow();
        wrap.querySelector('#drive-msg').textContent = `Saved ${name} to Drive.`;
      } catch (err) {
        wrap.querySelector('#drive-msg').textContent = 'Backup failed: ' + err.message;
      }
    });

    wrap.querySelector('#export-all-csv').addEventListener('click', () => Views._exportCSV());
  },
};

window.Views = Views;
