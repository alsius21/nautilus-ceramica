import React, { useState } from 'react';
import { ExternalLink, Mail, RotateCw, ShieldAlert, Trash2 } from 'lucide-react';
import type { InquiryRecord } from './api';
import {
	useEraseInquiryPiiMutation,
	useInquiriesQuery,
	useInquiryDetailQuery,
	usePurgeExpiredInquiriesMutation,
	useRetryInquiryEmailMutation,
	useUpdateInquiryMutation,
} from './queries/cms';
import { Alert } from './ui/alert';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Label } from './ui/label';
import { NativeSelect } from './ui/native-select';
import { SegmentedControl, SegmentedOption } from './ui/segmented-control';
import { Separator } from './ui/separator';
import { Skeleton } from './ui/skeleton';
import { Textarea } from './ui/textarea';
import { cn } from './ui/utils';

const WORKFLOW_LABELS: Record<InquiryRecord['workflowStatus'], string> = {
	new: 'Nova',
	replied: 'Resposta',
	reserved: 'Reservada',
	closed: 'Tancada',
	spam: 'Spam',
};

const EMAIL_STATUS_LABELS: Record<InquiryRecord['emailStatus'], string> = {
	sent: 'Enviat',
	failed: 'Error d’enviament',
	pending: 'Pendent',
};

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
					<div className="space-y-2">
						{visible.map((item) => {
							const active = selected?.id === item.id;
							return (
								<button
									key={item.id}
									type="button"
									aria-current={active ? 'true' : undefined}
									onClick={() => selectItem(item.id)}
									className={cn(
										'inquiry-card w-full text-left rounded-xl border p-3.5 space-y-2 transition-all cursor-pointer',
										active
											? 'border-accent bg-card shadow-xs ring-1 ring-accent/30'
											: 'border-border bg-card/75 hover:bg-card',
									)}
								>
									<div className="flex items-center justify-between gap-2">
										<strong className="text-sm font-semibold text-foreground truncate">
											{item.erasedAt ? '[Dades anonimitzades · RGPD]' : item.customerName}
										</strong>
										<Badge variant={item.emailStatus}>{EMAIL_STATUS_LABELS[item.emailStatus]}</Badge>
									</div>
									<div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
										<Badge variant="outline">{WORKFLOW_LABELS[item.workflowStatus]}</Badge>
										<span className="truncate">{item.piecesText}</span>
									</div>
									<span className="block text-[11px] text-muted-foreground tabular-nums">
										{new Date(item.createdAt).toLocaleString('ca-ES')}
									</span>
								</button>
							);
						})}
					</div>

					{selected && (
						<article className="min-w-0">
							<Card>
								<CardHeader className="items-start">
									<div className="space-y-1">
										<CardTitle className="text-2xl">
											{selected.erasedAt ? 'Sol·licitud anonimitzada' : selected.customerName}
										</CardTitle>
										<CardDescription className="tabular-nums">
											{selected.erasedAt
												? `PII esborrat el ${new Date(selected.erasedAt).toLocaleString('ca-ES')}`
												: selected.customerEmail}
										</CardDescription>
									</div>
									<Badge variant={selected.emailStatus}>{EMAIL_STATUS_LABELS[selected.emailStatus]}</Badge>
								</CardHeader>

								<CardContent className="space-y-5">
									<div className="space-y-1">
										<Label>Peces sol·licitades ({selected.locale.toUpperCase()})</Label>
										<p className="text-sm font-medium text-foreground m-0">{selected.piecesText}</p>
									</div>

									<div className="space-y-1.5">
										<Label>Missatge</Label>
										<div className="rounded-lg border border-border bg-background/70 p-3.5 text-sm leading-relaxed whitespace-pre-wrap text-foreground">
											{selected.erasedAt ? '[Eliminat per sol·licitud RGPD]' : selected.message || '(Sense missatge)'}
										</div>
									</div>

									<div className="flex flex-wrap items-center gap-2">
										{selected.emailStatus !== 'sent' && !selected.erasedAt && (
											<Button variant="accent" disabled={busy} onClick={() => void handleRetry()}>
												<RotateCw className="size-3.5" aria-hidden="true" />
												Reintentar enviament
											</Button>
										)}
										{!selected.erasedAt && selected.customerEmail && (
											<a
												className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground hover:bg-muted/80 transition-colors"
												href={`mailto:${encodeURIComponent(selected.customerEmail)}?subject=${encodeURIComponent(`Re: Sol·licitud Nautilus — ${selected.piecesText}`)}`}
											>
												<Mail className="size-3.5" aria-hidden="true" />
												<span>Respondre per correu</span>
												<ExternalLink className="size-3 opacity-70" aria-hidden="true" />
												<span className="sr-only"> ↗</span>
											</a>
										)}
									</div>

									<Separator />

									<div className="space-y-3">
										<label className="block space-y-1.5 max-w-xs">
											<Label>Estat de gestió</Label>
											<NativeSelect
												value={workflowDraft}
												onChange={(e) => setWorkflowDraft(e.target.value as InquiryRecord['workflowStatus'])}
											>
												{(Object.keys(WORKFLOW_LABELS) as InquiryRecord['workflowStatus'][]).map((k) => (
													<option key={k} value={k}>{WORKFLOW_LABELS[k]}</option>
												))}
											</NativeSelect>
										</label>
										<label className="block space-y-1.5">
											<Label>Notes internes del taller</Label>
											<Textarea rows={3} value={notesDraft} onChange={(e) => setNotesDraft(e.target.value)} />
										</label>
										<div>
											<Button variant="default" disabled={busy} onClick={() => void handleSaveNotes()}>
												Desar gestió
											</Button>
										</div>
									</div>

									<Separator />

									<div className="space-y-2.5">
										<Label>Registre d’enviaments ({selected.emailLogs?.length ?? 0})</Label>
										{selected.emailLastError && <Alert tone="error">{selected.emailLastError}</Alert>}
										<ul className="divide-y divide-border m-0 p-0 list-none">
											{(selected.emailLogs ?? []).map((log) => (
												<li key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
													<span className="inline-flex items-center gap-2">
														<span className="font-mono text-muted-foreground">#{log.attemptNo}</span>
														<Badge variant={log.status}>{log.status}</Badge>
														<span className="text-muted-foreground">{log.triggeredBy}</span>
													</span>
													<span className="text-muted-foreground tabular-nums">
														{new Date(log.createdAt).toLocaleString('ca-ES')}
													</span>
												</li>
											))}
										</ul>
									</div>

									{!selected.erasedAt && (
										<>
											<Separator />
											<div>
												{!confirmErase ? (
													<Button variant="destructive" size="sm" disabled={busy} onClick={() => setConfirmErase(true)}>
														<Trash2 className="size-3.5" aria-hidden="true" />
														Esborrat RGPD
													</Button>
												) : (
													<Alert tone="error">
														<div className="flex flex-wrap items-center justify-between gap-3 w-full">
															<span>Aquesta acció anonimitza definitivament el nom, el correu i el missatge.</span>
															<div className="flex flex-wrap items-center gap-2">
																<Button variant="destructive" size="sm" disabled={busy} onClick={() => void handleErase()}>
																	Confirmar esborrat definitiu
																</Button>
																<Button variant="outline" size="sm" onClick={() => setConfirmErase(false)}>
																	Cancel·lar
																</Button>
															</div>
														</div>
													</Alert>
												)}
											</div>
										</>
									)}
								</CardContent>
							</Card>
						</article>
					)}
				</div>
			)}
		</div>
	);
}
