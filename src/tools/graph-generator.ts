import { downloadBlob, el, hideError, showError } from './dom';

const root = document.querySelector<HTMLElement>('[data-tool="graph-generator"]');

if (root) {
  type ChartType = 'bar' | 'line' | 'area' | 'pie';

  interface Point {
    label: string;
    value: number;
  }

  const MAX_POINTS = 30;
  const WIDTH = 800;
  const HEIGHT = 480;
  const SAMPLE = 'January, 120\nFebruary, 185\nMarch, 150\nApril, 210\nMay, 175\nJune, 240';

  const PALETTES: Record<string, string[]> = {
    indigo: ['#4f46e5', '#6366f1', '#818cf8', '#4338ca', '#a5b4fc', '#3730a3'],
    emerald: ['#059669', '#10b981', '#34d399', '#047857', '#6ee7b7', '#065f46'],
    sunset: ['#ea580c', '#f97316', '#fb923c', '#dc2626', '#f59e0b', '#fbbf24'],
    slate: ['#334155', '#475569', '#64748b', '#94a3b8', '#1e293b', '#cbd5e1'],
  };

  const typeSelect = el<HTMLSelectElement>('#gg-type', root);
  const dataInput = el<HTMLTextAreaElement>('#gg-data', root);
  const titleInput = el<HTMLInputElement>('#gg-title', root);
  const valueToggle = el<HTMLInputElement>('#gg-values', root);
  const colorSelect = el<HTMLSelectElement>('#gg-color', root);
  const preview = el<HTMLElement>('#gg-preview', root);
  const emptyState = el<HTMLElement>('#gg-empty', root);
  const errorBox = el<HTMLElement>('#gg-error', root);
  const countLabel = el<HTMLElement>('#gg-count', root);
  const pngButton = el<HTMLButtonElement>('#gg-download-png', root);
  const svgButton = el<HTMLButtonElement>('#gg-download-svg', root);

  let svgMarkup = '';

  const escapeXml = (value: string) =>
    value.replace(/[<>&"']/g, (char) => {
      const map: Record<string, string> = { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' };
      return map[char];
    });

  const trim = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1)}…` : value);

  function parseData(raw: string): Point[] {
    const points: Point[] = [];
    for (const line of raw.split('\n')) {
      const row = line.trim();
      if (!row) continue;
      // Prefer tab/semicolon separators so "Lahore\t1,250,000" keeps its thousand commas.
      const tab = row.lastIndexOf('\t');
      const semicolon = row.lastIndexOf(';');
      const comma = row.lastIndexOf(',');
      const splitAt = tab > 0 ? tab : semicolon > 0 ? semicolon : comma > 0 ? comma : -1;
      const label = splitAt > 0 ? row.slice(0, splitAt).trim() : '';
      const numberText = (splitAt > 0 ? row.slice(splitAt + 1) : row).replace(/[,%\s]/g, '');
      const value = Number.parseFloat(numberText);
      if (!Number.isFinite(value)) continue;
      points.push({ label: label || `Item ${points.length + 1}`, value });
    }
    return points;
  }

  function niceStep(raw: number): number {
    if (raw <= 0) return 1;
    const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
    const normalized = raw / magnitude;
    const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
    return step * magnitude;
  }

  const fmt = (value: number) =>
    Math.abs(value) >= 1000
      ? value.toLocaleString('en-US', { maximumFractionDigits: 0 })
      : String(Number(value.toFixed(2)));

  function titleBlock(title: string): string {
    if (!title.trim()) return '';
    return `<text x="${WIDTH / 2}" y="30" text-anchor="middle" font-size="20" font-weight="700" fill="#0f172a">${escapeXml(title.trim())}</text>`;
  }

  function cartesian(points: Point[], colors: string[]): string {
    const margin = { top: 52, right: 28, bottom: 76, left: 68 };
    const plotWidth = WIDTH - margin.left - margin.right;
    const plotHeight = HEIGHT - margin.top - margin.bottom;
    const isBar = typeSelect.value === 'bar';

    const values = points.map((p) => p.value);
    const maxValue = Math.max(0, ...values);
    const minValue = Math.min(0, ...values);

    let step = niceStep((maxValue - minValue || 1) / 4);
    let top = Math.ceil(maxValue / step) * step;
    let bottom = Math.floor(minValue / step) * step;
    if (top === bottom) top = bottom + step;
    // Guard against an absurd number of grid lines from tiny ranges.
    while ((top - bottom) / step > 8) step *= 2;
    top = Math.ceil(maxValue / step) * step || step;
    bottom = Math.floor(minValue / step) * step;

    const scaleY = (value: number) => margin.top + plotHeight - ((value - bottom) / (top - bottom)) * plotHeight;
    const zeroY = scaleY(0);

    const parts: string[] = [];
    parts.push(titleBlock(titleInput.value));

    for (let tick = bottom; tick <= top + step / 2; tick += step) {
      const y = scaleY(tick);
      parts.push(
        `<line x1="${margin.left}" y1="${y.toFixed(1)}" x2="${margin.left + plotWidth}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-width="1"/>`,
        `<text x="${margin.left - 12}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="12" fill="#64748b">${escapeXml(fmt(tick))}</text>`,
      );
    }

    parts.push(
      `<line x1="${margin.left}" y1="${zeroY.toFixed(1)}" x2="${margin.left + plotWidth}" y2="${zeroY.toFixed(1)}" stroke="#94a3b8" stroke-width="1.5"/>`,
    );

    const slot = plotWidth / points.length;
    const centerX = (index: number) =>
      isBar ? margin.left + slot * index + slot / 2 : margin.left + (plotWidth / (points.length - 1 || 1)) * index;

    points.forEach((point, index) => {
      const x = centerX(index);
      const labelY = HEIGHT - margin.bottom + 24;
      const rotate = points.length > 8 || point.label.length > 8;
      parts.push(
        `<text x="${x.toFixed(1)}" y="${labelY}" text-anchor="${rotate ? 'end' : 'middle'}" font-size="12" fill="#475569"${
          rotate ? ` transform="rotate(-32 ${x.toFixed(1)} ${labelY})"` : ''
        }>${escapeXml(trim(point.label, 16))}</text>`,
      );
    });

    if (isBar) {
      const barWidth = Math.max(6, Math.min(64, slot * 0.62));
      points.forEach((point, index) => {
        const x = centerX(index) - barWidth / 2;
        const y = Math.min(scaleY(point.value), zeroY);
        const height = Math.max(1, Math.abs(scaleY(point.value) - zeroY));
        parts.push(
          `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${height.toFixed(1)}" rx="4" fill="${colors[index % colors.length]}"/>`,
        );
        if (valueToggle.checked) {
          parts.push(
            `<text x="${(x + barWidth / 2).toFixed(1)}" y="${(y - 8).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="600" fill="#0f172a">${escapeXml(fmt(point.value))}</text>`,
          );
        }
      });
    } else {
      const coords = points.map((point, index) => `${centerX(index).toFixed(1)},${scaleY(point.value).toFixed(1)}`);
      if (typeSelect.value === 'area') {
        parts.push(
          `<path d="M ${centerX(0).toFixed(1)},${zeroY.toFixed(1)} L ${coords.join(' L ')} L ${centerX(points.length - 1).toFixed(1)},${zeroY.toFixed(1)} Z" fill="${colors[0]}" opacity="0.18"/>`,
        );
      }
      parts.push(
        `<polyline points="${coords.join(' ')}" fill="none" stroke="${colors[0]}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`,
      );
      points.forEach((point, index) => {
        const cy = scaleY(point.value);
        parts.push(
          `<circle cx="${centerX(index).toFixed(1)}" cy="${cy.toFixed(1)}" r="4.5" fill="#ffffff" stroke="${colors[0]}" stroke-width="3"/>`,
          valueToggle.checked
            ? `<text x="${centerX(index).toFixed(1)}" y="${(cy - 12).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="600" fill="#0f172a">${escapeXml(fmt(point.value))}</text>`
            : '',
        );
      });
    }

    return parts.join('');
  }

  function pie(points: Point[], colors: string[]): string {
    const positive = points.filter((p) => p.value > 0);
    const total = positive.reduce((sum, p) => sum + p.value, 0);
    if (!total) return '';

    const cx = 300;
    const cy = 250;
    const radius = 150;
    const parts: string[] = [titleBlock(titleInput.value)];
    let angle = -Math.PI / 2;

    positive.forEach((point, index) => {
      const slice = (point.value / total) * Math.PI * 2;
      const end = angle + slice;
      const largeArc = slice > Math.PI ? 1 : 0;
      const x1 = cx + radius * Math.cos(angle);
      const y1 = cy + radius * Math.sin(angle);
      const x2 = cx + radius * Math.cos(end);
      const y2 = cy + radius * Math.sin(end);
      const color = colors[index % colors.length];

      parts.push(
        positive.length === 1
          ? `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${color}"/>`
          : `<path d="M ${cx},${cy} L ${x1.toFixed(1)},${y1.toFixed(1)} A ${radius},${radius} 0 ${largeArc} 1 ${x2.toFixed(1)},${y2.toFixed(1)} Z" fill="${color}" stroke="#ffffff" stroke-width="2"/>`,
      );

      const percent = (point.value / total) * 100;
      if (percent >= 6) {
        const mid = angle + slice / 2;
        parts.push(
          `<text x="${(cx + radius * 0.62 * Math.cos(mid)).toFixed(1)}" y="${(cy + radius * 0.62 * Math.sin(mid) + 4).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="700" fill="#ffffff">${percent.toFixed(percent < 10 ? 1 : 0)}%</text>`,
        );
      }
      angle = end;
    });

    const legendX = 520;
    const rowHeight = Math.min(28, 380 / positive.length);
    let legendY = cy - (positive.length * rowHeight) / 2 + rowHeight / 2;
    positive.forEach((point, index) => {
      const percent = ((point.value / total) * 100).toFixed(1);
      parts.push(
        `<rect x="${legendX}" y="${(legendY - 9).toFixed(1)}" width="14" height="14" rx="3" fill="${colors[index % colors.length]}"/>`,
        `<text x="${legendX + 22}" y="${(legendY + 2).toFixed(1)}" font-size="13" fill="#334155">${escapeXml(trim(point.label, 18))} — ${escapeXml(fmt(point.value))} (${percent}%)</text>`,
      );
      legendY += rowHeight;
    });

    return parts.join('');
  }

  function render(): void {
    hideError(errorBox);
    const points = parseData(dataInput.value);
    countLabel.textContent = points.length
      ? `${points.length} data point${points.length === 1 ? '' : 's'}`
      : 'No valid rows yet';

    if (!points.length) {
      svgMarkup = '';
      preview.innerHTML = '';
      emptyState.classList.remove('hidden');
      pngButton.disabled = true;
      svgButton.disabled = true;
      return;
    }

    if (points.length > MAX_POINTS) {
      showError(errorBox, `That is ${points.length} rows — please use up to ${MAX_POINTS} for a readable chart.`);
      return;
    }

    const colors = PALETTES[colorSelect.value] ?? PALETTES.indigo;
    const type = typeSelect.value as ChartType;
    const body = type === 'pie' ? pie(points, colors) : cartesian(points, colors);

    if (!body) {
      svgMarkup = '';
      preview.innerHTML = '';
      emptyState.classList.remove('hidden');
      pngButton.disabled = true;
      svgButton.disabled = true;
      showError(errorBox, 'Pie charts need at least one value above zero.');
      return;
    }

    svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" font-family="system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"><rect width="${WIDTH}" height="${HEIGHT}" fill="#ffffff"/>${body}</svg>`;
    preview.innerHTML = svgMarkup;
    emptyState.classList.add('hidden');
    pngButton.disabled = false;
    svgButton.disabled = false;
  }

  function fileBaseName(): string {
    const slug = (titleInput.value.trim() || 'toolnest-chart')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return slug || 'toolnest-chart';
  }

  svgButton.addEventListener('click', () => {
    if (!svgMarkup) return;
    downloadBlob(new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' }), `${fileBaseName()}.svg`);
  });

  pngButton.addEventListener('click', () => {
    if (!svgMarkup) return;
    const svgUrl = URL.createObjectURL(new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' }));
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = WIDTH * 2;
      canvas.height = HEIGHT * 2;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          if (blob) downloadBlob(blob, `${fileBaseName()}.png`);
        }, 'image/png');
      }
      URL.revokeObjectURL(svgUrl);
    };
    image.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      showError(errorBox, 'Could not build the PNG. Try the SVG download instead.');
    };
    image.src = svgUrl;
  });

  let timer: number | undefined;
  const scheduleRender = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(render, 200);
  };

  [dataInput, titleInput].forEach((input) => input.addEventListener('input', scheduleRender));
  [typeSelect, colorSelect].forEach((select) => select.addEventListener('change', render));
  valueToggle.addEventListener('change', render);

  el<HTMLButtonElement>('#gg-reset', root).addEventListener('click', () => {
    dataInput.value = SAMPLE;
    titleInput.value = '';
    typeSelect.value = 'bar';
    colorSelect.value = 'indigo';
    valueToggle.checked = true;
    render();
  });

  if (!dataInput.value.trim()) dataInput.value = SAMPLE;
  render();
}
