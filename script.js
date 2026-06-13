// ===== State =====
const VERSION = 2;

const DEFAULTS = {
  version: VERSION,
  expenses: [
    { name: 'Transport', amount: 50000 },
    { name: 'Data', amount: 15000 },
    { name: 'Food', amount: 20000 },
  ],
  totalIncome: 100000,
  profileName: 'Michael',
  darkMode: false,
};

const state = { ...DEFAULTS };

// ===== DOM Cache =====
const DOM = {
  avatar: document.getElementById('avatar'),
  profileName: document.getElementById('profileName'),
  settingsBtn: document.getElementById('settingsBtn'),
  settingsPanel: document.getElementById('settingsPanel'),
  settingsClose: document.getElementById('settingsClose'),
  darkModeToggle: document.getElementById('darkModeToggle'),
  resetDataBtn: document.getElementById('resetDataBtn'),
  incomeInput: document.getElementById('incomeInput'),
  expenseNameInput: document.getElementById('expenseNameInput'),
  expenseAmountInput: document.getElementById('expenseAmountInput'),
  addExpenseBtn: document.getElementById('addExpenseBtn'),
  expenseList: document.getElementById('expenseList'),
  expenseCount: document.getElementById('expenseCount'),
  totalIncomeDisplay: document.getElementById('totalIncomeDisplay'),
  totalExpenseDisplay: document.getElementById('totalExpenseDisplay'),
  remainingBalanceDisplay: document.getElementById('remainingBalanceDisplay'),
  toast: document.getElementById('toast'),
};

// ===== Helpers =====
function formatCommas(n) {
  if (isNaN(n)) return '0.00';
  return Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatInlineNumber(raw) {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  const intPart = parts[0];
  if (!intPart || intPart === '') return cleaned;
  let formatted = '';
  for (let i = 0; i < intPart.length; i++) {
    if (i > 0 && (intPart.length - i) % 3 === 0) formatted += ',';
    formatted += intPart[i];
  }
  return formatted + (parts.length > 1 ? '.' + parts.slice(1).join('') : '');
}

function parseNum(val) {
  return parseFloat(String(val).replace(/,/g, '')) || 0;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ===== Persistence =====
function loadState() {
  try {
    const saved = localStorage.getItem('expenseTrackerState');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.version === VERSION) {
        Object.assign(state, parsed);
        return;
      }
    }
  } catch (e) {}
  // No saved data or old version — seed defaults
  Object.assign(state, {
    expenses: DEFAULTS.expenses.map(e => ({ ...e })),
    totalIncome: DEFAULTS.totalIncome,
    profileName: DEFAULTS.profileName,
    darkMode: DEFAULTS.darkMode,
  });
  saveState();
}

function saveState() {
  try {
    localStorage.setItem('expenseTrackerState', JSON.stringify({
      version: VERSION,
      expenses: state.expenses,
      totalIncome: state.totalIncome,
      profileName: state.profileName,
      darkMode: state.darkMode,
    }));
  } catch (e) {}
}

// ===== Toast =====
let toastTimer = null;

function showToast(msg) {
  DOM.toast.textContent = msg;
  DOM.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => DOM.toast.classList.remove('show'), 2500);
}

// ===== Avatar =====
function updateAvatar() {
  const name = state.profileName.trim() || 'M';
  DOM.avatar.textContent = name.charAt(0).toUpperCase();
}

// ===== Theme =====
function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.darkMode ? 'dark' : 'light');
  DOM.darkModeToggle.checked = state.darkMode;
}

// ===== Calculations =====
function getTotalExpenses() {
  return state.expenses.reduce((sum, e) => sum + Number(e.amount), 0);
}

function getRemaining() {
  return state.totalIncome - getTotalExpenses();
}

// ===== Summary =====
function updateSummary() {
  const totalExp = getTotalExpenses();
  const remaining = getRemaining();
  DOM.totalIncomeDisplay.innerHTML = `&#8358;${formatCommas(state.totalIncome)}`;
  DOM.totalExpenseDisplay.innerHTML = `&#8358;${formatCommas(totalExp)}`;
  DOM.remainingBalanceDisplay.innerHTML = `&#8358;${formatCommas(remaining)}`;
}

// ===== Expense List Rendering =====
function renderExpenses() {
  const threshold = state.totalIncome > 0 ? state.totalIncome * 0.25 : Infinity;

  if (state.expenses.length === 0) {
    DOM.expenseList.innerHTML = '<div class="empty-state">No expenses yet. Add one above!</div>';
    DOM.expenseCount.textContent = '0 items';
    return;
  }

  let html = '';
  const sorted = [...state.expenses].sort((a, b) => b.amount - a.amount);

  sorted.forEach((exp) => {
    const percent = state.totalIncome > 0 ? ((exp.amount / state.totalIncome) * 100) : 0;
    const isHigh = exp.amount >= threshold && percent >= 10;
    const formattedAmt = formatCommas(exp.amount);

    html += `
      <div class="expense-item${isHigh ? ' high-expense' : ''}">
        <div class="expense-info">
          <span class="expense-name-text">${escapeHtml(exp.name) || 'Unnamed'}</span>
          ${isHigh ? `<div class="expense-percent">&#9888; Takes ${percent.toFixed(1)}% of income</div>` : ''}
        </div>
        <div class="expense-amount-group">
          <span class="naira">&#8358;</span>
          <input type="text" class="expense-amount-edit" value="${formattedAmt}" data-name="${escapeHtml(exp.name)}">
          <button class="remove-btn" data-name="${escapeHtml(exp.name)}" title="Remove expense">&times;</button>
        </div>
      </div>
    `;
  });

  DOM.expenseList.innerHTML = html;
  DOM.expenseCount.textContent = `${state.expenses.length} item${state.expenses.length !== 1 ? 's' : ''}`;

  DOM.expenseList.querySelectorAll('.expense-amount-edit').forEach(input => {
    input.addEventListener('input', handleAmountEdit);
    input.addEventListener('blur', handleAmountBlur);
  });

  DOM.expenseList.querySelectorAll('.remove-btn').forEach(btn => {
    btn.addEventListener('click', handleRemoveExpense);
  });
}

// ===== Expense Actions =====
function findExpenseIndexByName(name) {
  return state.expenses.findIndex(e => e.name === name);
}

function handleAmountEdit(e) {
  const input = e.target;
  const raw = input.value.replace(/,/g, '');
  const formatted = formatInlineNumber(raw);
  if (input.value !== formatted) {
    const pos = input.selectionStart;
    const oldLen = input.value.length;
    input.value = formatted;
    const added = input.value.length - oldLen;
    input.setSelectionRange(Math.min(pos + added, input.value.length), Math.min(pos + added, input.value.length));
  }
}

function handleAmountBlur(e) {
  const input = e.target;
  const name = input.dataset.name;
  const idx = findExpenseIndexByName(name);
  if (idx === -1) return;

  const val = parseNum(input.value);
  if (isNaN(val) || val < 0) {
    input.value = formatCommas(state.expenses[idx].amount);
    return;
  }

  state.expenses[idx].amount = val;
  input.value = formatCommas(val);
  saveState();
  updateSummary();
}

function handleRemoveExpense(e) {
  const btn = e.currentTarget;
  const name = btn.dataset.name;
  const idx = findExpenseIndexByName(name);
  if (idx === -1) return;

  const removed = state.expenses.splice(idx, 1)[0];
  saveState();
  updateSummary();
  renderExpenses();
  showToast(`Removed "${removed.name}"`);
}

// ===== Add Expense =====
function addExpense() {
  const name = DOM.expenseNameInput.value.trim();
  const amount = parseNum(DOM.expenseAmountInput.value);

  if (!name) {
    showToast('Please enter an expense name');
    DOM.expenseNameInput.focus();
    return;
  }

  if (isNaN(amount) || amount <= 0) {
    showToast('Please enter a valid amount');
    DOM.expenseAmountInput.focus();
    return;
  }

  state.expenses.push({ name, amount });
  saveState();
  renderExpenses();
  updateSummary();

  DOM.expenseNameInput.value = '';
  DOM.expenseAmountInput.value = '';
  DOM.expenseNameInput.focus();
  showToast(`Added "${name}"`);
}

// ===== Reset =====
function resetAllData() {
  if (!confirm('Reset all data? This cannot be undone.')) return;
  state.expenses = DEFAULTS.expenses.map(e => ({ ...e }));
  state.totalIncome = DEFAULTS.totalIncome;
  state.profileName = DEFAULTS.profileName;
  saveState();
  DOM.incomeInput.value = formatCommas(state.totalIncome);
  renderAll();
  showToast('All data reset');
}

// ===== Income Input with Comma Formatting =====
function handleIncomeInput() {
  const input = DOM.incomeInput;
  const pos = input.selectionStart;
  const oldLen = input.value.length;

  const raw = input.value.replace(/,/g, '');
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  const intPart = parts[0];

  let formatted = cleaned;
  if (intPart && intPart !== '') {
    let fmt = '';
    for (let i = 0; i < intPart.length; i++) {
      if (i > 0 && (intPart.length - i) % 3 === 0) fmt += ',';
      fmt += intPart[i];
    }
    formatted = fmt + (parts.length > 1 ? '.' + parts.slice(1).join('') : '');
  }

  if (input.value !== formatted) {
    input.value = formatted;
    const added = input.value.length - oldLen;
    input.setSelectionRange(Math.min(pos + added, input.value.length), Math.min(pos + added, input.value.length));
  }

  state.totalIncome = parseNum(cleaned);
  saveState();
  updateSummary();
  renderExpenses();
}

function handleIncomeBlur() {
  const input = DOM.incomeInput;
  const val = parseNum(input.value);
  state.totalIncome = val;
  input.value = val > 0 ? formatCommas(val) : '';
  saveState();
  updateSummary();
  renderExpenses();
}

// ===== Expense Amount Input Comma Formatting =====
function handleExpenseAmountInput() {
  const input = DOM.expenseAmountInput;
  const pos = input.selectionStart;
  const oldLen = input.value.length;
  const raw = input.value.replace(/,/g, '');
  const formatted = formatInlineNumber(raw);
  if (input.value !== formatted) {
    input.value = formatted;
    const added = input.value.length - oldLen;
    input.setSelectionRange(Math.min(pos + added, input.value.length), Math.min(pos + added, input.value.length));
  }
}

// ===== Render All =====
function renderAll() {
  updateAvatar();
  DOM.incomeInput.value = state.totalIncome > 0 ? formatCommas(state.totalIncome) : '';
  renderExpenses();
  updateSummary();
}

// ===== Event Listeners =====
DOM.profileName.addEventListener('input', () => {
  state.profileName = DOM.profileName.value.trim() || 'Michael';
  updateAvatar();
  saveState();
});

DOM.incomeInput.addEventListener('input', handleIncomeInput);
DOM.incomeInput.addEventListener('blur', handleIncomeBlur);

DOM.expenseAmountInput.addEventListener('input', handleExpenseAmountInput);

DOM.addExpenseBtn.addEventListener('click', addExpense);

DOM.expenseNameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') DOM.expenseAmountInput.focus();
});
DOM.expenseAmountInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') addExpense();
});

DOM.settingsBtn.addEventListener('click', () => DOM.settingsPanel.classList.add('open'));
DOM.settingsClose.addEventListener('click', () => DOM.settingsPanel.classList.remove('open'));
DOM.settingsPanel.addEventListener('click', (e) => {
  if (e.target === DOM.settingsPanel) DOM.settingsPanel.classList.remove('open');
});

DOM.darkModeToggle.addEventListener('change', () => {
  state.darkMode = DOM.darkModeToggle.checked;
  applyTheme();
  saveState();
});

DOM.resetDataBtn.addEventListener('click', resetAllData);

// ===== Init =====
loadState();
applyTheme();
renderAll();
