// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import { useEffect, useRef } from 'preact/hooks';

import s from './RuleCompletionList.module.pcss';

import type { TextareaCompletionItem } from '@adg/adguard-rules-autocomplete/adapters/textarea';

/** Token style of a preview segment, as the package names it. */
type TokenStyle = NonNullable<TextareaCompletionItem['preview'][number]['style']>;

export type RuleCompletionListProps = {
    /** Id of the listbox; the field references it through `aria-controls`. */
    id: string;
    items: TextareaCompletionItem[];
    selectedIndex: number;
    /** Called when the pointer enters a row, so the highlight follows it. */
    onSelect(index: number): void;
    /** Called on a click in a row; the caret position is the caller's business. */
    onPick(index: number): void;
};

/** Token colors of the rule syntax inside the preview, the same as the editor's. */
const TOKEN_CLASS: Record<TokenStyle, string> = {
    keyword: s.RuleCompletionList_keyword,
    string: s.RuleCompletionList_string,
    operator: s.RuleCompletionList_operator,
    def: s.RuleCompletionList_definition,
    comment: s.RuleCompletionList_comment,
};

/** Completion popup of the rule field: the preview with the bold candidate, its other names and description. */
export function RuleCompletionList({
    id,
    items,
    selectedIndex,
    onSelect,
    onPick,
}: RuleCompletionListProps) {
    const listRef = useRef<HTMLDivElement>(null);

    // `items` too: a refiltered list keeps the index 0 while it may be scrolled away from it.
    useEffect(() => {
        listRef.current?.children[selectedIndex]?.scrollIntoView({ block: 'nearest' });
    }, [items, selectedIndex]);

    return (
        <div
            ref={listRef}
            className={s.RuleCompletionList}
            id={id}
            role="listbox"
            // Focus stays in the field and reaches the rows through `aria-activedescendant`.
            tabIndex={-1}
            // A press anywhere in the list, the scrollbar and the padding included, keeps the field focused.
            onMouseDown={(event) => event.preventDefault()}
        >
            {items.map(({ candidate, preview, description }, index) => {
                const { otherNames = [], deprecated = false } = candidate;

                return (
                    <div
                        // Rows are positional: the package gives them no id of their own.
                        key={index}
                        aria-selected={index === selectedIndex}
                        className={cx(
                            s.RuleCompletionList_item,
                            index === selectedIndex && s.RuleCompletionList_item__selected,
                        )}
                        id={`${id}-option-${index}`}
                        role="option"
                        tabIndex={-1}
                        onMouseDown={(event) => {
                            // Only the primary button picks; the list above keeps the focus.
                            if (event.button !== 0) {
                                return;
                            }
                            onPick(index);
                        }}
                        onMouseEnter={() => onSelect(index)}
                    >
                        <span className={s.RuleCompletionList_preview}>
                            {preview.map(({ text, style, isBold }, segment) => (
                                <span
                                    // Segments have no ids and never reorder within a row.
                                    key={segment}
                                    className={cx(
                                        style !== null && TOKEN_CLASS[style],
                                        isBold && s.RuleCompletionList_bold,
                                        isBold && deprecated && s.RuleCompletionList_deprecated,
                                    )}
                                >
                                    {text}
                                </span>
                            ))}
                            {otherNames.map((name) => (
                                <span key={name} className={s.RuleCompletionList_secondary}>{` ${name}`}</span>
                            ))}
                        </span>
                        {description !== undefined && description !== '' && (
                            <span className={s.RuleCompletionList_description}>{description}</span>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
