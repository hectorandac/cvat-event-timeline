// Copyright (C) 2026 Hector Andres Acosta Pozo
//
// SPDX-License-Identifier: MIT

// Lives in CVAT's player-slider slot (top bar). It keeps the job's tags in
// sync with the annotation collection, draws tick marks over the frame slider,
// and docks the timeline panel at the bottom of the annotation page.

import React, { useEffect, useMemo, useState } from 'react';
import ReactDOM from 'react-dom';
import { useSelector } from 'react-redux';

import TimelinePanel from './timeline-panel';
import { readTags, tagLabels, TimelineTag } from './tags';
import { usePersistentState } from './storage';
import { useSingleLabelPerPicture, useTagModeForClassification } from './tag-mode';

const PAGE_SELECTOR = '.cvat-annotation-page';
const HOST_CLASS = 'cet-host';

function useDockHost(enabled: boolean): HTMLElement | null {
    const [host, setHost] = useState<HTMLElement | null>(null);

    useEffect(() => {
        if (!enabled) return undefined;
        const page = document.querySelector(PAGE_SELECTOR);
        if (!page) return undefined;
        const element = document.createElement('div');
        element.className = 'cet-dock';
        page.appendChild(element);
        page.classList.add(HOST_CLASS);
        setHost(element);
        return () => {
            page.classList.remove(HOST_CLASS);
            element.remove();
            setHost(null);
        };
    }, [enabled]);

    return host;
}

export default function TimelineMount(): JSX.Element | null {
    const job = useSelector((state: any) => state.annotation.job.instance);
    const frame: number = useSelector((state: any) => state.annotation.player.frame.number);
    // Changes on every edit, undo/redo, save and reload of the collection.
    const history = useSelector((state: any) => state.annotation.annotations.history);
    const states = useSelector((state: any) => state.annotation.annotations.states);

    useTagModeForClassification();
    useSingleLabelPerPicture();
    const labels = useMemo(() => tagLabels(job), [job]);
    const [tags, setTags] = useState<TimelineTag[]>([]);
    const [open, setOpen] = usePersistentState<boolean>('open', true);

    useEffect(() => {
        let cancelled = false;
        if (job && labels.length) {
            readTags(job).then((result) => {
                if (!cancelled) setTags(result);
            }).catch(() => {
                if (!cancelled) setTags([]);
            });
        }
        return () => { cancelled = true; };
    }, [job, history, states, labels]);

    // Video tasks only: in image sets frames aren't a timeline.
    const isVideo = job?.mode === 'interpolation';
    const enabled = !!job && isVideo && labels.length > 0;
    const host = useDockHost(enabled);

    if (!enabled) return null;

    const start: number = job.startFrame;
    const stop: number = job.stopFrame;
    const span = Math.max(stop - start, 1);
    const colorOf = new Map(labels.map((label) => [label.id, label.color]));

    return (
        <>
            <div className='cet-slider-ticks' aria-hidden>
                {tags.map((tag) => (
                    <span
                        key={`${tag.labelId}:${tag.frame}`}
                        className='cet-slider-tick'
                        style={{
                            left: `${((tag.frame - start) / span) * 100}%`,
                            background: colorOf.get(tag.labelId) ?? '#8c8c8c',
                        }}
                    />
                ))}
            </div>
            {host && ReactDOM.createPortal(
                <TimelinePanel
                    job={job}
                    frame={frame}
                    start={start}
                    stop={stop}
                    labels={labels}
                    tags={tags}
                    open={open}
                    onToggle={() => setOpen(!open)}
                />,
                host,
            )}
        </>
    );
}
