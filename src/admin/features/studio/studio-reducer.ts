import type { WorkTemplateId } from '../../studio-templates';

export type PreviewViewport = 'desktop' | 'tablet' | 'mobile';
export type StudioCanvasMode = 'browse' | 'edit' | 'reorder';
export type StudioOverlay =
	| { kind: 'none' }
	| { kind: 'popover'; panel: 'kicker' | 'shop' | 'url' }
	| { kind: 'photos' }
	| { kind: 'details' };
export type StudioSelection = { entityType: 'work' | 'exhibition'; id: string } | null;

export type StudioUiState = {
	viewport: PreviewViewport;
	canvasMode: StudioCanvasMode;
	showHidden: boolean;
	selectedEntity: StudioSelection;
	overlay: StudioOverlay;
	activeTemplate: WorkTemplateId;
};

export const initialStudioUiState: StudioUiState = {
	viewport: 'desktop',
	canvasMode: 'browse',
	showHidden: true,
	selectedEntity: null,
	overlay: { kind: 'none' },
	activeTemplate: 'gallery',
};

export type StudioUiAction =
	| { type: 'TOGGLE_EDIT' }
	| { type: 'TOGGLE_REORDER' }
	| { type: 'TOGGLE_SHOW_HIDDEN' }
	| { type: 'SET_VIEWPORT'; viewport: PreviewViewport }
	| { type: 'SET_TEMPLATE'; template: WorkTemplateId }
	| { type: 'SELECT_ENTITY'; entity: NonNullable<StudioSelection> }
	| { type: 'CLEAR_SELECTION' }
	| { type: 'OPEN_OVERLAY'; overlay: Exclude<StudioOverlay, { kind: 'none' }> }
	| { type: 'CLOSE_OVERLAY' }
	| { type: 'TOGGLE_DETAILS' }
	| { type: 'NAVIGATE_SECTION' }
	| { type: 'START_ADD_ENTITY'; template?: WorkTemplateId };

export function studioUiReducer(state: StudioUiState, action: StudioUiAction): StudioUiState {
	switch (action.type) {
		case 'TOGGLE_EDIT': {
			if (state.canvasMode === 'browse') {
				return { ...state, canvasMode: 'edit', showHidden: true };
			}
			return {
				...state,
				canvasMode: 'browse',
				selectedEntity: null,
				overlay: state.overlay.kind === 'popover' ? { kind: 'none' } : state.overlay,
			};
		}
		case 'TOGGLE_REORDER': {
			const nextMode: StudioCanvasMode = state.canvasMode === 'reorder' ? 'edit' : 'reorder';
			return {
				...state,
				canvasMode: nextMode,
				selectedEntity: null,
			};
		}
		case 'TOGGLE_SHOW_HIDDEN':
			return {
				...state,
				showHidden: !state.showHidden,
				canvasMode: state.canvasMode === 'browse' ? 'edit' : state.canvasMode,
			};
		case 'SET_VIEWPORT':
			return { ...state, viewport: action.viewport };
		case 'SET_TEMPLATE':
			return { ...state, activeTemplate: action.template };
		case 'SELECT_ENTITY':
			return { ...state, selectedEntity: action.entity };
		case 'CLEAR_SELECTION':
			return { ...state, selectedEntity: null };
		case 'OPEN_OVERLAY':
			return { ...state, overlay: action.overlay };
		case 'CLOSE_OVERLAY':
			return { ...state, overlay: { kind: 'none' } };
		case 'TOGGLE_DETAILS':
			return {
				...state,
				overlay: state.overlay.kind === 'details' ? { kind: 'none' } : { kind: 'details' },
			};
		case 'NAVIGATE_SECTION':
			return {
				...state,
				selectedEntity: null,
				overlay: state.overlay.kind === 'popover' ? { kind: 'none' } : state.overlay,
			};
		case 'START_ADD_ENTITY':
			return {
				...state,
				selectedEntity: null,
				overlay: { kind: 'none' },
				canvasMode: 'edit',
				activeTemplate: action.template ?? state.activeTemplate,
			};
	}
}
