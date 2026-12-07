/* ==========================================================================
   BAJET — recurring.js
   Recurring expenses module (Phase 3).
   Schedules create real expense transactions on demand. Each schedule
   stores `lastGenerated` (the date of the last occurrence it created);
   a schedule can only ever generate its CURRENT next occurrence once,
   because generating advances nextDate — so duplicates are impossible
   even if the button is pressed repeatedly.

   Data shape in Storage:
     recurring: [{ id, description, amount (sen), category,
                   frequency: "weekly"|"monthly", nextDate, lastGenerated,
                   paused }]
   ========================================================================== */

const Recurring = (() => {
  let editingId = null;

  function escapeHTML(text) {
    const div = document.createElement("div");
    div.textContent = text == null ? "" : String(text);
    return div.innerHTML;
  }

  // ---------- Validation ----------
  function validateSchedule() {
    const description = document.getElementById("recur-description").value.trim();
    const amount = BAJET.parseRM(document.getElementById("recur-amount").value);
    const category = document.getElementById("recur-category").value;
    const frequency = document.getElementById("recur-frequency").value;
    const nextDate = document.getElementById("recur-next-date").value;

    if (!description) {
      BAJET.showToast("Please enter a description.", "error");
      return null;
    }
    if (amount === null) {
      BAJET.showToast("Please enter a valid amount greater than zero.", "error");
      return null;
    }
    if (!nextDate) {
      BAJET.showToast("Please choose the next due date.", "error");
      return null;
    }
    return { description, amount, category, frequency, nextDate };
  }

  // ---------- CRUD ----------
  function addSchedule(fields) {
    const data = Storage.load();
    data.recurring.push({
      id: Storage.generateId(),
      paused: false,
      lastGenerated: null,
      ...fields,
      createdAt: new Date().toISOString(),
    });
    return Storage.save(data);
  }

  function updateSchedule(id, fields) {
    const data = Storage.load();
    const item = data.recurring.find((r) => r.id === id);
    if (!item) return false;
    Object.assign(item, fields);
    return Storage.save(data);
  }

  function deleteSchedule(id) {
    const data = Storage.load();
    data.recurring = data.recurring.filter((r) => r.id !== id);
    return Storage.save(data);
  }

  function togglePaused(id) {
    const data = Storage.load();
    const item = data.recurring.find((r) => r.id === id);
    if (!item) return false;
    item.paused = !item.paused;
    return Storage.save(data);
  }

  // ---------- Generation ----------
  // Creates one expense transaction for the schedule's current nextDate,
  // then advances nextDate. Pressing "Generate" twice can never create a
  // duplicate because the occurrence date has already moved on.
  function generate(id) {
    const data = Storage.load();
    const item = data.recurring.find((r) => r.id === id);
    if (!item) return { ok: false, message: "Schedule not found." };
    if (item.paused) return { ok: false, message: "This schedule is paused." };

    const generatedDate = item.nextDate; // occurrence being billed now
    data.transactions.push({
      id: Storage.generateId(),
      type: "expense",
      description: item.description,
      amount: item.amount,
      category: item.category,
      date: generatedDate,
      notes: `Recurring (${item.frequency}) — generated from schedule`,
      createdAt: new Date().toISOString(),
    });

    item.lastGenerated = generatedDate;
    item.nextDate = BAJET.nextOccurrence(generatedDate, item.frequency);
    Storage.save(data);
    return { ok: true, date: generatedDate };
  }

  // ---------- Form handling ----------
  function resetForm() {
    editingId = null;
    document.getElementById("recur-edit-id").value = "";
    document.getElementById("recurring-form").reset();
    document.getElementById("recur-next-date").value = BAJET.todayISO();
    document.getElementById("recur-form-title").textContent = "Add Recurring Expense";
    document.getElementById("recur-submit").textContent = "Add Schedule";
    document.getElementById("recur-cancel-edit").classList.add("hidden");
  }

  function startEdit(id) {
    const data = Storage.load();
    const item = data.recurring.find((r) => r.id === id);
    if (!item) return;
    editingId = id;
    document.getElementById("recur-edit-id").value = id;
    document.getElementById("recur-description").value = item.description;
    document.getElementById("recur-amount").value = (item.amount / 100).toFixed(2);
    document.getElementById("recur-category").value = item.category;
    document.getElementById("recur-frequency").value = item.frequency;
    document.getElementById("recur-next-date").value = item.nextDate;
    document.getElementById("recur-form-title").textContent = "Edit Recurring Expense";
    document.getElementById("recur-submit").textContent = "Save Changes";
    document.getElementById("recur-cancel-edit").classList.remove("hidden");
    document.getElementById("recurring-form").scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function onSubmit(e) {
    e.preventDefault();
    const fields = validateSchedule();
    if (!fields) return;

    let ok;
    if (editingId) {
      ok = updateSchedule(editingId, fields);
      BAJET.showToast(ok ? "Schedule updated." : "Could not update schedule.", ok ? "success" : "error");
    } else {
      ok = addSchedule(fields);
      BAJET.showToast(ok ? "Recurring expense added." : "Could not add schedule.", ok ? "success" : "error");
    }
    if (ok) {
      resetForm();
      BAJET.notifyDataChanged();
    }
  }

  function onDelete(id) {
    BAJET.confirmDialog("Delete Recurring Schedule", "Future occurrences will no longer be generated. Previously generated transactions are kept.", () => {
      const ok = deleteSchedule(id);
      BAJET.showToast(ok ? "Schedule deleted." : "Could not delete schedule.", ok ? "success" : "error");
      if (ok) {
        if (editingId === id) resetForm();
        BAJET.notifyDataChanged();
      }
    });
  }

  function onGenerate(id) {
    const result = generate(id);
    if (result.ok) {
      BAJET.showToast(`Expense for ${result.date} generated.`);
      BAJET.notifyDataChanged();
    } else {
      BAJET.showToast(result.message, "error");
    }
  }

  // ---------- Rendering ----------
  function formatDisplayDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${d} ${months[m - 1]} ${y}`;
  }

  function render() {
    const data = Storage.load();
    const container = document.getElementById("recurring-list");
    const today = BAJET.todayISO();

    if (data.recurring.length === 0) {
      container.innerHTML = `
        <div class="card">
          <div class="empty-state">
            <p class="empty-title">No recurring expenses yet</p>
            <p class="empty-text">Add schedules above for regular payments like rent, bills or subscriptions.</p>
          </div>
        </div>`;
      return;
    }

    // Due first, paused last.
    const sorted = [...data.recurring].sort((a, b) => {
      if (a.paused !== b.paused) return a.paused ? 1 : -1;
      return a.nextDate.localeCompare(b.nextDate);
    });

    container.innerHTML = sorted.map((item) => {
      const due = item.nextDate <= today && !item.paused;
      return `
        <div class="card recurring-card" data-recurring="${item.id}">
          <div class="recurring-head">
            <div>
              <h3 class="recurring-name">
                ${escapeHTML(item.description)}
                ${item.paused ? '<span class="recurring-badge paused">Paused</span>' : due ? '<span class="recurring-badge due">Due</span>' : ""}
              </h3>
              <p class="recurring-meta">
                ${BAJET.formatRM(item.amount)} · ${escapeHTML(item.category)} · ${item.frequency === "weekly" ? "Every week" : "Every month"}
              </p>
              <p class="recurring-next">
                ${item.paused ? "Paused — will not generate" : `Next: ${formatDisplayDate(item.nextDate)}`}
                ${item.lastGenerated ? ` · Last generated: ${formatDisplayDate(item.lastGenerated)}` : ""}
              </p>
            </div>
            <div class="recurring-actions">
              <button class="btn btn-primary btn-small" data-generate="${item.id}" ${item.paused ? "disabled" : ""}>Generate Now</button>
              <button class="icon-action edit" data-edit-recurring="${item.id}" title="Edit schedule" aria-label="Edit schedule">✏️</button>
              <button class="icon-action" data-pause-recurring="${item.id}" title="${item.paused ? "Resume" : "Pause"}" aria-label="${item.paused ? "Resume schedule" : "Pause schedule"}">${item.paused ? "▶️" : "⏸️"}</button>
              <button class="icon-action delete" data-delete-recurring="${item.id}" title="Delete schedule" aria-label="Delete schedule">🗑️</button>
            </div>
          </div>
        </div>`;
    }).join("");

    // Wire actions
    container.querySelectorAll("[data-generate]").forEach((btn) =>
      btn.addEventListener("click", () => onGenerate(btn.dataset.generate)));
    container.querySelectorAll("[data-edit-recurring]").forEach((btn) =>
      btn.addEventListener("click", () => startEdit(btn.dataset.editRecurring)));
    container.querySelectorAll("[data-pause-recurring]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const ok = togglePaused(btn.dataset.pauseRecurring);
        if (ok) BAJET.notifyDataChanged();
      }));
    container.querySelectorAll("[data-delete-recurring]").forEach((btn) =>
      btn.addEventListener("click", () => onDelete(btn.dataset.deleteRecurring)));
  }

  // ---------- Init ----------
  function init() {
    document.getElementById("recur-category").innerHTML = BAJET.EXPENSE_CATEGORIES
      .map((c) => `<option value="${c}">${c}</option>`).join("");
    document.getElementById("recur-next-date").value = BAJET.todayISO();
    document.getElementById("recurring-form").addEventListener("submit", onSubmit);
    document.getElementById("recur-cancel-edit").addEventListener("click", resetForm);
    render();
  }

  document.addEventListener("DOMContentLoaded", init);

  return { render };
})();
