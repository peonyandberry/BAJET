/* ==========================================================================
   BAJET — export.js
   Data export / backup / restore / clear (Phase 4).
   CSV export uses proper escaping (quotes doubled, fields wrapped only
   when needed) and UTF-8 with a BOM so Excel opens it correctly.
   JSON restore validates the structure of the file BEFORE any data is
   touched, and always asks for confirmation before overwriting.
   ========================================================================== */

const Exporter = (() => {
  // ---------- CSV ----------
  function csvEscape(value) {
    const text = value == null ? "" : String(value);
    // Wrap in quotes and double internal quotes if the field contains any
    // special characters; otherwise leave plain.
    if (/[",\n\r]/.test(text)) {
      return '"' + text.replace(/"/g, '""') + '"';
    }
    return text;
  }

  function buildCSV(transactions) {
    const header = ["Date", "Description", "Type", "Category", "Amount (RM)", "Notes"];
    const rows = transactions
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((t) => [
        t.date,
        t.description,
        t.type,
        t.category,
        (t.amount / 100).toFixed(2), // decimal RM, e.g. 45.00
        t.notes || "",
      ]);
    return [header, ...rows].map((row) => row.map(csvEscape).join(",")).join("\r\n");
  }

  function downloadFile(filename, content, mimeType, useBOM = false) {
    const blob = new Blob([useBOM ? "\uFEFF" + content : content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportCSV() {
    const data = Storage.load();
    if (data.transactions.length === 0) {
      BAJET.showToast("No transactions to export.", "error");
      return;
    }
    const csv = buildCSV(data.transactions);
    const today = BAJET.todayISO();
    downloadFile(`bajet-transactions-${today}.csv`, csv, "text/csv;charset=utf-8", true);
    BAJET.showToast(`Exported ${data.transactions.length} transactions to CSV.`);
  }

  // ---------- JSON backup ----------
  function exportJSON() {
    const data = Storage.load();
    const backup = {
      app: "BAJET",
      version: 1,
      exportedAt: new Date().toISOString(),
      data,
    };
    downloadFile(`bajet-backup-${BAJET.todayISO()}.json`, JSON.stringify(backup, null, 2), "application/json");
    BAJET.showToast("JSON backup downloaded.");
  }

  // ---------- Restore ----------
  // Validates a parsed backup object. Returns normalized data or null.
  function validateBackup(parsed) {
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    if (parsed.app !== "BAJET") return null;
    const d = parsed.data;
    if (d === null || typeof d !== "object" || Array.isArray(d)) return null;
    if (!Array.isArray(d.transactions)) return null;
    if (typeof d.budgets !== "object" || d.budgets === null) return null;
    if (typeof d.budgets.monthlyLimit !== "number" || d.budgets.monthlyLimit < 0) return null;
    if (typeof d.budgets.categories !== "object" || d.budgets.categories === null) return null;
    if (!Array.isArray(d.goals)) return null;
    if (!Array.isArray(d.recurring)) return null;

    // Sanity-check every transaction record.
    for (const t of d.transactions) {
      if (typeof t !== "object" || t === null) return null;
      if (typeof t.id !== "string") return null;
      if (t.type !== "income" && t.type !== "expense") return null;
      if (!Number.isInteger(t.amount) || t.amount <= 0) return null;
      if (typeof t.description !== "string") return null;
      if (typeof t.category !== "string") return null;
      if (typeof t.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(t.date)) return null;
    }
    for (const g of d.goals) {
      if (typeof g !== "object" || g === null) return null;
      if (typeof g.id !== "string") return null;
      if (typeof g.name !== "string") return null;
      if (!Number.isInteger(g.target) || g.target <= 0) return null;
      if (!Number.isInteger(g.saved) || g.saved < 0) return null;
    }
    for (const r of d.recurring) {
      if (typeof r !== "object" || r === null) return null;
      if (typeof r.id !== "string") return null;
      if (!Number.isInteger(r.amount) || r.amount <= 0) return null;
      if (r.frequency !== "weekly" && r.frequency !== "monthly") return null;
      if (typeof r.nextDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.nextDate)) return null;
    }
    return d;
  }

  function restoreFromFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      let parsed;
      try {
        parsed = JSON.parse(reader.result);
      } catch (err) {
        BAJET.showToast("Invalid file: not a readable JSON backup.", "error");
        return;
      }

      const restored = validateBackup(parsed);
      if (restored === null) {
        BAJET.showToast("This file is not a valid BAJET backup. Nothing was changed.", "error");
        return;
      }

      BAJET.confirmDialog(
        "Restore Backup",
        `This backup contains ${restored.transactions.length} transaction(s). Restoring will REPLACE all data currently stored in this browser. This cannot be undone.`,
        () => {
          Storage.save(restored);
          BAJET.showToast(`Backup restored: ${restored.transactions.length} transaction(s) loaded.`);
          BAJET.notifyDataChanged();
        }
      );
    };
    reader.onerror = () => {
      BAJET.showToast("Could not read the selected file.", "error");
    };
    reader.readAsText(file);
  }

  // ---------- Clear all ----------
  function clearAll() {
    const data = Storage.load();
    const count = data.transactions.length + data.goals.length + data.recurring.length;
    BAJET.confirmDialog(
      "Clear All Data",
      `This will permanently delete ${count} item(s) — every transaction, budget, savings goal and recurring schedule in this browser. This CANNOT be undone. Download a backup first if you need this data.`,
      () => {
        Storage.clear();
        BAJET.showToast("All data cleared.");
        BAJET.notifyDataChanged();
      }
    );
  }

  // ---------- Init ----------
  function init() {
    document.getElementById("export-csv").addEventListener("click", exportCSV);
    document.getElementById("export-json").addEventListener("click", exportJSON);
    document.getElementById("clear-all-data").addEventListener("click", clearAll);

    const fileInput = document.getElementById("import-json-file");
    document.getElementById("import-json").addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => {
      if (fileInput.files && fileInput.files[0]) {
        restoreFromFile(fileInput.files[0]);
        fileInput.value = ""; // allow re-selecting the same file later
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);

  return { exportCSV, exportJSON, validateBackup };
})();
