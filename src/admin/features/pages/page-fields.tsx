import React from 'react';
import type { AboutContent, CookiesContent, HomeContent, LegalContent, StudioSettings } from '@/lib/content';
import type { Locale } from '@/i18n';
import { SpellcheckField } from '../../spellcheck-field';
import { Checkbox, CheckboxRow } from '../../ui/checkbox';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { Textarea } from '../../ui/textarea';

export const LOCALES: Locale[] = ['ca', 'es', 'en'];
export const LOCALE_NAMES: Record<Locale, string> = { ca: 'Català', es: 'Castellà', en: 'Anglès' };

export function TextField({
	label,
	value,
	onChange,
	multiline = false,
	type = 'text',
	fieldKey,
	locale,
}: {
	label: string;
	value: string;
	onChange: (value: string) => void;
	multiline?: boolean;
	type?: string;
	fieldKey?: string;
	locale?: Locale;
}) {
	if (locale && type === 'text') {
		return (
			<SpellcheckField
				label={label}
				locale={locale}
				multiline={multiline}
				fieldKey={fieldKey}
				value={value}
				onChange={onChange}
			/>
		);
	}
	return (
		<label className="block space-y-1.5" data-field-key={fieldKey}>
			<Label>{label}</Label>
			{multiline ? (
				<Textarea rows={3} spellCheck={false} value={value} onChange={(e) => onChange(e.target.value)} />
			) : (
				<Input type={type} spellCheck={false} value={value} onChange={(e) => onChange(e.target.value)} />
			)}
		</label>
	);
}

export function StudioFields({
	value,
	onChange,
}: {
	value: StudioSettings;
	onChange: (next: StudioSettings) => void;
}) {
	return (
		<div className="space-y-5">
			<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
				<TextField label="Nom de marca" value={value.brandName} onChange={(brandName) => onChange({ ...value, brandName })} />
				<TextField label="Correu de contacte" type="email" value={value.contactEmail} onChange={(contactEmail) => onChange({ ...value, contactEmail })} />
			</div>
			<TextField label="URL d’Instagram" type="url" value={value.instagramUrl} onChange={(instagramUrl) => onChange({ ...value, instagramUrl })} />
			<CheckboxRow>
				<Checkbox checked={value.shopEnabled} onChange={(e) => onChange({ ...value, shopEnabled: e.target.checked })} />
				<span>Botiga pública activa (mostra preus, selecció i formulari)</span>
			</CheckboxRow>
			<div className="space-y-3">
				{LOCALES.map((code) => (
					<div key={code} className="rounded-xl border border-border bg-background/70 p-4 space-y-3">
						<p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground m-0">
							Avís botiga tancada ({LOCALE_NAMES[code]})
						</p>
						<TextField
							locale={code}
							label="Títol"
							value={value.shopDisabledTitle[code]}
							onChange={(v) => onChange({ ...value, shopDisabledTitle: { ...value.shopDisabledTitle, [code]: v } })}
						/>
						<TextField
							locale={code}
							label="Descripció"
							multiline
							value={value.shopDisabledDescription[code]}
							onChange={(v) => onChange({ ...value, shopDisabledDescription: { ...value.shopDisabledDescription, [code]: v } })}
						/>
					</div>
				))}
			</div>
		</div>
	);
}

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
				<TextField locale={locale} fieldKey="eyebrow" label="Subtítol superior (eyebrow)" value={value.eyebrow} onChange={(eyebrow) => onChange({ ...value, eyebrow })} />
				<TextField locale={locale} fieldKey="exploreCta" label="Botó principal" value={value.exploreCta} onChange={(exploreCta) => onChange({ ...value, exploreCta })} />
			</div>
			<TextField locale={locale} fieldKey="title" label="Títol de portada (salt de línia opcional)" multiline value={value.title} onChange={(title) => onChange({ ...value, title })} />
			<TextField locale={locale} fieldKey="description" label="Descripció de portada" multiline value={value.description} onChange={(description) => onChange({ ...value, description })} />
			<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
				<TextField locale={locale} fieldKey="galleryTitle" label="Títol Galeria" value={value.galleryTitle} onChange={(galleryTitle) => onChange({ ...value, galleryTitle })} />
				<TextField locale={locale} fieldKey="galleryDescription" label="Descripció Galeria" value={value.galleryDescription} onChange={(galleryDescription) => onChange({ ...value, galleryDescription })} />
				<TextField locale={locale} fieldKey="shopTitle" label="Títol Botiga" value={value.shopTitle} onChange={(shopTitle) => onChange({ ...value, shopTitle })} />
				<TextField locale={locale} fieldKey="shopDescription" label="Descripció Botiga" value={value.shopDescription} onChange={(shopDescription) => onChange({ ...value, shopDescription })} />
			</div>
			<div className="grid grid-cols-1 md:grid-cols-3 gap-4">
				<TextField locale={locale} fieldKey="exhibitionsEyebrow" label="Etiqueta Exposicions" value={value.exhibitionsEyebrow} onChange={(exhibitionsEyebrow) => onChange({ ...value, exhibitionsEyebrow })} />
				<TextField locale={locale} fieldKey="exhibitionsTitle" label="Títol Exposicions" value={value.exhibitionsTitle} onChange={(exhibitionsTitle) => onChange({ ...value, exhibitionsTitle })} />
				<TextField locale={locale} fieldKey="exhibitionsDescription" label="Descripció Exposicions" value={value.exhibitionsDescription} onChange={(exhibitionsDescription) => onChange({ ...value, exhibitionsDescription })} />
			</div>
		</div>
	);
}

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
				<TextField locale={locale} fieldKey="eyebrow" label="Etiqueta (eyebrow)" value={value.eyebrow} onChange={(eyebrow) => onChange({ ...value, eyebrow })} />
				<TextField locale={locale} fieldKey="title" label="Títol" value={value.title} onChange={(title) => onChange({ ...value, title })} />
			</div>
			<TextField locale={locale} fieldKey="lead" label="Introducció (lead)" multiline value={value.lead} onChange={(lead) => onChange({ ...value, lead })} />
			{(['s1', 's4', 's5'] as const).map((k) => (
				<div key={k} className="grid grid-cols-1 md:grid-cols-2 gap-4">
					<TextField locale={locale} fieldKey={`${k}.title`} label={`${k.toUpperCase()} · Títol`} value={value[k].title} onChange={(t) => onChange({ ...value, [k]: { ...value[k], title: t } })} />
					<TextField locale={locale} fieldKey={`${k}.body`} label={`${k.toUpperCase()} · Text`} multiline value={value[k].body} onChange={(b) => onChange({ ...value, [k]: { ...value[k], body: b } })} />
				</div>
			))}
			{(['s2', 's3'] as const).map((k) => (
				<div key={k} className="rounded-xl border border-border bg-background/70 p-4 space-y-3">
					<TextField locale={locale} fieldKey={`${k}.title`} label={`${k.toUpperCase()} · Títol`} value={value[k].title} onChange={(t) => onChange({ ...value, [k]: { ...value[k], title: t } })} />
					<TextField locale={locale} fieldKey={`${k}.body`} label={`${k.toUpperCase()} · Text abans de l’enllaç`} value={value[k].body} onChange={(b) => onChange({ ...value, [k]: { ...value[k], body: b } })} />
					<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
						<TextField locale={locale} label="Etiqueta enllaç" value={value[k].link.label} onChange={(l) => onChange({ ...value, [k]: { ...value[k], link: { ...value[k].link, label: l } } })} />
						<TextField label="URL enllaç" type="url" value={value[k].link.url} onChange={(u) => onChange({ ...value, [k]: { ...value[k], link: { ...value[k].link, url: u } } })} />
					</div>
					<TextField locale={locale} label="Text després de l’enllaç" value={value[k].after} onChange={(a) => onChange({ ...value, [k]: { ...value[k], after: a } })} />
				</div>
			))}
		</div>
	);
}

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
				<TextField locale={locale} fieldKey="eyebrow" label="Etiqueta" value={value.eyebrow} onChange={(eyebrow) => onChange({ ...value, eyebrow })} />
				<TextField locale={locale} fieldKey="title" label="Títol" value={value.title} onChange={(title) => onChange({ ...value, title })} />
				<TextField fieldKey="updated" label="Data d’actualització" value={value.updated} onChange={(updated) => onChange({ ...value, updated })} />
			</div>
			<TextField locale={locale} fieldKey="lead" label="Introducció" multiline value={value.lead} onChange={(lead) => onChange({ ...value, lead })} />
			{(['s2', 's3', 's5', 's6'] as const).map((k) => (
				<div key={k} className="space-y-3">
					<TextField locale={locale} fieldKey={`${k}.title`} label={`${k.toUpperCase()} · Títol`} value={value[k].title} onChange={(t) => onChange({ ...value, [k]: { ...value[k], title: t } })} />
					<TextField locale={locale} fieldKey={`${k}.body`} label={`${k.toUpperCase()} · Text`} multiline value={value[k].body} onChange={(b) => onChange({ ...value, [k]: { ...value[k], body: b } })} />
				</div>
			))}
			<div className="space-y-3">
				<TextField locale={locale} fieldKey="s4.title" label="S4 · Títol" value={value.s4.title} onChange={(t) => onChange({ ...value, s4: { ...value.s4, title: t } })} />
				<TextField locale={locale} fieldKey="s4.body" label="S4 · Text" multiline value={value.s4.body} onChange={(b) => onChange({ ...value, s4: { ...value.s4, body: b } })} />
				<TextField locale={locale} label="S4 · Enllaç política de cookies" value={value.s4.linkLabel} onChange={(l) => onChange({ ...value, s4: { ...value.s4, linkLabel: l } })} />
			</div>
		</div>
	);
}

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
				<TextField locale={locale} fieldKey="eyebrow" label="Etiqueta" value={value.eyebrow} onChange={(eyebrow) => onChange({ ...value, eyebrow })} />
				<TextField locale={locale} fieldKey="title" label="Títol" value={value.title} onChange={(title) => onChange({ ...value, title })} />
				<TextField fieldKey="updated" label="Data d’actualització" value={value.updated} onChange={(updated) => onChange({ ...value, updated })} />
			</div>
			<TextField locale={locale} fieldKey="lead" label="Introducció" multiline value={value.lead} onChange={(lead) => onChange({ ...value, lead })} />
			{(['s1', 's2', 's3', 's4', 's5'] as const).map((k) => (
				<div key={k} className="space-y-3">
					<TextField locale={locale} fieldKey={`${k}.title`} label={`${k.toUpperCase()} · Títol`} value={value[k].title} onChange={(t) => onChange({ ...value, [k]: { ...value[k], title: t } })} />
					<TextField locale={locale} fieldKey={`${k}.body`} label={`${k.toUpperCase()} · Text`} multiline value={value[k].body} onChange={(b) => onChange({ ...value, [k]: { ...value[k], body: b } })} />
				</div>
			))}
		</div>
	);
}
