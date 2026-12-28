// Portuguese and English. The English text is the key: tr('Stop') gives 'Parar' in Portuguese
// and 'Stop' otherwise. The language starts as the device's and is remembered.

import { useSyncExternalStore } from 'react';
import { PT } from './pt';

export type Lang = 'pt' | 'en';
export type Tr = (text: string, vars?: Record<string, string | number>) => string;

const KEY = 'sona-lang';

const initial = (): Lang => {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'pt' || saved === 'en') return saved;
  } catch {
    // private browsing: use the device language
  }
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('pt') ? 'pt' : 'en';
};

let lang: Lang = initial();
const listeners = new Set<() => void>();

export const setLang = (next: Lang) => {
  lang = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // the choice lasts until the page closes
  }
  if (typeof document !== 'undefined') document.documentElement.lang = next === 'pt' ? 'pt-BR' : 'en';
  listeners.forEach((l) => l());
};

export const translate = (to: Lang, text: string, vars?: Record<string, string | number>): string => {
  const out = to === 'pt' ? PT[text] ?? text : text;
  return vars ? out.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? '')) : out;
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useLang = (): Lang => useSyncExternalStore(subscribe, () => lang);

export const useTr = (): Tr => {
  const current = useLang();
  return (text, vars) => translate(current, text, vars);
};
