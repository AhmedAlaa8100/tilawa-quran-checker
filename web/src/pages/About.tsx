import {VStack, HStack} from '@astryxdesign/core/Stack';
import {Grid} from '@astryxdesign/core/Grid';
import {Card} from '@astryxdesign/core/Card';
import {Heading, Text} from '@astryxdesign/core/Text';
import {Avatar} from '@astryxdesign/core/Avatar';
import {Link} from '@astryxdesign/core/Link';
import {Section} from '@astryxdesign/core/Section';

const TEAM = [
  {name: 'Ahmed Alaa', id: '8578'},
  {name: 'Hossam Eldin Elshazly', id: '8971'},
  {name: 'Mahmoud Waleed', id: '8958'},
  {name: 'Mohamed Ahmed Shal', id: '8909'},
];

const CREDITS = [
  {what: 'Recitation audio', who: 'EveryAyah, via the Tarteel AI dataset', href: 'https://everyayah.com'},
  {what: 'Quran text', who: 'Tanzil Project (CC BY 3.0)', href: 'https://tanzil.net'},
  {what: 'Base speech models', who: 'OpenAI Whisper; Wav2Vec2 Arabic models from the Hugging Face Hub', href: 'https://huggingface.co/openai'},
  {what: 'Paper 3 base model', who: 'Ara-BEST-RQ (Elyadata), SpeechBrain', href: 'https://speechbrain.github.io'},
  {what: 'Paper 3 data', who: 'MASC: Massive Arabic Speech Corpus', href: 'https://ieee-dataport.org/open-access/masc-massive-arabic-speech-corpus'},
  {what: 'Mistake recordings', who: 'IqraEval / QuranMB benchmark', href: 'https://huggingface.co/IqraEval'},
  {what: 'Design system', who: 'Astryx', href: 'https://github.com/meta/astryx'},
];

export default function About() {
  return (
    <VStack gap={10}>
      <VStack gap={3}>
        <Heading level={1}>About</Heading>
        <Text type="body" color="secondary">
          Tilawa is the deployment of our Speech Processing course project at the Faculty of Engineering, Alexandria
          University: two published methods for Arabic speech recognition, implemented, evaluated and served side by side.
        </Text>
      </VStack>

      <VStack gap={4}>
        <Heading level={2}>Team</Heading>
        <Grid columns={{minWidth: 220}} gap={4}>
          {TEAM.map(m => (
            <Card key={m.id} padding={5}>
              <HStack gap={3} vAlign="center">
                <Avatar name={m.name} size="lg" />
                <VStack gap={0.5}>
                  <Text type="label">{m.name}</Text>
                  <Text type="supporting" color="secondary">
                    ID {m.id}
                  </Text>
                </VStack>
              </HStack>
            </Card>
          ))}
        </Grid>
      </VStack>

      <Section variant="muted" padding={6}>
        <VStack gap={3}>
          <Heading level={2}>Papers</Heading>
          <Text type="body">
            Paper 2: M. Çalık, Z. H. Kilimci, A. Küçükmanisa, “Detection of pronunciation errors in Arabic sentences using
            LLM with voice-based transformer models”, Kocaeli Journal of Science and Engineering, 2026.{' '}
            <Link href="https://doi.org/10.34088/kojose.1867692" isExternalLink>doi:10.34088/kojose.1867692</Link>
          </Text>
          <Text type="body">
            Paper 3: Ara-BEST-RQ self-supervised Conformer fine-tuned with CTC for Arabic speech recognition.{' '}
            <Link href="https://github.com/MahmoudWaleed1/Speech-ASR/tree/Paper3" isExternalLink>Implementation</Link>
          </Text>
        </VStack>
      </Section>

      <VStack gap={4}>
        <Heading level={2}>Credits</Heading>
        <Grid columns={{minWidth: 280}} gap={3}>
          {CREDITS.map(c => (
            <Card key={c.what} padding={4}>
              <VStack gap={1}>
                <Text type="supporting" color="secondary">
                  {c.what}
                </Text>
                <Link href={c.href} isExternalLink>
                  {c.who}
                </Link>
              </VStack>
            </Card>
          ))}
        </Grid>
      </VStack>

      <VStack gap={2}>
        <Heading level={2}>Privacy</Heading>
        <Text type="body" color="secondary">
          Recordings are sent to the server only to be checked, processed in memory and never stored. With the AI
          explanation turned on, the two texts (not the audio) are sent to the configured language model provider.
        </Text>
      </VStack>
    </VStack>
  );
}
