// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

/*
 * Vitest stub for the package textarea adapter: its `dist` is bundler-only, so the grammar stays out of these tests.
 */

import type { Candidate, PreviewSegment } from '@adg/adguard-rules-autocomplete';

/** Popup item, shaped as the package builds it. */
export type TextareaCompletionItem = {
    /** Candidate the item inserts. */
    candidate: Candidate;
    /** Preview of the candidate as rule segments. */
    preview: PreviewSegment[];
    /** Description of the candidate. */
    description: string | undefined;
};

/** Popup items with the range a picked item replaces. */
export type TextareaSuggestion = {
    /** Popup items in the order to show. */
    items: TextareaCompletionItem[];
    /** Start offset of the range a picked item replaces. */
    from: number;
    /** End offset of the range a picked item replaces. */
    to: number;
};

/** Text after a picked item is inserted, with the new caret offset. */
export type AppliedCandidate = {
    /** Text with the candidate inserted. */
    value: string;
    /** Caret offset after the insertion. */
    caret: number;
};

const SUGGESTIONS = ['cookie', 'cookie=', 'cooki'];

/**
 * Text a candidate inserts.
 *
 * @param candidate Candidate built by the stub.
 */
function candidateText(candidate: Candidate): string {
    return candidate.parts.map(({ text }) => text).join('');
}

/**
 * Tells whether a caret sits right after a non-whitespace character.
 *
 * @param value Text of the field.
 * @param caret Caret offset in it.
 */
export function isTriggerCaret(value: string, caret: number): boolean {
    const previous = value[caret - 1];

    return previous !== undefined && !/\s/.test(previous);
}

/**
 * Items for the word right before the caret.
 *
 * @param value Text of the field.
 * @param caret Caret offset in it.
 * @param locale Locale of the descriptions; the stub ignores it.
 */
export function suggestAtCaret(value: string, caret: number, locale: string): TextareaSuggestion {
    void locale;
    const word = /[A-Za-z]*$/.exec(value.slice(0, caret))?.[0] ?? '';

    return {
        items: SUGGESTIONS.map((text) => ({
            candidate: { parts: [{ kind: 'modifierName', text }] },
            preview: [{ text, style: 'keyword', isBold: true }],
            description: `Description of ${text}`,
        })),
        from: caret - word.length,
        to: caret,
    };
}

/**
 * Text with the candidate in place of the range.
 *
 * @param value Text of the field.
 * @param from Start of the replaced range.
 * @param to End of the replaced range.
 * @param candidate Picked candidate.
 */
export function applyCandidate(
    value: string,
    from: number,
    to: number,
    candidate: Candidate,
): AppliedCandidate {
    const text = candidateText(candidate);

    return {
        value: value.slice(0, from) + text + value.slice(to),
        caret: from + text.length,
    };
}

/**
 * Whether another part can be completed at the caret; the stub answers for a candidate ending with `=`.
 * @param value Text of the field.
 * @param caret Caret offset in it.
 */
export function hasNextPartHints(value: string, caret: number): boolean {
    return value.slice(0, caret).endsWith('=');
}
