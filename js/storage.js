/* ==========================================================================
   BAJET — storage.js
   Central storage module. All LocalStorage access happens here.

   Data shape (saved under one key):
   {
     version: 1,
     transactions: [{ id, type, description, amount(sen), category, date, notes, createdAt }],
     budgets:      { monthlyLimit(sen), categories: { "Food & Drinks": sen, ... } },
     goals:        [{ id, name, target(sen), saved(sen), createdAt }],
     recurring:    [{ id, description, amount(sen), category, frequency, nextDate, lastGenerated }]
   }

   Money is stored as integer sen to avoid floating-point rounding errors.
   ========================================================================== */

const Storage = (() => {
  const STORAGE_KEY = "bajet_data_v1";

  // Default empty data. Deep-copied on every load so callers can't mutate the default.
  function defaultData() {
    return {
      version: 1,
      transactions: [],
      budgets: { monthlyLimit: 0, categories: {} },
      goals: [],
      recurring: [],
    };
  }

  // Basic sanity check on data loaded from storage.
  function isValidData(data) {
    if (data === null || typeof data !== "object" || Array.isArray(data)) return false;
    if (!Array.isArray(data.transactions)) return false;
    if (typeof data.budgets !== "object" || data.budgets === null) return false;
    if (!Array.isArray(data.goals)) return false;
    if (!Array.isArray(data.recurring)) return false;
    return true;
  }

  // Read all data. Returns defaults on empty or corrupted storage.
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultData();

      const data = JSON.parse(raw);
      if (!isValidData(data)) {
        console.warn("BAJET: storage data was invalid, resetting to defaults.");
        return defaultData();
      }

      // Fill in any missing top-level fields (forward compatibility).
      const merged = Object.assign(defaultData(), data);
      merged.budgets = Object.assign(defaultData().budgets, data.budgets || {});
      return merged;
    } catch (err) {
      // Corrupted JSON or storage unavailable — start fresh rather than crash.
      console.error("BAJET: failed to load data:", err);
      return defaultData();
    }
  }

  // Write all data. Returns true on success.
  function save(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch (err) {
      console.error("BAJET: failed to save data:", err);
      return false;
    }
  }

  // Generate a unique ID (timestamp + random suffix).
  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  // Wipe all app data (used by Settings "reset data" in a later phase).
  function clear() {
    localStorage.removeItem(STORAGE_KEY);
  }

  return { load, save, generateId, clear, STORAGE_KEY };
})();
