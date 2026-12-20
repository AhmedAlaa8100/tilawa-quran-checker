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
import {
  BookOpenIcon,
  ChartBarIcon,
  HomeIcon,
  MicrophoneIcon,
  BeakerIcon,
  UserGroupIcon,
  Bars3Icon,
} from '@heroicons/react/24/outline';
import {RouterLink, usePath} from './router';
import Home from './pages/Home';
import Footer from './components/Footer';

const Check = lazy(() => import('./pages/Check'));
const Results = lazy(() => import('./pages/Results'));
const Method = lazy(() => import('./pages/Method'));
const About = lazy(() => import('./pages/About'));
const NotFound = lazy(() => import('./pages/NotFound'));

const PAGES = [
  {path: '/', label: 'Home', icon: HomeIcon, title: 'Tilawa · Quran recitation checker'},
  {path: '/check', label: 'Check a recitation', icon: MicrophoneIcon, title: 'Check a recitation · Tilawa'},
  {path: '/results', label: 'Results', icon: ChartBarIcon, title: 'Results · Tilawa'},
  {path: '/method', label: 'How it works', icon: BeakerIcon, title: 'How it works · Tilawa'},
  {path: '/about', label: 'About', icon: UserGroupIcon, title: 'About · Tilawa'},
];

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
  const isNarrow = useMediaQuery('(max-width: 820px)');
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [path]);
  useEffect(() => {
    document.title = current?.title ?? 'Not found · Tilawa';
  }, [current]);

  return (
    <LinkProvider component={RouterLink}>
      <AppShell
        variant="surface"
        contentPadding={6}
        mobileNav={
          <MobileNav label="Pages" isOpen={menuOpen} onOpenChange={setMenuOpen} header={<TopNavHeading heading="Tilawa" headingHref="/" />}>
            <SideNavSection title="Pages">
              {PAGES.map(p => (
                <SideNavItem
                  key={p.path}
                  label={p.label}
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
            label="Site navigation"
            heading={
              <>
                {isNarrow && (
                  <Button
                    label="Open menu"
                    isIconOnly
                    variant="ghost"
                    icon={<Icon icon={Bars3Icon} size="md" />}
                    onClick={() => setMenuOpen(true)}
                  />
                )}
                <TopNavHeading
                  heading="Tilawa"
                  headingHref="/"
                  logo={<NavIcon icon={<Icon icon={BookOpenIcon} size="sm" />} />}
                />
              </>
            }
            centerContent={
              isNarrow
                ? undefined
                : PAGES.slice(1).map(p => (
                    <TopNavItem key={p.path} label={p.label} href={p.path} isSelected={p.path === path} />
                  ))
            }
            endContent={
              path !== '/check' ? (
                <Button
                  label="Try it"
                  variant="primary"
                  href="/check"
                  icon={<Icon icon={MicrophoneIcon} size="sm" />}
                />
              ) : undefined
            }
          />
        }>
        <Suspense
          fallback={
            <Center xstyle={styles.loading}>
              <Spinner size="lg" label="Loading page" />
            </Center>
          }>
          <main {...stylex.props(styles.main)}>{page(path)}</main>
          <Footer />
        </Suspense>
      </AppShell>
    </LinkProvider>
  );
}
