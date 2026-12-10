export interface PptTheme {
  id: string;
  name: string;
  bg: string;
  title: string;
  text: string;
  accent: string;
  font: string;
}

export const pptThemes: PptTheme[] = [
  { id: 'midnight', name: 'Midnight', bg: '111827', title: 'FFFFFF', text: 'D1D5DB', accent: '818CF8', font: 'Calibri' },
  { id: 'indigo', name: 'Indigo', bg: 'EEF2FF', title: '312E81', text: '3730A3', accent: '4F46E5', font: 'Calibri' },
  { id: 'emerald', name: 'Emerald', bg: 'ECFDF5', title: '064E3B', text: '065F46', accent: '10B981', font: 'Calibri' },
  { id: 'sunset', name: 'Sunset', bg: 'FFF7ED', title: '7C2D12', text: '9A3412', accent: 'F97316', font: 'Calibri' },
  { id: 'slate', name: 'Slate', bg: 'F8FAFC', title: '0F172A', text: '334155', accent: '64748B', font: 'Calibri' },
  { id: 'ocean', name: 'Ocean', bg: '0C4A6E', title: 'FFFFFF', text: 'BAE6FD', accent: '38BDF8', font: 'Calibri' },
  { id: 'crimson', name: 'Crimson', bg: 'FFFFFF', title: '7F1D1D', text: '44403C', accent: 'DC2626', font: 'Calibri' },
  { id: 'sand', name: 'Sand', bg: 'FEF3C7', title: '78350F', text: '57534E', accent: 'D97706', font: 'Calibri' },
  { id: 'forest', name: 'Forest', bg: '14532D', title: 'FFFFFF', text: 'DCFCE7', accent: '4ADE80', font: 'Calibri' },
  { id: 'mono', name: 'Mono', bg: 'FFFFFF', title: '111827', text: '374151', accent: '111827', font: 'Arial' },
];
