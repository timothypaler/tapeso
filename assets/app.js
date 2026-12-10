import {
  STORAGE_KEY, TONES, accountSummary, amountInput, checkedBook, currentMonth, dailyBalance, expenseCSV, fullDate,
  localDay, money, monthText, newId, newState, parseAmount, percentOf, readState, resetState,
  makePayday, paydayWindow, shiftDay, shiftMonth, shortDate, summarize, writeState
} from "./ledger.js";
import { INSTITUTION_GROUPS, institutionName } from "./institutions.js";

const drawnIcons = {
  overview: '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  activity: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  budgets: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 9V6a2 2 0 0 1 2-2h13M21 11h-5a2 2 0 0 0 0 4h5m-5-2h.01"/>',
  money: '<path d="m3 8 9-5 9 5H3Zm2 3v6m5-6v6m4-6v6m5-6v6M3 21h18M4 18h16"/>',
  settings: '<path d="M5 7h14M5 17h14"/><circle cx="9" cy="7" r="2.5" fill="var(--panel)"/><circle cx="15" cy="17" r="2.5" fill="var(--panel)"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  left: '<path d="m14.5 6-6 6 6 6"/>',
  right: '<path d="m9.5 6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  food: '<path d="M4 3v5a3 3 0 0 0 6 0V3M7 3v18m10 0V3c-2.5 1.5-4 4-4 7v2h4"/>',
  commute: '<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M7 18v3m10-3v3M8 15h.01M16 15h.01"/>',
  heart: '<path d="M20.7 5.9a4.7 4.7 0 0 0-6.7 0l-2 2-2-2a4.7 4.7 0 0 0-6.7 6.7L12 21l8.7-8.4a4.7 4.7 0 0 0 0-6.7Z"/>',
  receipt: '<path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3Zm4 5h6m-6 4h6m-6 4h3"/>',
  shield: '<path d="M12 22s7-3.4 7-10V5l-7-3-7 3v7c0 6.6 7 10 7 10Z"/><path d="m9 12 2 2 4-4"/>',
  tag: '<path d="M4 4h8l8 8a2 2 0 0 1 0 2.8l-5.2 5.2a2 2 0 0 1-2.8 0l-8-8V4Zm4 4h.01"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-12h-7l1-8Z"/>',
  link: '<path d="M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1m2 6a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
};

const screens = [
  { id: "overview", name: "Overview" },
  { id: "activity", name: "Activity" },
  { id: "budgets", name: "Budgets" },
  { id: "money", name: "Money" }
];
const main = document.getElementById("main");
const sheet = document.getElementById("sheet");
const sheetContent = document.getElementById("sheet-content");
const toast = document.getElementById("toast");
let storageNotice = "";
let state = initialState();
let view = preferredScreen() || "overview";
let month = currentMonth();
let lastCurrentDay = localDay();
let activityQuery = "";
let activityCategory = "";
let activityType = "";
let toastTimer;
let dialogOpener;
let editingLimits = false;

function escape(value) {
  return String(value).replace(/[&<>"']/g, letter => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[letter]);
}

function icon(name, small = false) {
  return `<svg class="icon${small ? " icon-sm" : ""}" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"
    stroke-linejoin="round" aria-hidden="true">${drawnIcons[name] || drawnIcons.tag}</svg>`;
}

function iconButton(name, label, action, extra = "") {
  return `<button type="button" class="icon-btn" data-action="${action}"
    aria-label="${label}" title="${label}" ${extra}>${icon(name, true)}</button>`;
}

function categoryIcon(category) {
  return `<span class="category-icon tone-${category.tone}">${icon(category.icon)}</span>`;
}

function initialState() {
  try {
    return readState(localStorage);
  } catch {
    storageNotice = "Tap Peso couldn’t read your saved data. Restore a backup or reset your data in Settings.";
    return newState();
  }
}

function activeBook() {
  return state.book;
}

function preferredScreen() {
  const fragment = location.hash.slice(1);
  return screens.some(screen => screen.id === fragment) ? fragment : "";
}

function navigate(next, writeHistory = true) {
  if (!screens.some(screen => screen.id === next)) return;
  const changed = next !== view;
  if (changed) editingLimits = false;
  view = next;
  if (writeHistory && location.hash !== `#${next}`) history.pushState(null, "", `#${next}`);
  render();
  if (changed) {
    window.scrollTo({ top: 0, behavior: "instant" });
    main.focus({ preventScroll: true });
  }
}

function navigation(mobile) {
  const links = screens.map(screen => `<a class="nav-item" href="#${screen.id}" data-screen="${screen.id}"
    ${view === screen.id ? 'aria-current="page"' : ""}>${icon(screen.id)}<span>${screen.name}</span></a>`).join("");
  return mobile ? links + `<button type="button" class="btn btn-primary mobile-log"
    data-action="log" aria-label="Log expense">${icon("plus")}<span>Log</span></button>` : links;
}

function periodControl() {
  return `<div class="period" aria-label="Budget month">
    ${iconButton("left", "Previous month", "previous-month", month <= "1900-01" ? "disabled" : "")}
    <span class="period-name">${icon("calendar", true)}<span>${escape(monthText(month))}</span></span>
    ${iconButton("right", "Next month", "next-month", month >= currentMonth() ? "disabled" : "")}
  </div>`;
}

function meter(spent, limit, isTicket) {
  const percent = limit > 0 ? Math.min(spent / limit * 100, 100) : spent > 0 ? 100 : 0;
  return `<div class="meter${isTicket ? " ticket-meter" : ""}${spent > limit ? " over" : ""}" aria-hidden="true"
    style="--progress:${percent}%"><span></span></div>`;
}

function balanceTicket(tracked) {
  const display = money(tracked.balance);
  return `<div class="balance-ticket">
    <div class="ticket-header"><span>Tracked balance</span>${icon("money", true)}</div>
    <strong class="balance-value money${display.length > 11 ? " is-wide" : ""}${tracked.balance < 0 ? " negative" : ""}">${display}</strong>
    <p class="field-note">${month === currentMonth() ? "Your balance today" : "Balance at month end"}</p>
    <div class="ticket-stats">
      <div><span>Added this month</span><strong class="money positive">+${money(tracked.added)}</strong></div>
      <div><span>Spent this month</span><strong class="money">${money(tracked.spent)}</strong></div>
    </div>
  </div>`;
}

function panelHeading(title, image, screen, actionLabel) {
  return `<div class="panel-head">
    <div class="panel-title">${icon(image, true)}<h2>${title}</h2></div>
    <a class="text-button" href="#${screen}" data-screen="${screen}">${actionLabel}</a>
  </div>`;
}

function categoryRow(category, funds) {
  const budgeted = category.limit !== null;
  const over = budgeted && category.spent > category.limit;
  const share = percentOf(category.spent, funds);
  return `<div class="category-row tone-${category.tone}">
    ${categoryIcon(category)}
    <div class="category-info">
      <div class="category-line">
        <span class="category-name">${escape(category.name)}</span>
        <span class="category-total money">
          ${budgeted ? `<b class="${over ? "negative" : ""}">${money(category.spent)}</b> / ${money(category.limit)}`
            : `<b>${money(category.spent)}</b> spent`}
        </span>
      </div>
      ${budgeted ? meter(category.spent, category.limit, false) :
        `<span class="category-note">${category.archived ? "Archived" : "Limit unset"}</span>`}
      ${share === null ? "" : `<span class="category-share">${share} of this month’s spending</span>`}
    </div>
  </div>`;
}

function expenseRow(expense, category, showDate, account) {
  const title = expense.note || category.name;
  const detail = [expense.note ? category.name : null, account?.name, showDate ? shortDate(expense.date) : null].filter(Boolean).join(" · ");
  const content = `${categoryIcon(category)}<span class="expense-info">
    <span class="expense-title">${escape(title)}</span>
    ${detail ? `<span class="expense-detail">${escape(detail)}</span>` : ""}
    </span><span class="expense-amount money">−${money(expense.cents)}</span>`;
  return `<button class="expense-row" type="button" data-action="edit-expense"
      data-id="${escape(expense.id)}">${content}</button>`;
}

function depositRow(deposit, account) {
  const details = `<span class="category-icon tone-mint">${icon("money", true)}</span>
    <span class="expense-info"><span class="expense-title">${escape(deposit.note || "Money added")}</span>
    <span class="expense-detail">${escape(account.name)} · Money in</span></span>
    <span class="expense-amount positive money">+${money(deposit.cents)}</span>`;
  return `<button type="button" class="expense-row" data-action="edit-deposit" data-id="${escape(deposit.id)}">${details}</button>`;
}

function transferRow(entry, accounts) {
  return `<button type="button" class="expense-row" data-action="edit-transfer" data-id="${escape(entry.id)}">
    <span class="category-icon tone-blue">${icon("link", true)}</span>
    <span class="expense-info"><span class="expense-title">${escape(entry.note || "Transfer")}</span>
    <span class="expense-detail">${escape(accounts.get(entry.from).name)} → ${escape(accounts.get(entry.to).name)}</span></span>
    <span class="expense-amount money">${money(entry.cents)}</span></button>`;
}

function trackingActions(book) {
  return `<section class="panel tracking-actions" aria-label="Log a transaction">
    ${book.accounts.length ? `<button class="btn btn-primary" data-action="log">${icon("plus", true)} Expense</button>
      <button class="btn" data-action="add-deposit">${icon("money", true)} Add money</button>
      ${book.accounts.length > 1 ? '<button class="btn" data-action="transfer">Transfer</button>' : ""}`
      : `<div><h2>Start with what you have</h2><p>Add your bank, wallet, or cash balance once. Then log money in and expenses as they happen.</p></div>
      <button class="btn btn-primary" data-action="add-account">${icon("plus", true)} Add your first account</button>`}
  </section>`;
}

function emptyExpenses(filters = false) {
  return `<div class="empty">${icon(filters ? "search" : "receipt")}
    <p>${filters ? "No expenses match those filters." : "No expenses this month."}</p>
    ${filters ? "" : '<button class="btn" type="button" data-action="log">Log an expense</button>'}
  </div>`;
}

function dailyText(balance) {
  if (balance === null) return "Add a category limit";
  return balance.over > 0 ? `${money(balance.over)} over today` : `${money(balance.left)} left today`;
}

function dailyPanel(book) {
  const categories = book.categories.filter(category => category.daily && !category.archived);
  if (!categories.length) return "";
  const today = localDay();
  const period = paydayWindow(book.payday, today);
  const editable = state.mode === "personal";
  return `<section class="panel daily-panel">
    <div class="panel-head">
      <div class="panel-title">${icon("calendar", true)}<h2>Daily spending</h2></div>
      ${editable ? `<button class="text-button" type="button" data-action="payday-plan">${period ? "Edit payday" : "Set payday"}</button>` : ""}
    </div>
    <p class="panel-caption">${period
      ? `Next payday ${escape(fullDate(period.next))} · ${period.days} ${period.days === 1 ? "spending day" : "spending days"}`
      : "Set your next payday to see today’s balances."}</p>
    ${period ? `<div class="panel-list">${categories.map(category => {
      const balance = dailyBalance(book, category, today, period);
      return `<div class="daily-row">${categoryIcon(category)}<span class="category-name">${escape(category.name)}</span>
        <strong class="money ${balance?.over ? "negative" : ""}">${dailyText(balance)}</strong></div>`;
    }).join("")}</div>` : ""}
  </section>`;
}

function overview(book) {
  const totals = summarize(book, month);
  const tracked = accountSummary(book, month);
  const categories = new Map(book.categories.map(category => [category.id, category]));
  const accounts = new Map(book.accounts.map(account => [account.id, account]));
  const recent = totals.expenses.slice(0, 5)
    .map(expense => expenseRow(expense, categories.get(expense.category), true, accounts.get(expense.account))).join("");
  return `<section class="hero" aria-label="Monthly budget">
    <div class="hero-main">
      ${periodControl()}
      <h1 class="hero-title">Your money, <em>clearly.</em></h1>
    </div>
    ${balanceTicket(tracked)}
  </section>
  ${trackingActions(book)}
  ${unassignedNotice(tracked)}
  ${month === currentMonth() ? dailyPanel(book) : ""}
  <div class="dashboard-grid">
    <section class="panel">
      ${panelHeading("Category budgets", "budgets", "budgets", "Edit limits")}
      <p class="panel-caption">${totals.limit === null ? "Optional spending limits for this month." : `${money(totals.limit)} planned · ${money(totals.remaining)} remaining in your plan.`} Limits do not add money.</p>
      <div class="panel-list">${totals.entries.map(category => categoryRow(category, totals.spent)).join("")}</div>
    </section>
    <section class="panel">
      ${panelHeading("Recent expenses", "receipt", "activity", "View all")}
      <div class="panel-list">${recent || emptyExpenses()}</div>
    </section>
  </div>`;
}

function filteredExpenses(book) {
  if (activityType && activityType !== "expenses") return [];
  const query = activityQuery.trim().toLocaleLowerCase("en-PH");
  const categoryNames = new Map(book.categories.map(category => [category.id, category.name]));
  const accountNames = new Map(book.accounts.map(account => [account.id, account.name]));
  return summarize(book, month).expenses.filter(expense => {
    if (activityCategory && expense.category !== activityCategory) return false;
    if (!query) return true;
    return `${categoryNames.get(expense.category)} ${accountNames.get(expense.account) ?? ""} ${expense.note} ${money(expense.cents)}`
      .toLocaleLowerCase("en-PH").includes(query);
  });
}

function activityResults(book) {
  const expenses = filteredExpenses(book);
  const query = activityQuery.trim().toLocaleLowerCase("en-PH");
  const categories = new Map(book.categories.map(category => [category.id, category]));
  const accounts = new Map(book.accounts.map(account => [account.id, account]));
  const deposits = (activityType && activityType !== "money-in") || activityCategory ? [] : book.deposits.filter(deposit =>
    deposit.date.startsWith(`${month}-`) && (!query ||
      `${accounts.get(deposit.account).name} ${deposit.note} ${money(deposit.cents)}`.toLocaleLowerCase("en-PH").includes(query)));
  const transfers = (activityType && activityType !== "transfers") || activityCategory ? [] : book.transfers.filter(entry =>
    entry.date.startsWith(`${month}-`) && (!query ||
      `${accounts.get(entry.from).name} ${accounts.get(entry.to).name} ${entry.note} ${money(entry.cents)}`.toLocaleLowerCase("en-PH").includes(query)));
  const openings = activityType || activityCategory ? [] : book.accounts.filter(account =>
    account.date.startsWith(`${month}-`) && (!query || `${account.name} starting balance ${money(account.cents)}`.toLocaleLowerCase("en-PH").includes(query)));
  if (!expenses.length && !deposits.length && !transfers.length && !openings.length) {
    return query || activityCategory || activityType
      ? `<div class="empty">${icon("search")}<p>No activity matches those filters.</p></div>`
      : emptyExpenses();
  }
  const entries = [...expenses.map(expense => ({ ...expense, kind: "expense" })),
    ...deposits.map(deposit => ({ ...deposit, kind: "deposit" })),
    ...transfers.map(entry => ({ ...entry, kind: "transfer" })),
    ...openings.map(entry => ({ ...entry, kind: "opening", created: 0 }))]
    .sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
  const days = new Map();
  for (const entry of entries) {
    if (!days.has(entry.date)) days.set(entry.date, []);
    days.get(entry.date).push(entry);
  }
  const receipts = [expenses.length ? `Spent ${money(expenses.reduce((sum, entry) => sum + entry.cents, 0))}` : "",
    deposits.length ? `Added ${money(deposits.reduce((sum, entry) => sum + entry.cents, 0))}` : ""].filter(Boolean);
  return `<div class="activity-total"><span>${entries.length} ${entries.length === 1 ? "entry" : "entries"}</span>
    <strong class="money">${receipts.join(" · ")}</strong></div>
    ${Array.from(days, ([date, list]) => `<section class="activity-day">
      <h2 class="day-heading">${escape(fullDate(date))}</h2>
      ${list.map(entry => entry.kind === "opening" ? `<button class="expense-row" data-action="edit-account" data-id="${escape(entry.id)}">
        <span class="category-icon tone-violet">${icon("money", true)}</span><span class="expense-info">
        <span class="expense-title">Starting balance</span><span class="expense-detail">${escape(entry.name)} · Entered once</span></span>
        <span class="expense-amount money">${money(entry.cents)}</span></button>`
        : entry.kind === "transfer" ? transferRow(entry, accounts)
        : entry.kind === "deposit" ? depositRow(entry, accounts.get(entry.account))
        : expenseRow(entry, categories.get(entry.category), false, accounts.get(entry.account))).join("")}
    </section>`).join("")}`;
}

function activity(book) {
  if (!book.categories.some(category => category.id === activityCategory)) activityCategory = "";
  const options = book.categories.map(category => `<option value="${escape(category.id)}"
    ${category.id === activityCategory ? "selected" : ""}>${escape(category.name)}${category.removed ? " (removed)" : ""}</option>`).join("");
  return `<div class="page-heading"><h1>Activity</h1>${periodControl()}</div>
  <section class="panel">
    <div class="activity-tools">
      <label class="search-wrap"><span class="sr-only">Search activity</span>${icon("search", true)}
        <input class="field" id="activity-search" type="search" placeholder="Search activity" autocomplete="off"
          value="${escape(activityQuery)}">
      </label>
      ${book.accounts.length ? `<label class="select-wrap"><span class="sr-only">Filter by type</span>
        <select class="field" id="activity-type">
          <option value="">All activity</option><option value="expenses" ${activityType === "expenses" ? "selected" : ""}>Expenses</option>
          <option value="money-in" ${activityType === "money-in" ? "selected" : ""}>Money added</option>
          <option value="transfers" ${activityType === "transfers" ? "selected" : ""}>Transfers</option>
        </select>${icon("down", true)}
      </label>` : ""}
      <label class="select-wrap"><span class="sr-only">Filter by category</span>
        <select class="field" id="activity-category" ${activityType && activityType !== "expenses" ? "disabled" : ""}><option value="">All categories</option>${options}</select>
        ${icon("down", true)}
      </label>
      <button id="csv-export" type="button" class="btn" data-action="csv"
        ${filteredExpenses(book).length ? "" : "disabled"}>${icon("download", true)}<span>CSV</span></button>
    </div>
    <div class="activity-content" id="activity-results" aria-live="polite">${activityResults(book)}</div>
  </section>`;
}

function budgets(book) {
  const totals = summarize(book, month);
  const funds = totals.limit ?? 0;
  const archived = book.categories.filter(category => category.archived && !category.removed);
  const personal = state.mode === "personal";
  const rows = totals.entries.filter(category => !category.archived).map(category => `<div class="plan-row">
    ${personal ? `<button type="button" class="category-edit" data-action="edit-category"
      data-id="${escape(category.id)}" aria-label="Edit ${escape(category.name)} category">`
      : '<div class="category-edit">'}
      ${categoryIcon(category)}
      <span><span class="category-name">${escape(category.name)}</span>
      <span class="category-note money">${money(category.spent)} spent${category.daily ? " · Daily" : ""}</span></span>
    ${personal ? "</button>" : "</div>"}
    <div>
      <label class="peso-field">
        <span aria-hidden="true">₱</span>
        <input class="field money" name="${escape(category.id)}" aria-label="${escape(category.name)} monthly limit in pesos"
          inputmode="decimal" autocomplete="off" maxlength="20" placeholder="No limit"
          value="${category.limit === null ? "" : amountInput(category.limit)}" ${personal ? "" : "disabled"}>
      </label>
      <span class="category-share limit-share" data-funds="${funds}">${category.limit !== null && funds > 0
        ? `${percentOf(category.limit, funds)} of planned limits` : ""}</span>
    </div>
  </div>`).join("");
  return `<div class="page-heading">
    <div><h1>Budgets</h1><p class="page-desc">Optional limits for ${escape(monthText(month))} only. Set each month manually. Limits never add money to your balance.</p></div>
    ${periodControl()}
  </div>
  ${personal ? `<div class="panel payday-strip">
    <span>${book.payday ? `Payday plan · ${escape(paydaySummary(book.payday))}` : "Payday plan"}</span>
    <button class="text-button" type="button" data-action="payday-plan">${book.payday ? "Edit payday" : "Set payday"}</button>
  </div>` : ""}
  <section class="panel plan-panel">
    <div class="plan-head">
      <div><h2>Monthly limits</h2><strong class="money">${totals.limit === null ? "No limits set" : money(totals.limit)}</strong></div>
      ${personal ? `<button class="btn" type="button" data-action="add-category">${icon("plus", true)} Add category</button>` : ""}
    </div>
    <form id="limits-form" data-epoch="${escape(state.epoch)}" novalidate>
      <div class="plan-rows">${rows}<p class="form-error" id="limits-error" role="alert" hidden></p></div>
      <div class="plan-footer">
        ${personal ? '<button class="btn btn-primary" type="submit">Save limits</button>'
          : '<button class="btn btn-primary" type="button" data-action="start">Set my limits</button>'}
      </div>
    </form>
  </section>
  ${personal && archived.length ? `<details class="panel archived-list"><summary>Archived categories</summary>
    ${archived.map(category => `<button class="category-edit" type="button" data-action="edit-category"
      data-id="${escape(category.id)}">${categoryIcon(category)}<span class="category-name">${escape(category.name)}</span></button>`).join("")}
  </details>` : ""}`;
}

function moneyView(book) {
  const details = accountSummary(book, month);
  const personal = state.mode === "personal";
  const accounts = details.accounts.map(account => `<div class="account-row">
    <div class="account-identity"><span class="category-icon tone-violet">${icon("money", true)}</span>
      <span><strong>${escape(account.name)}</strong>${account.name === institutionName(account.institution) ? ""
        : `<span class="expense-detail">${escape(institutionName(account.institution))}</span>`}</span></div>
    <strong class="money ${account.balance < 0 ? "negative" : ""}">${money(account.balance)}</strong>
    ${personal ? `<div class="account-actions">
      <button class="btn" type="button" data-action="add-deposit" data-id="${escape(account.id)}" aria-label="Add money to ${escape(account.name)}">${icon("plus", true)} Add money</button>
      <button class="text-button" type="button" data-action="edit-account" data-id="${escape(account.id)}" aria-label="Edit ${escape(account.name)} account">Edit</button>
    </div>` : ""}
  </div>`).join("");
  return `<div class="page-heading">
    <div><h1>Money</h1><p class="page-desc">Your actual logged balances. Add money whenever you receive it.</p></div>
    ${periodControl()}
  </div>
  <section class="panel money-summary">
    <div><span>Tracked balance</span><strong class="money ${details.balance < 0 ? "negative" : ""}">${money(details.balance)}</strong></div>
    <div><span>Added this month</span><strong class="money positive">+${money(details.added)}</strong></div>
    <div><span>Spent this month</span><strong class="money">${money(details.spent)}</strong></div>
    <div><span>Starting balances entered this month</span><strong class="money">${money(details.starting)}</strong></div>
    <p>Starting balance (once) + money you add − expenses = tracked balance. A new month never adds money. Transfers move money between your accounts.</p>
  </section>
  ${unassignedNotice(details)}
  ${book.accounts.length ? trackingActions(book) : ""}
  <section class="panel account-panel">
    <div class="panel-head"><div class="panel-title">${icon("money", true)}<h2>Accounts</h2></div>
      <button class="btn ${details.accounts.length ? "" : "btn-primary"}" type="button"
        data-action="${personal ? "add-account" : "start-money"}">${icon("plus", true)} Add account</button>
    </div>
    <div class="panel-list">${accounts || '<div class="empty"><p>Add a bank, wallet, or cash balance to track your money.</p></div>'}</div>
  </section>`;
}

function unassignedNotice(details) {
  return details.unassignedSpent ? `<p class="notice">${money(details.unassignedSpent)} in past expenses has no account assigned and is not deducted from your tracked balance. Edit those expenses in <a href="#activity" data-screen="activity">Activity</a> to choose the account they were paid from.</p>` : "";
}

function render() {
  const book = activeBook();
  document.getElementById("desktop-nav").innerHTML = navigation(false);
  document.getElementById("mobile-nav").innerHTML = navigation(true);
  document.getElementById("header-actions").innerHTML = `
    <button type="button" class="btn btn-primary desktop-log" data-action="log">${icon("plus", true)} Log expense</button>
    ${iconButton("settings", "Settings", "settings")}`;
  main.innerHTML = `${storageNotice ? `<p class="notice" role="status">${escape(storageNotice)}</p>` : ""}
    ${({ overview, activity, budgets, money: moneyView })[view](book)}
    <p class="footer-note">${icon("lock", true)} Budget and expenses are stored in this browser.</p>`;
  document.title = view === "overview" ? "Tap Peso" : `${screens.find(screen => screen.id === view).name} · Tap Peso`;
}

function renderActivityResults() {
  const book = activeBook();
  const results = document.getElementById("activity-results");
  if (results) results.innerHTML = activityResults(book);
  const exportButton = document.getElementById("csv-export");
  if (exportButton) exportButton.disabled = !filteredExpenses(book).length;
}

function flash(text, failure = false) {
  window.clearTimeout(toastTimer);
  toast.textContent = text;
  toast.classList.toggle("is-error", failure);
  toast.hidden = false;
  toastTimer = window.setTimeout(() => { toast.hidden = true; }, failure ? 6000 : 2800);
}

function dialog(title, content) {
  if (!sheet.open) dialogOpener = document.activeElement;
  sheetContent.innerHTML = `<div class="sheet-title-row">
    <h2 id="sheet-title">${escape(title)}</h2>${iconButton("close", "Close", "close-sheet")}
  </div>${content}`;
  if (!sheet.open) sheet.showModal();
  sheetContent.querySelectorAll("form").forEach(form => { form.dataset.epoch = state.epoch; });
  sheetContent.querySelector("[data-initial-focus]")?.focus({ preventScroll: true });
}

function expenseDialog(original = null) {
  if (!state.book.accounts.length && !original) {
    dialog("Add your first account", `<p class="muted">Enter your bank, wallet, or cash balance once so every expense can update it.</p>
      <div class="sheet-actions"><button class="btn btn-primary" data-action="add-account">Add account</button></div>`);
    return;
  }
  const categories = state.book.categories.filter(category => !category.archived || category.id === original?.category);
  const recentCategory = state.book.expenses.at(-1)?.category;
  const selected = original?.category ?? categories.find(category => category.id === recentCategory)?.id ?? categories[0].id;
  const options = categories.map(category => `<label class="category-choice tone-${category.tone}">
    <input type="radio" name="category" value="${escape(category.id)}" ${category.id === selected ? "checked" : ""}>
    ${icon(category.icon, true)}<span class="choice-name">${escape(category.name)}</span>
  </label>`).join("");
  const accounts = state.book.accounts;
  const paidFrom = original ? original.account : state.book.expenses.at(-1)?.account ?? accounts[0]?.id;
  dialog(original ? "Edit expense" : "Log expense", `<form id="expense-form" class="form-stack" data-id="${escape(original?.id ?? "")}">
    <label><span>Amount</span><span class="peso-field"><span aria-hidden="true">₱</span>
      <input class="field money" type="text" name="amount" maxlength="20" inputmode="decimal"
        placeholder="0.00" autocomplete="off" value="${original ? amountInput(original.cents) : ""}"
        required ${original ? "" : "data-initial-focus"}></span>
    </label>
    <fieldset class="category-choices"><legend>Category</legend>${options}</fieldset>
    ${original ? "" : '<p class="daily-hint" id="expense-daily" role="status" hidden></p>'}
    ${accounts.length ? `<label><span>Paid from</span><span class="select-wrap">
      <select class="field" name="account" required><option value="">Choose an account</option>
        ${accountOptions(accounts, paidFrom)}</select>${icon("down", true)}</span></label>` : ""}
    <details class="details-fields" ${original ? "open" : ""}>
      <summary>Note and date</summary>
      <label><span>Note</span><input class="field" name="note" type="text" placeholder="Optional" maxlength="160"
        value="${escape(original?.note ?? "")}"></label>
      <label><span>Date</span><input class="field" name="date" type="date" required max="${localDay()}"
        value="${escape(original?.date ?? localDay())}"></label>
    </details>
    <p class="form-error" id="sheet-error" role="alert" hidden></p>
    <div class="sheet-actions">
      ${original ? `<button class="btn btn-danger" type="button" data-action="confirm-delete" data-id="${escape(original.id)}">Delete</button>` : ""}
      <button class="btn btn-primary" type="submit">Save expense</button>
    </div>
  </form>`);
  if (!original) updateExpenseDaily();
}

function updateExpenseDaily() {
  const form = document.getElementById("expense-form");
  const hint = document.getElementById("expense-daily");
  if (!form || !hint) return;
  const category = state.book.categories.find(entry => entry.id === form.elements.category.value);
  const balance = form.elements.date.value === localDay() ? dailyBalance(state.book, category) : null;
  hint.hidden = balance === null;
  hint.classList.toggle("negative", Boolean(balance?.over));
  if (balance !== null) hint.textContent = dailyText(balance);
}

function accountOptions(accounts, selected) {
  return accounts.map(account => `<option value="${escape(account.id)}" ${account.id === selected ? "selected" : ""}>
    ${escape(account.name)}</option>`).join("");
}

function amountField(label, value, focus = false) {
  return `<label><span>${label}</span><span class="peso-field"><span aria-hidden="true">₱</span>
    <input class="field money" name="amount" maxlength="20" inputmode="decimal" autocomplete="off" required
      placeholder="0.00" value="${value === null ? "" : amountInput(value)}" ${focus ? "data-initial-focus" : ""}></span></label>`;
}

function accountDialog(account = null) {
  const institutions = INSTITUTION_GROUPS.map(group => `<optgroup label="${group.label}">
    ${group.options.map(([id, label]) => `<option value="${id}" ${id === account?.institution ? "selected" : ""}>${escape(label)}</option>`).join("")}
  </optgroup>`).join("");
  dialog(account ? "Edit account" : "Add account", `<form id="account-form" class="form-stack" data-id="${escape(account?.id ?? "")}">
    <label><span>Bank, wallet, or cash</span><span class="select-wrap"><select class="field" name="institution" required>
      <option value="">Choose a source</option>${institutions}</select>${icon("down", true)}</span></label>
    ${amountField("Starting balance", account?.cents ?? null)}
    <p class="field-note">Enter what is already in this account once. To add new money later, use Add money.</p>
    <label><span>Account name</span><input class="field" name="name" maxlength="48" placeholder="Optional"
      value="${escape(account?.name ?? "")}"></label>
    <label><span>Balance as of</span><input class="field" type="date" name="date" required max="${localDay()}"
      value="${escape(account?.date ?? localDay())}"></label>
    <p class="form-error" id="sheet-error" role="alert" hidden></p>
    <button class="btn btn-primary" type="submit">Save account</button>
  </form>`);
}

function depositDialog(deposit = null, selected = null) {
  if (!state.book.accounts.length) return accountDialog();
  dialog(deposit ? "Edit money added" : "Add money", `<form id="deposit-form" class="form-stack" data-id="${escape(deposit?.id ?? "")}">
    ${amountField("Amount", deposit?.cents ?? null, !deposit)}
    <p class="field-note">${deposit ? "Edit this one entry to correct it." : "This amount is added to your existing tracked balance once."} Moving money between your accounts? Use Transfer.</p>
    <label><span>Account</span><span class="select-wrap"><select class="field" name="account" required>
      ${accountOptions(state.book.accounts, deposit?.account ?? selected)}</select>${icon("down", true)}</span></label>
    <label><span>Note</span><input class="field" type="text" name="note" maxlength="160" placeholder="Optional"
      value="${escape(deposit?.note ?? "")}"></label>
    <label><span>Date</span><input class="field" type="date" name="date" required max="${localDay()}"
      value="${escape(deposit?.date ?? localDay())}"></label>
    <p class="form-error" id="sheet-error" role="alert" hidden></p>
    <div class="sheet-actions">
      ${deposit ? `<button class="btn btn-danger" type="button" data-action="confirm-deposit-delete" data-id="${escape(deposit.id)}">Delete</button>` : ""}
      <button class="btn btn-primary" type="submit">Save money added</button>
    </div>
  </form>`);
}

function transferDialog(entry = null) {
  if (state.book.accounts.length < 2) return accountDialog();
  dialog(entry ? "Edit transfer" : "Transfer money", `<form id="transfer-form" class="form-stack" data-id="${escape(entry?.id ?? "")}">
    ${amountField("Amount", entry?.cents ?? null, !entry)}
    <label><span>From</span><span class="select-wrap"><select class="field" name="from" required>
      ${accountOptions(state.book.accounts, entry?.from ?? state.book.accounts[0].id)}</select>${icon("down", true)}</span></label>
    <label><span>To</span><span class="select-wrap"><select class="field" name="to" required>
      ${accountOptions(state.book.accounts, entry?.to ?? state.book.accounts[1].id)}</select>${icon("down", true)}</span></label>
    <p class="field-note">Moves money between your accounts. Your total tracked balance stays the same. This is not income or an expense.</p>
    <label><span>Note</span><input class="field" name="note" maxlength="160" placeholder="Optional" value="${escape(entry?.note ?? "")}"></label>
    <label><span>Date</span><input class="field" name="date" type="date" required max="${localDay()}" value="${entry?.date ?? localDay()}"></label>
    <p class="form-error" id="sheet-error" role="alert" hidden></p>
    <div class="sheet-actions">${entry ? `<button class="btn btn-danger" type="button" data-action="confirm-transfer-delete" data-id="${escape(entry.id)}">Delete</button>` : ""}
      <button class="btn btn-primary" type="submit">Save transfer</button></div>
  </form>`);
}

function categoryDialog(category = null) {
  dialog(category ? "Edit category" : "Add category", `<form id="category-form" class="form-stack" data-id="${escape(category?.id ?? "")}">
    <label><span>Name</span><input class="field" name="name" type="text" required maxlength="32"
      placeholder="Category name" value="${escape(category?.name ?? "")}" data-initial-focus></label>
    <label class="daily-toggle"><input type="checkbox" name="daily" ${category?.daily ? "checked" : ""}>
      <span><strong>Daily</strong><small>Show a spending balance for today.</small></span></label>
    <div data-daily-limit ${category?.daily ? "" : "hidden"}>
      <label><span>Limit per pay period</span><span class="peso-field"><span aria-hidden="true">₱</span>
        <input class="field money field-compact" name="pay-period-limit" maxlength="20" inputmode="decimal"
          placeholder="Use monthly limit" autocomplete="off"
          value="${category?.payPeriodLimit == null ? "" : amountInput(category.payPeriodLimit)}"
          ${category?.daily ? "" : "disabled"}></span></label>
      <p class="field-note">Leave blank to use your monthly limit. Set your payday in Budgets.</p>
    </div>
    <p class="form-error" id="sheet-error" role="alert" hidden></p>
    <div class="sheet-actions">
      ${category ? `<button class="btn${category.archived ? "" : " btn-danger"}" type="button" data-action="category-status"
        data-id="${escape(category.id)}">${category.archived ? "Restore category" : "Archive category"}</button>` : ""}
      <button class="btn btn-primary" type="submit">Save category</button>
    </div>
    ${category ? `<button class="text-button remove-category" type="button" data-action="confirm-remove-category"
      data-id="${escape(category.id)}">Remove category</button>` : ""}
  </form>`);
}

function paydaySummary(plan) {
  const period = paydayWindow(plan);
  return period ? fullDate(period.next) : "Set your next payday";
}

function paydayDialog() {
  const plan = state.book.payday;
  const today = localDay();
  const period = paydayWindow(plan, today);
  const start = period?.start ?? (plan?.next && plan.next <= today ? plan.next : today);
  dialog("Payday plan", `<form id="payday-form" class="form-stack">
    <input type="hidden" name="repeat" value="manual">
    <p class="field-note">For daily spending guidance only. This never adds money. Set your next payday manually after each pay period.</p>
    <label data-payday-next><span>Next payday</span><input class="field" name="next" type="date"
      min="${shiftDay(today, 1)}" value="${period?.next ?? shiftDay(today, 1)}" required></label>
    <label data-payday-start><span>Pay period start</span><input class="field" name="start" type="date"
      max="${today}" value="${start}" required>
      <span class="field-note">Expenses from this date count toward your pay-period limit.</span></label>
    <p class="form-error" id="sheet-error" role="alert" hidden></p>
    <button class="btn btn-primary" type="submit">Save payday</button>
  </form>`);
  updatePaydayFields(document.getElementById("payday-form"));
}

function updatePaydayFields(form) {
  const repeat = form.elements.repeat.value;
  const showNext = repeat !== "twice-monthly";
  const showStart = repeat === "manual";
  form.querySelector("[data-payday-next]").hidden = !showNext;
  form.elements.next.disabled = !showNext;
  form.querySelector("[data-payday-start]").hidden = !showStart;
  form.elements.start.disabled = !showStart;
}

function settingsDialog() {
  dialog("Settings", `<div class="settings-items">
    <section class="settings-card">
      <h3>Payday</h3>
      <p>${state.book.payday ? escape(paydaySummary(state.book.payday)) : "Choose when you get paid to set daily spending balances."}</p>
      <div class="sheet-actions"><button class="btn" type="button" data-action="payday-plan">${state.book.payday ? "Edit payday" : "Set payday"}</button></div>
    </section>
    <section class="settings-card">
      <h3>Quick log</h3>
      <p>Use this link to open the expense form from your iPhone’s Action Button or Back Tap.</p>
      <div class="sheet-actions"><button type="button" class="btn" data-action="copy-url">
        ${icon("link", true)} Copy quick-log link</button></div>
      <p id="quick-url-status" role="status" hidden></p>
      <label id="quick-url-fallback" hidden><span class="sr-only">Quick-log link</span>
        <input id="quick-url-text" class="field" type="text" readonly></label>
      <details><summary>Set up on iPhone</summary>
        <ol><li>In Shortcuts, create a shortcut with the <strong>Open URLs</strong> action and paste your link.</li>
          <li>Assign it under <strong>Settings → Action Button → Shortcut</strong> or <strong>Accessibility → Touch → Back Tap</strong>.</li></ol>
      </details>
    </section>
    <section class="settings-card">
      <h3>Home Screen</h3>
      <p>In Safari, open the Share menu and choose <strong>Add to Home Screen</strong>.</p>
    </section>
    <section class="settings-card">
      <h3>Your data</h3>
      <p>Export a backup to move your ledger to another device or restore it later.</p>
      <div class="sheet-actions">
        <button type="button" class="btn" data-action="backup">${icon("download", true)} Export backup</button>
        <button type="button" class="btn" data-action="import">Import backup</button>
        <input type="file" id="backup-file" accept=".json,application/json" hidden>
      </div>
      <p class="form-error" id="sheet-error" role="alert" hidden></p>
    </section>
    <section class="settings-card danger-card">
      <h3>Reset all data</h3>
      <p>Delete all accounts, balances, expenses, money added, transfers, custom categories, budget limits, and payday settings in this browser. Start again at ₱0.</p>
      <div class="sheet-actions"><button type="button" class="btn btn-danger" data-action="confirm-reset">Reset all data</button></div>
    </section>
  </div>`);
}

function confirmReset() {
  dialog("Reset all data?", `<form id="reset-form" class="form-stack">
    <p class="muted">This permanently deletes your TapPeso data in this browser and starts you at ₱0. Export a backup first if you want to keep a copy.</p>
    <button class="btn" type="button" data-action="backup">${icon("download", true)} Export backup first</button>
    <label><span>Type RESET to confirm</span><input class="field" name="confirmation" autocomplete="off" autocapitalize="characters" spellcheck="false" required placeholder="RESET"></label>
    <p class="form-error" id="sheet-error" role="alert" hidden></p>
    <div class="sheet-actions"><button class="btn" type="button" data-action="settings">Cancel</button>
      <button class="btn btn-danger" type="submit">Delete everything and start fresh</button></div>
  </form>`);
}

async function resetAllData(data) {
  if (data.get("confirmation") !== "RESET") throw new Error("Type RESET exactly to delete all data.");
  await withWriteLock(() => {
    try { state = resetState(localStorage); }
    catch { throw new Error("Your data could not be reset. Check your browser storage and try again."); }
    storageNotice = "";
  });
  sheet.close();
  month = currentMonth();
  activityCategory = activityQuery = activityType = "";
  editingLimits = false;
  navigate("overview");
  flash("All data reset. Your balance is ₱0.");
}

function setError(id, error) {
  const element = document.getElementById(id);
  if (!element) return;
  element.textContent = error;
  element.hidden = !error;
}

function withWriteLock(operation) {
  return navigator.locks ? navigator.locks.request("tap-peso-ledger", operation) : Promise.resolve().then(operation);
}

async function changeState(update, backup = null, expectedEpoch = state.epoch) {
  await withWriteLock(() => {
    let next;
    try {
      next = backup ? { version: 1, mode: "personal", epoch: newId(), book: backup } : readState(localStorage);
    } catch {
      throw new Error("Tap Peso couldn’t read your saved budget. Check your storage settings or restore a backup.");
    }
    if (!backup && next.epoch !== expectedEpoch) throw new Error("Your data was reset or restored in another tab. Reopen the form and try again.");
    update?.(next);
    next.book = checkedBook(next.book);
    try {
      writeState(localStorage, next);
    } catch {
      throw new Error("Your changes couldn’t be saved. Check your browser’s available storage and try again.");
    }
    state = next;
    storageNotice = "";
  });
}

function transactionDate(data) {
  const date = String(data.get("date"));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > localDay()) {
    throw new Error("Choose today or an earlier date.");
  }
  return date;
}

function draftId(form) {
  return form.dataset.id || (form.dataset.draftId ||= newId());
}

function accountFor(book, id, date) {
  const account = book.accounts.find(entry => entry.id === id);
  if (!account) throw new Error("Select an available account.");
  if (date < account.date) throw new Error(`Choose a date on or after ${shortDate(account.date)}, when this balance starts.`);
  return account;
}

async function saveExpense(form, data) {
  const cents = parseAmount(data.get("amount"));
  if (cents === null || cents <= 0) throw new Error("Enter a peso amount greater than zero with up to two decimal places.");
  const date = transactionDate(data);
  const category = String(data.get("category"));
  const note = String(data.get("note")).trim();
  const account = data.get("account") || null;
  const originalId = form.dataset.id;
  const id = draftId(form);
  await changeState(next => {
    const original = next.book.expenses.find(expense => expense.id === id);
    if (originalId && !original) throw new Error("This expense has already been deleted.");
    if (!next.book.categories.some(entry => entry.id === category && (!entry.archived || original?.category === category))) {
      throw new Error("This category is unavailable. Reopen the expense to choose an active category.");
    }
    accountFor(next.book, account, date);
    const expense = { id, cents, category, note, date, account, created: original?.created ?? Date.now() };
    if (original) next.book.expenses = next.book.expenses.map(entry => entry.id === id ? expense : entry);
    else next.book.expenses.push(expense);
    next.mode = "personal";
  });
  month = date.slice(0, 7);
  sheet.close();
  render();
  flash(originalId ? "Expense updated." : "Expense logged.");
}

async function saveAccount(form, data) {
  const cents = parseAmount(data.get("amount"));
  const institution = String(data.get("institution"));
  const date = transactionDate(data);
  const name = String(data.get("name")).trim() || institutionName(institution);
  if (!institutionName(institution)) throw new Error("Choose a bank, wallet, or cash.");
  if (cents === null) throw new Error("Enter a valid starting balance in pesos.");
  if (name.length > 48) throw new Error("Use an account name of up to 48 characters.");
  const id = draftId(form);
  await changeState(next => {
    if ([...next.book.expenses, ...next.book.deposits, ...next.book.transfers].some(entry =>
      (entry.account === id || entry.from === id || entry.to === id) && entry.date < date)) {
      throw new Error("Choose a starting date on or before this account’s first recorded transaction.");
    }
    const account = { id, institution, name, date, cents };
    const index = next.book.accounts.findIndex(entry => entry.id === id);
    if (index < 0) next.book.accounts.push(account);
    else next.book.accounts[index] = account;
  });
  month = date.slice(0, 7);
  sheet.close();
  render();
  flash(form.dataset.id ? "Account updated." : "Account added.");
}

async function saveDeposit(form, data) {
  const cents = parseAmount(data.get("amount"));
  if (cents === null || cents <= 0) throw new Error("Enter an amount greater than zero.");
  const date = transactionDate(data);
  const account = String(data.get("account"));
  const note = String(data.get("note")).trim();
  const id = draftId(form);
  await changeState(next => {
    accountFor(next.book, account, date);
    const index = next.book.deposits.findIndex(entry => entry.id === id);
    if (form.dataset.id && index < 0) throw new Error("This entry has already been deleted.");
    const deposit = { id, date, account, cents, note, created: next.book.deposits[index]?.created ?? Date.now() };
    if (index < 0) next.book.deposits.push(deposit);
    else next.book.deposits[index] = deposit;
  });
  month = date.slice(0, 7);
  sheet.close();
  render();
  flash(form.dataset.id ? "Money entry updated." : "Money added.");
}

async function saveTransfer(form, data) {
  const cents = parseAmount(data.get("amount"));
  if (cents === null || cents <= 0) throw new Error("Enter an amount greater than zero.");
  const date = transactionDate(data);
  const from = String(data.get("from"));
  const to = String(data.get("to"));
  if (from === to) throw new Error("Choose two different accounts.");
  const note = String(data.get("note")).trim();
  const id = draftId(form);
  await changeState(next => {
    accountFor(next.book, from, date);
    accountFor(next.book, to, date);
    const index = next.book.transfers.findIndex(entry => entry.id === id);
    if (form.dataset.id && index < 0) throw new Error("This transfer has already been deleted.");
    const entry = { id, from, to, cents, date, note, created: next.book.transfers[index]?.created ?? Date.now() };
    if (index < 0) next.book.transfers.push(entry);
    else next.book.transfers[index] = entry;
  });
  month = date.slice(0, 7);
  sheet.close();
  render();
  flash(form.dataset.id ? "Transfer updated." : "Money transferred. Total balance unchanged.");
}

function confirmDelete(id, deposit = false) {
  dialog(deposit ? "Delete money entry?" : "Delete expense?", `<p class="muted">This removes the entry from Activity and updates your totals.</p>
    <p class="form-error" id="sheet-error" role="alert" hidden></p>
    <div class="sheet-actions" style="margin-top: 16px">
      <button class="btn" type="button" data-action="${deposit ? "edit-deposit" : "edit-expense"}" data-id="${escape(id)}">Cancel</button>
      <button class="btn btn-danger" type="button" data-action="${deposit ? "delete-deposit" : "delete-expense"}" data-id="${escape(id)}">${deposit ? "Delete entry" : "Delete expense"}</button>
    </div>`);
}

async function deleteEntry(id, deposit) {
  const table = deposit ? "deposits" : "expenses";
  await changeState(next => { next.book[table] = next.book[table].filter(entry => entry.id !== id); });
  sheet.close();
  render();
  flash(deposit ? "Money entry deleted." : "Expense deleted.");
}

async function saveLimits(data) {
  const limits = new Map();
  for (const [id, text] of data) {
    const cents = text.trim() ? parseAmount(text) : null;
    if (text.trim() && cents === null) {
      const label = state.book.categories.find(category => category.id === id)?.name || "this category";
      throw new Error(`Enter a valid peso limit for ${label}, or leave it blank.`);
    }
    limits.set(id, cents);
  }
  await changeState(next => {
    const monthLimits = next.book.monthlyLimits[month] ??= {};
    for (const category of next.book.categories.filter(entry => !entry.archived)) {
      if (!limits.has(category.id)) continue;
      const cents = limits.get(category.id);
      if (cents === null) delete monthLimits[category.id];
      else monthLimits[category.id] = cents;
    }
  });
  editingLimits = false;
  render();
  flash("Monthly limits saved.");
}

async function saveCategory(id, data) {
  const name = String(data.get("name")).trim();
  if (!name || name.length > 32) throw new Error("Enter a category name up to 32 characters.");
  const daily = data.get("daily") === "on";
  const input = String(data.get("pay-period-limit") ?? "").trim();
  const payPeriodLimit = input ? parseAmount(input) : null;
  if (daily && input && payPeriodLimit === null) throw new Error("Enter a valid peso limit per pay period.");
  await changeState(next => {
    if (next.book.categories.some(category => category.id !== id && !category.removed &&
        category.name.toLocaleLowerCase("en-PH") === name.toLocaleLowerCase("en-PH"))) {
      throw new Error("A category with that name already exists.");
    }
    if (id) {
      const category = next.book.categories.find(entry => entry.id === id);
      if (!category || category.removed) throw new Error("This category is unavailable.");
      category.name = name;
      category.daily = daily;
      if (daily) category.payPeriodLimit = payPeriodLimit;
    } else {
      const tone = TONES[next.book.categories.length % TONES.length];
      next.book.categories.push({ id: newId(), name, tone, icon: "tag", archived: false, daily, payPeriodLimit });
    }
  });
  sheet.close();
  render();
  flash(id ? "Category updated." : "Category added.");
}

async function savePayday(data) {
  const plan = makePayday(data.get("repeat"), data.get("next"), data.get("start"));
  await changeState(next => {
    next.book.payday = plan;
    next.mode = "personal";
  });
  sheet.close();
  render();
  flash("Payday saved.");
}

async function changeCategoryStatus(id) {
  const archived = !state.book.categories.find(category => category.id === id)?.archived;
  await changeState(next => {
    const category = next.book.categories.find(entry => entry.id === id);
    if (!category || category.removed) throw new Error("This category is unavailable.");
    if (archived && !category.archived && next.book.categories.filter(entry => !entry.archived).length === 1) {
      throw new Error("Keep at least one active category.");
    }
    category.archived = archived;
  });
  sheet.close();
  render();
  flash(archived ? "Category archived. Past expenses are still in Activity." : "Category restored.");
}

function confirmRemoveCategory(id) {
  const category = state.book.categories.find(entry => entry.id === id);
  if (!category || category.removed) return;
  const count = state.book.expenses.filter(entry => entry.category === id).length;
  dialog(`Remove ${category.name}?`, `<p class="muted">This removes the category and its monthly limit.
    ${count ? `Its ${count} ${count === 1 ? "expense will" : "expenses will"} still appear in Activity.` : ""}</p>
    <p class="form-error" id="sheet-error" role="alert" hidden></p>
    <div class="sheet-actions" style="margin-top: 16px">
      <button class="btn" type="button" data-action="edit-category" data-id="${escape(id)}">Cancel</button>
      <button class="btn btn-danger" type="button" data-action="remove-category" data-id="${escape(id)}">Remove category</button>
    </div>`);
}

async function removeCategory(id) {
  await changeState(next => {
    const category = next.book.categories.find(entry => entry.id === id);
    if (!category || category.removed) return;
    if (!category.archived && next.book.categories.filter(entry => !entry.archived).length === 1) {
      throw new Error("Add another category before removing your last active category.");
    }
    for (const limits of Object.values(next.book.monthlyLimits)) delete limits[id];
    if (next.book.expenses.some(entry => entry.category === id)) {
      category.archived = true;
      category.removed = true;
    } else {
      next.book.categories = next.book.categories.filter(entry => entry.id !== id);
    }
  });
  sheet.close();
  render();
  flash("Category removed.");
}

function download(content, filename, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function quickLogURL() {
  const url = new URL(location.href);
  url.hash = "";
  url.search = "?log=1";
  return url.href;
}

async function copyQuickLog() {
  try {
    await navigator.clipboard.writeText(quickLogURL());
    const status = document.getElementById("quick-url-status");
    if (status) {
      status.hidden = false;
      status.textContent = "Quick-log link copied.";
    }
  } catch {
    const label = document.getElementById("quick-url-fallback");
    const text = document.getElementById("quick-url-text");
    text.value = quickLogURL();
    label.hidden = false;
    text.focus();
    text.select();
  }
}

async function restoreBackup(file) {
  try {
    if (file.size > 8_000_000) throw new Error("This backup is too large to restore in the browser.");
    let raw;
    try { raw = JSON.parse(await file.text()); }
    catch { throw new Error("Choose a valid Tap Peso JSON backup."); }
    if (raw?.format !== "tap-peso" || raw?.version !== 1) throw new Error("Choose a Tap Peso JSON backup.");
    const book = checkedBook(raw.book);
    if ((hasLedger(state.book) || storageNotice) &&
        !window.confirm("Replace your saved budget and activity with this backup?")) return;
    await changeState(null, book);
    sheet.close();
    activityQuery = "";
    activityCategory = "";
    activityType = "";
    navigate("overview");
    flash("Backup restored.");
  } catch (error) {
    setError("sheet-error", error.message);
  }
}

document.addEventListener("click", async event => {
  const link = event.target.closest("[data-screen], .brand");
  if (link && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    navigate(link.dataset.screen || "overview");
    return;
  }
  const control = event.target.closest("button[data-action]");
  if (!control || control.disabled) return;
  const { action, id } = control.dataset;
  try {
    switch (action) {
      case "previous-month":
      case "next-month":
        month = shiftMonth(month, action === "previous-month" ? -1 : 1);
        render();
        main.querySelector(`[data-action="${action}"]:not(:disabled)`)?.focus({ preventScroll: true });
        break;
      case "log":
        expenseDialog();
        break;
      case "edit-expense": {
        const expense = state.book.expenses.find(entry => entry.id === id);
        if (expense) expenseDialog(expense);
        else flash("This expense has been deleted.", true);
        break;
      }
      case "confirm-delete":
        confirmDelete(id);
        break;
      case "confirm-deposit-delete":
        confirmDelete(id, true);
        break;
      case "delete-expense":
      case "delete-deposit":
        control.disabled = true;
        await deleteEntry(id, action === "delete-deposit");
        break;
      case "settings":
        settingsDialog();
        break;
      case "confirm-reset":
        confirmReset();
        break;
      case "payday-plan":
        paydayDialog();
        break;
      case "close-sheet":
        sheet.close();
        break;
      case "add-account":
        accountDialog();
        break;
      case "edit-account": {
        const account = state.book.accounts.find(entry => entry.id === id);
        if (account) accountDialog(account);
        break;
      }
      case "add-deposit":
        depositDialog(null, id);
        break;
      case "transfer":
        transferDialog();
        break;
      case "edit-transfer": {
        const entry = state.book.transfers.find(entry => entry.id === id);
        if (entry) transferDialog(entry);
        else flash("This transfer has been deleted.", true);
        break;
      }
      case "confirm-transfer-delete":
        dialog("Delete transfer?", `<p class="muted">This reverses the transfer between both accounts. Your total balance stays the same.</p>
          <p class="form-error" id="sheet-error" role="alert" hidden></p>
          <div class="sheet-actions"><button class="btn" data-action="edit-transfer" data-id="${escape(id)}">Cancel</button>
          <button class="btn btn-danger" data-action="delete-transfer" data-id="${escape(id)}">Delete transfer</button></div>`);
        break;
      case "delete-transfer":
        await changeState(next => { next.book.transfers = next.book.transfers.filter(entry => entry.id !== id); });
        sheet.close();
        render();
        flash("Transfer deleted.");
        break;
      case "edit-deposit": {
        const deposit = state.book.deposits.find(entry => entry.id === id);
        if (deposit) depositDialog(deposit);
        else flash("This money entry has already been deleted.", true);
        break;
      }
      case "add-category":
        categoryDialog();
        break;
      case "edit-category":
        categoryDialog(state.book.categories.find(category => category.id === id));
        break;
      case "category-status":
        control.disabled = true;
        await changeCategoryStatus(id);
        break;
      case "confirm-remove-category":
        confirmRemoveCategory(id);
        break;
      case "remove-category":
        control.disabled = true;
        await removeCategory(id);
        break;
      case "copy-url":
        await copyQuickLog();
        break;
      case "csv": {
        const book = activeBook();
        download(expenseCSV(filteredExpenses(book), book.categories, book.accounts), `tap-peso-expenses-${month}.csv`, "text/csv;charset=utf-8");
        break;
      }
      case "backup":
        download(JSON.stringify({ format: "tap-peso", version: 1, book: state.book }, null, 2),
          `tap-peso-backup-${localDay()}.json`, "application/json");
        break;
      case "import":
        document.getElementById("backup-file").click();
        break;
    }
  } catch (error) {
    if (document.getElementById("sheet-error")) setError("sheet-error", error.message);
    else flash(error.message, true);
  } finally {
    if (control.isConnected) control.disabled = false;
  }
});

document.addEventListener("submit", async event => {
  const form = event.target;
  if (!["expense-form", "limits-form", "category-form", "account-form", "deposit-form", "transfer-form", "payday-form", "reset-form"].includes(form.id)) return;
  event.preventDefault();
  const button = form.querySelector('[type="submit"]');
  if (button.disabled) return;
  const data = new FormData(form);
  const errorId = form.id === "limits-form" ? "limits-error" : "sheet-error";
  setError(errorId, "");
  button.disabled = true;
  try {
    if (form.id !== "reset-form" && form.dataset.epoch && form.dataset.epoch !== readState(localStorage).epoch) {
      throw new Error("Your data was reset or restored. Close this form and try again.");
    }
    if (form.id === "expense-form") await saveExpense(form, data);
    if (form.id === "limits-form") await saveLimits(data);
    if (form.id === "category-form") await saveCategory(form.dataset.id, data);
    if (form.id === "account-form") await saveAccount(form, data);
    if (form.id === "deposit-form") await saveDeposit(form, data);
    if (form.id === "transfer-form") await saveTransfer(form, data);
    if (form.id === "payday-form") await savePayday(data);
    if (form.id === "reset-form") await resetAllData(data);
  } catch (error) {
    setError(errorId, error.message);
  } finally {
    if (button.isConnected) button.disabled = false;
  }
});

main.addEventListener("input", event => {
  if (event.target.id === "activity-search") {
    activityQuery = event.target.value;
    renderActivityResults();
  }
  const share = event.target.closest("#limits-form input")?.closest(".plan-row")?.querySelector(".limit-share");
  if (share) {
    editingLimits = true;
    const cents = parseAmount(event.target.value);
    const percent = cents === null ? null : percentOf(cents, Number(share.dataset.funds));
    share.textContent = percent ? `${percent} of planned limits` : "";
  }
});

document.addEventListener("change", event => {
  const { form, name } = event.target;
  if (form?.id === "category-form" && name === "daily") {
    form.querySelector("[data-daily-limit]").hidden = !event.target.checked;
    form.elements["pay-period-limit"].disabled = !event.target.checked;
  }
  if (form?.id === "payday-form" && name === "repeat") updatePaydayFields(form);
  if (form?.id === "expense-form" && (name === "category" || name === "date")) updateExpenseDaily();
  if (event.target.id === "activity-category") {
    activityCategory = event.target.value;
    renderActivityResults();
  }
  if (event.target.id === "activity-type") {
    activityType = event.target.value;
    if (activityType && activityType !== "expenses") activityCategory = "";
    render();
    document.getElementById("activity-type")?.focus({ preventScroll: true });
  }
  if (event.target.id === "backup-file" && event.target.files.length) {
    restoreBackup(event.target.files[0]);
    event.target.value = "";
  }
});

sheet.addEventListener("close", () => {
  if (dialogOpener?.isConnected) dialogOpener.focus({ preventScroll: true });
});
sheet.addEventListener("click", event => { if (event.target === sheet) sheet.close(); });
window.addEventListener("hashchange", () => {
  if (location.hash === "#main") return;
  const next = preferredScreen() || "overview";
  if (next !== view) navigate(next, false);
});
window.addEventListener("storage", event => {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  const previousEpoch = state.epoch;
  state = initialState();
  if (state.epoch !== previousEpoch) {
    sheet.close();
    editingLimits = false;
    activityCategory = activityQuery = activityType = "";
    flash("Data changed in another tab. Showing the latest ledger.");
  }
  if (!sheet.open && !editingLimits) render();
});

function refreshDate() {
  const today = localDay();
  if (today === lastCurrentDay) return;
  if (month === lastCurrentDay.slice(0, 7)) month = today.slice(0, 7);
  lastCurrentDay = today;
  if (sheet.open) updateExpenseDaily();
  else if (!editingLimits) render();
}

function scheduleDateRefresh() {
  const midnight = new Date();
  midnight.setHours(24, 0, 0, 100);
  window.setTimeout(() => {
    refreshDate();
    scheduleDateRefresh();
  }, midnight - Date.now());
}

document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshDate(); });
render();
scheduleDateRefresh();
if (new URLSearchParams(location.search).get("log") === "1") expenseDialog();
if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
