// Arabic-first localization. Strings live next to the code as pairs: t('English', 'العربية').
// The language is Arabic unless the visitor switched to English (remembered in localStorage). The <html> lang and dir
// follow it, which is what mirrors Astryx's layout (logical properties) and text; Astryx's own component strings come
// from its ar-SA catalog through InternationalizationProvider.
import {createContext, useContext, useEffect, useMemo, useState, type ReactNode} from 'react';
import {InternationalizationProvider} from '@astryxdesign/core/i18n';
import arSA from '@astryxdesign/core/locales/ar-SA.generated.js';

export type Lang = 'ar' | 'en';

type LangContext = {
  lang: Lang;
  isAr: boolean;
  setLang: (l: Lang) => void;
  /** The text in the current language. */
  t: (en: string, ar: string) => string;
  /** A number in the current language's digits. */
  num: (n: number, opts?: Intl.NumberFormatOptions) => string;
};

const Ctx = createContext<LangContext | null>(null);

function initial(): Lang {
  const stored = localStorage.getItem('tilawa-lang');
  if (stored === 'ar' || stored === 'en') return stored;
  const q = new URLSearchParams(window.location.search).get('lang');
  return q === 'en' ? 'en' : 'ar';
}

export function LangProvider({children}: {children: ReactNode}) {
  const [lang, setLangState] = useState<Lang>(initial);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);
  const value = useMemo<LangContext>(() => {
    const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
    return {
      lang,
      isAr: lang === 'ar',
      setLang: l => {
        localStorage.setItem('tilawa-lang', l);
        setLangState(l);
      },
      t: (en, ar) => (lang === 'ar' ? ar : en),
      // Western digits in both languages: they match the metrics, tables and charts.
      num: (n, opts) => new Intl.NumberFormat(locale, {numberingSystem: 'latn', ...opts}).format(n),
    };
  }, [lang]);
  return (
    <Ctx.Provider value={value}>
      {/* Western digits in Arabic too (-u-nu-latn), matching the metrics written in the page text. */}
      <InternationalizationProvider
        locale={lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en'}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        messages={{'ar-SA-u-nu-latn': arSA, 'ar-SA': arSA}}>
        {children}
      </InternationalizationProvider>
    </Ctx.Provider>
  );
}

/** "3 mistakes" / "3 أخطاء": Arabic has singular, dual, plural (3-10) and 11+ forms. */
export function countAr(n: number, one: string, two: string, few: string, many: string) {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${n} ${few}`;
  return `${n} ${many}`;
}

export function useLang() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useLang outside LangProvider');
  return c;
}
