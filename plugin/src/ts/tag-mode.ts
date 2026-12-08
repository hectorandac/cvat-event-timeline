// Copyright (C) 2026 Hector Andres Acosta Pozo
//
// SPDX-License-Identifier: MIT

// Image tasks whose labels are all tags are classification work: open them in
// CVAT's "Tag annotation" workspace (keys 1-9 set a label) with "Automatically
// go to the next frame" on. Done once per opened job; switching back is kept.

import { useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import { changeWorkspaceAsync, fetchAnnotationsAsync } from 'actions/annotation-actions';
import { Workspace } from 'reducers';

import { useServices } from './context';

const SKIP_FRAME = '.cvat-tag-annotation-sidebar-checkbox-skip-frame input[type="checkbox"]';

function isTagClassificationJob(job: any): boolean {
    const labels = job?.labels ?? [];
    return job?.mode === 'annotation' && labels.length > 0 && labels.every((label: any) => label.type === 'tag');
}

function enableSkipFrame(): void {
    // The checkbox is the sidebar's own state; tick it once it is rendered.
    let tries = 0;
    const timer = window.setInterval(() => {
        const box = document.querySelector<HTMLInputElement>(SKIP_FRAME);
        tries += 1;
        if (box) {
            if (!box.checked) box.click();
            window.clearInterval(timer);
        } else if (tries > 40) {
            window.clearInterval(timer);
        }
    }, 100);
}

// One label per picture in classification jobs: CVAT's tag mode adds a second
// tag when a different key is pressed (only the same key toggles), so a
// correction would leave two contradicting labels. Keep the newest one.
async function keepNewestTagPerFrame(services: any, job: any): Promise<boolean> {
    const exported = await job.annotations.export();
    const counts = new Map<number, number>();
    (exported.tags ?? []).forEach((tag: any) => counts.set(tag.frame, (counts.get(tag.frame) ?? 0) + 1));
    const frames = [...counts.entries()].filter(([, n]) => n > 1).map(([frame]) => frame);
    if (!frames.length) return false;
    for (const frame of frames) {
        const tags = (await job.annotations.get(frame, false, []))
            .filter((state: any) => state.objectType === services.core.enums.ObjectType.TAG)
            .sort((a: any, b: any) => a.clientID - b.clientID);
        for (const old of tags.slice(0, -1)) {
            await old.delete(frame, true);
        }
    }
    await services.dispatch(fetchAnnotationsAsync() as any);
    return true;
}

export function useSingleLabelPerPicture(): void {
    const services = useServices();
    const job = useSelector((state: any) => state.annotation.job.instance);
    const history = useSelector((state: any) => state.annotation.annotations.history);
    const busy = useRef(false);

    useEffect(() => {
        if (!job || !isTagClassificationJob(job) || busy.current) return;
        busy.current = true;
        keepNewestTagPerFrame(services, job).finally(() => { busy.current = false; });
    }, [job, history, services]);
}

export function useTagModeForClassification(): void {
    const { dispatch } = useServices();
    const job = useSelector((state: any) => state.annotation.job.instance);
    const workspace = useSelector((state: any) => state.annotation.workspace);
    const handled = useRef<number | null>(null);

    useEffect(() => {
        if (!job || handled.current === job.id || !isTagClassificationJob(job)) return;
        handled.current = job.id;
        if (workspace !== Workspace.TAGS) {
            dispatch(changeWorkspaceAsync(Workspace.TAGS) as any);
        }
        enableSkipFrame();
    }, [job, workspace, dispatch]);
}
