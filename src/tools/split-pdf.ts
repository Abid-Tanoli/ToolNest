import { downloadBlob, el, formatBytes, hideError, setupDropzone, showError } from './dom';

const root = document.querySelector<HTMLElement>('[data-tool="split-pdf"]');

if (root) {
  const MAX_BYTES = 50 * 1024 * 1024;

  let file: File | null = null;
  let pageCount = 0;
  let pdfLib: typeof import('pdf-lib') | null = null;

  const fileInput = el<HTMLInputElement>('#sp-file', root);
  const dropzone = el<HTMLElement>('#sp-dropzone', root);
  const fileInfo = el<HTMLElement>('#sp-file-info', root);
  const fileName = el<HTMLElement>('#sp-file-name', root);
  const fileMeta = el<HTMLElement>('#sp-file-meta', root);
  const rangesInput = el<HTMLInputElement>('#sp-ranges', root);
  const splitRangesButton = el<HTMLButtonElement>('#sp-split-ranges', root);
  const splitAllButton = el<HTMLButtonElement>('#sp-split-all', root);
  const resetButton = el<HTMLButtonElement>('#sp-reset', root);
  const errorBox = el<HTMLElement>('#sp-error', root);
  const statusBox = el<HTMLElement>('#sp-status', root);

  async function loadLib() {
    if (!pdfLib) pdfLib = await import('pdf-lib');
    return pdfLib;
  }

  async function loadFile(fileToLoad: File): Promise<void> {
    hideError(errorBox);
    if (fileToLoad.size > MAX_BYTES) {
      showError(errorBox, 'That file is larger than 50 MB.');
      return;
    }
    statusBox.classList.remove('hidden');
    statusBox.textContent = 'Opening PDF…';
    try {
      const lib = await loadLib();
      const bytes = await fileToLoad.arrayBuffer();
      const doc = await lib.PDFDocument.load(bytes, { ignoreEncryption: false });
      pageCount = doc.getPageCount();
      file = fileToLoad;
      fileName.textContent = fileToLoad.name;
      fileMeta.textContent = `${formatBytes(fileToLoad.size)} · ${pageCount} page${pageCount === 1 ? '' : 's'}`;
      fileInfo.classList.remove('hidden');
      rangesInput.disabled = false;
      rangesInput.placeholder = `e.g. 1-3,5,${Math.min(pageCount, 8)}-${Math.min(pageCount, 10)}`;
      splitRangesButton.disabled = false;
      splitAllButton.disabled = false;
      statusBox.classList.add('hidden');
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      showError(
        errorBox,
        /encrypt|password/i.test(message)
          ? 'This PDF is password-protected. Save an unlocked copy and try again.'
          : 'This file could not be read as a PDF. It may be corrupted.',
      );
      statusBox.classList.add('hidden');
      file = null;
      fileInfo.classList.add('hidden');
      splitRangesButton.disabled = true;
      splitAllButton.disabled = true;
    }
  }

  function parseRanges(input: string, max: number): { start: number; end: number }[] {
    const groups: { start: number; end: number }[] = [];
    const parts = input.split(',').map((p) => p.trim()).filter(Boolean);
    if (!parts.length) throw new Error('Enter at least one page or range, for example 1-3,5.');

    for (const part of parts) {
      const match = part.match(/^(\d+)\s*(?:[-–]\s*(\d+))?$/);
      if (!match) throw new Error(`"${part}" is not a valid page range. Use formats like 2 or 1-3.`);
      const start = Number.parseInt(match[1], 10);
      const end = match[2] ? Number.parseInt(match[2], 10) : start;
      if (start < 1 || end < 1 || start > max || end > max) {
        throw new Error(`Pages must be between 1 and ${max}.`);
      }
      if (start > end) throw new Error(`Range "${part}" starts after it ends.`);
      groups.push({ start, end });
    }
    return groups;
  }

  async function buildAndDownload(groups: { start: number; end: number }[]): Promise<void> {
    if (!file) return;
    hideError(errorBox);
    statusBox.classList.remove('hidden');
    statusBox.textContent = 'Splitting…';
    splitRangesButton.disabled = true;
    splitAllButton.disabled = true;

    try {
      const lib = await loadLib();
      const source = await lib.PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: false });
      const baseName = file.name.replace(/\.pdf$/i, '') || 'document';
      const outputs: { name: string; bytes: Uint8Array }[] = [];

      for (const [index, group] of groups.entries()) {
        statusBox.textContent = `Creating PDF ${index + 1} of ${groups.length}…`;
        const doc = await lib.PDFDocument.create();
        const indices: number[] = [];
        for (let page = group.start; page <= group.end; page++) indices.push(page - 1);
        const pages = await doc.copyPages(source, indices);
        pages.forEach((page) => doc.addPage(page));
        const bytes = await doc.save();
        const label =
          group.start === group.end ? `page-${group.start}` : `pages-${group.start}-${group.end}`;
        outputs.push({ name: `${baseName}-${label}.pdf`, bytes });
      }

      if (outputs.length === 1) {
        downloadBlob(new Blob([outputs[0].bytes as BlobPart], { type: 'application/pdf' }), outputs[0].name);
      } else {
        statusBox.textContent = 'Packing a ZIP file…';
        const { zipSync } = await import('fflate');
        const entries: Record<string, Uint8Array> = {};
        outputs.forEach((output) => (entries[output.name] = output.bytes));
        const zipped = zipSync(entries, { level: 6 });
        downloadBlob(
          new Blob([zipped as BlobPart], { type: 'application/zip' }),
          `${baseName}-split.zip`,
        );
      }
      statusBox.textContent = `Done — ${outputs.length} file${outputs.length === 1 ? '' : 's'} created. Check your downloads.`;
      setTimeout(() => statusBox.classList.add('hidden'), 6000);
    } catch (error) {
      showError(errorBox, error instanceof Error ? error.message : 'Splitting failed. Please try again.');
      statusBox.classList.add('hidden');
    } finally {
      splitRangesButton.disabled = !file;
      splitAllButton.disabled = !file;
    }
  }

  setupDropzone(dropzone, fileInput, (files) => {
    if (files[0]) loadFile(files[0]);
  });

  splitRangesButton.addEventListener('click', () => {
    try {
      const groups = parseRanges(rangesInput.value, pageCount);
      buildAndDownload(groups);
    } catch (error) {
      showError(errorBox, error instanceof Error ? error.message : 'Check the page ranges.');
    }
  });

  splitAllButton.addEventListener('click', () => {
    if (!pageCount) return;
    const groups = Array.from({ length: pageCount }, (_, i) => ({ start: i + 1, end: i + 1 }));
    buildAndDownload(groups);
  });

  resetButton.addEventListener('click', () => {
    file = null;
    pageCount = 0;
    fileInfo.classList.add('hidden');
    rangesInput.value = '';
    rangesInput.disabled = true;
    splitRangesButton.disabled = true;
    splitAllButton.disabled = true;
    hideError(errorBox);
    statusBox.classList.add('hidden');
  });
}
