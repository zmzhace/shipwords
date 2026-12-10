import { pageHead } from '@shipwords/core/seo';
import { createFileRoute, getRouteApi } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { authClient } from '~/lib/auth';
import { TEMPLATES } from '~/lib/studio/templates';
import { m } from '~/paraglide/messages.js';
import { Plans } from '~/site/pricing';
import site from '../../site.config';

const root = getRouteApi('__root__');

// Jewelry studio home: 1 flat product photo in, 4 Etsy-ready shots out.
// Warm-paper Etsy landing (approved screenshots): one-sentence hero, real
// before→after proof, 3 steps, free allowance, fidelity-first FAQ.
// Flow logic (status/generate/ZIP/quota) is byte-identical to the verified
// prototype flow; only presentation changed. Copy is English-only.

export const Route = createFileRoute('/')({
  head: () =>
    pageHead(site, {
      title: m.home_meta_title({ name: site.name }),
      description: m.home_meta_description(),
      path: '/',
      jsonLd: [
        {
          '@type': 'WebApplication',
          name: site.name,
          url: site.url,
          applicationCategory: 'MultimediaApplication',
          operatingSystem: 'Web',
        },
      ],
    }),
  component: StudioPage,
});

const CATS: Array<[string, string]> = [
  ['ring', 'Ring'],
  ['necklace', 'Necklace'],
  ['earrings', 'Earrings'],
  ['bracelet', 'Bracelet'],
  ['watch', 'Watch'],
  ['sunglasses', 'Sunglasses'],
  ['bag', 'Bag'],
  ['shoes', 'Shoes'],
  ['hat', 'Hat'],
  ['apparel', 'Apparel'],
  ['other', 'Other'],
];

// Luxury lookbook: one editorial preview per category (existing public assets only).
const CAT_PREVIEW: Record<string, string> = {
  ring: '/ring-worn.webp',
  necklace: '/demo/after-use.png',
  earrings: '/demo/after-detail.svg',
  bracelet: '/ring-white.webp',
  watch: '/demo/after-white.svg',
  sunglasses: '/demo/after-scale.svg',
  bag: '/demo/before.jpg',
  shoes: '/demo/after-white.svg',
  hat: '/demo/after-use.png',
  apparel: '/ring-flat.webp',
  other: '/demo/after-detail.svg',
};

interface StudioOutput {
  kind: string;
  label: string;
  url: string;
  generated?: boolean;
  error?: string | null;
}

interface StudioItem {
  source: number;
  fileName: string;
  outputs: StudioOutput[];
}

interface StudioResult {
  paid?: boolean;
  batchId: string;
  demo: boolean;
  kind: string;
  template?: string | null;
  combo?: { requested: boolean; rendered: boolean; error?: string };
  items: StudioItem[];
  writing?: { llm: boolean; model: string | null; copy?: string };
  images?: { configured: boolean; generated: number; failed: number };
  quota: { used: number; free: number; left: number };
  budget: { totalCost: number; limit: number; estCostCharged: number };
  zipUrl: string;
}

interface Status {
  demo: boolean;
  quota: { used: number; free: number; left: number };
  budget: { totalCost: number; limit: number };
}

const SHOTS = [
  {
    src: '/demo/after-white.svg',
    alt: 'White-background main shot example',
    title: '1 · White-bg main',
    body: 'Pure-white cover that pops in search and matches Etsy’s clean look.',
  },
  {
    src: '/demo/after-use.png',
    alt: 'On-hand lifestyle shot example',
    title: '2 · On-hand / in-use',
    body: 'Shown worn or carried, by category (hand, neck, wrist, ear…). Ends “will it suit me?” doubts.',
  },
  {
    src: '/demo/after-scale.svg',
    alt: 'Size compare shot example',
    title: '3 · Size compare',
    body: 'Coin + millimeter ruler in frame. Sets honest expectations, cuts “smaller than expected” reviews.',
  },
  {
    src: '/demo/after-detail.svg',
    alt: 'Detail macro shot example',
    title: '4 · Detail macro',
    body: '2.5× close-up of texture, stones, stitching — the zoom shot that justifies your price.',
  },
];

function StudioPage() {
  const config = root.useLoaderData();
  const session = authClient(config.googleClientId).useSession();
  const [useCredits, setUseCredits] = useState(false);
  const previousRequest = useRef<{ files: File[]; kind: string; id: string } | null>(null);
  const [kind, setKind] = useState('ring');
  const [template, setTemplate] = useState<string | null>(null);
  const [tplFilter, setTplFilter] = useState('all');
  const [combo, setCombo] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [status, setStatus] = useState<Status | null>(null);
  const [result, setResult] = useState<StudioResult | null>(null);
  const lastFiles = useRef<File[]>([]);
  const [lastZip, setLastZip] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch('/api/studio/status');
      setStatus(await r.json());
    } catch {
      /* status bar stays blank until the server answers */
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // OYLA-style reversible scroll scrub: scale the hero/scrub image with scroll progress.
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const hero = document.getElementById('hero-media');
        if (hero) {
          const y = window.scrollY;
          const s = 1 + Math.min(y / 1400, 0.18);
          (hero as HTMLElement).style.transform = `scale(${s.toFixed(4)})`;
        }
        const scrub = document.querySelector('.oyla-scrub') as HTMLElement | null;
        const img = document.querySelector('.oyla-scrub-img') as HTMLElement | null;
        if (scrub && img) {
          const r = scrub.getBoundingClientRect();
          const total = Math.max(r.height - window.innerHeight, 1);
          const p = Math.min(Math.max(-r.top / total, 0), 1);
          const scale = 1 + p * 0.18;
          const ty = p * -4;
          img.style.transform = `scale(${scale.toFixed(4)}) translateY(${ty.toFixed(2)}%)`;
        }
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, []);

  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, [files]);

  function pick(list: FileList | null) {
    if (!list?.length) return;
    setError(list.length > 5 ? 'Only the first five photos were selected.' : null);
    setFiles(Array.from(list).slice(0, 5));
  }

  async function recreate(tplId: string, tplKind: string) {
    setKind(tplKind);
    setTemplate(tplId);
    setError(null);
    document.getElementById('tool')?.scrollIntoView({ behavior: 'smooth' });
    if (files.length) {
      await run(files, { template: tplId, combo });
    } else {
      // No upload yet: load the sample so Recreate works in one click, no prompt needed.
      try {
        const response = await fetch('/ring-flat.webp');
        if (!response.ok) throw new Error();
        const sample = [new File([await response.blob()], 'emerald-ring.webp', { type: 'image/webp' })];
        setFiles(sample);
        await run(sample, { template: tplId, combo });
      } catch {
        setError('Pick a photo first, then press Recreate.');
      }
    }
  }

  async function loadSample() {
    try {
      const response = await fetch('/ring-flat.webp');
      if (!response.ok) throw new Error();
      setFiles([new File([await response.blob()], 'emerald-ring.webp', { type: 'image/webp' })]);
      setKind('ring');
      setUseCredits(false);
      setError(null);
    } catch {
      setError('The sample could not load. Try again or choose your own photo.');
    }
  }

  async function run(list: File[], opts?: { template?: string | null; combo?: boolean }) {
    setError(null);
    const tpl = opts?.template !== undefined ? opts.template : template;
    const wantCombo = opts?.combo !== undefined ? opts.combo : combo;
    if (!list.length) {
      setError('Pick at least 1 photo first.');
      return;
    }
    if (list.length > 5) {
      setError('Max 5 photos per batch.');
      return;
    }
    setRunning(true);
    try {
      const fd = new FormData();
      for (const photo of list) fd.append('images', photo);
      fd.append('kind', kind);
      if (tpl) fd.append('template', tpl);
      if (wantCombo && list.length >= 2) fd.append('combo', '1');
      if (useCredits) {
        if (previousRequest.current?.files !== list || previousRequest.current.kind !== kind) {
          previousRequest.current = { files: list, kind, id: crypto.randomUUID() };
        }
        fd.append('billing', 'credits');
        fd.append('requestId', previousRequest.current.id);
      }
      const r = await fetch('/api/studio/generate', { method: 'POST', body: fd });
      const j = (await r.json()) as StudioResult & { error?: string };
      if (!r.ok) {
        if (r.status < 500 && r.status !== 409) previousRequest.current = null;
        throw new Error(j.error || `HTTP ${r.status}`);
      }
      previousRequest.current = null;
      lastFiles.current = list;
      setLastZip(j.zipUrl);
      setResult(j);
      void refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'We could not make your studio images.');
    } finally {
      setRunning(false);
    }
  }

  const left = status ? `${status.quota.left} of ${status.quota.free} free batches left` : 'Checking free batches…';

  return (
    <div className="oyla">
      {/* HERO: fisheye/close product image + oversized serif headline (OYLA reference) */}
      <section className="oyla-hero" aria-labelledby="studio-title">
        <div className="oyla-hero-media" id="hero-media">
          <img className="oyla-hero-img" src="/ring-worn.webp" alt="Jewelry worn close-up" />
          <div className="oyla-hero-vignette" aria-hidden="true" />
        </div>
        <div className="oyla-hero-copy">
          <p className="oyla-hero-kicker">TRYON STUDIO · PRODUCT PHOTOGRAPHY</p>
          <h1 id="studio-title" className="oyla-hero-title">
            <span className="oyla-hero-line">MEASURED</span>
            <span className="oyla-hero-line italic">PURITY</span>
          </h1>
          <p className="oyla-hero-sub">
            One flat photo in. Four studio shots out — white, worn, scale, macro. Your product, kept true.
          </p>
          <div className="oyla-hero-actions">
            <a className="oyla-discover" href="#workbench" onClick={(e)=>{e.preventDefault(); document.getElementById('tool')?.scrollIntoView({behavior:'smooth'});}}>
              <span className="oyla-discover-dot" aria-hidden="true" />
              DISCOVER
            </a>
            <span className="oyla-hero-pill">{status ? `${status.quota.left}/${status.quota.free} free batches` : '3 free batches'}</span>
          </div>
        </div>
        <div className="oyla-hero-side" aria-hidden="true">
          <span>SCROLL</span>
          <span className="oyla-hero-side-line" />
        </div>
      </section>

      {/* SCROLL SCRUB: sticky push-in (reversible) */}
      <section className="oyla-scrub" aria-label="Scroll to reveal detail">
        <div className="oyla-scrub-sticky">
          <div className="oyla-scrub-frame">
            <img className="oyla-scrub-img" src="/demo/after-use.png" alt="On-hand jewelry detail, pushing in on scroll" />
          </div>
          <div className="oyla-scrub-caption">
            <p className="oyla-cap-index">01 / 04</p>
            <p className="oyla-cap-title">THE WORN SHOT</p>
            <p className="oyla-cap-note">Your original pixels, composited — never redrawn.</p>
          </div>
        </div>
      </section>

      {/* PRODUCT HORIZONTAL RAIL (replaces $480 six cards with $19/100 + 3 free) */}
      <section className="oyla-rail-block" aria-labelledby="rail-heading">
        <div className="oyla-rail-head">
          <p className="oyla-kicker">THE FOUR SHOTS</p>
          <h2 id="rail-heading" className="oyla-h2">One photo. <em>Four frames.</em></h2>
        </div>
        <div className="oyla-rail" role="list">
          {SHOTS.map((shot, i) => (
            <article className="oyla-card" key={shot.title} role="listitem">
              <div className="oyla-card-media">
                <img src={shot.src} alt={shot.alt} loading="lazy" />
              </div>
              <div className="oyla-card-meta">
                <p className="oyla-card-name">{shot.title.replace(/^\d+\s·\s/, '')}</p>
                <p className="oyla-card-price">0{i + 1}</p>
              </div>
              <p className="oyla-card-body">{shot.body}</p>
            </article>
          ))}
          <article className="oyla-card oyla-card-offer" role="listitem">
            <div className="oyla-card-media offer">
              <div className="oyla-offer-inner">
                <p className="oyla-offer-big">$19</p>
                <p className="oyla-offer-sub">100 studio images</p>
                <div className="oyla-offer-rule" />
                <p className="oyla-offer-note">one-time · no subscription</p>
              </div>
            </div>
            <div className="oyla-card-meta">
              <p className="oyla-card-name">Image pack</p>
              <p className="oyla-card-price">$19</p>
            </div>
            <p className="oyla-card-body">Or start with <strong>3 free batches</strong> — no login, no card. 4 shots per photo, ZIP included.</p>
            <a className="oyla-inline-link" href="#tool" onClick={(e)=>{e.preventDefault(); document.getElementById('tool')?.scrollIntoView({behavior:'smooth'});}}>Start free →</a>
          </article>
        </div>
      </section>

      {/* MADE WITHOUT COMPROMISE -> fidelity promise + stats */}
      <section className="oyla-values" id="about" aria-labelledby="values-heading">
        <div className="oyla-values-inner">
          <p className="oyla-kicker">MADE WITHOUT COMPROMISE</p>
          <h2 id="values-heading" className="oyla-h2 big">Your piece.<br /><em>Never redrawn.</em></h2>
          <p className="oyla-values-copy">
            The on-hand shot composites your original product pixels onto a generated scene — we never let the model
            redraw your piece. A pixel self-check flags any mismatch. The size-compare shot keeps your product at its
            uploaded aspect ratio next to a coin and a millimeter ruler. Honest output, or a labeled demo.
          </p>
          <a className="oyla-text-cta" href="#tool" onClick={(e)=>{e.preventDefault(); document.getElementById('tool')?.scrollIntoView({behavior:'smooth'});}}>TRY THE STUDIO</a>
        </div>
        <div className="oyla-stats">
          <div className="oyla-stat"><p className="oyla-stat-num">100%</p><p className="oyla-stat-label">Original pixels</p><p className="oyla-stat-note">The on-hand shot composites your real product — never regenerated</p></div>
          <div className="oyla-stat"><p className="oyla-stat-num">4</p><p className="oyla-stat-label">Shots per photo</p><p className="oyla-stat-note">White-bg, on-hand, size compare, detail macro — one batch</p></div>
          <div className="oyla-stat"><p className="oyla-stat-num">~30s</p><p className="oyla-stat-label">Per batch</p><p className="oyla-stat-note">Upload a flat lay, pick a category, download the ZIP</p></div>
          <div className="oyla-stat"><p className="oyla-stat-num">3</p><p className="oyla-stat-label">Free batches</p><p className="oyla-stat-note">No login, no card. Enough to shoot a bestseller end-to-end</p></div>
        </div>
      </section>

      {/* WORKBENCH (kept functional, restyled) */}
      <section className="oyla-workbench-wrap" id="workbench" aria-labelledby="workbench-title">
        <div className="lux-workbench oyla-workbench" id="tool">
          <p className="lux-eyebrow">Atelier · Generate</p>
          <h2 id="workbench-title" className="lux-title">
            Compose your <em>four-shot</em> suite
          </h2>
          <p className="lux-sub">
            {left} — one upload, four frames. Your originals stay intact.
          </p>

          <ol className="lux-steps" aria-label={running ? 'Rendering your studio set' : result ? 'Studio set ready' : 'How this run flows'} aria-busy={running}>
            {[
              { n: '01', t: files.length ? `${files.length} photo${files.length > 1 ? 's' : ''} ready` : 'Upload', d: 'Flat lay, up to 5' },
              { n: '02', t: running ? 'Atelier rendering' : 'Atelier', d: running ? 'Compositing originals' : 'Original pixels kept' },
              { n: '03', t: result ? 'Four shots ready' : 'Four shots', d: 'White · worn · scale · macro' },
            ].map((s, i) => {
              const active = running ? i <= 1 : result ? true : i === 0 && files.length > 0;
              const current = running ? i === 1 : !running && !result && i === 0;
              return (
                <li key={s.n} className={`lux-step${active ? ' on' : ''}${current ? ' now' : ''}`}>
                  <span className="lux-step-n">{s.n}</span>
                  <span className="lux-step-t"><strong>{s.t}</strong><span>{s.d}</span></span>
                  {i < 2 && <span className="lux-step-line" aria-hidden="true" />}
                </li>
              );
            })}
          </ol>
          {running && <div className="lux-progress" role="status" aria-label="Rendering in progress"><span /></div>}

          <form aria-busy={running} onSubmit={(event) => { event.preventDefault(); void run(files); }}>
            <fieldset disabled={running} className="lux-controls">
              <p className="lux-label" id="upload-label"><span>01 — Upload</span> product flat photo · max 5</p>
              <div
                className={`lux-drop${dragOver ? ' over' : ''}${files.length ? ' filled' : ''}`}
                role="button" tabIndex={0} aria-labelledby="upload-label" aria-disabled={running}
                onClick={() => document.getElementById('studio-files')?.click()}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); document.getElementById('studio-files')?.click(); } }}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { e.preventDefault(); setDragOver(false); const dt = e.dataTransfer; if (dt?.files?.length) { setError(dt.files.length > 5 ? 'Only the first five photos were selected.' : null); setFiles(Array.from(dt.files).slice(0, 5)); } }}
              >
                <input id="studio-files" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(event) => pick(event.target.files)} />
                {previews.length ? (
                  <div className="lux-previews" aria-label="Upload previews">
                    {previews.map((src, index) => (
                      <figure key={src} className="lux-thumb">
                        <img src={src} alt={files[index]?.name ?? 'Upload preview'} />
                        <figcaption>{files[index]?.name?.slice(0, 18) ?? `Photo ${index + 1}`}</figcaption>
                      </figure>
                    ))}
                    <div className="lux-thumb lux-more"><span>+</span><p>Drop to replace · click to browse</p></div>
                  </div>
                ) : (
                  <>
                    <span className="lux-drop-mark" aria-hidden="true">◇</span>
                    <strong>Drop your flat lay here</strong>
                    <p>PNG · JPG · WebP, up to 15MB each — or click to browse. Phone snaps welcome.</p>
                    <span className="lux-drop-cta">Choose photos</span>
                  </>
                )}
              </div>
              {files.length > 0 && (
                <div className="lux-upload-row">
                  <span>{files.length} selected · {files.map((f) => f.name).join(', ').slice(0, 60)}{files.length > 1 || (files[0]?.name?.length ?? 0) > 60 ? '…' : ''}</span>
                  <button type="button" className="lux-link" onClick={() => setFiles([])}>Clear</button>
                </div>
              )}

              <p className="lux-label" id="category-label"><span>02 — Choose</span> your piece · lookbook swipe</p>
              <div className="lux-rail" role="group" aria-labelledby="category-label">
                {CATS.map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={kind === value} className={`lux-look${kind === value ? ' on' : ''}`} onClick={() => { setKind(value); setTemplate(null); }}>
                    <img src={CAT_PREVIEW[value] ?? '/ring-flat.webp'} alt="" loading="lazy" aria-hidden="true" />
                    <strong>{label}</strong>
                    <span>{value === kind ? 'Selected' : TEMPLATES.find((t) => t.category === value)?.name ?? 'Atelier'}</span>
                  </button>
                ))}
              </div>

              <p className="lux-label" id="template-label"><span>03 — Style</span> template look · <span className="muted">optional, one tap applies</span></p>
              <div className="lux-chips" role="group" aria-labelledby="template-label">
                <button type="button" aria-pressed={!template} className={!template ? 'lux-chip on' : 'lux-chip'} onClick={() => setTemplate(null)}>Standard 4-shot</button>
                {TEMPLATES.filter((t) => t.category === kind).slice(0, 8).map((t) => (
                  <button key={t.id} type="button" aria-pressed={template === t.id} className={template === t.id ? 'lux-chip on' : 'lux-chip'} onClick={() => setTemplate(t.id)} title={t.blurb}>{t.name}</button>
                ))}
              </div>
              {template && <p className="lux-note">Look: <strong>{TEMPLATES.find((t) => t.id === template)?.name}</strong> <button type="button" className="lux-link" onClick={() => setTemplate(null)}>clear</button></p>}

              <label className="lux-check"><input type="checkbox" checked={combo} onChange={(event) => setCombo(event.target.checked)} /><span>Pair as a full set — wear all uploads together <em>(needs 2+ photos, same batch)</em></span></label>
              {config.checkoutAvailable && session.data && (
                <label className="lux-check"><input type="checkbox" checked={useCredits} onChange={(event) => setUseCredits(event.target.checked)} /><span>Use purchased credits · <strong>4 per product photo</strong></span></label>
              )}

              <button type="submit" className="lux-generate" disabled={running || !files.length}>
                <span className="lux-gen-rule" aria-hidden="true" />
                {running ? 'Composing your four shots…' : useCredits ? `Generate · ${files.length * 4} credits` : 'Generate 4 shots'}
                <span className="lux-gen-rule" aria-hidden="true" />
              </button>
              <div className="lux-aux">
                <button type="button" className="lux-ghost" onClick={() => void loadSample()}>Try a sample — no upload</button>
                <button type="button" className="lux-ghost" disabled={!lastFiles.current.length || running} onClick={() => void run(lastFiles.current)}>Retry last batch</button>
              </div>
              {error && <p className="lux-err" role="alert">{error}</p>}
              <p className="lux-note muted">{status ? `Spent $${status.budget.totalCost.toFixed(2)} / $${status.budget.limit} · Free left: ${status.quota.left}/${status.quota.free}` : 'Budget: …'}</p>
            </fieldset>
          </form>

          {result && (
            <div className="lux-results" id="results" aria-live="polite">
              <div className="lux-result-head">
                <div>
                  <p className="lux-eyebrow sm">Finished suite</p>
                  <h3>Batch {result.batchId} · {result.kind}{result.template ? ` · ${TEMPLATES.find((t) => t.id === result.template)?.name ?? result.template}` : ''} · {result.demo ? 'DEMO' : 'LIVE'}</h3>
                </div>
                <a className="lux-zip" href={result.zipUrl}>↓ Download ZIP</a>
              </div>
              {result.combo?.requested && <p className="lux-note muted">{result.combo.rendered ? 'Full-set look included below — all pieces worn together.' : `Full-set look skipped: ${result.combo.error ?? 'needs 2+ separable photos'}.`}</p>}
              {Boolean(result.images?.failed) && <p className="lux-note muted">Some images could not be generated. {result.paid ? 'The ZIP contains the available files.' : 'Illustrated fallbacks are labeled below.'}</p>}
              {result.writing?.copy && <p className="lux-note">{result.writing.copy}</p>}
              {result.items.map((item) => (
                <div className="lux-group" key={`${item.source}-${item.fileName}`}>
                  <h4><span>{item.source === 0 ? 'Full set' : `Source ${item.source}`}</span> · {item.fileName}</h4>
                  <div className="lux-film" role="list" aria-label={`${item.fileName} four shots`}>
                    {item.outputs.map((output, idx) => (
                      <figure className="lux-frame" key={output.url} role="listitem">
                        <span className="lux-frame-n">{String(idx + 1).padStart(2, '0')}</span>
                        <img loading="lazy" src={output.url} alt={output.label} />
                        <figcaption>{output.label}{output.generated === false ? ' · Preview' : ''}</figcaption>
                      </figure>
                    ))}
                  </div>
                </div>
              ))}
              <a className="lux-zip full" href={result.zipUrl}>↓ Download full ZIP — ready for Etsy</a>
            </div>
          )}
          {!result && lastZip && <a className="lux-zip ghost" href={lastZip}>↓ Download ZIP of last batch</a>}
        </div>
      </section>

      {/* TEMPLATE LIBRARY */}
      <section className="oyla-block" id="templates" aria-labelledby="templates-heading">
        <div className="oyla-block-head">
          <p className="oyla-kicker">TEMPLATE LIBRARY</p>
          <h2 id="templates-heading" className="oyla-h2">20 ready looks. <em>Recreate.</em></h2>
          <p className="oyla-secs">Pick a look, press Recreate. Your uploaded photo (or the sample) runs with that style — same batch, same free quota.</p>
        </div>
        <div className="tool-chips" role="group" aria-label="Filter templates">
          {['all', 'ring', 'necklace', 'earrings'].map((f) => (
            <button key={f} type="button" aria-pressed={tplFilter === f} className={tplFilter === f ? 'chip on' : 'chip'} onClick={() => setTplFilter(f)}>{f === 'all' ? 'All 20' : f[0]?.toUpperCase() + f.slice(1)}</button>
          ))}
        </div>
        <div className="jt-tpl-grid">
          {TEMPLATES.filter((t) => tplFilter === 'all' || t.category === tplFilter).map((t) => (
            <div className="jt-tpl" key={t.id}>
              <img src={t.preview} alt={`${t.name} preview`} loading="lazy" />
              <div className="jt-tpl-txt">
                <strong>{t.name}</strong>
                <p>{t.category} · {t.blurb}</p>
                <button type="button" className="jt-btn small" disabled={running} onClick={() => void recreate(t.id, t.category)}>Recreate</button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FREE / LIMITS */}
      <section className="oyla-block" id="free" aria-labelledby="free-heading">
        <div className="oyla-block-head split">
          <div>
            <p className="oyla-kicker">FREE ALLOWANCE</p>
            <h2 id="free-heading" className="oyla-h2">Start free. <em>No card.</em></h2>
          </div>
          <p className="oyla-secs">3 free batches per visitor (cookie). One batch = up to 5 photos × 4 shots + ZIP. After that, buy a $19 / 100-image pack — one-time, no subscription.</p>
        </div>
        <div className="oyla-stats compact">
          <div className="oyla-stat"><p className="oyla-stat-num">3</p><p className="oyla-stat-label">Free batches</p></div>
          <div className="oyla-stat"><p className="oyla-stat-num">5×4</p><p className="oyla-stat-label">Photos × shots</p></div>
          <div className="oyla-stat"><p className="oyla-stat-num">$19</p><p className="oyla-stat-label">100 images</p></div>
          <div className="oyla-stat"><p className="oyla-stat-num">ZIP</p><p className="oyla-stat-label">One download</p></div>
        </div>
      </section>

      <section className="oyla-block" id="faq" aria-labelledby="faq-heading">
        <div className="oyla-block-head"><p className="oyla-kicker">FAQ</p><h2 id="faq-heading" className="oyla-h2">Answered <em>straight.</em></h2></div>
        <div className="oyla-faq">
          <details open><summary>Are the proportions true to my piece?</summary><p>Yes. The on-hand shot never redraws your product: we cut your original pixels out and composite them onto a generated hand/scene, then run a pixel self-check (mean/max diff). The size-compare shot keeps your product at its uploaded aspect ratio next to a coin and mm ruler — treat the ruler as a relative reference, not a certified measurement. List your caliper-measured mm in the title.</p></details>
          <details><summary>Does the AI ever “redesign” my jewelry?</summary><p>Not in the on-hand shot — original pixels in, original pixels out. If cutout or the image API fails, that shot falls back to a labeled demo render and the response tells you which shots are generated vs demo.</p></details>
          <details><summary>Can I use these images commercially?</summary><p>Yes. Everything you upload and everything generated from it is yours to use commercially (Etsy listings, shop banner, ads). We claim no ownership over your outputs.</p></details>
          <details><summary>What input photo works best?</summary><p>A straight-down flat lay on a plain light background, filling ~70% of the frame, in focus, no heavy filters. Phone photos are fine.</p></details>
          <details><summary>What happens after my 3 free batches?</summary><p>You’ll see a friendly limit message. Buy the $19 / 100-image pack for more (one-time, no subscription), or run your own copy.</p></details>
          <details><summary>What exactly do I download?</summary><p>One ZIP per batch containing every source file plus all 4 shots per photo (white-bg, in-use, size compare, detail macro).</p></details>
        </div>
      </section>

      <section className="oyla-block" id="pricing" aria-labelledby="pricing-heading">
        <div className="oyla-block-head split">
          <div>
            <p className="oyla-kicker">PRICING</p>
            <h2 id="pricing-heading" className="oyla-h2">From a test <em>to a shop.</em></h2>
          </div>
          <p className="oyla-secs">Start with three free batches. Then a one-time image pack — 4 studio shots per product photo, no subscription.</p>
        </div>
        <Plans />
      </section>

      <p className="oyla-footnote">Keys stay on the server and are never committed. DEMO shots are local composites ($0); the on-hand shot uses a real image API only when configured. Failures retryable; cost tracked server-side with a hard cap.</p>
    </div>
  );
}
