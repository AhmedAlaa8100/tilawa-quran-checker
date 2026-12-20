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
  const low = r.heard_words.filter(w => w.confidence < 0.5).length;
  return (
    <VStack gap={5} xstyle={isStale && styles.stale}>
      <Card padding={6}>
        <VStack gap={4}>
          <VStack gap={2}>
            <Heading level={2}>Transcript</Heading>
            <HStack gap={2} wrap="wrap">
              <Badge label={r.model_name} variant={r.paper === 2 ? 'info' : 'warning'} />
              <Badge label="transcription only" />
            </HStack>
          </VStack>
          {r.heard_words.length ? (
            <VStack gap={3}>
              <ConfidenceView words={r.heard_words} />
              <ConfidenceLegend />
            </VStack>
          ) : (
            <p lang="ar" {...stylex.props(arabic.naskh, styles.plain)}>
              {r.heard || '(no speech recognised)'}
            </p>
          )}
          <Text type="supporting" color="secondary">
            A general Arabic recognizer: it writes what it hears, without vowels, and does not compare it with any
            text. A low score marks a word the model was unsure of.
          </Text>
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

      <Grid columns={{minWidth: 130}} gap={3}>
        <Stat label="Words" value={String(r.heard_words.length || (r.heard ? r.heard.split(/\s+/).length : 0))} />
        <Stat label="Average confidence" value={r.confidence != null ? `${Math.round(r.confidence * 100)}%` : '–'} />
        <Stat label="Low-confidence words" value={String(low)} />
      </Grid>

      <Card padding={5}>
        <Collapsible trigger={<Text type="label">Timing</Text>}>
          <MetadataList columns="multi">
            <MetadataListItem label="Audio length">{r.seconds.toFixed(1)} s</MetadataListItem>
            <MetadataListItem label="Processing time">{r.latency.toFixed(2)} s</MetadataListItem>
            <MetadataListItem label="Real-time factor">{r.rtf.toFixed(2)}</MetadataListItem>
          </MetadataList>
        </Collapsible>
      </Card>
    </VStack>
  );
}
