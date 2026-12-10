import React from 'react';
import type { Locale } from '@/i18n';
import type { CookiesContent } from '@/lib/content';
import { PageTextField } from './page-text-field';

export function CookiesFields({
	locale,
	value,
	onChange,
}: {
	locale: Locale;
	value: CookiesContent;
	onChange: (next: CookiesContent) => void;
}) {
	return (
		<div className="space-y-4">
			<div className="grid grid-cols-1 md:grid-cols-3 gap-4">
				<PageTextField locale={locale} fieldKey="eyebrow" label="Etiqueta" value={value.eyebrow} onChange={(eyebrow) => onChange({ ...value, eyebrow })} />
				<PageTextField locale={locale} fieldKey="title" label="Títol" value={value.title} onChange={(title) => onChange({ ...value, title })} />
				<PageTextField fieldKey="updated" label="Data d’actualització" value={value.updated} onChange={(updated) => onChange({ ...value, updated })} />
			</div>
			<PageTextField locale={locale} fieldKey="lead" label="Introducció" multiline value={value.lead} onChange={(lead) => onChange({ ...value, lead })} />
			{(['s1', 's2', 's3', 's4', 's5'] as const).map((k) => (
				<div key={k} className="space-y-3">
					<PageTextField locale={locale} fieldKey={`${k}.title`} label={`${k.toUpperCase()} · Títol`} value={value[k].title} onChange={(t) => onChange({ ...value, [k]: { ...value[k], title: t } })} />
					<PageTextField locale={locale} fieldKey={`${k}.body`} label={`${k.toUpperCase()} · Text`} multiline value={value[k].body} onChange={(b) => onChange({ ...value, [k]: { ...value[k], body: b } })} />
				</div>
			))}
		</div>
	);
}
