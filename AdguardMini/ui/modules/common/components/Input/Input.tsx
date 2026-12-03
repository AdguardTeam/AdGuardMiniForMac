// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import { useEffect, useRef, useState } from 'preact/hooks';

import theme from 'Theme';
import { Icon, Text } from 'UILib';

import s from './Input.module.pcss';

import type { ComponentChild, RefObject } from 'preact';

export type InputProps = {
    id: string;
    label?: ComponentChild;
    placeholder?: string;
    onChange(value: string): void;
    onClear?(): void;
    onBlur?(e: string): void;
    value?: string | number | string[];
    className?: string;
    invalid?: boolean;
    maxLength?: number | undefined;
    disabled?: boolean;
    error?: boolean;
    errorMessage?: string;
    allowClear?: boolean;
    /** Focus the field when the component mounts (e.g. modal auto-focus). */
    autoFocus?: boolean;
    /** Keys the field handles itself, e.g. the arrow keys of a completion popup. */
    onKeyDown?(event: KeyboardEvent): void;
    /** Key releases the field handles itself, e.g. the `keyup` of a consumed Escape. */
    onKeyUp?(event: KeyboardEvent): void;
    /** The native input, for a caller that reads the caret or moves it. */
    inputRef?: RefObject<HTMLInputElement>;
    /** Listbox semantics when the field drives a popup; absent for a plain field. */
    completionList?: {
        /** Id of the listbox element; referenced only while it is open. */
        id: string;
        /** Whether the listbox is open. */
        isOpen: boolean;
        /** Id of the highlighted option; ignored while the listbox is closed. */
        activeOptionId?: string;
    };
};

/** Input component */
export function Input({
    id,
    label,
    placeholder,
    onChange,
    onBlur,
    value,
    className,
    invalid,
    disabled,
    error,
    errorMessage,
    onClear,
    allowClear,
    maxLength,
    autoFocus,
    onKeyDown,
    onKeyUp,
    inputRef,
    completionList,
}: InputProps) {
    let handleClear = onClear;
    if (allowClear && !onClear) {
        handleClear = () => onChange('');
    }

    // The caller's ref wins, so the field stays reachable for its own needs too.
    const fallbackRef = useRef<HTMLInputElement>(null);
    const fieldRef = inputRef ?? fallbackRef;

    useEffect(() => {
        if (autoFocus) {
            fieldRef.current?.focus();
        }
    }, [autoFocus, fieldRef]);

    const [focus, setFocus] = useState(false);

    return (
        <div className={className}>
            {label && (
                <label className={s.Input_label} htmlFor={id} id={`${id}-label`}>
                    <Text type="t2">
                        {label}
                    </Text>
                </label>
            )}
            {/* Pointer convenience: clicking the field frame focuses the
                native input inside. Keyboard users reach that input directly,
                and the frame is not a control of its own. */}
            {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events,
                jsx-a11y/no-static-element-interactions */}
            <div
                className={cx(
                    s.Input_container,
                    allowClear && s.Input_container__allowClear,
                    invalid && s.Input__invalid,
                    disabled && s.Input__disabled,
                    error && s.Input__error,
                    focus && s.Input_container__focus,
                )}
                onClick={() => {
                    if (disabled) {
                        return;
                    }
                    fieldRef.current?.focus();
                }}
            >
                <input
                    ref={fieldRef}
                    // A collapsed listbox is not rendered, so neither its id nor a row id may be referenced.
                    aria-activedescendant={completionList?.isOpen ? completionList.activeOptionId : undefined}
                    aria-autocomplete={completionList ? 'list' : undefined}
                    aria-controls={completionList?.isOpen ? completionList.id : undefined}
                    aria-expanded={completionList ? completionList.isOpen : undefined}
                    aria-labelledby={label ? `${id}-label` : undefined}
                    className={cx(theme.typo.t1, s.Input_input)}
                    disabled={disabled}
                    id={id}
                    maxLength={maxLength}
                    placeholder={placeholder}
                    // Arrow keys move the highlight while the focus stays here, so `aria-activedescendant` names it.
                    role={completionList ? 'combobox' : undefined}
                    value={value}
                    onBlur={(e) => {
                        setFocus(false);
                        onBlur?.((e.target as HTMLInputElement).value);
                    }}
                    onFocus={() => setFocus(true)}
                    onInput={(e) => {
                        const element = e.target as HTMLInputElement;
                        onChange(element.value);
                    }}
                    onKeyDown={onKeyDown}
                    onKeyUp={onKeyUp}
                />
                {allowClear && value && (
                    <button
                        aria-label={translate('clear')}
                        className={cx(s.Input_clear)}
                        disabled={disabled}
                        type="button"
                        onClick={handleClear}
                    >
                        <Icon className={s.Input_cross} icon="cross" />
                    </button>
                )}
            </div>
            {errorMessage && (
                <Text className={s.Input_errorMessage} type="t2">
                    {errorMessage}
                </Text>
            )}
        </div>
    );
}
