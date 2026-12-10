import React, { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import type { InquiryRecord } from '../../lib/api';
import {
	useEraseInquiryPiiMutation,
	useInquiriesQuery,
	useInquiryDetailQuery,
	usePurgeExpiredInquiriesMutation,
	useRetryInquiryEmailMutation,
	useUpdateInquiryMutation,
} from '../../queries/cms';
import { Alert } from '../../ui/alert';
import { Button } from '../../ui/button';
import { Card } from '../../ui/card';
import { SegmentedControl, SegmentedOption } from '../../ui/segmented-control';
import { Skeleton } from '../../ui/skeleton';
import { InquiryDetail } from './inquiry-detail';
import { InquiryList } from './inquiry-list';

export function InquiriesPanel() {
	const inquiriesQuery = useInquiriesQuery();
	const updateMutation = useUpdateInquiryMutation();
	const retryMutation = useRetryInquiryEmailMutation();
	const eraseMutation = useEraseInquiryPiiMutation();
	const purgeMutation = usePurgeExpiredInquiriesMutation();

	const inquiries = inquiriesQuery.data ?? [];
	const loading = inquiriesQuery.isLoading;

	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [filter, setFilter] = useState<'all' | 'failed' | InquiryRecord['workflowStatus']>('all');
	const [confirmErase, setConfirmErase] = useState(false);
	const [draftsById, setDraftsById] = useState<
		Record<string, { notes: string; workflow: InquiryRecord['workflowStatus'] }>
	>({});
	const [banner, setBanner] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);

	const activeId =
		selectedId && inquiries.some((item) => item.id === selectedId)
			? selectedId
			: (inquiries[0]?.id ?? null);

	const detailQuery = useInquiryDetailQuery(activeId);
	const selected = detailQuery.data ?? inquiries.find((item) => item.id === activeId) ?? null;

	const currentDraft = selected ? draftsById[selected.id] : undefined;
	const notesDraft = currentDraft?.notes ?? selected?.adminNotes ?? '';
	const workflowDraft = currentDraft?.workflow ?? selected?.workflowStatus ?? 'new';

	const setNotesDraft = (notes: string) => {
		if (!selected) return;
		setDraftsById((curr) => ({
			...curr,
			[selected.id]: { notes, workflow: curr[selected.id]?.workflow ?? selected.workflowStatus },
		}));
	};

	const setWorkflowDraft = (workflow: InquiryRecord['workflowStatus']) => {
		if (!selected) return;
		setDraftsById((curr) => ({
			...curr,
			[selected.id]: { notes: curr[selected.id]?.notes ?? selected.adminNotes, workflow },
		}));
	};

	const selectItem = (id: string) => {
		setSelectedId(id);
		setConfirmErase(false);
		setBanner(null);
	};

	const visible = inquiries.filter((item) => {
		if (filter === 'all') return true;
		if (filter === 'failed') return item.emailStatus === 'failed';
		return item.workflowStatus === filter;
	});

	const filterCounts: Record<typeof filter, number> = {
		all: inquiries.length,
		failed: inquiries.filter((i) => i.emailStatus === 'failed').length,
		new: inquiries.filter((i) => i.workflowStatus === 'new').length,
		replied: inquiries.filter((i) => i.workflowStatus === 'replied').length,
		reserved: inquiries.filter((i) => i.workflowStatus === 'reserved').length,
		closed: inquiries.filter((i) => i.workflowStatus === 'closed').length,
		spam: inquiries.filter((i) => i.workflowStatus === 'spam').length,
	};

	const busy =
		updateMutation.isPending ||
		retryMutation.isPending ||
		eraseMutation.isPending ||
		purgeMutation.isPending;

	const handleSaveNotes = async () => {
		if (!selected) return;
		setBanner(null);
		try {
			await updateMutation.mutateAsync({
				id: selected.id,
				patch: { workflowStatus: workflowDraft, adminNotes: notesDraft },
			});
			setBanner({ text: 'Estat i notes desats.', tone: 'ok' });
		} catch (err) {
			setBanner({ text: err instanceof Error ? err.message : 'No s’ha pogut desar.', tone: 'error' });
		}
	};

	const handleRetry = async () => {
		if (!selected) return;
		setBanner(null);
		try {
			const res = await retryMutation.mutateAsync(selected.id);
			setBanner({
				text: res.ok ? 'Correu reenviat correctament.' : `Ha tornat a fallar: ${res.error ?? ''}`,
				tone: res.ok ? 'ok' : 'error',
			});
		} catch (err) {
			setBanner({ text: err instanceof Error ? err.message : 'Error reintentant enviament.', tone: 'error' });
		}
	};

	const handleErase = async () => {
		if (!selected) return;
		setBanner(null);
		try {
			await eraseMutation.mutateAsync(selected.id);
			setConfirmErase(false);
			setBanner({ text: 'Dades personals anonimitzades definitivament (RGPD).', tone: 'ok' });
		} catch (err) {
			setBanner({ text: err instanceof Error ? err.message : 'Error anonimitzant dades.', tone: 'error' });
		}
	};

	const handlePurgeExpired = async () => {
		try {
			const { purged } = await purgeMutation.mutateAsync();
			setBanner({ text: `Registres caducats anonimitzats: ${purged}.`, tone: 'ok' });
		} catch (err) {
			setBanner({ text: err instanceof Error ? err.message : 'Error en purga RGPD.', tone: 'error' });
		}
	};

	const queryError = inquiriesQuery.error ?? detailQuery.error;
	const activeBanner =
		banner ??
		(queryError instanceof Error ? { text: queryError.message, tone: 'error' as const } : null);

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-end justify-between gap-4">
				<div className="space-y-1">
					<h1 className="font-display text-3xl sm:text-4xl font-normal tracking-tight text-foreground m-0">
						Sol·licituds i correus
					</h1>
					<p className="text-sm text-muted-foreground m-0">
						Inbox transaccional, reintent de correus fallits i gestió RGPD.
					</p>
				</div>
				<Button variant="outline" disabled={busy} onClick={() => void handlePurgeExpired()}>
					<ShieldAlert className="size-4" aria-hidden="true" />
					Anonimitzar caducades (&gt;12 mesos)
				</Button>
			</div>

			{activeBanner && <Alert tone={activeBanner.tone}>{activeBanner.text}</Alert>}

			<SegmentedControl aria-label="Filtrar sol·licituds">
				{(
					[
						['all', 'Totes'],
						['failed', 'Error correu'],
						['new', 'Noves'],
						['replied', 'Respostes'],
						['reserved', 'Reservades'],
						['closed', 'Tancades'],
					] as const
				).map(([key, label]) => (
					<SegmentedOption key={key} active={filter === key} onClick={() => setFilter(key)}>
						<span>{label}</span>
						<span className="text-[11px] opacity-70 tabular-nums">{filterCounts[key]}</span>
					</SegmentedOption>
				))}
			</SegmentedControl>

			{loading ? (
				<Card className="p-6 space-y-3">
					<Skeleton className="h-14 w-full" />
					<Skeleton className="h-14 w-full" />
				</Card>
			) : visible.length === 0 ? (
				<Card className="p-8 text-center">
					<p className="text-sm text-muted-foreground m-0">No hi ha sol·licituds en aquesta vista.</p>
				</Card>
			) : (
				<div className="grid grid-cols-1 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] gap-5 items-start">
					<InquiryList
						items={visible}
						selectedId={selected?.id ?? null}
						onSelect={selectItem}
					/>

					{selected && (
						<InquiryDetail
							selected={selected}
							workflowDraft={workflowDraft}
							notesDraft={notesDraft}
							confirmErase={confirmErase}
							busy={busy}
							onChangeWorkflow={setWorkflowDraft}
							onChangeNotes={setNotesDraft}
							onSaveNotes={() => void handleSaveNotes()}
							onRetryEmail={() => void handleRetry()}
							onRequestErase={() => setConfirmErase(true)}
							onCancelErase={() => setConfirmErase(false)}
							onConfirmErase={() => void handleErase()}
						/>
					)}
				</div>
			)}
		</div>
	);
}
