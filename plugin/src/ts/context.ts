// Copyright (C) 2026 Hector Andres Acosta Pozo
//
// SPDX-License-Identifier: MIT

import React from 'react';
import { Dispatch, AnyAction } from 'redux';

export interface PluginServices {
    core: any;
    store: any;
    dispatch: Dispatch<AnyAction>;
    changeFrame: (frame: number) => void;
}

export const PluginContext = React.createContext<PluginServices | null>(null);

export function useServices(): PluginServices {
    const services = React.useContext(PluginContext);
    if (!services) {
        throw new Error('Event timeline: plugin services are not available');
    }
    return services;
}
