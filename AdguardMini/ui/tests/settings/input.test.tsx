// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import { test, onTestFinished } from 'vitest';

import { render } from 'preact';
import { useRef } from 'preact/hooks';

// Importing the barrel types every component against this test's partial `UILib` mock.
import { Input } from 'Common/components/Input/Input';

import type { ComponentChild, RefObject } from 'preact';

/**
 * Renders the field into a fresh container and registers the teardown.
 *
 * @param node Element to render.
 */
function mount(node: ComponentChild): HTMLElement {
    const container = document.createElement('div');

    document.body.appendChild(container);
    render(node, container);

    onTestFinished(() => {
        render(null, container);
        container.remove();
    });

    return container;
}

test('Input renders a plain field without listbox semantics', () => {
    const container = mount(<Input id="rule" onChange={() => {}} />);
    const field = container.querySelector('input');

    assert.ok(field);
    assert.equal(field.getAttribute('role'), null);
    assert.equal(field.getAttribute('aria-expanded'), null);
    assert.equal(field.getAttribute('aria-autocomplete'), null);
    assert.equal(field.getAttribute('aria-controls'), null);
});

test('Input describes the popup it drives', () => {
    const container = mount(
        <Input
            id="rule"
            completionList={{ id: 'rule-list', isOpen: true, activeOptionId: 'rule-item-0' }}
            onChange={() => {}}
        />,
    );
    const field = container.querySelector('input');

    assert.ok(field);
    assert.equal(field.getAttribute('role'), 'combobox');
    assert.equal(field.getAttribute('aria-autocomplete'), 'list');
    assert.equal(field.getAttribute('aria-expanded'), 'true');
    assert.equal(field.getAttribute('aria-controls'), 'rule-list');
    assert.equal(field.getAttribute('aria-activedescendant'), 'rule-item-0');
});

test('Input reports a closed listbox as collapsed', () => {
    const container = mount(
        <Input
            id="rule"
            completionList={{ id: 'rule-list', isOpen: false }}
            onChange={() => {}}
        />,
    );
    const field = container.querySelector('input');

    assert.ok(field);
    assert.equal(field.getAttribute('aria-expanded'), 'false');
    assert.equal(field.getAttribute('aria-activedescendant'), null);
    // The listbox is unmounted while collapsed, so the reference would dangle.
    assert.equal(field.getAttribute('aria-controls'), null);
});

test('Input ignores the option id while the listbox is closed', () => {
    // The rows of a collapsed listbox are not rendered, so the id names nothing.
    const container = mount(
        <Input
            id="rule"
            completionList={{ id: 'rule-list', isOpen: false, activeOptionId: 'rule-item-0' }}
            onChange={() => {}}
        />,
    );
    const field = container.querySelector('input');

    assert.ok(field);
    assert.equal(field.getAttribute('aria-activedescendant'), null);
    assert.equal(field.getAttribute('aria-controls'), null);
});

test('Input forwards keys to the caller', () => {
    const pressed: string[] = [];
    const container = mount(
        <Input
            id="rule"
            onChange={() => {}}
            onKeyDown={(event) => pressed.push(event.key)}
        />,
    );
    const field = container.querySelector('input');

    assert.ok(field);
    field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowDown' }));

    assert.deepEqual(pressed, ['ArrowDown']);
});

test('Input hands its native field to the caller ref', () => {
    let exposed: RefObject<HTMLInputElement> | undefined;

    /** Wraps the field so the ref can be created inside a component, as a form does. */
    function Form() {
        const fieldRef = useRef<HTMLInputElement>(null);

        exposed = fieldRef;

        return <Input id="rule" inputRef={fieldRef} onChange={() => {}} />;
    }

    const container = mount(<Form />);
    const field = container.querySelector('input');

    assert.ok(field);
    assert.equal(exposed?.current, field);
});
