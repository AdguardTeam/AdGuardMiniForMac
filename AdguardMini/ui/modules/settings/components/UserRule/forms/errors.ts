// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

/** Fields a user rule form reports an error for. */
type ErrorFields = 'domain' | 'websites' | 'additionalComment' | 'comment' | 'rule';

/** Errors of the user rule forms, keyed by the field they belong to. */
export type FormErrors = Partial<Record<ErrorFields, string>>;
