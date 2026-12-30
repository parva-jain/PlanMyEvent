'use client';

import { Moon, Sun } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';

import { cn } from '@/lib/utils';

/**
 * One tap between light and dark, for page headers. The three-way ThemeToggle (sidebar, More)
 * also offers "System". CSS picks the icon and label from the `.dark` class set before first
 * paint, so neither waits for hydration.
 */
export function ThemeButton({ className }: { className?: string }) {
  const t = useTranslations('app.theme');
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
      className={cn(
        'flex size-11 shrink-0 items-center justify-center rounded-control text-fg-secondary',
        'transition-colors duration-(--dur-fast) hover:bg-surface-muted hover:text-fg',
        className,
      )}
    >
      <span className="dark:hidden">
        <Moon aria-hidden className="size-5" />
        <span className="sr-only">{t('switchToDark')}</span>
      </span>
      <span className="hidden dark:inline">
        <Sun aria-hidden className="size-5" />
        <span className="sr-only">{t('switchToLight')}</span>
      </span>
    </button>
  );
}
