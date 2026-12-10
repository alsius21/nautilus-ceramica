import type { Locale } from '@/i18n';
import type { ContentLifecycleStatus, ShopStatus } from '@/lib/content';
import type { InquiryRecord } from './api-types';

export type BackofficeTab = 'works' | 'exhibitions' | 'pages' | 'inquiries';

export const LOCALES: Locale[] = ['ca', 'es', 'en'];

export const LOCALE_NAMES: Record<Locale, string> = {
	ca: 'Català',
	es: 'Castellà',
	en: 'Anglès',
};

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

export const INQUIRY_WORKFLOW_LABELS: Record<InquiryRecord['workflowStatus'], string> = {
	new: 'Nova',
	replied: 'Resposta',
	reserved: 'Reservada',
	closed: 'Tancada',
	spam: 'Spam',
};

export const INQUIRY_EMAIL_LABELS: Record<InquiryRecord['emailStatus'], string> = {
	sent: 'Enviat',
	failed: 'Error d’enviament',
	pending: 'Pendent',
};

export function slugifyClient(value: string): string {
	return value
		.trim()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60);
}

export function focusFieldByKey(fieldKey: string, switchLocale?: (code: Locale) => void) {
	const match = switchLocale ? /\.(ca|es|en)$/.exec(fieldKey) : null;
	const baseKey = match ? fieldKey.slice(0, -3) : fieldKey;
	if (match && switchLocale) switchLocale(match[1] as Locale);
	window.requestAnimationFrame(() => {
		const target = document.querySelector<HTMLElement>(
			match
				? `[data-field-key="${CSS.escape(baseKey)}"], [data-field-key="${CSS.escape(fieldKey)}"]`
				: `[data-field-key="${CSS.escape(fieldKey)}"]`,
		);
		if (!target) return;
		target.scrollIntoView({ behavior: 'smooth', block: 'center' });
		const focusable = target.matches('input, textarea, select, button')
			? target
			: target.querySelector<HTMLElement>('input, textarea, select, button');
		focusable?.focus({ preventScroll: true });
		target.classList.add('field-highlight');
		window.setTimeout(() => target.classList.remove('field-highlight'), 1400);
	});
}

export function omitKey<T extends Record<string, unknown>>(obj: T, key: string): T {
	if (!(key in obj)) return obj;
	const copy = { ...obj };
	delete copy[key];
	return copy;
}
