import type { Context } from 'hono';
import type { AppEnv } from './env_app';
import { createRepo, getRepo, listRepos, lookupToken, REPO_NAME_RE, audit } from './db';
import type { TokenRow } from './db';
import { engineFor } from './engine';
import { resolveToken } from './auth';

/**
 * Server-rendered app surfaces aligned with the landing page's design system:
 * Saans variable typography with Geist Mono for git/API literals, light primary
 * canvas alternating with soft neutral (#f5f5f5) card bands, hairline inset
 * borders, high-contrast pill actions, and the rounded-b-32 transition into the
 * dark footer. Routes and auth contracts remain unchanged.
 */

const FONT_FACE = `
@font-face{font-family:saans;src:url("/assets/fonts/MSaansVF.woff2")format("woff2");font-display:swap;font-weight:100 900}
@font-face{font-family:"saans Fallback";src:local(Arial);ascent-override:95.72%;descent-override:22.67%;line-gap-override:0.0%;size-adjust:99.25%}
@font-face{font-family:"Geist Mono";font-style:normal;font-weight:100 900;font-display:swap;src:url("/assets/fonts/ui/5ce348bf30bf5439-s.27spqqad3wyeo.woff2")format("woff2");unicode-range:U+460-52F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F}
@font-face{font-family:"Geist Mono";font-style:normal;font-weight:100 900;font-display:swap;src:url("/assets/fonts/ui/4fa387ec64143e14-s.3f4zuumv8svu0.woff2")format("woff2");unicode-range:U+301,U+400-45F,U+490-491,U+4B0-4B1,U+2116}
@font-face{font-family:"Geist Mono";font-style:normal;font-weight:100 900;font-display:swap;src:url("/assets/fonts/ui/6306c77e7c8268e4-s.34r5yzckw0h2s.woff2")format("woff2");unicode-range:U+2000-2001,U+2004-2008,U+200A,U+23B8-23BD,U+2500-259F}
@font-face{font-family:"Geist Mono";font-style:normal;font-weight:100 900;font-display:swap;src:url("/assets/fonts/ui/7d817b4c03b0c5f1-s.2jyz_zw3a8jit.woff2")format("woff2");unicode-range:U+102-103,U+110-111,U+128-129,U+168-169,U+1A0-1A1,U+1AF-1B0,U+300-301,U+303-304,U+308-309,U+323,U+329,U+1EA0-1EF9,U+20AB}
@font-face{font-family:"Geist Mono";font-style:normal;font-weight:100 900;font-display:swap;src:url("/assets/fonts/ui/bbc41e54d2fcbd21-s.30bdpjkrtcces.woff2")format("woff2");unicode-range:U+100-2BA,U+2BD-2C5,U+2C7-2CC,U+2CE-2D7,U+2DD-2FF,U+304,U+308,U+329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF}
@font-face{font-family:"Geist Mono";font-style:normal;font-weight:100 900;font-display:swap;src:url("/assets/fonts/ui/797e433ab948586e-s.p.1v5bejj26fx9h.woff2")format("woff2");unicode-range:U+??,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+304,U+308,U+329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
`;

const CSS = `
:root {
  color-scheme: light;
  --neutral-0: 0 0% 100%;
  --neutral-5: 0 0% 96%;
  --neutral-10: 0 0% 93%;
  --neutral-20: 0 0% 86%;
  --neutral-30: 0 0% 76%;
  --neutral-40: 0 0% 68%;
  --neutral-50: 0 0% 53%;
  --neutral-60: 0 0% 44%;
  --neutral-90: 0 0% 15%;
  --neutral-100: 0 0% 8%;
  --opacity-black-6: 0 0% 25% / 6%;
  --opacity-black-8: 0 0% 25% / 8%;
  --opacity-black-10: 0 0% 25% / 10%;
  --opacity-black-12: 0 0% 25% / 12%;
  --opacity-black-16: 0 0% 25% / 16%;
  --opacity-white-6: 0 0% 93% / 6%;
  --opacity-white-8: 0 0% 93% / 8%;
  --opacity-white-16: 0 0% 93% / 16%;
  --blue-60: 212 100% 50%;
  --green-5: 97 100% 94%;
  --green-70: 107 88% 26%;
  --red-10: 17 100% 92%;
  --red-70: 12 96% 41%;

  --background-primary: var(--neutral-0);
  --background-secondary: var(--opacity-black-6);
  --background-secondary-hover: var(--opacity-black-10);
  --background-tertiary: var(--opacity-black-8);
  --background-tertiary-hover: var(--opacity-black-12);
  --background-inverse: var(--neutral-100);
  --background-inverse-hover: var(--neutral-90);
  --text-primary: var(--neutral-100);
  --text-secondary: var(--neutral-60);
  --text-tertiary: var(--neutral-50);
  --text-inverse: var(--neutral-0);
  --border-secondary: var(--opacity-black-8);
  --border-tertiary: var(--opacity-black-16);
  --shadow-inset: inset 0 0 0 .5px rgba(0, 0, 0, .1);
  --shadow-card: 0 12px 48px rgba(0, 0, 0, .06);

  --font-saans: "saans", "saans Fallback", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --font-mono: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;

  --mk-card-radius: 24px;
  --mk-hero-title-size: 40px;
  --mk-hero-title-leading: 44px;
  --mk-hero-title-tracking: -0.4px;
  --mk-section-title-size: 32px;
  --mk-section-title-leading: 36px;
  --mk-section-title-tracking: 0px;
  --mk-hero-subtitle-size: 18px;
  --mk-hero-subtitle-leading: 25px;
  --mk-section-pad: 64px;
  --mk-hero-top: 128px;
  --mk-hero-bottom: 48px;
}
@media (min-width: 768px) {
  :root {
    --mk-hero-title-size: 52px;
    --mk-hero-title-leading: 54px;
    --mk-hero-title-tracking: -0.5px;
    --mk-section-title-size: 44px;
    --mk-section-title-leading: 48px;
    --mk-section-title-tracking: -0.4px;
    --mk-hero-subtitle-size: 20px;
    --mk-hero-subtitle-leading: 26px;
    --mk-section-pad: 88px;
    --mk-hero-top: 156px;
    --mk-hero-bottom: 64px;
  }
}
@media (min-width: 1200px) {
  :root {
    --mk-hero-title-size: 60px;
    --mk-hero-title-leading: 60px;
    --mk-hero-title-tracking: -0.6px;
    --mk-section-pad: 112px;
    --mk-hero-top: 176px;
    --mk-hero-bottom: 72px;
  }
}
.dark {
  --background-primary: var(--neutral-100);
  --background-secondary: var(--opacity-white-6);
  --background-tertiary: var(--opacity-white-8);
  --background-inverse: var(--neutral-0);
  --text-primary: var(--neutral-0);
  --text-secondary: var(--neutral-40);
  --text-tertiary: var(--neutral-50);
  --text-inverse: var(--neutral-100);
  --border-secondary: var(--opacity-white-8);
  --border-tertiary: var(--opacity-white-16);
}

*, *::before, *::after { box-sizing: border-box; }
html {
  background-color: hsl(var(--background-primary));
  scroll-behavior: smooth;
  text-decoration-skip-ink: auto;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
html::after {
  content: "";
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background: linear-gradient(hsl(var(--background-primary)) 49.99%, hsl(var(--background-inverse)) 50%);
}
body {
  margin: 0;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: hsl(var(--background-inverse));
  color: hsl(var(--text-primary));
  font-family: var(--font-saans);
  font-feature-settings: "dlig" on, "ss07" on, "calt" off;
  font-size: 16px;
  line-height: 22px;
  font-weight: 456;
  letter-spacing: 0.2px;
}
a { color: inherit; text-decoration: none; }
button, input { font: inherit; font-feature-settings: inherit; color: inherit; }
:focus-visible { outline: none; box-shadow: 0 0 0 4px hsl(var(--blue-60) / 50%); }

/* Grid matching landing.html: 6 -> 8 -> 16 columns inside max-width 1728px */
.kern-grid {
  width: 100%;
  max-width: 1728px;
  margin-inline: auto;
  padding-inline: 20px;
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  column-gap: 20px;
}
.span-full { grid-column: 1 / -1; }
.span-main { grid-column: 1 / -1; }
.span-narrow { grid-column: 1 / -1; }
@media (min-width: 768px) {
  .kern-grid { grid-template-columns: repeat(8, minmax(0, 1fr)); }
  .span-narrow { grid-column: 2 / span 6; }
}
@media (min-width: 1200px) {
  .kern-grid { grid-template-columns: repeat(16, minmax(0, 1fr)); }
  .span-main { grid-column: 2 / span 14; }
  .span-narrow { grid-column: 3 / span 12; }
}
@media (min-width: 1440px) {
  .span-main { grid-column: 3 / span 12; }
  .span-narrow { grid-column: 4 / span 10; }
}

/* Sticky frosted header matching KHjLKa_header */
.kern-header {
  position: sticky;
  top: 0;
  z-index: 9999;
  height: 0;
}
.kern-nav {
  position: relative;
  z-index: 10;
  display: flex;
  align-items: center;
  height: 92px;
  background: color-mix(in srgb, hsl(var(--background-primary)) 90%, transparent);
  -webkit-backdrop-filter: blur(24px);
  backdrop-filter: blur(24px);
  border-bottom: 1px solid transparent;
  transition: height .3s cubic-bezier(.33, 1, .68, 1), border-color .3s cubic-bezier(.33, 1, .68, 1);
}
.kern-header[data-scrolled="true"] .kern-nav {
  height: 68px;
  border-bottom-color: hsl(var(--border-secondary));
}
.kern-nav-inner { align-items: center; }
.kern-nav-left {
  grid-column: 1 / span 4;
  display: flex;
  align-items: center;
  gap: 32px;
}
.kern-nav-right {
  grid-column: 5 / span 2;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
}
@media (min-width: 768px) {
  .kern-nav-left { grid-column: 1 / span 5; }
  .kern-nav-right { grid-column: 6 / span 3; gap: 20px; }
}
@media (min-width: 1200px) {
  .kern-nav-left { grid-column: 2 / span 7; }
  .kern-nav-right { grid-column: 9 / span 7; }
}
@media (min-width: 1440px) {
  .kern-nav-left { grid-column: 3 / span 6; }
  .kern-nav-right { grid-column: 9 / span 6; }
}
.kern-logo {
  display: flex;
  align-items: center;
  height: 44px;
  margin-left: 8px;
  transition: opacity .15s ease-out;
}
.kern-logo:hover { opacity: .8; }
.kern-logo svg { height: 24px; width: auto; display: block; color: hsl(var(--text-primary)); }
.kern-links { display: none; align-items: center; gap: 24px; }
@media (min-width: 768px) { .kern-links { display: flex; } }
.kern-link {
  display: inline-flex;
  align-items: center;
  height: 44px;
  font-size: 16px;
  line-height: 22px;
  font-weight: 600;
  letter-spacing: 0.2px;
  color: hsl(var(--text-primary));
  transition: color .15s ease-out, opacity .15s ease-out;
}
.kern-link:hover { color: hsl(var(--text-secondary)); }
.kern-link.active { color: hsl(var(--text-secondary)); }
.kern-sep {
  display: none;
  width: 1px;
  height: 28px;
  background: hsl(var(--border-secondary));
}
.kern-hide-mobile { display: none; }
@media (min-width: 768px) {
  .kern-sep { display: block; }
  .kern-hide-mobile { display: inline-flex; }
}

/* Mobile drawer */
.kern-burger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  cursor: pointer;
}
@media (min-width: 768px) { .kern-burger { display: none; } }
.kern-mobile-drawer {
  display: none;
  flex-direction: column;
  gap: 8px;
  padding: 16px 20px 24px;
  background: color-mix(in srgb, hsl(var(--background-primary)) 96%, transparent);
  -webkit-backdrop-filter: blur(24px);
  backdrop-filter: blur(24px);
  border-bottom: 1px solid hsl(var(--border-secondary));
}
.kern-header[data-mobile-open="true"] .kern-mobile-drawer { display: flex; }
@media (min-width: 768px) { .kern-header[data-mobile-open="true"] .kern-mobile-drawer { display: none; } }

/* Main surface & rounded transition over dark footer */
.page-shell {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  background: hsl(var(--background-inverse));
}
.page-main {
  position: relative;
  z-index: 2;
  flex: 1;
  display: flex;
  flex-direction: column;
  margin-bottom: -32px;
  overflow: clip;
  border-bottom-left-radius: 32px;
  border-bottom-right-radius: 32px;
  background: hsl(var(--background-primary));
}

/* Bands: light primary hero -> soft secondary card band */
.band-hero {
  background: hsl(var(--background-primary));
  padding-top: var(--mk-hero-top);
  padding-bottom: var(--mk-hero-bottom);
}
.band-surface {
  flex: 1;
  background: hsl(var(--background-secondary));
  padding-block: var(--mk-section-pad);
}
.band-light {
  background: hsl(var(--background-primary));
  padding-block: var(--mk-section-pad);
}

/* Typography & heading arrangement */
.eyebrow {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  font-weight: 456;
  letter-spacing: 0.2px;
  color: hsl(var(--text-secondary));
}
.display-title {
  margin: 0;
  font-size: var(--mk-hero-title-size);
  line-height: var(--mk-hero-title-leading);
  font-weight: 652;
  letter-spacing: var(--mk-hero-title-tracking);
  color: hsl(var(--text-primary));
  text-wrap: balance;
}
.display-sub {
  margin: 0;
  font-size: var(--mk-hero-subtitle-size);
  line-height: var(--mk-hero-subtitle-leading);
  font-weight: 440;
  color: hsl(var(--text-secondary));
  text-wrap: balance;
}
.card-title {
  margin: 0;
  font-size: 20px;
  line-height: 26px;
  font-weight: 652;
  letter-spacing: 0;
  color: hsl(var(--text-primary));
}
@media (min-width: 768px) {
  .card-title { font-size: 24px; line-height: 30px; }
}
.heading-stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.heading-stack.centered {
  align-items: center;
  text-align: center;
}
.heading-stack.centered .display-sub { max-width: 580px; }
.cta-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 8px;
}

/* Pill buttons matching landing.html */
.pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 44px;
  padding: 0 18px;
  border-radius: 9999px;
  border: 0;
  font-size: 16px;
  line-height: 22px;
  font-weight: 600;
  letter-spacing: 0.2px;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color .15s ease-out, opacity .15s ease-out, transform .15s ease-out;
}
.pill-sm { height: 36px; padding: 0 14px; font-size: 14px; line-height: 20px; }
.pill-primary { background: hsl(var(--background-inverse)); color: hsl(var(--text-inverse)); }
.pill-primary:hover { background: hsl(var(--background-inverse-hover)); }
.pill-secondary { background: hsl(var(--background-tertiary)); color: hsl(var(--text-primary)); }
.pill-secondary:hover { background: hsl(var(--background-tertiary-hover)); }

/* Badges */
.badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 10px;
  border-radius: 9999px;
  font-size: 12px;
  line-height: 16px;
  font-weight: 600;
  letter-spacing: 0.2px;
}
.badge-neutral { background: hsl(var(--background-tertiary)); color: hsl(var(--text-secondary)); }
.badge-public { background: hsl(var(--green-5)); color: hsl(var(--green-70)); }
.badge-inverse { background: hsl(var(--background-inverse)); color: hsl(var(--text-inverse)); }

/* Layout Cards */
.k-card {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  border-radius: var(--mk-card-radius);
  background: hsl(var(--background-primary));
  box-shadow: var(--shadow-inset);
  padding: 24px;
  transition: background-color .25s ease-out, box-shadow .25s ease-out, transform .25s ease-out;
}
@media (min-width: 768px) { .k-card { padding: 36px; } }
.k-card-soft {
  background: hsl(var(--background-secondary));
  box-shadow: var(--shadow-inset);
}
a.k-card:hover {
  transform: translateY(-2px);
  box-shadow: inset 0 0 0 .5px rgba(0, 0, 0, .14), var(--shadow-card);
}
.card-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 20px;
}
@media (min-width: 768px) {
  .card-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .card-grid.cols-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (min-width: 1200px) {
  .card-grid.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

/* Inputs & forms */
.k-input {
  width: 100%;
  height: 46px;
  padding: 0 16px;
  border-radius: 14px;
  border: 1px solid hsl(var(--border-tertiary));
  background: hsl(var(--background-primary));
  color: hsl(var(--text-primary));
  font-size: 16px;
  line-height: 22px;
  transition: border-color .15s ease-out, box-shadow .15s ease-out;
}
.k-input::placeholder { color: hsl(var(--text-tertiary)); }
.k-input:focus {
  outline: none;
  border-color: hsl(var(--text-primary));
  box-shadow: 0 0 0 4px hsl(var(--blue-60) / 25%);
}
.inline-form {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
  align-items: center;
}
@media (min-width: 768px) {
  .inline-form { grid-template-columns: minmax(180px, 1fr) minmax(240px, 1.5fr) auto; }
}
.alert-error {
  border-radius: 14px;
  padding: 12px 16px;
  background: hsl(var(--red-10));
  color: hsl(var(--red-70));
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
}

/* Code surfaces */
.mono { font-family: var(--font-mono); }
.code-block {
  margin: 0;
  padding: 18px 20px;
  border-radius: 16px;
  background: hsl(var(--background-inverse));
  color: hsl(var(--text-inverse));
  font-family: var(--font-mono);
  font-size: 13px;
  line-height: 21px;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-word;
}
.code-inline {
  font-family: var(--font-mono);
  font-size: 13px;
  padding: 2px 7px;
  border-radius: 6px;
  background: hsl(var(--background-tertiary));
  color: hsl(var(--text-primary));
}

/* Repo card hover reveal echoing landing Part 7 */
.repo-card { min-height: 220px; }
.repo-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.repo-card-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 28px;
}
.repo-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 28px;
  padding-top: 16px;
  border-top: 1px solid hsl(var(--border-secondary));
  font-size: 13px;
  line-height: 18px;
  color: hsl(var(--text-secondary));
}
.repo-arrow {
  transition: transform .2s ease-out;
  flex-shrink: 0;
}
a.k-card:hover .repo-arrow { transform: translateX(3px); }

/* Docs layout */
.docs-layout {
  display: grid;
  grid-template-columns: 1fr;
  gap: 24px;
  align-items: start;
}
@media (min-width: 1200px) {
  .docs-layout { grid-template-columns: 240px minmax(0, 1fr); gap: 32px; }
}
.docs-toc {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 20px;
  border-radius: var(--mk-card-radius);
  background: hsl(var(--background-primary));
  box-shadow: var(--shadow-inset);
}
@media (min-width: 1200px) {
  .docs-toc { position: sticky; top: 92px; }
}
.docs-toc a {
  padding: 7px 10px;
  border-radius: 10px;
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  color: hsl(var(--text-secondary));
  transition: background-color .15s ease-out, color .15s ease-out;
}
.docs-toc a:hover {
  background: hsl(var(--background-secondary));
  color: hsl(var(--text-primary));
}
.docs-cards {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.docs-card h2 {
  margin: 0 0 14px;
  font-size: 24px;
  line-height: 30px;
  font-weight: 652;
  letter-spacing: -0.2px;
  color: hsl(var(--text-primary));
}
.docs-card p {
  margin: 10px 0;
  color: hsl(var(--text-secondary));
  font-size: 16px;
  line-height: 24px;
}
.docs-card ul {
  margin: 12px 0;
  padding-left: 20px;
  color: hsl(var(--text-secondary));
}
.docs-card li { margin: 8px 0; line-height: 24px; }
.docs-card pre {
  margin: 16px 0 4px;
  padding: 18px 20px;
  border-radius: 16px;
  background: hsl(var(--background-inverse));
  color: hsl(var(--text-inverse));
  font-family: var(--font-mono);
  font-size: 13px;
  line-height: 21px;
  overflow-x: auto;
}
.docs-card p code, .docs-card li code {
  font-family: var(--font-mono);
  font-size: 13px;
  padding: 2px 7px;
  border-radius: 6px;
  background: hsl(var(--background-tertiary));
  color: hsl(var(--text-primary));
}

/* Dark footer matching landing.html */
.kern-footer {
  position: relative;
  z-index: 1;
  background: hsl(var(--background-primary));
  color: hsl(var(--text-primary));
  padding-top: 96px;
}
@media (min-width: 768px) { .kern-footer { padding-top: 144px; } }
.footer-grid { row-gap: 48px; }
@media (min-width: 1200px) { .footer-grid { row-gap: 96px; } }
.footer-brand { grid-column: 1 / span 6; }
.footer-col-1 { grid-column: 1 / span 3; }
.footer-col-2 { grid-column: 4 / span 3; }
.footer-col-3 { grid-column: 1 / span 3; }
.footer-copy { grid-column: 1 / span 6; font-size: 14px; color: hsl(var(--text-secondary)); margin: 0; }
.footer-legal {
  grid-column: 1 / span 6;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 20px;
  font-size: 14px;
  color: hsl(var(--text-secondary));
}
@media (min-width: 768px) {
  .footer-brand { grid-column: 1 / span 2; }
  .footer-col-1 { grid-column: 3 / span 2; }
  .footer-col-2 { grid-column: 5 / span 2; }
  .footer-col-3 { grid-column: 7 / span 2; }
  .footer-copy { grid-column: 1 / span 2; }
  .footer-legal { grid-column: 3 / span 6; }
}
@media (min-width: 1200px) {
  .footer-brand { grid-column: 2 / span 4; }
  .footer-col-1 { grid-column: 7 / span 3; }
  .footer-col-2 { grid-column: 10 / span 3; }
  .footer-col-3 { grid-column: 13 / span 3; }
  .footer-copy { grid-column: 2 / span 4; }
  .footer-legal { grid-column: 10 / span 6; }
}
@media (min-width: 1440px) {
  .footer-brand { grid-column: 3 / span 4; }
  .footer-col-1 { grid-column: 9 / span 2; }
  .footer-col-2 { grid-column: 11 / span 2; }
  .footer-col-3 { grid-column: 13 / span 2; }
  .footer-copy { grid-column: 3 / span 4; }
  .footer-legal { grid-column: 11 / span 4; }
}
.footer-heading { margin: 0 0 16px; font-size: 14px; line-height: 20px; color: hsl(var(--text-secondary)); }
.footer-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.footer-list a {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  line-height: 22px;
  color: hsl(var(--text-primary));
  transition: opacity .15s ease-out;
}
.footer-list a:hover { opacity: .8; }
.footer-legal a { transition: opacity .15s ease-out; }
.footer-legal a:hover { opacity: .8; }
.footer-wordmark {
  width: 100%;
  padding-top: 96px;
  overflow: clip;
  user-select: none;
}
@media (min-width: 768px) { .footer-wordmark { padding-top: 128px; } }
@media (min-width: 1200px) { .footer-wordmark { padding-top: 160px; } }
.footer-wordmark svg {
  display: block;
  width: 100%;
  height: auto;
  color: hsl(var(--background-secondary));
  transform: translateY(16%);
}
@media (min-width: 1200px) {
  .footer-wordmark svg { transform: translateY(28%); }
}
`;

const KERN_MARK_SVG = `<svg width="700" height="565" viewBox="258 312 700 565" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M264,871c-.1-86.2-.2-172.4-.3-258.5c0-32.8-.1-65.5,0-98.3c0-20.5-1.5-41.8,2.3-62.1c11.9-64.7,65.8-118.7,129.9-131.9c28.1-5.8,58.6-3.4,87.1-3.2c.1,106.7,.2,213.5,.3,320.2c0,27.5,0,55,0,82.6c.1,21.4,1.7,43.8-4.2,64.7c-7,24.8-22.5,46-42.8,61.6c-33.9,26-66.2,25-106.7,25c-21.9-.1-43.7-.1-65.6-.1Z"/><path d="M952,871c-35.7,.1-71.4,.2-107.1,.3c-30.7,.1-61.2,1-91.6-3.6C659,853.4,569.1,791,520.2,709.3c-12.8-21.5-32.7-63.9-19.4-88.4c12.9-23.9,59.3-17.1,82.6-17.1c32.7-.1,65.4-.1,98.1-.1c28.6-.1,55.4-1,83.5,4.8c125.4,26,187.3,141.8,187,262.5Z"/><path d="M951,317C910.4,433.3,819.9,538.6,694.7,562.6c-33.3,6.3-66.3,5.7-100,5.6c-32.9-.1-65.8-.1-98.7-.2c-.2-27,.8-52.4,8.1-78.6c24.1-87.2,102.5-153,190.4-169c31.8-5.9,65.6-3.5,97.8-3.5c52.9,0,105.8,.1,158.7,.1Z"/></svg>`;

const ARROW_RIGHT_SVG = `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" class="repo-arrow" aria-hidden="true"><path d="M15.9959 10.0005L3 10.0005" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/><path d="M9.73389 16.3179L15.6318 9.99866L9.73389 3.67945" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;

/** Shared shell: sticky frosted landing header, rounded-b-32 light canvas, dark footer. */
function chrome(title: string, body: string, opts: { active?: 'repos' | 'docs'; token?: TokenRow | null } = {}): string {
  const docsCls = opts.active === 'docs' ? 'kern-link active' : 'kern-link';
  const reposCls = opts.active === 'repos' ? 'kern-link active' : 'kern-link';
  const rightAction = opts.token
    ? `<span class="badge badge-neutral mono kern-hide-mobile">${escapeHtml(opts.token.scope)}</span><a class="pill pill-primary" href="/ui">Repos</a>`
    : `<a class="kern-link kern-hide-mobile" href="/ui">Sign in</a><a class="pill pill-primary" href="/ui">Open UI</a>`;

  return `<!doctype html>
<html lang="en" class="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} · Kern</title>
<style>${FONT_FACE}${CSS}</style>
</head>
<body>
<header class="kern-header" data-scrolled="false" data-mobile-open="false">
  <nav class="kern-nav" aria-label="Primary navigation">
    <div class="kern-grid kern-nav-inner">
      <div class="kern-nav-left">
        <a class="kern-logo" href="/" aria-label="Kern home">${KERN_MARK_SVG}</a>
        <div class="kern-links">
          <a class="${docsCls}" href="/docs">Docs</a>
          <a class="${reposCls}" href="/ui">Repos</a>
          <a class="kern-link" href="/llms.txt">llms.txt</a>
        </div>
      </div>
      <div class="kern-nav-right">
        <span class="kern-sep" aria-hidden="true"></span>
        ${rightAction}
        <button type="button" class="kern-burger" aria-label="Toggle menu" aria-expanded="false" id="kern-burger">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M3 6H17M3 14H17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          </svg>
        </button>
      </div>
    </div>
  </nav>
  <div class="kern-mobile-drawer">
    <a class="${docsCls}" href="/docs">Docs</a>
    <a class="${reposCls}" href="/ui">Repos</a>
    <a class="kern-link" href="/llms.txt">llms.txt</a>
    <a class="kern-link" href="/kern/health">Status</a>
    ${opts.token ? '' : '<a class="kern-link" href="/ui">Sign in</a>'}
  </div>
</header>
<div class="page-shell">
  <main class="page-main">
${body}
  </main>
  <footer class="dark kern-footer">
    <div class="kern-grid footer-grid">
      <div class="footer-brand">
        <svg viewBox="0 0 86 36" fill="currentColor" xmlns="http://www.w3.org/2000/svg" style="height:20px;width:auto" aria-label="Kern">
          <text x="0" y="29" font-family="saans, saans Fallback, sans-serif" font-weight="800" font-size="33" letter-spacing="-0.035em">Kern</text>
        </svg>
      </div>
      <div class="footer-col-1">
        <p class="footer-heading">Forge</p>
        <ul class="footer-list">
          <li><a href="/ui">Dashboard</a></li>
          <li><a href="/docs">Machine API <span class="badge badge-neutral" style="background:hsl(var(--background-tertiary));color:hsl(var(--text-primary))">v1</span></a></li>
          <li><a href="/llms.txt">llms.txt <span class="badge badge-neutral" style="background:hsl(var(--background-tertiary));color:hsl(var(--text-primary))">MD</span></a></li>
          <li><a href="/kern/health">Health</a></li>
        </ul>
      </div>
      <div class="footer-col-2">
        <p class="footer-heading">Resources</p>
        <ul class="footer-list">
          <li><a href="/docs">Docs</a></li>
          <li><a href="/docs?format=md">Markdown Docs</a></li>
          <li><a href="/docs#git-transport">Git Smart HTTP</a></li>
          <li><a href="/docs#storage-model">Storage Model</a></li>
          <li><a href="/docs#authentication">Authentication</a></li>
        </ul>
      </div>
      <div class="footer-col-3">
        <p class="footer-heading">Instance</p>
        <ul class="footer-list">
          <li><a href="/ui">Sign in</a></li>
          <li><a href="/llms.txt">Agent Guide</a></li>
          <li><a href="/kern/health">Status</a></li>
        </ul>
      </div>
      <p class="footer-copy">&copy; 2026 Kern.</p>
      <div class="footer-legal">
        <a href="/docs">Docs</a>
        <a href="/llms.txt">llms.txt</a>
        <a href="/kern/health">Status</a>
      </div>
    </div>
    <div class="footer-wordmark" aria-hidden="true">
      <svg viewBox="0 0 249 54" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
        <text x="124.5" y="52" text-anchor="middle" font-family="saans, saans Fallback, sans-serif" font-weight="800" font-size="70" letter-spacing="-0.03em">Kern</text>
      </svg>
    </div>
  </footer>
</div>
<script>
(function(){
  var hdr = document.querySelector('.kern-header');
  if (!hdr) return;
  function onScroll(){ hdr.setAttribute('data-scrolled', window.scrollY > 8 ? 'true' : 'false'); }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  var btn = document.getElementById('kern-burger');
  if (btn) {
    btn.addEventListener('click', function(){
      var open = hdr.getAttribute('data-mobile-open') === 'true';
      hdr.setAttribute('data-mobile-open', open ? 'false' : 'true');
      btn.setAttribute('aria-expanded', open ? 'false' : 'true');
    });
  }
})();
</script>
</body>
</html>`;
}

function htmlResponse(page: string, status = 200): Response {
  return new Response(page, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

/** The deployment's own origin, so docs and clone hints never name a host that isn't this one. */
function originOf(c: Context<AppEnv>): string {
  return new URL(c.req.url).origin;
}

function escapeHtml(s: string): string {
  return s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

export function loginPage(opts: { error?: string } = {}): Response {
  const errBanner = opts.error ? `<div class="alert-error">${escapeHtml(opts.error)}</div>` : '';
  return htmlResponse(chrome('Sign in', `
    <section class="band-hero">
      <div class="kern-grid">
        <div class="span-narrow heading-stack centered">
          <p class="eyebrow">Authentication</p>
          <h1 class="display-title">Sign in to Kern.</h1>
          <p class="display-sub">Paste a minted Kern token to view repositories and create new ones from the browser.</p>
        </div>
      </div>
    </section>
    <section class="band-surface">
      <div class="kern-grid" style="row-gap:24px">
        <div class="span-narrow">
          <div class="card-grid cols-2">
            <form method="post" action="/ui/login" class="k-card" style="gap:20px;justify-content:flex-start">
              <div style="display:flex;flex-direction:column;gap:8px">
                <p class="eyebrow">Session cookie</p>
                <h2 class="card-title">Paste your token</h2>
                <p style="margin:0;color:hsl(var(--text-secondary));font-size:14px;line-height:20px">Plaintext tokens appear once when minted via <code class="code-inline">POST /kern/tokens</code>.</p>
              </div>
              ${errBanner}
              <input class="k-input mono" type="password" name="token" placeholder="kern_..." autofocus required>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
                <button class="pill pill-primary" type="submit">Sign in</button>
                <a class="pill pill-secondary" href="/docs">Read docs</a>
              </div>
            </form>
            <div class="k-card" style="gap:20px;justify-content:space-between">
              <div style="display:flex;flex-direction:column;gap:8px">
                <p class="eyebrow">Bootstrap</p>
                <h2 class="card-title">Mint a UI token</h2>
                <p style="margin:0;color:hsl(var(--text-secondary));font-size:14px;line-height:20px">Use your deployment <code class="code-inline">ADMIN_TOKEN</code> secret as an HTTP Basic password to mint an admin token for browser login.</p>
              </div>
              <pre class="code-block">curl -u admin:$ADMIN_TOKEN \\
  -H "Content-Type: application/json" \\
  -d '{"name":"web","scope":"admin"}' \\
  /kern/tokens</pre>
            </div>
          </div>
        </div>
      </div>
    </section>`));
}

export async function dashboard(c: Context<AppEnv>): Promise<Response> {
  const repos = await listRepos(c.env);
  const token = c.get('token');
  const isAdmin = token.scope === 'admin';
  const origin = originOf(c);
  const pubCount = repos.filter((r) => !r.is_private).length;
  const summary = repos.length
    ? `${repos.length} repo${repos.length === 1 ? '' : 's'}, ${pubCount} public. Born private; publishing is explicit.`
    : isAdmin
      ? 'No repositories yet. Create your first one below; storage is created before the registry entry.'
      : 'No repositories visible yet. Public repos are readable by anyone; private ones require a Kern token.';

  const createCard = isAdmin
    ? `<div class="span-main" style="margin-top:32px">
        <form method="post" action="/ui/repos" class="k-card k-card-soft" style="gap:16px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
            <h2 class="card-title" style="font-size:18px;line-height:24px">Create repository</h2>
            <span class="badge badge-neutral">Private by default</span>
          </div>
          <div class="inline-form">
            <input class="k-input mono" name="name" placeholder="repo-name" required>
            <input class="k-input" name="description" placeholder="description (optional)">
            <button class="pill pill-primary" type="submit">Create repo</button>
          </div>
        </form>
      </div>`
    : '';

  const cards = repos.length
    ? `<div class="card-grid cols-3">
        ${repos.map((r) => {
          const vis = r.is_private
            ? '<span class="badge badge-neutral">private</span>'
            : '<span class="badge badge-public">public</span>';
          const date = new Date(r.created_at * 1000).toISOString().slice(0, 10);
          const desc = r.description
            ? `<p style="margin:0;color:hsl(var(--text-secondary));font-size:15px;line-height:22px">${escapeHtml(r.description)}</p>`
            : `<p style="margin:0;color:hsl(var(--text-tertiary));font-size:14px;line-height:20px">No description</p>`;
          return `<a class="k-card repo-card" href="/${escapeHtml(r.name)}">
            <div>
              <div class="repo-card-top">
                ${vis}
                <span style="font-size:12px;color:hsl(var(--text-tertiary))">${date}</span>
              </div>
              <div class="repo-card-body">
                <h2 class="card-title mono" style="font-size:20px;line-height:26px">${escapeHtml(r.name)}</h2>
                ${desc}
              </div>
            </div>
            <div class="repo-card-foot">
              <span class="mono" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(origin)}/${escapeHtml(r.name)}.git</span>
              ${ARROW_RIGHT_SVG}
            </div>
          </a>`;
        }).join('\n')}
      </div>`
    : `<div class="k-card" style="gap:12px;max-width:560px">
        <p class="eyebrow">Empty workspace</p>
        <h2 class="card-title">No repositories yet</h2>
        <p style="margin:0;color:hsl(var(--text-secondary))">${isAdmin ? 'Create a repository above or via POST /kern/repos.' : 'Ask an admin token to create a repository.'}</p>
      </div>`;

  return htmlResponse(chrome('Repos', `
    <section class="band-hero">
      <div class="kern-grid">
        <div class="span-main heading-stack">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <p class="eyebrow">Workspace</p>
            <span class="badge badge-neutral mono">${escapeHtml(token.name || token.scope)} &middot; ${escapeHtml(token.scope)}</span>
          </div>
          <h1 class="display-title">Repositories</h1>
          <p class="display-sub" style="max-width:620px">${escapeHtml(summary)}</p>
        </div>
        ${createCard}
      </div>
    </section>
    <section class="band-surface">
      <div class="kern-grid">
        <div class="span-main">
          ${cards}
        </div>
      </div>
    </section>`, { active: 'repos', token }));
}

/** Handles the create form. A single admin means errors render as plain text; no validation UI is warranted yet. */
export async function createRepoForm(c: Context<AppEnv>): Promise<Response> {
  const form = await c.req.parseBody();
  const name = String(form.name ?? '').trim();
  const description = String(form.description ?? '').slice(0, 200);
  if (!REPO_NAME_RE.test(name)) {
    return c.text(`invalid repo name "${name}": use letters, digits, dot, dash, underscore`, 400);
  }
  if (await getRepo(c.env, name)) {
    return c.text(`repo "${name}" already exists`, 409);
  }
  try {
    // Engine first, registry second: the registry row is only written once
    // the storage exists, so the registry never claims a repo with none behind it.
    await engineFor(c.env).create(name);
    await createRepo(c.env, name, description);
    await audit(c.env, 'repo:create', `${name} by ${c.get('token').name}`);
  } catch (err) {
    return c.text(`engine refused: ${(err as Error).message}`, 502);
  }
  return c.redirect('/ui', 303);
}

/** Sets the UI session cookie after proving the token is live. */
export async function login(c: Context<AppEnv>): Promise<Response> {
  const form = await c.req.parseBody();
  const token = String(form.token ?? '');
  const row = await lookupToken(c.env, token);
  if (!row) return loginPage({ error: 'Token not recognized, expired, or revoked.' });
  // The cookie carries the raw token until real sessions land; acceptable
  // for a single-owner forge because the token already grants everything the
  // browser could touch. HttpOnly + Secure + Strict keep it off scripts and
  // cross-site requests.
  c.header('Set-Cookie', `kern_session=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Strict; Path=/`);
  return c.redirect('/ui', 303);
}

export function docsMarkdown(origin: string): string {
  const base = origin.replace(/\/$/, '');
  const host = new URL(base).host;
  return `# Kern

Kern is a single-owner git forge running on Cloudflare Workers. Every
repository is private from birth; publishing is an explicit act, and nothing
here is pushed to any external git host.

Base URL: ${base}

## Quickstart

\`\`\`
# is the forge up?
curl ${base}/kern/health

# create a repo (admin credential required)
curl -u admin:$ADMIN_TOKEN -H "Content-Type: application/json" \\
  -d '{"name":"myrepo"}' ${base}/kern/repos

# mint a token for git and API use; the plaintext is returned exactly once
curl -u admin:$ADMIN_TOKEN -H "Content-Type: application/json" \\
  -d '{"name":"me","scope":"write"}' ${base}/kern/tokens

# use it
git clone https://me:<token>@${host}/myrepo.git
\`\`\`

## Authentication

Every credential resolves through one path in src/auth.ts. Three shapes are
accepted: a Bearer token on API routes, HTTP Basic where the token is the
password and the username is ignored (this is what git sends, and what the
admin credential requires), and the UI session cookie set by /ui/login.

The admin credential is the deployment-time ADMIN_TOKEN secret. It matches
only as a Basic password; a Bearer header carrying it does not authenticate.
Scopes nest strictly: admin includes write, write includes read.

## Machine API

- GET /kern/health, no auth. Liveness, and which storage engine is live.
- POST /kern/repos, admin. Body {name, description}; 409 when the name is
  taken. Storage is created before the registry row, so the registry never
  claims a repo with nothing behind it.
- POST /kern/tokens, admin. Body {name, scope: read|write|admin, ttl seconds
  optional}. The plaintext appears exactly once in this response; there is no
  "show it again" endpoint by design.
- GET /kern/tokens, admin. Live tokens, hashes and metadata only.
- DELETE /kern/tokens/:id, admin. Revoke.
- PATCH /kern/repos/:name, admin. Body {is_private: boolean}. The only
  mutable repo property; see Visibility below.

## Git transport

Standard git Smart HTTP over HTTPS:

\`\`\`
git clone https://<user>:<token>@${host}/<repo>.git
\`\`\`

Routes: GET /<repo>.git/info/refs, POST /<repo>.git/git-upload-pack, and
POST /<repo>.git/git-receive-pack. Protocol v0 only: no side-band, no
multi_ack, no shallow, no ofs-delta. Fetches are full-closure, and a push is
buffered up to 64 MiB. An empty repository advertises no symref, so push your
first branch before cloning it elsewhere.

## Visibility

A repo is private from birth. PATCH /kern/repos/:name with
{"is_private":false} makes it public: anyone can then clone and fetch it with
no credential at all. Pushing stays a write-token act regardless of
visibility, and flips back to private are admin-only and audited.

## Web UI

/ui signs in with any live token. Admin tokens also see the repo creation
form.

## Storage model

One Durable Object (KernRepo) per repository holds that repo's object database
and refs in DO SQLite. A second Durable Object (KernRegistry) holds the
registry: repos, token hashes, and the audit log. The engine seam in
src/engine/index.ts is the swap point for storage.

## For agents

This page is served as markdown at /llms.txt, and at /docs when the request
prefers text/markdown or asks for ?format=md. Admin actions (repo create,
token mint, token revoke) are recorded in the registry's audit log.
`.replaceAll('${base}', origin.replace(/\/$/, ''));
}

function slugifyHeading(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** Renders docsMarkdown() into section cards + TOC entries so people and agents read the same source. */
function renderDocsSections(md: string): { introHtml: string; toc: { id: string; title: string }[]; cardsHtml: string } {
  const inline = (s: string) => escapeHtml(s).replace(/`([^`]+)`/g, '<code>$1</code>');
  const renderBlock = (lines: string[]): string => {
    const out: string[] = [];
    const buf: string[] = [];
    const flushProse = () => {
      if (buf.length) { out.push(`<p>${inline(buf.join(' '))}</p>`); buf.length = 0; }
    };
    let list = false;
    const flushList = () => {
      if (list) { out.push('</ul>'); list = false; }
    };
    let inCode = false;
    for (const raw of lines) {
      if (raw.startsWith('```')) {
        flushProse();
        flushList();
        out.push(inCode ? '</pre>' : '<pre>');
        inCode = !inCode;
        continue;
      }
      if (inCode) { out.push(escapeHtml(raw)); continue; }
      if (raw.startsWith('- ')) {
        flushProse();
        if (!list) { out.push('<ul>'); list = true; }
        out.push(`<li>${inline(raw.slice(2))}</li>`);
        continue;
      }
      if (raw.trim()) buf.push(raw.trim());
      else { flushProse(); flushList(); }
    }
    flushProse();
    flushList();
    if (inCode) out.push('</pre>');
    return out.join('\n');
  };

  const introLines: string[] = [];
  const sections: { title: string; id: string; lines: string[] }[] = [];
  let current: { title: string; id: string; lines: string[] } | null = null;
  for (const raw of md.split('\n')) {
    if (raw.startsWith('# ') && !current) continue;
    if (raw.startsWith('## ')) {
      const title = raw.slice(3).trim();
      current = { title, id: slugifyHeading(title), lines: [] };
      sections.push(current);
      continue;
    }
    if (current) current.lines.push(raw);
    else introLines.push(raw);
  }

  const toc = sections.map((s) => ({ id: s.id, title: s.title }));
  const cardsHtml = sections
    .map((s) => `<article id="${s.id}" class="k-card docs-card" style="scroll-margin-top:96px"><h2>${escapeHtml(s.title)}</h2>${renderBlock(s.lines)}</article>`)
    .join('\n');

  return { introHtml: renderBlock(introLines), toc, cardsHtml };
}

export async function docsPage(c: Context<AppEnv>): Promise<Response> {
  const token = await resolveToken(c);
  const { introHtml, toc, cardsHtml } = renderDocsSections(docsMarkdown(originOf(c)));
  const tocLinks = toc.map((item) => `<a href="#${item.id}">${escapeHtml(item.title)}</a>`).join('');

  return htmlResponse(chrome('Docs', `
    <section class="band-hero">
      <div class="kern-grid">
        <div class="span-main heading-stack">
          <p class="eyebrow">Documentation</p>
          <h1 class="display-title">Kern Reference</h1>
          <div class="display-sub" style="max-width:640px">${introHtml.replaceAll('<p>', '<p style="margin:0 0 8px">')}</div>
          <div class="cta-row">
            <a class="pill pill-primary" href="/llms.txt">Read llms.txt</a>
            <a class="pill pill-secondary" href="/docs?format=md">Raw Markdown ${ARROW_RIGHT_SVG}</a>
          </div>
        </div>
      </div>
    </section>
    <section class="band-surface">
      <div class="kern-grid">
        <div class="span-main docs-layout">
          <aside class="docs-toc" aria-label="On this page">
            <p class="eyebrow" style="padding:0 10px 8px">Contents</p>
            ${tocLinks}
          </aside>
          <div class="docs-cards">
            ${cardsHtml}
          </div>
        </div>
      </div>
    </section>`, { active: 'docs', token }));
}

export function docsText(c: Context<AppEnv>): Response {
  return new Response(docsMarkdown(originOf(c)), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
}

/**
 * A repo's own page: metadata and the clone command. Anonymous callers see it
 * only for public repos; a private repo answers the same not-found page for
 * them, so browsing the site never discloses which names exist.
 */
export async function repoPage(c: Context<AppEnv>): Promise<Response> {
  const name = (c.req.param('repo') ?? '').replace(/\.git$/, '');
  const token = await resolveToken(c);
  const repo = await getRepo(c.env, name);
  if (!repo || (repo.is_private && !token)) return notFoundPage(token);
  const origin = originOf(c);
  const clone = `git clone ${origin}/${repo.name}.git`;
  const authClone = `git clone https://me:<token>@${new URL(origin).host}/${repo.name}.git`;
  const visBadge = repo.is_private
    ? '<span class="badge badge-neutral">private</span>'
    : '<span class="badge badge-public">public</span>';
  const visNote = repo.is_private
    ? 'Private from birth. Reads and pushes both require a live Kern token.'
    : 'Public repository. Anyone can clone or fetch; pushes still require a write token.';
  const created = new Date(repo.created_at * 1000).toISOString().slice(0, 10);

  return htmlResponse(chrome(repo.name, `
    <section class="band-hero">
      <div class="kern-grid">
        <div class="span-narrow heading-stack">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            ${visBadge}
            <span class="eyebrow">created ${created}</span>
          </div>
          <h1 class="display-title mono">${escapeHtml(repo.name)}</h1>
          <p class="display-sub">${escapeHtml(repo.description || visNote)}</p>
          <div class="cta-row">
            <a class="pill pill-secondary" href="/ui">All repos</a>
            <a class="pill pill-secondary" href="/docs#git-transport">Git transport ${ARROW_RIGHT_SVG}</a>
          </div>
        </div>
      </div>
    </section>
    <section class="band-surface">
      <div class="kern-grid">
        <div class="span-narrow" style="display:flex;flex-direction:column;gap:20px">
          <div class="k-card" style="gap:18px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
              <div>
                <p class="eyebrow">Clone</p>
                <h2 class="card-title">Smart HTTP endpoint</h2>
              </div>
              <button type="button" class="pill pill-sm pill-secondary" id="copy-clone" data-copy="${escapeHtml(clone)}">Copy command</button>
            </div>
            <pre class="code-block">${escapeHtml(clone)}</pre>
            ${repo.is_private ? `<p style="margin:0;color:hsl(var(--text-secondary));font-size:14px;line-height:20px">With a token: <code class="code-inline">${escapeHtml(authClone)}</code></p>` : ''}
          </div>
          <div class="card-grid cols-2">
            <div class="k-card" style="gap:10px;justify-content:flex-start">
              <p class="eyebrow">Access</p>
              <h2 class="card-title" style="font-size:20px;line-height:26px">Visibility policy</h2>
              <p style="margin:0;color:hsl(var(--text-secondary));font-size:15px;line-height:22px">${escapeHtml(visNote)}</p>
            </div>
            <div class="k-card" style="gap:10px;justify-content:flex-start">
              <p class="eyebrow">Protocol v0</p>
              <h2 class="card-title" style="font-size:20px;line-height:26px">Durable Object</h2>
              <p style="margin:0;color:hsl(var(--text-secondary));font-size:15px;line-height:22px">Backed by an isolated <code class="code-inline">KernRepo</code> SQLite store (<code class="code-inline">64 MiB</code> max push body).</p>
            </div>
          </div>
        </div>
      </div>
    </section>
    <script>
    (function(){
      var btn = document.getElementById('copy-clone');
      if (!btn || !navigator.clipboard) return;
      btn.addEventListener('click', function(){
        navigator.clipboard.writeText(btn.getAttribute('data-copy') || '').then(function(){
          var prev = btn.textContent;
          btn.textContent = 'Copied';
          setTimeout(function(){ btn.textContent = prev; }, 1600);
        });
      });
    })();
    </script>`, { active: 'repos', token }));
}

function notFoundPage(token?: TokenRow | null): Response {
  return htmlResponse(chrome('Not found', `
    <section class="band-hero" style="flex:1;display:flex;align-items:center">
      <div class="kern-grid">
        <div class="span-narrow heading-stack centered">
          <p class="eyebrow">404</p>
          <h1 class="display-title">No repo by that name.</h1>
          <p class="display-sub">It does not exist, or it is private. Private repos answer this same page to anonymous visitors.</p>
          <div class="cta-row">
            <a class="pill pill-primary" href="/ui">Sign in</a>
            <a class="pill pill-secondary" href="/">Back home ${ARROW_RIGHT_SVG}</a>
          </div>
        </div>
      </div>
    </section>`, { token }), 404);
}
