import React from 'react';
import type { Locale } from '@/i18n';
import type { AboutContent } from '@/lib/content';
import { PageTextField } from './page-text-field';

export function AboutFields({
	locale,
	value,
	onChange,
}: {
	locale: Locale;
	value: AboutContent;
	onChange: (next: AboutContent) => void;
}) {
	return (
		<div className="space-y-4">
			<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
				<PageTextField locale={locale} fieldKey="eyebrow" label="Etiqueta (eyebrow)" value={value.eyebrow} onChange={(eyebrow) => onChange({ ...value, eyebrow })} />
				<PageTextField locale={locale} fieldKey="title" label="Títol" value={value.title} onChange={(title) => onChange({ ...value, title })} />
			</div>
			<PageTextField locale={locale} fieldKey="lead" label="Introducció (lead)" multiline value={value.lead} onChange={(lead) => onChange({ ...value, lead })} />
			{(['s1', 's4', 's5'] as const).map((k) => (
				<div key={k} className="grid grid-cols-1 md:grid-cols-2 gap-4">
					<PageTextField locale={locale} fieldKey={`${k}.title`} label={`${k.toUpperCase()} · Títol`} value={value[k].title} onChange={(t) => onChange({ ...value, [k]: { ...value[k], title: t } })} />
					<PageTextField locale={locale} fieldKey={`${k}.body`} label={`${k.toUpperCase()} · Text`} multiline value={value[k].body} onChange={(b) => onChange({ ...value, [k]: { ...value[k], body: b } })} />
				</div>
			))}
			{(['s2', 's3'] as const).map((k) => (
				<div key={k} className="rounded-xl border border-border bg-background/70 p-4 space-y-3">
					<PageTextField locale={locale} fieldKey={`${k}.title`} label={`${k.toUpperCase()} · Títol`} value={value[k].title} onChange={(t) => onChange({ ...value, [k]: { ...value[k], title: t } })} />
					<PageTextField locale={locale} fieldKey={`${k}.body`} label={`${k.toUpperCase()} · Text abans de l’enllaç`} value={value[k].body} onChange={(b) => onChange({ ...value, [k]: { ...value[k], body: b } })} />
					<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
						<PageTextField locale={locale} label="Etiqueta enllaç" value={value[k].link.label} onChange={(l) => onChange({ ...value, [k]: { ...value[k], link: { ...value[k].link, label: l } } })} />
						<PageTextField label="URL enllaç" type="url" value={value[k].link.url} onChange={(u) => onChange({ ...value, [k]: { ...value[k], link: { ...value[k].link, url: u } } })} />
					</div>
					<PageTextField locale={locale} label="Text després de l’enllaç" value={value[k].after} onChange={(a) => onChange({ ...value, [k]: { ...value[k], after: a } })} />
				</div>
			))}
		</div>
	);
}
