// Signal in the Noise · clickable prototype · UI logic
// States = IncidentStatus from docs/CONTRACT.md; visuals = docs/DESIGN.md section 4.
'use strict';

(function () {
  const D = window.SITN_DATA;
  const $ = (s) => document.querySelector(s);
  const fmtN = (n) => n.toLocaleString('en-US');
  const hhmmss = (iso) => iso.slice(11, 19);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const DRIP_MS = 2500, ANALYZE_MS = 1400, FEED_CAP = 150;
  const LABEL = { 'cred-stuffing': 'Cred Stuffing → Exfil', 'api-key-abuse': 'API Key → PrivEsc', normal: 'Normal Traffic', upload: 'Upload' };
  const cache = {};
  const dataset = (s) => cache[s] || (cache[s] = D.build(s));

  const S = {
    scenario: 'cred-stuffing', status: 'idle', mode: 'raw',
    data: null, shown: 0, classify: 'none', // none | flagged | full
    extra: [], blockedCount: 0, containedAt: null, audit: [], expanded: new Set(),
    econ: null, stage1Ms: 0, stage2Ms: 0, timers: [], upload: null, uploadMsg: null,
  };

  if (new URLSearchParams(location.search).get('demo') === '1') document.body.classList.add('demo');

  // ---------- helpers ----------
  function later(fn, ms) { const t = setTimeout(fn, ms); S.timers.push(t); return t; }
  function clearTimers() { S.timers.forEach((t) => { clearTimeout(t); cancelAnimationFrame(t); }); S.timers = []; }
  function audit(actor, action, detail) { S.audit.unshift({ ts: new Date().toISOString(), actor, action, detail }); renderAudit(); }
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), 1600); }
  function countUp(el, to, ms = 600) {
    const t0 = performance.now();
    const tick = (now) => { const k = Math.min(1, (now - t0) / ms); el.textContent = fmtN(Math.round(to * k)); if (k < 1) S.timers.push(requestAnimationFrame(tick)); };
    S.timers.push(requestAnimationFrame(tick));
  }
  const chain = () => S.data && S.data.chains[0];
  const attackerIps = () => new Set(chain() ? chain().entities.ips : []);
  const busy = () => S.status === 'streaming' || S.status === 'analyzing';

  // ---------- feed ----------
  function variant(e) {
    if (e._blocked) return 'blocked';
    if (S.classify === 'full' && attackerIps().has(e.ip)) return 'attacker';
    if (S.classify !== 'none' && S.data.flaggedIds && S.data.flaggedIds.has(e.id)) return 'signal';
    return 'noise';
  }
  function highlighted() { const ids = new Set(); const c = chain(); if (c) c.steps.forEach((s) => { if (S.expanded.has(s.index)) s.eventIds.forEach((i) => ids.add(i)); }); return ids; }
  function rowHtml(e, v, hl, anim) {
    let chip = `<span>${e.status}</span>`;
    if (v === 'attacker') chip = `<span class="chip breach">${e.status}${e.status === 200 ? ' OK' : ''}</span>`;
    else if (v === 'blocked') chip = '<span class="chip contained">403 BLOCKED</span>';
    else if (v === 'signal') chip = `<span class="chip signal">${e.status}</span>`;
    const cls = `row ${v}${hl ? ' highlighted' : ''}${anim ? (v === 'blocked' ? ' animate-blocked-flash' : ' animate-row-in') : ''}`;
    return `<div class="${cls}"><span>${hhmmss(e.ts)}</span><span>${e.ip}</span><span><span class="m">${e.method}</span> ${esc(e.path)}</span>${chip}</div>`;
  }
  function visibleRows() {
    if (!S.data) return [];
    const all = S.data.events.slice(0, S.shown).concat(S.extra);
    if (S.mode === 'signal') return all.filter((e) => variant(e) !== 'noise').reverse();
    return all.slice(-FEED_CAP).reverse();
  }
  function renderFeed() {
    const feed = $('#feed');
    if (S.status === 'idle' && !S.shown) {
      const n = S.scenario === 'upload' ? (S.upload ? S.upload.events.length : 0) : dataset(S.scenario).events.length;
      const verb = S.scenario === 'normal' ? 'Run Stress Test' : 'Simulate Attack';
      feed.innerHTML = `<div class="empty"><div class="glyph">≋</div><div>Press <b>${verb}</b> to replay ${fmtN(n)} logs</div></div>`;
      return;
    }
    const rows = visibleRows(), hl = highlighted();
    if (!rows.length && S.mode === 'signal') { feed.innerHTML = `<div class="empty"><div class="glyph">✓</div><div>${S.classify === 'none' ? 'Signal view fills in after Stage 1 runs' : 'No suspicious events'}</div></div>`; return; }
    feed.innerHTML = rows.map((e) => rowHtml(e, variant(e), hl.has(e.id), false)).join('');
  }
  function prependRow(e) {
    const v = variant(e);
    if (S.mode === 'signal' && v === 'noise') return;
    const feed = $('#feed');
    if (feed.querySelector('.empty')) feed.innerHTML = '';
    feed.insertAdjacentHTML('afterbegin', rowHtml(e, v, false, true));
    while (S.mode === 'raw' && feed.children.length > FEED_CAP) feed.lastElementChild.remove();
    feed.scrollTop = 0;
  }

  // ---------- funnel + economics ----------
  function renderFunnel() {
    const st = S.data && S.data.stats, done = ['active-breach', 'contained', 'all-clear'].includes(S.status);
    const lab = $('#f-chain-label'), ch = $('#f-chain');
    lab.className = 'label'; lab.textContent = 'Attack chains'; ch.className = 'funnel-num';
    if (!S.data || (S.status === 'idle' && !S.shown)) {
      ['#f-raw', '#f-flag', '#f-chain'].forEach((s) => ($(s).textContent = '—'));
      $('#f-drop').textContent = ''; $('#f-bar').style.width = '0'; $('#f-time').innerHTML = '&nbsp;';
      return;
    }
    $('#f-raw').textContent = fmtN(S.shown);
    if (S.status === 'streaming' || S.classify === 'none') {
      $('#f-flag').textContent = '—'; ch.textContent = '—'; $('#f-drop').textContent = '';
      $('#f-bar').style.background = 'var(--color-noise)';
      $('#f-bar').style.width = (S.shown / S.data.events.length) * 100 + '%';
      $('#f-time').innerHTML = S.status === 'streaming' ? 'Replaying at 2.5 s…' : (S.scenario === 'upload' ? 'Upload replayed · Stage 1 runs in the event app' : '&nbsp;');
      return;
    }
    const benign = st.chains === 0;
    $('#f-drop').textContent = `${st.droppedPct.toFixed(1)}% dropped`;
    $('#f-bar').style.background = benign ? 'var(--color-contained)' : 'var(--color-signal)';
    $('#f-bar').style.width = Math.max((st.flagged / st.raw) * 100, 1.5) + '%';
    const s1 = `Stage 1: <b>${S.stage1Ms < 1 ? '<1' : S.stage1Ms.toFixed(1)} ms</b>`;
    if (S.status === 'analyzing') {
      ch.textContent = benign ? '0' : '…';
      $('#f-time').innerHTML = benign ? `${s1} → Stage 2: <span class="faint">skipped (no chains)</span>` : `${s1} → Stage 2: <span class="t-ai">…</span>`;
    }
    if (done) {
      $('#f-flag').textContent = fmtN(st.flagged);
      ch.textContent = fmtN(st.chains);
      const a = S.data.assessments[0];
      $('#f-time').innerHTML = benign ? `${s1} → Stage 2: <span class="faint">skipped, AI not called</span>`
        : `${s1} → Stage 2: <b class="t-ai">${S.stage2Ms < 1 ? '<1' : S.stage2Ms.toFixed(0)} ms</b> · ${a.source === 'cache' ? 'cached' : 'live'}`;
      if (S.status === 'active-breach') { lab.textContent = st.chains > 1 ? 'Active chains' : 'Active chain'; lab.className = 'label t-breach'; ch.className = 'funnel-num t-breach'; }
      if (S.status === 'contained') { lab.textContent = 'Contained'; lab.className = 'label t-contained'; ch.className = 'funnel-num t-contained'; }
      if (S.status === 'all-clear') { lab.textContent = 'Chains'; lab.className = 'label t-contained'; ch.className = 'funnel-num t-contained'; }
    }
  }
  function usd(n) { return n === 0 ? '$0' : n < 0.01 ? '$' + n.toFixed(4) : '$' + n.toFixed(2); }
  function ktok(n) { return n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n); }
  function renderEcon() {
    const show = S.econ && ['active-breach', 'contained', 'all-clear'].includes(S.status);
    $('#econ').hidden = !show;
    if (!show) return;
    const { withoutFilter: wo, withFilter: wi, pricingNote } = S.econ;
    $('#econ-note').title = `${pricingNote}. Latency est.: ~${wo.estSeconds.toFixed(1)} s without filter vs ~${wi.estSeconds.toFixed(1)} s with. Method: docs/DETECTION.md §5`;
    $('#econ-without').textContent = `All ${fmtN(wo.events)} logs → AI · ${ktok(wo.estTokens)} tok · ${usd(wo.estUsd)}`;
    if (wi.estTokens === 0) {
      $('#econ-ratio').textContent = 'AI not called · 0 tokens';
      $('#econ-with').textContent = 'Rules first: 0 events → AI · $0';
    } else {
      const rt = Math.round(wo.estTokens / wi.estTokens), rc = Math.round(wo.estUsd / wi.estUsd);
      $('#econ-ratio').textContent = `~${rt}× fewer tokens · ~${rc}× cheaper`;
      $('#econ-with').textContent = `Rules first: ${fmtN(wi.events)} events → AI · ${ktok(wi.estTokens)} tok · ${usd(wi.estUsd)}`;
    }
  }

  // ---------- storyboard ----------
  function renderStory() {
    const el = $('#story'), c = chain(), a = S.data && S.data.assessments[0];
    const tag = $('#ai-tag');
    tag.hidden = !(a && ['active-breach', 'contained'].includes(S.status));
    if (a) { tag.className = 'ai-tag ' + a.source; tag.textContent = `● ${a.source === 'cache' ? 'cached' : 'live · ' + (a.model || '')} · ${S.stage2Ms < 1 ? '<1' : S.stage2Ms.toFixed(0)} ms`; }

    if (S.scenario === 'upload' && S.shown && S.status === 'idle') {
      el.innerHTML = `<div class="empty"><div class="glyph">⇪</div><div class="big"><b>${fmtN(S.shown)} uploaded events replayed</b></div><div style="max-width:24rem;font-size:.875rem">Prototype only: the Stage 1 rule engine runs on uploads in the event app. Here the upload path shows parsing, the drip-feed and the raw counter.</div></div>`;
      return;
    }
    if (S.status === 'idle' || S.status === 'streaming') {
      el.innerHTML = '<div class="empty"><div class="ghost-chain"><i></i>→<i></i>→<i></i></div><div style="font-size:1.125rem;font-weight:600;color:var(--color-ink)">No chains yet</div><div style="max-width:24rem;font-size:.875rem">Correlated attack steps appear here as a story, one card per step.</div></div>';
      return;
    }
    if (S.status === 'analyzing') {
      const n = S.data.stats.chains;
      el.innerHTML = `<div class="story"><div class="skel" style="height:7rem"></div><div class="skel" style="height:5rem"></div><div class="skel" style="height:5rem"></div><div class="mono t-ai" style="text-align:center;font-size:.875rem">${n ? `Stage 1 found ${n} chain · asking Stage 2 for impact…` : 'Stage 1 found no chains · Stage 2 not needed'}</div></div>`;
      return;
    }
    if (S.status === 'all-clear') {
      const st = S.data.stats;
      el.innerHTML = `<div class="story" style="height:100%"><div class="allclear animate-card-in">
        <svg width="72" height="72" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5l8-3z" stroke="#2FD27A" stroke-width="2"/><path d="M8 12l3 3 5-6" stroke="#2FD27A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <h2>All clear</h2>
        <div class="big">${fmtN(st.raw)} events analysed · ${st.flagged} flagged · ${st.chains} chains</div>
        <div style="font-size:1.125rem" class="muted"><b class="t-contained">0 false positives</b> on 100% normal traffic</div>
        <div class="label" style="margin-top:.25rem">Decoys that stayed silent</div>
        <div class="decoys">${D.DECOYS.map((d) => `<span>${esc(d)}</span>`).join('')}</div>
        <div class="pill">AI not called · $0 est.</div></div></div>`;
      return;
    }
    // active-breach / contained
    const contained = S.status === 'contained';
    const deg = a.riskScore >= 70 ? 'var(--color-breach)' : a.riskScore >= 40 ? 'var(--color-signal)' : 'var(--color-ink-muted)';
    const ents = [...c.entities.ips.slice(0, 1), ...(c.entities.ips.length > 1 ? ['+' + (c.entities.ips.length - 1) + ' IPs'] : []), ...c.entities.users, ...c.entities.apiKeys];
    const steps = c.steps.map((s, i) => {
      const last = i === c.steps.length - 1, open = S.expanded.has(s.index);
      const evs = open ? S.data.events.filter((e) => s.eventIds.includes(e.id)) : [];
      const lines = evs.slice(0, 8).map((e) => `<div>${e.ts.slice(11, 23)} ${e.ip} ${e.method} ${esc(e.path)} <span class="st-${String(e.status)[0]}">${e.status}</span>${e.user ? ' user=' + e.user : ''}${e.apiKey ? ' key=' + e.apiKey : ''}${e.bytes >= 1e6 ? ' ' + Math.round(e.bytes / 1e6) + 'MB' : ''}</div>`).join('');
      return `<div class="connector"></div>
      <article class="card step${last ? ' final' : ''} animate-card-in" style="animation-delay:${(i + 1) * 150}ms">
        <div class="n">${s.index}</div>
        <div style="min-width:0;flex:1">
          <div class="step-top"><h3>${esc(s.title)}</h3><span class="mono faint" style="font-size:.75rem">${hhmmss(s.ts)}</span></div>
          <p>${esc(s.summary)}</p>
          <button class="expand" data-step="${s.index}" aria-expanded="${open}">${open ? 'Hide' : 'Show'} ${s.eventIds.length} linked log${s.eventIds.length > 1 ? 's' : ''} ${open ? '▴' : '▾'}</button>
          ${open ? `<div class="linked">${lines}${evs.length > 8 ? `<div class="faint">+${evs.length - 8} more</div>` : ''}</div>` : ''}
        </div>
        <span class="rule">${s.rule}</span>
      </article>`;
    }).join('');
    el.innerHTML = `<div class="story"><div class="chain${contained ? ' contained' : ''}">
      <div class="card chain-head animate-card-in">
        ${contained ? `<div class="stamp">Contained ${new Date(S.containedAt).toTimeString().slice(0, 8)}</div>` : ''}
        <div class="chain-top">
          <div class="dial" style="background:conic-gradient(${deg} ${a.riskScore}%, var(--color-line) 0)"><div><div><b class="num">${a.riskScore}</b><small>risk</small></div></div></div>
          <div style="min-width:0">
            <div class="label">Chain 1 · ${c.steps.length} steps · ${esc(ents.join(' · '))}</div>
            <div class="chain-title">${esc(c.steps[0].title)} → ${esc(c.steps[c.steps.length - 1].title)}</div>
            <div class="chips">${a.mitre.map((m) => `<span class="mitre" title="${esc(m.tactic)}">${m.id} ${esc(m.name)}</span>`).join('')}</div>
          </div>
        </div>
        <p class="impact">${esc(a.impact)}</p>
      </div>${steps}</div></div>`;
  }

  // ---------- drawer ----------
  const BADGE = {
    idle: ['○', 'Standby'], streaming: ['spin', 'Ingesting'], analyzing: ['spin', 'Analyzing'],
    'active-breach': ['⚠', 'Active breach'], contained: ['✓', 'Contained'], 'all-clear': ['✓', 'All clear'],
  };
  function renderDrawer() {
    const [icon, text] = BADGE[S.status];
    const b = $('#badge');
    b.className = 'badge ' + S.status;
    b.innerHTML = (icon === 'spin' ? '<span class="spinner"></span>' : `<span>${icon}</span>`) + `<span>${text}</span>`;
    const btn = $('#contain');
    btn.hidden = !['analyzing', 'active-breach', 'contained'].includes(S.status) || (S.status === 'analyzing' && !S.data.stats.chains);
    btn.disabled = S.status !== 'active-breach';
    btn.className = 'btn-contain ' + (S.status === 'active-breach' ? 'ready' : S.status === 'contained' ? 'done' : 'off');
    btn.textContent = S.status === 'contained' ? 'Contained ✓' : 'Contain Threat';

    const d = $('#drawer');
    if (['idle', 'streaming', 'analyzing'].includes(S.status)) { d.innerHTML = '<div class="hint">Response actions unlock when a chain is detected.</div>'; return; }
    if (S.status === 'all-clear') { d.innerHTML = '<div class="hint" style="color:var(--color-ink-muted)">No action needed. Nothing was sent to the AI.</div>' + auditHtml(); return; }
    const p = S.data.plans[0];
    const block = (label, code, key) => `<div><div class="code-head"><span class="label">${label}</span><button class="copy" data-copy="${key}">Copy</button></div><pre class="code">${esc(code)}</pre></div>`;
    d.innerHTML = (S.status === 'contained' ? `<div class="blocked-box"><span>Blocked requests</span><b id="blocked">${S.blockedCount}</b></div>` : '')
      + block('Nginx block rule', p.nginxRule, 'nginx')
      + block('WAF rule (ModSecurity)', p.wafRule, 'waf')
      + block('Revoke access', p.revokeCommands.join('\n'), 'revoke')
      + '<button id="report" class="btn-report">⇩ Download incident report (.md)</button>'
      + auditHtml();
  }
  function auditItems() {
    return S.audit.map((e) => `<li><span class="faint">${new Date(e.ts).toTimeString().slice(0, 8)}</span><span class="actor ${e.actor}">${e.actor}</span><span class="act">${esc(e.action)}${e.detail ? ` <span class="faint">${esc(e.detail)}</span>` : ''}</span></li>`).join('');
  }
  function auditHtml() { return `<div><div class="label" style="margin-bottom:.25rem">Audit log</div><ol id="audit" class="audit">${auditItems()}</ol></div>`; }
  function renderAudit() { const ol = $('#audit'); if (ol) ol.innerHTML = auditItems(); }

  // ---------- top bar ----------
  function renderTop() {
    document.querySelectorAll('#scenarios [data-scn]').forEach((b) => { b.setAttribute('aria-checked', String(b.dataset.scn === S.scenario)); b.disabled = busy(); });
    const up = $('#upload');
    up.disabled = busy();
    up.setAttribute('aria-checked', String(S.scenario === 'upload'));
    up.textContent = S.upload ? `⇪ ${S.upload.name.length > 14 ? S.upload.name.slice(0, 13) + '…' : S.upload.name}` : '⇪ Upload…';
    up.title = S.uploadMsg ? S.uploadMsg.text : 'JSON array of LogEvent or CSV, max 2 MB (D7)';
    up.style.color = S.uploadMsg && S.uploadMsg.err ? 'var(--color-breach)' : '';
    const sim = $('#simulate');
    sim.disabled = busy() || (S.scenario === 'upload' && !S.upload);
    const ran = S.shown > 0 && !busy();
    sim.textContent = S.status === 'streaming' ? 'Replaying…' : S.status === 'analyzing' ? 'Analyzing…'
      : ran ? '↻ Replay' : S.scenario === 'normal' ? '▶ Run Stress Test' : '▶ Simulate Attack';
    document.querySelectorAll('#modes [data-mode]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === S.mode)));
    $('#feed-count').textContent = fmtN(S.shown + S.extra.length);
    const f = $('#follow');
    f.hidden = S.status !== 'contained';
    if (chain()) f.textContent = chain().entities.ips.length > 1 ? `Following ${chain().entities.ips.length} attacker IPs` : `Following ${chain().entities.ips[0]}`;
  }

  function render() { renderTop(); renderFunnel(); renderEcon(); renderFeed(); renderStory(); renderDrawer(); }

  // ---------- actions ----------
  function reset(keepScenario = true) {
    clearTimers();
    Object.assign(S, { status: 'idle', mode: 'raw', data: null, shown: 0, classify: 'none', extra: [], blockedCount: 0, containedAt: null, audit: [], econ: null, stage1Ms: 0, stage2Ms: 0 });
    S.expanded = new Set();
    if (!keepScenario) S.scenario = 'cred-stuffing';
    render();
  }
  function selectScenario(s) { if (busy()) return; S.scenario = s; reset(); }

  function simulate() {
    if (busy()) return;
    if (S.scenario === 'upload' && !S.upload) return;
    const scn = S.scenario;
    reset();
    S.data = scn === 'upload'
      ? { scenario: 'upload', events: S.upload.events, hits: [], chains: [], assessments: [], plans: [], flaggedIds: new Set(), stats: null }
      : dataset(scn);
    S.status = 'streaming';
    audit('system', `Replay started: ${LABEL[scn]}`, `${fmtN(S.data.events.length)} events`);
    render();
    const total = S.data.events.length, t0 = performance.now();
    const tick = (now) => {
      S.shown = Math.min(total, Math.ceil((total * (now - t0)) / DRIP_MS));
      renderFeed(); renderFunnel(); $('#feed-count').textContent = fmtN(S.shown);
      if (S.shown < total) S.timers.push(requestAnimationFrame(tick));
      else later(analyze, 200);
    };
    S.timers.push(requestAnimationFrame(tick));
  }

  function analyze() {
    if (S.scenario === 'upload') { S.status = 'idle'; audit('system', 'Upload replayed', 'detection runs in the event app'); render(); return; }
    // Stage 1 timing: measured here over the prototype's lookup pass (the real engine measures detect()).
    const t = performance.now();
    let n = 0; for (const e of S.data.events) if (S.data.flaggedIds.has(e.id)) n++;
    S.stage1Ms = performance.now() - t;
    S.status = 'analyzing'; S.classify = 'flagged'; S.mode = 'signal'; // noise collapses to the flagged rows
    render();
    countUp($('#f-flag'), n);
    const st = S.data.stats;
    audit('system', `Stage 1: ${st.flagged} of ${fmtN(st.raw)} flagged, ${st.chains} chain${st.chains === 1 ? '' : 's'}`, `${st.droppedPct.toFixed(1)}% dropped`);
    later(() => {
      const t2 = performance.now();
      const a = S.data.assessments[0]; // cached fallback (D4 default demo path)
      S.stage2Ms = performance.now() - t2;
      S.econ = D.economics(S.data);
      S.classify = 'full';
      if (a) { S.status = 'active-breach'; audit('system', `Stage 2: impact from cache, risk ${a.riskScore}`, a.mitre.map((m) => m.id).join(' ')); }
      else { S.status = 'all-clear'; audit('system', 'All clear: AI not called', '0 chains'); }
      render();
    }, ANALYZE_MS);
  }

  function contain() {
    if (S.status !== 'active-breach') return;
    const btn = $('#contain'); btn.textContent = 'Containing…'; btn.disabled = true;
    later(() => {
      const c = chain(), p = S.data.plans[0];
      S.status = 'contained'; S.containedAt = Date.now(); S.mode = 'signal';
      audit('analyst', 'Contain Threat', `blocked ${p.attackerIps.join(', ')}; ${p.revokeCommands.length} revoke commands issued`);
      render();
      const lastTs = Date.parse(S.data.events[S.data.events.length - 1].ts) + 5000;
      const stream = D.attackerStream(S.data, lastTs);
      stream.forEach(({ delayMs, event }) => later(() => {
        const e = Object.assign({}, event, { _blocked: true });
        S.extra.push(e); S.blockedCount++;
        prependRow(e);
        const b = $('#blocked'); if (b) b.textContent = S.blockedCount;
        $('#feed-count').textContent = fmtN(S.shown + S.extra.length);
      }, delayMs));
      // light benign trickle so Raw view shows other traffic still getting 200
      const bg = S.data.events.filter((e) => !S.data.flaggedIds.has(e.id));
      for (let t = 400; t <= 15000; t += 600) later(() => {
        const src = bg[(t * 7) % bg.length];
        const e = Object.assign({}, src, { id: 'T-' + t, ts: new Date(lastTs + t).toISOString() });
        S.extra.push(e); prependRow(e);
        $('#feed-count').textContent = fmtN(S.shown + S.extra.length);
      }, t);
      later(() => audit('system', `Attacker stream ended: ${S.blockedCount} requests blocked (403)`, `${c.id}`), stream[stream.length - 1].delayMs + 100);
    }, 300);
  }

  function copy(key) {
    const p = S.data.plans[0];
    const text = { nginx: p.nginxRule, waf: p.wafRule, revoke: p.revokeCommands.join('\n') }[key];
    const done = () => { const b = document.querySelector(`[data-copy="${key}"]`); if (b) { b.textContent = 'Copied ✓'; setTimeout(() => { b.textContent = 'Copy'; }, 1500); } };
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(done, () => { toast('Clipboard blocked: select the text instead'); });
    audit('analyst', `Copied ${{ nginx: 'Nginx rule', waf: 'WAF rule', revoke: 'revoke commands' }[key]}`);
  }

  function report() {
    const c = chain(), a = S.data.assessments[0], p = S.data.plans[0], st = S.data.stats, ec = S.econ;
    const now = new Date();
    const md = [
      `# Incident report: ${c.id}`, '',
      `- Generated: ${now.toISOString()}`,
      `- Status: ${S.status === 'contained' ? `CONTAINED at ${new Date(S.containedAt).toISOString()}` : 'ACTIVE BREACH'}`,
      `- Scenario: ${LABEL[S.scenario]} (synthetic data)`,
      `- Risk score: ${a.riskScore}/100 · AI source: ${a.source === 'cache' ? 'cached' : 'live'}`,
      `- Entities: ${[...c.entities.ips, ...c.entities.users, ...c.entities.apiKeys].join(', ')}`, '',
      '## Impact', '', a.impact, '',
      '## Timeline', '', '| # | Time (UTC) | Step | What happened | Rule | Events |', '|---|---|---|---|---|---|',
      ...c.steps.map((s) => `| ${s.index} | ${s.ts} | ${s.title} | ${s.summary} | ${s.rule} | ${s.eventIds.length} |`), '',
      '## MITRE ATT&CK', '', ...a.mitre.map((m) => `- ${m.id} ${m.name} (${m.tactic})`), '',
      '## Detection', '',
      `- Raw events: ${st.raw} · flagged: ${st.flagged} · dropped: ${st.dropped} (${st.droppedPct.toFixed(1)}%) · chains: ${st.chains}`,
      `- Stage 1: ${S.stage1Ms.toFixed(2)} ms · Stage 2: ${S.stage2Ms.toFixed(2)} ms (${a.source === 'cache' ? 'cached' : 'live'})`,
      `- Economics (est.): without filter ${ec.withoutFilter.estTokens} tokens / $${ec.withoutFilter.estUsd.toFixed(4)}; with rule engine ${ec.withFilter.estTokens} tokens / $${ec.withFilter.estUsd.toFixed(4)}. ${ec.pricingNote}`, '',
      '## Remediation', '', '### Nginx', '```nginx', p.nginxRule, '```', '', '### WAF (ModSecurity)', '```', p.wafRule, '```', '', '### Revoke access', '```sh', ...p.revokeCommands, '```', '',
      `Blocked after containment: ${S.blockedCount} requests (403).`, '',
      '## Audit log', '', '| Time | Actor | Action | Detail |', '|---|---|---|---|',
      ...S.audit.slice().reverse().map((e) => `| ${e.ts} | ${e.actor} | ${e.action} | ${e.detail || ''} |`), '',
      '_Generated by the Signal in the Noise prototype from synthetic data._', '',
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown' });
    const a2 = document.createElement('a');
    a2.href = URL.createObjectURL(blob);
    a2.download = `incident-${c.id}-${now.toISOString().slice(0, 19).replace(/[-:]/g, '')}.md`;
    document.body.appendChild(a2); a2.click(); a2.remove();
    setTimeout(() => URL.revokeObjectURL(a2.href), 1000);
    audit('analyst', 'Downloaded incident report', a2.download);
  }

  // ---------- upload (D7: browser parse, 2 MB cap, inline error) ----------
  const CSV_HEAD = ['ts', 'ip', 'user', 'method', 'path', 'status', 'bytes', 'ua'];
  function parseUpload(name, text) {
    let rows;
    if (/\.json$/i.test(name) || text.trim().startsWith('[')) {
      rows = JSON.parse(text);
      if (!Array.isArray(rows)) throw new Error('JSON must be an array of log events');
    } else {
      const lines = text.split(/\r?\n/).filter(Boolean);
      const head = lines.shift().split(',').map((h) => h.trim());
      if (CSV_HEAD.some((h, i) => head[i] !== h)) throw new Error('CSV header must start with ' + CSV_HEAD.join(','));
      rows = lines.map((l) => { const v = l.split(','); const o = {}; head.forEach((h, i) => { if (v[i] !== undefined && v[i] !== '') o[h] = v[i]; }); return o; });
    }
    return rows.map((r, i) => {
      if (!r.ts || !r.ip || !r.method || !r.path || r.status === undefined) throw new Error(`Row ${i + 1}: needs ts, ip, method, path, status`);
      return Object.assign({}, r, { id: r.id || 'U-' + String(i + 1).padStart(6, '0'), status: Number(r.status), bytes: Number(r.bytes || 0) });
    }).sort((a, b) => a.ts.localeCompare(b.ts));
  }
  function takeFile(file) {
    if (!file || busy()) return;
    if (file.size > 2 * 1024 * 1024) { S.uploadMsg = { err: true, text: `${file.name}: over the 2 MB limit` }; toast(S.uploadMsg.text); renderTop(); return; }
    file.text().then((text) => {
      try {
        const events = parseUpload(file.name, text);
        S.upload = { name: file.name, events }; S.uploadMsg = { err: false, text: `${file.name}: ${fmtN(events.length)} events` };
        toast(S.uploadMsg.text); selectScenario('upload');
      } catch (err) { S.uploadMsg = { err: true, text: `${file.name}: ${err.message}` }; toast(S.uploadMsg.text); renderTop(); }
    });
  }

  // ---------- wiring ----------
  $('#scenarios').addEventListener('click', (e) => { const b = e.target.closest('[data-scn]'); if (b) selectScenario(b.dataset.scn); });
  $('#upload').addEventListener('click', () => { if (S.upload && S.scenario !== 'upload') selectScenario('upload'); else $('#file').click(); });
  $('#file').addEventListener('change', (e) => { takeFile(e.target.files[0]); e.target.value = ''; });
  const up = $('#upload');
  ['dragenter', 'dragover'].forEach((t) => up.addEventListener(t, (e) => { e.preventDefault(); up.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach((t) => up.addEventListener(t, (e) => { e.preventDefault(); up.classList.remove('drag'); }));
  up.addEventListener('drop', (e) => takeFile(e.dataTransfer.files[0]));
  $('#simulate').addEventListener('click', simulate);
  $('#reset').addEventListener('click', () => reset());
  $('#contain').addEventListener('click', contain);
  $('#modes').addEventListener('click', (e) => { const b = e.target.closest('[data-mode]'); if (!b) return; S.mode = b.dataset.mode; renderTop(); renderFeed(); });
  $('#story').addEventListener('click', (e) => {
    const b = e.target.closest('[data-step]'); if (!b) return;
    const i = Number(b.dataset.step);
    if (S.expanded.has(i)) S.expanded.delete(i); else S.expanded.add(i);
    renderStory(); renderFeed();
  });
  $('#drawer').addEventListener('click', (e) => {
    const c = e.target.closest('[data-copy]'); if (c) copy(c.dataset.copy);
    if (e.target.closest('#report')) report();
  });
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === '1') selectScenario('cred-stuffing');
    else if (k === '2') selectScenario('api-key-abuse');
    else if (k === '3') selectScenario('normal');
    else if (k === ' ') { e.preventDefault(); simulate(); }
    else if (k === 'c') contain();
    else if (k === 'r') reset();
  });

  render();
})();
