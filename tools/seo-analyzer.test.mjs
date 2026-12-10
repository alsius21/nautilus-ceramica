import test from 'node:test';
import assert from 'node:assert/strict';
import { measureSerpPixels, parseHeadForAudit, runSeoAudit } from '../src/admin/shared/seo/seo-rules.ts';
import * as ssrBundle from '../workers/site/generated/ssr-bundle.mjs';

function buildHead(pathname, snapshot, expectedSchemaType, overrides = {}) {
	const meta = ssrBundle.metaFor(pathname, snapshot);
	meta.imageWidth = 1200;
	meta.imageHeight = 630;
	const headHtml = ssrBundle.renderHead(meta, snapshot, 'https://nautilusceramica.com');
	return {
		headHtml,
		expectedSchemaType,
		...overrides,
	};
}

test('real SSR head emits VisualArtwork, Product, and ExhibitionEvent JSON-LD graphs', () => {
	const workRes = ssrBundle.renderDocument({
		pathname: '/galeria/plat-de-taller/',
		js: '/assets/app.js',
		css: ['/assets/app.css'],
		siteOrigin: 'https://nautilusceramica.com',
	});
	const workParsed = parseHeadForAudit(workRes.html);
	assert.equal(workParsed.structuredDataValid, true);
	assert.equal(workParsed.structuredData['@type'], 'VisualArtwork');
	assert.equal(workParsed.structuredData.artform, 'Ceràmica artesanal');

	const shopRes = ssrBundle.renderDocument({
		pathname: '/botiga/article/setrillera-terrosa/',
		js: '/assets/app.js',
		css: ['/assets/app.css'],
		siteOrigin: 'https://nautilusceramica.com',
	});
	const shopParsed = parseHeadForAudit(shopRes.html);
	assert.equal(shopParsed.structuredDataValid, true);
	assert.equal(shopParsed.structuredData['@type'], 'Product');
	assert.equal(shopParsed.structuredData.offers.priceCurrency, 'EUR');

	const exRes = ssrBundle.renderDocument({
		pathname: '/exposicions/argilla-2026/',
		js: '/assets/app.js',
		css: ['/assets/app.css'],
		siteOrigin: 'https://nautilusceramica.com',
	});
	const exParsed = parseHeadForAudit(exRes.html);
	assert.equal(exParsed.structuredDataValid, true);
	assert.equal(exParsed.structuredData['@type'], 'ExhibitionEvent');
	assert.equal(exParsed.structuredData.location.name, 'Argentona');
});

test('runSeoAudit detects pixel truncation, Catalan fallback duplication, duplicates, cover width, and redirect chains', () => {
	const longTitle = 'Gerro artesanal de gres amb esmalt celadon fet a mà al taller Hoji en edició única molt llarga';
	assert.ok(measureSerpPixels(`${longTitle} · nautilusceramica`, 'title') > 640);
	assert.ok(measureSerpPixels('Plat granadí · nautilusceramica', 'title') < 580);

	const clonedSnap = structuredClone(ssrBundle.defaultSnapshot ?? undefined);
	assert.ok(clonedSnap, 'Expected ssr-bundle to export defaultSnapshot or fallback');

	const work = {
		...clonedSnap.works[0],
		id: 'gerro-seo-test',
		slugs: { ca: 'gerro-seo-test', es: 'jarron-seo-test', en: 'vase-seo-test' },
		title: { ca: longTitle, es: longTitle, en: '' },
		description: {
			ca: 'Una peça única treballada amb gres d’alta temperatura i esmalt celadon suau.',
			es: 'Una peça única treballada amb gres d’alta temperatura i esmalt celadon suau.',
			en: '',
		},
		meta: {
			ca: 'Una peça única treballada amb gres d’alta temperatura i esmalt celadon suau.',
			es: 'Una peça única treballada amb gres d’alta temperatura i esmalt celadon suau.',
			en: '',
		},
		images: [
			{
				file: 'works/plat-de-taller/plato_en_taller_de_hoji',
				width: 800,
				height: 800,
				alt: { ca: longTitle, es: '', en: 'Handmade vase' },
			},
		],
	};

	const snapshot = { ...clonedSnap, works: [work, ...clonedSnap.works] };
	const peerTitle = `${work.title.ca} · nautilusceramica`;

	const report = runSeoAudit({
		entityStatus: 'published',
		checkTranslationParity: true,
		entityType: 'work',
		images: [{ width: 800, height: 800, alt: work.images[0].alt }],
		redirects: [
			{ entityType: 'work', entityId: 'gerro-seo-test', locale: 'ca', oldSlug: 'gerro-v1', newSlug: 'gerro-v2' },
			{ entityType: 'work', entityId: 'gerro-seo-test', locale: 'ca', oldSlug: 'gerro-v2', newSlug: 'gerro-seo-test' },
		],
		locales: {
			ca: buildHead('/galeria/gerro-seo-test/', snapshot, 'VisualArtwork', {
				locale: 'ca',
				url: 'https://nautilusceramica.com/galeria/gerro-seo-test/',
				activeSlug: 'gerro-seo-test',
				rawTitle: work.title.ca,
				rawDescription: work.description.ca,
				rawMeta: work.meta.ca,
				peers: [{ id: 'other', label: 'Peça existent', title: peerTitle, description: work.meta.ca }],
			}),
			es: buildHead('/es/galeria/jarron-seo-test/', snapshot, 'VisualArtwork', {
				locale: 'es',
				url: 'https://nautilusceramica.com/es/galeria/jarron-seo-test/',
				activeSlug: 'jarron-seo-test',
				rawTitle: work.title.es,
				rawDescription: work.description.es,
				rawMeta: work.meta.es,
				peers: [],
			}),
			en: buildHead('/en/gallery/vase-seo-test/', snapshot, 'VisualArtwork', {
				locale: 'en',
				url: 'https://nautilusceramica.com/en/gallery/vase-seo-test/',
				activeSlug: 'vase-seo-test',
				rawTitle: work.title.en,
				rawDescription: work.description.en,
				rawMeta: work.meta.en,
				peers: [],
			}),
		},
	});

	const codes = new Set(report.allIssues.map((i) => i.code));
	assert.equal(codes.has('title_too_wide'), true);
	assert.equal(codes.has('duplicate_title'), true);
	assert.equal(codes.has('duplicate_meta'), true);
	assert.equal(codes.has('copied_ca_description'), true);
	assert.equal(codes.has('untranslated_title'), true);
	assert.equal(codes.has('alt_equals_title'), true);
	assert.equal(codes.has('missing_alt'), true);
	assert.equal(codes.has('small_cover_image'), true);
	assert.equal(codes.has('redirect_chain'), true);
});
