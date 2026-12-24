// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import v8 from 'node:v8';
import vm from 'node:vm';

import { onBecomeUnobserved, observable } from 'mobx';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { describe, test, vi } from 'vitest';

import { observer } from 'mobx-react-lite';

/**
 * Exposes the V8 garbage collector for finalization-driven cleanup tests.
 * @returns The `gc` function bound to the current isolate.
 */
function exposeGc(): () => void {
    const existingGc = (globalThis as { gc?: () => void }).gc;
    if (existingGc) {
        return existingGc;
    }

    v8.setFlagsFromString('--expose_gc');

    return vm.runInNewContext('gc') as () => void;
}

/**
 * Runs the V8 garbage collector until `predicate` holds or the timeout expires.
 * @param predicate - Condition that becomes true once cleanup runs.
 * @param gc - Garbage collector function.
 * @returns Whether the condition became true before the timeout.
 */
async function collectUntil(predicate: () => boolean, gc: () => void, timeoutMs = 4000): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
        gc();
        await new Promise((resolve) => setTimeout(resolve, 25));

        if (predicate()) {
            return true;
        }
    }

    return predicate();
}

describe('observer reaction cleanup', () => {
    test('disposes the reaction after a mounted observer unmounts', () => {
        const value = observable.box(0);
        let isUnobserved = false;
        const disposeUnobservedListener = onBecomeUnobserved(value, () => {
            isUnobserved = true;
        });
        const Observed = observer(() => {
            value.get();
            return h('div', null);
        });
        const container = document.createElement('div');
        document.body.appendChild(container);

        act(() => {
            render(h(Observed, null), container);
        });
        assert.equal(isUnobserved, false);

        act(() => {
            render(null, container);
        });
        container.remove();
        disposeUnobservedListener();

        assert.equal(isUnobserved, true);
    });

    test('disposes the reaction after unmounting before the first effect runs', async () => {
        const gc = exposeGc();
        const value = observable.box(0);
        let isUnobserved = false;
        const disposeUnobservedListener = onBecomeUnobserved(value, () => {
            isUnobserved = true;
        });
        const Observed = observer(() => {
            value.get();
            return null;
        });
        const container = document.createElement('div');
        document.body.appendChild(container);

        // Render without `act` so the subscription effect stays deferred.
        vi.useFakeTimers();
        try {
            render(h(Observed, null), container);
            render(null, container);
            // Flush Preact's pending after-paint queue so it drops the component.
            vi.runAllTimers();
        } finally {
            vi.useRealTimers();
        }
        container.remove();
        assert.equal(isUnobserved, false);

        assert.equal(
            await collectUntil(() => isUnobserved, gc),
            true,
            'the disposed observer reaction keeps the observable observed',
        );

        disposeUnobservedListener();
    }, 10_000);
});
