import React from 'react';
import { Columns2, Eye, FileEdit } from 'lucide-react';
import type { WorkspaceViewMode } from '../lib/use-workspace-view-mode';
import { SegmentedControl, SegmentedOption } from './segmented-control';

export function ViewModeSwitch({
	isWide,
	viewMode,
	onChange,
}: {
	isWide: boolean;
	viewMode: WorkspaceViewMode;
	onChange: (next: WorkspaceViewMode) => void;
}) {
	return (
		<SegmentedControl aria-label="Mode de vista">
			{isWide && (
				<SegmentedOption active={viewMode === 'split'} onClick={() => onChange('split')}>
					<Columns2 aria-hidden="true" />
					Dividit
				</SegmentedOption>
			)}
			<SegmentedOption active={viewMode === 'edit'} onClick={() => onChange('edit')}>
				<FileEdit aria-hidden="true" />
				Formulari
			</SegmentedOption>
			<SegmentedOption active={viewMode === 'preview'} onClick={() => onChange('preview')}>
				<Eye aria-hidden="true" />
				Previsualització
			</SegmentedOption>
		</SegmentedControl>
	);
}
