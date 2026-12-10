import React from 'react';
import {
	ArrowUpDown,
	LayoutDashboard,
	Minus,
	PanelRight,
	Pencil,
	Plus,
	SlidersHorizontal,
	Undo2,
} from 'lucide-react';
import type { Route } from '@/routes';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button';
import { Separator } from '../../ui/separator';
import { cn } from '../../ui/utils';
import type { BackofficeTab } from '../../lib/constants';
import type { EditablePageKey } from './studio-helpers';
import type { StudioCanvasMode, StudioOverlay, StudioUiAction } from './studio-reducer';

export function StudioDock({
	dockCollapsed,
	failedEmails,
	onOpenBackoffice,
	activeRoute,
	isCollectionRoute,
	activePageKey,
	hasServerPageDraft,
	activeHasDirtyOrDraft,
	saving,
	canvasMode,
	overlay,
	toolsOpen,
	dispatch,
	onAddEntity,
	onDiscardDraft,
	onSaveOrPublish,
}: {
	dockCollapsed: boolean;
	failedEmails: number;
	onOpenBackoffice: (tab?: BackofficeTab) => void;
	activeRoute: Route;
	isCollectionRoute: boolean;
	activePageKey: EditablePageKey | null;
	hasServerPageDraft: boolean;
	activeHasDirtyOrDraft: boolean;
	saving: boolean;
	canvasMode: StudioCanvasMode;
	overlay: StudioOverlay;
	toolsOpen: boolean;
	dispatch: React.Dispatch<StudioUiAction>;
	onAddEntity: (entityType: 'work' | 'exhibition', fromRoute?: string) => void;
	onDiscardDraft: () => void;
	onSaveOrPublish: (status: 'draft' | 'published') => void;
}) {
	const editMode = canvasMode !== 'browse';
	const reorderMode = canvasMode === 'reorder';
	const detailsOpen = overlay.kind === 'details';

	if (dockCollapsed) {
		return (
			<Button
				variant="outline"
				size="sm"
				aria-label="Mostrar barra de l’editor visual"
				aria-expanded={false}
				aria-controls="studio-dock"
				onClick={() => dispatch({ type: 'SET_DOCK_COLLAPSED', collapsed: false })}
				className="pointer-events-auto fixed bottom-4 right-4 z-30 rounded-full border-border bg-card/95 px-3.5 shadow-xl backdrop-blur-md"
			>
				<span
					className={cn(
						'size-2 rounded-full',
						editMode ? 'bg-emerald-600' : activeHasDirtyOrDraft ? 'bg-amber-600' : 'bg-muted-foreground/50',
					)}
					aria-hidden="true"
				/>
				Editor visual
			</Button>
		);
	}

	return (
		<nav
			id="studio-dock"
			aria-label="Barra de l’editor visual"
			className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-border bg-card/95 px-2.5 py-2 shadow-xl backdrop-blur-md"
		>
			<Badge
				variant={editMode ? 'published' : activeHasDirtyOrDraft ? 'draft' : 'outline'}
				className="gap-1.5 px-2.5 py-1 text-[11px] font-semibold"
			>
				<span
					className={cn(
						'size-1.5 rounded-full',
						editMode ? 'bg-emerald-700' : activeHasDirtyOrDraft ? 'bg-amber-700' : 'bg-muted-foreground',
					)}
					aria-hidden="true"
				/>
				Editor visual
			</Badge>

			<Button
				variant={editMode ? 'default' : 'outline'}
				size="sm"
				aria-pressed={editMode}
				onClick={() => dispatch({ type: 'TOGGLE_EDIT' })}
			>
				<Pencil className="size-3.5" aria-hidden="true" />
				{editMode ? 'Editant' : 'Editar'}
			</Button>

			{isCollectionRoute && (
				<>
					<Button
						variant={reorderMode ? 'secondary' : 'outline'}
						size="sm"
						aria-pressed={reorderMode}
						className={reorderMode ? 'border-accent bg-accent/15 text-foreground' : ''}
						onClick={() => dispatch({ type: 'TOGGLE_REORDER' })}
					>
						<ArrowUpDown className="size-3.5" aria-hidden="true" />
						Mode reordenar
					</Button>
					<Button
						variant="outline"
						size="sm"
						onClick={() =>
							onAddEntity(
								activeRoute.kind === 'exhibitions' ? 'exhibition' : 'work',
								activeRoute.kind,
							)
						}
					>
						<Plus className="size-3.5" aria-hidden="true" />
						<span className="sr-only">+ </span>
						{activeRoute.kind === 'exhibitions' ? 'Afegir exposició' : 'Afegir obra'}
					</Button>
				</>
			)}

			{(editMode || activeHasDirtyOrDraft) && !isCollectionRoute && (
				<>
					<Separator orientation="vertical" className="hidden sm:block" />
					{activePageKey && hasServerPageDraft && (
						<Button variant="ghost" size="sm" disabled={saving} onClick={onDiscardDraft}>
							<Undo2 className="size-3.5" aria-hidden="true" />
							Descartar esborrany
						</Button>
					)}
					<Button variant="outline" size="sm" disabled={saving} onClick={() => onSaveOrPublish('draft')}>
						Desar esborrany
					</Button>
					<Button variant="default" size="sm" disabled={saving} onClick={() => onSaveOrPublish('published')}>
						{saving ? 'Desant…' : 'Publicar'}
					</Button>
				</>
			)}

			<Separator orientation="vertical" className="hidden sm:block" />

			<Button
				variant={detailsOpen ? 'secondary' : 'outline'}
				size="sm"
				aria-expanded={detailsOpen}
				onClick={() => dispatch({ type: 'TOGGLE_DETAILS' })}
			>
				<PanelRight className="size-3.5" aria-hidden="true" />
				Detalls i SEO
			</Button>

			<Button
				variant={toolsOpen ? 'secondary' : 'outline'}
				size="sm"
				aria-expanded={toolsOpen}
				aria-controls="studio-extra-toolbar"
				onClick={() => dispatch({ type: 'TOGGLE_TOOLS' })}
			>
				<SlidersHorizontal className="size-3.5" aria-hidden="true" />
				Configuració
			</Button>

			<Button variant="outline" size="sm" onClick={() => onOpenBackoffice('works')}>
				<LayoutDashboard className="size-3.5" aria-hidden="true" />
				<span>Backoffice</span>
				{failedEmails > 0 && (
					<Badge variant="failed" className="px-1.5 py-0 text-[10px] tabular-nums">{failedEmails}</Badge>
				)}
			</Button>

			<Button
				variant="ghost"
				size="icon-sm"
				aria-label="Amagar barra d’eines"
				title="Amagar barra d’eines"
				onClick={() => dispatch({ type: 'SET_DOCK_COLLAPSED', collapsed: true })}
			>
				<Minus className="size-4" aria-hidden="true" />
			</Button>
		</nav>
	);
}
