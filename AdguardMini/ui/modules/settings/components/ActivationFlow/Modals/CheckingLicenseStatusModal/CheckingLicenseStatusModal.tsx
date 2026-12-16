// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import theme from 'Theme';
import { Modal } from 'UILib';

import { AgnarWithTablet } from '../../../../assets/Images';

import s from './CheckingLicenseStatusModal.module.pcss';

type CheckingLicenseStatusModalProps = {
    onClose(): void;
};

/**
 * "Checking license status" modal for activation flow
 */
export function CheckingLicenseStatusModal({
    onClose,
}: CheckingLicenseStatusModalProps) {
    return (
        <Modal
            contentClassName={s.CheckingLicenseStatusModal_content}
            headerSlot={<AgnarWithTablet className={s.CheckingLicenseStatusModal_image} />}
            submitAction={onClose}
            submitClassName={theme.button.greenSubmit}
            submitText={translate('cancel')}
            title={translate('settings.activation.flow.checking.license.status')}
            zIndex="paywall-modal"
            submit
            onClose={onClose}
        />
    );
}
