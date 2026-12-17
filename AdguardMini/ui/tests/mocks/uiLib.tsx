// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import type { ComponentChildren, JSX } from 'preact';

/*
 * Minimal UI-kit stand-ins for the tests: tests render real
 * components, and the kit's own dependencies (images, themes, animations) are
 * irrelevant there. Props used by the rendered components are kept, the icon
 * name is exposed as `data-icon` so tests can assert on it.
 */

/** Icon identifier; structurally compatible with the UI kit's union. */
export type IconType = string;

/**
 * Renders the icon name as an inert element, forwarding the hidden state tests
 * assert on.
 */
export function Icon({
    icon,
    className,
    ariaHidden,
}: {
    icon: IconType;
    className?: string;
    ariaHidden?: boolean;
}) {
    return <span aria-hidden={ariaHidden} className={className} data-icon={icon} />;
}

/**
 * Renders a button that forwards the click handler; `div` renders the
 * non-`button` variant the paywall uses for long plan labels.
 */
export function Button({
    onClick,
    icon,
    ariaLabel,
    ariaChecked,
    role,
    className,
    disabled,
    div,
    children,
    type,
}: {
    onClick?(): void;
    icon?: IconType;
    iconClassName?: string;
    ariaLabel?: string;
    ariaChecked?: boolean;
    role?: JSX.AriaRole;
    className?: string;
    type?: string;
    size?: string;
    disabled?: boolean;
    div?: boolean;
    children?: ComponentChildren;
}) {
    if (div) {
        return (
            <div
                aria-checked={ariaChecked}
                aria-label={ariaLabel}
                className={className}
                data-button-type={type}
                data-icon={icon}
                role={role ?? 'button'}
                tabIndex={0}
                onClick={onClick}
            >
                {children}
            </div>
        );
    }

    return (
        <button
            aria-checked={ariaChecked}
            aria-label={ariaLabel}
            className={className}
            data-button-type={type}
            data-icon={icon}
            disabled={disabled}
            role={role}
            type="button"
            onClick={onClick}
        >
            {children}
        </button>
    );
}

/**
 * Renders the logo variant as an inert element tests can target.
 */
export function Logo({ isDarkTheme, className }: { isDarkTheme: boolean; className?: string }) {
    return <span className={className} data-logo={isDarkTheme ? 'dark' : 'light'} />;
}

/**
 * Renders the switch as the control the real component is — `role="switch"`
 * with its state — and reports the toggled value on click, keeping the click
 * from reaching the row around it like the real label does. `muted` and
 * `enabling` change the rendered control, so they are forwarded rather than
 * ignored.
 */
export function Switch({
    checked,
    onChange,
    ariaLabel,
    ariaDescribedby,
    id,
    disabled,
    muted,
    enabling,
}: {
    checked: boolean;
    onChange(checked: boolean): void;
    ariaLabel?: string;
    id?: string;
    disabled?: boolean;
    muted?: boolean;
    enabling?: boolean;
    name?: string;
    ariaDescribedby?: string;
    className?: string;
    labelClassName?: string;
    icon?: boolean;
}) {
    const isDisabled = Boolean(disabled || enabling);
    return (
        <button
            aria-checked={checked}
            aria-describedby={ariaDescribedby}
            aria-label={ariaLabel}
            data-muted={muted}
            disabled={isDisabled}
            id={id}
            role="switch"
            type="button"
            onClick={(e) => {
                e.stopPropagation();
                if (!isDisabled) {
                    onChange(!checked);
                }
            }}
        />
    );
}

/**
 * Renders text content as a span, forwarding the attributes tests assert on.
 */
export function Text({
    children,
    className,
    type,
    id,
    tabIndex,
    ariaLabelledby,
}: {
    children?: ComponentChildren;
    className?: string;
    type?: string;
    id?: string;
    tabIndex?: number;
    ariaLabelledby?: string;
    lineHeight?: string;
    semibold?: boolean;
    wide?: boolean;
}) {
    return (
        <span
            aria-labelledby={ariaLabelledby}
            className={className}
            data-text-type={type}
            id={id}
            tabIndex={tabIndex}
        >
            {children}
        </span>
    );
}

/** Props every layout-only stand-in accepts: real call sites pass a wider set. */
type LooseProps = {
    children?: ComponentChildren;
    className?: string;
    [key: string]: unknown;
};

/** Props of the modal stand-in, structurally compatible with the UI kit's. */
export type ModalProps = LooseProps & {
    isOpen?: boolean;
    onClose?(): void;
};

/**
 * Renders page content in a plain container, ignoring the layout chrome.
 */
export function Layout({ children, className }: LooseProps) {
    return <div className={className}>{children}</div>;
}

/**
 * Renders the checkbox as the control the real one is, forwarding the muted
 * icon state tests assert rows with.
 */
export function Checkbox({
    checked,
    muted,
    onChange,
    id,
}: LooseProps & {
    checked: boolean;
    muted?: boolean;
    onChange?(checked: boolean): void;
    id?: string;
}) {
    return (
        <button
            aria-checked={checked}
            data-muted={muted}
            id={id}
            role="checkbox"
            type="button"
            onClick={() => onChange?.(!checked)}
        />
    );
}

/**
 * Renders a link to the given target.
 */
export function ExternalLink({ children, href }: LooseProps & { href?: string }) {
    return <a href={href}>{children}</a>;
}

/**
 * Renders a bare text field.
 */
export function Input({
    id,
    value,
    onChange,
}: LooseProps & {
    id?: string;
    value?: string;
    onChange?(value: string): void;
}) {
    return (
        <input
            id={id}
            readOnly
            value={value}
            onChange={(e) => onChange?.(e.currentTarget.value)}
        />
    );
}

/**
 * Renders the modal content in place; the real one portals it.
 */
export function Modal({ children }: LooseProps) {
    return <div>{children}</div>;
}

/**
 * Consent dialog is never open in the rendered cases.
 */
export function ConsentModal(_props: LooseProps) {
    return null;
}

/**
 * Renders the loading indicator as an inert element.
 */
export function Loader(_props: LooseProps) {
    return <span data-loader />;
}
