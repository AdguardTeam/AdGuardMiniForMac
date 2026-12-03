// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import { test, onTestFinished } from 'vitest';

import { rulesAutocompletion, toggleAutocompletion } from '@adg/adguard-rules-autocomplete/adapters/codemirror6';
import { EditorState, Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';

/** Chord the editor binds to `toggleAutocompletion` (see `Editor.tsx`). */
const TOGGLE_CHORD: KeyboardEventInit = { key: ' ', code: 'Space', metaKey: true, shiftKey: true };

/**
 * Mounts an editor with rule autocompletion and the host toggle chord, the
 * composition `Editor.tsx` builds.
 *
 * @param enabled Initial autocompletion state the host reports.
 * @returns The mounted view, the toggle command and the host state it flips.
 */
function mountEditor(enabled = true) {
    const host = { enabled };
    const toggles: boolean[] = [];
    const toggle = toggleAutocompletion({
        isEnabled: () => host.enabled,
        onToggle: (next: boolean) => {
            host.enabled = next;
            toggles.push(next);
        },
    });

    const parent = document.createElement('div');
    document.body.appendChild(parent);

    const view = new EditorView({
        state: EditorState.create({
            extensions: [
                rulesAutocompletion({ getLocale: () => 'en', isEnabled: () => host.enabled }),
                Prec.highest(keymap.of([{ key: 'Cmd-Shift-Space', run: toggle }])),
            ],
        }),
        parent,
    });
    // A failed assertion skips the rest of the test, so teardown cannot live at its end.
    onTestFinished(() => {
        view.destroy();
        parent.remove();
    });

    return {
        view,
        toggle,
        toggles,
        isEnabled: () => host.enabled,
    };
}

/**
 * Types text at the end of the document the way the view reports user input.
 *
 * @param view The editor view.
 * @param text The typed text.
 */
function type(view: EditorView, text: string): void {
    const from = view.state.doc.length;
    view.dispatch({
        changes: { from, insert: text },
        selection: { anchor: from + text.length },
        userEvent: 'input.type',
    });
}

/**
 * Dispatches a keydown event the way a browser would deliver it.
 *
 * @param view The editor view.
 * @param init The key event init.
 * @returns The dispatched event.
 */
function pressKey(view: EditorView, init: KeyboardEventInit): KeyboardEvent {
    const event = new window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
    view.contentDOM.dispatchEvent(event);
    return event;
}

/**
 * Waits for the popup to reach the requested presence, since the completion
 * source resolves asynchronously.
 *
 * @param view The editor view.
 * @param present Whether the popup is expected to be rendered.
 * @returns The popup when it is rendered, else `null`.
 */
async function waitForPopup(view: EditorView, present = true): Promise<Element | null> {
    for (let attempt = 0; attempt < 20; attempt += 1) {
        const popup = view.dom.querySelector('.cm-tooltip');

        if ((popup !== null) === present) {
            return popup;
        }

        await new Promise((resolve) => setTimeout(resolve, 5));
    }

    return view.dom.querySelector('.cm-tooltip');
}

test('typing a rule prefix renders the popup with the matching rule', async () => {
    const { view } = mountEditor();

    type(view, '$cooki');

    const popup = await waitForPopup(view);
    assert.ok(popup, 'the popup is rendered');
    assert.ok(popup.textContent?.includes('cookie'), 'the popup suggests the cookie rule name');
});

test('the toggle command closes the open popup and opens it again', async () => {
    const { view, toggle, toggles, isEnabled } = mountEditor();

    type(view, '$cooki');
    assert.ok(await waitForPopup(view), 'the popup opens on typing');

    assert.equal(toggle(view), true);
    assert.deepEqual(toggles, [false], 'the host state is flipped off');
    assert.equal(isEnabled(), false);
    assert.equal(await waitForPopup(view, false), null, 'the popup is closed');

    assert.equal(toggle(view), true);
    assert.deepEqual(toggles, [false, true], 'the host state is flipped back on');
    assert.ok(await waitForPopup(view, true), 'the popup is opened again');
});

test('Cmd-Shift-Space reaches the toggle instead of the library keymap', async () => {
    const { view, toggles } = mountEditor();

    type(view, '$cooki');
    assert.ok(await waitForPopup(view), 'the popup opens on typing');

    const event = pressKey(view, TOGGLE_CHORD);
    assert.equal(event.defaultPrevented, true, 'a command handles the chord');
    assert.deepEqual(toggles, [false], 'the chord flips autocompletion off');
    assert.equal(await waitForPopup(view, false), null, 'the chord closes the popup');

    pressKey(view, TOGGLE_CHORD);
    assert.deepEqual(toggles, [false, true], 'the chord flips autocompletion back on');
    assert.ok(await waitForPopup(view, true), 'the chord opens the popup again');
});
