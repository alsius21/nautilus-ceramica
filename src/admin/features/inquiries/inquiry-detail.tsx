import React from 'react';
import { ExternalLink, Mail, RotateCw, Trash2 } from 'lucide-react';
import type { InquiryRecord } from '../../lib/api';
import { INQUIRY_EMAIL_LABELS, INQUIRY_WORKFLOW_LABELS } from '../../lib/utils';
import { Alert } from '../../ui/alert';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../ui/card';
import { Label } from '../../ui/label';
import { NativeSelect } from '../../ui/native-select';
import { Separator } from '../../ui/separator';
import { Textarea } from '../../ui/textarea';

export function InquiryDetail({
	selected,
	workflowDraft,
	notesDraft,
	confirmErase,
	busy,
	onChangeWorkflow,
	onChangeNotes,
	onSaveNotes,
	onRetryEmail,
	onRequestErase,
	onCancelErase,
	onConfirmErase,
}: {
	selected: InquiryRecord;
	workflowDraft: InquiryRecord['workflowStatus'];
	notesDraft: string;
	confirmErase: boolean;
	busy: boolean;
	onChangeWorkflow: (next: InquiryRecord['workflowStatus']) => void;
	onChangeNotes: (next: string) => void;
	onSaveNotes: () => void;
	onRetryEmail: () => void;
	onRequestErase: () => void;
	onCancelErase: () => void;
	onConfirmErase: () => void;
}) {
	return (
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
					<Badge variant={selected.emailStatus}>{INQUIRY_EMAIL_LABELS[selected.emailStatus]}</Badge>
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
							<Button variant="accent" disabled={busy} onClick={onRetryEmail}>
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
								onChange={(e) => onChangeWorkflow(e.target.value as InquiryRecord['workflowStatus'])}
							>
								{(Object.keys(INQUIRY_WORKFLOW_LABELS) as InquiryRecord['workflowStatus'][]).map((k) => (
									<option key={k} value={k}>{INQUIRY_WORKFLOW_LABELS[k]}</option>
								))}
							</NativeSelect>
						</label>
						<label className="block space-y-1.5">
							<Label>Notes internes del taller</Label>
							<Textarea rows={3} value={notesDraft} onChange={(e) => onChangeNotes(e.target.value)} />
						</label>
						<div>
							<Button variant="default" disabled={busy} onClick={onSaveNotes}>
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
									<Button variant="destructive" size="sm" disabled={busy} onClick={onRequestErase}>
										<Trash2 className="size-3.5" aria-hidden="true" />
										Esborrat RGPD
									</Button>
								) : (
									<Alert tone="error">
										<div className="flex flex-wrap items-center justify-between gap-3 w-full">
											<span>Aquesta acció anonimitza definitivament el nom, el correu i el missatge.</span>
											<div className="flex flex-wrap items-center gap-2">
												<Button variant="destructive" size="sm" disabled={busy} onClick={onConfirmErase}>
													Confirmar esborrat definitiu
												</Button>
												<Button variant="outline" size="sm" onClick={onCancelErase}>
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
	);
}
