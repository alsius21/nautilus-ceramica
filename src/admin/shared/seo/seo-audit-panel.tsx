import React, { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Code2, Globe } from 'lucide-react';
import type { Locale } from '@/i18n';
import { Alert } from '../../ui/alert';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button';
import { Card, CardContent, CardHeader } from '../../ui/card';
import { SegmentedControl, SegmentedOption } from '../../ui/segmented-control';
import type { SeoAuditReport, SeoIssue } from './seo-analyzer';

const SEVERITY_LABEL: Record<SeoIssue['severity'], string> = {
	error: 'Error',
	warning: 'Avís',
	hint: 'Suggeriment',
};

const SEVERITY_BADGE: Record<SeoIssue['severity'], 'archived' | 'draft' | 'secondary'> = {
	error: 'archived',
	warning: 'draft',
	hint: 'secondary',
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
	const visibleIssues = [...report.globalIssues, ...summary.issues];
	const ogSrc = previewImageUrl || summary.ogImage;

	return (
		<Card className="seo-audit-card" aria-label="Anàlisi tècnica SEO">
			<CardHeader className="items-center pb-4">
				<div className="space-y-1.5">
					<div className="flex items-center gap-2 text-sm font-semibold text-foreground">
						<Globe className="size-4 text-muted-foreground" aria-hidden="true" />
						<strong>Anàlisi SEO (HTML SSR)</strong>
					</div>
					<div className="flex flex-wrap items-center gap-1.5">
						<Badge variant={report.indexable ? 'published' : 'draft'}>
							{report.indexable ? 'Indexable' : 'No indexable (404)'}
						</Badge>
						{report.counts.error > 0 && (
							<Badge variant="archived" className="tabular-nums">
								{report.counts.error} {report.counts.error === 1 ? 'error' : 'errors'}
							</Badge>
						)}
						{report.counts.warning > 0 && (
							<Badge variant="draft" className="tabular-nums">
								{report.counts.warning} {report.counts.warning === 1 ? 'avís' : 'avisos'}
							</Badge>
						)}
						{report.counts.error === 0 && report.counts.warning === 0 && (
							<Badge variant="published">SEO tècnic net</Badge>
						)}
					</div>
				</div>

				<Button variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen((curr) => !curr)}>
					{open ? 'Amagar SEO' : 'Revisar SEO'}
					{open ? <ChevronUp className="size-3.5" aria-hidden="true" /> : <ChevronDown className="size-3.5" aria-hidden="true" />}
				</Button>
			</CardHeader>

			{open && (
				<CardContent className="space-y-4 pt-0">
					<p className="text-xs text-muted-foreground m-0">{report.indexNote}</p>

					<div className="flex flex-wrap items-center justify-between gap-2">
						<SegmentedControl aria-label="Idioma SEO">
							{(['ca', 'es', 'en'] as const).map((code) => {
								const count = report.byLocale[code].issues.filter((i) => i.severity !== 'hint').length;
								return (
									<SegmentedOption key={code} active={locale === code} onClick={() => setLocale(code)}>
										{code.toUpperCase()} {count > 0 ? `(${count})` : ''}
									</SegmentedOption>
								);
							})}
						</SegmentedControl>
						<SegmentedControl aria-label="Vista SERP">
							<SegmentedOption active={serpViewport === 'desktop'} onClick={() => setSerpViewport('desktop')}>
								Google Desktop
							</SegmentedOption>
							<SegmentedOption active={serpViewport === 'mobile'} onClick={() => setSerpViewport('mobile')}>
								Mòbil
							</SegmentedOption>
						</SegmentedControl>
					</div>

					<div className="seo-serp-box" data-viewport={serpViewport}>
						<div className="seo-serp-url">{summary.url}</div>
						<div className="seo-serp-title">{summary.fullTitle}</div>
						<div className="seo-serp-desc">{summary.description}</div>
						<div className="seo-serp-metrics tabular-nums">
							<span>Títol: {summary.titlePixels} / 580 px</span>
							<span>Meta: {summary.descPixels} / {serpViewport === 'mobile' ? '680' : '920'} px</span>
						</div>
					</div>

					<div className="seo-og-card">
						<div className="seo-og-stage">
							{ogSrc ? <img src={ogSrc} alt="" /> : <span className="text-xs text-muted-foreground">Sense imatge OG</span>}
						</div>
						<div className="seo-og-meta">
							<span className="seo-og-domain">nautilusceramica.com · Open Graph 1200×630</span>
							<strong className="seo-og-title">{summary.fullTitle}</strong>
							<span className="seo-og-desc">{summary.description}</span>
						</div>
					</div>

					{visibleIssues.length === 0 ? (
						<Alert tone="ok">
							Cap incidència detectada en {locale.toUpperCase()} (títol, meta, hreflang i JSON-LD vàlids).
						</Alert>
					) : (
						<ul className="space-y-1.5 m-0 p-0 list-none">
							{visibleIssues.map((issue) => (
								<li
									key={issue.id}
									className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-border bg-background/70 px-3 py-2 text-xs"
								>
									<Badge variant={SEVERITY_BADGE[issue.severity]}>{SEVERITY_LABEL[issue.severity]}</Badge>
									<span className="text-foreground">{issue.message}</span>
									{issue.fieldKey && onFocusField && (
										<Button variant="ghost" size="xs" onClick={() => onFocusField(issue.fieldKey!)}>
											Anar-hi
											<ArrowRight className="size-3" aria-hidden="true" />
										</Button>
									)}
								</li>
							))}
						</ul>
					)}

					<div className="space-y-2">
						<Button variant="ghost" size="sm" aria-expanded={showJsonLd} onClick={() => setShowJsonLd((curr) => !curr)}>
							<Code2 className="size-3.5" aria-hidden="true" />
							{showJsonLd ? 'Amagar JSON-LD' : `Veure JSON-LD (${String(summary.structuredData?.['@type'] ?? 'Schema')})`}
						</Button>
						{showJsonLd && (
							<pre className="seo-jsonld-pre">{JSON.stringify(summary.structuredData, null, 2)}</pre>
						)}
					</div>
				</CardContent>
			)}
		</Card>
	);
}
