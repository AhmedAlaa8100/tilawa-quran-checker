import {useEffect, useMemo, useRef, useState} from 'react';
import * as stylex from '@stylexjs/stylex';
import {VStack, HStack} from '@astryxdesign/core/Stack';
import {Grid} from '@astryxdesign/core/Grid';
import {Card} from '@astryxdesign/core/Card';
import {Heading, Text} from '@astryxdesign/core/Text';
import {Button} from '@astryxdesign/core/Button';
import {Badge} from '@astryxdesign/core/Badge';
import {Icon} from '@astryxdesign/core/Icon';
import {Banner} from '@astryxdesign/core/Banner';
import {Divider} from '@astryxdesign/core/Divider';
import {Switch} from '@astryxdesign/core/Switch';
import {Selector} from '@astryxdesign/core/Selector';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {TextArea} from '@astryxdesign/core/TextArea';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {SelectableCard} from '@astryxdesign/core/SelectableCard';
import {SelectableCardGroup} from '@astryxdesign/core/SelectableCardGroup';
import {Skeleton} from '@astryxdesign/core/Skeleton';
import {Spinner} from '@astryxdesign/core/Spinner';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {ArrowPathIcon, CheckBadgeIcon, PlayIcon, MusicalNoteIcon} from '@heroicons/react/24/outline';
import {api, type CheckResult, type Example, type ModelInfo, type Surah, type TranscribeResult} from '../api';
import Recorder, {type Audio} from '../components/Recorder';
import {PlainVerse} from '../components/VerseView';
import ResultPanel from '../components/ResultPanel';
import TranscriptPanel from '../components/TranscriptPanel';

const styles = stylex.create({
  sticky: {position: {default: 'sticky', '@media (max-width: 900px)': 'static'}, top: 88},
  modelCard: {minHeight: 132},
});

export default function Check() {
  const [models, setModels] = useState<ModelInfo[] | null>(null);
  const [surahs, setSurahs] = useState<Surah[]>([]);
  const [examples, setExamples] = useState<Example[]>([]);
  const [apiError, setApiError] = useState<string | null>(null);

  const [model, setModel] = useState<string>('p2-small');
  const [source, setSource] = useState<'quran' | 'text'>('quran');
  const [surah, setSurah] = useState(1);
  const [ayah, setAyah] = useState(2);
  const [verseText, setVerseText] = useState('');
  const [customText, setCustomText] = useState('');
  const [audio, setAudio] = useState<Audio | null>(null);
  const [harakat, setHarakat] = useState(true);
  const [prompt, setPrompt] = useState(false);
  const [alternatives, setAlternatives] = useState(false);
  const [explain, setExplain] = useState(false);
  const [llm, setLlm] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [transcript, setTranscript] = useState<TranscribeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    Promise.all([api.models(), api.surahs(), api.examples(), api.health()])
      .then(([m, s, e, h]) => {
        setModels(m);
        setSurahs(s);
        setExamples(e);
        setLlm(h.llm);
        if (m.length && !m.some(x => x.key === model)) setModel(m[0].key);
      })
      .catch(e => setApiError(String(e.message ?? e)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (source !== 'quran') return;
    let live = true;
    api.verse(surah, ayah).then(v => live && setVerseText(v.text)).catch(() => live && setVerseText(''));
    return () => {
      live = false;
    };
  }, [surah, ayah, source]);

  const info = models?.find(m => m.key === model);
  // Paper 3 is a general Arabic recognizer, not a recitation model: with it the page only transcribes.
  const transcribeOnly = info?.task === 'transcribe';
  const shown = transcribeOnly ? transcript : result;
  const maxAyah = surahs.find(s => s.number === surah)?.ayahs ?? 7;
  const expected = source === 'quran' ? verseText : customText.trim();
  const surahOptions = useMemo(
    () => surahs.map(s => ({value: String(s.number), label: `${s.number}. ${s.name}`, description: `${s.ayahs} verses`})),
    [surahs],
  );

  async function useExample(ex: Example) {
    const blob = await fetch(ex.url).then(r => r.blob());
    setAudio({blob, filename: ex.file, url: URL.createObjectURL(blob), source: 'example', label: `${ex.reciter} · ${ex.ref}`});
    const [s, a] = ex.ref.split(':').map(Number);
    if (s && a) {
      setSource('quran');
      setSurah(s);
      setAyah(a);
    } else {
      setSource('text');
      setCustomText(ex.text);
    }
  }

  async function run() {
    if (!audio || (!transcribeOnly && !expected)) return;
    setBusy(true);
    setError(null);
    try {
      if (transcribeOnly) {
        setTranscript(await api.transcribe({audio: audio.blob, filename: audio.filename, model, alternatives}));
      } else {
        setResult(await api.check({audio: audio.blob, filename: audio.filename, model, expected, harakat, prompt, alternatives, explain}));
      }
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'}));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const missing = !audio
    ? transcribeOnly
      ? 'Record or upload some Arabic speech.'
      : 'Record or upload a recitation.'
    : !transcribeOnly && !expected
      ? 'Choose the verse you recited.'
      : null;

  return (
    <VStack gap={8}>
      <VStack gap={2}>
        <Heading level={1}>{transcribeOnly ? 'Transcribe Arabic speech' : 'Check a recitation'}</Heading>
        <Text type="body" color="secondary">
          {transcribeOnly
            ? 'Paper 3’s model is a general Arabic recognizer, so it only writes down what it hears, with a confidence for every word. Pick a Paper 2 model to check a recitation against a verse.'
            : 'Three steps: pick a model, choose the verse, record it. The check takes a few seconds on the server.'}
        </Text>
      </VStack>

      {apiError && (
        <Banner
          status="error"
          title="The checking server is not reachable"
          description={`${apiError}. Results and the method pages still work; try again in a minute (the server may be starting).`}
        />
      )}

      <Grid columns={{minWidth: 380}} gap={6} align="start">
        <VStack gap={5}>
          <Card padding={6}>
            <VStack gap={4}>
              <HStack gap={2} vAlign="center">
                <Badge label="1" />
                <Heading level={3}>Model</Heading>
              </HStack>
              {!models ? (
                <Skeleton height={132} width="100%" />
              ) : (
                <SelectableCardGroup label="Model" isLabelHidden type="single" value={model} onChange={v => v && setModel(v)}>
                  <Grid columns={{minWidth: 200}} gap={3}>
                    {models.map(m => (
                      <SelectableCard key={m.key} label={m.name} value={m.key} padding={4} xstyle={styles.modelCard}>
                        <VStack gap={2}>
                          <HStack gap={2} wrap="wrap">
                            <Badge label={`Paper ${m.paper}`} variant={m.paper === 2 ? 'info' : 'warning'} />
                            <Badge label={m.params} />
                          </HStack>
                          <Text type="label">{m.name}</Text>
                          <Text type="supporting" color="secondary">
                            {m.paper === 2
                              ? `WER ${((m.wer_seen ?? 0) * 100).toFixed(1)}% · vowels: yes`
                              : `WER ${((m.wer_masc ?? 0) * 100).toFixed(1)}% on MASC · vowels: no`}
                          </Text>
                        </VStack>
                      </SelectableCard>
                    ))}
                  </Grid>
                </SelectableCardGroup>
              )}
              {info && (
                <Text type="supporting" color="secondary">
                  {info.summary}
                </Text>
              )}
              <Divider />
              <VStack gap={3}>
                {!transcribeOnly && (
                <Switch
                  label="Check harakat (vowels)"
                  description={info && !info.diacritics ? 'This model writes no vowels.' : 'Flags a wrong fatha, kasra or damma.'}
                  value={harakat && !!info?.diacritics}
                  onChange={setHarakat}
                  isDisabled={!!info && !info.diacritics}
                />
                )}
                {!transcribeOnly && (
                <Switch
                  label="Verse prompt"
                  description="Tells the model which verse to expect: fewer recognition errors, but it can hide a real mistake."
                  value={prompt && !!info?.prompt}
                  onChange={setPrompt}
                  isDisabled={!!info && !info.prompt}
                />
                )}
                <Switch
                  label="Show alternative transcripts"
                  description="Beam search for the 3 most likely transcripts. About twice as slow."
                  value={alternatives}
                  onChange={setAlternatives}
                />
                {!transcribeOnly && (
                <Switch
                  label="Explain the mistakes with AI"
                  description={llm ? `Uses ${llm}.` : 'Not configured on this server.'}
                  value={explain && !!llm}
                  onChange={setExplain}
                  isDisabled={!llm}
                />
                )}
              </VStack>
            </VStack>
          </Card>
          {!transcribeOnly && (
          <Card padding={6}>
            <VStack gap={4}>
              <HStack gap={2} vAlign="center">
                <Badge label="2" />
                <Heading level={3}>The verse</Heading>
              </HStack>
              <SegmentedControl label="Verse source" value={source} onChange={v => setSource(v as 'quran' | 'text')} layout="fill">
                <SegmentedControlItem value="quran" label="Pick a verse" />
                <SegmentedControlItem value="text" label="Type it" />
              </SegmentedControl>
              {source === 'quran' ? (
                <VStack gap={3}>
                  <Grid columns={{minWidth: 140}} gap={3}>
                    <Selector
                      label="Surah"
                      options={surahOptions}
                      value={String(surah)}
                      onChange={v => {
                        if (!v) return;
                        setSurah(Number(v));
                        setAyah(1);
                      }}
                      hasSearch
                      searchPlaceholder="Search surahs"
                      isLoading={!surahs.length}
                    />
                    <NumberInput
                      label={`Ayah (1-${maxAyah})`}
                      value={ayah}
                      min={1}
                      max={maxAyah}
                      isIntegerOnly
                      hasNumberSteppers
                      onChange={v => setAyah(Math.min(Math.max(1, v || 1), maxAyah))}
                    />
                  </Grid>
                  {verseText ? <PlainVerse text={verseText} /> : <Skeleton height={48} width="100%" />}
                </VStack>
              ) : (
                <TextArea
                  label="Expected text"
                  description="Paste the verse as it should be recited, ideally with its diacritics."
                  value={customText}
                  onChange={setCustomText}
                  rows={3}
                  placeholder="قُلْ هُوَ اللَّهُ أَحَدٌ"
                />
              )}
            </VStack>
          </Card>
          )}

          <Card padding={6}>
            <VStack gap={4}>
              <HStack gap={2} vAlign="center">
                <Badge label={transcribeOnly ? '2' : '3'} />
                <Heading level={3}>{transcribeOnly ? 'Your audio' : 'Your recitation'}</Heading>
              </HStack>
              <Recorder audio={audio} onChange={setAudio} />
              {examples.length > 0 && (
                <VStack gap={2}>
                  <Divider />
                  <Text type="supporting" color="secondary">
                    No microphone? Try a sample recitation:
                  </Text>
                  <HStack gap={2} wrap="wrap">
                    {examples.map(ex => (
                      <Button
                        key={ex.file}
                        label={`${ex.reciter.split(' ').slice(-1)[0]} · ${ex.ref}`}
                        size="sm"
                        variant="secondary"
                        icon={<Icon icon={MusicalNoteIcon} size="sm" />}
                        onClick={() => useExample(ex)}
                      />
                    ))}
                  </HStack>
                </VStack>
              )}
            </VStack>
          </Card>


          <VStack gap={2}>
            <Button
              label={busy ? (transcribeOnly ? 'Transcribing…' : 'Checking…') : transcribeOnly ? 'Transcribe' : 'Check my recitation'}
              variant="primary"
              size="lg"
              width="100%"
              isLoading={busy}
              isDisabled={!!missing || busy || !!apiError}
              icon={<Icon icon={shown ? ArrowPathIcon : CheckBadgeIcon} size="sm" />}
              onClick={run}
            />
            {missing && (
              <Text type="supporting" color="secondary" justify="center">
                {missing}
              </Text>
            )}
          </VStack>
        </VStack>

        <div ref={resultRef} {...stylex.props(styles.sticky)}>
          {error && (
            <Banner status="error" title={transcribeOnly ? 'The transcription failed' : 'The check failed'} description={error} />
          )}
          {busy && !shown ? (
            <Card padding={8}>
              <VStack gap={4} hAlign="center">
                <Spinner size="xl" label="Checking" />
                <Text type="body" color="secondary" justify="center">
                  Transcribing with {info?.name}. The first check after the server starts also loads the model, which
                  can take a minute.
                </Text>
              </VStack>
            </Card>
          ) : transcribeOnly && transcript ? (
            <TranscriptPanel result={transcript} isStale={busy} />
          ) : !transcribeOnly && result ? (
            <ResultPanel result={result} isStale={busy} />
          ) : (
            <Card padding={8}>
              <EmptyState
                icon={<Icon icon={PlayIcon} size="lg" />}
                title={transcribeOnly ? 'Your transcript will appear here' : 'Your result will appear here'}
                description={
                  transcribeOnly
                    ? 'Every recognised word, shaded by how confident the model was.'
                    : "Each word of the verse is marked correct, wrong, missing, extra or mis-vowelled, with the recognizer's confidence."
                }
              />
            </Card>
          )}
        </div>
      </Grid>
    </VStack>
  );
}
