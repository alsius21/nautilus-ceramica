import type { Route } from '@/routes';
import { createEl } from './preview-dom-utils';
import { postParent } from './preview-sync-store';
import type { SyncState } from './preview-types';

export function applyStudioCollectionOverlays(
	rootEl: HTMLElement,
	sync: SyncState,
	route: Route,
	signal: AbortSignal,
) {
	const editMode = Boolean(sync.editMode);
	const reorderMode = Boolean(sync.reorderMode);
	const doc = rootEl.ownerDocument;
	const isExhibitions = route.kind === 'exhibitions';
	const entityType = isExhibitions ? 'exhibition' : 'work';

	type CardEntry = { el: HTMLElement; id: string };
	const cards: CardEntry[] = [];

	if (route.kind === 'gallery') {
		rootEl.querySelectorAll<HTMLElement>('.studio-art-grid > li.studio-art-card').forEach((card) => {
			const h2 = card.querySelector('h2[id^="gallery-piece-"]');
			const id = h2?.id?.slice('gallery-piece-'.length);
			if (id) cards.push({ el: card, id });
		});
	} else if (route.kind === 'shop') {
		rootEl.querySelectorAll<HTMLElement>('.studio-grid > article.studio-card[data-piece]').forEach((card) => {
			const id = card.dataset.piece;
			if (id) cards.push({ el: card, id });
		});
	} else {
		const exhibitionsList = Array.from(rootEl.querySelectorAll<HTMLElement>('.studio-exhibitions > article.studio-exhibit'));
		exhibitionsList.forEach((card, idx) => {
			const matched = sync.snapshot.exhibitions[idx]?.slug;
			if (matched) cards.push({ el: card, id: matched });
		});
	}

	const orderedIds = cards.map((c) => c.id);
	let draggedId: string | null = null;

	const emitReorder = (nextIds: string[]) => {
		postParent({
			type: 'NAUTILUS_STUDIO_REORDER',
			entityType,
			orderedIds: nextIds,
			scope: route.kind,
		});
	};

	cards.forEach(({ el: card, id }, index) => {
		card.dataset.studioCard = 'true';
		card.dataset.studioEntityType = entityType;
		card.dataset.studioEntityId = id;
		if (sync.selectedEntityId === id) {
			card.dataset.studioSelected = 'true';
		}

		// Disable native inner image ghost drag so the card drags cleanly
		card.querySelectorAll('img').forEach((img) => {
			img.setAttribute('draggable', 'false');
		});

		// Badges & hidden state
		const badges: string[] = [];
		let isHidden = false;
		if (!isExhibitions) {
			const meta = sync.workMeta?.[id];
			if (meta) {
				if (meta.status === 'draft') {
					badges.push('Esborrany');
					isHidden = true;
				} else if (meta.status === 'archived') {
					badges.push('Oculta / Arxivada');
					isHidden = true;
				} else if (route.kind === 'gallery' && !meta.showInGallery) {
					badges.push('Oculta de galeria');
					isHidden = true;
				}
				if (meta.featuredSlot === 'primary') badges.push('Portada 1');
				if (meta.featuredSlot === 'secondary') badges.push('Portada 2');
			}
		} else {
			const meta = sync.exhibitionMeta?.[id];
			if (meta) {
				if (meta.status === 'draft') {
					badges.push('Esborrany');
					isHidden = true;
				} else if (meta.status === 'archived') {
					badges.push('Oculta / Arxivada');
					isHidden = true;
				}
			}
		}
		if (isHidden) {
			card.dataset.studioHidden = 'true';
		}
		if (badges.length > 0) {
			const chips = createEl(doc, 'div', 'studio-status-chips');
			badges.forEach((b) => {
				chips.appendChild(createEl(doc, 'span', 'studio-status-chip', b));
			});
			card.appendChild(chips);
		}

		// Drag & drop handlers
		card.setAttribute('draggable', 'true');
		card.addEventListener(
			'dragstart',
			(event) => {
				draggedId = id;
				card.dataset.studioDragging = 'true';
				if (event.dataTransfer) {
					event.dataTransfer.effectAllowed = 'move';
					event.dataTransfer.setData('text/plain', id);
				}
			},
			{ signal },
		);
		card.addEventListener(
			'dragover',
			(event) => {
				event.preventDefault();
				const activeSource = draggedId;
				if (activeSource === id) return;
				if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
				const rect = card.getBoundingClientRect();
				const midX = rect.left + rect.width / 2;
				const before = event.clientX <= midX;
				card.dataset.studioDrop = before ? 'before' : 'after';
			},
			{ signal },
		);
		card.addEventListener(
			'dragleave',
			() => {
				delete card.dataset.studioDrop;
			},
			{ signal },
		);
		card.addEventListener(
			'drop',
			(event) => {
				event.preventDefault();
				const placeBefore = card.dataset.studioDrop === 'before';
				delete card.dataset.studioDrop;
				const sourceId = draggedId || event.dataTransfer?.getData('text/plain') || '';
				draggedId = null;
				if (!sourceId || sourceId === id || !orderedIds.includes(sourceId)) return;
				const remaining = orderedIds.filter((x) => x !== sourceId);
				const targetIdx = remaining.indexOf(id);
				if (targetIdx < 0) return;
				remaining.splice(placeBefore ? targetIdx : targetIdx + 1, 0, sourceId);
				emitReorder(remaining);
			},
			{ signal },
		);
		card.addEventListener(
			'dragend',
			() => {
				draggedId = null;
				rootEl.querySelectorAll<HTMLElement>('[data-studio-drop], [data-studio-dragging]').forEach((n) => {
					delete n.dataset.studioDrop;
					delete n.dataset.studioDragging;
				});
			},
			{ signal },
		);

		// Reorder mode explicit accessible buttons
		if (reorderMode) {
			const bar = createEl(doc, 'div', 'studio-reorder-bar');
			const prevBtn = createEl(doc, 'button', 'studio-reorder-btn', '←');
			prevBtn.type = 'button';
			prevBtn.disabled = index === 0;
			prevBtn.setAttribute('aria-label', `Moure abans: ${id}`);
			prevBtn.addEventListener(
				'click',
				(event) => {
					event.preventDefault();
					event.stopPropagation();
					if (index === 0) return;
					const next = [...orderedIds];
					[next[index - 1], next[index]] = [next[index]!, next[index - 1]!];
					emitReorder(next);
				},
				{ signal },
			);
			const pos = createEl(doc, 'span', 'studio-reorder-pos', `#${index + 1}`);
			const nextBtn = createEl(doc, 'button', 'studio-reorder-btn', '→');
			nextBtn.type = 'button';
			nextBtn.disabled = index === orderedIds.length - 1;
			nextBtn.setAttribute('aria-label', `Moure després: ${id}`);
			nextBtn.addEventListener(
				'click',
				(event) => {
					event.preventDefault();
					event.stopPropagation();
					if (index >= orderedIds.length - 1) return;
					const next = [...orderedIds];
					[next[index], next[index + 1]] = [next[index + 1]!, next[index]!];
					emitReorder(next);
				},
				{ signal },
			);
			bar.append(prevBtn, pos, nextBtn);
			card.appendChild(bar);
		}

		// Card click in Edit mode selects card (double click opens page)
		if (editMode && !reorderMode) {
			card.addEventListener(
				'click',
				(event) => {
					const t = event.target as HTMLElement | null;
					if (t?.closest('[data-studio-injected="true"]')) return;
					event.preventDefault();
					event.stopPropagation();
					postParent({ type: 'NAUTILUS_STUDIO_SELECT_ENTITY', entityType, id });
				},
				{ signal },
			);
			card.addEventListener(
				'dblclick',
				(event) => {
					const link = card.querySelector<HTMLAnchorElement>('a[href]');
					if (!link) return;
					event.preventDefault();
					event.stopPropagation();
					const pathname = new URL(link.href, window.location.origin).pathname;
					postParent({ type: 'NAUTILUS_PREVIEW_NAVIGATE', pathname });
				},
				{ signal },
			);
		}
	});

	// Inject + Afegir obra / + Afegir exposició directly on the collection canvas
	if (editMode && !reorderMode) {
		if (!isExhibitions) {
			const grid =
				rootEl.querySelector('.studio-art-grid') ??
				rootEl.querySelector('.studio-grid');
			if (grid) {
				const tagName = route.kind === 'gallery' ? 'li' : 'article';
				const addItem = createEl(doc, tagName, 'studio-add-card-wrap');
				const btn = createEl(doc, 'button', 'studio-add-card');
				btn.type = 'button';
				btn.innerHTML = `<span class="studio-add-plus" aria-hidden="true">+</span><span>Afegir obra</span><small>Escollir plantilla i editar en directe</small>`;
				btn.addEventListener(
					'click',
					() => postParent({ type: 'NAUTILUS_STUDIO_ADD', entityType: 'work', fromRoute: route.kind }),
					{ signal },
				);
				addItem.appendChild(btn);
				grid.prepend(addItem);
			} else {
				const host = rootEl.querySelector('.studio-archive-content') ?? rootEl.querySelector('.studio-catalog');
				if (host) {
					const btn = createEl(doc, 'button', 'studio-add-card studio-add-card-standalone');
					btn.type = 'button';
					btn.innerHTML = `<span class="studio-add-plus" aria-hidden="true">+</span><span>Afegir obra</span><small>Escollir plantilla i editar en directe</small>`;
					btn.addEventListener(
						'click',
						() => postParent({ type: 'NAUTILUS_STUDIO_ADD', entityType: 'work', fromRoute: route.kind }),
						{ signal },
					);
					host.appendChild(btn);
				}
			}
		} else {
			const intro = rootEl.querySelector('.studio-exhibitions .studio-archive-intro');
			if (intro) {
				const btn = createEl(doc, 'button', 'studio-add-exhibition-btn');
				btn.type = 'button';
				btn.innerHTML = `<span aria-hidden="true">+</span> Afegir exposició`;
				btn.addEventListener(
					'click',
					() => postParent({ type: 'NAUTILUS_STUDIO_ADD', entityType: 'exhibition', fromRoute: route.kind }),
					{ signal },
				);
				intro.insertAdjacentElement('afterend', btn);
			}
		}
	}
}
