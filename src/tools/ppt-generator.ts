import { el, hideError, showError } from './dom';
import { pptThemes } from '../data/ppt-themes';

const root = document.querySelector<HTMLElement>('[data-tool="ppt-generator"]');

if (root) {
  interface Slide {
    title: string;
    bullets: string[];
  }

  const MAX_SLIDES = 40;
  const SAMPLE = `Why we are here
- Onboarding drop-off costs us 18% of new users
- Support tickets are up 30% this quarter
- We have two weeks to ship a fix
---
What the data says
- Most drop-off happens on step 3
- Users cannot tell what "workspace" means
- Mobile users abandon twice as often
---
The plan
- Rename and merge steps 3 and 4
- Add a progress indicator
- Ship to 10% of users first
---
What we need
- Engineering: 5 days
- Design: 2 days
- Decision by Friday`;

  const titleInput = el<HTMLInputElement>('#pp-title', root);
  const subtitleInput = el<HTMLInputElement>('#pp-subtitle', root);
  const themeSelect = el<HTMLSelectElement>('#pp-theme', root);
  const slidesInput = el<HTMLTextAreaElement>('#pp-slides', root);
  const preview = el<HTMLElement>('#pp-preview', root);
  const emptyState = el<HTMLElement>('#pp-empty', root);
  const errorBox = el<HTMLElement>('#pp-error', root);
  const countLabel = el<HTMLElement>('#pp-count', root);
  const downloadButton = el<HTMLButtonElement>('#pp-download', root);

  const currentTheme = () => pptThemes.find((theme) => theme.id === themeSelect.value) ?? pptThemes[0];

  function parseSlides(raw: string): Slide[] {
    return raw
      .split(/^\s*---\s*$/m)
      .map((block) => {
        const lines = block
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean);
        if (!lines.length) return null;
        const [title, ...rest] = lines;
        return {
          title: title.replace(/^#+\s*/, ''),
          bullets: rest.map((line) => line.replace(/^[-*•]\s*/, '')),
        };
      })
      .filter((slide): slide is Slide => Boolean(slide));
  }

  function renderPreview(): void {
    hideError(errorBox);
    const theme = currentTheme();
    const slides = parseSlides(slidesInput.value);
    countLabel.textContent = slides.length
      ? `${slides.length + 1} slides including the title slide`
      : 'No slides yet';

    if (!slides.length) {
      preview.innerHTML = '';
      emptyState.classList.remove('hidden');
      downloadButton.disabled = true;
      return;
    }
    if (slides.length > MAX_SLIDES) {
      showError(errorBox, `That is ${slides.length} slides — keep the deck under ${MAX_SLIDES} for a clean file.`);
    }

    // Type sizes scale with the card (cqw) so the preview stays readable on phones
    // and matches the real slide proportions at any width. A card shows up to 8
    // bullets; fitPreviewCards() shrinks the type when a slide still needs more room.
    const MAX_PREVIEW_BULLETS = 8;
    const card = (heading: string, bullets: string[], isTitle = false) => {
      const shownBullets = bullets.slice(0, MAX_PREVIEW_BULLETS);
      const extra = bullets.length - shownBullets.length;
      const bulletItems =
        shownBullets.map((line) => `<li>${escapeHtml(line)}</li>`).join('') +
        (extra > 0
          ? `<li class="pp-more">+ ${extra} more bullet${extra === 1 ? '' : 's'}</li>`
          : '');
      return `<div class="pp-card overflow-hidden rounded-lg ring-1 ring-black/10" style="background:#${theme.bg};color:#${theme.text}">
        <div class="pp-card-inner">
          ${
            isTitle
              ? `<p class="pp-kicker" style="color:#${theme.accent}">Presentation</p>`
              : ''
          }
          <p class="pp-card-title" style="color:#${theme.title}">${escapeHtml(heading)}</p>
          ${bullets.length ? `<ul class="pp-card-bullets">${bulletItems}</ul>` : ''}
        </div>
      </div>`;
    };

    const titleSlide = card(
      titleInput.value.trim() || 'Untitled presentation',
      subtitleInput.value.trim() ? [subtitleInput.value.trim()] : [],
      true,
    );
    const shown = slides.slice(0, 11);
    preview.innerHTML =
      titleSlide +
      shown.map((slide) => card(slide.title, slide.bullets)).join('') +
      (slides.length > shown.length
        ? `<p class="col-span-full text-xs text-slate-500 dark:text-slate-400">+ ${slides.length - shown.length} more slides in the download</p>`
        : '');

    fitPreviewCards();
    emptyState.classList.add('hidden');
    downloadButton.disabled = false;
  }

  // Reduce the preview type step by step until each slide's content fits its 16:9 box.
  function fitPreviewCards(): void {
    const steps = [1, 0.92, 0.85, 0.78, 0.72, 0.66, 0.6, 0.55];
    preview.querySelectorAll<HTMLElement>('.pp-card').forEach((cardEl) => {
      const inner = cardEl.querySelector<HTMLElement>('.pp-card-inner');
      if (!inner) return;
      for (const k of steps) {
        cardEl.style.setProperty('--pp-k', String(k));
        const cardRect = cardEl.getBoundingClientRect();
        let fits = true;
        for (const child of Array.from(inner.children)) {
          const r = (child as HTMLElement).getBoundingClientRect();
          if (r.top < cardRect.top + 2 || r.bottom > cardRect.bottom - 2) {
            fits = false;
            break;
          }
        }
        if (fits) break;
      }
    });
  }

  function escapeHtml(value: string): string {
    return value.replace(/[<>&"]/g, (char) => {
      const map: Record<string, string> = { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' };
      return map[char];
    });
  }

  function fileName(): string {
    const base = (titleInput.value.trim() || 'toolnest-presentation')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return `${base || 'toolnest-presentation'}.pptx`;
  }

  async function download(): Promise<void> {
    const slides = parseSlides(slidesInput.value);
    if (!slides.length) return;
    hideError(errorBox);
    const theme = currentTheme();
    const original = downloadButton.textContent;
    downloadButton.disabled = true;
    downloadButton.textContent = 'Building deck…';

    try {
      const PptxGenJS = (await import('pptxgenjs')).default;
      const pptx = new PptxGenJS();
      pptx.layout = 'LAYOUT_16x9';
      pptx.author = 'ToolNest';
      pptx.title = titleInput.value.trim() || 'Presentation';

      pptx.defineSlideMaster({
        title: 'TOOLNEST',
        background: { color: theme.bg },
        objects: [{ rect: { x: 0, y: 0, w: 0.12, h: 5.63, fill: { color: theme.accent } } }],
      });

      const titleSlide = pptx.addSlide({ masterName: 'TOOLNEST' });
      titleSlide.addText(titleInput.value.trim() || 'Untitled presentation', {
        x: 0.8,
        y: 2,
        w: 8.4,
        h: 1.2,
        fontSize: 40,
        bold: true,
        color: theme.title,
        fontFace: theme.font,
      });
      if (subtitleInput.value.trim()) {
        titleSlide.addText(subtitleInput.value.trim(), {
          x: 0.8,
          y: 3.1,
          w: 8.4,
          h: 0.7,
          fontSize: 18,
          color: theme.text,
          fontFace: theme.font,
        });
      }

      slides.forEach((slide) => {
        const page = pptx.addSlide({ masterName: 'TOOLNEST' });
        page.addText(slide.title, {
          x: 0.8,
          y: 0.55,
          w: 8.4,
          h: 0.9,
          fontSize: 30,
          bold: true,
          color: theme.title,
          fontFace: theme.font,
          valign: 'top',
        });
        if (slide.bullets.length) {
          page.addText(
            slide.bullets.map((line) => ({ text: line, options: { bullet: true } })),
            {
              x: 0.9,
              y: 1.6,
              w: 8.2,
              h: 3.5,
              fontSize: 18,
              color: theme.text,
              fontFace: theme.font,
              valign: 'top',
              lineSpacingMultiple: 1.25,
            },
          );
        }
      });

      await pptx.writeFile({ fileName: fileName() });
    } catch {
      showError(errorBox, 'Could not build the slides. Try removing very long bullet points and download again.');
    } finally {
      downloadButton.textContent = original;
      downloadButton.disabled = false;
    }
  }

  [titleInput, subtitleInput].forEach((input) => input.addEventListener('input', renderPreview));
  slidesInput.addEventListener('input', renderPreview);
  themeSelect.addEventListener('change', renderPreview);
  downloadButton.addEventListener('click', download);

  el<HTMLButtonElement>('#pp-reset', root).addEventListener('click', () => {
    titleInput.value = 'Q4 Growth Review';
    subtitleInput.value = 'Prepared for the leadership team';
    themeSelect.value = 'indigo';
    slidesInput.value = SAMPLE;
    renderPreview();
  });

  if (!slidesInput.value.trim()) {
    titleInput.value = 'Q4 Growth Review';
    subtitleInput.value = 'Prepared for the leadership team';
    slidesInput.value = SAMPLE;
  }
  renderPreview();
}
