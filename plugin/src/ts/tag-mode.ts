// Copyright (C) 2026 Hector Andres Acosta Pozo
//
// SPDX-License-Identifier: MIT

// Image tasks whose labels are all tags are classification work: open them in
// CVAT's "Tag annotation" workspace (keys 1-9 set a label) with "Automatically
// go to the next frame" on. Done once per opened job; switching back is kept.

import { useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import { changeWorkspaceAsync } from 'actions/annotation-actions';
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
