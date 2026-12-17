// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import { onTestFinished, test } from 'vitest';

import { render } from 'preact';

import { FrameContent } from 'Modules/tray/modules/stories/components/FrameContent/FrameContent';

test('primary and secondary story buttons keep distinct story styles', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    render(
        <FrameContent
            frame={{
                frameId: 'story1',
                title: 'Title',
                description: 'Description',
                buttons: [
                    { title: 'Primary', type: 'primary', nextFrameId: 'story2' },
                    { title: 'Learn more', type: 'secondary', nextFrameId: 'story2' },
                ],
            }}
            frameIdNavigation={() => {}}
            onClose={() => {}}
        />,
        container,
    );

    onTestFinished(() => {
        render(null, container);
        container.remove();
    });

    const buttons = container.querySelectorAll('button');
    assert.equal(buttons.length, 2, 'both buttons render');

    assert.match(buttons[0].className, /FrameContent_button\b/, 'the primary button uses the filled style');
    assert.equal(buttons[0].dataset.buttonType, 'submit', 'the primary button keeps the submit button type');

    assert.match(
        buttons[1].className,
        /FrameContent_buttonSecondary/,
        'the secondary button uses the transparent style',
    );
    assert.equal(buttons[1].dataset.buttonType, 'text', 'the secondary button renders as a text button');
});
