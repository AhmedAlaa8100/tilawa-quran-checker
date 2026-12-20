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
import {useLang} from '../i18n';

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

let OURS = 'ours';
const shortName = (n: string) =>
  n
    .replace('Whisper large-v3-turbo (ours)', `Turbo (${OURS})`)
    .replace('Whisper small (ours)', `Small (${OURS})`)
    .replace('IJyad/whisper-large-v3-Tarteel', 'IJyad large-v3 Tarteel')
    .replace('tarteel-ai/whisper-base-ar-quran', 'Tarteel base')
    .replace('Wav2Vec2 ', '');

export default function Results() {
  const {t, isAr, num} = useLang();
  OURS = t('ours', 'نموذجنا');
  // Mirror the charts in Arabic: category axis on the right, bars growing from the right.
  const rtl = isAr;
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
  }, [data, seen, isAr]); // eslint-disable-line react-hooks/exhaustive-deps

  const decoding = useMemo(() => {
    if (!data) return [];
    return ['Whisper small (ours)', 'Whisper large-v3-turbo (ours)'].map(n => ({
      name: shortName(n),
      greedy: data.runs.find(r => r.name === n && r.condition === 'seen')?.wer ?? null,
      beam: data.runs.find(r => r.name === n && r.condition === 'beam')?.wer ?? null,
      prompt: data.runs.find(r => r.condition === 'prompt' && r.name.startsWith(n))?.wer ?? null,
    }));
  }, [data, isAr]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error)
    return <Banner status="error" title={t('Could not load the results', 'تعذّر تحميل النتائج')} description={error} />;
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
        if (b) row[k.includes('turbo') ? `Turbo (${OURS})` : `Small (${OURS})`] = b.error_rate;
      }
      return row;
    });
  })();
  const p3 = data.paper3;

  const metricCols = [
    {
      key: 'name',
      header: t('Model', 'النموذج'),
      width: {type: 'proportional' as const, value: 3, minWidth: 190},
      renderCell: (r: Run) => (
        <HStack gap={2} vAlign="center" wrap="wrap">
          <Text type="body" weight={r.ours ? 'semibold' : 'normal'}>
            {shortName(r.name)}
          </Text>
          {r.ours && <Badge label={t('ours', 'نموذجنا')} variant="success" />}
        </HStack>
      ),
    },
    {key: 'wer', header: 'WER', align: 'end' as const, renderCell: (r: Run) => pct(r.wer)},
    {key: 'cer', header: 'CER', align: 'end' as const, renderCell: (r: Run) => pct(r.cer)},
    {key: 'wer_diacritics', header: t('WER (vowels)', 'WER (بالحركات)'), align: 'end' as const, renderCell: (r: Run) => pct(r.wer_diacritics)},
    {key: 'cosine', header: t('Cosine', 'جيب التمام'), align: 'end' as const, renderCell: (r: Run) => r.cosine.toFixed(3)},
    {key: 'tfidf_cosine', header: 'TF-IDF', align: 'end' as const, renderCell: (r: Run) => r.tfidf_cosine.toFixed(3)},
    {key: 'euclidean', header: t('Euclid.', 'إقليدية'), align: 'end' as const, renderCell: (r: Run) => r.euclidean.toFixed(3)},
    {key: 'real_time_factor', header: 'RTF', align: 'end' as const, renderCell: (r: Run) => r.real_time_factor.toFixed(3)},
  ];

  const detectCols = [
    {key: 'name', header: t('Model', 'النموذج'), width: {type: 'proportional' as const, value: 2, minWidth: 170}, renderCell: (r: Run) => shortName(r.name)},
    ...(
      [
        ['detect_word', t('Word caught', 'الكلمات المكتشفة')],
        ['detect_letter', t('Letter caught', 'الحروف المكتشفة')],
        ['detect_haraka', t('Vowel caught', 'الحركات المكتشفة')],
      ] as const
    ).map(([k, h]) => ({
      key: k,
      header: h,
      width: {type: 'pixel' as const, value: 150},
      renderCell: (r: Run) => (
        <ProgressBar label={h} isLabelHidden value={r[k] * 100} max={100} hasValueLabel variant={r[k] > 0.9 ? 'success' : r[k] > 0.5 ? 'warning' : 'error'} />
      ),
    })),
    {key: 'false_alarm_word', header: t('False alarms', 'إنذارات خاطئة'), align: 'end' as const, renderCell: (r: Run) => pct(r.false_alarm_word)},
  ];

  return (
    <VStack gap={8}>
      <VStack gap={2}>
        <Heading level={1}>{t('Results', 'النتائج')}</Heading>
        <Text type="body" color="secondary">
          {t(
            `Every number here comes from the evaluation runs (Kaggle T4 GPUs and Colab), exported on ${data.updated}. Lower WER and CER are better.`,
            `كل رقم هنا مأخوذ من جولات التقييم (معالجات T4 على Kaggle وColab)، صُدِّر بتاريخ ${data.updated}. كلما انخفض WER وCER كان أفضل.`,
          )}
        </Text>
      </VStack>

      <TabList value={tab} onChange={setTab} hasDivider>
        <Tab value="p2" label={t('Paper 2 · Quran recitation', 'الورقة 2 · تلاوة القرآن')} />
        <Tab value="p3" label={t('Paper 3 · General Arabic (MASC)', 'الورقة 3 · العربية العامة (MASC)')} />
      </TabList>

      {tab === 'p2' ? (
        <VStack gap={6}>
          <Grid columns={{minWidth: 220}} gap={4}>
            <Kpi
              label={t('Our best WER', 'أفضل WER لدينا')}
              value={pct(turbo?.wer)}
              hint={t(`Whisper large-v3-turbo, ${data.test_sets.seen.clips} clips`, `Whisper large-v3-turbo، ${data.test_sets.seen.clips} مقطع`)}
            />
            <Kpi
              label={t('Unseen reciters', 'قرّاء جدد')}
              value={pct(turboUnseen?.wer)}
              hint={t(`${data.test_sets.unseen.reciters} reciters never heard in training`, `${data.test_sets.unseen.reciters} قرّاء لم يُسمعوا في التدريب`)}
            />
            <Kpi label={t('Best untuned model', 'أفضل نموذج بلا ضبط')} value={pct(bestBase?.wer)} hint={bestBase?.name ?? ''} />
            <Kpi
              label={t('Whisper small, after tuning', 'Whisper small بعد الضبط')}
              value={pct(small?.wer)}
              hint={t('from 29.8% before fine-tuning', 'من 29.8% قبل الضبط')}
            />
          </Grid>

          <Panel
            title={t('Word error rate on the seen-reciter test set', 'معدل خطأ الكلمات على اختبار القرّاء المعروفين')}
            hint={t(
              `${data.test_sets.seen.clips} clips, ${data.test_sets.seen.hours} h, ${data.test_sets.seen.reciters} reciters. Green bars are our fine-tuned models.`,
              `${data.test_sets.seen.clips} مقطع، ${data.test_sets.seen.hours} ساعة، ${data.test_sets.seen.reciters} قارئًا. الأعمدة الخضراء نماذجنا المضبوطة.`,
            )}
            info={t(
              'The two Tarteel models were trained on EveryAyah, the same audio source, so they may have seen these test clips.',
              'نموذجا Tarteel دُرِّبا على EveryAyah، وهو مصدر الصوت نفسه، فربما رأيا مقاطع الاختبار هذه.',
            )}>
            <ResponsiveContainer width="100%" height={Math.max(300, seen.length * 34)}>
              <BarChart data={seen.map(r => ({...r, short: shortName(r.name)}))} layout="vertical" margin={rtl ? {left: 24, right: 8} : {left: 8, right: 24}}>
                <CartesianGrid horizontal={false} stroke={GRID} />
                <XAxis type="number" tickFormatter={pctTick} tick={TICK} axisLine={false} tickLine={false} reversed={rtl} />
                <YAxis type="category" dataKey="short" width={170} tick={TICK} axisLine={false} tickLine={false} orientation={rtl ? 'right' : 'left'} />
                <Tooltip content={<ChartTooltip />} cursor={{fill: 'var(--color-overlay-hover)'}} />
                <Bar dataKey="wer" name="WER" radius={rtl ? [4, 0, 0, 4] : [0, 4, 4, 0]} isAnimationActive={false}>
                  {seen.map(r => (
                    <Cell key={r.id} fill={r.ours ? C.ours : r.name.toLowerCase().includes('tarteel') ? C.neutral : C.base} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Panel>

          <Grid columns={{minWidth: 380}} gap={4}>
            <Panel
              title={t('Seen vs unseen reciters', 'قرّاء معروفون مقابل قرّاء جدد')}
              hint={t('Does the model generalise to voices it never trained on?', 'هل يعمّم النموذج على أصوات لم يتدرّب عليها؟')}>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={seenUnseen}>
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis dataKey="name" tick={TICK} axisLine={false} tickLine={false} interval={0} reversed={rtl} />
                  <YAxis tickFormatter={pctTick} tick={TICK} axisLine={false} tickLine={false} width={44} orientation={rtl ? 'right' : 'left'} />
                  <Tooltip content={<ChartTooltip />} cursor={{fill: 'var(--color-overlay-hover)'}} />
                  <Legend />
                  <Bar dataKey="seen" name={t('Seen', 'معروفون')} fill={C.base} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="unseen" name={t('Unseen', 'جدد')} fill={C.alt} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </Panel>
            <Panel
              title={t('Decoding options', 'خيارات فك الترميز')}
              hint={t('Greedy, beam search (5), and a prompt with the expected verse.', 'الجشع، والبحث الشعاعي (5)، وتلقين الآية المتوقعة.')}>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={decoding}>
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis dataKey="name" tick={TICK} axisLine={false} tickLine={false} interval={0} reversed={rtl} />
                  <YAxis tickFormatter={pctTick} tick={TICK} axisLine={false} tickLine={false} width={44} orientation={rtl ? 'right' : 'left'} />
                  <Tooltip content={<ChartTooltip />} cursor={{fill: 'var(--color-overlay-hover)'}} />
                  <Legend />
                  <Bar dataKey="greedy" name={t('Greedy', 'جشع')} fill={C.base} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="beam" name={t('Beam 5', 'شعاعي 5')} fill={C.purple} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="prompt" name={t('Verse prompt', 'تلقين الآية')} fill={C.ours} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </Panel>
          </Grid>

          <Panel
            title={t('Planted-mistake test', 'اختبار الأخطاء المزروعة')}
            hint={t(
              'One word per clip has a word, letter or vowel changed in the reference text. Caught = the checker flags that word; false alarms = correct words flagged.',
              'في كل مقطع غُيِّرت كلمة أو حرف أو حركة في النص المرجعي. المكتشفة = علّم المدقق تلك الكلمة؛ الإنذارات الخاطئة = كلمات صحيحة عُلِّمت خطأً.',
            )}
            info={t(
              'This measures the checker as a mistake detector, which is what a reciter cares about, not just transcription accuracy.',
              'يقيس هذا المدقق بوصفه كاشفًا للأخطاء، وهو ما يهمّ القارئ، لا دقة الكتابة فحسب.',
            )}>
            <Table data={seen} columns={detectCols} idKey="id" density="compact" hasHover />
          </Panel>

          <Panel
            title={t('All metrics', 'كل المقاييس')}
            hint={t(
              'Including the three similarity scores the paper reports (higher cosine is better, lower Euclidean is better).',
              'ومنها مقاييس التشابه الثلاثة في الورقة (جيب التمام الأعلى أفضل، والمسافة الإقليدية الأقل أفضل).',
            )}>
            <Table data={seen} columns={metricCols} idKey="id" density="compact" isStriped hasHover />
          </Panel>

          <Grid columns={{minWidth: 380}} gap={4}>
            <Panel title={t('Per reciter', 'لكل قارئ')} hint={t('WER for each reciter in the test set.', 'معدل WER لكل قارئ في مجموعة الاختبار.')}>
              <Selector
                label={t('Model', 'النموذج')}
                isLabelHidden
                options={Object.keys(data.reciters).map(k => ({value: k, label: labelOf(k)}))}
                value={reciterKey ?? undefined}
                onChange={v => v && setReciterKey(v)}
                hasSearch
              />
              <ResponsiveContainer width="100%" height={Math.max(220, reciters.length * 30)}>
                <BarChart data={reciters} layout="vertical" margin={rtl ? {left: 24} : {right: 24}}>
                  <CartesianGrid horizontal={false} stroke={GRID} />
                  <XAxis type="number" tickFormatter={pctTick} tick={TICK} axisLine={false} tickLine={false} reversed={rtl} />
                  <YAxis type="category" dataKey="reciter" width={150} tick={TICK} axisLine={false} tickLine={false} orientation={rtl ? 'right' : 'left'} />
                  <Tooltip content={<ChartTooltip />} cursor={{fill: 'var(--color-overlay-hover)'}} />
                  <Bar dataKey="wer" name="WER" fill={C.teal} radius={rtl ? [4, 0, 0, 4] : [0, 4, 4, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </Panel>
            <Panel
              title={t('Is the confidence honest?', 'هل الثقة صادقة؟')}
              hint={t(
                "Error rate of words grouped by the model's confidence. A falling line means low confidence really does mean a likely error.",
                'معدل خطأ الكلمات مجمّعة بحسب ثقة النموذج. الخط الهابط يعني أن الثقة المنخفضة تدل فعلًا على خطأ محتمل.',
              )}
              info={t(
                'This is why the checker outlines low-confidence words instead of calling them mistakes.',
                'لهذا يحيط المدقق الكلمات منخفضة الثقة بإطار بدل أن يعدّها أخطاء.',
              )}>
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={calibration}>
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis dataKey="bin" tick={TICK} axisLine={false} tickLine={false} reversed={rtl} />
                  <YAxis tickFormatter={pctTick} tick={TICK} axisLine={false} tickLine={false} width={44} orientation={rtl ? 'right' : 'left'} />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend />
                  <Line dataKey={`Small (${OURS})`} stroke={C.base} strokeWidth={2} dot isAnimationActive={false} />
                  <Line dataKey={`Turbo (${OURS})`} stroke={C.ours} strokeWidth={2} dot isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </Panel>
          </Grid>

          <Grid columns={{minWidth: 320}} gap={4}>
            <Panel
              title={t('Most confused letters', 'أكثر الحروف التباسًا')}
              hint={t('Letter heard instead of the letter written, across the test set.', 'الحرف المسموع بدل الحرف المكتوب، عبر مجموعة الاختبار.')}>
              <Table
                data={data.confusions.letters.slice(0, 10).map((l, i) => ({...l, id: i}))}
                idKey="id"
                density="compact"
                columns={[
                  {key: 'expected', header: t('Written', 'المكتوب'), renderCell: l => <span {...stylex.props(arabic.naskh)}>{l.expected} ({l.expected_name})</span>},
                  {key: 'heard', header: t('Heard', 'المسموع'), renderCell: l => <span {...stylex.props(arabic.naskh)}>{l.heard} ({l.heard_name})</span>},
                  {key: 'count', header: 'Times', align: 'end'},
                ]}
              />
            </Panel>
            <Panel title={t('Most confused words', 'أكثر الكلمات التباسًا')} hint={t('Whole words replaced by another word.', 'كلمات كاملة استُبدلت بكلمة أخرى.')}>
              <Table
                data={data.confusions.words.slice(0, 10).map((w, i) => ({...w, id: i}))}
                idKey="id"
                density="compact"
                columns={[
                  {key: 'expected', header: t('Written', 'المكتوب'), renderCell: w => <span {...stylex.props(arabic.naskh)}>{w.expected}</span>},
                  {key: 'heard', header: t('Heard', 'المسموع'), renderCell: w => <span {...stylex.props(arabic.naskh)}>{w.heard}</span>},
                  {key: 'count', header: 'Times', align: 'end'},
                ]}
              />
            </Panel>
          </Grid>

          <Text type="supporting" color="secondary">
            {t('Raw files:', 'الملفات الخام:')}{' '}
            <Link href="https://huggingface.co/datasets/m-shalll/quran-asr-results" isExternalLink>
              m-shalll/quran-asr-results
            </Link>
            .{' '}
            {t('The analysis is in documentation/ANALYSIS.md in the repository.', 'التحليل في الملف documentation/ANALYSIS.md في المستودع.')}
          </Text>
        </VStack>
      ) : (
        <VStack gap={6}>
          <Banner
            status="info"
            title={t('A different task and test set', 'مهمة ومجموعة اختبار مختلفتان')}
            description={t(
              'Paper 3 fine-tunes Ara-BEST-RQ on MASC, a corpus of general Arabic speech from YouTube, and is scored on MASC. Its numbers are not comparable with the Quran test sets above, and the model writes no diacritics, so it cannot check harakat.',
              'تضبط الورقة 3 نموذج Ara-BEST-RQ على MASC، وهي مدونة كلام عربي عام من يوتيوب، وتُقيَّم عليها. أرقامها لا تُقارن بمجموعات اختبار القرآن، والنموذج لا يكتب التشكيل فلا يستطيع تدقيق الحركات.',
            )}
          />
          <Grid columns={{minWidth: 220}} gap={4}>
            <Kpi
              label={t('WER, MASC test', 'WER على اختبار MASC')}
              value={pct(p3.wer, 2)}
              hint={t(`${num(p3.utterances)} utterances, ${p3.hours} h`, `${num(p3.utterances)} مقطعًا، ${p3.hours} ساعة`)}
            />
            <Kpi label={t('CER, MASC test', 'CER على اختبار MASC')} value={pct(p3.cer, 2)} hint={t('character error rate', 'معدل خطأ الحروف')} />
            <Kpi label={t('Dev WER', 'WER على التطوير')} value={pct(p3.dev_wer, 2)} hint={t(`after ${p3.epochs} epochs`, `بعد ${p3.epochs} حقبة`)} />
            <Kpi label={t('Model', 'النموذج')} value="300M" hint={p3.model} />
          </Grid>
          <Grid columns={{minWidth: 380}} gap={4}>
            <Panel
              title={t('Clean vs noisy speech', 'كلام نظيف مقابل كلام مشوَّش')}
              hint={t('MASC splits its test set by recording conditions.', 'تقسم MASC اختبارها بحسب ظروف التسجيل.')}>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart
                  data={[
                    {name: t(`Clean (n=${p3.clean.n})`, `نظيف (ن=${p3.clean.n})`), WER: p3.clean.wer, CER: p3.clean.cer},
                    {name: t(`Noisy (n=${p3.noisy.n})`, `مشوَّش (ن=${p3.noisy.n})`), WER: p3.noisy.wer, CER: p3.noisy.cer},
                    {name: t('All', 'الكل'), WER: p3.wer, CER: p3.cer},
                  ]}>
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis dataKey="name" tick={TICK} axisLine={false} tickLine={false} interval={0} reversed={rtl} />
                  <YAxis tickFormatter={pctTick} tick={TICK} axisLine={false} tickLine={false} width={44} orientation={rtl ? 'right' : 'left'} />
                  <Tooltip content={<ChartTooltip />} cursor={{fill: 'var(--color-overlay-hover)'}} />
                  <Legend />
                  <Bar dataKey="WER" fill={C.purple} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="CER" fill={C.teal} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </Panel>
            <Panel
              title={t('Where the errors come from', 'مصدر الأخطاء')}
              hint={t(`Out of ${num(p3.words)} reference words.`, `من أصل ${num(p3.words)} كلمة مرجعية.`)}>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart
                  layout="vertical"
                  data={[
                    {name: t('Substitutions', 'استبدالات'), n: p3.substitutions},
                    {name: t('Deletions', 'حذف'), n: p3.deletions},
                    {name: t('Insertions', 'إدراج'), n: p3.insertions},
                  ]}
                  margin={rtl ? {left: 24} : {right: 24}}>
                  <CartesianGrid horizontal={false} stroke={GRID} />
                  <XAxis type="number" tick={TICK} axisLine={false} tickLine={false} reversed={rtl} />
                  <YAxis type="category" dataKey="name" width={110} tick={TICK} axisLine={false} tickLine={false} orientation={rtl ? 'right' : 'left'} />
                  <Tooltip content={<ChartTooltip format={v => num(v)} />} cursor={{fill: 'var(--color-overlay-hover)'}} />
                  <Bar dataKey="n" name={t('Words', 'كلمات')} radius={rtl ? [4, 0, 0, 4] : [0, 4, 4, 0]} isAnimationActive={false}>
                    <Cell fill={C.red} />
                    <Cell fill={C.alt} />
                    <Cell fill={C.neutral} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Panel>
          </Grid>
          <Text type="supporting" color="secondary">
            {t('Paper 3 code:', 'كود الورقة 3:')} <Link href="https://github.com/MahmoudWaleed1/Speech-ASR/tree/Paper3" isExternalLink>
              {t('MahmoudWaleed1/Speech-ASR (Paper3 branch)', 'MahmoudWaleed1/Speech-ASR (فرع Paper3)')}
            </Link>
            .
          </Text>
        </VStack>
      )}
    </VStack>
  );
}
