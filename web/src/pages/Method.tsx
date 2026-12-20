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

const PIPELINE = [
  {
    title: 'Audio in',
    body: 'A browser recording (WebM/Opus) or an uploaded file is decoded to 16 kHz mono. Clips up to 60 seconds are accepted; silence and clipped audio are rejected with a message.',
  },
  {
    title: 'Speech recognition',
    body: 'The chosen model transcribes the audio. Whisper returns several beam hypotheses with per-word probabilities; the Ara-BEST-RQ model decodes its CTC output and also returns word confidences and alternatives.',
  },
  {
    title: 'Normalisation',
    body: 'Both texts are normalised the same way: tatweel and Quranic annotation marks removed, alef forms unified. With harakat checking the vowel marks are kept; otherwise they are stripped.',
  },
  {
    title: 'Word alignment',
    body: 'A Levenshtein alignment over words pairs each expected word with what was heard: correct, substituted, deleted or inserted. A substitution that differs only in vowels is reported as a vowel mistake.',
  },
  {
    title: 'Confidence check',
    body: 'Words the recognizer heard with low confidence are marked unsure, so that a recognition error is not presented as the reciter\u2019s mistake.',
  },
  {
    title: 'Scores and explanation',
    body: 'WER and CER, the three similarity scores from Paper 2 (cosine, TF-IDF cosine, Euclidean), and, if configured, a short explanation written by a language model.',
  },
];

type ModelRow = {id: string; model: string; paper: string; arch: string; data: string; vowels: string};
const MODELS: ModelRow[] = [
  {id: 'small', model: 'Whisper small (fine-tuned)', paper: 'Paper 2', arch: 'Encoder-decoder transformer, 244M', data: 'EveryAyah recitations, 3 epochs', vowels: 'Yes'},
  {id: 'turbo', model: 'Whisper large-v3-turbo (fine-tuned)', paper: 'Paper 2', arch: 'Encoder-decoder transformer, 809M', data: 'EveryAyah recitations', vowels: 'Yes'},
  {id: 'p3', model: 'Ara-BEST-RQ + CTC', paper: 'Paper 3', arch: 'Conformer, self-supervised (BEST-RQ), 300M', data: 'MASC general Arabic, 15 epochs', vowels: 'No'},
];

export default function Method() {
  return (
    <VStack gap={10}>
      <VStack gap={3} xstyle={styles.prose}>
        <Heading level={1}>How it works</Heading>
        <Text type="body" color="secondary">
          Tilawa turns a recitation into text with a speech model, lines that text up with the verse, and reports every
          difference. This page explains each step and the models behind it.
        </Text>
      </VStack>

      <VStack gap={5}>
        <Heading level={2}>The checking pipeline</Heading>
        <Grid columns={{minWidth: 320}} gap={4}>
          {PIPELINE.map((s, i) => (
            <Card key={s.title} padding={5}>
              <HStack gap={4} vAlign="start">
                <span {...stylex.props(styles.step)}>{i + 1}</span>
                <VStack gap={2}>
                  <Heading level={3}>{s.title}</Heading>
                  <Text type="body" color="secondary">
                    {s.body}
                  </Text>
                </VStack>
              </HStack>
            </Card>
          ))}
        </Grid>
      </VStack>

      <VStack gap={4}>
        <Heading level={2}>The models</Heading>
        <Table<ModelRow>
          data={MODELS}
          idKey="id"
          columns={[
            {key: 'model', header: 'Model', renderCell: r => <Text type="body" weight="semibold">{r.model}</Text>},
            {key: 'paper', header: 'Paper', renderCell: r => <Badge label={r.paper} variant={r.paper === 'Paper 2' ? 'info' : 'warning'} />},
            {key: 'arch', header: 'Architecture'},
            {key: 'data', header: 'Fine-tuned on'},
            {key: 'vowels', header: 'Writes vowels'},
          ]}
        />
      </VStack>

      <Grid columns={{minWidth: 340}} gap={6}>
        <VStack gap={3}>
          <Badge label="Paper 2" variant="info" />
          <Heading level={3}>Pronunciation errors with transformer ASR and an LLM</Heading>
          <Text type="body" color="secondary">
            Çalık, Kilimci and Küçükmanisa (Kocaeli Journal of Science and Engineering, 2026) transcribe Arabic sentences
            with seven models (three Wav2Vec2 variants and four Whisper sizes), score the transcripts against the
            reference with cosine, TF-IDF cosine and Euclidean distance, and use a language model to explain the
            differences.
          </Text>
          <Text type="body" color="secondary">
            We reproduce all seven models on Quran recitation, then go further: fine-tuning Whisper small and
            large-v3-turbo, adding WER and CER, keeping diacritics to check harakat, testing on reciters held out from
            training, and measuring the checker on planted word, letter and vowel mistakes.
          </Text>
        </VStack>
        <VStack gap={3}>
          <Badge label="Paper 3" variant="warning" />
          <Heading level={3}>Self-supervised Conformer with CTC</Heading>
          <Text type="body" color="secondary">
            Paper 3 starts from Ara-BEST-RQ, a 300M-parameter Conformer pre-trained on Arabic speech with the BEST-RQ
            objective (random-projection quantisation). A three-layer feed-forward head and a CTC output layer over a
            SentencePiece vocabulary are added and fine-tuned on MASC, a large corpus of general Arabic speech.
          </Text>
          <Text type="body" color="secondary">
            CTC predicts characters frame by frame without a decoder, which makes it fast and lets every word carry a
            confidence. Because MASC is transcribed without diacritics, this model checks letters and words but not
            harakat.
          </Text>
        </VStack>
      </Grid>

      <Divider />

      <VStack gap={4} xstyle={styles.prose}>
        <Heading level={2}>Limits</Heading>
        <Banner
          status="warning"
          title="A speech model can mishear a correct recitation"
          description="Unsure words are outlined, but a confident recognition error still looks like a mistake. Treat the result as a pointer to listen again, and confirm with a teacher."
        />
        <Text type="body" color="secondary">
          The verse prompt makes recognition much more accurate (1.0% WER for turbo) but biases the model towards the
          expected text, so it can hide a real mistake; it is off by default. Tajweed rules such as madd lengths and
          ghunna are not checked: the models output letters and vowels only.
        </Text>
        <HStack gap={3}>
          <Button label="Try the checker" variant="primary" href="/check" />
          <Button label="See the numbers" variant="secondary" href="/results" />
        </HStack>
      </VStack>
    </VStack>
  );
}
