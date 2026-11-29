// Token Launch Radar, the page. data.js holds the snapshot's raw fields and board.json's [slug, value] pairs;
// model.js (the file main.ts runs) refits both models here and the integrity strip checks them. No protocol is named.
(function () {
'use strict';
var D = window.RADAR, RM = window.RadarModel, M = RM.MODEL, usd = RM.usdText;
var $ = (id) => document.getElementById(id);
var esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
var pct = (n, d) => (n * 100).toFixed(d === undefined ? 1 : d) + '%';
var xk = (n) => '×' + n.toFixed(2);
var NA = '<span class="muted">n/a</span>';
var chg = (n) => n === null ? NA : `<span class="${n >= 0 ? 'up' : 'down'}">${n >= 0 ? '+' : ''}${n.toFixed(1)}%</span>`;
var mo = (d) => d === null ? NA : (d / 30.44).toFixed(d < 304 ? 1 : 0) + ' mo';
var kpi = (l, v, cls, sm) => `<div class="kpi ${cls || ''}"><span>${l}</span><b>${v}</b>${sm ? `<small>${sm}</small>` : ''}</div>`;
var money = (n) => `<span class="${n >= 0 ? 'up' : 'down'}">${n >= 0 ? '+' : ''}${usd(n)}</span>`;

// -- the model, run in the page
var CORE = RM.fitCore(D), EV = RM.evidence(CORE), DEF = RM.buildBoard(D, {}, CORE);
var FX = {};
CORE.F.forEach((f) => { FX[f.p.slug] = f; });
var BJ = {};
D.board.forEach((b, i) => { BJ[b[0]] = { v: b[1], k: i + 1 }; });
var CHECKS = (() => {
  var rows = DEF.rows, have = {};
  rows.forEach((r) => { have[r.slug] = 1; });
  var match = rows.filter((r) => BJ[r.slug] && BJ[r.slug].v === r.implied_value_usd && BJ[r.slug].k === r.rank).length;
  var acct = DEF.groups.reduce((a, g) => a + g.n, 0), yes = (ok) => [ok ? 'yes' : 'no', ok];
  return [
    ['board.json recomputed', match + '/' + D.board.length, match === rows.length && match === D.board.length],
    ['ranks 1–' + rows.length + ' in order'].concat(yes(rows.every((r, i) => r.rank === i + 1))),
    ['values non-increasing'].concat(yes(rows.every((r, i) => !i || r.implied_value_usd <= rows[i - 1].implied_value_usd))),
    ['watchlist', D.watchlist.filter((w) => have[w]).length + '/' + D.watchlist.length, D.watchlist.every((w) => have[w])],
    ['protocols accounted', acct + '/' + D.protocols.length, acct === D.protocols.length && CORE.groups.length === D.protocols.length]
  ];
})();

// -- state, in the URL hash
var DEFAULTS = { tab: 'radar', view: 'ranked', tier: 'all', q: '', cat: '', chain: '', band: '', wl: '', sort: 'k', dir: '1', p: '', plan: String(M.plan_usd), share: String(M.share * 100), h: String(M.horizon_days), opp: 'family' };
var S = {};
function readHash() {
  var h = {};
  location.hash.slice(1).split('&').forEach((kv) => { var i = kv.indexOf('='); if (i > 0) h[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); });
  Object.keys(DEFAULTS).forEach((k) => { S[k] = h[k] !== undefined ? h[k] : DEFAULTS[k]; });
}
function writeHash() {
  var parts = Object.keys(DEFAULTS).filter((k) => S[k] !== DEFAULTS[k]).map((k) => k + '=' + encodeURIComponent(S[k]));
  history.replaceState(null, '', parts.length ? '#' + parts.join('&') : location.pathname);
}
var B, OPT;
function rebuild() {
  OPT = { plan: +S.plan, share: +S.share / 100, horizon: +S.h, opp: S.opp === 'family' ? 'family' : +S.opp };
  B = ['plan', 'share', 'h', 'opp'].every((k) => S[k] === DEFAULTS[k]) ? DEF : RM.buildBoard(D, OPT, CORE);
}
var hLabel = () => Math.round(+S.h / 30.4) + ' mo';

// -- first screen: tiles, held-out evidence, accounting, integrity, formula
function tile(label, big, sub, cls) { return `<div class="tile ${cls || ''}"><span>${label}</span><b>${big}</b><small>${sub}</small></div>`; }
var SHORT = { size: 'size curve', growth: '7d growth', age: 'no-token age' };
// One model's forward selection: a row per held-out test, a column per term in the order they were tried.
function selection(title, note, steps, base, val) {
  var line = (k) => steps.map((s) => `<td class="num">${val(s, k)}</td>`).join('');
  return `<div><h3>${title} <span>${note}</span></h3><table><thead><tr><th></th>` +
    steps.map((s, i) => `<th class="${s.kept ? 'in' : ''}">${i ? SHORT[s.term] || s.term : base}</th>`).join('') + `</tr></thead><tbody>` +
    `<tr><td>Leave-one-out</td>${line('loo')}</tr><tr><td>Walk-forward</td>${line('wf')}</tr><tr class="mark"><td></td>` +
    steps.map((s, i) => `<td class="${s.kept ? 'ok' : ''}">${!i ? 'baseline' : s.kept ? '✓ kept' : 'not kept'}</td>`).join('') + '</tr></tbody></table></div>';
}
var meter = (label, v, aim) => `<div>${label} inside <b>${pct(v, 0)}</b> <span class="muted">aim ${pct(aim, 0)}</span><div class="meter"><i style="width:${pct(v)}"></i><u style="left:${pct(aim)}"></u></div></div>`;
function renderTop() {
  var v = EV.value, o = EV.odds, vb = v[0], vk = bestOf(v), ob = o[0], ok = bestOf(o);
  var n = { Farm: 0, 'Farm from': 0 }, cov = Math.abs(EV.coverage - 0.5) < 0.1 && Math.abs(EV.coverage80 - 0.8) < 0.1;
  B.rows.forEach((r) => { if (n[r.plan.verdict] !== undefined) n[r.plan.verdict]++; });
  var wlFarm = B.rows.filter((r) => r.tier === 'watchlist' && r.plan.verdict !== 'Skip').length;
  $('sub').textContent = `DefiLlama snapshot of ${D.as_of}: ${DEF.rows.length} protocols that record no token, valued by a model fitted on the ${EV.traded_n} whose token trades and tested on protocols it never saw.`;
  $('tiles').innerHTML =
    tile('Value · typical miss', `${xk(vk.loo_x)} <em>/</em> ${xk(vk.wf_x)}`, `held out · flat median ${xk(vb.loo_x)} / ${xk(vb.wf_x)}`, 'good') +
    tile('Token odds · Brier', `${ok.loo.toFixed(3)} <em>/</em> ${ok.wf.toFixed(3)}`, `held out · base rate ${ob.loo.toFixed(3)} / ${ob.wf.toFixed(3)}`, 'good') +
    tile('Range coverage', `${pct(EV.coverage, 0)} <em>·</em> ${pct(EV.coverage80, 0)}`, 'in P25–P75 · P10–P90, aim 50 · 80', cov ? 'good' : 'warn') +
    tile('Top 10 stable', pct(B.top10_stable, 0), `of ${M.boot} refits keep ≥8 of our top 10`, B.top10_stable >= 0.8 ? 'good' : 'warn') +
    tile('Worth farming', `${n.Farm} <em>+</em> ${n['Farm from']}`, `Farm at ${usd(+S.plan)} + from ≤ ${usd(M.max_deposit)}`) +
    tile('Watchlist', CHECKS[3][1], `all ranked · ${wlFarm} farmable`, CHECKS[3][2] ? 'good' : 'bad');
  $('evp').innerHTML =
    selection('Launch multiple', `typical held-out miss on ${EV.traded_n} traded, lower is better · kept / tested, not kept`, v, 'flat median', (s, k) => xk(s[k + '_x'])) +
    selection('Token odds', `Brier score on ${EV.odds_n} dated protocols`, o, 'base rate', (s, k) => s[k].toFixed(3)) +
    `<div class="cov"><h3>Honest bands <span>held-out traded</span></h3>${meter('P25–P75', EV.coverage, 0.5)}${meter('P10–P90', EV.coverage80, 0.8)}</div>`;
  $('acct').innerHTML = `<span class="lbl">All ${D.protocols.length} protocols, each in one group</span><div class="bar">` +
    DEF.groups.filter((g) => g.n).map((g) => `<i class="g-${g.id}" style="flex:${g.n}" title="${esc(g.label)}"></i>`).join('') + '</div><div class="legend">' +
    DEF.groups.map((g) => `<span><i class="g-${g.id}"></i><b class="num">${g.n}</b> ${esc(g.label)}</span>`).join('') + '</div>';
  $('integrity').innerHTML = '<span class="lbl">Checked in this page</span>' + CHECKS.map((c) => `<span class="${c[2] ? 'ok' : 'bad'}">${c[2] ? '✓' : '✗'} ${c[0]} <b class="num">${c[1]}</b></span>`).join('');
  var t = B.rows[0];
  $('formula').innerHTML = `<b>Implied value</b> = TVL × fitted multiple <span class="muted">(${termList(v)})</span> × token odds within ${hLabel()} <span class="muted">(logistic on ${termList(o)})</span>` +
    `<span class="eg">#1 ${esc(t.name)}: ${usd(t.tvl_usd)} × ${t.multiple.toFixed(3)} × ${pct(t.odds)} = <b>${usd(t.implied_value_usd)}</b></span>`;
}
var bestOf = (steps) => steps.filter((s) => s.kept).pop();
var termList = (steps) => steps.filter((s, i) => i && s.kept).map((s) => SHORT[s.term] || s.term).join(', ') || 'base only';

// -- the board: three views of all protocols in one table. A column is its sort key, label, alignment,
// sort value and cell; only the ranked view is ranked and opens a detail view.
var col = (k, label, val, cell, cls) => ({ k: k, label: label, val: val, cell: cell || val, cls: cls === undefined ? 'r' : cls });
var NAME = col('n', 'Protocol', (r) => r.name.toLowerCase(), (r) => `<span class="pname">${esc(r.name)}</span>${r.tier === 'watchlist' ? '<span class="wl">WATCH</span>' : ''}` +
  `<span class="cat">${esc(r.category)} · ${esc(r.chains[0] || '')}${r.chains.length > 1 ? ` <span class="muted">+${r.chains.length - 1}</span>` : ''}</span>`, '');
var TVL = col('t', 'TVL', (r) => r.tvl_usd, (r) => usd(r.tvl_usd)), CHG = col('g', '7d', (r) => r.change_7d === null ? -1e9 : r.change_7d, (r) => chg(r.change_7d));
var MAX = 1;
var VIEWS = {
  ranked: [col('k', '#', (r) => r.rank, null, 'r rank'), col('lr', 'Likely rank', (r) => r.rank_p90 * 1e3 + r.rank_p10, (r) => r.rank_p10 + '–' + r.rank_p90, 'r lr'), NAME, TVL, CHG,
    col('age', 'No token for', (r) => r.age_days === null ? -1 : r.age_days, (r) => mo(r.age_days)), col('odds', 'Odds', (r) => r.odds, (r) => pct(r.odds)),
    col('lv', 'If it launches', (r) => r.launch_value_usd, (r) => usd(r.launch_value_usd)),
    col('v', 'Implied · P25–P75', (r) => r.implied_value_usd, (r) => `<span class="vcell"><span class="vbar"><i style="width:${(r.implied_value_usd / MAX * 100).toFixed(1)}%"></i></span><b class="val">${usd(r.implied_value_usd)}</b></span><span class="band">${band(r, 25)}</span>`),
    col('net', 'Verdict · net at plan', (r) => r.plan.at_plan.net, (r) => `<span class="pill ${vc(r.plan.verdict)}">${r.plan.verdict}</span> ${money(r.plan.at_plan.net)}`),
    col('be', 'Farm from', (r) => r.plan.breakeven === null ? Infinity : r.plan.breakeven, (r) => beText(r.plan)), col('ph', 'Net / hour', (r) => r.plan.at_plan.per_hour, (r) => money(r.plan.at_plan.per_hour) + '/h')],
  traded: [NAME, TVL, CHG, col('mc', 'Market cap', (r) => r.mcap_usd, (r) => usd(r.mcap_usd)), col('act', 'Actual mcap/TVL', (r) => r.act, (r) => r.act.toFixed(3)),
    col('fit', 'Held-out fit', (r) => r.fit, (r) => r.fit.toFixed(3)), col('miss', 'Miss', (r) => r.miss, (r) => xk(r.miss)), col('sym', 'Token', (r) => r.symbol || '', (r) => esc(r.symbol || r.gecko_id), '')],
  aside: [NAME, TVL, CHG, col('why', 'Set aside because', (r) => r.why, (r) => esc(r.why), '')]
};
var VIEW = { ranked: ['Records no token', 'k', '1'], traded: ['Token trades', 't', '-1', 'trades: a price comparable, not ranked · held-out fit = the model\'s leave-one-out mcap/TVL · typical miss ' + xk(bestOf(EV.value).loo_x)],
  aside: ['Set aside', 't', '-1', 'not ranked: a token with no market cap to price it, or a wrapped, staked, bridged or exchange product'] };
var own = (p, x) => Object.assign(x, p, { chains: p.chains || [] });
var ROWS = { traded: EV.scatter.map((s) => own(FX[s[0]].p, { act: Math.exp(s[1]), fit: Math.exp(s[2]), miss: Math.exp(Math.abs(s[1] - s[2])) })),
  aside: CORE.F.filter((f, i) => !/ranked|traded/.test(CORE.groups[i])).map((f) => own(f.p, { why: RM.asideWhy(CORE, f) })) };
var all = () => S.view === 'traded' || S.view === 'aside' ? ROWS[S.view] : B.rows;
var vc = (v) => 'v-' + v.replace(' ', '-');
var band = (r, lo) => usd(r['p' + lo + '_usd']) + '–' + usd(r['p' + (100 - lo) + '_usd']);
var beText = (p) => p.breakeven === null ? `<span class="muted">none ≤ ${usd(M.max_deposit)}</span>` : usd(p.breakeven);
var BANDS = [['', 'Any TVL', 0, Infinity], ['lt10', 'Under $10M', 0, 1e7], ['10-50', '$10M–$50M', 1e7, 5e7], ['50-250', '$50M–$250M', 5e7, 2.5e8], ['gt250', 'Over $250M', 2.5e8, Infinity]];
var TIERS = ['all', 'Farm', 'Farm from', 'Skip'];
function visible() {
  var q = S.q.toLowerCase(), band = BANDS.find((b) => b[0] === S.band) || BANDS[0], ranked = all() === B.rows;
  return all().filter((r) => (!ranked || S.tier === 'all' || r.plan.verdict === S.tier) && (!S.cat || r.category === S.cat) && (!S.chain || r.chains.indexOf(S.chain) >= 0) &&
    (!S.wl || r.tier === 'watchlist') && r.tvl_usd >= band[2] && r.tvl_usd < band[3] &&
    (!q || (r.name + ' ' + r.category + ' ' + r.chains.join(' ')).toLowerCase().indexOf(q) >= 0));
}
var opt = (v, l) => `<option value="${esc(v)}">${esc(l)}</option>`;
function fillFilters() {
  var f = $('filters');
  f.band.innerHTML = BANDS.map((b) => opt(b[0], b[1])).join('');
  f.plan.innerHTML = [1000, 2500, 5000, 10000, 25000].map((v) => opt(v, usd(v))).join('');
  f.share.innerHTML = [5, 10, 15, 20].map((v) => opt(v, v + '% to users')).join('');
  f.h.innerHTML = [[182, '6 months'], [365, '12 months'], [730, '24 months']].map((v) => opt(v[0], v[1])).join('');
  f.opp.innerHTML = [['family', 'By family'], ['0', '0% a year'], ['0.01', '1% a year'], ['0.03', '3% a year']].map((v) => opt(v[0], v[1])).join('');
}
function syncFilters() { // category and chain lists follow the view
  var f = $('filters'), cats = {}, chains = {}, list = (o) => Object.keys(o).sort((a, b) => o[b] - o[a] || a.localeCompare(b));
  all().forEach((r) => { cats[r.category] = (cats[r.category] || 0) + 1; r.chains.forEach((c) => { chains[c] = (chains[c] || 0) + 1; }); });
  f.cat.innerHTML = opt('', 'All categories') + list(cats).map((c) => opt(c, c + ' (' + cats[c] + ')')).join('');
  f.chain.innerHTML = opt('', 'All chains') + list(chains).map((c) => opt(c, c + ' (' + chains[c] + ')')).join('');
  ['q', 'cat', 'chain', 'band', 'plan', 'share', 'h', 'opp'].forEach((k) => { f[k].value = S[k]; f[k].classList.toggle('on', S[k] !== DEFAULTS[k]); });
  f.wl.checked = !!S.wl;
}
function renderBoard() {
  var cols = VIEWS[S.view] || VIEWS.ranked, c0 = cols.find((c) => c.k === S.sort) || cols[0], dir = +S.dir, ranked = cols === VIEWS.ranked;
  var rows = visible().sort((a, b) => { var x = c0.val(a), y = c0.val(b); return (x < y ? -1 : x > y ? 1 : 0) * dir || a.rank - b.rank || b.tvl_usd - a.tvl_usd; });
  var count = { all: 0, Farm: 0, 'Farm from': 0, Skip: 0 };
  B.rows.forEach((r) => { count.all++; count[r.plan.verdict]++; });
  MAX = Math.max.apply(null, B.rows.map((r) => r.implied_value_usd));
  $('tiers').innerHTML = '<span class="switch">' + Object.keys(VIEW).map((v) => `<button data-view="${v}" aria-selected="${cols === VIEWS[v]}">${VIEW[v][0]} <b class="num">${(ROWS[v] || B.rows).length}</b></button>`).join('') + '</span>' +
    (ranked ? TIERS.map((t) => `<button role="tab" data-tier="${t}" class="t-${t.replace(' ', '-')}" aria-selected="${S.tier === t}">${t === 'all' ? 'All' : t} <b class="num">${count[t]}</b></button>`).join('') : `<span class="vnote">${VIEW[S.view][3]}</span>`) +
    `<span class="count"><b class="num">${rows.length}</b> shown${ranked ? ' · ranked at ' + hLabel() : ''}</span>`;
  $('board').tHead.innerHTML = '<tr>' + cols.map((c) => `<th class="${c.cls}" data-sort="${c.k}">${c.label}${c0 === c ? `<span class="arrow">${dir > 0 ? '▲' : '▼'}</span>` : ''}</th>`).join('') + '</tr>';
  $('board').tBodies[0].innerHTML = rows.map((r) => (ranked ? `<tr data-slug="${esc(r.slug)}" tabindex="0">` : '<tr>') + cols.map((c) => `<td class="${c.cls}">${c.cell(r)}</td>`).join('') + '</tr>').join('') ||
    `<tr><td colspan="${cols.length}" class="empty">No protocol matches these filters.</td></tr>`;
}

// -- the detail view
function renderDetail() {
  var box = $('detail'), scrim = $('scrim'), r = S.p && B.rows.find((x) => x.slug === S.p);
  if (!r) { box.hidden = true; scrim.hidden = true; box.innerHTML = ''; return; }
  var f = FX[r.slug], p = r.plan, h = +S.h, F0 = RM.shareAt(CORE, f, f.age), F1 = RM.shareAt(CORE, f, f.age + h);
  var notKept = EV.value.filter((s, i) => i && !s.kept).map((s) => RM.TERM_LABEL[s.term]).join(', ');
  var terms = r.terms.map((t) => `<tr><td>${t[0] === 'base' ? 'base (median traded mcap/TVL)' : esc(RM.TERM_LABEL[t[0]])}</td><td class="r">${xk(t[1])}</td></tr>`).join('');
  var cmp = r.comparables.map((s) => FX[s]).map((c) => {
    var i = CORE.T.indexOf(CORE.F.indexOf(c));
    return `<tr><td>${esc(c.p.name)} <span class="muted">${esc(c.p.symbol || '')}${c.cat !== f.cat ? ' · ' + esc(c.cat) : ''}</span></td><td class="r">${usd(c.p.tvl_usd)}</td><td class="r">${usd(c.p.mcap_usd)}</td><td class="r">${(c.p.mcap_usd / c.p.tvl_usd).toFixed(3)}</td><td class="r">${Math.exp(EV.scatter[i][2]).toFixed(3)}</td></tr>`;
  }).join('');
  var tot = { fee: 0, min: 0 };
  p.steps.forEach((st) => { tot.fee += st.fee; tot.min += st.minutes; });
  box.innerHTML =
    `<div class="d-head"><div><h2 id="d-title">${esc(r.name)}${r.tier === 'watchlist' ? ' <span class="wl">WATCHLIST</span>' : ''}</h2>` +
    `<p class="d-meta">Rank #${r.rank} of ${B.rows.length} · ${esc(r.category)} (${r.family} family) · ${r.chains.length} chain${r.chains.length > 1 ? 's' : ''}: ${esc(r.chains.slice(0, 4).join(', '))} · tracked since ${esc(r.listed_at || 'n/a')} · records no token on DefiLlama</p></div>` +
    `<div class="d-kpis">${kpi('TVL', usd(r.tvl_usd))}${kpi('7d', chg(r.change_7d))}${kpi('Odds · ' + hLabel(), pct(r.odds))}` +
    kpi('Implied value', usd(r.implied_value_usd), 'big', `P25–P75 ${band(r, 25)}<br>P10–P90 ${band(r, 10)}`) +
    kpi('Likely rank', r.rank_p10 + '–' + r.rank_p90, '', `top 10 in ${pct(r.top10, 0)}<br>top 25 in ${pct(r.top25, 0)}`) +
    kpi('Verdict', `<span class="pill ${vc(p.verdict)}">${p.verdict}${p.verdict === 'Farm from' ? ' ' + usd(p.breakeven) : ''}</span>`) + `<button class="d-close" id="close" aria-label="Close">Esc ✕</button></div></div>` +
    `<div class="d-body"><div class="d-col"><section><h3>How the value is built</h3>` +
    `<table class="mini"><tbody>${terms}<tr class="sum"><td>= launch multiple (mcap/TVL if a token launches)</td><td class="r">${r.multiple.toFixed(3)}</td></tr></tbody></table>` +
    `<p class="note">Multiple: tested held-out, not kept: ${esc(notKept)}. Odds use ${termList(EV.odds)} (each kept held-out): here ${mo(f.age)}, ${chg(r.change_7d)} in 7 days, ${r.family} family, ${usd(r.tvl_usd)}. In this snapshot, protocols whose TVL is growing record a token later (held-out tests keep this term).</p>` +
    `<div class="eq">${usd(r.tvl_usd)} TVL × ${r.multiple.toFixed(3)} = <b>${usd(r.launch_value_usd)}</b> if it launches<br>` +
    `token odds: peers like it record a token by ${mo(f.age)} in ${pct(F0)} of cases, by +${hLabel()} in ${pct(F1)}<br>` +
    `(${pct(F1)} − ${pct(F0)}) / (1 − ${pct(F0)}) = <b>${pct(r.odds)}</b> within ${hLabel()}<br>` +
    `${usd(r.launch_value_usd)} × ${pct(r.odds)} = <b>${usd(r.implied_value_usd)}</b><br>bands: P25–P75 ${band(r, 25)} · P10–P90 ${band(r, 10)}<br>` +
    `rank #${r.rank}; across ${M.boot} refits of both models: P10–P90 rank <b>${r.rank_p10}–${r.rank_p90}</b>, top 10 in ${pct(r.top10, 0)}, top 25 in ${pct(r.top25, 0)}<br>` +
    `<span class="${BJ[r.slug] && h === M.horizon_days ? (BJ[r.slug].v === r.implied_value_usd ? 'up">✓ equals board.json' : 'down">✗ differs from board.json') : 'muted">board.json is ranked at 12 mo'}</span></div></section>` +
    `<section><h3>Comparable traded protocols</h3><table class="mini"><thead><tr><th>Traded peer</th><th class="r">TVL</th><th class="r">Mcap</th><th class="r">Actual</th><th class="r">Fitted</th></tr></thead><tbody>${cmp}</tbody></table>` +
    `<p class="note">Actual mcap/TVL vs the model's held-out fit for that peer.</p></section></div>` +
    `<div class="d-col"><section><h3>Farm plan · $${p.deposit.toLocaleString('en-US')} ${p.verdict === 'Farm from' ? '(break-even deposit)' : '(your plan)'} · ${esc(p.chain)} at ~${usd(p.fee)} a transaction</h3>` +
    `<div class="psum">${[['Expected reward', usd(p.reward)], ['Fees · ' + p.tx + ' tx', '−' + usd(p.fees)], ['Capital cost', '−' + usd(p.opp)], ['Net', money(p.net)],
      ['Your time', p.hours.toFixed(1) + ' h'], ['Net / hour', money(p.per_hour)], ['Break-even deposit', beText(p), 'be']].map((k) => kpi(k[0], k[1], k[2])).join('')}</div>` +
    (p.verdict === 'Farm' ? '' : `<p class="atplan">At your ${usd(OPT.plan)} plan: net ${money(p.at_plan.net)}, ${money(p.at_plan.per_hour)}/h${p.verdict === 'Skip' ? ` · nothing up to ${usd(M.max_deposit)} pays $${M.farm_per_hour}/h` : ''}</p>`) +
    `<p class="note">Reward = ${usd(r.launch_value_usd)} × ${pct(r.odds)} odds × ${S.share}% to users × ${usd(p.deposit)} / ${usd(r.tvl_usd)} TVL; capital cost ${pct(p.rate, 0)} a year (${r.family} family) for ${h} days. Reward and capital cost grow with the deposit, fees and time do not: from ${beText(p)} net clears $0 and $${M.farm_per_hour}/h.</p>` +
    `<table class="steps"><thead><tr><th>Day</th><th>Step and risk</th><th class="r">Cost</th><th class="r">Time</th></tr></thead><tbody>` +
    p.steps.map((st) => `<tr><td class="num">${st.day}</td><td>${esc(st.action)}<span class="risk">${esc(st.risk)}</span></td><td class="r">${st.fee ? usd(st.fee) : '$0'}</td><td class="r">${st.minutes} min</td></tr>`).join('') +
    `<tr class="sum"><td></td><td>Total over ${h} days</td><td class="r">${usd(tot.fee)}</td><td class="r">${(tot.min / 60).toFixed(1)} h</td></tr></tbody></table></section></div></div>`;
  box.hidden = false; scrim.hidden = false;
  $('close').onclick = closeDetail;
}
function closeDetail() { S.p = ''; writeHash(); renderDetail(); }

// -- evidence
function renderEvidence() {
  var fees = Object.keys(RM.CHAIN_FEE_USD).map((c) => `<span>${esc(c)}<b class="num">$${RM.CHAIN_FEE_USD[c]}</b></span>`).join('');
  $('view-evidence').innerHTML = '<div class="ev">' +
    `<div class="card"><h2>Launch multiple: log(mcap/TVL) on ${EV.traded_n} traded protocols</h2><p>Terms join in a fixed order; one stays only if it lowers the typical held-out miss (median absolute log error, shown as ×k) in both tests. Ridge-shrunk; the intercept is moved so the median miss is zero.</p>` +
    `<p class="note">Walk-forward trains on protocols listed earlier and tests on the next ${M.wf_folds} blocks by listing date, starting at the ${pct(M.wf_start, 0)} mark.</p></div>` +
    `<div class="card"><h2>Token odds: does it record a token? ${EV.odds_n} protocols with a listing date</h2><p>Logistic regression; the base rate is ${pct(EV.base_rate)}. Brier score under the same two tests. Odds within the horizon: (F(age + h) − F(age)) / (1 − F(age)). In this snapshot, protocols whose TVL is growing record a token later (held-out tests keep this term).</p></div>` +
    `<div class="card"><h2>Honest bands and rank stability</h2><p>P25–P75 and P10–P90 bands from a seeded residual bootstrap (${M.boot} refits, seed ${M.seed}): ${pct(EV.coverage, 0)} and ${pct(EV.coverage80, 0)} of held-out traded protocols land inside their own band (aim 50% and 80%). Each refit also refits the odds on resampled protocols and re-ranks the board: the top 10 keeps at least 8 members in ${pct(DEF.top10_stable, 0)} of refits.</p></div>` +
    `<div class="card"><h2>Farm assumptions</h2><p>Reward = launch value × odds × airdrop share × plan / TVL. Costs = the chain's fee × transactions, plus capital cost: 0% a year where the deposit keeps earning its own yield (${RM.EARNING.join(', ')} families), ${pct(M.opp_rate, 0)} otherwise; adjustable above. Break-even deposit: the smallest deposit up to ${usd(M.max_deposit)} with net above $0 and at least $${M.farm_per_hour} per hour of your time. Farm: it is within your plan; Farm from $X: above it; Skip: none.</p><div class="fees">${fees}</div><p class="note">Other chains: $0.25 a transaction. Families group categories by keyword: ${RM.FAMILY_NAMES.join(', ')}.</p></div></div>`;
}

// -- wiring
function render() {
  document.querySelectorAll('#tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === S.tab));
  $('view-radar').hidden = S.tab !== 'radar'; $('view-evidence').hidden = S.tab !== 'evidence';
  renderTop(); syncFilters(); renderBoard(); renderDetail();
}
function set(k, v) { S[k] = v; if (['plan', 'share', 'h', 'opp'].indexOf(k) >= 0) rebuild(); writeHash(); render(); }
readHash(); rebuild(); fillFilters(); renderEvidence();
$('foot').textContent = `Snapshot ${D.as_of} · model ${M.version} · ${D.protocols.length} protocols · DefiLlama's record is not proof: a protocol that records no token may still have one. Implied values are this radar's claim, not make.fun's.`;
$('tabs').onclick = (e) => { var b = e.target.closest('button'); if (b) set('tab', b.dataset.tab); };
$('tiers').onclick = (e) => {
  var b = e.target.closest('button'), v = b && VIEW[b.dataset.view];
  if (v) { S.sort = v[1]; S.dir = v[2]; S.cat = S.chain = ''; set('view', b.dataset.view); } else if (b) set('tier', b.dataset.tier);
};
var f = $('filters');
f.oninput = (e) => { var t = e.target; if (t.name) set(t.name, t.type === 'checkbox' ? (t.checked ? '1' : '') : t.value); };
f.onsubmit = (e) => e.preventDefault();
$('reset').onclick = () => { Object.keys(DEFAULTS).forEach((k) => { if (k !== 'tab') S[k] = DEFAULTS[k]; }); rebuild(); writeHash(); render(); };
$('board').tHead.onclick = (e) => { var th = e.target.closest('th'); if (!th) return; if (S.sort === th.dataset.sort) S.dir = String(-S.dir); else { S.sort = th.dataset.sort; S.dir = th.dataset.sort === 'n' || th.dataset.sort === 'k' ? '1' : '-1'; } writeHash(); renderBoard(); };
var open = (e) => { var tr = e.target.closest('tr[data-slug]'); if (tr) set('p', tr.dataset.slug); };
$('board').tBodies[0].onclick = open;
$('board').tBodies[0].onkeydown = (e) => { if (e.key === 'Enter') open(e); };
$('scrim').onclick = closeDetail;
document.onkeydown = (e) => { if (e.key === 'Escape' && S.p) closeDetail(); };
window.onhashchange = () => { readHash(); rebuild(); render(); };
render();
})();
