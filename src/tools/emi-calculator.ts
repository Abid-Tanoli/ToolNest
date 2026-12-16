import { el } from './dom';

const root = document.querySelector<HTMLElement>('[data-tool="emi-calculator"]');

if (root) {
  const STORAGE_KEY = 'tn_emi_last';

  const amountInput = el<HTMLInputElement>('#emi-amount', root);
  const rateInput = el<HTMLInputElement>('#emi-rate', root);
  const tenureInput = el<HTMLInputElement>('#emi-tenure', root);
  const tenureUnit = el<HTMLSelectElement>('#emi-tenure-unit', root);
  const currencySelect = el<HTMLSelectElement>('#emi-currency', root);
  const emiOut = el<HTMLElement>('#emi-monthly', root);
  const interestOut = el<HTMLElement>('#emi-interest', root);
  const totalOut = el<HTMLElement>('#emi-total', root);
  const principalOut = el<HTMLElement>('#emi-principal', root);
  const scheduleBody = el<HTMLTableSectionElement>('#emi-schedule', root);
  const bar = el<HTMLElement>('#emi-bar', root);
  const errorBox = el<HTMLElement>('#emi-error', root);

  const currency = () =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencySelect.value,
      maximumFractionDigits: 0,
    });

  function readState() {
    return {
      amount: Number.parseFloat(amountInput.value),
      rate: Number.parseFloat(rateInput.value),
      tenure: Number.parseFloat(tenureInput.value),
      unit: tenureUnit.value,
      currency: currencySelect.value,
    };
  }

  function calculate() {
    const state = readState();
    const fmt = currency();
    errorBox.classList.add('hidden');

    if (!Number.isFinite(state.amount) || state.amount <= 0) {
      errorBox.textContent = 'Enter a loan amount greater than zero.';
      errorBox.classList.remove('hidden');
      return null;
    }
    if (!Number.isFinite(state.rate) || state.rate < 0) {
      errorBox.textContent = 'Enter an annual interest rate of zero or more.';
      errorBox.classList.remove('hidden');
      return null;
    }
    if (!Number.isFinite(state.tenure) || state.tenure <= 0) {
      errorBox.textContent = 'Enter a loan tenure greater than zero.';
      errorBox.classList.remove('hidden');
      return null;
    }

    const months = Math.round(state.unit === 'years' ? state.tenure * 12 : state.tenure);
    if (months > 600) {
      errorBox.textContent = 'Tenure is limited to 50 years (600 months).';
      errorBox.classList.remove('hidden');
      return null;
    }

    const monthlyRate = state.rate / 100 / 12;
    const emi =
      monthlyRate === 0
        ? state.amount / months
        : (state.amount * monthlyRate * Math.pow(1 + monthlyRate, months)) /
          (Math.pow(1 + monthlyRate, months) - 1);

    const totalPayment = emi * months;
    const totalInterest = totalPayment - state.amount;

    emiOut.textContent = fmt.format(emi);
    principalOut.textContent = fmt.format(state.amount);
    interestOut.textContent = fmt.format(totalInterest);
    totalOut.textContent = fmt.format(totalPayment);

    const interestShare = totalPayment > 0 ? (totalInterest / totalPayment) * 100 : 0;
    bar.style.width = `${Math.min(100, interestShare)}%`;

    // Amortisation schedule
    let balance = state.amount;
    const rows: string[] = [];
    for (let month = 1; month <= months; month++) {
      const interest = balance * monthlyRate;
      let principal = emi - interest;
      if (month === months || principal > balance) principal = balance;
      const payment = principal + interest;
      balance = Math.max(0, balance - principal);
      rows.push(
        `<tr class="border-b border-slate-100 dark:border-slate-800">
          <td class="px-2 py-2 tabular-nums sm:px-3">${month}</td>
          <td class="px-2 py-2 text-right tabular-nums sm:px-3">${fmt.format(payment)}</td>
          <td class="hidden px-2 py-2 text-right tabular-nums sm:table-cell sm:px-3">${fmt.format(principal)}</td>
          <td class="hidden px-2 py-2 text-right tabular-nums sm:table-cell sm:px-3">${fmt.format(interest)}</td>
          <td class="px-2 py-2 text-right tabular-nums sm:px-3">${fmt.format(balance)}</td>
        </tr>`,
      );
    }
    scheduleBody.innerHTML = rows.join('');

    saveState(state);
    return { emi, months };
  }

  function saveState(state: ReturnType<typeof readState>) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage may be blocked */
    }
  }

  function restoreState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<ReturnType<typeof readState>>;
      if (saved.amount) amountInput.value = String(saved.amount);
      if (saved.rate !== undefined) rateInput.value = String(saved.rate);
      if (saved.tenure) tenureInput.value = String(saved.tenure);
      if (saved.unit) tenureUnit.value = saved.unit;
      if (saved.currency) currencySelect.value = saved.currency;
    } catch {
      /* ignore corrupted storage */
    }
  }

  [amountInput, rateInput, tenureInput].forEach((input) => input.addEventListener('input', calculate));
  [tenureUnit, currencySelect].forEach((select) => select.addEventListener('change', calculate));

  el<HTMLButtonElement>('#emi-reset', root).addEventListener('click', () => {
    amountInput.value = '500000';
    rateInput.value = '9.5';
    tenureInput.value = '5';
    tenureUnit.value = 'years';
    currencySelect.value = 'USD';
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    calculate();
  });

  restoreState();
  calculate();
}
