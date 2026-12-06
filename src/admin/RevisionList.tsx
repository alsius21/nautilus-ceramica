import React, { useState } from 'react';
import { listRevisions, revertRevision, type RevisionEntry } from './api';

export function RevisionHistory({
	entityType,
	entityId,
	onReverted,
}: {
	entityType: 'work' | 'exhibition' | 'page';
	entityId: string;
	onReverted: () => Promise<void> | void;
}) {
	const [open, setOpen] = useState(false);
	const [revisions, setRevisions] = useState<RevisionEntry[]>([]);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState('');
	const [busyId, setBusyId] = useState<number | null>(null);

	const load = async () => {
		setLoading(true);
		setError('');
		try {
			setRevisions(await listRevisions(entityType, entityId));
		} catch (err) {
			setError(err instanceof Error ? err.message : 'No s’han pogut carregar les revisions.');
		} finally {
			setLoading(false);
		}
	};

	const toggle = () => {
		const next = !open;
		setOpen(next);
		if (next) void load();
	};

	const handleRevert = async (revisionId: number) => {
		setBusyId(revisionId);
		setError('');
		try {
			await revertRevision(revisionId);
			await onReverted();
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : 'No s’ha pogut revertir la versió.');
		} finally {
			setBusyId(null);
		}
	};

	return (
		<div className="admin-card stack-sm">
			<div className="admin-toolbar" style={{ marginBottom: 0 }}>
				<strong>Historial de versions</strong>
				<button type="button" className="btn" onClick={toggle}>
					{open ? 'Amagar historial' : 'Veure revisions'}
				</button>
			</div>
			{open && (
				<div className="stack-sm">
					{error && <p className="status-banner" data-tone="error" role="alert">{error}</p>}
					{loading ? (
						<p className="field-hint">Carregant historial…</p>
					) : revisions.length === 0 ? (
						<p className="field-hint">Encara no hi ha revisions desades per a aquest element.</p>
					) : (
						<ul className="photo-list">
							{revisions.map((rev, idx) => (
								<li key={rev.id} className="work-row-meta" style={{ justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid var(--hairline)' }}>
									<span>
										<span className="tag" style={{ marginRight: '0.5rem' }}>{rev.action}</span>
										{new Date(rev.createdAt).toLocaleString('ca-ES')} · {rev.actor}
									</span>
									{idx > 0 && (
										<button
											type="button"
											className="btn"
											disabled={busyId !== null}
											onClick={() => handleRevert(rev.id)}
										>
											{busyId === rev.id ? 'Revertint…' : 'Revertir'}
										</button>
									)}
								</li>
							))}
						</ul>
					)}
				</div>
			)}
		</div>
	);
}
