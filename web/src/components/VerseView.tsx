// The checked verse, right to left, with every word coloured by its verdict. Hover or focus a word for details.
import * as stylex from '@stylexjs/stylex';
import {colorVars, radiusVars, spacingVars} from '@astryxdesign/core/theme/tokens.stylex';
import {Tooltip} from '@astryxdesign/core/Tooltip';
import {HStack, VStack} from '@astryxdesign/core/Stack';
import {Text} from '@astryxdesign/core/Text';
import type {WordOp, WordResult} from '../api';

export const arabic = stylex.create({
  quran: {
    fontFamily: '"Amiri Quran", "Noto Naskh Arabic", "Traditional Arabic", serif',
    direction: 'rtl',
    unicodeBidi: 'isolate',
  },
  naskh: {
    fontFamily: '"Noto Naskh Arabic", "Amiri Quran", serif',
    direction: 'rtl',
    unicodeBidi: 'isolate',
  },
});

const styles = stylex.create({
  verse: {
    fontSize: {default: '2.1rem', '@media (max-width: 640px)': '1.6rem'},
    lineHeight: 2.3,
    textAlign: 'right',
    wordSpacing: '0.12em',
  },
  compact: {fontSize: '1.6rem', lineHeight: 2.1},
  word: {
    display: 'inline-block',
    paddingInline: spacingVars['--spacing-1'],
    marginInline: '0.08em',
    borderRadius: radiusVars['--radius-inner'],
    cursor: 'help',
    outline: 'none',
    transitionProperty: 'background-color',
    transitionDuration: '120ms',
    backgroundColor: {default: 'transparent', ':hover': colorVars['--color-overlay-hover'], ':focus-visible': colorVars['--color-overlay-hover']},
  },
  ok: {color: colorVars['--color-text-success']},
  sub: {color: colorVars['--color-text-error'], backgroundColor: colorVars['--color-error-muted'], fontWeight: 700},
  del: {color: colorVars['--color-text-error'], textDecorationLine: 'line-through', textDecorationThickness: '2px', opacity: 0.8},
  ins: {color: colorVars['--color-text-warning'], fontStyle: 'italic', backgroundColor: colorVars['--color-warning-muted']},
  vowel: {
    color: colorVars['--color-text-orange'],
    textDecorationLine: 'underline',
    textDecorationStyle: 'wavy',
    textDecorationThickness: '2px',
    textUnderlineOffset: '0.35em',
  },
  cell: {
    display: 'inline-flex',
    flexDirection: 'column',
    alignItems: 'center',
    verticalAlign: 'top',
    lineHeight: 1.9,
  },
  conf: {
    fontFamily: 'inherit',
    fontSize: '0.72rem',
    lineHeight: 1,
    fontWeight: 600,
    fontVariantNumeric: 'tabular-nums',
    direction: 'ltr',
    paddingBlock: 2,
    paddingInline: 5,
    borderRadius: radiusVars['--radius-full'],
    marginBottom: 6,
  },
  hi: {color: colorVars['--color-text-success'], backgroundColor: colorVars['--color-success-muted']},
  mid: {color: colorVars['--color-text-warning'], backgroundColor: colorVars['--color-warning-muted']},
  lo: {color: colorVars['--color-text-error'], backgroundColor: colorVars['--color-error-muted']},
  unsure: {outlineWidth: '2px', outlineStyle: 'dotted', outlineColor: colorVars['--color-text-purple'], outlineOffset: '1px'},
  heat: {fontSize: '1.35rem', lineHeight: 2.2, textAlign: 'right', wordSpacing: '0.1em'},
  heatWord: {paddingInline: spacingVars['--spacing-1'], borderRadius: radiusVars['--radius-inner'], marginInline: '0.1em', color: colorVars['--color-text-primary']},
  swatch: {
    display: 'inline-block',
    width: '0.8rem',
    height: '0.8rem',
    borderRadius: radiusVars['--radius-full'],
  },
  swOk: {backgroundColor: colorVars['--color-text-success']},
  swSub: {backgroundColor: colorVars['--color-text-error']},
  swIns: {backgroundColor: colorVars['--color-text-warning']},
  swVowel: {backgroundColor: colorVars['--color-text-orange']},
  swUnsure: {borderWidth: '2px', borderStyle: 'dotted', borderColor: colorVars['--color-text-purple']},
});

const VERDICT: Record<WordOp, string> = {
  ok: 'Correct',
  sub: 'Wrong word or letter',
  del: 'Missing: this word was not heard',
  ins: 'Extra: a word that is not in the verse',
  vowel: 'Wrong vowel (haraka)',
};

function tip(w: WordResult) {
  const lines = [VERDICT[w.op]];
  if (w.op === 'sub' || w.op === 'vowel') lines.push(`Heard: ${w.heard}`);
  if (w.confidence != null) lines.push(`Recognizer confidence: ${Math.round(w.confidence * 100)}%`);
  if (w.unsure) lines.push('Low confidence: this may be a recognition error, not a recitation mistake.');
  return lines.join('\n');
}

/** Confidence band, as in Paper 3's app: high >= 80%, medium 50-80%, low < 50%. */
export const band = (c: number) => (c >= 0.8 ? 'hi' : c >= 0.5 ? 'mid' : 'lo');

export function ConfidenceTag({value}: {value: number}) {
  return (
    <span {...stylex.props(styles.conf, styles[band(value)])} aria-hidden>
      {Math.round(value * 100)}%
    </span>
  );
}

export default function VerseView({
  words,
  isCompact,
  hasConfidence = true,
}: {
  words: WordResult[];
  isCompact?: boolean;
  hasConfidence?: boolean;
}) {
  const showConf = hasConfidence && words.some(w => w.confidence != null);
  return (
    <p {...stylex.props(arabic.quran, styles.verse, isCompact && styles.compact)} lang="ar">
      {words.map((w, i) => (
        <span key={i} {...stylex.props(showConf && styles.cell)}>
          <Tooltip content={<Text type="supporting">{tip(w)}</Text>} maxWidth={280}>
            <span
              tabIndex={0}
              aria-label={`${w.op === 'ins' ? w.heard : w.expected}: ${VERDICT[w.op]}${
                w.confidence != null ? `, confidence ${Math.round(w.confidence * 100)}%` : ''
              }`}
              {...stylex.props(styles.word, styles[w.op], w.unsure && styles.unsure)}>
              {w.op === 'ins' ? w.heard : w.expected}
            </span>
          </Tooltip>
          {showConf && (w.confidence != null ? <ConfidenceTag value={w.confidence} /> : <span {...stylex.props(styles.conf)}>–</span>)}
        </span>
      ))}
    </p>
  );
}

/** The raw transcript as a confidence heat map (Paper 3's view): each word shaded by how sure the model was. */
export function ConfidenceView({words}: {words: {word: string; confidence: number}[]}) {
  return (
    <p lang="ar" {...stylex.props(arabic.naskh, styles.heat)}>
      {words.map((w, i) => (
        <span key={i} {...stylex.props(styles.cell)}>
          <span {...stylex.props(styles.heatWord, styles[band(w.confidence)])}>{w.word}</span>
          <ConfidenceTag value={w.confidence} />
        </span>
      ))}
    </p>
  );
}

export function ConfidenceLegend() {
  return (
    <HStack gap={3} wrap="wrap" vAlign="center">
      <Text type="supporting" color="secondary">
        Word confidence:
      </Text>
      {(
        [
          ['hi', 'high ≥ 80%'],
          ['mid', 'medium 50–80%'],
          ['lo', 'low < 50%'],
        ] as const
      ).map(([k, label]) => (
        <span key={k} {...stylex.props(styles.conf, styles[k])}>
          {label}
        </span>
      ))}
    </HStack>
  );
}

export function Legend({showVowel = true}: {showVowel?: boolean}) {
  const items = [
    {sw: styles.swOk, label: 'correct'},
    {sw: styles.swSub, label: 'wrong or missing'},
    {sw: styles.swIns, label: 'extra word'},
    ...(showVowel ? [{sw: styles.swVowel, label: 'wrong vowel'}] : []),
    {sw: styles.swUnsure, label: 'recognizer unsure'},
  ];
  return (
    <HStack gap={4} wrap="wrap">
      {items.map(it => (
        <HStack key={it.label} gap={1.5} vAlign="center">
          <span aria-hidden {...stylex.props(styles.swatch, it.sw)} />
          <Text type="supporting" color="secondary">
            {it.label}
          </Text>
        </HStack>
      ))}
    </HStack>
  );
}

export function PlainVerse({text, size = 'md'}: {text: string; size?: 'md' | 'lg'}) {
  return (
    <VStack>
      <p lang="ar" {...stylex.props(arabic.quran, styles.verse, size === 'md' && styles.compact)}>
        {text}
      </p>
    </VStack>
  );
}
