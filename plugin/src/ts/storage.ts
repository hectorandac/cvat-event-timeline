// Copyright (C) 2026 Hector Andres Acosta Pozo
//
// SPDX-License-Identifier: MIT

import { useCallback, useState } from 'react';

const PREFIX = 'cvat-event-timeline:';

/** useState backed by localStorage (per browser), for panel preferences. */
export function usePersistentState<T>(key: string, initial: T): [T, (value: T) => void] {
    const [value, setValue] = useState<T>(() => {
        try {
            const raw = window.localStorage.getItem(PREFIX + key);
            return raw === null ? initial : JSON.parse(raw) as T;
        } catch {
            return initial;
        }
    });

    const update = useCallback((next: T) => {
        setValue(next);
        try {
            window.localStorage.setItem(PREFIX + key, JSON.stringify(next));
        } catch {
            // storage unavailable (private mode): keep the in-memory value
        }
    }, [key]);

    return [value, update];
}
