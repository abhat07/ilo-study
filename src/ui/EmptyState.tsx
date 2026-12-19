import type { ComponentChildren } from 'preact';
import { Icon, type IconName } from './Icon';

/** Centred line icon, one muted line, optional action. */
export function EmptyState({ icon, text, action }: { icon: IconName; text: string; action?: ComponentChildren }) {
  return (
    <div class="empty-state">
      <Icon name={icon} size={28} />
      <p class="muted small">{text}</p>
      {action}
    </div>
  );
}

/** Large page title with an optional muted subtitle; the toolbar keeps the short title. */
export function PageTitle({ title, sub }: { title: string; sub?: ComponentChildren }) {
  return (
    <header class="page-head">
      <h1 class="page-title">{title}</h1>
      {sub && <p class="page-sub">{sub}</p>}
    </header>
  );
}
