import React, { useState } from 'react';
import type { InquiryRecord } from './api';
import {
	useEraseInquiryPiiMutation,
	useInquiriesQuery,
	useInquiryDetailQuery,
	usePurgeExpiredInquiriesMutation,
	useRetryInquiryEmailMutation,
	useUpdateInquiryMutation,
} from './queries/cms';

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
			[selected.id]: {
				notes,
				workflow: curr[selected.id]?.workflow ?? selected.workflowStatus,
			},
		}));
	};

	const setWorkflowDraft = (workflow: InquiryRecord['workflowStatus']) => {
		if (!selected) return;
		setDraftsById((curr) => ({
			...curr,
			[selected.id]: {
				notes: curr[selected.id]?.notes ?? selected.adminNotes,
				workflow,
			},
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
		<div className="stack-lg">
			<div className="admin-toolbar">
				<div>
					<h1 className="admin-title">Sol·licituds i correus</h1>
					<p className="admin-subtitle">Inbox transaccional, reintent de correus fallits i gestió RGPD.</p>
				</div>
				<button type="button" className="btn" disabled={busy} onClick={() => void handlePurgeExpired()}>
					Anonimitzar caducades (&gt;12 mesos)
				</button>
			</div>

			{activeBanner && <p className="status-banner" data-tone={activeBanner.tone} role="status">{activeBanner.text}</p>}

			<div className="admin-pills">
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
					<button
						key={key}
						type="button"
						className="pill-btn"
						aria-pressed={filter === key}
						onClick={() => setFilter(key)}
					>
						{label}
					</button>
				))}
			</div>

			{loading ? (
				<p className="field-hint">Carregant sol·licituds…</p>
			) : visible.length === 0 ? (
				<div className="admin-card">
					<p className="field-hint" style={{ margin: 0 }}>No hi ha sol·licituds en aquesta vista.</p>
				</div>
			) : (
				<div className="inquiry-layout">
					<div className="stack-sm">
						{visible.map((item) => (
							<button
								key={item.id}
								type="button"
								className="inquiry-card"
								aria-current={selected?.id === item.id ? 'true' : undefined}
								onClick={() => selectItem(item.id)}
							>
								<div className="work-row-meta" style={{ justifyContent: 'space-between' }}>
									<strong>{item.erasedAt ? '[Dades anonimitzades · RGPD]' : item.customerName}</strong>
									<span className="tag" data-tone={item.emailStatus}>{EMAIL_STATUS_LABELS[item.emailStatus]}</span>
								</div>
								<div className="work-row-meta">
									<span className="tag">{WORKFLOW_LABELS[item.workflowStatus]}</span>
									<span>{item.piecesText}</span>
								</div>
								<span className="field-hint">{new Date(item.createdAt).toLocaleString('ca-ES')}</span>
							</button>
						))}
					</div>

					{selected && (
						<article className="admin-card stack-md">
							<div className="admin-toolbar" style={{ marginBottom: 0 }}>
								<div>
									<h2 style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 400 }}>
										{selected.erasedAt ? 'Sol·licitud anonimitzada' : selected.customerName}
									</h2>
									<p className="field-hint" style={{ margin: '0.2rem 0 0' }}>
										{selected.erasedAt
											? `PII esborrat el ${new Date(selected.erasedAt).toLocaleString('ca-ES')}`
											: selected.customerEmail}
									</p>
								</div>
								<span className="tag" data-tone={selected.emailStatus}>{EMAIL_STATUS_LABELS[selected.emailStatus]}</span>
							</div>

							<div className="stack-sm">
								<span className="field-label">Peces sol·licitades ({selected.locale.toUpperCase()})</span>
								<p style={{ margin: 0 }}>{selected.piecesText}</p>
							</div>

							<div className="stack-sm">
								<span className="field-label">Missatge</span>
								<p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
									{selected.erasedAt ? '[Eliminat per sol·licitud RGPD]' : selected.message || '(Sense missatge)'}
								</p>
							</div>

							<div className="admin-actions-bar">
								{selected.emailStatus !== 'sent' && !selected.erasedAt && (
									<button type="button" className="btn btn-accent" disabled={busy} onClick={() => void handleRetry()}>
										Reintentar enviament
									</button>
								)}
								{!selected.erasedAt && selected.customerEmail && (
									<a
										className="btn"
										href={`mailto:${encodeURIComponent(selected.customerEmail)}?subject=${encodeURIComponent(`Re: Sol·licitud Nautilus — ${selected.piecesText}`)}`}
									>
										Respondre per correu ↗
									</a>
								)}
							</div>

							<div className="stack-sm" style={{ borderTop: '1px solid var(--hairline)', paddingTop: '0.85rem' }}>
								<label className="field">
									<span className="field-label">Estat de gestió</span>
									<select value={workflowDraft} onChange={(e) => setWorkflowDraft(e.target.value as InquiryRecord['workflowStatus'])}>
										{(Object.keys(WORKFLOW_LABELS) as InquiryRecord['workflowStatus'][]).map((k) => (
											<option key={k} value={k}>{WORKFLOW_LABELS[k]}</option>
										))}
									</select>
								</label>
								<label className="field">
									<span className="field-label">Notes internes del taller</span>
									<textarea rows={3} value={notesDraft} onChange={(e) => setNotesDraft(e.target.value)} />
								</label>
								<div>
									<button type="button" className="btn btn-primary" disabled={busy} onClick={() => void handleSaveNotes()}>
										Desar gestió
									</button>
								</div>
							</div>

							<div className="stack-sm" style={{ borderTop: '1px solid var(--hairline)', paddingTop: '0.85rem' }}>
								<span className="field-label">Registre d’enviaments ({selected.emailLogs?.length ?? 0})</span>
								{selected.emailLastError && (
									<p className="status-banner" data-tone="error" style={{ margin: 0 }}>{selected.emailLastError}</p>
								)}
								<ul className="photo-list">
									{(selected.emailLogs ?? []).map((log) => (
										<li key={log.id} className="work-row-meta" style={{ justifyContent: 'space-between' }}>
											<span>
												#{log.attemptNo} · <span className="tag" data-tone={log.status}>{log.status}</span> · {log.triggeredBy}
											</span>
											<span className="field-hint">{new Date(log.createdAt).toLocaleString('ca-ES')}</span>
										</li>
									))}
								</ul>
							</div>

							{!selected.erasedAt && (
								<div style={{ borderTop: '1px solid var(--hairline)', paddingTop: '0.85rem' }}>
									{!confirmErase ? (
										<button type="button" className="btn btn-danger" disabled={busy} onClick={() => setConfirmErase(true)}>
											Esborrat RGPD
										</button>
									) : (
										<div className="admin-actions-bar">
											<button type="button" className="btn btn-danger" disabled={busy} onClick={() => void handleErase()}>
												Confirmar esborrat definitiu
											</button>
											<button type="button" className="btn" onClick={() => setConfirmErase(false)}>
												Cancel·lar
											</button>
										</div>
									)}
								</div>
							)}
						</article>
					)}
				</div>
			)}
		</div>
	);
}
