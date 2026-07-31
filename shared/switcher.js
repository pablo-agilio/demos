/**
 * Demo switcher — a persistent "you are in a demo" pill plus a jump menu,
 * injected into every demo page.
 *
 * Rendered inside a shadow root so the host design's CSS cannot restyle it and
 * its own CSS cannot leak into the design. Mounts as a sibling of #dc-root,
 * which dc-runtime never touches.
 */
(() => {
  const script = document.currentScript || document.querySelector('script[data-demo-id]');
  const CURRENT = script?.getAttribute('data-demo-id') || null;
  const MANIFEST = '/demos.json';

  const host = document.createElement('div');
  host.id = 'demo-switcher';
  const root = host.attachShadow({ mode: 'open' });

  root.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
      .wrap {
        position: fixed; left: 20px; bottom: 20px; z-index: 2147483000;
        display: flex; flex-direction: column; align-items: flex-start; gap: 10px;
      }
      .pill {
        display: flex; align-items: center; gap: 10px; cursor: pointer;
        background: rgba(14, 18, 22, .93); color: #fff;
        border: 1px solid rgba(255, 255, 255, .16); border-radius: 999px;
        padding: 7px 14px 7px 8px; font-size: 12.5px; line-height: 1;
        box-shadow: 0 10px 30px -8px rgba(0, 0, 0, .6);
        backdrop-filter: blur(8px); transition: border-color .15s, transform .15s;
      }
      .pill:hover { border-color: rgba(255, 255, 255, .38); transform: translateY(-1px); }
      .pill:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
      .tag {
        background: #E2574C; color: #fff; border-radius: 999px;
        padding: 4px 8px; font-size: 9.5px; font-weight: 800;
        letter-spacing: .12em; text-transform: uppercase;
      }
      .name { font-weight: 600; max-width: 42vw; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .chev { opacity: .6; transition: transform .18s; }
      .wrap[data-open="true"] .chev { transform: rotate(180deg); }

      .panel {
        position: absolute; bottom: calc(100% + 10px); left: 0;
        width: 320px; max-width: calc(100vw - 40px);
        max-height: min(70vh, 460px); overflow-y: auto;
        background: rgba(16, 20, 25, .97); color: #fff;
        border: 1px solid rgba(255, 255, 255, .14); border-radius: 16px;
        box-shadow: 0 30px 70px -20px rgba(0, 0, 0, .8);
        backdrop-filter: blur(14px); padding: 8px;
        opacity: 0; transform: translateY(6px); pointer-events: none;
        transition: opacity .16s, transform .16s;
      }
      .wrap[data-open="true"] .panel { opacity: 1; transform: none; pointer-events: auto; }
      .head {
        padding: 10px 12px 12px; font-size: 10.5px; font-weight: 700;
        letter-spacing: .12em; text-transform: uppercase; color: rgba(255, 255, 255, .45);
      }
      a.item {
        display: flex; align-items: center; gap: 11px; padding: 10px 12px;
        border-radius: 11px; text-decoration: none; color: inherit;
      }
      a.item:hover, a.item:focus-visible { background: rgba(255, 255, 255, .09); outline: none; }
      a.item[aria-current="true"] { background: rgba(255, 255, 255, .07); }
      .sw {
        width: 32px; height: 32px; flex: none; border-radius: 9px;
        display: flex; align-items: center; justify-content: center;
        font-size: 11px; font-weight: 800; letter-spacing: .04em; color: #fff;
      }
      .meta { min-width: 0; line-height: 1.3; }
      .t { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .s { font-size: 11px; color: rgba(255, 255, 255, .5); }
      .dot { margin-left: auto; width: 6px; height: 6px; border-radius: 50%; flex: none; }
      .rule { height: 1px; background: rgba(255, 255, 255, .1); margin: 6px 10px; }
      .all { display: block; padding: 9px 12px; font-size: 12px; color: rgba(255, 255, 255, .72); text-decoration: none; border-radius: 10px; }
      .all:hover, .all:focus-visible { background: rgba(255, 255, 255, .09); color: #fff; outline: none; }
      @media print { .wrap { display: none; } }
    </style>

    <div class="wrap" data-open="false">
      <div class="panel" role="menu" aria-label="Switch demo"></div>
      <button class="pill" aria-haspopup="menu" aria-expanded="false">
        <span class="tag">Demo</span>
        <span class="name">Loading…</span>
        <svg class="chev" width="11" height="11" viewBox="0 0 24 24" fill="none"
             stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>
      </button>
    </div>`;

  const wrap = root.querySelector('.wrap');
  const pill = root.querySelector('.pill');
  const panel = root.querySelector('.panel');
  const nameEl = root.querySelector('.name');

  const setOpen = (open) => {
    wrap.dataset.open = String(open);
    pill.setAttribute('aria-expanded', String(open));
    if (open) panel.querySelector('a')?.focus();
  };

  pill.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(wrap.dataset.open !== 'true');
  });
  addEventListener('click', () => setOpen(false));
  panel.addEventListener('click', (e) => e.stopPropagation());
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && wrap.dataset.open === 'true') { setOpen(false); pill.focus(); }
  });

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  fetch(MANIFEST, { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
    .then((demos) => {
      const me = demos.find((d) => d.id === CURRENT);
      nameEl.textContent = me?.name || CURRENT || 'Demo environment';

      panel.innerHTML =
        `<div class="head">Demo environments</div>` +
        demos.map((d) => {
          const current = d.id === CURRENT;
          return `<a class="item" role="menuitem" href="/${esc(d.id)}" aria-current="${current}">
            <span class="sw" style="background:${esc(d.brand || '#333')}">${esc(d.initials || d.id.slice(0, 2).toUpperCase())}</span>
            <span class="meta">
              <span class="t">${esc(d.name)}</span>
              <span class="s">${esc(d.industry)}</span>
            </span>
            ${current ? `<span class="dot" style="background:${esc(d.accent || '#fff')}"></span>` : ''}
          </a>`;
        }).join('') +
        `<div class="rule"></div><a class="all" href="/">← All demos</a>`;
    })
    .catch(() => {
      nameEl.textContent = CURRENT || 'Demo environment';
      panel.innerHTML = `<div class="head">Demo environments</div>
        <a class="all" href="/">← All demos</a>`;
    });

  const mount = () => document.body.appendChild(host);
  if (document.body) mount();
  else addEventListener('DOMContentLoaded', mount);
})();
