import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import type { ContentLifecycleStatus, ShopStatus, WorkContent } from '@/lib/content';
import {
	useDeleteRedirectMutation,
	usePatchWorkShopMutation,
	useRedirectsQuery,
	useReorderWorksMutation,
	useSetWorkStatusMutation,
	useWorksQuery,
} from './queries/cms';
import { LIFECYCLE_LABELS, SHOP_STATUS_LABELS } from './features/works/constants';
import { RedirectsCard } from './features/works/redirects-card';
import { WorkForm } from './features/works/work-form';
import { WorksList } from './features/works/works-list';
import { Alert } from './ui/alert';
import { Button } from './ui/button';

type FormMode = { kind: 'list' } | { kind: 'edit'; work?: WorkContent };

export function WorksPanel() {
	const worksQuery = useWorksQuery();
	const redirectsQuery = useRedirectsQuery();
	const reorderWorksMutation = useReorderWorksMutation();
	const patchShopMutation = usePatchWorkShopMutation();
	const setStatusMutation = useSetWorkStatusMutation();
	const deleteRedirectMutation = useDeleteRedirectMutation();

	const works = worksQuery.data ?? [];
	const redirects = redirectsQuery.data ?? [];

	const [filter, setFilter] = useState<'all' | ContentLifecycleStatus>('all');
	const [query, setQuery] = useState('');
	const [mode, setMode] = useState<FormMode>({ kind: 'list' });
	const [statusBanner, setStatusBanner] = useState<{ text: string; tone: 'ok' | 'error' | 'warn' } | null>(null);
	const [busyId, setBusyId] = useState<string | null>(null);

	const visible = works.filter((work) => {
		if (filter !== 'all' && (work.status ?? 'published') !== filter) return false;
		if (query.trim()) {
			const q = query.trim().toLowerCase();
			return (
				work.title.ca.toLowerCase().includes(q) ||
				work.slugs.ca.toLowerCase().includes(q) ||
				work.id.toLowerCase().includes(q)
			);
		}
		return true;
	});

	const handleMove = async (index: number, dir: -1 | 1) => {
		const target = index + dir;
		if (target < 0 || target >= works.length) return;
		const copy = [...works];
		[copy[index], copy[target]] = [copy[target]!, copy[index]!];
		try {
			await reorderWorksMutation.mutateAsync(copy.map((w) => w.id));
			setStatusBanner({ text: 'Ordre actualitzat.', tone: 'ok' });
		} catch (err) {
			setStatusBanner({ text: err instanceof Error ? err.message : 'No s’ha pogut desar l’ordre.', tone: 'error' });
		}
	};

	const handleQuickShopStatus = async (work: WorkContent, nextStatus: ShopStatus) => {
		setBusyId(work.id);
		try {
			const updated = await patchShopMutation.mutateAsync({ id: work.id, patch: { status: nextStatus } });
			setStatusBanner({ text: `«${updated.title.ca}» marcada com a ${SHOP_STATUS_LABELS[nextStatus].toLowerCase()}.`, tone: 'ok' });
		} catch (err) {
			setStatusBanner({ text: err instanceof Error ? err.message : 'Error actualitzant l’estat de botiga.', tone: 'error' });
		} finally {
			setBusyId(null);
		}
	};

	const handleLifecycleChange = async (work: WorkContent, nextStatus: ContentLifecycleStatus) => {
		setBusyId(work.id);
		try {
			const updated = await setStatusMutation.mutateAsync({ id: work.id, status: nextStatus });
			setStatusBanner({ text: `«${updated.title.ca}» → ${LIFECYCLE_LABELS[nextStatus]}.`, tone: 'ok' });
		} catch (err) {
			setStatusBanner({ text: err instanceof Error ? err.message : 'Error canviant l’estat.', tone: 'error' });
		} finally {
			setBusyId(null);
		}
	};

	if (mode.kind === 'edit') {
		return (
			<WorkForm
				work={mode.work}
				catalogWorks={works}
				redirects={redirects}
				onBack={() => setMode({ kind: 'list' })}
				onSaved={async (savedWork) => {
					setStatusBanner({ text: `Peça «${savedWork.title.ca}» desada correctament.`, tone: 'ok' });
					setMode({ kind: 'list' });
				}}
			/>
		);
	}

	const loadError = worksQuery.error instanceof Error ? worksQuery.error.message : null;
	const activeBanner = statusBanner ?? (loadError ? { text: loadError, tone: 'error' as const } : null);

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-end justify-between gap-4">
				<div className="space-y-1">
					<h1 className="font-display text-3xl sm:text-4xl font-normal tracking-tight text-foreground m-0">
						Obra i Botiga
					</h1>
					<p className="text-sm text-muted-foreground m-0">
						Afegeix peces, actualitza disponibilitat des del taller i ordena el catàleg.
					</p>
				</div>
				<Button variant="default" onClick={() => setMode({ kind: 'edit' })}>
					<Plus className="size-4" aria-hidden="true" />
					<span className="sr-only">+ </span>
					Nova peça
				</Button>
			</div>

			{activeBanner && <Alert tone={activeBanner.tone}>{activeBanner.text}</Alert>}

			<WorksList
				works={works}
				visible={visible}
				loading={worksQuery.isLoading}
				filter={filter}
				query={query}
				busyId={busyId}
				onFilterChange={setFilter}
				onQueryChange={setQuery}
				onQuickShopStatus={handleQuickShopStatus}
				onMove={handleMove}
				onEdit={(work) => setMode({ kind: 'edit', work })}
				onLifecycleChange={handleLifecycleChange}
			/>

			<RedirectsCard
				redirects={redirects}
				onDelete={(id) => deleteRedirectMutation.mutateAsync(id)}
			/>
		</div>
	);
}
