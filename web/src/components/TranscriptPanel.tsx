// Transcription-only result (Paper 3): what the model heard, each word shaded by its confidence. No verse, no verdict.
import * as stylex from '@stylexjs/stylex';
import {VStack, HStack} from '@astryxdesign/core/Stack';
import {Grid} from '@astryxdesign/core/Grid';
import {Card} from '@astryxdesign/core/Card';
import {Heading, Text} from '@astryxdesign/core/Text';
import {Badge} from '@astryxdesign/core/Badge';
import {Collapsible} from '@astryxdesign/core/Collapsible';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {ConfidenceLegend, ConfidenceView, arabic} from './VerseView';
import type {TranscribeResult} from '../api';
import {useLang} from '../i18n';

const styles = stylex.create({
  stale: {opacity: 0.5, transitionProperty: 'opacity', transitionDuration: '200ms'},
  plain: {fontSize: '1.3rem', lineHeight: 2},
  big: {fontVariantNumeric: 'tabular-nums'},
});

function Stat({label, value}: {label: string; value: string}) {
  return (
    <Card padding={4} variant="muted">
      <VStack gap={1}>
        <Text type="supporting" color="secondary">
          {label}
        </Text>
        <Heading level={3} xstyle={styles.big}>
          {value}
        </Heading>
      </VStack>
    </Card>
  );
}

export default function TranscriptPanel({result: r, isStale}: {result: TranscribeResult; isStale?: boolean}) {
  const {t} = useLang();
  const low = r.heard_words.filter(w => w.confidence < 0.5).length;
  return (
    <VStack gap={5} xstyle={isStale && styles.stale}>
      <Card padding={6}>
        <VStack gap={4}>
          <VStack gap={2}>
            <Heading level={2}>{t('Transcript', 'النص المسموع')}</Heading>
            <HStack gap={2} wrap="wrap">
              <Badge label={r.model_name} variant={r.paper === 2 ? 'info' : 'warning'} />
              <Badge label={t('transcription only', 'كتابة فقط')} />
            </HStack>
          </VStack>
          {r.heard_words.length ? (
            <VStack gap={3}>
              <ConfidenceView words={r.heard_words} />
              <ConfidenceLegend />
            </VStack>
          ) : (
            <p lang="ar" {...stylex.props(arabic.naskh, styles.plain)}>
              {r.heard || t('(no speech recognised)', '(لم يُتعرَّف على كلام)')}
            </p>
          )}
          <Text type="supporting" color="secondary">
            {t(
              'A general Arabic recognizer: it writes what it hears, without vowels, and does not compare it with any text. A low score marks a word the model was unsure of.',
              'نموذج تعرّف عربي عام: يكتب ما يسمعه بلا حركات، ولا يقارنه بأي نص. النسبة المنخفضة تعني كلمة لم يكن النموذج متأكدًا منها.',
            )}
          </Text>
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

      <Grid columns={{minWidth: 130}} gap={3}>
        <Stat label={t('Words', 'الكلمات')} value={String(r.heard_words.length || (r.heard ? r.heard.split(/\s+/).length : 0))} />
        <Stat label={t('Average confidence', 'متوسط الثقة')} value={r.confidence != null ? `${Math.round(r.confidence * 100)}%` : '–'} />
        <Stat label={t('Low-confidence words', 'كلمات منخفضة الثقة')} value={String(low)} />
      </Grid>

      <Card padding={5}>
        <Collapsible trigger={<Text type="label">{t('Timing', 'التوقيت')}</Text>}>
          <MetadataList columns="multi">
            <MetadataListItem label={t('Audio length', 'طول الصوت')}>{r.seconds.toFixed(1)} {t('s', 'ث')}</MetadataListItem>
            <MetadataListItem label={t('Processing time', 'زمن المعالجة')}>{r.latency.toFixed(2)} {t('s', 'ث')}</MetadataListItem>
            <MetadataListItem label={t('Real-time factor', 'معامل الزمن الحقيقي')}>{r.rtf.toFixed(2)}</MetadataListItem>
          </MetadataList>
        </Collapsible>
      </Card>
    </VStack>
  );
}
