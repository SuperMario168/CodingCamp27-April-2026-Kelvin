/**
 * Expense & Budget Visualizer
 * Vanilla JS — no frameworks, localStorage persistence, Chart.js pie chart
 */

/* ============================================================
   Constants & Config
   ============================================================ */
const STORAGE_KEY = 'expense_visualizer_transactions';

const CATEGORY_CONFIG = {
  Food:      { color: '#f97316', emoji: '🍔' },
  Transport: { color: '#3b82f6', emoji: '🚌' },
  Fun:       { color: '#a855f7', emoji: '🎉' },
};

/* ============================================================
   State
   ============================================================ */
let transactions = [];   // Array of { id, name, amount, category, date }
let spendingChart = null; // Chart.js instance

/* ============================================================
   DOM References
   ============================================================ */
const form            = document.getElementById('transaction-form');
const inputName       = document.getElementById('item-name');
const inputAmount     = document.getElementById('item-amount');
const inputCategory   = document.getElementById('item-category');
const errorName       = document.getElementById('error-name');
const errorAmount     = document.getElementById('error-amount');
const errorCategory   = document.getElementById('error-category');
const totalBalanceEl  = document.getElementById('total-balance');
const transactionList = document.getElementById('transaction-list');
const transactionCount= document.getElementById('transaction-count');
const emptyState      = document.getElementById('empty-state');
const chartWrapper    = document.getElementById('chart-wrapper');
const chartEmpty      = document.getElementById('chart-empty');
const categorySummary = document.getElementById('category-summary');
const chartCanvas     = document.getElementById('spending-chart');

/* ============================================================
   LocalStorage Helpers
   ============================================================ */
function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveToStorage() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

/* ============================================================
   Validation
   ============================================================ */
function clearErrors() {
  [inputName, inputAmount, inputCategory].forEach(el => el.classList.remove('input-error'));
  [errorName, errorAmount, errorCategory].forEach(el => (el.textContent = ''));
}

function validateForm() {
  clearErrors();
  let valid = true;

  const name = inputName.value.trim();
  const amount = parseFloat(inputAmount.value);
  const category = inputCategory.value;

  if (!name) {
    errorName.textContent = 'Item name is required.';
    inputName.classList.add('input-error');
    valid = false;
  }

  if (!inputAmount.value.trim() || isNaN(amount) || amount <= 0) {
    errorAmount.textContent = 'Enter a valid amount greater than 0.';
    inputAmount.classList.add('input-error');
    valid = false;
  }

  if (!category) {
    errorCategory.textContent = 'Please select a category.';
    inputCategory.classList.add('input-error');
    valid = false;
  }

  return valid;
}

/* ============================================================
   CRUD Operations
   ============================================================ */
function addTransaction(name, amount, category) {
  const transaction = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name,
    amount,
    category,
    date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
  };
  transactions.unshift(transaction); // newest first
  saveToStorage();
  render();
}

function deleteTransaction(id) {
  transactions = transactions.filter(t => t.id !== id);
  saveToStorage();
  render();
}

/* ============================================================
   Calculations
   ============================================================ */
function getTotalSpent() {
  return transactions.reduce((sum, t) => sum + t.amount, 0);
}

function getSpendingByCategory() {
  const totals = {};
  for (const cat of Object.keys(CATEGORY_CONFIG)) {
    totals[cat] = 0;
  }
  for (const t of transactions) {
    if (totals[t.category] !== undefined) {
      totals[t.category] += t.amount;
    }
  }
  return totals;
}

/* ============================================================
   Render: Balance
   ============================================================ */
function renderBalance() {
  const total = getTotalSpent();
  totalBalanceEl.textContent = formatCurrency(total);
}

/* ============================================================
   Render: Transaction List
   ============================================================ */
function renderTransactionList() {
  transactionList.innerHTML = '';

  if (transactions.length === 0) {
    emptyState.classList.add('visible');
    transactionCount.textContent = '0 items';
    return;
  }

  emptyState.classList.remove('visible');
  transactionCount.textContent = `${transactions.length} item${transactions.length !== 1 ? 's' : ''}`;

  for (const t of transactions) {
    const li = document.createElement('li');
    li.className = 'transaction-item';
    li.dataset.id = t.id;

    const dotClass = t.category.toLowerCase();

    li.innerHTML = `
      <span class="category-dot ${dotClass}" title="${t.category}"></span>
      <div class="transaction-info">
        <div class="transaction-name">${escapeHtml(t.name)}</div>
        <div class="transaction-meta">${CATEGORY_CONFIG[t.category]?.emoji ?? ''} ${t.category} &middot; ${t.date}</div>
      </div>
      <span class="transaction-amount">-${formatCurrency(t.amount)}</span>
      <button class="btn-delete" data-id="${t.id}" title="Delete transaction" aria-label="Delete ${escapeHtml(t.name)}">&#x2715;</button>
    `;

    transactionList.appendChild(li);
  }
}

/* ============================================================
   Render: Pie Chart
   ============================================================ */
function renderChart() {
  const byCategory = getSpendingByCategory();
  const total = getTotalSpent();

  // Filter to categories that have spending
  const activeCategories = Object.entries(byCategory).filter(([, v]) => v > 0);

  if (activeCategories.length === 0) {
    chartWrapper.classList.remove('visible');
    chartEmpty.classList.remove('hidden');
    categorySummary.innerHTML = '';

    if (spendingChart) {
      spendingChart.destroy();
      spendingChart = null;
    }
    return;
  }

  chartWrapper.classList.add('visible');
  chartEmpty.classList.add('hidden');

  const labels  = activeCategories.map(([cat]) => cat);
  const data    = activeCategories.map(([, val]) => val);
  const colors  = activeCategories.map(([cat]) => CATEGORY_CONFIG[cat].color);

  if (spendingChart) {
    // Update existing chart data
    spendingChart.data.labels = labels;
    spendingChart.data.datasets[0].data = data;
    spendingChart.data.datasets[0].backgroundColor = colors;
    spendingChart.update();
  } else {
    // Create new chart
    spendingChart = new Chart(chartCanvas, {
      type: 'pie',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: colors,
          borderColor: '#ffffff',
          borderWidth: 3,
          hoverOffset: 10,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: {
            display: false, // we render our own legend below
          },
          tooltip: {
            callbacks: {
              label(ctx) {
                const val = ctx.parsed;
                const pct = total > 0 ? ((val / total) * 100).toFixed(1) : 0;
                return ` ${ctx.label}: ${formatCurrency(val)} (${pct}%)`;
              },
            },
          },
        },
        animation: {
          duration: 400,
          easing: 'easeInOutQuart',
        },
      },
    });
  }

  // Render category summary rows
  renderCategorySummary(byCategory, total);
}

/* ============================================================
   Render: Category Summary (legend + bars)
   ============================================================ */
function renderCategorySummary(byCategory, total) {
  categorySummary.innerHTML = '';

  for (const [cat, amount] of Object.entries(byCategory)) {
    if (amount === 0) continue;

    const pct = total > 0 ? ((amount / total) * 100).toFixed(1) : 0;
    const color = CATEGORY_CONFIG[cat].color;

    const row = document.createElement('div');
    row.className = 'summary-row';
    row.innerHTML = `
      <span class="summary-swatch" style="background:${color};"></span>
      <span class="summary-label">${CATEGORY_CONFIG[cat].emoji} ${cat}</span>
      <div class="summary-bar-wrap">
        <div class="summary-bar" style="width:${pct}%; background:${color};"></div>
      </div>
      <span class="summary-amount">${formatCurrency(amount)}</span>
      <span class="summary-pct">${pct}%</span>
    `;
    categorySummary.appendChild(row);
  }
}

/* ============================================================
   Master Render
   ============================================================ */
function render() {
  renderBalance();
  renderTransactionList();
  renderChart();
}

/* ============================================================
   Utilities
   ============================================================ */
function formatCurrency(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(value);
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}

/* ============================================================
   Event Listeners
   ============================================================ */

// Form submit
form.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!validateForm()) return;

  const name     = inputName.value.trim();
  const amount   = parseFloat(parseFloat(inputAmount.value).toFixed(2));
  const category = inputCategory.value;

  addTransaction(name, amount, category);

  // Reset form
  form.reset();
  clearErrors();
  inputName.focus();
});

// Clear errors on input change
inputName.addEventListener('input', () => {
  inputName.classList.remove('input-error');
  errorName.textContent = '';
});
inputAmount.addEventListener('input', () => {
  inputAmount.classList.remove('input-error');
  errorAmount.textContent = '';
});
inputCategory.addEventListener('change', () => {
  inputCategory.classList.remove('input-error');
  errorCategory.textContent = '';
});

// Delete via event delegation on the list
transactionList.addEventListener('click', (e) => {
  const btn = e.target.closest('.btn-delete');
  if (!btn) return;
  const id = btn.dataset.id;
  if (id) deleteTransaction(id);
});

/* ============================================================
   Init
   ============================================================ */
function init() {
  transactions = loadFromStorage();
  render();
}

init();
