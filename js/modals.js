// modals.js — form overlays

const Modals = {
  _backdrop(contentEl) {
    const back = Util.el(`<div class="modal-backdrop"></div>`);
    back.appendChild(contentEl);
    back.addEventListener('click', (e) => { if (e.target === back) back.remove(); });
    document.body.appendChild(back);
    return back;
  },

  transactionForm(existing) {
    const type = existing ? existing.type : 'expense';
    const card = Util.el(`
      <div class="modal-card">
        <div class="modal-tabs" id="tx-type-tabs">
          <button data-type="expense" class="tab-btn">Expense</button>
          <button data-type="income" class="tab-btn">Income</button>
          <button data-type="transfer" class="tab-btn">Transfer</button>
        </div>
        <div class="form-body">
          <label>Amount</label>
          <input id="f-amount" class="input" type="number" step="0.01" min="0" value="${existing ? existing.amount : ''}" />

          <label id="f-account-label">Account</label>
          <select id="f-account" class="select"></select>

          <label id="f-toaccount-label" style="display:none">To account</label>
          <select id="f-toaccount" class="select" style="display:none"></select>

          <div id="f-category-wrap">
            <label>Category</label>
            <select id="f-category" class="select"></select>
          </div>

          <label>Date</label>
          <input id="f-date" class="input" type="date" value="${existing ? Util.dayKey(existing.date) : Util.todayISO()}" />

          <label>Note</label>
          <input id="f-note" class="input" type="text" value="${existing ? (existing.note || '') : ''}" />
        </div>
        <div class="modal-actions">
          ${existing ? '<button class="btn danger" id="f-delete">Delete</button>' : '<span></span>'}
          <div class="row-actions">
            <button class="btn" id="f-cancel">Cancel</button>
            <button class="btn primary" id="f-save">Save</button>
          </div>
        </div>
      </div>
    `);
    const back = Modals._backdrop(card);

    let currentType = type;
    const accSel = card.querySelector('#f-account');
    const toAccSel = card.querySelector('#f-toaccount');
    const catSel = card.querySelector('#f-category');

    function fillAccounts(sel, excludeId) {
      sel.innerHTML = '';
      for (const a of App.state.accounts) {
        if (a.id === excludeId) continue;
        sel.appendChild(Util.el(`<option value="${a.id}">${a.name}</option>`));
      }
    }
    function fillCategories() {
      catSel.innerHTML = '';
      const tops = App.topLevelCategories(currentType === 'income' ? 'income' : 'expense');
      for (const top of tops) {
        catSel.appendChild(Util.el(`<option value="${top.id}">${top.name}</option>`));
        for (const sub of App.subCategories(top.id)) {
          catSel.appendChild(Util.el(`<option value="${sub.id}">&nbsp;&nbsp;↳ ${sub.name}</option>`));
        }
      }
    }
    function applyType() {
      card.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.type === currentType));
      const isTransfer = currentType === 'transfer';
      card.querySelector('#f-toaccount-label').style.display = isTransfer ? '' : 'none';
      toAccSel.style.display = isTransfer ? '' : 'none';
      card.querySelector('#f-category-wrap').style.display = isTransfer ? 'none' : '';
      card.querySelector('#f-account-label').textContent = isTransfer ? 'From account' : 'Account';
      fillAccounts(accSel, null);
      fillAccounts(toAccSel, accSel.value);
      if (!isTransfer) fillCategories();
    }
    card.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => { currentType = b.dataset.type; applyType(); }));
    applyType();

    if (existing) {
      accSel.value = existing.accountId;
      fillAccounts(toAccSel, accSel.value);
      if (existing.toAccountId) toAccSel.value = existing.toAccountId;
      if (existing.categoryId) catSel.value = existing.categoryId;
    }
    accSel.addEventListener('change', () => {
      if (currentType !== 'transfer') return;
      const keep = toAccSel.value;
      fillAccounts(toAccSel, accSel.value);
      if (keep && keep !== accSel.value) toAccSel.value = keep;
    });

    card.querySelector('#f-cancel').addEventListener('click', () => back.remove());
    const delBtn = card.querySelector('#f-delete');
    if (delBtn) delBtn.addEventListener('click', async () => {
      await DB.remove('transactions', existing.id);
      await App.reloadAll();
      back.remove();
      App.render();
    });

    card.querySelector('#f-save').addEventListener('click', async () => {
      const amount = parseFloat(card.querySelector('#f-amount').value);
      if (!amount || amount <= 0) return alert('Enter a valid amount.');
      const dateStr = card.querySelector('#f-date').value;
      const date = new Date(dateStr + 'T12:00:00').getTime();
      const rec = existing ? { ...existing } : { id: DB.uuid() };
      rec.type = currentType;
      rec.amount = amount;
      rec.date = date;
      rec.note = card.querySelector('#f-note').value;
      rec.accountId = accSel.value;
      if (currentType === 'transfer') {
        rec.toAccountId = toAccSel.value;
        rec.categoryId = null;
        if (rec.accountId === rec.toAccountId) return alert('Pick two different accounts.');
      } else {
        rec.categoryId = catSel.value;
        rec.toAccountId = null;
      }
      await DB.put('transactions', rec);
      await App.reloadAll();
      back.remove();
      App.render();
    });
  },

  accountForm(existing) {
    const card = Util.el(`
      <div class="modal-card">
        <h3>${existing ? 'Edit account' : 'New account'}</h3>
        <div class="form-body">
          <label>Name</label>
          <input id="a-name" class="input" value="${existing ? existing.name : ''}" />
          <label>Type</label>
          <select id="a-type" class="select">
            <option value="cash">Cash</option>
            <option value="bank">Bank</option>
            <option value="credit">Credit card</option>
            <option value="loan">Loan</option>
          </select>
          <label>Opening balance</label>
          <input id="a-opening" class="input" type="number" step="0.01" value="${existing ? existing.openingBalance : 0}" />
          <label>Credit limit (optional, for credit cards)</label>
          <input id="a-limit" class="input" type="number" step="0.01" value="${existing && existing.creditLimit ? existing.creditLimit : ''}" />
        </div>
        <div class="modal-actions">
          ${existing ? '<button class="btn danger" id="a-delete">Delete</button>' : '<span></span>'}
          <div class="row-actions">
            <button class="btn" id="a-cancel">Cancel</button>
            <button class="btn primary" id="a-save">Save</button>
          </div>
        </div>
      </div>
    `);
    const back = Modals._backdrop(card);
    if (existing) card.querySelector('#a-type').value = existing.type;

    card.querySelector('#a-cancel').addEventListener('click', () => back.remove());
    const delBtn = card.querySelector('#a-delete');
    if (delBtn) delBtn.addEventListener('click', async () => {
      if (!confirm('Delete this account? Its transactions will remain but reference a missing account.')) return;
      await DB.remove('accounts', existing.id);
      await App.reloadAll();
      back.remove();
      App.render();
    });
    card.querySelector('#a-save').addEventListener('click', async () => {
      const name = card.querySelector('#a-name').value.trim();
      if (!name) return alert('Name is required.');
      const rec = existing ? { ...existing } : { id: DB.uuid() };
      rec.name = name;
      rec.type = card.querySelector('#a-type').value;
      rec.openingBalance = parseFloat(card.querySelector('#a-opening').value) || 0;
      const limit = card.querySelector('#a-limit').value;
      rec.creditLimit = limit ? parseFloat(limit) : null;
      await DB.put('accounts', rec);
      await App.reloadAll();
      back.remove();
      App.render();
    });
  },

  budgetForm(existing, ym) {
    const card = Util.el(`
      <div class="modal-card">
        <h3>${existing ? 'Edit budget' : 'New budget'} — ${Util.fmtMonth(ym)}</h3>
        <div class="form-body">
          <label>Category</label>
          <select id="b-cat" class="select"></select>
          <label>Monthly amount</label>
          <input id="b-amount" class="input" type="number" step="0.01" value="${existing ? existing.amount : ''}" />
        </div>
        <div class="modal-actions">
          ${existing ? '<button class="btn danger" id="b-delete">Delete</button>' : '<span></span>'}
          <div class="row-actions">
            <button class="btn" id="b-cancel">Cancel</button>
            <button class="btn primary" id="b-save">Save</button>
          </div>
        </div>
      </div>
    `);
    const back = Modals._backdrop(card);
    const catSel = card.querySelector('#b-cat');
    for (const top of App.topLevelCategories('expense')) {
      catSel.appendChild(Util.el(`<option value="${top.id}">${top.name}</option>`));
    }
    if (existing) catSel.value = existing.categoryId;

    card.querySelector('#b-cancel').addEventListener('click', () => back.remove());
    const delBtn = card.querySelector('#b-delete');
    if (delBtn) delBtn.addEventListener('click', async () => {
      await DB.remove('budgets', existing.id);
      await App.reloadAll();
      back.remove();
      App.render();
    });
    card.querySelector('#b-save').addEventListener('click', async () => {
      const amount = parseFloat(card.querySelector('#b-amount').value);
      if (!amount || amount <= 0) return alert('Enter a valid amount.');
      const rec = existing ? { ...existing } : { id: DB.uuid() };
      rec.categoryId = catSel.value;
      rec.amount = amount;
      rec.month = ym;
      await DB.put('budgets', rec);
      await App.reloadAll();
      back.remove();
      App.render();
    });
  },
};

window.Modals = Modals;
