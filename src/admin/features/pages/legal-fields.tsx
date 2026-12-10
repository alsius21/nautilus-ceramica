import React from 'react';
import type { Locale } from '@/i18n';
import type { LegalContent } from '@/lib/content';
import { PageTextField } from './page-text-field';

export function LegalFields({
	locale,
	value,
	onChange,
}: {
	locale: Locale;
	value: LegalContent;
	onChange: (next: LegalContent) => void;
}) {
	return (
		<div className="space-y-4">
			<div className="grid grid-cols-1 md:grid-cols-3 gap-4">
				<PageTextField locale={locale} fieldKey="eyebrow" label="Etiqueta" value={value.eyebrow} onChange={(eyebrow) => onChange({ ...value, eyebrow })} />
				<PageTextField locale={locale} fieldKey="title" label="Títol" value={value.title} onChange={(title) => onChange({ ...value, title })} />
				<PageTextField fieldKey="updated" label="Data d’actualització" value={value.updated} onChange={(updated) => onChange({ ...value, updated })} />
			</div>
			<PageTextField locale={locale} fieldKey="lead" label="Introducció" multiline value={value.lead} onChange={(lead) => onChange({ ...value, lead })} />
			{(['s2', 's3', 's5', 's6'] as const).map((k) => (
				<div key={k} className="space-y-3">
					<PageTextField locale={locale} fieldKey={`${k}.title`} label={`${k.toUpperCase()} · Títol`} value={value[k].title} onChange={(t) => onChange({ ...value, [k]: { ...value[k], title: t } })} />
					<PageTextField locale={locale} fieldKey={`${k}.body`} label={`${k.toUpperCase()} · Text`} multiline value={value[k].body} onChange={(b) => onChange({ ...value, [k]: { ...value[k], body: b } })} />
				</div>
			))}
			<div className="space-y-3">
				<PageTextField locale={locale} fieldKey="s4.title" label="S4 · Títol" value={value.s4.title} onChange={(t) => onChange({ ...value, s4: { ...value.s4, title: t } })} />
				<PageTextField locale={locale} fieldKey="s4.body" label="S4 · Text" multiline value={value.s4.body} onChange={(b) => onChange({ ...value, s4: { ...value.s4, body: b } })} />
				<PageTextField locale={locale} label="S4 · Enllaç política de cookies" value={value.s4.linkLabel} onChange={(l) => onChange({ ...value, s4: { ...value.s4, linkLabel: l } })} />
			</div>
		</div>
	);
}
