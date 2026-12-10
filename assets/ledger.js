import { institutionName } from "./institutions.js";

export const MAX_CENTS = 99_999_999_999;
export const STORAGE_KEY = "tappeso.ledger.v2";
const oldStorageKey = "tappeso.ledger.v1";

export const BASE_CATEGORIES = [
  { id: "food", name: "Food", tone: "violet", icon: "food" },
  { id: "commute", name: "Commute", tone: "blue", icon: "commute" },
  { id: "mama", name: "Mama", tone: "rose", icon: "heart" },
  { id: "bills", name: "Bills", tone: "amber", icon: "receipt" },
  { id: "buffer", name: "Buffer", tone: "mint", icon: "shield" },
];

export const TONES = ["violet", "blue", "rose", "amber", "mint"];
const validIcons = new Set(BASE_CATEGORIES.map(category => category.icon).concat("tag"));
const idPattern = /^[a-zA-Z0-9-]{1,64}$/;
const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
const dayMilliseconds = 86_400_000;
export const PAYDAY_REPEATS = [
  { value: "manual", label: "Set each payday" },
  { value: "weekly", label: "Every 7 days", days: 7 },
  { value: "biweekly", label: "Every 14 days", days: 14 },
  { value: "fifteen-days", label: "Every 15 days", days: 15 },
  { value: "twice-monthly", label: "15th and last day of the month" }
];
const emptyLimits = () => Object.create(null);
const dateLabel = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric" });
const shortDateLabel = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" });
const historyDateLabel = new Intl.DateTimeFormat("en-PH", {
  weekday: "long", month: "short", day: "numeric"
});
const pesos = new Intl.NumberFormat("en-PH", {
  style: "currency", currency: "PHP", minimumFractionDigits: 0, maximumFractionDigits: 0
});
const centavos = new Intl.NumberFormat("en-PH", {
  style: "currency", currency: "PHP", minimumFractionDigits: 2, maximumFractionDigits: 2
});
const percentage = new Intl.NumberFormat("en-PH", {
  style: "percent", maximumFractionDigits: 1
});

export function localDay(date = new Date()) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function currentMonth() {
  return localDay().slice(0, 7);
}

function localDate(date) {
  return new Date(`${date}T12:00:00`);
}

function validDate(value) {
  if (typeof value !== "string" || !dayPattern.test(value)) return false;
  const date = localDate(value);
  return !Number.isNaN(date.valueOf()) && localDay(date) === value;
}

function dayNumber(date) {
  return Date.parse(`${date}T00:00:00Z`) / dayMilliseconds;
}

function dayFromNumber(day) {
  return new Date(day * dayMilliseconds).toISOString().slice(0, 10);
}

export function shiftDay(date, count) {
  return dayFromNumber(dayNumber(date) + count);
}

function checkedPayday(raw) {
  if (raw == null) return null;
  const rule = PAYDAY_REPEATS.find(option => option.value === raw.repeat);
  if (rule?.value === "twice-monthly") return { repeat: rule.value };
  if (!rule || !validDate(raw.next) ||
      (rule.value === "manual" && (!validDate(raw.start) || raw.start >= raw.next))) {
    throw new Error("The ledger contains an invalid payday plan.");
  }
  return { repeat: rule.value, next: raw.next, ...(rule.value === "manual" ? { start: raw.start } : {}) };
}

export function makePayday(repeat, next, start, today = localDay()) {
  const rule = PAYDAY_REPEATS.find(option => option.value === repeat);
  if (!rule) throw new Error("Choose a payday schedule.");
  if (repeat === "twice-monthly") return { repeat };
  if (!validDate(next) || next <= today) throw new Error("Choose a payday after today.");
  if (repeat === "manual" && (!validDate(start) || start > today)) {
    throw new Error("Choose a pay period start on or before today.");
  }
  if (rule.days && dayNumber(next) - dayNumber(today) > rule.days) {
    throw new Error(`Choose a next payday within ${rule.days} days for this schedule.`);
  }
  return checkedPayday({ repeat, next, start });
}

export function paydayWindow(plan, today = localDay()) {
  if (!plan) return null;
  const day = dayNumber(today);
  let start;
  let next;
  if (plan.repeat === "twice-monthly") {
    const month = today.slice(0, 7);
    const nextMonth = shiftMonth(month, 1);
    const fifteenth = dayNumber(`${month}-15`);
    const monthEnd = dayNumber(`${nextMonth}-01`) - 1;
    if (day < fifteenth) {
      start = dayNumber(`${month}-01`) - 1;
      next = fifteenth;
    } else if (day < monthEnd) {
      start = fifteenth;
      next = monthEnd;
    } else {
      start = monthEnd;
      next = dayNumber(`${nextMonth}-15`);
    }
  } else if (plan.repeat === "manual") {
    start = dayNumber(plan.start);
    next = dayNumber(plan.next);
    if (day < start || day >= next) return null;
  } else {
    const days = PAYDAY_REPEATS.find(rule => rule.value === plan.repeat).days;
    const anchor = dayNumber(plan.next);
    const periods = Math.max(0, Math.floor((day - anchor) / days) + 1);
    next = anchor + periods * days;
    start = next - days;
  }
  return { start: dayFromNumber(start), next: dayFromNumber(next), days: next - day };
}

export function dailyBalance(book, category, today = localDay(), window = paydayWindow(book.payday, today)) {
  if (!category?.daily || category.archived || !window) return null;
  const monthly = limitsForMonth(book, today.slice(0, 7))[category.id] ?? null;
  const perPayday = category.payPeriodLimit ?? null;
  const limit = perPayday ?? monthly;
  if (limit === null) return null;

  const monthStart = `${today.slice(0, 7)}-01`;
  const periodStart = perPayday === null ? monthStart : window.start;
  let spentBefore = 0;
  let spentThisMonthBefore = 0;
  let spentToday = 0;
  for (const expense of book.expenses) {
    if (expense.category !== category.id || expense.date > today) continue;
    if (expense.date === today) {
      spentToday += expense.cents;
    } else {
      if (expense.date >= periodStart) spentBefore += expense.cents;
      if (expense.date >= monthStart) spentThisMonthBefore += expense.cents;
    }
  }
  const pace = Math.floor(Math.max(0, limit - spentBefore) / window.days);
  const allowance = monthly === null ? pace : Math.min(pace, Math.max(0, monthly - spentThisMonthBefore));
  return {
    allowance, spentToday,
    left: Math.max(0, allowance - spentToday),
    over: Math.max(0, spentToday - allowance)
  };
}

export function monthText(month) {
  return dateLabel.format(localDate(`${month}-01`));
}

export function shortDate(date) {
  return shortDateLabel.format(localDate(date));
}

export function fullDate(date) {
  return historyDateLabel.format(localDate(date));
}

export function shiftMonth(month, step) {
  const date = localDate(`${month}-01`);
  date.setMonth(date.getMonth() + step);
  return localDay(date).slice(0, 7);
}

export function money(cents) {
  return (cents % 100 === 0 ? pesos : centavos).format(cents / 100);
}

export function percentOf(cents, total) {
  return total > 0 ? percentage.format(cents / total) : null;
}

export function amountInput(cents) {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

export function parseAmount(text) {
  const cleaned = String(text).trim().replace(/^₱\s*/, "");
  const match = cleaned.match(/^(\d{1,3}(?:,\d{3})+|\d*)(?:\.(\d{0,2}))?$/);
  if (!match || (!match[1] && !match[2])) return null;
  const units = Number(match[1].replaceAll(",", ""));
  const cents = units * 100 + Number((match[2] || "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents <= MAX_CENTS ? cents : null;
}

export function newId() {
  return globalThis.crypto?.randomUUID?.()
    ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function newBook() {
  return {
    categories: BASE_CATEGORIES.map(category => ({ ...category, archived: false })),
    limits: emptyLimits(),
    monthlyLimits: {},
    expenses: [],
    accounts: [],
    deposits: [],
    transfers: [],
    payday: null,
  };
}

export function newState() {
  return { version: 1, mode: "personal", epoch: newId(), book: newBook() };
}

export function limitsForMonth(book, month) {
  return book.monthlyLimits?.[month] ?? emptyLimits();
}

export function checkedBook(raw) {
  if (!raw || !Array.isArray(raw.categories) || !Array.isArray(raw.expenses)
      || !raw.limits || typeof raw.limits !== "object" || Array.isArray(raw.limits)) {
    throw new Error("This file is missing a Tap Peso ledger.");
  }

  const categoryIds = new Set();
  const categories = raw.categories.map(category => {
    if (!category || typeof category.id !== "string" || !idPattern.test(category.id)
        || categoryIds.has(category.id) || typeof category.name !== "string"
        || !category.name.trim() || category.name.length > 32
        || !TONES.includes(category.tone) || !validIcons.has(category.icon)
        || (category.payPeriodLimit != null && (!Number.isSafeInteger(category.payPeriodLimit)
          || category.payPeriodLimit < 0 || category.payPeriodLimit > MAX_CENTS))) {
      throw new Error("The backup contains an invalid category.");
    }
    categoryIds.add(category.id);
    return {
      id: category.id, name: category.name.trim(), tone: category.tone,
      icon: category.icon, archived: Boolean(category.archived || category.removed),
      removed: Boolean(category.removed),
      daily: category.daily === true,
      payPeriodLimit: category.payPeriodLimit ?? null
    };
  });
  if (!categories.some(category => !category.archived)) {
    throw new Error("Keep at least one active category.");
  }

  const accounts = parseAccounts(raw.accounts ?? []);
  const accountIds = new Set(accounts.map(account => account.id));

  const expenseIds = new Set();
  const expenses = raw.expenses.map(expense => {
    if (!expense || typeof expense.id !== "string" || !idPattern.test(expense.id)
        || expenseIds.has(expense.id) || !categoryIds.has(expense.category)
        || (expense.account != null && !accountIds.has(expense.account))
        || !Number.isSafeInteger(expense.cents) || expense.cents <= 0 || expense.cents > MAX_CENTS
        || typeof expense.note !== "string" || expense.note.length > 160 || !validDate(expense.date)
        || !Number.isSafeInteger(expense.created) || expense.created < 0) {
      throw new Error("The backup contains an invalid expense.");
    }
    expenseIds.add(expense.id);
    return {
      id: expense.id, cents: expense.cents, category: expense.category,
      note: expense.note, date: expense.date, created: expense.created, account: expense.account ?? null
    };
  });

  const validateLimits = values => {
    if (!values || typeof values !== "object" || Array.isArray(values)) {
      throw new Error("The backup contains invalid budget limits.");
    }
    const limits = emptyLimits();
    for (const [id, cents] of Object.entries(values)) {
      if (!categoryIds.has(id) || !Number.isSafeInteger(cents) || cents < 0 || cents > MAX_CENTS) {
        throw new Error("The backup contains an invalid budget limit.");
      }
      limits[id] = cents;
    }
    return limits;
  };
  const monthlyLimits = {};
  if (raw.monthlyLimits !== undefined) {
    if (!raw.monthlyLimits || typeof raw.monthlyLimits !== "object" || Array.isArray(raw.monthlyLimits)) {
      throw new Error("The backup contains invalid monthly limits.");
    }
    for (const [month, values] of Object.entries(raw.monthlyLimits)) {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error("The backup contains an invalid budget month.");
      monthlyLimits[month] = validateLimits(values);
    }
  } else if (Object.keys(raw.limits).length) {
    // Legacy limits were recurring. Keep them once, in the month of migration.
    monthlyLimits[currentMonth()] = validateLimits(raw.limits);
  }
  const plan = checkedPayday(raw.payday);
  const window = plan && paydayWindow(plan);
  const payday = window ? { repeat: "manual", start: window.start, next: window.next } : null;
  const deposits = parseDeposits(raw.deposits ?? [], accountIds);
  const transfers = parseTransfers(raw.transfers ?? [], accountIds);
  const dates = new Map(accounts.map(account => [account.id, account.date]));
  for (const entry of [...expenses, ...deposits, ...transfers]) {
    for (const account of entry.from ? [entry.from, entry.to] : [entry.account]) {
      if (account && entry.date < dates.get(account)) throw new Error("A transaction is dated before its account’s starting balance.");
    }
  }
  return { categories, limits: emptyLimits(), monthlyLimits, expenses, accounts, deposits, transfers, payday };
}

function parseTransfers(raw, accountIds) {
  if (!Array.isArray(raw)) throw new Error("The backup contains invalid transfers.");
  const ids = new Set();
  return raw.map(entry => {
    if (!entry || typeof entry.id !== "string" || !idPattern.test(entry.id) || ids.has(entry.id)
        || !accountIds.has(entry.from) || !accountIds.has(entry.to) || entry.from === entry.to
        || !validDate(entry.date) || !Number.isSafeInteger(entry.cents) || entry.cents <= 0 || entry.cents > MAX_CENTS
        || typeof entry.note !== "string" || entry.note.length > 160
        || !Number.isSafeInteger(entry.created) || entry.created < 0) {
      throw new Error("The backup contains an invalid transfer.");
    }
    ids.add(entry.id);
    return { id: entry.id, from: entry.from, to: entry.to, date: entry.date,
      cents: entry.cents, note: entry.note, created: entry.created };
  });
}

function parseAccounts(raw) {
  if (!Array.isArray(raw)) throw new Error("The backup contains invalid accounts.");
  const ids = new Set();
  return raw.map(account => {
    if (!account || typeof account.id !== "string" || !idPattern.test(account.id)
        || ids.has(account.id) || !institutionName(account.institution)
        || typeof account.name !== "string" || account.name.length > 48
        || !account.name.trim() || !validDate(account.date)
        || !Number.isSafeInteger(account.cents) || account.cents < 0 || account.cents > MAX_CENTS) {
      throw new Error("The backup contains an invalid account.");
    }
    ids.add(account.id);
    return { id: account.id, institution: account.institution, name: account.name.trim(),
      date: account.date, cents: account.cents };
  });
}

function parseDeposits(raw, accountIds) {
  if (!Array.isArray(raw)) throw new Error("The backup contains invalid deposits.");
  const ids = new Set();
  return raw.map(deposit => {
    if (!deposit || typeof deposit.id !== "string" || !idPattern.test(deposit.id)
        || ids.has(deposit.id) || !accountIds.has(deposit.account) || !validDate(deposit.date)
        || !Number.isSafeInteger(deposit.cents) || deposit.cents <= 0 || deposit.cents > MAX_CENTS
        || typeof deposit.note !== "string" || deposit.note.length > 160
        || !Number.isSafeInteger(deposit.created) || deposit.created < 0) {
      throw new Error("The backup contains an invalid deposit.");
    }
    ids.add(deposit.id);
    return { id: deposit.id, account: deposit.account, date: deposit.date,
      cents: deposit.cents, note: deposit.note, created: deposit.created };
  });
}

export function readState(storage) {
  const content = storage.getItem(STORAGE_KEY) ?? storage.getItem(oldStorageKey);
  if (content === null) {
    const state = newState();
    writeState(storage, state);
    return state;
  }
  const state = JSON.parse(content);
  if (state?.version !== 1 || !["sample", "personal"].includes(state.mode)) {
    throw new Error("The saved Tap Peso ledger could not be read.");
  }
  const next = { version: 1, mode: "personal", epoch: state.epoch ?? "legacy", book: checkedBook(state.book) };
  // Persist migrations once so a new month cannot repeat a legacy limit or sample.
  if (!state.book.monthlyLimits || state.mode === "sample" || !state.epoch) writeState(storage, next);
  return next;
}

export function writeState(storage, state) {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function resetState(storage) {
  const state = newState();
  writeState(storage, state);
  storage.removeItem(oldStorageKey);
  return state;
}

export function summarize(book, month) {
  const limits = limitsForMonth(book, month);
  const expenses = book.expenses.filter(expense => expense.date.startsWith(`${month}-`))
    .sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
  const totals = new Map();
  let spent = 0;
  for (const expense of expenses) {
    spent += expense.cents;
    totals.set(expense.category, (totals.get(expense.category) ?? 0) + expense.cents);
  }
  const entries = book.categories
    .filter(category => !category.removed && (!category.archived || totals.has(category.id)))
    .map(category => ({
      ...category, spent: totals.get(category.id) ?? 0,
      limit: category.archived ? null : limits[category.id] ?? null
    }));
  const planned = entries.filter(category => category.limit !== null);
  const limit = planned.length ? planned.reduce((sum, category) => sum + category.limit, 0) : null;
  return { expenses, entries, spent, limit, remaining: limit === null ? null : limit - spent };
}

export function hasLedger(book) {
  return Boolean(book.expenses.length || book.accounts.length || Object.keys(book.monthlyLimits ?? {}).length || book.payday
    || book.categories.length !== BASE_CATEGORIES.length
    || book.categories.some((category, index) => category.name !== BASE_CATEGORIES[index]?.name || category.archived || category.daily));
}

export function accountSummary(book, month) {
  const start = `${month}-01`;
  const end = `${shiftMonth(month, 1)}-01`;
  const through = month === currentMonth() ? shiftDay(localDay(), 1) : end;
  const accounts = new Map(book.accounts.filter(account => account.date < through)
    .map(account => [account.id, { ...account, balance: account.cents }]));
  const starting = [...accounts.values()].filter(account => account.date >= start)
    .reduce((total, account) => total + account.cents, 0);
  let added = 0;
  let spent = 0;
  let unassignedSpent = 0;
  for (const deposit of book.deposits) {
    const account = accounts.get(deposit.account);
    if (!account || deposit.date >= through) continue;
    account.balance += deposit.cents;
    if (deposit.date >= start) added += deposit.cents;
  }
  for (const expense of book.expenses) {
    if (expense.date >= through) continue;
    if (expense.date >= start) spent += expense.cents;
    const account = accounts.get(expense.account);
    if (!account) {
      unassignedSpent += expense.cents;
      continue;
    }
    account.balance -= expense.cents;
  }
  for (const transfer of book.transfers ?? []) {
    if (transfer.date >= through) continue;
    const from = accounts.get(transfer.from);
    const to = accounts.get(transfer.to);
    if (from) from.balance -= transfer.cents;
    if (to) to.balance += transfer.cents;
  }
  const list = [...accounts.values()];
  return { accounts: list, added, starting, spent, unassignedSpent,
    balance: list.reduce((total, account) => total + account.balance, 0) };
}

export function expenseCSV(expenses, categories, accounts = []) {
  const field = value => {
    const text = String(value);
    const safe = /^[\t\r\n\s]*[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const line = fields => fields.map(field).join(",");
  const names = new Map(categories.map(category => [category.id, category.name]));
  const accountNames = new Map(accounts.map(account => [account.id, account.name]));
  return "\uFEFF" + [
    line(["Date", "Category", "Note", "Amount (PHP)", "Paid from"]),
    ...expenses.map(expense => line([
      expense.date, names.get(expense.category) || "Other", expense.note, (expense.cents / 100).toFixed(2),
      accountNames.get(expense.account) || ""
    ]))
  ].join("\r\n");
}

