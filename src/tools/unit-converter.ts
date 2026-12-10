import { convertUnits, conversionCategories } from '../data/conversions';
import { el } from './dom';

const root = document.querySelector<HTMLElement>('[data-tool="unit-converter"]');

if (root) {
  const categorySelect = el<HTMLSelectElement>('#uc-category', root);
  const fromValue = el<HTMLInputElement>('#uc-from-value', root);
  const toValue = el<HTMLInputElement>('#uc-to-value', root);
  const fromUnit = el<HTMLSelectElement>('#uc-from-unit', root);
  const toUnit = el<HTMLSelectElement>('#uc-to-unit', root);
  const precisionSelect = el<HTMLSelectElement>('#uc-precision', root);
  const formula = el<HTMLElement>('#uc-formula', root);

  const getCategory = () => conversionCategories.find((c) => c.id === categorySelect.value) ?? conversionCategories[0];

  function fillUnits(select: HTMLSelectElement, selected?: string) {
    const category = getCategory();
    select.innerHTML = category.units
      .map((unit) => `<option value="${unit.id}">${unit.name} (${unit.symbol})</option>`)
      .join('');
    if (selected && category.units.some((u) => u.id === selected)) select.value = selected;
  }

  function precision(): number {
    const value = Number(precisionSelect.value);
    return Number.isFinite(value) ? value : 4;
  }

  function format(value: number): string {
    if (!Number.isFinite(value)) return '';
    const fixed = value.toFixed(precision());
    return String(Number(fixed));
  }

  let active: 'from' | 'to' = 'from';

  function recalc() {
    const category = getCategory();

    if (active === 'from') {
      const input = Number.parseFloat(fromValue.value);
      toValue.value = Number.isFinite(input) ? format(convertUnits(category, fromUnit.value, toUnit.value, input)) : '';
    } else {
      const input = Number.parseFloat(toValue.value);
      fromValue.value = Number.isFinite(input) ? format(convertUnits(category, toUnit.value, fromUnit.value, input)) : '';
    }

    const from = category.units.find((u) => u.id === fromUnit.value);
    const to = category.units.find((u) => u.id === toUnit.value);
    if (!from || !to) {
      formula.textContent = '';
      return;
    }

    const unitValue = Number.parseFloat(fromValue.value);
    const result = Number.isFinite(unitValue)
      ? format(convertUnits(category, fromUnit.value, toUnit.value, unitValue))
      : '—';
    formula.textContent = `${fromValue.value || 0} ${from.symbol} = ${result} ${to.symbol}`;
  }

  function loadCategory(id: string) {
    categorySelect.value = id;
    fillUnits(fromUnit);
    fillUnits(toUnit, getCategory().units[1]?.id);
    fromValue.value = fromValue.value || '1';
    toValue.value = '';
    active = 'from';
    recalc();
  }

  categorySelect.addEventListener('change', () => loadCategory(categorySelect.value));
  fromUnit.addEventListener('change', () => {
    active = 'from';
    recalc();
  });
  toUnit.addEventListener('change', () => {
    active = 'from';
    recalc();
  });
  fromValue.addEventListener('input', () => {
    active = 'from';
    recalc();
  });
  toValue.addEventListener('input', () => {
    active = 'to';
    recalc();
  });
  precisionSelect.addEventListener('change', recalc);

  el<HTMLButtonElement>('#uc-swap', root).addEventListener('click', () => {
    const unit = fromUnit.value;
    fromUnit.value = toUnit.value;
    toUnit.value = unit;
    const value = fromValue.value;
    fromValue.value = toValue.value;
    toValue.value = value;
    active = 'from';
    recalc();
  });

  loadCategory(categorySelect.value);
}
