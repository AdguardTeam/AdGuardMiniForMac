// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import { test, onTestFinished } from 'vitest';

import { CustomRule } from '@adg/rules-builder';
import { render } from 'preact';
import { useState } from 'preact/hooks';

import { CustomRuleForm } from 'Modules/settings/components/UserRule/forms/CustomForm';

import type { FormErrors } from 'Modules/settings/components/UserRule/forms/errors';

// jsdom has no layout, so the popup's `scrollIntoView` call needs a stub.
window.Element.prototype.scrollIntoView = () => {};

/** Keys the page acts on, counted as `useEnter`/`useEscape` would receive them. */
type PageKeys = { enter: number; escape: number };

type Harness = {
    /** The native field `Input` renders. */
    field: HTMLInputElement;
    /** Enter and Escape keyups that reached the document. */
    page: PageKeys;
    /** Rule text the form holds, read from the form's own model. */
    ruleText(): string;
    /** The popup, while the form renders one. */
    listbox(): Element | null;
    /** The clear button of the field. */
    clearButton(): Element | null;
};

/**
 * Lets Preact flush the state updates the handlers scheduled.
 *
 * @returns A promise resolved after the pending updates run.
 */
function flush(): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(resolve, 0);
    });
}

/**
 * Renders the form the way `UserRule` does and counts the Enter and Escape
 * keyups that reach the document, standing in for `useEnter` and `useEscape`.
 *
 * @returns The field, the popup lookups and the page-level counters.
 */
function mountForm(): Harness {
    const page: PageKeys = { enter: 0, escape: 0 };
    let ruleText = '';

    /** Page state the real `UserRule` keeps for the open form. */
    function HarnessComponent() {
        const [rule, setRule] = useState(() => ({ rule: CustomRule.fromRule('') }));
        const [errors, setErrors] = useState<FormErrors>({});

        ruleText = rule.rule.getRule();

        return (
            <CustomRuleForm
                errors={errors}
                locale="en"
                rule={rule}
                setErrors={setErrors}
                setRule={setRule}
            />
        );
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    render(<HarnessComponent />, container);

    const field = container.querySelector('input');
    assert.ok(field);

    const handlePageKeyUp = (event: KeyboardEvent) => {
        if (event.code === 'Enter') {
            page.enter += 1;
        }
        if (event.code === 'Escape') {
            page.escape += 1;
        }
    };
    document.addEventListener('keyup', handlePageKeyUp);

    onTestFinished(() => {
        document.removeEventListener('keyup', handlePageKeyUp);
        render(null, container);
        container.remove();
    });

    return {
        field,
        page,
        ruleText: () => ruleText,
        listbox: () => container.querySelector('[role="listbox"]'),
        clearButton: () => container.querySelector('[aria-label="clear"]'),
    };
}

/**
 * Types text into the field the way the browser reports typing, character by
 * character so the popup sees typed input rather than a paste.
 *
 * @param harness Mounted form.
 * @param value Text the field holds after the typing.
 */
async function typeText(harness: Harness, value: string): Promise<void> {
    for (let end = 1; end <= value.length; end += 1) {
        const typed = value.slice(0, end);
        harness.field.value = typed;
        harness.field.setSelectionRange(typed.length, typed.length);
        harness.field.dispatchEvent(new window.Event('input', { bubbles: true }));
        await flush();
    }
}

/**
 * Sends one key event to the field.
 *
 * @param harness Mounted form.
 * @param type Event type, `keydown` or `keyup`.
 * @param code `KeyboardEvent.code` of the key.
 * @param repeat Whether the event is an auto-repeat of a held key.
 */
function dispatchKey(harness: Harness, type: 'keydown' | 'keyup', code: string, repeat = false): void {
    const init: KeyboardEventInit = { code, key: code, bubbles: true, cancelable: true, repeat };
    harness.field.dispatchEvent(new window.KeyboardEvent(type, init));
}

/**
 * Presses and releases a key on the field.
 *
 * @param harness Mounted form.
 * @param code `KeyboardEvent.code` of the key.
 */
function pressKey(harness: Harness, code: string): void {
    dispatchKey(harness, 'keydown', code);
    dispatchKey(harness, 'keyup', code);
}

test('opens the popup of the field on a typed character', async () => {
    const harness = mountForm();

    await typeText(harness, '$cooki');

    const listbox = harness.listbox();
    assert.ok(listbox, 'the listbox is rendered');
    assert.equal(listbox.querySelectorAll('[role="option"]').length, 3);
    assert.equal(harness.field.getAttribute('aria-expanded'), 'true');
    assert.equal(harness.field.getAttribute('aria-controls'), 'customRule-listbox');
});

test('keeps the Enter that picks an item away from the page save', async () => {
    const harness = mountForm();

    await typeText(harness, '$cooki');
    pressKey(harness, 'Enter');
    await flush();

    assert.equal(harness.field.value, '$cookie');
    assert.equal(harness.ruleText(), '$cookie');
    assert.deepEqual(harness.page, { enter: 0, escape: 0 });
});

test('keeps the Escape that closes the popup away from the page navigation', async () => {
    const harness = mountForm();

    await typeText(harness, '$cooki');
    pressKey(harness, 'Escape');
    await flush();

    assert.equal(harness.listbox(), null);
    assert.deepEqual(harness.page, { enter: 0, escape: 0 });
});

test('leaves the Enter of a field without a popup to the page, which saves', async () => {
    const harness = mountForm();

    pressKey(harness, 'Enter');
    await flush();

    assert.deepEqual(harness.page, { enter: 1, escape: 0 });
});

test('keeps the Enter that commits an IME composition away from the page save', async () => {
    const harness = mountForm();

    await typeText(harness, '$cooki');
    // The composition listeners live in an effect, which Preact flushes after a frame.
    await new Promise((resolve) => {
        setTimeout(resolve, 80);
    });
    harness.field.dispatchEvent(new window.Event('compositionstart'));

    pressKey(harness, 'Enter');
    await flush();

    assert.deepEqual(harness.page, { enter: 0, escape: 0 });
});

test('keeps a held Enter from picking twice after a pick reopened the popup', async () => {
    const harness = mountForm();

    await typeText(harness, '$cooki');
    dispatchKey(harness, 'keydown', 'ArrowDown');
    // The highlight is state, so the pick below must see the update it scheduled.
    await flush();
    // The key is still held: its single keyup comes on release only.
    dispatchKey(harness, 'keydown', 'Enter');
    await flush();

    assert.equal(harness.field.value, '$cookie=');
    assert.ok(harness.listbox(), 'the pick reopened the popup');

    dispatchKey(harness, 'keydown', 'Enter', true);
    await flush();

    assert.equal(harness.field.value, '$cookie=', 'the repeat did not pick again');

    dispatchKey(harness, 'keyup', 'Enter');
    await flush();

    assert.equal(harness.ruleText(), '$cookie=');
    assert.deepEqual(harness.page, { enter: 0, escape: 0 });
});

test('keeps the release of a held Enter away from the page after another key', async () => {
    const harness = mountForm();

    await typeText(harness, '$cooki');
    dispatchKey(harness, 'keydown', 'ArrowDown');
    await flush();
    // The pick reopens the popup while the key is still held.
    dispatchKey(harness, 'keydown', 'Enter');
    await flush();

    assert.ok(harness.listbox(), 'the pick reopened the popup');

    // Another key pressed during the hold must not disarm the pending keyup.
    dispatchKey(harness, 'keydown', 'ArrowDown');
    await flush();
    dispatchKey(harness, 'keyup', 'Enter');
    await flush();

    assert.deepEqual(harness.page, { enter: 0, escape: 0 });
});

test('clears the field and closes the popup with the clear button', async () => {
    const harness = mountForm();

    await typeText(harness, '$cooki');
    const clearButton = harness.clearButton();
    assert.ok(clearButton, 'the clear button is rendered');

    (clearButton as HTMLElement).click();
    await flush();

    assert.equal(harness.field.value, '');
    assert.equal(harness.ruleText(), '');
    assert.equal(harness.listbox(), null);
});
