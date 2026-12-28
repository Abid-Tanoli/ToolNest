import { el } from './dom';
import {
  cvCategoryLabels,
  cvPalettes,
  cvTemplates,
  type CvCategory,
  type CvTemplate,
} from '../data/cv-templates';
import { extractTextFromFile, parseCvText, type ParsedCv } from './cv-import';

const root = document.querySelector<HTMLElement>('[data-tool="cv-builder"]');

if (root) {
  interface Experience {
    role: string;
    company: string;
    period: string;
    bullets: string;
  }

  interface Education {
    degree: string;
    school: string;
    period: string;
  }

  interface CvData {
    name: string;
    headline: string;
    email: string;
    phone: string;
    location: string;
    website: string;
    summary: string;
    skills: string;
    experience: Experience[];
    education: Education[];
  }

  const STORAGE_KEY = 'tn_cv_draft';
  const TEMPLATE_KEY = 'tn_cv_template';
  const ACCENT_KEY = 'tn_cv_accent';
  const PHOTO_KEY = 'tn_cv_photo';

  const SAMPLE: CvData = {
    name: 'Ayesha Khan',
    headline: 'Product Designer',
    email: 'ayesha.khan@example.com',
    phone: '+92 300 1234567',
    location: 'Karachi, Pakistan',
    website: 'ayeshakhan.design',
    summary:
      'Product designer with four years of experience shipping mobile and web products for fintech and education teams. I run research, turn findings into flows, and work closely with engineers until the details are right.',
    skills: 'Product design, User research, Figma, Design systems, Prototyping, HTML/CSS, Accessibility',
    experience: [
      {
        role: 'Product Designer',
        company: 'Northstar Labs',
        period: '2022 — Present',
        bullets:
          'Redesigned onboarding for a savings app, lifting activation by 23%.\nBuilt and maintained a 60-component design system used by three squads.\nRan monthly usability sessions and turned findings into a prioritised backlog.',
      },
      {
        role: 'Junior Designer',
        company: 'Trellis Studio',
        period: '2020 — 2022',
        bullets:
          'Delivered 18 client websites from wireframe to hand-off.\nIntroduced a shared component library that cut build time by a third.',
      },
    ],
    education: [
      { degree: 'BSc Computer Science', school: 'University of Karachi', period: '2016 — 2020' },
    ],
  };

  const form = el<HTMLFormElement>('#cv-form', root);
  const sheet = el<HTMLElement>('#cv-sheet', root);
  const scaleWrap = el<HTMLElement>('#cv-scale-wrap', root);
  const templateList = el<HTMLElement>('#cv-templates', root);
  const templateCount = el<HTMLElement>('#cv-template-count', root);
  const templateEmpty = el<HTMLElement>('#cv-template-empty', root);
  const categorySelect = el<HTMLSelectElement>('#cv-category', root);
  const searchInput = el<HTMLInputElement>('#cv-template-search', root);
  const accentSwatches = el<HTMLElement>('#cv-accent-swatches', root);
  const accentInput = el<HTMLInputElement>('#cv-accent', root);
  const accentReset = el<HTMLButtonElement>('#cv-accent-reset', root);
  const photoInput = el<HTMLInputElement>('#cv-photo-input', root);
  const photoRemove = el<HTMLButtonElement>('#cv-photo-remove', root);
  const photoHint = el<HTMLElement>('#cv-photo-hint', root);
  const uploadInput = el<HTMLInputElement>('#cv-upload', root);
  const uploadStatus = el<HTMLElement>('#cv-upload-status', root);
  const pasteToggle = el<HTMLButtonElement>('#cv-paste-toggle', root);
  const pastePanel = el<HTMLElement>('#cv-paste-panel', root);
  const pasteText = el<HTMLTextAreaElement>('#cv-paste-text', root);
  const pasteApply = el<HTMLButtonElement>('#cv-paste-apply', root);
  const pasteClear = el<HTMLButtonElement>('#cv-paste-clear', root);
  const experienceList = el<HTMLElement>('#cv-experience-list', root);
  const educationList = el<HTMLElement>('#cv-education-list', root);
  const savedNote = el<HTMLElement>('#cv-saved', root);
  const fitNote = el<HTMLElement>('#cv-fit', root);
  const fitText = fitNote.querySelector<HTMLElement>('[data-fit-text]');
  const fitDot = fitNote.querySelector<HTMLElement>('[data-fit-dot]');

  let template: CvTemplate = cvTemplates[0];
  let experience: Experience[] = [];
  let education: Education[] = [];
  let customAccent = '';
  let photoUrl = '';
  let photoFilter: 'all' | 'photo' | 'plain' = 'all';
  let categoryFilter: 'all' | CvCategory = 'all';
  let searchQuery = '';
  // 0 = normal size, 1-5 = "Fit to one page" steps (CSS .cv-tight-N).
  let fitMode = 0;
  let fitLocked = false;
  const FIT_MAX = 5;

  const field = (name: keyof CvData) =>
    form.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`);

  function escapeHtml(value: string): string {
    return value.replace(/[<>&"]/g, (char) => {
      const map: Record<string, string> = { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' };
      return map[char];
    });
  }

  function data(): CvData {
    return {
      name: field('name')?.value.trim() ?? '',
      headline: field('headline')?.value.trim() ?? '',
      email: field('email')?.value.trim() ?? '',
      phone: field('phone')?.value.trim() ?? '',
      location: field('location')?.value.trim() ?? '',
      website: field('website')?.value.trim() ?? '',
      summary: field('summary')?.value.trim() ?? '',
      skills: field('skills')?.value.trim() ?? '',
      experience,
      education,
    };
  }

  function activeAccent(): string {
    return customAccent || template.accent;
  }

  function contactLine(cv: CvData): string {
    return [cv.email, cv.phone, cv.location, cv.website]
      .filter(Boolean)
      .map((item) => `<span>${escapeHtml(item)}</span>`)
      .join('<i aria-hidden="true">•</i>');
  }

  function sectionTitle(tpl: CvTemplate, label: string): string {
    return `<h2 class="cv-h cv-h-${tpl.heading}">${escapeHtml(label)}</h2>`;
  }

  function paragraph(text: string): string {
    return text ? `<p class="cv-p">${escapeHtml(text).replace(/\n/g, '<br>')}</p>` : '';
  }

  function experienceBlock(tpl: CvTemplate): string {
    const rows = experience
      .filter((item) => item.role || item.company)
      .map((item) => {
        const bullets = item.bullets
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => `<li>${escapeHtml(line)}</li>`)
          .join('');
        return `<div class="cv-item">
          <div class="cv-item-head">
            <div>
              <h3>${escapeHtml(item.role || 'Role')}</h3>
              ${item.company ? `<p class="cv-sub">${escapeHtml(item.company)}</p>` : ''}
            </div>
            ${item.period ? `<p class="cv-period">${escapeHtml(item.period)}</p>` : ''}
          </div>
          ${bullets ? `<ul class="cv-ul">${bullets}</ul>` : ''}
        </div>`;
      })
      .join('');
    return rows ? `${sectionTitle(tpl, 'Experience')}${rows}` : '';
  }

  function educationBlock(tpl: CvTemplate): string {
    const rows = education
      .filter((item) => item.degree || item.school)
      .map(
        (item) => `<div class="cv-item">
          <div class="cv-item-head">
            <div>
              <h3>${escapeHtml(item.degree || 'Qualification')}</h3>
              ${item.school ? `<p class="cv-sub">${escapeHtml(item.school)}</p>` : ''}
            </div>
            ${item.period ? `<p class="cv-period">${escapeHtml(item.period)}</p>` : ''}
          </div>
        </div>`,
      )
      .join('');
    return rows ? `${sectionTitle(tpl, 'Education')}${rows}` : '';
  }

  function skillsBlock(cv: CvData, tpl: CvTemplate): string {
    const skills = cv.skills
      .split(',')
      .map((skill) => skill.trim())
      .filter(Boolean);
    if (!skills.length) return '';
    const chips = skills.map((skill) => `<li>${escapeHtml(skill)}</li>`).join('');
    return `${sectionTitle(tpl, 'Skills')}<ul class="cv-skills">${chips}</ul>`;
  }

  function contactBlock(cv: CvData, tpl: CvTemplate): string {
    const rows = [cv.email, cv.phone, cv.location, cv.website].filter(Boolean);
    if (!rows.length) return '';
    return `<div class="cv-contact-block">${sectionTitle(tpl, 'Contact')}<ul class="cv-contact">${rows
      .map((row) => `<li>${escapeHtml(row)}</li>`)
      .join('')}</ul></div>`;
  }

  function renderHeader(cv: CvData, tpl: CvTemplate, photoHtml: string, withContact: boolean): string {
    const contact =
      withContact && (cv.email || cv.phone || cv.location || cv.website)
        ? `<p class="cv-contact-inline">${contactLine(cv)}</p>`
        : '';
    const title = `<h1>${escapeHtml(cv.name || 'Your Name')}</h1>${
      cv.headline ? `<p class="cv-headline">${escapeHtml(cv.headline)}</p>` : ''
    }`;
    if (tpl.layout === 'band') {
      return `<header class="cv-header cv-band"><div class="cv-band-row"><div>${title}${contact}</div>${photoHtml}</div></header>`;
    }
    if (tpl.layout === 'centered') {
      return `<header class="cv-header cv-center">${photoHtml}${title}${contact}</header>`;
    }
    if (photoHtml) {
      return `<header class="cv-header cv-header-photo"><div>${title}${contact}</div>${photoHtml}</header>`;
    }
    return `<header class="cv-header">${title}${contact}</header>`;
  }

  // Build the CV markup for any template, so the live sheet and the template
  // previews use exactly the same renderer.
  function buildSheet(
    cv: CvData,
    tpl: CvTemplate,
    photoSrc: string,
    fitLevel = 0,
  ): { html: string; className: string } {
    const photoHtml = tpl.photo && photoSrc ? `<img class="cv-photo" src="${photoSrc}" alt="">` : '';
    const summary = cv.summary ? `${sectionTitle(tpl, 'Profile')}${paragraph(cv.summary)}` : '';
    const main = summary + experienceBlock(tpl) + educationBlock(tpl);
    const skills = skillsBlock(cv, tpl);

    let body: string;
    if (tpl.layout === 'sidebar') {
      const header = renderHeader(cv, tpl, '', false);
      const aside = `<aside class="cv-aside">${photoHtml}${contactBlock(cv, tpl)}${skills}</aside>`;
      body = `<div class="cv-columns cv-sidebar-cols">${aside}<div class="cv-main">${header}${main}</div></div>`;
    } else if (tpl.layout === 'side-left' || tpl.layout === 'side-right') {
      const header = renderHeader(cv, tpl, '', true);
      const aside = `<aside class="cv-aside">${photoHtml}${contactBlock(cv, tpl)}${skills}</aside>`;
      body = `${header}<div class="cv-columns">${aside}<div class="cv-main">${main}</div></div>`;
    } else {
      const header = renderHeader(cv, tpl, photoHtml, true);
      body = `${header}<div class="cv-main">${main}${skills}</div>`;
    }
    return {
      html: body,
      className: `cv-sheet cv-layout-${tpl.layout} cv-font-${tpl.font}${fitLevel ? ` cv-tight-${fitLevel}` : ''}`,
    };
  }

  function render(): void {
    const accent = activeAccent();
    document.documentElement.style.setProperty('--cv-accent', accent);
    sheet.style.setProperty('--cv-accent', accent);
    const built = buildSheet(data(), template, photoUrl, fitMode);
    sheet.className = built.className;
    sheet.innerHTML = built.html;
    fitPreview();
    scheduleFitCheck();
    refreshPreviews();
  }

  function sheetClass(): string {
    return `cv-sheet cv-layout-${template.layout} cv-font-${template.font}${
      fitMode ? ` cv-tight-${fitMode}` : ''
    }`;
  }

  function setFitLevel(level: number): void {
    fitMode = level;
    sheet.className = sheetClass();
  }

  function fitPreview(): void {
    // Small screens render the sheet fluidly at readable text size (see the
    // screen media query in CvBuilder.astro), so no scaling is needed there.
    if (window.matchMedia('(max-width: 767px)').matches) {
      sheet.style.transform = 'none';
      scaleWrap.style.height = 'auto';
      return;
    }
    const styles = window.getComputedStyle(scaleWrap);
    const available =
      scaleWrap.clientWidth -
      (parseFloat(styles.paddingLeft) || 0) -
      (parseFloat(styles.paddingRight) || 0);
    const width = sheet.offsetWidth || 794;
    const scale = Math.min(1, available / width);
    sheet.style.transform = `scale(${scale})`;
    scaleWrap.style.height = `${sheet.offsetHeight * scale}px`;
  }

  // The on-screen sheet is fluid on phones, so an A4 fit check has to measure
  // the print layout: a hidden 794px-wide iframe renders the sheet with the A4
  // rules (the mobile media query does not match there).
  const A4_HEIGHT = 1123; // 297mm at 96dpi, rounded to whole pixels as Chrome does
  const FIT_OK = ['bg-emerald-50', 'text-emerald-700', 'ring-emerald-200', 'dark:bg-emerald-900/30', 'dark:text-emerald-200', 'dark:ring-emerald-800'];
  const FIT_OVER = ['bg-amber-50', 'text-amber-700', 'ring-amber-200', 'dark:bg-amber-900/30', 'dark:text-amber-200', 'dark:ring-amber-800'];
  let measureDoc: Document | null = null;
  let measureFailed = false;

  function measureDocument(): Document | null {
    if (measureDoc) return measureDoc;
    if (measureFailed) return null;
    try {
      const frame = document.createElement('iframe');
      frame.setAttribute('aria-hidden', 'true');
      frame.tabIndex = -1;
      frame.style.cssText = 'position:fixed;top:0;left:-10000px;width:794px;border:0;visibility:hidden;';
      document.body.appendChild(frame);
      const doc = frame.contentDocument;
      if (!doc?.head || !doc.body) throw new Error('No iframe document');
      // Copy the page's CSS so the clone lays out exactly like the print sheet.
      const css = Array.from(document.styleSheets)
        .flatMap((styleSheet) => {
          try {
            return Array.from(styleSheet.cssRules, (rule) => rule.cssText);
          } catch {
            return [];
          }
        })
        .join('\n');
      const style = doc.createElement('style');
      style.textContent = css;
      doc.head.appendChild(style);
      measureDoc = doc;
      return doc;
    } catch {
      measureFailed = true;
      return null;
    }
  }

  function a4PageCount(): number | null {
    const doc = measureDocument();
    if (!doc?.body) return null;
    doc.body.replaceChildren();
    const clone = sheet.cloneNode(true) as HTMLElement;
    clone.style.transform = 'none';
    doc.body.appendChild(clone);
    return Math.max(1, Math.ceil(clone.scrollHeight / A4_HEIGHT));
  }

  // Keep the gentlest shrink step that still prints on one A4 page, and return
  // its page count. Steps only get shorter, so the first fit is the gentlest.
  function fittedPages(): number | null {
    let pages: number | null = null;
    for (let level = 0; level <= FIT_MAX; level += 1) {
      setFitLevel(level);
      pages = a4PageCount();
      if (pages === null || pages === 1) break;
    }
    return pages;
  }

  function updateFitCheck(): void {
    // After the user asks for a one-page CV, keep it fitted while they edit:
    // relax the steps again when the content gets shorter.
    const pages = fitLocked ? fittedPages() : a4PageCount();
    if (fitLocked) fitPreview();
    if (pages === null || !fitText || !fitDot) {
      fitNote.hidden = true;
      return;
    }
    const fits = pages === 1;
    fitNote.classList.remove(...(fits ? FIT_OVER : FIT_OK));
    fitNote.classList.add(...(fits ? FIT_OK : FIT_OVER));
    fitDot.className = `size-1.5 rounded-full ${fits ? 'bg-emerald-500' : 'bg-amber-500'}`;
    fitText.textContent = fits ? 'Fits one A4 page' : `Runs onto page ${pages}`;
    fitNote.title = fits
      ? 'This CV prints on a single A4 page.'
      : 'This CV needs more than one A4 page. Shorten a section or reduce bullets to fit one page.';
    stripFit.textContent = fitText.textContent;
  }

  let fitTimer: number | undefined;
  function scheduleFitCheck(): void {
    window.clearTimeout(fitTimer);
    fitTimer = window.setTimeout(updateFitCheck, 150);
  }

  function saveDraft(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data()));
      localStorage.setItem(TEMPLATE_KEY, template.id);
      if (customAccent) localStorage.setItem(ACCENT_KEY, customAccent);
      else localStorage.removeItem(ACCENT_KEY);
      if (photoUrl) {
        try {
          localStorage.setItem(PHOTO_KEY, photoUrl);
        } catch {
          /* photo too large for storage; the rest of the draft is still saved */
        }
      } else {
        localStorage.removeItem(PHOTO_KEY);
      }
      savedNote.textContent = 'Saved in this browser';
    } catch {
      savedNote.textContent = 'Could not save — browser storage is full or blocked';
    }
  }

  function experienceEditor(row: Experience, index: number): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 dark:bg-slate-800/60 dark:ring-slate-700';

    const heading = document.createElement('div');
    heading.className = 'mb-2 flex items-center justify-between';
    const label = document.createElement('p');
    label.className = 'text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400';
    label.textContent = `Role ${index + 1}`;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-300';
    remove.textContent = 'Remove';
    remove.addEventListener('click', () => {
      experience.splice(index, 1);
      renderEditors();
      render();
      queueSave();
    });
    heading.append(label, remove);
    wrapper.appendChild(heading);

    const make = (key: keyof Experience, placeholder: string, isArea = false) => {
      const input = document.createElement(isArea ? 'textarea' : 'input') as HTMLInputElement;
      input.className = 'input mt-2 text-sm';
      input.placeholder = placeholder;
      if (isArea) {
        (input as unknown as HTMLTextAreaElement).rows = 3;
        input.className += ' resize-y';
      }
      input.value = row[key];
      input.addEventListener('input', () => {
        row[key] = input.value;
        render();
        queueSave();
      });
      return input;
    };

    wrapper.append(
      make('role', 'Job title'),
      make('company', 'Company'),
      make('period', '2022 — Present'),
      make('bullets', 'One achievement per line', true),
    );
    return wrapper;
  }

  function educationEditor(row: Education, index: number): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 dark:bg-slate-800/60 dark:ring-slate-700';

    const heading = document.createElement('div');
    heading.className = 'mb-2 flex items-center justify-between';
    const label = document.createElement('p');
    label.className = 'text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400';
    label.textContent = `Education ${index + 1}`;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-300';
    remove.textContent = 'Remove';
    remove.addEventListener('click', () => {
      education.splice(index, 1);
      renderEditors();
      render();
      queueSave();
    });
    heading.append(label, remove);
    wrapper.appendChild(heading);

    const make = (key: keyof Education, placeholder: string) => {
      const input = document.createElement('input');
      input.className = 'input mt-2 text-sm';
      input.placeholder = placeholder;
      input.value = row[key];
      input.addEventListener('input', () => {
        row[key] = input.value;
        render();
        queueSave();
      });
      return input;
    };

    wrapper.append(make('degree', 'Degree'), make('school', 'Institution'), make('period', '2016 — 2020'));
    return wrapper;
  }

  function renderEditors(): void {
    experienceList.innerHTML = '';
    experience.forEach((row, index) => experienceList.appendChild(experienceEditor(row, index)));
    educationList.innerHTML = '';
    education.forEach((row, index) => educationList.appendChild(educationEditor(row, index)));
  }

  // ---- Templates, colour theme and photo -----------------------------------

  // Sample content for the template thumbnails, so each preview looks like a
  // real CV page instead of grey placeholder bars.
  const MINI_CV = {
    name: 'Ayesha Khan',
    role: 'Product Designer',
    contact: 'ayesha@mail.com · +92 300 1234567 · Karachi',
    contacts: ['ayesha@mail.com', '+92 300 1234567', 'Karachi, PK', 'ayeshakhan.design'],
    summary:
      'Product designer with four years of experience building mobile and web apps for fintech and education teams.',
    skills: ['Figma', 'Research', 'UI Design', 'HTML/CSS'],
    jobs: [
      {
        role: 'Product Designer',
        company: 'Northstar Labs',
        period: '2022 — Now',
        bullets: ['Redesigned onboarding and lifted activation by 23%.', 'Built a 60-component design system.'],
      },
      {
        role: 'Junior Designer',
        company: 'Trellis Studio',
        period: '2020 — 2022',
        bullets: ['Delivered 18 client websites end to end.'],
      },
    ],
    education: { degree: 'BSc Computer Science', school: 'University of Karachi', period: '2016 — 2020' },
  };

  function templateThumbHtml(item: CvTemplate): string {
    const photo = item.photo ? '<span class="cm-photo"></span>' : '';
    const section = (title: string, inner: string) =>
      `<span class="cm-sec"><span class="cm-h">${title}</span>${inner}</span>`;
    const summary = section('Profile', `<span class="cm-p">${MINI_CV.summary}</span>`);
    const jobs = section(
      'Experience',
      MINI_CV.jobs
        .map(
          (job) => `<span class="cm-item">
            <span class="cm-row"><span><span class="cm-strong">${job.role}</span><span class="cm-muted">${job.company}</span></span><span class="cm-period">${job.period}</span></span>
            <span class="cm-ul">${job.bullets.map((line) => `<span class="cm-li">${line}</span>`).join('')}</span>
          </span>`,
        )
        .join(''),
    );
    const edu = section(
      'Education',
      `<span class="cm-item"><span class="cm-row"><span><span class="cm-strong">${MINI_CV.education.degree}</span><span class="cm-muted">${MINI_CV.education.school}</span></span><span class="cm-period">${MINI_CV.education.period}</span></span></span>`,
    );
    const skills = section(
      'Skills',
      `<span class="cm-skills">${MINI_CV.skills.map((skill) => `<span>${skill}</span>`).join('')}</span>`,
    );
    const contactBlock = section(
      'Contact',
      `<span class="cm-clist">${MINI_CV.contacts.map((line) => `<span>${line}</span>`).join('')}</span>`,
    );
    const head = (withContact: boolean, withPhoto: boolean) =>
      `<span class="cm-head"><span class="cm-id"><span class="cm-name">${MINI_CV.name}</span><span class="cm-role">${MINI_CV.role}</span>${
        withContact ? `<span class="cm-contact">${MINI_CV.contact}</span>` : ''
      }</span>${withPhoto ? photo : ''}</span>`;

    let body: string;
    if (item.layout === 'band') {
      body = `<span class="cm-band">${head(true, true)}</span><span class="cm-body">${summary}${jobs}${edu}${skills}</span>`;
    } else if (item.layout === 'centered') {
      body = `<span class="cm-body">${head(true, true)}${summary}${jobs}${edu}${skills}</span>`;
    } else if (item.layout === 'sidebar') {
      body = `<span class="cm-cols"><span class="cm-aside">${photo}${contactBlock}${skills}</span><span class="cm-main">${head(false, false)}${summary}${jobs}${edu}</span></span>`;
    } else if (item.layout === 'side-left' || item.layout === 'side-right') {
      body = `${head(true, false)}<span class="cm-cols"><span class="cm-aside">${photo}${contactBlock}${skills}</span><span class="cm-main">${summary}${jobs}${edu}</span></span>`;
    } else {
      body = `<span class="cm-body">${head(true, true)}${summary}${jobs}${edu}${skills}</span>`;
    }

    return `<span class="cv-mini cv-mini-${item.layout} cm-${item.font} cm-h-${item.heading}" style="--a:${item.accent}" aria-hidden="true">${body}</span>`;
  }

  const EYE_ICON =
    '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" class="size-3.5" aria-hidden="true"><path d="M1.8 10s3-5.2 8.2-5.2S18.2 10 18.2 10s-3 5.2-8.2 5.2S1.8 10 1.8 10Z" stroke-linejoin="round"/><circle cx="10" cy="10" r="2.4"/></svg>';

  function templateCardHtml(item: CvTemplate): string {
    const pressed = item.id === template.id;
    return `<div class="cv-tpl relative">
      <button
        type="button"
        data-template="${item.id}"
        aria-pressed="${pressed}"
        title="${escapeHtml(item.description)}"
        class="cv-template-btn group w-full rounded-xl p-1.5 text-left ring-1 ring-slate-200 transition hover:ring-brand-300 aria-pressed:bg-brand-50 aria-pressed:ring-2 aria-pressed:ring-brand-500 dark:ring-slate-700 dark:aria-pressed:bg-brand-900/40"
      >
        <span class="cv-thumb">${templateThumbHtml(item)}</span>
        <span class="mt-1.5 block truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">${escapeHtml(item.name)}</span>
        <span class="block text-[10px] text-slate-500 dark:text-slate-400">${item.photo ? 'Photo' : 'No photo'} · ${cvCategoryLabels[item.category]}</span>
      </button>
      <button
        type="button"
        data-preview-template="${item.id}"
        class="cv-tpl-preview"
        aria-label="Preview ${escapeHtml(item.name)} with your details"
        title="Preview this template"
      >${EYE_ICON}</button>
    </div>`;
  }

  function filteredTemplates(): CvTemplate[] {
    const query = searchQuery.trim().toLowerCase();
    return cvTemplates.filter((item) => {
      if (photoFilter === 'photo' && !item.photo) return false;
      if (photoFilter === 'plain' && item.photo) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (
        query &&
        !item.name.toLowerCase().includes(query) &&
        !cvCategoryLabels[item.category].toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });
  }

  function renderTemplateGrid(): void {
    const list = filteredTemplates();
    templateList.innerHTML = list.map(templateCardHtml).join('');
    templateEmpty.classList.toggle('hidden', list.length > 0);
    templateCount.textContent = `${list.length} of ${cvTemplates.length} templates`;
  }

  function syncTemplatePressed(): void {
    templateList.querySelectorAll<HTMLButtonElement>('[data-template]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.template === template.id));
    });
  }

  function syncThemeControls(): void {
    const accent = activeAccent().toLowerCase();
    accentInput.value = accent;
    accentSwatches.querySelectorAll<HTMLButtonElement>('[data-accent]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.accent?.toLowerCase() === accent));
    });
  }

  function syncPhotoControls(): void {
    photoRemove.hidden = !photoUrl;
    if (!photoUrl) {
      photoHint.textContent = 'Add a photo for templates that say "Photo".';
    } else if (template.photo) {
      photoHint.textContent = 'Photo is shown in this template.';
    } else {
      photoHint.textContent = 'This template has no photo. Pick a "Photo" template to show it.';
    }
  }

  function selectTemplate(id: string): void {
    template = cvTemplates.find((item) => item.id === id) ?? cvTemplates[0];
    customAccent = '';
    syncTemplatePressed();
    syncThemeControls();
    syncPhotoControls();
    render();
    queueSave();
  }

  // ---- Template previews (side pane + full dialog) and live strip ----------

  const previewPane = el<HTMLElement>('#cv-template-preview', root);
  const pickerWrap = previewPane.parentElement as HTMLElement;
  const previewName = el<HTMLElement>('#cv-preview-name', root);
  const previewStage = el<HTMLElement>('#cv-preview-stage', root);
  const previewModal = el<HTMLElement>('#cv-preview-modal', root);
  const modalTitle = el<HTMLElement>('#cv-modal-title', root);
  const modalStage = el<HTMLElement>('#cv-modal-stage', root);
  const modalUse = el<HTMLButtonElement>('#cv-modal-use', root);
  const liveStrip = el<HTMLElement>('#cv-live-strip', root);
  const stripStage = el<HTMLElement>('#cv-strip-stage', root);
  const stripName = el<HTMLElement>('#cv-strip-name', root);
  const stripFit = el<HTMLElement>('#cv-strip-fit', root);
  const stripOpen = el<HTMLButtonElement>('#cv-strip-open', root);
  const stripPrint = el<HTMLButtonElement>('#cv-strip-print', root);
  let hoveredTemplate: CvTemplate | null = null;
  let modalTemplateId = '';

  // Render the user's own CV in the given template inside a stage box, scaled
  // to fit. The stage gets an exact pixel size so layout never jumps.
  function fillPreviewStage(
    stage: HTMLElement,
    item: CvTemplate,
    width: number,
    maxHeight: number,
    accent = item.accent.toLowerCase(),
  ): void {
    const built = buildSheet(data(), item, item.photo ? photoUrl : '', 0);
    const previewSheet = document.createElement('div');
    previewSheet.className = built.className;
    previewSheet.innerHTML = built.html;
    previewSheet.style.setProperty('--cv-accent', accent);
    previewSheet.setAttribute('aria-hidden', 'true');
    stage.replaceChildren(previewSheet);
    const fullHeight = Math.max(1123, previewSheet.scrollHeight);
    const scale = Math.min(width / 794, maxHeight / fullHeight, 1);
    previewSheet.style.transform = `scale(${scale})`;
    stage.style.width = `${Math.round(794 * scale)}px`;
    stage.style.height = `${Math.round(fullHeight * scale)}px`;
  }

  // The hovered template shows in the side pane; with nothing hovered, the
  // pane shows the template that is currently in use.
  function renderPanePreview(): void {
    if (previewPane.offsetParent === null) return;
    const item = hoveredTemplate ?? template;
    const accent = hoveredTemplate ? hoveredTemplate.accent.toLowerCase() : activeAccent();
    previewName.textContent = item.name;
    const width = Math.max(120, previewPane.clientWidth - 16);
    fillPreviewStage(previewStage, item, width, 420, accent);
  }

  function updateLiveStripContent(): void {
    if (liveStrip.hidden) return;
    stripName.textContent = template.name;
    stripFit.textContent = fitText?.textContent || 'Live preview';
    // A smaller thumbnail leaves more room for the template name on phones.
    const thumbW = window.innerWidth <= 420 ? 42 : 52;
    fillPreviewStage(stripStage, template, thumbW, Math.round(thumbW * 1.42), activeAccent());
  }

  function updateLiveStripVisibility(): void {
    const rootRect = (root as HTMLElement).getBoundingClientRect();
    const show =
      pickerWrap.getBoundingClientRect().bottom < 8 &&
      rootRect.bottom > 280 &&
      rootRect.top < window.innerHeight &&
      previewModal.hidden;
    const wasHidden = liveStrip.hidden;
    liveStrip.hidden = !show;
    if (!show) return;
    const viewportW = document.documentElement.clientWidth;
    const width = Math.min(rootRect.width, viewportW - 16);
    const left = Math.max(8, Math.min(rootRect.left, viewportW - width - 8));
    liveStrip.style.left = `${Math.round(left)}px`;
    liveStrip.style.width = `${Math.round(width)}px`;
    // Only rebuild the mini sheet when the strip first appears. Scrolling then
    // just repositions it, which keeps scrolling smooth.
    if (wasHidden) updateLiveStripContent();
  }

  function refreshPreviews(): void {
    renderPanePreview();
    if (!previewModal.hidden && modalTemplateId) {
      const item = cvTemplates.find((t) => t.id === modalTemplateId);
      if (item) {
        modalStage.style.width = '100%';
        modalStage.style.height = '';
        const availWidth = Math.max(200, modalStage.clientWidth || 460);
        const availHeight = Math.max(240, Math.min(window.innerHeight * 0.72, 820));
        fillPreviewStage(modalStage, item, availWidth, availHeight);
      }
    }
    updateLiveStripContent();
  }

  function openPreviewModal(id: string): void {
    const item = cvTemplates.find((t) => t.id === id);
    if (!item) return;
    modalTemplateId = id;
    modalTitle.textContent = item.name;
    previewModal.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    liveStrip.hidden = true;
    refreshPreviews();
    modalUse.focus();
  }

  function closePreviewModal(): void {
    if (previewModal.hidden) return;
    previewModal.hidden = true;
    modalTemplateId = '';
    document.documentElement.style.overflow = '';
    modalStage.replaceChildren();
    updateLiveStripVisibility();
  }

  modalUse.addEventListener('click', () => {
    const id = modalTemplateId;
    closePreviewModal();
    if (id) selectTemplate(id);
  });

  previewModal.querySelectorAll<HTMLElement>('[data-preview-close]').forEach((node) => {
    node.addEventListener('click', closePreviewModal);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closePreviewModal();
  });

  stripOpen.addEventListener('click', () => openPreviewModal(template.id));
  stripPrint.addEventListener('click', () => window.print());

  window.addEventListener('scroll', updateLiveStripVisibility, { passive: true });
  window.addEventListener('resize', () => {
    refreshPreviews();
    updateLiveStripVisibility();
  });
  templateList.addEventListener('scroll', renderPanePreview, { passive: true });

  function renderAccentSwatches(): void {
    accentSwatches.innerHTML = cvPalettes
      .map(
        (palette) => `<button
          type="button"
          data-accent="${palette.accent}"
          title="${palette.name}"
          aria-label="${palette.name} colour"
          aria-pressed="false"
          class="cv-swatch size-6 cursor-pointer rounded-full transition"
          style="background:${palette.accent}"
        ></button>`,
      )
      .join('');
  }

  async function loadPhoto(file: File): Promise<string> {
    if (!file.type.startsWith('image/')) throw new Error('Not an image');
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('Bad image'));
        image.src = url;
      });
      const max = 420;
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('No canvas');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.86);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  let uploadKind: 'info' | 'ok' | 'error' = 'info';
  function setUploadStatus(message: string, kind: 'info' | 'ok' | 'error' = 'info'): void {
    uploadKind = kind;
    uploadStatus.hidden = false;
    uploadStatus.textContent = message;
    uploadStatus.dataset.kind = uploadKind;
  }

  function applyParsed(parsed: ParsedCv): number {
    let filled = 0;
    const textKeys = ['name', 'headline', 'email', 'phone', 'location', 'website', 'summary', 'skills'] as const;
    for (const key of textKeys) {
      const value = parsed[key] ?? '';
      if (value) filled += 1;
      const input = field(key);
      if (input) input.value = value;
    }
    if (parsed.experience?.length) {
      experience = parsed.experience.map((item) => ({
        role: item.role ?? '',
        company: item.company ?? '',
        period: item.period ?? '',
        bullets: item.bullets ?? '',
      }));
      filled += 1;
    } else {
      experience = [];
    }
    if (parsed.education?.length) {
      education = parsed.education.map((item) => ({
        degree: item.degree ?? '',
        school: item.school ?? '',
        period: item.period ?? '',
      }));
      filled += 1;
    } else {
      education = [];
    }
    return filled;
  }

  let saveTimer: number | undefined;
  function queueSave(): void {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(saveDraft, 600);
  }

  form.addEventListener('input', () => {
    render();
    queueSave();
  });

  templateList.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const previewButton = target.closest<HTMLButtonElement>('[data-preview-template]');
    if (previewButton?.dataset.previewTemplate) {
      event.preventDefault();
      openPreviewModal(previewButton.dataset.previewTemplate);
      return;
    }
    const button = target.closest<HTMLButtonElement>('[data-template]');
    if (button?.dataset.template) selectTemplate(button.dataset.template);
  });

  templateList.addEventListener('pointerover', (event) => {
    if (event.pointerType !== 'mouse') return;
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-template]');
    const id = button?.dataset.template;
    if (!id || id === (hoveredTemplate?.id ?? template.id)) return;
    const item = cvTemplates.find((t) => t.id === id);
    if (!item) return;
    hoveredTemplate = item;
    renderPanePreview();
  });

  templateList.addEventListener('pointerleave', () => {
    if (!hoveredTemplate) return;
    hoveredTemplate = null;
    renderPanePreview();
  });

  root.querySelectorAll<HTMLButtonElement>('[data-photo-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      photoFilter = (button.dataset.photoFilter as 'all' | 'photo' | 'plain') ?? 'all';
      root.querySelectorAll<HTMLButtonElement>('[data-photo-filter]').forEach((other) => {
        other.setAttribute('aria-pressed', String(other === button));
      });
      renderTemplateGrid();
    });
  });

  categorySelect.addEventListener('change', () => {
    categoryFilter = (categorySelect.value as 'all' | CvCategory) || 'all';
    renderTemplateGrid();
  });

  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    renderTemplateGrid();
  });

  accentSwatches.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-accent]');
    if (!button?.dataset.accent) return;
    customAccent = button.dataset.accent;
    syncThemeControls();
    render();
    queueSave();
  });

  accentInput.addEventListener('input', () => {
    customAccent = accentInput.value.toLowerCase();
    syncThemeControls();
    render();
    queueSave();
  });

  accentReset.addEventListener('click', () => {
    customAccent = '';
    syncThemeControls();
    render();
    queueSave();
  });

  photoInput.addEventListener('change', async () => {
    const file = photoInput.files?.[0];
    photoInput.value = '';
    if (!file) return;
    try {
      photoUrl = await loadPhoto(file);
      syncPhotoControls();
      render();
      saveDraft();
    } catch {
      photoHint.textContent = 'Could not read that image. Try a JPG or PNG file.';
    }
  });

  photoRemove.addEventListener('click', () => {
    photoUrl = '';
    syncPhotoControls();
    render();
    saveDraft();
  });

  uploadInput.addEventListener('change', async () => {
    const file = uploadInput.files?.[0];
    if (!file) return;
    uploadInput.disabled = true;
    setUploadStatus('Reading your CV…', 'info');
    try {
      const text = await extractTextFromFile(file);
      const parsed = parseCvText(text);
      const filled = applyParsed(parsed);
      if (!filled) throw new Error('No details found');
      renderEditors();
      render();
      saveDraft();
      setUploadStatus(
        `Filled ${filled} part${filled === 1 ? '' : 's'} from ${file.name}. Check every field before you download.`,
        'ok',
      );
    } catch (error) {
      const message =
        error instanceof Error && error.message === 'No details found'
          ? `Could not find name, email or sections in ${file.name}. Fill the form by hand, or try a DOCX or TXT copy.`
          : `Could not read ${file.name}. Try another PDF, a DOCX or a TXT file. You can also fill the form by hand.`;
      setUploadStatus(message, 'error');
    } finally {
      uploadInput.disabled = false;
      uploadInput.value = '';
    }
  });

  // ---- Paste CV text (LinkedIn, old website, any plain text) --------------

  pasteToggle.addEventListener('click', () => {
    const open = pastePanel.hidden;
    pastePanel.hidden = !open;
    pasteToggle.setAttribute('aria-expanded', String(open));
    if (open) pasteText.focus();
  });

  function applyPastedText(): void {
    const text = pasteText.value.trim();
    if (!text) {
      setUploadStatus('Paste your CV text first, then press Autofill from text.', 'error');
      return;
    }
    try {
      const parsed = parseCvText(text);
      const filled = applyParsed(parsed);
      if (!filled) throw new Error('No details found');
      renderEditors();
      render();
      saveDraft();
      setUploadStatus(
        `Filled ${filled} part${filled === 1 ? '' : 's'} from your pasted text. Check every field before you download.`,
        'ok',
      );
    } catch (error) {
      const message =
        error instanceof Error && error.message === 'No details found'
          ? 'Could not find a name, email or sections in that text. Fill the form by hand, or paste a fuller copy of your CV.'
          : 'Could not read that text. Try again, or fill the form by hand.';
      setUploadStatus(message, 'error');
    }
  }

  pasteApply.addEventListener('click', applyPastedText);

  pasteText.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      applyPastedText();
    }
  });

  pasteClear.addEventListener('click', () => {
    pasteText.value = '';
    pasteText.focus();
  });

  el<HTMLButtonElement>('#cv-add-role', root).addEventListener('click', () => {
    experience.push({ role: '', company: '', period: '', bullets: '' });
    renderEditors();
    render();
  });
  el<HTMLButtonElement>('#cv-add-education', root).addEventListener('click', () => {
    education.push({ degree: '', school: '', period: '' });
    renderEditors();
    render();
  });

  el<HTMLButtonElement>('#cv-print', root).addEventListener('click', () => {
    window.print();
  });

  el<HTMLButtonElement>('#cv-fit-btn', root).addEventListener('click', () => {
    fitLocked = true;
    updateFitCheck();
  });

  el<HTMLButtonElement>('#cv-clear', root).addEventListener('click', () => {
    if (!window.confirm('Clear your CV details, template, colour and photo? This cannot be undone.')) return;
    try {
      [STORAGE_KEY, TEMPLATE_KEY, ACCENT_KEY, PHOTO_KEY].forEach((key) => localStorage.removeItem(key));
    } catch {
      /* ignore */
    }
    window.location.reload();
  });

  function loadDraft(): void {
    let saved: Partial<CvData> | null = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      saved = raw ? (JSON.parse(raw) as Partial<CvData>) : null;
      const savedTemplate = localStorage.getItem(TEMPLATE_KEY);
      if (savedTemplate) {
        template = cvTemplates.find((item) => item.id === savedTemplate) ?? cvTemplates[0];
      }
      const savedAccent = localStorage.getItem(ACCENT_KEY);
      if (savedAccent && /^#[0-9a-f]{6}$/i.test(savedAccent)) customAccent = savedAccent.toLowerCase();
      const savedPhoto = localStorage.getItem(PHOTO_KEY);
      if (savedPhoto && savedPhoto.startsWith('data:image/')) photoUrl = savedPhoto;
    } catch {
      saved = null;
    }

    const initial = saved ?? SAMPLE;
    (['name', 'headline', 'email', 'phone', 'location', 'website', 'summary', 'skills'] as const).forEach(
      (key) => {
        const input = field(key);
        if (input) input.value = initial[key] ?? '';
      },
    );
    experience = Array.isArray(initial.experience) ? initial.experience : SAMPLE.experience;
    education = Array.isArray(initial.education) ? initial.education : SAMPLE.education;
  }

  renderAccentSwatches();
  loadDraft();
  renderTemplateGrid();
  syncTemplatePressed();
  syncThemeControls();
  syncPhotoControls();
  renderEditors();
  render();
  updateFitCheck();
  updateLiveStripVisibility();
  savedNote.textContent = 'Draft saved in this browser';

  window.addEventListener('resize', fitPreview);
  window.addEventListener('beforeprint', () => {
    sheet.style.transform = 'none';
  });
  window.addEventListener('afterprint', fitPreview);
}
