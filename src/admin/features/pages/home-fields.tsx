import React from 'react';
import type { Locale } from '@/i18n';
import type { HomeContent } from '@/lib/content';
import { PageTextField } from './page-text-field';

export function HomeFields({
	locale,
	value,
	onChange,
}: {
	locale: Locale;
	value: HomeContent;
	onChange: (next: HomeContent) => void;
}) {
	return (
		<div className="space-y-4">
			<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
				<PageTextField locale={locale} fieldKey="eyebrow" label="Subtítol superior (eyebrow)" value={value.eyebrow} onChange={(eyebrow) => onChange({ ...value, eyebrow })} />
				<PageTextField locale={locale} fieldKey="exploreCta" label="Botó principal" value={value.exploreCta} onChange={(exploreCta) => onChange({ ...value, exploreCta })} />
			</div>
			<PageTextField locale={locale} fieldKey="title" label="Títol de portada (salt de línia opcional)" multiline value={value.title} onChange={(title) => onChange({ ...value, title })} />
			<PageTextField locale={locale} fieldKey="description" label="Descripció de portada" multiline value={value.description} onChange={(description) => onChange({ ...value, description })} />
			<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
				<PageTextField locale={locale} fieldKey="galleryTitle" label="Títol Galeria" value={value.galleryTitle} onChange={(galleryTitle) => onChange({ ...value, galleryTitle })} />
				<PageTextField locale={locale} fieldKey="galleryDescription" label="Descripció Galeria" value={value.galleryDescription} onChange={(galleryDescription) => onChange({ ...value, galleryDescription })} />
				<PageTextField locale={locale} fieldKey="shopTitle" label="Títol Botiga" value={value.shopTitle} onChange={(shopTitle) => onChange({ ...value, shopTitle })} />
				<PageTextField locale={locale} fieldKey="shopDescription" label="Descripció Botiga" value={value.shopDescription} onChange={(shopDescription) => onChange({ ...value, shopDescription })} />
			</div>
			<div className="grid grid-cols-1 md:grid-cols-3 gap-4">
				<PageTextField locale={locale} fieldKey="exhibitionsEyebrow" label="Etiqueta Exposicions" value={value.exhibitionsEyebrow} onChange={(exhibitionsEyebrow) => onChange({ ...value, exhibitionsEyebrow })} />
				<PageTextField locale={locale} fieldKey="exhibitionsTitle" label="Títol Exposicions" value={value.exhibitionsTitle} onChange={(exhibitionsTitle) => onChange({ ...value, exhibitionsTitle })} />
				<PageTextField locale={locale} fieldKey="exhibitionsDescription" label="Descripció Exposicions" value={value.exhibitionsDescription} onChange={(exhibitionsDescription) => onChange({ ...value, exhibitionsDescription })} />
			</div>
		</div>
	);
}
