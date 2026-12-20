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
import {useLang} from '../i18n';

const RECITERS_AR: Record<string, string> = {
  'Mishary Alafasy': 'مشاري العفاسي',
  'Mahmoud Khalil Al-Husary': 'محمود خليل الحصري',
};

const styles = stylex.create({
  sticky: {position: {default: 'sticky', '@media (max-width: 900px)': 'static'}, top: 88},
  modelCard: {minHeight: 132},
});

export default function Check() {
  const {t, isAr, lang} = useLang();
  const reciter = (name: string) => (isAr ? (RECITERS_AR[name] ?? name) : name);
  const reciterShort = (name: string) => reciter(name).split(' ').slice(-1)[0];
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
    () =>
      surahs.map(s => ({
        value: String(s.number),
        label: `${s.number}. ${isAr ? s.name_ar : s.name}`,
        description: isAr ? `${s.ayahs} آية` : `${s.ayahs} verses`,
      })),
    [surahs, isAr],
  );

  async function useExample(ex: Example) {
    const blob = await fetch(ex.url).then(r => r.blob());
    setAudio({blob, filename: ex.file, url: URL.createObjectURL(blob), source: 'example', label: `${reciter(ex.reciter)} · ${ex.ref}`});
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
        setResult(await api.check({audio: audio.blob, filename: audio.filename, model, expected, harakat, prompt, alternatives, explain, lang}));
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
      ? t('Record or upload some Arabic speech.', 'سجّل أو ارفع كلامًا عربيًا.')
      : t('Record or upload a recitation.', 'سجّل تلاوتك أو ارفع ملفًا.')
    : !transcribeOnly && !expected
      ? t('Choose the verse you recited.', 'اختر الآية التي تلوتها.')
      : null;

  return (
    <VStack gap={8}>
      <VStack gap={2}>
        <Heading level={1}>{transcribeOnly ? t('Transcribe Arabic speech', 'تفريغ الكلام العربي') : t('Check a recitation', 'تحقق من تلاوتك')}</Heading>
        <Text type="body" color="secondary">
          {transcribeOnly
            ? t(
                'Paper 3\u2019s model is a general Arabic recognizer, so it only writes down what it hears, with a confidence for every word. Pick a Paper 2 model to check a recitation against a verse.',
                'نموذج الورقة 3 نموذج تعرّف عربي عام، لذا يكتب ما يسمعه فقط مع نسبة ثقة لكل كلمة. اختر نموذجًا من الورقة 2 لتدقيق التلاوة على آية.',
              )
            : t(
                'Three steps: pick a model, choose the verse, record it. The check takes a few seconds on the server.',
                'ثلاث خطوات: اختر النموذج، ثم الآية، ثم سجّل تلاوتك. يستغرق التدقيق بضع ثوانٍ على الخادم.',
              )}
        </Text>
      </VStack>

      {apiError && (
        <Banner
          status="error"
          title={t('The checking server is not reachable', 'تعذّر الوصول إلى خادم التدقيق')}
          description={`${apiError}. ${t('Results and the method pages still work; try again in a minute (the server may be starting).', 'صفحتا النتائج وطريقة العمل تعملان؛ أعد المحاولة بعد دقيقة (ربما يبدأ الخادم الآن).')}`}
        />
      )}

      <Grid columns={{minWidth: 380}} gap={6} align="start">
        <VStack gap={5}>
          <Card padding={6}>
            <VStack gap={4}>
              <HStack gap={2} vAlign="center">
                <Badge label="1" />
                <Heading level={3}>{t('Model', 'النموذج')}</Heading>
              </HStack>
              {!models ? (
                <Skeleton height={132} width="100%" />
              ) : (
                <SelectableCardGroup label={t('Model', 'النموذج')} isLabelHidden type="single" value={model} onChange={v => v && setModel(v)}>
                  <Grid columns={{minWidth: 200}} gap={3}>
                    {models.map(m => (
                      <SelectableCard key={m.key} label={m.name} value={m.key} padding={4} xstyle={styles.modelCard}>
                        <VStack gap={2}>
                          <HStack gap={2} wrap="wrap">
                            <Badge label={t(`Paper ${m.paper}`, `الورقة ${m.paper}`)} variant={m.paper === 2 ? 'info' : 'warning'} />
                            <Badge label={m.params} />
                          </HStack>
                          <Text type="label">{m.name}</Text>
                          <Text type="supporting" color="secondary">
                            {m.paper === 2
                              ? `WER ${((m.wer_seen ?? 0) * 100).toFixed(1)}% · ${t('vowels: yes', 'الحركات: نعم')}`
                              : `WER ${((m.wer_masc ?? 0) * 100).toFixed(1)}% ${t('on MASC', 'على MASC')} · ${t('vowels: no', 'الحركات: لا')}`}
                          </Text>
                        </VStack>
                      </SelectableCard>
                    ))}
                  </Grid>
                </SelectableCardGroup>
              )}
              {info && (
                <Text type="supporting" color="secondary">
                  {isAr ? (info.summary_ar ?? info.summary) : info.summary}
                </Text>
              )}
              <Divider />
              <VStack gap={3}>
                {!transcribeOnly && (
                <Switch
                  label={t('Check harakat (vowels)', 'تدقيق الحركات')}
                  description={
                    info && !info.diacritics
                      ? t('This model writes no vowels.', 'هذا النموذج لا يكتب الحركات.')
                      : t('Flags a wrong fatha, kasra or damma.', 'ينبّه إلى الفتحة أو الكسرة أو الضمة الخاطئة.')
                  }
                  value={harakat && !!info?.diacritics}
                  onChange={setHarakat}
                  isDisabled={!!info && !info.diacritics}
                />
                )}
                {!transcribeOnly && (
                <Switch
                  label={t('Verse prompt', 'تلقين الآية')}
                  description={t(
                    'Tells the model which verse to expect: fewer recognition errors, but it can hide a real mistake.',
                    'يخبر النموذج بالآية المتوقعة: أخطاء تعرّف أقل، لكنه قد يُخفي خطأً حقيقيًا.',
                  )}
                  value={prompt && !!info?.prompt}
                  onChange={setPrompt}
                  isDisabled={!!info && !info.prompt}
                />
                )}
                <Switch
                  label={t('Show alternative transcripts', 'اعرض نصوصًا بديلة')}
                  description={t(
                    'Beam search for the 3 most likely transcripts. About twice as slow.',
                    'بحث شعاعي عن أرجح 3 نصوص. أبطأ بنحو الضعف.',
                  )}
                  value={alternatives}
                  onChange={setAlternatives}
                />
                {!transcribeOnly && (
                <Switch
                  label={t('Explain the mistakes with AI', 'اشرح الأخطاء بالذكاء الاصطناعي')}
                  description={llm ? t(`Uses ${llm}.`, `يستخدم ${llm}.`) : t('Not configured on this server.', 'غير مهيّأ على هذا الخادم.')}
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
                <Heading level={3}>{t('The verse', 'الآية')}</Heading>
              </HStack>
              <SegmentedControl label={t('Verse source', 'مصدر الآية')} value={source} onChange={v => setSource(v as 'quran' | 'text')} layout="fill">
                <SegmentedControlItem value="quran" label={t('Pick a verse', 'اختر آية')} />
                <SegmentedControlItem value="text" label={t('Type it', 'اكتبها')} />
              </SegmentedControl>
              {source === 'quran' ? (
                <VStack gap={3}>
                  <Grid columns={{minWidth: 140}} gap={3}>
                    <Selector
                      label={t('Surah', 'السورة')}
                      options={surahOptions}
                      value={String(surah)}
                      onChange={v => {
                        if (!v) return;
                        setSurah(Number(v));
                        setAyah(1);
                      }}
                      hasSearch
                      searchPlaceholder={t('Search surahs', 'ابحث عن سورة')}
                      isLoading={!surahs.length}
                    />
                    <NumberInput
                      label={t(`Ayah (1-${maxAyah})`, `الآية (1–${maxAyah})`)}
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
                  label={t('Expected text', 'النص المتوقع')}
                  description={t(
                    'Paste the verse as it should be recited, ideally with its diacritics.',
                    'الصق الآية كما ينبغي أن تُتلى، ويُفضَّل أن تكون مشكولة.',
                  )}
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
                <Heading level={3}>{transcribeOnly ? t('Your audio', 'الصوت') : t('Your recitation', 'تلاوتك')}</Heading>
              </HStack>
              <Recorder audio={audio} onChange={setAudio} />
              {examples.length > 0 && (
                <VStack gap={2}>
                  <Divider />
                  <Text type="supporting" color="secondary">
                    {t('No microphone? Try a sample recitation:', 'لا يوجد ميكروفون؟ جرّب تلاوة نموذجية:')}
                  </Text>
                  <HStack gap={2} wrap="wrap">
                    {examples.map(ex => (
                      <Button
                        key={ex.file}
                        label={`${reciterShort(ex.reciter)} · ${ex.ref}`}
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
              label={
                busy
                  ? transcribeOnly
                    ? t('Transcribing…', 'جارٍ التفريغ…')
                    : t('Checking…', 'جارٍ التدقيق…')
                  : transcribeOnly
                    ? t('Transcribe', 'فرّغ الكلام')
                    : t('Check my recitation', 'دقّق تلاوتي')
              }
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
            <Banner status="error" title={transcribeOnly ? t('The transcription failed', 'فشل التفريغ') : t('The check failed', 'فشل التدقيق')} description={error} />
          )}
          {busy && !shown ? (
            <Card padding={8}>
              <VStack gap={4} hAlign="center">
                <Spinner size="xl" label={t('Checking', 'جارٍ التدقيق')} />
                <Text type="body" color="secondary" justify="center">
                  {t(
                    `Transcribing with ${info?.name}. The first check after the server starts also loads the model, which can take a minute.`,
                    `جارٍ التفريغ بنموذج ${info?.name}. أول طلب بعد تشغيل الخادم يحمّل النموذج أيضًا، وقد يستغرق دقيقة.`,
                  )}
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
                title={
                  transcribeOnly
                    ? t('Your transcript will appear here', 'سيظهر النص هنا')
                    : t('Your result will appear here', 'ستظهر النتيجة هنا')
                }
                description={
                  transcribeOnly
                    ? t('Every recognised word, shaded by how confident the model was.', 'كل كلمة متعرَّف عليها، ملوّنة بحسب ثقة النموذج.')
                    : t(
                        "Each word of the verse is marked correct, wrong, missing, extra or mis-vowelled, with the recognizer's confidence.",
                        'تُعلَّم كل كلمة من الآية: صحيحة أو خاطئة أو ناقصة أو زائدة أو بحركة خاطئة، مع ثقة النموذج.',
                      )
                }
              />
            </Card>
          )}
        </div>
      </Grid>
    </VStack>
  );
}
