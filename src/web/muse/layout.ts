export type MuseLayout = 'phone' | 'desktop';
export type MuseVariant = 'web' | 'app';

function valid<T extends string>(value: string | null, values: readonly T[]): T | null {
  return values.includes(value as T) ? (value as T) : null;
}

function readValue<T extends string>(
  queryKey: string,
  storageKey: string,
  values: readonly T[],
  fallback: T,
): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const query = valid(new URLSearchParams(window.location.search).get(queryKey), values);
    if (query) return writeValue(storageKey, query) ? query : fallback;
  } catch {}
  try {
    const stored = valid(window.localStorage.getItem(storageKey), values);
    if (stored) return stored;
  } catch {}
  return fallback;
}

function writeValue<T extends string>(storageKey: string, value: T): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(storageKey, value);
    return true;
  } catch {
    return false;
  }
}

export function museLayout(): MuseLayout {
  return readValue('layout', 'nod.muse.layout', ['phone', 'desktop'], 'phone');
}

export function museVariant(): MuseVariant {
  return readValue('variant', 'nod.muse.variant', ['web', 'app'], 'app');
}

export function setMuseLayout(value: MuseLayout): void {
  writeValue('nod.muse.layout', value);
}

export function setMuseVariant(value: MuseVariant): void {
  writeValue('nod.muse.variant', value);
}
