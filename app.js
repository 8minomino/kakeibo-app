const STORAGE_KEY = "kakeibo.entries.v1";

const categories = {
  expense: ["食費", "日用品", "住居", "交通", "通信", "医療", "娯楽", "教育", "その他"],
  income: ["給与", "副業", "臨時収入", "投資", "その他"],
};

const state = {
  entries: loadEntries(),
  month: toMonthValue(new Date()),
  typeFilter: "all",
};

const elements = {
  monthFilter: document.querySelector("#monthFilter"),
  prevMonth: document.querySelector("#prevMonth"),
  nextMonth: document.querySelector("#nextMonth"),
  entryForm: document.querySelector("#entryForm"),
  dateInput: document.querySelector("#dateInput"),
  amountInput: document.querySelector("#amountInput"),
  categoryInput: document.querySelector("#categoryInput"),
  memoInput: document.querySelector("#memoInput"),
  typeRadios: [...document.querySelectorAll("input[name='entryType']")],
  incomeTotal: document.querySelector("#incomeTotal"),
  expenseTotal: document.querySelector("#expenseTotal"),
  balanceTotal: document.querySelector("#balanceTotal"),
  dailyAverage: document.querySelector("#dailyAverage"),
  expenseCount: document.querySelector("#expenseCount"),
  categoryChart: document.querySelector("#categoryChart"),
  typeFilter: document.querySelector("#typeFilter"),
  entryRows: document.querySelector("#entryRows"),
  emptyState: document.querySelector("#emptyState"),
  listSummary: document.querySelector("#listSummary"),
  exportCsv: document.querySelector("#exportCsv"),
  clearMonth: document.querySelector("#clearMonth"),
};

init();

function init() {
  elements.monthFilter.value = state.month;
  elements.dateInput.value = toDateValue(new Date());
  updateCategories();
  bindEvents();
  render();
}

function bindEvents() {
  elements.monthFilter.addEventListener("change", () => {
    state.month = elements.monthFilter.value || toMonthValue(new Date());
    render();
  });

  elements.prevMonth.addEventListener("click", () => changeMonth(-1));
  elements.nextMonth.addEventListener("click", () => changeMonth(1));

  elements.typeRadios.forEach((radio) => {
    radio.addEventListener("change", updateCategories);
  });

  elements.typeFilter.addEventListener("change", () => {
    state.typeFilter = elements.typeFilter.value;
    renderEntries();
  });

  elements.entryForm.addEventListener("submit", (event) => {
    event.preventDefault();
    addEntry();
  });

  elements.entryRows.addEventListener("click", (event) => {
    const button = event.target.closest("[data-delete-id]");
    if (!button) return;
    deleteEntry(button.dataset.deleteId);
  });

  elements.exportCsv.addEventListener("click", exportCsv);
  elements.clearMonth.addEventListener("click", clearCurrentMonth);
}

function addEntry() {
  const type = getSelectedType();
  const amount = Number(elements.amountInput.value);
  const date = elements.dateInput.value;

  if (!date || !Number.isFinite(amount) || amount <= 0) return;

  state.entries.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    type,
    date,
    amount: Math.round(amount),
    category: elements.categoryInput.value,
    memo: elements.memoInput.value.trim(),
    createdAt: new Date().toISOString(),
  });

  state.month = date.slice(0, 7);
  elements.monthFilter.value = state.month;
  elements.amountInput.value = "";
  elements.memoInput.value = "";
  saveEntries();
  render();
  elements.amountInput.focus();
}

function deleteEntry(id) {
  state.entries = state.entries.filter((entry) => entry.id !== id);
  saveEntries();
  render();
}

function clearCurrentMonth() {
  const monthEntries = getMonthEntries();
  if (monthEntries.length === 0) return;
  const confirmed = window.confirm(`${formatMonth(state.month)} の記録 ${monthEntries.length}件を削除します。`);
  if (!confirmed) return;
  state.entries = state.entries.filter((entry) => !entry.date.startsWith(state.month));
  saveEntries();
  render();
}

function updateCategories() {
  const type = getSelectedType();
  elements.categoryInput.replaceChildren(
    ...categories[type].map((category) => {
      const option = document.createElement("option");
      option.value = category;
      option.textContent = category;
      return option;
    }),
  );
}

function render() {
  elements.monthFilter.value = state.month;
  renderSummary();
  renderChart();
  renderEntries();
}

function renderSummary() {
  const monthEntries = getMonthEntries();
  const income = sumByType(monthEntries, "income");
  const expense = sumByType(monthEntries, "expense");
  const today = new Date();
  const isCurrentMonth = state.month === toMonthValue(today);
  const elapsedDays = isCurrentMonth ? today.getDate() : daysInMonth(state.month);

  elements.incomeTotal.textContent = formatCurrency(income);
  elements.expenseTotal.textContent = formatCurrency(expense);
  elements.balanceTotal.textContent = formatCurrency(income - expense);
  elements.dailyAverage.textContent = formatCurrency(Math.round(expense / Math.max(elapsedDays, 1)));
}

function renderChart() {
  const expenses = getMonthEntries().filter((entry) => entry.type === "expense");
  const total = expenses.reduce((sum, entry) => sum + entry.amount, 0);
  const grouped = expenses.reduce((result, entry) => {
    result[entry.category] = (result[entry.category] || 0) + entry.amount;
    return result;
  }, {});

  const rows = Object.entries(grouped).sort((a, b) => b[1] - a[1]);
  elements.expenseCount.textContent = `${expenses.length}件`;

  if (rows.length === 0) {
    elements.categoryChart.innerHTML = `<div class="empty-state is-visible"><strong>支出データがありません</strong><span>支出を追加すると内訳が表示されます。</span></div>`;
    return;
  }

  elements.categoryChart.replaceChildren(
    ...rows.map(([category, amount]) => {
      const percent = total === 0 ? 0 : Math.round((amount / total) * 100);
      const row = document.createElement("div");
      row.className = "chart-row";
      row.innerHTML = `
        <div class="chart-meta">
          <span>${escapeHtml(category)}</span>
          <span>${formatCurrency(amount)} / ${percent}%</span>
        </div>
        <div class="bar" aria-hidden="true"><span style="width: ${percent}%"></span></div>
      `;
      return row;
    }),
  );
}

function renderEntries() {
  const entries = getVisibleEntries();
  elements.entryRows.replaceChildren(...entries.map(createEntryRow));
  elements.emptyState.classList.toggle("is-visible", entries.length === 0);
  elements.listSummary.textContent = `${entries.length}件`;
}

function createEntryRow(entry) {
  const row = document.createElement("tr");
  const sign = entry.type === "expense" ? "-" : "+";
  row.innerHTML = `
    <td data-label="日付">${formatDate(entry.date)}</td>
    <td data-label="種別"><span class="type-pill ${entry.type}">${entry.type === "expense" ? "支出" : "収入"}</span></td>
    <td data-label="カテゴリ">${escapeHtml(entry.category)}</td>
    <td data-label="メモ">${escapeHtml(entry.memo || "-")}</td>
    <td data-label="金額" class="amount-cell">${sign}${formatCurrency(entry.amount)}</td>
    <td class="action-cell"><button class="delete-row" type="button" data-delete-id="${entry.id}" aria-label="削除">&times;</button></td>
  `;
  return row;
}

function exportCsv() {
  const entries = getVisibleEntries();
  if (entries.length === 0) return;

  const header = ["日付", "種別", "カテゴリ", "メモ", "金額"];
  const rows = entries.map((entry) => [
    entry.date,
    entry.type === "expense" ? "支出" : "収入",
    entry.category,
    entry.memo,
    entry.type === "expense" ? -entry.amount : entry.amount,
  ]);
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `kakeibo-${state.month}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function changeMonth(diff) {
  const [year, month] = state.month.split("-").map(Number);
  const date = new Date(year, month - 1 + diff, 1);
  state.month = toMonthValue(date);
  render();
}

function getSelectedType() {
  return elements.typeRadios.find((radio) => radio.checked).value;
}

function getMonthEntries() {
  return state.entries
    .filter((entry) => entry.date.startsWith(state.month))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

function getVisibleEntries() {
  return getMonthEntries().filter((entry) => state.typeFilter === "all" || entry.type === state.typeFilter);
}

function sumByType(entries, type) {
  return entries.filter((entry) => entry.type === type).reduce((sum, entry) => sum + entry.amount, 0);
}

function loadEntries() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveEntries() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.entries));
}

function toDateValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toMonthValue(date) {
  return toDateValue(date).slice(0, 7);
}

function daysInMonth(monthValue) {
  const [year, month] = monthValue.split("-").map(Number);
  return new Date(year, month, 0).getDate();
}

function formatCurrency(value) {
  return new Intl.NumberFormat("ja-JP", {
    style: "currency",
    currency: "JPY",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value) {
  const date = new Date(`${value}T00:00:00`);
  return new Intl.DateTimeFormat("ja-JP", {
    month: "numeric",
    day: "numeric",
    weekday: "short",
  }).format(date);
}

function formatMonth(value) {
  const [year, month] = value.split("-");
  return `${year}年${Number(month)}月`;
}

function csvCell(value) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
