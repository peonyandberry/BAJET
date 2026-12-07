# BAJET 💰

**Manage Your Money. Understand Your Spending.**

BAJET is a personal finance management web application built for students, university students, and young adults in Malaysia. Track income and expenses, set budgets, save towards goals, manage recurring bills, and understand your spending — all in a clean dark-mode dashboard, entirely in your browser.

> Version 1.0 · Currency: Malaysian Ringgit (MYR / RM) · Language: English

---

## ✨ Features

### Dashboard
- Live totals for balance, income, expenses, and monthly budget remaining
- Recent transactions list
- **Income vs Expenses** bar chart, **6-month spending trend** line chart, and **expense category breakdown** doughnut chart (Chart.js)
- Savings goals overview with progress bars

### Transactions
- Add income and expense transactions (description, amount, category, date, optional notes)
- Edit and delete with confirmation
- Search by description or notes
- Filter by type, category, and date range
- All amounts stored as integer **sen** to avoid floating-point errors

### Budgets
- Monthly overall budget and per-category budgets
- Usage percentage, spent, and remaining per budget
- Amber warning at 80% usage, red "Over budget!" at 100%
- Month navigation to review any month

### Savings Goals
- Multiple goals with target amounts and progress tracking
- Add contributions (never counted as income or expenses)
- Edit, delete, and completion badges

### Recurring Expenses
- Weekly and monthly schedules
- Manual "Generate Now" button that creates real transactions
- **Duplicate prevention** — each scheduled occurrence can only be generated once
- Pause, resume, edit, and delete schedules; next due date shown

### Financial Insights
- Monthly income, expenses, and average daily spending (adjusted for days passed)
- Highest spending category
- Current vs previous month comparison
- Rule-based observations with sensible empty states

### Data Management
- Everything persists in **browser LocalStorage** — no account, no server
- **CSV export** of transactions (UTF-8 with BOM, proper escaping, opens in Excel)
- **JSON backup** download and validated **restore** (never overwrites without confirmation)
- **Clear All Data** with a strong confirmation dialog

---

## 🛠 Technologies Used

| Layer | Choice |
|---|---|
| Markup | HTML5 |
| Styling | CSS3 (custom properties, flexbox, grid, responsive, CSS grain/texture overlays) |
| Logic | Vanilla JavaScript (ES6, no frameworks) |
| Charts | [Chart.js 4](https://www.chartjs.org/) via CDN, with graceful text fallback offline |
| Fonts | [Oswald](https://fonts.google.com/specimen/Oswald) condensed display type via Google Fonts (system fallbacks offline) |
| Storage | Browser LocalStorage |
| Currency | Integer sen internally, formatted RM for display |

No Node.js, npm, build step, backend, or database is required.

### Design language

BAJET uses a **dark grunge / gothic punk editorial** visual identity: near-black layered surfaces with CSS grain and wash textures, dirty off-white text, a muted crimson accent, olive for positive figures, condensed uppercase display headings (Oswald), monospaced financial figures, and restrained distressed details (cut corners, crop marks, hard offset shadows). Textures are always behind content — readability of financial data comes first.

---

## 📁 Project Structure

```
BAJET/
├── index.html          # App shell: sidebar, all 7 pages, dialogs
├── css/
│   └── style.css       # Dark navy theme + emerald accent, responsive rules
├── js/
│   ├── storage.js      # LocalStorage module (load/save/validate/IDs)
│   ├── app.js          # Entry point: navigation, helpers, shared events
│   ├── transactions.js # Transaction CRUD, search, filters
│   ├── budget.js       # Monthly + category budgets, warnings
│   ├── savings.js      # Savings goals and contributions
│   ├── recurring.js    # Recurring schedules and generation
│   ├── insights.js     # Monthly analytics and observations
│   ├── dashboard.js    # Dashboard cards and Chart.js charts
│   └── export.js       # CSV export, JSON backup/restore, clear data
├── assets/
│   └── icons/
│       └── favicon.svg
├── README.md
└── LICENSE
```

---

## 🚀 How to Run Locally

**Option 1 — just open it**

1. Download or clone this repository.
2. Double-click `index.html`.

The app opens and works fully offline (charts load from a CDN and fall back to text summaries without internet).

**Option 2 — local server (optional)**

```bash
# Python 3
python -m http.server 8080
# then visit http://localhost:8080
```

---

## 🔒 Data Storage & Privacy

- **All data stays in your browser.** BAJET stores everything under a single LocalStorage key (`bajet_data_v1`). Nothing is ever sent to a server — there is no backend at all.
- No login, no registration, no banking integrations, and no sensitive financial data is collected.
- Clearing your browser site data removes everything — use **Settings → Download JSON Backup** regularly.
- Backups can be restored on any browser or device via **Settings → Choose Backup File**.

---

## 📸 Screenshots

> *Placeholders — replace with actual screenshots after capturing them.*

| Dashboard | Transactions |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Transactions](docs/screenshots/transactions.png) |

| Budgets | Savings Goals |
|---|---|
| ![Budgets](docs/screenshots/budgets.png) | ![Savings](docs/screenshots/savings.png) |

---

## 🌐 Deploy to GitHub Pages

1. Create a GitHub repository and push the project files (see the structure above — `index.html` must be in the repository root).
2. Go to **Settings → Pages** in the repository.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select the `main` branch and the `/ (root)` folder, then **Save**.
5. Within a few minutes the site is live at `https://<your-username>.github.io/<repo-name>/`.

Notes:
- All asset references are **relative paths** (`css/…`, `js/…`), so the app works from any sub-path without configuration.
- No build step is needed — push the files as they are.
- Chart.js loads from a CDN; the app remains usable offline thanks to text fallbacks.

---

## ⚠️ Limitations

- Data is bound to one browser profile — no sync between devices (use JSON backups to move data).
- Budgets are monthly limits applied to any viewed month; there is no per-month budget history.
- Recurring expenses generate **on demand** ("Generate Now"); there is no automatic background generation.
- CSV/JSON export relies on the browser's download feature.
- Chart.js requires internet on first load; offline the dashboard shows text summaries.

## 🔮 Future Improvements

- Automatic recurring-transaction generation on app open
- Per-month budget history
- Multiple profiles / multi-currency support
- PWA support for installation on phones
- Chart.js bundled locally for full offline capability

---

## 📄 License

See [LICENSE](LICENSE).

---

Built as a portfolio project with HTML, CSS, and vanilla JavaScript. Feedback and contributions are welcome.
