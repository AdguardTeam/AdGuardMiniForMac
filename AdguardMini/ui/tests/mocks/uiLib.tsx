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
    div,
    children,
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
    div?: boolean;
    children?: ComponentChildren;
}) {
    if (div) {
        return (
            <div
                aria-checked={ariaChecked}
                aria-label={ariaLabel}
                className={className}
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
            data-icon={icon}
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
