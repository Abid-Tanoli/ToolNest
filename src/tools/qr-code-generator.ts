import { el, showError, hideError } from './dom';

const root = document.querySelector<HTMLElement>('[data-tool="qr-code-generator"]');

if (root) {
  const container = root;
  type QRModule = typeof import('qrcode');
  let qrModule: QRModule | null = null;

  const canvas = el<HTMLCanvasElement>('#qr-canvas', container);
  const emptyState = el<HTMLElement>('#qr-empty', container);
  const errorBox = el<HTMLElement>('#qr-error', container);
  const textInput = el<HTMLTextAreaElement>('#qr-text', container);
  const textField = el<HTMLElement>('#qr-text-field', container);
  const wifiPanel = el<HTMLElement>('#qr-wifi-fields', container);
  const sizeSelect = el<HTMLSelectElement>('#qr-size', container);
  const darkColor = el<HTMLInputElement>('#qr-dark', container);
  const lightColor = el<HTMLInputElement>('#qr-light', container);
  const downloadPng = el<HTMLButtonElement>('#qr-download-png', container);
  const downloadSvg = el<HTMLButtonElement>('#qr-download-svg', container);

  let mode: 'text' | 'wifi' = 'text';
  let currentPayload = '';

  async function loadQr(): Promise<QRModule> {
    if (!qrModule) qrModule = await import('qrcode');
    return qrModule;
  }

  function escapeWifi(value: string): string {
    return value.replace(/([\\;,:"])/g, '\\$1');
  }

  function buildWifiPayload(): string {
    const ssid = el<HTMLInputElement>('#qr-ssid', container).value.trim();
    const password = el<HTMLInputElement>('#qr-wifi-password', container).value;
    const security = el<HTMLSelectElement>('#qr-security', container).value;
    const hidden = el<HTMLInputElement>('#qr-hidden', container).checked;
    if (!ssid) return '';
    const parts = [`WIFI:T:${security}`, `S:${escapeWifi(ssid)}`];
    if (security !== 'nopass') parts.push(`P:${escapeWifi(password)}`);
    if (hidden) parts.push('H:true');
    return `${parts.join(';')};;`;
  }

  async function render() {
    hideError(errorBox);
    const payload = mode === 'wifi' ? buildWifiPayload() : textInput.value;
    const trimmed = payload.trim();

    if (!trimmed) {
      currentPayload = '';
      canvas.classList.add('hidden');
      emptyState.classList.remove('hidden');
      downloadPng.disabled = true;
      downloadSvg.disabled = true;
      return;
    }

    try {
      const QR = await loadQr();
      const size = Number(sizeSelect.value);
      await QR.toCanvas(canvas, trimmed, {
        width: size,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: darkColor.value, light: lightColor.value },
      });
      currentPayload = trimmed;
      emptyState.classList.add('hidden');
      canvas.classList.remove('hidden');
      downloadPng.disabled = false;
      downloadSvg.disabled = false;
    } catch (error) {
      showError(errorBox, error instanceof Error && /too (long|big)/i.test(error.message)
        ? 'That content is too long for a QR code. Try shortening text or using a URL shortener.'
        : 'Could not create the QR code. Check the content and try again.');
      canvas.classList.add('hidden');
      emptyState.classList.remove('hidden');
    }
  }

  function setMode(next: 'text' | 'wifi') {
    mode = next;
    container.querySelectorAll<HTMLButtonElement>('[data-qr-mode]').forEach((button) => {
      const active = button.dataset.qrMode === next;
      button.setAttribute('aria-selected', String(active));
      button.classList.toggle('bg-brand-600', active);
      button.classList.toggle('text-white', active);
      button.classList.toggle('text-slate-600', !active);
    });
    const isWifi = next === 'wifi';
    wifiPanel.classList.toggle('hidden', !isWifi);
    textField.classList.toggle('hidden', isWifi);
    render();
  }

  container.querySelectorAll<HTMLButtonElement>('[data-qr-mode]').forEach((button) => {
    button.addEventListener('click', () => setMode(button.dataset.qrMode === 'wifi' ? 'wifi' : 'text'));
  });

  let timer: number | undefined;
  const scheduleRender = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(render, 350);
  };

  container.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('.qr-input').forEach((input) => {
    input.addEventListener('input', scheduleRender);
    input.addEventListener('change', scheduleRender);
  });

  downloadPng.addEventListener('click', () => {
    if (!currentPayload) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'toolnest-qr.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, 'image/png');
  });

  downloadSvg.addEventListener('click', async () => {
    if (!currentPayload) return;
    const QR = await loadQr();
    const svg = await QR.toString(currentPayload, {
      type: 'svg',
      width: Number(sizeSelect.value),
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: darkColor.value, light: lightColor.value },
    });
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'toolnest-qr.svg';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  setMode('text');
}
