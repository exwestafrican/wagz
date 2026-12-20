// "  inv-001 " and "INV-001" are the same thing when checking for duplicates.
export function normalizeForComparison(value: string): string {
  return cleanText(value).toLowerCase();
}

export function cleanText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}
