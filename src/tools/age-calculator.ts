import { el, showError, hideError } from './dom';

const root = document.querySelector<HTMLElement>('[data-tool="age-calculator"]');

if (root) {
  const dobInput = el<HTMLInputElement>('#age-dob', root);
  const asOfInput = el<HTMLInputElement>('#age-asof', root);
  const errorBox = el<HTMLElement>('#age-error', root);
  const resultBox = el<HTMLElement>('#age-result', root);

  const now = new Date();
  const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  asOfInput.value = todayISO;
  asOfInput.max = '9999-12-31';
  dobInput.max = todayISO;

  function parseDate(value: string): Date | null {
    if (!value) return null;
    const [y, m, d] = value.split('-').map(Number);
    if (!y || !m || !d) return null;
    const date = new Date(y, m - 1, d);
    if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
    return date;
  }

  function daysInMonth(year: number, month: number): number {
    return new Date(year, month + 1, 0).getDate();
  }

  function calendarDiff(from: Date, to: Date) {
    let years = to.getFullYear() - from.getFullYear();
    let months = to.getMonth() - from.getMonth();
    let days = to.getDate() - from.getDate();

    if (days < 0) {
      months -= 1;
      const prevMonth = new Date(to.getFullYear(), to.getMonth(), 0);
      days += prevMonth.getDate();
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    return { years, months, days };
  }

  function nextBirthday(from: Date, dob: Date): Date {
    const candidate = (year: number) => {
      const month = dob.getMonth();
      const day = dob.getDate();
      if (month === 1 && day === 29 && daysInMonth(year, 1) === 28) {
        return new Date(year, 2, 1);
      }
      return new Date(year, month, day);
    };
    let next = candidate(from.getFullYear());
    const startOfToday = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    if (next < startOfToday) next = candidate(from.getFullYear() + 1);
    return next;
  }

  function render() {
    hideError(errorBox);
    const dob = parseDate(dobInput.value);
    const asOf = parseDate(asOfInput.value);

    if (!dob) {
      showError(errorBox, 'Please choose your date of birth.');
      resultBox.classList.add('hidden');
      return;
    }
    if (!asOf) {
      showError(errorBox, 'Please choose a valid date to calculate as of.');
      resultBox.classList.add('hidden');
      return;
    }
    if (asOf < dob) {
      showError(errorBox, 'The "as of" date must be after your date of birth.');
      resultBox.classList.add('hidden');
      return;
    }

    const { years, months, days } = calendarDiff(dob, asOf);
    const totalDays = Math.floor((asOf.getTime() - dob.getTime()) / 86_400_000);
    const totalMonths = years * 12 + months;
    const totalWeeks = Math.floor(totalDays / 7);
    const totalHours = totalDays * 24;
    const totalMinutes = totalHours * 60;

    const upcoming = nextBirthday(asOf, dob);
    const daysToBirthday = Math.round(
      (new Date(upcoming.getFullYear(), upcoming.getMonth(), upcoming.getDate()).getTime() -
        new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate()).getTime()) /
        86_400_000,
    );
    const nextAge = upcoming.getFullYear() - dob.getFullYear();
    const weekday = dob.toLocaleDateString('en-US', { weekday: 'long' });
    const birthdayText =
      daysToBirthday === 0
        ? 'Today! Happy birthday 🎉'
        : `${daysToBirthday} day${daysToBirthday === 1 ? '' : 's'} (turning ${nextAge})`;

    resultBox.innerHTML = `
      <p class="text-sm font-semibold tracking-wide text-brand-700 uppercase dark:text-brand-300">Your age</p>
      <div class="mt-2 grid grid-cols-3 gap-3 text-center">
        ${['Years', 'Months', 'Days']
          .map(
            (label, i) => `
          <div class="rounded-xl bg-white p-3 ring-1 ring-brand-100 dark:bg-slate-800 dark:ring-slate-700">
            <div class="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">${[years, months, days][i]}</div>
            <div class="text-xs font-medium text-slate-500 dark:text-slate-400">${label}</div>
          </div>`,
          )
          .join('')}
      </div>
      <dl class="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        ${[
          ['Total months', totalMonths.toLocaleString('en-US')],
          ['Total weeks', totalWeeks.toLocaleString('en-US')],
          ['Total days lived', totalDays.toLocaleString('en-US')],
          ['Total hours', totalHours.toLocaleString('en-US')],
          ['Total minutes', totalMinutes.toLocaleString('en-US')],
          ['Born on a', weekday],
          ['Next birthday', birthdayText],
        ]
          .map(
            ([label, value]) => `
          <div class="flex items-center justify-between gap-3 rounded-lg bg-white/70 px-3 py-2 ring-1 ring-brand-100/70 dark:bg-slate-800/70 dark:ring-slate-700">
            <dt class="text-slate-600 dark:text-slate-400">${label}</dt>
            <dd class="font-semibold text-slate-900 dark:text-white">${value}</dd>
          </div>`,
          )
          .join('')}
      </dl>
    `;
    resultBox.classList.remove('hidden');
  }

  el<HTMLButtonElement>('#age-calc', root).addEventListener('click', render);
  el<HTMLButtonElement>('#age-reset', root).addEventListener('click', () => {
    dobInput.value = '';
    asOfInput.value = todayISO;
    hideError(errorBox);
    resultBox.classList.add('hidden');
    dobInput.focus();
  });

  [dobInput, asOfInput].forEach((input) => input.addEventListener('change', render));
}
