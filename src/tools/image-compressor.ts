import { downloadBlob, el, formatBytes, showError, hideError, setupDropzone } from './dom';

const root = document.querySelector<HTMLElement>('[data-tool="image-compressor"]');

if (root) {
  type ImageModule = typeof import('browser-image-compression');

  interface Item {
    id: number;
    file: File;
    status: 'queued' | 'working' | 'done' | 'error';
    output?: Blob;
    outputName?: string;
    error?: string;
    previewUrl?: string;
  }

  const MAX_FILES = 20;
  const MAX_BYTES = 20 * 1024 * 1024; // 20 MB per file
  const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];

  let items: Item[] = [];
  let nextId = 1;
  let imageLib: ImageModule | null = null;

  const dropzone = el<HTMLElement>('#ic-dropzone', root);
  const fileInput = el<HTMLInputElement>('#ic-file', root);
  const list = el<HTMLElement>('#ic-list', root);
  const errorBox = el<HTMLElement>('#ic-error', root);
  const statusBox = el<HTMLElement>('#ic-status', root);
  const quality = el<HTMLInputElement>('#ic-quality', root);
  const qualityValue = el<HTMLElement>('#ic-quality-value', root);
  const maxWidth = el<HTMLInputElement>('#ic-max-width', root);
  const maxHeight = el<HTMLInputElement>('#ic-max-height', root);
  const formatSelect = el<HTMLSelectElement>('#ic-format', root);
  const compressButton = el<HTMLButtonElement>('#ic-compress', root);
  const zipButton = el<HTMLButtonElement>('#ic-zip', root);
  const resetButton = el<HTMLButtonElement>('#ic-reset', root);
  const countLabel = el<HTMLElement>('#ic-count', root);

  function outputType(input: File): string {
    if (formatSelect.value === 'image/jpeg') return 'image/jpeg';
    if (formatSelect.value === 'image/webp') return 'image/webp';
    return input.type;
  }

  function outputName(item: Item): string {
    const type = outputType(item.file);
    const ext = type === 'image/jpeg' ? 'jpg' : type === 'image/webp' ? 'webp' : 'png';
    const base = item.file.name.replace(/\.[^.]+$/, '') || 'image';
    return `${base}-compressed.${ext}`;
  }

  function addFiles(files: FileList | File[]): void {
    hideError(errorBox);
    const incoming = Array.from(files);
    const problems: string[] = [];

    for (const file of incoming) {
      if (items.length >= MAX_FILES) {
        problems.push(`You can compress up to ${MAX_FILES} images at a time.`);
        break;
      }
      if (!ACCEPTED.includes(file.type)) {
        problems.push(`${file.name} is not a JPG, PNG or WebP image.`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        problems.push(`${file.name} is larger than 20 MB.`);
        continue;
      }
      items.push({
        id: nextId++,
        file,
        status: 'queued',
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (problems.length) showError(errorBox, problems.join(' '));
    render();
  }

  function card(item: Item): HTMLElement {
    const wrapper = document.createElement('li');
    wrapper.className = 'flex flex-col gap-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 sm:flex-row sm:items-center dark:bg-slate-800/60 dark:ring-slate-700';
    wrapper.dataset.id = String(item.id);

    const thumb = document.createElement('img');
    thumb.src = item.previewUrl ?? '';
    thumb.alt = '';
    thumb.loading = 'lazy';
    thumb.className = 'size-12 shrink-0 rounded-lg object-cover ring-1 ring-slate-200 dark:ring-slate-700';

    const info = document.createElement('div');
    info.className = 'min-w-0 flex-1';

    const name = document.createElement('p');
    name.className = 'truncate text-sm font-medium text-slate-900 dark:text-white';
    name.textContent = item.file.name;
    info.appendChild(name);

    const meta = document.createElement('p');
    meta.className = 'mt-0.5 text-xs text-slate-500 dark:text-slate-400';
    meta.dataset.role = 'meta';
    if (item.status === 'done' && item.output) {
      const saved = item.file.size - item.output.size;
      const pct = item.file.size > 0 ? Math.round((saved / item.file.size) * 100) : 0;
      meta.textContent =
        saved > 0
          ? `${formatBytes(item.file.size)} → ${formatBytes(item.output.size)} (${pct}% smaller)`
          : `${formatBytes(item.file.size)} → ${formatBytes(item.output.size)} (already optimized)`;
    } else if (item.status === 'error') {
      meta.textContent = item.error ?? 'Compression failed.';
      meta.className += ' text-red-600 dark:text-red-300';
    } else {
      meta.textContent = formatBytes(item.file.size);
    }
    info.appendChild(meta);

    if (item.status === 'working') {
      const track = document.createElement('div');
      track.className = 'mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700';
      const bar = document.createElement('div');
      bar.className = 'h-full w-0 rounded-full bg-brand-600 transition-all';
      bar.dataset.role = 'progress';
      track.appendChild(bar);
      info.appendChild(track);
    }

    const actions = document.createElement('div');
    actions.className = 'flex shrink-0 items-center gap-1';

    if (item.status === 'done' && item.output) {
      const download = document.createElement('button');
      download.type = 'button';
      download.className = 'btn-secondary px-2.5 py-1.5 text-xs';
      download.textContent = 'Download';
      download.addEventListener('click', () => {
        if (item.output) downloadBlob(item.output, item.outputName ?? 'image');
      });
      actions.appendChild(download);
    }

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn-ghost px-2 py-1.5 text-xs text-red-600 hover:text-red-700 dark:text-red-300';
    remove.setAttribute('aria-label', `Remove ${item.file.name}`);
    remove.textContent = 'Remove';
    remove.addEventListener('click', () => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      items = items.filter((i) => i.id !== item.id);
      render();
    });
    actions.appendChild(remove);

    wrapper.append(thumb, info, actions);
    return wrapper;
  }

  function render(): void {
    list.innerHTML = '';
    list.classList.toggle('hidden', items.length === 0);
    items.forEach((item) => list.appendChild(card(item)));

    countLabel.textContent = items.length
      ? `${items.length} of ${MAX_FILES} images`
      : 'No images selected yet';
    compressButton.disabled = items.length === 0 || items.some((i) => i.status === 'working');
    zipButton.disabled = !items.some((i) => i.status === 'done' && i.output);
  }

  async function loadImageLib(): Promise<ImageModule> {
    if (!imageLib) imageLib = await import('browser-image-compression');
    return imageLib;
  }

  async function compressAll(): Promise<void> {
    hideError(errorBox);
    statusBox.classList.add('hidden');
    if (!items.length) return;

    const lib = await loadImageLib();
    compressButton.disabled = true;

    const maxDim = Math.max(
      Number.parseInt(maxWidth.value, 10) || 0,
      Number.parseInt(maxHeight.value, 10) || 0,
    );

    for (const item of items) {
      if (item.status === 'done') continue;
      item.status = 'working';
      render();

      try {
        const compressed = await lib.default(item.file, {
          initialQuality: Number(quality.value) / 100,
          maxWidthOrHeight: maxDim > 0 ? maxDim : undefined,
          useWebWorker: true,
          fileType: outputType(item.file),
          onProgress: (progress: number) => {
            const bar = list.querySelector<HTMLElement>(`[data-id="${item.id}"] [data-role="progress"]`);
            if (bar) bar.style.width = `${Math.min(100, Math.max(0, progress))}%`;
          },
        });
        item.output = compressed;
        item.outputName = outputName(item);
        item.status = 'done';
      } catch (error) {
        item.status = 'error';
        item.error =
          error instanceof Error && /memory|allocation/i.test(error.message)
            ? 'Not enough memory for this image. Try a smaller file or fewer images.'
            : 'Could not compress this image. It may be corrupted or in an unsupported format.';
      }
      render();
    }

    const totalSaved = items
      .filter((i) => i.status === 'done' && i.output)
      .reduce((sum, i) => sum + Math.max(0, i.file.size - (i.output?.size ?? 0)), 0);
    if (totalSaved > 0) {
      statusBox.textContent = `Done — ${formatBytes(totalSaved)} saved in total. Files stayed on your device.`;
      statusBox.classList.remove('hidden');
    }
  }

  async function zipAll(): Promise<void> {
    const ready = items.filter((i) => i.status === 'done' && i.output);
    if (!ready.length) return;

    zipButton.disabled = true;
    const original = zipButton.textContent;
    zipButton.textContent = 'Zipping…';

    try {
      const { zipSync } = await import('fflate');
      const entries: Record<string, Uint8Array> = {};
      for (const item of ready) {
        const buffer = new Uint8Array(await item.output!.arrayBuffer());
        let name = item.outputName ?? 'image';
        let counter = 1;
        while (entries[name]) {
          const dot = name.lastIndexOf('.');
          name = dot > 0 ? `${name.slice(0, dot)}-${counter}${name.slice(dot)}` : `${name}-${counter}`;
          counter++;
        }
        entries[name] = buffer;
      }
      const zipped = zipSync(entries, { level: 6 });
      downloadBlob(new Blob([zipped as BlobPart], { type: 'application/zip' }), 'toolnest-images.zip');
    } catch {
      showError(errorBox, 'Could not build the ZIP file. Try downloading images one by one.');
    } finally {
      zipButton.textContent = original;
      render();
    }
  }

  setupDropzone(dropzone, fileInput, addFiles);

  quality.addEventListener('input', () => {
    qualityValue.textContent = quality.value;
  });

  compressButton.addEventListener('click', compressAll);
  zipButton.addEventListener('click', zipAll);
  resetButton.addEventListener('click', () => {
    items.forEach((item) => item.previewUrl && URL.revokeObjectURL(item.previewUrl));
    items = [];
    hideError(errorBox);
    statusBox.classList.add('hidden');
    render();
  });

  qualityValue.textContent = quality.value;
  render();
}
