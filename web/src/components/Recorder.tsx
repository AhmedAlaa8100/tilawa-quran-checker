// Microphone recording with a live level meter and timer, plus file upload. Produces one audio Blob.
import {useEffect, useRef, useState} from 'react';
import * as stylex from '@stylexjs/stylex';
import {colorVars, radiusVars} from '@astryxdesign/core/theme/tokens.stylex';
import {VStack, HStack} from '@astryxdesign/core/Stack';
import {Button} from '@astryxdesign/core/Button';
import {Icon} from '@astryxdesign/core/Icon';
import {Text} from '@astryxdesign/core/Text';
import {FileInput} from '@astryxdesign/core/FileInput';
import {Banner} from '@astryxdesign/core/Banner';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {MicrophoneIcon, StopIcon, TrashIcon} from '@heroicons/react/24/solid';

export type Audio = {blob: Blob; filename: string; url: string; source: 'mic' | 'file' | 'example'; label: string};

const MAX_SECONDS = 60;

const styles = stylex.create({
  meter: {
    height: 56,
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    gap: 3,
    paddingInline: 12,
    borderRadius: radiusVars['--radius-container'],
    backgroundColor: colorVars['--color-background-muted'],
    overflow: 'hidden',
  },
  bar: {
    flex: '1 1 0',
    minWidth: 2,
    borderRadius: radiusVars['--radius-full'],
    backgroundColor: colorVars['--color-accent'],
    transitionProperty: 'height',
    transitionDuration: '80ms',
  },
  idleBar: {backgroundColor: colorVars['--color-border-emphasized']},
  recDot: {
    width: 10,
    height: 10,
    borderRadius: radiusVars['--radius-full'],
    backgroundColor: colorVars['--color-error'],
    animationName: stylex.keyframes({'0%': {opacity: 1}, '50%': {opacity: 0.25}, '100%': {opacity: 1}}),
    animationDuration: '1.2s',
    animationIterationCount: 'infinite',
  },
  audio: {width: '100%', height: 40},
  timer: {fontVariantNumeric: 'tabular-nums'},
});

const BARS = 40;
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function pickMime() {
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'])
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) return m;
  return '';
}

export default function Recorder({audio, onChange}: {audio: Audio | null; onChange: (a: Audio | null) => void}) {
  const [mode, setMode] = useState<'mic' | 'file'>('mic');
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => Array(BARS).fill(0.06));
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const rec = useRef<{mr: MediaRecorder; stream: MediaStream; ctx: AudioContext; raf: number; t0: number} | null>(null);

  useEffect(() => () => stop(true), []); // eslint-disable-line react-hooks/exhaustive-deps

  async function start() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('This browser cannot record audio here. Use HTTPS (or localhost), or upload a file instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}});
      const mime = pickMime();
      const mr = new MediaRecorder(stream, mime ? {mimeType: mime} : undefined);
      const chunks: BlobPart[] = [];
      mr.ondataavailable = e => e.data.size && chunks.push(e.data);
      mr.onstop = () => {
        const type = mr.mimeType || 'audio/webm';
        const blob = new Blob(chunks, {type});
        const ext = type.includes('ogg') ? 'ogg' : type.includes('mp4') ? 'm4a' : 'webm';
        onChange({blob, filename: `recording.${ext}`, url: URL.createObjectURL(blob), source: 'mic', label: 'Your recording'});
      };
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      const t0 = performance.now();
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (const v of data) peak = Math.max(peak, Math.abs(v - 128) / 128);
        setLevels(l => [...l.slice(1), Math.max(0.06, Math.min(1, peak * 1.8))]);
        const s = (performance.now() - t0) / 1000;
        setElapsed(s);
        if (s >= MAX_SECONDS) stop();
        else if (rec.current) rec.current.raf = requestAnimationFrame(tick);
      };
      rec.current = {mr, stream, ctx, raf: requestAnimationFrame(tick), t0};
      if (audio) onChange(null);
      mr.start();
      setRecording(true);
    } catch (e) {
      setError(
        e instanceof DOMException && e.name === 'NotAllowedError'
          ? 'Microphone access was blocked. Allow it in the browser\u2019s address bar, or upload a file.'
          : 'Could not start the microphone.',
      );
    }
  }

  function stop(silent = false) {
    const r = rec.current;
    if (!r) return;
    rec.current = null;
    cancelAnimationFrame(r.raf);
    if (!silent && r.mr.state !== 'inactive') r.mr.stop();
    r.stream.getTracks().forEach(t => t.stop());
    r.ctx.close();
    setRecording(false);
    setLevels(Array(BARS).fill(0.06));
  }

  function pickFile(f: File | File[] | null) {
    const one = Array.isArray(f) ? f[0] ?? null : f;
    setFile(one);
    onChange(one ? {blob: one, filename: one.name, url: URL.createObjectURL(one), source: 'file', label: one.name} : null);
  }

  return (
    <VStack gap={3}>
      <SegmentedControl label="Audio source" value={mode} onChange={v => setMode(v as 'mic' | 'file')} layout="fill">
        <SegmentedControlItem value="mic" label="Record" />
        <SegmentedControlItem value="file" label="Upload a file" />
      </SegmentedControl>

      {mode === 'mic' ? (
        <VStack gap={3}>
          <div {...stylex.props(styles.meter)} aria-hidden>
            {levels.map((l, i) => (
              <span key={i} {...stylex.props(styles.bar, !recording && styles.idleBar)} style={{height: `${l * 100}%`}} />
            ))}
          </div>
          <HStack gap={3} vAlign="center" hAlign="between" wrap="wrap">
            {recording ? (
              <HStack gap={2} vAlign="center">
                <span {...stylex.props(styles.recDot)} />
                <Text type="label" xstyle={styles.timer}>
                  Recording {fmt(elapsed)} / {fmt(MAX_SECONDS)}
                </Text>
              </HStack>
            ) : (
              <Text type="supporting" color="secondary">
                Recite one verse in a quiet place, then press stop.
              </Text>
            )}
            {recording ? (
              <Button label="Stop" variant="destructive" icon={<Icon icon={StopIcon} size="sm" />} onClick={() => stop()} />
            ) : (
              <Button
                label={audio?.source === 'mic' ? 'Record again' : 'Start recording'}
                variant="primary"
                icon={<Icon icon={MicrophoneIcon} size="sm" />}
                onClick={start}
              />
            )}
          </HStack>
        </VStack>
      ) : (
        <FileInput
          label="Audio file"
          isLabelHidden
          mode="dropzone"
          accept="audio/*,.wav,.mp3,.m4a,.flac,.ogg,.webm"
          maxSize={20 * 1024 * 1024}
          value={file}
          onChange={pickFile}
          placeholder="Drop a recording here or browse (WAV, MP3, M4A, FLAC, OGG; up to 20 MB, 60 s)"
        />
      )}

      {error && <Banner status="error" title={error} />}

      {audio && !recording && (
        <VStack gap={2}>
          <HStack gap={2} hAlign="between" vAlign="center">
            <Text type="supporting" color="secondary">
              {audio.label}
            </Text>
            <Button
              label="Remove"
              variant="ghost"
              size="sm"
              icon={<Icon icon={TrashIcon} size="sm" />}
              onClick={() => {
                setFile(null);
                onChange(null);
              }}
            />
          </HStack>
          <audio controls src={audio.url} {...stylex.props(styles.audio)} />
        </VStack>
      )}
    </VStack>
  );
}
