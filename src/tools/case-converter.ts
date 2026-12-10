import { el, copyText } from './dom';

const root = document.querySelector<HTMLElement>('[data-tool="case-converter"]');

if (root) {
  const input = el<HTMLTextAreaElement>('#cc-input', root);
  const output = el<HTMLTextAreaElement>('#cc-output', root);
  const copyButton = el<HTMLButtonElement>('#cc-copy', root);

  const SMALL_WORDS = new Set([
    'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or',
    'per', 'so', 'the', 'to', 'up', 'via', 'yet',
  ]);

  function words(text: string): string[] {
    return text.split(/(\s+)/); // keep whitespace so line breaks survive
  }

  function titleCase(text: string): string {
    return text
      .toLowerCase()
      .replace(/([^\s]+)/g, (word, _match, offset, full) => {
        const clean = word.replace(/[^a-z0-9'’-]/gi, '');
        const isFirst = full.slice(0, offset).trim() === '';
        if (!isFirst && SMALL_WORDS.has(clean.toLowerCase())) return word;
        return word.replace(/^([a-z])/i, (c: string) => c.toUpperCase());
      });
  }

  function sentenceCase(text: string): string {
    const lowered = text.toLowerCase();
    let capitalizeNext = true;
    let result = '';
    for (const char of lowered) {
      if (capitalizeNext && /[a-z]/.test(char)) {
        result += char.toUpperCase();
        capitalizeNext = false;
      } else {
        result += char;
        if (/[.!?]\s*$/.test(result) || /[.!?]\s/.test(result.slice(-2))) capitalizeNext = true;
        if (char === '\n') capitalizeNext = true;
      }
    }
    return result;
  }

  function toCamel(text: string): string {
    return text
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+([a-z0-9])/g, (_m, c: string) => c.toUpperCase())
      .replace(/[^a-z0-9]/g, '');
  }

  function toSnake(text: string): string {
    return text
      .trim()
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
  }

  function toKebab(text: string): string {
    return toSnake(text).replace(/_/g, '-');
  }

  const transforms: Record<string, (text: string) => string> = {
    upper: (text) => text.toUpperCase(),
    lower: (text) => text.toLowerCase(),
    title: titleCase,
    sentence: sentenceCase,
    camel: toCamel,
    snake: toSnake,
    kebab: toKebab,
    reverse: (text) => text.split(/\r?\n/).map((line) => line.split('').reverse().join('')).join('\n'),
  };

  function apply(name: string) {
    const transform = transforms[name];
    if (!transform) return;
    output.value = transform(input.value);
  }

  root.querySelectorAll<HTMLButtonElement>('[data-case]').forEach((button) => {
    button.addEventListener('click', () => apply(button.dataset.case ?? ''));
  });

  copyButton.addEventListener('click', () => {
    if (!output.value) {
      output.focus();
      return;
    }
    copyText(output.value, copyButton);
  });

  el<HTMLButtonElement>('#cc-clear', root).addEventListener('click', () => {
    input.value = '';
    output.value = '';
    input.focus();
  });

  el<HTMLButtonElement>('#cc-use-output', root).addEventListener('click', () => {
    if (output.value) input.value = output.value;
  });
}
