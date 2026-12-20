import * as stylex from '@stylexjs/stylex';
import {colorVars, radiusVars} from '@astryxdesign/core/theme/tokens.stylex';
import {VStack, HStack} from '@astryxdesign/core/Stack';
import {Grid} from '@astryxdesign/core/Grid';
import {Card} from '@astryxdesign/core/Card';
import {Section} from '@astryxdesign/core/Section';
import {Heading, Text} from '@astryxdesign/core/Text';
import {Button} from '@astryxdesign/core/Button';
import {Badge} from '@astryxdesign/core/Badge';
import {Icon} from '@astryxdesign/core/Icon';
import {Divider} from '@astryxdesign/core/Divider';
import {rtlStyles} from '@astryxdesign/core/utils';
import {
  ArrowRightIcon,
  MicrophoneIcon,
  SparklesIcon,
  AdjustmentsHorizontalIcon,
  ChartBarIcon,
  LanguageIcon,
  CpuChipIcon,
} from '@heroicons/react/24/outline';
import {useMediaQuery} from '@astryxdesign/core/hooks';
import VerseView, {Legend} from '../components/VerseView';
import type {WordResult} from '../api';
import {useLang} from '../i18n';

// A real-looking result for Al-Fatiha 1:2, with one wrong vowel and one wrong letter, to show what a check returns.
const SAMPLE: WordResult[] = [
  {op: 'ok', expected: 'الْحَمْدُ', heard: 'الْحَمْدُ', confidence: 0.99, unsure: false},
  {op: 'vowel', expected: 'لِلَّهِ', heard: 'لَلَّهِ', confidence: 0.91, unsure: false},
  {op: 'ok', expected: 'رَبِّ', heard: 'رَبِّ', confidence: 0.97, unsure: false},
  {op: 'sub', expected: 'الْعَالَمِينَ', heard: 'الْآلَمِينَ', confidence: 0.82, unsure: false},
];

type Pair = readonly [string, string];

const STATS: {value: string; label: Pair; hint: Pair}[] = [
  {
    value: '5.3%',
    label: ['word error rate', 'معدل خطأ الكلمات'],
    hint: ['fine-tuned Whisper large-v3-turbo, reciters seen in training', 'Whisper large-v3-turbo بعد الضبط، على قرّاء شاركوا في التدريب'],
  },
  {value: '3.9%', label: ['on unseen reciters', 'على قرّاء جدد'], hint: ['1,000 clips by 3 held-out reciters', '1000 مقطع لثلاثة قرّاء لم يرهم النموذج']},
  {
    value: '100%',
    label: ['of planted vowel mistakes caught', 'من أخطاء الحركات المزروعة اكتُشفت'],
    hint: ['base Whisper catches 9-33%', 'Whisper الأصلي يكتشف 9–33% فقط'],
  },
  {value: '3', label: ['models to choose from', 'نماذج للاختيار بينها'], hint: ['two from Paper 2, one from Paper 3', 'اثنان من الورقة 2 وواحد من الورقة 3']},
];

const FEATURES: {icon: typeof MicrophoneIcon; title: Pair; body: Pair}[] = [
  {
    icon: MicrophoneIcon,
    title: ['Record or upload', 'سجّل أو ارفع ملفًا'],
    body: [
      'Recite into the microphone or drop an audio file. Pick the verse from the surah and ayah list, or type it.',
      'اتلُ عبر الميكروفون أو ارفع ملفًا صوتيًا، ثم اختر الآية من قائمة السور والآيات أو اكتبها بنفسك.',
    ],
  },
  {
    icon: LanguageIcon,
    title: ['Word by word, vowel by vowel', 'كلمةً كلمة، وحركةً حركة'],
    body: [
      'Wrong, missing and extra words are marked, and with harakat checking a wrong fatha, kasra or damma is flagged too.',
      'تُعلَّم الكلمات الخاطئة والناقصة والزائدة، ومع تدقيق الحركات يُنبَّه أيضًا إلى الفتحة أو الكسرة أو الضمة الخاطئة.',
    ],
  },
  {
    icon: AdjustmentsHorizontalIcon,
    title: ['Confidence you can read', 'ثقة واضحة لكل كلمة'],
    body: [
      'Every word carries the recognizer\u2019s confidence. Unsure words are outlined, so a recognition error is not mistaken for yours.',
      'لكل كلمة نسبة ثقة النموذج، والكلمات غير المؤكدة محاطة بإطار حتى لا يُحسب خطأ التعرّف خطأً عليك.',
    ],
  },
  {
    icon: SparklesIcon,
    title: ['Optional AI explanation', 'شرح اختياري بالذكاء الاصطناعي'],
    body: [
      'As in Paper 2, a language model can explain the differences in plain words when the server has an API key.',
      'كما في الورقة 2، يستطيع نموذج لغوي أن يشرح الفروق بكلمات بسيطة إذا توفّر للخادم مفتاح API.',
    ],
  },
  {
    icon: CpuChipIcon,
    title: ['Two papers, three models', 'ورقتان وثلاثة نماذج'],
    body: [
      'Fine-tuned Whisper small and large-v3-turbo (Paper 2), and an Ara-BEST-RQ Conformer with CTC (Paper 3).',
      'نموذجا Whisper small وlarge-v3-turbo بعد الضبط الدقيق (الورقة 2)، ونموذج Conformer من نوع Ara-BEST-RQ مع CTC (الورقة 3).',
    ],
  },
  {
    icon: ChartBarIcon,
    title: ['Measured, not guessed', 'قياس لا تخمين'],
    body: [
      'WER, CER, the paper\u2019s similarity scores, per-reciter breakdowns and a planted-mistake test, all on the Results page.',
      'معدلا WER وCER، ومقاييس التشابه من الورقة، ونتائج كل قارئ، واختبار الأخطاء المزروعة، كلها في صفحة النتائج.',
    ],
  },
];

const styles = stylex.create({
  hero: {paddingBlock: {default: 56, '@media (max-width: 640px)': 24}},
  title: {maxWidth: 820},
  demo: {
    width: '100%',
    maxWidth: 760,
    borderRadius: radiusVars['--radius-page'],
    boxShadow: `0 24px 60px -30px ${colorVars['--color-shadow']}`,
  },
  stat: {fontVariantNumeric: 'tabular-nums', color: colorVars['--color-text-accent']},
  featureIcon: {
    width: 40,
    height: 40,
    display: 'grid',
    placeItems: 'center',
    borderRadius: radiusVars['--radius-element'],
    backgroundColor: colorVars['--color-accent-muted'],
    color: colorVars['--color-text-accent'],
  },
});

export default function Home() {
  const isNarrow = useMediaQuery('(max-width: 640px)');
  const {t} = useLang();
  const tl = (p: Pair) => t(p[0], p[1]);
  return (
    <VStack gap={10}>
      <VStack gap={8} hAlign="center" xstyle={styles.hero}>
        <VStack gap={4} hAlign="center">
          <Badge label={t('Speech Processing · Phase 2', 'معالجة الكلام · المرحلة الثانية')} />
          <Heading level={1} type={isNarrow ? 'display-3' : 'display-1'} justify="center" textWrap="balance" xstyle={styles.title}>
            {t('Recite a verse. See exactly where it differs.', 'اتلُ آية، واعرف أين اختلفت تلاوتك بالضبط.')}
          </Heading>
          <Text type="body" color="secondary" justify="center" textWrap="balance" xstyle={styles.title}>
            {t(
              'Tilawa listens to a Quran recitation, transcribes it with a fine-tuned speech model and compares it with the text, word by word and vowel by vowel.',
              'يستمع «تلاوة» إلى تلاوتك للقرآن، ويكتبها بنموذج كلام مضبوط على التلاوة، ثم يقارنها بالمصحف كلمةً كلمة وحركةً حركة.',
            )}
          </Text>
        </VStack>
        <HStack gap={3} wrap="wrap" hAlign="center">
          <Button
            label={t('Check a recitation', 'تحقق من تلاوتك')}
            variant="primary"
            size="lg"
            href="/check"
            icon={<Icon icon={MicrophoneIcon} size="sm" />}
          />
          <Button
            label={t('See the results', 'شاهد النتائج')}
            variant="secondary"
            size="lg"
            href="/results"
            endContent={<Icon icon={ArrowRightIcon} size="sm" color="inherit" xstyle={rtlStyles.mirror} />}
          />
        </HStack>
        <Card padding={6} xstyle={styles.demo}>
          <VStack gap={4}>
            <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
              <Text type="label">{t('Al-Fatiha 1:2 · example result', 'الفاتحة 1:2 · نتيجة توضيحية')}</Text>
              <HStack gap={2}>
                <Badge label={t('2 mistakes', 'خطآن')} variant="error" />
                <Badge label={t('harakat on', 'تدقيق الحركات مفعّل')} />
              </HStack>
            </HStack>
            <VerseView words={SAMPLE} />
            <Divider />
            <Legend />
          </VStack>
        </Card>
      </VStack>

      <Grid columns={{minWidth: 220}} gap={4}>
        {STATS.map(s => (
          <Card key={s.value + s.label[0]} padding={5}>
            <VStack gap={1}>
              <Heading level={2} xstyle={styles.stat}>
                {s.value}
              </Heading>
              <Text type="label">{tl(s.label)}</Text>
              <Text type="supporting" color="secondary">
                {tl(s.hint)}
              </Text>
            </VStack>
          </Card>
        ))}
      </Grid>

      <VStack gap={6}>
        <VStack gap={2}>
          <Heading level={2}>{t('What it does', 'ماذا يقدّم')}</Heading>
          <Text type="body" color="secondary">
            {t(
              'Everything a reciter needs to find a mistake, and everything a reviewer needs to trust the answer.',
              'كل ما يحتاجه القارئ ليجد خطأه، وكل ما يحتاجه المراجع ليثق بالنتيجة.',
            )}
          </Text>
        </VStack>
        <Grid columns={{minWidth: 300}} gap={4}>
          {FEATURES.map(f => (
            <Card key={f.title[0]} padding={5}>
              <VStack gap={3}>
                <span {...stylex.props(styles.featureIcon)}>
                  <Icon icon={f.icon} size="md" color="inherit" />
                </span>
                <Heading level={3}>{tl(f.title)}</Heading>
                <Text type="body" color="secondary">
                  {tl(f.body)}
                </Text>
              </VStack>
            </Card>
          ))}
        </Grid>
      </VStack>

      <Section variant="muted" padding={8}>
        <Grid columns={{minWidth: 320}} gap={8} align="center">
          <VStack gap={3}>
            <Heading level={2}>{t('Built on two papers', 'مبني على ورقتين بحثيتين')}</Heading>
            <Text type="body" color="secondary">
              {t(
                'Paper 2 (Çalık, Kilimci and Küçükmanisa, 2026) scores Arabic transcripts from seven speech models against the reference text. We reproduce it, fine-tune Whisper on Quran recitation, and add WER, harakat checking, held-out reciters and a mistake test. Paper 3 brings a self-supervised Arabic Conformer (Ara-BEST-RQ) fine-tuned with CTC.',
                'تقيس الورقة 2 (Çalık وKilimci وKüçükmanisa، 2026) نصوص سبعة نماذج كلام عربية مقابل النص المرجعي. أعدنا تنفيذها، وضبطنا Whisper على التلاوة، وأضفنا معدل WER وتدقيق الحركات وقرّاء جددًا واختبارًا للأخطاء. وتضيف الورقة 3 نموذج Conformer عربيًا ذاتي التعلّم (Ara-BEST-RQ) مضبوطًا بـ CTC.',
              )}
            </Text>
            <HStack gap={3} wrap="wrap">
              <Button label={t('How it works', 'كيف يعمل')} variant="secondary" href="/method" />
              <Button label={t('Team and credits', 'الفريق والمصادر')} variant="ghost" href="/about" />
            </HStack>
          </VStack>
          <Grid columns={2} gap={3}>
            <Card padding={5}>
              <VStack gap={1}>
                <Text type="supporting" color="secondary">Whisper small</Text>
                <Heading level={3}>{t('29.8% → 11.2%', 'من 29.8% إلى 11.2%')}</Heading>
                <Text type="supporting" color="secondary">{t('WER before and after fine-tuning', 'معدل WER قبل الضبط وبعده')}</Text>
              </VStack>
            </Card>
            <Card padding={5}>
              <VStack gap={1}>
                <Text type="supporting" color="secondary">{t('Best of the paper\u2019s 7', 'الأفضل بين نماذج الورقة السبعة')}</Text>
                <Heading level={3}>7.5%</Heading>
                <Text type="supporting" color="secondary">{t('Whisper large-v3, untuned', 'Whisper large-v3 بلا ضبط')}</Text>
              </VStack>
            </Card>
            <Card padding={5}>
              <VStack gap={1}>
                <Text type="supporting" color="secondary">{t('Verse prompt', 'تلقين الآية')}</Text>
                <Heading level={3}>1.0%</Heading>
                <Text type="supporting" color="secondary">{t('turbo WER when told the verse', 'معدل WER لنموذج turbo عند إخباره بالآية')}</Text>
              </VStack>
            </Card>
            <Card padding={5}>
              <VStack gap={1}>
                <Text type="supporting" color="secondary">{t('Paper 3 on MASC', 'الورقة 3 على MASC')}</Text>
                <Heading level={3}>34.1%</Heading>
                <Text type="supporting" color="secondary">{t('WER on general Arabic speech', 'معدل WER على كلام عربي عام')}</Text>
              </VStack>
            </Card>
          </Grid>
        </Grid>
      </Section>
    </VStack>
  );
}
