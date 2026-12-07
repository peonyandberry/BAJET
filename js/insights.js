/* ==========================================================================
   BAJET — insights.js
   Financial insights (Phase 4).
   Monthly income/expenses, highest spending category, average daily
   expense, previous-month comparison, savings progress, and simple
   rule-based observations. All figures respect the selected month and
   hide or soften themselves when there is not enough data.
   ========================================================================== */

const Insights = (() => {
  let viewMonth = null;

  function getViewMonth() {
    if (!viewMonth) viewMonth = BAJET.currentMonthKey();
    return viewMonth;
  }

  function escapeHTML(text) {
    const div = document.createElement("div");
    div.textContent = text == null ? "" : String(text);
    return div.innerHTML;
  }

  // ---------- Calculations ----------
  function incomeInMonth(transactions, month) {
    return transactions
      .filter((t) => t.type === "income" && t.date.startsWith(month))
      .reduce((sum, t) => sum + t.amount, 0);
  }

  function expensesByCategory(transactions, month) {
    const totals = {};
    transactions
      .filter((t) => t.type === "expense" && t.date.startsWith(month))
      .forEach((t) => {
        totals[t.category] = (totals[t.category] || 0) + t.amount;
      });
    return totals;
  }

  // Average daily expense over the days of the month that have passed
  // (for the current month) or the full month length (past months).
  function avgDailyExpense(transactions, month, totalExpenseSen) {
    if (totalExpenseSen <= 0) return null;
    const today = BAJET.todayISO();
    const currentMonth = BAJET.currentMonthKey();
    let days;
    if (month === currentMonth) {
      const dayOfMonth = Number(today.slice(8, 10));
      days = dayOfMonth; // only count days that have actually passed
    } else {
      const [y, m] = month.split("-").map(Number);
      days = new Date(y, m, 0).getDate(); // full length of a past/future month
    }
    if (days <= 0) return null;
    return Math.round(totalExpenseSen / days);
  }

  // ---------- Observations ----------
  function buildObservations(ctx) {
    const notes = [];
    const { income, expenses, topCategory, topAmount, prevExpenses, month, savings } = ctx;

    if (income === 0 && expenses === 0) {
      return ["No transactions recorded for this month yet. Add income or expenses to see observations."];
    }

    if (expenses > income && income > 0) {
      notes.push(`⚠ You spent more than you earned this month by ${BAJET.formatRM(expenses - income)}. Consider trimming discretionary categories.`);
    } else if (income > 0 && expenses === 0) {
      notes.push("You have recorded income but no expenses this month. Good start — track your spending to get fuller insights.");
    } else if (income > expenses && expenses > 0) {
      notes.push(`✓ You are within your income this month, with ${BAJET.formatRM(income - expenses)} left over.`);
    }

    if (topCategory && expenses > 0) {
      const share = Math.round((topAmount / expenses) * 100);
      notes.push(`${topCategory} is your largest spending category at ${BAJET.formatRM(topAmount)} (${share}% of expenses).`);
    }

    if (prevExpenses > 0 && expenses > 0) {
      if (expenses > prevExpenses) {
        const diff = expenses - prevExpenses;
        const pct = Math.round((diff / prevExpenses) * 100);
        notes.push(`You spent ${BAJET.formatRM(diff)} (${pct}%) more than last month.`);
      } else if (expenses < prevExpenses) {
        const diff = prevExpenses - expenses;
        const pct = Math.round((diff / prevExpenses) * 100);
        notes.push(`You spent ${BAJET.formatRM(diff)} (${pct}%) less than last month. Keep it up!`);
      } else {
        notes.push("Your spending matches last month exactly.");
      }
    }

    if (savings.totalTarget > 0) {
      const pct = Math.min(Math.round((savings.totalSaved / savings.totalTarget) * 100), 999);
      notes.push(`Savings goals are ${pct}% funded overall (${BAJET.formatRM(savings.totalSaved)} of ${BAJET.formatRM(savings.totalTarget)}).`);
      if (savings.completed > 0) {
        notes.push(`✓ ${savings.completed} savings goal${savings.completed > 1 ? "s" : ""} reached ${savings.completed > 1 ? "their" : "its"} target. Well done!`);
      }
    }

    if (notes.length === 0) {
      notes.push("Not enough data for meaningful observations this month yet.");
    }
    return notes;
  }

  // ---------- Rendering ----------
  function render() {
    const data = Storage.load();
    const month = getViewMonth();
    const transactions = data.transactions;

    document.getElementById("insights-month-label").textContent = BAJET.monthLabel(month);

    const income = incomeInMonth(transactions, month);
    const expenses = BAJET.expensesInMonth(transactions, month);

    document.getElementById("insights-income").textContent = BAJET.formatRM(income);
    document.getElementById("insights-expenses").textContent = BAJET.formatRM(expenses);

    // Average daily expense
    const avg = avgDailyExpense(transactions, month, expenses);
    const avgEl = document.getElementById("insights-avg-daily");
    const avgHint = document.getElementById("insights-avg-daily-hint");
    if (avg === null) {
      avgEl.textContent = "—";
      avgHint.textContent = "No expenses recorded this month.";
    } else {
      avgEl.textContent = BAJET.formatRM(avg);
      avgHint.textContent = month === BAJET.currentMonthKey()
        ? "Based on days passed this month"
        : "Based on the full month";
    }

    // Highest spending category
    const topContainer = document.getElementById("insights-top-category");
    const catTotals = expensesByCategory(transactions, month);
    const catEntries = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
    if (catEntries.length === 0) {
      topContainer.innerHTML = `
        <div class="empty-state">
          <p class="empty-title">No expenses this month</p>
          <p class="empty-text">The highest spending category will appear here once expenses exist.</p>
        </div>`;
    } else {
      const [topCat, topSen] = catEntries[0];
      const share = Math.round((topSen / expenses) * 100);
      topContainer.innerHTML = `
        <div class="insight-big">${escapeHTML(topCat)}</div>
        <p class="insight-sub">${BAJET.formatRM(topSen)} · ${share}% of this month's expenses</p>
        <div class="insight-mini-list">
          ${catEntries.map(([c, s]) => `
            <div class="insight-mini-row">
              <span>${escapeHTML(c)}</span>
              <span>${BAJET.formatRM(s)}</span>
            </div>`).join("")}
        </div>`;
    }

    // Comparison with previous month
    const prevMonth = BAJET.addMonths(month, -1);
    const prevExpenses = BAJET.expensesInMonth(transactions, prevMonth);
    const prevIncome = incomeInMonth(transactions, prevMonth);
    const cmpContainer = document.getElementById("insights-comparison");
    if (expenses === 0 && prevExpenses === 0) {
      cmpContainer.innerHTML = `
        <div class="empty-state">
          <p class="empty-title">Nothing to compare yet</p>
          <p class="empty-text">Record expenses in this month and the previous one to see a comparison.</p>
        </div>`;
    } else {
      const arrow = expenses > prevExpenses ? "▲" : expenses < prevExpenses ? "▼" : "—";
      const cls = expenses > prevExpenses ? "amount-expense" : expenses < prevExpenses ? "amount-income" : "";
      let diffLine;
      if (prevExpenses === 0 && expenses > 0) {
        diffLine = `<p class="insight-sub">${BAJET.monthLabel(prevMonth)} had no recorded expenses.</p>`;
      } else {
        const diff = Math.abs(expenses - prevExpenses);
        const pct = prevExpenses > 0 ? Math.round((diff / prevExpenses) * 100) : 0;
        diffLine = `<p class="insight-sub">${arrow} ${BAJET.formatRM(diff)} (${pct}%) ${expenses > prevExpenses ? "more" : expenses < prevExpenses ? "less" : "the same"} than ${BAJET.monthLabel(prevMonth)}</p>`;
      }
      cmpContainer.innerHTML = `
        <div class="insight-compare">
          <div class="insight-compare-col">
            <p class="stat-label">${BAJET.monthLabel(month)}</p>
            <p class="stat-value">${BAJET.formatRM(expenses)}</p>
          </div>
          <div class="insight-compare-col">
            <p class="stat-label">${BAJET.monthLabel(prevMonth)}</p>
            <p class="stat-value">${BAJET.formatRM(prevExpenses)}</p>
          </div>
        </div>
        ${diffLine}
        <div class="insight-mini-row">
          <span>Income: ${BAJET.monthLabel(month)}</span>
          <span>${BAJET.formatRM(income)}</span>
        </div>
        <div class="insight-mini-row">
          <span>Income: ${BAJET.monthLabel(prevMonth)}</span>
          <span>${BAJET.formatRM(prevIncome)}</span>
        </div>`;
    }

    // Savings progress
    const savingsContainer = document.getElementById("insights-savings");
    if (data.goals.length === 0) {
      savingsContainer.innerHTML = `
        <div class="empty-state">
          <p class="empty-title">No savings goals</p>
          <p class="empty-text">Create goals on the Savings Goals page to track progress here.</p>
        </div>`;
    } else {
      const totalSaved = data.goals.reduce((s, g) => s + g.saved, 0);
      const totalTarget = data.goals.reduce((s, g) => s + g.target, 0);
      const completed = data.goals.filter((g) => g.saved >= g.target).length;
      const pct = totalTarget > 0 ? Math.min(Math.round((totalSaved / totalTarget) * 100), 999) : 0;
      savingsContainer.innerHTML = `
        <div class="insight-big">${pct}%</div>
        <p class="insight-sub">${BAJET.formatRM(totalSaved)} saved of ${BAJET.formatRM(totalTarget)} across ${data.goals.length} goal${data.goals.length > 1 ? "s" : ""} · ${completed} completed</p>
        ${data.goals.map((g) => {
          const gp = g.target > 0 ? Math.min(Math.round((g.saved / g.target) * 100), 999) : 0;
          const width = g.target > 0 ? Math.min((g.saved / g.target) * 100, 100) : 0;
          return `
            <div class="dash-goal">
              <div class="dash-goal-head">
                <span>${escapeHTML(g.name)}</span>
                <span>${gp}%</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill ${g.saved >= g.target ? "complete" : "ok"}" style="width:${width}%"></div>
              </div>
            </div>`;
        }).join("")}`;
    }

    // Observations
    const obsContainer = document.getElementById("insights-observations");
    const savings = {
      totalSaved: data.goals.reduce((s, g) => s + g.saved, 0),
      totalTarget: data.goals.reduce((s, g) => s + g.target, 0),
      completed: data.goals.filter((g) => g.saved >= g.target).length,
    };
    const notes = buildObservations({
      income, expenses,
      topCategory: catEntries.length ? catEntries[0][0] : null,
      topAmount: catEntries.length ? catEntries[0][1] : 0,
      prevExpenses, month, savings,
    });
    obsContainer.innerHTML = `<ul class="observation-list">${notes.map((n) => `<li>${n}</li>`).join("")}</ul>`;
  }

  // ---------- Init ----------
  function init() {
    document.getElementById("insights-prev-month").addEventListener("click", () => {
      viewMonth = BAJET.addMonths(getViewMonth(), -1);
      render();
    });
    document.getElementById("insights-next-month").addEventListener("click", () => {
      viewMonth = BAJET.addMonths(getViewMonth(), 1);
      render();
    });
    render();
  }

  document.addEventListener("DOMContentLoaded", init);

  return { render };
})();
