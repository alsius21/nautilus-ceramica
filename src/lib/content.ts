import { createContext, createElement, useContext, type ReactNode } from 'react';
import type { Locale } from '@/i18n';
import worksData from '@/content/works.json';
import exhibitionsData from '@/content/exhibitions.json';
import aboutData from '@/content/about.json';
import legalData from '@/content/legal.json';
import cookiesData from '@/content/cookies.json';
import homeData from '@/content/home.json';
import studioData from '@/content/studio.json';
import { PIECE_CATEGORIES, PIECE_SIZES, type PieceCategory, type PieceSize } from '@/lib/shop-discovery';

/**
 * Capa de contingut — l'únic punt d'accés a les dades editorials.
 *
 * En build estàtic llegeix els JSON de `src/content/`; en producció amb D1/R2
 * el Worker injecta un `SiteSnapshot` sencer al renderitzat SSR i al context React.
 */

export type ShopStatus = 'available' | 'reserved' | 'sold' | 'made_to_order' | 'inquiry';
export type ContentLifecycleStatus = 'draft' | 'published' | 'archived';
export type FeaturedSlot = 'primary' | 'secondary';

export type LocalizedText = Record<Locale, string>;

export type ContentImageVariant = {
	width: number;
	height: number;
	r2Key: string;
	bytes?: number;
};

export type ContentImage = {
	/** Ruta relativa sense extensió (per ex. `works/<id>/<nom>` o `exhibitions/<nom>`). */
	file: string;
	alt: LocalizedText;
	width?: number;
	height?: number;
	smallWidth?: number;
	source?: 'static' | 'r2';
	r2Key?: string;
	smallR2Key?: string;
	ogR2Key?: string;
	variants?: ContentImageVariant[];
	sha256?: string;
};

export type ImageUrlTarget =
	| { kind: 'full' }
	| { kind: 'small' }
	| { kind: 'variant'; variant: ContentImageVariant };

export type ImageUrlResolver = (image: ContentImage, target: ImageUrlTarget) => string | undefined;

export type ShopInfo = {
	available: boolean;
	status: ShopStatus;
	/** Preu en euros (enter). Absent = "A consultar". */
	price?: number;
	dimensions?: string;
	stripePriceId?: string;
};

export type WorkContent = {
	id: string;
	slugs: LocalizedText;
	title: LocalizedText;
	description: LocalizedText;
	meta: LocalizedText;
	made: 'hoji' | 'llotja';
	status?: ContentLifecycleStatus;
	sortOrder?: number;
	showInGallery?: boolean;
	featuredSlot?: FeaturedSlot;
	category?: PieceCategory;
	size?: PieceSize;
	/** Comma-separated discovery tags, translated per locale. */
	tags?: LocalizedText;
	/** Data de fabricació (AAAA-MM-DD), opcional. */
	madeAt?: string;
	/** Data d'alta al catàleg (ISO), opcional. */
	addedAt?: string;
	/** Data de l'última edició (ISO), opcional. */
	updatedAt?: string;
	images: ContentImage[];
	shop: ShopInfo;
};

export type ExhibitionContent = {
	slug: string;
	url?: string;
	status?: ContentLifecycleStatus;
	sortOrder?: number;
	venue: LocalizedText;
	title: LocalizedText;
	description: LocalizedText;
	meta: LocalizedText;
	images: ContentImage[];
};

export type AboutPlainSection = { title: string; body: string };

export type AboutLinkSection = {
	title: string;
	body: string;
	link: { label: string; url: string };
	after: string;
};

export type AboutContent = {
	eyebrow: string;
	title: string;
	lead: string;
	s1: AboutPlainSection;
	s2: AboutLinkSection;
	s3: AboutLinkSection;
	s4: AboutPlainSection;
	s5: AboutPlainSection;
};

export type PageSection = { title: string; body: string };

export type LegalContent = {
	eyebrow: string;
	title: string;
	lead: string;
	s2: PageSection;
	s3: PageSection;
	s4: PageSection & { linkLabel: string };
	s5: PageSection;
	s6: PageSection;
	updated: string;
};

export type CookiesContent = {
	eyebrow: string;
	title: string;
	lead: string;
	s1: PageSection;
	s2: PageSection;
	s3: PageSection;
	s4: PageSection;
	s5: PageSection;
	updated: string;
};

export type HomeContent = {
	eyebrow: string;
	title: string;
	description: string;
	exploreCta: string;
	galleryTitle: string;
	galleryDescription: string;
	shopTitle: string;
	shopDescription: string;
	exhibitionsEyebrow: string;
	exhibitionsTitle: string;
	exhibitionsDescription: string;
};

export type StudioSettings = {
	brandName: string;
	contactEmail: string;
	instagramUrl: string;
	shopEnabled: boolean;
	shopDisabledTitle: LocalizedText;
	shopDisabledDescription: LocalizedText;
};

export type SiteSnapshot = {
	version: number;
	works: WorkContent[];
	exhibitions: ExhibitionContent[];
	about: Record<Locale, AboutContent>;
	legal: Record<Locale, LegalContent>;
	cookies: Record<Locale, CookiesContent>;
	home: Record<Locale, HomeContent>;
	studio: StudioSettings;
};

const LOCALES: Locale[] = ['ca', 'es', 'en'];
const SHOP_STATUSES: ShopStatus[] = ['available', 'reserved', 'sold', 'made_to_order', 'inquiry'];
const LIFECYCLE_STATUSES: ContentLifecycleStatus[] = ['draft', 'published', 'archived'];

function fail(msg: string): never {
	throw new Error(`[content] ${msg}`);
}

function checkString(value: unknown, path: string): asserts value is string {
	if (typeof value !== 'string') fail(`«${path}» ha de ser text`);
}

function checkNonEmptyString(value: unknown, path: string): asserts value is string {
	if (typeof value !== 'string' || value.trim() === '') fail(`falta text a «${path}»`);
}

function checkText(value: unknown, path: string): asserts value is LocalizedText {
	for (const locale of LOCALES) {
		const text = (value as Record<string, unknown> | null)?.[locale];
		if (typeof text !== 'string' || text.trim() === '') {
			fail(`falta text a «${path}.${locale}» (cal ca/es/en no buits)`);
		}
	}
}

function checkImage(image: unknown, path: string): asserts image is ContentImage {
	if (!image || typeof image !== 'object') fail(`falta «${path}»`);
	const img = image as ContentImage;
	const file = img.file;
	if (typeof file !== 'string' || file.trim() === '') fail(`falta «${path}.file»`);
	if (file.includes('..') || file.startsWith('/')) {
		fail(`«${path}.file» no pot contenir «..» ni començar per «/» («${file}»)`);
	}
	if (file.startsWith('instagram/')) {
		fail(`«${path}.file» apunta a instagram/, que no és publicable («${file}»)`);
	}
	if (!file.startsWith('works/') && !file.startsWith('exhibitions/')) {
		fail(`«${path}.file» ha de començar per «works/» o «exhibitions/» («${file}»)`);
	}
	if (img.width !== undefined && (!Number.isInteger(img.width) || img.width <= 0)) {
		fail(`«${path}.width» ha de ser un enter positiu`);
	}
	if (img.height !== undefined && (!Number.isInteger(img.height) || img.height <= 0)) {
		fail(`«${path}.height» ha de ser un enter positiu`);
	}
	if (img.smallWidth !== undefined && (!Number.isInteger(img.smallWidth) || img.smallWidth <= 0)) {
		fail(`«${path}.smallWidth» ha de ser un enter positiu`);
	}
	if (img.variants !== undefined) {
		if (!Array.isArray(img.variants)) fail(`«${path}.variants» ha de ser una llista`);
		img.variants.forEach((variant, i) => {
			if (!variant || typeof variant !== 'object') fail(`falta «${path}.variants[${i}]»`);
			if (!Number.isInteger(variant.width) || variant.width <= 0) {
				fail(`«${path}.variants[${i}].width» ha de ser un enter positiu`);
			}
			if (!Number.isInteger(variant.height) || variant.height <= 0) {
				fail(`«${path}.variants[${i}].height» ha de ser un enter positiu`);
			}
			if (typeof variant.r2Key !== 'string' || variant.r2Key.trim() === '') {
				fail(`falta «${path}.variants[${i}].r2Key»`);
			}
		});
	}
	checkText(img.alt, `${path}.alt`);
}

function checkShop(shop: unknown, path: string): asserts shop is ShopInfo {
	const s = shop as ShopInfo | null;
	if (typeof s?.available !== 'boolean') fail(`«${path}.available» ha de ser booleà`);
	if (!SHOP_STATUSES.includes(s.status)) {
		fail(`«${path}.status» invàlid («${s?.status}»); valors: ${SHOP_STATUSES.join(', ')}`);
	}
	if (s.price !== undefined && (!Number.isInteger(s.price) || s.price < 0)) {
		fail(`«${path}.price» ha de ser un enter ≥ 0`);
	}
}

function checkDiscovery(work: WorkContent, path: string): void {
	if (work.category !== undefined && !PIECE_CATEGORIES.includes(work.category)) {
		fail(`${path}.category invàlida`);
	}
	if (work.size !== undefined && !PIECE_SIZES.includes(work.size)) {
		fail(`${path}.size invàlida`);
	}
	if (work.tags !== undefined) {
		checkText(work.tags, `${path}.tags`);
		for (const locale of LOCALES) {
			if (work.tags[locale].split(',').some((tag) => tag.trim() === '')) {
				fail(`${path}.tags.${locale} ha de contenir etiquetes separades per comes sense buits`);
			}
		}
	}
}

function loadWorks(raw: unknown): WorkContent[] {
	if (!Array.isArray(raw)) fail('works.json ha de ser una llista');
	const ids = new Set<string>();
	const slugs = new Set<string>();
	const featuredSlots = new Set<string>();
	return raw.map((entry, index) => {
		const work = entry as WorkContent;
		const path = `works[${index}]${work?.id ? ` (${work.id})` : ''}`;
		if (typeof work?.id !== 'string' || work.id.trim() === '') fail(`${path}: falta «id»`);
		if (ids.has(work.id)) fail(`«id» duplicat: ${work.id}`);
		ids.add(work.id);
		if (work.status !== undefined && !LIFECYCLE_STATUSES.includes(work.status)) {
			fail(`${path}.status invàlid`);
		}
		if (work.featuredSlot !== undefined) {
			if (work.featuredSlot !== 'primary' && work.featuredSlot !== 'secondary') {
				fail(`${path}.featuredSlot invàlid`);
			}
			if (featuredSlots.has(work.featuredSlot)) {
				fail(`featuredSlot duplicat: ${work.featuredSlot}`);
			}
			featuredSlots.add(work.featuredSlot);
		}
		checkText(work.slugs, `${path}.slugs`);
		for (const locale of LOCALES) {
			const key = `${locale}:${work.slugs[locale]}`;
			if (slugs.has(key)) fail(`slug duplicat «${work.slugs[locale]}» a ${locale}`);
			slugs.add(key);
		}
		checkText(work.title, `${path}.title`);
		checkText(work.description, `${path}.description`);
		checkText(work.meta, `${path}.meta`);
		if (work.made !== 'hoji' && work.made !== 'llotja') {
			fail(`${path}.made ha de ser «hoji» o «llotja»`);
		}
		checkDiscovery(work, path);
		for (const key of ['madeAt', 'addedAt', 'updatedAt'] as const) {
			const value = (work as Record<string, unknown>)[key];
			if (value !== undefined && typeof value !== 'string') fail(`${path}.${key} ha de ser text`);
		}
		if (!Array.isArray(work.images) || work.images.length === 0) {
			fail(`${path}: cal almenys una imatge`);
		}
		work.images.forEach((image, i) => checkImage(image, `${path}.images[${i}]`));
		checkShop(work.shop, `${path}.shop`);
		return { status: 'published', sortOrder: index, showInGallery: work.showInGallery ?? true, ...work };
	});
}

function loadExhibitions(raw: unknown): ExhibitionContent[] {
	if (!Array.isArray(raw)) fail('exhibitions.json ha de ser una llista');
	const slugs = new Set<string>();
	return raw.map((entry, index) => {
		const exhibition = entry as ExhibitionContent;
		const path = `exhibitions[${index}]${exhibition?.slug ? ` (${exhibition.slug})` : ''}`;
		if (typeof exhibition?.slug !== 'string' || exhibition.slug.trim() === '') {
			fail(`${path}: falta «slug»`);
		}
		if (slugs.has(exhibition.slug)) fail(`«slug» duplicat: ${exhibition.slug}`);
		slugs.add(exhibition.slug);
		if (exhibition.status !== undefined && !LIFECYCLE_STATUSES.includes(exhibition.status)) {
			fail(`${path}.status invàlid`);
		}
		checkText(exhibition.venue, `${path}.venue`);
		checkText(exhibition.title, `${path}.title`);
		checkText(exhibition.description, `${path}.description`);
		checkText(exhibition.meta, `${path}.meta`);
		if (!Array.isArray(exhibition.images) || exhibition.images.length === 0) {
			fail(`${path}: cal almenys una imatge`);
		}
		exhibition.images.forEach((image, i) => checkImage(image, `${path}.images[${i}]`));
		return { status: 'published', sortOrder: index, ...exhibition };
	});
}

function loadAbout(raw: unknown): Record<Locale, AboutContent> {
	for (const locale of LOCALES) {
		const entry = (raw as Record<string, unknown> | null)?.[locale] as AboutContent | undefined;
		if (!entry || typeof entry.title !== 'string' || typeof entry.lead !== 'string') {
			fail(`about.json: falta l'entrada «${locale}» (title/lead/sections)`);
		}
		for (const key of ['s1', 's2', 's3', 's4', 's5'] as const) {
			const section = entry[key];
			if (!section || typeof section.title !== 'string' || typeof section.body !== 'string') {
				fail(`about.json: falta «${locale}.${key}» (title/body)`);
			}
		}
	}
	return raw as Record<Locale, AboutContent>;
}

function checkSections(entry: Record<string, unknown>, locale: string, keys: readonly string[], file: string): void {
	for (const key of keys) {
		const section = entry[key] as PageSection | undefined;
		if (!section || typeof section.title !== 'string' || typeof section.body !== 'string') {
			fail(`${file}: falta «${locale}.${key}» (title/body)`);
		}
	}
}

function loadLegal(raw: unknown): Record<Locale, LegalContent> {
	for (const locale of LOCALES) {
		const entry = (raw as Record<string, unknown> | null)?.[locale] as LegalContent | undefined;
		if (!entry || typeof entry.title !== 'string' || typeof entry.lead !== 'string') {
			fail(`legal.json: falta l'entrada «${locale}» (title/lead/sections)`);
		}
		checkSections(entry as unknown as Record<string, unknown>, locale, ['s2', 's3', 's4', 's5', 's6'], 'legal.json');
		checkString(entry.s4?.linkLabel, `${locale}.s4.linkLabel`);
		checkString(entry.updated, `${locale}.updated`);
	}
	return raw as Record<Locale, LegalContent>;
}

function loadCookies(raw: unknown): Record<Locale, CookiesContent> {
	for (const locale of LOCALES) {
		const entry = (raw as Record<string, unknown> | null)?.[locale] as CookiesContent | undefined;
		if (!entry || typeof entry.title !== 'string' || typeof entry.lead !== 'string') {
			fail(`cookies.json: falta l'entrada «${locale}» (title/lead/sections)`);
		}
		checkSections(entry as unknown as Record<string, unknown>, locale, ['s1', 's2', 's3', 's4', 's5'], 'cookies.json');
		checkString(entry.updated, `${locale}.updated`);
	}
	return raw as Record<Locale, CookiesContent>;
}

function loadHome(raw: unknown): Record<Locale, HomeContent> {
	for (const locale of LOCALES) {
		const entry = (raw as Record<string, unknown> | null)?.[locale] as HomeContent | undefined;
		if (!entry) fail(`home.json: falta l'entrada «${locale}»`);
		for (const key of [
			'eyebrow',
			'title',
			'description',
			'exploreCta',
			'galleryTitle',
			'galleryDescription',
			'shopTitle',
			'shopDescription',
			'exhibitionsEyebrow',
			'exhibitionsTitle',
			'exhibitionsDescription',
		] as const) {
			checkNonEmptyString(entry[key], `home.${locale}.${key}`);
		}
	}
	return raw as Record<Locale, HomeContent>;
}

function loadStudio(raw: unknown): StudioSettings {
	const studio = raw as StudioSettings | null;
	if (!studio) fail('studio.json buit');
	checkNonEmptyString(studio.brandName, 'studio.brandName');
	checkNonEmptyString(studio.contactEmail, 'studio.contactEmail');
	checkNonEmptyString(studio.instagramUrl, 'studio.instagramUrl');
	if (typeof studio.shopEnabled !== 'boolean') fail('studio.shopEnabled ha de ser booleà');
	checkText(studio.shopDisabledTitle, 'studio.shopDisabledTitle');
	checkText(studio.shopDisabledDescription, 'studio.shopDisabledDescription');
	return studio;
}

function loadLocal(): SiteSnapshot {
	return {
		version: 1,
		works: loadWorks(worksData).filter((work) => work.status === 'published'),
		exhibitions: loadExhibitions(exhibitionsData).filter((exhibition) => exhibition.status === 'published'),
		about: loadAbout(aboutData),
		legal: loadLegal(legalData),
		cookies: loadCookies(cookiesData),
		home: loadHome(homeData),
		studio: loadStudio(studioData),
	};
}

export const defaultSnapshot: SiteSnapshot = loadLocal();

export const works: WorkContent[] = defaultSnapshot.works;
export const exhibitions: ExhibitionContent[] = defaultSnapshot.exhibitions;

export type Work = WorkContent;
export type WorkId = Work['id'];
export type Exhibition = ExhibitionContent;
export type Legal = LegalContent;
export type Cookies = CookiesContent;
export type EditablePageKey = 'about' | 'legal' | 'cookies';

const ContentContext = createContext<SiteSnapshot>(defaultSnapshot);
const ImageResolverContext = createContext<ImageUrlResolver | undefined>(undefined);

export function ContentProvider({
	snapshot,
	resolveImageUrl,
	children,
}: {
	snapshot?: SiteSnapshot;
	resolveImageUrl?: ImageUrlResolver;
	children: ReactNode;
}) {
	return createElement(
		ContentContext.Provider,
		{ value: snapshot ?? defaultSnapshot },
		createElement(ImageResolverContext.Provider, { value: resolveImageUrl }, children),
	);
}

export function useContent(): SiteSnapshot {
	return useContext(ContentContext);
}

export function useImageUrlResolver(): ImageUrlResolver | undefined {
	return useContext(ImageResolverContext);
}

/** Reads SSR-injected runtime CMS data without using executable inline scripts. */
export function readHydratedSnapshot(): SiteSnapshot {
	if (typeof document === 'undefined') return defaultSnapshot;
	const el = document.getElementById('nautilus-cms-data');
	if (!el?.textContent) return defaultSnapshot;
	try {
		const parsed = JSON.parse(el.textContent) as Partial<SiteSnapshot> | null;
		if (!parsed || typeof parsed !== 'object') return defaultSnapshot;
		return {
			version: typeof parsed.version === 'number' ? parsed.version : defaultSnapshot.version,
			works: Array.isArray(parsed.works) ? parsed.works : defaultSnapshot.works,
			exhibitions: Array.isArray(parsed.exhibitions) ? parsed.exhibitions : defaultSnapshot.exhibitions,
			about: parsed.about ?? defaultSnapshot.about,
			legal: parsed.legal ?? defaultSnapshot.legal,
			cookies: parsed.cookies ?? defaultSnapshot.cookies,
			home: parsed.home ?? defaultSnapshot.home,
			studio: parsed.studio ? { ...defaultSnapshot.studio, ...parsed.studio } : defaultSnapshot.studio,
		};
	} catch {
		return defaultSnapshot;
	}
}

export function getAbout(locale: Locale, snapshot: SiteSnapshot = defaultSnapshot): AboutContent {
	return snapshot.about[locale] ?? snapshot.about.ca;
}

export function getLegal(locale: Locale, snapshot: SiteSnapshot = defaultSnapshot): LegalContent {
	return snapshot.legal[locale] ?? snapshot.legal.ca;
}

export function getCookies(locale: Locale, snapshot: SiteSnapshot = defaultSnapshot): CookiesContent {
	return snapshot.cookies[locale] ?? snapshot.cookies.ca;
}

export function getHome(locale: Locale, snapshot: SiteSnapshot = defaultSnapshot): HomeContent {
	return snapshot.home[locale] ?? snapshot.home.ca;
}

export function getStudio(snapshot: SiteSnapshot = defaultSnapshot): StudioSettings {
	return snapshot.studio;
}

export function getSlug(work: Work, locale: Locale): string {
	return work.slugs[locale] ?? work.slugs.ca;
}

export function getWorkBySlug(slug: string, locale: Locale, snapshot: SiteSnapshot = defaultSnapshot): Work | undefined {
	return snapshot.works.find((work) => getSlug(work, locale) === slug);
}

export function getWorkById(id: string, snapshot: SiteSnapshot = defaultSnapshot): Work | undefined {
	return snapshot.works.find((work) => work.id === id);
}

/** Finds by any slug or id across locales (for redirects / backwards compat). */
export function getWork(slug: string, snapshot: SiteSnapshot = defaultSnapshot): Work | undefined {
	return (
		snapshot.works.find((work) => work.id === slug) ??
		snapshot.works.find((work) => (Object.values(work.slugs) as string[]).includes(slug))
	);
}

export function getExhibition(slug: string, snapshot: SiteSnapshot = defaultSnapshot): Exhibition | undefined {
	return snapshot.exhibitions.find((exhibition) => exhibition.slug === slug);
}

export function imageUrl(image: ContentImage, base = '', resolver?: ImageUrlResolver): string {
	const resolved = resolver?.(image, { kind: 'full' });
	if (resolved) return resolved;
	const prefix = base.replace(/\/$/, '');
	if (image.source === 'r2' && image.r2Key) return `${prefix}/media/${image.r2Key}`;
	return `${prefix}/images/${image.file}.webp`;
}

export function imageSmallUrl(image: ContentImage, base = '', resolver?: ImageUrlResolver): string | undefined {
	if (!image.smallWidth) return undefined;
	const resolved = resolver?.(image, { kind: 'small' });
	if (resolved) return resolved;
	const prefix = base.replace(/\/$/, '');
	if (image.source === 'r2' && image.smallR2Key) return `${prefix}/media/${image.smallR2Key}`;
	return `${prefix}/images/${image.file}-${image.smallWidth}.webp`;
}

export function imageSrcSet(image: ContentImage, base = '', resolver?: ImageUrlResolver): string | undefined {
	if (!image.width) return undefined;
	const entries = new Map<number, string>();
	const prefix = base.replace(/\/$/, '');

	if (image.variants?.length) {
		const sorted = [...image.variants].sort((a, b) => a.width - b.width);
		for (const variant of sorted) {
			if (variant.width <= 0 || variant.width >= image.width) continue;
			const url = resolver?.(image, { kind: 'variant', variant }) ?? `${prefix}/media/${variant.r2Key}`;
			entries.set(variant.width, url);
		}
	}

	if (entries.size === 0) {
		const smallSrc = imageSmallUrl(image, base, resolver);
		if (smallSrc && image.smallWidth && image.smallWidth < image.width) {
			entries.set(image.smallWidth, smallSrc);
		}
	}

	if (entries.size === 0) return undefined;
	entries.set(image.width, imageUrl(image, base, resolver));
	return [...entries.entries()]
		.sort((a, b) => a[0] - b[0])
		.map(([w, url]) => `${url} ${w}w`)
		.join(', ');
}

/** Relative Open Graph image path (without base) for a work. */
export function workOgImage(work: Work): string {
	const cover = work.images[0];
	if (cover?.source === 'r2' && cover.ogR2Key) return `media/${cover.ogR2Key}`;
	return `og/works/${work.id}.jpg`;
}

/** Relative Open Graph image path (without base) for an exhibition. */
export function exhibitionOgImage(exhibition: Exhibition): string {
	const cover = exhibition.images[0];
	if (cover?.source === 'r2' && cover.ogR2Key) return `media/${cover.ogR2Key}`;
	return `og/exhibitions/${exhibition.slug}.jpg`;
}
