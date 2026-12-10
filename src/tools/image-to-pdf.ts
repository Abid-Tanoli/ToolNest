import { downloadBlob, el, formatBytes, hideError, setupDropzone, showError } from './dom';

const root = document.querySelector<HTMLElement>('[data-tool="image-to-pdf"]');

if (root) {
  const MAX_FILES = 30;
  const MAX_BYTES = 20 * 1024 * 1024;

  interface Item {
    id: number;
    file: File;
    previewUrl: string;
  }

  let items: Item[] = [];
  let nextId = 1;
  let pdfLib: typeof import('pdf-lib') | null = null;

  const fileInput = el<HTMLInputElement>('#ip-file', root);
  const dropzone = el<HTMLElement>('#ip-dropzone', root);
  const list = el<HTMLElement>('#ip-list', root);
  const pageSize = el<HTMLSelectElement>('#ip-page-size', root);
  const orientation = el<HTMLSelectElement>('#ip-orientation', root);
  const marginSelect = el<HTMLSelectElement>('#ip-margin', root);
  const convertButton = el<HTMLButtonElement>('#ip-convert', root);
  const resetButton = el<HTMLButtonElement>('#ip-reset', root);
  const errorBox = el<HTMLElement>('#ip-error', root);
  const statusBox = el<HTMLElement>('#ip-status', root);
  const countLabel = el<HTMLElement>('#ip-count', root);

  function render(): void {
    list.innerHTML = '';
    list.classList.toggle('hidden', items.length === 0);
    items.forEach((item, index) => {
      const li = document.createElement('li');
      li.className =
        'flex items-center gap-3 rounded-xl bg-slate-50 p-2.5 ring-1 ring-slate-200 dark:bg-slate-800/60 dark:ring-slate-700';

      const img = document.createElement('img');
      img.src = item.previewUrl;
      img.alt = '';
      img.loading = 'lazy';
      img.className = 'size-12 shrink-0 rounded-lg object-cover ring-1 ring-slate-200 dark:ring-slate-700';

      const info = document.createElement('div');
      info.className = 'min-w-0 flex-1';
      const name = document.createElement('p');
      name.className = 'truncate text-sm font-medium text-slate-900 dark:text-white';
      name.textContent = item.file.name;
      const meta = document.createElement('p');
      meta.className = 'text-xs text-slate-500 dark:text-slate-400';
      meta.textContent = `${formatBytes(item.file.size)} · page ${index + 1}`;
      info.append(name, meta);

      const controls = document.createElement('div');
      controls.className = 'flex items-center gap-1';

      const up = document.createElement('button');
      up.type = 'button';
      up.className = 'btn-ghost px-2 py-1 text-xs';
      up.textContent = '↑';
      up.setAttribute('aria-label', `Move ${item.file.name} up`);
      up.disabled = index === 0;
      up.addEventListener('click', () => {
        [items[index - 1], items[index]] = [items[index], items[index - 1]];
        render();
      });

      const down = document.createElement('button');
      down.type = 'button';
      down.className = 'btn-ghost px-2 py-1 text-xs';
      down.textContent = '↓';
      down.setAttribute('aria-label', `Move ${item.file.name} down`);
      down.disabled = index === items.length - 1;
      down.addEventListener('click', () => {
        [items[index + 1], items[index]] = [items[index], items[index + 1]];
        render();
      });

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn-ghost px-2 py-1 text-xs text-red-600 dark:text-red-300';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', `Remove ${item.file.name}`);
      remove.addEventListener('click', () => {
        URL.revokeObjectURL(item.previewUrl);
        items = items.filter((i) => i.id !== item.id);
        render();
      });

      controls.append(up, down, remove);
      li.append(img, info, controls);
      list.appendChild(li);
    });

    countLabel.textContent = items.length ? `${items.length} image${items.length === 1 ? '' : 's'}` : 'No images yet';
    convertButton.disabled = items.length === 0;
  }

  function addFiles(files: FileList | File[]): void {
    hideError(errorBox);
    const problems: string[] = [];
    for (const file of Array.from(files)) {
      if (items.length >= MAX_FILES) {
        problems.push(`You can add up to ${MAX_FILES} images.`);
        break;
      }
      const isImage =
        ['image/jpeg', 'image/png'].includes(file.type) || /\.(jpe?g|png)$/i.test(file.name);
      if (!isImage) {
        problems.push(`${file.name} is not a JPG or PNG image.`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        problems.push(`${file.name} is larger than 20 MB.`);
        continue;
      }
      items.push({ id: nextId++, file, previewUrl: URL.createObjectURL(file) });
    }
    if (problems.length) showError(errorBox, problems.join(' '));
    render();
  }

  async function loadLib() {
    if (!pdfLib) pdfLib = await import('pdf-lib');
    return pdfLib;
  }

  async function toJpegOrPng(file: File): Promise<{ bytes: Uint8Array; kind: 'jpg' | 'png'; width: number; height: number }> {
    const isPng = file.type === 'image/png' || /\.png$/i.test(file.name);
    const isJpg = file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name);

    if (isPng || isJpg) {
      const bitmap = await createImageBitmap(file);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = { bytes, kind: isPng ? ('png' as const) : ('jpg' as const), width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return result;
    }

    // Convert anything else the browser can decode into PNG.
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available in this browser.');
    ctx.drawImage(bitmap, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    bitmap.close();
    if (!blob) throw new Error('Could not read this image.');
    return { bytes: new Uint8Array(await blob.arrayBuffer()), kind: 'png', width: canvas.width, height: canvas.height };
  }

  async function convert(): Promise<void> {
    if (!items.length) return;
    hideError(errorBox);
    statusBox.classList.remove('hidden');
    convertButton.disabled = true;

    try {
      const lib = await loadLib();
      const doc = await lib.PDFDocument.create();
      const margin = Number(marginSelect.value);
      const sizeKey = pageSize.value;
      const orientationValue = orientation.value;

      for (const [index, item] of items.entries()) {
        statusBox.textContent = `Adding image ${index + 1} of ${items.length}…`;
        const { bytes, kind, width, height } = await toJpegOrPng(item.file);
        const image = kind === 'png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);

        if (sizeKey === 'fit') {
          const page = doc.addPage([width + margin * 2, height + margin * 2]);
          page.drawImage(image, { x: margin, y: margin, width, height });
        } else {
          const base: [number, number] = sizeKey === 'letter' ? [612, 792] : [595.28, 841.89];
          let [pageWidth, pageHeight] = base;
          if (orientationValue === 'landscape') [pageWidth, pageHeight] = [base[1], base[0]];
          else if (orientationValue === 'auto') {
            if (width > height) [pageWidth, pageHeight] = [base[1], base[0]];
          }

          const page = doc.addPage([pageWidth, pageHeight]);
          const availableWidth = Math.max(1, pageWidth - margin * 2);
          const availableHeight = Math.max(1, pageHeight - margin * 2);
          const scale = Math.min(availableWidth / width, availableHeight / height);
          const drawWidth = width * scale;
          const drawHeight = height * scale;
          page.drawImage(image, {
            x: (pageWidth - drawWidth) / 2,
            y: (pageHeight - drawHeight) / 2,
            width: drawWidth,
            height: drawHeight,
          });
        }
        await new Promise((resolve) => setTimeout(resolve, 0));
      }

      statusBox.textContent = 'Saving PDF…';
      const bytes = await doc.save();
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), 'toolnest-images.pdf');
      statusBox.textContent = `Done — ${items.length} page PDF created.`;
      setTimeout(() => statusBox.classList.add('hidden'), 6000);
    } catch (error) {
      showError(
        errorBox,
        error instanceof Error ? error.message : 'Could not build the PDF. Try fewer or smaller images.',
      );
      statusBox.classList.add('hidden');
    } finally {
      render();
    }
  }

  setupDropzone(dropzone, fileInput, addFiles);

  convertButton.addEventListener('click', convert);
  resetButton.addEventListener('click', () => {
    items.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    items = [];
    hideError(errorBox);
    statusBox.classList.add('hidden');
    render();
  });

  render();
}
