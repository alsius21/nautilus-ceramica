import type { Locale } from '@/i18n';
import type { ContentLifecycleStatus, ShopStatus } from '@/lib/content';

export const LOCALES: Locale[] = ['ca', 'es', 'en'];

export type BackofficeTab = 'works' | 'exhibitions' | 'pages' | 'inquiries';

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
