// Copyright (C) 2026 Hector Andres Acosta Pozo
//
// SPDX-License-Identifier: MIT

// The docked timeline: one row per tag label, tags as markers, a playhead
// that follows CVAT's frame. Dragging a marker scrubs the video live and
// moves the tag on release; the ruler scrubs the playhead.

import React, {
    useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
} from 'react';

import { useServices } from './context';
import { usePersistentState } from './storage';
import {
    addTag, moveTag, removeTag, TimelineLabel, TimelineTag,
} from './tags';

interface Props {
    job: any;
    frame: number;
    start: number;
    stop: number;
    labels: TimelineLabel[];
    tags: TimelineTag[];
    open: boolean;
    onToggle: () => void;
}

interface Drag {
    labelId: number;
    from: number;
    current: number;
    moved: boolean;
}

interface Selection {
    labelId: number;
    frame: number;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 64;
const MIN_HEIGHT = 120;
const MAX_HEIGHT = 480;
const LABEL_COLUMN = 200;
const HEADER = 32;
const RULER = 22;
const ROW = 24;
const TICK_STEPS = [1, 2, 5, 10, 15, 30, 60, 90, 150, 300, 600, 900, 1800, 3600, 9000, 18000];

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

function formatTime(frame: number, fps: number): string {
    if (!fps) return '';
    const seconds = frame / fps;
    const minutes = Math.floor(seconds / 60);
    const rest = seconds - minutes * 60;
    return minutes ? `${minutes}:${rest.toFixed(2).padStart(5, '0')}` : `${rest.toFixed(2)} s`;
}

export default function TimelinePanel(props: Props): JSX.Element {
    const {
        job, frame, start, stop, labels, tags, open, onToggle,
    } = props;
    const services = useServices();

    const [zoom, setZoom] = usePersistentState<number>('zoom', 1);
    // null = fit every label row (until the user resizes the panel).
    const [storedHeight, setHeight] = usePersistentState<number | null>('height', null);
    const fitHeight = HEADER + RULER + labels.length * ROW + 2;
    const height = clamp(storedHeight ?? fitHeight, MIN_HEIGHT, Math.min(MAX_HEIGHT, fitHeight + 120));
    const [fps, setFps] = usePersistentState<number>('fps', 30);
    const [drag, setDrag] = useState<Drag | null>(null);
    const [scrubbing, setScrubbing] = useState(false);
    const [selected, setSelected] = useState<Selection | null>(null);
    const [hoverFrame, setHoverFrame] = useState<number | null>(null);
    const [viewport, setViewport] = useState(800);
    const [busy, setBusy] = useState(false);

    const scrollRef = useRef<HTMLDivElement>(null);
    const innerRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const seekTarget = useRef<number | null>(null);
    const seekScheduled = useRef(false);

    const frames = stop - start + 1;
    const width = Math.max(viewport * zoom, viewport);
    const frameWidth = width / frames;

    const x = useCallback((f: number) => ((f - start) + 0.5) * frameWidth, [start, frameWidth]);

    const frameAt = useCallback((clientX: number): number => {
        const inner = innerRef.current;
        if (!inner) return frame;
        const offset = clientX - inner.getBoundingClientRect().left;
        return clamp(Math.floor(offset / frameWidth) + start, start, stop);
    }, [frame, frameWidth, start, stop]);

    // Seek at most once per animation frame while dragging / scrubbing.
    const seek = useCallback((target: number) => {
        seekTarget.current = target;
        if (seekScheduled.current) return;
        seekScheduled.current = true;
        window.requestAnimationFrame(() => {
            seekScheduled.current = false;
            const next = seekTarget.current;
            if (next !== null) services.changeFrame(next);
        });
    }, [services]);

    const run = useCallback(async (action: () => Promise<unknown>) => {
        if (busy) return;
        setBusy(true);
        try {
            await action();
        } finally {
            setBusy(false);
        }
    }, [busy]);

    // ---------------------------------------------------------------- layout
    useLayoutEffect(() => {
        const element = scrollRef.current;
        if (!element) return undefined;
        const observer = new ResizeObserver(() => setViewport(element.clientWidth));
        observer.observe(element);
        setViewport(element.clientWidth);
        return () => observer.disconnect();
    }, [open]);

    // Keep the playhead in view when zoomed in.
    useEffect(() => {
        const element = scrollRef.current;
        if (!element || zoom === 1 || drag || scrubbing) return;
        const head = x(frame);
        const margin = 48;
        if (head < element.scrollLeft + margin || head > element.scrollLeft + element.clientWidth - margin) {
            element.scrollLeft = head - element.clientWidth / 2;
        }
    }, [frame, zoom, x, drag, scrubbing]);

    // The dock height is shared with CVAT's layout through a CSS variable.
    useEffect(() => {
        const page = panelRef.current?.closest('.cvat-annotation-page') as HTMLElement | null;
        page?.style.setProperty('--cet-height', open ? `${height}px` : `${HEADER}px`);
        // CVAT fits the frame once, when the job opens; after the dock takes its
        // height the canvas area is smaller, so re-measure it and refit the frame
        // (otherwise its bottom sits under the panel).
        const refit = (): void => {
            const canvas = services.store.getState().annotation.canvas.instance;
            if (canvas && typeof canvas.fitCanvas === 'function') {
                canvas.fitCanvas();
                canvas.fit();
            }
        };
        // Let CVAT recompute its own layout too, then refit (twice: the frame may
        // still be loading on the first pass).
        const frame1 = window.requestAnimationFrame(() => {
            window.dispatchEvent(new Event('resize'));
            window.requestAnimationFrame(refit);
        });
        const late = window.setTimeout(refit, 800);
        return () => {
            window.cancelAnimationFrame(frame1);
            window.clearTimeout(late);
        };
    }, [height, open]);

    // Drop the selection when its tag disappears (undo, reload). Checked only
    // when the tag list changes: a fresh selection made by an edit may come
    // before the list that contains it.
    const selectedRef = useRef<Selection | null>(null);
    selectedRef.current = selected;
    useEffect(() => {
        const current = selectedRef.current;
        if (current && !tags.some((t) => t.labelId === current.labelId && t.frame === current.frame)) {
            setSelected(null);
        }
    }, [tags]);

    // ---------------------------------------------------------------- zoom
    const zoomTo = useCallback((next: number, anchorClientX?: number) => {
        const element = scrollRef.current;
        const value = clamp(next, MIN_ZOOM, MAX_ZOOM);
        if (!element) { setZoom(value); return; }
        const anchor = anchorClientX ?? (element.getBoundingClientRect().left + element.clientWidth / 2);
        const anchorFrame = frameAt(anchor);
        const anchorOffset = anchor - element.getBoundingClientRect().left;
        setZoom(value);
        window.requestAnimationFrame(() => {
            const newWidth = Math.max(element.clientWidth * value, element.clientWidth);
            element.scrollLeft = ((anchorFrame - start) + 0.5) * (newWidth / frames) - anchorOffset;
        });
    }, [frameAt, frames, setZoom, start]);

    const onWheel = useCallback((event: React.WheelEvent) => {
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        zoomTo(zoom * (event.deltaY < 0 ? 1.25 : 0.8), event.clientX);
    }, [zoom, zoomTo]);

    // ---------------------------------------------------------------- markers
    const onMarkerDown = useCallback((event: React.PointerEvent, tag: TimelineTag) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        (event.target as Element).setPointerCapture(event.pointerId);
        panelRef.current?.focus();
        setSelected({ labelId: tag.labelId, frame: tag.frame });
        setDrag({
            labelId: tag.labelId, from: tag.frame, current: tag.frame, moved: false,
        });
        seek(tag.frame);
    }, [seek]);

    const onMarkerMove = useCallback((event: React.PointerEvent) => {
        if (!drag) return;
        const target = frameAt(event.clientX);
        if (target !== drag.current) {
            setDrag({ ...drag, current: target, moved: true });
            seek(target);
        }
    }, [drag, frameAt, seek]);

    const onMarkerUp = useCallback(() => {
        if (!drag) return;
        const { labelId, from, current } = drag;
        setDrag(null);
        if (current === from) return;
        run(async () => {
            if (await moveTag(services, job, labelId, from, current)) {
                setSelected({ labelId, frame: current });
            }
        });
    }, [drag, job, run, services]);

    // ---------------------------------------------------------------- ruler / rows
    const onScrubDown = useCallback((event: React.PointerEvent) => {
        if (event.button !== 0) return;
        (event.target as Element).setPointerCapture(event.pointerId);
        panelRef.current?.focus();
        setScrubbing(true);
        seek(frameAt(event.clientX));
    }, [frameAt, seek]);

    const onScrubMove = useCallback((event: React.PointerEvent) => {
        const target = frameAt(event.clientX);
        setHoverFrame(target);
        if (scrubbing) seek(target);
    }, [frameAt, scrubbing, seek]);

    const onScrubUp = useCallback(() => setScrubbing(false), []);

    const onRowDoubleClick = useCallback((event: React.MouseEvent, labelId: number) => {
        const target = frameAt(event.clientX);
        run(async () => {
            if (await addTag(services, job, labelId, target)) setSelected({ labelId, frame: target });
        });
    }, [frameAt, job, run, services]);

    // Set the label's event at the current frame: moves its only tag, or adds one.
    const pin = useCallback((labelId: number) => {
        const existing = tags.filter((tag) => tag.labelId === labelId);
        run(async () => {
            const done = existing.length === 1 ?
                await moveTag(services, job, labelId, existing[0].frame, frame) :
                await addTag(services, job, labelId, frame);
            if (done || existing.some((tag) => tag.frame === frame)) setSelected({ labelId, frame });
        });
    }, [frame, job, run, services, tags]);

    // ---------------------------------------------------------------- keyboard
    const onKeyDown = useCallback((event: React.KeyboardEvent) => {
        const { key, shiftKey } = event;
        const step = shiftKey ? 10 : 1;
        let handled = true;

        if (key === 'ArrowLeft' || key === 'ArrowRight') {
            const delta = key === 'ArrowLeft' ? -step : step;
            if (selected) {
                const to = clamp(selected.frame + delta, start, stop);
                run(async () => {
                    if (await moveTag(services, job, selected.labelId, selected.frame, to)) {
                        setSelected({ labelId: selected.labelId, frame: to });
                        seek(to);
                    }
                });
            } else {
                seek(clamp(frame + delta, start, stop));
            }
        } else if ((key === 'Delete' || key === 'Backspace') && selected) {
            run(async () => {
                if (await removeTag(services, job, selected.labelId, selected.frame)) setSelected(null);
            });
        } else if (key === 'Escape') {
            if (drag) {
                seek(drag.from);
                setDrag(null);
            }
            setSelected(null);
        } else if (key === '+' || key === '=') {
            zoomTo(zoom * 1.5);
        } else if (key === '-' || key === '_') {
            zoomTo(zoom / 1.5);
        } else if (key === '0') {
            zoomTo(1);
        } else if (/^[1-9]$/.test(key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
            const label = labels[Number(key) - 1];
            if (label) pin(label.id); else handled = false;
        } else {
            handled = false;
        }

        if (handled) {
            event.preventDefault();
            // Keep CVAT's global shortcuts from also acting on these keys.
            event.stopPropagation();
            event.nativeEvent.stopImmediatePropagation();
        }
    }, [drag, frame, job, labels, pin, run, seek, selected, services, start, stop, zoom, zoomTo]);

    // ---------------------------------------------------------------- resize
    const onResizeDown = useCallback((event: React.PointerEvent) => {
        event.preventDefault();
        const startY = event.clientY;
        const startHeight = height;
        const move = (e: PointerEvent): void => setHeight(clamp(startHeight + (startY - e.clientY), MIN_HEIGHT, MAX_HEIGHT));
        const up = (): void => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
    }, [height, setHeight]);

    // ---------------------------------------------------------------- ruler ticks
    const ticks = useMemo(() => {
        const minSpacing = 64;
        const step = TICK_STEPS.find((s) => s * frameWidth >= minSpacing) ?? TICK_STEPS[TICK_STEPS.length - 1];
        const minor = TICK_STEPS.slice().reverse().find((s) => s < step && step % s === 0 && s * frameWidth >= 8);
        const list: { frame: number; major: boolean }[] = [];
        const first = Math.ceil(start / (minor ?? step)) * (minor ?? step);
        for (let f = first; f <= stop; f += (minor ?? step)) {
            list.push({ frame: f, major: f % step === 0 });
        }
        return list;
    }, [frameWidth, start, stop]);

    const counts = useMemo(() => {
        const map = new Map<number, number>();
        tags.forEach((tag) => map.set(tag.labelId, (map.get(tag.labelId) ?? 0) + 1));
        return map;
    }, [tags]);

    const shownTags = tags.map((tag) => (
        drag && tag.labelId === drag.labelId && tag.frame === drag.from ? { ...tag, frame: drag.current } : tag
    ));

    if (!open) {
        return (
            <div className='cet-panel cet-panel-collapsed' ref={panelRef}>
                <button type='button' className='cet-collapse' onClick={onToggle} aria-label='Show event timeline'>
                    <span className='cet-chevron cet-chevron-up' />
                    Event timeline
                    <span className='cet-muted'>{`${tags.length} events`}</span>
                </button>
            </div>
        );
    }

    return (
        <div
            className={`cet-panel${busy ? ' cet-busy' : ''}`}
            ref={panelRef}
            tabIndex={0}
            onKeyDown={onKeyDown}
            role='region'
            aria-label='Event timeline'
        >
            <div className='cet-resize' onPointerDown={onResizeDown} />
            <header className='cet-header'>
                <button type='button' className='cet-collapse' onClick={onToggle} aria-label='Hide event timeline'>
                    <span className='cet-chevron' />
                    Event timeline
                </button>
                <div className='cet-readout'>
                    <span className='cet-frame'>{`Frame ${frame}`}</span>
                    {fps > 0 && <span className='cet-muted'>{formatTime(frame, fps)}</span>}
                    {drag?.moved && (
                        <span className='cet-pill'>{`${drag.from} → ${drag.current} (${drag.current - drag.from >= 0 ? '+' : ''}${drag.current - drag.from})`}</span>
                    )}
                </div>
                <div className='cet-tools'>
                    <label className='cet-fps' title='Video frame rate, for the time readout'>
                        fps
                        <input
                            type='number'
                            min={0}
                            max={240}
                            value={fps}
                            onChange={(e) => setFps(clamp(Number(e.target.value) || 0, 0, 240))}
                        />
                    </label>
                    <button type='button' onClick={() => zoomTo(zoom / 1.5)} aria-label='Zoom out' title='Zoom out (−)'>−</button>
                    <span className='cet-zoom'>{`${zoom.toFixed(zoom < 10 ? 1 : 0)}×`}</span>
                    <button type='button' onClick={() => zoomTo(zoom * 1.5)} aria-label='Zoom in' title='Zoom in (+)'>+</button>
                    <button type='button' onClick={() => zoomTo(1)} title='Fit (0)'>Fit</button>
                    <span className='cet-help' title={[
                        'Drag a marker: scrub and move the event',
                        'Click the ruler or a row: go to that frame (drag to scrub)',
                        'Double-click a row: add the event there',
                        '1–9 or ◎: set that event at the current frame',
                        '← →: step a frame, or nudge the selected event (Shift: 10)',
                        'Delete: remove the selected event · Esc: cancel / deselect',
                        'Ctrl + wheel, + / −, 0: zoom',
                    ].join('\n')}
                    >
                        ?
                    </span>
                </div>
            </header>

            <div className='cet-body' style={{ height: height - HEADER }}>
                <div className='cet-labels' style={{ width: LABEL_COLUMN }}>
                    <div className='cet-ruler-spacer' />
                    {labels.map((label, index) => (
                        <div className='cet-label' key={label.id}>
                            <span className='cet-swatch' style={{ background: label.color }} />
                            <span className='cet-name' title={label.name}>{label.name}</span>
                            <span className='cet-count'>{counts.get(label.id) ?? 0}</span>
                            <button
                                type='button'
                                className='cet-pin'
                                onClick={() => pin(label.id)}
                                title={`Set at current frame${index < 9 ? ` (${index + 1})` : ''}`}
                                aria-label={`Set ${label.name} at current frame`}
                            >
                                {index < 9 ? index + 1 : '◎'}
                            </button>
                        </div>
                    ))}
                </div>

                <div className='cet-scroll' ref={scrollRef} onWheel={onWheel}>
                    <div
                        className='cet-inner'
                        ref={innerRef}
                        style={{ width }}
                        onPointerMove={onScrubMove}
                        onPointerLeave={() => setHoverFrame(null)}
                    >
                        <div
                            className='cet-ruler'
                            onPointerDown={onScrubDown}
                            onPointerUp={onScrubUp}
                        >
                            {ticks.map((tick) => (
                                <div
                                    key={tick.frame}
                                    className={`cet-tick${tick.major ? ' cet-tick-major' : ''}`}
                                    style={{ left: x(tick.frame) }}
                                >
                                    {tick.major && (
                                        <span className='cet-tick-label'>
                                            {tick.frame}
                                            {fps > 0 && <em>{formatTime(tick.frame, fps)}</em>}
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>

                        {labels.map((label) => (
                            <div
                                key={label.id}
                                className='cet-row'
                                onPointerDown={onScrubDown}
                                onPointerUp={onScrubUp}
                                onDoubleClick={(event) => onRowDoubleClick(event, label.id)}
                            >
                                {shownTags.filter((tag) => tag.labelId === label.id).map((tag) => {
                                    const dragging = !!drag && drag.labelId === tag.labelId && tag.frame === drag.current;
                                    const realFrame = dragging && drag ? drag.from : tag.frame;
                                    const isSelected = selected?.labelId === tag.labelId && selected.frame === realFrame;
                                    return (
                                        <div
                                            key={`${tag.labelId}:${realFrame}`}
                                            className={`cet-marker${isSelected ? ' cet-selected' : ''}${dragging ? ' cet-dragging' : ''}`}
                                            style={{ left: x(tag.frame), '--cet-color': label.color } as React.CSSProperties}
                                            onPointerDown={(event) => onMarkerDown(event, tag)}
                                            onPointerMove={onMarkerMove}
                                            onPointerUp={onMarkerUp}
                                            title={`${label.name} · frame ${tag.frame}${fps ? ` · ${formatTime(tag.frame, fps)}` : ''}`}
                                        >
                                            <span className='cet-marker-head' />
                                            {(dragging || isSelected) && (
                                                <span className='cet-marker-badge'>{tag.frame}</span>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        ))}

                        {hoverFrame !== null && !drag && (
                            <div className='cet-hover' style={{ left: x(hoverFrame) }} />
                        )}
                        <div className='cet-playhead' style={{ left: x(frame) }}>
                            <span className='cet-playhead-head' />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
