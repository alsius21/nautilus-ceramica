import type { Locale } from '@/i18n';
import type {
	AboutContent,
	ContentImage,
	CookiesContent,
	ExhibitionContent,
	FeaturedSlot,
	HomeContent,
	LegalContent,
	LocalizedText,
	WorkContent,
} from '@/lib/content';
import type { PieceCategory } from '@/lib/shop-discovery';
import type { AdminPageKey } from '../../lib/api';

export type WorkTemplateId = 'gallery' | 'shop' | 'featured' | 'wide-square';

export type WorkTemplateSpec = {
	id: WorkTemplateId;
	label: string;
	summary: string;
	category: PieceCategory;
	featuredSlot?: FeaturedSlot;
	shopAvailable: boolean;
};

export const WORK_TEMPLATES: readonly WorkTemplateSpec[] = [
	{
		id: 'gallery',
		label: 'Obra de galeria',
		summary: 'Fitxa editorial d’arxiu a la galeria',
		category: 'vase',
		shopAvailable: false,
	},
	{
		id: 'shop',
		label: 'Peça en venda',
		summary: 'Galeria + botiga amb preu i mides',
		category: 'vase',
		shopAvailable: true,
	},
	{
		id: 'featured',
		label: 'Destacada portada',
		summary: 'Peça destacada a la pàgina principal',
		category: 'plate',
		featuredSlot: 'primary',
		shopAvailable: false,
	},
	{
		id: 'wide-square',
		label: 'Quadrada / Panoràmica',
		summary: 'Enquadrament quadrat (bol) o panoràmic (escultura)',
		category: 'bowl',
		shopAvailable: false,
	},
];

export const NEW_WORK_TEMP_ID = '__new_work__';
export const NEW_EXHIBITION_TEMP_SLUG = '__new_exhibition__';

function nextUniqueWorkSlug(existingWorks: readonly WorkContent[], base = 'nova-peca'): string {
	const used = new Set<string>();
	for (const w of existingWorks) {
		used.add(w.id);
		used.add(w.slugs.ca);
		used.add(w.slugs.es);
		used.add(w.slugs.en);
	}
	if (!used.has(base)) return base;
	let i = 2;
	while (used.has(`${base}-${i}`)) i += 1;
	return `${base}-${i}`;
}

function nextUniqueExhibitionSlug(existing: readonly ExhibitionContent[], base = 'nova-exposicio'): string {
	const used = new Set(existing.map((e) => e.slug));
	if (!used.has(base)) return base;
	let i = 2;
	while (used.has(`${base}-${i}`)) i += 1;
	return `${base}-${i}`;
}

function localized(ca: string, es: string, en: string): LocalizedText {
	return { ca, es, en };
}

export function createDraftWorkFromTemplate(
	templateId: WorkTemplateId,
	existingWorks: readonly WorkContent[],
): WorkContent {
	const slug = nextUniqueWorkSlug(existingWorks);
	const base: WorkContent = {
		id: NEW_WORK_TEMP_ID,
		status: 'draft',
		showInGallery: true,
		made: 'hoji',
		slugs: localized(slug, `${slug}-es`, `${slug}-en`),
		title: localized('Nova peça', 'Nueva pieza', 'New piece'),
		description: localized(
			'Descripció breu de la peça, el fang i l’esmalt treballats al taller.',
			'Descripción breve de la pieza, el barro y el esmalte trabajados en el taller.',
			'Short description of the piece, clay body and glaze made in the studio.',
		),
		meta: localized('', '', ''),
		images: [],
		shop: { available: false, status: 'sold' },
	};
	return applyTemplateToWork(base, templateId);
}

export function applyTemplateToWork(work: WorkContent, templateId: WorkTemplateId): WorkContent {
	const spec = WORK_TEMPLATES.find((t) => t.id === templateId) ?? WORK_TEMPLATES[0]!;
	if (templateId === 'shop') {
		return {
			...work,
			showInGallery: true,
			featuredSlot: undefined,
			category: work.category ?? spec.category,
			shop: {
				...work.shop,
				available: true,
				status: work.shop.status === 'sold' ? 'available' : work.shop.status,
				price: work.shop.price ?? 60,
				dimensions: work.shop.dimensions ?? '18 × 12 cm',
			},
		};
	}
	if (templateId === 'featured') {
		return {
			...work,
			showInGallery: true,
			featuredSlot: work.featuredSlot ?? 'primary',
			category: spec.category,
			shop: { ...work.shop, available: false },
		};
	}
	if (templateId === 'wide-square') {
		const isAlreadyWideOrBowl = work.category === 'bowl' || work.category === 'sculpture';
		return {
			...work,
			showInGallery: true,
			featuredSlot: undefined,
			category: isAlreadyWideOrBowl ? work.category : 'bowl',
			shop: { ...work.shop, available: false },
		};
	}
	return {
		...work,
		showInGallery: true,
		featuredSlot: undefined,
		category: spec.category,
		shop: { ...work.shop, available: false },
	};
}

export function createDraftExhibition(existing: readonly ExhibitionContent[]): ExhibitionContent {
	return {
		slug: nextUniqueExhibitionSlug(existing),
		status: 'draft',
		venue: localized('Barcelona · Espai', 'Barcelona · Espacio', 'Barcelona · Venue'),
		title: localized('Nova exposició', 'Nueva exposición', 'New exhibition'),
		description: localized(
			'Text de presentació de l’exposició, les peces exposades i les dates.',
			'Texto de presentación de la exposición, las piezas expuestas y las fechas.',
			'Exhibition introduction, featured ceramic works and dates.',
		),
		meta: localized('', '', ''),
		images: [],
	};
}

export function makePlaceholderDraftImage(label = 'Sense fotografia', wide = false): ContentImage {
	const width = wide ? 1280 : 900;
	const height = wide ? 720 : 1200;
	const safeLabel = label.replace(/[<>&'"]/g, '').slice(0, 32);
	const svg =
		`<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}' viewBox='0 0 ${width} ${height}'>` +
		`<rect width='100%' height='100%' fill='#e0e7d9'/>` +
		`<circle cx='${Math.round(width * 0.5)}' cy='${Math.round(height * 0.45)}' r='${Math.round(Math.min(width, height) * 0.2)}' fill='#bfcfc0'/>` +
		`<text x='50%' y='56%' dominant-baseline='middle' text-anchor='middle' font-family='Georgia, serif' font-size='32' fill='#26392f'>${safeLabel}</text>` +
		`</svg>`;
	return {
		file: `works/draft/${encodeURIComponent(svg)}`,
		source: 'r2',
		r2Key: `__placeholder__:${svg}`,
		width,
		height,
		alt: localized(safeLabel || 'Esborrany', safeLabel || 'Borrador', safeLabel || 'Draft'),
	};
}

export function resolvePlaceholderDataUri(image: ContentImage): string | undefined {
	if (typeof image.r2Key === 'string' && image.r2Key.startsWith('__placeholder__:')) {
		return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(image.r2Key.slice('__placeholder__:'.length))}`;
	}
	return undefined;
}

function parseLocaleField(fieldKey: string): { base: string; locale?: Locale } {
	const m = /^(.*)\.(ca|es|en)$/.exec(fieldKey);
	if (!m) return { base: fieldKey };
	return { base: m[1]!, locale: m[2] as Locale };
}

export function applyEditorialFieldPatch<T>(
	pageKey: AdminPageKey,
	content: T,
	fieldKey: string,
	value: string,
	fallbackLocale: Locale,
): T {
	if (pageKey === 'studio') return content;
	const { base, locale: parsedLocale } = parseLocaleField(fieldKey);
	const loc = parsedLocale ?? fallbackLocale;
	const map = content as Record<Locale, Record<string, unknown>>;
	const entry = { ...(map[loc] ?? {}) };

	if (pageKey === 'home') {
		const homeKeys = [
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
		];
		if (homeKeys.includes(base)) {
			entry[base] = value;
			return { ...map, [loc]: entry as HomeContent } as T;
		}
		return content;
	}

	if (base === 'eyebrow' || base === 'title' || base === 'lead' || base === 'updated') {
		entry[base] = value;
		return { ...map, [loc]: entry as AboutContent | LegalContent | CookiesContent } as T;
	}

	const secLinkLabel = /^(s\d)\.link\.label$/.exec(base);
	if (secLinkLabel) {
		const secKey = secLinkLabel[1]!;
		const sec = (entry[secKey] ?? {}) as Record<string, unknown>;
		const link = (sec.link ?? {}) as Record<string, unknown>;
		entry[secKey] = { ...sec, link: { ...link, label: value } };
		return { ...map, [loc]: entry } as T;
	}

	const secField = /^(s\d)\.(title|body|after|linkLabel)$/.exec(base);
	if (secField) {
		const secKey = secField[1]!;
		const prop = secField[2]!;
		const sec = (entry[secKey] ?? {}) as Record<string, unknown>;
		entry[secKey] = { ...sec, [prop]: value };
		return { ...map, [loc]: entry } as T;
	}

	return content;
}

export function applyWorkFieldPatch(
	work: WorkContent,
	fieldKey: string,
	value: string,
	fallbackLocale: Locale,
): WorkContent {
	const { base, locale: parsedLocale } = parseLocaleField(fieldKey);
	const loc = parsedLocale ?? fallbackLocale;
	if (base === 'title') {
		return { ...work, title: { ...work.title, [loc]: value } };
	}
	if (base === 'description') {
		return { ...work, description: { ...work.description, [loc]: value } };
	}
	if (base === 'dimensions') {
		return { ...work, shop: { ...work.shop, dimensions: value || undefined } };
	}
	return work;
}

export function applyExhibitionFieldPatch(
	exhibition: ExhibitionContent,
	fieldKey: string,
	value: string,
	fallbackLocale: Locale,
): ExhibitionContent {
	const { base, locale: parsedLocale } = parseLocaleField(fieldKey);
	const loc = parsedLocale ?? fallbackLocale;
	if (base === 'venue') {
		return { ...exhibition, venue: { ...exhibition.venue, [loc]: value } };
	}
	if (base === 'title') {
		return { ...exhibition, title: { ...exhibition.title, [loc]: value } };
	}
	if (base === 'description') {
		return { ...exhibition, description: { ...exhibition.description, [loc]: value } };
	}
	return exhibition;
}

export function mergeSubsetOrder(allIds: readonly string[], subsetOrderedIds: readonly string[]): string[] {
	const subsetSet = new Set(subsetOrderedIds);
	const nextSubset = [...subsetOrderedIds];
	let cursor = 0;
	return allIds.map((id) => (subsetSet.has(id) && cursor < nextSubset.length ? nextSubset[cursor++]! : id));
}
