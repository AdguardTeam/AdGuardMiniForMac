// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import { useRef } from 'preact/hooks';

// The barrel would type every component against the tests' partial `UILib` mock.
import { Input } from 'Common/components/Input/Input';
import theme from 'Theme';

import s from '../UserRule.module.pcss';

import { RuleCompletionList, useRuleAutocompletion } from './RuleCompletion';

import type { FormErrors } from './errors';
import type { CustomRule } from '@adg/rules-builder';

/** Id of the field, also the base of the ids of its popup. */
const FIELD_ID = 'customRule';
const LIST_ID = `${FIELD_ID}-listbox`;

type CustomRuleFormProps = {
    // CustomRule form builder
    rule: { rule: CustomRule };
    // Setter for rule
    setRule(rule: { rule: CustomRule }): void;
    // Form errors
    errors: FormErrors;
    // Form errors setter
    setErrors(err: FormErrors): void;
    // Language code of the rule descriptions
    locale: string;
};

/**
 * Form for Custom rule
 */
export function CustomRuleForm({ rule, setRule, errors, setErrors, locale }: CustomRuleFormProps) {
    const currentRule = rule.rule;
    const inputRef = useRef<HTMLInputElement>(null);

    const onRuleChange = (e: string) => {
        currentRule.setRule(e);
        setRule({ rule: currentRule });
    };

    const completion = useRuleAutocompletion({
        inputRef,
        value: currentRule.getRule(),
        locale,
        onChange: onRuleChange,
    });

    const onBlur = (e: string) => {
        completion.close();

        if (!e) {
            setErrors({ ...errors, rule: translate('user.rules.fill.field') });
        } else {
            setErrors({ ...errors, rule: undefined });
        }
    };

    return (
        <div className={cx(theme.layout.content)}>
            <div className={s.UserRule_inputWrapper}>
                <Input
                    key="input"
                    className={s.UserRule_input}
                    completionList={{
                        id: LIST_ID,
                        isOpen: completion.isOpen,
                        activeOptionId: `${LIST_ID}-option-${completion.selectedIndex}`,
                    }}
                    error={!!errors.rule}
                    errorMessage={errors.rule}
                    id={FIELD_ID}
                    inputRef={inputRef}
                    label={translate('rule')}
                    placeholder="||example.com^"
                    value={currentRule.getRule()}
                    allowClear
                    onBlur={onBlur}
                    onChange={completion.handleChange}
                    onClear={() => {
                        completion.close();
                        onRuleChange('');
                    }}
                    onKeyDown={completion.handleKeyDown}
                    onKeyUp={completion.handleKeyUp}
                />
                {completion.isOpen && (
                    <RuleCompletionList
                        id={LIST_ID}
                        items={completion.items}
                        selectedIndex={completion.selectedIndex}
                        onPick={completion.pick}
                        onSelect={completion.select}
                    />
                )}
            </div>
        </div>
    );
}
