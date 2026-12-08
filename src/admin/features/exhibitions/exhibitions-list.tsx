import React from 'react';
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, Pencil } from 'lucide-react';
import type { ContentLifecycleStatus, ExhibitionContent } from '@/lib/content';
import { previewImageSrc } from '../../api';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button';
import { Card } from '../../ui/card';
import { Skeleton } from '../../ui/skeleton';

const STATUS_LABELS: Record<ContentLifecycleStatus, string> = {
	published: 'Publicada',
	draft: 'Esborrany',
	archived: 'Arxivada',
};

export function ExhibitionsList({
	items,
	loading,
	busySlug,
	onMove,
	onEdit,
	onToggleStatus,
}: {
	items: ExhibitionContent[];
	loading: boolean;
	busySlug: string | null;
	onMove: (index: number, dir: -1 | 1) => Promise<void>;
	onEdit: (item: ExhibitionContent) => void;
	onToggleStatus: (item: ExhibitionContent, nextStatus: ContentLifecycleStatus) => Promise<void>;
}) {
	if (loading) {
		return (
			<Card className="divide-y divide-border p-4 space-y-3">
				{[0, 1].map((i) => (
					<div key={i} className="flex items-center gap-4 pt-3 first:pt-0">
						<Skeleton className="size-14 shrink-0 rounded-lg" />
						<div className="flex-1 space-y-2">
							<Skeleton className="h-5 w-44" />
							<Skeleton className="h-4 w-64 max-w-full" />
						</div>
					</div>
				))}
			</Card>
		);
	}

	if (items.length === 0) {
		return (
			<Card className="p-8 text-center">
				<p className="text-sm text-muted-foreground m-0">Encara no hi ha exposicions registrades.</p>
			</Card>
		);
	}

	return (
		<Card className="overflow-hidden divide-y divide-border">
			{items.map((ex, index) => {
				const status = ex.status ?? 'published';
				const cover = ex.images[0];
				const busy = busySlug === ex.slug;
				return (
					<article
						className="work-row flex flex-col gap-3 p-4 transition-colors hover:bg-muted/35 sm:flex-row sm:items-center sm:justify-between"
						key={ex.slug}
					>
						<div className="flex min-w-0 items-center gap-3.5">
							{cover ? (
								<img
									className="size-14 shrink-0 rounded-lg border border-border object-cover bg-muted"
									src={previewImageSrc(cover)}
									alt={cover.alt.ca}
								/>
							) : (
								<div className="size-14 shrink-0 rounded-lg border border-border bg-muted" />
							)}
							<div className="min-w-0 space-y-1">
								<h2 className="font-display text-xl font-normal leading-tight text-foreground truncate m-0">
									{ex.title.ca}
								</h2>
								<div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
									<Badge variant={status}>{STATUS_LABELS[status]}</Badge>
									<span className="font-medium text-foreground/85">{ex.venue.ca}</span>
									<span className="font-mono text-[11px] opacity-80">/{ex.slug}</span>
								</div>
							</div>
						</div>

						<div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
							<div className="inline-flex items-center gap-1">
								<Button
									variant="outline"
									size="icon-sm"
									disabled={index === 0}
									aria-label="Pujar exposició"
									onClick={() => void onMove(index, -1)}
								>
									<ArrowUp className="size-3.5" aria-hidden="true" />
								</Button>
								<Button
									variant="outline"
									size="icon-sm"
									disabled={index === items.length - 1}
									aria-label="Baixar exposició"
									onClick={() => void onMove(index, 1)}
								>
									<ArrowDown className="size-3.5" aria-hidden="true" />
								</Button>
							</div>

							<Button variant="outline" size="sm" onClick={() => onEdit(ex)}>
								<Pencil className="size-3.5" aria-hidden="true" />
								Editar
							</Button>

							<Button
								variant={status === 'archived' ? 'outline' : 'ghost'}
								size="sm"
								className={status === 'archived' ? '' : 'text-muted-foreground'}
								disabled={busy}
								onClick={() => void onToggleStatus(ex, status === 'archived' ? 'published' : 'archived')}
							>
								{status === 'archived' ? (
									<>
										<ArchiveRestore className="size-3.5" aria-hidden="true" />
										Restaurar
									</>
								) : (
									<>
										<Archive className="size-3.5" aria-hidden="true" />
										Arxivar
									</>
								)}
							</Button>
						</div>
					</article>
				);
			})}
		</Card>
	);
}
