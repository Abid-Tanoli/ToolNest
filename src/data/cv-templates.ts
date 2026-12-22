// Resume template definitions. A template is a design (layout + typography +
// heading style) combined with a colour palette and a photo option, so the
// builder can offer 200+ ready presets from a small set of building blocks.
export type CvLayout =
  | 'single'
  | 'band'
  | 'side-left'
  | 'side-right'
  | 'centered'
  | 'sidebar'
  | 'timeline';

export type CvFont = 'sans' | 'serif' | 'grotesk';
export type CvHeading = 'line' | 'caps' | 'pill';
export type CvCategory = 'ats' | 'modern' | 'traditional' | 'creative' | 'student';

export interface CvPalette {
  id: string;
  name: string;
  accent: string;
}

export interface CvDesign {
  id: string;
  name: string;
  layout: CvLayout;
  font: CvFont;
  heading: CvHeading;
  category: CvCategory;
  description: string;
}

export interface CvTemplate {
  id: string;
  name: string;
  design: string;
  designName: string;
  layout: CvLayout;
  accent: string;
  font: CvFont;
  heading: CvHeading;
  photo: boolean;
  category: CvCategory;
  description: string;
}

export const cvPalettes: CvPalette[] = [
  { id: 'navy', name: 'Navy', accent: '#1e3a8a' },
  { id: 'indigo', name: 'Indigo', accent: '#4f46e5' },
  { id: 'slate', name: 'Slate', accent: '#334155' },
  { id: 'teal', name: 'Teal', accent: '#0f766e' },
  { id: 'emerald', name: 'Emerald', accent: '#047857' },
  { id: 'burgundy', name: 'Burgundy', accent: '#9f1239' },
  { id: 'amber', name: 'Amber', accent: '#b45309' },
  { id: 'violet', name: 'Violet', accent: '#6d28d9' },
  { id: 'charcoal', name: 'Charcoal', accent: '#111827' },
];

export const cvDesigns: CvDesign[] = [
  {
    id: 'classic',
    name: 'Classic',
    layout: 'single',
    font: 'serif',
    heading: 'line',
    category: 'traditional',
    description: 'Timeless serif layout for traditional industries.',
  },
  {
    id: 'modern',
    name: 'Modern',
    layout: 'side-left',
    font: 'sans',
    heading: 'caps',
    category: 'modern',
    description: 'Clean sidebar with skills and contact details.',
  },
  {
    id: 'executive',
    name: 'Executive',
    layout: 'band',
    font: 'sans',
    heading: 'line',
    category: 'modern',
    description: 'Coloured header band for senior and management roles.',
  },
  {
    id: 'minimal',
    name: 'Minimal',
    layout: 'single',
    font: 'sans',
    heading: 'caps',
    category: 'ats',
    description: 'Lots of white space, nothing to distract.',
  },
  {
    id: 'elegant',
    name: 'Elegant',
    layout: 'centered',
    font: 'serif',
    heading: 'caps',
    category: 'traditional',
    description: 'Centred serif header with a warm accent.',
  },
  {
    id: 'compact',
    name: 'Compact',
    layout: 'side-right',
    font: 'sans',
    heading: 'line',
    category: 'ats',
    description: 'Fits more experience on one page.',
  },
  {
    id: 'creative',
    name: 'Creative',
    layout: 'band',
    font: 'grotesk',
    heading: 'pill',
    category: 'creative',
    description: 'Bold band and pill headings for design roles.',
  },
  {
    id: 'technical',
    name: 'Technical',
    layout: 'side-left',
    font: 'grotesk',
    heading: 'pill',
    category: 'modern',
    description: 'Skills-forward layout for engineering CVs.',
  },
  {
    id: 'academic',
    name: 'Academic',
    layout: 'centered',
    font: 'serif',
    heading: 'line',
    category: 'ats',
    description: 'Formal layout for research and teaching roles.',
  },
  {
    id: 'graduate',
    name: 'Fresh Graduate',
    layout: 'side-right',
    font: 'sans',
    heading: 'caps',
    category: 'student',
    description: 'Education-friendly layout for first jobs and internships.',
  },
  {
    id: 'sidebar',
    name: 'Sidebar Pro',
    layout: 'sidebar',
    font: 'sans',
    heading: 'caps',
    category: 'modern',
    description: 'Full-height colour sidebar with photo, contact and skills.',
  },
  {
    id: 'timeline',
    name: 'Timeline',
    layout: 'timeline',
    font: 'sans',
    heading: 'pill',
    category: 'creative',
    description: 'Timeline dots along the experience and education sections.',
  },
];

export const cvCategoryLabels: Record<CvCategory, string> = {
  ats: 'ATS friendly',
  modern: 'Modern',
  traditional: 'Traditional',
  creative: 'Creative',
  student: 'Student',
};

export const cvTemplates: CvTemplate[] = cvDesigns.flatMap((design) =>
  cvPalettes.flatMap((palette) =>
    [false, true].map((photo) => ({
      id: `${design.id}-${palette.id}${photo ? '-photo' : ''}`,
      name: `${design.name} ${palette.name}${photo ? ' · Photo' : ''}`,
      design: design.id,
      designName: design.name,
      layout: design.layout,
      accent: palette.accent,
      font: design.font,
      heading: design.heading,
      photo,
      category: design.category,
      description: `${design.description} ${palette.name} colour, ${photo ? 'with a photo' : 'no photo'}.`,
    })),
  ),
);
