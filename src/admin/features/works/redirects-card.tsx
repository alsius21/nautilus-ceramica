import React from 'react';
import { ArrowRight, Trash2 } from 'lucide-react';
import type { SlugRedirectEntry } from '../../lib/api';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../ui/card';

export function RedirectsCard({
	redirects,
	onDelete,
}: {
	redirects: SlugRedirectEntry[];
	onDelete: (id: number) => Promise<unknown>;
}) {
	if (redirects.length === 0) return null;

	return (
		<Card>
			<CardHeader className="pb-2">
				<CardTitle className="text-base font-sans font-semibold">
					Redireccions 301 actives ({redirects.length})
				</CardTitle>
			</CardHeader>
			<CardContent>
				<ul className="divide-y divide-border m-0 p-0 list-none">
					{redirects.map((r) => (
						<li
							key={r.id}
							className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
						>
							<span className="flex flex-wrap items-center gap-1.5 font-mono text-foreground">
								<Badge variant="outline" className="uppercase text-[10px]">{r.locale}</Badge>
								<code>/{r.oldSlug}</code>
								<ArrowRight className="size-3 text-muted-foreground" aria-hidden="true" />
								<code>/{r.newSlug}</code>
							</span>
							<Button
								variant="ghost"
								size="xs"
								className="text-muted-foreground hover:text-status-error-ink"
								onClick={() => void onDelete(r.id)}
							>
								<Trash2 className="size-3.5" aria-hidden="true" />
								Eliminar
							</Button>
						</li>
					))}
				</ul>
			</CardContent>
		</Card>
	);
}
