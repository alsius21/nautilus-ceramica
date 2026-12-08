import React from 'react';
import type { ContentLifecycleStatus, ShopStatus, WorkContent } from '@/lib/content';
import { previewImageSrc } from '../../api';
import { LIFECYCLE_LABELS, SHOP_STATUS_LABELS } from './constants';

export function WorksList({
	works,
	visible,
	loading,
	filter,
	query,
	busyId,
	onFilterChange,
	onQueryChange,
	onQuickShopStatus,
	onMove,
	onEdit,
	onLifecycleChange,
}: {
	works: WorkContent[];
	visible: WorkContent[];
	loading: boolean;
	filter: 'all' | ContentLifecycleStatus;
	query: string;
	busyId: string | null;
	onFilterChange: (next: 'all' | ContentLifecycleStatus) => void;
	onQueryChange: (next: string) => void;
	onQuickShopStatus: (work: WorkContent, nextStatus: ShopStatus) => Promise<void>;
	onMove: (index: number, dir: -1 | 1) => Promise<void>;
	onEdit: (work: WorkContent) => void;
	onLifecycleChange: (work: WorkContent, nextStatus: ContentLifecycleStatus) => Promise<void>;
}) {
	return (
		<>
			<div className="admin-toolbar">
				<div className="admin-pills">
					{(['all', 'published', 'draft', 'archived'] as const).map((key) => (
						<button
							key={key}
							type="button"
							className="pill-btn"
							aria-pressed={filter === key}
							onClick={() => onFilterChange(key)}
						>
							{key === 'all' ? 'Totes' : LIFECYCLE_LABELS[key]}
						</button>
					))}
				</div>
				<label className="field" style={{ minWidth: '14rem' }}>
					<span className="sr-only">Cercar peça</span>
					<input
						type="search"
						spellCheck={false}
						placeholder="Cercar per títol o slug…"
						value={query}
						onChange={(e) => onQueryChange(e.target.value)}
					/>
				</label>
			</div>

			{loading ? (
				<p className="field-hint">Carregant catàleg…</p>
			) : visible.length === 0 ? (
				<div className="admin-card">
					<p className="field-hint" style={{ margin: 0 }}>No hi ha peces que coincideixin amb aquest filtre.</p>
				</div>
			) : (
				<div className="work-rows">
					{visible.map((work) => {
						const fullIndex = works.findIndex((w) => w.id === work.id);
						const status = work.status ?? 'published';
						const cover = work.images[0];
						return (
							<article className="work-row" key={work.id}>
								{cover ? (
									<img className="work-row-thumb" src={previewImageSrc(cover)} alt={cover.alt.ca} />
								) : (
									<div className="work-row-thumb" />
								)}
								<div className="work-row-info">
									<h2 className="work-row-title">{work.title.ca}</h2>
									<div className="work-row-meta">
										<span className="tag" data-tone={status}>{LIFECYCLE_LABELS[status]}</span>
										{work.featuredSlot && (
											<span className="tag">
												{work.featuredSlot === 'primary' ? 'Portada principal' : 'Portada secundària'}
											</span>
										)}
										{work.shop.available && (
											<span>Botiga · {work.shop.price !== undefined ? `${work.shop.price} €` : 'A consultar'}</span>
										)}
										<span>/{work.slugs.ca}</span>
									</div>
								</div>
								<div className="work-row-controls">
									<label>
										<span className="sr-only">Estat botiga per a {work.title.ca}</span>
										<select
											className="inline-select"
											value={work.shop.status}
											disabled={busyId === work.id}
											onChange={(e) => void onQuickShopStatus(work, e.target.value as ShopStatus)}
										>
											{(Object.keys(SHOP_STATUS_LABELS) as ShopStatus[]).map((sKey) => (
												<option key={sKey} value={sKey}>
													{SHOP_STATUS_LABELS[sKey]}
												</option>
											))}
										</select>
									</label>
									{filter === 'all' && !query && (
										<>
											<button
												type="button"
												className="btn btn-icon"
												disabled={fullIndex <= 0}
												aria-label="Pujar peça"
												onClick={() => void onMove(fullIndex, -1)}
											>
												↑
											</button>
											<button
												type="button"
												className="btn btn-icon"
												disabled={fullIndex >= works.length - 1}
												aria-label="Baixar peça"
												onClick={() => void onMove(fullIndex, 1)}
											>
												↓
											</button>
										</>
									)}
									<button type="button" className="btn" onClick={() => onEdit(work)}>
										Editar
									</button>
									{status !== 'archived' ? (
										<button
											type="button"
											className="btn btn-quiet"
											disabled={busyId === work.id}
											onClick={() => void onLifecycleChange(work, 'archived')}
										>
											Arxivar
										</button>
									) : (
										<button
											type="button"
											className="btn"
											disabled={busyId === work.id}
											onClick={() => void onLifecycleChange(work, 'published')}
										>
											Restaurar
										</button>
									)}
								</div>
							</article>
						);
					})}
				</div>
			)}
		</>
	);
}
