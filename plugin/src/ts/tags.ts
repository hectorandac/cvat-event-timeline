// Copyright (C) 2026 Hector Andres Acosta Pozo
//
// SPDX-License-Identifier: MIT

// Reading and editing frame tags of the open job through cvat-core.
// Every edit goes through the job's annotation collection, so it lands in
// CVAT's undo history and is saved with the job like any other change.

import { fetchAnnotationsAsync } from 'actions/annotation-actions';

import { PluginServices } from './context';

export interface TimelineLabel {
    id: number;
    name: string;
    color: string;
}

export interface TimelineTag {
    labelId: number;
    frame: number;
}

function tagType(core: any): string {
    return core.enums.ObjectType.TAG;
}

/** Labels that can be used as frame tags in this job (type "tag", or "any"). */
export function tagLabels(job: any): TimelineLabel[] {
    return (job?.labels ?? [])
        .filter((label: any) => ['tag', 'any'].includes(label.type))
        .map((label: any) => ({ id: label.id, name: label.name, color: label.color || '#8c8c8c' }));
}

/** All tags of the job, every frame (unsaved changes included). */
export async function readTags(job: any): Promise<TimelineTag[]> {
    const exported = await job.annotations.export();
    return (exported.tags ?? [])
        .map((tag: any) => ({ labelId: tag.label_id, frame: tag.frame }))
        .sort((a: TimelineTag, b: TimelineTag) => a.frame - b.frame);
}

async function findState(services: PluginServices, job: any, labelId: number, frame: number): Promise<any> {
    const states = await job.annotations.get(frame, false, []);
    return states.find((state: any) => (
        state.objectType === tagType(services.core) && state.label.id === labelId && state.frame === frame
    ));
}

async function refresh(services: PluginServices): Promise<void> {
    await services.dispatch(fetchAnnotationsAsync() as any);
}

/** Move a tag to another frame (no-op if a tag of that label is already there). */
export async function moveTag(
    services: PluginServices, job: any, labelId: number, from: number, to: number,
): Promise<boolean> {
    if (from === to) return false;
    const state = await findState(services, job, labelId, from);
    if (!state || state.lock) return false;
    if (await findState(services, job, labelId, to)) return false;

    const { ObjectState } = services.core.classes;
    await job.annotations.put([new ObjectState({
        objectType: tagType(services.core),
        label: state.label,
        frame: to,
        attributes: state.attributes,
    })]);
    await state.delete(from, true);
    await refresh(services);
    return true;
}

/** Add a tag of the label at the frame (no-op if one is already there). */
export async function addTag(services: PluginServices, job: any, labelId: number, frame: number): Promise<boolean> {
    if (await findState(services, job, labelId, frame)) return false;
    const label = job.labels.find((item: any) => item.id === labelId);
    if (!label) return false;
    const { ObjectState } = services.core.classes;
    await job.annotations.put([new ObjectState({ objectType: tagType(services.core), label, frame })]);
    await refresh(services);
    return true;
}

export async function removeTag(services: PluginServices, job: any, labelId: number, frame: number): Promise<boolean> {
    const state = await findState(services, job, labelId, frame);
    if (!state || state.lock) return false;
    await state.delete(frame, true);
    await refresh(services);
    return true;
}
