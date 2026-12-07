/* ==========================================================================
   BAJET — savings.js
   Savings goals module (Phase 3).
   Goals hold their own saved balance. Contributions move money into the
   goal's `saved` field only — they are NOT transactions, so they never
   affect income, expenses, or budget usage.

   Data shape in Storage:
     goals: [{ id, name, target (sen), saved (sen), createdAt }]
   ========================================================================== */

const Savings = (() => {
  let editingId = null;

  // ---------- Validation ----------
  function validateGoal() {
    const name = document.getElementById("goal-name").value.trim();
    const target = BAJET.parseRM(document.getElementById("goal-target").value);
    if (!name) {
      BAJET.showToast("Please enter a goal name.", "error");
      return null;
    }
    if (target === null) {
      BAJET.showToast("Please enter a valid target amount greater than zero.", "error");
      return null;
    }
    return { name, target };
  }

  function validateContribution() {
    const sen = BAJET.parseRM(document.getElementById("contrib-amount").value);
    if (sen === null) {
      BAJET.showToast("Please enter a valid contribution amount greater than zero.", "error");
      return null;
    }
    return sen;
  }

  // ---------- CRUD ----------
  function addGoal(fields) {
    const data = Storage.load();
    data.goals.push({ id: Storage.generateId(), saved: 0, ...fields, createdAt: new Date().toISOString() });
    return Storage.save(data);
  }

  function updateGoal(id, fields) {
    const data = Storage.load();
    const goal = data.goals.find((g) => g.id === id);
    if (!goal) return false;
    Object.assign(goal, fields);
    return Storage.save(data);
  }

  function deleteGoal(id) {
    const data = Storage.load();
    data.goals = data.goals.filter((g) => g.id !== id);
    return Storage.save(data);
  }

  function contribute(id, sen) {
    const data = Storage.load();
    const goal = data.goals.find((g) => g.id === id);
    if (!goal) return false;
    goal.saved += sen; // integer sen accumulation — no floats
    return Storage.save(data);
  }

  // ---------- Form handling ----------
  function resetForm() {
    editingId = null;
    document.getElementById("goal-edit-id").value = "";
    document.getElementById("goal-form").reset();
    document.getElementById("goal-form-title").textContent = "Create Savings Goal";
    document.getElementById("goal-submit").textContent = "Create Goal";
    document.getElementById("goal-cancel-edit").classList.add("hidden");
  }

  function startEdit(id) {
    const data = Storage.load();
    const goal = data.goals.find((g) => g.id === id);
    if (!goal) return;
    editingId = id;
    document.getElementById("goal-edit-id").value = id;
    document.getElementById("goal-name").value = goal.name;
    document.getElementById("goal-target").value = (goal.target / 100).toFixed(2);
    document.getElementById("goal-form-title").textContent = "Edit Savings Goal";
    document.getElementById("goal-submit").textContent = "Save Changes";
    document.getElementById("goal-cancel-edit").classList.remove("hidden");
    document.getElementById("goal-form").scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function onSubmit(e) {
    e.preventDefault();
    const fields = validateGoal();
    if (!fields) return;

    let ok;
    if (editingId) {
      ok = updateGoal(editingId, fields);
      BAJET.showToast(ok ? "Goal updated." : "Could not update goal.", ok ? "success" : "error");
    } else {
      ok = addGoal(fields);
      BAJET.showToast(ok ? `Goal "${fields.name}" created.` : "Could not create goal.", ok ? "success" : "error");
    }
    if (ok) {
      resetForm();
      BAJET.notifyDataChanged();
    }
  }

  function onDelete(id) {
    const data = Storage.load();
    const goal = data.goals.find((g) => g.id === id);
    BAJET.confirmDialog("Delete Savings Goal", `Deleting "${goal ? goal.name : "this goal"}" also removes its saved progress. This cannot be undone.`, () => {
      const ok = deleteGoal(id);
      BAJET.showToast(ok ? "Goal deleted." : "Could not delete goal.", ok ? "success" : "error");
      if (ok) {
        if (editingId === id) resetForm();
        BAJET.notifyDataChanged();
      }
    });
  }

  function onContribute(id) {
    const sen = validateContribution();
    if (sen === null) return;
    const ok = contribute(id, sen);
    BAJET.showToast(ok ? `Contribution of ${BAJET.formatRM(sen)} added.` : "Could not add contribution.", ok ? "success" : "error");
    if (ok) {
      document.getElementById("contrib-amount").value = "";
      BAJET.notifyDataChanged();
    }
  }

  // ---------- Rendering ----------
  function render() {
    const data = Storage.load();
    const container = document.getElementById("goal-list");

    if (data.goals.length === 0) {
      container.innerHTML = `
        <div class="card">
          <div class="empty-state">
            <p class="empty-title">No savings goals yet</p>
            <p class="empty-text">Create a goal above and start saving towards it.</p>
          </div>
        </div>`;
      return;
    }

    container.innerHTML = data.goals.map((goal) => {
      const pctRaw = goal.target > 0 ? (goal.saved / goal.target) * 100 : 0;
      const pct = Math.min(Math.round(pctRaw), 999);
      const width = Math.min(pctRaw, 100);
      const complete = goal.saved >= goal.target;
      const remaining = Math.max(goal.target - goal.saved, 0);
      return `
        <div class="card goal-card" data-goal="${goal.id}">
          <div class="goal-head">
            <div>
              <h3 class="goal-name">${escapeHTML(goal.name)} ${complete ? '<span class="goal-complete">✓ Completed</span>' : ""}</h3>
              <p class="goal-amounts">${BAJET.formatRM(goal.saved)} saved of ${BAJET.formatRM(goal.target)}</p>
            </div>
            <div class="goal-actions">
              <button class="icon-action edit" data-edit-goal="${goal.id}" title="Edit goal" aria-label="Edit goal">✏️</button>
              <button class="icon-action delete" data-delete-goal="${goal.id}" title="Delete goal" aria-label="Delete goal">🗑️</button>
            </div>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${complete ? "complete" : "ok"}" style="width:${width}%"></div>
          </div>
          <div class="progress-meta">
            <span class="progress-pct ${complete ? "complete" : "ok"}">${pct}%</span>
            <span>Remaining: ${BAJET.formatRM(remaining)}</span>
          </div>
          <div class="goal-contribute">
            <input type="number" id="contrib-amount" placeholder="Add amount (RM)" step="0.01" min="0.01" data-contrib-input="${goal.id}" />
            <button class="btn btn-primary btn-small" data-contribute="${goal.id}">Add Contribution</button>
          </div>
        </div>`;
    }).join("");

    // Wire actions
    container.querySelectorAll("[data-edit-goal]").forEach((btn) =>
      btn.addEventListener("click", () => startEdit(btn.dataset.editGoal)));
    container.querySelectorAll("[data-delete-goal]").forEach((btn) =>
      btn.addEventListener("click", () => onDelete(btn.dataset.deleteGoal)));
    container.querySelectorAll("[data-contribute]").forEach((btn) =>
      btn.addEventListener("click", () => onContribute(btn.dataset.contribute)));
  }

  function escapeHTML(text) {
    const div = document.createElement("div");
    div.textContent = text == null ? "" : String(text);
    return div.innerHTML;
  }

  // ---------- Init ----------
  function init() {
    document.getElementById("goal-form").addEventListener("submit", onSubmit);
    document.getElementById("goal-cancel-edit").addEventListener("click", resetForm);
    render();
  }

  document.addEventListener("DOMContentLoaded", init);

  return { render };
})();
