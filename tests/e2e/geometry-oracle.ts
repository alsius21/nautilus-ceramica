import { expect, type Page } from '@playwright/test';

export type MediaBoxReport = {
	alt: string;
	src: string;
	width: number;
	height: number;
	naturalWidth: number;
	naturalHeight: number;
	renderedRatio: number;
};

async function settleMediaAndFonts(page: Page) {
	await page.evaluate(async () => {
		if (document.fonts?.ready) {
			await document.fonts.ready;
		}
		const viewportH = window.innerHeight || 844;
		const totalH = document.documentElement.scrollHeight;
		for (let y = 0; y <= totalH; y += Math.max(250, Math.floor(viewportH * 0.7))) {
			window.scrollTo(0, y);
			await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
		}
		window.scrollTo(0, 0);
		await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 40)));

		const imgs = [...document.images].filter((img) => {
			if (img.closest('dialog:not([open]), details:not([open]), [hidden]')) return false;
			const style = getComputedStyle(img);
			return style.display !== 'none' && style.visibility !== 'hidden';
		});
		await Promise.all(
			imgs.map(async (img) => {
				if (!img.complete) {
					await new Promise((resolve) => {
						const done = () => resolve(undefined);
						img.addEventListener('load', done, { once: true });
						img.addEventListener('error', done, { once: true });
						setTimeout(done, 4000);
					});
				}
				if (typeof img.decode === 'function') {
					await img.decode().catch(() => {});
				}
			}),
		);
	});
}

export async function measureMediaBoxes(page: Page, selector: string): Promise<MediaBoxReport[]> {
	await settleMediaAndFonts(page);
	return page.evaluate((sel) => {
		return [...document.querySelectorAll<HTMLImageElement>(sel)].map((img) => {
			const rect = img.getBoundingClientRect();
			return {
				alt: img.alt,
				src: img.currentSrc || img.src,
				width: Number(rect.width.toFixed(2)),
				height: Number(rect.height.toFixed(2)),
				naturalWidth: img.naturalWidth,
				naturalHeight: img.naturalHeight,
				renderedRatio: rect.height > 0 ? Number((rect.width / rect.height).toFixed(3)) : 0,
			};
		});
	}, selector);
}

export async function assertLayoutGeometry(page: Page, label: string) {
	await settleMediaAndFonts(page);

	const violations = await page.evaluate((ctxLabel) => {
		const issues: string[] = [];
		const vw = document.documentElement.clientWidth;
		const vh = document.documentElement.clientHeight;

		const isHiddenByAncestorOrClip = (el: Element): boolean => {
			if (el.closest('dialog:not([open]), details:not([open]), [hidden]')) return true;
			const style = getComputedStyle(el);
			if (style.display === 'none' || style.visibility === 'hidden') return true;
			if (style.clipPath === 'inset(50%)' || (style.width === '1px' && style.height === '1px' && style.overflow === 'hidden')) {
				return true;
			}
			const rect = el.getBoundingClientRect();
			return rect.width === 0 || rect.height === 0 || el.getClientRects().length === 0;
		};

		const overlapArea = (a: DOMRect, b: DOMRect) => {
			const w = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
			const h = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
			return w * h;
		};

		const parseAspectRatioValue = (raw: string): number | null => {
			if (!raw || raw === 'auto') return null;
			const match = /^([0-9.]+)\s*(?:\/\s*([0-9.]+))?$/.exec(raw.trim());
			if (!match) return null;
			const num = Number(match[1]);
			const den = match[2] ? Number(match[2]) : 1;
			if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) return null;
			return num / den;
		};

		// 1. Horizontal overflow
		if (document.documentElement.scrollWidth > vw + 1) {
			issues.push(`[${ctxLabel}] Horizontal overflow on html: scrollWidth=${document.documentElement.scrollWidth} > clientWidth=${vw}`);
		}
		if (document.body.scrollWidth > vw + 1) {
			issues.push(`[${ctxLabel}] Horizontal overflow on body: scrollWidth=${document.body.scrollWidth} > clientWidth=${vw}`);
		}

		// 2. Headings visibility & bounds
		for (const heading of document.querySelectorAll('h1, h2, h3')) {
			if (isHiddenByAncestorOrClip(heading)) continue;
			const rect = heading.getBoundingClientRect();
			if (heading.scrollWidth > heading.clientWidth + 2) {
				issues.push(`[${ctxLabel}] Heading text overflow (${heading.tagName} "${heading.textContent?.trim().slice(0, 32)}"): scrollWidth=${heading.scrollWidth} > clientWidth=${heading.clientWidth}`);
			}
			if (rect.left < -2 || rect.right > vw + 2) {
				issues.push(`[${ctxLabel}] Heading outside viewport (${heading.tagName} "${heading.textContent?.trim().slice(0, 32)}"): left=${rect.left.toFixed(1)}, right=${rect.right.toFixed(1)}, vw=${vw}`);
			}
		}

		// 3. Visible content images
		for (const img of document.images) {
			if (img.closest('.studio-brand, .studio-loader')) continue;
			if (isHiddenByAncestorOrClip(img)) continue;
			const rect = img.getBoundingClientRect();
			const style = getComputedStyle(img);

			if (!img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) {
				issues.push(`[${ctxLabel}] Unloaded image "${img.alt}" (${img.currentSrc || img.src})`);
				continue;
			}
			if (rect.width < 24 || rect.height < 24) {
				issues.push(`[${ctxLabel}] Collapsed image "${img.alt}": ${rect.width.toFixed(1)}x${rect.height.toFixed(1)}`);
				continue;
			}
			if (rect.left < -2 || rect.right > vw + 2) {
				issues.push(`[${ctxLabel}] Image spills outside viewport "${img.alt}": left=${rect.left.toFixed(1)}, right=${rect.right.toFixed(1)}, vw=${vw}`);
			}

			const renderedRatio = rect.width / rect.height;
			if (renderedRatio < 0.42 || renderedRatio > 2.6) {
				issues.push(`[${ctxLabel}] Extreme rendered image aspect ratio ${renderedRatio.toFixed(3)} (${rect.width.toFixed(1)}x${rect.height.toFixed(1)}) for "${img.alt}"`);
			}

			const inCompactGrid = Boolean(
				img.closest('.studio-more-photos, .studio-grid, .studio-art-grid, .studio-related-grid, .studio-exhibit-thumbs'),
			);
			const maxHeight = inCompactGrid ? Math.min(rect.width * 2.1, Math.max(vh * 1.05, 760)) : Math.max(vh * 1.15, 920);
			if (rect.height > maxHeight + 2) {
				issues.push(`[${ctxLabel}] Image height ${rect.height.toFixed(1)} exceeds cap ${maxHeight.toFixed(1)} (width=${rect.width.toFixed(1)}) for "${img.alt}"`);
			}

			const naturalRatio = img.naturalWidth / img.naturalHeight;
			if (style.objectFit === 'fill') {
				const distortion = Math.max(renderedRatio / naturalRatio, naturalRatio / renderedRatio);
				if (distortion > 1.25) {
					issues.push(`[${ctxLabel}] Image stretched via object-fit:fill (factor=${distortion.toFixed(2)}) for "${img.alt}"`);
				}
			}

			const container = img.closest('.studio-image') ?? img;
			const targetAspect = parseAspectRatioValue(getComputedStyle(container).aspectRatio);
			if (targetAspect !== null) {
				const drift = Math.max(renderedRatio / targetAspect, targetAspect / renderedRatio);
				if (drift > 1.15) {
					issues.push(`[${ctxLabel}] Image box ratio ${renderedRatio.toFixed(3)} ignores declared aspect-ratio ${targetAspect.toFixed(3)} for "${img.alt}"`);
				}
			}
		}

		// 4. Sibling non-overlap inside grid/composition containers
		const siblingContainers = [
			'.studio-grid',
			'.studio-art-grid',
			'.studio-related-grid',
			'.studio-more-photos',
			'.studio-exhibit-thumbs',
			'.studio-archive-photos',
			'.studio-shop-head',
			'.studio-exhibit',
			'.studio-request-layout',
			'.studio-editorial-content',
		];
		for (const sel of siblingContainers) {
			for (const container of document.querySelectorAll(sel)) {
				const children = [...container.children].filter((c) => !isHiddenByAncestorOrClip(c));
				for (let i = 0; i < children.length; i += 1) {
					const a = children[i].getBoundingClientRect();
					for (let j = i + 1; j < children.length; j += 1) {
						const b = children[j].getBoundingClientRect();
						const area = overlapArea(a, b);
						if (area > 4) {
							issues.push(`[${ctxLabel}] Sibling overlap inside ${sel}: area=${area.toFixed(1)}px²`);
						}
					}
				}
			}
		}

		for (const piece of document.querySelectorAll('.studio-piece')) {
			const regions = ['.studio-piece-intro', '.studio-piece-photos', '.studio-piece-details']
				.map((s) => piece.querySelector(s))
				.filter((el): el is Element => Boolean(el && !isHiddenByAncestorOrClip(el)));
			for (let i = 0; i < regions.length; i += 1) {
				for (let j = i + 1; j < regions.length; j += 1) {
					const area = overlapArea(regions[i].getBoundingClientRect(), regions[j].getBoundingClientRect());
					if (area > 4) {
						issues.push(`[${ctxLabel}] .studio-piece region overlap: area=${area.toFixed(1)}px²`);
					}
				}
			}
		}

		// Hero text vs featured plate must not collide
		for (const hero of document.querySelectorAll('.studio-hero')) {
			const introHeading = hero.querySelector('.studio-intro h1');
			const plateImage = hero.querySelector('.studio-plate .studio-image');
			if (introHeading && plateImage && !isHiddenByAncestorOrClip(introHeading) && !isHiddenByAncestorOrClip(plateImage)) {
				const area = overlapArea(introHeading.getBoundingClientRect(), plateImage.getBoundingClientRect());
				if (area > 4) {
					issues.push(`[${ctxLabel}] Hero h1 overlaps featured plate: area=${area.toFixed(1)}px²`);
				}
			}
		}

		// Header controls must not overlap each other
		for (const header of document.querySelectorAll('.studio-header')) {
			const parts = ['.studio-brand', '.studio-menu', '.theme-control']
				.map((s) => header.querySelector(s))
				.filter((el): el is Element => Boolean(el && !isHiddenByAncestorOrClip(el)));
			const nav = header.querySelector('.studio-nav');
			if (nav && !isHiddenByAncestorOrClip(nav) && getComputedStyle(nav).position !== 'absolute') {
				parts.push(nav);
			}
			for (let i = 0; i < parts.length; i += 1) {
				for (let j = i + 1; j < parts.length; j += 1) {
					const area = overlapArea(parts[i].getBoundingClientRect(), parts[j].getBoundingClientRect());
					if (area > 4) {
						issues.push(`[${ctxLabel}] Header control overlap: area=${area.toFixed(1)}px²`);
					}
				}
			}
			if (nav && !isHiddenByAncestorOrClip(nav)) {
				const navRect = nav.getBoundingClientRect();
				if (navRect.left < -2 || navRect.right > vw + 2) {
					issues.push(`[${ctxLabel}] Header nav outside viewport: left=${navRect.left.toFixed(1)}, right=${navRect.right.toFixed(1)}, vw=${vw}`);
				}
			}
		}

		// 5. Intentional art-directed overlap bounds
		const pairs: Array<[string, string, string]> = [
			['.studio-featured', '.studio-plate', '.studio-chess'],
			['.studio-piece-photos', '.studio-front', '.studio-side'],
		];
		for (const [scopeSel, aSel, bSel] of pairs) {
			for (const scope of document.querySelectorAll(scopeSel)) {
				const a = scope.querySelector(aSel);
				const b = scope.querySelector(bSel);
				if (!a || !b || isHiddenByAncestorOrClip(a) || isHiddenByAncestorOrClip(b)) continue;
				const ra = a.getBoundingClientRect();
				const rb = b.getBoundingClientRect();
				const minArea = Math.min(ra.width * ra.height, rb.width * rb.height);
				const ratio = minArea > 0 ? overlapArea(ra, rb) / minArea : 0;
				if (ratio > 0.45) {
					issues.push(`[${ctxLabel}] Excessive art-directed overlap in ${scopeSel}: ${(ratio * 100).toFixed(1)}% > 45%`);
				}
				if (ra.left < -2 || ra.right > vw + 2 || rb.left < -2 || rb.right > vw + 2) {
					issues.push(`[${ctxLabel}] Art-directed photo spills horizontally in ${scopeSel}`);
				}
			}
		}

		// 6. Mobile touch target floor (<= 760px)
		if (vw <= 760) {
			const controlSelectors = [
				'button',
				'.studio-filter-all',
				'.studio-filter-select select',
				'.studio-search input',
				'.studio-inquiry input:not([type="hidden"]):not(.hp)',
				'.studio-inquiry textarea',
				'.studio-not-found-home',
				'.studio-nav > a',
				'.studio-languages summary',
			].join(', ');
			for (const control of document.querySelectorAll(controlSelectors)) {
				if (isHiddenByAncestorOrClip(control)) continue;
				const rect = control.getBoundingClientRect();
				if (rect.height < 42) {
					issues.push(`[${ctxLabel}] Mobile touch target height ${rect.height.toFixed(1)} < 42px for <${control.tagName.toLowerCase()} class="${control.className}">`);
				}
				const isCompactIcon = control.matches('.theme-control, .share-button, .studio-menu, .studio-cart-close, .cart-item-remove');
				if (isCompactIcon && rect.width < 42) {
					issues.push(`[${ctxLabel}] Mobile icon touch target width ${rect.width.toFixed(1)} < 42px for <${control.tagName.toLowerCase()} class="${control.className}">`);
				}
			}
		}

		return issues;
	}, label);

	expect(violations, `Layout geometry violations for ${label}`).toEqual([]);
}
