import React, { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AboutContent, CookiesContent, HomeContent, LegalContent, SiteSnapshot, StudioSettings } from '@/lib/content';
import type { Locale } from '@/i18n';
import type { AdminPageKey } from './api';
import { LivePreviewPane, type PreviewRouteOption } from './LivePreviewPane';
import { adminQueryKeys } from './queries/client';
import {
	useDiscardPageDraftMutation,
	usePagesQuery,
	useSavePageDraftMutation,
	useSavePageMutation,
} from './queries/cms';
import { RevisionHistory } from './RevisionList';
import { analyzeEditorialPageSeo } from './seo-analyzer';
import { SeoAuditPanel } from './SeoAuditPanel';
import { SpellcheckField, useDictionary } from './SpellcheckField';
import { useAdminSnapshot, useWorkspaceViewMode } from './useAdminSnapshot';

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
	const queryClient = useQueryClient();
	const pagesQuery = usePagesQuery();
	const savePageMutation = useSavePageMutation();
	const savePageDraftMutation = useSavePageDraftMutation();
	const discardDraftMutation = useDiscardPageDraftMutation();

	const pages = pagesQuery.data ?? {};
	const loading = pagesQuery.isLoading;

	const [selectedKey, setSelectedKey] = useState<AdminPageKey>('about');
	const [locale, setLocale] = useState<Locale>('ca');
	const [draftOverrides, setDraftOverrides] = useState<Partial<Record<AdminPageKey, unknown>>>({});
	const [banner, setBanner] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);
	const [activeField, setActiveField] = useState<string | null>(null);
	const baseSnapshot = useAdminSnapshot();
	const { isWide, viewMode, setViewMode } = useWorkspaceViewMode();

	const draft = draftOverrides[selectedKey] ?? pages[selectedKey]?.content ?? null;
	const setDraft = (next: unknown) => {
		setDraftOverrides((curr) => ({ ...curr, [selectedKey]: next }));
	};
	const clearOverride = (key: AdminPageKey) => {
		setDraftOverrides((curr) => {
			if (!(key in curr)) return curr;
			const copy = { ...curr };
			delete copy[key];
			return copy;
		});
	};

	const selectPage = (key: AdminPageKey) => {
		setSelectedKey(key);
		setBanner(null);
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

	const previewSnapshot = useMemo<SiteSnapshot>(() => {
		if (!draft) return baseSnapshot;
		return {
			...baseSnapshot,
			...(selectedKey === 'home' ? { home: draft as Record<Locale, HomeContent> } : {}),
			...(selectedKey === 'about' ? { about: draft as Record<Locale, AboutContent> } : {}),
			...(selectedKey === 'legal' ? { legal: draft as Record<Locale, LegalContent> } : {}),
			...(selectedKey === 'cookies' ? { cookies: draft as Record<Locale, CookiesContent> } : {}),
			...(selectedKey === 'studio' ? { studio: draft as StudioSettings } : {}),
		};
	}, [baseSnapshot, draft, selectedKey]);

	const routeOptions = useMemo<PreviewRouteOption[]>(() => {
		switch (selectedKey) {
			case 'home':
				return [
					{ label: 'Portada', pathByLocale: { ca: '/', es: '/es/', en: '/en/' } },
					{ label: 'Galeria', pathByLocale: { ca: '/galeria/', es: '/es/galeria/', en: '/en/gallery/' } },
					{ label: 'Botiga', pathByLocale: { ca: '/botiga/', es: '/es/tienda/', en: '/en/shop/' } },
					{ label: 'Exposicions', pathByLocale: { ca: '/exposicions/', es: '/es/exposiciones/', en: '/en/exhibitions/' } },
				];
			case 'about':
				return [{ label: 'Sobre', pathByLocale: { ca: '/sobre/', es: '/es/sobre-mi/', en: '/en/about/' } }];
			case 'legal':
				return [{ label: 'Avís legal', pathByLocale: { ca: '/avis-legal/', es: '/es/aviso-legal/', en: '/en/legal-notice/' } }];
			case 'cookies':
				return [{ label: 'Cookies', pathByLocale: { ca: '/cookies/', es: '/es/cookies/', en: '/en/cookies/' } }];
			default:
				return [{ label: 'Botiga', pathByLocale: { ca: '/botiga/', es: '/es/tienda/', en: '/en/shop/' } }];
		}
	}, [selectedKey]);

	const handleSelectField = (fieldKey: string) => {
		setActiveField(fieldKey);
		if (viewMode === 'preview') setViewMode('edit');
		focusPageField(fieldKey, setLocale);
	};

	const saving =
		savePageMutation.isPending || savePageDraftMutation.isPending || discardDraftMutation.isPending;

	const handleSaveDraft = async () => {
		if (!draft) return;
		setBanner(null);
		try {
			await savePageDraftMutation.mutateAsync({ key: selectedKey, content: draft });
			setBanner({ text: `Esborrany de «${PAGE_LABELS[selectedKey]}» desat.`, tone: 'ok' });
		} catch (err) {
			setBanner({ text: err instanceof Error ? err.message : 'Error desant l’esborrany.', tone: 'error' });
		}
	};

	const handleDiscardDraft = async () => {
		setBanner(null);
		try {
			await discardDraftMutation.mutateAsync(selectedKey);
			clearOverride(selectedKey);
			setBanner({ text: `Esborrany de «${PAGE_LABELS[selectedKey]}» descartat.`, tone: 'ok' });
		} catch (err) {
			setBanner({ text: err instanceof Error ? err.message : 'Error descartant l’esborrany.', tone: 'error' });
		}
	};

	const handleSave = async (event: React.FormEvent) => {
		event.preventDefault();
		if (!draft) return;
		setBanner(null);
		try {
			await savePageMutation.mutateAsync({ key: selectedKey, content: draft });
			clearOverride(selectedKey);
			setBanner({ text: `«${PAGE_LABELS[selectedKey]}» desat i publicat.`, tone: 'ok' });
		} catch (err) {
			setBanner({ text: err instanceof Error ? err.message : 'Error desant el contingut.', tone: 'error' });
		}
	};

	const loadError = pagesQuery.error instanceof Error ? pagesQuery.error.message : null;
	const activeBanner = banner ?? (loadError ? { text: loadError, tone: 'error' as const } : null);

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

			{activeBanner && <p className="status-banner" data-tone={activeBanner.tone} role="status">{activeBanner.text}</p>}

			{pages[selectedKey]?.draft && (
				<div className="status-banner" data-tone="warn" role="status" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
					<span>Hi ha un esborrany desat des de l’editor visual sense publicar.</span>
					<div className="admin-actions-bar">
						<button
							type="button"
							className="btn"
							onClick={() => {
								if (pages[selectedKey]?.draft) {
									setDraft(clone(pages[selectedKey]!.draft));
									setBanner({ text: 'Esborrany carregat al formulari.', tone: 'ok' });
								}
							}}
						>
							Carregar esborrany
						</button>
						<button type="button" className="btn btn-quiet" disabled={saving} onClick={() => void handleDiscardDraft()}>
							Descartar esborrany
						</button>
					</div>
				</div>
			)}

			{loading || !draft ? (
				<p className="field-hint">Carregant contingut…</p>
			) : (
				<div className="stack-md">
					{selectedKey !== 'studio' && (
						<div className="admin-actions-bar" style={{ justifyContent: 'flex-end' }}>
							<div className="admin-pills" role="group" aria-label="Mode de vista">
								{isWide && (
									<button type="button" className="pill-btn" aria-pressed={viewMode === 'split'} onClick={() => setViewMode('split')}>
										Dividit
									</button>
								)}
								<button type="button" className="pill-btn" aria-pressed={viewMode === 'edit'} onClick={() => setViewMode('edit')}>
									Formulari
								</button>
								<button type="button" className="pill-btn" aria-pressed={viewMode === 'preview'} onClick={() => setViewMode('preview')}>
									Previsualització
								</button>
							</div>
						</div>
					)}

					<div className={selectedKey !== 'studio' && viewMode === 'split' ? 'workspace-split' : 'stack-lg'}>
						{(selectedKey === 'studio' || viewMode !== 'preview') && (
							<div className={selectedKey !== 'studio' && viewMode === 'split' ? 'stack-lg' : 'editor-layout'}>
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
											locale={locale}
											value={(draft as Record<Locale, HomeContent>)[locale]}
											onChange={(next) => setDraft({ ...(draft as Record<Locale, HomeContent>), [locale]: next })}
										/>
									)}
									{selectedKey === 'about' && (
										<AboutFields
											locale={locale}
											value={(draft as Record<Locale, AboutContent>)[locale]}
											onChange={(next) => setDraft({ ...(draft as Record<Locale, AboutContent>), [locale]: next })}
										/>
									)}
									{selectedKey === 'legal' && (
										<LegalFields
											locale={locale}
											value={(draft as Record<Locale, LegalContent>)[locale]}
											onChange={(next) => setDraft({ ...(draft as Record<Locale, LegalContent>), [locale]: next })}
										/>
									)}
									{selectedKey === 'cookies' && (
										<CookiesFields
											locale={locale}
											value={(draft as Record<Locale, CookiesContent>)[locale]}
											onChange={(next) => setDraft({ ...(draft as Record<Locale, CookiesContent>), [locale]: next })}
										/>
									)}

									<div className="admin-actions-bar" style={{ justifyContent: 'flex-end' }}>
										<button type="button" className="btn" disabled={saving} onClick={() => void handleSaveDraft()}>
											Desar esborrany
										</button>
										<button type="submit" className="btn btn-primary" disabled={saving}>
											{saving ? 'Desant…' : 'Publicar canvis'}
										</button>
									</div>
								</form>

								<aside className="stack-lg">
									{seoReport && (
										<SeoAuditPanel
											report={seoReport}
											onFocusField={handleSelectField}
										/>
									)}
									{selectedKey === 'studio' && <DictionaryManager />}
									<RevisionHistory
										key={selectedKey}
										entityType="page"
										entityId={selectedKey}
										onReverted={async () => {
											clearOverride(selectedKey);
											await queryClient.invalidateQueries({ queryKey: adminQueryKeys.pages() });
											setBanner({ text: 'Versió restaurada.', tone: 'ok' });
										}}
									/>
								</aside>
							</div>
						)}

						{selectedKey !== 'studio' && viewMode !== 'edit' && (
							<aside className={viewMode === 'split' ? 'workspace-preview-sticky' : ''}>
								<LivePreviewPane
									snapshot={previewSnapshot}
									routeOptions={routeOptions}
									locale={locale}
									onChangeLocale={setLocale}
									activeField={activeField}
									onSelectField={handleSelectField}
								/>
							</aside>
						)}
					</div>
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
		<label className="field" data-field-key={fieldKey}>
			<span className="field-label">{label}</span>
			{multiline ? (
				<textarea rows={3} spellCheck={false} value={value} onChange={(e) => onChange(e.target.value)} />
			) : (
				<input type={type} spellCheck={false} value={value} onChange={(e) => onChange(e.target.value)} />
			)}
		</label>
	);
}

function DictionaryManager() {
	const { terms, addTerm, removeTerm } = useDictionary();
	const [newTerm, setNewTerm] = useState('');
	const [newLocale, setNewLocale] = useState<'all' | Locale>('all');
	const [busy, setBusy] = useState(false);

	const submit = async () => {
		const clean = newTerm.trim();
		if (!clean || busy) return;
		setBusy(true);
		try {
			await addTerm(clean, newLocale);
			setNewTerm('');
		} finally {
			setBusy(false);
		}
	};

	return (
		<section className="admin-card stack-sm" aria-label="Diccionari del taller">
			<strong>Diccionari del taller ({terms.length})</strong>
			<p className="field-hint">Termes propis de ceràmica i noms que el corrector no marcarà mai com a error.</p>
			<div className="dict-add-row">
				<input
					type="text"
					spellCheck={false}
					placeholder="Nou terme (p. ex. RakuNou)"
					value={newTerm}
					onChange={(e) => setNewTerm(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === 'Enter') {
							e.preventDefault();
							void submit();
						}
					}}
				/>
				<select aria-label="Idioma del terme" value={newLocale} onChange={(e) => setNewLocale(e.target.value as 'all' | Locale)}>
					<option value="all">Tots</option>
					<option value="ca">CA</option>
					<option value="es">ES</option>
					<option value="en">EN</option>
				</select>
				<button type="button" className="btn" disabled={busy || !newTerm.trim()} onClick={() => void submit()}>
					Afegir terme
				</button>
			</div>
			<ul className="dict-chip-list">
				{terms.map((entry) => (
					<li key={entry.term} className="dict-chip">
						<span>{entry.term}</span>
						<span className="dict-chip-loc">{entry.locale.toUpperCase()}</span>
						{entry.createdBy !== 'seed' && (
							<button
								type="button"
								className="dict-chip-del"
								aria-label={`Eliminar terme ${entry.term}`}
								onClick={() => void removeTerm(entry.term)}
							>
								×
							</button>
						)}
					</li>
				))}
			</ul>
		</section>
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
	);
}

function HomeFields({ locale, value, onChange }: { locale: Locale; value: HomeContent; onChange: (next: HomeContent) => void }) {
	return (
		<div className="stack-md">
			<div className="grid-2">
				<TextField locale={locale} fieldKey="eyebrow" label="Subtítol superior (eyebrow)" value={value.eyebrow} onChange={(eyebrow) => onChange({ ...value, eyebrow })} />
				<TextField locale={locale} fieldKey="exploreCta" label="Botó principal" value={value.exploreCta} onChange={(exploreCta) => onChange({ ...value, exploreCta })} />
			</div>
			<TextField locale={locale} fieldKey="title" label="Títol de portada (salt de línia opcional)" multiline value={value.title} onChange={(title) => onChange({ ...value, title })} />
			<TextField locale={locale} fieldKey="description" label="Descripció de portada" multiline value={value.description} onChange={(description) => onChange({ ...value, description })} />
			<div className="grid-2">
				<TextField locale={locale} fieldKey="galleryTitle" label="Títol Galeria" value={value.galleryTitle} onChange={(galleryTitle) => onChange({ ...value, galleryTitle })} />
				<TextField locale={locale} fieldKey="galleryDescription" label="Descripció Galeria" value={value.galleryDescription} onChange={(galleryDescription) => onChange({ ...value, galleryDescription })} />
				<TextField locale={locale} fieldKey="shopTitle" label="Títol Botiga" value={value.shopTitle} onChange={(shopTitle) => onChange({ ...value, shopTitle })} />
				<TextField locale={locale} fieldKey="shopDescription" label="Descripció Botiga" value={value.shopDescription} onChange={(shopDescription) => onChange({ ...value, shopDescription })} />
			</div>
			<div className="grid-3">
				<TextField locale={locale} fieldKey="exhibitionsEyebrow" label="Etiqueta Exposicions" value={value.exhibitionsEyebrow} onChange={(exhibitionsEyebrow) => onChange({ ...value, exhibitionsEyebrow })} />
				<TextField locale={locale} fieldKey="exhibitionsTitle" label="Títol Exposicions" value={value.exhibitionsTitle} onChange={(exhibitionsTitle) => onChange({ ...value, exhibitionsTitle })} />
				<TextField locale={locale} fieldKey="exhibitionsDescription" label="Descripció Exposicions" value={value.exhibitionsDescription} onChange={(exhibitionsDescription) => onChange({ ...value, exhibitionsDescription })} />
			</div>
		</div>
	);
}

function AboutFields({ locale, value, onChange }: { locale: Locale; value: AboutContent; onChange: (next: AboutContent) => void }) {
	return (
		<div className="stack-md">
			<div className="grid-2">
				<TextField locale={locale} fieldKey="eyebrow" label="Etiqueta (eyebrow)" value={value.eyebrow} onChange={(eyebrow) => onChange({ ...value, eyebrow })} />
				<TextField locale={locale} fieldKey="title" label="Títol" value={value.title} onChange={(title) => onChange({ ...value, title })} />
			</div>
			<TextField locale={locale} fieldKey="lead" label="Introducció (lead)" multiline value={value.lead} onChange={(lead) => onChange({ ...value, lead })} />
			{(['s1', 's4', 's5'] as const).map((k) => (
				<div key={k} className="grid-2">
					<TextField locale={locale} fieldKey={`${k}.title`} label={`${k.toUpperCase()} · Títol`} value={value[k].title} onChange={(t) => onChange({ ...value, [k]: { ...value[k], title: t } })} />
					<TextField locale={locale} fieldKey={`${k}.body`} label={`${k.toUpperCase()} · Text`} multiline value={value[k].body} onChange={(b) => onChange({ ...value, [k]: { ...value[k], body: b } })} />
				</div>
			))}
			{(['s2', 's3'] as const).map((k) => (
				<div key={k} className="admin-card stack-sm" style={{ background: 'var(--paper)' }}>
					<TextField locale={locale} fieldKey={`${k}.title`} label={`${k.toUpperCase()} · Títol`} value={value[k].title} onChange={(t) => onChange({ ...value, [k]: { ...value[k], title: t } })} />
					<TextField locale={locale} fieldKey={`${k}.body`} label={`${k.toUpperCase()} · Text abans de l’enllaç`} value={value[k].body} onChange={(b) => onChange({ ...value, [k]: { ...value[k], body: b } })} />
					<div className="grid-2">
						<TextField locale={locale} label="Etiqueta enllaç" value={value[k].link.label} onChange={(l) => onChange({ ...value, [k]: { ...value[k], link: { ...value[k].link, label: l } } })} />
						<TextField label="URL enllaç" type="url" value={value[k].link.url} onChange={(u) => onChange({ ...value, [k]: { ...value[k], link: { ...value[k].link, url: u } } })} />
					</div>
					<TextField locale={locale} label="Text després de l’enllaç" value={value[k].after} onChange={(a) => onChange({ ...value, [k]: { ...value[k], after: a } })} />
				</div>
			))}
		</div>
	);
}

function LegalFields({ locale, value, onChange }: { locale: Locale; value: LegalContent; onChange: (next: LegalContent) => void }) {
	return (
		<div className="stack-md">
			<div className="grid-3">
				<TextField locale={locale} fieldKey="eyebrow" label="Etiqueta" value={value.eyebrow} onChange={(eyebrow) => onChange({ ...value, eyebrow })} />
				<TextField locale={locale} fieldKey="title" label="Títol" value={value.title} onChange={(title) => onChange({ ...value, title })} />
				<TextField fieldKey="updated" label="Data d’actualització" value={value.updated} onChange={(updated) => onChange({ ...value, updated })} />
			</div>
			<TextField locale={locale} fieldKey="lead" label="Introducció" multiline value={value.lead} onChange={(lead) => onChange({ ...value, lead })} />
			{(['s2', 's3', 's5', 's6'] as const).map((k) => (
				<div key={k} className="stack-sm">
					<TextField locale={locale} fieldKey={`${k}.title`} label={`${k.toUpperCase()} · Títol`} value={value[k].title} onChange={(t) => onChange({ ...value, [k]: { ...value[k], title: t } })} />
					<TextField locale={locale} fieldKey={`${k}.body`} label={`${k.toUpperCase()} · Text`} multiline value={value[k].body} onChange={(b) => onChange({ ...value, [k]: { ...value[k], body: b } })} />
				</div>
			))}
			<div className="stack-sm">
				<TextField locale={locale} fieldKey="s4.title" label="S4 · Títol" value={value.s4.title} onChange={(t) => onChange({ ...value, s4: { ...value.s4, title: t } })} />
				<TextField locale={locale} fieldKey="s4.body" label="S4 · Text" multiline value={value.s4.body} onChange={(b) => onChange({ ...value, s4: { ...value.s4, body: b } })} />
				<TextField locale={locale} label="S4 · Enllaç política de cookies" value={value.s4.linkLabel} onChange={(l) => onChange({ ...value, s4: { ...value.s4, linkLabel: l } })} />
			</div>
		</div>
	);
}

function CookiesFields({ locale, value, onChange }: { locale: Locale; value: CookiesContent; onChange: (next: CookiesContent) => void }) {
	return (
		<div className="stack-md">
			<div className="grid-3">
				<TextField locale={locale} fieldKey="eyebrow" label="Etiqueta" value={value.eyebrow} onChange={(eyebrow) => onChange({ ...value, eyebrow })} />
				<TextField locale={locale} fieldKey="title" label="Títol" value={value.title} onChange={(title) => onChange({ ...value, title })} />
				<TextField fieldKey="updated" label="Data d’actualització" value={value.updated} onChange={(updated) => onChange({ ...value, updated })} />
			</div>
			<TextField locale={locale} fieldKey="lead" label="Introducció" multiline value={value.lead} onChange={(lead) => onChange({ ...value, lead })} />
			{(['s1', 's2', 's3', 's4', 's5'] as const).map((k) => (
				<div key={k} className="stack-sm">
					<TextField locale={locale} fieldKey={`${k}.title`} label={`${k.toUpperCase()} · Títol`} value={value[k].title} onChange={(t) => onChange({ ...value, [k]: { ...value[k], title: t } })} />
					<TextField locale={locale} fieldKey={`${k}.body`} label={`${k.toUpperCase()} · Text`} multiline value={value[k].body} onChange={(b) => onChange({ ...value, [k]: { ...value[k], body: b } })} />
				</div>
			))}
		</div>
	);
}
