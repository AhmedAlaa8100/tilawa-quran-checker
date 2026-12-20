import {VStack, HStack} from '@astryxdesign/core/Stack';
import {Grid} from '@astryxdesign/core/Grid';
import {Card} from '@astryxdesign/core/Card';
import {Heading, Text} from '@astryxdesign/core/Text';
import {Avatar} from '@astryxdesign/core/Avatar';
import {Link} from '@astryxdesign/core/Link';
import {Section} from '@astryxdesign/core/Section';
import {useLang} from '../i18n';

const TEAM = [
  {name: 'Ahmed Alaa', id: '8578'},
  {name: 'Hossam Eldin Elshazly', id: '8971'},
  {name: 'Mahmoud Waleed', id: '8958'},
  {name: 'Mohamed Ahmed Shal', id: '8909'},
];

const CREDITS: {what: readonly [string, string]; who: readonly [string, string]; href: string}[] = [
  {what: ['Recitation audio', 'صوت التلاوات'], who: ['EveryAyah, via the Tarteel AI dataset', 'EveryAyah عبر مجموعة بيانات Tarteel AI'], href: 'https://everyayah.com'},
  {what: ['Quran text', 'نص القرآن'], who: ['Tanzil Project (CC BY 3.0)', 'مشروع تنزيل (CC BY 3.0)'], href: 'https://tanzil.net'},
  {
    what: ['Base speech models', 'نماذج الكلام الأساسية'],
    who: ['OpenAI Whisper; Wav2Vec2 Arabic models from the Hugging Face Hub', 'Whisper من OpenAI، ونماذج Wav2Vec2 العربية من Hugging Face'],
    href: 'https://huggingface.co/openai',
  },
  {what: ['Paper 3 base model', 'النموذج الأساسي للورقة 3'], who: ['Ara-BEST-RQ (Elyadata), SpeechBrain', 'Ara-BEST-RQ ‏(Elyadata)، SpeechBrain'], href: 'https://speechbrain.github.io'},
  {
    what: ['Paper 3 data', 'بيانات الورقة 3'],
    who: ['MASC: Massive Arabic Speech Corpus', 'MASC: المدونة الضخمة للكلام العربي'],
    href: 'https://ieee-dataport.org/open-access/masc-massive-arabic-speech-corpus',
  },
  {what: ['Mistake recordings', 'تسجيلات الأخطاء'], who: ['IqraEval / QuranMB benchmark', 'معيار IqraEval / QuranMB'], href: 'https://huggingface.co/IqraEval'},
  {what: ['Design system', 'نظام التصميم'], who: ['Astryx', 'Astryx'], href: 'https://github.com/meta/astryx'},
];

export default function About() {
  const {t} = useLang();
  return (
    <VStack gap={10}>
      <VStack gap={3}>
        <Heading level={1}>{t('About', 'عن المشروع')}</Heading>
        <Text type="body" color="secondary">
          {t(
            'Tilawa is the deployment of our Speech Processing course project at the Faculty of Engineering, Alexandria University: two published methods for Arabic speech recognition, implemented, evaluated and served side by side.',
            '«تلاوة» هو النسخة المنشورة من مشروعنا في مقرر معالجة الكلام بكلية الهندسة، جامعة الإسكندرية: طريقتان منشورتان للتعرّف على الكلام العربي، نُفِّذتا وقُيِّمتا وتُقدَّمان جنبًا إلى جنب.',
          )}
        </Text>
      </VStack>

      <VStack gap={4}>
        <Heading level={2}>{t('Team', 'الفريق')}</Heading>
        <Grid columns={{minWidth: 220}} gap={4}>
          {TEAM.map(m => (
            <Card key={m.id} padding={5}>
              <HStack gap={3} vAlign="center">
                <Avatar name={m.name} size="lg" />
                <VStack gap={0.5}>
                  <Text type="label">{m.name}</Text>
                  <Text type="supporting" color="secondary">
                    {t('ID', 'الرقم')} {m.id}
                  </Text>
                </VStack>
              </HStack>
            </Card>
          ))}
        </Grid>
      </VStack>

      <Section variant="muted" padding={6}>
        <VStack gap={3}>
          <Heading level={2}>{t('Papers', 'الأوراق البحثية')}</Heading>
          <Text type="body">
            {t('Paper 2', 'الورقة 2')}:{' '}
            <span dir="ltr">
              M. Çalık, Z. H. Kilimci, A. Küçükmanisa, “Detection of pronunciation errors in Arabic sentences using LLM
              with voice-based transformer models”, Kocaeli Journal of Science and Engineering, 2026.
            </span>{' '}
            <Link href="https://doi.org/10.34088/kojose.1867692" isExternalLink>doi:10.34088/kojose.1867692</Link>
          </Text>
          <Text type="body">
            {t(
              'Paper 3: Ara-BEST-RQ self-supervised Conformer fine-tuned with CTC for Arabic speech recognition.',
              'الورقة 3: نموذج Conformer ذاتي التعلّم Ara-BEST-RQ مضبوط بـ CTC للتعرّف على الكلام العربي.',
            )}{' '}
            <Link href="https://github.com/MahmoudWaleed1/Speech-ASR/tree/Paper3" isExternalLink>
              {t('Implementation', 'التنفيذ')}
            </Link>
          </Text>
        </VStack>
      </Section>

      <VStack gap={4}>
        <Heading level={2}>{t('Credits', 'المصادر والشكر')}</Heading>
        <Grid columns={{minWidth: 280}} gap={3}>
          {CREDITS.map(c => (
            <Card key={c.what[0]} padding={4}>
              <VStack gap={1}>
                <Text type="supporting" color="secondary">
                  {t(c.what[0], c.what[1])}
                </Text>
                <Link href={c.href} isExternalLink>
                  {t(c.who[0], c.who[1])}
                </Link>
              </VStack>
            </Card>
          ))}
        </Grid>
      </VStack>

      <VStack gap={2}>
        <Heading level={2}>{t('Privacy', 'الخصوصية')}</Heading>
        <Text type="body" color="secondary">
          {t(
            'Recordings are sent to the server only to be checked, processed in memory and never stored. With the AI explanation turned on, the two texts (not the audio) are sent to the configured language model provider.',
            'تُرسل التسجيلات إلى الخادم للتدقيق فقط، وتُعالج في الذاكرة ولا تُخزَّن أبدًا. عند تفعيل الشرح بالذكاء الاصطناعي يُرسل النصّان (لا الصوت) إلى مزوّد النموذج اللغوي المهيّأ.',
          )}
        </Text>
      </VStack>
    </VStack>
  );
}
