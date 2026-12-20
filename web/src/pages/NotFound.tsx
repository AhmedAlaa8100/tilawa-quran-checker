import {Center} from '@astryxdesign/core/Center';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Button} from '@astryxdesign/core/Button';
import {useLang} from '../i18n';

export default function NotFound() {
  const {t} = useLang();
  return (
    <Center>
      <EmptyState
        headingLevel={1}
        title={t('Page not found', 'الصفحة غير موجودة')}
        description={t('This page does not exist. It may have moved.', 'هذه الصفحة غير موجودة، وربما نُقلت.')}
        actions={<Button label={t('Go home', 'العودة للرئيسية')} variant="primary" href="/" />}
      />
    </Center>
  );
}
