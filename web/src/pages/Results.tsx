import {useEffect, useMemo, useState} from 'react';
import * as stylex from '@stylexjs/stylex';
import {VStack, HStack} from '@astryxdesign/core/Stack';
import {Grid} from '@astryxdesign/core/Grid';
import {Card} from '@astryxdesign/core/Card';
import {Heading, Text} from '@astryxdesign/core/Text';
import {Badge} from '@astryxdesign/core/Badge';
import {Banner} from '@astryxdesign/core/Banner';
import {Selector} from '@astryxdesign/core/Selector';
import {Skeleton} from '@astryxdesign/core/Skeleton';
import {Table} from '@astryxdesign/core/Table';
import {Tab, TabList} from '@astryxdesign/core/TabList';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {InfoTip} from '@astryxdesign/core/InfoTip';
import {Link} from '@astryxdesign/core/Link';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {loadResults, pct, type ResultsData, type Run} from '../api';
import {C, ChartTooltip, GRID, TICK, pctTick} from '../components/charts';
import {arabic} from '../components/VerseView';

const styles = stylex.create({
  num: {fontVariantNumeric: 'tabular-nums'},
  accent: {color: 'var(--color-text-accent)'},
});

function Panel({title, hint, children, info}: {title: string; hint?: string; info?: string; children: React.ReactNode}) {
  return (
    <Card padding={5}>
      <VStack gap={4}>
        <VStack gap={1}>
          <HStack gap={1} vAlign="center">
            <Heading level={3}>{title}</Heading>
            {info && <InfoTip content={info} />}
          </HStack>
          {hint && (
            <Text type="supporting" color="secondary">
              {hint}
            </Text>
          )}
        </VStack>
        {children}
      </VStack>
    </Card>
  );
}

function Kpi({label, value, hint}: {label: string; value: string; hint: string}) {
  return (
    <Card padding={5}>
      <VStack gap={1}>
        <Text type="supporting" color="secondary">
          {label}
        </Text>
        <Heading level={2} xstyle={[styles.num, styles.accent]}>
          {value}
        </Heading>
        <Text type="supporting" color="secondary">
          {hint}
        </Text>
      </VStack>
    </Card>
  );
}

const shortName = (n: string) =>
  n
    .replace('Whisper large-v3-turbo (ours)', 'Turbo (ours)')
    .replace('Whisper small (ours)', 'Small (ours)')
    .replace('IJyad/whisper-large-v3-Tarteel', 'IJyad large-v3 Tarteel')
    .replace('tarteel-ai/whisper-base-ar-quran', 'Tarteel base')
    .replace('Wav2Vec2 ', '');

export default function Results() {
  const [data, setData] = useState<ResultsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState('p2');
  const [reciterKey, setReciterKey] = useState<string | null>(null);

  useEffect(() => {
    loadResults()
      .then(d => {
        setData(d);
        const best = d.runs.find(r => r.ours && r.condition === 'seen' && r.name.includes('turbo'));
        setReciterKey(best?.id ?? Object.keys(d.reciters)[0] ?? null);
      })
      .catch(e => setError(String(e.message ?? e)));
  }, []);

  const seen = useMemo(() => (data?.runs ?? []).filter(r => r.condition === 'seen').sort((a, b) => a.wer - b.wer), [data]);

  const seenUnseen = useMemo(() => {
    if (!data) return [];
    const unseen = data.runs.filter(r => r.condition === 'unseen');
    return unseen.map(u => ({
      name: shortName(u.name),
      seen: seen.find(s => s.name === u.name)?.wer ?? null,
      unseen: u.wer,
    }));
  }, [data, seen]);

  const decoding = useMemo(() => {
    if (!data) return [];
    return ['Whisper small (ours)', 'Whisper large-v3-turbo (ours)'].map(n => ({
      name: shortName(n),
      greedy: data.runs.find(r => r.name === n && r.condition === 'seen')?.wer ?? null,
      beam: data.runs.find(r => r.name === n && r.condition === 'beam')?.wer ?? null,
      prompt: data.runs.find(r => r.condition === 'prompt' && r.name.startsWith(n))?.wer ?? null,
    }));
  }, [data]);

  if (error)
    return <Banner status="error" title="Could not load the results" description={error} />;
  if (!data)
    return (
      <VStack gap={4}>
        <Skeleton height={48} width={320} />
        <Grid columns={{minWidth: 220}} gap={4}>
          {[0, 1, 2, 3].map(i => (
            <Skeleton key={i} height={120} width="100%" />
          ))}
        </Grid>
        <Skeleton height={360} width="100%" />
      </VStack>
    );

  const turbo = seen.find(r => r.ours && r.name.includes('turbo'));
  const small = seen.find(r => r.ours && r.name.includes('small'));
  const bestBase = seen.find(r => !r.ours && !r.name.toLowerCase().includes('tarteel'));
  const turboUnseen = data.runs.find(r => r.ours && r.condition === 'unseen' && r.name.includes('turbo'));
  const labelOf = (id: string) => {
    const r = data.runs.find(x => x.id === id);
    return r ? `${r.name} · ${r.condition}` : id;
  };
  const reciters = reciterKey ? data.reciters[reciterKey] ?? [] : [];
  const calibration = (() => {
    const keys = Object.keys(data.calibration);
    const bins = data.calibration[keys[0]]?.map(b => b.bin) ?? [];
    return bins.map(bin => {
      const row: Record<string, string | number> = {bin};
      for (const k of keys) {
        const b = data.calibration[k].find(x => x.bin === bin);
        if (b) row[k.includes('turbo') ? 'Turbo (ours)' : 'Small (ours)'] = b.error_rate;
      }
      return row;
    });
  })();
  const p3 = data.paper3;

  const metricCols = [
    {
      key: 'name',
      header: 'Model',
      width: {type: 'proportional' as const, value: 3, minWidth: 190},
      renderCell: (r: Run) => (
        <HStack gap={2} vAlign="center" wrap="wrap">
          <Text type="body" weight={r.ours ? 'semibold' : 'normal'}>
            {shortName(r.name)}
          </Text>
          {r.ours && <Badge label="ours" variant="success" />}
        </HStack>
      ),
    },
    {key: 'wer', header: 'WER', align: 'end' as const, renderCell: (r: Run) => pct(r.wer)},
    {key: 'cer', header: 'CER', align: 'end' as const, renderCell: (r: Run) => pct(r.cer)},
    {key: 'wer_diacritics', header: 'WER (vowels)', align: 'end' as const, renderCell: (r: Run) => pct(r.wer_diacritics)},
    {key: 'cosine', header: 'Cosine', align: 'end' as const, renderCell: (r: Run) => r.cosine.toFixed(3)},
    {key: 'tfidf_cosine', header: 'TF-IDF', align: 'end' as const, renderCell: (r: Run) => r.tfidf_cosine.toFixed(3)},
    {key: 'euclidean', header: 'Euclid.', align: 'end' as const, renderCell: (r: Run) => r.euclidean.toFixed(3)},
    {key: 'real_time_factor', header: 'RTF', align: 'end' as const, renderCell: (r: Run) => r.real_time_factor.toFixed(3)},
  ];

  const detectCols = [
    {key: 'name', header: 'Model', width: {type: 'proportional' as const, value: 2, minWidth: 170}, renderCell: (r: Run) => shortName(r.name)},
    ...(
      [
        ['detect_word', 'Word caught'],
        ['detect_letter', 'Letter caught'],
        ['detect_haraka', 'Vowel caught'],
      ] as const
    ).map(([k, h]) => ({
      key: k,
      header: h,
      width: {type: 'pixel' as const, value: 150},
      renderCell: (r: Run) => (
        <ProgressBar label={h} isLabelHidden value={r[k] * 100} max={100} hasValueLabel variant={r[k] > 0.9 ? 'success' : r[k] > 0.5 ? 'warning' : 'error'} />
      ),
    })),
    {key: 'false_alarm_word', header: 'False alarms', align: 'end' as const, renderCell: (r: Run) => pct(r.false_alarm_word)},
  ];

  return (
    <VStack gap={8}>
      <VStack gap={2}>
        <Heading level={1}>Results</Heading>
        <Text type="body" color="secondary">
          Every number here comes from the evaluation runs (Kaggle T4 GPUs and Colab), exported on {data.updated}. Lower
          WER and CER are better.
        </Text>
      </VStack>

      <TabList value={tab} onChange={setTab} hasDivider>
        <Tab value="p2" label="Paper 2 · Quran recitation" />
        <Tab value="p3" label="Paper 3 · General Arabic (MASC)" />
      </TabList>

      {tab === 'p2' ? (
        <VStack gap={6}>
          <Grid columns={{minWidth: 220}} gap={4}>
            <Kpi label="Our best WER" value={pct(turbo?.wer)} hint={`Whisper large-v3-turbo, ${data.test_sets.seen.clips} clips`} />
            <Kpi label="Unseen reciters" value={pct(turboUnseen?.wer)} hint={`${data.test_sets.unseen.reciters} reciters never heard in training`} />
            <Kpi label="Best untuned model" value={pct(bestBase?.wer)} hint={bestBase?.name ?? ''} />
            <Kpi label="Whisper small, after tuning" value={pct(small?.wer)} hint="from 29.8% before fine-tuning" />
          </Grid>

          <Panel
            title="Word error rate on the seen-reciter test set"
            hint={`${data.test_sets.seen.clips} clips, ${data.test_sets.seen.hours} h, ${data.test_sets.seen.reciters} reciters. Green bars are our fine-tuned models.`}
            info="The two Tarteel models were trained on EveryAyah, the same audio source, so they may have seen these test clips.">
            <ResponsiveContainer width="100%" height={Math.max(300, seen.length * 34)}>
              <BarChart data={seen.map(r => ({...r, short: shortName(r.name)}))} layout="vertical" margin={{left: 8, right: 24}}>
                <CartesianGrid horizontal={false} stroke={GRID} />
                <XAxis type="number" tickFormatter={pctTick} tick={TICK} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="short" width={170} tick={TICK} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip />} cursor={{fill: 'var(--color-overlay-hover)'}} />
                <Bar dataKey="wer" name="WER" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                  {seen.map(r => (
                    <Cell key={r.id} fill={r.ours ? C.ours : r.name.toLowerCase().includes('tarteel') ? C.neutral : C.base} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Panel>

          <Grid columns={{minWidth: 380}} gap={4}>
            <Panel title="Seen vs unseen reciters" hint="Does the model generalise to voices it never trained on?">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={seenUnseen}>
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis dataKey="name" tick={TICK} axisLine={false} tickLine={false} interval={0} />
                  <YAxis tickFormatter={pctTick} tick={TICK} axisLine={false} tickLine={false} width={44} />
                  <Tooltip content={<ChartTooltip />} cursor={{fill: 'var(--color-overlay-hover)'}} />
                  <Legend />
                  <Bar dataKey="seen" name="Seen" fill={C.base} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="unseen" name="Unseen" fill={C.alt} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </Panel>
            <Panel title="Decoding options" hint="Greedy, beam search (5), and a prompt with the expected verse.">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={decoding}>
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis dataKey="name" tick={TICK} axisLine={false} tickLine={false} interval={0} />
                  <YAxis tickFormatter={pctTick} tick={TICK} axisLine={false} tickLine={false} width={44} />
                  <Tooltip content={<ChartTooltip />} cursor={{fill: 'var(--color-overlay-hover)'}} />
                  <Legend />
                  <Bar dataKey="greedy" name="Greedy" fill={C.base} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="beam" name="Beam 5" fill={C.purple} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="prompt" name="Verse prompt" fill={C.ours} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </Panel>
          </Grid>

          <Panel
            title="Planted-mistake test"
            hint="One word per clip has a word, letter or vowel changed in the reference text. Caught = the checker flags that word; false alarms = correct words flagged."
            info="This measures the checker as a mistake detector, which is what a reciter cares about, not just transcription accuracy.">
            <Table data={seen} columns={detectCols} idKey="id" density="compact" hasHover />
          </Panel>

          <Panel title="All metrics" hint="Including the three similarity scores the paper reports (higher cosine is better, lower Euclidean is better).">
            <Table data={seen} columns={metricCols} idKey="id" density="compact" isStriped hasHover />
          </Panel>

          <Grid columns={{minWidth: 380}} gap={4}>
            <Panel title="Per reciter" hint="WER for each reciter in the test set.">
              <Selector
                label="Model"
                isLabelHidden
                options={Object.keys(data.reciters).map(k => ({value: k, label: labelOf(k)}))}
                value={reciterKey ?? undefined}
                onChange={v => v && setReciterKey(v)}
                hasSearch
              />
              <ResponsiveContainer width="100%" height={Math.max(220, reciters.length * 30)}>
                <BarChart data={reciters} layout="vertical" margin={{right: 24}}>
                  <CartesianGrid horizontal={false} stroke={GRID} />
                  <XAxis type="number" tickFormatter={pctTick} tick={TICK} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="reciter" width={150} tick={TICK} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip />} cursor={{fill: 'var(--color-overlay-hover)'}} />
                  <Bar dataKey="wer" name="WER" fill={C.teal} radius={[0, 4, 4, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </Panel>
            <Panel
              title="Is the confidence honest?"
              hint="Error rate of words grouped by the model's confidence. A falling line means low confidence really does mean a likely error."
              info="This is why the checker outlines low-confidence words instead of calling them mistakes.">
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={calibration}>
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis dataKey="bin" tick={TICK} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={pctTick} tick={TICK} axisLine={false} tickLine={false} width={44} />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend />
                  <Line dataKey="Small (ours)" stroke={C.base} strokeWidth={2} dot isAnimationActive={false} />
                  <Line dataKey="Turbo (ours)" stroke={C.ours} strokeWidth={2} dot isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </Panel>
          </Grid>

          <Grid columns={{minWidth: 320}} gap={4}>
            <Panel title="Most confused letters" hint="Letter heard instead of the letter written, across the test set.">
              <Table
                data={data.confusions.letters.slice(0, 10).map((l, i) => ({...l, id: i}))}
                idKey="id"
                density="compact"
                columns={[
                  {key: 'expected', header: 'Written', renderCell: l => <span {...stylex.props(arabic.naskh)}>{l.expected} ({l.expected_name})</span>},
                  {key: 'heard', header: 'Heard', renderCell: l => <span {...stylex.props(arabic.naskh)}>{l.heard} ({l.heard_name})</span>},
                  {key: 'count', header: 'Times', align: 'end'},
                ]}
              />
            </Panel>
            <Panel title="Most confused words" hint="Whole words replaced by another word.">
              <Table
                data={data.confusions.words.slice(0, 10).map((w, i) => ({...w, id: i}))}
                idKey="id"
                density="compact"
                columns={[
                  {key: 'expected', header: 'Written', renderCell: w => <span {...stylex.props(arabic.naskh)}>{w.expected}</span>},
                  {key: 'heard', header: 'Heard', renderCell: w => <span {...stylex.props(arabic.naskh)}>{w.heard}</span>},
                  {key: 'count', header: 'Times', align: 'end'},
                ]}
              />
            </Panel>
          </Grid>

          <Text type="supporting" color="secondary">
            Raw files: <Link href="https://huggingface.co/datasets/m-shalll/quran-asr-results" isExternalLink>m-shalll/quran-asr-results</Link>. The
            analysis is in documentation/ANALYSIS.md in the repository.
          </Text>
        </VStack>
      ) : (
        <VStack gap={6}>
          <Banner
            status="info"
            title="A different task and test set"
            description="Paper 3 fine-tunes Ara-BEST-RQ on MASC, a corpus of general Arabic speech from YouTube, and is scored on MASC. Its numbers are not comparable with the Quran test sets above, and the model writes no diacritics, so it cannot check harakat."
          />
          <Grid columns={{minWidth: 220}} gap={4}>
            <Kpi label="WER, MASC test" value={pct(p3.wer, 2)} hint={`${p3.utterances.toLocaleString()} utterances, ${p3.hours} h`} />
            <Kpi label="CER, MASC test" value={pct(p3.cer, 2)} hint="character error rate" />
            <Kpi label="Dev WER" value={pct(p3.dev_wer, 2)} hint={`after ${p3.epochs} epochs`} />
            <Kpi label="Model" value="300M" hint={p3.model} />
          </Grid>
          <Grid columns={{minWidth: 380}} gap={4}>
            <Panel title="Clean vs noisy speech" hint="MASC splits its test set by recording conditions.">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart
                  data={[
                    {name: `Clean (n=${p3.clean.n})`, WER: p3.clean.wer, CER: p3.clean.cer},
                    {name: `Noisy (n=${p3.noisy.n})`, WER: p3.noisy.wer, CER: p3.noisy.cer},
                    {name: 'All', WER: p3.wer, CER: p3.cer},
                  ]}>
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis dataKey="name" tick={TICK} axisLine={false} tickLine={false} interval={0} />
                  <YAxis tickFormatter={pctTick} tick={TICK} axisLine={false} tickLine={false} width={44} />
                  <Tooltip content={<ChartTooltip />} cursor={{fill: 'var(--color-overlay-hover)'}} />
                  <Legend />
                  <Bar dataKey="WER" fill={C.purple} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="CER" fill={C.teal} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </Panel>
            <Panel title="Where the errors come from" hint={`Out of ${p3.words.toLocaleString()} reference words.`}>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart
                  layout="vertical"
                  data={[
                    {name: 'Substitutions', n: p3.substitutions},
                    {name: 'Deletions', n: p3.deletions},
                    {name: 'Insertions', n: p3.insertions},
                  ]}
                  margin={{right: 24}}>
                  <CartesianGrid horizontal={false} stroke={GRID} />
                  <XAxis type="number" tick={TICK} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={110} tick={TICK} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip format={v => v.toLocaleString()} />} cursor={{fill: 'var(--color-overlay-hover)'}} />
                  <Bar dataKey="n" name="Words" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                    <Cell fill={C.red} />
                    <Cell fill={C.alt} />
                    <Cell fill={C.neutral} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Panel>
          </Grid>
          <Text type="supporting" color="secondary">
            Paper 3 code: <Link href="https://github.com/MahmoudWaleed1/Speech-ASR/tree/Paper3" isExternalLink>MahmoudWaleed1/Speech-ASR (Paper3 branch)</Link>.
          </Text>
        </VStack>
      )}
    </VStack>
  );
}
