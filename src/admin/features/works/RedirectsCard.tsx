import React from 'react';
import type { SlugRedirectEntry } from '../../api';

export function RedirectsCard({
	redirects,
	onDelete,
}: {
	redirects: SlugRedirectEntry[];
	onDelete: (id: number) => Promise<unknown>;
}) {
	if (redirects.length === 0) return null;

	return (
		<section className="admin-card stack-sm">
			<strong>Redireccions 301 actives ({redirects.length})</strong>
			<ul className="photo-list">
				{redirects.map((r) => (
					<li
						key={r.id}
						className="work-row-meta"
						style={{ justifyContent: 'space-between', padding: '0.35rem 0', borderBottom: '1px solid var(--hairline)' }}
					>
						<span>
							<code>[{r.locale}] /{r.oldSlug}</code> → <code>/{r.newSlug}</code>
						</span>
						<button
							type="button"
							className="btn btn-quiet"
							onClick={() => void onDelete(r.id)}
						>
							Eliminar
						</button>
					</li>
				))}
			</ul>
		</section>
	);
}
