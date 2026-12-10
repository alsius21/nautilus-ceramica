import React from 'react';
import type { InquiryRecord } from '../../lib/api';
import { INQUIRY_EMAIL_LABELS, INQUIRY_WORKFLOW_LABELS } from '../../lib/utils';
import { Badge } from '../../ui/badge';
import { cn } from '../../ui/utils';

export function InquiryList({
	items,
	selectedId,
	onSelect,
}: {
	items: InquiryRecord[];
	selectedId: string | null;
	onSelect: (id: string) => void;
}) {
	return (
		<div className="space-y-2">
			{items.map((item) => {
				const active = selectedId === item.id;
				return (
					<button
						key={item.id}
						type="button"
						aria-current={active ? 'true' : undefined}
						onClick={() => onSelect(item.id)}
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
							<Badge variant={item.emailStatus}>{INQUIRY_EMAIL_LABELS[item.emailStatus]}</Badge>
						</div>
						<div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
							<Badge variant="outline">{INQUIRY_WORKFLOW_LABELS[item.workflowStatus]}</Badge>
							<span className="truncate">{item.piecesText}</span>
						</div>
						<span className="block text-[11px] text-muted-foreground tabular-nums">
							{new Date(item.createdAt).toLocaleString('ca-ES')}
						</span>
					</button>
				);
			})}
		</div>
	);
}
