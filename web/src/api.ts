// Types and calls for the Flask API in server.py.

export type ModelInfo = {
  key: string;
  paper: 2 | 3;
  family: string;
  name: string;
  hub: string;
  params: string;
  diacritics: boolean;
  prompt: boolean;
  task: 'check' | 'transcribe';
  summary: string;
  summary_ar?: string;
  loaded: boolean;
  wer_seen?: number;
  wer_unseen?: number;
  wer_masc?: number;
};

export type Surah = {number: number; name: string; name_ar: string; ayahs: number};
export type Example = {file: string; text: string; reciter: string; ref: string; url: string};

export type WordOp = 'ok' | 'sub' | 'del' | 'ins' | 'vowel';
export type WordResult = {
  op: WordOp;
  expected: string | null;
  heard: string | null;
  confidence: number | null;
  unsure: boolean;
};

export type CheckResult = {
  model: string;
  model_name: string;
  expected: string;
  heard: string;
  harakat: boolean;
  prompted: boolean;
  words: WordResult[];
  heard_words: {word: string; confidence: number}[];
  alternatives: {text: string; score: number}[];
  notes: string[];
  explanation: string | null;
  metrics: {
    words_wrong: number;
    vowel_mistakes: number | null;
    total_words: number;
    confidence: number | null;
    wer: number;
    cer: number;
    cosine: number;
    tfidf_cosine: number;
    euclidean: number;
  };
  timing: {seconds: number; latency: number; rtf: number};
};

export type TranscribeResult = {
  model: string;
  model_name: string;
  paper: 2 | 3;
  heard: string;
  heard_words: {word: string; confidence: number}[];
  confidence: number | null;
  alternatives: {text: string; score: number}[];
  seconds: number;
  latency: number;
  rtf: number;
};

export type Health = {status: string; models: string[]; loaded: string[]; llm: string | null};

async function getJSON<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `${r.status} ${r.statusText}`);
  return r.json();
}

export const api = {
  health: () => getJSON<Health>('/api/health'),
  models: () => getJSON<ModelInfo[]>('/api/models'),
  surahs: () => getJSON<Surah[]>('/api/surahs'),
  verse: (surah: number, ayah: number) =>
    getJSON<{surah: number; ayah: number; name: string; text: string}>(`/api/verse?surah=${surah}&ayah=${ayah}`),
  examples: () => getJSON<Example[]>('/api/examples'),
  async check(form: {
    audio: Blob;
    filename: string;
    model: string;
    expected: string;
    harakat: boolean;
    prompt: boolean;
    alternatives: boolean;
    explain: boolean;
    lang: string;
  }): Promise<CheckResult> {
    const body = new FormData();
    body.append('audio', form.audio, form.filename);
    body.append('model', form.model);
    body.append('expected', form.expected);
    body.append('lang', form.lang);
    for (const k of ['harakat', 'prompt', 'alternatives', 'explain'] as const) body.append(k, String(form[k]));
    const r = await fetch('/api/check', {method: 'POST', body});
    const data = await r.json().catch(() => ({error: `${r.status} ${r.statusText}`}));
    if (!r.ok) throw new Error(data.error ?? 'The check failed.');
    return data;
  },
  async transcribe(form: {audio: Blob; filename: string; model: string; alternatives: boolean}): Promise<TranscribeResult> {
    const body = new FormData();
    body.append('audio', form.audio, form.filename);
    body.append('model', form.model);
    body.append('alternatives', String(form.alternatives));
    const r = await fetch('/api/transcribe', {method: 'POST', body});
    const data = await r.json().catch(() => ({error: `${r.status} ${r.statusText}`}));
    if (!r.ok) throw new Error(data.error ?? 'The transcription failed.');
    return data;
  },
};

// Results data written by export_site_data.py (static file, works without the API).
export type Run = {
  id: string;
  label: string;
  name: string;
  base: string;
  condition: 'seen' | 'unseen' | 'beam' | 'prompt' | 'lm' | 'other';
  ours: boolean;
  group: string;
  wer: number;
  cer: number;
  wer_diacritics: number;
  cer_diacritics: number;
  vowelled_words: number;
  cosine: number;
  tfidf_cosine: number;
  euclidean: number;
  detect_word: number;
  detect_letter: number;
  detect_haraka: number;
  false_alarm_word: number;
  false_alarm_letter: number;
  false_alarm_haraka: number;
  real_time_factor: number;
};

export type ResultsData = {
  updated: string;
  runs: Run[];
  reciters: Record<string, {reciter: string; clips: number; wer: number}[]>;
  calibration: Record<string, {bin: string; words: number; error_rate: number}[]>;
  confusions: {
    words: {expected: string; heard: string; count: number}[];
    letters: {expected: string; heard: string; expected_name: string; heard_name: string; count: number}[];
    dropped: {word: string; count: number}[];
    added: {word: string; count: number}[];
  };
  real_errors: {set: string; model: string; group: string; caught: number; mistakes: number; false_alarms: number; checked: number}[];
  paper3: {
    model: string;
    data: string;
    utterances: number;
    hours: number;
    wer: number;
    cer: number;
    clean: {wer: number; cer: number; n: number};
    noisy: {wer: number; cer: number; n: number};
    substitutions: number;
    deletions: number;
    insertions: number;
    words: number;
    dev_wer: number;
    epochs: number;
  };
  test_sets: Record<'seen' | 'unseen', {clips: number; hours: number; reciters: number}>;
};

export const loadResults = () => getJSON<ResultsData>('/data/results.json');

export const pct = (x: number | null | undefined, digits = 1) =>
  x == null || Number.isNaN(x) ? '–' : `${(x * 100).toFixed(digits)}%`;
