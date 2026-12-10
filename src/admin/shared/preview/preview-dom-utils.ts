import type { ContentImage } from '@/lib/content';
import type { Route } from '@/routes';

const MULTILINE_FIELDS = [
	/^title\.(ca|es|en)$/, // on Home hero only, handled via route check
	/^description\.(ca|es|en)$/,
	/^galleryDescription\.(ca|es|en)$/,
	/^shopDescription\.(ca|es|en)$/,
	/^exhibitionsDescription\.(ca|es|en)$/,
	/^lead\.(ca|es|en)$/,
	/^s\d+\.(body|after)\.(ca|es|en)$/,
];

export function isFieldMultiline(field: string, routeKind: Route['kind']): boolean {
	if (field.startsWith('title.')) {
		return routeKind === 'home';
	}
	return MULTILINE_FIELDS.some((re) => re.test(field));
}

function extractDomText(node: Node): string {
	if (node.nodeType === Node.TEXT_NODE) return node.nodeValue ?? '';
	if (!(node instanceof HTMLElement)) return '';
	if (node.tagName === 'BR') return '\n';
	let out = '';
	const isBlock = /^(DIV|P|LI)$/.test(node.tagName);
	node.childNodes.forEach((child, idx) => {
		if (isBlock && idx > 0 && out && !out.endsWith('\n')) out += '\n';
		out += extractDomText(child);
	});
	return out;
}

export function readEditableText(el: HTMLElement, multiline: boolean): string {
	// Read DOM text rather than innerText so CSS text-transform: uppercase never mutates stored case
	const raw = extractDomText(el).replace(/\u00a0/g, ' ').replace(/\r\n?/g, '\n');
	if (multiline) {
		return raw.replace(/\n$/, '');
	}
	return raw.replace(/\n+/g, ' ');
}

export function clearOverlays(rootEl: HTMLElement) {
	rootEl.querySelectorAll('[data-studio-injected="true"]').forEach((node) => node.remove());
	rootEl.querySelectorAll<HTMLElement>('[data-cms-field]').forEach((el) => {
		delete el.dataset.cmsField;
		delete el.dataset.cmsLabel;
		delete el.dataset.cmsActive;
		delete el.dataset.cmsEditable;
		delete el.dataset.cmsMultiline;
		if (el.getAttribute('contenteditable') !== null) {
			el.removeAttribute('contenteditable');
		}
		el.removeAttribute('spellcheck');
	});
	rootEl.querySelectorAll<HTMLElement>('[data-studio-action]').forEach((el) => {
		delete el.dataset.studioAction;
		delete el.dataset.cmsLabel;
	});
	rootEl.querySelectorAll<HTMLElement>('[data-studio-card]').forEach((el) => {
		delete el.dataset.studioCard;
		delete el.dataset.studioEntityType;
		delete el.dataset.studioEntityId;
		delete el.dataset.studioHidden;
		delete el.dataset.studioSelected;
		delete el.dataset.studioDrop;
		delete el.dataset.studioDragging;
		el.removeAttribute('draggable');
	});
}

export function setEditableAttr(el: HTMLElement) {
	try {
		el.setAttribute('contenteditable', 'plaintext-only');
		if (!el.isContentEditable) el.setAttribute('contenteditable', 'true');
	} catch {
		el.setAttribute('contenteditable', 'true');
	}
}

export function createEl<K extends keyof HTMLElementTagNameMap>(
	doc: Document,
	tagName: K,
	className: string,
	text?: string,
): HTMLElementTagNameMap[K] {
	const el = doc.createElement(tagName);
	el.className = className;
	el.dataset.studioInjected = 'true';
	if (text !== undefined) el.textContent = text;
	return el;
}

export function resolvePlaceholderDataUri(image: ContentImage): string | undefined {
	if (typeof image.r2Key === 'string' && image.r2Key.startsWith('__placeholder__:')) {
		return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(image.r2Key.slice('__placeholder__:'.length))}`;
	}
	return undefined;
}
