// Everything a check returns: the verdict, the marked verse, what was heard, alternatives, metrics and timing.
import * as stylex from '@stylexjs/stylex';
import {colorVars} from '@astryxdesign/core/theme/tokens.stylex';
import {VStack, HStack} from '@astryxdesign/core/Stack';
import {Grid} from '@astryxdesign/core/Grid';
import {Card} from '@astryxdesign/core/Card';
import {Heading, Text} from '@astryxdesign/core/Text';
import {Badge} from '@astryxdesign/core/Badge';
import {Banner} from '@astryxdesign/core/Banner';
import {Divider} from '@astryxdesign/core/Divider';
import {Icon} from '@astryxdesign/core/Icon';
import {Markdown} from '@astryxdesign/core/Markdown';
import {InfoTip} from '@astryxdesign/core/InfoTip';
import {Collapsible} from '@astryxdesign/core/Collapsible';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {CheckCircleIcon, ExclamationTriangleIcon, SparklesIcon} from '@heroicons/react/24/outline';
import VerseView, {ConfidenceLegend, ConfidenceView, Legend, arabic} from './VerseView';
import {pct, type CheckResult} from '../api';
import {countAr, useLang} from '../i18n';

const styles = stylex.create({
  stale: {opacity: 0.5, transitionProperty: 'opacity', transitionDuration: '200ms'},
  big: {fontVariantNumeric: 'tabular-nums'},
  good: {color: colorVars['--color-text-success']},
  bad: {color: colorVars['--color-text-error']},
  heard: {fontSize: '1.3rem', lineHeight: 2},
});

function Stat({label, value, hint, tone}: {label: string; value: string; hint?: string; tone?: 'good' | 'bad'}) {
  return (
    <Card padding={4} variant="muted">
      <VStack gap={1}>
        <HStack gap={1} vAlign="center">
          <Text type="supporting" color="secondary">
            {label}
          </Text>
          {hint && <InfoTip content={hint} />}
        </HStack>
        <Heading level={3} xstyle={[styles.big, tone && styles[tone]]}>
          {value}
        </Heading>
      </VStack>
    </Card>
  );
}

export default function ResultPanel({result: r, isStale}: {result: CheckResult; isStale?: boolean}) {
  const m = r.metrics;
  const mistakes = m.words_wrong + (m.vowel_mistakes ?? 0);
  const perfect = mistakes === 0;
  const unsure = r.words.filter(w => w.unsure).length;
  const {t, isAr} = useLang();

  return (
    <VStack gap={4} xstyle={isStale && styles.stale}>
      <Card padding={6}>
        <VStack gap={4}>
          <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
            <HStack gap={2} vAlign="center">
              <Icon
                icon={perfect ? CheckCircleIcon : ExclamationTriangleIcon}
                size="lg"
                color={perfect ? 'success' : 'warning'}
              />
              <Heading level={2}>
                {perfect
                  ? t('No mistakes found', 'لا توجد أخطاء')
                  : isAr
                    ? `${countAr(mistakes, 'خطأ واحد', 'خطآن', 'أخطاء', 'خطأً')}`
                    : `${mistakes} mistake${mistakes === 1 ? '' : 's'} found`}
              </Heading>
            </HStack>
            <HStack gap={2} wrap="wrap">
              <Badge label={r.model_name} variant="info" />
              <Badge label={r.harakat ? t('harakat checked', 'الحركات مدقَّقة') : t('letters only', 'الحروف فقط')} />
              {r.prompted && <Badge label={t('verse prompt', 'تلقين الآية')} variant="warning" />}
            </HStack>
          </HStack>
          <VerseView words={r.words} />
          <Divider />
          <Legend showVowel={r.harakat} />
          {unsure > 0 && (
            <Text type="supporting" color="secondary">
              {isAr
                ? `${countAr(unsure, 'كلمة واحدة', 'كلمتان', 'كلمات', 'كلمة')} سُمعت بثقة منخفضة (إطار منقّط): استمع مجددًا قبل أن تعدّها خطأً.`
                : `${unsure} word${unsure === 1 ? ' was' : 's were'} heard with low confidence (dotted outline): listen again before counting ${unsure === 1 ? 'it' : 'them'} as a mistake.`}
            </Text>
          )}
        </VStack>
      </Card>

      {r.notes.map(n => (
        <Banner key={n} status="warning" title={n} />
      ))}

      <Grid columns={{minWidth: 130}} gap={3}>
        <Stat
          label={t('Words wrong', 'كلمات خاطئة')}
          value={`${m.words_wrong} / ${m.total_words}`}
          tone={m.words_wrong ? 'bad' : 'good'}
          hint={t('Wrong, missing or extra words against the expected verse.', 'الكلمات الخاطئة أو الناقصة أو الزائدة مقارنةً بالآية.')}
        />
        <Stat
          label={t('Vowel mistakes', 'أخطاء الحركات')}
          value={m.vowel_mistakes == null ? '–' : String(m.vowel_mistakes)}
          tone={m.vowel_mistakes ? 'bad' : m.vowel_mistakes === 0 ? 'good' : undefined}
          hint={t('Words whose letters are right but a haraka differs. Only with harakat checking.', 'كلمات حروفها صحيحة لكن حركةً فيها مختلفة. مع تدقيق الحركات فقط.')}
        />
        <Stat
          label={t('Transcript WER', 'معدل WER للنص')}
          value={pct(m.wer)}
          hint={t(
            'Word error rate of the raw transcript (diacritics removed). It also counts words split or joined in connected recitation, which the word check above accepts.',
            'معدل خطأ الكلمات للنص المسموع كما هو (بلا حركات). ويحتسب أيضًا الكلمات المفصولة أو الموصولة في الوصل، والتي يقبلها التدقيق أعلاه.',
          )}
        />
        <Stat label={t('CER', 'معدل CER')} value={pct(m.cer)} hint={t('Character error rate (diacritics removed).', 'معدل خطأ الحروف (بلا حركات).')} />
      </Grid>

      {r.explanation && (
        <Card padding={5}>
          <VStack gap={3}>
            <HStack gap={2} vAlign="center">
              <Icon icon={SparklesIcon} size="md" color="accent" />
              <Heading level={3}>{t('Explanation', 'الشرح')}</Heading>
            </HStack>
            <Markdown density="compact">{r.explanation}</Markdown>
            <Text type="supporting" color="secondary">
              {t(
                'Written by a language model from the two texts: check it against a teacher.',
                'كتبه نموذج لغوي من النصّين: راجعه مع معلّم.',
              )}
            </Text>
          </VStack>
        </Card>
      )}

      <Card padding={5}>
        <VStack gap={3}>
          <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
            <Heading level={3}>{t('What the model heard', 'ما سمعه النموذج')}</Heading>
            {m.confidence != null && <Badge label={`${t('average confidence', 'متوسط الثقة')} ${Math.round(m.confidence * 100)}%`} />}
          </HStack>
          {r.heard_words?.length ? (
            <VStack gap={2}>
              <ConfidenceView words={r.heard_words} />
              <ConfidenceLegend />
            </VStack>
          ) : (
            <p lang="ar" {...stylex.props(arabic.naskh, styles.heard)}>
              {r.heard || t('(nothing recognised)', '(لم يُتعرَّف على شيء)')}
            </p>
          )}
          {r.alternatives.length > 1 && (
            <Collapsible trigger={<Text type="label">
                  {t('Other likely transcripts', 'نصوص محتملة أخرى')} ({r.alternatives.length - 1})
                </Text>}>
              <VStack gap={2}>
                {r.alternatives.slice(1).map((a, i) => (
                  <HStack key={i} gap={3} hAlign="between" vAlign="center">
                    <p lang="ar" {...stylex.props(arabic.naskh)}>
                      {a.text}
                    </p>
                    <Badge label={a.score.toFixed(2)} />
                  </HStack>
                ))}
              </VStack>
            </Collapsible>
          )}
        </VStack>
      </Card>

      <Card padding={5}>
        <Collapsible trigger={<Text type="label">{t('Paper 2 similarity scores and timing', 'مقاييس التشابه من الورقة 2 والتوقيت')}</Text>}>
          <MetadataList columns="multi">
            <MetadataListItem label={t('Cosine similarity', 'تشابه جيب التمام')}>{m.cosine.toFixed(3)}</MetadataListItem>
            <MetadataListItem label={t('TF-IDF cosine', 'تشابه TF-IDF')}>{m.tfidf_cosine.toFixed(3)}</MetadataListItem>
            <MetadataListItem label={t('Euclidean distance', 'المسافة الإقليدية')}>{m.euclidean.toFixed(3)}</MetadataListItem>
            <MetadataListItem label={t('Audio length', 'طول الصوت')}>{r.timing.seconds.toFixed(1)} {t('s', 'ث')}</MetadataListItem>
            <MetadataListItem label={t('Processing time', 'زمن المعالجة')}>{r.timing.latency.toFixed(2)} {t('s', 'ث')}</MetadataListItem>
            <MetadataListItem label={t('Real-time factor', 'معامل الزمن الحقيقي')}>{r.timing.rtf.toFixed(2)}</MetadataListItem>
          </MetadataList>
        </Collapsible>
      </Card>
    </VStack>
  );
}
