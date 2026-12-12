import {
	LIFECYCLE_STATUSES,
	LOCALES,
	SchemaError,
	failValidation,
	validateEditorialPage,
	validateExhibitionPayload,
	validateWorkPayload,
} from './content-schema.mjs';

const PAGE_KEYS = ['about', 'legal', 'cookies', 'home', 'studio'];

function parseJson(raw, fallback = null) {
	if (typeof raw !== 'string' || !raw) return fallback;
	return JSON.parse(raw);
}

function rowToWork(row) {
	const shop = {
		available: Boolean(row.shop_available),
		status: row.shop_status,
	};
	if (row.shop_price !== null && row.shop_price !== undefined) shop.price = Number(row.shop_price);
	if (row.shop_dimensions) shop.dimensions = row.shop_dimensions;
	if (row.stripe_price_id) shop.stripePriceId = row.stripe_price_id;

	const work = {
		id: row.id,
		slugs: { ca: row.slug_ca, es: row.slug_es, en: row.slug_en },
		title: parseJson(row.title_json),
		description: parseJson(row.description_json),
		meta: parseJson(row.meta_json),
		made: row.made,
		status: row.status,
		sortOrder: Number(row.sort_order ?? 0),
		showInGallery: Boolean(row.show_in_gallery),
		images: parseJson(row.images_json, []),
		shop,
	};
	if (row.featured_slot) work.featuredSlot = row.featured_slot;
	if (row.category) work.category = row.category;
	if (row.size) work.size = row.size;
	const tags = parseJson(row.tags_json, null);
	if (tags) work.tags = tags;
	if (row.made_at) work.madeAt = row.made_at;
	if (row.added_at) work.addedAt = row.added_at;
	if (row.updated_at) work.updatedAt = row.updated_at;
	return work;
}

function rowToExhibition(row) {
	const exhibition = {
		slug: row.slug,
		status: row.status,
		sortOrder: Number(row.sort_order ?? 0),
		venue: parseJson(row.venue_json),
		title: parseJson(row.title_json),
		description: parseJson(row.description_json),
		meta: parseJson(row.meta_json),
		images: parseJson(row.images_json, []),
		updatedAt: row.updated_at,
	};
	if (row.url) exhibition.url = row.url;
	return exhibition;
}

function bumpVersionStmt(db, now) {
	return db
		.prepare(
			'INSERT INTO site_meta (id, content_version, updated_at) VALUES (1, 2, ?) ' +
				'ON CONFLICT(id) DO UPDATE SET content_version = site_meta.content_version + 1, updated_at = excluded.updated_at',
		)
		.bind(now);
}

export async function getContentVersion(db) {
	const meta = await db.prepare('SELECT content_version FROM site_meta WHERE id = 1').first();
	return meta ? Number(meta.content_version) : 1;
}

export async function loadPublicSnapshot(db) {
	const [metaRow, worksRes, exhibitionsRes, pagesRes] = await Promise.all([
		db.prepare('SELECT content_version FROM site_meta WHERE id = 1').first(),
		db.prepare("SELECT * FROM works WHERE status = 'published' ORDER BY sort_order ASC, added_at ASC").all(),
		db.prepare("SELECT * FROM exhibitions WHERE status = 'published' ORDER BY sort_order ASC, created_at ASC").all(),
		db.prepare('SELECT page_key, content_json FROM editorial_pages').all(),
	]);

	const pageMap = new Map();
	for (const row of pagesRes.results ?? []) {
		pageMap.set(row.page_key, parseJson(row.content_json));
	}
	if (!metaRow || PAGE_KEYS.some((key) => !pageMap.has(key))) {
		return null;
	}

	return {
		version: Number(metaRow.content_version ?? 1),
		works: (worksRes.results ?? []).map(rowToWork),
		exhibitions: (exhibitionsRes.results ?? []).map(rowToExhibition),
		about: pageMap.get('about'),
		legal: pageMap.get('legal'),
		cookies: pageMap.get('cookies'),
		home: pageMap.get('home'),
		studio: pageMap.get('studio'),
	};
}

export async function resolveSlugRedirect(db, entityType, locale, oldSlug) {
	const row = await db
		.prepare('SELECT new_slug FROM slug_redirects WHERE entity_type = ? AND locale = ? AND old_slug = ?')
		.bind(entityType, locale, oldSlug)
		.first();
	return row?.new_slug ?? null;
}

export async function listWorksAdmin(db, { status } = {}) {
	if (status && LIFECYCLE_STATUSES.includes(status)) {
		const res = await db
			.prepare('SELECT * FROM works WHERE status = ? ORDER BY sort_order ASC, added_at ASC')
			.bind(status)
			.all();
		return (res.results ?? []).map(rowToWork);
	}
	const res = await db.prepare('SELECT * FROM works ORDER BY sort_order ASC, added_at ASC').all();
	return (res.results ?? []).map(rowToWork);
}

export async function getWorkAdmin(db, id) {
	const row = await db.prepare('SELECT * FROM works WHERE id = ?').bind(id).first();
	return row ? rowToWork(row) : null;
}

async function assertUniqueWorkSlugs(db, slugs, excludeId = null) {
	for (const locale of LOCALES) {
		const col = `slug_${locale}`;
		const existing = excludeId
			? await db.prepare(`SELECT id FROM works WHERE ${col} = ? AND id != ?`).bind(slugs[locale], excludeId).first()
			: await db.prepare(`SELECT id FROM works WHERE ${col} = ?`).bind(slugs[locale]).first();
		if (existing) {
			throw new SchemaError(`Ja existeix una peça amb el slug «${slugs[locale]}» (${locale}).`, 409);
		}
	}
}

export async function upsertWork(db, rawPayload, actor = 'admin', { isCreate = false } = {}) {
	const work = validateWorkPayload(rawPayload, { isCreate });
	const existingRow = await db.prepare('SELECT * FROM works WHERE id = ?').bind(work.id).first();
	if (isCreate && existingRow) {
		throw new SchemaError(`Ja existeix una peça amb l'identificador «${work.id}».`, 409);
	}
	if (!isCreate && !existingRow) {
		throw new SchemaError(`No existeix cap peça amb l'identificador «${work.id}».`, 404);
	}

	await assertUniqueWorkSlugs(db, work.slugs, isCreate ? null : work.id);

	const now = new Date().toISOString();
	let sortOrder = Number(existingRow?.sort_order ?? 0);
	if (isCreate) {
		const maxRow = await db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM works').first();
		sortOrder = Number(maxRow?.max_order ?? -1) + 1;
	}
	const addedAt = existingRow?.added_at ?? now;

	const stmts = [];
	if (work.featuredSlot && work.status !== 'archived') {
		stmts.push(
			db
				.prepare("UPDATE works SET featured_slot = NULL, updated_at = ? WHERE featured_slot = ? AND id != ? AND status != 'archived'")
				.bind(now, work.featuredSlot, work.id),
		);
	}

	stmts.push(
		db
			.prepare(
				'INSERT INTO works (id, status, sort_order, show_in_gallery, featured_slot, slug_ca, slug_es, slug_en, title_json, description_json, meta_json, made, category, size, tags_json, made_at, shop_available, shop_status, shop_price, shop_dimensions, stripe_price_id, images_json, added_at, updated_at) ' +
					'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ' +
					'ON CONFLICT(id) DO UPDATE SET ' +
					'status = excluded.status, show_in_gallery = excluded.show_in_gallery, featured_slot = excluded.featured_slot, ' +
					'slug_ca = excluded.slug_ca, slug_es = excluded.slug_es, slug_en = excluded.slug_en, ' +
					'title_json = excluded.title_json, description_json = excluded.description_json, meta_json = excluded.meta_json, ' +
					'made = excluded.made, category = excluded.category, size = excluded.size, tags_json = excluded.tags_json, made_at = excluded.made_at, ' +
					'shop_available = excluded.shop_available, shop_status = excluded.shop_status, shop_price = excluded.shop_price, ' +
					'shop_dimensions = excluded.shop_dimensions, stripe_price_id = excluded.stripe_price_id, images_json = excluded.images_json, updated_at = excluded.updated_at',
			)
			.bind(
				work.id,
				work.status,
				sortOrder,
				work.showInGallery ? 1 : 0,
				work.featuredSlot ?? null,
				work.slugs.ca,
				work.slugs.es,
				work.slugs.en,
				JSON.stringify(work.title),
				JSON.stringify(work.description),
				JSON.stringify(work.meta),
				work.made,
				work.category ?? null,
				work.size ?? null,
				work.tags ? JSON.stringify(work.tags) : null,
				work.madeAt ?? null,
				work.shop.available ? 1 : 0,
				work.shop.status,
				work.shop.price ?? null,
				work.shop.dimensions ?? null,
				work.shop.stripePriceId ?? null,
				JSON.stringify(work.images),
				addedAt,
				now,
			),
	);

	// Track 301 redirects when an existing work's localized slug changes.
	if (existingRow) {
		for (const locale of LOCALES) {
			const oldSlug = existingRow[`slug_${locale}`];
			const newSlug = work.slugs[locale];
			if (oldSlug !== newSlug) {
				// Avoid self-loops if reverting back to a previously redirected slug.
				stmts.push(
					db
						.prepare("DELETE FROM slug_redirects WHERE entity_type = 'work' AND locale = ? AND old_slug = ?")
						.bind(locale, newSlug),
				);
				// Flatten redirect chains pointing to oldSlug so hops are always length 1.
				stmts.push(
					db
						.prepare("UPDATE slug_redirects SET new_slug = ? WHERE entity_type = 'work' AND entity_id = ? AND locale = ? AND new_slug = ?")
						.bind(newSlug, work.id, locale, oldSlug),
				);
				stmts.push(
					db
						.prepare(
							"INSERT INTO slug_redirects (entity_type, entity_id, locale, old_slug, new_slug, created_at) VALUES ('work', ?, ?, ?, ?, ?) " +
								'ON CONFLICT(entity_type, locale, old_slug) DO UPDATE SET entity_id = excluded.entity_id, new_slug = excluded.new_slug, created_at = excluded.created_at',
						)
						.bind(work.id, locale, oldSlug, newSlug, now),
				);
			}
		}
	}

	const savedSnapshot = { ...work, sortOrder, addedAt, updatedAt: now };
	stmts.push(
		db
			.prepare("INSERT INTO content_revisions (entity_type, entity_id, action, snapshot_json, actor, created_at) VALUES ('work', ?, ?, ?, ?, ?)")
			.bind(work.id, isCreate ? 'create' : 'update', JSON.stringify(savedSnapshot), actor, now),
	);
	stmts.push(bumpVersionStmt(db, now));

	await db.batch(stmts);
	return getWorkAdmin(db, work.id);
}

export async function setWorkStatus(db, id, status, actor = 'admin') {
	if (!LIFECYCLE_STATUSES.includes(status)) failValidation('Estat de peça no vàlid.');
	const existingRow = await db.prepare('SELECT * FROM works WHERE id = ?').bind(id).first();
	if (!existingRow) throw new SchemaError(`No existeix cap peça amb l'identificador «${id}».`, 404);

	const now = new Date().toISOString();
	let featuredSlot = status === 'archived' ? null : existingRow.featured_slot;
	if (featuredSlot && status !== 'archived') {
		const slotConflict = await db
			.prepare("SELECT id FROM works WHERE featured_slot = ? AND id != ? AND status != 'archived'")
			.bind(featuredSlot, id)
			.first();
		if (slotConflict) featuredSlot = null;
	}

	const workAfter = { ...rowToWork(existingRow), status, updatedAt: now };
	if (featuredSlot) workAfter.featuredSlot = featuredSlot;
	else delete workAfter.featuredSlot;

	await db.batch([
		db.prepare('UPDATE works SET status = ?, featured_slot = ?, updated_at = ? WHERE id = ?').bind(status, featuredSlot ?? null, now, id),
		db
			.prepare("INSERT INTO content_revisions (entity_type, entity_id, action, snapshot_json, actor, created_at) VALUES ('work', ?, 'status', ?, ?, ?)")
			.bind(id, JSON.stringify(workAfter), actor, now),
		bumpVersionStmt(db, now),
	]);
	return getWorkAdmin(db, id);
}

export async function reorderWorks(db, orderedIds) {
	if (!Array.isArray(orderedIds) || orderedIds.length === 0) failValidation('Cal indicar la llista ordenada d’identificadors.');
	const existing = await db.prepare('SELECT id FROM works ORDER BY sort_order ASC, added_at ASC').all();
	const currentIds = (existing.results ?? []).map((r) => r.id);
	const seen = new Set();
	const ordered = [];
	for (const id of orderedIds) {
		if (typeof id === 'string' && currentIds.includes(id) && !seen.has(id)) {
			seen.add(id);
			ordered.push(id);
		}
	}
	for (const id of currentIds) {
		if (!seen.has(id)) ordered.push(id);
	}

	const now = new Date().toISOString();
	const stmts = ordered.map((id, index) => db.prepare('UPDATE works SET sort_order = ?, updated_at = ? WHERE id = ?').bind(index, now, id));
	stmts.push(bumpVersionStmt(db, now));
	await db.batch(stmts);
	return listWorksAdmin(db);
}

export async function listExhibitionsAdmin(db, { status } = {}) {
	if (status && LIFECYCLE_STATUSES.includes(status)) {
		const res = await db
			.prepare('SELECT * FROM exhibitions WHERE status = ? ORDER BY sort_order ASC, created_at ASC')
			.bind(status)
			.all();
		return (res.results ?? []).map(rowToExhibition);
	}
	const res = await db.prepare('SELECT * FROM exhibitions ORDER BY sort_order ASC, created_at ASC').all();
	return (res.results ?? []).map(rowToExhibition);
}

export async function getExhibitionAdmin(db, slug) {
	const row = await db.prepare('SELECT * FROM exhibitions WHERE slug = ?').bind(slug).first();
	return row ? rowToExhibition(row) : null;
}

export async function upsertExhibition(db, rawPayload, actor = 'admin', { isCreate = false } = {}) {
	const exhibition = validateExhibitionPayload(rawPayload, { isCreate });
	const existingRow = await db.prepare('SELECT * FROM exhibitions WHERE slug = ?').bind(exhibition.slug).first();
	if (isCreate && existingRow) {
		throw new SchemaError(`Ja existeix una exposició amb el slug «${exhibition.slug}».`, 409);
	}
	if (!isCreate && !existingRow) {
		throw new SchemaError(`No existeix cap exposició amb el slug «${exhibition.slug}».`, 404);
	}

	const now = new Date().toISOString();
	let sortOrder = Number(existingRow?.sort_order ?? 0);
	if (isCreate) {
		const maxRow = await db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM exhibitions').first();
		sortOrder = Number(maxRow?.max_order ?? -1) + 1;
	}
	const createdAt = existingRow?.created_at ?? now;

	const savedSnapshot = { ...exhibition, sortOrder, updatedAt: now };
	await db.batch([
		db
			.prepare(
				'INSERT INTO exhibitions (slug, status, sort_order, url, venue_json, title_json, description_json, meta_json, images_json, created_at, updated_at) ' +
					'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ' +
					'ON CONFLICT(slug) DO UPDATE SET ' +
					'status = excluded.status, url = excluded.url, venue_json = excluded.venue_json, title_json = excluded.title_json, ' +
					'description_json = excluded.description_json, meta_json = excluded.meta_json, images_json = excluded.images_json, updated_at = excluded.updated_at',
			)
			.bind(
				exhibition.slug,
				exhibition.status,
				sortOrder,
				exhibition.url ?? null,
				JSON.stringify(exhibition.venue),
				JSON.stringify(exhibition.title),
				JSON.stringify(exhibition.description),
				JSON.stringify(exhibition.meta),
				JSON.stringify(exhibition.images),
				createdAt,
				now,
			),
		db
			.prepare("INSERT INTO content_revisions (entity_type, entity_id, action, snapshot_json, actor, created_at) VALUES ('exhibition', ?, ?, ?, ?, ?)")
			.bind(exhibition.slug, isCreate ? 'create' : 'update', JSON.stringify(savedSnapshot), actor, now),
		bumpVersionStmt(db, now),
	]);
	return getExhibitionAdmin(db, exhibition.slug);
}

export async function setExhibitionStatus(db, slug, status, actor = 'admin') {
	if (!LIFECYCLE_STATUSES.includes(status)) failValidation('Estat no vàlid.');
	const existingRow = await db.prepare('SELECT * FROM exhibitions WHERE slug = ?').bind(slug).first();
	if (!existingRow) throw new SchemaError(`No existeix cap exposició «${slug}».`, 404);
	const now = new Date().toISOString();
	const snapshot = { ...rowToExhibition(existingRow), status, updatedAt: now };
	await db.batch([
		db.prepare('UPDATE exhibitions SET status = ?, updated_at = ? WHERE slug = ?').bind(status, now, slug),
		db
			.prepare("INSERT INTO content_revisions (entity_type, entity_id, action, snapshot_json, actor, created_at) VALUES ('exhibition', ?, 'status', ?, ?, ?)")
			.bind(slug, JSON.stringify(snapshot), actor, now),
		bumpVersionStmt(db, now),
	]);
	return getExhibitionAdmin(db, slug);
}

export async function reorderExhibitions(db, orderedSlugs) {
	if (!Array.isArray(orderedSlugs) || orderedSlugs.length === 0) failValidation('Cal indicar la llista ordenada de slugs.');
	const existing = await db.prepare('SELECT slug FROM exhibitions ORDER BY sort_order ASC, created_at ASC').all();
	const current = (existing.results ?? []).map((r) => r.slug);
	const seen = new Set();
	const ordered = [];
	for (const slug of orderedSlugs) {
		if (typeof slug === 'string' && current.includes(slug) && !seen.has(slug)) {
			seen.add(slug);
			ordered.push(slug);
		}
	}
	for (const slug of current) {
		if (!seen.has(slug)) ordered.push(slug);
	}
	const now = new Date().toISOString();
	const stmts = ordered.map((slug, index) => db.prepare('UPDATE exhibitions SET sort_order = ?, updated_at = ? WHERE slug = ?').bind(index, now, slug));
	stmts.push(bumpVersionStmt(db, now));
	await db.batch(stmts);
	return listExhibitionsAdmin(db);
}

export async function listEditorialPagesAdmin(db) {
	const res = await db
		.prepare('SELECT page_key, content_json, updated_at, draft_json, draft_updated_at FROM editorial_pages')
		.all();
	const pages = {};
	for (const row of res.results ?? []) {
		pages[row.page_key] = {
			content: parseJson(row.content_json),
			updatedAt: row.updated_at,
			draft: parseJson(row.draft_json, null),
			draftUpdatedAt: row.draft_updated_at ?? null,
		};
	}
	return pages;
}

export async function saveEditorialPage(db, pageKey, rawContent, actor = 'admin') {
	if (!PAGE_KEYS.includes(pageKey)) failValidation(`Pàgina no editable: «${pageKey}».`, 404);
	const content = validateEditorialPage(pageKey, rawContent);
	const now = new Date().toISOString();
	await db.batch([
		db
			.prepare(
				'INSERT INTO editorial_pages (page_key, content_json, updated_at, draft_json, draft_updated_at) VALUES (?, ?, ?, NULL, NULL) ' +
					'ON CONFLICT(page_key) DO UPDATE SET content_json = excluded.content_json, updated_at = excluded.updated_at, draft_json = NULL, draft_updated_at = NULL',
			)
			.bind(pageKey, JSON.stringify(content), now),
		db
			.prepare("INSERT INTO content_revisions (entity_type, entity_id, action, snapshot_json, actor, created_at) VALUES ('page', ?, 'update', ?, ?, ?)")
			.bind(pageKey, JSON.stringify(content), actor, now),
		bumpVersionStmt(db, now),
	]);
	return { pageKey, content, updatedAt: now };
}

export async function saveEditorialPageDraft(db, pageKey, rawContent, actor = 'admin') {
	if (!PAGE_KEYS.includes(pageKey)) failValidation(`Pàgina no editable: «${pageKey}».`, 404);
	const content = validateEditorialPage(pageKey, rawContent);
	const now = new Date().toISOString();
	const existing = await db.prepare('SELECT page_key FROM editorial_pages WHERE page_key = ?').bind(pageKey).first();
	if (!existing) {
		throw new SchemaError(`No s’ha trobat la pàgina «${pageKey}».`, 404);
	}
	await db.batch([
		db.prepare('UPDATE editorial_pages SET draft_json = ?, draft_updated_at = ? WHERE page_key = ?').bind(JSON.stringify(content), now, pageKey),
		db
			.prepare('INSERT INTO editorial_draft_revisions (page_key, snapshot_json, actor, created_at) VALUES (?, ?, ?, ?)')
			.bind(pageKey, JSON.stringify(content), actor, now),
	]);
	return { pageKey, draft: content, draftUpdatedAt: now };
}

export async function discardEditorialPageDraft(db, pageKey) {
	if (!PAGE_KEYS.includes(pageKey)) failValidation(`Pàgina no editable: «${pageKey}».`, 404);
	await db.prepare('UPDATE editorial_pages SET draft_json = NULL, draft_updated_at = NULL WHERE page_key = ?').bind(pageKey).run();
	return { pageKey, discarded: true };
}

export async function listRevisions(db, entityType, entityId, limit = 25) {
	const res = await db
		.prepare('SELECT id, entity_type, entity_id, action, snapshot_json, actor, created_at FROM content_revisions WHERE entity_type = ? AND entity_id = ? ORDER BY id DESC LIMIT ?')
		.bind(entityType, entityId, limit)
		.all();
	return (res.results ?? []).map((row) => ({
		id: Number(row.id),
		entityType: row.entity_type,
		entityId: row.entity_id,
		action: row.action,
		snapshot: parseJson(row.snapshot_json),
		actor: row.actor,
		createdAt: row.created_at,
	}));
}

export async function revertRevision(db, revisionId, actor = 'admin') {
	const row = await db.prepare('SELECT * FROM content_revisions WHERE id = ?').bind(revisionId).first();
	if (!row) throw new SchemaError('No s’ha trobat la revisió indicada.', 404);
	const snapshot = parseJson(row.snapshot_json);
	const now = new Date().toISOString();

	if (row.entity_type === 'page') {
		const content = validateEditorialPage(row.entity_id, snapshot);
		await db.batch([
			db.prepare('UPDATE editorial_pages SET content_json = ?, updated_at = ?, draft_json = NULL, draft_updated_at = NULL WHERE page_key = ?').bind(JSON.stringify(content), now, row.entity_id),
			db
				.prepare("INSERT INTO content_revisions (entity_type, entity_id, action, snapshot_json, actor, created_at) VALUES ('page', ?, 'revert', ?, ?, ?)")
				.bind(row.entity_id, JSON.stringify(content), actor, now),
			bumpVersionStmt(db, now),
		]);
		return { entityType: 'page', entityId: row.entity_id, snapshot: content };
	}

	if (row.entity_type === 'work') {
		const work = validateWorkPayload({ ...snapshot, id: row.entity_id }, { isCreate: false });
		const existingRow = await db.prepare('SELECT * FROM works WHERE id = ?').bind(work.id).first();
		if (!existingRow) throw new SchemaError('La peça ja no existeix.', 404);
		await assertUniqueWorkSlugs(db, work.slugs, work.id);

		const stmts = [];
		if (work.featuredSlot && work.status !== 'archived') {
			stmts.push(
				db
					.prepare("UPDATE works SET featured_slot = NULL, updated_at = ? WHERE featured_slot = ? AND id != ? AND status != 'archived'")
					.bind(now, work.featuredSlot, work.id),
			);
		}
		stmts.push(
			db
				.prepare(
					'UPDATE works SET status = ?, show_in_gallery = ?, featured_slot = ?, slug_ca = ?, slug_es = ?, slug_en = ?, ' +
						'title_json = ?, description_json = ?, meta_json = ?, made = ?, category = ?, size = ?, tags_json = ?, made_at = ?, ' +
						'shop_available = ?, shop_status = ?, shop_price = ?, shop_dimensions = ?, stripe_price_id = ?, images_json = ?, updated_at = ? WHERE id = ?',
				)
				.bind(
					work.status,
					work.showInGallery ? 1 : 0,
					work.featuredSlot ?? null,
					work.slugs.ca,
					work.slugs.es,
					work.slugs.en,
					JSON.stringify(work.title),
					JSON.stringify(work.description),
					JSON.stringify(work.meta),
					work.made,
					work.category ?? null,
					work.size ?? null,
					work.tags ? JSON.stringify(work.tags) : null,
					work.madeAt ?? null,
					work.shop.available ? 1 : 0,
					work.shop.status,
					work.shop.price ?? null,
					work.shop.dimensions ?? null,
					work.shop.stripePriceId ?? null,
					JSON.stringify(work.images),
					now,
					work.id,
				),
		);
		for (const locale of LOCALES) {
			const oldSlug = existingRow[`slug_${locale}`];
			const newSlug = work.slugs[locale];
			if (oldSlug !== newSlug) {
				stmts.push(db.prepare("DELETE FROM slug_redirects WHERE entity_type = 'work' AND locale = ? AND old_slug = ?").bind(locale, newSlug));
				stmts.push(
					db
						.prepare("UPDATE slug_redirects SET new_slug = ? WHERE entity_type = 'work' AND entity_id = ? AND locale = ? AND new_slug = ?")
						.bind(newSlug, work.id, locale, oldSlug),
				);
				stmts.push(
					db
						.prepare(
							"INSERT INTO slug_redirects (entity_type, entity_id, locale, old_slug, new_slug, created_at) VALUES ('work', ?, ?, ?, ?, ?) " +
								'ON CONFLICT(entity_type, locale, old_slug) DO UPDATE SET entity_id = excluded.entity_id, new_slug = excluded.new_slug, created_at = excluded.created_at',
						)
						.bind(work.id, locale, oldSlug, newSlug, now),
				);
			}
		}
		const saved = { ...work, sortOrder: existingRow.sort_order, addedAt: existingRow.added_at, updatedAt: now };
		stmts.push(
			db
				.prepare("INSERT INTO content_revisions (entity_type, entity_id, action, snapshot_json, actor, created_at) VALUES ('work', ?, 'revert', ?, ?, ?)")
				.bind(work.id, JSON.stringify(saved), actor, now),
			bumpVersionStmt(db, now),
		);
		await db.batch(stmts);
		return { entityType: 'work', entityId: work.id, snapshot: await getWorkAdmin(db, work.id) };
	}

	if (row.entity_type === 'exhibition') {
		const exhibition = validateExhibitionPayload({ ...snapshot, slug: row.entity_id }, { isCreate: false });
		const saved = { ...exhibition, updatedAt: now };
		await db.batch([
			db
				.prepare(
					'UPDATE exhibitions SET status = ?, url = ?, venue_json = ?, title_json = ?, description_json = ?, meta_json = ?, images_json = ?, updated_at = ? WHERE slug = ?',
				)
				.bind(
					exhibition.status,
					exhibition.url ?? null,
					JSON.stringify(exhibition.venue),
					JSON.stringify(exhibition.title),
					JSON.stringify(exhibition.description),
					JSON.stringify(exhibition.meta),
					JSON.stringify(exhibition.images),
					now,
					exhibition.slug,
				),
			db
				.prepare("INSERT INTO content_revisions (entity_type, entity_id, action, snapshot_json, actor, created_at) VALUES ('exhibition', ?, 'revert', ?, ?, ?)")
				.bind(exhibition.slug, JSON.stringify(saved), actor, now),
			bumpVersionStmt(db, now),
		]);
		return { entityType: 'exhibition', entityId: exhibition.slug, snapshot: await getExhibitionAdmin(db, exhibition.slug) };
	}

	throw new SchemaError('Tipus de revisió desconegut.', 400);
}

export async function listRedirects(db) {
	const res = await db
		.prepare('SELECT id, entity_type, entity_id, locale, old_slug, new_slug, created_at FROM slug_redirects ORDER BY created_at DESC, id DESC')
		.all();
	return (res.results ?? []).map((row) => ({
		id: Number(row.id),
		entityType: row.entity_type,
		entityId: row.entity_id,
		locale: row.locale,
		oldSlug: row.old_slug,
		newSlug: row.new_slug,
		createdAt: row.created_at,
	}));
}

export async function deleteRedirect(db, id) {
	const result = await db.prepare('DELETE FROM slug_redirects WHERE id = ?').bind(id).run();
	return (result.meta?.changes ?? 0) > 0;
}

function collectImageKeysFromList(keys, images) {
	if (!Array.isArray(images)) return;
	for (const img of images) {
		if (!img || typeof img !== 'object') continue;
		for (const candidate of [img.r2Key, img.smallR2Key, img.ogR2Key]) {
			if (typeof candidate === 'string' && candidate) keys.add(candidate);
		}
		if (Array.isArray(img.variants)) {
			for (const variant of img.variants) {
				if (typeof variant?.r2Key === 'string' && variant.r2Key) keys.add(variant.r2Key);
			}
		}
	}
}

export async function collectReferencedR2Keys(db) {
	const keys = new Set();
	const [worksRes, exhibitionsRes, revisionsRes] = await Promise.all([
		db.prepare('SELECT images_json FROM works').all(),
		db.prepare('SELECT images_json FROM exhibitions').all(),
		db.prepare("SELECT snapshot_json FROM content_revisions WHERE entity_type IN ('work', 'exhibition')").all(),
	]);

	for (const row of worksRes.results ?? []) {
		collectImageKeysFromList(keys, parseJson(row.images_json, []));
	}
	for (const row of exhibitionsRes.results ?? []) {
		collectImageKeysFromList(keys, parseJson(row.images_json, []));
	}
	for (const row of revisionsRes.results ?? []) {
		const snapshot = parseJson(row.snapshot_json, null);
		collectImageKeysFromList(keys, snapshot?.images);
	}
	return keys;
}

const DICTIONARY_LOCALES = ['all', 'ca', 'es', 'en'];

export async function listDictionaryTerms(db) {
	const res = await db
		.prepare('SELECT term, locale, notes, created_by, created_at FROM studio_dictionary ORDER BY term COLLATE NOCASE ASC')
		.all();
	return (res.results ?? []).map((row) => ({
		term: row.term,
		locale: row.locale,
		notes: row.notes ?? '',
		createdBy: row.created_by ?? 'admin',
		createdAt: row.created_at,
	}));
}

export async function addDictionaryTerm(db, payload = {}, actor = 'admin') {
	const term = typeof payload.term === 'string' ? payload.term.trim() : '';
	if (!term || term.length > 64 || /[\r\n\t]/.test(term)) {
		failValidation('El terme del diccionari ha de tenir entre 1 i 64 caràcters en una sola línia.');
	}
	const locale = DICTIONARY_LOCALES.includes(payload.locale) ? payload.locale : 'all';
	const notes = typeof payload.notes === 'string' ? payload.notes.trim().slice(0, 160) : '';
	const now = new Date().toISOString();

	await db
		.prepare(
			'INSERT INTO studio_dictionary (term, locale, notes, created_by, created_at) VALUES (?, ?, ?, ?, ?) ' +
				'ON CONFLICT(term) DO UPDATE SET locale = excluded.locale, notes = excluded.notes, created_by = excluded.created_by, created_at = excluded.created_at',
		)
		.bind(term, locale, notes, actor, now)
		.run();

	return { term, locale, notes, createdBy: actor, createdAt: now };
}

export async function deleteDictionaryTerm(db, term) {
	const clean = typeof term === 'string' ? term.trim() : '';
	if (!clean) return false;
	const result = await db.prepare('DELETE FROM studio_dictionary WHERE term = ?').bind(clean).run();
	return (result.meta?.changes ?? 0) > 0;
}
