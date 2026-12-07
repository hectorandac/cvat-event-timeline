// Copyright (C) 2026 Hector Andres Acosta Pozo
//
// SPDX-License-Identifier: MIT

// Event Timeline for CVAT: frame tags as draggable markers on a timeline.
//
// Registers one component in CVAT's player-slider slot. That component draws
// tag markers over the frame slider and mounts the docked timeline panel under
// the workspace (see timeline-panel.tsx).

import React from 'react';
import { ComponentBuilder, PluginEntryPoint } from 'components/plugins-entrypoint';

import TimelineMount from './timeline-mount';
import { PluginContext, PluginServices } from './context';
import '../styles/event-timeline.scss';

const SLOT = 'annotationPage.player.slider';
const NAME = 'Event timeline';

const builder: ComponentBuilder = ({ dispatch, actionCreators, core, store }) => {
    const services: PluginServices = {
        core,
        store,
        dispatch,
        changeFrame: (frame: number) => dispatch(actionCreators.changeFrameAsync(frame) as any),
    };

    function EventTimelineSlot(): JSX.Element {
        return (
            <PluginContext.Provider value={services}>
                <TimelineMount />
            </PluginContext.Provider>
        );
    }

    dispatch(actionCreators.addUIComponent(SLOT, EventTimelineSlot, { weight: 50 }));

    return {
        name: NAME,
        destructor: () => {
            dispatch(actionCreators.removeUIComponent(SLOT, EventTimelineSlot));
        },
    };
};

function register(): void {
    if (Object.prototype.hasOwnProperty.call(window, 'cvatUI')) {
        (window as any as { cvatUI: { registerComponent: PluginEntryPoint } })
            .cvatUI.registerComponent(builder);
    }
}

window.addEventListener('plugins.ready', register, { once: true });
