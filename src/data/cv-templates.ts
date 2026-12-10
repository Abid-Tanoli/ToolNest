// Resume template presets. Each preset is a layout + typography + accent combination
// that the renderer in src/tools/cv-builder.ts turns into the printable sheet.
export type CvLayout = 'single' | 'band' | 'side-left' | 'side-right' | 'centered';

export interface CvTemplate {
  id: string;
  name: string;
  layout: CvLayout;
  accent: string;
  font: 'sans' | 'serif' | 'grotesk';
  heading: 'line' | 'caps' | 'pill';
  description: string;
}

export const cvTemplates: CvTemplate[] = [
  {
    id: 'classic',
    name: 'Classic',
    layout: 'single',
    accent: '#1f2937',
    font: 'serif',
    heading: 'line',
    description: 'Timeless serif layout for traditional industries.',
  },
  {
    id: 'modern',
    name: 'Modern',
    layout: 'side-left',
    accent: '#4f46e5',
    font: 'sans',
    heading: 'caps',
    description: 'Indigo sidebar with skills and contact details.',
  },
  {
    id: 'executive',
    name: 'Executive',
    layout: 'band',
    accent: '#0f172a',
    font: 'sans',
    heading: 'line',
    description: 'Dark header band for senior and management roles.',
  },
  {
    id: 'minimal',
    name: 'Minimal',
    layout: 'single',
    accent: '#111827',
    font: 'sans',
    heading: 'caps',
    description: 'Lots of white space, nothing to distract.',
  },
  {
    id: 'elegant',
    name: 'Elegant',
    layout: 'centered',
    accent: '#9a3412',
    font: 'serif',
    heading: 'caps',
    description: 'Centred serif header with warm accent.',
  },
  {
    id: 'compact',
    name: 'Compact',
    layout: 'side-right',
    accent: '#0f766e',
    font: 'sans',
    heading: 'line',
    description: 'Fits more experience on one page.',
  },
  {
    id: 'creative',
    name: 'Creative',
    layout: 'band',
    accent: '#7c3aed',
    font: 'grotesk',
    heading: 'pill',
    description: 'Violet band and pill headings for design roles.',
  },
  {
    id: 'academic',
    name: 'Academic',
    layout: 'centered',
    accent: '#1e3a8a',
    font: 'serif',
    heading: 'line',
    description: 'Publication-friendly layout with a formal header.',
  },
  {
    id: 'technical',
    name: 'Technical',
    layout: 'side-left',
    accent: '#0369a1',
    font: 'grotesk',
    heading: 'pill',
    description: 'Skills-forward layout for engineering CVs.',
  },
  {
    id: 'fresh',
    name: 'Fresh Graduate',
    layout: 'side-right',
    accent: '#15803d',
    font: 'sans',
    heading: 'caps',
    description: 'Education-first layout for first jobs and internships.',
  },
];
