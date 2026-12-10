import { el, copyText } from './dom';

const root = document.querySelector<HTMLElement>('[data-tool="password-generator"]');

if (root) {
  const output = el<HTMLInputElement>('#pw-output', root);
  const lengthInput = el<HTMLInputElement>('#pw-length', root);
  const lengthLabel = el<HTMLElement>('#pw-length-value', root);
  const toggles = {
    lower: el<HTMLInputElement>('#pw-lower', root),
    upper: el<HTMLInputElement>('#pw-upper', root),
    numbers: el<HTMLInputElement>('#pw-numbers', root),
    symbols: el<HTMLInputElement>('#pw-symbols', root),
  };
  const excludeSimilar = el<HTMLInputElement>('#pw-exclude', root);
  const strengthBar = el<HTMLElement>('#pw-strength-bar', root);
  const strengthText = el<HTMLElement>('#pw-strength-text', root);
  const entropyText = el<HTMLElement>('#pw-entropy', root);
  const errorBox = el<HTMLElement>('#pw-error', root);

  const SETS = {
    lower: 'abcdefghijklmnopqrstuvwxyz',
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    numbers: '0123456789',
    symbols: '!@#$%^&*()_+-=[]{}|;:,.<>?/~',
  };
  const SIMILAR = /[il1Lo0O]/g;

  function randomInt(max: number): number {
    // Rejection sampling keeps the distribution uniform.
    const limit = Math.floor(0xffffffff / max) * max;
    const buffer = new Uint32Array(1);
    let value = 0;
    do {
      crypto.getRandomValues(buffer);
      value = buffer[0];
    } while (value >= limit);
    return value % max;
  }

  function charsets(): string[] {
    const sets: string[] = [];
    if (toggles.lower.checked) sets.push(SETS.lower);
    if (toggles.upper.checked) sets.push(SETS.upper);
    if (toggles.numbers.checked) sets.push(SETS.numbers);
    if (toggles.symbols.checked) sets.push(SETS.symbols);
    return sets.map((set) => (excludeSimilar.checked ? set.replace(SIMILAR, '') : set));
  }

  function generate() {
    const length = Number(lengthInput.value);
    lengthLabel.textContent = String(length);
    errorBox.classList.add('hidden');

    let sets = charsets();
    if (sets.length === 0) {
      toggles.lower.checked = true;
      sets = [SETS.lower];
      errorBox.textContent = 'Pick at least one character type — lowercase was enabled for you.';
      errorBox.classList.remove('hidden');
    }

    // Guarantee at least one character from every selected set.
    const pool = sets.join('');
    const chars: string[] = sets.map((set) => set[randomInt(set.length)]);
    while (chars.length < length) {
      chars.push(pool[randomInt(pool.length)]);
    }
    // Fisher–Yates shuffle with secure randomness.
    for (let i = chars.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }

    const password = chars.join('');
    output.value = password;

    const entropy = Math.round(length * Math.log2(Math.max(pool.length, 2)));
    let strength = 'Weak';
    let barWidth = '25%';
    let barColor = 'bg-red-500';
    if (entropy >= 100) {
      strength = 'Very strong';
      barWidth = '100%';
      barColor = 'bg-emerald-500';
    } else if (entropy >= 75) {
      strength = 'Strong';
      barWidth = '80%';
      barColor = 'bg-emerald-500';
    } else if (entropy >= 50) {
      strength = 'Fair';
      barWidth = '55%';
      barColor = 'bg-amber-500';
    } else if (entropy < 36) {
      barWidth = '15%';
    }

    strengthText.textContent = strength;
    strengthBar.style.width = barWidth;
    strengthBar.className = `h-full rounded-full transition-all ${barColor}`;
    entropyText.textContent = `${entropy} bits of entropy`;
  }

  el<HTMLButtonElement>('#pw-generate', root).addEventListener('click', generate);
  el<HTMLButtonElement>('#pw-copy', root).addEventListener('click', (event) => {
    copyText(output.value, event.currentTarget as HTMLElement);
  });

  lengthInput.addEventListener('input', generate);
  Object.values(toggles).forEach((toggle) => toggle.addEventListener('change', generate));
  excludeSimilar.addEventListener('change', generate);

  generate();
}
