import { analyticsScripts } from '@shipwords/core/analytics';
import { captureAttribution } from '@shipwords/core/react/attribution';
import { promptGoogleOneTap } from '@shipwords/core/react/google-identity';
import { identify } from '@shipwords/core/react/track';
import { createRootRoute, HeadContent, Link, Outlet, Scripts } from '@tanstack/react-router';
import { type ReactNode, useEffect } from 'react';
import { authClient } from '~/lib/auth';
import { getPublicConfig } from '~/lib/public-config';
import { m } from '~/paraglide/messages.js';
import { getLocale, setLocale } from '~/paraglide/runtime.js';
import { AccountDialog, AccountLink } from '~/site/account';
import { SUPPORT_EMAIL } from '~/site/legal';
import { PricingDialog, PricingLink } from '~/site/pricing';
import { openSignIn, SignInDialog } from '~/site/sign-in';
import appCss from '~/site/styles.css?url';
import site from '../../site.config';

export const Route = createRootRoute({
  loader: () => getPublicConfig(),
  head: () => ({
    meta: [{ charSet: 'utf-8' }, { name: 'viewport', content: 'width=device-width, initial-scale=1' }],
    links: [
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
      { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter+Tight:wght@400;500;600;700&display=swap' },
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
    ],
    // Analytics scripts are skipped in local dev so dev traffic stays out of reports.
    scripts: import.meta.env.DEV ? [] : analyticsScripts(site),
  }),
  shellComponent: Document,
  component: Layout,
  notFoundComponent: NotFound,
});

// 404: React 19 hoists title and meta into head. Lists the main entry points; each site adds its own pages.
function NotFound() {
  return (
    <section className="legal">
      <title>{m.common_not_found_title({ name: site.name })}</title>
      <meta name="robots" content="noindex" />
      <h1>{m.common_not_found_heading()}</h1>
      <p>{m.common_not_found_intro()}</p>
      <ul>
        <li>
          <Link to="/">{m.common_not_found_home()}</Link>
        </li>
        <li>
          <a href="/#pricing">{m.common_nav_pricing()}</a>
        </li>
      </ul>
    </section>
  );
}

function Document({ children }: { children: ReactNode }) {
  return (
    <html lang={getLocale()}>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function Layout() {
  const config = Route.useLoaderData();
  const auth = authClient(config.googleClientId);
  const session = auth.useSession();
  const user = session.data?.user;

  useEffect(() => {
    captureAttribution();
  }, []);

  useEffect(() => {
    // Show Google One Tap when signed out; skipped when Google is not configured.
    if (session.isPending || session.data || !config.googleClientId) return;
    promptGoogleOneTap(auth, config.googleClientId);
  }, [auth, session.isPending, session.data, config.googleClientId]);

  useEffect(() => {
    if (user?.id) identify(user.id);
  }, [user?.id]);

  return (
    <div className="page oyla-shell">
      <header className="site-header oyla-header">
        <Link to="/" className="brand oyla-wordmark" aria-label="OYLA home">
          OYLA
        </Link>
        <nav className="oyla-nav">
          <a className="oyla-nav-link oyla-about" href="/#about">ABOUT</a>
          <a className="oyla-nav-link oyla-bag" href="/#pricing">[BAG]</a>
          {user ? (
            <AccountLink className="avatar oyla-avatar" title={user.email}>
              {user.image ? (
                <img src={user.image} alt="" referrerPolicy="no-referrer" />
              ) : (
                (user.name || user.email).slice(0, 1).toUpperCase()
              )}
            </AccountLink>
          ) : config.signInAvailable ? (
            <a
              href="/login"
              className="oyla-nav-link oyla-signin"
              onClick={(e) => {
                e.preventDefault();
                openSignIn();
              }}
            >
              SIGN IN
            </a>
          ) : null}
          <button type="button" className="oyla-menu" aria-label="Menu" onClick={() => document.getElementById('pricing')?.scrollIntoView({behavior:'smooth'})}>
            <span /><span />
          </button>
        </nav>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="site-footer oyla-footer" id="footer">
        <div className="oyla-footer-left">
          <span className="oyla-footer-brand">OYLA Studio</span>
          <span className="oyla-footer-note">Handcrafted in small batches<br/>Based online · © OYLA {new Date().getFullYear()}</span>
        </div>
        <div className="oyla-footer-news">
          <p className="oyla-news-title">Newsletter</p>
          <p className="oyla-news-copy">Join our list. First to know new drops. 10% off your first order.</p>
          <form className="oyla-news-form" onSubmit={(e)=>{e.preventDefault(); const el=e.currentTarget.querySelector('input'); if(el && el.value) { el.value=''; el.placeholder='Subscribed — thank you.'; }}}>
            <input type="email" placeholder="Email address" aria-label="Email address" />
            <button type="submit">SUBSCRIBE</button>
          </form>
        </div>
        <nav className="oyla-footer-links">
          <Link to="/privacy">{m.common_footer_privacy()}</Link>
          <Link to="/terms">{m.common_footer_terms()}</Link>
          <Link to="/refunds">{m.common_footer_refunds()}</Link>
          <Link to="/aup">{m.common_footer_aup()}</Link>
          <Link to="/dmca">{m.common_footer_dmca()}</Link>
          <a href={`mailto:${SUPPORT_EMAIL}`}>{m.common_footer_contact()}</a>
        </nav>
      </footer>
      <SignInDialog />
      <PricingDialog />
      <AccountDialog />
    </div>
  );
}

// For local review: the header globe toggles en/zh (sets a cookie and reloads). Production is English only; DEV is false in builds so this never renders.
// Dev-only, so styles are inline rather than in styles.css.
function LocaleToggle() {
  const zh = getLocale() === 'zh';
  const label = zh ? 'Switch to English' : 'Switch to Chinese';
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setLocale(zh ? 'en' : 'zh')}
      style={{ padding: '0.2rem 0.6rem', borderRadius: 999, font: '600 12px/1.6 monospace' }}
    >
      {zh ? 'ZH' : 'EN'}
    </button>
  );
}
