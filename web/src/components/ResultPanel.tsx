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
                {perfect ? 'No mistakes found' : `${mistakes} mistake${mistakes === 1 ? '' : 's'} found`}
              </Heading>
            </HStack>
            <HStack gap={2} wrap="wrap">
              <Badge label={r.model_name} variant="info" />
              <Badge label={r.harakat ? 'harakat checked' : 'letters only'} />
              {r.prompted && <Badge label="verse prompt" variant="warning" />}
            </HStack>
          </HStack>
          <VerseView words={r.words} />
          <Divider />
          <Legend showVowel={r.harakat} />
          {unsure > 0 && (
            <Text type="supporting" color="secondary">
              {unsure} word{unsure === 1 ? ' was' : 's were'} heard with low confidence (dotted outline): listen again
              before counting {unsure === 1 ? 'it' : 'them'} as a mistake.
            </Text>
          )}
        </VStack>
      </Card>

      {r.notes.map(n => (
        <Banner key={n} status="warning" title={n} />
      ))}

      <Grid columns={{minWidth: 130}} gap={3}>
        <Stat
          label="Words wrong"
          value={`${m.words_wrong} / ${m.total_words}`}
          tone={m.words_wrong ? 'bad' : 'good'}
          hint="Wrong, missing or extra words against the expected verse."
        />
        <Stat
          label="Vowel mistakes"
          value={m.vowel_mistakes == null ? '–' : String(m.vowel_mistakes)}
          tone={m.vowel_mistakes ? 'bad' : m.vowel_mistakes === 0 ? 'good' : undefined}
          hint="Words whose letters are right but a haraka differs. Only with harakat checking."
        />
        <Stat label="Transcript WER" value={pct(m.wer)} hint="Word error rate of the raw transcript (diacritics removed). It also counts words split or joined in connected recitation, which the word check above accepts." />
        <Stat label="CER" value={pct(m.cer)} hint="Character error rate (diacritics removed)." />
      </Grid>

      {r.explanation && (
        <Card padding={5}>
          <VStack gap={3}>
            <HStack gap={2} vAlign="center">
              <Icon icon={SparklesIcon} size="md" color="accent" />
              <Heading level={3}>Explanation</Heading>
            </HStack>
            <Markdown density="compact">{r.explanation}</Markdown>
            <Text type="supporting" color="secondary">
              Written by a language model from the two texts: check it against a teacher.
            </Text>
          </VStack>
        </Card>
      )}

      <Card padding={5}>
        <VStack gap={3}>
          <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
            <Heading level={3}>What the model heard</Heading>
            {m.confidence != null && <Badge label={`average confidence ${Math.round(m.confidence * 100)}%`} />}
          </HStack>
          {r.heard_words?.length ? (
            <VStack gap={2}>
              <ConfidenceView words={r.heard_words} />
              <ConfidenceLegend />
            </VStack>
          ) : (
            <p lang="ar" {...stylex.props(arabic.naskh, styles.heard)}>
              {r.heard || '(nothing recognised)'}
            </p>
          )}
          {r.alternatives.length > 1 && (
            <Collapsible trigger={<Text type="label">Other likely transcripts ({r.alternatives.length - 1})</Text>}>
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
        <Collapsible trigger={<Text type="label">Paper 2 similarity scores and timing</Text>}>
          <MetadataList columns="multi">
            <MetadataListItem label="Cosine similarity">{m.cosine.toFixed(3)}</MetadataListItem>
            <MetadataListItem label="TF-IDF cosine">{m.tfidf_cosine.toFixed(3)}</MetadataListItem>
            <MetadataListItem label="Euclidean distance">{m.euclidean.toFixed(3)}</MetadataListItem>
            <MetadataListItem label="Audio length">{r.timing.seconds.toFixed(1)} s</MetadataListItem>
            <MetadataListItem label="Processing time">{r.timing.latency.toFixed(2)} s</MetadataListItem>
            <MetadataListItem label="Real-time factor">{r.timing.rtf.toFixed(2)}</MetadataListItem>
          </MetadataList>
        </Collapsible>
      </Card>
    </VStack>
  );
}
