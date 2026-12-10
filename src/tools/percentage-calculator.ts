import { el } from './dom';

const root = document.querySelector<HTMLElement>('[data-tool="percentage-calculator"]');

if (root) {
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const panels = Array.from(root.querySelectorAll<HTMLElement>('[role="tabpanel"]'));

  function selectTab(index: number) {
    tabs.forEach((tab, i) => {
      const active = i === index;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      tab.classList.toggle('bg-brand-600', active);
      tab.classList.toggle('text-white', active);
      tab.classList.toggle('text-slate-600', !active);
      tab.classList.toggle('dark:text-slate-300', !active);
    });
    panels.forEach((panel, i) => panel.classList.toggle('hidden', i !== index));
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => selectTab(i));
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      const next = event.key === 'ArrowRight' ? (i + 1) % tabs.length : (i - 1 + tabs.length) % tabs.length;
      selectTab(next);
      tabs[next].focus();
    });
  });

  const num = (id: string) => Number.parseFloat(el<HTMLInputElement>(id, root).value.replace(',', '.'));

  const format = (value: number) => {
    if (!Number.isFinite(value)) return '—';
    return value.toLocaleString('en-US', { maximumFractionDigits: 4 });
  };

  // Mode 1: X% of Y
  const m1 = el<HTMLElement>('#pc1-result', root);
  const calc1 = () => {
    const pct = num('#pc1-pct');
    const value = num('#pc1-value');
    if (!Number.isFinite(pct) || !Number.isFinite(value)) {
      m1.textContent = 'Enter both numbers to see the result.';
      return;
    }
    const result = (pct / 100) * value;
    m1.innerHTML = `<strong class="text-3xl font-bold">${format(result)}</strong>
      <span class="mt-1 block text-sm">${format(pct)}% of ${format(value)} = ${format(result)}</span>`;
  };

  // Mode 2: X is what % of Y
  const m2 = el<HTMLElement>('#pc2-result', root);
  const calc2 = () => {
    const part = num('#pc2-part');
    const total = num('#pc2-total');
    if (!Number.isFinite(part) || !Number.isFinite(total) || total === 0) {
      m2.textContent = 'Enter a part and a non-zero total.';
      return;
    }
    const pct = (part / total) * 100;
    m2.innerHTML = `<strong class="text-3xl font-bold">${format(pct)}%</strong>
      <span class="mt-1 block text-sm">${format(part)} is ${format(pct)}% of ${format(total)}</span>`;
  };

  // Mode 3: percentage change
  const m3 = el<HTMLElement>('#pc3-result', root);
  const calc3 = () => {
    const from = num('#pc3-from');
    const to = num('#pc3-to');
    if (!Number.isFinite(from) || !Number.isFinite(to) || from === 0) {
      m3.textContent = 'Enter an original value (not zero) and a new value.';
      return;
    }
    const change = ((to - from) / from) * 100;
    const direction = change > 0 ? 'increase' : change < 0 ? 'decrease' : 'no change';
    m3.innerHTML = `<strong class="text-3xl font-bold">${change > 0 ? '+' : ''}${format(change)}%</strong>
      <span class="mt-1 block text-sm">From ${format(from)} to ${format(to)} — ${direction} of ${format(Math.abs(change))}%</span>`;
  };

  root.querySelectorAll<HTMLInputElement>('input').forEach((input) => {
    input.addEventListener('input', () => {
      calc1();
      calc2();
      calc3();
    });
  });

  const reset = el<HTMLButtonElement>('#pc-reset', root);
  reset.addEventListener('click', () => {
    root.querySelectorAll<HTMLInputElement>('input').forEach((input) => (input.value = ''));
    calc1();
    calc2();
    calc3();
  });

  selectTab(0);
  calc1();
  calc2();
  calc3();
}
