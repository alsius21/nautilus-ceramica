import {
	defaultSnapshot,
	type ContentImage,
	type Exhibition,
	type ImageUrlResolver,
	type LocalizedText,
	type SiteSnapshot,
	type Work,
} from '@/lib/content';
import type { PieceCategory, PieceSize } from '@/lib/shop-discovery';

function svgPlaceholderDataUri(width: number, height: number, tone: string, label: string): string {
	const safeLabel = label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="${tone}"/>
  <ellipse cx="${Math.round(width * 0.5)}" cy="${Math.round(height * 0.52)}" rx="${Math.round(width * 0.24)}" ry="${Math.round(height * 0.28)}" fill="#26392f" fill-opacity="0.16"/>
  <text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" font-family="sans-serif" font-size="${Math.max(24, Math.round(Math.min(width, height) * 0.05))}" fill="#26392f" fill-opacity="0.55">${safeLabel}</text>
</svg>`;
	return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const TONES = ['#d7d9ce', '#c9d4c6', '#dccbc6', '#d8d0c1', '#c4d0d2'];

export const syntheticImageResolver: ImageUrlResolver = (image, target) => {
	const w = target.kind === 'variant' ? target.variant.width : image.width ?? 1200;
	const h = target.kind === 'variant' ? target.variant.height : image.height ?? 900;
	const hash = [...image.file].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
	const tone = TONES[hash % TONES.length] ?? '#d7d9ce';
	return svgPlaceholderDataUri(w, h, tone, `${w}×${h}`);
};

export function text(ca: string, es = ca, en = ca): LocalizedText {
	return { ca, es, en };
}

export function makeImage(
	file: string,
	dims: { width?: number; height?: number },
	label = file.split('/').pop() ?? 'ceramic',
): ContentImage {
	return {
		file,
		width: dims.width,
		height: dims.height,
		alt: text(`${label} — vista ceràmica`, `${label} — vista cerámica`, `${label} — ceramic view`),
	};
}

export const IMG_TALL = (id = 'tall-9-20') => makeImage(`works/synthetic/${id}`, { width: 923, height: 2048 }, id);
export const IMG_PORTRAIT = (id = 'portrait-3-4') => makeImage(`works/synthetic/${id}`, { width: 1200, height: 1600 }, id);
export const IMG_SQUARE = (id = 'square-1-1') => makeImage(`works/synthetic/${id}`, { width: 1440, height: 1440 }, id);
export const IMG_LANDSCAPE = (id = 'landscape-16-9') => makeImage(`works/synthetic/${id}`, { width: 1440, height: 754 }, id);
export const IMG_WIDE = (id = 'wide-21-9') => makeImage(`works/synthetic/${id}`, { width: 2100, height: 900 }, id);
export const IMG_NO_DIMS = (id = 'nodims') => makeImage(`works/synthetic/${id}`, {}, id);

export const LONG_COPY = {
	title: text(
		'Setrillera experimental d’esmalts minerals i cendra volcànica de la Garrotxa — Edició de taller extraordinària',
		'Aceitera experimental de esmaltes minerales y ceniza volcánica de la Garrotxa — Edición de taller extraordinaria',
		'Experimental stoneware oil cruet with mineral ash glazes and handmade pouring spout — Extended studio edition',
	),
	description: text(
		'Peça única modelada al torn amb gres refractari d’alta temperatura, doble cocció en atmosfera reductora i acabat setinat que combina terra ferrosa amb matisos celadon. Pensada per conviure amb la llum natural de la cuina i la taula diària, mantenint l’empremta directa dels dits.',
		'Pieza única torneada con gres refractario de alta temperatura, doble cocción en atmósfera reductora y acabado satinado que combina tierra ferrosa con matices celadón. Pensada para convivir con la luz natural de la cocina y la mesa diaria.',
		'One-of-a-kind wheel-thrown stoneware piece fired twice in reduction, finished in a satin iron-earth and celadon glaze designed to live comfortably in everyday kitchen light.',
	),
	brand: 'nautilusceramica · estudi de ceràmica artesanal de Barcelona',
	venue: text(
		'Museu del Càntir d’Argentona i Pavelló d’Exposicions Internacionals de Ceràmica Contemporània',
		'Museo del Cántaro de Argentona y Pabellón de Exposiciones Internacionales de Cerámica Contemporánea',
		'Argentona Ceramic Museum & International Contemporary Craft Exhibition Pavilion',
	),
};

export function makeWork(
	id: string,
	options: {
		title?: LocalizedText;
		description?: LocalizedText;
		category?: PieceCategory;
		size?: PieceSize;
		images?: ContentImage[];
		available?: boolean;
		status?: Work['shop']['status'];
		price?: number;
		dimensions?: string;
		madeAt?: string;
		featuredSlot?: Work['featuredSlot'];
		showInGallery?: boolean;
		tags?: LocalizedText;
	} = {},
): Work {
	const title = options.title ?? text(`Peça ${id}`, `Pieza ${id}`, `Piece ${id}`);
	const description =
		options.description ??
		text(`Descripció artesanal de la peça ${id}.`, `Descripción artesanal de la pieza ${id}.`, `Handmade description for ${id}.`);
	return {
		id,
		slugs: text(id, id, id),
		title,
		description,
		meta: description,
		made: 'hoji',
		category: options.category ?? 'bottle',
		size: options.size ?? 'medium',
		tags: options.tags ?? text('gres, blau, mat', 'gres, azul, mate', 'stoneware, blue, matte'),
		madeAt: options.madeAt,
		featuredSlot: options.featuredSlot,
		showInGallery: options.showInGallery ?? true,
		images: options.images ?? [IMG_PORTRAIT(`${id}-01`), IMG_TALL(`${id}-02`), IMG_SQUARE(`${id}-03`)],
		shop: {
			available: options.available ?? true,
			status: options.status ?? 'available',
			price: options.price,
			dimensions: options.dimensions,
		},
	};
}

export function makeExhibition(
	slug: string,
	options: {
		title?: LocalizedText;
		venue?: LocalizedText;
		description?: LocalizedText;
		url?: string;
		images?: ContentImage[];
	} = {},
): Exhibition {
	const title = options.title ?? text(`Exposició ${slug}`, `Exposición ${slug}`, `Exhibition ${slug}`);
	const description =
		options.description ??
		text(`Mostra pública de peces de taller ${slug}.`, `Muestra pública de piezas de taller ${slug}.`, `Public exhibition ${slug}.`);
	return {
		slug,
		url: options.url,
		venue: options.venue ?? text('Barcelona', 'Barcelona', 'Barcelona'),
		title,
		description,
		meta: description,
		images: options.images ?? [IMG_LANDSCAPE(`exhibitions/${slug}-cover`)],
	};
}

export function makeSnapshot(overrides: Partial<SiteSnapshot> = {}): SiteSnapshot {
	return {
		...structuredClone(defaultSnapshot),
		...overrides,
		studio: {
			...defaultSnapshot.studio,
			...(overrides.studio ?? {}),
		},
	};
}

export function makeManyWorks(count: number, longCopy = false): Work[] {
	const categories: PieceCategory[] = ['bottle', 'vase', 'bowl', 'plate', 'cup', 'juicer', 'sculpture', 'other'];
	const sizes: PieceSize[] = ['small', 'medium', 'large'];
	const factories = [IMG_TALL, IMG_PORTRAIT, IMG_SQUARE, IMG_LANDSCAPE, IMG_WIDE, IMG_NO_DIMS];
	return Array.from({ length: count }, (_, idx) => {
		const n = idx + 1;
		const imgFactory = factories[idx % factories.length] ?? IMG_SQUARE;
		const secondFactory = factories[(idx + 1) % factories.length] ?? IMG_PORTRAIT;
		return makeWork(`peca-${n}`, {
			category: categories[idx % categories.length],
			size: sizes[idx % sizes.length],
			featuredSlot: idx === 0 ? 'primary' : idx === 1 ? 'secondary' : undefined,
			price: idx % 4 === 0 ? undefined : 35 + idx * 5,
			status: idx % 4 === 0 ? 'inquiry' : idx % 5 === 0 ? 'made_to_order' : 'available',
			dimensions: idx % 3 === 0 ? undefined : `Ø ${8 + idx} · ${12 + idx} cm`,
			title: longCopy && idx % 3 === 0 ? LONG_COPY.title : text(`Gerro núm. ${n}`, `Jarrón núm. ${n}`, `Vase no. ${n}`),
			description: longCopy && idx % 2 === 0 ? LONG_COPY.description : undefined,
			images: [imgFactory(`work-${n}-1`), secondFactory(`work-${n}-2`), IMG_TALL(`work-${n}-3`), IMG_WIDE(`work-${n}-4`)],
		});
	});
}
