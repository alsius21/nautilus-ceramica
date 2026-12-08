import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import type { ContentLifecycleStatus, ExhibitionContent } from '@/lib/content';
import { ExhibitionForm } from './features/exhibitions/exhibition-form';
import { ExhibitionsList } from './features/exhibitions/exhibitions-list';
import {
	useExhibitionsQuery,
	useReorderExhibitionsMutation,
	useSetExhibitionStatusMutation,
} from './queries/cms';
import { Alert } from './ui/alert';
import { Button } from './ui/button';

export function ExhibitionsPanel() {
	const exhibitionsQuery = useExhibitionsQuery();
	const reorderMutation = useReorderExhibitionsMutation();
	const setStatusMutation = useSetExhibitionStatusMutation();

	const items = exhibitionsQuery.data ?? [];
	const loading = exhibitionsQuery.isLoading;

	const [editing, setEditing] = useState<{ open: boolean; item?: ExhibitionContent }>({ open: false });
	const [banner, setBanner] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);
	const [busySlug, setBusySlug] = useState<string | null>(null);

	const move = async (index: number, dir: -1 | 1) => {
		const target = index + dir;
		if (target < 0 || target >= items.length) return;
		const copy = [...items];
		[copy[index], copy[target]] = [copy[target]!, copy[index]!];
		try {
			await reorderMutation.mutateAsync(copy.map((e) => e.slug));
			setBanner({ text: 'Ordre d’exposicions actualitzat.', tone: 'ok' });
		} catch (err) {
			setBanner({ text: err instanceof Error ? err.message : 'Error ordenant exposicions.', tone: 'error' });
		}
	};

	const handleToggleStatus = async (ex: ExhibitionContent, nextStatus: ContentLifecycleStatus) => {
		setBusySlug(ex.slug);
		try {
			await setStatusMutation.mutateAsync({ slug: ex.slug, status: nextStatus });
		} finally {
			setBusySlug(null);
		}
	};

	if (editing.open) {
		return (
			<ExhibitionForm
				exhibition={editing.item}
				catalogExhibitions={items}
				onBack={() => setEditing({ open: false })}
				onSaved={async (saved) => {
					setBanner({ text: `Exposició «${saved.title.ca}» desada.`, tone: 'ok' });
					setEditing({ open: false });
				}}
			/>
		);
	}

	const loadError = exhibitionsQuery.error instanceof Error ? exhibitionsQuery.error.message : null;
	const activeBanner = banner ?? (loadError ? { text: loadError, tone: 'error' as const } : null);

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-end justify-between gap-4">
				<div className="space-y-1">
					<h1 className="font-display text-3xl sm:text-4xl font-normal tracking-tight text-foreground m-0">
						Exposicions
					</h1>
					<p className="text-sm text-muted-foreground m-0">
						Mostres, fires i projectes fora del taller.
					</p>
				</div>
				<Button variant="default" onClick={() => setEditing({ open: true })}>
					<Plus className="size-4" aria-hidden="true" />
					<span className="sr-only">+ </span>
					Nova exposició
				</Button>
			</div>

			{activeBanner && <Alert tone={activeBanner.tone}>{activeBanner.text}</Alert>}

			<ExhibitionsList
				items={items}
				loading={loading}
				busySlug={busySlug}
				onMove={move}
				onEdit={(item) => setEditing({ open: true, item })}
				onToggleStatus={handleToggleStatus}
			/>
		</div>
	);
}
