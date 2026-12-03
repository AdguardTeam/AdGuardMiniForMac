// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import {
    applyCandidate,
    hasNextPartHints,
    isTriggerCaret,
    suggestAtCaret,
} from '@adg/adguard-rules-autocomplete/adapters/textarea';
import { KEYBOARD_CODES } from '@adg/webview-utils-kit';
import { useEffect, useRef, useState } from 'preact/hooks';

import type { TextareaCompletionItem } from '@adg/adguard-rules-autocomplete/adapters/textarea';
import type { RefObject } from 'preact';

// The kit's `KEYBOARD_CODES` has no arrow keys.
const ARROW_UP = 'ArrowUp';
const ARROW_DOWN = 'ArrowDown';
const ARROW_LEFT = 'ArrowLeft';
const ARROW_RIGHT = 'ArrowRight';

/** Shown popup: the items, the replaced range, the caret it was opened at and the highlighted item. */
type OpenedCompletion = {
    items: TextareaCompletionItem[];
    from: number;
    to: number;
    /** Caret the range belongs to; a moved caret makes it stale. */
    caret: number;
    selectedIndex: number;
};

export type UseRuleAutocompletionOptions = {
    /** The field the popup completes, read for the value and the caret. */
    inputRef: RefObject<HTMLInputElement>;
    /** Current value of the field. */
    value: string;
    /** Locale of the item descriptions and of `suggestAtCaret`. */
    locale: string;
    /** False turns the popup off; a plain field keeps the default. */
    isEnabled?: boolean;
    onChange(value: string): void;
};

export type RuleAutocompletion = {
    items: TextareaCompletionItem[];
    selectedIndex: number;
    isOpen: boolean;
    /** Handles a new field value: opens or refilters the popup. */
    handleChange(value: string): void;
    /** Handles keys the popup needs; the rest reach the field. */
    handleKeyDown(event: KeyboardEvent): void;
    /** Swallows the keyup of a key the popup consumed, which the page would act on. */
    handleKeyUp(event: KeyboardEvent): void;
    /** Closes the popup, e.g. on blur or on a press in the field. */
    close(): void;
    select(index: number): void;
    pick(index: number): void;
};

/**
 * Counts the characters a change inserted, so a typed character is told from a paste or a deletion.
 * @param prev Text before the change.
 * @param next Text after the change.
 * @returns Length of the inserted part; 0 for a deletion.
 */
function countInserted(prev: string, next: string): number {
    const maxCommon = Math.min(prev.length, next.length);
    let prefix = 0;
    while (prefix < maxCommon && prev[prefix] === next[prefix]) {
        prefix += 1;
    }
    let suffix = 0;
    while (suffix < maxCommon - prefix && prev[prev.length - 1 - suffix] === next[next.length - 1 - suffix]) {
        suffix += 1;
    }

    return next.length - prefix - suffix;
}

/**
 * Rule autocompletion of the custom rule field: the popup opens on a typed non-whitespace character.
 * It owns its state instead of `useOverlay`, because focus never leaves the field.
 * @param options Field, its value and locale, the enabled flag and the value change handler.
 * @returns Popup state and the handlers to wire to the field and the popup.
 */
export function useRuleAutocompletion({
    inputRef,
    value,
    locale,
    isEnabled = true,
    onChange,
}: UseRuleAutocompletionOptions): RuleAutocompletion {
    const [opened, setOpened] = useState<OpenedCompletion | null>(null);
    // An IME composition owns its keys, its Enter included.
    const isComposingRef = useRef<boolean>(false);
    // The page saves on Enter and goes back on Escape, both on `keyup`, so the keydown alone cannot keep them away.
    const keyupToSwallowRef = useRef<string | null>(null);
    const prevValueRef = useRef<string>(value);
    prevValueRef.current = value;
    const openedCaretRef = useRef<number | null>(null);
    openedCaretRef.current = opened?.caret ?? null;

    const close = () => {
        // Also ends a composition left without `compositionend`, e.g. on blur.
        isComposingRef.current = false;
        setOpened(null);
    };

    useEffect(() => {
        const { current: input } = inputRef;
        if (!input) {
            return undefined;
        }
        const handleCompositionStart = () => {
            isComposingRef.current = true;
            setOpened(null);
        };
        const handleCompositionEnd = () => {
            isComposingRef.current = false;
        };

        input.addEventListener('compositionstart', handleCompositionStart);
        input.addEventListener('compositionend', handleCompositionEnd);

        return () => {
            input.removeEventListener('compositionstart', handleCompositionStart);
            input.removeEventListener('compositionend', handleCompositionEnd);
        };
    }, [inputRef]);

    // A press, Home/End or an arrow moves the caret after the key does, so the selection is watched.
    useEffect(() => {
        const { current: input } = inputRef;
        if (input === null) {
            return undefined;
        }
        const handleSelectionChange = () => {
            const caret = openedCaretRef.current;
            if (caret === null) {
                return;
            }
            if (input.selectionStart !== caret || input.selectionEnd !== caret) {
                setOpened(null);
            }
        };

        document.addEventListener('selectionchange', handleSelectionChange);

        return () => document.removeEventListener('selectionchange', handleSelectionChange);
    }, [inputRef]);

    const open = (text: string, caret: number) => {
        if (!isEnabled || !isTriggerCaret(text, caret)) {
            setOpened(null);
            return;
        }

        const { items, from, to } = suggestAtCaret(text, caret, locale);

        setOpened(items.length > 0 ? { items, from, to, caret, selectedIndex: 0 } : null);
    };

    const handleChange = (newValue: string) => {
        const prevValue = prevValueRef.current;
        prevValueRef.current = newValue;
        onChange(newValue);

        const { current: input } = inputRef;
        if (!input || isComposingRef.current) {
            return;
        }
        // A single typed character, also over a selection, opens the popup; a paste only refilters.
        const isTyped = countInserted(prevValue, newValue) === 1;
        if (opened !== null || isTyped) {
            open(newValue, input.selectionStart ?? 0);
        }
    };

    const select = (index: number) => {
        setOpened((current) => (current === null ? null : { ...current, selectedIndex: index }));
    };

    const pick = (index: number) => {
        const { current: input } = inputRef;
        const item = opened?.items[index];
        if (!input || !opened || !item) {
            return;
        }
        if (input.selectionStart !== opened.caret || input.selectionEnd !== opened.caret) {
            close();
            return;
        }

        const applied = applyCandidate(input.value, opened.from, opened.to, item.candidate);
        // An item equal to the typed text only closes the popup.
        if (applied.value === input.value) {
            close();
            return;
        }

        // The popup goes first, so it never stays open if a DOM call below fails.
        if (hasNextPartHints(applied.value, applied.caret)) {
            open(applied.value, applied.caret);
        } else {
            setOpened(null);
        }

        // The DOM value is written before the change, so the controlled `value` keeps the caret.
        input.value = applied.value;
        prevValueRef.current = applied.value;
        onChange(applied.value);
        input.focus();
        input.setSelectionRange(applied.caret, applied.caret);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
        // A fresh press of the swallowed key supersedes a keyup that never arrived; any other key keeps the swallow.
        if (!event.repeat && event.code === keyupToSwallowRef.current) {
            keyupToSwallowRef.current = null;
        }
        if (!isEnabled) {
            return;
        }
        // Escape cancels the composition and Enter commits it; the page acts on both `keyup`s.
        if (isComposingRef.current) {
            if (event.code === KEYBOARD_CODES.escape || event.code === KEYBOARD_CODES.enter) {
                event.stopPropagation();
                keyupToSwallowRef.current = event.code;
            }
            return;
        }
        if (opened === null) {
            return;
        }

        const { current: input } = inputRef;
        const isAtOpenedCaret = input !== null
            && input.selectionStart === opened.caret
            && input.selectionEnd === opened.caret;
        // The key then acts as in a plain field, e.g. Enter submits or breaks a line.
        if (!isAtOpenedCaret) {
            if (event.code === KEYBOARD_CODES.escape) {
                event.preventDefault();
                event.stopPropagation();
                keyupToSwallowRef.current = event.code;
            }
            close();
            return;
        }

        // A held key must not pick twice: the first press already inserted its item.
        if (event.repeat && event.code === KEYBOARD_CODES.enter) {
            event.preventDefault();
            event.stopPropagation();
            return;
        }

        const isNavigation = event.code === ARROW_DOWN
            || event.code === ARROW_UP
            || event.code === KEYBOARD_CODES.enter;
        // With a modifier the key keeps its field meaning, e.g. Shift+Arrow selects.
        if (isNavigation && (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey)) {
            close();
            return;
        }

        const { items, selectedIndex } = opened;
        switch (event.code) {
            case ARROW_DOWN:
            case ARROW_UP: {
                event.preventDefault();
                event.stopPropagation();
                const step = event.code === ARROW_DOWN ? 1 : -1;
                select((selectedIndex + step + items.length) % items.length);
                break;
            }
            // Tab stays form navigation; the popup closes on blur.
            case KEYBOARD_CODES.enter:
                event.preventDefault();
                event.stopPropagation();
                keyupToSwallowRef.current = event.code;
                pick(selectedIndex);
                break;
            case KEYBOARD_CODES.escape:
                event.preventDefault();
                event.stopPropagation();
                keyupToSwallowRef.current = event.code;
                close();
                break;
            case ARROW_LEFT:
            case ARROW_RIGHT:
                // The caret leaves the completed part; the popup reopens on the next typed character.
                close();
                break;
            default:
                break;
        }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
        if (event.code !== keyupToSwallowRef.current) {
            return;
        }
        keyupToSwallowRef.current = null;
        event.preventDefault();
        event.stopPropagation();
    };

    return {
        items: opened?.items ?? [],
        selectedIndex: opened?.selectedIndex ?? 0,
        isOpen: opened !== null,
        handleChange,
        handleKeyDown,
        handleKeyUp,
        close,
        select,
        pick,
    };
}
