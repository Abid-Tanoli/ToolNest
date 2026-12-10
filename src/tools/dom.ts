export function el<T extends HTMLElement>(selector: string, root: ParentNode = document): T {
  const node = root.querySelector(selector);
  if (!node) throw new Error(`Element not found: ${selector}`);
  return node as T;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`;
}

export function copyText(text: string, button?: HTMLElement | null): void {
  const done = () => {
    if (!button) return;
    const original = button.getAttribute('data-label') ?? button.textContent ?? 'Copy';
    button.setAttribute('data-label', original);
    button.textContent = 'Copied!';
    setTimeout(() => {
      button.textContent = original;
    }, 1600);
  };

  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
  } else {
    fallbackCopy(text, done);
  }
}

function fallbackCopy(text: string, done: () => void): void {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    document.execCommand('copy');
    done();
  } catch {
    /* ignore */
  }
  area.remove();
}

// Wires click, keyboard and drag-and-drop file selection for a dropzone.
export function setupDropzone(
  dropzone: HTMLElement,
  input: HTMLInputElement,
  onFiles: (files: File[]) => void,
): void {
  const pick = () => input.click();

  dropzone.addEventListener('click', pick);
  dropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      pick();
    }
  });

  input.addEventListener('change', () => {
    if (input.files?.length) onFiles(Array.from(input.files));
    input.value = '';
  });

  ['dragover', 'dragenter'].forEach((type) =>
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.add('is-dragover');
    }),
  );
  ['dragleave', 'drop'].forEach((type) =>
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.remove('is-dragover');
    }),
  );
  dropzone.addEventListener('drop', (event) => {
    const files = Array.from((event as DragEvent).dataTransfer?.files ?? []);
    if (files.length) onFiles(files);
  });
}

export function showError(node: HTMLElement, message: string): void {
  node.textContent = message;
  node.classList.remove('hidden');
}

export function hideError(node: HTMLElement): void {
  node.textContent = '';
  node.classList.add('hidden');
}
