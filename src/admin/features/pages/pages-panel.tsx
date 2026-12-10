import React, { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AboutContent, CookiesContent, HomeContent, LegalContent, SiteSnapshot, StudioSettings } from '@/lib/content';
import type { Locale } from '@/i18n';
import type { AdminPageKey } from '../../lib/api';
import { LOCALE_NAMES, LOCALES } from '../../lib/constants';
import { focusFieldByKey } from '../../lib/dom';
import { useAdminSnapshot } from '../../lib/use-admin-snapshot';
import { useWorkspaceViewMode } from '../../lib/use-workspace-view-mode';
import { adminQueryKeys } from '../../queries/client';
import {
	useDiscardPageDraftMutation,
	usePagesQuery,
	useSavePageDraftMutation,
	useSavePageMutation,
} from '../../queries/cms';
import { LivePreviewPane, type PreviewRouteOption } from '../../shared/preview/live-preview-pane';
import { RevisionHistory } from '../../shared/revision-history';
import { analyzeEditorialPageSeo } from '../../shared/seo/seo-analyzer';
import { SeoAuditPanel } from '../../shared/seo/seo-audit-panel';
import { DictionaryManager } from '../../shared/spellcheck/dictionary-manager';
import { Alert } from '../../ui/alert';
import { Button } from '../../ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '../../ui/card';
import { SegmentedControl, SegmentedOption } from '../../ui/segmented-control';
import { Skeleton } from '../../ui/skeleton';
import { ViewModeSwitch } from '../../ui/view-mode-switch';
import { AboutFields } from './about-fields';
import { CookiesFields } from './cookies-fields';
import { HomeFields } from './home-fields';
import { LegalFields } from './legal-fields';
import { StudioFields } from './studio-fields';

const PAGE_LABELS: Record<AdminPageKey, string> = {
	home: 'Portada i seccions',
	about: 'Sobre Zara',
	legal: 'Avís legal',
	cookies: 'Política de cookies',
	studio: 'Estudi i botiga',
};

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
		focusFieldByKey(fieldKey, setLocale);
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
		<div className="space-y-6">
			<div className="flex flex-wrap items-end justify-between gap-4">
				<div className="space-y-1">
					<h1 className="font-display text-3xl sm:text-4xl font-normal tracking-tight text-foreground m-0">
						Textos i Estudi
					</h1>
					<p className="text-sm text-muted-foreground m-0">
						Edita les pàgines editorials i la configuració pública en català, castellà i anglès.
					</p>
				</div>
				<SegmentedControl aria-label="Pàgina editorial">
					{(Object.keys(PAGE_LABELS) as AdminPageKey[]).map((key) => (
						<SegmentedOption key={key} active={selectedKey === key} onClick={() => selectPage(key)}>
							{PAGE_LABELS[key]}
						</SegmentedOption>
					))}
				</SegmentedControl>
			</div>

			{activeBanner && <Alert tone={activeBanner.tone}>{activeBanner.text}</Alert>}

			{pages[selectedKey]?.draft && (
				<Alert tone="warn">
					<div className="flex flex-wrap items-center justify-between gap-3 w-full">
						<span>Hi ha un esborrany desat des de l’editor visual sense publicar.</span>
						<div className="flex flex-wrap items-center gap-2">
							<Button
								variant="outline"
								size="sm"
								onClick={() => {
									if (pages[selectedKey]?.draft) {
										setDraft(structuredClone(pages[selectedKey]!.draft));
										setBanner({ text: 'Esborrany carregat al formulari.', tone: 'ok' });
									}
								}}
							>
								Carregar esborrany
							</Button>
							<Button variant="ghost" size="sm" disabled={saving} onClick={() => void handleDiscardDraft()}>
								Descartar esborrany
							</Button>
						</div>
					</div>
				</Alert>
			)}

			{loading || !draft ? (
				<Card className="p-6 space-y-4">
					<Skeleton className="h-7 w-48" />
					<Skeleton className="h-10 w-full" />
					<Skeleton className="h-24 w-full" />
				</Card>
			) : (
				<div className="space-y-4">
					{selectedKey !== 'studio' && (
						<div className="flex justify-end">
							<ViewModeSwitch isWide={isWide} viewMode={viewMode} onChange={setViewMode} />
						</div>
					)}

					<div className={selectedKey !== 'studio' && viewMode === 'split' ? 'workspace-split grid gap-6 items-start xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]' : 'space-y-6'}>
						{(selectedKey === 'studio' || viewMode !== 'preview') && (
							<div className={selectedKey !== 'studio' && viewMode === 'split' ? 'space-y-6' : 'grid grid-cols-1 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)] gap-6 items-start'}>
								<form onSubmit={handleSave}>
									<Card>
										<CardHeader className="items-center">
											<CardTitle>{PAGE_LABELS[selectedKey]}</CardTitle>
											{selectedKey !== 'studio' && (
												<SegmentedControl aria-label="Idioma de l'edició">
													{LOCALES.map((code) => (
														<SegmentedOption key={code} active={locale === code} onClick={() => setLocale(code)}>
															{LOCALE_NAMES[code]}
														</SegmentedOption>
													))}
												</SegmentedControl>
											)}
										</CardHeader>
										<CardContent>
											{selectedKey === 'studio' && <StudioFields value={draft as StudioSettings} onChange={setDraft} />}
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
										</CardContent>
										<CardFooter>
											<Button variant="outline" disabled={saving} onClick={() => void handleSaveDraft()}>
												Desar esborrany
											</Button>
											<Button type="submit" variant="default" disabled={saving}>
												{saving ? 'Desant…' : 'Publicar canvis'}
											</Button>
										</CardFooter>
									</Card>
								</form>

								<aside className="space-y-6">
									{seoReport && <SeoAuditPanel report={seoReport} onFocusField={handleSelectField} />}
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
