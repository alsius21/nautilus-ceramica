import React, { useState } from 'react';
import type { Locale } from '@/i18n';
import type { SeoAuditReport, SeoIssue } from './seo-analyzer';

const SEVERITY_LABEL: Record<SeoIssue['severity'], string> = {
	error: 'Error',
	warning: 'Avís',
	hint: 'Suggeriment',
};

const SEVERITY_TONE: Record<SeoIssue['severity'], string> = {
	error: 'archived',
	warning: 'draft',
	hint: 'sent',
};

export function SeoAuditPanel({
	report,
	previewImageUrl,
	onFocusField,
}: {
	report: SeoAuditReport;
	previewImageUrl?: string;
	onFocusField?: (fieldKey: string) => void;
}) {
	const [open, setOpen] = useState(false);
	const [locale, setLocale] = useState<Locale>('ca');
	const [serpViewport, setSerpViewport] = useState<'desktop' | 'mobile'>('desktop');
	const [showJsonLd, setShowJsonLd] = useState(false);

	const summary = report.byLocale[locale];
	const visibleIssues = [
		...report.globalIssues,
		...summary.issues,
	];

	const ogSrc = previewImageUrl || summary.ogImage;

	return (
		<section className="admin-card stack-sm seo-audit-card" aria-label="Anàlisi tècnica SEO">
			<div className="admin-toolbar" style={{ marginBottom: 0 }}>
				<div className="stack-sm" style={{ gap: '0.2rem' }}>
					<strong>Anàlisi SEO (HTML SSR)</strong>
					<div className="work-row-meta">
						<span className="tag" data-tone={report.indexable ? 'published' : 'draft'}>
							{report.indexable ? 'Indexable' : 'No indexable (404)'}
						</span>
						{report.counts.error > 0 && (
							<span className="tag" data-tone="archived">
								{report.counts.error} {report.counts.error === 1 ? 'error' : 'errors'}
							</span>
						)}
						{report.counts.warning > 0 && (
							<span className="tag" data-tone="draft">
								{report.counts.warning} {report.counts.warning === 1 ? 'avís' : 'avisos'}
							</span>
						)}
						{report.counts.error === 0 && report.counts.warning === 0 && (
							<span className="tag" data-tone="published">SEO tècnic net</span>
						)}
					</div>
				</div>
				<button
					type="button"
					className="btn"
					aria-expanded={open}
					onClick={() => setOpen((curr) => !curr)}
				>
					{open ? 'Amagar SEO' : 'Revisar SEO'}
				</button>
			</div>

			{open && (
				<div className="stack-md">
					<p className="field-hint">{report.indexNote}</p>

					<div className="admin-toolbar" style={{ marginBottom: 0 }}>
						<div className="admin-pills" role="group" aria-label="Idioma SEO">
							{(['ca', 'es', 'en'] as const).map((code) => {
								const count = report.byLocale[code].issues.filter((i) => i.severity !== 'hint').length;
								return (
									<button
										key={code}
										type="button"
										className="pill-btn"
										aria-pressed={locale === code}
										onClick={() => setLocale(code)}
									>
										{code.toUpperCase()} {count > 0 ? `(${count})` : ''}
									</button>
								);
							})}
						</div>
						<div className="admin-pills" role="group" aria-label="Vista SERP">
							<button
								type="button"
								className="pill-btn"
								aria-pressed={serpViewport === 'desktop'}
								onClick={() => setSerpViewport('desktop')}
							>
								Google Desktop
							</button>
							<button
								type="button"
								className="pill-btn"
								aria-pressed={serpViewport === 'mobile'}
								onClick={() => setSerpViewport('mobile')}
							>
								Mòbil
							</button>
						</div>
					</div>

					<div className="seo-serp-box" data-viewport={serpViewport}>
						<div className="seo-serp-url">{summary.url}</div>
						<div className="seo-serp-title">{summary.fullTitle}</div>
						<div className="seo-serp-desc">{summary.description}</div>
						<div className="seo-serp-metrics">
							<span>Títol: {summary.titlePixels} / 580 px</span>
							<span>Meta: {summary.descPixels} / {serpViewport === 'mobile' ? '680' : '920'} px</span>
						</div>
					</div>

					<div className="seo-og-card">
						<div className="seo-og-stage">
							{ogSrc ? <img src={ogSrc} alt="" /> : <span className="field-hint">Sense imatge OG</span>}
						</div>
						<div className="seo-og-meta">
							<span className="seo-og-domain">nautilusceramica.com · Open Graph 1200×630</span>
							<strong className="seo-og-title">{summary.fullTitle}</strong>
							<span className="seo-og-desc">{summary.description}</span>
						</div>
					</div>

					{visibleIssues.length === 0 ? (
						<p className="status-banner" data-tone="ok">
							Cap incidència detectada en {locale.toUpperCase()} (títol, meta, hreflang i JSON-LD vàlids).
						</p>
					) : (
						<ul className="seo-issue-list">
							{visibleIssues.map((issue) => (
								<li key={issue.id} className="seo-issue-item">
									<span className="tag" data-tone={SEVERITY_TONE[issue.severity]}>
										{SEVERITY_LABEL[issue.severity]}
									</span>
									<span className="seo-issue-msg">{issue.message}</span>
									{issue.fieldKey && onFocusField && (
										<button
											type="button"
											className="btn btn-quiet seo-jump-btn"
											onClick={() => onFocusField(issue.fieldKey!)}
										>
											Anar-hi
										</button>
									)}
								</li>
							))}
						</ul>
					)}

					<div>
						<button
							type="button"
							className="btn btn-quiet"
							aria-expanded={showJsonLd}
							onClick={() => setShowJsonLd((curr) => !curr)}
						>
							{showJsonLd ? 'Amagar JSON-LD' : `Veure JSON-LD (${String(summary.structuredData?.['@type'] ?? 'Schema')})`}
						</button>
						{showJsonLd && (
							<pre className="seo-jsonld-pre">
								{JSON.stringify(summary.structuredData, null, 2)}
							</pre>
						)}
					</div>
				</div>
			)}
		</section>
	);
}
