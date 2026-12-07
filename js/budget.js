/* ==========================================================================
   BAJET — budget.js
   Budget module (Phase 3).
   Monthly overall budget + per-category budgets, tracked against the
   expenses of a selected month. Budget usage = eligible expenses / limit.

   Data shape in Storage:
     budgets: { monthlyLimit (sen), categories: { "Food & Drinks": sen, ... } }
   Budgets are month-independent limits applied to whichever month is viewed.
   ========================================================================== */

const Budget = (() => {
  let viewMonth = null; // "YYYY-MM" currently being viewed

  function getViewMonth() {
    if (!viewMonth) viewMonth = BAJET.currentMonthKey();
    return viewMonth;
  }

  // ---------- Validation ----------
  function validLimit(raw) {
    const sen = BAJET.parseRM(raw);
    if (sen === null) {
      BAJET.showToast("Please enter a valid limit greater than zero.", "error");
      return null;
    }
    return sen;
  }

  // ---------- Events ----------
  function onSubmitMonthly(e) {
    e.preventDefault();
    const sen = validLimit(document.getElementById("budget-monthly-limit").value);
    if (sen === null) return;

    const data = Storage.load();
    data.budgets.monthlyLimit = sen;
    Storage.save(data);
    BAJET.showToast(`Monthly budget of ${BAJET.formatRM(sen)} saved.`);
    BAJET.notifyDataChanged();
  }

  function onDeleteMonthly() {
    BAJET.confirmDialog("Remove Monthly Budget", "The overall monthly budget will be removed. Your transactions are not affected.", () => {
      const data = Storage.load();
      data.budgets.monthlyLimit = 0;
      Storage.save(data);
      BAJET.showToast("Monthly budget removed.");
      BAJET.notifyDataChanged();
    });
  }

  function onSubmitCategory(e) {
    e.preventDefault();
    const category = document.getElementById("budget-category").value;
    const limitInput = document.getElementById("budget-category-limit");
    const sen = validLimit(limitInput.value);
    if (sen === null) return;

    const data = Storage.load();
    data.budgets.categories[category] = sen;
    Storage.save(data);
    BAJET.showToast(`${category} budget of ${BAJET.formatRM(sen)} saved.`);
    limitInput.value = "";
    BAJET.notifyDataChanged();
  }

  function onDeleteCategory(category) {
    BAJET.confirmDialog("Remove Category Budget", `The budget for "${category}" will be removed. Your transactions are not affected.`, () => {
      const data = Storage.load();
      delete data.budgets.categories[category];
      Storage.save(data);
      BAJET.showToast(`${category} budget removed.`);
      BAJET.notifyDataChanged();
    });
  }

  // ---------- Rendering ----------
  function progressBarHTML(usedSen, limitSen) {
    // Cap displayed width at 100%; percentage label caps at 999.
    const pctRaw = limitSen > 0 ? (usedSen / limitSen) * 100 : 0;
    const pct = Math.min(Math.round(pctRaw), 999);
    const width = Math.min(pctRaw, 100);
    const cls = pctRaw >= 100 ? "danger" : pctRaw >= 80 ? "warn" : "ok";
    return `
      <div class="progress-track">
        <div class="progress-fill ${cls}" style="width:${width}%"></div>
      </div>
      <div class="progress-meta">
        <span class="progress-pct ${cls}">${pct}% used</span>
        ${pctRaw >= 100
          ? `<span class="budget-warning danger">⚠ Over budget!</span>`
          : pctRaw >= 80
            ? `<span class="budget-warning warn">⚠ 80% of budget used</span>`
            : ""}
      </div>`;
  }

  function render() {
    const data = Storage.load();
    const month = getViewMonth();
    const transactions = data.transactions;

    // Month navigation label
    document.getElementById("budget-month-label").textContent = BAJET.monthLabel(month);

    // Keep category select filled
    const catSelect = document.getElementById("budget-category");
    const previous = catSelect.value;
    catSelect.innerHTML = BAJET.EXPENSE_CATEGORIES
      .map((c) => `<option value="${c}">${c}</option>`).join("");
    if (previous && BAJET.EXPENSE_CATEGORIES.includes(previous)) catSelect.value = previous;

    // ----- Overall monthly budget -----
    const monthlyLimit = data.budgets.monthlyLimit;
    const limitInput = document.getElementById("budget-monthly-limit");
    const deleteBtn = document.getElementById("budget-monthly-delete");

    if (monthlyLimit > 0) {
      limitInput.value = (monthlyLimit / 100).toFixed(2);
      deleteBtn.classList.remove("hidden");
    } else {
      limitInput.value = "";
      deleteBtn.classList.add("hidden");
    }

    const monthSpent = BAJET.expensesInMonth(transactions, month);
    const overall = document.getElementById("monthly-budget-progress");
    if (monthlyLimit > 0) {
      overall.innerHTML = `
        <div class="budget-summary">
          <div class="budget-summary-row">
            <span>Spent in ${BAJET.monthLabel(month)}</span>
            <strong>${BAJET.formatRM(monthSpent)}</strong>
          </div>
          <div class="budget-summary-row">
            <span>Remaining</span>
            <strong class="${monthSpent > monthlyLimit ? "amount-expense" : "amount-income"}">${BAJET.formatRM(monthlyLimit - monthSpent)}</strong>
          </div>
        </div>
        ${progressBarHTML(monthSpent, monthlyLimit)}`;
    } else {
      overall.innerHTML = `
        <div class="empty-state">
          <p class="empty-title">No monthly budget set</p>
          <p class="empty-text">Set an overall limit above to track your ${BAJET.monthLabel(month).toLowerCase()} spending.</p>
        </div>`;
    }

    // ----- Category budgets -----
    const list = document.getElementById("category-budget-list");
    const entries = Object.entries(data.budgets.categories);

    if (entries.length === 0) {
      list.innerHTML = `
        <div class="empty-state">
          <p class="empty-title">No category budgets yet</p>
          <p class="empty-text">Set a limit for a category above, e.g. Food & Drinks.</p>
        </div>`;
    } else {
      const rows = entries.map(([category, limit]) => {
        // Eligible expenses = expenses of the viewed month in this category.
        const spent = transactions
          .filter((t) => t.type === "expense" && t.category === category && t.date.startsWith(month))
          .reduce((sum, t) => sum + t.amount, 0);
        return `
          <div class="budget-item" data-category="${category}">
            <div class="budget-item-head">
              <strong>${category}</strong>
              <span>${BAJET.formatRM(spent)} / ${BAJET.formatRM(limit)}</span>
            </div>
            ${progressBarHTML(spent, limit)}
            <div class="budget-item-foot">
              <span>Remaining: ${BAJET.formatRM(limit - spent)}</span>
              <button class="btn btn-ghost btn-small" data-remove-budget="${category}">Remove</button>
            </div>
          </div>`;
      }).join("");
      list.innerHTML = rows;

      list.querySelectorAll("[data-remove-budget]").forEach((btn) => {
        btn.addEventListener("click", () => onDeleteCategory(btn.dataset.removeBudget));
      });
    }
  }

  // ---------- Init ----------
  function init() {
    document.getElementById("monthly-budget-form").addEventListener("submit", onSubmitMonthly);
    document.getElementById("budget-monthly-delete").addEventListener("click", onDeleteMonthly);
    document.getElementById("category-budget-form").addEventListener("submit", onSubmitCategory);

    document.getElementById("budget-prev-month").addEventListener("click", () => {
      viewMonth = BAJET.addMonths(getViewMonth(), -1);
      render();
    });
    document.getElementById("budget-next-month").addEventListener("click", () => {
      viewMonth = BAJET.addMonths(getViewMonth(), 1);
      render();
    });

    render();
  }

  document.addEventListener("DOMContentLoaded", init);

  return { render };
})();
