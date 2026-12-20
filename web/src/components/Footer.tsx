import * as stylex from '@stylexjs/stylex';
import {Divider} from '@astryxdesign/core/Divider';
import {Grid} from '@astryxdesign/core/Grid';
import {Link} from '@astryxdesign/core/Link';
import {VStack} from '@astryxdesign/core/Stack';
import {Text} from '@astryxdesign/core/Text';
import {useLang} from '../i18n';

const styles = stylex.create({
  footer: {maxWidth: 1180, marginInline: 'auto', width: '100%', paddingTop: 48},
});

export default function Footer() {
  const {t} = useLang();
  return (
    <footer {...stylex.props(styles.footer)}>
      <VStack gap={6}>
        <Divider />
        <Grid columns={{minWidth: 200}} gap={6}>
          <VStack gap={2}>
            <Text type="label">{t('Tilawa', 'تلاوة')}</Text>
            <Text type="supporting" color="secondary">
              {t(
                'A Quran recitation checker. Speech Processing course project, Faculty of Engineering, Alexandria University.',
                'مدقق لتلاوة القرآن الكريم. مشروع مقرر معالجة الكلام، كلية الهندسة، جامعة الإسكندرية.',
              )}
            </Text>
          </VStack>
          <VStack gap={2}>
            <Text type="label">{t('Pages', 'الصفحات')}</Text>
            <Link href="/check" size="sm">{t('Check a recitation', 'تحقق من تلاوتك')}</Link>
            <Link href="/results" size="sm">{t('Results', 'النتائج')}</Link>
            <Link href="/method" size="sm">{t('How it works', 'كيف يعمل')}</Link>
            <Link href="/about" size="sm">{t('About and credits', 'عن المشروع والفريق')}</Link>
          </VStack>
          <VStack gap={2}>
            <Text type="label">{t('Code and models', 'الكود والنماذج')}</Text>
            <Link href="https://github.com/AhmedAlaa8100/tilawa-quran-checker" isExternalLink size="sm">{t('Site source code', 'كود الموقع')}</Link>
            <Link href="https://github.com/m-shalll/Quran-Recitation-ASR" isExternalLink size="sm">{t('Training and evaluation code', 'كود التدريب والتقييم')}</Link>
            <Link href="https://huggingface.co/m-shalll/whisper-small-quran" isExternalLink size="sm">{t('Whisper small (fine-tuned)', 'Whisper small (مضبوط دقيقًا)')}</Link>
            <Link href="https://huggingface.co/m-shalll/whisper-large-v3-turbo-quran" isExternalLink size="sm">{t('Whisper large-v3-turbo (fine-tuned)', 'Whisper large-v3-turbo (مضبوط دقيقًا)')}</Link>
            <Link href="https://huggingface.co/datasets/m-shalll/quran-asr-results" isExternalLink size="sm">{t('Evaluation results', 'نتائج التقييم')}</Link>
          </VStack>
          <VStack gap={2}>
            <Text type="label">{t('Data', 'البيانات')}</Text>
            <Text type="supporting" color="secondary">
              {t(
                "Audio: EveryAyah (Tarteel AI). Quran text: Tanzil Project (CC BY 3.0). Paper 3: MASC corpus and Elyadata's Ara-BEST-RQ.",
                'الصوت: EveryAyah ‏(Tarteel AI). نص القرآن: مشروع تنزيل (CC BY 3.0). الورقة 3: مدونة MASC ونموذج Ara-BEST-RQ من Elyadata.',
              )}
            </Text>
          </VStack>
        </Grid>
        <Text type="supporting" color="secondary">
          {t(
            'This tool helps practice; it is not a substitute for a qualified teacher.',
            'هذه الأداة للمساعدة على التدريب، ولا تغني عن المعلّم المتقن.',
          )}
        </Text>
      </VStack>
    </footer>
  );
}
