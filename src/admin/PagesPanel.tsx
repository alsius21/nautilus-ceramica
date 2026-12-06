import React, { useEffect, useMemo, useState } from 'react';
import type { AboutContent, CookiesContent, HomeContent, LegalContent, StudioSettings } from '@/lib/content';
import type { Locale } from '@/i18n';
import { listPages, savePage, type AdminPageKey, type EditorialPagesMap } from './api';
import { RevisionHistory } from './RevisionList';
import { analyzeEditorialPageSeo } from './seo-analyzer';
import { SeoAuditPanel } from './SeoAuditPanel';

function focusPageField(fieldKey: string, switchLocale: (code: Locale) => void) {
	const match = /\.(ca|es|en)$/.exec(fieldKey);
	const baseKey = match ? fieldKey.slice(0, -3) : fieldKey;
	if (match) {
		switchLocale(match[1] as Locale);
	}
	window.requestAnimationFrame(() => {
		const target = document.querySelector<HTMLElement>(
			`[data-field-key="${CSS.escape(baseKey)}"], [data-field-key="${CSS.escape(fieldKey)}"]`,
		);
		if (!target) return;
		target.scrollIntoView({ behavior: 'smooth', block: 'center' });
		const focusable = target.matches('input, textarea, select')
			? target
			: target.querySelector<HTMLElement>('input, textarea, select');
		focusable?.focus({ preventScroll: true });
		target.classList.add('field-highlight');
		window.setTimeout(() => target.classList.remove('field-highlight'), 1400);
	});
}

const PAGE_LABELS: Record<AdminPageKey, string> = {
	home: 'Portada i seccions',
	about: 'Sobre Zara',
	legal: 'Avís legal',
	cookies: 'Política de cookies',
	studio: 'Estudi i botiga',
};

const LOCALES: Locale[] = ['ca', 'es', 'en'];
const LOCALE_NAMES: Record<Locale, string> = { ca: 'Català', es: 'Castellà', en: 'Anglès' };

function clone<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

export function PagesPanel() {
	const [pages, setPages] = useState<EditorialPagesMap>({});
	const [selectedKey, setSelectedKey] = useState<AdminPageKey>('about');
	const [locale, setLocale] = useState<Locale>('ca');
	const [draft, setDraft] = useState<unknown>(null);
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [banner, setBanner] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);

	const load = async (targetKey = selectedKey) => {
		setLoading(true);
		try {
			const data = await listPages();
			setPages(data);
			if (data[targetKey]?.content) setDraft(clone(data[targetKey].content));
		} catch (err) {
			setBanner({ text: err instanceof Error ? err.message : 'Error carregant textos.', tone: 'error' });
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		void load();
	}, []);

	const selectPage = (key: AdminPageKey) => {
		setSelectedKey(key);
		setBanner(null);
		if (pages[key]?.content) setDraft(clone(pages[key].content));
	};

	const seoReport = useMemo(() => {
		if (!draft || selectedKey === 'studio') return null;
		return analyzeEditorialPageSeo({
			pageKey: selectedKey,
			draftContent: draft as
				| Record<Locale, HomeContent>
				| Record<Locale, AboutContent>
				| Record<Locale, LegalContent>
				| Record<Locale, CookiesContent>,
		});
	}, [draft, selectedKey]);

	const handleSave = async (event: React.FormEvent) => {
		event.preventDefault();
		if (!draft) return;
		setSaving(true);
		setBanner(null);
		try {
			await savePage(selectedKey, draft);
			await load(selectedKey);
			setBanner({ text: `«${PAGE_LABELS[selectedKey]}» desat i publicat.`, tone: 'ok' });
		} catch (err) {
			setBanner({ text: err instanceof Error ? err.message : 'Error desant el contingut.', tone: 'error' });
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="stack-lg">
			<div className="admin-toolbar">
				<div>
					<h1 className="admin-title">Textos i Estudi</h1>
					<p className="admin-subtitle">Edita les pàgines editorials i la configuració pública en català, castellà i anglès.</p>
				</div>
				<div className="admin-pills">
					{(Object.keys(PAGE_LABELS) as AdminPageKey[]).map((key) => (
						<button
							key={key}
							type="button"
							className="pill-btn"
							aria-pressed={selectedKey === key}
							onClick={() => selectPage(key)}
						>
							{PAGE_LABELS[key]}
						</button>
					))}
				</div>
			</div>

			{banner && <p className="status-banner" data-tone={banner.tone} role="status">{banner.text}</p>}

			{loading || !draft ? (
				<p className="field-hint">Carregant contingut…</p>
			) : (
				<div className="editor-layout">
					<form className="admin-card stack-lg" onSubmit={handleSave}>
						<div className="admin-toolbar" style={{ marginBottom: 0 }}>
							<h2 style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 400 }}>{PAGE_LABELS[selectedKey]}</h2>
							{selectedKey !== 'studio' && (
								<div className="admin-pills">
									{LOCALES.map((code) => (
										<button
											key={code}
											type="button"
											className="pill-btn"
											aria-pressed={locale === code}
											onClick={() => setLocale(code)}
										>
											{LOCALE_NAMES[code]}
										</button>
									))}
								</div>
							)}
						</div>

						{selectedKey === 'studio' && (
							<StudioFields value={draft as StudioSettings} onChange={setDraft} />
						)}
						{selectedKey === 'home' && (
							<HomeFields
								value={(draft as Record<Locale, HomeContent>)[locale]}
								onChange={(next) => setDraft({ ...(draft as Record<Locale, HomeContent>), [locale]: next })}
							/>
						)}
						{selectedKey === 'about' && (
							<AboutFields
								value={(draft as Record<Locale, AboutContent>)[locale]}
								onChange={(next) => setDraft({ ...(draft as Record<Locale, AboutContent>), [locale]: next })}
							/>
						)}
						{selectedKey === 'legal' && (
							<LegalFields
								value={(draft as Record<Locale, LegalContent>)[locale]}
								onChange={(next) => setDraft({ ...(draft as Record<Locale, LegalContent>), [locale]: next })}
							/>
						)}
						{selectedKey === 'cookies' && (
							<CookiesFields
								value={(draft as Record<Locale, CookiesContent>)[locale]}
								onChange={(next) => setDraft({ ...(draft as Record<Locale, CookiesContent>), [locale]: next })}
							/>
						)}

						<div className="admin-actions-bar" style={{ justifyContent: 'flex-end' }}>
							<button type="submit" className="btn btn-primary" disabled={saving}>
								{saving ? 'Desant…' : 'Publicar canvis'}
							</button>
						</div>
					</form>

					<aside className="stack-lg">
						{seoReport && (
							<SeoAuditPanel
								report={seoReport}
								onFocusField={(key) => focusPageField(key, setLocale)}
							/>
						)}
						<RevisionHistory
							key={selectedKey}
							entityType="page"
							entityId={selectedKey}
							onReverted={async () => {
								await load(selectedKey);
								setBanner({ text: 'Versió restaurada.', tone: 'ok' });
							}}
						/>
					</aside>
				</div>
			)}
		</div>
	);
}

function TextField({
	label,
	value,
	onChange,
	multiline = false,
	type = 'text',
	fieldKey,
}: {
	label: string;
	value: string;
	onChange: (value: string) => void;
	multiline?: boolean;
	type?: string;
	fieldKey?: string;
}) {
	return (
		<label className="field" data-field-key={fieldKey}>
			<span className="field-label">{label}</span>
			{multiline ? (
				<textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
			) : (
				<input type={type} value={value} onChange={(e) => onChange(e.target.value)} />
			)}
		</label>
	);
}

function StudioFields({ value, onChange }: { value: StudioSettings; onChange: (next: StudioSettings) => void }) {
	return (
		<div className="stack-md">
			<div className="grid-2">
				<TextField label="Nom de marca" value={value.brandName} onChange={(brandName) => onChange({ ...value, brandName })} />
				<TextField label="Correu de contacte" type="email" value={value.contactEmail} onChange={(contactEmail) => onChange({ ...value, contactEmail })} />
			</div>
			<TextField label="URL d’Instagram" type="url" value={value.instagramUrl} onChange={(instagramUrl) => onChange({ ...value, instagramUrl })} />
			<label className="check-row">
				<input type="checkbox" checked={value.shopEnabled} onChange={(e) => onChange({ ...value, shopEnabled: e.target.checked })} />
				<span>Botiga pública activa (mostra preus, selecció i formulari)</span>
			</label>
			{LOCALES.map((code) => (
				<div key={code} className="admin-card stack-sm" style={{ background: 'var(--paper)' }}>
					<strong>Avís botiga tancada ({LOCALE_NAMES[code]})</strong>
					<TextField
						label="Títol"
						value={value.shopDisabledTitle[code]}
						onChange={(v) => onChange({ ...value, shopDisabledTitle: { ...value.shopDisabledTitle, [code]: v } })}
					/>
					<TextField
						label="Descripció"
						multiline
						value={value.shopDisabledDescription[code]}
						onChange={(v) => onChange({ ...value, shopDisabledDescription: { ...value.shopDisabledDescription, [code]: v } })}
					/>
				</div>
			))}
		</div>
	);
}

function HomeFields({ value, onChange }: { value: HomeContent; onChange: (next: HomeContent) => void }) {
	return (
		<div className="stack-md">
			<div className="grid-2">
				<TextField fieldKey="eyebrow" label="Subtítol superior (eyebrow)" value={value.eyebrow} onChange={(eyebrow) => onChange({ ...value, eyebrow })} />
				<TextField fieldKey="exploreCta" label="Botó principal" value={value.exploreCta} onChange={(exploreCta) => onChange({ ...value, exploreCta })} />
			</div>
			<TextField fieldKey="title" label="Títol de portada (salt de línia opcional)" multiline value={value.title} onChange={(title) => onChange({ ...value, title })} />
			<TextField fieldKey="description" label="Descripció de portada" multiline value={value.description} onChange={(description) => onChange({ ...value, description })} />
			<div className="grid-2">
				<TextField label="Títol Galeria" value={value.galleryTitle} onChange={(galleryTitle) => onChange({ ...value, galleryTitle })} />
				<TextField label="Descripció Galeria" value={value.galleryDescription} onChange={(galleryDescription) => onChange({ ...value, galleryDescription })} />
				<TextField label="Títol Botiga" value={value.shopTitle} onChange={(shopTitle) => onChange({ ...value, shopTitle })} />
				<TextField label="Descripció Botiga" value={value.shopDescription} onChange={(shopDescription) => onChange({ ...value, shopDescription })} />
			</div>
			<div className="grid-3">
				<TextField label="Etiqueta Exposicions" value={value.exhibitionsEyebrow} onChange={(exhibitionsEyebrow) => onChange({ ...value, exhibitionsEyebrow })} />
				<TextField label="Títol Exposicions" value={value.exhibitionsTitle} onChange={(exhibitionsTitle) => onChange({ ...value, exhibitionsTitle })} />
				<TextField label="Descripció Exposicions" value={value.exhibitionsDescription} onChange={(exhibitionsDescription) => onChange({ ...value, exhibitionsDescription })} />
			</div>
		</div>
	);
}

function AboutFields({ value, onChange }: { value: AboutContent; onChange: (next: AboutContent) => void }) {
	return (
		<div className="stack-md">
			<div className="grid-2">
				<TextField fieldKey="eyebrow" label="Etiqueta (eyebrow)" value={value.eyebrow} onChange={(eyebrow) => onChange({ ...value, eyebrow })} />
				<TextField fieldKey="title" label="Títol" value={value.title} onChange={(title) => onChange({ ...value, title })} />
			</div>
			<TextField fieldKey="lead" label="Introducció (lead)" multiline value={value.lead} onChange={(lead) => onChange({ ...value, lead })} />
			{(['s1', 's4', 's5'] as const).map((k) => (
				<div key={k} className="grid-2">
					<TextField label={`${k.toUpperCase()} · Títol`} value={value[k].title} onChange={(t) => onChange({ ...value, [k]: { ...value[k], title: t } })} />
					<TextField label={`${k.toUpperCase()} · Text`} multiline value={value[k].body} onChange={(b) => onChange({ ...value, [k]: { ...value[k], body: b } })} />
				</div>
			))}
			{(['s2', 's3'] as const).map((k) => (
				<div key={k} className="admin-card stack-sm" style={{ background: 'var(--paper)' }}>
					<TextField label={`${k.toUpperCase()} · Títol`} value={value[k].title} onChange={(t) => onChange({ ...value, [k]: { ...value[k], title: t } })} />
					<TextField label={`${k.toUpperCase()} · Text abans de l’enllaç`} value={value[k].body} onChange={(b) => onChange({ ...value, [k]: { ...value[k], body: b } })} />
					<div className="grid-2">
						<TextField label="Etiqueta enllaç" value={value[k].link.label} onChange={(l) => onChange({ ...value, [k]: { ...value[k], link: { ...value[k].link, label: l } } })} />
						<TextField label="URL enllaç" type="url" value={value[k].link.url} onChange={(u) => onChange({ ...value, [k]: { ...value[k], link: { ...value[k].link, url: u } } })} />
					</div>
					<TextField label="Text després de l’enllaç" value={value[k].after} onChange={(a) => onChange({ ...value, [k]: { ...value[k], after: a } })} />
				</div>
			))}
		</div>
	);
}

function LegalFields({ value, onChange }: { value: LegalContent; onChange: (next: LegalContent) => void }) {
	return (
		<div className="stack-md">
			<div className="grid-3">
				<TextField fieldKey="eyebrow" label="Etiqueta" value={value.eyebrow} onChange={(eyebrow) => onChange({ ...value, eyebrow })} />
				<TextField fieldKey="title" label="Títol" value={value.title} onChange={(title) => onChange({ ...value, title })} />
				<TextField fieldKey="updated" label="Data d’actualització" value={value.updated} onChange={(updated) => onChange({ ...value, updated })} />
			</div>
			<TextField fieldKey="lead" label="Introducció" multiline value={value.lead} onChange={(lead) => onChange({ ...value, lead })} />
			{(['s2', 's3', 's5', 's6'] as const).map((k) => (
				<div key={k} className="stack-sm">
					<TextField label={`${k.toUpperCase()} · Títol`} value={value[k].title} onChange={(t) => onChange({ ...value, [k]: { ...value[k], title: t } })} />
					<TextField label={`${k.toUpperCase()} · Text`} multiline value={value[k].body} onChange={(b) => onChange({ ...value, [k]: { ...value[k], body: b } })} />
				</div>
			))}
			<div className="stack-sm">
				<TextField label="S4 · Títol" value={value.s4.title} onChange={(t) => onChange({ ...value, s4: { ...value.s4, title: t } })} />
				<TextField label="S4 · Text" multiline value={value.s4.body} onChange={(b) => onChange({ ...value, s4: { ...value.s4, body: b } })} />
				<TextField label="S4 · Enllaç política de cookies" value={value.s4.linkLabel} onChange={(l) => onChange({ ...value, s4: { ...value.s4, linkLabel: l } })} />
			</div>
		</div>
	);
}

function CookiesFields({ value, onChange }: { value: CookiesContent; onChange: (next: CookiesContent) => void }) {
	return (
		<div className="stack-md">
			<div className="grid-3">
				<TextField fieldKey="eyebrow" label="Etiqueta" value={value.eyebrow} onChange={(eyebrow) => onChange({ ...value, eyebrow })} />
				<TextField fieldKey="title" label="Títol" value={value.title} onChange={(title) => onChange({ ...value, title })} />
				<TextField fieldKey="updated" label="Data d’actualització" value={value.updated} onChange={(updated) => onChange({ ...value, updated })} />
			</div>
			<TextField fieldKey="lead" label="Introducció" multiline value={value.lead} onChange={(lead) => onChange({ ...value, lead })} />
			{(['s1', 's2', 's3', 's4', 's5'] as const).map((k) => (
				<div key={k} className="stack-sm">
					<TextField label={`${k.toUpperCase()} · Títol`} value={value[k].title} onChange={(t) => onChange({ ...value, [k]: { ...value[k], title: t } })} />
					<TextField label={`${k.toUpperCase()} · Text`} multiline value={value[k].body} onChange={(b) => onChange({ ...value, [k]: { ...value[k], body: b } })} />
				</div>
			))}
		</div>
	);
}
