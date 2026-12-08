import type { ContentLifecycleStatus, ShopStatus } from '@/lib/content';

export function focusFieldByKey(fieldKey: string) {
	const target = document.querySelector<HTMLElement>(`[data-field-key="${CSS.escape(fieldKey)}"]`);
	if (!target) return;
	target.scrollIntoView({ behavior: 'smooth', block: 'center' });
	const focusable = target.matches('input, textarea, select, button')
		? target
		: target.querySelector<HTMLElement>('input, textarea, select, button');
	focusable?.focus({ preventScroll: true });
	target.classList.add('field-highlight');
	window.setTimeout(() => target.classList.remove('field-highlight'), 1400);
}

export const SHOP_STATUS_LABELS: Record<ShopStatus, string> = {
	available: 'Disponible',
	reserved: 'Reservada',
	sold: 'Venuda',
	made_to_order: 'Fet per encàrrec',
	inquiry: 'A consultar',
};

export const LIFECYCLE_LABELS: Record<ContentLifecycleStatus, string> = {
	published: 'Publicada',
	draft: 'Esborrany',
	archived: 'Arxivada',
};
