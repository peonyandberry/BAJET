/* ==========================================================================
   BAJET — dashboard.js
   Dashboard analytics (Phase 4).
   Renders recent transactions, income-vs-expense chart, monthly spending
   chart, expense category breakdown, and savings goals overview.

   Chart.js is loaded from a CDN. If it is not available (offline, blocked),
   each chart card shows a readable text summary instead of a broken canvas.
   ========================================================================== */

const Dashboard = (() => {
  const charts = {}; // chart instances, kept to destroy on re-render

  function chartAvailable() {
    return typeof Chart !== "undefined";
  }

  function showFallback(id, html) {
    const el = document.getElementById(id);
    el.classList.remove("hidden");
    el.innerHTML = html;
  }

  function escapeHTML(text) {
    const div = document.createElement("div");
    div.textContent = text == null ? "" : String(text);
    return div.innerHTML;
  }

  function formatDisplayDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${d} ${months[m - 1]} ${y}`;
  }

  // ---------- Recent transactions ----------
  function renderRecent(transactions) {
    const container = document.getElementById("dashboard-recent-transactions");

    if (transactions.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <p class="empty-title">No transactions yet</p>
          <p class="empty-text">Add your first income or expense in the Transactions page to see it here.</p>
        </div>`;
      return;
    }

    const recent = [...transactions]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5);

    container.innerHTML = `
      <table class="tx-table">
        <thead><tr><th>Date</th><th>Description</th><th>Amount</th></tr></thead>
        <tbody>
          ${recent.map((t) => `
            <tr>
              <td>${formatDisplayDate(t.date)}</td>
              <td>
                <div class="tx-desc">${escapeHTML(t.description)}</div>
                <div class="tx-notes">${escapeHTML(t.category)}</div>
              </td>
              <td class="tx-amount ${t.type === "income" ? "amount-income" : "amount-expense"}">${t.type === "income" ? "+" : "-"}${BAJET.formatRM(t.amount)}</td>
            </tr>`).join("")}
        </tbody>
      </table>`;
  }

  // ---------- Savings overview ----------
  function renderGoalsOverview(goals) {
    const container = document.getElementById("dashboard-goals-overview");

    if (goals.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <p class="empty-title">No savings goals yet</p>
          <p class="empty-text">Create a savings goal to start tracking your progress.</p>
        </div>`;
      return;
    }

    container.innerHTML = goals.map((goal) => {
      const pctRaw = goal.target > 0 ? (goal.saved / goal.target) * 100 : 0;
      const pct = Math.min(Math.round(pctRaw), 999);
      const width = Math.min(pctRaw, 100);
      const complete = goal.saved >= goal.target;
      return `
        <div class="dash-goal">
          <div class="dash-goal-head">
            <span>${escapeHTML(goal.name)}</span>
            <span>${BAJET.formatRM(goal.saved)} / ${BAJET.formatRM(goal.target)}</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${complete ? "complete" : "ok"}" style="width:${width}%"></div>
          </div>
          <div class="progress-meta"><span class="progress-pct ${complete ? "complete" : "ok"}">${pct}%</span></div>
        </div>`;
    }).join("");
  }

  // ---------- Charts ----------
  const CHART_COLORS = ["#b3242b", "#8a867e", "#7a8b5c", "#c4525a", "#6f6a62", "#d43a41", "#4a4a50", "#9db072"];
  const CHART_TEXT = "#8a867e";     // desaturated grey for labels/axes
  const CHART_GRID = "rgba(58, 58, 64, 0.55)"; // hairline grid

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      delete charts[key];
    }
  }

  const baseOptions = (legend = false) => ({
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: legend, labels: { color: CHART_TEXT, boxWidth: 12 } },
    },
    scales: legend ? {} : {
      x: { ticks: { color: CHART_TEXT }, grid: { color: CHART_GRID } },
      y: { ticks: { color: CHART_TEXT }, grid: { color: CHART_GRID } },
    },
  });

  function renderIncomeExpenseChart(transactions) {
    const canvas = document.getElementById("dashboard-income-expense-chart");
    if (!chartAvailable()) {
      showFallback("chart-ie-fallback", `
        <p class="empty-title">${BAJET.formatRM(BAJET.totalIncome(transactions))} income vs ${BAJET.formatRM(BAJET.totalExpenses(transactions))} expenses</p>
        <p class="empty-text">Install an internet connection to see charts.</p>`);
      return;
    }
    document.getElementById("chart-ie-fallback").classList.add("hidden");
    destroyChart("ie");
    charts.ie = new Chart(canvas, {
      type: "bar",
      data: {
        labels: ["Income", "Expenses"],
        datasets: [{
          data: [BAJET.totalIncome(transactions) / 100, BAJET.totalExpenses(transactions) / 100],
          backgroundColor: ["#9db072", "#b3242b"],
          borderRadius: 1,
        }],
      },
      options: {
        ...baseOptions(),
        plugins: { legend: { display: false } },
      },
    });
  }

  function renderSpendingChart(transactions) {
    const canvas = document.getElementById("dashboard-spending-chart");
    if (!chartAvailable()) {
      showFallback("chart-spend-fallback", `
        <p class="empty-title">Chart unavailable offline</p>
        <p class="empty-text">Monthly spending totals: use the Financial Insights page for numbers.</p>`);
      return;
    }
    document.getElementById("chart-spend-fallback").classList.add("hidden");
    destroyChart("spend");

    // Last 6 months of expense totals (in RM for display).
    const labels = [];
    const data = [];
    let month = BAJET.currentMonthKey();
    for (let i = 5; i >= 0; i--) {
      const m = BAJET.addMonths(month, -i);
      labels.push(BAJET.monthLabel(m).split(" ")[0].slice(0, 3));
      data.push(BAJET.expensesInMonth(transactions, m) / 100);
    }

    charts.spend = new Chart(canvas, {
      type: "line",
      data: {
        labels,
        datasets: [{
          label: "Expenses (RM)",
          data,
          borderColor: "#d43a41",
          backgroundColor: "rgba(179, 36, 43, 0.12)",
          fill: true,
          tension: 0.3,
          pointRadius: 4,
          pointBackgroundColor: "#d43a41",
        }],
      },
      options: baseOptions(),
    });
  }

  function renderCategoryChart(transactions) {
    const canvas = document.getElementById("dashboard-category-chart");
    if (!chartAvailable()) {
      showFallback("chart-cat-fallback", `
        <p class="empty-title">Chart unavailable offline</p>
        <p class="empty-text">Category totals are shown on the Financial Insights page.</p>`);
      return;
    }
    document.getElementById("chart-cat-fallback").classList.add("hidden");
    destroyChart("cat");

    const totals = {};
    transactions.filter((t) => t.type === "expense").forEach((t) => {
      totals[t.category] = (totals[t.category] || 0) + t.amount;
    });
    const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);

    if (entries.length === 0) {
      showFallback("chart-cat-fallback", `
        <p class="empty-title">No expenses yet</p>
        <p class="empty-text">Add expenses to see the breakdown by category.</p>`);
      return;
    }

    charts.cat = new Chart(canvas, {
      type: "doughnut",
      data: {
        labels: entries.map(([c]) => c),
        datasets: [{
          data: entries.map(([, sen]) => sen / 100),
          backgroundColor: CHART_COLORS,
          borderWidth: 1,
          borderColor: "#141416",
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "right", labels: { color: CHART_TEXT, boxWidth: 12 } },
        },
      },
    });
  }

  // ---------- Entry ----------
  function render() {
    const data = Storage.load();
    renderRecent(data.transactions);
    renderGoalsOverview(data.goals);
    renderIncomeExpenseChart(data.transactions);
    renderSpendingChart(data.transactions);
    renderCategoryChart(data.transactions);
  }

  document.addEventListener("DOMContentLoaded", () => {
    render();
    // Chart.js loads with `defer` and may finish after DOMContentLoaded — retry once.
    if (!chartAvailable()) {
      setTimeout(render, 600);
    }
  });

  return { render };
})();
