// Synchronisierung (PC + iPhone) und Offline-Speicher fürs iPhone
(() => {
const web = location.hostname !== '127.0.0.1';
const echt = window.fetch.bind(window);
const lese = (k, d) => JSON.parse(localStorage.getItem(k) || 'null') ?? d;
const merke = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const antwort = (o, status = 200) => new Response(JSON.stringify(o), { status });
const leer = () => ({ days: {}, settings: {} });

function mische(l = {}, r = {}, b = {}) {  // hier geändert -> hier gewinnt, sonst Online-Stand
  const out = {};
  for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) {
    const v = JSON.stringify(l[k]) !== JSON.stringify(b[k]) ? l[k] : r[k];
    if (v !== undefined) out[k] = v;
  }
  return out;
}
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const txt = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));

async function speichereLokal(d) {
  if (web) return merke('dp-daten', d);
  const r = await echt('/daten', { method: 'POST', headers: { 'X-App': 'dienstplan' }, body: JSON.stringify(d) });
  if (!r.ok) throw Error('PC-Speicher ' + r.status);
}
let laeuft = false, nochmal = false;
const status = t => { const e = document.querySelector('#sync'); if (e) e.textContent = t; };
async function sync() {
  const c = lese('dp-sync');
  if (!c || typeof D === 'undefined' || !D) return;
  if (laeuft) { nochmal = true; return; }
  laeuft = true;
  try {
    const kopf = { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json' };
    const repo = 'https://api.github.com/repos/' + c.repo, url = repo + '/contents/daten.json';
    const g = await echt(url, { headers: kopf, cache: 'no-store' });
    let fern = leer(), sha;
    if (g.ok) { const j = await g.json(); sha = j.sha; fern = JSON.parse(txt(j.content)); }
    else if (g.status !== 404 || !(await echt(repo, { headers: kopf })).ok) throw Error('GitHub ' + g.status);
    if (!web && sha && !lese('dp-basis')) {  // erster Abgleich am PC: bei Unterschieden gilt der Handy-Stand
      D.days = { ...D.days, ...fern.days };
      D.settings = { ...D.settings, ...fern.settings };
    }
    const basis = lese('dp-basis', leer());
    const { key, ...einst } = D.settings;  // API-Schlüssel bleibt auf dem Gerät
    const neu = {
      days: mische(D.days, fern.days, Object.keys(D.days).length ? basis.days : {}),
      settings: mische(einst, fern.settings, basis.settings)
    };
    D = { days: neu.days, settings: key === undefined ? { ...neu.settings } : { ...neu.settings, key } };
    zeige();
    await speichereLokal(D);
    if (!sha || JSON.stringify(neu) !== JSON.stringify({ days: fern.days, settings: fern.settings })) {
      const p = await echt(url, { method: 'PUT', headers: kopf, body: JSON.stringify({ message: 'Sync', content: b64(JSON.stringify(neu)), sha }) });
      if (!p.ok) throw Error('GitHub ' + p.status);
    }
    merke('dp-basis', neu);
    status('✓ Synchron ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }));
  } catch (e) {
    status(navigator.onLine ? 'Sync-Fehler: ' + e.message : 'Offline – wird später synchronisiert');
  } finally {
    laeuft = false;
    if (nochmal) { nochmal = false; sync(); }
  }
}

async function erkennen(a) {
  const frage = `Das ist ein Foto eines Dienstplans. Lies nur die Zeilen von '${a.name || 'der einzigen Person'}'. Falls Monat/Jahr fehlen, nimm ${a.monat}. Antworte nur mit einem JSON-Array: [{"datum":"JJJJ-MM-TT","von":"HH:MM","bis":"HH:MM","pause":0,"status":"arbeit|frei|urlaub|krank"}]. pause in Minuten. Nichts erfinden; Unlesbares als leeren Text. Ist die Person nicht eindeutig, antworte [].`;
  const r = await echt('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': a.key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: 'claude-sonnet-5-6', max_tokens: 8000, messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: a.typ, data: a.bild } }, { type: 'text', text: frage }] }] })
  });
  if (!r.ok) return antwort({ fehler: 'KI-Dienst: ' + r.status }, 502);
  const t = (await r.json()).content.map(x => x.text || '').join('');
  return antwort(JSON.parse(t.slice(t.indexOf('['), t.lastIndexOf(']') + 1)));
}

window.fetch = async (u, o = {}) => {
  if (u === '/daten' && o.method !== 'POST') {
    const r = web ? antwort(lese('dp-daten', leer())) : await echt(u, o);
    if (r.ok) setTimeout(sync, 500);
    return r;
  }
  if (u === '/daten') {
    let r;
    if (web) { merke('dp-daten', JSON.parse(o.body)); r = antwort({ ok: true }); } else r = await echt(u, o);
    if (r.ok) setTimeout(sync, 300);
    return r;
  }
  if (web && u === '/erkennen') return erkennen(JSON.parse(o.body));
  return echt(u, o);
};

addEventListener('DOMContentLoaded', () => {
  const b = document.createElement('button');
  b.textContent = '🔄 Sync';
  document.querySelector('header').append(b);
  document.querySelector('#msg').insertAdjacentHTML('beforebegin', '<small id="sync"></small>');
  b.onclick = () => {
    const c = lese('dp-sync', {});
    dlg(`<h2>Synchronisierung</h2><label>GitHub-Datenablage (name/dienstplan-daten) <input id="sr" autocapitalize="off" autocorrect="off" value="${esc(c.repo)}"></label>
<label>Zugriffsschlüssel <input type="password" id="st2" value="${esc(c.token)}"></label>
<div class="z"><button class="p" id="sok">Speichern und synchronisieren</button><button id="sx">Schließen</button></div>`);
    document.querySelector('#d').oninput = null;
    document.querySelector('#sok').onclick = () => {
      const neu = { repo: document.querySelector('#sr').value.trim(), token: document.querySelector('#st2').value.trim() };
      if (neu.repo !== c.repo) localStorage.removeItem('dp-basis');
      merke('dp-sync', neu); document.querySelector('#d').close(); sync();
    };
    document.querySelector('#sx').onclick = () => document.querySelector('#d').close();
  };
  if (web) {
    new MutationObserver(() => document.querySelector('#aus')?.remove()).observe(document.querySelector('#d'), { childList: true });
    navigator.serviceWorker?.register('sw.js');
    navigator.storage?.persist?.();
  }
});
addEventListener('online', sync);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
setInterval(() => { if (!document.hidden) sync(); }, 60000);
})();
