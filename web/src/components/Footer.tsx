import * as stylex from '@stylexjs/stylex';
import {Divider} from '@astryxdesign/core/Divider';
import {Grid} from '@astryxdesign/core/Grid';
import {Link} from '@astryxdesign/core/Link';
import {VStack} from '@astryxdesign/core/Stack';
import {Text} from '@astryxdesign/core/Text';

const styles = stylex.create({
  footer: {maxWidth: 1180, marginInline: 'auto', width: '100%', paddingTop: 48},
});

export default function Footer() {
  return (
    <footer {...stylex.props(styles.footer)}>
      <VStack gap={6}>
        <Divider />
        <Grid columns={{minWidth: 200}} gap={6}>
          <VStack gap={2}>
            <Text type="label">Tilawa</Text>
            <Text type="supporting" color="secondary">
              A Quran recitation checker. Speech Processing course project, Faculty of Engineering, Alexandria
              University.
            </Text>
          </VStack>
          <VStack gap={2}>
            <Text type="label">Pages</Text>
            <Link href="/check" size="sm">Check a recitation</Link>
            <Link href="/results" size="sm">Results</Link>
            <Link href="/method" size="sm">How it works</Link>
            <Link href="/about" size="sm">About and credits</Link>
          </VStack>
          <VStack gap={2}>
            <Text type="label">Code and models</Text>
            <Link href="https://github.com/AhmedAlaa8100/tilawa-quran-checker" isExternalLink size="sm">Site source code</Link>
            <Link href="https://github.com/m-shalll/Quran-Recitation-ASR" isExternalLink size="sm">Training and evaluation code</Link>
            <Link href="https://huggingface.co/m-shalll/whisper-small-quran" isExternalLink size="sm">Whisper small (fine-tuned)</Link>
            <Link href="https://huggingface.co/m-shalll/whisper-large-v3-turbo-quran" isExternalLink size="sm">Whisper large-v3-turbo (fine-tuned)</Link>
            <Link href="https://huggingface.co/datasets/m-shalll/quran-asr-results" isExternalLink size="sm">Evaluation results</Link>
          </VStack>
          <VStack gap={2}>
            <Text type="label">Data</Text>
            <Text type="supporting" color="secondary">
              Audio: EveryAyah (Tarteel AI). Quran text: Tanzil Project (CC BY 3.0). Paper 3: MASC corpus and Elyadata's
              Ara-BEST-RQ.
            </Text>
          </VStack>
        </Grid>
        <Text type="supporting" color="secondary">
          This tool helps practice; it is not a substitute for a qualified teacher.
        </Text>
      </VStack>
    </footer>
  );
}
