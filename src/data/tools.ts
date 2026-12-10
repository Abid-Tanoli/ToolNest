import toolsData from './tools.json';

export type CategoryId =
  | 'image'
  | 'pdf'
  | 'calculators'
  | 'text'
  | 'converters'
  | 'developer'
  | 'charts';

export interface Faq {
  q: string;
  a: string;
}

export interface Tool {
  slug: string;
  name: string;
  category: CategoryId;
  shortDescription: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  icon: string;
  component: string;
  related: string[];
  faq: Faq[];
  isPopular: boolean;
  phase: number;
  updatedAt: string;
}

export interface Category {
  id: CategoryId;
  name: string;
  description: string;
  icon: string;
}

export const categories: Category[] = [
  {
    id: 'image',
    name: 'Image Tools',
    description: 'Compress, convert and resize images without uploading them anywhere.',
    icon: 'image',
  },
  {
    id: 'pdf',
    name: 'PDF Tools',
    description: 'Merge, split and build PDFs privately in your browser.',
    icon: 'file',
  },
  {
    id: 'calculators',
    name: 'Calculators',
    description: 'Age, loans, percentages and everyday number crunching.',
    icon: 'calculator',
  },
  {
    id: 'text',
    name: 'Text Tools',
    description: 'Count, clean up and reformat text for work and study.',
    icon: 'type',
  },
  {
    id: 'converters',
    name: 'Converters',
    description: 'Switch between metric and imperial units in a click.',
    icon: 'arrows',
  },
  {
    id: 'developer',
    name: 'Developer & Security',
    description: 'QR codes, passwords and small utilities for makers.',
    icon: 'code',
  },
  {
    id: 'charts',
    name: 'Charts & Data',
    description: 'Turn plain numbers into charts you can download and share.',
    icon: 'chart',
  },
];

export const tools = toolsData as unknown as Tool[];

export const getTool = (slug: string): Tool | undefined => tools.find((t) => t.slug === slug);

export const getCategory = (id: string): Category | undefined =>
  categories.find((c) => c.id === id);

export const toolsByCategory = (id: string): Tool[] => tools.filter((t) => t.category === id);

export const popularTools = (): Tool[] => tools.filter((t) => t.isPopular);

export const relatedTools = (tool: Tool): Tool[] =>
  tool.related.map((slug) => getTool(slug)).filter((t): t is Tool => Boolean(t));
