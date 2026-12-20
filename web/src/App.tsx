import {lazy, Suspense, useEffect, useState} from 'react';
import * as stylex from '@stylexjs/stylex';
import {AppShell} from '@astryxdesign/core/AppShell';
import {TopNav, TopNavHeading, TopNavItem} from '@astryxdesign/core/TopNav';
import {MobileNav} from '@astryxdesign/core/MobileNav';
import {useMediaQuery} from '@astryxdesign/core/hooks';
import {SideNavItem, SideNavSection} from '@astryxdesign/core/SideNav';
import {NavIcon} from '@astryxdesign/core/NavIcon';
import {Icon} from '@astryxdesign/core/Icon';
import {Button} from '@astryxdesign/core/Button';
import {LinkProvider} from '@astryxdesign/core/Link';
import {Center} from '@astryxdesign/core/Center';
import {Spinner} from '@astryxdesign/core/Spinner';
import {HStack} from '@astryxdesign/core/Stack';
import {Theme} from '@astryxdesign/core/theme';
import {themes, defaultThemeSlug} from './astryx-themes';
import {
  BookOpenIcon,
  ChartBarIcon,
  HomeIcon,
  MicrophoneIcon,
  BeakerIcon,
  UserGroupIcon,
  Bars3Icon,
  MoonIcon,
  SunIcon,
} from '@heroicons/react/24/outline';
import {RouterLink, usePath} from './router';
import {useLang} from './i18n';
import Home from './pages/Home';
import Footer from './components/Footer';

const Check = lazy(() => import('./pages/Check'));
const Results = lazy(() => import('./pages/Results'));
const Method = lazy(() => import('./pages/Method'));
const About = lazy(() => import('./pages/About'));
const NotFound = lazy(() => import('./pages/NotFound'));

const PAGES = [
  {path: '/', label: ['Home', 'الرئيسية'], icon: HomeIcon, title: ['Quran recitation checker', 'مدقق تلاوة القرآن']},
  {path: '/check', label: ['Check a recitation', 'تحقق من تلاوتك'], icon: MicrophoneIcon},
  {path: '/results', label: ['Results', 'النتائج'], icon: ChartBarIcon},
  {path: '/method', label: ['How it works', 'كيف يعمل'], icon: BeakerIcon},
  {path: '/about', label: ['About', 'عن المشروع'], icon: UserGroupIcon},
] as const;

const styles = stylex.create({
  main: {maxWidth: 1180, marginInline: 'auto', width: '100%'},
  loading: {minHeight: 320},
});

function page(path: string) {
  switch (path) {
    case '/':
      return <Home />;
    case '/check':
      return <Check />;
    case '/results':
      return <Results />;
    case '/method':
      return <Method />;
    case '/about':
      return <About />;
    default:
      return <NotFound />;
  }
}

export default function App() {
  const path = usePath();
  const current = PAGES.find(p => p.path === path);
  const {t, isAr, setLang} = useLang();
  const tl = (pair: readonly [string, string]) => t(pair[0], pair[1]);
  const brand = t('Tilawa', 'تلاوة');
  const isNarrow = useMediaQuery('(max-width: 820px)');
  // Colour mode: follows the system until the visitor picks one with the toggle; the choice is remembered.
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  const [mode, setMode] = useState<'system' | 'light' | 'dark'>(
    () => (localStorage.getItem('tilawa-mode') as 'light' | 'dark' | null) ?? 'system',
  );
  const isDark = mode === 'system' ? systemDark : mode === 'dark';
  const toggleMode = () => {
    const next = isDark ? 'light' : 'dark';
    // Picking the system's own mode goes back to following the system.
    const stored = next === (systemDark ? 'dark' : 'light') ? 'system' : next;
    setMode(stored);
    if (stored === 'system') localStorage.removeItem('tilawa-mode');
    else localStorage.setItem('tilawa-mode', stored);
  };
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [path]);
  useEffect(() => {
    const name = current ? tl('title' in current ? current.title : current.label) : t('Not found', 'الصفحة غير موجودة');
    document.title = `${name} · ${brand}`;
  }, [current, isAr]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Theme theme={themes[defaultThemeSlug]} mode={mode}>
    <LinkProvider component={RouterLink}>
      <AppShell
        variant="surface"
        contentPadding={6}
        mobileNav={
          <MobileNav
            label={t('Pages', 'الصفحات')}
            isOpen={menuOpen}
            onOpenChange={setMenuOpen}
            header={<TopNavHeading heading={brand} headingHref="/" />}>
            <SideNavSection title={t('Pages', 'الصفحات')}>
              {PAGES.map(p => (
                <SideNavItem
                  key={p.path}
                  label={tl(p.label)}
                  href={p.path}
                  icon={p.icon}
                  isSelected={p.path === path}
                />
              ))}
            </SideNavSection>
          </MobileNav>
        }
        topNav={
          <TopNav
            label={t('Site navigation', 'التنقل في الموقع')}
            heading={
              <>
                {isNarrow && (
                  <Button
                    label={t('Open menu', 'افتح القائمة')}
                    isIconOnly
                    variant="ghost"
                    icon={<Icon icon={Bars3Icon} size="md" />}
                    onClick={() => setMenuOpen(true)}
                  />
                )}
                <TopNavHeading
                  heading={brand}
                  headingHref="/"
                  logo={<NavIcon icon={<Icon icon={BookOpenIcon} size="sm" />} />}
                />
              </>
            }
            centerContent={
              isNarrow
                ? undefined
                : PAGES.slice(1).map(p => (
                    <TopNavItem key={p.path} label={tl(p.label)} href={p.path} isSelected={p.path === path} />
                  ))
            }
            endContent={
              <HStack gap={2} vAlign="center">
                <Button
                  label={isNarrow ? (isAr ? 'EN' : 'ع') : isAr ? 'English' : 'العربية'}
                  aria-label={isAr ? 'Switch to English' : 'التبديل إلى العربية'}
                  tooltip={isAr ? 'Switch to English' : 'التبديل إلى العربية'}
                  variant="ghost"
                  onClick={() => setLang(isAr ? 'en' : 'ar')}
                />
                <Button
                  label={isDark ? t('Switch to light mode', 'التبديل إلى الوضع الفاتح') : t('Switch to dark mode', 'التبديل إلى الوضع الداكن')}
                  tooltip={isDark ? t('Light mode', 'الوضع الفاتح') : t('Dark mode', 'الوضع الداكن')}
                  isIconOnly
                  variant="ghost"
                  icon={<Icon icon={isDark ? SunIcon : MoonIcon} size="md" />}
                  onClick={toggleMode}
                />
                {path !== '/check' && !isNarrow && (
                  <Button
                    label={t('Try it', 'جرّبه')}
                    variant="primary"
                    href="/check"
                    icon={<Icon icon={MicrophoneIcon} size="sm" />}
                  />
                )}
              </HStack>
            }
          />
        }>
        <Suspense
          fallback={
            <Center xstyle={styles.loading}>
              <Spinner size="lg" label={t('Loading page', 'جارٍ تحميل الصفحة')} />
            </Center>
          }>
          <main {...stylex.props(styles.main)}>{page(path)}</main>
          <Footer />
        </Suspense>
      </AppShell>
    </LinkProvider>
    </Theme>
  );
}
