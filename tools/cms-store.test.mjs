import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createMigratedTestDb } from './d1-sqlite-shim.mjs';
import {
	getWorkAdmin,
	listEditorialPagesAdmin,
	listExhibitionsAdmin,
	listRedirects,
	listRevisions,
	listWorksAdmin,
	loadPublicSnapshot,
	reorderWorks,
	resolveSlugRedirect,
	revertRevision,
	saveEditorialPage,
	saveEditorialPageDraft,
	discardEditorialPageDraft,
	setWorkStatus,
	upsertExhibition,
	upsertWork,
} from '../workers/shared/d1-store.mjs';
import { SchemaError } from '../workers/shared/content-schema.mjs';

const root = path.resolve(import.meta.dirname, '..');

async function readJson(rel) {
	return JSON.parse(await readFile(path.join(root, 'src', 'content', rel), 'utf8'));
}

test('seed migrations load exact parity with src/content JSON files', async () => {
	const db = await createMigratedTestDb(root);
	try {
		const snapshot = await loadPublicSnapshot(db);
		assert.ok(snapshot);
		const [worksJson, exhibitionsJson, aboutJson, legalJson, cookiesJson, homeJson, studioJson] = await Promise.all([
			readJson('works.json'),
			readJson('exhibitions.json'),
			readJson('about.json'),
			readJson('legal.json'),
			readJson('cookies.json'),
			readJson('home.json'),
			readJson('studio.json'),
		]);

		assert.equal(snapshot.works.length, worksJson.length);
		assert.equal(snapshot.exhibitions.length, exhibitionsJson.length);
		assert.deepEqual(snapshot.about, aboutJson);
		assert.deepEqual(snapshot.legal, legalJson);
		assert.deepEqual(snapshot.cookies, cookiesJson);
		assert.deepEqual(snapshot.home, homeJson);
		assert.deepEqual(snapshot.studio, studioJson);
		assert.equal(snapshot.works.find((w) => w.featuredSlot === 'primary')?.id, 'plat-de-taller');
		assert.equal(snapshot.works.find((w) => w.featuredSlot === 'secondary')?.id, 'peces-descacs');
		assert.equal(snapshot.works.find((w) => w.id === 'calabaza-a-la-llotja')?.showInGallery, false);
	} finally {
		db.close();
	}
});

test('upsertWork supports creation, slug redirects with chain flattening, featured slot swap and archive', async () => {
	const db = await createMigratedTestDb(root);
	try {
		const created = await upsertWork(
			db,
			{
				title: { ca: 'Gerro Nou', es: 'Jarrón Nuevo', en: 'New Vase' },
				description: { ca: 'Descripció catalana', es: 'Descripción', en: 'Description' },
				slugs: { ca: 'gerro-nou', es: 'jarron-nuevo', en: 'new-vase' },
				made: 'hoji',
				status: 'published',
				featuredSlot: 'primary',
				category: 'vase',
				size: 'medium',
				shop: { available: true, status: 'available', price: 65, dimensions: '22 × 11 cm' },
				images: [
					{
						file: 'works/gerro-nou/a1b2c3d4e5f6',
						source: 'r2',
						r2Key: 'works/gerro-nou/a1b2c3d4e5f6-full.webp',
						smallR2Key: 'works/gerro-nou/a1b2c3d4e5f6-small.webp',
						ogR2Key: 'works/gerro-nou/a1b2c3d4e5f6-og.jpg',
						width: 1200,
						height: 1600,
						smallWidth: 680,
						alt: { ca: 'Gerro Nou', es: 'Jarrón Nuevo', en: 'New Vase' },
					},
				],
			},
			'zara@nautilusceramica.com',
			{ isCreate: true },
		);

		assert.equal(created.id, 'gerro-nou');
		assert.equal(created.featuredSlot, 'primary');

		// Previous primary piece must yield featuredSlot atomically
		const oldPrimary = await getWorkAdmin(db, 'plat-de-taller');
		assert.equal(oldPrimary.featuredSlot, undefined);

		// Rename slug twice -> redirect chain flattens to final slug
		await upsertWork(
			db,
			{ ...created, slugs: { ca: 'gerro-dos', es: 'jarron-dos', en: 'vase-two' } },
			'zara@nautilusceramica.com',
		);
		await upsertWork(
			db,
			{ ...created, slugs: { ca: 'gerro-tres', es: 'jarron-tres', en: 'vase-three' } },
			'zara@nautilusceramica.com',
		);

		assert.equal(await resolveSlugRedirect(db, 'work', 'ca', 'gerro-nou'), 'gerro-tres');
		assert.equal(await resolveSlugRedirect(db, 'work', 'ca', 'gerro-dos'), 'gerro-tres');

		// Reverting back to an old slug eliminates self-loops
		await upsertWork(
			db,
			{ ...created, slugs: { ca: 'gerro-nou', es: 'jarron-tres', en: 'vase-three' } },
			'zara@nautilusceramica.com',
		);
		assert.equal(await resolveSlugRedirect(db, 'work', 'ca', 'gerro-nou'), null);
		assert.equal(await resolveSlugRedirect(db, 'work', 'ca', 'gerro-tres'), 'gerro-nou');

		// Archiving removes work from public snapshot while keeping it in admin list
		await setWorkStatus(db, 'gerro-nou', 'archived', 'zara@nautilusceramica.com');
		const publicAfterArchive = await loadPublicSnapshot(db);
		assert.equal(publicAfterArchive.works.some((w) => w.id === 'gerro-nou'), false);
		const archivedList = await listWorksAdmin(db, { status: 'archived' });
		assert.equal(archivedList.length, 1);
		assert.equal(archivedList[0].id, 'gerro-nou');

		const redirects = await listRedirects(db);
		assert.ok(redirects.length >= 2);
	} finally {
		db.close();
	}
});

test('reorderWorks persists explicit sort order in public snapshot', async () => {
	const db = await createMigratedTestDb(root);
	try {
		const initial = await listWorksAdmin(db);
		const target = initial[initial.length - 1].id;
		const reorderedIds = [target, ...initial.slice(0, -1).map((w) => w.id)];
		await reorderWorks(db, reorderedIds);
		const snap = await loadPublicSnapshot(db);
		assert.equal(snap.works[0].id, target);
	} finally {
		db.close();
	}
});

test('editorial page edits validate schemas, reject unsafe URLs, and revert cleanly via revision history', async () => {
	const db = await createMigratedTestDb(root);
	try {
		const pages = await listEditorialPagesAdmin(db);
		const originalAbout = pages.about.content;

		await assert.rejects(
			() =>
				saveEditorialPage(db, 'about', {
					...originalAbout,
					ca: {
						...originalAbout.ca,
						s2: { ...originalAbout.ca.s2, link: { label: 'Bad', url: 'javascript:alert(1)' } },
					},
				}),
			(err) => err instanceof SchemaError && err.status === 400,
		);

		const editedAbout = {
			...originalAbout,
			ca: { ...originalAbout.ca, title: 'Sobre la Zara — Taller nou' },
		};
		await saveEditorialPage(db, 'about', editedAbout, 'zara@nautilusceramica.com');
		await saveEditorialPage(
			db,
			'about',
			{ ...originalAbout, ca: { ...originalAbout.ca, title: 'Tercera versió' } },
			'zara@nautilusceramica.com',
		);

		let snap = await loadPublicSnapshot(db);
		assert.equal(snap.about.ca.title, 'Tercera versió');

		const revisions = await listRevisions(db, 'page', 'about');
		assert.equal(revisions.length, 2);
		const earlierRevision = revisions[1];
		await revertRevision(db, earlierRevision.id, 'zara@nautilusceramica.com');

		snap = await loadPublicSnapshot(db);
		assert.equal(snap.about.ca.title, 'Sobre la Zara — Taller nou');
	} finally {
		db.close();
	}
});

test('exhibitions can be created, updated and hidden as draft', async () => {
	const db = await createMigratedTestDb(root);
	try {
		const created = await upsertExhibition(
			db,
			{
				slug: 'mostra-tardor',
				url: 'https://nautilusceramica.com/',
				status: 'draft',
				venue: { ca: 'Barcelona', es: 'Barcelona', en: 'Barcelona' },
				title: { ca: 'Mostra de tardor', es: 'Muestra de otoño', en: 'Autumn show' },
				description: { ca: 'Mostra de peces noves.', es: 'Muestra.', en: 'Showing.' },
				images: [{ file: 'exhibitions/exposicion_calabaza_en_llotja', width: 1440, height: 754, alt: { ca: 'Mostra' } }],
			},
			'zara@nautilusceramica.com',
			{ isCreate: true },
		);
		assert.equal(created.status, 'draft');
		let snap = await loadPublicSnapshot(db);
		assert.equal(snap.exhibitions.some((e) => e.slug === 'mostra-tardor'), false);

		await upsertExhibition(db, { ...created, status: 'published' }, 'zara@nautilusceramica.com');
		snap = await loadPublicSnapshot(db);
		assert.equal(snap.exhibitions.some((e) => e.slug === 'mostra-tardor'), true);
		const all = await listExhibitionsAdmin(db);
		assert.equal(all.length, 2);
	} finally {
		db.close();
	}
});

test('editorial drafts and zero-image entity drafts stay completely isolated from public snapshot', async () => {
	const db = await createMigratedTestDb(root);
	try {
		const initialPages = await listEditorialPagesAdmin(db);
		const origHome = initialPages.home.content;

		await saveEditorialPageDraft(db, 'home', {
			...origHome,
			ca: { ...origHome.ca, eyebrow: 'Esborrany Privat' },
		});

		const afterDraftPages = await listEditorialPagesAdmin(db);
		assert.equal(afterDraftPages.home.draft.ca.eyebrow, 'Esborrany Privat');
		assert.equal(afterDraftPages.home.content.ca.eyebrow, origHome.ca.eyebrow);

		let publicSnap = await loadPublicSnapshot(db);
		assert.equal(publicSnap.home.ca.eyebrow, origHome.ca.eyebrow);

		await discardEditorialPageDraft(db, 'home');
		const afterDiscard = await listEditorialPagesAdmin(db);
		assert.equal(afterDiscard.home.draft, null);

		await saveEditorialPageDraft(db, 'home', {
			...origHome,
			ca: { ...origHome.ca, eyebrow: 'Esborrany Per Publicar' },
		});
		await saveEditorialPage(
			db,
			'home',
			{ ...origHome, ca: { ...origHome.ca, eyebrow: 'Publicat Definitiu' } },
			'zara@nautilusceramica.com',
		);
		const afterPublish = await listEditorialPagesAdmin(db);
		assert.equal(afterPublish.home.draft, null);
		publicSnap = await loadPublicSnapshot(db);
		assert.equal(publicSnap.home.ca.eyebrow, 'Publicat Definitiu');

		// 0-image draft work & exhibition succeed in draft and fail with 400 if published
		const emptyDraftWork = await upsertWork(
			db,
			{
				title: { ca: 'Obra Sense Fotos' },
				description: { ca: 'Text inicial.' },
				status: 'draft',
				made: 'hoji',
				images: [],
				shop: { available: false, status: 'sold' },
			},
			'zara@nautilusceramica.com',
			{ isCreate: true },
		);
		assert.equal(emptyDraftWork.images.length, 0);
		assert.equal((await loadPublicSnapshot(db)).works.some((w) => w.id === emptyDraftWork.id), false);

		await assert.rejects(
			() => upsertWork(db, { ...emptyDraftWork, status: 'published' }, 'zara@nautilusceramica.com'),
			(err) => err instanceof SchemaError && err.status === 400,
		);

		const emptyDraftEx = await upsertExhibition(
			db,
			{
				slug: 'expo-sense-fotos',
				status: 'draft',
				venue: { ca: 'Girona' },
				title: { ca: 'Expo Sense Fotos' },
				description: { ca: 'Descripció.' },
				images: [],
			},
			'zara@nautilusceramica.com',
			{ isCreate: true },
		);
		assert.equal(emptyDraftEx.images.length, 0);
		assert.equal((await loadPublicSnapshot(db)).exhibitions.some((e) => e.slug === emptyDraftEx.slug), false);

		await assert.rejects(
			() => upsertExhibition(db, { ...emptyDraftEx, status: 'published' }, 'zara@nautilusceramica.com'),
			(err) => err instanceof SchemaError && err.status === 400,
		);
	} finally {
		db.close();
	}
});
