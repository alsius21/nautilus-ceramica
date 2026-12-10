import React from 'react';
import { ArrowDown, ArrowUp, Archive, ArchiveRestore, Pencil, Search } from 'lucide-react';
import type { ContentLifecycleStatus, ShopStatus, WorkContent } from '@/lib/content';
import { previewImageSrc } from '../../lib/api';
import { LIFECYCLE_LABELS, SHOP_STATUS_LABELS } from '../../lib/constants';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button';
import { Card } from '../../ui/card';
import { Input } from '../../ui/input';
import { NativeSelect } from '../../ui/native-select';
import { SegmentedControl, SegmentedOption } from '../../ui/segmented-control';
import { Skeleton } from '../../ui/skeleton';

export function WorksList({
	works,
	visible,
	loading,
	filter,
	query,
	busyId,
	onFilterChange,
	onQueryChange,
	onQuickShopStatus,
	onMove,
	onEdit,
	onLifecycleChange,
}: {
	works: WorkContent[];
	visible: WorkContent[];
	loading: boolean;
	filter: 'all' | ContentLifecycleStatus;
	query: string;
	busyId: string | null;
	onFilterChange: (next: 'all' | ContentLifecycleStatus) => void;
	onQueryChange: (next: string) => void;
	onQuickShopStatus: (work: WorkContent, nextStatus: ShopStatus) => Promise<void>;
	onMove: (index: number, dir: -1 | 1) => Promise<void>;
	onEdit: (work: WorkContent) => void;
	onLifecycleChange: (work: WorkContent, nextStatus: ContentLifecycleStatus) => Promise<void>;
}) {
	const counts = {
		all: works.length,
		published: works.filter((w) => (w.status ?? 'published') === 'published').length,
		draft: works.filter((w) => w.status === 'draft').length,
		archived: works.filter((w) => w.status === 'archived').length,
	};

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<SegmentedControl aria-label="Filtrar peces per estat">
					{(['all', 'published', 'draft', 'archived'] as const).map((key) => (
						<SegmentedOption
							key={key}
							active={filter === key}
							onClick={() => onFilterChange(key)}
						>
							<span>{key === 'all' ? 'Totes' : LIFECYCLE_LABELS[key]}</span>
							<span className="text-[11px] opacity-70 tabular-nums">{counts[key]}</span>
						</SegmentedOption>
					))}
				</SegmentedControl>

				<label className="relative w-full sm:w-64">
					<span className="sr-only">Cercar peça</span>
					<Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
					<Input
						type="search"
						spellCheck={false}
						placeholder="Cercar per títol o slug…"
						className="pl-9 h-9 bg-card"
						value={query}
						onChange={(e) => onQueryChange(e.target.value)}
					/>
				</label>
			</div>

			{loading ? (
				<Card className="divide-y divide-border p-4 space-y-3">
					{[0, 1, 2].map((i) => (
						<div key={i} className="flex items-center gap-4 pt-3 first:pt-0">
							<Skeleton className="size-14 shrink-0 rounded-lg" />
							<div className="flex-1 space-y-2">
								<Skeleton className="h-5 w-48" />
								<Skeleton className="h-4 w-72 max-w-full" />
							</div>
						</div>
					))}
				</Card>
			) : visible.length === 0 ? (
				<Card className="p-8 text-center">
					<p className="text-sm text-muted-foreground m-0">
						No hi ha peces que coincideixin amb aquest filtre.
					</p>
				</Card>
			) : (
				<Card className="overflow-hidden divide-y divide-border">
					{visible.map((work) => {
						const fullIndex = works.findIndex((w) => w.id === work.id);
						const status = work.status ?? 'published';
						const cover = work.images[0];
						return (
							<article
								className="work-row flex flex-col gap-3 p-4 transition-colors hover:bg-muted/35 sm:flex-row sm:items-center sm:justify-between"
								key={work.id}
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
											{work.title.ca}
										</h2>
										<div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
											<Badge variant={status}>{LIFECYCLE_LABELS[status]}</Badge>
											{work.featuredSlot && (
												<Badge variant="accent">
													{work.featuredSlot === 'primary' ? 'Portada principal' : 'Portada secundària'}
												</Badge>
											)}
											{work.shop.available && (
												<span className="tabular-nums font-medium text-foreground/85">
													Botiga · {work.shop.price !== undefined ? `${work.shop.price} €` : 'A consultar'}
												</span>
											)}
											<span className="font-mono text-[11px] opacity-80">/{work.slugs.ca}</span>
										</div>
									</div>
								</div>

								<div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
									<label className="w-36">
										<span className="sr-only">Estat botiga per a {work.title.ca}</span>
										<NativeSelect
											size="sm"
											value={work.shop.status}
											disabled={busyId === work.id}
											onChange={(e) => void onQuickShopStatus(work, e.target.value as ShopStatus)}
										>
											{(Object.keys(SHOP_STATUS_LABELS) as ShopStatus[]).map((sKey) => (
												<option key={sKey} value={sKey}>
													{SHOP_STATUS_LABELS[sKey]}
												</option>
											))}
										</NativeSelect>
									</label>

									{filter === 'all' && !query && (
										<div className="inline-flex items-center gap-1">
											<Button
												variant="outline"
												size="icon-sm"
												disabled={fullIndex <= 0}
												aria-label="Pujar peça"
												onClick={() => void onMove(fullIndex, -1)}
											>
												<ArrowUp className="size-3.5" aria-hidden="true" />
											</Button>
											<Button
												variant="outline"
												size="icon-sm"
												disabled={fullIndex >= works.length - 1}
												aria-label="Baixar peça"
												onClick={() => void onMove(fullIndex, 1)}
											>
												<ArrowDown className="size-3.5" aria-hidden="true" />
											</Button>
										</div>
									)}

									<Button variant="outline" size="sm" onClick={() => onEdit(work)}>
										<Pencil className="size-3.5" aria-hidden="true" />
										Editar
									</Button>

									{status !== 'archived' ? (
										<Button
											variant="ghost"
											size="sm"
											className="text-muted-foreground"
											disabled={busyId === work.id}
											onClick={() => void onLifecycleChange(work, 'archived')}
										>
											<Archive className="size-3.5" aria-hidden="true" />
											Arxivar
										</Button>
									) : (
										<Button
											variant="outline"
											size="sm"
											disabled={busyId === work.id}
											onClick={() => void onLifecycleChange(work, 'published')}
										>
											<ArchiveRestore className="size-3.5" aria-hidden="true" />
											Restaurar
										</Button>
									)}
								</div>
							</article>
						);
					})}
				</Card>
			)}
		</div>
	);
}
