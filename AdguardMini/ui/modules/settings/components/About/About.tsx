// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import { observer } from 'mobx-react-lite';
import { Fragment } from 'preact';
import { useEffect, useState, useCallback } from 'preact/hooks';

import { OpenDiagnosticsWindowRequest } from 'Apis/requests/InternalService';
import { Channel, ReleaseVariants } from 'Apis/types';
import { buttonProps } from 'Common/lib/keyboardActivation';
import { ADGUARD_MINI_TITLE } from 'Common/utils/consts';
import { TDS_PARAMS, getTdsLink } from 'Common/utils/links';
import { SettingsTitle } from 'Modules/settings/components/SettingsTitle';
import { useSettingsStore } from 'SettingsLib/hooks';
import {
    NotificationContext,
    NotificationsQueueIconType,
    NotificationsQueueType,
    RouteName,
} from 'SettingsStore/modules';
import theme from 'Theme';
import { ExternalLink, Icon, Layout, Text } from 'UILib';

import { SettingsItem } from '../SettingsItem/SettingsItem';

import s from './About.module.pcss';

/**
 * Number of clicks on the About version row that opens the hidden
 * diagnostics window.
 */
const DIAGNOSTICS_REVEAL_CLICKS = 7;

/**
 * How long the "Copied" snack of the About screen stays on screen.
 */
const COPIED_SNACK_LIFETIME = 3000;

/**
 * Id of the About screen's current "Copied" snack, kept at module scope so
 * repeated copies across mounts replace the snack instead of stacking.
 */
const copiedSnackIdContainer: { value: string | null } = { value: null };

/**
 * Test helper: forgets the About screen's current copied snack id.
 */
export function __resetForTests(): void {
    copiedSnackIdContainer.value = null;
}

const channelToText = (ch: Channel): string => {
    const texts = {
        [Channel.unknown]: '',
        [Channel.app_store]: 'App Store',
        [Channel.standalone_beta]: 'Beta',
        [Channel.standalone_nightly]: 'Nightly',
        [Channel.standalone_release]: 'Release',
    };
    return texts[ch];
};

/**
 * About page component for settings module
 */
export function AboutComponent() {
    const { appInfo, settings, notification } = useSettingsStore();

    const LINKS = [
        {
            label: translate('about.site'),
            href: getTdsLink(TDS_PARAMS.home, RouteName.about),
        },
        {
            label: translate('about.versions'),
            href: getTdsLink(TDS_PARAMS.versions, RouteName.about),
        },
        {
            label: translate('about.acknowledgments'),
            href: getTdsLink(TDS_PARAMS.acknowledgments, RouteName.about),
        },
        {
            label: translate('about.eula'),
            href: getTdsLink(TDS_PARAMS.eula, RouteName.about),
        },
        {
            label: translate('about.privacy'),
            href: getTdsLink(TDS_PARAMS.privacy, RouteName.about),
        },
    ];

    const { newVersionAvailable, availableVersion, appInfo: {
        version,
        channel,
        dependencies,
    } } = appInfo;

    const { settings: {
        releaseVariant,
    } } = settings;

    useEffect(() => {
        if (releaseVariant === ReleaseVariants.standAlone) {
            appInfo.checkApplicationVersion();
        }
    }, [appInfo, releaseVariant]);
    const [showDependencies, setShowDependencies] = useState(false);
    const [versionClickCount, setVersionClickCount] = useState(0);

    const year = (new Date()).getFullYear();

    const channelLabel = channelToText(channel);
    const versionTitle = `${ADGUARD_MINI_TITLE} ${version}${channelLabel ? ` (${channelLabel})` : ''}`;
    const versionsReport = [
        versionTitle,
        ...dependencies.map((dep) => `${dep.name} ${dep.version}`),
    ].join('\n');

    const handleVersionActivate = useCallback(() => {
        setShowDependencies((shown) => !shown);
        window.SystemClipboard.writeText(versionsReport);

        // Repeated taps replace the snack instead of stacking identical ones.
        if (copiedSnackIdContainer.value) {
            notification.closeNotify(copiedSnackIdContainer.value);
        }

        copiedSnackIdContainer.value = notification.notify({
            message: translate('copied'),
            notificationContext: NotificationContext.info,
            type: NotificationsQueueType.success,
            iconType: NotificationsQueueIconType.done,
            closeable: true,
            timeout: COPIED_SNACK_LIFETIME,
        });

        const nextCount = versionClickCount + 1;
        setVersionClickCount(nextCount);
        if (nextCount === DIAGNOSTICS_REVEAL_CLICKS) {
            window.API.Execute(new OpenDiagnosticsWindowRequest()).catch((err) => {
                // eslint-disable-next-line no-console
                console.error('[About] OpenDiagnosticsWindow RPC failed:', err);
            });
        }
    }, [versionsReport, notification, versionClickCount]);

    // const onClickRateUs = () => {
    //     if (isMASReleaseVariant) {
    //         window.API.Execute(new RequestOpenAppStoreReviewRequest());
    //     } else {
    //         window.OpenLinkInBrowser(getTdsLink(TDS_PARAMS.trustpilot, RouteName.support));
    //     }
    // };

    return (
        <Layout type="settingsPage">
            <SettingsTitle title={translate('menu.about')} maxTopPadding />
            <div className={cx(s.About_description, theme.layout.content)}>
                {releaseVariant === ReleaseVariants.standAlone && newVersionAvailable && (
                    <SettingsItem
                        className={s.About_update}
                        icon="update"
                        iconColor="gray"
                        title={translate('about.update.available', {
                            version: availableVersion,
                            a: (text: string) => (
                                <div
                                    className={s.About_update_requestUpdate}
                                    {...buttonProps(appInfo.requestUpdate)}
                                >
                                    {text}
                                </div>
                            ),
                        })}
                        defaultHovered
                        onContainerClick={appInfo.requestUpdate}
                    />
                )}
                <div className={s.About_titleItem}>
                    <div
                        aria-expanded={showDependencies}
                        className={s.About_version}
                        {...buttonProps(handleVersionActivate)}
                    >
                        <Text className={s.About_version_title} type="h5">{versionTitle}</Text>
                        <Icon
                            className={cx(theme.button.greenIcon, s.About_version_copy)}
                            icon="copy"
                            ariaHidden
                        />
                    </div>
                    {showDependencies && (
                        <div className={s.About_libraries}>
                            <Text type="t1">{translate('about.dependencies')}</Text>
                            <Text className={s.About_libraries_list} type="t2">
                                {dependencies.map((dep, index) => (
                                    <Fragment key={dep.name}>
                                        {index > 0 && <br />}
                                        {`${dep.name} ${dep.version}`}
                                    </Fragment>
                                ))}
                            </Text>
                        </div>
                    )}
                    <div className={s.About_subtitle}>
                        {releaseVariant === ReleaseVariants.standAlone && !newVersionAvailable && (
                            <Text type="t1">{translate('about.use.last.verion')}</Text>
                        )}
                        <Text type="t1">{translate('about.rights', { year })}</Text>
                    </div>
                </div>
            </div>
            <div className={cx(theme.layout.content, theme.layout.bottomPadding)}>
                {LINKS.map(({ label, href }) => (
                    <ExternalLink
                        key={href}
                        className={s.About_link}
                        href={href}
                        textType="t1"
                        noUnderline
                    >
                        {label}
                    </ExternalLink>
                ))}
                {/* AG-49352 <Button className={cx(s.About_link)} type="text" onClick={onClickRateUs}>
                    <Text type="t1">
                        {translate('about.rate.us')}
                    </Text>
                </Button> */}
            </div>
        </Layout>
    );
}

export const About = observer(AboutComponent);
