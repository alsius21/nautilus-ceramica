import React from 'react';
import { cn } from '../../ui/utils';

export function StudioCanvasStage({
	stageRef,
	iframeRef,
	frame,
	onLoad,
}: {
	stageRef: (node: HTMLDivElement | null) => (() => void) | void;
	iframeRef: (node: HTMLIFrameElement | null) => (() => void) | void;
	frame: {
		isDevicePreview: boolean;
		scale: number;
		deviceW: number;
		deviceH: number;
		scaledW: number;
		scaledH: number;
	};
	onLoad: () => void;
}) {
	return (
		<div
			ref={stageRef}
			className={cn(
				'w-full h-full overflow-hidden',
				frame.isDevicePreview && 'grid place-items-center bg-muted p-4 pb-24',
			)}
		>
			<div
				className={cn(
					'overflow-hidden',
					frame.isDevicePreview
						? 'rounded-xl border border-border bg-[#eee9e1] shadow-2xl'
						: 'w-full h-full border-0 rounded-none bg-[#eee9e1]',
				)}
				style={frame.isDevicePreview ? { width: frame.scaledW, height: frame.scaledH } : undefined}
			>
				<iframe
					ref={iframeRef}
					src="/preview.html"
					title="Editor visual en directe de la pàgina"
					className="studio-canvas-iframe"
					onLoad={onLoad}
					style={
						frame.isDevicePreview
							? { width: frame.deviceW, height: frame.deviceH, transform: `scale(${frame.scale})` }
							: { width: '100%', height: '100%', transform: 'none' }
					}
				/>
			</div>
		</div>
	);
}
