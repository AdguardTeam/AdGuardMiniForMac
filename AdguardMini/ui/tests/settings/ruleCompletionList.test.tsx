// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import { test, onTestFinished } from 'vitest';

import { render } from 'preact';

import {
    RuleCompletionList,
} from 'Modules/settings/components/UserRule/forms/RuleCompletion/RuleCompletionList';

import type { TextareaCompletionItem } from '@adg/adguard-rules-autocomplete/adapters/textarea';
import type { ComponentChild } from 'preact';

// jsdom has no layout, so the popup's `scrollIntoView` call needs a stub.
window.Element.prototype.scrollIntoView = () => {};

/**
 * Item with a preview in the rule, an optional description and the given extras.
 *
 * @param preview Segments of the preview, as the package builds them.
 * @param description Description shown after the preview.
 * @param extras Candidate fields the default candidate does not carry.
 */
function item(
    preview: TextareaCompletionItem['preview'],
    description?: string,
    extras: Partial<TextareaCompletionItem['candidate']> = {},
): TextareaCompletionItem {
    return {
        candidate: { parts: [], ...extras },
        preview,
        description,
    };
}

/**
 * Renders the popup into a fresh container and registers the teardown.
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

const items = [
    item([{ text: '$', style: 'operator', isBold: false }, { text: 'cookie', style: null, isBold: true }], 'Blocks cookies'),
    item([{ text: '$', style: 'operator', isBold: false }, { text: 'cooki', style: null, isBold: true }]),
];

test('RuleCompletionList exposes the listbox and its rows', () => {
    const container = mount(
        <RuleCompletionList id="rule-list" items={items} selectedIndex={0} onPick={() => {}} onSelect={() => {}} />,
    );
    const list = container.querySelector('[role="listbox"]');

    assert.ok(list);
    assert.equal(list.id, 'rule-list');
    assert.equal(list.getAttribute('tabindex'), '-1');

    const rows = container.querySelectorAll('[role="option"]');

    assert.equal(rows.length, 2);
    assert.equal(rows[0].id, 'rule-list-option-0');
    assert.equal(rows[1].id, 'rule-list-option-1');
    assert.equal(rows[0].getAttribute('aria-selected'), 'true');
    assert.equal(rows[1].getAttribute('aria-selected'), 'false');
});

test('RuleCompletionList renders the preview, the other names and the description', () => {
    const container = mount(
        <RuleCompletionList
            id="rule-list"
            items={[item([{ text: 'cooki', style: null, isBold: true }], 'Blocks cookies', { otherNames: ['3p'] })]}
            selectedIndex={0}
            onPick={() => {}}
            onSelect={() => {}}
        />,
    );
    const row = container.querySelector('[role="option"]');

    assert.ok(row);
    assert.equal(row.textContent, 'cooki 3pBlocks cookies');
});

test('RuleCompletionList styles the preview segments', () => {
    const deprecated = item(
        [{ text: '$', style: 'keyword', isBold: false }, { text: 'cooki', style: null, isBold: true }],
        undefined,
        { deprecated: true },
    );
    const container = mount(
        <RuleCompletionList
            id="rule-list"
            items={[deprecated]}
            selectedIndex={0}
            onPick={() => {}}
            onSelect={() => {}}
        />,
    );
    const row = container.querySelector('[role="option"]');

    assert.ok(row);
    assert.ok(row.querySelector('.RuleCompletionList_keyword'));
    assert.ok(row.querySelector('.RuleCompletionList_bold'));
    assert.ok(row.querySelector('.RuleCompletionList_deprecated'));
});

test('RuleCompletionList omits an empty description', () => {
    const container = mount(
        <RuleCompletionList
            id="rule-list"
            items={[item([{ text: 'cooki', style: null, isBold: true }])]}
            selectedIndex={0}
            onPick={() => {}}
            onSelect={() => {}}
        />,
    );
    const row = container.querySelector('[role="option"]');

    assert.ok(row);
    assert.equal(row.querySelector('.RuleCompletionList_description'), null);
});

test('RuleCompletionList follows the pointer', () => {
    const selected: number[] = [];
    const picked: number[] = [];
    const container = mount(
        <RuleCompletionList
            id="rule-list"
            items={items}
            selectedIndex={0}
            onPick={(index) => picked.push(index)}
            onSelect={(index) => selected.push(index)}
        />,
    );
    const rows = container.querySelectorAll('[role="option"]');

    rows[1].dispatchEvent(new window.MouseEvent('mouseenter'));
    rows[1].dispatchEvent(new window.MouseEvent('mousedown', { button: 0, bubbles: true }));
    // A secondary button neither picks nor moves the focus.
    rows[1].dispatchEvent(new window.MouseEvent('mousedown', { button: 2, bubbles: true }));

    assert.deepEqual(selected, [1]);
    assert.deepEqual(picked, [1]);
});
