// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import { test, onTestFinished } from 'vitest';

import { render } from 'preact';
import { useRef, useState } from 'preact/hooks';

import {
    useRuleAutocompletion,
} from 'Modules/settings/components/UserRule/forms/RuleCompletion/useRuleAutocompletion';

import type { RuleAutocompletion } from 'Modules/settings/components/UserRule/forms/RuleCompletion/useRuleAutocompletion';

type Harness = {
    api: RuleAutocompletion;
    input: HTMLInputElement;
    changes: string[];
};

type Modifiers = {
    ctrlKey?: boolean;
    shiftKey?: boolean;
    altKey?: boolean;
    metaKey?: boolean;
    repeat?: boolean;
};

/** Lets Preact flush the state update a handler scheduled. */
function flush(): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(resolve, 0);
    });
}

/**
 * Renders a field driven by the hook into a fresh container.
 *
 * @param options Initial value and the enabled flag.
 */
function mount(
    options: { value?: string; isEnabled?: boolean } = {},
): Harness {
    const { value: initialValue = '', isEnabled } = options;
    const harness = { changes: [] as string[] } as Harness;

    /** Controlled field, so a picked item updates the hook the way the form does. */
    function HarnessComponent() {
        const [value, setValue] = useState(initialValue);
        const inputRef = useRef<HTMLInputElement>(null);

        harness.api = useRuleAutocompletion({
            inputRef,
            value,
            locale: 'en',
            isEnabled,
            onChange: (next) => {
                harness.changes.push(next);
                setValue(next);
            },
        });

        return <input ref={inputRef} />;
    }

    const container = document.createElement('div');

    document.body.appendChild(container);
    render(<HarnessComponent />, container);
    harness.input = container.querySelector('input')!;

    onTestFinished(() => {
        render(null, container);
        container.remove();
    });

    return harness;
}

/**
 * Writes a value into the field with the caret at its end and reports the change.
 *
 * @param harness Mounted field.
 * @param next Value the field holds after the change.
 */
async function type(harness: Harness, next: string): Promise<void> {
    harness.input.value = next;
    harness.input.setSelectionRange(next.length, next.length);
    harness.api.handleChange(next);
    await flush();
}

/**
 * Key event with the fields the hook reads and the flags it sets.
 *
 * @param code `KeyboardEvent.code` of the key.
 * @param modifiers Modifier flags of the event.
 */
function key(code: string, modifiers: Modifiers = {}) {
    const state = { prevented: false, stopped: false };
    const event = {
        code,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        metaKey: false,
        repeat: false,
        ...modifiers,
        preventDefault: () => {
            state.prevented = true;
        },
        stopPropagation: () => {
            state.stopped = true;
        },
    };

    return { event: event as unknown as KeyboardEvent, state };
}

/**
 * Presses a key on the field and lets the resulting state settle.
 *
 * @param harness Mounted field.
 * @param code `KeyboardEvent.code` of the key.
 * @param modifiers Modifier flags of the event.
 */
async function press(harness: Harness, code: string, modifiers: Modifiers = {}) {
    const pressed = key(code, modifiers);

    harness.api.handleKeyDown(pressed.event);
    await flush();

    return pressed.state;
}

test('opens the popup on a typed character', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');

    assert.equal(harness.api.isOpen, true);
    assert.equal(harness.api.items.length, 3);
    assert.equal(harness.api.selectedIndex, 0);
});

test('keeps the popup closed after a paste', async () => {
    const harness = mount();

    await type(harness, '$cooki');

    assert.equal(harness.api.isOpen, false);
});

test('closes the popup on whitespace', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');
    await type(harness, '$cooki ');

    assert.equal(harness.api.isOpen, false);
});

test('moves the highlight with the arrows and wraps it', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');

    const down = await press(harness, 'ArrowDown');

    assert.equal(harness.api.selectedIndex, 1);
    assert.equal(down.prevented, true);

    await press(harness, 'ArrowUp');
    await press(harness, 'ArrowUp');

    assert.equal(harness.api.selectedIndex, 2);
});

test('picks the highlighted item with Enter and reopens the popup for the next part', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');
    await press(harness, 'ArrowDown');

    const enter = await press(harness, 'Enter');

    assert.equal(enter.prevented, true);
    assert.deepEqual(harness.changes.at(-1), '$cookie=');
    assert.equal(harness.api.isOpen, true);
});

test('closes the popup after a pick that leaves nothing to complete', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');
    await press(harness, 'Enter');

    assert.deepEqual(harness.changes.at(-1), '$cookie');
    assert.equal(harness.api.isOpen, false);
    assert.equal(harness.input.selectionStart, '$cookie'.length);
});

test('does not pick again on the auto-repeat of the picking Enter', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');
    await press(harness, 'ArrowDown');
    await press(harness, 'Enter');

    assert.deepEqual(harness.changes.at(-1), '$cookie=');
    assert.equal(harness.api.isOpen, true);

    const repeat = await press(harness, 'Enter', { repeat: true });

    assert.equal(repeat.prevented, true);
    assert.equal(repeat.stopped, true);
    assert.deepEqual(harness.changes.at(-1), '$cookie=');
    assert.equal(harness.input.value, '$cookie=');
});

test('only closes the popup when the item equals the typed text', async () => {
    const harness = mount({ value: '$cooki' });

    await type(harness, '$cookie');
    await press(harness, 'Enter');

    assert.equal(harness.api.isOpen, false);
    // The typed value is the only change: the pick inserted nothing.
    assert.deepEqual(harness.changes, ['$cookie']);
    assert.equal(harness.input.selectionStart, '$cookie'.length);
});

test('closes the popup on Escape', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');

    const escape = await press(harness, 'Escape');

    assert.equal(harness.api.isOpen, false);
    assert.equal(escape.prevented, true);
    assert.equal(escape.stopped, true);
});

test('swallows the keyup of the Escape it consumed', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');
    await press(harness, 'Escape');

    // The page navigates on `keyup`, so the release of the consumed key must not reach it.
    const release = key('Escape');

    harness.api.handleKeyUp(release.event);

    assert.equal(release.state.stopped, true);
    assert.equal(release.state.prevented, true);

    const nextRelease = key('Escape');

    harness.api.handleKeyUp(nextRelease.event);

    assert.equal(nextRelease.state.stopped, false);
});

test('leaves the keyup of an Escape it did not consume to the page', async () => {
    const harness = mount({ value: '$cook' });

    const release = key('Escape');

    harness.api.handleKeyUp(release.event);

    assert.equal(release.state.stopped, false);
    assert.equal(release.state.prevented, false);
});

test('leaves a modified Enter to the field', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');

    const enter = await press(harness, 'Enter', { shiftKey: true });

    assert.equal(harness.api.isOpen, false);
    assert.deepEqual(harness.changes, ['$cooki']);
    assert.equal(enter.prevented, false);
});

test('does nothing when the caret left the completion range', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');
    harness.input.setSelectionRange(0, 0);

    const down = await press(harness, 'ArrowDown');

    assert.equal(harness.api.isOpen, false);
    assert.equal(down.prevented, false);
});

test('closes the popup when the caret moves with an arrow', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');
    await press(harness, 'ArrowLeft');

    assert.equal(harness.api.isOpen, false);
});

test('closes the popup when the caret moves without a key', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');
    // The selection listener lives in an effect, which Preact flushes after a frame.
    await new Promise((resolve) => {
        setTimeout(resolve, 80);
    });

    harness.input.setSelectionRange(0, 0);
    // jsdom does not report a `setSelectionRange` press; the event stands for a click or Home.
    document.dispatchEvent(new window.Event('selectionchange'));
    await flush();

    assert.equal(harness.api.isOpen, false);
});

test('leaves the keys of an IME composition to the IME', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');
    // The composition listeners live in an effect, which Preact flushes after a frame.
    await new Promise((resolve) => {
        setTimeout(resolve, 80);
    });

    harness.input.dispatchEvent(new window.Event('compositionstart'));

    const enter = await press(harness, 'Enter');

    assert.equal(harness.api.isOpen, false);
    // The IME commits on Enter, so only the propagation is stopped.
    assert.equal(enter.prevented, false);
    assert.equal(enter.stopped, true);
    assert.deepEqual(harness.changes, ['$cooki']);

    const enterRelease = key('Enter');
    harness.api.handleKeyUp(enterRelease.event);

    assert.equal(enterRelease.state.stopped, true);
    assert.equal(enterRelease.state.prevented, true);

    // Escape cancels the composition itself, so only the page must not see it.
    const escape = await press(harness, 'Escape');

    assert.equal(escape.stopped, true);
    assert.equal(escape.prevented, false);
});

test('does nothing while the completion is off', async () => {
    const harness = mount({ value: '$cook', isEnabled: false });

    await type(harness, '$cooki');

    const down = await press(harness, 'ArrowDown');

    assert.equal(harness.api.isOpen, false);
    assert.equal(down.prevented, false);
});

test('reopens after the form closes the popup on blur or clear', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');
    harness.api.close();
    await flush();

    assert.equal(harness.api.isOpen, false);

    await type(harness, '$cooki$');

    assert.equal(harness.api.isOpen, true);
});

test('picks the item the pointer chooses', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');
    harness.api.pick(1);
    await flush();

    assert.deepEqual(harness.changes.at(-1), '$cookie=');
    assert.equal(harness.input.value, '$cookie=');
    assert.equal(harness.input.selectionStart, '$cookie='.length);
});

test('closes the popup when the text is selected', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');
    // The selection listener lives in an effect, which Preact flushes after a frame.
    await new Promise((resolve) => {
        setTimeout(resolve, 80);
    });

    harness.input.setSelectionRange(0, 5);
    document.dispatchEvent(new window.Event('selectionchange'));
    await flush();

    assert.equal(harness.api.isOpen, false);
});

/**
 * Wires the hook to the field's DOM events, the way `Input` does, and counts
 * the Enter keyups that reach the document — the page saves on them.
 *
 * @param harness Mounted field.
 * @returns Counter of the Enter keyups that reached the document.
 */
function trackPageEnter(harness: Harness): { presses: number } {
    const page = { presses: 0 };

    harness.input.addEventListener('keydown', (event) => harness.api.handleKeyDown(event));
    harness.input.addEventListener('keyup', (event) => harness.api.handleKeyUp(event));

    const handlePageKeyUp = (event: KeyboardEvent) => {
        if (event.code === 'Enter') {
            page.presses += 1;
        }
    };
    document.addEventListener('keyup', handlePageKeyUp);
    onTestFinished(() => document.removeEventListener('keyup', handlePageKeyUp));

    return page;
}

/**
 * Sends one key event through the field's DOM listeners.
 *
 * @param harness Mounted field.
 * @param type Event type, `keydown` or `keyup`.
 * @param code `KeyboardEvent.code` of the key.
 * @param repeat Whether the event is an auto-repeat of a held key.
 */
function dispatchKey(harness: Harness, type: 'keydown' | 'keyup', code: string, repeat = false): void {
    const init: KeyboardEventInit = { code, key: code, bubbles: true, cancelable: true, repeat };
    harness.input.dispatchEvent(new window.KeyboardEvent(type, init));
}

/**
 * Presses and releases a key through the field's DOM listeners.
 *
 * @param harness Mounted field.
 * @param code `KeyboardEvent.code` of the key.
 */
function pressDom(harness: Harness, code: string): void {
    dispatchKey(harness, 'keydown', code);
    dispatchKey(harness, 'keyup', code);
}

test('swallows the keyup of the Enter it consumed', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');
    await press(harness, 'Enter');

    const release = key('Enter');
    harness.api.handleKeyUp(release.event);

    assert.equal(release.state.stopped, true);
    assert.equal(release.state.prevented, true);

    const nextRelease = key('Enter');
    harness.api.handleKeyUp(nextRelease.event);

    assert.equal(nextRelease.state.stopped, false);
});

test('keeps the pressing Enter away from the page save handler', async () => {
    const harness = mount({ value: '$cook' });
    const page = trackPageEnter(harness);

    await type(harness, '$cooki');
    pressDom(harness, 'Enter');
    await flush();

    assert.deepEqual(harness.changes.at(-1), '$cookie');
    assert.equal(page.presses, 0);
});

test('leaves the Enter it did not consume to the page', async () => {
    const harness = mount();
    const page = trackPageEnter(harness);

    pressDom(harness, 'Enter');
    await flush();

    assert.equal(page.presses, 1);
});

test('drops a stale swallow when the same key is pressed again', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');
    // The consumed Escape never got its keyup, so a fresh Escape must not inherit the swallow.
    await press(harness, 'Escape');
    await press(harness, 'Escape');

    const release = key('Escape');
    harness.api.handleKeyUp(release.event);

    assert.equal(release.state.stopped, false);
});

test('keeps the swallow of a held Enter when another key is pressed', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');
    await press(harness, 'ArrowDown');
    await press(harness, 'Enter');
    // The pick reopened the popup and the key is still held: the next key must not disarm its keyup.
    await press(harness, 'ArrowDown');

    const release = key('Enter');
    harness.api.handleKeyUp(release.event);

    assert.equal(release.state.stopped, true);
    assert.equal(release.state.prevented, true);
});

test('keeps the swallow through the auto-repeat of the pending key', async () => {
    const harness = mount({ value: '$cook' });

    await type(harness, '$cooki');
    await press(harness, 'Enter');
    // A held key repeats before its single keyup, which must still be swallowed.
    await press(harness, 'Enter', { repeat: true });

    const release = key('Enter');
    harness.api.handleKeyUp(release.event);

    assert.equal(release.state.stopped, true);
});

test('keeps the keyup of a held Enter away from the page save handler', async () => {
    const harness = mount({ value: '$cook' });
    const page = trackPageEnter(harness);

    await type(harness, '$cooki');
    dispatchKey(harness, 'keydown', 'Enter');
    await flush();
    dispatchKey(harness, 'keydown', 'Enter', true);
    dispatchKey(harness, 'keyup', 'Enter');
    await flush();

    assert.deepEqual(harness.changes.at(-1), '$cookie');
    assert.equal(page.presses, 0);
});
