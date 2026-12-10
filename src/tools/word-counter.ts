import { el } from './dom';

const root = document.querySelector<HTMLElement>('[data-tool="word-counter"]');

if (root) {
  const input = el<HTMLTextAreaElement>('#wc-input', root);
  const output = {
    words: el<HTMLElement>('#wc-words', root),
    chars: el<HTMLElement>('#wc-chars', root),
    charsNoSpaces: el<HTMLElement>('#wc-chars-nospace', root),
    sentences: el<HTMLElement>('#wc-sentences', root),
    paragraphs: el<HTMLElement>('#wc-paragraphs', root),
    reading: el<HTMLElement>('#wc-reading', root),
    speaking: el<HTMLElement>('#wc-speaking', root),
  };

  function formatDuration(minutes: number): string {
    if (minutes <= 0) return '0 min';
    if (minutes < 1) return `${Math.max(1, Math.round(minutes * 60))} sec`;
    const whole = Math.floor(minutes);
    const rest = Math.round((minutes - whole) * 60);
    return rest ? `${whole} min ${rest} sec` : `${whole} min`;
  }

  function update() {
    const text = input.value;
    const trimmed = text.trim();
    const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
    const chars = text.length;
    const charsNoSpaces = text.replace(/\s/g, '').length;
    const sentences = trimmed ? (trimmed.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g) ?? []).length : 0;
    const paragraphs = trimmed ? trimmed.split(/\n\s*\n+/).filter((p) => p.trim()).length : 0;

    output.words.textContent = words.toLocaleString('en-US');
    output.chars.textContent = chars.toLocaleString('en-US');
    output.charsNoSpaces.textContent = charsNoSpaces.toLocaleString('en-US');
    output.sentences.textContent = sentences.toLocaleString('en-US');
    output.paragraphs.textContent = paragraphs.toLocaleString('en-US');
    output.reading.textContent = formatDuration(words / 200);
    output.speaking.textContent = formatDuration(words / 130);
  }

  input.addEventListener('input', update);
  el<HTMLButtonElement>('#wc-clear', root).addEventListener('click', () => {
    input.value = '';
    update();
    input.focus();
  });

  update();
}
