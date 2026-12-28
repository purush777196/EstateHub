import { useEffect, useState } from 'react';
import en from '@/locales/en.json';
import te from '@/locales/te.json';
import { useThemeStore } from '@/store/themeStore';

export function useDebounce<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

export function useTranslation() {
  const language = useThemeStore((s) => s.language);
  return language === 'te' ? te : en;
}
