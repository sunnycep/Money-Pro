// charts.js — report visualizations (uses Chart.js loaded via CDN)

const Charts = {
  _trendChart: null,
  _breakdownChart: null,

  renderTrend(canvas) {
    const months = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    const income = months.map(ym => App.monthTransactions(ym).filter(t => t.type === 'income').reduce((a, t) => a + t.amount, 0));
    const expense = months.map(ym => App.monthTransactions(ym).filter(t => t.type === 'expense').reduce((a, t) => a + t.amount, 0));

    if (this._trendChart) this._trendChart.destroy();
    this._trendChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: months.map(ym => Util.fmtMonth(ym).split(' ')[0]),
        datasets: [
          { label: 'Income', data: income, backgroundColor: '#2F6B4F' },
          { label: 'Expense', data: expense, backgroundColor: '#B33A3A' },
        ],
      },
      options: {
        responsive: true,
        plugins: { legend: { position: 'bottom' } },
        scales: { y: { beginAtZero: true } },
      },
    });
  },

  renderBreakdown(canvas) {
    const ym = Util.todayISO().slice(0, 7);
    const tops = App.topLevelCategories('expense');
    const data = tops.map(t => App.spentForCategory(t.id, ym)).map(v => Math.round(v * 100) / 100);
    const labels = tops.map(t => t.name);
    const colors = tops.map(t => Util.colorFor(t.name));

    const nonZero = labels.map((l, i) => ({ l, v: data[i], c: colors[i] })).filter(x => x.v > 0);

    if (this._breakdownChart) this._breakdownChart.destroy();
    if (!nonZero.length) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#8a8578';
      ctx.font = '14px sans-serif';
      ctx.fillText('No expenses recorded this month yet.', 10, 30);
      return;
    }
    this._breakdownChart = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: nonZero.map(x => x.l),
        datasets: [{ data: nonZero.map(x => x.v), backgroundColor: nonZero.map(x => x.c) }],
      },
      options: { responsive: true, plugins: { legend: { position: 'right' } } },
    });
  },
};

window.Charts = Charts;
