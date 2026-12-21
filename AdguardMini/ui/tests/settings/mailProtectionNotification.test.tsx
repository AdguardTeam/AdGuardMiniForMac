// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import { afterEach, test, vi } from 'vitest';

import { render } from 'preact';

import { DEFAULT_NOTIFY_LIFETIME, NotificationsQueue } from 'Common/stores/NotificationsQueue';
import { useMailProtectionInactiveNotification } from 'Modules/settings/components/MailProtection/hooks';
import { AdvancedBlocking } from 'Modules/settings/store/modules/AdvancedBlocking';
import { store, __resetSettingsTestStore } from 'SettingsStore';

/**
 * Props of the component that renders the hook under test.
 */
type HarnessProps = {
    isInactive: boolean;
    isOnboardingDialogOpen: boolean;
    onEnableFilter?(): void;
};

/**
 * Renders the hook under test with no DOM of its own.
 */
function Harness({
    isInactive,
    isOnboardingDialogOpen,
    onEnableFilter = () => {},
}: HarnessProps) {
    useMailProtectionInactiveNotification({
        isInactive,
        isOnboardingDialogOpen,
        onEnableFilter,
    });
    return null;
}

afterEach(() => {
    vi.useRealTimers();
    __resetSettingsTestStore();
});

/**
 * Queues a fresh store and renders the harness into a new container.
 *
 * @param props Initial harness props.
 * @returns The queue and a rerender function for the same container.
 */
function mountHarness(props: HarnessProps) {
    const queue = new NotificationsQueue();
    const advancedBlocking = new AdvancedBlocking(queue, () => {});
    __resetSettingsTestStore();
    store.advancedBlocking = advancedBlocking;

    const container = document.createElement('div');
    document.body.appendChild(container);
    render(<Harness {...props} />, container);

    return {
        queue,
        rerender(nextProps: HarnessProps) {
            render(<Harness {...nextProps} />, container);
        },
        unmount() {
            render(null, container);
            container.remove();
        },
    };
}

/**
 * Runs the effects Preact defers to the next animation frame without waiting
 * for the snack timer.
 *
 * @param isReached Condition that marks the effect as flushed.
 */
function flushEffects(isReached: () => boolean = () => false) {
    for (let step = 0; step < 200 && !isReached(); step++) {
        vi.advanceTimersByTime(1);
    }
}

/**
 * Ids of the queued notifications, in insertion order.
 *
 * @param queue Queue to read.
 */
function notificationIds(queue: NotificationsQueue): string[] {
    return queue.mapQueue((_, uid) => uid);
}

test('the snack waits for the onboarding dialog to close and then lives its full lifetime', () => {
    vi.useFakeTimers();
    const { queue, rerender, unmount } = mountHarness({
        isInactive: true,
        isOnboardingDialogOpen: true,
    });
    flushEffects();

    assert.equal(queue.queueLength, 0, 'nothing overlaps the dialog');

    rerender({ isInactive: true, isOnboardingDialogOpen: false });
    flushEffects(() => queue.queueLength === 1);
    assert.equal(queue.queueLength, 1, 'closing the dialog shows the snack');

    vi.advanceTimersByTime(DEFAULT_NOTIFY_LIFETIME - 1);
    assert.equal(queue.queueLength, 1, 'the lifetime starts when the snack is queued');

    vi.advanceTimersByTime(2);
    assert.equal(queue.queueLength, 0, 'the snack closes after its lifetime');

    unmount();
});

test('opening the dialog closes the shown snack and closing it restarts the lifetime', () => {
    vi.useFakeTimers();
    const { queue, rerender, unmount } = mountHarness({
        isInactive: true,
        isOnboardingDialogOpen: false,
    });
    flushEffects(() => queue.queueLength === 1);
    const [firstId] = notificationIds(queue);
    assert.equal(queue.queueLength, 1, 'the snack is shown when the protection is inactive');

    vi.advanceTimersByTime(DEFAULT_NOTIFY_LIFETIME / 2);
    rerender({ isInactive: true, isOnboardingDialogOpen: true });
    flushEffects(() => queue.queueLength === 0);
    assert.equal(queue.queueLength, 0, 'the snack is hidden under the dialog');

    rerender({ isInactive: true, isOnboardingDialogOpen: false });
    flushEffects(() => queue.queueLength === 1);
    const [secondId] = notificationIds(queue);
    assert.notEqual(secondId, firstId, 'closing the dialog shows a fresh snack');

    vi.advanceTimersByTime(DEFAULT_NOTIFY_LIFETIME - 1);
    assert.equal(queue.queueLength, 1, 'the restarted snack keeps its full lifetime');

    vi.advanceTimersByTime(2);
    assert.equal(queue.queueLength, 0);

    unmount();
});

test('the snack closes once the protection is applied', () => {
    vi.useFakeTimers();
    const { queue, rerender, unmount } = mountHarness({
        isInactive: true,
        isOnboardingDialogOpen: false,
    });
    flushEffects(() => queue.queueLength === 1);
    assert.equal(queue.queueLength, 1);

    rerender({ isInactive: false, isOnboardingDialogOpen: false });
    flushEffects(() => queue.queueLength === 0);
    assert.equal(queue.queueLength, 0, 'the snack is removed once the filter works');

    unmount();
});

test('the snack button enables the Block email trackers filter', () => {
    vi.useFakeTimers();
    let enabled = 0;
    const { queue, unmount } = mountHarness({
        isInactive: true,
        isOnboardingDialogOpen: false,
        onEnableFilter: () => {
            enabled++;
        },
    });
    flushEffects(() => queue.queueLength === 1);

    const [shownId] = notificationIds(queue);
    const snack = queue.get(shownId)?.props as { onClick?(): void };
    snack?.onClick?.();

    assert.equal(enabled, 1);

    unmount();
});
