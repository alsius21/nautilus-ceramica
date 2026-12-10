import React, { useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import { useRevertRevisionMutation, useRevisionsQuery } from '../queries/revisions';
import { Alert } from '../ui/alert';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader } from '../ui/card';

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
	const revisionsQuery = useRevisionsQuery(entityType, entityId, open);
	const revertMutation = useRevertRevisionMutation(entityType, entityId);
	const [busyId, setBusyId] = useState<number | null>(null);

	const revisions = revisionsQuery.data ?? [];
	const queryError = revisionsQuery.error ?? revertMutation.error;
	const errorMessage = queryError instanceof Error ? queryError.message : queryError ? 'No s’han pogut carregar les revisions.' : '';

	const handleRevert = async (revisionId: number) => {
		setBusyId(revisionId);
		try {
			await revertMutation.mutateAsync(revisionId);
			await onReverted();
		} finally {
			setBusyId(null);
		}
	};

	return (
		<Card>
			<CardHeader className="items-center pb-4">
				<strong className="flex items-center gap-2 text-sm font-semibold text-foreground">
					<History className="size-4 text-muted-foreground" aria-hidden="true" />
					Historial de versions
				</strong>
				<Button variant="outline" size="sm" onClick={() => setOpen((curr) => !curr)}>
					{open ? 'Amagar historial' : 'Veure revisions'}
				</Button>
			</CardHeader>
			{open && (
				<CardContent className="space-y-3 pt-0">
					{errorMessage && <Alert tone="error">{errorMessage}</Alert>}
					{revisionsQuery.isLoading ? (
						<p className="text-xs text-muted-foreground m-0">Carregant historial…</p>
					) : revisions.length === 0 ? (
						<p className="text-xs text-muted-foreground m-0">
							Encara no hi ha revisions desades per a aquest element.
						</p>
					) : (
						<ul className="divide-y divide-border m-0 p-0 list-none">
							{revisions.map((rev, idx) => (
								<li key={rev.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
									<span className="flex flex-wrap items-center gap-2">
										<Badge variant="outline">{rev.action}</Badge>
										<span className="tabular-nums text-foreground">
											{new Date(rev.createdAt).toLocaleString('ca-ES')}
										</span>
										<span className="text-muted-foreground">· {rev.actor}</span>
									</span>
									{idx > 0 && (
										<Button
											variant="outline"
											size="xs"
											disabled={busyId !== null}
											onClick={() => void handleRevert(rev.id)}
										>
											<RotateCcw className="size-3" aria-hidden="true" />
											{busyId === rev.id ? 'Revertint…' : 'Revertir'}
										</Button>
									)}
								</li>
							))}
						</ul>
					)}
				</CardContent>
			)}
		</Card>
	);
}
