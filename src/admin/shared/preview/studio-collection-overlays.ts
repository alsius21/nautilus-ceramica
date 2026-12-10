import type { Route } from '@/routes';
import { createEl } from './preview-dom-utils';
import { postParent, type SyncState } from './preview-sync-store';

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

	const cards: Array<{ el: HTMLElement; id: string }> = [];
	if (route.kind === 'gallery') {
		rootEl.querySelectorAll<HTMLElement>('.studio-art-grid > li.studio-art-card').forEach((card) => {
			const id = card.querySelector('h2[id^="gallery-piece-"]')?.id?.slice('gallery-piece-'.length);
			if (id) cards.push({ el: card, id });
		});
	} else if (route.kind === 'shop') {
		rootEl.querySelectorAll<HTMLElement>('.studio-grid > article.studio-card[data-piece]').forEach((card) => {
			if (card.dataset.piece) cards.push({ el: card, id: card.dataset.piece });
		});
	} else {
		rootEl.querySelectorAll<HTMLElement>('.studio-exhibitions > article.studio-exhibit').forEach((card, idx) => {
			const slug = sync.snapshot.exhibitions[idx]?.slug;
			if (slug) cards.push({ el: card, id: slug });
		});
	}

	const orderedIds = cards.map((c) => c.id);
	let draggedId: string | null = null;
	const emitReorder = (nextIds: string[]) =>
		postParent({ type: 'NAUTILUS_STUDIO_REORDER', entityType, orderedIds: nextIds, scope: route.kind });

	const createStepBtn = (label: string, ariaLabel: string, disabled: boolean, fromIdx: number, toIdx: number) => {
		const btn = createEl(doc, 'button', 'studio-reorder-btn', label);
		btn.type = 'button';
		btn.disabled = disabled;
		btn.setAttribute('aria-label', ariaLabel);
		btn.addEventListener(
			'click',
			(event) => {
				event.preventDefault();
				event.stopPropagation();
				if (disabled) return;
				const next = [...orderedIds];
				[next[fromIdx], next[toIdx]] = [next[toIdx]!, next[fromIdx]!];
				emitReorder(next);
			},
			{ signal },
		);
		return btn;
	};

	cards.forEach(({ el: card, id }, index) => {
		card.dataset.studioCard = 'true';
		card.dataset.studioEntityType = entityType;
		card.dataset.studioEntityId = id;
		if (sync.selectedEntityId === id) card.dataset.studioSelected = 'true';
		card.querySelectorAll('img').forEach((img) => img.setAttribute('draggable', 'false'));

		const badges: string[] = [];
		let isHidden = false;
		const meta = isExhibitions ? sync.exhibitionMeta?.[id] : sync.workMeta?.[id];
		if (meta) {
			if (meta.status === 'draft') {
				badges.push('Esborrany');
				isHidden = true;
			} else if (meta.status === 'archived') {
				badges.push('Oculta / Arxivada');
				isHidden = true;
			} else if (!isExhibitions && route.kind === 'gallery' && 'showInGallery' in meta && !meta.showInGallery) {
				badges.push('Oculta de galeria');
				isHidden = true;
			}
			if (!isExhibitions && 'featuredSlot' in meta) {
				if (meta.featuredSlot === 'primary') badges.push('Portada 1');
				if (meta.featuredSlot === 'secondary') badges.push('Portada 2');
			}
		}
		if (isHidden) card.dataset.studioHidden = 'true';
		if (badges.length > 0) {
			const chips = createEl(doc, 'div', 'studio-status-chips');
			badges.forEach((b) => chips.appendChild(createEl(doc, 'span', 'studio-status-chip', b)));
			card.appendChild(chips);
		}

		card.setAttribute('draggable', 'true');
		card.addEventListener('dragstart', (event) => {
			draggedId = id;
			card.dataset.studioDragging = 'true';
			if (event.dataTransfer) {
				event.dataTransfer.effectAllowed = 'move';
				event.dataTransfer.setData('text/plain', id);
			}
		}, { signal });
		card.addEventListener('dragover', (event) => {
			event.preventDefault();
			if (draggedId === id) return;
			if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
			const rect = card.getBoundingClientRect();
			card.dataset.studioDrop = event.clientX <= rect.left + rect.width / 2 ? 'before' : 'after';
		}, { signal });
		card.addEventListener('dragleave', () => delete card.dataset.studioDrop, { signal });
		card.addEventListener('drop', (event) => {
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
		}, { signal });
		card.addEventListener('dragend', () => {
			draggedId = null;
			rootEl.querySelectorAll<HTMLElement>('[data-studio-drop], [data-studio-dragging]').forEach((n) => {
				delete n.dataset.studioDrop;
				delete n.dataset.studioDragging;
			});
		}, { signal });

		if (reorderMode) {
			const bar = createEl(doc, 'div', 'studio-reorder-bar');
			bar.append(
				createStepBtn('←', `Moure abans: ${id}`, index === 0, index - 1, index),
				createEl(doc, 'span', 'studio-reorder-pos', `#${index + 1}`),
				createStepBtn('→', `Moure després: ${id}`, index === orderedIds.length - 1, index, index + 1),
			);
			card.appendChild(bar);
		}

		if (editMode && !reorderMode) {
			card.addEventListener('click', (event) => {
				if ((event.target as HTMLElement | null)?.closest('[data-studio-injected="true"]')) return;
				event.preventDefault();
				event.stopPropagation();
				postParent({ type: 'NAUTILUS_STUDIO_SELECT_ENTITY', entityType, id });
			}, { signal });
			card.addEventListener('dblclick', (event) => {
				const link = card.querySelector<HTMLAnchorElement>('a[href]');
				if (!link) return;
				event.preventDefault();
				event.stopPropagation();
				postParent({ type: 'NAUTILUS_PREVIEW_NAVIGATE', pathname: new URL(link.href, window.location.origin).pathname });
			}, { signal });
		}
	});

	if (editMode && !reorderMode) {
		if (!isExhibitions) {
			const createAddWorkBtn = (cls: string) => {
				const btn = createEl(doc, 'button', cls);
				btn.type = 'button';
				btn.innerHTML = `<span class="studio-add-plus" aria-hidden="true">+</span><span>Afegir obra</span><small>Escollir plantilla i editar en directe</small>`;
				btn.addEventListener('click', () => postParent({ type: 'NAUTILUS_STUDIO_ADD', entityType: 'work', fromRoute: route.kind }), { signal });
				return btn;
			};
			const grid = rootEl.querySelector('.studio-art-grid') ?? rootEl.querySelector('.studio-grid');
			if (grid) {
				const addItem = createEl(doc, route.kind === 'gallery' ? 'li' : 'article', 'studio-add-card-wrap');
				addItem.appendChild(createAddWorkBtn('studio-add-card'));
				grid.prepend(addItem);
			} else {
				const host = rootEl.querySelector('.studio-archive-content') ?? rootEl.querySelector('.studio-catalog');
				host?.appendChild(createAddWorkBtn('studio-add-card studio-add-card-standalone'));
			}
		} else {
			const intro = rootEl.querySelector('.studio-exhibitions .studio-archive-intro');
			if (intro) {
				const btn = createEl(doc, 'button', 'studio-add-exhibition-btn');
				btn.type = 'button';
				btn.innerHTML = `<span aria-hidden="true">+</span> Afegir exposició`;
				btn.addEventListener('click', () => postParent({ type: 'NAUTILUS_STUDIO_ADD', entityType: 'exhibition', fromRoute: route.kind }), { signal });
				intro.insertAdjacentElement('afterend', btn);
			}
		}
	}
}
