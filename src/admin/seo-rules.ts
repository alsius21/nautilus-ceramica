export type AuditLocale = 'ca' | 'es' | 'en';
export type SeoSeverity = 'error' | 'warning' | 'hint';

export type SeoIssue = {
	id: string;
	severity: SeoSeverity;
	locale: AuditLocale | 'all';
	code: string;
	message: string;
	fieldKey?: string;
};

export type ParsedHeadSummary = {
	title: string;
	description: string;
	canonical: string;
	noindex: boolean;
	ogTitle: string;
	ogDescription: string;
	ogImage: string;
	alternates: Array<{ hreflang: string; href: string }>;
	structuredData: Record<string, unknown> | null;
	structuredDataValid: boolean;
};

export type SeoImageAuditInput = {
	width?: number;
	height?: number;
	alt: Record<AuditLocale, string>;
	previewUrl?: string;
};

export type SeoPeerEntry = {
	id: string;
	label: string;
	title: string;
	description: string;
};

export type SeoRedirectInput = {
	id?: number;
	entityType: 'work' | 'exhibition';
	entityId: string;
	locale: AuditLocale;
	oldSlug: string;
	newSlug: string;
};

export type SeoLocaleInput = {
	locale: AuditLocale;
	url: string;
	headHtml: string;
	expectedSchemaType: 'VisualArtwork' | 'Product' | 'ExhibitionEvent' | 'WebSite';
	activeSlug?: string;
	rawTitle: string;
	rawDescription: string;
	rawMeta: string;
	peers: SeoPeerEntry[];
};

export type SeoLocaleSummary = {
	locale: AuditLocale;
	url: string;
	fullTitle: string;
	titlePixels: number;
	description: string;
	descPixels: number;
	ogImage: string;
	canonical: string;
	alternates: Array<{ hreflang: string; href: string }>;
	noindex: boolean;
	structuredData: Record<string, unknown> | null;
	issues: SeoIssue[];
};

export type SeoAuditReport = {
	indexable: boolean;
	indexNote: string;
	byLocale: Record<AuditLocale, SeoLocaleSummary>;
	globalIssues: SeoIssue[];
	allIssues: SeoIssue[];
	counts: { error: number; warning: number; hint: number };
};

export const TITLE_WARN_PX = 580;
export const TITLE_ERROR_PX = 640;
export const DESC_MOBILE_HINT_PX = 680;
export const DESC_DESKTOP_WARN_PX = 920;

let cachedMeasureCtx: CanvasRenderingContext2D | null | undefined;

function getMeasureContext(): CanvasRenderingContext2D | null {
	if (cachedMeasureCtx !== undefined) return cachedMeasureCtx;
	if (typeof document === 'undefined') {
		cachedMeasureCtx = null;
		return null;
	}
	try {
		const canvas = document.createElement('canvas');
		cachedMeasureCtx = canvas.getContext('2d');
	} catch {
		cachedMeasureCtx = null;
	}
	return cachedMeasureCtx;
}

/**
 * Estimates SERP pixel width for Arial 20px (titles) or 14px (descriptions),
 * using real Canvas `measureText` in browsers and deterministic glyph widths in Node.
 */
export function measureSerpPixels(text: string, kind: 'title' | 'description'): number {
	const normalized = text.replace(/\s+/g, ' ').trim();
	if (!normalized) return 0;
	const fontSize = kind === 'title' ? 20 : 14;
	const ctx = getMeasureContext();
	if (ctx) {
		ctx.font = `${fontSize}px Arial, sans-serif`;
		return Math.round(ctx.measureText(normalized).width);
	}
	let units = 0;
	for (const ch of normalized) {
		if ('ijlIfrt.,:;!|\'’· '.includes(ch)) units += 0.33;
		else if ('mwMWGOQ@%'.includes(ch)) units += 0.83;
		else if (ch >= 'A' && ch <= 'Z') units += 0.68;
		else if (/[À-ÖØ-Þ]/.test(ch)) units += 0.68;
		else units += 0.53;
	}
	return Math.round(units * fontSize);
}

function unescapeHtml(value: string): string {
	return value
		.replace(/&quot;/g, '"')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&');
}

function attrOf(tag: string, attrName: string): string {
	const match = new RegExp(`\\b${attrName}="([^"]*)"`, 'i').exec(tag);
	return match ? unescapeHtml(match[1]) : '';
}

export function parseHeadForAudit(headHtml: string): ParsedHeadSummary {
	const titleMatch = /<title>([^<]*)<\/title>/i.exec(headHtml);
	const title = titleMatch ? unescapeHtml(titleMatch[1]) : '';

	let description = '';
	let canonical = '';
	let noindex = false;
	let ogTitle = '';
	let ogDescription = '';
	let ogImage = '';
	const alternates: Array<{ hreflang: string; href: string }> = [];

	const metaTags = headHtml.match(/<meta\b[^>]*>/gi) ?? [];
	for (const tag of metaTags) {
		const name = attrOf(tag, 'name').toLowerCase();
		const prop = attrOf(tag, 'property').toLowerCase();
		const content = attrOf(tag, 'content');
		if (name === 'description') description = content;
		else if (name === 'robots' && content.toLowerCase().includes('noindex')) noindex = true;
		else if (prop === 'og:title') ogTitle = content;
		else if (prop === 'og:description') ogDescription = content;
		else if (prop === 'og:image') ogImage = content;
	}

	const linkTags = headHtml.match(/<link\b[^>]*>/gi) ?? [];
	for (const tag of linkTags) {
		const rel = attrOf(tag, 'rel').toLowerCase();
		const href = attrOf(tag, 'href');
		if (rel === 'canonical') canonical = href;
		else if (rel === 'alternate') {
			const hreflang = attrOf(tag, 'hreflang');
			if (hreflang) alternates.push({ hreflang, href });
		}
	}

	let structuredData: Record<string, unknown> | null = null;
	let structuredDataValid = false;
	const ldMatch = /<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/i.exec(headHtml);
	if (ldMatch) {
		try {
			const parsed = JSON.parse(ldMatch[1].replace(/\\u003c/g, '<')) as unknown;
			if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
				structuredData = parsed as Record<string, unknown>;
				structuredDataValid = true;
			}
		} catch {
			structuredDataValid = false;
		}
	}

	return {
		title,
		description,
		canonical,
		noindex,
		ogTitle,
		ogDescription,
		ogImage,
		alternates,
		structuredData,
		structuredDataValid,
	};
}

function normalizeCmp(value: string): string {
	return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function runSeoAudit({
	entityStatus = 'published',
	checkTranslationParity = true,
	locales,
	images = [],
	redirects = [],
	entityType,
}: {
	entityStatus?: 'draft' | 'published' | 'archived';
	checkTranslationParity?: boolean;
	locales: Record<AuditLocale, SeoLocaleInput>;
	images?: SeoImageAuditInput[];
	redirects?: SeoRedirectInput[];
	entityType?: 'work' | 'exhibition';
}): SeoAuditReport {
	const indexable = entityStatus === 'published';
	const indexNote =
		entityStatus === 'published'
			? 'Publicada · Indexable al sitemap-0.xml i amb memòria cau SSR.'
			: entityStatus === 'draft'
				? 'Esborrany · Retorna 404 públicament i queda fora del sitemap.'
				: 'Arxivada · Retorna 404 públicament i queda fora del sitemap.';

	const globalIssues: SeoIssue[] = [];
	const byLocale = {} as Record<AuditLocale, SeoLocaleSummary>;

	const caTitle = locales.ca.rawTitle.trim();
	const caDesc = locales.ca.rawDescription.trim();
	const caMeta = locales.ca.rawMeta.trim();

	for (const code of ['ca', 'es', 'en'] as const) {
		const input = locales[code];
		const parsed = parseHeadForAudit(input.headHtml);
		const issues: SeoIssue[] = [];
		const push = (severity: SeoSeverity, ruleCode: string, message: string, fieldKey?: string) => {
			issues.push({ id: `${code}-${ruleCode}-${issues.length}`, severity, locale: code, code: ruleCode, message, fieldKey });
		};

		const fullTitle = parsed.title;
		const titlePixels = measureSerpPixels(fullTitle, 'title');
		const description = parsed.description;
		const descPixels = measureSerpPixels(description, 'description');

		if (!input.rawTitle.trim()) {
			push('error', 'missing_title', `Falta el títol en ${code.toUpperCase()}.`, `title.${code}`);
		} else if (titlePixels > TITLE_ERROR_PX) {
			push(
				'error',
				'title_too_wide',
				`El títol complet («${fullTitle}») fa ${titlePixels}px i es tallarà als resultats de Google (> ${TITLE_ERROR_PX}px).`,
				`title.${code}`,
			);
		} else if (titlePixels > TITLE_WARN_PX) {
			push(
				'warning',
				'title_near_limit',
				`El títol complet fa ${titlePixels}px; s'acosta al límit visible de Google (~${TITLE_WARN_PX}px).`,
				`title.${code}`,
			);
		}

		if (!description.trim()) {
			push('error', 'missing_description', `Falta la meta descripció en ${code.toUpperCase()}.`, `meta.${code}`);
		} else if (descPixels > DESC_DESKTOP_WARN_PX) {
			push(
				'warning',
				'meta_too_wide',
				`La meta descripció fa ${descPixels}px i es tallarà en escriptori (> ${DESC_DESKTOP_WARN_PX}px).`,
				`meta.${code}`,
			);
		} else if (descPixels > DESC_MOBILE_HINT_PX) {
			push(
				'hint',
				'meta_mobile_truncate',
				`En mòbil pot quedar truncada (${descPixels}px > ${DESC_MOBILE_HINT_PX}px); situa l'essència a la primera frase.`,
				`meta.${code}`,
			);
		} else if (description.trim().length < 24) {
			push(
				'hint',
				'meta_brief',
				`Meta descripció breu (${description.trim().length} caràcters).`,
				`meta.${code}`,
			);
		}

		// Cross-locale fallback / untranslated checks
		if (checkTranslationParity && code !== 'ca') {
			if (!input.rawTitle.trim()) {
				push('warning', 'untranslated_title', `Falta traduir el títol a ${code.toUpperCase()}; sense traducció es copiarà el català.`, `title.${code}`);
			} else if (caTitle.length >= 16 && normalizeCmp(input.rawTitle) === normalizeCmp(caTitle)) {
				push('warning', 'copied_ca_title', `El títol en ${code.toUpperCase()} és idèntic al català.`, `title.${code}`);
			}

			if (!input.rawDescription.trim()) {
				push('warning', 'untranslated_description', `Falta descripció pròpia en ${code.toUpperCase()}; s'està reaprofitant el català.`, `description.${code}`);
			} else if (caDesc.length >= 16 && normalizeCmp(input.rawDescription) === normalizeCmp(caDesc)) {
				push('warning', 'copied_ca_description', `La descripció en ${code.toUpperCase()} és idèntica al català (risc de duplicació hreflang).`, `description.${code}`);
			}

			if (input.rawMeta.trim() && caMeta.length >= 16 && normalizeCmp(input.rawMeta) === normalizeCmp(caMeta)) {
				push('warning', 'copied_ca_meta', `La meta descripció en ${code.toUpperCase()} és idèntica al català.`, `meta.${code}`);
			}
		}

		// Site-wide uniqueness
		const normTitle = normalizeCmp(fullTitle);
		const normDesc = normalizeCmp(description);
		for (const peer of input.peers) {
			if (normTitle && normalizeCmp(peer.title) === normTitle) {
				push('error', 'duplicate_title', `Títol duplicat amb «${peer.label}» en ${code.toUpperCase()}.`, `title.${code}`);
				break;
			}
		}
		for (const peer of input.peers) {
			if (normDesc && normalizeCmp(peer.description) === normDesc) {
				push('warning', 'duplicate_meta', `Meta descripció idèntica a «${peer.label}» en ${code.toUpperCase()}.`, `meta.${code}`);
				break;
			}
		}

		// Canonical & hreflang
		if (!parsed.noindex) {
			if (!parsed.canonical || !parsed.canonical.endsWith('/')) {
				push('error', 'invalid_canonical', `Canonical absent o sense barra final en ${code.toUpperCase()}.`);
			}
			const hreflangs = new Set(parsed.alternates.map((a) => a.hreflang));
			for (const req of ['ca', 'es', 'en', 'x-default']) {
				if (!hreflangs.has(req)) {
					push('error', 'missing_hreflang', `Falta l'etiqueta hreflang="${req}" a la ruta ${code.toUpperCase()}.`);
				}
			}
		}

		// JSON-LD graph validity
		const sd = parsed.structuredData;
		if (!parsed.structuredDataValid || !sd) {
			push('error', 'invalid_jsonld', `JSON-LD absent o mal format en ${code.toUpperCase()}.`);
		} else {
			if (sd['@context'] !== 'https://schema.org') {
				push('error', 'jsonld_context', 'Falta @context="https://schema.org" al JSON-LD.');
			}
			if (sd['@type'] !== input.expectedSchemaType) {
				push('error', 'jsonld_type_mismatch', `S'esperava @type="${input.expectedSchemaType}" al JSON-LD, però s'ha emès "${String(sd['@type'] ?? '')}".`);
			}
			if (!sd.name || !sd.description || !sd.url) {
				push('error', 'jsonld_missing_fields', 'El JSON-LD no inclou name, description o url.');
			}
			if (input.expectedSchemaType === 'Product') {
				const offers = sd.offers as Record<string, unknown> | undefined;
				if (!offers || !offers.priceCurrency || !offers.availability) {
					push('error', 'jsonld_product_offers', 'El JSON-LD de Product no inclou offers complet.');
				}
			}
			if (input.expectedSchemaType === 'ExhibitionEvent') {
				const loc = sd.location as Record<string, unknown> | undefined;
				if (!loc || !loc.name) {
					push('error', 'jsonld_exhibition_location', 'El JSON-LD d’ExhibitionEvent no inclou location.name.');
				}
			}
		}

		// Image alt & OG audit per locale
		images.forEach((img, idx) => {
			const altText = img.alt[code]?.trim() ?? '';
			if (!altText) {
				push(
					'warning',
					'missing_alt',
					`La fotografia ${idx + 1} no té text alternatiu (alt) en ${code.toUpperCase()}.`,
					`images.${idx}.alt.${code}`,
				);
			} else if (input.rawTitle.trim() && normalizeCmp(altText) === normalizeCmp(input.rawTitle)) {
				push(
					'warning',
					'alt_equals_title',
					`L'alt de la foto ${idx + 1} en ${code.toUpperCase()} repeteix exactament el títol; descriu la peça visualment.`,
					`images.${idx}.alt.${code}`,
				);
			}
		});

		byLocale[code] = {
			locale: code,
			url: input.url,
			fullTitle,
			titlePixels,
			description,
			descPixels,
			ogImage: parsed.ogImage,
			canonical: parsed.canonical,
			alternates: parsed.alternates,
			noindex: parsed.noindex,
			structuredData: sd,
			issues,
		};
	}

	// Global media & redirect health checks
	images.forEach((img, idx) => {
		if (!img.width || !img.height) {
			globalIssues.push({
				id: `global-img-dims-${idx}`,
				severity: 'error',
				locale: 'all',
				code: 'missing_dimensions',
				message: `La fotografia ${idx + 1} no té dimensions intrínseques (width/height), amb risc de CLS.`,
				fieldKey: 'photos',
			});
		} else if (idx === 0 && img.width < 1200) {
			globalIssues.push({
				id: 'global-og-width',
				severity: 'warning',
				locale: 'all',
				code: 'small_cover_image',
				message: `La imatge de portada fa ${img.width}px d'amplada; recomanat ≥ 1200px per a targetes OG i Google Discover.`,
				fieldKey: 'photos',
			});
		}
	});

	if (entityType) {
		const byLocaleSlug = new Map<string, Set<string>>();
		for (const r of redirects) {
			if (r.entityType !== entityType) continue;
			if (!byLocaleSlug.has(r.locale)) byLocaleSlug.set(r.locale, new Set());
			byLocaleSlug.get(r.locale)!.add(r.oldSlug);
			if (r.oldSlug === r.newSlug) {
				globalIssues.push({
					id: `redirect-loop-${r.locale}-${r.oldSlug}`,
					severity: 'error',
					locale: r.locale,
					code: 'redirect_self_loop',
					message: `Bucle a les redireccions 301: /${r.oldSlug} apunta a si mateix.`,
					fieldKey: `slug.${r.locale}`,
				});
			}
			const activeSlug = locales[r.locale]?.activeSlug;
			if (activeSlug && r.oldSlug === activeSlug) {
				globalIssues.push({
					id: `redirect-conflict-${r.locale}-${r.oldSlug}`,
					severity: 'error',
					locale: r.locale,
					code: 'redirect_active_conflict',
					message: `El slug actiu «${activeSlug}» (${r.locale.toUpperCase()}) té una redirecció 301 antiga que el desviaria.`,
					fieldKey: `slug.${r.locale}`,
				});
			}
		}
		for (const r of redirects) {
			if (r.entityType !== entityType) continue;
			const oldSet = byLocaleSlug.get(r.locale);
			if (oldSet && oldSet.has(r.newSlug)) {
				globalIssues.push({
					id: `redirect-chain-${r.locale}-${r.oldSlug}`,
					severity: 'warning',
					locale: r.locale,
					code: 'redirect_chain',
					message: `Cadena 301 detectada (${r.locale.toUpperCase()}): /${r.oldSlug} → /${r.newSlug} torna a redirigir.`,
					fieldKey: `slug.${r.locale}`,
				});
			}
		}
	}

	const allIssues = [
		...globalIssues,
		...byLocale.ca.issues,
		...byLocale.es.issues,
		...byLocale.en.issues,
	];

	const counts = { error: 0, warning: 0, hint: 0 };
	for (const issue of allIssues) counts[issue.severity] += 1;

	return {
		indexable,
		indexNote,
		byLocale,
		globalIssues,
		allIssues,
		counts,
	};
}
