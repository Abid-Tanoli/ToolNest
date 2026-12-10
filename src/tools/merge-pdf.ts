import { downloadBlob, el, formatBytes, hideError, setupDropzone, showError } from './dom';

const root = document.querySelector<HTMLElement>('[data-tool="merge-pdf"]');

if (root) {
  const MAX_BYTES = 50 * 1024 * 1024;
  interface Item {
    id: number;
    file: File;
  }

  let items: Item[] = [];
  let nextId = 1;

  const fileInput = el<HTMLInputElement>('#mp-file', root);
  const dropzone = el<HTMLElement>('#mp-dropzone', root);
  const list = el<HTMLElement>('#mp-list', root);
  const mergeButton = el<HTMLButtonElement>('#mp-merge', root);
  const resetButton = el<HTMLButtonElement>('#mp-reset', root);
  const errorBox = el<HTMLElement>('#mp-error', root);
  const statusBox = el<HTMLElement>('#mp-status', root);

  function move(from: number, to: number): void {
    if (to < 0 || to >= items.length) return;
    const copy = [...items];
    const [item] = copy.splice(from, 1);
    copy.splice(to, 0, item);
    items = copy;
    render();
  }

  function render(): void {
    list.innerHTML = '';
    list.classList.toggle('hidden', items.length === 0);
    mergeButton.disabled = items.length < 2;

    items.forEach((item, index) => {
      const li = document.createElement('li');
      li.className =
        'flex items-center gap-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 dark:bg-slate-800/60 dark:ring-slate-700';
      li.draggable = true;
      li.dataset.index = String(index);

      li.addEventListener('dragstart', (event) => {
        event.dataTransfer?.setData('text/plain', String(index));
        event.dataTransfer!.effectAllowed = 'move';
      });
      li.addEventListener('dragover', (event) => event.preventDefault());
      li.addEventListener('drop', (event) => {
        event.preventDefault();
        const from = Number.parseInt(event.dataTransfer?.getData('text/plain') ?? '', 10);
        if (Number.isFinite(from)) move(from, index);
      });

      const grip = document.createElement('span');
      grip.className = 'cursor-grab text-slate-400';
      grip.textContent = '⋮⋮';
      grip.setAttribute('aria-hidden', 'true');

      const info = document.createElement('div');
      info.className = 'min-w-0 flex-1';
      const name = document.createElement('p');
      name.className = 'truncate text-sm font-medium text-slate-900 dark:text-white';
      name.textContent = item.file.name;
      const meta = document.createElement('p');
      meta.className = 'text-xs text-slate-500 dark:text-slate-400';
      meta.textContent = `${formatBytes(item.file.size)} · position ${index + 1}`;
      info.append(name, meta);

      const controls = document.createElement('div');
      controls.className = 'flex items-center gap-1';

      const up = document.createElement('button');
      up.type = 'button';
      up.className = 'btn-ghost px-2 py-1 text-xs';
      up.textContent = '↑';
      up.setAttribute('aria-label', `Move ${item.file.name} up`);
      up.disabled = index === 0;
      up.addEventListener('click', () => move(index, index - 1));

      const down = document.createElement('button');
      down.type = 'button';
      down.className = 'btn-ghost px-2 py-1 text-xs';
      down.textContent = '↓';
      down.setAttribute('aria-label', `Move ${item.file.name} down`);
      down.disabled = index === items.length - 1;
      down.addEventListener('click', () => move(index, index + 1));

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn-ghost px-2 py-1 text-xs text-red-600 dark:text-red-300';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', `Remove ${item.file.name}`);
      remove.addEventListener('click', () => {
        items = items.filter((i) => i.id !== item.id);
        render();
      });

      controls.append(up, down, remove);
      li.append(grip, info, controls);
      list.appendChild(li);
    });
  }

  function addFiles(files: FileList | File[]): void {
    hideError(errorBox);
    const problems: string[] = [];
    for (const file of Array.from(files)) {
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      if (!isPdf) {
        problems.push(`${file.name} is not a PDF.`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        problems.push(`${file.name} is larger than 50 MB.`);
        continue;
      }
      items.push({ id: nextId++, file });
    }
    if (problems.length) showError(errorBox, problems.join(' '));
    render();
  }

  async function merge(): Promise<void> {
    if (items.length < 2) return;
    hideError(errorBox);
    statusBox.classList.remove('hidden');
    statusBox.textContent = 'Reading files…';
    mergeButton.disabled = true;

    try {
      const { PDFDocument } = await import('pdf-lib');
      const merged = await PDFDocument.create();

      for (const [index, item] of items.entries()) {
        statusBox.textContent = `Adding ${index + 1} of ${items.length}: ${item.file.name}`;
        const bytes = await item.file.arrayBuffer();
        let source;
        try {
          source = await PDFDocument.load(bytes, { ignoreEncryption: false });
        } catch (error) {
          const message = error instanceof Error ? error.message : '';
          throw new Error(
            /encrypt|password/i.test(message)
              ? `"${item.file.name}" is password-protected. Remove its password and try again.`
              : `"${item.file.name}" could not be read. It may be corrupted or not a real PDF.`,
          );
        }
        const pages = await merged.copyPages(source, source.getPageIndices());
        pages.forEach((page) => merged.addPage(page));
        await new Promise((resolve) => setTimeout(resolve, 0));
      }

      statusBox.textContent = 'Building your PDF…';
      const bytes = await merged.save();
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), 'toolnest-merged.pdf');
      statusBox.textContent = `Done — ${merged.getPageCount()} pages merged. Check your downloads folder.`;
      setTimeout(() => statusBox.classList.add('hidden'), 6000);
    } catch (error) {
      showError(errorBox, error instanceof Error ? error.message : 'Merging failed. Please try again.');
      statusBox.classList.add('hidden');
    } finally {
      mergeButton.disabled = items.length < 2;
    }
  }

  setupDropzone(dropzone, fileInput, addFiles);

  mergeButton.addEventListener('click', merge);
  resetButton.addEventListener('click', () => {
    items = [];
    hideError(errorBox);
    render();
  });

  render();
}
