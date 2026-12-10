// Conversion factors are stored as "how many base units is one of this unit".
export interface Unit {
  id: string;
  name: string;
  symbol: string;
  factor: number;
}

export interface FactorCategory {
  id: string;
  name: string;
  type: 'factor';
  base: string;
  units: Unit[];
}

export interface TemperatureCategory {
  id: string;
  name: string;
  type: 'temperature';
  base: string;
  units: Unit[];
}

export type ConversionCategory = FactorCategory | TemperatureCategory;

export const conversionCategories: ConversionCategory[] = [
  {
    id: 'length',
    name: 'Length',
    type: 'factor',
    base: 'metre',
    units: [
      { id: 'mm', name: 'Millimetre', symbol: 'mm', factor: 0.001 },
      { id: 'cm', name: 'Centimetre', symbol: 'cm', factor: 0.01 },
      { id: 'm', name: 'Metre', symbol: 'm', factor: 1 },
      { id: 'km', name: 'Kilometre', symbol: 'km', factor: 1000 },
      { id: 'in', name: 'Inch', symbol: 'in', factor: 0.0254 },
      { id: 'ft', name: 'Foot', symbol: 'ft', factor: 0.3048 },
      { id: 'yd', name: 'Yard', symbol: 'yd', factor: 0.9144 },
      { id: 'mi', name: 'Mile', symbol: 'mi', factor: 1609.344 },
      { id: 'nmi', name: 'Nautical mile', symbol: 'nmi', factor: 1852 },
    ],
  },
  {
    id: 'weight',
    name: 'Weight',
    type: 'factor',
    base: 'kilogram',
    units: [
      { id: 'mg', name: 'Milligram', symbol: 'mg', factor: 0.000001 },
      { id: 'g', name: 'Gram', symbol: 'g', factor: 0.001 },
      { id: 'kg', name: 'Kilogram', symbol: 'kg', factor: 1 },
      { id: 't', name: 'Metric ton', symbol: 't', factor: 1000 },
      { id: 'oz', name: 'Ounce', symbol: 'oz', factor: 0.028349523125 },
      { id: 'lb', name: 'Pound', symbol: 'lb', factor: 0.45359237 },
      { id: 'st', name: 'Stone', symbol: 'st', factor: 6.35029318 },
    ],
  },
  {
    id: 'temperature',
    name: 'Temperature',
    type: 'temperature',
    base: 'celsius',
    units: [
      { id: 'c', name: 'Celsius', symbol: '°C', factor: 1 },
      { id: 'f', name: 'Fahrenheit', symbol: '°F', factor: 1 },
      { id: 'k', name: 'Kelvin', symbol: 'K', factor: 1 },
    ],
  },
  {
    id: 'area',
    name: 'Area',
    type: 'factor',
    base: 'square metre',
    units: [
      { id: 'cm2', name: 'Square centimetre', symbol: 'cm²', factor: 0.0001 },
      { id: 'm2', name: 'Square metre', symbol: 'm²', factor: 1 },
      { id: 'ha', name: 'Hectare', symbol: 'ha', factor: 10000 },
      { id: 'km2', name: 'Square kilometre', symbol: 'km²', factor: 1000000 },
      { id: 'in2', name: 'Square inch', symbol: 'in²', factor: 0.00064516 },
      { id: 'ft2', name: 'Square foot', symbol: 'ft²', factor: 0.09290304 },
      { id: 'yd2', name: 'Square yard', symbol: 'yd²', factor: 0.83612736 },
      { id: 'acre', name: 'Acre', symbol: 'ac', factor: 4046.8564224 },
      { id: 'mi2', name: 'Square mile', symbol: 'mi²', factor: 2589988.110336 },
    ],
  },
  {
    id: 'volume',
    name: 'Volume',
    type: 'factor',
    base: 'litre',
    units: [
      { id: 'ml', name: 'Millilitre', symbol: 'mL', factor: 0.001 },
      { id: 'l', name: 'Litre', symbol: 'L', factor: 1 },
      { id: 'm3', name: 'Cubic metre', symbol: 'm³', factor: 1000 },
      { id: 'tsp', name: 'Teaspoon (US)', symbol: 'tsp', factor: 0.00492892159375 },
      { id: 'tbsp', name: 'Tablespoon (US)', symbol: 'tbsp', factor: 0.01478676478125 },
      { id: 'floz', name: 'Fluid ounce (US)', symbol: 'fl oz', factor: 0.0295735295625 },
      { id: 'cup', name: 'Cup (US)', symbol: 'cup', factor: 0.2365882365 },
      { id: 'pt', name: 'Pint (US)', symbol: 'pt', factor: 0.473176473 },
      { id: 'qt', name: 'Quart (US)', symbol: 'qt', factor: 0.946352946 },
      { id: 'gal', name: 'Gallon (US)', symbol: 'gal', factor: 3.785411784 },
      { id: 'gal_uk', name: 'Gallon (UK)', symbol: 'gal (UK)', factor: 4.54609 },
    ],
  },
  {
    id: 'speed',
    name: 'Speed',
    type: 'factor',
    base: 'metre per second',
    units: [
      { id: 'ms', name: 'Metre per second', symbol: 'm/s', factor: 1 },
      { id: 'kmh', name: 'Kilometre per hour', symbol: 'km/h', factor: 0.2777777778 },
      { id: 'mph', name: 'Mile per hour', symbol: 'mph', factor: 0.44704 },
      { id: 'knot', name: 'Knot', symbol: 'kn', factor: 0.5144444444 },
      { id: 'fts', name: 'Foot per second', symbol: 'ft/s', factor: 0.3048 },
    ],
  },
  {
    id: 'data',
    name: 'Data size',
    type: 'factor',
    base: 'byte',
    units: [
      { id: 'b', name: 'Byte', symbol: 'B', factor: 1 },
      { id: 'kb', name: 'Kilobyte (SI)', symbol: 'KB', factor: 1000 },
      { id: 'mb', name: 'Megabyte (SI)', symbol: 'MB', factor: 1_000_000 },
      { id: 'gb', name: 'Gigabyte (SI)', symbol: 'GB', factor: 1_000_000_000 },
      { id: 'tb', name: 'Terabyte (SI)', symbol: 'TB', factor: 1_000_000_000_000 },
      { id: 'kib', name: 'Kibibyte', symbol: 'KiB', factor: 1024 },
      { id: 'mib', name: 'Mebibyte', symbol: 'MiB', factor: 1_048_576 },
      { id: 'gib', name: 'Gibibyte', symbol: 'GiB', factor: 1_073_741_824 },
    ],
  },
];

function toCelsius(value: number, unit: string): number {
  if (unit === 'f') return ((value - 32) * 5) / 9;
  if (unit === 'k') return value - 273.15;
  return value;
}

function fromCelsius(value: number, unit: string): number {
  if (unit === 'f') return (value * 9) / 5 + 32;
  if (unit === 'k') return value + 273.15;
  return value;
}

export function convertUnits(
  category: ConversionCategory,
  fromUnit: string,
  toUnit: string,
  value: number,
): number {
  if (!Number.isFinite(value)) return Number.NaN;
  if (category.type === 'temperature') {
    return fromCelsius(toCelsius(value, fromUnit), toUnit);
  }
  const from = category.units.find((u) => u.id === fromUnit);
  const to = category.units.find((u) => u.id === toUnit);
  if (!from || !to) return Number.NaN;
  return (value * from.factor) / to.factor;
}
