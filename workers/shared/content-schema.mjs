export const LOCALES = ['ca', 'es', 'en'];
export const MADE_OPTIONS = ['hoji', 'llotja'];
export const LIFECYCLE_STATUSES = ['draft', 'published', 'archived'];
export const SHOP_STATUSES = ['available', 'reserved', 'sold', 'made_to_order', 'inquiry'];
export const CATEGORIES = ['vase', 'cup', 'bowl', 'plate', 'bottle', 'juicer', 'sculpture', 'other'];
export const SIZES = ['small', 'medium', 'large'];
export const FEATURED_SLOTS = ['primary', 'secondary'];

const EMAIL_PATTERN = /^[^\s@<>,"]+@[^\s@<>,"]+\.[^\s@<>,"]{2,}$/;
const R2_FULL_KEY_PATTERN = /^(works|exhibitions)\/[a-z0-9-]+\/[a-f0-9]{12}-full\.webp$/;
const R2_SMALL_KEY_PATTERN = /^(works|exhibitions)\/[a-z0-9-]+\/[a-f0-9]{12}-(small|w[1-9]\d{1,3})\.webp$/;
const R2_VARIANT_KEY_PATTERN = /^(works|exhibitions)\/[a-z0-9-]+\/[a-f0-9]{12}-w[1-9]\d{1,3}\.webp$/;
const R2_OG_KEY_PATTERN = /^(works|exhibitions)\/[a-z0-9-]+\/[a-f0-9]{12}-og\.jpg$/;

export class SchemaError extends Error {
	constructor(message, status = 400) {
		super(message);
		this.name = 'SchemaError';
		this.status = status;
		this.code = 'validation_error';
	}
}

export function failValidation(message, status = 400) {
	throw new SchemaError(message, status);
}

export function cleanString(value) {
	return typeof value === 'string' ? value.trim() : '';
}

export function slugify(value) {
	return cleanString(value)
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60);
}

export function truncateMeta(value, max = 158) {
	const text = cleanString(value).replace(/\s+/g, ' ');
	if (text.length <= max) return text;
	return `${text.slice(0, max - 1).trimEnd()}…`;
}

export function validateHttpUrl(value, fieldPath, { required = false } = {}) {
	const text = cleanString(value);
	if (!text) {
		if (required) failValidation(`Falta l'enllaç a «${fieldPath}».`);
		return undefined;
	}
	let parsed;
	try {
		parsed = new URL(text);
	} catch {
		failValidation(`L'URL a «${fieldPath}» no és vàlida.`);
	}
	if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
		failValidation(`L'URL a «${fieldPath}» ha de començar per https:// o http://.`);
	}
	return parsed.href;
}

function localizedWithFallback(source, fallbackCa, fieldPath) {
	if (source !== undefined && source !== null && (typeof source !== 'object' || Array.isArray(source))) {
		failValidation(`«${fieldPath}» ha de ser un objecte ca/es/en.`);
	}
	const out = {};
	for (const locale of LOCALES) {
		out[locale] = cleanString(source?.[locale]) || fallbackCa;
	}
	return out;
}

function localizedStrict(source, fieldPath, { allowEmpty = false } = {}) {
	if (!source || typeof source !== 'object' || Array.isArray(source)) {
		failValidation(`«${fieldPath}» ha de ser un objecte ca/es/en.`);
	}
	const out = {};
	for (const locale of LOCALES) {
		const text = cleanString(source[locale]);
		if (!allowEmpty && !text) {
			failValidation(`Falta text a «${fieldPath}.${locale}».`);
		}
		out[locale] = text;
	}
	return out;
}

function tagText(value) {
	return cleanString(value)
		.split(',')
		.map((tag) => tag.trim())
		.filter(Boolean)
		.join(', ');
}

function validateImages(rawImages, title, prefixPath, { allowEmpty = false } = {}) {
	if (!Array.isArray(rawImages) || rawImages.length === 0) {
		if (allowEmpty) return [];
		failValidation('Cal almenys una fotografia.');
	}
	return rawImages.map((raw, index) => {
		if (!raw || typeof raw !== 'object') {
			failValidation(`La fotografia ${index + 1} no és vàlida.`);
		}
		const source = raw.source === 'r2' ? 'r2' : 'static';
		const file = cleanString(raw.file);
		if (!file || file.includes('..') || file.startsWith('/')) {
			failValidation(`Ruta d'imatge invàlida a «${prefixPath}[${index}]».`);
		}
		if (file.startsWith('instagram/') || (!file.startsWith('works/') && !file.startsWith('exhibitions/'))) {
			failValidation(`«${prefixPath}[${index}].file» ha de començar per «works/» o «exhibitions/».`);
		}

		const altCa = cleanString(raw.alt?.ca) || (index === 0 ? title.ca : `${title.ca} — detall ${index}`);
		const alt = {};
		for (const locale of LOCALES) {
			alt[locale] = cleanString(raw.alt?.[locale]) || (locale === 'ca' ? altCa : index === 0 ? title[locale] : `${title[locale]} — detall ${index}`);
		}

		const image = { file, alt };
		if (raw.width !== undefined && raw.width !== null) {
			const width = Number(raw.width);
			if (!Number.isInteger(width) || width <= 0 || width > 10000) {
				failValidation(`Amplada invàlida a la fotografia ${index + 1}.`);
			}
			image.width = width;
		}
		if (raw.height !== undefined && raw.height !== null) {
			const height = Number(raw.height);
			if (!Number.isInteger(height) || height <= 0 || height > 10000) {
				failValidation(`Alçada invàlida a la fotografia ${index + 1}.`);
			}
			image.height = height;
		}
		if (raw.smallWidth !== undefined && raw.smallWidth !== null) {
			const smallWidth = Number(raw.smallWidth);
			if (!Number.isInteger(smallWidth) || smallWidth <= 0 || smallWidth > 10000) {
				failValidation(`Amplada petita invàlida a la fotografia ${index + 1}.`);
			}
			image.smallWidth = smallWidth;
		}

		if (source === 'r2') {
			const r2Key = cleanString(raw.r2Key);
			if (!R2_FULL_KEY_PATTERN.test(r2Key)) {
				failValidation(`Clau R2 invàlida a la fotografia ${index + 1}.`);
			}
			if (!image.width || !image.height) {
				failValidation(`Falten les dimensions intrínseques de la fotografia ${index + 1}.`);
			}
			image.source = 'r2';
			image.r2Key = r2Key;
			if (raw.smallR2Key) {
				const smallR2Key = cleanString(raw.smallR2Key);
				if (!R2_SMALL_KEY_PATTERN.test(smallR2Key)) {
					failValidation(`Clau R2 miniatura invàlida a la fotografia ${index + 1}.`);
				}
				image.smallR2Key = smallR2Key;
			}
			if (raw.ogR2Key) {
				const ogR2Key = cleanString(raw.ogR2Key);
				if (!R2_OG_KEY_PATTERN.test(ogR2Key)) {
					failValidation(`Clau R2 OG invàlida a la fotografia ${index + 1}.`);
				}
				image.ogR2Key = ogR2Key;
			}
			if (raw.variants !== undefined) {
				if (!Array.isArray(raw.variants) || raw.variants.length > 8) {
					failValidation(`Variants invàlides a la fotografia ${index + 1}.`);
				}
				const seenWidths = new Set();
				const normalizedVariants = [];
				for (const rawVariant of raw.variants) {
					if (!rawVariant || typeof rawVariant !== 'object') {
						failValidation(`Variant invàlida a la fotografia ${index + 1}.`);
					}
					const vWidth = Number(rawVariant.width);
					const vHeight = Number(rawVariant.height);
					const vKey = cleanString(rawVariant.r2Key);
					if (!Number.isInteger(vWidth) || vWidth <= 0 || vWidth >= image.width) {
						failValidation(`Amplada de variant invàlida a la fotografia ${index + 1}.`);
					}
					if (!Number.isInteger(vHeight) || vHeight <= 0 || vHeight > 10000) {
						failValidation(`Alçada de variant invàlida a la fotografia ${index + 1}.`);
					}
					if (!R2_VARIANT_KEY_PATTERN.test(vKey)) {
						failValidation(`Clau R2 de variant invàlida a la fotografia ${index + 1}.`);
					}
					if (seenWidths.has(vWidth)) continue;
					seenWidths.add(vWidth);
					const variantEntry = { width: vWidth, height: vHeight, r2Key: vKey };
					if (rawVariant.bytes !== undefined && rawVariant.bytes !== null) {
						const vBytes = Number(rawVariant.bytes);
						if (!Number.isInteger(vBytes) || vBytes <= 0) {
							failValidation(`Mida en bytes invàlida a la variant de la fotografia ${index + 1}.`);
						}
						variantEntry.bytes = vBytes;
					}
					normalizedVariants.push(variantEntry);
				}
				normalizedVariants.sort((a, b) => a.width - b.width);
				if (normalizedVariants.length > 0) {
					image.variants = normalizedVariants;
				}
			}
			if (typeof raw.sha256 === 'string' && /^[a-f0-9]{64}$/.test(raw.sha256)) {
				image.sha256 = raw.sha256;
			}
		}

		return image;
	});
}

export function validateWorkPayload(payload, { isCreate = false } = {}) {
	if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
		failValidation('Les dades de la peça no són vàlides.');
	}

	const titleCa = cleanString(payload.title?.ca);
	if (!titleCa) failValidation('Cal un títol en català.');

	const descriptionCa = cleanString(payload.description?.ca);
	if (!descriptionCa) failValidation('Cal una descripció en català.');

	const slugCa = slugify(payload.slugs?.ca ?? payload.slug?.ca) || slugify(titleCa);
	if (!slugCa) failValidation('No s’ha pogut generar un slug vàlid per a la peça.');

	const rawId = cleanString(payload.id);
	const id = isCreate ? slugify(rawId || slugCa) : rawId;
	if (!id || !/^[a-z0-9][a-z0-9-]{0,59}$/.test(id)) {
		failValidation('L’identificador de la peça no és vàlid.');
	}

	const title = localizedWithFallback(payload.title, titleCa, 'title');
	const description = localizedWithFallback(payload.description, descriptionCa, 'description');

	const slugSource = payload.slugs ?? payload.slug ?? {};
	const slugs = {};
	for (const locale of LOCALES) {
		slugs[locale] = slugify(slugSource[locale]) || slugCa;
	}

	const meta = {};
	for (const locale of LOCALES) {
		meta[locale] = cleanString(payload.meta?.[locale]) || truncateMeta(description[locale]);
	}

	const made = MADE_OPTIONS.includes(payload.made) ? payload.made : 'hoji';
	const status = payload.status === undefined ? 'published' : payload.status;
	if (!LIFECYCLE_STATUSES.includes(status)) {
		failValidation('L’estat de publicació no és vàlid.');
	}

	const showInGallery = payload.showInGallery === undefined ? true : Boolean(payload.showInGallery);
	let featuredSlot = payload.featuredSlot ?? null;
	if (featuredSlot === '') featuredSlot = null;
	if (featuredSlot !== null && !FEATURED_SLOTS.includes(featuredSlot)) {
		failValidation('L’espai destacat de portada no és vàlid.');
	}
	if (status === 'archived') featuredSlot = null;

	let category;
	if (payload.category !== undefined && payload.category !== null && payload.category !== '') {
		if (!CATEGORIES.includes(payload.category)) failValidation('La categoria de la peça no és vàlida.');
		category = payload.category;
	}

	let size;
	if (payload.size !== undefined && payload.size !== null && payload.size !== '') {
		if (!SIZES.includes(payload.size)) failValidation('La mida de la peça no és vàlida.');
		size = payload.size;
	}

	let tags;
	if (payload.tags !== undefined && payload.tags !== null) {
		if (typeof payload.tags !== 'object' || Array.isArray(payload.tags)) {
			failValidation('Les etiquetes han de ser un objecte ca/es/en.');
		}
		const tagsCa = tagText(payload.tags.ca);
		if (!tagsCa && LOCALES.some((locale) => tagText(payload.tags[locale]))) {
			failValidation('Cal indicar les etiquetes en català abans dels altres idiomes.');
		}
		if (tagsCa) {
			tags = Object.fromEntries(LOCALES.map((locale) => [locale, tagText(payload.tags[locale]) || tagsCa]));
		}
	}

	let madeAt;
	const madeAtRaw = cleanString(payload.madeAt);
	if (madeAtRaw) {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(madeAtRaw)) {
			failValidation('La data de fabricació ha de tenir el format AAAA-MM-DD.');
		}
		madeAt = madeAtRaw;
	}

	const shopRaw = payload.shop ?? {};
	const shop = {
		available: Boolean(shopRaw.available),
		status: SHOP_STATUSES.includes(shopRaw.status) ? shopRaw.status : 'sold',
	};
	if (shopRaw.price !== undefined && shopRaw.price !== null && `${shopRaw.price}`.trim() !== '') {
		const price = Number(shopRaw.price);
		if (!Number.isInteger(price) || price < 0) failValidation('El preu ha de ser un enter ≥ 0.');
		shop.price = price;
	}
	const dimensions = cleanString(shopRaw.dimensions);
	if (dimensions) shop.dimensions = dimensions;
	const stripePriceId = cleanString(shopRaw.stripePriceId);
	if (stripePriceId) shop.stripePriceId = stripePriceId;

	const images = validateImages(payload.images, title, 'work.images', { allowEmpty: status === 'draft' });

	return {
		id,
		status,
		showInGallery,
		featuredSlot,
		slugs,
		title,
		description,
		meta,
		made,
		category,
		size,
		tags,
		madeAt,
		images,
		shop,
	};
}

export function validateExhibitionPayload(payload, { isCreate = false } = {}) {
	if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
		failValidation('Les dades de l’exposició no són vàlides.');
	}
	const titleCa = cleanString(payload.title?.ca);
	if (!titleCa) failValidation('Cal un títol en català.');
	const descriptionCa = cleanString(payload.description?.ca);
	if (!descriptionCa) failValidation('Cal una descripció en català.');
	const venueCa = cleanString(payload.venue?.ca);
	if (!venueCa) failValidation('Cal indicar el lloc en català.');

	const slug = slugify(payload.slug) || (isCreate ? slugify(titleCa) : '');
	if (!slug || !/^[a-z0-9][a-z0-9-]{0,59}$/.test(slug)) {
		failValidation('L’identificador (slug) de l’exposició no és vàlid.');
	}

	const status = payload.status === undefined ? 'published' : payload.status;
	if (!LIFECYCLE_STATUSES.includes(status)) {
		failValidation('L’estat de publicació de l’exposició no és vàlid.');
	}

	const venue = localizedWithFallback(payload.venue, venueCa, 'venue');
	const title = localizedWithFallback(payload.title, titleCa, 'title');
	const description = localizedWithFallback(payload.description, descriptionCa, 'description');
	const meta = {};
	for (const locale of LOCALES) {
		meta[locale] = cleanString(payload.meta?.[locale]) || truncateMeta(description[locale]);
	}
	const url = validateHttpUrl(payload.url, 'exhibition.url', { required: false });
	const images = validateImages(payload.images, title, 'exhibition.images', { allowEmpty: status === 'draft' });

	return { slug, status, url, venue, title, description, meta, images };
}

function validateSection(source, path) {
	if (!source || typeof source !== 'object' || Array.isArray(source)) {
		failValidation(`Falta l'apartat «${path}».`);
	}
	const title = cleanString(source.title);
	const body = cleanString(source.body);
	if (!title) failValidation(`Falta «${path}.title».`);
	if (!body) failValidation(`Falta «${path}.body».`);
	return { title, body };
}

export function validateEditorialPage(pageKey, payload) {
	if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
		failValidation(`Contingut invàlid per a la pàgina «${pageKey}».`);
	}

	if (pageKey === 'studio') {
		const brandName = cleanString(payload.brandName);
		const contactEmail = cleanString(payload.contactEmail);
		if (!brandName) failValidation('Cal indicar el nom de marca.');
		if (!contactEmail || !EMAIL_PATTERN.test(contactEmail)) failValidation('El correu de contacte no és vàlid.');
		const instagramUrl = validateHttpUrl(payload.instagramUrl, 'studio.instagramUrl', { required: true });
		return {
			brandName,
			contactEmail,
			instagramUrl,
			shopEnabled: Boolean(payload.shopEnabled),
			shopDisabledTitle: localizedStrict(payload.shopDisabledTitle, 'studio.shopDisabledTitle'),
			shopDisabledDescription: localizedStrict(payload.shopDisabledDescription, 'studio.shopDisabledDescription'),
		};
	}

	const output = {};
	for (const locale of LOCALES) {
		const entry = payload[locale];
		if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
			failValidation(`Falta l'idioma «${locale}» a «${pageKey}».`);
		}
		if (pageKey === 'home') {
			const normalized = {};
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
			]) {
				const text = cleanString(entry[key]);
				if (!text) failValidation(`Falta «home.${locale}.${key}».`);
				normalized[key] = text;
			}
			output[locale] = normalized;
			continue;
		}

		const eyebrow = cleanString(entry.eyebrow);
		const title = cleanString(entry.title);
		const lead = cleanString(entry.lead);
		if (!title) failValidation(`Falta «${pageKey}.${locale}.title».`);
		if (!lead) failValidation(`Falta «${pageKey}.${locale}.lead».`);

		if (pageKey === 'about') {
			const s2Link = {
				label: cleanString(entry.s2?.link?.label),
				url: validateHttpUrl(entry.s2?.link?.url, `about.${locale}.s2.link.url`, { required: true }),
			};
			if (!s2Link.label) failValidation(`Falta «about.${locale}.s2.link.label».`);
			const s3Link = {
				label: cleanString(entry.s3?.link?.label),
				url: validateHttpUrl(entry.s3?.link?.url, `about.${locale}.s3.link.url`, { required: true }),
			};
			if (!s3Link.label) failValidation(`Falta «about.${locale}.s3.link.label».`);

			output[locale] = {
				eyebrow,
				title,
				lead,
				s1: validateSection(entry.s1, `about.${locale}.s1`),
				s2: {
					...validateSection(entry.s2, `about.${locale}.s2`),
					link: s2Link,
					after: cleanString(entry.s2?.after),
				},
				s3: {
					...validateSection(entry.s3, `about.${locale}.s3`),
					link: s3Link,
					after: cleanString(entry.s3?.after),
				},
				s4: validateSection(entry.s4, `about.${locale}.s4`),
				s5: validateSection(entry.s5, `about.${locale}.s5`),
			};
			continue;
		}

		if (pageKey === 'legal') {
			const updated = cleanString(entry.updated);
			const linkLabel = cleanString(entry.s4?.linkLabel);
			if (!linkLabel) failValidation(`Falta «legal.${locale}.s4.linkLabel».`);
			if (!updated) failValidation(`Falta «legal.${locale}.updated».`);
			output[locale] = {
				eyebrow,
				title,
				lead,
				s2: validateSection(entry.s2, `legal.${locale}.s2`),
				s3: validateSection(entry.s3, `legal.${locale}.s3`),
				s4: { ...validateSection(entry.s4, `legal.${locale}.s4`), linkLabel },
				s5: validateSection(entry.s5, `legal.${locale}.s5`),
				s6: validateSection(entry.s6, `legal.${locale}.s6`),
				updated,
			};
			continue;
		}

		if (pageKey === 'cookies') {
			const updated = cleanString(entry.updated);
			if (!updated) failValidation(`Falta «cookies.${locale}.updated».`);
			output[locale] = {
				eyebrow,
				title,
				lead,
				s1: validateSection(entry.s1, `cookies.${locale}.s1`),
				s2: validateSection(entry.s2, `cookies.${locale}.s2`),
				s3: validateSection(entry.s3, `cookies.${locale}.s3`),
				s4: validateSection(entry.s4, `cookies.${locale}.s4`),
				s5: validateSection(entry.s5, `cookies.${locale}.s5`),
				updated,
			};
			continue;
		}

		failValidation(`Pàgina editorial desconeguda: «${pageKey}».`);
	}
	return output;
}
