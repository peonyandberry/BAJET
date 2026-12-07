/* ==========================================================================
   BAJET — app.js
   Entry point. Wires up navigation, shared helpers, and the Phase 1
   dashboard. Feature modules (transactions, budgets, ...) attach to the
   global BAJET namespace in their own files.
   ========================================================================== */

const BAJET = (() => {
  // Shared constants used across all modules.
  const INCOME_CATEGORIES = ["Allowance", "Salary", "Freelance", "Scholarship", "Other Income"];
  const EXPENSE_CATEGORIES = [
    "Food & Drinks", "Transportation", "Education", "Shopping",
    "Entertainment", "Bills & Utilities", "Health", "Others",
  ];

  // ---------- Currency helpers ----------
  // Money is kept as integer sen internally. Convert only for display/input.

  // Format integer sen -> "RM 1,234.56"
  function formatRM(sen) {
    const value = sen / 100;
    return "RM " + value.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // "12.34" or "12" -> 1234 sen. Returns null for invalid/negative input.
  function parseRM(text) {
    const trimmed = String(text).trim().replace("RM", "").replace(/,/g, "");
    const value = Number(trimmed);
    if (!isFinite(value) || value <= 0) return null;
    // Round to 2 decimal places, expressed in sen as an integer.
    return Math.round(value * 100);
  }

  // ---------- Totals ----------
  function totalIncome(transactions) {
    return transactions
      .filter((t) => t.type === "income")
      .reduce((sum, t) => sum + t.amount, 0);
  }

  function totalExpenses(transactions) {
    return transactions
      .filter((t) => t.type === "expense")
      .reduce((sum, t) => sum + t.amount, 0);
  }

  // Sum of expense amounts in a "YYYY-MM" month (used by budgets & insights).
  function expensesInMonth(transactions, yearMonth) {
    return transactions
      .filter((t) => t.type === "expense" && t.date.startsWith(yearMonth))
      .reduce((sum, t) => sum + t.amount, 0);
  }

  // ---------- Date helpers ----------
  const MONTH_NAMES = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];

  // "2026-12-07" -> "2026-12"
  function monthKey(isoDate) {
    return isoDate.slice(0, 7);
  }

  // Current month as "YYYY-MM"
  function currentMonthKey() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  }

  // "2026-12" -> "December 2026"
  function monthLabel(yearMonth) {
    const [y, m] = yearMonth.split("-").map(Number);
    return `${MONTH_NAMES[m - 1]} ${y}`;
  }

  // Add months to a "YYYY-MM" key. day clamp: 0 = last day, or 1..31 clamped.
  function addMonths(yearMonth, delta) {
    let [y, m] = yearMonth.split("-").map(Number);
    const total = (y * 12 + (m - 1)) + delta;
    y = Math.floor(total / 12);
    m = (total % 12 + 12) % 12 + 1;
    return `${y}-${String(m).padStart(2, "0")}`;
  }

  // Next date after `iso` with weekly or monthly frequency.
  // Monthly handles short months by clamping to the last day (Jan 31 -> Feb 28).
  function nextOccurrence(isoDate, frequency) {
    const [y, m, d] = isoDate.split("-").map(Number);
    const lastDay = (yy, mm) => new Date(yy, mm, 0).getDate();
    let ny = y, nm = m, nd = d;

    if (frequency === "weekly") {
      const date = new Date(y, m - 1, d);
      date.setDate(date.getDate() + 7);
      ny = date.getFullYear(); nm = date.getMonth() + 1; nd = date.getDate();
    } else {
      // monthly: keep the day, clamp to month length
      nm = m + 1;
      if (nm > 12) { nm = 1; ny = y + 1; }
      nd = Math.min(d, lastDay(ny, nm));
    }
    const pad = (n) => String(n).padStart(2, "0");
    return `${ny}-${pad(nm)}-${pad(nd)}`;
  }

  function todayISO() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  // ---------- Cross-module refresh ----------
  // Any data change dispatches this event so every open page re-renders.
  function notifyDataChanged() {
    document.dispatchEvent(new CustomEvent("bajet:data-changed"));
  }

  // ---------- Toast messages ----------
  let toastTimer = null;

  function showToast(message, type = "success") {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.className = "toast show " + type;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.className = "toast";
    }, 3000);
  }

  // ---------- Confirmation dialog ----------
  // Shows a modal and runs onConfirm only when the user presses the confirm button.
  let confirmAction = null;

  function confirmDialog(title, message, onConfirm) {
    document.getElementById("confirm-title").textContent = title;
    document.getElementById("confirm-message").textContent = message;
    document.getElementById("confirm-backdrop").classList.remove("hidden");
    confirmAction = onConfirm;
  }

  function initConfirmDialog() {
    const backdrop = document.getElementById("confirm-backdrop");
    const close = () => {
      backdrop.classList.add("hidden");
      confirmAction = null;
    };
    document.getElementById("confirm-ok").addEventListener("click", () => {
      const action = confirmAction;
      close();
      if (action) action();
    });
    document.getElementById("confirm-cancel").addEventListener("click", close);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) close();
    });
  }

  // ---------- Navigation ----------
  function initNavigation() {
    const navItems = document.querySelectorAll(".nav-item");
    const pages = document.querySelectorAll(".page");
    const sidebar = document.getElementById("sidebar");
    const backdrop = document.getElementById("sidebar-backdrop");
    const toggle = document.getElementById("sidebar-toggle");

    function closeSidebar() {
      sidebar.classList.remove("open");
    }

    navItems.forEach((item) => {
      item.addEventListener("click", () => {
        const target = item.dataset.page;

        navItems.forEach((n) => n.classList.remove("active"));
        item.classList.add("active");

        pages.forEach((page) => {
          page.classList.toggle("active", page.id === "page-" + target);
        });

        closeSidebar();
      });
    });

    // Mobile sidebar open/close.
    toggle.addEventListener("click", () => sidebar.classList.toggle("open"));
    backdrop.addEventListener("click", closeSidebar);
  }

  // ---------- Dashboard ----------
  function renderDashboard() {
    const data = Storage.load();
    const transactions = data.transactions;

    const income = totalIncome(transactions);
    const expenses = totalExpenses(transactions);
    const balance = income - expenses;

    document.getElementById("stat-total-income").textContent = formatRM(income);
    document.getElementById("stat-total-expenses").textContent = formatRM(expenses);
    document.getElementById("stat-total-balance").textContent = formatRM(balance);

    // Monthly budget card uses the CURRENT month's spending only.
    const budgetEl = document.getElementById("stat-monthly-budget");
    const monthlyLimit = data.budgets.monthlyLimit;
    if (monthlyLimit > 0) {
      const used = expensesInMonth(transactions, currentMonthKey());
      const remaining = monthlyLimit - used;
      let pct = Math.round((used / monthlyLimit) * 100);
      pct = Math.min(pct, 999); // cap display at 999%
      const warn = used >= monthlyLimit ? " ⚠ Over budget" : used >= monthlyLimit * 0.8 ? " ⚠ 80% used" : "";
      budgetEl.textContent = formatRM(remaining) + " left" + (warn ? "" : "");
      budgetEl.title = `${pct}% of monthly budget used`;
    } else {
      budgetEl.textContent = "Not set";
      budgetEl.title = "";
    }
  }

  // ---------- Init ----------
  function init() {
    initNavigation();
    initConfirmDialog();
    renderDashboard();

    // Re-render every page when any module changes stored data.
    document.addEventListener("bajet:data-changed", () => {
      renderDashboard();
      if (typeof Transactions !== "undefined" && Transactions.render) Transactions.render();
      if (typeof Budget !== "undefined" && Budget.render) Budget.render();
      if (typeof Savings !== "undefined" && Savings.render) Savings.render();
      if (typeof Recurring !== "undefined" && Recurring.render) Recurring.render();
      if (typeof Insights !== "undefined" && Insights.render) Insights.render();
      if (typeof Dashboard !== "undefined" && Dashboard.render) Dashboard.render();
    });
  }

  document.addEventListener("DOMContentLoaded", init);

  // Public API shared by all modules.
  return {
    INCOME_CATEGORIES,
    EXPENSE_CATEGORIES,
    formatRM,
    parseRM,
    totalIncome,
    totalExpenses,
    expensesInMonth,
    monthKey,
    currentMonthKey,
    monthLabel,
    addMonths,
    nextOccurrence,
    todayISO,
    notifyDataChanged,
    showToast,
    confirmDialog,
    renderDashboard,
  };
})();
