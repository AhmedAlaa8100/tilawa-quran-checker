import * as stylex from '@stylexjs/stylex';
import {colorVars, radiusVars} from '@astryxdesign/core/theme/tokens.stylex';
import {VStack, HStack} from '@astryxdesign/core/Stack';
import {Grid} from '@astryxdesign/core/Grid';
import {Card} from '@astryxdesign/core/Card';
import {Heading, Text} from '@astryxdesign/core/Text';
import {Badge} from '@astryxdesign/core/Badge';
import {Divider} from '@astryxdesign/core/Divider';
import {Table} from '@astryxdesign/core/Table';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {useLang} from '../i18n';

const styles = stylex.create({
  step: {
    width: 36,
    height: 36,
    flexShrink: 0,
    display: 'grid',
    placeItems: 'center',
    borderRadius: radiusVars['--radius-full'],
    backgroundColor: colorVars['--color-accent'],
    color: colorVars['--color-on-accent'],
    fontWeight: 600,
  },
  prose: {maxWidth: 760},
});

type Pair = readonly [string, string];

const PIPELINE: {title: Pair; body: Pair}[] = [
  {
    title: ['Audio in', 'استقبال الصوت'],
    body: [
      'A browser recording (WebM/Opus) or an uploaded file is decoded to 16 kHz mono. Clips up to 60 seconds are accepted; silence and clipped audio are rejected with a message.',
      'يُحوَّل تسجيل المتصفح (WebM/Opus) أو الملف المرفوع إلى صوت أحادي بتردد 16 كيلوهرتز. تُقبل المقاطع حتى 60 ثانية، ويُرفض الصمت والصوت المشوَّه برسالة توضيحية.',
    ],
  },
  {
    title: ['Speech recognition', 'التعرّف على الكلام'],
    body: [
      'The chosen model transcribes the audio. Whisper returns several beam hypotheses with per-word probabilities; the Ara-BEST-RQ model decodes its CTC output and also returns word confidences and alternatives.',
      'يكتب النموذج المختار الصوت نصًا. يعيد Whisper عدة فرضيات من البحث الشعاعي مع احتمال لكل كلمة، ويفك نموذج Ara-BEST-RQ مخرجات CTC ويعيد كذلك ثقة الكلمات وبدائل.',
    ],
  },
  {
    title: ['Normalisation', 'توحيد الكتابة'],
    body: [
      'Both texts are normalised the same way: tatweel and Quranic annotation marks removed, alef forms unified. With harakat checking the vowel marks are kept; otherwise they are stripped.',
      'يُوحَّد النصّان بالطريقة نفسها: تُحذف المدّة (التطويل) وعلامات الضبط القرآنية، وتُوحَّد أشكال الألف. مع تدقيق الحركات تُبقى الحركات، وإلا تُحذف.',
    ],
  },
  {
    title: ['Word alignment', 'محاذاة الكلمات'],
    body: [
      'A Levenshtein alignment over words pairs each expected word with what was heard: correct, substituted, deleted or inserted. A substitution that differs only in vowels is reported as a vowel mistake.',
      'تقابل محاذاة ليفنشتاين على مستوى الكلمات كل كلمة متوقعة بما سُمع: صحيحة أو مستبدلة أو محذوفة أو مُدرجة. والاستبدال الذي يختلف في الحركات فقط يُعدّ خطأ حركة.',
    ],
  },
  {
    title: ['Confidence check', 'فحص الثقة'],
    body: [
      'Words the recognizer heard with low confidence are marked unsure, so that a recognition error is not presented as the reciter\u2019s mistake.',
      'الكلمات التي سمعها النموذج بثقة منخفضة تُعلَّم بأنها غير مؤكدة، حتى لا يُعرض خطأ التعرّف على أنه خطأ القارئ.',
    ],
  },
  {
    title: ['Scores and explanation', 'المقاييس والشرح'],
    body: [
      'WER and CER, the three similarity scores from Paper 2 (cosine, TF-IDF cosine, Euclidean), and, if configured, a short explanation written by a language model.',
      'معدلا WER وCER، ومقاييس التشابه الثلاثة من الورقة 2 (جيب التمام، وجيب التمام بأوزان TF-IDF، والمسافة الإقليدية)، وشرح قصير يكتبه نموذج لغوي إن كان مهيّأً.',
    ],
  },
];

type ModelRow = {id: string; model: string; paper: 2 | 3; arch: Pair; data: Pair; vowels: boolean};
const MODELS: ModelRow[] = [
  {
    id: 'small',
    model: 'Whisper small (fine-tuned)',
    paper: 2,
    arch: ['Encoder-decoder transformer, 244M', 'محوّل مُرمِّز-مفكِّك، 244 مليون معامل'],
    data: ['EveryAyah recitations, 3 epochs', 'تلاوات EveryAyah، 3 حقب'],
    vowels: true,
  },
  {
    id: 'turbo',
    model: 'Whisper large-v3-turbo (fine-tuned)',
    paper: 2,
    arch: ['Encoder-decoder transformer, 809M', 'محوّل مُرمِّز-مفكِّك، 809 ملايين معامل'],
    data: ['EveryAyah recitations', 'تلاوات EveryAyah'],
    vowels: true,
  },
  {
    id: 'p3',
    model: 'Ara-BEST-RQ + CTC',
    paper: 3,
    arch: ['Conformer, self-supervised (BEST-RQ), 300M', 'Conformer ذاتي التعلّم (BEST-RQ)، 300 مليون معامل'],
    data: ['MASC general Arabic, 15 epochs', 'مدونة MASC للعربية العامة، 15 حقبة'],
    vowels: false,
  },
];

export default function Method() {
  const {t} = useLang();
  const tl = (p: Pair) => t(p[0], p[1]);
  return (
    <VStack gap={10}>
      <VStack gap={3} xstyle={styles.prose}>
        <Heading level={1}>{t('How it works', 'كيف يعمل')}</Heading>
        <Text type="body" color="secondary">
          {t(
            'Tilawa turns a recitation into text with a speech model, lines that text up with the verse, and reports every difference. This page explains each step and the models behind it.',
            'يحوّل «تلاوة» التلاوة إلى نص بنموذج كلام، ثم يحاذي النص مع الآية ويُبلغ عن كل اختلاف. تشرح هذه الصفحة كل خطوة والنماذج المستخدمة.',
          )}
        </Text>
      </VStack>

      <VStack gap={5}>
        <Heading level={2}>{t('The checking pipeline', 'مراحل التدقيق')}</Heading>
        <Grid columns={{minWidth: 320}} gap={4}>
          {PIPELINE.map((s, i) => (
            <Card key={s.title[0]} padding={5}>
              <HStack gap={4} vAlign="start">
                <span {...stylex.props(styles.step)}>{i + 1}</span>
                <VStack gap={2}>
                  <Heading level={3}>{tl(s.title)}</Heading>
                  <Text type="body" color="secondary">
                    {tl(s.body)}
                  </Text>
                </VStack>
              </HStack>
            </Card>
          ))}
        </Grid>
      </VStack>

      <VStack gap={4}>
        <Heading level={2}>{t('The models', 'النماذج')}</Heading>
        <Table<ModelRow>
          data={MODELS}
          idKey="id"
          columns={[
            {key: 'model', header: t('Model', 'النموذج'), renderCell: r => <Text type="body" weight="semibold">{r.model}</Text>},
            {
              key: 'paper',
              header: t('Paper', 'الورقة'),
              renderCell: r => <Badge label={t(`Paper ${r.paper}`, `الورقة ${r.paper}`)} variant={r.paper === 2 ? 'info' : 'warning'} />,
            },
            {key: 'arch', header: t('Architecture', 'البنية'), renderCell: r => tl(r.arch)},
            {key: 'data', header: t('Fine-tuned on', 'بيانات الضبط'), renderCell: r => tl(r.data)},
            {key: 'vowels', header: t('Writes vowels', 'يكتب الحركات'), renderCell: r => (r.vowels ? t('Yes', 'نعم') : t('No', 'لا'))},
          ]}
        />
      </VStack>

      <Grid columns={{minWidth: 340}} gap={6}>
        <VStack gap={3}>
          <Badge label={t('Paper 2', 'الورقة 2')} variant="info" />
          <Heading level={3}>{t('Pronunciation errors with transformer ASR and an LLM', 'أخطاء النطق بمحوّلات التعرّف على الكلام ونموذج لغوي')}</Heading>
          <Text type="body" color="secondary">
            {t(
              'Çalık, Kilimci and Küçükmanisa (Kocaeli Journal of Science and Engineering, 2026) transcribe Arabic sentences with seven models (three Wav2Vec2 variants and four Whisper sizes), score the transcripts against the reference with cosine, TF-IDF cosine and Euclidean distance, and use a language model to explain the differences.',
              'يكتب Çalık وKilimci وKüçükmanisa (مجلة كوجالي للعلوم والهندسة، 2026) جملًا عربية بسبعة نماذج (ثلاثة من Wav2Vec2 وأربعة أحجام من Whisper)، ويقيسون النصوص مقابل المرجع بجيب التمام وجيب التمام بأوزان TF-IDF والمسافة الإقليدية، ويستعينون بنموذج لغوي لشرح الفروق.',
            )}
          </Text>
          <Text type="body" color="secondary">
            {t(
              'We reproduce all seven models on Quran recitation, then go further: fine-tuning Whisper small and large-v3-turbo, adding WER and CER, keeping diacritics to check harakat, testing on reciters held out from training, and measuring the checker on planted word, letter and vowel mistakes.',
              'أعدنا تنفيذ النماذج السبعة على تلاوة القرآن، ثم ذهبنا أبعد: ضبطنا Whisper small وlarge-v3-turbo، وأضفنا WER وCER، وأبقينا التشكيل لتدقيق الحركات، واختبرنا على قرّاء لم يشاركوا في التدريب، وقِسنا المدقق على أخطاء مزروعة في الكلمات والحروف والحركات.',
            )}
          </Text>
        </VStack>
        <VStack gap={3}>
          <Badge label={t('Paper 3', 'الورقة 3')} variant="warning" />
          <Heading level={3}>{t('Self-supervised Conformer with CTC', 'Conformer ذاتي التعلّم مع CTC')}</Heading>
          <Text type="body" color="secondary">
            {t(
              'Paper 3 starts from Ara-BEST-RQ, a 300M-parameter Conformer pre-trained on Arabic speech with the BEST-RQ objective (random-projection quantisation). A three-layer feed-forward head and a CTC output layer over a SentencePiece vocabulary are added and fine-tuned on MASC, a large corpus of general Arabic speech.',
              'تبدأ الورقة 3 من Ara-BEST-RQ، وهو Conformer بـ 300 مليون معامل مُدرَّب مسبقًا على الكلام العربي بهدف BEST-RQ (التكميم بالإسقاط العشوائي). تُضاف إليه رأس أمامية من ثلاث طبقات وطبقة خرج CTC على مفردات SentencePiece، ثم يُضبط على MASC، وهي مدونة كبيرة للكلام العربي العام.',
            )}
          </Text>
          <Text type="body" color="secondary">
            {t(
              'CTC predicts characters frame by frame without a decoder, which makes it fast and lets every word carry a confidence. Because MASC is transcribed without diacritics, this model writes letters and words but not harakat; on this site it only transcribes.',
              'يتنبأ CTC بالحروف إطارًا بإطار دون مفكِّك، فيكون سريعًا وتحمل كل كلمة نسبة ثقة. ولأن MASC مكتوبة بلا تشكيل، يكتب هذا النموذج الحروف والكلمات دون الحركات، ولذا يُستخدم في هذا الموقع للتفريغ فقط.',
            )}
          </Text>
        </VStack>
      </Grid>

      <Divider />

      <VStack gap={4} xstyle={styles.prose}>
        <Heading level={2}>{t('Limits', 'الحدود')}</Heading>
        <Banner
          status="warning"
          title={t('A speech model can mishear a correct recitation', 'قد يخطئ نموذج الكلام في سماع تلاوة صحيحة')}
          description={t(
            'Unsure words are outlined, but a confident recognition error still looks like a mistake. Treat the result as a pointer to listen again, and confirm with a teacher.',
            'الكلمات غير المؤكدة محاطة بإطار، لكن خطأ التعرّف الواثق يبدو كأنه خطأ. اعتبر النتيجة إشارة لإعادة الاستماع، وتأكد مع معلّم.',
          )}
        />
        <Text type="body" color="secondary">
          {t(
            'The verse prompt makes recognition much more accurate (1.0% WER for turbo) but biases the model towards the expected text, so it can hide a real mistake; it is off by default. Tajweed rules such as madd lengths and ghunna are not checked: the models output letters and vowels only.',
            'تلقين الآية يرفع دقة التعرّف كثيرًا (WER بنسبة 1.0% لنموذج turbo)، لكنه يميل بالنموذج نحو النص المتوقع فقد يُخفي خطأً حقيقيًا، ولذا هو معطّل افتراضيًا. أحكام التجويد كمقادير المدّ والغنّة لا تُدقَّق: النماذج تُخرج الحروف والحركات فقط.',
          )}
        </Text>
        <HStack gap={3}>
          <Button label={t('Try the checker', 'جرّب المدقق')} variant="primary" href="/check" />
          <Button label={t('See the numbers', 'شاهد الأرقام')} variant="secondary" href="/results" />
        </HStack>
      </VStack>
    </VStack>
  );
}
