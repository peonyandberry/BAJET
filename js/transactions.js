/* ==========================================================================
   BAJET — transactions.js
   Transaction management module (Phase 2).
   Add / edit / delete income & expense transactions, search, and filtering.
   All amounts are integer sen; UI shows RM. Rendering is plain DOM string
   building — descriptions and notes are HTML-escaped before insertion.
   ========================================================================== */

const Transactions = (() => {
  let currentType = "expense"; // which form tab is active
  let editingId = null;        // transaction id currently being edited

  // ---------- HTML escaping ----------
  function escapeHTML(text) {
    const div = document.createElement("div");
    div.textContent = text == null ? "" : String(text);
    return div.innerHTML;
  }

  // ---------- Form category options ----------
  function fillCategorySelect() {
    const select = document.getElementById("tx-category");
    const categories = currentType === "income"
      ? BAJET.INCOME_CATEGORIES
      : BAJET.EXPENSE_CATEGORIES;
    select.innerHTML = categories
      .map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`)
      .join("");
  }

  function setType(type) {
    currentType = type;
    document.getElementById("type-expense").classList.toggle("active", type === "expense");
    document.getElementById("type-income").classList.toggle("active", type === "income");
    fillCategorySelect();
  }

  // ---------- Form validation ----------
  function validateForm() {
    const description = document.getElementById("tx-description").value.trim();
    const amountRaw = document.getElementById("tx-amount").value;
    const date = document.getElementById("tx-date").value;

    if (!description) {
      BAJET.showToast("Please enter a description.", "error");
      return null;
    }

    const amount = BAJET.parseRM(amountRaw);
    if (amount === null) {
      BAJET.showToast("Please enter a valid amount greater than zero.", "error");
      return null;
    }

    if (!date) {
      BAJET.showToast("Please choose a date.", "error");
      return null;
    }

    return {
      type: currentType,
      description,
      amount,           // integer sen
      category: document.getElementById("tx-category").value,
      date,             // YYYY-MM-DD
      notes: document.getElementById("tx-notes").value.trim(),
    };
  }

  // ---------- CRUD ----------
  function addTransaction(fields) {
    const data = Storage.load();
    data.transactions.push({
      id: Storage.generateId(),
      ...fields,
      createdAt: new Date().toISOString(),
    });
    return Storage.save(data);
  }

  function updateTransaction(id, fields) {
    const data = Storage.load();
    const tx = data.transactions.find((t) => t.id === id);
    if (!tx) return false;
    Object.assign(tx, fields);
    return Storage.save(data);
  }

  function deleteTransaction(id) {
    const data = Storage.load();
    data.transactions = data.transactions.filter((t) => t.id !== id);
    return Storage.save(data);
  }

  // ---------- Form events ----------
  function resetForm() {
    editingId = null;
    document.getElementById("tx-edit-id").value = "";
    document.getElementById("transaction-form").reset();
    document.getElementById("tx-date").value = todayISO();
    setType("expense");
    document.getElementById("tx-form-title").textContent = "Add Transaction";
    document.getElementById("tx-submit").textContent = "Add Transaction";
    document.getElementById("tx-cancel-edit").classList.add("hidden");
  }

  function todayISO() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function startEdit(id) {
    const data = Storage.load();
    const tx = data.transactions.find((t) => t.id === id);
    if (!tx) return;

    editingId = id;
    setType(tx.type);
    document.getElementById("tx-edit-id").value = tx.id;
    document.getElementById("tx-description").value = tx.description;
    document.getElementById("tx-amount").value = (tx.amount / 100).toFixed(2);
    document.getElementById("tx-category").value = tx.category;
    document.getElementById("tx-date").value = tx.date;
    document.getElementById("tx-notes").value = tx.notes || "";
    document.getElementById("tx-form-title").textContent = "Edit Transaction";
    document.getElementById("tx-submit").textContent = "Save Changes";
    document.getElementById("tx-cancel-edit").classList.remove("hidden");

    // Bring the form into view so the user sees the edit mode.
    document.getElementById("transaction-form").scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function onSubmit(event) {
    event.preventDefault();
    const fields = validateForm();
    if (!fields) return;

    let ok;
    if (editingId) {
      ok = updateTransaction(editingId, fields);
      BAJET.showToast(ok ? "Transaction updated." : "Could not save changes.", ok ? "success" : "error");
    } else {
      ok = addTransaction(fields);
      BAJET.showToast(ok ? `${fields.type === "income" ? "Income" : "Expense"} of ${BAJET.formatRM(fields.amount)} added.` : "Could not save transaction.", ok ? "success" : "error");
    }

    if (ok) {
      resetForm();
      BAJET.notifyDataChanged();
    }
  }

  function onDelete(id) {
    BAJET.confirmDialog(
      "Delete Transaction",
      "This transaction will be permanently removed. This action cannot be undone.",
      () => {
        const ok = deleteTransaction(id);
        BAJET.showToast(ok ? "Transaction deleted." : "Could not delete transaction.", ok ? "success" : "error");
        if (ok) {
          if (editingId === id) resetForm();
          BAJET.notifyDataChanged();
        }
      }
    );
  }

  // ---------- Filtering ----------
  function getFilters() {
    return {
      search: document.getElementById("filter-search").value.trim().toLowerCase(),
      type: document.getElementById("filter-type").value,
      category: document.getElementById("filter-category").value,
      dateFrom: document.getElementById("filter-date-from").value,
      dateTo: document.getElementById("filter-date-to").value,
    };
  }

  function applyFilters(transactions, filters) {
    return transactions.filter((t) => {
      if (filters.type && t.type !== filters.type) return false;
      if (filters.category && t.category !== filters.category) return false;
      if (filters.dateFrom && t.date < filters.dateFrom) return false;
      if (filters.dateTo && t.date > filters.dateTo) return false;
      if (filters.search) {
        const haystack = (t.description + " " + (t.notes || "")).toLowerCase();
        if (!haystack.includes(filters.search)) return false;
      }
      return true;
    });
  }

  function clearFilters() {
    document.getElementById("filter-search").value = "";
    document.getElementById("filter-type").value = "";
    document.getElementById("filter-category").value = "";
    document.getElementById("filter-date-from").value = "";
    document.getElementById("filter-date-to").value = "";
    render();
  }

  // ---------- Rendering ----------
  function formatDisplayDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${d} ${months[m - 1]} ${y}`;
  }

  function render() {
    // Keep filter category list in sync with the type filter (income vs expense categories).
    const typeFilter = document.getElementById("filter-type").value;
    const catFilter = document.getElementById("filter-category");
    const cats = typeFilter === "income" ? BAJET.INCOME_CATEGORIES
      : typeFilter === "expense" ? BAJET.EXPENSE_CATEGORIES
      : [...BAJET.INCOME_CATEGORIES, ...BAJET.EXPENSE_CATEGORIES];
    const previous = catFilter.value;
    catFilter.innerHTML = `<option value="">All categories</option>` +
      cats.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join("");
    catFilter.value = previous; // preserve selection when still valid

    const data = Storage.load();
    const filters = getFilters();
    const visible = applyFilters(data.transactions, filters)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

    const container = document.getElementById("transaction-list");

    if (data.transactions.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <p class="empty-title">No transactions yet</p>
          <p class="empty-text">Use the form above to add your first income or expense.</p>
        </div>`;
      return;
    }

    if (visible.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <p class="empty-title">No matching transactions</p>
          <p class="empty-text">Try changing your search or filters, or clear them.</p>
        </div>`;
      return;
    }

    const rows = visible.map((t) => `
      <tr>
        <td>${formatDisplayDate(t.date)}</td>
        <td>
          <div class="tx-desc">${escapeHTML(t.description)}</div>
          ${t.notes ? `<div class="tx-notes">${escapeHTML(t.notes)}</div>` : ""}
        </td>
        <td><span class="badge ${t.type === "income" ? "badge-income" : "badge-expense"}">${t.type === "income" ? "Income" : "Expense"}</span></td>
        <td>${escapeHTML(t.category)}</td>
        <td class="tx-amount ${t.type === "income" ? "amount-income" : "amount-expense"}">${t.type === "income" ? "+" : "-"}${BAJET.formatRM(t.amount)}</td>
        <td class="tx-actions">
          <button class="icon-action edit" data-edit="${t.id}" title="Edit" aria-label="Edit transaction">✏️</button>
          <button class="icon-action delete" data-delete="${t.id}" title="Delete" aria-label="Delete transaction">🗑️</button>
        </td>
      </tr>
    `).join("");

    container.innerHTML = `
      <table class="tx-table">
        <thead>
          <tr>
            <th>Date</th><th>Description</th><th>Type</th><th>Category</th><th>Amount</th><th></th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;

    // Wire row action buttons.
    container.querySelectorAll("[data-edit]").forEach((btn) => {
      btn.addEventListener("click", () => startEdit(btn.dataset.edit));
    });
    container.querySelectorAll("[data-delete]").forEach((btn) => {
      btn.addEventListener("click", () => onDelete(btn.dataset.delete));
    });
  }

  // ---------- Init ----------
  function init() {
    fillCategorySelect();
    document.getElementById("tx-date").value = todayISO();

    document.getElementById("transaction-form").addEventListener("submit", onSubmit);
    document.getElementById("tx-cancel-edit").addEventListener("click", resetForm);

    document.getElementById("type-expense").addEventListener("click", () => setType("expense"));
    document.getElementById("type-income").addEventListener("click", () => setType("income"));

    document.getElementById("filter-search").addEventListener("input", render);
    document.getElementById("filter-type").addEventListener("change", render);
    document.getElementById("filter-category").addEventListener("change", render);
    document.getElementById("filter-date-from").addEventListener("change", render);
    document.getElementById("filter-date-to").addEventListener("change", render);
    document.getElementById("filter-clear").addEventListener("click", clearFilters);

    render();
  }

  document.addEventListener("DOMContentLoaded", init);

  return { render };
})();
