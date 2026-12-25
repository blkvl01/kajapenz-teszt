(()=>{"use strict";
// Minden számítás egy helyen. Ugyanez fut az építéskor, a böngészőben és a tesztekben.
// A termék mezői: [azonosító, név, csomag, mód, ár, rendes ár, kártyás ár vagy 0, elérhetőség %]
// mód: 0 = pontos csomag, 1 = kimért (kilóár), 2 = a súlyt vagy a darabot becsüljük
const FOK = [1, 2, 3, 4, 6, 8];
const NEK = { Aldi: 'Az Aldinak', Auchan: 'Az Auchannak', Lidl: 'A Lidlnek', Penny: 'A Pennynek', Spar: 'A Sparnak', Tesco: 'A Tescónak' };
const HOL = { Aldi: 'az Aldiban', Auchan: 'az Auchanban', Lidl: 'a Lidlben', Penny: 'a Pennyben', Spar: 'a Sparban', Tesco: 'a Tescóban' };

const kerek = (x) => Math.round(x * 1e6) / 1e6;
const egesz = (me) => me === 'db' || me === 'fej'; // ezekből nem lehet felet venni
// Kimért árunál 5 dekára kerekítünk felfelé, ennél pontosabban a pultnál sem mérik ki. Csomagból egész kell.
const kimert = (q) => Math.ceil(q * 20 - 1e-6) / 20;
const darab = (t, q) => (t[3] === 1 ? kimert(q) : Math.ceil(q / t[2] - 1e-9));
const egysegar = (t, kartya) => (kartya && t[6] ? t[6] : t[4]);
const ar = (t, q, kartya) => Math.round(darab(t, q) * egysegar(t, kartya));
const rendes = (t, q) => Math.round(darab(t, q) * t[5]);

// Mennyi kell nyersen, csomag és darab kerekítése nélkül. A nem kért hozzávalók kimaradnak.
function nyers(receptek, fo, nem = []) {
  const o = {};
  for (const r of receptek) for (const [k, q] of Object.entries(r.h)) if (!nem.includes(k)) o[k] = kerek((o[k] || 0) + (q * fo) / 4);
  return o;
}
// Mindig ugyanaz a sorrend, a darabosakat felfelé kerekítjük. Csak a legvégén szabad: két fél fej fokhagyma egy fej.
const kerekit = (A, o) => Object.fromEntries(Object.keys(A.hozzavalok).filter((k) => o[k] > 0).map((k) => [k, egesz(A.hozzavalok[k].me) ? Math.ceil(o[k] - 1e-6) : o[k]]));
const igeny = (A, receptek, fo, nem = []) => kerekit(A, nyers(receptek, fo, nem));

// Egy étel teljes szükséglete a mellé kért dolgokkal együtt
function etelnyers(A, id, fo, nem = [], melle = []) {
  const r = A.receptek.find((x) => x.id === id);
  return nyers([r, { h: Object.fromEntries(melle.map((k) => [k, A.extrak[k]])) }], fo, nem);
}

const olcso = (A, k, b, q, kartya) => A.termek[k][b].reduce((m, t) => (!m || ar(t, q, kartya) < ar(m, q, kartya) ? t : m), null);

// Ami a polcon áll, és amennyi egy koppintásra bekerül belőle: csomagból egy, kimértből egy adag.
// Addig keres, amíg ugyanazt a terméket nem kapja, amelyiket ennyihez a kosár is választana, így a polcon és a szalagon ugyanaz az ár áll.
function polcon(A, k, boltok, kartya) {
  const adag = A.hozzavalok[k].adag; let q = adag, jo = null;
  for (let i = 0; i < 6; i++) {
    const uj = boltok.map((b) => ({ b, t: olcso(A, k, b, q, kartya) })).filter((x) => x.t).sort((x, y) => ar(x.t, q, kartya) - ar(y.t, q, kartya))[0];
    if (!uj || uj.t === jo?.t) break;
    q = uj.t[3] === 1 ? adag : uj.t[2]; jo = { ...uj, q };
  }
  return jo;
}

// Egy bolt kosara. csere: { 'hozzávaló.Bolt': termékazonosító }; megvan: ami otthon van, azt nem fizetjük.
// ossz: a pénztárnál fizetendő; akcio: ennyivel lenne több akció nélkül.
function kosar(A, kell, b, { kartya = false, csere = {}, megvan = [] } = {}) {
  const tetelek = [], hianyzik = [];
  let ossz = 0, akcio = 0;
  for (const [k, q] of Object.entries(kell)) {
    const kert = csere[k + '.' + A.boltok[b]], t = (kert && A.termek[k][b].find((x) => x[0] === kert)) || olcso(A, k, b, q, kartya), kesz = megvan.includes(k);
    if (!t) { tetelek.push({ k, q, t: null, kesz }); if (!kesz) hianyzik.push(k); continue; }
    const x = ar(t, q, kartya), r = Math.max(rendes(t, q), x);
    tetelek.push({ k, q, t, ar: x, rendes: r, kesz });
    if (!kesz) { ossz += x; akcio += r - x; }
  }
  return { b, tetelek, hianyzik, ossz, akcio };
}

const adagAr = (x, adag) => Math.round(x.ossz / adag);
const kosarak = (A, kell, beall = {}, ki = []) => A.boltok.map((s, b) => kosar(A, kell, b, beall)).filter((x) => !ki.includes(A.boltok[x.b]));

// Hiányos kosár sosem előzhet meg teljeset, mert az ára nem összehasonlítható.
function rangsor(l, rang = 'olcso') {
  return [...l].sort((x, y) => x.hianyzik.length - y.hianyzik.length || (rang === 'akcio' ? y.akcio - x.akcio : 0) || x.ossz - y.ossz || x.b - y.b);
}

// Melyik második boltban lehetne a legtöbbet spórolni legfeljebb három dologgal?
function masodik(A, fo, beall = {}) {
  let jo = null;
  A.boltok.forEach((s, b) => {
    if (b === fo.b) return;
    const l = fo.tetelek.filter((x) => x.t && !x.kesz).map((x) => { const t = olcso(A, x.k, b, x.q, beall.kartya); return { k: x.k, nyer: t ? x.ar - ar(t, x.q, beall.kartya) : 0 }; }).filter((x) => x.nyer > 0).sort((x, y) => y.nyer - x.nyer).slice(0, 3);
    const nyer = l.reduce((a, x) => a + x.nyer, 0);
    if (nyer && (!jo || nyer > jo.nyer)) jo = { b, nyer, mit: l.map((x) => x.k) };
  });
  return jo;
}

// Egy termék mért pontjai: [[nap, ár], ...]. A változások listájából állítjuk vissza, a null napok kimaradnak.
function pontok(napok, l) {
  const ki = [];
  if (l?.length) for (let i = l[0][0], j = 0; i < napok.length; i++) {
    while (j + 1 < l.length && l[j + 1][0] <= i) j++;
    if (l[j][1] !== null) ki.push([napok[i], l[j][1]]);
  }
  return ki;
}

// Olcsó hét: mindig azt a vacsorát vesszük hozzá, amelyikkel a közös kosár a legkevesebbet nő.
// Így a megbontott csomagok maradéka is beszámít. Egy fő hozzávaló csak egyszer, tészta és krumpli legfeljebb kétszer.
function het(A, { fo = 4, nap = 5, perc = 0, nem = [], kartya = false, ki = [], alk = 'hetkoznap', megvan = [] } = {}) {
  const valaszt = [], KORET = [['teszta', 'spagetti'], ['burgonya']];
  const jelolt = A.receptek.filter((r) => r.alk.includes(alk) && (!perc || r.perc <= perc) && !r.kell.some((k) => nem.includes(k)));
  while (valaszt.length < nap) {
    let jo = null;
    for (const r of jelolt) {
      if (valaszt.includes(r) || valaszt.some((v) => v.fo === r.fo)) continue;
      if (KORET.some((l) => l.some((k) => r.h[k]) && valaszt.filter((v) => l.some((k) => v.h[k])).length >= 2)) continue;
      const elso = rangsor(kosarak(A, igeny(A, [...valaszt, r], fo, nem), { kartya, megvan }, ki))[0];
      if (elso && (!jo || elso.hianyzik.length < jo.h || (elso.hianyzik.length === jo.h && elso.ossz < jo.o))) jo = { r, o: elso.ossz, h: elso.hianyzik.length };
    }
    if (!jo) break;
    valaszt.push(jo.r);
  }
  return valaszt;
}

// A mai akciók, és ami főzhető belőlük. Csak az számít, amelyik a saját boltjában is a legolcsóbb: a drága márka leszállítva is drága maradhat.
// mashol: ha ugyanennyi egy másik láncban akció nélkül is kevesebb. Ezt a kártya kiírja, és az ilyen hátrébb kerül. q: ott ennyit kell megvenni hozzá, mert más a csomag.
function akciok(A, min = 5) {
  const ki = [], egyseg = (x) => x[4] / x[2];
  for (const [k, boltok] of Object.entries(A.termek)) boltok.forEach((l, b) => {
    const alja = Math.min(...l.map(egyseg)), t = l.filter((x) => x[5] > x[4] && egyseg(x) <= alja * 1.0001).sort((p, q) => q[5] / q[4] - p[5] / p[4])[0], szaz = t ? Math.round(100 - (100 * t[4]) / t[5]) : 0;
    if (szaz < min) return;
    const mas = A.boltok.map((_, i) => ({ b: i, t: i === b ? null : olcso(A, k, i, t[2]) })).filter((x) => x.t).map((x) => ({ b: x.b, ar: ar(x.t, t[2]), q: kerek(darab(x.t, t[2]) * (x.t[3] === 1 ? 1 : x.t[2])), kb: x.t[3] === 2 })).sort((x, y) => x.ar - y.ar)[0];
    ki.push({ k, b, t, szaz, mashol: mas && mas.ar < ar(t, t[2]) ? mas : null, etelek: A.receptek.filter((r) => r.h[k]).sort((x, y) => (y.fo === k) - (x.fo === k) || y.kell.includes(k) - x.kell.includes(k) || !!y.foto - !!x.foto) });
  });
  return ki.sort((x, y) => !!x.mashol - !!y.mashol || y.szaz - x.szaz || x.b - y.b);
}

// A közös kosár: et = [[recept, fő, [ami nem kellett bele], [amit mellé kértek]]] (az utolsó elhagyható), db = { hozzávaló: nyers mennyiség }.
const MAXDB = { kg: 30, l: 30, db: 200, fej: 200 };
function hozzatesz(A, db, o, elojel = 1) {
  const ki = { ...db };
  for (const [k, q] of Object.entries(o)) { const n = kerek((ki[k] || 0) + elojel * q); if (n > 1e-4) ki[k] = Math.min(MAXDB[A.hozzavalok[k].me], n); else delete ki[k]; }
  return ki;
}
// Ennyi kell nyersen a kosárba tett ételekhez összesen
const etelekhez = (A, et) => et.reduce((o, x) => { for (const [k, q] of Object.entries(etelnyers(A, ...x))) o[k] = kerek((o[k] || 0) + q); return o; }, {});
function kiveszEtel(A, { et, db }, id) {
  const x = et.find((y) => y[0] === id);
  if (!x) return { et, db };
  const marad = et.filter((y) => y !== x), ki = hozzatesz(A, db, etelnyers(A, ...x), -1);
  // Ha közben kézzel levettek belőle, a kivonás a többi étel hozzávalójába is belevágna: annyi marad, amennyi azoknak kell
  for (const [k, kell] of Object.entries(etelekhez(A, marad))) if (db[k] && (ki[k] || 0) < kell) ki[k] = Math.min(db[k], kell);
  return { et: marad, db: ki };
}
function beteszEtel(A, kos, id, fo, nem = [], melle = []) { // ugyanaz az étel nem kerül be kétszer: az új létszám felülírja a régit
  const { et, db } = kiveszEtel(A, kos, id);
  return { et: [...et, [id, fo, nem, ...(melle.length ? [melle] : [])]], db: hozzatesz(A, db, etelnyers(A, id, fo, nem, melle)) };
}

// A heti menü egyben cserélődik: ami egy korábbi tervből került be, és már nincs a héten, az a hozzávalóival együtt kikerül.
// het = [[recept]] vagy ugyanaz, mint et-ben: az utóbbit a látogató már külön betette, a hét végén ez a saját változata áll vissza.
function beteszHet(A, kos, ids, fo) {
  const regi = kos.het || []; let k = { et: kos.et, db: kos.db };
  for (const [id, ...sajat] of regi) if (!ids.includes(id)) k = sajat.length ? beteszEtel(A, k, id, ...sajat) : kiveszEtel(A, k, id);
  for (const id of ids) k = beteszEtel(A, k, id, fo);
  return { ...k, het: ids.map((id) => regi.find((x) => x[0] === id) || kos.et.find((x) => x[0] === id) || [id]) };
}

// Kiírás
const ft = (n) => String(Math.round(n)).replace(/(\d{2,3})(\d{3})$/, '$1\u00a0$2') + '\u00a0Ft';
const tizedes = (x) => String(Math.round(x * 100) / 100).replace('.', ',');
function mertek(x, me, becsult) {
  const elo = becsult ? 'kb.\u00a0' : '', e = Math.round(x * 1000);
  if (egesz(me)) return elo + tizedes(x) + '\u00a0' + me;
  if (e >= 1000) return elo + tizedes(x) + '\u00a0' + me;
  return elo + (me === 'l' ? (e % 50 ? e + '\u00a0ml' : tizedes(e / 100) + '\u00a0dl') : e < 10 ? e + '\u00a0g' : Math.round(e / 10) + '\u00a0dkg');
}
// A csomagon grammban és milliliterben áll a méret, ezért mi is úgy írjuk; dekában csak azt, amit kimérnek vagy amennyi kell.
const csomagolva = (x, me, becsult) => (egesz(me) || x >= 1 ? mertek(x, me, becsult) : `${becsult ? 'kb.\u00a0' : ''}${Math.round(x * 1000)}\u00a0${me === 'l' ? 'ml' : 'g'}`);
// Amennyi a recepthez kell. A fokhagymát fejre árulják, de gerezdre főzünk vele.
const amennyi = (h, q, nyersen) => (h.gerezd ? `${Math.ceil(nyersen * h.gerezd - 1e-6)}\u00a0gerezd` : mertek(q, h.me));
// Ami a polcon a termék alatt áll: ár, mire szól, és ha akciós, mennyi volt
function polcar(t, me, kartya) {
  const uj = egysegar(t, kartya), szaz = Math.round(100 - (100 * uj) / t[5]), kb = t[3] === 2;
  return { uj, regi: szaz > 0 ? t[5] : 0, szaz: Math.max(0, szaz), egys: t[3] === 1 ? '/' + me : kb && t[2] === 1 ? '/' + me : '', kb: kb && t[2] === 1, csomag: t[3] === 1 || (kb && t[2] === 1) ? '' : csomagolva(t[2], me, kb), kartyas: !!(kartya && t[6]) };
}
// Amennyit ebből veszünk: kimértnél súly, több csomagnál darabszám, egyetlen csomagnál semmi
function mennyit(t, q, me) {
  const n = darab(t, q);
  return t[3] === 1 ? mertek(n, me) : n > 1 ? `${n}\u00a0${egesz(me) && t[2] === 1 ? me : 'csomag'}` : '';
}
// Ugyanez a bevásárlólistára: ott az egyetlen csomagnál is kell, mekkorát kell levenni
const vetel = (t, q, me) => mennyit(t, q, me) || polcar(t, me).csomag || '1\u00a0' + me;
// Egy koppintás a polcon vagy a szalagon: egy csomaggal több vagy kevesebb, kimértnél egy adaggal.
// A nyers mennyiség változik egy csomagnyival, nem a felkerekített: ha később az étel kikerül, pontosan a kézzel hozzátett csomag marad.
function leptet(h, t, q, irany) {
  const max = MAXDB[h.me] ?? Infinity; // ennél többet a cím sem fogad el, újratöltéskor elveszne
  if (!t || t[3] === 1) { const n = kerek(q + irany * h.adag); return n > h.adag * 0.05 ? Math.min(max, n) : 0; }
  return kerek(Math.min(max, Math.max(0, q + irany * t[2])));
}
// Levétel: a plusz visszafelé. Nagyobb mennyiségnél a program magától másik kiszerelésre válthat, ezért nem elég a mostani csomagot levonni:
// ha a mennyiség koppintásokkal állt össze (a polcról indulva vagy arról, amennyi az ételekhez kell), ugyanazon az úton lépünk vissza,
// különben oda, ahonnan egy plusz ide hozna.
function levesz(A, k, b, t, q, { kartya, csere = {}, et = [] } = {}) {
  const h = A.hozzavalok[k], l = A.termek[k][b], n = leptet(h, t, q, -1); if (!t) return n;
  const sajat = l.find((x) => x[0] === csere[k + '.' + A.boltok[b]]), kapja = (m) => sajat || olcso(A, k, b, egesz(h.me) ? Math.ceil(m - 1e-6) : m, kartya);
  const etelhez = etelekhez(A, et)[k]; let m = etelhez || polcon(A, k, [b], kartya).q, elozo = 0;
  for (let i = 0; m < q - 1e-6 && i < 300; i++) { elozo = m; m = leptet(h, kapja(m), m, 1); }
  if (Math.abs(m - q) < 1e-6 && (elozo || !etelhez)) return elozo;
  if (t[3] === 1 || (n && kapja(n) === t)) return n;
  return Math.max(0, ...l.map((x) => [x, leptet(h, x, q, -1)]).filter(([x, p]) => p && kapja(p) === x).map(([, p]) => p)) || n;
}
// Mennyivel lesz kevesebb a szalagon egy koppintás után
const kevesebb = (h, t) => (t && t[3] !== 1 ? (egesz(h.me) && t[2] === 1 ? 'eggyel' : 'egy csomaggal') : mertek(h.adag, h.me).replace(/\u00a0(\D+)$/, (_, m) => `\u00a0${m}${m === 'fej' ? 'jel' : m === 'db' ? '-bal' : m.endsWith('l') ? '-rel' : '-mal'}`)) + ' kevesebb';
// az 1, az 5, az 50, az 1000, de a 10, a 12, a 100
const azaz = (n) => (/^5|^1$|^1\d{3}$/.test(n) ? 'az' : 'a');
const hova = (bolt) => HOL[bolt].replace(/^az? /, '').replace(/ban$/, 'ra').replace(/ben$/, 're');
const nevelo = (s) => (/^[aáeéiíoóöőuúüű]/i.test(s) ? 'az ' : 'a ') + s;
const HONAP = ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'];
const datum = (s, evvel = true) => { const [e, h, n] = s.split('-').map(Number); return (evvel ? e + '. ' : '') + HONAP[h - 1] + '\u00a0' + n + '.'; };
const felsorol = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' és ' + l.at(-1) : l[0] || '');

// Egy betett étel lenyomata: ha a receptjét vagy a mellé kért dolog adagját azóta átírtuk, már nem tudjuk, miből mennyi az övé
const REGI = '3215a1'; // 2026 decemberéig egyetlen közös lenyomat volt az összes receptre. Ha egy akkori receptet átírunk, ez a sor törlendő
const lenyomat = (A, [id, , , melle = []]) => { let n = 0; for (const c of JSON.stringify([A.receptek.find((r) => r.id === id)?.h, melle.map((k) => [k, A.extrak[k]])])) n = (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0; return n.toString(16); };
// Az állapot a címsorban utazik, ettől megosztható. Amit nem ismerünk fel, azt kihagyjuk.
function cimbol(A, hash) {
  const p = new URLSearchParams(String(hash).replace(/^#/, '')), lista = (n) => (p.get(n) || '').split(',').filter(Boolean), van = (k) => Object.hasOwn(A.hozzavalok, k), ki = {};
  const fo = Number(p.get('fo')); if (FOK.includes(fo)) ki.fo = fo;
  // vart: a látogató boltja, aminek ma nincs ára. Addig máshol számolunk, de ha újra van ára, a kosár visszakerül oda.
  const kert = p.get('vart') || p.get('bolt'), bolt = [kert, p.get('bolt')].find((b) => A.boltok.includes(b)); if (bolt) ki.bolt = bolt;
  if (p.has('kartya')) ki.kartya = p.get('kartya') === '1';
  if (p.has('megvan')) ki.megvan = lista('megvan').filter(van);
  if (p.has('nem')) ki.nem = lista('nem').filter(van);
  if (p.has('melle')) ki.melle = lista('melle').filter((k) => Object.hasOwn(A.extrak, k));
  const cs = lista('csere').map((x) => x.split('.')).filter(([k, b, id]) => van(k) && A.termek[k][A.boltok.indexOf(b)]?.some((t) => t[0] === id));
  if (cs.length) ki.csere = Object.fromEntries(cs.map(([k, b, id]) => [k + '.' + b, id]));
  if (p.has('nap')) { const l = p.get('nap').split(',').slice(0, 7).map((id, i, l) => (A.receptek.some((r) => r.id === id) && l.indexOf(id) === i ? id : null)); while (l.length < 7) l.push(null); if (l.some(Boolean) || p.get('nap') === '-,-,-,-,-,-,-') ki.nap = l; }
  const db = lista('k').map((x) => x.split(':')).filter(([k, n]) => van(k) && +n > 0 && +n <= MAXDB[A.hozzavalok[k].me]);
  if (db.length) ki.db = Object.fromEntries(db.map(([k, n]) => [k, kerek(+n)]));
  if (ki.db && bolt !== kert && Object.hasOwn(HOL, kert)) ki.vart = kert;
  const etel_ = ([id, f, n, m]) => { const jo = A.receptek.find((r) => r.id === id).melle, melle = (m || '').split('.').filter((k) => jo.includes(k)); return [id, +f, (n || '').split('.').filter(van), ...(melle.length ? [melle] : [])]; };
  // r: ételenként egy lenyomat. Amelyiknek a receptje azóta más, annak az árui megmaradnak, de már nem az ételhez kötve.
  const r = p.get('r') || '', rl = r.split('.');
  if (ki.db && p.has('et')) { const et = lista('et').map((x, i) => [x.split(':'), rl[i]]).filter(([[id, f]], i, l) => A.receptek.some((x) => x.id === id) && FOK.includes(+f) && l.findIndex((y) => y[0][0] === id) === i).map(([x, m]) => [etel_(x), m]).filter(([x, m]) => r === REGI || lenyomat(A, x) === m).map(([x]) => x); if (et.length) ki.et = et; }
  if (ki.et && p.has('het')) ki.het = lista('het').map((x) => x.split(':')).filter(([id]) => ki.et.some((x) => x[0] === id)).map((x) => (FOK.includes(+x[1]) ? etel_(x) : [x[0]]));
  if (p.has('kocsi')) ki.kocsi = lista('kocsi').filter(van);
  if (p.get('lista') === '1') ki.lista = true;
  return ki;
}
function cimbe(s) {
  const p = [];
  if (s.nap) p.push('nap=' + s.nap.map((x) => x || '-').join(','));
  if (s.db) p.push('k=' + Object.entries(s.db).map(([k, n]) => k + ':' + n).join(','));
  const etel_ = ([id, f, n, m]) => id + (f ? ':' + f : '') + (n?.length || m ? ':' + n.join('.') : '') + (m ? ':' + m.join('.') : '');
  if (s.et?.length) p.push('et=' + s.et.map(etel_).join(','), ...(s.rv ? ['r=' + s.rv.join('.')] : []));
  const heti_ = (s.het || []).filter(([id]) => s.et?.some((x) => x[0] === id)); if (heti_.length) p.push('het=' + heti_.map(etel_).join(','));
  if (s.fo && !s.db) p.push('fo=' + s.fo);
  if (s.bolt) p.push('bolt=' + s.bolt);
  if (s.vart) p.push('vart=' + s.vart);
  if (s.kartya !== undefined) p.push('kartya=' + (s.kartya ? 1 : 0)); // a kikapcsolt is kell, különben a címzett saját beállítása érvényesülne
  if (s.nem?.length) p.push('nem=' + s.nem.join(','));
  if (s.melle?.length) p.push('melle=' + s.melle.join(','));
  if (s.megvan?.length) p.push('megvan=' + s.megvan.join(','));
  if (s.kocsi?.length) p.push('kocsi=' + s.kocsi.join(','));
  if (s.lista) p.push('lista=1');
  const cs = Object.entries(s.csere || {});
  if (cs.length) p.push('csere=' + cs.map(([k, id]) => k + '.' + id).join(','));
  return p.join('&');
}

const { jelenet, kisrajz } = (() => {
// Az elkészítés képei. Minden lépés ugyanazon a konyhapulton történik: edények, szerszámok és a recept saját hozzávalói, az utolsó képen már a terített asztal.
// Az eszközök nullpontja alul középen van, a pult a 0 magasság. Az .mz- osztályok mozdulnak, amikor a kép a látótérbe ér.
const O = (x, y, b, fok = 0, cl = '') => `<g transform="translate(${x} ${y})${fok ? ` rotate(${fok})` : ''}"${cl ? ` class="${cl}"` : ''}>${b}</g>`;
const p = (c, d, t = '') => `<path class="${c}" d="${d}"${t}/>`, v = (c, w, d, t = '') => `<path class="ko ${c}" stroke-width="${w}" d="${d}"${t}/>`, el = (c, x, y, rx, ry = rx, t = '') => `<ellipse class="${c}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"${t}/>`, te = (c, x, y, w, h, r = 0) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}"${r ? ` rx="${r}"` : ''}/>`;
const mz = (nev, b, t = '') => `<g class="mz-${nev}"${t}>${b}</g>`;
const pottyok = (l, r = 3.2) => l.map(([x, y]) => el('rv', x, y, r)).join('');

/* ---------- Edények ---------- */
const tal = (benne = '', elol = '') => el('acs', 0, -62, 66, 9) + benne + p('rv', 'M-66-62c0 34 20 56 42 60h48c22-4 42-26 42-60 0 5-29.500 9-66 9s-66-4-66-9z') + p('rva', 'M66-62c0 34-20 56-42 60H4C30-10 42-32 43-55c14-1.700 23-4 23-7z') + v('krn', 2.5, 'M-61-43c16 5 38 7.500 61 7.500S45-38 61-43') + v('kha', 1.5, 'M-58-37c16 5 36 7 58 7s42-2 58-7') + te('rva', -26, -4, 52, 4, 1) + elol;
const DOMB = 'M-60-62c8-24 32-36 60-36s52 12 60 36c-9 5-32 8-60 8s-51-3-60-8z', LAPOS = 'M-61-63c12-12 34-16 61-16s49 4 61 16c-9 5-33 8.500-61 8.500S-52-58-61-63z';
// Pöttyös zománclábas, elöl kivágva, hogy látszódjon, mi történik benne
const labas = (benne = '') => te('rc', -60, -72, 120, 68, 8) + benne + p('rp', 'M-66-76h22v60c0 5 3 8 8 8h72c5 0 8-3 8-8v-60h22v64c0 8-5 12-12 12h-108c-7 0-12-4-12-12z') + p('rpa', 'M44-76h22v64c0 8-5 12-12 12h-108c-3 0-5-.6-7-2h88c9 0 17-5 17-14z') + pottyok([[-56, -62], [-56, -40], [-56, -18], [55, -51], [55, -29], [-36, -4.500], [-14, -4.500], [8, -4.500], [30, -4.500]], 2.8) + te('rv', -69, -80, 138, 7, 3.5) + te('rva', 30, -80, 39, 7, 3.5) + v('kpa', 7, 'M-69-60c-14-2-14 18 0 16M69-60c14-2 14 18 0 16');
const fedo = () => p('rp', 'M-66 0c3-19 30-27 66-27S63-19 66 0z') + p('rpa', 'M24-25C48-21 64-13 66 0H38c0-11-4-19-14-25z') + pottyok([[-36, -9], [-14, -16], [10, -10]], 2.8) + te('rv', -69, -3, 138, 6, 3) + te('rc', -9, -37, 18, 11, 4);
const serpenyo = (benne = '') => benne + p('acs', 'M-62-22H62L52-4c-1.500 3-4 4-7 4h-90c-3 0-5.500-1-7-4z') + p('rc', 'M30-22h32L52-4c-1.500 3-4 4-7 4H8c13-3 20-11 22-22z') + v('kaca', 3, 'M-61-22H61') + p('fas', 'M60-22l40-8c6-1 8 9 2 10l-44 7z') + p('faa', 'M60-22l40-8c3-.6 5 1 5.500 3L62-17z');
const tuzhely = (lang = 1) => (lang ? [-36, -18, 0, 18, 36].map((x, i) => O(x, -7, mz('lang', p('rn', 'M1-15C8-9 8 0 0 0S-8-7-3-10c0 2 1 3 2 3 2 0 3-4 2-8z') + p('rsf', 'M0-8C4-4 4 0 0 0S-3.500-4 0-8z')), i % 2 ? 5 : -5)).join('') : '') + te('acs', -58, -22, 116, 4, 2) + p('acs', 'M-52-20h5v14h-5zM47-20h5v14h-5z') + te('rc', -64, -8, 128, 8, 3) + te('acs', -64, -8, 128, 2.5, 1);
const deszka = (w = 150) => p('fa', `M${16 - w / 2}-30h${w - 32}l16 20H${-w / 2}z`) + te('faa', -w / 2, -10, w, 10, 2) + v('kfaa', 1.5, `M${26 - w / 2}-24h${w * 0.4}M${22 - w / 2}-16h${w * 0.66}M${w * 0.08}-26h${w * 0.26}`);
const tepsi = (benne = '', w = 176) => p('acs', `M${-w / 2}-34H${w / 2}L${w / 2 - 9} 0H${9 - w / 2}z`) + benne + p('aca', `M${-w / 2 - 6}-37h14l7 31h${w - 30}l7-31h14l-9 37H${3 - w / 2}z`) + p('ac', `M${-w / 2 - 6}-37h14l1.500 5H${-w / 2 - 5}zM${w / 2 - 8}-37h14l-1 5h-14.500z`);
// Sütő kémlelőablakkal: a kijelzőn a hőfok
const suto = (fok, benne = '') => te('rv', -92, -158, 184, 158, 8) + p('rva', 'M66-158h18c5 0 8 3 8 8V-8c0 5-3 8-8 8H66z') + te('rva', -92, -132, 184, 3) + [-74, -54, 56, 76].map((x) => el('ac', x, -145, 7.5) + v('kacs', 2.5, `M${x}-145l3-5`)).join('') + te('rc', -32, -154, 64, 19, 4) + `<text class="kijelzo" x="0" y="-139.500">${fok}\u00b0</text>` + te('acs', -80, -122, 160, 6, 3) + te('rc', -78, -108, 156, 94, 7) + te('rna', -70, -100, 140, 78, 4) + te('rn', -70, -100, 140, 40, 4) + p('rs', 'M-70-100H70v14C40-78-40-78-70-86z') + v('kacs', 2.5, 'M-70-32H70M-46-32v10M-16-32v10M16-32v10M46-32v10') + benne + mz('ho', v('ksf', 3, 'M-40-90c-6-6 6-10 0-16M0-90c-6-6 6-10 0-16M40-90c-6-6 6-10 0-16')) + p('uveg', 'M-62-98h26l-40 74v-68c0-4 2-6 6-6z');
const huto = (benne = '') => te('rva', -44, -150, 88, 150, 7) + te('rv', -44, -150, 80, 150, 7) + te('acs', -36, -106, 66, 98, 3) + te('hideg', -33, -103, 60, 92, 2) + v('kv', 2.5, 'M-33-74H27M-33-42H27') + benne + te('ac', -36, -138, 5, 22, 2.5) + p('rv', 'M-44-110l-30 8V10l30-10z') + p('rva', 'M-49-104l-20 6V2l20-6z') + v('kv', 3, 'M-69-66l20-4M-69-30l20-5') + p('rs', 'M-66-82l5-1.500v15l-5 1zM-57-86l5-1.500v17l-5 1z') + p('rz', 'M-65-47l12-3v13l-12 2.500z');

/* ---------- Szerszámok ---------- */
const kes = () => p('ac', 'M0 0C16-14 42-20 74-20V0z') + p('aca', 'M0 0C24-5 50-7 74-7V0z') + p('rc', 'M74-21h40c6 0 8 4 7 9l-1 5H74z') + pottyok([[86, -14], [98, -14], [110, -14]], 1.8);
const fakanal = () => te('faa', -2.5, -92, 5, 74, 2.5) + el('fa', 0, -12, 10, 13) + el('faa', 1, -11, 6, 9);
const habvero = () => te('acs', -3.5, -92, 7, 36, 3.5) + v('kac', 2, 'M0-56c-22 20-18 52 0 54 18-2 22-34 0-54M0-56c-9 20-9 50 0 54 9-4 9-34 0-54');
const nyujtofa = () => te('faa', -74, -16, 148, 10, 5) + te('fa', -52, -23, 104, 23, 6) + p('faa', 'M-52-9H52v3c0 4-3 6-6 6h-92c-3 0-6-2-6-6z') + v('kfaa', 1.5, 'M-40-17h30M4-18h36');
const reszelo = () => v('krc', 6, 'M-11-80c0-15 22-15 22 0') + p('ac', 'M-20-80h40L29 0h-58z') + p('aca', 'M8-80h12L29 0H14z') + [0, 1, 2, 3, 4].map((s) => [-1, 0, 1].map((o) => el('acs', o * (9 + s * 1.2) - 4, -68 + s * 14, 3.6, 2.4)).join('')).join('');
const villa = () => p('ac', 'M-8-40c0-2 2.500-2 2.500 0v14h2V-40c0-2 2.500-2 2.500 0v14h2V-40c0-2 2.500-2 2.500 0v14h2V-40c0-2 2.500-2 2.500 0v17c0 6-3 9-6 10v53c0 5-6 5-6 0v-53c-3-1-6-4-6-10z');
// Szóró: megdöntve hull belőle, ami benne van
const SZEMCSE = { so: '#FFF', bors: '#2B0E1E', paprika: '#E5604F', fahej: '#C16A2B', cukor: '#FFF', komeny: '#D3993F', liszt: '#FFF', chili: '#B93F36', fokpor: '#FBE3A8', kakukkfu: '#93B85A', vanilia: '#FBE3A8' };
const szoro = (mi) => p('rv', 'M-11-30h22v24c0 4-2 6-5 6H-6c-3 0-5-2-5-6z') + `<path fill="${SZEMCSE[mi]}" opacity=".9" d="M-8-22H8v16c0 2-1 3-3 3H-5c-2 0-3-1-3-3z"/>` + p('acs', 'M-12-38c0-5 5-7 12-7s12 2 12 7v9h-24z') + pottyok([[-5, -39], [0, -41], [5, -39]], 1.3);
const hull = (mi, l = 9, sz = 26, m = 44) => mz('hull', [...Array(l)].map((_, i) => `<circle fill="${SZEMCSE[mi]}" cx="${(((i * 47) % 100) / 100 - 0.5) * sz}" cy="${((i * 61) % 100) / 100 * m}" r="${1.5 + (i % 3) * 0.5}"/>`).join(''));
const goz = () => mz('goz', v('kv', 4, 'M-24 0c-9-9 9-15 0-26M0-4c-9-9 9-15 0-28M24 0c-9-9 9-15 0-26', ' opacity=".55"'));
const ora = (perc) => { const mar = perc > 60 && perc % 60 ? perc % 60 : perc, a = (Math.min(mar, 59.99) / 30) * Math.PI, x = 19 * Math.sin(a), y = -19 * Math.cos(a); return el('rc', 1.5, 3, 27) + el('kv0', 0, 0, 27) + el('rv', 0, 0, 23) + (mar < perc ? el('rr', 0, 0, 19) : '') + mz('ora', mar >= 60 ? el('rh', 0, 0, 19) : p('rh', `M0 0V-19A19 19 0 ${mar > 30 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}z`)) + v('kcek', 2.5, `M0 0V-14M0 0L${(x * 0.62).toFixed(2)} ${(y * 0.62).toFixed(2)}`) + [0, 1, 2, 3].map((i) => O(0, 0, te('rc', -1, -22.5, 2, 5), i * 90)).join('') + `<text class="felirat_" x="0" y="45">${perc % 60 ? (perc > 60 ? Math.floor(perc / 60) + ' ó ' + (perc % 60) : perc) + ' perc' : perc / 60 + ' óra'}</text>`; };
const ivnyil = (x1, y1, x2, y2, h = -22) => { const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2 + h, a = (Math.atan2(y2 - cy, x2 - cx) * 180) / Math.PI; return mz('nyil', v('kv', 3.5, `M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`, ' stroke-dasharray="1 8"') + O(x2, y2, p('rv', 'M9 0L-5-7.500v15z'), a.toFixed(1))); };
const arnyek = (x, w) => `<ellipse cx="${x}" cy="0" rx="${w}" ry="4" fill="#2B0E1E" opacity=".35"/>`;
const gomboly = (r = 30, c = ['rsf', 'rs']) => p(c[0], `M${-r} 0C${-r - 4} ${-r * 0.9} ${-r * 0.5} ${-r * 1.35} 0 ${-r * 1.35}S${r + 4} ${-r * 0.9} ${r} 0z`) + p(c[1], `M${r * 0.3} ${-r * 1.28}C${r * 0.9} ${-r * 1.1} ${r + 3} ${-r * 0.8} ${r} 0H${r * 0.2}C${r * 0.7} ${-r * 0.4} ${r * 0.7} ${-r * 0.9} ${r * 0.3} ${-r * 1.28}z`) + v('kv', 3, `M${-r * 0.6} ${-r * 0.8}c${r * 0.1}-${r * 0.2} ${r * 0.25}-${r * 0.3} ${r * 0.45}-${r * 0.35}`);
const reszelek = (l, c = ['ksf', 'ks', 'kr']) => l.map(([x, y, f = 0], i) => v(c[i % c.length], 3, 'M-6 0c3-4 8-4 12 0', ` transform="translate(${x} ${y}) rotate(${f})"`)).join('');
const kockak = (l, c = ['rsf', 'rs'], m = 7) => l.map(([x, y, f = 0], i) => `<rect class="${c[i % c.length]}" x="${-m / 2}" y="${-m / 2}" width="${m}" height="${m}" rx="1.500" transform="translate(${x} ${y}) rotate(${f})"/>`).join('');


/* ---------- Jelenetek ---------- */
// Hozzávaló a pulton vagy a levegőben: x a közepe, y az alja, m a magassága
const aru = (A, n, x, y, m, fok = 0) => { const [w, h] = A.meret[n], k = m / h; return O(x, y, `<use href="#r-${n}" x="${(-w * k) / 2}" y="${-m}" width="${w * k}" height="${m}"/>`, fok); };
const esik = (l) => l.map((b, i) => mz('esik', b, ` style="--i:${i}"`)).join('');
// Felaprított hozzávaló színei: ami a deszkán, a tálban vagy a lábasban látszik belőle
const SZELET = { alma: ['rsf', 'rv', 'rp'], hagyma: ['rv', 'rsf', 'rva'], paprika: ['rs', 'rsf', 'rsa'], paradicsom: ['rp', 'rpa', 'rp'], sargarepa: ['rn', 'rna', 'rn'] }, RESZELEK = { alma: ['ksf', 'kv', 'ksf', 'kr'], kaposzta: ['kzf', 'kz'], cheddar: ['kn', 'ks'], trappista: ['ks', 'ksf'] };
const szorva = (n, w, h, mag = 7) => [...Array(n)].map((_, i) => [(((i * mag * 13 + 5) % 97) / 97 - 0.5) * w, (((i * 37 + 11) % 89) / 89 - 0.5) * h, (i * 53) % 90]);
const halom = (c, w, h, n = 16) => szorva(n, 1, 1).map(([a, b, f]) => { const y = (b + 0.5) ** 0.8; return [a * w * (1 - 0.75 * y), -y * h, f - 45]; });
const kancso = (tele = 0.6) => p('uveg2', 'M-20-52h40l-4 48c0 2-2 4-4 4h-24c-2 0-4-2-4-4z') + `<path fill="#E9D9E4" opacity=".75" d="M${-20 + 4 * (1 - tele)}${-48 * tele}h${40 - 8 * (1 - tele)}L16-4c0 2-2 4-4 4h-24c-2 0-4-2-4-4z"/>` + v('kv', 2.5, 'M-20-52h40l-4 48c0 2-2 4-4 4h-24c-2 0-4-2-4-4zM20-44c14-2 14 24-2 24');
// A lábas tartalma: szaft, benne a megadott dolgok
const szaft = (c, sz = 34, t = '') => p(c, `M-44 ${-10 - sz}c8-3 14-3 22 0s14 3 22 0 14-3 22 0 14 3 22 0V-12c0 3-3 4-6 4h-76c-3 0-6-1-6-4z`) + t;
const buborek = () => mz('bub', el('kv1', -22, -34, 3) + el('kv1', 6, -28, 2.2) + el('kv1', 24, -36, 3));
const pite = (w, nyers) => p('acs', `M${-w / 2}-16H${w / 2}L${w / 2 - 10} 0H${10 - w / 2}z`) + p(nyers ? 'rsf' : 'rs', `M${-w / 2 - 3}-15c0-5 3-7 7-7 ${w * 0.1}-13 ${w * 0.25}-15 ${w / 2 - 4}-15s${w * 0.4} 2 ${w / 2 - 4} 15c4 0 7 2 7 7z`) + p(nyers ? 'rs' : 'rsa', `M${w * 0.2}-35c${w * 0.14} 2 ${w * 0.22} 6 ${w * 0.26} 13 4 0 7 2 7 7H${w * 0.3}c0-9-${w * 0.02}-16-${w * 0.1}-20z`) + v(nyers ? 'ks' : 'ksa', 3, `M${-w / 2 + 6}-16v0M${-w * 0.36}-16v0M${-w * 0.22}-16v0M${-w * 0.08}-16v0M${w * 0.06}-16v0M${w * 0.2}-16v0M${w * 0.34}-16v0`);

const NEVE = { fahej: 'fahéj', so: 'só', bors: 'bors', paprika: 'pirospaprika', cukor: 'cukor', vanilia: 'vanília', komeny: 'kömény', liszt: 'liszt', chili: 'chili', fokpor: 'fokhagymapor', kakukkfu: 'kakukkfű', ecet: 'ecet', eleszto: 'élesztő', torma: 'torma' };
// Feliratcédula: csak ahol a rajzból nem derülne ki, mi van a szóróban
const cimke = (x, y, mi) => { const w = NEVE[mi].length * 7.2 + 14; return O(Math.min(x, 356 - w / 2), y, te('rv', -w / 2, -10, w, 19) + `<text class="cedula" x="0" y="4">${NEVE[mi]}</text>`); };

/* ---------- Állomások: a lépés képe ezekből áll össze balról jobbra ---------- */
// Ami nincs a hozzávalók rajzai közt: [szélesség, magasság, rajz], a nullpont alul középen
const flakon = (c, ca) => p(c, 'M-10-34h20v30c0 2.500-1.500 4-4 4h-12c-2.500 0-4-1.500-4-4z') + p(ca, 'M4-34h6v30c0 2.500-1.500 4-4 4H0c3 0 4-1.500 4-4zM-7-37l4-13h6l4 13z') + te('rv', -10, -25, 20, 13);
const uvegcse = (c, ca) => p(c, 'M-15-30h30v26c0 2.500-1.500 4-4 4h-22c-2.500 0-4-1.500-4-4z') + p(ca, 'M6-30h9v26c0 2.500-1.500 4-4 4H1c4 0 5-1.500 5-4z') + te('fa', -17, -38, 34, 9, 3) + te('faa', 6, -38, 11, 9, 3) + te('rv', -10, -23, 20, 14, 1);
const levelke = (x, y, f, c = 'rz', ca = 'rza', m = 1) => O(x, y, `<g transform="scale(${m})">${p(c, 'M0 0C-9-8-8-20 0-27 8-20 9-8 0 0z') + p(ca, 'M0 0C9-8 8-20 0-27z')}</g>`, f);
const pogi = (c, ca, cp, w, h) => p(c, `M${-w / 2} ${-h * 0.35}C${-w / 2} ${-h}  ${-w * 0.3} ${-h} 0 ${-h}S${w / 2} ${-h} ${w / 2} ${-h * 0.35}C${w / 2} 0 ${w * 0.35} 0 0 0S${-w / 2} 0 ${-w / 2} ${-h * 0.35}z`) + p(ca, `M${w * 0.18} ${-h}C${w * 0.42} ${-h} ${w / 2} ${-h * 0.8} ${w / 2} ${-h * 0.35}C${w / 2} 0 ${w * 0.35} 0 0 0 ${w * 0.3} ${-h * 0.2} ${w * 0.34} ${-h * 0.7} ${w * 0.18} ${-h}z`) + [[-0.28, 0.62], [-0.1, 0.36], [0.06, 0.72], [0.24, 0.42], [-0.34, 0.34]].map(([x, y]) => el(cp, x * w, -y * h, 1.8, 1.4)).join('');
const golyo = (c, ca, cp) => el(c, 0, -11, 11) + p(ca, 'M4-21.500C11-19 11-10 11-11 11-4 6 0 0 0-3 0-5-1-7-2.500 2-3 8-12 4-21.500z') + [[-5, -14], [-1, -18], [-3, -8], [3, -12]].map(([x, y]) => el(cp, x, y, 1.6, 1.3)).join('');
const kenyerlap = (c = 'rsf') => p('rsa', 'M-36 0c-4 0-6-2-6-6v-34c-12-6-9-32 13-34h58c22 2 25 28 13 34v34c0 4-2 6-6 6z') + p(c, 'M-33-5c-2 0-3-1-3-3v-35c-12-5-9-25 9-26h54c18 1 21 21 9 26v35c0 2-1 3-3 3z');
const lap = (w, c = 'rs', ca = 'rsa') => el(ca, 0, -w * 0.13, w / 2, w * 0.13) + el(c, 0, -w * 0.13 - 3, w / 2, w * 0.13) + [[-0.3, 0.1], [-0.08, -0.4], [0.2, 0.3], [0.3, -0.25], [-0.2, 0.6], [0.05, 0.75]].map(([x, y]) => el(ca, x * w, -w * 0.13 - 3 + y * w * 0.09, w * 0.03, w * 0.012)).join('');
const roló = (w, c, ca, cb) => te(c, -w / 2, -18, w, 18, 9) + p(ca, `M${-w / 2 + 6}-4h${w - 16}l2 4h${12 - w}c-3 0-5-1-6-4z`) + el(ca, w / 2 - 9, -9, 9, 9) + el(cb, w / 2 - 9, -9, 6.5, 6.5) + v('k' + ca.slice(1), 1.8, `M${w / 2 - 9}-9c3-1 3 4-1 3.500s-4-7 1-7 7 5 5 8`);
const vagottsajt = () => p('rva', 'M-34-26V-10C-34 6 34 6 34-10v-16z') + el('rv', 0, -26, 34, 12) + p('rva', 'M12-14c14-2 22-6 22-12v16c0 6-8 9-22 11z') + v('ksa', 2, 'M-24-31l36 12M-10-36l36 12M-26-20l34-15M-10-16l34-15');
// Sült karaj csonttal: világosabb zsírperem, barna hús, rajta a serpenyő csíkjai
const sultkaraj = () => p('rsa', 'M-44-60c22-26 94-20 98 22 2 30-42 42-76 34-22-6-34-34-22-56z') + p('rna', 'M-34-55c20-19 74-15 78 17 2 23-36 33-64 27-18-5-26-27-14-44z') + p('rnb', 'M34-60c7 5 10 13 10 22 2 23-36 33-64 27-4-1-7-3-10-6 40 4 68-14 64-43z') + v('krn', 3.5, 'M-20-52l-10 26M0-58l-14 42M20-58L6-14M36-48L24-18') + v('kv', 8, 'M-50-76c-6 26-4 50 14 68');
const KAMRA = {
  'melegszendvics!': [96, 34, te('rna', -48, -15, 96, 15, 6) + te('rsa', -46, -15, 92, 8, 4) + p('rh', 'M-47-17c10-6 18 1 30-2s20 3 30 0 22-1 34 3c-8 5-18 0-28 3s-24-3-36 0-26 1-30-4z') + te('rp', -40, -22, 34, 6, 3) + te('rp', 6, -22, 34, 6, 3) + p('rs', 'M-45-22c2-9 18-12 45-12s43 3 45 12l-3 7c-2 4-6 3-7-1l-2-4h-14l-2 9c-1 4-7 4-8 0l-2-8H-8l-2 5c-2 4-6 3-7-1l-1-5h-14l-2 8c-1 4-7 4-8 0z') + p('rn', 'M-24-31c6-2 14-2 16 0s-14 5-16 0zM8-29c8-3 18-2 20 1s-18 5-20-1z')],
  mustar: [22, 50, flakon('rs', 'rsa')], ketchup: [22, 50, flakon('rp', 'rpa')], mez: [34, 40, uvegcse('rs', 'rsa') + p('rsa', 'M0-22l5 3v6l-5 3-5-3v-6z')], torma: [34, 40, uvegcse('rv', 'rva') + el('rsf', 0, -16, 5, 4)],
  ecet: [20, 58, p('rva', 'M-10-34c0-7 6-9 6-16h8c0 7 6 9 6 16v30c0 2.500-1.500 4-4 4h-12c-2.500 0-4-1.500-4-4z') + p('rsf', 'M-9-28H9v24c0 2-1 3-3 3H-6c-2 0-3-1-3-3z') + te('rp', -5, -58, 10, 9, 2)],
  baber: [52, 30, levelke(-4, -2, -62, 'rza', 'rz') + levelke(3, -2, 40, 'rz', 'rza')], bazsalikom: [52, 34, levelke(-2, 0, -58, 'rz', 'rza', 1.1) + levelke(2, 0, 58, 'rz', 'rza', 1.1) + levelke(0, 0, 0, 'rz', 'rza', 1.2)], kakukkfu: [26, 46, v('kfaa', 2, 'M0 0C2-16-2-30 0-44') + [[-10, 60], [-20, -60], [-28, 60], [-36, -60], [-42, 0]].map(([y, f]) => levelke(0, y, f, 'rz', 'rza', 0.45)).join('')],
  eleszto: [32, 40, te('rsf', -16, -40, 32, 40, 2) + te('rsa', 8, -40, 8, 40, 2) + te('rp', -16, -40, 32, 8, 1) + el('rn', -3, -16, 7, 7)], chili: [14, 40, p('rp', 'M-6-32c0 14 4 24 10 32C-8-6-10-20-7-33z') + p('rpa', 'M-6-32c4-3 8-2 9 2 1 12-1 22 1 30-6-8-10-18-10-32z') + v('kz', 3, 'M-2-33c0-4 2-6 4-7')],
  fasirt: [44, 21, pogi('rp', 'rpa', 'rr', 44, 21)], 'fasirt!': [44, 21, pogi('rna', 'rnb', 'rn', 44, 21)], golyo: [22, 22, golyo('rp', 'rpa', 'rr')], 'golyo!': [22, 22, golyo('rna', 'rnb', 'rn')], 'karaj!': [110, 84, sultkaraj()], 'pogacsa!': [56, 15, pogi('rna', 'rnb', 'rn', 56, 15)],
  szelet: [88, 74, kenyerlap()], 'szelet!': [88, 74, kenyerlap('rs')], fekvo: [56, 13, te('rsa', -28, -13, 56, 13, 5) + te('rsf', -26, -13, 52, 7, 3.5)], 'fekvo!': [56, 13, te('rna', -28, -13, 56, 13, 5) + te('rs', -26, -13, 52, 7, 3.5)],
  buciteto: [54, 24, p('rs', 'M-27 0c-3-15 8-24 27-24S30-15 27 0z') + p('rsa', 'M9-23C24-20 29-11 27 0H15c1-10-1-17-6-23z')], bucialja: [54, 11, p('rsa', 'M-27-11h54v3c0 5-3 8-8 8h-38c-5 0-8-3-8-8z') + te('rsf', -27, -12, 54, 4, 2)],
  capresetanyer: [140, 34, [...Array(9)].map((_, i) => { const x = -56 + i * 14, y = -13 - Math.sin((i / 8) * Math.PI) * 5; return i % 2 ? el('rva', x + 1.5, y + 1, 12, 13) + el('rv', x, y, 12, 13) : el('rpa', x + 1.5, y + 1, 12, 13) + el('rp', x, y, 12, 13) + el('rpa', x - 3, y - 4, 2.6, 3.4) + el('rpa', x - 3, y + 5, 2.6, 3.4) + el('rpa', x + 4, y, 2.2, 3.2); }).join('')],
  palacsintalap: [92, 23, el('rsa', 0, -10.5, 46, 10.5) + el('rsf', 0, -11.8, 46, 10.5) + [[-28, -11], [-10, -17], [12, -7], [26, -14], [-14, -6], [4, -13]].map(([x, y]) => el('rs', x, y, 4, 1.6)).join('')], kispalacsinta: [64, 26, el('rsa', 0, -9, 32, 9) + te('rsa', -32, -16, 64, 7) + el('rs', 0, -16, 32, 9) + el('rsa', -8, -17, 14, 4) + el('rsa', 14, -14, 5, 1.8)], tortillalap: [92, 26, lap(92, 'rsf', 'rs')], quesadilla: [96, 22, te('rsa', -48, -8, 96, 8, 4) + p('rn', 'M-44-10h88l-6 5-8-3-7 5-10-5-9 5-11-5-8 4-10-4-8 3-7-3-8 3z') + te('rs', -48, -19, 96, 9, 4)], camembertracs: [68, 38, vagottsajt()], sonkatekercs: [54, 18, roló(54, 'rh', 'rha', 'rr')], szalamitekercs: [54, 18, roló(54, 'rp', 'rpa', 'rr')],
  feltojas: [36, 22, p('rva', 'M-18-14C-18 2 18 2 18-14z') + el('rv', 0, -14, 18, 7) + el('rsa', 0, -14, 8.5, 3.6) + el('rs', 0, -14.6, 8, 3.2)], tolttojas: [36, 28, p('rva', 'M-18-14C-18 2 18 2 18-14z') + el('rv', 0, -14, 18, 7) + p('rs', 'M-10-14c-2-8 5-14 10-14s12 6 10 14c-4 3-16 3-20 0z') + p('rsa', 'M3-27c5 2 9 7 7 13-2 1-5 2-7 2 2-5 2-10 0-15z') + el('rh', -3, -21, 1.6) + el('rh', 3, -18, 1.6) + el('rh', -5, -16, 1.6)],
};
// Hozzávaló a dobozán belül, arányosan
const dob = (A, n, x, y, mw, mh, fok = 0) => { const s = KAMRA[n], [w, h] = s || A.meret[n], k = Math.min(mw / w, mh / h); return O(x, y, s ? `<g transform="scale(${+k.toFixed(3)})">${s[2]}</g>` : `<use href="#r-${n}" x="${+((-w * k) / 2).toFixed(1)}" y="${+(-h * k).toFixed(1)}" width="${+(w * k).toFixed(1)}" height="${+(h * k).toFixed(1)}"/>`, fok); };

// Felaprított dolgok: „hagyma/kocka”, megsütve „hagyma/kocka!”
const SZINE = { alma: 'rsf rv rp', banan: 'rsf rs', brokkoli: 'rz rza', burgonya: 'rs rsf', camembert: 'rv rsf', cheddar: 'rn rs', citrom: 'rs rsf', cukor: 'rv rva', csirkemell: 'rr rra', fehercsirke: 'rv rsf rva', daralt: 'rp rpa rr', fokhagyma: 'rv rva', gouda: 'rs rsf', hagyma: 'rv rsf rva', hasab: 'rs rsf', kaposzta: 'rzf rz rv', karfiol: 'rv rsf', kigyouborka: 'rz rzf', kolbasz: 'rpa rp', kukorica: 'rs rsa', lencse: 'rna rn', marha: 'rp rpa rr', marhalabszar: 'rp rpa rr', mozzarella: 'rv rva', nokedli: 'rsf rs', paprika: 'rs rsf rsa', paradicsom: 'rp rpa', petrezselyem: 'rsf rv', rizs: 'rv rsf', sargarepa: 'rn rna', sertescomb: 'rh rr rha', sonka: 'rh rr', spagetti: 'rsf rs', szalonna: 'rh rv rr', chips: 'rs rn', tarja: 'rh rr rha', teszta: 'rsf rs', tojas: 'rv rs', trappista: 'rs rsf', turo: 'rv rva', uborka: 'rza rzf', vorosbab: 'rpa rp', zoldborso: 'rz rzf' };
const SULT = { burgonya: 'rs rsa rn', cukor: 'rna rsa', csirkemell: 'rsf rsa rna', daralt: 'rna rnb rn', hagyma: 'rs rsa rsf', hasab: 'rs rsa', kaposzta: 'rsa rzf rna', marha: 'rna rnb rn', marhalabszar: 'rna rnb', sertescomb: 'rnb rna rnb', szalonna: 'rna rn rnb', tarja: 'rna rn rnb', chips: 'rs rn rsa' };
const ker = (c) => ({ rh: 'krn', rha: 'kha' })[c] || 'k' + c.slice(1);
const FORMA = {
  kocka: (c) => te(c[0], -4, -4, 8, 8, 1.8), apro: (c) => te(c[0], -2.4, -2.4, 4.8, 4.8, 1.2), karika: (c) => el(c[0], 0, 0, 8.5, 7.5) + el(c[1], 0, 0, 6, 5.2), gyuru: (c) => `<ellipse class="ko ${ker(c[0])}" stroke-width="3" rx="9" ry="7"/>`, csik: (c) => te(c[0], -10, -3, 20, 6, 2.2), huscsik: (c) => p(c[1], 'M-13 2c0-6 7-9 13-8s13 0 13 5-6 6-12 6S-13 7-13 2z') + p(c[0], 'M-12 0c1-5 7-7 12-6s11 0 11 4-6 4-11 4S-12 4-12 0z') + v(ker(c[2] || c[1]), 1.8, 'M-5-3l2 5M1-4l2 5M7-3l1 4'), csusza: (c) => p(c[1], 'M-10-5c4 2 7-2 10 0s7 1 10-1c1 4-1 9 0 13-4 1-7-1-10 0s-7 2-10 0c1-4 1-9 0-12z') + p(c[0], 'M-10-7c4 2 7-2 10 0s7 1 10-1c1 4-1 8 0 12-4 1-7-1-10 0s-7 2-10 0c1-4 1-8 0-11z') + v(ker(c[1]), 1.5, 'M-5-3c1 3 0 5 1 7M4-4c1 3 0 5 1 7'), rud: (c) => te(c[0], -13, -3, 26, 6, 1.2),
  cikk: (c) => p(c[1], 'M-11 5C-10-9 10-9 11 5 5 8-5 8-11 5z') + p(c[0], 'M-11 5C-10-9 10-9 11 5 6-2-6-2-11 5z'), rozsa: (c) => p('rzf', 'M-3 0h6l2 10h-10z') + el(c[0], -6, -2, 6) + el(c[0], 6, -2, 6) + el(c[0], 0, -7, 7) + el(c[1], 3, -4, 3) + el(c[1], -5, 0, 2.4), szem: (c) => el(c[0], 0, 0, 3.6, 3.2) + el(c[1], -1, -1, 1.2), szemcse: (c) => el(c[0], 0, 0, 3.4, 1.7), morzsa: (c) => p(c[0], 'M-5 1c-1-4 2-6 5-5 4 0 6 3 4 6s-8 3-9-1z'),
  reszelt: (c) => v(ker(c[0]), 3, 'M-6 0c3-4 8-4 12 0'), fott: (c) => v(ker(c[0]), 4.2, 'M-18 0c6-8 12 8 18 0s12-8 18 0'), nokedli: (c) => el(c[1], 0, 1, 7, 4.6) + el(c[0], 0, 0, 7, 4.4), rantotta: () => el('rsa', 1, 1.5, 11, 7) + el('rs', 0, 0, 11, 6.5) + el('rsf', -3, -1.5, 4, 2), haromszog: (c) => p(c[0], 'M-13 7L0-12 13 7c-8 3-18 3-26 0z') + el(c[1], -2, 0, 1.6) + el(c[1], 4, 3, 1.4), pote: (c) => el(c[1], 0, 1, 12, 5) + el(c[0], 0, 0, 12, 4.6),
};
const SURU = { huscsik: 0.75, csusza: 0.75, kocka: 1.5, apro: 2.4, szem: 2.6, szemcse: 3.4, morzsa: 1.8, reszelt: 1.7, nokedli: 1.4, csik: 1.1, karika: 1, gyuru: 0.9, rozsa: 0.5, cikk: 0.75, rud: 0.9, haromszog: 0.8, rantotta: 0.8, fott: 1.3, pote: 0.5 }, SZELES = { huscsik: 13, csusza: 11, fott: 18, rud: 12, cikk: 10, rozsa: 11, haromszog: 12, csik: 9, rantotta: 10, pote: 11 }, tort = (x) => x - Math.floor(x);
// Több darab egy w × h mezőben, a nullpont alul középen; halomban fölfelé keskenyedik. Az elöl lévők takarják a hátsókat.
const mezo = (l, w, h, n = 22, halmoz = 0) => l.flatMap((s, j) => { const sult = s.endsWith('!'), [nev, f] = s.replace('!', '').split('/'), c = ((sult && SULT[nev]) || SZINE[nev]).split(' '), db = Math.max(2, Math.round((n * SURU[f]) / l.length)), sz = SZELES[f] || 6; return [...Array(db)].map((_, i) => { const a = tort(0.31 + j * 0.23 + (i + 1) * 0.754878 + 0.09 * Math.sin(i * 7 + j)), b = tort(0.17 + j * 0.41 + (i + 1) * 0.56984 + 0.09 * Math.cos(i * 5)), y = halmoz ? b ** 1.4 : b; return [y, O(+((a - 0.5) * Math.max(4, w - sz * 2) * (1 - halmoz * y)).toFixed(1), +(-y * Math.max(0, h - 5) - 4).toFixed(1), FORMA[f](i % 3 ? c : [c[1], c[2] || c[0], c[0]]), Math.round((tort(a * 7 + b) - 0.5) * (f === 'fott' || f === 'rantotta' ? 40 : 100)))]; }); }).sort((a, b) => b[0] - a[0]).map((x) => x[1]).join('');
// Előkészített alapanyagok: ami a lépésben már fel van vágva, meg van pucolva vagy sütve, az úgy is kerüljön bele
const kupac = (l, w = 64, h = 32, n = 16) => [w, h + 4, mezo([].concat(l), w, h, n, 0.55)], gerezd = (x, y, f) => O(x, y, p('rv', 'M0 0C-9 0-12-7-10-14-8-22-3-25 2-29 4-21 10-16 9-8 8-2 5 0 0 0z') + p('rva', 'M2-29C4-21 10-16 9-8 8-2 5 0 0 0 4-8 5-18 2-29z'), f), lapoldalas = (a, b, c) => te(b, -62, -44, 124, 36, 9) + te(a, -62, -50, 124, 34, 9) + v(c, 3.5, 'M-46-38c14-6 24 4 38-1M2-40c14-5 28 3 44-2M-40-26c18-5 28 3 44-1M18-26c10-3 20 1 28-1') + [-50, -30, -10, 10, 30, 50].map((x) => el('rv', x, -8, 7, 7.5) + el('rva', x, -8, 3.4, 3.8)).join(''), talka = (b) => b + p('rv', 'M-42-30h84c0 18-14 30-30 30h-24c-16 0-30-12-30-30z') + p('rva', 'M42-30c0 18-14 30-30 30H-2c18-4 28-14 30-30z') + v('kr', 2, 'M-39-20c20 4 58 4 78 0'), moro = (x, y, f) => O(x, y, el('rsa', -5, 0, 6.5, 5.5) + el('rsa', 5, 0, 6.5, 5.5) + el('rs', -5.5, -1, 5, 4) + el('rs', 4.5, -1, 5, 4) + v('ksa', 1.5, 'M-7-1h.1M-3 1h.1M3-1h.1M7 1h.1'), f), karikacitrom = (x, y) => el('rs', x, y, 11, 9) + el('rsf', x, y, 8.5, 6.8) + v('ks', 1.6, `M${x - 8} ${y}h16M${x - 4} ${y - 6}l8 12M${x + 4} ${y - 6}l-8 12`), halrajz = (a, b, c) => O(-66, -70, p(b, 'M46 14c10-12 26-14 38-8l-6 16zM48 58c8 10 20 13 32 10l-6-14z') + p(a, 'M2 36C24 6 72 2 98 27l30-21c-6 19-6 39 0 60L98 46C72 70 24 66 2 36z') + p(b, 'M2 36c30 14 66 17 96 10C72 70 24 66 2 36z') + v(c, 4, 'M36 18c6 11 6 25 0 37M54 24c3 4 3 9 0 13M68 24c3 4 3 9 0 13M82 28c2 3 2 6 0 9') + el('rc', 22, 31, 3.5));
Object.assign(KAMRA, {
  gerezd: [52, 32, gerezd(-15, 0, -24) + gerezd(15, -1, 26) + gerezd(0, 0, 4)], reszelthagyma: kupac('hagyma/apro', 54, 26, 14), hagymakarikak: [62, 30, [[-16, -10], [14, -9], [0, -19]].map(([x, y]) => `<ellipse class="ko kva" stroke-width="6" cx="${x}" cy="${y + 1.5}" rx="13" ry="7.500"/><ellipse class="ko kv" stroke-width="4" cx="${x}" cy="${y}" rx="13" ry="7.500"/>`).join('')],
  felhagyma: [54, 40, p('rsa', 'M-27-14c0-14 12-26 27-26s27 12 27 26c0 9-12 14-27 14S-27-5-27-14z') + el('rva', 0, -14, 24, 12) + el('rv', 0, -15, 22, 10.5) + v('kva', 2, 'M-15-15c0-9 30-9 30 0s-30 9-30 0M-8-15c0-5 16-5 16 0s-16 5-16 0')],
  reszeltsajt: kupac('trappista/reszelt', 60, 26, 16), reszeltcheddar: kupac('cheddar/reszelt', 60, 26, 16), sultdaralt: kupac('daralt/morzsa!', 60, 30, 18), sultszalonna: kupac('szalonna/kocka!', 56, 26, 12), turohalom: kupac('turo/morzsa', 60, 30, 18), babhalom: kupac('vorosbab/szem', 60, 28, 14), csirkecsik: kupac('csirkemell/huscsik!', 66, 30, 12), salsa: kupac(['paradicsom/kocka', 'hagyma/apro'], 58, 26, 18), reszeltkaposzta: kupac('kaposzta/reszelt', 64, 28, 18), kaposztacsik: kupac('kaposzta/csik', 64, 28, 14), paprikaskukorica: kupac(['paprika/kocka', 'kukorica/szem'], 60, 26, 16), nyerscsusza: kupac('teszta/csusza', 92, 60, 24), citromkarikak: [50, 26, karikacitrom(-13, -10) + karikacitrom(13, -15)],
  borsszem: [46, 16, el('rva', 0, -5, 23, 5) + el('rv', 0, -8, 23, 6) + [[-10, -8], [-3, -10], [4, -7], [11, -9], [-5, -6], [1, -12]].map(([x, y]) => el('rc', x, y, 2.6, 2.4)).join('')],
  nyersszarny: [122, 76, O(-61, -76, p('rr', 'M8 26C14 8 40 0 56 12l24 21 21-24c7-7 19-3 18 8-2 19-13 40-26 53-8 7-20 5-26-1L50 50 37 67c-8 9-21 7-27-1C2 55 2 40 8 26z') + p('rra', 'M119 19c-3 18-13 38-26 51-8 7-20 5-26-1L50 50 37 67c-8 9-21 7-27-1-4-6-6-13-6-20 9 11 20 11 28 1l13-17 30 27c10 6 20 2 28-10 7-9 13-18 16-28z') + v('kv', 5, 'M19 25c4-6 12-9 20-7M88 38l12-14') + v('kra', 3.5, 'M24 38h.1M34 30h.1M44 34h.1M58 28h.1M68 38h.1M78 46h.1M88 50h.1M108 22h.1'))],
  hasabzacsko: [76, 100, p('rv', 'M-34-94l5-6 6 6 6-6 6 6 6-6 6 6 6-6 6 6 6-6 6 6 5-6 5 6-2 86c0 5-3 8-8 8h-52c-5 0-8-3-8-8z') + p('rva', 'M20-94l5-6 5 6 5-6 1 6-2 86c0 5-3 8-8 8H12c7-20 10-60 8-94z') + te('rp', -35, -84, 71, 13) + [[-17, -6], [-8, 4], [1, -2], [10, 6], [18, -4]].map(([x, f], i) => O(x, -14, te(i % 2 ? 'rs' : 'rsa', -4, -38 - (i % 3) * 5, 8, 38 + (i % 3) * 5, 1.5), f)).join('') + v('kv', 2.5, 'M-24-82v9M-28-80l8 5M-20-80l-8 5')],
  tepettmozzarella: kupac('mozzarella/morzsa', 56, 24, 12), mozzarellagolyo: [52, 42, el('rva', 1, -20, 25, 20) + el('rv', -1, -21, 23.5, 18.5) + v('kra', 2, 'M-14-28c3-6 9-8 15-8')],
  sajtlap: [58, 24, p('rna', 'M-29-10L-2-1 29-9v3L-2 3-29-6z') + p('rn', 'M-29-10L4-21 29-9-2-1z')], karajsajttal: [110, 84, sultkaraj() + p('rsa', 'M-40-58c18-26 86-22 92 14 0 8-7 9-9 2-3 12-12 11-13 1-4 14-15 13-16 1-4 10-13 10-14-1-4 13-15 12-15 0-5 8-14 6-14-2-6 4-15-3-11-15z') + p('rs', 'M-38-60c18-24 82-20 88 12-3 5-9 2-13-1-6 6-12 3-16-1-7 7-14 4-18-1-7 6-14 4-17-1-7 4-13 3-15-2-6 2-13 0-9-6z') + [[-18, -62], [6, -66], [26, -56], [-2, -56]].map(([x, y]) => el('rn', x, y, 5, 2.4)).join('')],
  pogacsa: [60, 27, el('rpa', 0, -9, 30, 9) + te('rpa', -30, -16, 60, 7) + el('rp', 0, -17, 30, 10) + [[-14, -18], [-3, -22], [8, -15], [17, -19], [-6, -13], [2, -18]].map(([x, y]) => el('rr', x, y, 2, 1.4)).join('')],
  oldalaslap: [124, 52, lapoldalas('rh', 'rha', 'kr')], 'oldalas!': [124, 52, lapoldalas('rna', 'rnb', 'krn')], sulthal: [132, 70, halrajz('rv', 'rva', 'kna') + karikacitrom(-22, -36) + karikacitrom(4, -34)],
  hamozottkrumpli: [72, 58, el('rs', 2, -19, 28, 18) + el('rsf', -2, -21, 24, 14.5) + v('kna', 6, 'M22-34c14-6 18-16 8-20s-20 4-12 9') + v('ks', 2, 'M22-35c12-6 16-14 8-17')], pucolttojas: [62, 42, el('rva', 1, -20, 16, 20) + el('rv', -1, -21, 14.5, 18.5) + p('rsa', 'M-31 0l3-9 6-3 4 5 5-1-1 8zM16 0l1-7 6-4 3 4 5 1-1 6z') + p('rsf', 'M-28-9l6-3 4 5zM23-11l3 4 5 1z')],
  mogyorostal: [84, 48, talka([[-26, -31, 10], [-9, -34, -20], [9, -33, 25], [26, -31, -12], [-16, -40, 30], [2, -42, -8], [17, -40, 14]].map((x) => moro(...x)).join(''))], talteszta: [84, 56, talka(O(0, -26, mezo(['teszta/fott'], 78, 26, 14, 0.4)))], talkrumpli: [84, 58, talka([[-22, -31], [3, -33], [24, -31], [-9, -42], [14, -43]].map(([x, y]) => el('rs', x, y + 1, 14, 11) + el('rsf', x - 1, y - 1, 11.5, 8.5)).join(''))],
  merokanal: [62, 62, v('kaca', 5, 'M17-24C24-36 26-48 26-60') + p('ac', 'M-30-24h48c0 15-10 24-24 24s-24-9-24-24z') + p('aca', 'M18-24C18-9 8 0-6 0c10-4 14-14 14-24z') + el('rna', -6, -24, 24, 5.5) + el('rn', -7, -25, 20, 3.8)],
});
const egeszben = (A, l, w, h) => { const o = Math.min(w / l.length, l.length > 1 ? 60 : 96); return l.map((n, i) => dob(A, n, (i - (l.length - 1) / 2) * o, -(i % 2) * 3, o * 1.12, h, l.length > 1 ? (i % 2 ? 7 : -7) : 0)).join(''); };

// Ami fölülről kerül bele: kitöltött kancsó vagy doboz, hulló hozzávalók, fűszerszórók felirattal, keverő. y a perem magassága, m a mélység a peremtől
const SUGAR = { mez: 'ks', viz: 'kvz', tej: 'kv', tejszin: 'kv', passzirozott: 'kp' }, cw = (m) => (NEVE[m].length * 7.2 + 14) * BETU;
let BETU = 1; // a kicsinyített képen ennyivel nagyobb a felirat, hogy olvasható maradjon
const cedula = (x, y, mi) => te('rv', +(x - cw(mi) / 2).toFixed(1), +(y - 10 * BETU).toFixed(1), +cw(mi).toFixed(1), +(19 * BETU).toFixed(1)) + `<text class="cedula" x="${x}" y="${+(y + 4 * BETU).toFixed(1)}"${BETU > 1 ? ` style="font-size:${(12.5 * BETU).toFixed(1)}px"` : ''}>${NEVE[mi]}</text>`;
const doboz = (c, ca) => p('rv', 'M-13-38h26V0h-26z') + p('rva', 'M5-38h8V0H5zM-13-38l6-12H7l6 12z') + te('rv', -8, -55, 16, 6, 1.5) + te(c, -13, -28, 18, 18) + te(ca, 5, -28, 8, 18), ONT = { mez: (A) => dob(A, 'mez', 0, 0, 44, 52), viz: () => kancso(0.97), tej: () => doboz('rh', 'rha'), tejszin: () => doboz('rs', 'rsa'), passzirozott: (A) => dob(A, 'passzirozott', 0, 0, 40, 56) };
const felett = (A, o, y, W, m = 20) => {
  const be = o.be || [], sz = [].concat(o.szor || []), l = [...(o.ont ? [['ont', o.ont]] : []), ...(sz.length > 1 ? [['szor', sz[0], -1]] : []), ...be.map((n) => ['be', n]), ...(o.kever ? [['kever', o.kever]] : []), ...(sz.length ? [['szor', sz.at(-1), 1]] : [])], koz = Math.min(l.length === 2 ? 64 : 50, (W - 30) / Math.max(1, l.length - 1)), fent = be.length && sz.length && !o.kever && !o.ont && y > -90, cy = y - (fent ? 78 : 58);
  let bal = W / 2, jobb = W / 2, mag = -y, k = 0, b = '', hat = '';
  l.forEach(([t, n, d], i) => { const x = Math.round((i - (l.length - 1) / 2) * koz + (o.ont ? 12 : 0)) + (t === 'ont' ? o.odebb || 0 : 0);
    if (t === 'ont') { b += `<g class="mz-sugar">${v(SUGAR[n], 6, `M${x - 1} ${y - 30}q8 0 8 12V${o.odebb ? -20 : y + m}`)}</g>` + mz('ont', O(x - 49, y - 13, ONT[n](A), 70)); bal = Math.max(bal, 66 - x); jobb = Math.max(jobb, x + 14); mag = Math.max(mag, 64 - y); }
    if (t === 'be') { const h = Math.min(koz + 4, 46), e = y - 10 - (k % 2) * 13; mag = Math.max(mag, 44 - e); bal = Math.max(bal, h / 2 + 4 - x); jobb = Math.max(jobb, h / 2 + 4 + x); b += mz('esik', dob(A, n, x, e, h, 38, k % 2 ? 9 : -9) + (['ecet', 'eleszto', 'kakukkfu', 'torma'].includes(n) ? cedula(Math.round(x - 14 - cw(n) / 2), e - 16, n) : ''), ` style="--i:${k++}"`); }
    if (t === 'kever') { hat = O(x, y + m, mz('kever', n === 'habvero' ? habvero() : n === 'villa' ? O(0, -54, villa(), 180) : fakanal()), 12); mag = Math.max(mag, 94 - y - m); jobb = Math.max(jobb, x + 38); }
    if (t === 'szor') { const w = cw(n), egyedul = !be.length && !o.ont && !o.kever, bent = egyedul ? Math.min(x + 2, W / 2 + 6 - w) : fent ? Math.max(Math.min(x + 4, W / 2 + 14 - w), sz.length > 1 ? cw(sz[0]) - W / 2 - 8 : -999) : x + 4; b += `<g${d < 0 ? ' transform="scale(-1 1)"' : ''}>${O(d * x, y - 10, hull(n, 11, 24, m + 10))}${O(d * x + 10, y - 13, mz('szor', szoro(n)), -140)}</g>`; const kx = Math.round(d < 0 ? -(Math.min(-x + 2, egyedul ? W / 2 + 6 - w : fent ? W / 2 + 14 - w : 999) + w / 2) : bent + w / 2); b += cedula(kx, cy, n); mag = Math.max(mag, 11 - cy); if (d < 0) bal = Math.max(bal, w / 2 - kx); else jobb = Math.max(jobb, kx + w / 2); }
  });
  return { b, hat, bal, jobb, mag };
};
// Az edény a fölülről érkező dolgokkal együtt; a keverő serpenyőben és tálban az étel mögött áll
const alkot = (A, o, y, W, m, b, bal = W / 2, jobb = W / 2, mag = 0, elol = 0) => { const f = felett(A, o, y, W, m); return { b: elol ? b + f.hat + f.b : f.hat + b + f.b, bal: Math.max(bal, f.bal), jobb: Math.max(jobb, f.jobb), mag: Math.max(mag, f.mag) }; };
const LANG = (n) => (n ? `<g transform="scale(1 ${n})">${[-36, -18, 0, 18, 36].map((x, i) => O(x, -7 / n, mz('lang', p('rn', 'M1-15C8-9 8 0 0 0S-8-7-3-10c0 2 1 3 2 3 2 0 3-4 2-8z') + p('rsf', 'M0-8C4-4 4 0 0 0S-3.500-4 0-8z')), i % 2 ? 5 : -5)).join('')}</g>` : '') + tuzhely(0);
const felfele = (y) => v('kv', 3, `M-30 ${y}v-11m-5 5l5-5 5 5M30 ${y}v-11m-5 5l5-5 5 5`);
const lapostepsi = (w) => p('acs', `M${-w / 2}-12h${w}l-7 12H${7 - w / 2}z`) + te('aca', -w / 2 - 6, -15, w + 12, 5, 2.5) + te('ac', -w / 2 - 6, -15, w * 0.45, 2.5, 1.2);
// Egymás mellé rendezett kupacok és darabok, nem összekeverve
const csoport = (A, l, w, y, h) => { const o = w / l.length; return l.map((n, i) => O(Math.round((i - (l.length - 1) / 2) * o), y, n.includes('/') ? mezo([n], o + 6, h * 0.62, Math.max(9, o / 5), 0.45) : dob(A, n, 0, 0, o * 1.1, h))).join(''); };
const folia = (w, h) => p('ac', `M${-w / 2 - 4}-9L${-w / 2 + 8} ${-h}l${w * 0.2}-6 ${w * 0.16} 5 ${w * 0.18}-6 ${w * 0.16} 6L${w / 2 - 6} ${-h + 2}l10 ${h - 11}z`) + p('aca', `M${w * 0.24} ${-h - 1}L${w / 2 - 6} ${-h + 2}l10 ${h - 11}h${-w * 0.3}z`) + v('kaca', 1.8, `M${-w * 0.34} ${-h + 2}l8 ${h - 16}M${-w * 0.1} ${-h}l-6 ${h - 12}M${w * 0.1} ${-h + 1}l7 ${h - 14}`);
// Rakott étel üvegtálban: alulról fölfelé a rétegek
const retegtal = (l, w, h) => { const m = h / l.length; return l.map((s, i) => { const y = -6 - i * m, t = [].concat(s); return mz('esik', te(t[0] === 'tejfol' ? 'rv' : 'rsf', 7 - w / 2, y - m, w - 14, m + 1, 2) + (t[0] === 'tejfol' ? v('kva', 2, `M${14 - w / 2} ${y - m / 2}c${w * 0.15}-7 ${w * 0.25} 7 ${w * 0.4} 0s${w * 0.3}-6 ${w * 0.42} 0`) : `<g transform="translate(0 ${y})">${mezo(t, w - 18, m + 2, w / 7)}</g>`), ` style="--i:${i}"`); }).join('') + p('uveg2', `M${-w / 2}${-h - 14}h${w}V-7c0 4-3 7-7 7H${7 - w / 2}c-4 0-7-3-7-7z`) + v('kv', 2.5, `M${-w / 2}${-h - 14}V-7c0 4 3 7 7 7h${w - 14}c4 0 7-3 7-7V${-h - 14}M${-w / 2 - 8} ${-h - 14}h8M${w / 2} ${-h - 14}h8`); };
const rakottkesz = (l, w = 108) => te('rsf', -w / 2 + 3, -30, w - 6, 28, 3) + mezo(l, w - 12, 20, 16) + p('rs', `M${-w / 2 + 2}-22v-8c10-8 20-2 30-6s24-4 34 0 28-3 ${w - 68} 6v8c-10 5-16-2-24 2s-18-3-26 1-20-4-28 0-12 1-${w - 82}-3z`) + v('ksa', 3, `M${-w / 2 + 14}-31h9M-14-35h11M14-32h12M${w / 2 - 20}-30h7`) + v('kv', 2.5, `M${-w / 2}-36V-7c0 4 3 7 7 7h${w - 14}c4 0 7-3 7-7v-29`);
const pizzalap = (w, l = 5) => el('rsa', 0, -w * 0.15 + 4, w / 2, w * 0.15) + el('rs', 0, -w * 0.15, w / 2, w * 0.15) + el('rp', 0, -w * 0.15 - 1, w * 0.43, w * 0.115) + [[-0.2, -0.3], [0.16, -0.42], [0.02, 0.35], [-0.32, 0.3], [0.3, 0.24], [-0.04, -0.75]].slice(0, l).map(([x, y]) => el('rva', x * w, -w * 0.15 + y * w * 0.1 + 1, w * 0.075, w * 0.026) + el('rv', x * w, -w * 0.15 + y * w * 0.1 - 1, w * 0.075, w * 0.026)).join('');
// Egymásra kerülő rétegek oldalról: [magasság, rajz]
const RETEG = {
  also: [15, p('rs', 'M-46-15h92v5c0 6-4 10-10 10h-72c-6 0-10-4-10-10z') + p('rsa', 'M18-15h28v5c0 6-4 10-10 10H8c6-3 10-8 10-15z') + te('rsf', -46, -16, 92, 4, 2)], felso: [33, p('rs', 'M-47 0c-5-21 15-33 47-33S52-21 47 0z') + p('rsa', 'M16-31C42-27 51-16 47 0H27c3-12-2-24-11-31z') + [[-26, -17], [-12, -25], [3, -21], [-6, -12], [16, -13], [-32, -8], [30, -18]].map(([x, y]) => el('rsf', x, y, 2.6, 1.6)).join('')],
  hus: [14, pogi('rna', 'rnb', 'rn', 94, 14)], sajt: [12, p('rn', 'M-48-11h96v3L32-6 22 0 8-6H-14l-9 5-10-5-15-2z') + te('rs', -48, -12, 96, 3)], paradicsom: [8, te('rp', -44, -8, 42, 8, 4) + te('rp', 2, -8, 42, 8, 4) + v('kpa', 2, 'M-36-3h24M10-3h24')], hagyma: [7, v('kva', 3, 'M-40-3h22M-10-3h22M20-3h22') + v('kv', 3, 'M-40-5h22M-10-5h22M20-5h22')], uborka: [7, [-30, 0, 30].map((x) => te('rza', x - 13, -7, 26, 7, 3) + te('rzf', x - 11, -6, 22, 2.5, 1.2)).join('')],
  mustar: [6, v('ks', 5, 'M-36-3c8-5 14 5 22 0s14-5 22 0 14 5 28 0')], ketchup: [6, v('kp', 5, 'M-36-3c8-5 14 5 22 0s14-5 22 0 14 5 28 0')], kenyer: [15, te('rsa', -48, -15, 96, 15, 6) + te('rsf', -46, -15, 92, 9, 4.5)], sonka: [10, p('rh', 'M-46-5c10-8 18 0 30-4s20 3 30-1 22-1 32 4c-8 6-18 0-28 4S-6-5-18-1-38 0-46-5z') + v('kr', 2, 'M-34-5c10-4 18 1 28-2s20 2 32-1')], reszelt: [13, mezo(['trappista/reszelt'], 90, 13, 20)], cheddar: [13, mezo(['cheddar/reszelt'], 90, 13, 20)], tejfol: [9, p('rv', 'M-40-2c-2-7 12-8 20-6s16-3 26 0 30-3 34 5c-10 5-22 0-34 3S-36 4-40-2z')], kentszelet: [18, te('rsa', -48, -15, 96, 15, 6) + te('rsf', -46, -15, 92, 9, 4.5) + p('rv', 'M-45-14c4-6 20-3 32-4s34-2 58 3l-2 4h-86z')],
  tortilla: [22, lap(104, 'rsf', 'rs')], paprikaskukorica: [13, mezo(['paprika/kocka', 'kukorica/szem'], 90, 13, 18)], kifli: [22, p('rs', 'M-66-8c-2-9 8-14 20-14h92c12 0 22 5 20 14C64 0 48 0 0 0S-64 0-66-8z') + p('rsa', 'M-66-8c6 4 30 4 66 4s60 0 66-4C64 0 48 0 0 0S-64 0-66-8z') + te('rsf', -54, -21, 108, 5, 2.5)], virsli: [15, te('rn', -62, -15, 124, 14, 7) + te('rna', -56, -5, 112, 4, 2) + v('ksf', 2.5, 'M-46-10h34')], sulthagyma: [11, mezo(['hagyma/gyuru!'], 100, 11, 14)],
};
const pohar = (c) => p('uveg2', 'M-15-46h30l-4 46h-22z') + `<path class="${c}" d="M-13-34h26L10-2h-20z"/>` + v('kv', 2.2, 'M-15-46l4 46h22l4-46');
const csillagos = () => te('rv', -31, -52, 62, 52, 3) + te('rc', -26, -47, 52, 42, 1) + p('rsf', 'M8-40a14 14 0 1 0 10 22A12 12 0 0 1 8-40z') + [[-16, -36], [-20, -16], [18, -38], [-8, -14]].map(([x, y]) => el('rv', x, y, 1.5)).join('') + te('rv', -36, -5, 72, 6, 2);

// Minden állomás a saját kiterjedését is megadja balra és jobbra a nullponttól
const ALLOMAS = {
  // Deszkán felvágva: elöl a darabok, mögöttük az egész
  vag: (A, { mit, egesz = [] }) => { const n = mit.length, o = n > 2 ? 64 : 74, w = n > 1 ? 40 + n * o : 148; return { mag: 66, bal: w / 2, jobb: w / 2 + 14, b: O(0, 0, deszka(w)) + (n > 1 ? mit.map((s, i) => { const x = (i - (n - 1) / 2) * o - 6; return dob(A, egesz[i] || s.split('/')[0], x - 10, -27, 48, 36) + O(x, -11, mezo([s], o - 6, 22, 13, 0.5)); }).join('') : dob(A, egesz[0] || mit[0].split('/')[0], -50, -14, 52, 46) + O(-6, -11, mezo(mit, 80, 27, 17, 0.6))) + O(w / 2 - 82, -14, `<g transform="scale(.78)">${mz('kes', kes())}</g>`) }; },
  reszel: (A, { mit }) => ({ mag: 112, bal: 76, jobb: 76, b: O(0, 0, deszka(152)) + O(-18, -16, reszelo()) + O(24, -60, mz('reszel', dob(A, mit, 0, 24, 54, 44, 18))) + O(-8, -11, mezo([mit + '/reszelt'], 92, 24, 18, 0.6)) }),
  labas: (A, o) => { const l = o.le ? 0 : o.tuz ?? 1, y = o.le ? -37 : -22, h = o.sz || 40, d = o.darab || [];
    return alkot(A, { ...o, goz: 0 }, y - 80, 138, o.alap ? 80 - h : 50, LANG(l) + (o.le ? felfele(-24) : '') + O(0, y, labas((o.alap ? szaft(o.alap, h) : '') + (o.egesz ? O(0, -12, egeszben(A, o.egesz, 84, h + 4)) : '') + O(0, -8, o.alap ? mezo(d, 86, h - 2, 15) : mezo(d, 86, 32, 22, 0.35)) + (o.bub ? buborek() : '') + (o.hab ? [-30, -14, 4, 20].map((x, i) => el(i % 2 ? 'rva' : 'rv', x, -h - 11, 9, 5)).join('') : ''))) + (o.hab ? O(34, y - h - 6, mz('kever', v('kac', 4, 'M0 0C10-20 14-50 16-74') + p('aca', 'M-22-4h30c-2 10-28 10-30 0z') + pottyok([[-14, -1], [-6, 0], [2, -1]], 1.4))) : '') + (o.szaggato ? O(0, y - 80, te('ac', -66, -9, 150, 8, 2) + te('aca', 40, -9, 44, 8, 2) + mz('gordul2', te('rv', -24, -34, 44, 27, 3) + te('rva', 10, -34, 10, 27, 3) + p('rsf', 'M-20-34c2-9 34-9 36 0z'))) + O(0, y - 74, mz('hull', [-34, -12, 8, 28].map((x, i) => `<g transform="translate(${x} ${8 + (i % 2) * 12})">${FORMA.nokedli(['rsf', 'rs'])}</g>`).join(''))) : '') + (o.fedo ? O(0, y - 79, mz('fedo', fedo())) + O(56, y - 104, goz()) : '') + (o.goz ? O(o.be || o.szor ? 48 : 0, y - 84, goz()) : ''), 82, 82, o.fedo ? 139 - y : o.szaggato ? 118 - y : o.hab ? 126 - y : o.goz ? 116 - y : 80 - y, 1); },
  serp: (A, o) => { const y = o.le ? -37 : -22, d = o.darab || [], e = o.egesz;
    return alkot(A, o, y - (e || d.length ? 34 : 24), 124, 14, LANG(o.le ? 0 : o.tuz ?? 1) + (o.le ? felfele(-24) : '') + O(0, y, serpenyo((o.alap ? el(o.alap, 0, -23, 57, 7) : '') + (o.bub && !o.alap ? el('rsa', 0, -23, 56, 5) : '') + (d.length ? O(0, -15, mezo(d, 112, 30, 24, 0.35)) : '') + (e ? O(0, -13, egeszben(A, e, 112, 42)) : ''))) + (o.bub ? O(0, y - 2, mz('bub', [[-46, -30], [-40, -38], [44, -31], [38, -40]].map(([a, b2], i) => el('kv1', a, b2, 2 + (i % 2))).join(''))) : '') + (o.fordit ? O(0, y - 44, mz('fordul', dob(A, o.fordit, 0, -14, 78, 30, -20)) + mz('nyil', v('kv', 3.5, 'M-44-24C-40-66 34-72 46-34', ' stroke-dasharray="1 8"') + O(47, -30, p('rv', 'M9 0L-5-7.500v15z'), 78))) : '') + (o.fedo ? O(0, y - 22, `<g transform="scale(.93)">${mz('fedo', fedo())}</g>`) + O(50, y - 48, goz()) : '') + (o.goz ? O(o.be || o.szor ? -34 : 0, y - 46, goz()) : ''), 64, 106, o.fedo ? 82 - y : o.fordit ? 100 - y : o.goz ? 80 - y : 46 - y); },
  tal: (A, o) => { const m = o.kicsi ? 0.62 : 1, W = 136 * m, d = o.darab || []; return alkot(A, o, (o.domb ? -92 : -62) * m - (o.egesz ? 26 : d.length && !o.alap ? 14 * m : 0), Math.max(W, 60), 8, `<g transform="scale(${m})">${tal((o.alap ? p(o.alap, o.domb ? DOMB : LAPOS) : '') + (o.domb ? p('rsa', 'M22-97c22 5 36 16 38 35-9 5-22 7-38 8 12-14 12-30 0-43z', ' opacity=".5"') : '') + (o.egesz ? O(0, -58, egeszben(A, o.egesz, 104, 34)) : '') + O(0, -58, o.alap ? mezo(d, 104, o.domb ? 30 : 17, 14, o.domb ? 0.5 : 0.2) : mezo(d, 116, 30, 24, 0.5)))}</g>`); },
  // Beáztatva: a felszín alatt is látszik, ami benne van
  aztat: (A, { mit, alap = 'vz', db = 1, jeg }) => ({ mag: 62, bal: 50, jobb: 50, b: `<path class="${alap}" opacity=".8" d="M-44-34h88l-8 30c0 2-2 4-5 4h-62c-3 0-5-2-5-4z"/>` + O(0, -8, mz('esik', mit.includes('/') ? mezo([mit], 74, 20, 26) : egeszben(A, Array(db).fill(mit), 84, 44), ' style="--i:0"')) + `<path class="${alap}" opacity=".55" d="M-44-34h88l-8 30c0 2-2 4-5 4h-62c-3 0-5-2-5-4z"/>` + (jeg ? [[-28, -34, 12], [6, -36, -14], [30, -33, 20]].map(([x, y, f]) => O(x, y, te('rv', -6, -6, 12, 12, 2), f)).join('') : '') + v('kv', 2.5, 'M-48-46l10 42c.500 2.500 2 4 5 4h66c3 0 4.500-1.500 5-4l10-42') }),
  szuro: (A, o) => { const e = o.ala ? 14 : 0, f = alkot(A, o, (o.egesz ? -118 : -106) - e, 124, 14, (o.ala ? p('rp', 'M-58-30H58v22c0 5-3 8-8 8H-50c-5 0-8-3-8-8z') + p('rpa', 'M40-30h18v22c0 5-3 8-8 8H26c9-6 14-16 14-30z') + pottyok([[-44, -12], [-22, -12], [0, -12], [22, -12]], 2.6) + el('rv', 0, -30, 60, 6) + el(o.ala, 0, -30, 53, 4) : te('rva', -40, -10, 80, 10, 4) + te('rv', -46, -13, 92, 5, 2.5)) + O(0, -e, mz('csepp', [-22, -8, 7, 21].map((x, i) => te('vz', x, -30 + (i % 2) * 4, 3.4, 10, 1.7)).join('')) + O(0, -30, (o.egesz ? O(0, -50, egeszben(A, o.egesz, 104, 44)) : O(0, -48, mezo(o.darab, 108, 28, 22, 0.5))) + p('ac', 'M-56-54h112c0 28-20 48-38 54h-36c-18-6-38-26-38-54z') + p('aca', 'M56-54c0 28-20 48-38 54H0c22-8 36-28 37-54z') + [0, 1, 2].map((s) => [...Array(7 - s * 2)].map((_, i) => el('acs', (i - 3 + s) * 13, -42 + s * 13, 2.6, 2.2)).join('')).join('') + te('ac', -62, -58, 124, 6, 3) + v('kaca', 4, 'M-62-54c-10 0-10 12 0 12M62-54c10 0 10 12 0 12'))) + (o.csap ? p('aca', 'M10-172h12v18c0 5-3 8-8 8H4v10h-12v-14c0-6 4-9 9-9h9z') + `<g class="mz-sugar">${te('vz', -5, -136, 6, 36, 3)}</g>` : ''), 68, 68); return f; },
  tepsi: (A, o) => { const w = o.w || 180, d = o.darab || [], e = o.egesz; return alkot(A, o, e ? (e.length > 1 ? -68 : -78) : d.length ? -46 : -26, Math.min(w, 176), 12, (o.viz ? te('vz', 8 - w / 2, -22, w - 16, 10, 2) : '') + (o.papir ? te('rv', 6 - w / 2, -19, w - 12, 8, 1) : '') + lapostepsi(w) + (o.csoport ? csoport(A, o.csoport, w - 20, -12, 44) : '') + (d.length ? O(0, -10, mezo(d, w - 8, o.h || 26, w / 7, 0.3)) : '') + (e ? O(0, d.length ? -24 : -13, egeszben(A, e, w - 30, e.length > 1 ? 50 : d.length ? 56 : 68)) : '') + (o.folia ? O(0, -2, folia(w, 46)) : ''), w / 2 + 8, w / 2 + 8); },
  suto: (A, o) => ({ mag: 160, bal: 94, jobb: 94, b: suto(o.fok ?? '', O(0, -32, (o.papir ? te('rv', -58, -20, 116, 8, 1) : '') + O(0, o.racs || o.rakott ? 0 : -10, (o.darab ? mezo(o.darab, 108, 26, 18, 0.4) : '') + (o.csoport ? csoport(A, o.csoport, 112, 0, 40) : '') + (o.rakott ? `<g transform="scale(.92)">${rakottkesz(o.rakott)}</g>` : '') + (o.pizza ? pizzalap(108, 6) : '') + (o.egesz ? O(0, o.darab ? -12 : 0, egeszben(A, o.egesz, 104, 44)) : '') + (o.folia ? folia(104, 38) : '')) + (o.racs || o.rakott || !(o.darab || o.egesz || o.pizza || o.folia || o.csoport || o.tepsi) ? '' : p('acs', 'M-63-14H63L57 1H-57z') + te('aca', -68, -17, 136, 5, 2.5) + te('ac', -68, -17, 62, 2.5, 1.2)))).replace(/<text class="kijelzo"[^>]*>\u00b0<\/text>/, '').replace(/>(max|forró)\u00b0</, '>$1<') }),
  reteg: (A, { l, kep }) => { const h = Math.min(118, l.length * 22), m = h / l.length; return { mag: h + 18, bal: 142, jobb: 142, b: retegtal(l, 186, h) + kep.map((n, i) => { if (!n) return ''; const y = -6 - (i + 0.5) * m, d = i % 2 ? 1 : -1; return v('kv', 1.8, `M${d * 90} ${y}h${d * 12}`, ' stroke-dasharray="1 5"') + dob(A, n, d * 122, Math.min(0, y + 17), 38, 34); }).join('') }; },
  huto: (A, { mit = [] }) => ({ mag: 152, bal: 76, jobb: 46, b: O(0, 0, huto(O(-3, -43, egeszben(A, mit, 58, 28)))) }),
  ora: (A, { perc, felirat, sor2 }) => { // kicsinyített képen a felirat nő, és lejjebb kerül, hogy ne érjen az órához
    const f = felirat || '', w = Math.max(62, f.length * 8.2 * BETU, (sor2 || '').length * 7.8 * BETU), sor = (y, t) => `<text class="felirat_" x="0" y="${y}"${BETU > 1 ? ` style="font-size:${(14 * BETU).toFixed(1)}px"` : ''}>${t}</text>`, le = Math.round((BETU - 1) * 14); let b = ora(perc);
    if (f) b = b.replace(/<text[\s\S]*<\/text>/, sor(45 + le, f)); return { mag: 124 + le, ora: sor2 ? 60 : 50, bal: w / 2, jobb: w / 2, b: O(0, (sor2 ? -88 : -78) - le, b + (sor2 ? sor(62 + 2 * le, sor2) : '')), lebeg: 1 };
  },
  este: () => ({ mag: 120, bal: 42, jobb: 42, b: O(0, -62, csillagos()) + '<text class="felirat_" x="0" y="-38">előző este</text>', lebeg: 1 }),
  aru: (A, { l, goz: g, m = 66 }) => { const sz = l.map((n) => { const [w, h] = KAMRA[n] || A.meret[n], k = Math.min(70 / w, m / h); return w * k + 8; }), W = sz.reduce((a, b) => a + b, 0); let x = -W / 2; return { mag: g ? m + 34 : m, bal: W / 2, jobb: W / 2, b: l.map((n, i) => { x += sz[i]; const cx = x - sz[i] / 2; return dob(A, n, cx, 0, 70, m) + (['ecet', 'eleszto', 'torma'].includes(n) ? cedula(cx, -16, n) : ''); }).join('') + (g ? O(0, -m, goz()) : '') }; },
  viz: (A, { felirat, forro }) => ({ mag: 96, bal: 30, jobb: 42, b: O(0, 0, `<g transform="scale(1.25)">${kancso(0.7)}</g>`) + (forro ? O(0, -72, goz()) : '') + (felirat ? `<text class="felirat_" x="0" y="${forro ? -112 : -78}">${felirat}</text>` : '') }),
  // Egy rész rizs, két rész víz: ugyanaz a pohár háromszor
  arany: () => ({ mag: 106, bal: 92, jobb: 88, b: [[-54, 0], [12, 1], [52, 1]].map(([x, vz]) => O(x, 0, p('uveg2', 'M-17-44h34L13 0h-26z') + (vz ? p('vz', 'M-15.500-34h31L13 0h-26z') : p('rva', 'M-15.500-34h31L13 0h-26z') + mezo(['rizs/szemcse'], 28, 36, 14)) + v('kv', 2.4, 'M-17-44l4 44h26l4-44'))).join('') + '<text class="felirat_" x="-54" y="-54">1 rész rizs</text><text class="felirat_" x="32" y="-54">2 rész víz</text>' + O(32, -72, goz()) }),
  szorok: (A, { l }) => { const sz = l.map((n) => Math.max(32, cw(n)) + 8), W = sz.reduce((a, b) => a + b, 0); let x = -W / 2; return { mag: 80, bal: W / 2, jobb: W / 2, b: l.map((n, i) => { x += sz[i]; const cx = Math.round(x - sz[i] / 2); return O(cx, 0, `<g transform="scale(1.15)">${szoro(n)}</g>`) + cedula(cx, -68, n); }).join('') }; },
  tanyer: (A, o) => { const w = o.w || 168, d = o.darab || []; return alkot(A, o, o.egesz ? -66 : -48, Math.min(w, 150), 8, el('rva', 0, -7, w / 2, 8) + el('rv', 0, -11, w / 2, 9) + el('rva', 0, -11, w * 0.36, 5.5) + (o.egesz ? O(0, d.length ? -22 : -12, egeszben(A, o.egesz, w * 0.8, o.m || 52)) : '') + (o.csoport ? csoport(A, o.csoport, w * 0.86, -9, 40) : '') + O(0, -9, mezo(d, w * 0.74, o.h || 34, w / 6, 0.45)), w / 2, w / 2); },
  halom: (A, { mit, db = 4, ra }) => { const vastag = mit === 'kispalacsinta', w = vastag ? 88 : 104, d = vastag ? 13 : 3.6; return { mag: 46 + db * d, bal: 74, jobb: 74, b: el('rva', 0, -7, 74, 8) + el('rv', 0, -11, 74, 9) + [...Array(db)].map((_, i) => dob(A, mit, i % 2 ? 2 : -2, -9 - i * d, w, 40)).join('') + (ra ? O(0, -14 - db * d, mezo(ra, 78, 18, 14, 0.5)) : '') }; },
  kenyer: (A, o) => ({ mag: 98, bal: 58, jobb: o.ken ? 84 : 58, b: O(-4, 0, `<g transform="scale(1.250)">${kenyerlap(o.pirit ? 'rs' : 'rsf')}${o.ken ? p(o.ken, 'M-31-14c-2-8 1-18-2-28-6-10 0-22 12-23 14-2 30 2 42-1 16 0 18 16 10 23-4 6 0 16-2 24-3 6-14 3-24 4s-32 6-36 1z') : ''}${o.darab ? O(0, -10, mezo(o.darab, 66, 48, 16)) : ''}</g>`) + (o.ken ? mz('ken', O(18, -40, `<g transform="scale(-.62 .62)">${p('ac', 'M-78-12h70c8 0 10 12 0 12h-70z') + p('rc', 'M-78-13h-36c-8 0-8 14 0 14h36z')}</g>`, -24)) : '') }),
  // Rétegek alulról fölfelé, széthúzva, hogy látszódjon a sorrend
  torony: (A, { l, w = 100 }) => { let y = 0; const r = Math.min(7, (158 - l.reduce((a, n) => a + RETEG[n][0], 0)) / l.length); return { mag: l.reduce((a, n) => a + RETEG[n][0] + r, 0), bal: w / 2, jobb: w / 2, b: l.map((n, i) => { const b = mz('esik', O(0, Math.round(y), RETEG[n][1]), ` style="--i:${i}"`); y -= RETEG[n][0] + r; return b; }).join('') }; },
  formaz: (A, { mit, db = 4 }) => ({ mag: 60, bal: 96, jobb: 96, b: O(0, 0, deszka(192)) + O(-62, -14, gomboly(20, ['rp', 'rpa'])) + [...Array(db)].map((_, i) => { const s = Math.ceil(db / 2), so = i < s ? 0 : 1; return mz('esik', dob(A, mit, -14 + (i % s + 0.5) * (102 / s) + so * 3, so ? -12 : -26, Math.min(48, 92 / s + 6), 24), ` style="--i:${i}"`); }).join('') }),
  deszkan: (A, o) => { const w = o.w || 160; return alkot(A, o, -70, w, 8, deszka(w) + O(0, -15, egeszben(A, o.egesz, w - 24, o.m || 50)) + (o.kes ? O(24, -52, `<g transform="scale(.7)">${mz('kes', kes())}</g>`, -14) : ''), w / 2, o.kes ? Math.max(w / 2, 112) : w / 2, o.kes ? 84 : 0); },
  klopfol: (A, { mit }) => ({ mag: 110, bal: 80, jobb: 84, b: O(0, 0, deszka(156)) + dob(A, mit, -14, -14, 76, 54) + O(10, -66, mz('utes', te('fa', 10, -9, 62, 9, 4) + te('faa', 10, -4, 62, 4, 2) + p('ac', 'M-16-22h28v36h-28z') + p('aca', 'M2-22h10v36H2z') + p('acs', 'M-16 14l3.500 6 3.500-6 3.500 6 3.500-6 3.500 6 3.500-6 3.500 6 3.500-6z')), -16) }),
  nyujt: () => ({ mag: 48, bal: 66, jobb: 66, b: `<g transform="scale(.86)">${el('rv', 0, -8, 76, 8, ' opacity=".5"') + el('rsa', 0, -11, 66, 11) + el('rsf', 0, -15, 66, 11) + O(4, -24, mz('gordul', nyujtofa()))}</g>` }),
  pizza: (A, o) => alkot(A, o, -40, 116, 10, el('rv', 0, -7, 66, 7, ' opacity=".5"') + O(0, -5, pizzalap(120, o.db ?? 4)), 66, 66),
  pihen: () => ({ mag: 106, bal: 74, jobb: 74, b: tal(p('rsf', DOMB)) + mz('lepel', p('rsf', 'M-73-44C-66-84-38-104 0-104S66-84 73-44c-8 8-16 8-24 1-8 7-16 7-24 0-8 7-17 7-25 0-8 7-17 7-25 0-8 7-16 7-24 0-8 7-16 7-24-1z') + p('rs', 'M28-100C54-92 68-72 73-44c-8 8-16 8-24 1-3 3-6 4-9 5 4-24 2-46-12-62z') + v('kp', 4, 'M-69-58c22 10 46 14 69 14s47-4 69-14') + v('kp', 1.8, 'M-66-67c22 10 44 14 66 14s44-4 66-14') + v('ks', 2, 'M-34-92c-8 8-13 18-15 28M-6-98c-3 12-4 24-3 36')) }),
  // Lapos palacsinta a töltelékkel, mellette a feltekert kész darab
  tolt: () => ({ mag: 100, bal: 72, jobb: 72, b: O(0, 0, el('rva', 0, -7, 72, 8) + el('rv', 0, -11, 72, 9)) + O(0, -10, roló(104, 'rsf', 'rsa', 'rv')) + O(-4, -26, roló(96, 'rsf', 'rsa', 'rv')) + O(0, -66, mz('esik', lap(126, 'rsf', 'rsa') + O(0, -15, mezo(['turo/morzsa'], 92, 15, 16, 0.4)), ' style="--i:0"')) }),
  taco: (A, o) => alkot(A, o, -92, 128, 12, O(7, -6, p('rsa', 'M-56 0c0-46 22-72 56-72S56-46 56 0z')) + [...Array(17)].map((_, i) => { const t = (i + 0.5) / 17, x = -48 + 100 * t, y = -10 - 64 * Math.sin(Math.PI * t) ** 0.7, s = ['csirkemell/huscsik!', 'paradicsom/kocka', 'cheddar/reszelt', 'hagyma/kocka'][i % 4], [n, f] = s.replace('!', '').split('/'); return O(+x.toFixed(1), +y.toFixed(1), FORMA[f](((s.endsWith('!') && SULT[n]) || SZINE[n]).split(' ')), (i * 47) % 90 - 45); }).join('') + p('rs', 'M-60 0c0-44 22-68 56-68S52-44 52 0z') + p('rsf', 'M-52-8C-50-40-32-60-6-62-26-52-38-34-40-8z') + [[-20, -20], [6, -34], [22, -14], [-8, -46], [34, -30]].map(([x, y]) => el('rsa', x, y, 4, 3)).join('')),
  negyedek: (A) => ({ mag: 84, bal: 90, jobb: 96, b: O(0, 0, deszka(180)) + [[-61, 0], [-20, -4], [21, 0], [61, -4]].map(([x, y], i) => O(x, -14 + y, `<g transform="scale(.82)">` + p('rsa', 'M-26 0L4-34 26 0z') + p('rn', 'M-26 0h52l-3 5-7-2-6 4-8-4-8 4-9-3-6 3z') + p('rs', 'M-24-3L4-34 24-3z') + el('rsa', 2, -14, 3, 2) + el('rsa', -8, -8, 3, 1.8) + el('rsa', 10, -9, 2.6, 1.8) + '</g>', i % 2 ? 5 : -4)).join('') + O(8, -50, `<g transform="scale(.7)">${mz('kes', kes())}</g>`, -20) }),
  poharak: (A, { c, db = 3 }) => ({ mag: 58, bal: db * 22, jobb: db * 22, b: [...Array(db)].map((_, i) => O((i - (db - 1) / 2) * 42, 0, `<g transform="scale(1.2)">${pohar(c)}</g>`)).join('') }),
  papir: () => ({ mag: 84, bal: 34, jobb: 40, b: el('rva', 4, -4, 34, 5) + te('rv', -28, -76, 56, 74, 3) + te('rva', 12, -76, 16, 74, 3) + el('rva', 0, -76, 28, 7) + el('faa', 0, -76, 10, 3) + p('rv', 'M28-70h10v62l-3-3-3 3-4-3z') + v('krn', 1.6, 'M-22-20h30M-22-58h30', ' stroke-dasharray="4 4"') }),
  tor: (A, { mit }) => ({ mag: 100, bal: 62, jobb: 62, b: el('rva', 0, -7, 62, 8) + el('rv', 0, -11, 62, 9) + O(0, -10, mezo([mit + '/pote'], 88, 24, 20, 0.4)) + O(18, -40, mz('villa', O(0, -12, villa(), 180)), 16) }),
};

const JELENET = {
  // Tálban összeállítani, és ha pihennie kell, a hűtőbe tenni
  gyur: (A, { be, all = [], perc }) => arnyek(112, 62) + all.map((n, i) => aru(A, n, 28 + i * 164, 0, i ? 54 : 84)).join('') + esik(be.map((n, i) => aru(A, n, 112 + (i - (be.length - 1) / 2) * 46, -112 - (i % 2) * 18, n === 'vaj' ? 25 : 36, (i - (be.length - 1) / 2) * 12)))
    + O(112, 0, tal(p('rsf', DOMB) + p('rs', 'M22-97c22 5 36 16 38 35-9 5-22 7-38 8 12-14 12-30 0-43z') + kockak(szorva(13, 92, 22).map(([x, y, f]) => [x, y - 73, f]), ['rs', 'rv', 'rsa'], 6))) + (perc ? arnyek(310, 46) + O(314, 0, huto(O(-3, -42, gomboly(18)))) + O(208, -132, ora(perc)) + ivnyil(188, -44, 226, -44, -14) : ''),
  reszel: (A, { mit, be = [], szor }) => arnyek(84, 76) + O(84, 0, deszka(152)) + O(66, -16, reszelo()) + O(106, -60, mz('reszel', aru(A, mit, 0, 22, 44, 24))) + O(74, -14, reszelek(halom(0, 84, 22, 20), RESZELEK[mit])) + ivnyil(150, -56, 184, -84, -16) + arnyek(268, 62)
    + O(268, 0, tal(p('rs', LAPOS) + reszelek(szorva(26, 100, 14).map(([x, y, f]) => [x, y - 71, f - 45]), RESZELEK[mit]))) + esik(be.map((n) => aru(A, n, 234, -96, 42, -8))) + (szor ? O(292, -100, hull(szor, 11, 28, 22)) + O(302, -106, mz('szor', szoro(szor)), -140) + cimke(330, -150, szor) : ''),
  // Tepsibe rétegezve, a tetejére most kerül a nyújtott tészta
  terit: (A, { mit }) => arnyek(166, 124) + O(166, 0, tepsi(p('rsf', 'M-110-30L-106-8C-104-5-102-4-98-4H98c4 0 6-1 8-4l4-22-8-2-6 18H-96l-6-18z') + p('rs', 'M-96-14H96l5-16c-30-5-60-8-100-8s-72 3-102 8z') + reszelek(szorva(44, 186, 15).map(([x, y, f]) => [x, y - 24, f - 45]), RESZELEK[mit]), 236))
    + mz('lepel', O(166, 0, p('rsa', 'M-112-40C-60-49 0-51 44-51 76-51 84-68 88-90l12 2C98-60 84-43 46-43 0-43-60-41-112-33z') + p('rsf', 'M-112-43C-60-52 0-54 44-54 76-54 84-70 88-93l12 2C98-62 84-46 46-46 0-46-60-44-112-36z'))) + mz('gordul', O(266, -90, nyujtofa())) + ivnyil(196, -92, 154, -72, -14),
  sut: (A, { fok, perc }) => arnyek(76, 56) + O(76, 0, pite(108, true)) + O(80, -72, mz('villa', O(0, 0, villa(), 180))) + O(38, -132, ora(perc)) + ivnyil(136, -36, 152, -36, 0) + arnyek(264, 94) + O(264, 0, suto(fok, O(0, -32, pite(112)))),
  // Deszkán felvágni, zsiradékon párolni, tűzről levéve fűszerezni
  parol: (A, { mit, szor }) => arnyek(82, 72) + O(82, 0, deszka(148)) + aru(A, mit, 26, -14, 44) + O(76, -14, kockak(halom(0, 74, 24, 22), SZELET[mit], 7)) + O(86, -15, mz('kes', kes())) + ivnyil(88, -56, 184, -98, -34) + arnyek(276, 62) + O(276, 0, tuzhely(2)) + (szor ? O(276, -25, v('kv', 3, 'M-30 0V-14M-30-14l-5 5M-30-14l5 5M30 0V-14M30-14l-5 5M30-14l5 5')) : '')
    + O(276, szor ? -44 : -22, labas(szaft('rs', 12) + kockak(szorva(26, 80, 16).map(([x, y, f]) => [x, y - 17, f]), SZELET[mit], 7) + (szor ? kockak(szorva(18, 78, 6, 5).map(([x, y, f]) => [x, y - 27, f]), ['rp', 'rpa', 'rn'], 4) : ''))) + (szor ? O(278, -128, hull(szor, 12, 24, 26)) + O(288, -128, mz('szor', szoro(szor)), -140) + cimke(330, -152, szor) : ''),
  belerak: (A, { be, alap = 'rna', szor }) => arnyek(180, 66) + O(180, 0, tuzhely(1)) + O(180, -22, labas(szaft(alap, 14) + be.slice(0, 2).map((n, i) => aru(A, n, i ? 20 : -18, -12, 34, i ? 12 : -10)).join(''))) + esik(be.map((n, i) => aru(A, n, 180 + (i - (be.length - 1) / 2) * 60, -112 - (i % 2 ? 14 : 0), 44, (i - 1) * 12)))
    + be.slice(2).map((n, i) => aru(A, n, 60 - i * 34, 0, 60)).join('') + (szor ? aru(A, be[0], 306, 0, 50) : ''),
  fedo: (A, { be, alap = 'rna', perc, viz }) => arnyek(166, 66) + O(166, 0, tuzhely(1)) + O(166, -22, labas(szaft(alap, 40) + be.map((n, i) => aru(A, n, (i - (be.length - 1) / 2) * 40, -14 - (i % 2) * 8, 32, (i - 1) * 10)).join('') + buborek())) + O(166, -101, mz('fedo', fedo())) + O(238, -118, goz()) + (viz ? arnyek(48, 22) + O(48, 0, kancso(0.45)) : '') + O(310, -96, ora(perc)),
  simara: (A, { be, vissza }) => arnyek(112, 100) + aru(A, be[0], 32, 0, 54) + aru(A, be[1], 190, 0, 70) + O(112, 0, `<g transform="scale(.9)">${tal(p('rv', 'M-61-62c10-9 34-12 61-12s51 3 61 12c-9 5-33 8-61 8s-52-3-61-8z') + v('kva', 2.5, 'M-34-64c14-5 34-6 50-3M-18-60c14-3 30-3 42 0'))}</g>`) + mz('esik', dob(A, 'merokanal', 84, -88, 46, 46, 0), ' style="--i:0"') + O(126, -57, mz('kever', habvero()), 14)
    + (vissza ? ivnyil(176, -96, 262, -100, -26) + arnyek(288, 60) + O(288, 0, tuzhely(1)) + O(288, -22, `<g transform="scale(.9)">${labas(szaft(vissza, 40, aru(A, 'csirkecomb', -14, -12, 34, -10) + aru(A, 'csirkecomb', 20, -13, 32, 12) + el('rv', 2, -47, 26, 5) + v('kva', 2.2, 'M-14-47c4-4 28-4 28 0s-20 4-20 1 8-3 12-1') + buborek()))}</g>`) : ''),
  // Állomások egymás mellett, ha kell, kicsinyítve; a '>' helyére nyíl kerül
  sor: (A, l) => { const elso = JELENET.sora(A, l), m = +/scale\(([\d.]+)/.exec(elso)[1]; if (m >= 0.92 || !/cedula|felirat_/.test(elso)) return elso; BETU = Math.min(1.25, 0.95 / m); try { return JELENET.sora(A, l); } finally { BETU = 1; } },
  sora: (A, l) => { const al = []; let nyil = 0; for (const x of l) { if (x === '>') nyil = 1; else { al.push({ ...ALLOMAS[x[0]](A, x[1] || {}), nyil }); nyil = 0; } }
    // Szűk helyen az óra faliórának kerül az alacsony állomás fölé, az edény felőli végére
    const io = al.findIndex((a) => a.ora), ala = al.findIndex((a) => a.mag <= 66 && a.bal + a.jobb > 120); if (io > 0 && ala >= 0 && al.reduce((s, a) => s + a.bal + a.jobb, 0) > 330) { const a = al[ala], [o] = al.splice(io, 1); a.b += O(ala < io ? a.jobb - o.jobb : o.bal - a.bal, -o.ora, o.b); a.mag = 106 + o.ora; }
    const sz = al.reduce((s, a) => s + a.bal + a.jobb, 0), nyilak = al.filter((a) => a.nyil).length, koz = al.length - 1, m = Math.min(1.35, 168 / Math.max(...al.map((a) => a.mag)), 350 / (sz + nyilak * 34 + (koz - nyilak) * 8)), hely = 360 / m, tobb = Math.min(26, Math.max(0, hely - sz - nyilak * 34 - (koz - nyilak) * 8) / (koz + 2)); let x = (hely - sz - nyilak * 34 - (koz - nyilak) * 8 - koz * tobb) / 2;
    return `<g transform="scale(${m.toFixed(3)})">${al.map((a, i) => { const k = i ? (a.nyil ? 34 : 8) + tobb : 0, x0 = x; x += k + a.bal; const r = (a.lebeg ? '' : arnyek(Math.round(x), Math.round(Math.min(a.bal, a.jobb) * 0.9))) + O(Math.round(x), 0, a.b); x += a.jobb; return r + (a.nyil ? ivnyil(Math.round(x0 + 4), -62, Math.round(x0 + k - 7), -62, -12) : ''); }).join('')}</g>`; },
};
// Egy lépés képe. A pult széle és a hímzett csík a stíluslapban van.
const jelenet = (A, [nev, o]) => `<div class="jelenet"><svg viewBox="0 -172 360 172" aria-hidden="true">${JELENET[nev](A, o)}</svg></div>`;
// Egy hozzávaló vagy kamrai dolog magában, a tálalás képéhez
const kisrajz = (A, n) => { const [w, h] = KAMRA[n] || A.meret[n]; return `<svg viewBox="${-w / 2} ${-h} ${w} ${h}" style="aspect-ratio:${w}/${h}">${dob(A, n, 0, 0, w, h)}</svg>`; };

return { jelenet, kisrajz };
})();
// Az oldalak részei szövegként. Ugyanez fut az építéskor (kész HTML) és a böngészőben (frissítés).



const e = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nagy = (s) => s[0].toUpperCase() + s.slice(1);
const kis = (s) => s[0].toLowerCase() + s.slice(1);
// Szűk helyen az összetétel határán törjön a hosszú név, ne akárhol
const tor = (s) => e(s).replace(/(\p{L}{4,})(gyökér|uborka|konzerv|burgonya|oldalas|mogyoró|hagyma|cukor|szárny|lábszár|tejszín|marhahús|paradicsom|buci|káposzta|kukorica)$/u, '$1&shy;$2');
// Az ételek nevében is csak itt törhet a szó
const nevtor = (s) => e(s).replace(/(\p{L}{4,})(főzelék|leves|pecsenye|szendvics|pörkölt|golyók|szárny|saláta)/gu, '$1&shy;$2');
const rajz = (A, n) => `<svg class="rajz" aria-hidden="true" viewBox="0 0 ${A.meret[n].join(' ')}" style="--w:${A.meret[n][0]};--h:${A.meret[n][1]}"><use href="#r-${n}"/></svg>`;
const gomb = (t, v, belso, { be, cl = '', cimke, tilt, nyitva } = {}) => `<button type="button" class="g ${cl}" id="${t}-${e(v)}" data-t="${t}" data-v="${e(v)}"${be === undefined ? '' : ` aria-pressed="${be}"`}${nyitva === undefined ? '' : ` aria-expanded="${nyitva}"`}${cimke ? ` aria-label="${e(cimke)}"` : ''}${tilt ? ' disabled' : ''}>${belso}</button>`;
const jelolo = (t, v, felirat, be) => `<label class="pipa"><input type="checkbox" id="${t}-${e(v)}" data-t="${t}" data-v="${e(v)}"${be ? ' checked' : ''}><span>${e(felirat)}</span></label>`;
const csoport = (nev, cl, belso) => `<div role="group" aria-label="${e(nev)}" class="${cl}">${belso}</div>`;
const nev = (A, k) => A.hozzavalok[k].nev;
const termeknev = (t) => e(t[1].replace(/(\d) (?=(kg|dkg|g|ml|l|db|cm)(?!\p{L}))/gu, '$1\u00a0')); // a szám és a mértékegysége egy sorban marad
const nelkul = (A, l) => (l.length > 2 ? l.length + ' dolog' : felsorol(l.map((k) => kis(nev(A, k))))) + ' nélkül';
const hianyos = (n) => `részösszeg, ${n} ár hiányzik`;
// Van-e jobb bolt annál, ahol most számolunk: amelyikben többnek van ára, vagy ugyanez kevesebb. Hiányos kosarat összeggel nem hasonlítunk össze.
function jobbhol(A, { l: [j], v }) {
  const n = j.hianyzik.length, mit = n < v.hianyzik.length ? (n ? `csak ${n} ár hiányzik` : `az egész ${ft(j.ossz)}`) : !v.hianyzik.length && j.ossz < v.ossz ? `${ft(v.ossz - j.ossz)}-tal olcsóbb` : '';
  return mit && gomb('valt', A.boltok[j.b], `${nagy(HOL[A.boltok[j.b]])} ${mit}`, { cl: 'szoveg' });
}
// Egy kosár, egy bolt: amíg van benne valami, az étel és a hét is ott számol, ha a látogató mást nem választ. Így annyi kerül a kosárba, amennyi a gombon áll.
// A kézzel választott terméknek is a kosár a gazdája: a lap (s.csere) csak azt tudja, amit ott helyben választottak, a kettőt mindig itt rakjuk össze.
const valasztva = (s) => ({ ...s, csere: { ...s.kos.csere, ...s.csere } });
const egyboltban = (s) => ({ ...valasztva(s), bolt: s.bolt || s.kos.bolt });
const mashova = (s, bolt) => !!s.kos.bolt && s.kos.bolt !== bolt;
const atkerul = (s, bolt) => (mashova(s, bolt) ? `<div class="atkerul" id="atkerul"><p>A kosarad ${HOL[s.kos.bolt]} van, ezzel az egész átkerül ${HOL[bolt].slice(0, -1)}.</p>${gomb('valt', '', `Maradok ${HOL[s.kos.bolt]}`, { cl: 'szoveg' })}</div>` : '');
const bol = (bolt) => HOL[bolt].replace(/ban$/, 'ból').replace(/ben$/, 'ből');
const etel = (A, id) => A.receptek.find((r) => r.id === id);
// Ahogy az étel a kosárban van: a kosárból így nyílik meg, és forgatás közben is ez áll vissza. A kézzel választott termék akkor is a kosáré, ha az étel még nincs benne.
function betett(kos, r) {
  const [, fo, megvan = [], melle = []] = kos.et.find((x) => x[0] === r.id) || [];
  return { fo, megvan, melle, csere: Object.fromEntries(Object.entries(kos.csere || {}).filter(([x]) => { const k = x.split('.')[0]; return r.h[k] || r.melle.includes(k); })) };
}

const hirdetes = (A) => (A.hirdetes ? '<aside class="hirdetes" aria-label="Hirdetés">Hirdetés helye</aside>' : '');
const hanyan = (s, i = FOK.indexOf(s.fo)) => `<div class="hanyan" role="group" aria-label="Hány főre">${gomb('foki', '1', '\u2212', { cimke: 'Kevesebb főre', tilt: i < 1 })}<b>${s.fo} fő</b>${gomb('fobe', '1', '+', { cimke: 'Több főre', tilt: i === FOK.length - 1 })}</div>`;
const fok = (s) => csoport('Hány főre', 'csik szamok', FOK.map((n) => gomb('fo', n, n, { be: n === s.fo, cimke: n + ' fő' })).join(''));
const receptUt = (A, s, r) => { const h = cimbe(s); return `${A.gyoker || ''}recept/${r.id}.html${h ? '#' + h : ''}`; };
const ido = (p) => (p < 60 ? p + ' perc' : (p % 60 === 0 ? p / 60 : p % 60 === 30 ? (p - 30) / 60 + ' és fél' : Math.floor(p / 60)) + ' óra' + (p % 30 ? ' ' + (p % 60) + ' perc' : ''));
const HANY = ['', 'egy', 'két', 'három', 'négy', 'öt', 'hat'];

// Jelek szöveg mellé: az óra annyira telt, amennyi idő kell (egy órától tele); egy fakanál könnyű, két keresztbe tett gyakorlatot kér.
const ora = (p) => { const a = (Math.min(p, 59.99) / 30) * Math.PI, x = 12 + 8 * Math.sin(a), y = 13 - 8 * Math.cos(a); return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9.500 1h5M12 1v3" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="13" r="9.500" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 13V5a8 8 0 ${p > 30 ? 1 : 0} 1 ${+(x - 12).toFixed(2)} ${+(y - 5).toFixed(2)}z" fill="currentColor"/></svg>`; };
const kanal = (n) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">${(n > 1 ? [38, -38] : [38]).map((f) => `<g transform="rotate(${f} 12 12)"><ellipse cx="12" cy="5.500" rx="3.700" ry="4.700"/><rect x="10.900" y="9" width="2.200" height="14" rx="1.100"/></g>`).join('')}</svg>`;
const jel = (rajz_, szoveg) => `<span class="jel">${rajz_}<span>${szoveg}</span></span>`;
const idojel = (r) => jel(ora(r.perc), ido(r.perc));

// Az étel tányérja. Amihez nincs hű fotó, ott üres tányéron az alapanyag rajza áll. k: listába való kis kép.
const tany = (A, r, siet, k) => (r.foto ? `<img class="tany" src="${A.gyoker || ''}kep/${k ? 'k' : 't'}/${r.id}.webp" alt="" width="${k ? 160 : 480}" height="${k ? 160 : 480}"${siet ? (siet > 1 ? ' fetchpriority="high"' : '') : ' loading="lazy"'} decoding="async">` : `<span class="tany ures">${rajz(A, r.rajz)}</span>`);

// Polccímke: mi az, mennyi a polcon, mennyi volt. Zöld, ha ma akciós.
function arsor(h, t, kartya) {
  const p = polcar(t, h.me, kartya);
  return `<b>${p.kb ? 'kb.\u00a0' : ''}${ft(p.uj)}${p.egys ? `<small>${p.egys}</small>` : ''}</b>${p.kartyas ? '<span class="kartyas">kártyával</span>' : ''}${p.regi ? `<span class="volt"><s>${ft(p.regi)}</s> \u2212${p.szaz}%</span>` : ''}`;
}
function lapcimke(A, k, t, kartya, also = '') {
  const h = A.hozzavalok[k], p = t && polcar(t, h.me, kartya);
  return `<span class="lap${p?.regi ? ' ak' : ''}"><span class="lnev">${tor(h.nev)}${p?.csomag ? ` <small>${p.csomag}</small>` : ''}</span>${t ? arsor(h, t, kartya) : '<b class="nincs">nincs mai ára</b>'}${also ? `<em>${also}</em>` : ''}</span>`;
}

// Az egyetlen zöld cédula: amit a kasszánál fizetsz, és amennyi akció nélkül lenne
function cedula(v, felirat, plusz = '') {
  return `<p class="cedula"><span>${felirat}</span><strong>${ft(v.ossz)}</strong>${v.hianyzik.length ? `<span>${hianyos(v.hianyzik.length)}</span>` : ''}${v.akcio > 0 ? `<span>akció nélkül <s>${ft(v.ossz + v.akcio)}</s></span><span>spórolsz <b>${ft(v.akcio)}</b></span>` : ''}${plusz}</p>`;
}

// A kezdőlap mai ajánlata: boltonként egy cédula, a legolcsóbb zöld. Ugyanazzal a létszámmal és kártyával számol, amivel az étel megnyílik.
function maiAjanlat(A, s) {
  const r = etel(A, A.ma.id), l = kosarak(A, igeny(A, [r], s.fo), { kartya: s.kartya }), v = rangsor(l)[0];
  return {
    mondat: `${r.nev}, ${s.fo} főre. ${nagy(HANY[l.length])} boltban számoltuk ki, ${HOL[A.boltok[v.b]]} jön ki a legolcsóbban.`,
    cimkek: l.map((x) => `<span${x === v ? ' class="jo"' : ''}>${A.boltok[x.b]}<b>${ft(x.ossz)}</b>${x.hianyzik.length ? '<small>részösszeg</small>' : ''}</span>`).join(''),
  };
}

const beall = (s) => ({ kartya: s.kartya, csere: s.csere, megvan: s.megvan });
function kosarkep(A, s, kell) {
  const l = rangsor(kosarak(A, kell, beall(s))), v = l.find((x) => A.boltok[x.b] === s.bolt) || l[0];
  return { l, v, bolt: A.boltok[v.b] };
}

/* ---------- Asztal: minden étel itt nyílik meg ---------- */
const FULEK = { hozzavalok: 'Hozzávalók', melle: 'Mellé', boltok: 'Boltok', lepesek: 'Elkészítés' };
const temaja = (A, id) => (id === A.ma.id ? 'mai' : Object.keys(A.temak).find((k) => !['mai', 'filler'].includes(k) && A.temak[k].etelek.includes(id)));
// A tányér helye az asztalon: hányadik a középsőtől. A sor körbeér, ezért mindig a közelebbi oldalra kerül.
const helye = (i, kozep, db) => i + db * Math.round((kozep - i) / db);
const tanyerok = (A, s) => { const l = A.temak[s.tema].etelek, c = l.indexOf(s.recept); return l.map((id, i) => { const r = etel(A, id), h = helye(i, c, l.length); return `<a class="tanyer${h === c ? ' elol' : Math.abs(h - c) > 1 ? ' tavol' : ''}" style="--h:${h - c}" href="${A.gyoker}recept/${id}.html" data-i="${i}" aria-label="${e(r.nev)}"${h === c ? '' : ' tabindex="-1"'}>${tany(A, r, h === c ? 2 : Math.abs(h - c) < 2)}</a>`; }).join(''); }; // a szemben lévő tányér a lap fő képe, az töltődjön elsőnek
const temasor = (A, s) => Object.entries(A.temak).map(([k, t]) => `<a href="${A.gyoker}tema/${k}.html" data-tema="${k}"${k === s.tema ? ' aria-current="true"' : ''}>${e(t.nev)}</a>`).join('');
// Ahogy egy étel az asztalon megnyílik: ezzel számol a teljes asztal névkártyája is, hogy a kettőn ugyanaz az ár álljon
const tiszta = (A, s, id) => ({ recept: id, nyitva: null, bolt: null, nem: [], ...betett(s.kos, etel(A, id)), fo: s.fo, csere: {} });
// Az elkészítés egy lépése: rajzolt jelenet, alatta a szöveg, és ha van róla valódi fotó, az kerek tányérként a szöveg mellett
const lepesszoveg = (A, l, f) => `<div class="lep">${f ? `<img class="muv" src="${A.gyoker}kep/m/${f}.webp" alt="${e(A.muvelet[f])}" width="400" height="400" loading="lazy">` : ''}<p>${e(l)}</p></div>`;
const mellette = (A, l) => (l.length ? [l.filter((_, i) => i % 2), l.filter((_, i) => !(i % 2))].map((x, i) => `<span class="mellek m${i}">${x.map((n) => `<span class="mz-ev">${kisrajz(A, n)}</span>`).join('')}</span>`).join('') : '');
const lepeskep = (A, r, l, k) => `<li>${!k ? '' : k[0] === 'talal' ? `<div class="jelenet talalas" aria-hidden="true"><span class="mz-tanyer">${tany(A, r)}</span><span class="mz-ev">${VILLA}</span><span class="mz-ev">${KES}</span>${mellette(A, k[1].mell || [])}</div>` : jelenet(A, k)}${lepesszoveg(A, l, k?.[2])}</li>`;
const VILLA = '<svg class="ev" aria-hidden="true" viewBox="0 0 16 124"><path class="rv" d="M1 3c0-2 2-2 2 0v20h2.300V3c0-2 1.900-2 1.900 0v20h1.600V3c0-2 1.900-2 1.900 0v20H13V3c0-2 2-2 2 0v25c0 7-3 10-4.500 12l1 78c0 6-7 6-7 0l1-78C4 38 1 35 1 28z"/><path class="rva" d="M13 23V3c0-2 2-2 2 0v25c0 7-3 10-4.500 12l1 78c0 3-1.700 4.500-3.500 4.500V34c3-2 5-5 5-11z"/></svg>', KES = '<svg class="ev" aria-hidden="true" viewBox="0 0 16 124"><path class="rv" d="M5 2c6 5 9 24 8 52H9.500l1 64c0 6-6.500 6-6.500 0z"/><path class="rva" d="M7 5c4 8 5 24 4 49h2C14 26 11 7 5 2zM8 54h1.500l1 64c0 3-1.500 4.500-3 4.500z"/></svg>';
// Páratlan számú étel mellé az üres helyre kenyér kerül, deszkán
const KINALO = '<li class="kinalo" aria-hidden="true"><svg aria-hidden="true" viewBox="0 0 150 96"><path class="faa" fill-rule="evenodd" d="M12 12h104a9 9 0 0 1 9 9v17h12a11 11 0 0 1 0 22h-12v21a9 9 0 0 1-9 9H12a9 9 0 0 1-9-9V21a9 9 0 0 1 9-9zM137 45a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9z"/><path class="fa" fill-rule="evenodd" d="M12 8h104a9 9 0 0 1 9 9v17h12a11 11 0 0 1 0 22h-12v21a9 9 0 0 1-9 9H12a9 9 0 0 1-9-9V17a9 9 0 0 1 9-9zM137 40.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9z"/><path class="ko kfaa" stroke-width="1.5" d="M12 20h40M9 74h58M88 16h28M94 78h24"/><path class="rna" d="M16 50c0-19 17-29 37-29h26c6 0 10 11 10 27S85 77 79 77H53c-20 0-37-9-37-27z"/><path class="rn" d="M16 48c0-19 17-29 37-29h26c6 0 10 11 10 27 0 9-1 16-3 21-20-6-48-3-66-6-2-4-4-8-4-13z"/><path class="ko ksf" stroke-width="4.5" d="M34 30c5 5 7 12 6 20M49 25c5 6 7 14 6 23M64 23c4 6 6 15 5 24"/><ellipse class="rna" cx="80" cy="48" rx="12" ry="29"/><ellipse class="rsf" cx="80.500" cy="48" rx="9" ry="25"/><path class="ko ks" stroke-width="2.5" d="M78 36v.1M83 44v.1M78 53v.1M82 61v.1"/><g transform="rotate(14 101 50)"><ellipse class="rna" cx="101" cy="50" rx="13" ry="27"/><ellipse class="rsf" cx="100" cy="50" rx="10" ry="23.500"/><path class="ko ks" stroke-width="2.5" d="M97 40v.1M103 47v.1M98 56v.1M102 63v.1"/></g><path class="ko kna" stroke-width="2.2" d="M92 82h.1M104 84h.1M112 26h.1M116 30h.1"/></svg></li>';
// Az egész tematika egyszerre: kihúzott asztal felülről, minden tányér mellett evőeszköz és névkártya. A legolcsóbb ára zöld.
function nagyasztal(A, s) {
  const l = A.temak[s.tema].etelek.map((id) => { const { kep: { v }, bolt } = asztalnezet(A, { ...s, ...(id === s.recept ? {} : tiszta(A, s, id)), nagy: false, nyit: false, teljes: false }); return { r: etel(A, id), v, bolt }; });
  const min = Math.min(...l.filter((x) => !x.v.hianyzik.length).map((x) => x.v.ossz));
  return `<h2 class="lathatatlan">A teljes asztal</h2><ul class="hossztabla${l.length > 10 ? ' sok' : ''}" style="--db:${l.length};--osz:${Math.ceil(l.length / 2)}">${l.map(({ r, v, bolt }, i) => `<li><a class="terites" id="teritek-${r.id}" data-i="${i}" href="${A.gyoker}recept/${r.id}.html"${r.id === s.honnan ? ' aria-current="true"' : ''}>${VILLA}${tany(A, r, i < 6)}${KES}<span class="ulteto"><span class="tnev">${nevtor(r.nev)}</span><span class="uar"><b${v.ossz === min && !v.hianyzik.length ? ' class="jo"' : ''}>${ft(v.ossz)}</b> ${v.hianyzik.length ? 'részösszeg' : bolt}</span></span></a></li>`).join('')}${l.length % 2 ? KINALO : ''}</ul>`;
}
function asztalnezet(A, s_) {
  const s = valasztva(s_), r = etel(A, s.recept), alap = kosarkep(A, egyboltban(s), igeny(A, [r], s.fo, s.nem)), kep = s.melle.length ? kosarkep(A, { ...s, bolt: alap.bolt }, kerekit(A, etelnyers(A, r.id, s.fo, s.nem, s.melle))) : alap, { v, bolt } = kep, ar_ = ft(v.ossz);
  if (s.nagy) return { kep, bolt, hir: `A teljes asztal, ${A.temak[s.tema].nev}`, temak: temasor(A, s), nagy: nagyasztal(A, s_), alul: hanyan(s) + gomb('nagy', '0', 'Vissza az ételhez', { cl: 'fo-gomb' }) };
  const ki = {
    kep, bolt, auto: s.kos.bolt || A.boltok[alap.l[0].b], hir: `${r.nev}, ${ar_} ${HOL[bolt]}`,
    temak: temasor(A, s),
    nev: `<h1>${nevtor(r.nev)}</h1><p class="jelek">${idojel(r)}${jel(kanal(r.konnyu ? 1 : 2), r.konnyu ? 'könnyű' : 'gyakorlat kell')}</p>`,
    ara: `${cedula({ ...v, akcio: 0 }, `${s.fo} főre ${HOL[bolt]}`)}<a class="fo-gomb" id="nyitom" href="${A.gyoker}recept/${r.id}.html">Ezt főzöm</a>`,
  };
  if (!s.nyit && !s.teljes) return ki; // telefonon a csukott lapot forgatás közben nem számoljuk
  const kihagy = [...s.nem, ...s.megvan.filter((k) => !s.nem.includes(k))], hely = s.kos.et.findIndex((x) => x[0] === r.id), benn = s.kos.et[hely], cs = (k) => k + '.' + bolt, kell = benn ? etelekhez(A, s.kos.et.slice(hely)) : {}, egyezo = (p, q) => [...p].sort().join() === [...q].sort().join();
  // Ha a szalagról levettek belőle, az étel ne mondja, hogy benne van. Közös hozzávalónál a később betett étel a teljes, a hiány a korábbié: így a most betett étel biztosan benne van.
  const ugyanaz = benn && !mashova(s, bolt) && benn[1] === s.fo && egyezo(benn[2], kihagy) && egyezo(benn[3] || [], s.melle) && Object.keys(etelnyers(A, r.id, s.fo, kihagy, s.melle)).every((k) => (s.kos.db[k] || 0) > kell[k] - 1e-6 && s.csere[cs(k)] === s.kos.csere?.[cs(k)]);
  const volt = s.lattam?.[r.id], ma = volt && rangsor(kosarak(A, igeny(A, [r], 4)))[0], osszeg = `<span class="osszegke">${ar_} <small>${HOL[bolt]}</small>${v.hianyzik.length ? ` <small>${v.hianyzik.length} ár hiányzik</small>` : ''}</span>`;
  const sajat = { ...kep, v: { ...v, tetelek: v.tetelek.filter((x) => r.h[x.k]) } }, jobb = jobbhol(A, kep);
  return {
    ...ki, kihagy,
    fulek: Object.entries(FULEK).map(([k, n]) => `<button type="button" class="g" role="tab" id="ful-${k}" data-t="ful" data-v="${k}" aria-controls="p-${k}" aria-selected="${k === s.ful}"${k === s.ful ? '' : ' tabindex="-1"'}>${n}${k === 'melle' && s.melle.length ? ` (${s.melle.length})` : ''}</button>`).join(''),
    lista: `<p class="halk">Bevásárlólista. Pipáld ki, ami van otthon.</p>` + lista(A, s, sajat, nyers([r], s.fo, s.nem)) + (s.nem.length ? `<p>${e(nagy(nelkul(A, s.nem)))} számolva. ${gomb('nemtorol', '1', 'Mégis kell', { cl: 'szoveg' })}</p>` : ''),
    osszegzes: `${v.hianyzik.length ? `<p>${nagy(hianyos(v.hianyzik.length))}.</p>` : ''}${v.akcio > 0 ? `<p>Az akciókkal <b>${ft(v.akcio)}</b>-ot spórolsz.</p>` : ''}${jobb && s.kos.bolt === bolt ? `<p>A kosarad ${HOL[bolt]} van, ezért ott számolunk.</p>` : ''}${jobb}${volt && volt[0] < A.nap && volt[1] !== ma.ossz && !ma.hianyzik.length ? `<p class="regebben">Legutóbb (${datum(volt[0], false)}) 4 főre ${ft(volt[1])} volt, ma ${ft(ma.ossz)}.</p>` : ''}`,
    melle: mellelista(A, s, r, kep),
    boltok: boltsorok(A, kep) + jelolo('kartya', '1', 'Hűségkártyás árakkal', s.kartya) + masodikbolt(A, s, kep),
    lepesek: `<ol>${r.lepes.map((l, i) => lepeskep(A, r, l, A.lepeskepek[r.id]?.[i])).join('')}</ol><p>A kamrából: ${e(A.kamra[r.id])}.</p>${r.tipp ? `<p>${e(r.tipp)}</p>` : ''}`,
    alul: `${atkerul(s, bolt)}${hanyan(s)}${ugyanaz ? `<a class="fo-gomb" id="benne" href="${A.gyoker}kosar.html">Kosárban ${osszeg}<span class="lathatatlan">, megnyitom a kosarat</span></a>${gomb('kivesz', r.id, '\u00d7', { cl: 'keretes', cimke: 'Kiveszem a kosárból' })}` : gomb('kosarba', r.id, `${benn ? 'Módosítom' : 'Kosárba'} ${osszeg}`, { cl: 'fo-gomb' })}`,
  };
}
// Ami illik az ételhez és ebben a boltban ma van ára, az olcsóbbal kezdve. Amit kért, de itt nincs ára, a végén marad, hogy ki lehessen venni.
function mellelista(A, s, r, { v, bolt }) {
  const l = r.melle.map((k) => { const q = kerekit(A, { [k]: (A.extrak[k] * s.fo) / 4 })[k], t = v.tetelek.find((x) => x.k === k)?.t || olcso(A, k, v.b, q, s.kartya); return { k, q, t, ar: t ? ar(t, q, s.kartya) : Infinity }; }).filter((x) => x.t || s.melle.includes(x.k)).sort((x, y) => x.ar - y.ar);
  if (!l.length) return `<p class="halk">Ami ehhez illene, annak ${HOL[bolt]} ma nincs friss ára.</p>`;
  return l.map(({ k, q, t, ar: x }) => { const h = A.hozzavalok[k], be = s.melle.includes(k), p = t && polcar(t, h.me, s.kartya), m = t && mennyit(t, q, h.me); return `<div class="tetelsor${p?.regi ? ' akcios' : ''}" id="ms-${k}">${rajz(A, k)}<span class="mi"><b>${tor(h.nev)}</b><small>${t ? m || p.csomag : 'Itt nincs mai ára.'}</small></span><span class="tetelar">${t ? `<b>+${ft(x)}</b>${p.regi ? `<span class="szaz">\u2212${p.szaz}%</span>` : ''}` : ''}</span>${gomb('melle', k, be ? PIPA : '+', { cl: 'plusz', be, cimke: `${h.nev}, ${be ? 'mégsem kérem' : 'kérem mellé'}` })}</div>`; }).join('');
}
const PIPA = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 13 5 5L20 6" fill="none" stroke="currentColor" stroke-width="3"/></svg>';

/* ---------- Ételek: szűrhető lista ---------- */
const SZURO = { fo: 4, alk: '', rang: 'olcso', keret: 1500, perc: 0, konnyu: false, ki: [], kartya: false, nem: [], megvan: [] };
const HATTER = ['fo', 'alk', 'rang']; // ezektől nem esik ki étel, nem számítanak szűrésnek
function etellap(A, s) {
  const f = s.f, { jo, ki } = szur(A, f), hany = Object.keys(SZURO).filter((k) => !HATTER.includes(k) && JSON.stringify(f[k]) !== JSON.stringify(SZURO[k])).length;
  // Gépelés nélkül csak a „Van otthon” ajánl: azt, ami a legtöbb receptben benne van
  const valaszto = (mezo, ir) => {
    const van = f[mezo], sz = ir.trim().toLowerCase(), mibol = sz ? A.hasznalt.filter((k) => nev(A, k).toLowerCase().includes(sz)) : mezo === 'megvan' ? A.gyakori : [], l = mibol.filter((k) => !van.includes(k)).slice(0, 5);
    return csoport(mezo === 'nem' ? 'Ezt nem eszem' : 'Van otthon', 'kivett', van.map((k) => gomb('ki' + mezo, k, e(nev(A, k)) + ' \u00d7', { be: true, cl: 'szoveg', cimke: nev(A, k) + ', mégsem' })).join('') + l.map((k) => gomb('be' + mezo, k, '+ ' + e(nev(A, k)), { be: false, cl: 'szoveg', cimke: nev(A, k) })).join('')) + (sz && !l.length ? `<p>${mibol.length ? 'Ezt már kiválasztottad.' : 'Ilyen hozzávaló egyik receptben sincs.'}</p>` : '');
  };
  const cim = jo.length ? `${jo.length} étel` : 'Semmi nem fér bele', egyezik = (x) => JSON.stringify({ ...SZURO, ...x }) === JSON.stringify(f);
  const okok = {}; for (const x of ki) okok[x.ok] = (okok[x.ok] || 0) + 1;
  const csel = Object.entries(okok).sort((x, y) => y[1] - x[1])[0];
  return {
    hir: cim, nyitva: !!s.szuro,
    alk: csoport('Mikorra', 'fulek', [['', 'Mind'], ...Object.entries(A.alkalmak)].map(([k, n]) => gomb('alk', k, e(n), { be: k === f.alk })).join('')),
    hogyan: `${f.fo} főre, ${f.rang === 'akcio' ? 'a legnagyobb akcióval' : 'az olcsóbbal'} kezdve`,
    fok: fok(f), szuro: gomb('szuro', '1', `Szűrés${hany ? ` (${hany})` : ''}`, { cl: 'keretes', nyitva: !!s.szuro }),
    rang: csoport('Sorrend', 'csik', [['olcso', 'Legolcsóbb elöl'], ['akcio', 'Legnagyobb akció elöl']].map(([k, n]) => gomb('rang', k, n, { be: k === f.rang })).join('')),
    keretSz: f.keret >= SZURO.keret ? 'mindegy' : ft(f.keret), idok: csoport('Idő', 'csik', [[0, 'Mindegy'], [30, '30 perc'], [60, '1 óra']].map(([n, x]) => gomb('perc', n, x, { be: n === f.perc })).join('')),
    boltok: csoport('Boltok', 'ketoszlop', A.boltok.map((x) => jelolo('boltki', x, x, !f.ki.includes(x))).join('')),
    nem: valaszto('nem', s.irnem), otthon: valaszto('megvan', s.irmegvan), kesz: gomb('szuro', '0', jo.length ? `Mutasd (${cim})` : cim, { cl: 'fo-gomb' }),
    torles: hany ? gomb('szurotorol', '2', 'Szűrők törlése', { cl: 'szoveg' }) : '',
    mentett: s.mentett.length ? csoport('Mentett szűrők', 'kivett', s.mentett.map(([n, x], i) => gomb('kesz', i, e(n), { be: egyezik(x), cl: 'szoveg' })).join('')) : '',
    uzenet: e(s.uzenet) + (s.mentett.some(([, x]) => egyezik(x)) ? ` ${gomb('mentettorol', '1', 'Ezt a szűrőt törlöm', { cl: 'szoveg' })}` : ''),
    racs: jo.length ? `<ul class="etelek">${jo.map((x, i) => etelsor(A, s, x, i)).join('')}</ul>${hany ? `<p class="szurve">${ki.length} étel kiesett. ${gomb('szurotorol', '1', 'Szűrők törlése', { cl: 'szoveg' })}</p>` : ''}`
      : `<div class="semmi"><h2>${cim}</h2><p>A legtöbb étel ezért esett ki: ${e(kis(csel[0]))}.</p>${gomb('szurotorol', '1', 'Szűrők törlése', { cl: 'fo-gomb' })}</div>`,
  };
}
function etelsor(A, s, { r, min, adag, nincs }, i) {
  const f = s.f, bolt = A.boltok[min.b], volt = f.fo === 4 && f.rang === 'olcso' && !f.kartya && !f.megvan.length && !f.ki.length && !nincs.length && s.lattam?.[r.id], ut = receptUt(A, { bolt: f.rang === 'akcio' || f.ki.length ? bolt : null, kartya: f.kartya || undefined, nem: nincs, megvan: f.megvan.filter((k) => r.h[k]) }, r);
  const nyer = min.akcio >= 100 ? `<span class="nyer">\u2212${ft(min.akcio)} akcióval</span>` : volt && volt[0] < A.nap && !min.hianyzik.length && volt[1] - min.ossz >= 50 ? `<span class="nyer">\u2212${ft(volt[1] - min.ossz)} ${datum(volt[0], false)} óta</span>` : '';
  const meg = [min.hianyzik.length && hianyos(min.hianyzik.length), f.keret < SZURO.keret && `egy adag ${ft(adag)}`, nincs.length && e(nelkul(A, nincs))].filter(Boolean).join(', ');
  return `<li id="tal-${r.id}"><a class="etelsor" href="${e(ut)}">${tany(A, r, i < 8, true)}<span class="mi"><span class="tnev">${nevtor(r.nev)}</span><span class="jelek">${idojel(r)}${nyer}</span>${meg ? `<small>${meg}</small>` : ''}</span><span class="tar"><b>${ft(min.ossz)}</b> ${bolt}</span></a></li>`;
}
function szur(A, f) {
  const jo = [], ki = [];
  for (const r of A.receptek) {
    const ok = (x) => ki.push({ r, ok: x }), tilt = r.kell.find((k) => f.nem.includes(k)), nincs = f.nem.filter((k) => r.h[k]);
    if (f.alk && !r.alk.includes(f.alk)) continue;
    if (tilt) { ok(nev(A, tilt) + ' nélkül nem megy'); continue; }
    if (nincs.length * 2 >= Object.keys(r.h).length) { ok('Alig maradna belőle valami'); continue; }
    if (f.perc && r.perc > f.perc) { ok('Tovább tart'); continue; }
    if (f.konnyu && !r.konnyu) { ok('Nem könnyű'); continue; }
    const l = rangsor(kosarak(A, igeny(A, [r], f.fo, nincs), { kartya: f.kartya, megvan: f.megvan }, f.ki), f.rang);
    if (!l.length) { ok('Nincs kiválasztott bolt'); continue; }
    if (l[0].hianyzik.length === Object.keys(r.h).length - nincs.length) { ok('Nincs mai ára'); continue; }
    const adag = adagAr(l[0], f.fo);
    if (f.keret < SZURO.keret && l[0].hianyzik.length) { ok('Nincs minden hozzávalójának mai ára'); continue; } // hiányos kosárról nem állíthatjuk, hogy belefér
    if (f.keret < SZURO.keret && adag > f.keret) { ok(`Egy adag több mint ${ft(f.keret)}`); continue; }
    jo.push({ r, l, min: l[0], adag, nincs });
  }
  return { jo: jo.sort((a, b) => a.min.hianyzik.length - b.min.hianyzik.length || (f.rang === 'akcio' ? b.min.akcio - a.min.akcio : 0) || a.min.ossz - b.min.ossz), ki };
}

/* ---------- Egy étel részei ---------- */
const NYIL = '<svg class="nyil" aria-hidden="true" viewBox="0 0 12 8"><path d="M1 1.500l5 5 5-5"/></svg>';
const benneVan = (A) => `<a class="fo-gomb" id="benne" href="${A.gyoker}kosar.html">Benne van, nézem a kosarat</a>`;
// Boltonként egy sor: mennyivel több, vagy mi hiányzik
function boltsorok(A, { l, v }) {
  const teljes = l.filter((x) => !x.hianyzik.length), min = teljes.length ? teljes[0].ossz : null;
  return csoport('Boltok', 'boltok', l.map((x) => gomb('bolt', A.boltok[x.b], `<b>${A.boltok[x.b]}</b> <small>${x.hianyzik.length ? e(nelkul(A, x.hianyzik)) : x.ossz === min ? 'legolcsóbb' : '+' + ft(x.ossz - min)}</small> <span class="ar">${ft(x.ossz)}</span>`, { be: x === v, cl: 'boltsor' })).join(''));
}
function masodikbolt(A, s, { v }) {
  const m = masodik(A, v, beall(s));
  return m && m.nyer >= 100 ? `<p class="masodik">Ha ${HOL[A.boltok[m.b]]} is megállsz, még ${ft(m.nyer)}-ot spórolsz ezeken: ${e(felsorol(m.mit.map((k) => kis(nev(A, k)))))}.</p>` : '';
}
const lista = (A, s, kep, nyersen) => { const polcok = [...new Set(Object.values(A.hozzavalok).map((h) => h.polc))]; return [...kep.v.tetelek].sort((x, y) => polcok.indexOf(A.hozzavalok[x.k].polc) - polcok.indexOf(A.hozzavalok[y.k].polc)).map((x) => tetelsor(A, s, kep, x, nyersen[x.k])).join(''); };
const mashol = (A, s, x, b) => A.boltok.map((n, i) => ({ n, t: i === b ? null : olcso(A, x.k, i, x.q, s.kartya) })).filter((m) => m.t).map((m) => ({ n: m.n, x: ar(m.t, x.q, s.kartya) })).sort((p, q) => p.x - q.x);
const hianyMashol = (A, s, x) => { const m = mashol(A, s, x, -1)[0]; return 'Itt nincs mai ára.' + (m ? ` ${nagy(HOL[m.n])} ${ft(m.x)}.` : ''); };
// Balra az, amennyi kell; jobbra, amennyit ezért fizetsz. A termék neve, a választék és az ártörténet koppintásra jön.
function tetelsor(A, s, { v, bolt }, x, nyersen) {
  const h = A.hozzavalok[x.k], ny = s.nyitva === x.k && !x.kesz && x.t, p = x.t && polcar(x.t, h.me, s.kartya);
  const cimke = `<label class="tetel"><input type="checkbox" id="megvan-${x.k}" data-t="megvan" data-v="${x.k}"${x.kesz ? ' checked' : ''}>${rajz(A, x.k)}<span class="mi"><b>${tor(h.nev)}</b><small>${amennyi(h, x.q, nyersen)}${x.t ? '' : '. ' + hianyMashol(A, s, x)}</small></span></label>`;
  if (!x.t) return `<div class="tetelsor" id="sor-${x.k}">${cimke}</div>`;
  if (x.kesz) return `<div class="tetelsor kesz" id="sor-${x.k}">${cimke}<span class="tetelar">van otthon</span></div>`;
  return `<div class="tetelsor${p.regi ? ' akcios' : ''}${ny ? ' nyitva' : ''}" id="sor-${x.k}">${cimke}${gomb('nyit', x.k, `<span>${p.regi ? `<span class="szaz">\u2212${p.szaz}%</span>` : ''}<b>${ft(x.ar)}</b></span>${NYIL}`, { cl: 'tetelar', nyitva: !!ny, cimke: `${h.nev}, ${ft(x.ar)}${p.regi ? `, ${p.szaz} százalékkal olcsóbb` : ''}, ${ny ? 'bezár' : 'csere és ártörténet'}` })}</div>${ny ? cserepanel(A, s, { v, bolt }, x) : ''}`;
}
// Három rész, mindegyik egy pillantás: miből választhatsz itt, mennyi ugyanez a többi boltban, és hol jár most az ára.
function cserepanel(A, s, { v, bolt }, x) {
  const h = A.hozzavalok[x.k], l = [...A.termek[x.k][v.b]].sort((p, q) => ar(p, x.q, s.kartya) - ar(q, x.q, s.kartya)), m = mashol(A, s, x, v.b), tort = A.tortenet[x.t[0] + '.' + v.b];
  const termek = (t) => { const p = polcar(t, h.me, s.kartya); const mi = mennyit(t, x.q, h.me) || p.csomag, a = ft(ar(t, x.q, s.kartya)); return `<span>${termeknev(t)}${!mi || t[1].replaceAll(' ', '').includes(mi.replaceAll(/\s/g, '')) ? '' : `<small>${mi}</small>`}</span><span class="var"><b>${a}</b>${p.regi ? `<span class="szaz">\u2212${p.szaz}%</span>` : ''}${p.egys && ft(p.uj) !== a ? `<small>${p.kb ? 'kb.\u00a0' : ''}${ft(p.uj)}${p.egys}</small>` : ''}</span>`; };
  const boltok = [...m, { n: bolt, x: x.ar }].sort((p, q) => p.x - q.x);
  return `<div class="panel" id="panel-${x.k}"><div>${l.length > 1 ? `<div role="group" aria-label="Választék">${l.map((t) => gomb('csere', x.k + '.' + bolt + '.' + t[0], termek(t), { be: t === x.t, cl: 'valaszt' })).join('')}</div>` : `<p class="valaszt">${termek(x.t)}</p>`}
    ${m.length ? `<h4>Ugyanennyi boltonként</h4><p class="cimkek">${boltok.map((y) => `<span class="${y.x === boltok[0].x ? 'jo' : ''}${y.n === bolt ? ' itt' : ''}">${y.n} <b>${ft(y.x)}</b></span>`).join('')}</p>` : ''}
    ${tort ? tortenet(A, x.t, v.b, h.me) : ''}</div></div>`;
}

// Csak valódi mérés kerül rá: a távoli napokat nem kötjük össze, mert nem tudjuk, mi volt köztük.
function tortenet(A, t, b, me) {
  const p = pontok(A.napok, A.tortenet[t[0] + '.' + b]), egy = t[3] === 1 ? '/' + me : t[3] === 2 && t[2] === 1 ? '/' + me : '', ki = (x) => ft(x) + egy;
  if (p.length < 2) return '';
  const ma = p.at(-1), nap = (s) => Date.parse(s) / 864e5, x0 = nap(p[0][0]), x1 = nap(ma[0]), min = Math.min(...p.map((q) => q[1])), max = Math.max(...p.map((q) => q[1]));
  const X = (s) => +(70 + ((nap(s) - x0) / (x1 - x0)) * 196).toFixed(1), Y = (v) => (max === min ? 38 : +(64 - ((v - min) / (max - min)) * 48).toFixed(1));
  let ut = '';
  p.forEach((q, i) => { ut += i && nap(q[0]) - nap(p[i - 1][0]) <= 3 ? `H${X(q[0])}V${Y(q[1])}` : `M${X(q[0])} ${Y(q[1])}`; });
  const legkisebb = p.slice(0, -1).reduce((m, q) => (q[1] < m[1] ? q : m)), itelet = max === min ? 'nem változott' : ma[1] <= legkisebb[1] ? 'most a legolcsóbb' : `volt már ${ki(legkisebb[1])}`;
  return `<h4 class="artort">Ártörténet <span class="itelet" data-alap="${e(itelet)}">${itelet}</span></h4>
    <svg class="grafikon" viewBox="0 0 280 92" role="slider" tabindex="0" aria-label="Ártörténet: ${p.length} mért nap, ${ki(min)} és ${ki(max)} között" aria-valuemin="0" aria-valuemax="${p.length - 1}" aria-valuenow="${p.length - 1}" aria-valuetext="${e(datum(ma[0]) + ' ' + ki(ma[1]))}">
      <path class="racs" d="M62 ${Y(max)}H274${max === min ? '' : `M62 ${Y(min)}H274`}"/>
      <text x="56" y="${Y(max) + 4}" text-anchor="end">${ft(max)}</text>${max === min ? '' : `<text x="56" y="${Y(min) + 4}" text-anchor="end">${ft(min)}</text>`}
      <path class="vonal" pathLength="1" d="${ut}"/>
      ${p.map((q, i) => `<g data-pont="${e(datum(q[0]) + ' ' + ki(q[1]))}"><circle class="pont${i === p.length - 1 ? ' mai' : ''}" cx="${X(q[0])}" cy="${Y(q[1])}" r="${i === p.length - 1 ? 6 : 4}"/><circle cx="${X(q[0])}" cy="${Y(q[1])}" r="13" fill="transparent"/></g>`).join('')}
      <text x="64" y="88">${datum(p[0][0])}</text><text x="274" y="88" text-anchor="end">ma</text>
    </svg>`;
}

/* ---------- Akciók ---------- */
// Az akció csak akkor van tényleg a kosárban, ha a kosár boltja és a választott termék is ez.
// 'mashol': kérte, de a kosara most egy másik boltban a legjobb, ott pedig más a termék és az ár.
function akcioAllapot(A, s, v) {
  const [k, bolt, id] = v.split('.'); if (!s.kos.db[k]) return { mi: '' };
  const kep = kosarkep(A, { ...s.kos, kartya: s.kartya, megvan: [] }, kerekit(A, s.kos.db)), t = kep.v.tetelek.find((x) => x.k === k).t;
  return { recepthez: (etelekhez(A, s.kos.et)[k] || 0) > s.kos.db[k] - 1e-6, mi: kep.bolt === bolt ? (t?.[0] === id ? 'benn' : '') : s.kos.csere?.[k + '.' + bolt] === id ? 'mashol' : '', bolt: kep.bolt, t };
}
function akciolap(A, s) {
  const mind = akciok(A), l = s.bolt ? mind.filter((x) => A.boltok[x.b] === s.bolt) : mind, vannak = A.boltok.filter((_, b) => mind.some((x) => x.b === b));
  // Az élen olyan akció áll, amelyikből fotózott étel lesz. A kezdőlap mai ajánlatát itt nem ismételjük.
  const elso = l.find((x) => x.k !== A.ma.k && x.etelek[0]?.foto && x.etelek[0].kell.includes(x.k)) || l.find((x) => x.etelek[0]?.foto);
  const ut = (x, r) => e(receptUt(A, { bolt: A.boltok[x.b], csere: { [x.k + '.' + A.boltok[x.b]]: x.t[0] } }, r));
  const kosarba = (x, kis) => {
    const bolt = A.boltok[x.b], v = x.k + '.' + bolt + '.' + x.t[0], all = akcioAllapot(A, s, v), benn = all.mi === 'benn', p = all.t && polcar(all.t, A.hozzavalok[x.k].me, s.kartya);
    if (all.mi === 'mashol') return `<div class="maskosar" id="mk-${v}"><p>A kosarad most ${HOL[all.bolt]} van, ott ${p ? `ez ${ft(p.uj)}${p.egys}` : 'ennek nincs mai ára'}.</p>${gomb('akvalt', v, `${hova(bolt)} váltok`, { cl: 'keretes' })}${gomb('akmegsem', v, 'Mégsem', { cl: 'szoveg', cimke: `${nev(A, x.k)}, mégsem innen kérem` })}</div>`;
    if (benn && all.recepthez) return `<a class="g ${kis ? 'plusz' : 'keretes'} benne" href="${A.gyoker}kosar.html" aria-label="Kosárban: ${e(nev(A, x.k))}, megnyitom a kosarat">${kis ? PIPA : 'Kosárban'}</a>`;
    return gomb('akcioba', v, kis ? (benn ? PIPA : '+') : benn ? 'Kosárban' : 'Kosárba', { cl: kis ? 'plusz' : 'keretes', be: benn, cimke: `${nev(A, x.k)}, ${benn ? 'kiveszem a kosárból' : 'kosárba teszem'}` });
  };
  // Más a csomag, ezért ott lehet, hogy többet kell venni: olyankor a mennyiséget írjuk ki, nem azt, hogy ugyanennyi
  const mashol = (x) => { const m = x.mashol, me = A.hozzavalok[x.k].me, annyi = Math.abs(m.q - x.t[2]) < 1e-6; return `${nagy(HOL[A.boltok[m.b]])} ${!annyi ? csomagolva(m.q, me, m.kb) + ' ' : x.t[3] === 1 ? '' : 'ugyanennyi '}${ft(m.ar)}${annyi ? polcar(x.t, me).egys : ''}`; };
  const termek = (x) => `<p class="termek">${termeknev(x.t)}${x.mashol ? `<small>${mashol(x)}</small>` : ''}</p>`;
  const r1 = elso?.etelek[0];
  return {
    hir: `${l.length} akció`,
    boltok: csoport('Boltok', 'fulek', [['', 'Mind'], ...vannak.map((n) => [n, n])].map(([k, n]) => gomb('akbolt', k, n, { be: (s.bolt || '') === k })).join('')),
    elso: elso ? `<div class="elsokep"><img src="${A.gyoker}kep/n/${r1.id}.webp" alt="${e(r1.nev)}" width="${r1.foto[0]}" height="${r1.foto[0]}" fetchpriority="high"></div><div class="elsoszoveg"><h2>${e(nev(A, elso.k))} <span>${HOL[A.boltok[elso.b]]}</span></h2><p class="nagyar">${arsor(A.hozzavalok[elso.k], elso.t)}</p>${termek(elso)}<p class="mibol">${e(r1.nev)} lesz belőle.</p><div class="also"><a class="fo-gomb" href="${ut(elso, r1)}">Ezt főzöm</a>${kosarba(elso)}</div></div>` : '',
    lista: l.filter((x) => x !== elso).map((x) => { const r = x.etelek[0], g = kosarba(x, true), mashol_ = g.startsWith('<div'); return `<li class="akcio" id="ak-${x.k}.${A.boltok[x.b]}.${x.t[0]}"><span class="hely">${rajz(A, x.k)}</span>${lapcimke(A, x.k, x.t, false, A.boltok[x.b])}${mashol_ ? '' : g}${termek(x)}<div class="tenni">${r ? `<a class="belole" href="${ut(x, r)}">${tany(A, r, false, true)}<span>${nevtor(r.nev)}</span></a>` : ''}${mashol_ ? g : ''}</div></li>`; }).join(''),
  };
}

/* ---------- Heti menü ---------- */
const NAPOK = ['hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat', 'vasárnap'];
const HETEK = { olcso: 'Olcsó hét', gyors: '40 perces', teszta: 'Tészta\u00adhét' };
const napReceptek = (A, nap) => nap.filter(Boolean).map((id) => etel(A, id));
function heti(A, s) {
  const l = napReceptek(A, s.nap), regi = s.kos.het || [], van = l.length > 0, kell = etelekhez(A, s.kos.et.slice(Math.min(...l.map((r) => s.kos.et.findIndex((x) => x[0] === r.id))))), kep = van ? kosarkep(A, egyboltban(s), igeny(A, l, s.fo)) : null, jobb = van ? jobbhol(A, kep) : '', benn = van && !mashova(s, kep.bolt) && l.every((r) => s.kos.et.some((x) => x[0] === r.id && x[1] === s.fo && !x[2].length)) && Object.keys(nyers(l, s.fo)).every((k) => (s.kos.db[k] || 0) > kell[k] - 1e-6) && regi.every(([id]) => s.nap.includes(id));
  return {
    hir: van ? `${ft(kep.v.ossz)} ${HOL[kep.bolt]}` : 'Üres hét', van, bolt: kep?.bolt, auto: s.kos.bolt || (van ? A.boltok[kep.l[0].b] : null),
    osszeg: van ? cedula(kep.v, `${l.length} vacsora, ${s.fo} főre, ${HOL[kep.bolt]}`, kep.v.hianyzik.length ? '' : `<span>egy adag <b>${ft(kep.v.ossz / l.length / s.fo)}</b></span>`) + (atkerul(s, kep.bolt) || (jobb && `<div class="hethol">${s.kos.bolt ? `<p>A kosarad ${HOL[kep.bolt]} van, ezért ott számolunk.</p>` : ''}${jobb}</div>`)) : '<p class="nagy">Válassz egy kész hetet, vagy tölts ki egy napot.</p>',
    hetek: csoport('Kész hetek', 'csik', Object.entries(HETEK).map(([k, n]) => gomb('het', k, n, { be: A.hetek[k].join() === s.nap.filter(Boolean).join() })).join('')),
    gomb: hanyan(s) + (!van ? '' : benn ? benneVan(A) : gomb('hetkosarba', '1', regi.length ? 'Módosítom a kosárban' : 'Mind a kosárba', { cl: 'fo-gomb' })),
    napok: NAPOK.map((n, i) => {
      const r = s.nap[i] && etel(A, s.nap[i]), ny = s.napnyit === i, felirat = ny ? 'Bezárom' : r ? 'Csere' : 'Választok';
      return `<li id="nap-${i}" class="${r ? '' : 'szabad'}"><small>${n}</small>${r ? `<a class="talka" href="${e(receptUt(A, { kartya: s.kartya || undefined }, r))}">${tany(A, r, true)}<span class="tnev">${nevtor(r.nev)}</span></a>` : '<span class="talka"><span class="tany ures"></span><span class="tnev">szabad este</span></span>'}${gomb('napnyit', i, felirat, { cl: 'szoveg', nyitva: ny, cimke: `${felirat}, ${n}` })}</li>${ny ? `<li class="napvalaszto" id="nv-${i}">${napvalaszto(A, s, i, kep)}</li>` : ''}`;
    }).join(''),
  };
}
// Mennyivel lenne több vagy kevesebb a hét ára, ha ez az étel kerülne ide? A boltot ugyanúgy választja, mint a csere után.
function napvalaszto(A, s, i, kep) {
  const alap = kep ? kep.v.ossz : 0, tobbi = s.nap.map((x, j) => (j === i ? null : x));
  const l = A.receptek.filter((r) => r.alk.includes(s.napalk) && !tobbi.includes(r.id)).map((r) => {
    const x = kosarkep(A, egyboltban(s), igeny(A, napReceptek(A, tobbi.map((y, j) => (j === i ? r.id : y))), s.fo)).v;
    return { r, d: x.ossz - alap, h: x.hianyzik.filter((k) => r.h[k]) }; // ami ebben a boltban ehhez az ételhez hiányzik, attól a különbség csak látszólag kicsi
  }).sort((x, y) => x.h.length - y.h.length || x.d - y.d);
  return `<h2>Mi legyen ${['hétfőn', 'kedden', 'szerdán', 'csütörtökön', 'pénteken', 'szombaton', 'vasárnap'][i]}?</h2>${csoport('Milyen étel', 'fulek', Object.entries(A.alkalmak).map(([k, n]) => gomb('napalk', k, e(n), { be: k === s.napalk })).join(''))}
    <div class="valasztek">${l.map(({ r, d, h }) => gomb('naprecept', i + '.' + r.id, `${tany(A, r, false, true)}<span>${nevtor(r.nev)}<small>${ido(r.perc)}${h.length ? ', ' + e(nelkul(A, h)) : ''}</small></span><b>${r.id === s.nap[i] ? 'most ez' : d === 0 ? 'ugyanannyi' : (d > 0 ? '+' : '\u2212') + ft(Math.abs(d))}</b>`, { be: r.id === s.nap[i], cl: 'valaszt' })).join('')}</div>
    ${s.nap[i] ? gomb('naptorol', i, 'Aznap nem főzünk', { cl: 'szoveg' }) : ''}`;
}

/* ---------- Kosár: polc, szalag, kassza, nyugta ---------- */
const polcrend = (A, n) => { const ak = (k) => Math.max(0, ...A.termek[k].flat().map((t) => 1 - t[4] / t[5])); return Object.keys(A.hozzavalok).filter((k) => A.hozzavalok[k].polc === n).map((k, i) => [k, ak(k), i]).sort((x, y) => y[1] - x[1] || x[2] - y[2]).map((x) => x[0]); };
const SAJAT = gomb('visszakos', '1', 'Vissza a saját kosaramhoz', { cl: 'szoveg' });
function kosarlap(A, s) {
  const kell = kerekit(A, s.db), kulcs = Object.keys(s.db).filter((k) => kell[k]), van = kulcs.length > 0, kep = van ? kosarkep(A, s, kell) : null, v = kep?.v, x = Object.fromEntries((v?.tetelek || []).map((t) => [t.k, t]));
  const hol = van ? [v.b] : A.boltok.map((_, b) => b);
  const kivett = s.kivett && (etel(A, s.kivett[0])?.nev || nev(A, s.kivett[0])), polcok = [...new Set(Object.values(A.hozzavalok).map((h) => h.polc))], most = polcok.includes(s.polc) ? s.polc : polcok[0];
  return {
    van, kep, bolt: kep?.bolt || null, teljes: van && !v.hianyzik.length, szoveg: van ? listaszoveg(A, kep, s) : '',
    hir: (kivett ? `${kivett} kivéve. ` : '') + (van ? `${kep.bolt}: ${ft(v.ossz)}` : 'Üres kosár'),
    kiveve: kivett ? `<p>${e(kivett)} kivéve.</p>${gomb('visszatesz', s.kivett[0], 'Visszateszem', { cl: 'szoveg' })}` : '',
    kassza: van ? `<h1>${kep.bolt}</h1><strong data-szam="${v.ossz}"${v.ossz > 9999 ? ' class="hosszu"' : ''}>${ft(v.ossz)}</strong>${v.akcio ? `<p><span>akció nélkül ${ft(v.ossz + v.akcio)}</span> <span>spórolsz <b>${ft(v.akcio)}</b></span></p>` : ''}${v.hianyzik.length ? `<p>${e(nagy(nelkul(A, v.hianyzik)))}, ${v.hianyzik.length > 1 ? 'azoknak' : 'annak'} itt nincs mai ára</p>` : ''}${s.vart ? `<p>${nagy(NEK[s.vart])} ma nincs friss ára, ezért most ${HOL[kep.bolt]} számolunk.</p>` : ''}${jobbhol(A, kep) || (v.hianyzik.length ? '' : `<p>${A.boltok.length} bolt közül itt a legolcsóbb</p>`)}` : '<h1>Kosár</h1><strong data-szam="0">0\u00a0Ft</strong><p>Vegyél le valamit a polcról.</p>',
    szalag: kulcs.map((k) => { const t = x[k], h = A.hozzavalok[k], m = t.t ? mennyit(t.t, t.q, h.me) : '', marad = levesz(A, k, v.b, t.t, s.db[k], s) > 0; return { k, lap: lapcimke(A, k, t.t, s.kartya, m ? `${m}: ${ft(t.ar)}` : ''), jel: marad ? '\u2212' : '\u00d7', cimke: `${h.nev}, ${!marad ? 'kiveszem a kosárból' : leptet(h, t.t, s.db[k], -1) ? kevesebb(h, t.t) : 'kisebb csomag'}` }; }),
    // Hiányos kosárnál nincs mit összevetni: a különbség csak a hiányzó tétel ára volna
    mashol: van ? `<h2>Ugyanez a kosár boltonként</h2><div class="sorok">${[...kep.l].sort((p, q) => p.b - q.b).map((y) => { const mero = !y.hianyzik.length && !v.hianyzik.length, d = mero ? y.ossz - v.ossz : 0, max = Math.max(...kep.l.map((z) => z.ossz), 1), teli = (100 * (mero ? Math.min(y.ossz, v.ossz) : y.ossz)) / max, resz = (100 * Math.max(0, d)) / max; return gomb('bolt', A.boltok[y.b], `<span>${A.boltok[y.b]}</span><i style="--t:${teli.toFixed(1)}%;--r:${resz.toFixed(1)}%"></i><em>${y.hianyzik.length ? `${y.hianyzik.length} ár hiányzik` : ft(y.ossz)}</em>`, { be: y === v, cimke: `${A.boltok[y.b]}, ${y.hianyzik.length ? nelkul(A, y.hianyzik) + ' ' : ''}${ft(y.ossz)}` }); }).join('')}</div>` : '',
    fulek: csoport('Polcok', 'fulek', polcok.map((n) => gomb('polc', n, e(n.split(',')[0]), { be: n === most, cimke: n })).join('')),
    // Aminek itt nincs mai ára, a polc végére kerül. A kosárban lévőn mínusz és plusz van, a többinél egy koppintás egy csomag vagy egy adag.
    polc: polcrend(A, most).map((k) => ({ k, p: kell[k] ? { t: x[k].t } : polcon(A, k, hol, s.kartya) })).sort((p, q) => !p.p?.t - !q.p?.t).map(({ k, p }) => {
      const h = A.hozzavalok[k], t = p?.t, benn = !!kell[k], also = benn ? 'kosárban' : [!van && p && A.boltok[p.b], t?.[3] === 1 && '+' + mertek(p.q, h.me)].filter(Boolean).join(', ');
      return `<div class="polcaru${benn ? ' benn' : ''}${t ? '' : ' nincsar'}" id="hely-${k}">${gomb('tesz', k, `<span class="hely">${rajz(A, k)}</span>${lapcimke(A, k, t, s.kartya, also)}`, { cl: 'polcgomb', cimke: `${h.nev}, ${benn ? 'még ennyi' : 'a kosárba'}` })}${benn ? `<span class="lepteto">${gomb('keves', k, '\u2212', { cimke: h.nev + ', kevesebb' })}<b>${t ? vetel(t, kell[k], h.me) : mertek(kell[k], h.me)}</b>${gomb('tobb', k, '+', { cimke: h.nev + ', több' })}</span>` : ''}</div>`;
    }).join(''),
    polccim: van ? `Mi kell még ${bol(kep.bolt)}?` : 'Mi kell?',
    etelek: s.et.length ? s.et.map(([id, fo]) => { const r = etel(A, id); return `<li id="ke-${id}"><a href="${e(receptUt(A, { ...betett(s, r), kartya: s.kartya, ...(s.idegen ? { bolt: kep?.bolt } : { csere: {} }) }, r))}">${tany(A, r, false, true)}<span>${nevtor(r.nev)}<small>${fo} főre</small></span></a>${gomb('etelki', id, '\u00d7', { cl: 'x', cimke: r.nev + ', kiveszem a hozzávalóit' })}</li>`; }).join('') : '',
    gombok: van ? `${gomb('lista', '1', `Indulok vásárolni <small>${kulcs.length} tétel</small>`, { cl: 'fo-gomb' })}${jelolo('kartya', '1', 'Hűségkártyás árakkal', s.kartya)}${s.idegen ? gomb('megtart', '1', 'Ezt tartom meg', { cl: 'szoveg' }) + SAJAT : gomb('urit', '1', 'Kiürítem', { cl: 'szoveg' }) + (s.elozo ? SAJAT : '')}` : s.idegen ? SAJAT : s.elozo ? gomb('visszakos', '1', 'Mégis kell, visszahozom', { cl: 'keretes' }) : '',
    nyugta: van ? nyugta(A, s, kep) : '',
  };
}
// Pénztári nyugta formájú lista: a kipipált a kocsiban van, a fizetendőt nem csökkenti
function nyugta(A, s, { v, bolt }) {
  const polc = {}, n = v.tetelek.length, benn = v.tetelek.filter((x) => s.kocsi.includes(x.k)).length, kamra = [...new Set(s.et.flatMap(([id]) => A.kamra[id].split(', ')))];
  for (const x of v.tetelek) (polc[A.hozzavalok[x.k].polc] ||= []).push(x);
  return `<div class="papir"><span class="csoki" data-harap="${benn === n ? 'kesz' : Math.ceil((3 * benn) / n)}" aria-hidden="true"></span><h1>${bolt}</h1><p class="mikor">${datum(A.nap)}</p><p class="hany" aria-live="polite">${benn === n ? `Minden a kocsiban.<br>${v.akcio ? `Az akciókkal ${ft(v.akcio)}-ot spóroltál.` : 'Jó étvágyat!'}` : benn ? `${benn} a kocsiban, ${n - benn} hátravan` : `${n} tétel`}</p>
    ${Object.entries(polc).map(([p, l]) => `<h2>${e(p)}</h2><ul>${l.map((x) => { const h = A.hozzavalok[x.k], m = x.t && mennyit(x.t, x.q, h.me), c = x.t && polcar(x.t, h.me, s.kartya); return `<li><label class="tetel${s.kocsi.includes(x.k) ? ' kesz' : ''}"><input type="checkbox" id="kocsi-${x.k}" data-t="kocsi" data-v="${x.k}"${s.kocsi.includes(x.k) ? ' checked' : ''}><span class="mi"><b>${e(h.nev)}</b> <span class="menny">${x.t ? vetel(x.t, x.q, h.me) : mertek(x.q, h.me)}</span><small>${x.t ? termeknev(x.t) : hianyMashol(A, s, x)}</small>${m || c?.regi || c?.kartyas ? `<small>${ft(c.uj)}${c.egys || (m ? '/' + (egesz(h.me) && x.t[2] === 1 ? h.me : 'csomag') : '')}${c.kartyas ? ' kártyával' : ''}${c.regi ? ` <span class="volt"><s>${ft(c.regi)}</s> \u2212${c.szaz}%</span>` : ''}</small>` : ''}</span><b class="ar">${x.t ? ft(x.ar) : '?'}</b></label></li>`; }).join('')}</ul>`).join('')}
    <dl>${v.akcio ? `<div><dt>Akció nélkül</dt><dd>${ft(v.ossz + v.akcio)}</dd></div><div><dt>Spórolsz</dt><dd>\u2212${ft(v.akcio)}</dd></div>` : ''}<div class="fizet"><dt>${v.hianyzik.length ? 'Részösszeg' : 'Fizetendő'}</dt><dd>${ft(v.ossz)}</dd></div></dl>
    ${kamra.length ? `<p>Nézd meg otthon: ${e(felsorol(kamra))}.</p>` : ''}</div>
    <div class="kuldes">${benn === n ? gomb('urit', '2', 'Kész, kiürítem a kosarat', { cl: 'fo-gomb' }) : ''}${gomb('kuld', 'link', s.telefon ? 'Lista küldése' : 'Link másolása', { cl: benn === n ? 'szoveg' : 'fo-gomb' })}${s.masolt ? '<p>Kimásoltam. Illeszd be egy üzenetbe vagy e-mailbe.</p>' : ''}${gomb('kuld', 'szoveg', 'Másolás szövegként', { cl: 'szoveg' })}${s.telefon ? '' : gomb('nyomtatom', '1', 'Nyomtatás', { cl: 'szoveg' })}${gomb('lista', '0', 'Vissza a kosárhoz', { cl: 'szoveg' })}</div>
    ${s.kezi ? `<label class="kezi">Jelöld ki és másold:<textarea id="kezi" readonly rows="6">${e(listaszoveg(A, { v, bolt }, s))}</textarea></label>` : ''}`;
}
function listaszoveg(A, { v, bolt }, s) {
  const hatra = v.tetelek.filter((x) => !s.kocsi?.includes(x.k)), mind = !hatra.length || hatra.length === v.tetelek.length, kell = mind ? v.tetelek : hatra;
  const l = kell.map((x) => { const h = A.hozzavalok[x.k]; return `${h.nev}, ${x.t ? vetel(x.t, x.q, h.me) : mertek(x.q, h.me)}`; });
  const arak = kell.filter((x) => x.t), hiany = kell.length - arak.length;
  return [`Bevásárlólista, ${bolt}${arak.length ? `, ${mind ? '' : 'még '}${ft(arak.reduce((o, x) => o + x.ar, 0))}${hiany ? ` (${hianyos(hiany)})` : ''}` : ''}`, ...l].join('\n').replaceAll('\u00a0', ' ');
}

// A mozgás. Minden itt van, ami animál; ha a látogató kikapcsolta, ugyanez a program mozgás nélkül teszi a helyére a dolgokat.
const $ = (sz, hol = document) => hol.querySelector(sz), $$ = (sz, hol = document) => [...hol.querySelectorAll(sz)];
const gyok = document.documentElement, nyugi = () => gyok.classList.contains('nyugi'), gep = () => matchMedia('(min-width: 1000px)').matches;
const KIFUT = 'cubic-bezier(.16,1,.3,1)', RUGO = 'cubic-bezier(.34,1.56,.64,1)';

// Közös óra: egyetlen képkockaciklus hajt minden számolt mozgást
const FUT = new Set(), most = () => performance.now();
const lepes = () => { const t = most(); for (const f of [...FUT]) if (f(t) === false) FUT.delete(f); if (FUT.size) requestAnimationFrame(lepes); };
const fuss = (f) => { FUT.add(f); if (FUT.size === 1) requestAnimationFrame(lepes); };
const kesobb = (ms, f) => (ms ? setTimeout(f, ms) : f());
const pontsor = (n, f) => [...Array(n + 1)].map((_, i) => f(i / n));
// Csillapodó inga: így leng ki egy felfüggesztett címke
const kileng = (el, fok, delay = 0) => nyugi() || el.animate(pontsor(28, (p) => ({ rotate: fok * Math.exp(-3.6 * p) * Math.sin(p * Math.PI * 6) + 'deg' })), { duration: 1500, delay, composite: 'add' });
const beuszik = (l, delay = 0, koz = 70) => nyugi() || l.forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: delay + i * koz, easing: KIFUT, fill: 'backwards' }));
// Átforduló árcédula. Ha fordulás közben újabb csere jön, csak az utolsó érvényes.
const FORDUL = new Map();
function fordit(el, cserel, delay = 0) {
  clearTimeout(FORDUL.get(el)); FORDUL.delete(el);
  if (nyugi()) return cserel();
  el.animate([{ transform: 'rotateX(0)' }, { transform: 'rotateX(90deg)' }], { duration: 130, delay, easing: 'ease-in' });
  FORDUL.set(el, setTimeout(() => { FORDUL.delete(el); cserel(); if (!nyugi()) el.animate([{ transform: 'rotateX(-90deg)' }, { transform: 'rotateX(14deg)', offset: 0.6 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' }); }, 130 + delay));
}
// Ami a csere után is megvan, az a régi helyéről csúszik az újra
function atrendez(hol, sz, cserel, kulcs_ = (x) => x.id) {
  if (nyugi()) return cserel();
  const regi = new Map($$(sz, hol).filter(kulcs_).map((x) => [kulcs_(x), x.getBoundingClientRect()]));
  cserel();
  $$(sz, hol).forEach((x) => {
    const r = regi.get(kulcs_(x)), u = x.getBoundingClientRect();
    if (u.bottom < -300 || u.top > innerHeight + 300) return;
    if (!r) { if (regi.size) x.animate([{ opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1 }], { duration: 320, easing: KIFUT }); return; }
    if (Math.abs(r.left - u.left) + Math.abs(r.top - u.top) > 1) x.animate([{ translate: `${r.left - u.left}px ${r.top - u.top}px` }, { translate: '0 0' }], { duration: 460, easing: KIFUT });
  });
}
// Amit a kosárba teszel, az a Kosár címkéig repül. Amit kiveszel, ugyanazon az úton jön vissza.
function kosarbaRepul(mi, vissza, m = mi?.getBoundingClientRect()) {
  const cel = $('.menu [data-m=kosar] .ik');
  if (nyugi() || !cel || !m?.width) return;
  const c = cel.getBoundingClientRect(), mas = mi.cloneNode(true), meret = Math.min(m.width, m.height, 220), x0 = m.left + (m.width - meret) / 2, y0 = Math.max(0, m.top + (m.height - meret) / 2), dx = c.left + c.width / 2 - x0 - meret / 2, dy = c.top + c.height / 2 - y0 - meret / 2, iv = Math.min(120, 40 + Math.abs(dy) * 0.2);
  mas.removeAttribute('id'); mas.style.cssText = `position:fixed;z-index:20;object-fit:cover;${mi.tagName === 'IMG' ? 'border-radius:50%;' : ''}left:${x0}px;top:${y0}px;width:${meret}px;height:${meret}px;margin:0;pointer-events:none;view-transition-name:none`; document.body.append(mas);
  mas.animate(pontsor(18, (p) => ({ transform: `translate(${dx * p}px, ${dy * p - 4 * iv * p * (1 - p)}px) scale(${1 - 0.88 * p}) rotate(${p * 200}deg)`, opacity: p > 0.9 ? 0.4 : 1 })), { duration: 620, easing: 'cubic-bezier(.4,.1,.8,.8)', direction: vissza ? 'reverse' : 'normal' }).finished.finally(() => { mas.remove(); if (vissza) return visszatesz(mi); kileng(cel.closest('a'), 7); pattan($('#kosardb'), 1.5); });
  if (vissza) kileng(cel.closest('a'), 5);
}

// Visszalépve ezt a tányért teszi le: innen ment tovább
const visszatesz = (el) => { if (nyugi() || !el) return; const n = Math.min(0.14, 10 / el.clientWidth); el.animate([{ scale: 1 + n }, { scale: 1 - n / 5, offset: 0.65 }, { scale: 1 }], { duration: 420, easing: 'ease-out' }); };

// A kiválasztott tányér a helyére csúszik
const odacsuszik = (el, r) => { if (nyugi() || !el || !r.width) return; const u = el.getBoundingClientRect(), dx = r.left + r.width / 2 - u.left - u.width / 2, dy = r.top + r.height / 2 - u.top - u.height / 2; el.animate(pontsor(16, (p) => ({ transform: `translate(${dx * (1 - p)}px, ${dy * (1 - p) - 160 * p * (1 - p)}px) scale(${r.width / u.width + (1 - r.width / u.width) * p})`, zIndex: 9 })), { duration: 520, easing: KIFUT }); };

// Egy tányér átrepül a másik nézetbeli helyére. Másolat megy az oldal fölött, hogy egyik réteg se vágja le.
function atrepul(el, r) {
  const u = el?.getBoundingClientRect(); if (nyugi() || !u?.width || !r?.width) return;
  const m = el.cloneNode(true); m.removeAttribute('id'); m.style.cssText = `position:fixed;z-index:20;left:${u.left}px;top:${u.top}px;width:${u.width}px;height:${u.height}px;margin:0;scale:1;pointer-events:none;view-transition-name:none;animation:none;transition:none`; document.body.append(m); el.style.visibility = 'hidden';
  const dx = r.left + r.width / 2 - u.left - u.width / 2, dy = r.top + r.height / 2 - u.top - u.height / 2, k = r.width / u.width;
  m.animate(pontsor(20, (p) => ({ transform: `translate(${dx * (1 - p)}px, ${dy * (1 - p)}px) scale(${(k + (1 - k) * p) * (1 + 0.5 * p * (1 - p))})` })), { duration: 620, easing: 'cubic-bezier(.45,.05,.2,1)' }).finished.finally(() => { m.remove(); el.style.visibility = ''; });
}
// Kihúzzuk az asztalt, és a megadott tányértól kifelé haladva megterítünk: tányér, evőeszköz, névkártya
function megterit(asztal_, kozep) {
  if (nyugi() || !asztal_) return; const l = [...asztal_.children].filter((x) => x.matches(':not(.kinalo)')), k = Math.max(0, l.findIndex((x) => x.contains(kozep))), f = gep() ? 'inset(-60px 44% -60px 44% round 120px)' : 'inset(-60px -60px 78% -60px round 120px)';
  asztal_.animate([{ clipPath: f, opacity: 0.4 }, { opacity: 1, offset: 0.3 }, { clipPath: 'inset(-60px -60px -60px -60px round 120px)', opacity: 1 }], { duration: 640, easing: 'cubic-bezier(.45,.05,.2,1)' });
  $('.kinalo', asztal_)?.animate([{ opacity: 0, scale: 1.3 }, { opacity: 1, scale: 0.97, offset: 0.7 }, { scale: 1 }], { duration: 400, delay: 760, fill: 'backwards', easing: 'ease-in' });
  l.forEach((x, i) => {
    const d = 230 + Math.min(Math.abs(i - k), 7) * 70, t = $('.tany', x), [v, kes] = $$('.ev', x), a = (el, kepek, o) => el.animate(kepek, { fill: 'backwards', easing: KIFUT, ...o });
    if (x !== kozep?.closest('li')) a(t, [{ opacity: 0, scale: 1.5 }, { opacity: 1, offset: 0.4 }, { scale: 0.96, offset: 0.8 }, { scale: 1 }], { duration: 400, delay: d, easing: 'cubic-bezier(.5,0,.8,.7)' });
    a(v, [{ opacity: 0, transform: 'translate(-14px, 26px) rotate(-14deg)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: d + 260 }); a(kes, [{ opacity: 0, transform: 'translate(14px, 26px) rotate(14deg)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: d + 310 });
    a($('.ulteto', x), [{ opacity: 0, transform: 'perspective(300px) rotateX(-90deg)' }, { opacity: 1, transform: 'perspective(300px) rotateX(18deg)', offset: 0.6 }, { transform: 'none' }], { duration: 420, delay: d + 400 });
  });
}
// Létszámváltáskor a névkártyák átfordulnak, a tányérok maradnak. Ha más ételek kerülnek az asztalra, hamisat ad vissza.
function kartyacsere(hol, html) {
  const t = document.createElement('div'); t.innerHTML = html; const uj = $$('.terites', t), regi = $$('.terites', hol); if (!uj.length || regi.length !== uj.length || regi.some((x, i) => x.id !== uj[i].id)) return false;
  regi.forEach((x, i) => { if (uj[i].hasAttribute('aria-current')) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); const a = $('.ulteto', x), b = $('.ulteto', uj[i]); if (FORDUL.has(a) || a.innerHTML !== b.innerHTML) fordit(a, () => { a.innerHTML = b.innerHTML; }, Math.min(i, 8) * 45); }); return true;
}

// Az elkészítés jelenetei: ha egy kép a látótérbe ér, egyszer lejátssza a műveletet, aztán nyugton marad
const ide_oda = (f, n, ms) => [pontsor(n * 8, (q) => { const t = Math.sin(q * n * 2 * Math.PI) * Math.min(1, (1 - q) * 4); return { transform: f(t, q) }; }), { duration: ms }];
const MUVELET = {
  esik: (el) => { const i = +el.style.getPropertyValue('--i'); return [[{ transform: 'translateY(-70px) rotate(-14deg)', opacity: 0 }, { transform: 'translateY(8px) rotate(3deg)', opacity: 1, offset: 0.62 }, { transform: 'none' }], { duration: 760, delay: 150 + i * 190, easing: 'ease-out', fill: 'backwards' }]; },
  kever: () => ide_oda((t) => `rotate(${t * 15}deg)`, 5, 2400), szor: () => ide_oda((t) => `translateY(${t * 5}px) rotate(${t * 9}deg)`, 6, 1900),
  hull: () => [[{ transform: 'translateY(-10px)', opacity: 0 }, { transform: 'none', opacity: 1, offset: 0.4 }, { transform: 'translateY(16px)', opacity: 0 }], { duration: 480, iterations: 4 }],
  kes: () => ide_oda((t, q) => `translateX(${-26 + 26 * q}px) rotate(${-Math.abs(t) * 15}deg)`, 4, 2200), reszel: () => ide_oda((t) => `translate(${-t * 5}px, ${t * 17}px)`, 4, 2200),
  lepel: () => [[{ transform: 'rotate(-24deg) scaleX(.5)', opacity: 0 }, { transform: 'rotate(-14deg) scaleX(.7)', opacity: 1, offset: 0.25 }, { transform: 'none' }], { duration: 1300, delay: 200, easing: KIFUT, fill: 'backwards' }],
  gordul: () => [[{ transform: 'translate(-130px, -26px)' }, { transform: 'none' }], { duration: 1300, delay: 200, easing: KIFUT, fill: 'backwards' }],
  villa: () => ide_oda((t) => `translateY(${-Math.abs(t) * 24}px)`, 2, 1700), fedo: () => [[{ transform: 'translateY(-54px) rotate(-9deg)', opacity: 0 }, { transform: 'none', opacity: 1, offset: 0.34, easing: 'ease-in-out' }, ...pontsor(8, (q) => ({ transform: `translateY(${-3 * Math.abs(Math.sin(q * 4 * Math.PI)) * (1 - q)}px)`, offset: 0.4 + q * 0.6 }))], { duration: 2100, easing: 'ease-in', fill: 'backwards' }],
  goz: () => [[{ transform: 'translateY(10px)', opacity: 0 }, { transform: 'none', opacity: 1, offset: 0.5 }, { transform: 'translateY(-12px)', opacity: 0 }], { duration: 1000, delay: 400, iterations: 3 }], ho: () => [[{ transform: 'translateY(8px)', opacity: 0.2 }, { transform: 'none', opacity: 1, offset: 0.5 }, { transform: 'translateY(-6px)', opacity: 0.2 }], { duration: 950, iterations: 3 }],
  lang: (el, i) => [pontsor(16, (q) => ({ transform: `scale(${1 - 0.1 * Math.sin(q * 9 * Math.PI + i)}, ${1 + 0.28 * Math.sin(q * 10 * Math.PI + i * 2) * (1 - q)})` })), { duration: 2400 }], bub: () => [[{ transform: 'translateY(9px)', opacity: 0 }, { transform: 'none', opacity: 1, offset: 0.6 }, { transform: 'translateY(-7px)', opacity: 0 }], { duration: 800, iterations: 3 }],
  ont: () => [[{ transform: 'rotate(-50deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 620, delay: 120, easing: KIFUT, fill: 'backwards' }], sugar: () => [[{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: 420, delay: 640, easing: 'ease-in', fill: 'backwards' }],
  csepp: () => [[{ transform: 'translateY(-9px)', opacity: 0 }, { transform: 'none', opacity: 1, offset: 0.4 }, { transform: 'translateY(13px)', opacity: 0 }], { duration: 560, iterations: 4 }], gordul2: () => ide_oda((t) => `translateX(${t * 22}px)`, 3, 2000),
  fordul: () => [[{ transform: 'translateY(46px) rotate(20deg)', opacity: 0 }, { transform: 'translateY(0) rotate(20deg)', opacity: 1, offset: 0.3 }, { transform: 'translateY(-16px) rotate(-190deg)', offset: 0.65 }, { transform: 'rotate(-360deg)' }], { duration: 1500, delay: 200, easing: 'ease-in-out', fill: 'backwards' }],
  utes: () => ide_oda((t) => `rotate(${Math.max(0, t) * 26}deg)`, 4, 2000), ken: () => ide_oda((t) => `translate(${t * 14}px, ${t * 6}px) rotate(${t * 5}deg)`, 3, 2200),
  nyil: () => [[{ transform: 'translateX(-16px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: 1000, easing: KIFUT, fill: 'backwards' }], ora: () => [[{ transform: 'scale(0) rotate(-120deg)' }, { transform: 'none' }], { duration: 800, delay: 700, easing: KIFUT, fill: 'backwards' }],
  tanyer: () => [[{ transform: 'translateY(-46px) scale(1.16) rotate(-22deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 800, easing: RUGO, fill: 'backwards' }], ev: (el, i) => [[{ transform: 'translateY(34px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: 420 + (i ? 130 : 0), easing: RUGO, fill: 'backwards' }],
};
const jatszik = (hol) => { if (nyugi() || hol.getAnimations({ subtree: true }).length) return; const db = {}; $$('[class^=mz-]', hol).forEach((el) => { const n = el.getAttribute('class').slice(3); db[n] = (db[n] ?? -1) + 1; el.animate(...MUVELET[n](el, db[n])); }); const f = $('.muv', hol.parentElement); if (f) f.animate([{ scale: 0.5, rotate: '-30deg', opacity: 0 }, { scale: 1, rotate: '0deg', opacity: 1 }], { duration: 620, delay: 250, easing: RUGO, fill: 'backwards' }); };
const JELENETEK = new IntersectionObserver((l) => l.forEach((x) => { if (x.isIntersecting && x.intersectionRatio >= 0.4) { JELENETEK.unobserve(x.target); jatszik(x.target); } }), { threshold: 0.45 });
const figyel = (hol) => { JELENETEK.disconnect(); $$('.jelenet', hol).forEach((x) => JELENETEK.observe(x)); };

/* ---------- Válasz a kattintásra ---------- */
// Újrarajzolás előtt megjegyezzük, mi hol állt és mennyi volt, utána ebből derül ki, minek kell mozdulnia. Így egy gomb sem marad válasz nélkül, és új gombhoz sem kell külön program.
// Ami keveset csinál, az egyet mozdul (kijelölés átcsúszik, szám gördül, pipa kirajzolódik); repülni csak az repül, ami a kosárba kerül.
const VALASZTO = '.fulek, .fulsor, .temak, .csik, .boltok, .sorok, .panel [role=group]', SZAM = '.hanyan b, .tetelar b, .tetelsor .mi small, .boltsor .ar, .tar b, .cedula strong, .sorok em, .papir .hany', NYILO = '.panel, .napvalaszto, .atkerul, .maskosar';
const kivalasztott = (hol) => $('[aria-pressed=true], [aria-selected=true], [aria-current=true]', hol), latszik = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; };
const sornev = (hol) => (hol.closest('.panel')?.id || '') + (hol.getAttribute('aria-label') || hol.className), szamnev = (el) => (el.closest('[id]:not(main, section)')?.id || '') + el.tagName + el.className;
const benne = (el, hol) => { const a = el.getBoundingClientRect(), b = hol.getBoundingClientRect(); return { x: a.left - b.left + hol.scrollLeft, y: a.top - b.top, w: a.width, h: a.height }; };
const napi = () => new Map($$('.napok > li[id^=nap-]').map((x) => [x.id, $('.talka', x).getAttribute('href')?.replace(/#.*/, '') || '']));
const pattan = (el, k = 1.12) => nyugi() || el?.animate([{ scale: 1 }, { scale: k, offset: 0.4 }, { scale: 1 }], { duration: 300, easing: 'ease-out' });
function pillanat() {
  if (nyugi()) return null;
  return {
    jel: new Map($$(VALASZTO).filter(latszik).flatMap((h) => { const k = kivalasztott(h); return k ? [[sornev(h), benne(k, h)]] : []; })), szam: new Map($$(SZAM).filter(latszik).map((x) => [szamnev(x), x.textContent])),
    nyilt: new Map($$(NYILO).filter((x) => !x.inert).map((x) => [x.id, x])), vonal: new Map($$('.vonal').map((x) => [x.closest('.panel').id, x.getAttribute('d')])), nap: napi(),
  };
}
// kis: másik étel került elénk, a lap úgyis egészben érkezik; ilyenkor csak a kijelölés csúszik
function mozdul(e, kis) {
  if (!e || nyugi()) return;
  $$(VALASZTO).forEach((h) => { const k = kivalasztott(h), r = k && e.jel.get(sornev(h)); if (r && latszik(h)) atcsuszik(h, r, k); }); if (kis) return;
  const szam = (x) => +x.replace(/\D/g, ''); let n = 0;
  $$(SZAM).forEach((x) => { const r = e.szam.get(szamnev(x)); if (r !== undefined && r !== x.textContent && latszik(x)) gordul(x, szam(x.textContent) < szam(r) ? -1 : 1, Math.min(n++, 12) * 24); });
  const most_ = $$(NYILO); most_.filter((x) => !e.nyilt.has(x.id)).forEach((x) => { nyilik(x); if (x.matches('.panel')) panelnyit(x); else if (x.matches('.napvalaszto')) beuszik($$('.valasztek > *', x).slice(0, 12), 60, 24); });
  for (const [id, x] of e.nyilt) if (!most_.some((y) => y.id === id)) csukodik(x, document.getElementById(id.replace('panel-', 'sor-').replace('nv-', 'nap-')));
  $$('.vonal').forEach((x) => { const r = e.vonal.get(x.closest('.panel').id); if (r && r !== x.getAttribute('d')) rajzolodik(x); });
  let i = 0; for (const [id, r] of napi()) if (e.nap.has(id) && e.nap.get(id) !== r) kioszt($(`#${id} .tany`), i++ * 60);
}
// A kijelölés a régi helyéről csúszik az újra, közben a két felirat is átszíneződik
function atcsuszik(hol, r, el) {
  const u = benne(el, hol); if (Math.abs(u.x - r.x) + Math.abs(u.y - r.y) < 2) return;
  const c = getComputedStyle(el), tolt = c.backgroundColor !== 'rgba(0, 0, 0, 0)', vast = parseFloat(c.borderBottomWidth) || 3, m = document.createElement('i'); m.className = 'csuszka'; m.setAttribute('aria-hidden', 'true');
  m.style.cssText = `left:${u.x}px;top:${tolt ? u.y : u.y + u.h - vast}px;width:${u.w}px;height:${tolt ? u.h : vast}px;background:${tolt ? c.backgroundColor : c.borderBottomColor}`; hol.append(m);
  const mi = tolt ? 'backgroundColor' : 'borderBottomColor', o = { duration: 340, easing: 'cubic-bezier(.3,.9,.3,1)' };
  m.animate([{ transform: `translate(${r.x - u.x}px, ${tolt ? r.y - u.y : r.y + r.h - u.y - u.h}px) scale(${r.w / u.w}, ${tolt ? r.h / u.h : 1})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], o).finished.finally(() => m.remove());
  el.animate([{ [mi]: 'transparent' }, { [mi]: 'transparent' }], { duration: o.duration }); el.animate([{ color: getComputedStyle(hol).color }, { color: c.color }], { duration: 160 });
}
const gordul = (el, irany, delay = 0) => el.animate([{ transform: `translateY(${irany * 0.75}em)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, delay, easing: KIFUT, fill: 'backwards' });
const nyitott_ = (el) => { const c = getComputedStyle(el); return [{ height: '0px', paddingTop: '0px', paddingBottom: '0px', overflow: 'clip' }, { height: el.offsetHeight + 'px', paddingTop: c.paddingTop, paddingBottom: c.paddingBottom, overflow: 'clip' }]; };
const nyilik = (el) => nyugi() || !el?.offsetHeight || el.animate(nyitott_(el), { duration: 340, easing: KIFUT });
// Ami bezárult, azt a program már kivette; a mozgás idejére visszakerül a helyére, de hozzáérni és felolvasni már nem lehet
function csukodik(el, utan) {
  if (!utan) return; for (const x of [el, ...$$('[id]', el)]) x.removeAttribute('id'); el.inert = true; el.setAttribute('aria-hidden', 'true'); utan.after(el);
  el.animate(nyitott_(el).reverse(), { duration: 220, easing: 'cubic-bezier(.4,0,.6,1)' }).finished.finally(() => el.remove());
}
const rajzolodik = (ut) => { ut.animate([{ strokeDasharray: '1', strokeDashoffset: 1 }, { strokeDasharray: '1', strokeDashoffset: 0 }], { duration: 620, delay: 120, fill: 'backwards', easing: 'cubic-bezier(.4,0,.3,1)' }); const l = $$('.pont', ut.parentNode); l.forEach((x, i) => x.animate([{ opacity: 0, r: 0 }, { opacity: 1 }], { duration: 160, delay: 120 + (560 * i) / l.length, fill: 'backwards' })); };
// A kinyíló hozzávaló: jön a választék, a bolti árak a polcra esnek, az ártörténet vonala végigfut
function panelnyit(p) {
  beuszik($$('.valaszt', p).slice(0, 6), 60, 34);
  $$('.cimkek > span', p).forEach((x, i) => x.animate([{ opacity: 0, translate: '0 -30px' }, { opacity: 1, translate: '0 4px', offset: 0.6 }, { translate: '0 0' }], { duration: 340, delay: 140 + i * 60, fill: 'backwards', easing: 'ease-in' }));
  const v = $('.vonal', p); if (v) rajzolodik(v);
}
const kioszt = (el, delay) => el?.animate([{ opacity: 0, transform: 'translate(-46px, -26px) rotate(-60deg) scale(.7)' }, { opacity: 1, offset: 0.4 }, { transform: 'none' }], { duration: 440, delay, fill: 'backwards', easing: KIFUT });
// A pipát behúzzák, és ha kész a dolog, a vonal is végigfut a néven
function pipal(el) {
  if (nyugi() || !el) return; const be = el.checked, sor = el.closest('.tetelsor, .tetel, label'), n = ['megvan', 'kocsi'].includes(el.dataset.t) && $('.mi b', sor);
  el.animate([{ scale: 0.82 }, { scale: 1.1, offset: 0.55 }, { scale: 1 }], { duration: 260, easing: 'ease-out' });
  if (be) el.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { pseudoElement: '::before', duration: 240, delay: 50, fill: 'backwards', easing: 'cubic-bezier(.5,0,.3,1)' });
  if (!n) return; const v = [{ backgroundSize: '0 2px' }, { backgroundSize: '100% 2px' }];
  n.animate(be ? v : v.reverse(), { duration: 280, delay: be ? 190 : 0, fill: 'backwards', easing: 'cubic-bezier(.4,0,.3,1)' }); const x = $('.kesz .tetelar', sor.parentNode) && $('.tetelar', sor); if (be && x) gordul(x, 1, 120);
}
// Maga a megnyomott gomb: a plusz pipává fordul és az áru felugrik, a nagyobb gomb visszapattan
function gombvalasz(el) {
  if (nyugi() || !el) return;
  if (el.matches('.plusz')) { (el.firstElementChild || el).animate([{ rotate: '-120deg', scale: 0.5 }, { rotate: '0deg', scale: 1 }], { duration: 300, easing: RUGO }); if (el.dataset.t === 'melle') $('.rajz', el.closest('.tetelsor')).animate([{ transform: 'none' }, { transform: 'translateY(-9px) rotate(-8deg)', offset: 0.4 }, { transform: 'scale(1.06,.93)', offset: 0.8 }, { transform: 'none' }], { duration: 340 }); }
  else if (el.matches('.keretes, .fo-gomb, .kivett .szoveg')) pattan(el, 1.04);
}

// A fejléc csokiérméje: feldobják, egészben esik vissza, és háromszor beleharapnak. A nyitó végén egyszer, gépen rámutatásra is; magától nem ismétlődik.
const feldob = () => nyugi() || $('.nev .logo').classList.add('ugrik');
function ermeindit() {
  $('.nev').addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse') feldob(); });
  $('.nev .logo').addEventListener('animationend', (ev) => ev.currentTarget.classList.remove('ugrik'));
}
// Másolat a fejléc csokiérméjéről. Az azonosítók nem ismétlődhetnek, ezért előtagot kapnak.
const ermemas = (elo) => $('.nev .logo').outerHTML.replace(' ugrik', '').replaceAll('id="', `id="${elo}`).replaceAll('url(#', `url(#${elo}`);
/* Vásárlás közben a pipálással együtt fogy a csokiérme: három harapás, és ha minden a kocsiban van, feldobjuk, és újra egész. */
function csoki(hol, elozo) {
  const n = hol.dataset.harap; hol.innerHTML = ermemas('c');
  if (nyugi() || elozo === undefined || elozo === n) return;
  if (n === 'kesz') { hol.firstElementChild.animate(pontsor(24, (p) => ({ transform: `translateY(${-96 * p * (1 - p)}px) rotateY(${p * 1080}deg)` })), { duration: 900, easing: 'linear' }).finished.then(() => kileng(hol, 9)); return; }
  if (+n > +elozo) { for (let i = +elozo + 1; i <= +n; i++) $$('.h' + i, hol).forEach((x) => x.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.15)', offset: 0.6 }, { transform: 'none' }], { duration: 200, easing: 'ease-out' })); kileng(hol, 9); }
}

/* ---------- Kezdőlap: nyíló sávok ---------- */
function savnyitas() {
  const S = $$('.sav'); let var_ = 0;
  const nyit = (el) => { if (!gep() || el.classList.contains('nyitva')) return; S.forEach((x) => x.classList.toggle('nyitva', x === el)); beuszik([...$('.tart', el).children], 160); };
  S.forEach((el) => {
    el.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse') { clearTimeout(var_); var_ = setTimeout(nyit, 110, el); } });
    el.addEventListener('pointerleave', () => clearTimeout(var_));
    el.addEventListener('focus', () => { if (el.matches(':focus-visible')) nyit(el); });
  });
}

/* Nyitó: megterítünk, valaki meglöki az asztalt, és a mai étel áll meg előttünk. Ugyanaz a tányér a kezdőlap nagy fotóján is ott van. */
let nyitoMegy = false;
async function nyito(A, turelem = 1500) {
  const kesz = () => { gyok.classList.remove('takar'); };
  if (nyugi() || nyitoMegy || scrollY > 4) return kesz();
  nyitoMegy = true;
  const kepek = A.nyito.map((id, i) => { const k = new Image(); k.src = `kep/${i ? 't' : 'ny'}/${id}.webp`; k.alt = ''; return k; }), elso = $('.sav img');
  const betolt = Promise.all([...kepek, elso].map((k) => k.decode())).then(() => true, () => false);
  if (!(await Promise.race([betolt, new Promise((f) => setTimeout(f, turelem, false))])) || document.hidden) { nyitoMegy = false; return kesz(); } // lassú hálózaton nem várakoztatunk: rögtön a kezdőlap jön
  const g = gep(), V = gyok.clientWidth, M = innerHeight, n = kepek.length, AR = 1.36, anim = [], an = (el, k, o) => { const a = el.animate(k, { fill: 'backwards', easing: KIFUT, ...o }); anim.push(a); return a; };
  const S = $$('.sav'), fo = $('.savok'), [hx, hy, hrx, hry] = A.nyitohely, kb = elso.getBoundingClientRect(), m = Math.max(kb.width / 900, kb.height / 1100), vx = kb.left + kb.width / 2 + (hx - 450) * m, vy = kb.top + kb.height / 2 + (hy - 550) * m, tv = 2 * hrx * m, lapos = hry / hrx;
  const t0 = g ? Math.min(0.25 * V, 0.44 * M) : Math.min(0.58 * V, 0.29 * M), ol = g ? 0 : 90, kx = V / 2 + (g ? 0 : AR * t0), ky = M / 2 - (g ? AR * t0 : 0); // ol: gépen felül, telefonon jobb oldalt áll meg
  const T1 = 1080, T2 = 2820, FEL = 240, LASSU = 20, GYORS = 292; // terítés vége, megállás, a lökés ideje (ms); fok/mp
  const fordul = (t) => { const u = Math.min(t, T2); let a = (LASSU * Math.min(u, T1)) / 1000; if (u > T1) { const x = Math.min(u - T1, FEL) / 1000, f = FEL / 1000; a += LASSU * x + ((GYORS - LASSU) * x * x) / (2 * f); } if (u > T1 + FEL) { const x = (u - T1 - FEL) / 1000, h = (T2 - T1 - FEL) / 1000; a += GYORS * (x - (x * x) / (2 * h)); } return a; }, veg = fordul(T2);
  const esik = (el, d) => an(el, [{ opacity: 0, scale: 1.6 }, { opacity: 1, offset: 0.35 }, { scale: 0.95, offset: 0.82 }, { opacity: 1, scale: 1 }], { duration: 380, delay: d, easing: 'cubic-bezier(.5,0,.8,.7)' });
  // Egy szülő visz mindent, azon belül a tányérok kara fordul. Mindkettő útját előre kiszámoljuk, így képkockánként nem kell sem program, sem újrarajzolás.
  // Minden kezdőméretben készül: a végső méretben háromszor annyi képpontot kellene kirajzolni.
  const ny = document.createElement('div'), LD = 2 * (AR + 0.6) * t0; ny.className = 'ny'; ny.setAttribute('aria-hidden', 'true');
  ny.innerHTML = `<div class="viszi_"><div class="lapja" style="width:${LD}px;height:${LD}px;margin:${-LD / 2}px"></div><div class="cim"><div>${ermemas('n')}<span>Kajapénz</span></div></div><div class="kar"></div></div>`;
  const kar = $('.kar', ny); kepek.forEach((k, i) => { const d = document.createElement('div'); d.className = 't'; d.style.cssText = `width:${t0}px;height:${t0}px;margin:${-t0 / 2}px;transform:rotate(${ol + (i * 360) / n}deg) translateY(${-AR * t0}px) rotate(${-ol}deg)`; d.append(k); kar.append(d); });
  document.body.append(ny); kesz();
  const all_ = (t) => { const p = Math.min(1, Math.max(0, (t - T1 - 380) / (T2 - T1 - 380))), q = p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2, d = t0 * (tv / t0) ** q, h = (d - t0) / (tv - t0), v = 1 - (1 - lapos) * h, R = AR * d; return { q, d, x: kx + (vx - kx) * h - (g ? 0 : R), y: ky + (vy - ky) * h + (g ? R * v : 0), v }; };
  const visz = (el, f) => an(el, pontsor(94, (p) => f(p * T2)), { duration: T2, easing: 'linear', fill: 'both' });
  visz($('.viszi_', ny), (t) => { const a = all_(t); return { transform: `translate(${a.x}px, ${a.y}px) scale(${a.d / t0}, ${(a.d / t0) * a.v})` }; });
  visz(kar, (t) => ({ transform: `rotate(${fordul(t) - veg}deg)` }));
  visz($('.cim', ny), (t) => ({ opacity: Math.max(0, 1 - all_(t).q * 5) })); esik($('.cim > div', ny), 60);
  const sor = kepek.map((_, i) => Math.round(((((i * 360) / n + ol - veg) % 360) + 382) % 360 / (360 / n)) % n); // felül kezdünk, és az óramutató járása szerint terítünk
  kepek.forEach((k, i) => esik(k, 180 + sor[i] * 95));
  let vege = false;
  an(fo, [{ zIndex: 6 }, { zIndex: 6 }], { duration: 1900, delay: T2 - 40, fill: 'none' });
  const fb = fo.getBoundingClientRect(), px = vx - fb.left, py = vy - fb.top, messze = Math.hypot(V, M) * 1.1;
  an(fo, [{ clipPath: `ellipse(${tv * 0.49}px ${tv * 0.49 * lapos}px at ${px}px ${py}px)` }, { clipPath: `ellipse(${messze}px ${messze}px at ${px}px ${py}px)` }], { duration: 620, delay: T2 - 40, easing: 'cubic-bezier(.55,0,.25,1)' });
  an($('.fej'), [{ translate: '0 -110%' }, { translate: '0 0' }], { duration: 420, delay: T2 + 200 });
  an($('.jelmondat'), [{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: T2 + 560 });
  if (!g) an($('.menu'), [{ translate: '0 100%' }, { translate: '0 0' }], { duration: 420, delay: T2 + 200 });
  $$('.menu a').forEach((a, i) => { const d = T2 + 330 + i * 90; an(a, [{ translate: g ? '0 -140px' : '0 90px' }, { translate: getComputedStyle(a).translate }], { duration: 420, delay: d, easing: g ? 'cubic-bezier(.3,0,.5,1.3)' : RUGO }); if (g) anim.push(kileng(a, i % 2 ? 7 : -7, d + 240)); });
  const nyitott = $('.sav.nyitva') || S[0], tart = $('.tart', nyitott);
  anim.push(tart.animate([{ opacity: 0 }, { opacity: 1 }], { pseudoElement: '::before', duration: 420, delay: T2 + 240, fill: 'backwards' }));
  [...$$(':scope > :not(.also, .cimkek)', tart), ...$('.also', tart).children].forEach((x, i) => an(x, [{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: T2 + 380 + i * 110 }));
  // A négy bolti ár a polcra esik, a végén a legolcsóbb zöldre vált
  const cimkek = $('.cimkek', tart), bolti = [...cimkek.children], utan = T2 + 760 + bolti.length * 130;
  an(cimkek, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: T2 + 640 }); bolti.forEach((x, i) => an(x, [{ opacity: 0, translate: '0 -46px' }, { opacity: 1, translate: '0 5px', offset: 0.55 }, { translate: '0 -3px', offset: 0.78 }, { opacity: 1, translate: '0 0' }], { duration: 420, delay: T2 + 700 + i * 130, easing: 'ease-in' }));
  an($('.jo', cimkek), [{ backgroundColor: '#FFF' }, { backgroundColor: '#C3DA5B' }], { duration: 260, delay: utan + 260 });
  if (g) S.filter((x) => x !== nyitott).forEach((x, i) => an($('.fel', x), [{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: T2 + 420 + i * 60 }));
  const ESEMENY = ['pointerdown', 'keydown', 'wheel'], leall = () => { if (vege) return; vege = true; nyitoMegy = false; anim.forEach((a) => a.cancel()); ny.remove(); ESEMENY.forEach((x) => removeEventListener(x, atugor, true)); };
  const elnyel = (k) => { k.preventDefault(); k.stopPropagation(); }; // az átugró koppintás ne nyisson meg semmit
  function atugor(ev) { if (ev.type === 'pointerdown') { addEventListener('click', elnyel, { capture: true, once: true }); setTimeout(() => removeEventListener('click', elnyel, true), 500); } else if (['Enter', ' ', 'Escape'].includes(ev.key)) elnyel(ev); leall(); }
  ESEMENY.forEach((x) => addEventListener(x, atugor, { capture: true, passive: false }));
  Promise.all(anim.map((a) => a.finished)).then(() => { leall(); feldob(); }, () => {});
}

/* ---------- Forgó asztal ---------- */
// A tányérok egyetlen rétegen állnak, azt fordítjuk. A fordulást a böngésző kirajzolója viszi végig, a program közben a következő étel lapját írhatja.
// valt(i): másik étel került elénk; koppint(): a szemben lévő tányérra koppintottak.
const LAPOZ = 56; // ennyi képpont oldalra húzva már a következő étel jön
function asztal(kezdo_, db_, { valt, koppint }) {
  const hely = $('.tal'), gy = $('.tanyerok'); let alap_ = kezdo_, db = db_, cel = 0, futo = null, fog = null, huzta = false, tart = 0;
  const F = () => parseFloat(getComputedStyle(gy).getPropertyValue('--szog')), P = () => [...gy.children], hanyas = (c) => (((alap_ + c) % db) + db) % db, all_ = (fok) => { gy.style.transform = `rotate(${fok}deg)`; };
  // Hol tart most a fordulás, a célhoz legközelebbi körben mérve
  const szogmost = () => { const m = new DOMMatrix(getComputedStyle(gy).transform), a = (Math.atan2(m.b, m.a) * 180) / Math.PI, c = -cel * F(); return a + 360 * Math.round((c - a) / 360); };
  function rak(kozep, lat, elol) {
    const fokuszban = document.activeElement?.classList.contains('tanyer'); let uj;
    P().forEach((x, i) => {
      const h = helye(i - alap_, kozep, db), t = Math.abs(h - kozep) > lat; if (x.style.getPropertyValue('--h') !== String(h)) x.style.setProperty('--h', h);
      x.classList.toggle('tavol', t); x.classList.toggle('elol', h === elol); x.tabIndex = h === elol ? 0 : -1; if (h === elol) uj = x;
      if (!t || Math.abs(h - elol) < 3) { const k = x.firstElementChild; if (k.loading === 'lazy') k.loading = 'eager'; } // a szomszédok képe legyen kész, mire előre fordulnak
    });
    if (fokuszban) uj?.focus({ preventScroll: true }); // billentyűzettel lapozva az Enter mindig a szemben lévő ételt nyitja
  }
  function forgat(c, ido_ = 640, gorbe = 'cubic-bezier(.4,.05,.2,1)') { // koppintásra lassan indul, elengedett húzás után a kéz lendületét viszi tovább
    const regi = cel, honnan = szogmost(), ide_ = -c * F(); cel = c; futo?.cancel(); futo = null; all_(ide_);
    if (nyugi()) return rak(c, 1, c);
    rak((regi + c) / 2, 1 + Math.abs(c - regi) / 2, c);
    P().forEach((x) => { const h = +x.style.getPropertyValue('--h'), volt = Math.abs(h - regi) <= 1, lesz = Math.abs(h - c) <= 1; if (volt !== lesz && !x.classList.contains('tavol')) x.animate([{ opacity: +volt }, { opacity: +lesz }], { duration: ido_ * 0.5, fill: lesz ? 'none' : 'forwards' }).id = 'tun'; });
    const a = gy.animate([{ transform: `rotate(${honnan}deg)` }, { transform: `rotate(${ide_}deg)` }], { duration: ido_, easing: gorbe });
    futo = a; a.onfinish = () => { if (futo !== a) return; futo = null; rak(c, 1, c); P().forEach((x) => x.getAnimations().forEach((y) => y.id === 'tun' && y.cancel())); };
  }
  const oda = (c) => { if (c === cel && !fog) return; const i = hanyas(c), d = Math.sign(c - cel); forgat(c); valt(i, d); }, lep = (n) => oda(cel + n);
  hely.addEventListener('click', (ev) => {
    const a = ev.target.closest('.tanyer'); if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey) return; ev.preventDefault();
    if (huzta && ev.detail > 0) return; const h = helye(P().indexOf(a) - alap_, cel, db); if (h === cel) koppint(); else oda(h);
  });
  hely.addEventListener('dragstart', (ev) => ev.preventDefault());
  addEventListener('keydown', (ev) => { if (!hely.offsetParent || ev.altKey || ev.ctrlKey || ev.metaKey || ev.target.closest('input, textarea, [role=tab], [role=slider]')) return; if (ev.key === 'ArrowRight') lep(1); if (ev.key === 'ArrowLeft') lep(-1); });
  $('.elozo').addEventListener('click', () => lep(-1)); $('.kovetkezo').addEventListener('click', () => lep(1)); $$('.lapoz').forEach((x) => { x.hidden = false; });
  hely.addEventListener('pointerdown', (ev) => { huzta = false; if (ev.button || ev.target.closest('.lapoz')) return; const r = $('.asztallap').getBoundingClientRect(); fog = { id: ev.pointerId, x: ev.clientX, sz: szogmost(), r: Math.max(120, Math.hypot(ev.clientX - r.left - r.width / 2, ev.clientY - r.top - r.height / 2)), eredeti: cel, ut: [[ev.timeStamp, szogmost()]] }; });
  addEventListener('pointermove', (ev) => {
    if (!fog || ev.pointerId !== fog.id) return; const d = ev.clientX - fog.x; if (!huzta && Math.abs(d) < 7) return;
    if (!huzta) { huzta = true; futo?.cancel(); futo = null; rak(cel, 2, cel); }
    tart = fog.sz + ((d / fog.r) * 180) / Math.PI; all_(tart); fog.ut.push([ev.timeStamp, tart]); if (fog.ut.length > 6) fog.ut.shift();
    const c = Math.round(-tart / F()); if (c !== cel) { cel = c; rak(c, 2, c); }
  });
  const elenged = (ev) => {
    if (!fog || ev.pointerId !== fog.id) return; const { ut, eredeti, sz, r } = fog; if (!huzta) { fog = null; return; }
    const a = ut[0], b = ut.at(-1), seb = ev.timeStamp - b[0] < 80 && b[0] > a[0] ? ((b[1] - a[1]) / (b[0] - a[0])) * 1000 : 0, d = tart - sz; let c = Math.min(cel + 1, Math.max(cel - 1, Math.round(-(tart + seb / 6) / F())));
    if (c === eredeti && ev.type === 'pointerup' && (Math.abs(d) * r * Math.PI) / 180 > LAPOZ && d * seb >= 0) c -= Math.sign(d); // rövid húzás is lapoz, kivéve ha az ujj közben visszafordult
    fog = null; forgat(c, 520, 'cubic-bezier(.2,.75,.2,1)'); if (hanyas(c) !== hanyas(eredeti)) valt(hanyas(c), Math.sign(c - eredeti));
  };
  addEventListener('pointerup', elenged); addEventListener('pointercancel', elenged);
  // A nyitott lapon oldalra húzva ugyanúgy a következő étel jön
  let lapfog = null; const lapon = '.lapka, .nevjegy, .ara';
  addEventListener('pointerdown', (ev) => { lapfog = ev.pointerType !== 'mouse' && ev.target.closest(lapon) ? [ev.clientX, ev.clientY] : null; });
  addEventListener('pointerup', (ev) => { if (!lapfog) return; const dx = ev.clientX - lapfog[0], dy = ev.clientY - lapfog[1]; lapfog = null; if (Math.abs(dx) > LAPOZ && Math.abs(dx) > 2 * Math.abs(dy)) lep(dx < 0 ? 1 : -1); });
  addEventListener('resize', () => { if (!futo && !fog) all_(-cel * F()); });
  // Az érkezés mozgása a stíluslapban van (.erkezes), hogy ne a programra várjon. Ha lement, vagy közben hozzáérnek, lekerül a jel: az újra előbukkanó tányér ne essen le még egyszer.
  let erkezo; const megjott = () => { clearTimeout(erkezo); if (gyok.classList.contains('erkezes')) gyok.classList.remove('erkezes', 'honnan-tany', 'honnan-foto', 'honnan-tema'); };
  const megterit = () => requestAnimationFrame(() => { clearTimeout(erkezo); erkezo = setTimeout(megjott, 1500); });
  for (const x of ['pointerdown', 'keydown']) addEventListener(x, megjott, true);
  rak(0, 1, 0); megterit();
  return {
    ide: (i) => { const c = helye(i - alap_, cel, db); if (c !== cel) forgat(c); },
    terit(html, i, n) { futo?.cancel(); futo = fog = null; gy.innerHTML = html; alap_ = i; db = n; cel = 0; all_(0); rak(0, 1, 0); if (!nyugi()) gyok.classList.add('erkezes'); megterit(); },
  };
}
// Nyitott lapnál lapozáskor a tartalom arról az oldalról jön, amerről a tányér
const laplep = (d) => nyugi() || !d || $$('.lapka > section').forEach((x) => x.animate([{ transform: `translateX(${d * 32}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: KIFUT }));
// A lap alulról csúszik az asztalra
const lapfel = () => { if (nyugi() || gep()) return; for (const x of $$('.nevjegy, .lapka')) x.animate([{ transform: 'translateY(46svh)' }, { transform: 'none' }], { duration: 460, easing: KIFUT }); $('.alul').animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 360, delay: 160, easing: KIFUT, fill: 'backwards' }); };

/* ---------- Kosár: polcról a szalagra, át a leolvasó fénye alatt ---------- */
function futoszalag(kivesz) {
  const palya = $('#palya'), hely = $('#szalag'), bal = $('.balra', palya), jobb = $('.jobbra', palya), K = []; let ut = 0, szel = 0, eleje = 0, huz = null, elso = true;
  const W = () => (gep() ? 10.5 : 9) * parseFloat(getComputedStyle(gyok).fontSize), kezd = () => palya.clientWidth - W() - (gep() ? 160 : 2);
  const hatar = () => { const max = K.length * W(); return [Math.min(max, Math.max(0, kezd() - 12)), max]; }, fogva = (u) => { const [min, max] = hatar(); return Math.min(max, Math.max(min, u)); };
  // A nyilak csak akkor látszanak, ha arra van még áru
  const nyilak = () => { const x = kezd() - ut, w = W(), volt = document.activeElement; bal.hidden = x >= 0; jobb.hidden = x + K.length * w <= palya.clientWidth + 1; if (volt?.hidden) (volt === bal ? jobb : bal).focus({ preventScroll: true }); };
  const helyez = () => { const w = szel = W(); eleje = kezd(); nyilak(); palya.style.setProperty('--w', w + 'px'); palya.style.setProperty('--osz', w / 4 + 'px'); palya.style.setProperty('--fx', kezd() + 'px'); K.forEach((x, i) => { x.el.style.transform = `translateX(${kezd() + i * w - ut}px)`; }); $('.szij').style.backgroundPositionX = (-ut % (w / 4)) + 'px'; };
  const gorget = (cel, ido_ = 420, felenel) => { const u0 = ut, t0 = most(); let volt = false; if (nyugi()) { ut = cel; helyez(); felenel?.(); return; } fuss((t) => { const p = Math.min(1, (t - t0) / ido_), q = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2; ut = u0 + (cel - u0) * q; helyez(); if (!volt && q >= 0.5) { volt = true; felenel?.(); } return p < 1 ? undefined : false; }); };
  const villan = () => nyugi() || $('.feny i').animate([{ opacity: 1, width: '9px' }, { opacity: 0.6, width: '3px' }], { duration: 260 });
  const lapja = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; };
  const jelez = (y, x) => { const g = $('.vedd', y.el); g.textContent = x.jel; g.setAttribute('aria-label', x.cimke); };
  const oda = (i, ido_) => { const w = W(), x = kezd() + i * w - ut; if (x < 0 || x > palya.clientWidth - w) gorget(fogva(kezd() + (i + 1) * w - palya.clientWidth / 2), ido_); };
  // Levenni csak a gombjával lehet, az árut magát húzni és nézegetni szokták
  function uj(x, gomb, i) {
    const el = document.createElement('div'); el.className = 'aru'; el.innerHTML = x.rajz + x.lap + `<button type="button" class="vedd" id="aru-${x.k}"></button>`; $('.vedd', el).addEventListener('click', (ev) => { if (!ev.detail || !huz?.volt) kivesz(x.k); });
    const y = { k: x.k, el, lap: x.lap }, w = W(); jelez(y, x); if (gomb) ut = K.length * w; hely.insertBefore(el, gomb ? null : K[i]?.el || null); K.splice(gomb ? K.length : i, 0, y); helyez();
    if (!gomb || nyugi()) { if (gomb) { ut = K.length * w; helyez(); } else if (!elso) oda(i, 260); return 0; }
    const j = $('.rajz', el), l = $('.lap', el), r = $('.rajz', gomb).getBoundingClientRect(), c = j.getBoundingClientRect(), dx = r.left + r.width / 2 - c.left - c.width / 2, dy = r.bottom - c.bottom, k = r.height / c.height, rep = document.createElement('div'); // a repülő példány az oldal fölött megy, hogy a szalag ne vágja le
    rep.className = 'repul'; rep.style.cssText = `left:${c.left}px;top:${c.top}px;width:${c.width}px;height:${c.height}px`; rep.innerHTML = j.outerHTML; document.body.append(rep);
    const iv = Math.max(60, Math.abs(dy) * 0.1 + 70); rep.animate(pontsor(18, (p) => ({ transform: `translate(${dx * (1 - p)}px, ${dy * (1 - p) - 4 * iv * p * (1 - p)}px) scale(${k + (1 - k) * p})` })), { duration: 430, easing: 'cubic-bezier(.4,.1,.8,.8)', fill: 'both' });
    j.style.visibility = 'hidden'; $('.rajz', gomb).animate([{ opacity: 0, scale: 0.7 }, { opacity: 0, scale: 0.7, offset: 0.6 }, { opacity: 1, scale: 1 }], { duration: 620 });
    l.animate([{ translate: '0 -90px' }, { translate: '0 -90px', offset: 0.7 }, { translate: '0 0' }], { duration: 560, easing: 'ease-out' });
    setTimeout(() => { rep.remove(); j.style.visibility = ''; j.animate([{ transform: 'scale(1.1,.86)' }, { transform: 'scale(.96,1.05)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' }); gorget(K.length * W(), 420, villan); setTimeout(() => K.forEach((z) => kileng($('.lap', z.el), -2.5)), 430); }, 430);
    return 700;
  }
  function el(y) { // a többi áru összecsúszik, ez pedig lekerül a szalagról
    const i = K.indexOf(y), w = W(); K.splice(i, 1); ut = fogva(ut - w); $('.vedd', y.el).disabled = true; $('.vedd', y.el).removeAttribute('id'); y.el.style.zIndex = 2;
    if (nyugi()) y.el.remove();
    else { $('.rajz', y.el).animate([{ transform: 'none' }, { transform: 'translateY(-56px) scale(.8)', opacity: 0 }], { duration: 240, easing: 'ease-in', fill: 'forwards' }); $('.lap', y.el).animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }); setTimeout(() => y.el.remove(), 250); K.slice(0, i).forEach((z) => z.el.animate([{ translate: -w + 'px 0' }, { translate: '0 0' }], { duration: 320, delay: 120, easing: 'ease-in-out', fill: 'backwards' })); }
    helyez();
  }
  palya.addEventListener('pointerdown', (ev) => { huz = { x: ev.clientX, ut, volt: false, le: true }; });
  addEventListener('pointermove', (ev) => { if (!huz?.le) return; const d = ev.clientX - huz.x; if (Math.abs(d) > 6) huz.volt = true; if (huz.volt) { ut = fogva(huz.ut - d); helyez(); } });
  palya.addEventListener('wheel', (ev) => { const d = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.shiftKey ? ev.deltaY : 0; if (!d) return; ev.preventDefault(); ut = fogva(ut + d); helyez(); }, { passive: false });
  const lap2 = (irany) => gorget(fogva(ut + irany * Math.max(1, Math.floor(palya.clientWidth / W()) - 1) * W()), 320); bal.addEventListener('click', () => lap2(-1)); jobb.addEventListener('click', () => lap2(1));
  const fel = () => { if (huz) huz.le = false; }; addEventListener('pointerup', fel); addEventListener('pointercancel', fel);
  palya.addEventListener('focusin', (ev) => { const i = K.findIndex((x) => x.el.contains(ev.target)); if (i >= 0) oda(i, 200); });
  // Elforgatva más széles egy áru és a pálya is: a bal szélen ugyanaz marad, és ha a fókusz egy árun áll, az is látszik
  addEventListener('resize', () => { ut = fogva(((ut - eleje) / szel) * W() + kezd()); helyez(); const i = K.findIndex((x) => x.el.contains(document.activeElement)); if (i >= 0) oda(i, 1); });
  return {
    // Az új állapothoz igazítja a szalagot. Visszaadja, mennyi idő múlva ér az áru a fény alá: addig vár a kassza.
    frissit(l, gomb) {
      let var_ = 0; helyez();
      K.filter((y) => !l.some((x) => x.k === y.k)).forEach(el);
      for (const [i, x] of l.entries()) {
        const y = K.find((z) => z.k === x.k);
        if (!y) { var_ = Math.max(var_, uj(x, gomb, i)); continue; }
        jelez(y, x); if (y.lap === x.lap) continue;
        y.lap = x.lap; const regi = $('.lap', y.el); fordit(regi, () => { const u = lapja(x.lap); regi.className = u.className; regi.innerHTML = u.innerHTML; });
        if (gomb?.dataset.v === x.k) { oda(K.indexOf(y), 260); villan(); if (!nyugi()) $('.rajz', y.el).animate([{ transform: 'none' }, { transform: 'translateY(-16px) scale(1.06)', offset: 0.45 }, { transform: 'scale(1.06,.92)', offset: 0.85 }, { transform: 'none' }], { duration: 380 }); }
      }
      if (elso && l.length) { ut = hatar()[0]; helyez(); } elso = false; // megnyitáskor az első áru látszik, nem az utolsó
      return var_;
    },
  };
}
// A polc címkéi átfordulnak, ha másik bolt lett a legolcsóbb
function polccsere(hol, html) {
  const t = document.createElement('div'); t.innerHTML = html; const uj = [...t.children], regi = [...hol.children];
  if (regi.length !== uj.length || regi.some((x, i) => x.id !== uj[i].id)) { hol.innerHTML = html; hol.parentElement.scrollLeft = 0; beuszik([...hol.children].slice(0, 10), 0, 35); return; }
  regi.forEach((x, i) => { const u = uj[i], a = $('.lap', x), b = $('.lap', u), p = $('.lepteto', x), q = $('.lepteto', u); x.className = u.className; $('.polcgomb', x).setAttribute('aria-label', $('.polcgomb', u).getAttribute('aria-label')); if (p && q) $('b', p).textContent = $('b', q).textContent; else { p?.remove(); if (q) x.append(q); } if (FORDUL.has(a) || a.outerHTML !== b.outerHTML) fordit(a, () => { a.className = b.className; a.innerHTML = b.innerHTML; }, Math.min(i, 8) * 45); });
}
// A kassza számlálója a régi összegről pörög az újra
function porog(el, honnan) {
  const ide = +el.dataset.szam, t0 = most(); if (nyugi() || honnan === ide) return;
  fuss((t) => { if (!el.isConnected) return false; const p = Math.min(1, (t - t0) / 340), q = 1 - (1 - p) ** 3; el.textContent = ft(honnan + (ide - honnan) * q); return p < 1 ? undefined : false; });
}
// A nyugta szakaszosan csúszik ki a nyomtatóból
const nyomtat = (el) => nyugi() || el.animate([{ clipPath: 'inset(0 0 100% 0)', translate: '0 -24px' }, { clipPath: 'inset(0 0 -40px 0)', translate: '0 0' }], { duration: 900, easing: 'steps(18, end)' });

// A böngészőben futó rész: állapot, kattintások, frissítés, megosztás. A mozgás a mozgas.js-ben van.



const A = window.ADAT, D = document.body.dataset, lap = D.lap;
// A tárolóhoz hozzányúlni is dobhat hibát (tiltott sütik), ezért a kikeresése is a try-on belül van.
// Ilyenkor a lap neve (window.name) viszi át az adatot egyik oldalról a másikra, így a kosár a fül bezárásáig megmarad.
// Betelt tárolónál olvasni lehet, írni nem: ami a lap nevében van, az a frissebb, és az első sikeres mentés törli onnan.
const nevbol = () => { try { return window.name.startsWith('kajapenz:') ? JSON.parse(window.name.slice(9)) : {}; } catch { return {}; } };
const tarolo = (nev_) => ({
  olvas(k) { const n = nevbol(); if (Object.hasOwn(n, k)) return n[k]; try { return JSON.parse(window[nev_].getItem('kajapenz.' + k)); } catch { return null; } },
  ir(k, v) {
    const { [k]: regi, ...n } = nevbol();
    try { window[nev_].setItem('kajapenz.' + k, JSON.stringify(v)); if (regi !== undefined) window.name = 'kajapenz:' + JSON.stringify(n); } catch { window.name = 'kajapenz:' + JSON.stringify({ ...n, [k]: v }); }
  },
});
const tar = tarolo('localStorage'), menet = tarolo('sessionStorage');
const hetre = (l) => { const n = [...l].slice(0, 7); while (n.length < 7) n.push(null); return n; };
const NEZET = { asztal: asztalnezet, etelek: etellap, akciok: akciolap, heti, kosar: kosarlap };

/* ---------- A közös kosár: minden lap ugyanazt írja és olvassa ---------- */
// het: a heti menüből betett ételek. csere: a kézzel választott termék, csak addig él, amíg az áru a kosárban van. bolt: az első áruval eldől, onnantól csak a látogató válthat; ha máshol olcsóbb, a kassza szól.
const URESKOS = { et: [], het: [], db: {}, bolt: null, vart: null, csere: {}, kocsi: [] };
const uresE = (k) => !Object.keys(k.db).length;
const bolttal = ({ csere, ...k_ }, kartya) => { const k = { ...k_, csere: Object.fromEntries(Object.entries(csere).filter(([x]) => k_.db[x.split('.')[0]])) }; return uresE(k) ? { ...k, bolt: null, vart: null } : k.bolt ? k : { ...k, bolt: kosarkep(A, { bolt: null, csere: k.csere, megvan: [], kartya }, kerekit(A, k.db)).bolt }; };
const kosara = ({ et = [], het = [], db = {}, bolt = null, vart = null, csere = {}, kocsi = [] }, kartya = !!jofo().kartya) => bolttal({ et, het, db, bolt, vart, csere, kocsi }, kartya);
const kosolvas = () => kosara(cimbol(A, tar.olvas('kosar') || ''));
const kosnev = (k, tobbi) => cimbe({ rv: k.et.map((x) => lenyomat(A, x)), et: k.et, het: k.het, db: k.db, bolt: k.bolt, vart: k.vart, csere: k.csere, kocsi: k.kocsi, ...tobbi });
function kosir(k) { tar.ir('kosar', uresE(k) ? '' : kosnev({ ...kosara(k), kocsi: k.kocsi.filter((x) => k.db[x]) })); jelveny(k); }
function jelveny(k) {
  const el = document.getElementById('kosardb'), n = Object.keys(k.db).length;
  el.hidden = !n; el.textContent = n; el.parentElement.setAttribute('aria-label', n ? `Kosár, ${n} tétel` : 'Kosár');
}

function alap() {
  const kozos = { fo: 4, kartya: false, bolt: null, csere: {}, megvan: [], nem: [], kos: URESKOS };
  if (lap === 'asztal') return { ...kozos, tema: D.tema, recept: D.recept, nyit: D.nyit === '1', teljes: true, ful: 'hozzavalok', melle: [], nyitva: null, nagy: false, honnan: null };
  if (lap === 'heti') return { ...kozos, nap: hetre(A.hetek.olcso), napnyit: null, napalk: 'hetkoznap' };
  if (lap === 'kosar') return { ...kozos, ...URESKOS, polc: null, lista: false, masolt: '', kezi: false, elozo: '', idegen: false, kivett: null, telefon: !!navigator.share && matchMedia('(pointer: coarse)').matches };
  if (lap === 'etelek') return { f: { ...SZURO }, irnem: '', irmegvan: '', mentett: [], uzenet: '', szuro: false };
  return kozos;
}
let jofovolt; // amit ez a lap utoljára látott vagy írt: ebből tudjuk, hogy máshol állították-e át
const beallir = (v) => { tar.ir('beall', v); jofovolt = JSON.stringify(jofo()); };
const jofo = () => { const b = tar.olvas('beall') || {}; return { ...(FOK.includes(b.fo) && { fo: b.fo }), ...(typeof b.kartya === 'boolean' && { kartya: b.kartya }) }; };
function kezdo() {
  const s_ = alap(), kozos = jofo();
  if (lap === 'etelek') {
    const m = tar.olvas('szurok'), ses = menet.olvas('szures'), van = (l) => (Array.isArray(l) ? l.filter((k) => Object.hasOwn(A.hozzavalok, k)) : []);
    // A tárolt szűrő régebbi lehet az oldalnál: ami azóta nem létezik, az kimarad
    const jo = (f_) => { const f = { ...SZURO, ...Object.fromEntries(Object.entries(f_ || {}).filter(([k, v]) => k in SZURO && typeof v === typeof SZURO[k])) }; return { ...f, fo: FOK.includes(f.fo) ? f.fo : SZURO.fo, perc: [30, 60].includes(f.perc) ? f.perc : 0, keret: f.keret > 0 ? f.keret : SZURO.keret, alk: Object.hasOwn(A.alkalmak, f.alk) ? f.alk : '', rang: ['olcso', 'akcio'].includes(f.rang) ? f.rang : SZURO.rang, ki: (Array.isArray(f.ki) ? f.ki : []).filter((b) => Object.hasOwn(HOL, b)), nem: van(f.nem), megvan: van(f.megvan) }; };
    return { ...s_, f: { ...jo(ses), ...kozos }, lattam: latta(), mentett: (Array.isArray(m) ? m : []).filter((x) => Array.isArray(x) && x[0]).map(([n, f]) => [String(n), jo(f)]) };
  }
  if (lap === 'kosar') { // idegen linkről a küldött lista nyílik meg. A saját kosarat nem írja felül, csak ha azt kéri, vagy ha nincs neki.
    const sajat = kosolvas(), c = cimbol(A, location.hash), van = Object.keys(sajat.db).length;
    if (!c.db || history.state?.sajat) return { ...s_, ...kozos, ...sajat, lista: van > 0 && c.lista === true };
    const k = kosara(c, c.kartya);
    return { ...s_, ...kozos, ...(c.kartya !== undefined && { kartya: c.kartya }), ...k, lista: c.lista === true, idegen: van > 0 && (kosnev(k) !== kosnev(sajat) || (c.kartya ?? !!kozos.kartya) !== !!kozos.kartya) };
  }
  if (lap === 'asztal') { // forgatás közben a cím is a szemben lévő ételé lesz, ezért nem a lap saját étele számít, hanem az előzményé vagy a címé
    const h = history.state || {}, van = (id) => A.receptek.some((r) => r.id === id), cimben = location.pathname.match(/\/recept\/([a-z-]+)\.html$/)?.[1], id = van(h.id) ? h.id : van(cimben) ? cimben : D.recept;
    const c = cimbol(A, location.hash), kos = kosolvas(), k = c.fo ? {} : kosarbol(kos, id); if (c.melle) c.melle = c.melle.filter((x) => etel(A, id).melle.includes(x));
    return { ...s_, ...kozos, tema: A.temak[h.tema]?.etelek.includes(id) ? h.tema : id === D.recept ? D.tema : temaja(A, id), recept: id, nyit: h.id ? !!h.nyit : !!cimben || s_.nyit, nagy: !!h.nagy, honnan: h.nagy || null, teljes: gep(), kos, lattam: latta(), ...k, ...c };
  }
  if (lap === 'heti') return { ...s_, ...kozos, ...hetibol(location.hash.length > 1 ? location.hash : tar.olvas('heti') || ''), kos: kosolvas() };
  return { ...s_, ...kozos, ...cimbol(A, location.hash), kos: kosolvas() };
}
// Ami már a kosárban van, az úgy nyílik meg, ahogy betették. A létszám kivétel: az a látogató beállítása, azt csak a kosár hivatkozása viszi magával.
const kosarbol = (kos, id) => { const { megvan, melle } = betett(kos, etel(A, id)); return { megvan, melle, csere: {} }; };
// Ami a helyben választottból már a kosárban van, azt onnantól a kosár tudja. Ha a lap másolatot tartana, egy másik lapon váltott terméket visszaírna a régire.
const helyi = (csere, kos) => Object.fromEntries(Object.entries(csere).filter(([x, id]) => kos.csere[x] !== id));
// A heti menü állapota a címből vagy a tárolóból. Amit nem mond, az alapérték, különben a korábbi választás ottmaradna. Hozzávalót itt nem lehet kihagyni, a kosárba is mind bekerül.
const hetibol = (c) => { const { megvan, nem, melle, ...h } = cimbol(A, c); return { bolt: null, csere: {}, ...h }; };
const lattar = (x) => Array.isArray(x) && /^\d{4}-\d\d-\d\d$/.test(x[0]) && x[0] < A.nap && x[1] > 0;
// Egy étel korábban látott ára: csak akkor szólunk, ha azóta változott
function latta() { const o = tar.olvas('lattam') || {}, ki = {}; for (const [id, l] of Object.entries(o)) { const regi = Array.isArray(l) && l.filter(lattar).at(-1); if (regi) ki[id] = regi; } return ki; }
function megjegyez(id) {
  const o = tar.olvas('lattam') || {}, r = etel(A, id), v = rangsor(kosarak(A, igeny(A, [r], 4)))[0];
  if (!v.hianyzik.length) tar.ir('lattam', { ...o, [id]: [...(Array.isArray(o[id]) ? o[id] : []).filter(lattar).slice(-1), [A.nap, v.ossz]] });
}

let s, kesz = {}, utolso, szalag, kor = 0, harap, nema = false, mirol;
const hirek = document.getElementById('hirek');

// Csak azt a részt cseréljük, amelyik változott, és a fókusz ott marad, ahol volt.
function rajzol({ elso, gomb: honnan } = {}) {
  if (lap === 'asztal') { s.teljes = gep(); document.getElementById('tartalom').classList.toggle('nyitva', s.nyit); document.getElementById('tartalom').classList.toggle('kihuzva', s.nagy); gyok.classList.toggle('etelnyitva', s.nyit || s.nagy); $('.lapka').dataset.ful = s.ful; }
  const elotte = elso || nema ? null : pillanat(), masik = mirol !== [s.recept, s.nagy].join(); mirol = [s.recept, s.nagy].join();
  const uj = NEZET[lap](A, s), akt = document.activeElement?.id, resz = document.activeElement?.closest?.('[data-r]')?.dataset.r;
  if (lap === 'kosar') kosarrajz(uj, elso, honnan);
  for (const el of $$('[data-r]')) {
    const n = el.dataset.r, h = uj[n];
    if (h === undefined || h === kesz[n] || (lap === 'kosar' && ['kassza', 'mashol', 'polc'].includes(n))) continue;
    const cserel = () => { const f = $('.fulek', el)?.scrollLeft; el.innerHTML = h; if (f !== undefined) fulhoz($('.fulek', el), f); };
    if (elso) cserel(); else if (n === 'nagy' && kartyacsere(el, h)) ; else if (n === 'racs' || (lap === 'kosar' && n === 'etelek')) atrendez(el, 'li', cserel); else if (lap === 'akciok' && n === 'lista') atrendez(el, '.akcio', cserel); else if (['nem', 'otthon', 'mentett'].includes(n)) atrendez(el, 'button', cserel, (x) => x.dataset.v || ''); else cserel();
    if (elotte && !masik && !kesz[n] && h) beuszik([...el.children], 0, 45);
    if (n === 'lepesek') figyel(el);
    kesz[n] = h;
  }
  if (lap === 'asztal') {
    const t = $('.temak'); fulhoz(t, t.scrollLeft);
    if (!elso && uj.alul && !s.nagy && utolso?.kep?.v.ossz !== uj.kep.v.ossz && !nyugi()) $('.osszegke')?.animate([{ transform: 'rotateX(-90deg)' }, { transform: 'rotateX(14deg)', offset: 0.6 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
  }
  $$('[data-csak-ha]').forEach((el) => { const volt = !el.hidden, m = volt && elotte ? el.offsetHeight : 0; el.hidden = !uj[el.dataset.csakHa]; if (elotte && !volt && !el.hidden) nyilik(el); if (m && el.hidden) el.nextElementSibling?.animate([{ transform: `translateY(${Math.min(m, 260)}px)` }, { transform: 'none' }], { duration: 340, easing: KIFUT }); });
  if (lap === 'etelek') { document.getElementById('keret').value = s.f.keret; document.getElementById('konnyu').checked = s.f.konnyu; document.getElementById('szkartya').checked = s.f.kartya; }
  if (akt && ![akt, 'nyugta'].includes(document.activeElement?.id)) {
    const cel = [akt, ...potfokusz(akt)].map((id) => document.getElementById(id)).find((x) => x && !x.disabled && x.offsetParent) || (resz && $(`[data-r="${resz}"] :is(a, button, input)`));
    cel?.focus({ preventScroll: true });
  }
  const cs = $('.csoki'), regi = harap; if (cs && !cs.firstChild) { csoki(cs, elso ? undefined : harap); harap = cs.dataset.harap; if (!elso && harap === 'kesz' && regi !== 'kesz') { document.getElementById('nyugta').focus({ preventScroll: true }); scrollTo({ top: 0, behavior: nyugi() ? 'auto' : 'smooth' }); } } // a billentyűzettel pipáló se maradjon lent
  if (!elso && utolso?.hir !== uj.hir) hirek.textContent = uj.hir;
  utolso = uj; mozdul(elotte, lap === 'asztal' && masik);
}
// Újrarajzolás után a fülsor ott áll, ahol volt, és a kiválasztott fül látszik
function fulhoz(f, hol) {
  if (!f) return; f.scrollLeft = hol;
  const b = $('[aria-pressed=true], [aria-current=true]', f)?.getBoundingClientRect(), q = f.getBoundingClientRect(); if (!b) return;
  if (b.right > q.right - 40) f.scrollLeft += b.right - q.right + 40; else if (b.left < q.left + 40) f.scrollLeft -= q.left + 40 - b.left;
}
function potfokusz(id) {
  const [t, v = ''] = [id.slice(0, id.indexOf('-')), id.slice(id.indexOf('-') + 1)];
  return { naprecept: ['napnyit-' + v.split('.')[0]], naptorol: ['napnyit-' + v], kosarba: ['benne'], foki: ['fobe-1'], fobe: ['foki-1'], hetkosarba: ['benne'], kivesz: ['kosarba-' + v], keves: ['tesz-' + v], visszatesz: ['aru-' + v], valt: ['lista-1', 'ful-' + s.ful, 'hetkosarba-1'], urit: ['visszakos-1'], visszakos: ['lista-1'], megtart: ['urit-1'], nemtorol: ['kartya-1'], benem: ['kinem-' + v, 'irnem'], kinem: ['irnem'], bemegvan: ['kimegvan-' + v, 'irmegvan'], kimegvan: ['irmegvan'], mentettorol: ['mentnev'], akcioba: ['akvalt-' + v], akvalt: ['akcioba-' + v], akmegsem: ['akcioba-' + v], nagy: ['nagy-' + (1 - v)], nyit: ['megvan-' + v], lista: v === '1' ? ['lista-0'] : ['lista-1'] }[t] || [];
}

// Kosár: az áru előbb átér a fény alatt, csak utána vált a kassza, a bolt és a polc
function kosarrajz(uj, elso, honnan) {
  const fo = document.getElementById('tartalom'), ny = document.getElementById('nyugta'), listan = !!(s.lista && uj.van), volt = !ny.hidden, ez = ++kor;
  fo.hidden = listan; ny.hidden = !listan; if (!listan) s.lista = false;
  fo.classList.toggle('ures', !uj.van);
  szalag ||= futoszalag((k) => leveszem(k));
  const varj = szalag.frissit(uj.szalag.map((x) => ({ ...x, rajz: rajz(A, x.k) })), honnan);
  kesobb(elso ? 0 : varj, () => {
    if (ez !== kor) return; // közben újabb változás jött, az már a teljes új állapotot rajzolja ki
    const ka = $('[data-r=kassza]'), szam = +($('strong', ka)?.dataset.szam || 0);
    if (kesz.kassza !== uj.kassza) { ka.innerHTML = uj.kassza; kesz.kassza = uj.kassza; if (!elso) porog($('strong', ka), szam); }
    if (kesz.mashol !== uj.mashol) { $('[data-r=mashol]').innerHTML = uj.mashol; kesz.mashol = uj.mashol; }
    if (kesz.polc !== uj.polc) { if (elso) $('[data-r=polc]').innerHTML = uj.polc; else polccsere($('[data-r=polc]'), uj.polc); kesz.polc = uj.polc; }
  });
  if (!listan && volt && !elso) beuszik([...fo.children].slice(0, 5), 0, 40);
  if (listan && !volt) { kesz.nyugta = uj.nyugta; ny.innerHTML = uj.nyugta; scrollTo(0, 0); if (!elso) { ny.focus({ preventScroll: true }); nyomtat($('.papir', ny)); } }
}

function ment() {
  if (lap === 'etelek') { menet.ir('szures', s.f); beallir({ fo: s.f.fo, kartya: s.f.kartya }); return; }
  if (lap === 'akciok') return;
  if (lap === 'kosar') { if (!s.idegen) kosir(s); const ures_ = !Object.keys(s.db).length; history.replaceState({ ...history.state, sajat: !s.idegen }, '', ures_ ? location.pathname : '#' + kosnev(s, { kartya: s.kartya, lista: s.lista })); if (!s.idegen) beallir({ ...jofo(), kartya: s.kartya }); return; }
  if (lap === 'asztal') {
    const r = etel(A, s.recept), c = s.nyit ? '#' + cimbe({ fo: s.fo, bolt: s.bolt, kartya: s.kartya, nem: s.nem, megvan: s.megvan, melle: s.melle, csere: s.csere }) : '', h = { ...history.state, id: s.recept, tema: s.tema, nyit: s.nyit, nagy: s.nagy && (s.honnan || s.recept) };
    try { history.replaceState(h, '', asztalut() + c); } catch { history.replaceState(h, '', c || location.pathname); } // mappából megnyitva a böngésző nem enged másik fájl címére váltani
    document.title = `${s.nyit ? r.nev : A.temak[s.tema].nev} | ${$('.nev span').textContent}`; beallir({ fo: s.fo, kartya: s.kartya }); return;
  }
  const c = cimbe({ nap: s.nap, fo: s.fo, bolt: s.bolt, kartya: s.kartya, csere: s.csere });
  history.replaceState(history.state, '', '#' + c); if (lap === 'heti') tar.ir('heti', c);
  beallir({ fo: s.fo, kartya: s.kartya });
}
const asztalut = () => A.gyoker + (s.nyit ? `recept/${s.recept}.html` : `tema/${s.tema}.html`);
const all = (v, gomb_) => { s = { ...s, masolt: '', kezi: false, kivett: null, ...v }; if (lap === 'kosar') s = bolttal(s, s.kartya); if (lap === 'asztal' && gep()) s.nyit = true; ment(); rajzol({ gomb: gomb_ }); };
const allf = (v) => all({ f: { ...s.f, ...v }, uzenet: '' });
const valt = (l, x) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
const rendez = (l, sor) => sor.filter((x) => l.includes(x)); // a mentett szűrők összehasonlításához állandó sorrend
const sz = lap === 'etelek';

function kosarmod(k, mi) { const r = mi?.getBoundingClientRect(); kosir(k); const kos = kosolvas(); s = { ...s, kos, csere: helyi(s.csere, kos) }; ment(); rajzol(); kosarbaRepul(mi, false, r); } // a rajzolás kicserélheti a képet, ezért előtte kell lemérni
const mostbolt = () => A.boltok.indexOf(utolso.bolt), naphoz = (i, id) => s.nap.map((x, j) => (j === +i ? id : x));
const kosres = ({ db, et, het, kocsi, bolt, vart, csere }) => ({ db, et, het, kocsi, bolt, vart, csere }); // ennyiből hozható vissza, amit kivett
function leveszem(k, polcrol) {
  const t = utolso.kep.v.tetelek.find((x) => x.k === k)?.t, n = levesz(A, k, mostbolt(), t, s.db[k], s), { [k]: _, ...db } = s.db;
  if (n) return all({ db: { ...s.db, [k]: n } });
  const l = Object.keys(s.db), kov = l[l.indexOf(k) + 1] || l[l.indexOf(k) - 1]; // a fókusz a szomszéd árura lép, ha nincs, a polcra, ha az sem látszik, a visszavonásra
  all({ db, kocsi: s.kocsi.filter((x) => x !== k), ...(uresE({ db }) && { et: [], het: [] }), kivett: [k, kosres(s)] });
  (document.getElementById(kov && !polcrol ? 'aru-' + kov : 'tesz-' + k) || document.getElementById('visszatesz-' + k))?.focus({ preventScroll: true });
}

async function kuld(mit) {
  const url = location.href.replace(/#.*/, '') + '#' + kosnev(s, { bolt: utolso.bolt, kartya: s.kartya, lista: true }), szoveg = mit === 'link' ? url : utolso.szoveg;
  if (mit === 'link' && navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: 'Bevásárlólista, ' + utolso.bolt, url }); return; } catch (h) { if (h.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(szoveg); s = { ...s, masolt: mit, kezi: false }; } catch { s = { ...s, masolt: '', kezi: true }; }
  rajzol();
  if (s.kezi) { const t = document.getElementById('kezi'); t.value = szoveg; t.focus(); t.select(); } else hirek.textContent = 'Kimásoltam.';
}

// Akció visszavonása: a választott termék mindig, a mennyiség csak akkor, ha innen került be. Ami egy recepthez kell, az marad.
function akki(v, mennyiseg) {
  const [k, b] = v.split('.'), kos = kosolvas(), kell = etelekhez(A, kos.et)[k], volt = kos.db[k], marad = !mennyiseg ? volt : kell ? Math.min(volt, kell) : 0, db = { ...kos.db, [k]: marad }, { [k + '.' + b]: _, ...csere } = kos.csere;
  if (!marad) delete db[k];
  kosir({ ...kos, db, csere }); s = { ...s, innen: s.innen?.filter((x) => x !== k), kos: kosolvas() }; rajzol(); kosarbaRepul($(':is(.rajz, img)', document.getElementById('akcioba-' + v)?.closest('li, .elso') || document.createElement('i')), true);
}

const TEENDO = {
  fo: (v) => (sz ? allf({ fo: +v }) : all({ fo: +v })),
  // Ételen és heti menün visszaáll magától választóra, ha azt a boltot kéri, amelyikben amúgy is számolnánk. A kosár boltja viszont marad, amíg át nem váltja.
  bolt: (v) => all({ bolt: v && v !== utolso.auto ? v : null, vart: null }), valt: (v) => TEENDO.bolt(v),
  // étel
  nyit: (v) => all({ nyitva: s.nyitva === v ? null : v }),
  csere: (v) => { const [k, b, id] = v.split('.'); all({ csere: { ...s.csere, [k + '.' + b]: id }, bolt: b }); },
  nemtorol: () => all({ nem: [] }),
  ful: (v) => { const f = $$('[role=tab]').map((x) => x.dataset.v), d = Math.sign(f.indexOf(v) - f.indexOf(s.ful)); s = { ...s, ful: v }; rajzol(); laplep(d); const l = $('.lapka'); if (gep()) l.scrollTop = 0; else if (scrollY > l.offsetTop) scrollTo({ top: l.offsetTop, behavior: 'instant' }); },
  foki: () => all({ fo: FOK[FOK.indexOf(s.fo) - 1] || s.fo }), fobe: () => all({ fo: FOK[FOK.indexOf(s.fo) + 1] || s.fo }),
  melle: (v) => all({ melle: valt(s.melle, v) }),
  kosarba: (v) => { const k = kosolvas(), vart = s.bolt ? null : k.vart, uj = beteszEtel(A, k, v, s.fo, [...s.nem, ...s.megvan.filter((x) => !s.nem.includes(x))], s.melle); s = { ...s, bolt: null }; kosarmod({ ...k, ...uj, het: k.het.filter((x) => x[0] !== v), csere: { ...k.csere, ...s.csere }, bolt: utolso.bolt, vart }, $('.elol :is(img, svg)')); },
  kivesz: (v) => { const k = kosolvas(); kosir({ ...k, ...kiveszEtel(A, k, v) }); const kos = kosolvas(), itt = utolso.bolt; s = { ...s, kos, csere: helyi({ ...k.csere, ...s.csere }, kos), bolt: kos.bolt || itt === A.boltok[utolso.kep.l[0].b] ? s.bolt : itt }; ment(); rajzol(); kosarbaRepul($('.elol :is(img, svg)'), true); }, // az étel a választott termékekkel és bolttal marad az asztalon, akkor is, ha a kosár kiürült
  // akciók
  akbolt: (v) => all({ bolt: v || null }),
  akcioba: (v, el) => {
    const [k, b, id] = v.split('.'), kos = kosolvas(), t = A.termek[k][A.boltok.indexOf(b)].find((x) => x[0] === id); if (akcioAllapot(A, { ...s, kos }, v).mi === 'benn') return akki(v, true);
    if (!kos.db[k]) s = { ...s, innen: [...(s.innen || []), k] };
    kosarmod({ ...kos, db: { ...kos.db, [k]: kos.db[k] || (t[3] === 1 ? A.hozzavalok[k].adag : t[2]) }, csere: { ...kos.csere, [k + '.' + b]: id }, bolt: kos.bolt || b }, $(':is(.rajz, img)', el.closest('li, .elso')));
  },
  akvalt: (v) => { kosir({ ...kosolvas(), bolt: v.split('.')[1], vart: null }); s = { ...s, kos: kosolvas() }; rajzol(); },
  akmegsem: (v) => akki(v, s.innen?.includes(v.split('.')[0])),
  // heti menü
  het: (v) => all({ nap: hetre(A.hetek[v]), napnyit: null }),
  napnyit: (v) => { all({ napnyit: s.napnyit === +v ? null : +v }); $('.napvalaszto')?.scrollIntoView({ block: 'nearest', behavior: nyugi() ? 'auto' : 'smooth' }); },
  napalk: (v) => all({ napalk: v }),
  naprecept: (v, el) => { const [i, id] = v.split('.'), r = $('.tany', el).getBoundingClientRect(); all({ nap: naphoz(i, id), napnyit: null }); odacsuszik($(`#nap-${i} .tany`), r); },
  naptorol: (v) => all({ nap: naphoz(v, null), napnyit: null }),
  hetkosarba: () => { const regi = kosolvas(), k = { ...regi, ...beteszHet(A, regi, s.nap.filter(Boolean), s.fo), csere: { ...regi.csere, ...s.csere }, bolt: utolso.bolt, vart: s.bolt ? null : regi.vart }; const t = $$('.napok > li .talka .tany:not(.ures)'); s = { ...s, bolt: null }; kosarmod(k, t[0]); t.slice(1).forEach((x, i) => kesobb(90 * (i + 1), () => kosarbaRepul(x))); },
  // kosár
  polc: (v) => all({ polc: v }),
  // Első koppintásra egy csomag vagy egy adag kerül be, utána mindig még egy
  tesz: (v, el) => {
    const h = A.hozzavalok[v], q = s.db[v], uj = !q && polcon(A, v, uresE(s) ? A.boltok.map((_, b) => b) : [mostbolt()], s.kartya);
    all({ db: { ...s.db, [v]: q ? leptet(h, utolso.kep.v.tetelek.find((x) => x.k === v).t, q, 1) : uj ? uj.q : h.adag }, bolt: s.bolt || (uj ? A.boltok[uj.b] : null), elozo: '' }, el.closest('.polcaru') && document.getElementById('tesz-' + v));
  },
  tobb: (v, el) => TEENDO.tesz(v, el), keves: (v) => leveszem(v, true), visszatesz: () => all({ ...s.kivett[1] }),
  nyomtatom: () => print(),
  etelki: (v) => all({ ...kiveszEtel(A, s, v), kivett: [v, kosres(s)] }),
  urit: () => all({ ...URESKOS, elozo: tar.olvas('kosar') }),
  visszakos: () => all({ ...URESKOS, ...(s.idegen ? { kartya: !!jofo().kartya, ...kosolvas() } : cimbol(A, s.elozo)), elozo: '', idegen: false }),
  megtart: () => all({ idegen: false, elozo: tar.olvas('kosar') + '&kartya=' + (jofo().kartya ? 1 : 0) }),
  lista: (v) => {
    if (v === '0') { if (history.state?.listabol) history.back(); else all({ lista: false }); return; }
    history.pushState({ ...history.state, listabol: true }, ''); all({ lista: true });
  },
  kuld,
  // ételek szűrője
  alk: (v) => allf({ alk: v }), rang: (v) => allf({ rang: v }), perc: (v) => allf({ perc: +v }),
  szuro: (v) => { all({ szuro: v === '1' && !s.szuro }); if (v === '0') { $('.racshely').scrollIntoView({ behavior: nyugi() ? 'auto' : 'smooth' }); document.getElementById('szuro-1').focus({ preventScroll: true }); } },
  kesz: (v) => all({ f: { ...SZURO, ...s.mentett[v][1] }, uzenet: '' }),
  benem: (v) => all({ f: { ...s.f, nem: rendez([...s.f.nem, v], A.hasznalt) }, uzenet: '', ...urit_('irnem') }),
  kinem: (v) => allf({ nem: s.f.nem.filter((x) => x !== v) }),
  bemegvan: (v) => all({ f: { ...s.f, megvan: rendez([...s.f.megvan, v], A.hasznalt) }, uzenet: '', ...urit_('irmegvan') }),
  kimegvan: (v) => allf({ megvan: s.f.megvan.filter((x) => x !== v) }),
  szurotorol: () => { all({ f: { ...SZURO, fo: s.f.fo, alk: s.f.alk }, uzenet: '', ...urit_('irnem'), ...urit_('irmegvan') }); },
  mentettorol: () => { const m = s.mentett.filter(([, f]) => JSON.stringify(f) !== JSON.stringify(s.f)); tar.ir('szurok', m); all({ mentett: m, uzenet: 'Törölve.' }); },
};
function urit_(id) { document.getElementById(id).value = ''; return { [id]: '' }; }
const JELOLO = {
  kartya: (be) => all({ kartya: be }),
  megvan: (be, v) => all({ megvan: be ? [...s.megvan, v] : s.megvan.filter((x) => x !== v), nyitva: s.nyitva === v ? null : s.nyitva }),
  kocsi: (be, v) => all({ kocsi: be ? [...s.kocsi, v] : s.kocsi.filter((x) => x !== v) }),
  boltki: (be, v) => allf({ ki: rendez(valt(s.f.ki, v), A.boltok) }),
  szkartya: (be) => allf({ kartya: be }),
  konnyu: (be) => allf({ konnyu: be }),
};

function indul() {
  // Az építéskor kirajzolt állapot: ami ezzel egyezik, ahhoz nem nyúlunk.
  s = alap(); kesz = NEZET[lap](A, s); s = kezdo(); if (lap === 'asztal') figyel($('.ful-lepesek')); // a kész lapon lévő képeket nem a rajzolás teszi ki
  if (lap === 'kosar') ment();
  rajzol({ elso: true });
  // Dupla koppintásnál a második annak szól, ami az elsőnél volt az ujj alatt. Ha közben más került oda, azt nem nyomjuk meg helyette. Az asztalt gyorsan is lehet forgatni.
  let elobb = { ido: -1e9 }; const hol = (el) => { const q = el?.getBoundingClientRect(); return q?.width ? [q.x, q.y] : [-1e4, 0]; }, arrebb = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 12; // néhány képpont még csak a nyíló rész megérkezése
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('button, a, label'), mi = el && (el.id || el.getAttribute('href') || el.textContent), most = { ido: ev.timeStamp, x: ev.clientX, y: ev.clientY, mi, el, hely: hol(el) };
    if (!ev.detail || !el || el.closest('.tal')) return;
    if (mi !== elobb.mi && most.ido - elobb.ido < 300 && Math.hypot(most.x - elobb.x, most.y - elobb.y) < 24 && arrebb(hol(elobb.el.isConnected ? elobb.el : document.getElementById(elobb.el.id)), elobb.hely)) { ev.preventDefault(); ev.stopImmediatePropagation(); }
    elobb = most;
  }, true);
  document.addEventListener('click', (ev) => { const el = ev.target.closest('button[data-t]'); if (!el) return; TEENDO[el.dataset.t]?.(el.dataset.v, el); const [mi, ...v] = el.id.split('-'), par = { be: 'ki', ki: 'be' }[mi.slice(0, 2)]; gombvalasz(document.getElementById(el.id) || (par && document.getElementById([par + mi.slice(2), ...v].join('-'))) || $('#benne')); });
  document.addEventListener('change', (ev) => { const el = ev.target; if (el.type !== 'checkbox') return; JELOLO[el.dataset.t]?.(el.checked, el.dataset.v); pipal(document.getElementById(el.id)); });
  document.addEventListener('input', (ev) => {
    const el = ev.target;
    if (el.id === 'keret') { nema = true; allf({ keret: +el.value }); nema = false; } // húzás közben csak a lista rendeződik
    if (el.id === 'irnem' || el.id === 'irmegvan') { s = { ...s, [el.id]: el.value }; rajzol(); }
  });
  document.addEventListener('keydown', (ev) => { if (ev.key !== 'Enter' || !['irnem', 'irmegvan'].includes(ev.target.id)) return; ev.preventDefault(); if (ev.target.value.trim()) $(`button[data-t=${ev.target.id.replace('ir', 'be')}]`)?.click(); });
  document.getElementById('mentes')?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const mezo = document.getElementById('mentnev'), n = mezo.value.trim();
    if (!n) { s = { ...s, uzenet: 'Adj neki nevet.' }; rajzol(); hirek.textContent = s.uzenet; mezo.focus(); return; }
    const m = [...s.mentett.filter((x) => x[0] !== n && JSON.stringify(x[1]) !== JSON.stringify(s.f)), [n, s.f]]; // ugyanaz a szűrés új néven: átnevezés
    tar.ir('szurok', m); mezo.value = ''; all({ mentett: m, uzenet: 'Elmentve.' }); hirek.textContent = s.uzenet;
  });
  // Az ártörténet pontjai: egérrel vagy koppintással az adott nap ára
  const pont = (be) => (ev) => { const g = ev.target.closest('[data-pont]'), p = g?.closest('.panel').querySelector('.itelet'); if (p) p.textContent = be ? g.dataset.pont : p.dataset.alap; };
  document.addEventListener('pointerover', pont(true)); document.addEventListener('pointerout', pont(false));
  const pontra = (g, i, ki) => { const l = $$('[data-pont]', g), p = g.closest('.panel').querySelector('.itelet'); l.forEach((x, j) => x.classList.toggle('vizsgalt', !ki && j === i)); g.setAttribute('aria-valuenow', i); g.setAttribute('aria-valuetext', l[i].dataset.pont); p.textContent = ki ? p.dataset.alap : l[i].dataset.pont; };
  document.addEventListener('keydown', (ev) => {
    const g = ev.target.closest('.grafikon'); if (!g) return; const n = +g.getAttribute('aria-valuemax'), i = +g.getAttribute('aria-valuenow'), uj = { ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, Home: 0, End: n }[ev.key];
    if (uj !== undefined) { ev.preventDefault(); pontra(g, Math.max(0, Math.min(n, uj))); }
  });
  document.addEventListener('focusout', (ev) => { const g = ev.target.closest('.grafikon'); if (g) pontra(g, +g.getAttribute('aria-valuemax'), true); });
  const cimrol = () => {
    if (lap === 'akciok' || lap === 'etelek') return;
    // Oldalon belüli ugrás (pl. „Ugrás a tartalomra”): a választások nem veszhetnek el tőle.
    if (location.hash && !location.hash.includes('=')) { ment(); return; }
    s = kezdo(); rajzol();
  };
  if (lap === 'asztal') return asztaloldal(cimrol);
  addEventListener('hashchange', cimrol); addEventListener('popstate', () => { if (lap === 'kosar') cimrol(); });
}

function regiAr() {
  const n = Math.floor((Date.now() - Date.parse(A.nap + 'T04:00:00+01:00')) / 864e5), el = document.getElementById('regiar');
  if (n >= 2 && el) { el.textContent = `Ezek az árak ${n} naposak (${datum(A.nap)}), azóta változhattak.`; el.hidden = false; }
}

// A mai ajánlat a látogató létszámával: a recept is azzal nyílik
function ajanlat() { const m = maiAjanlat(A, { fo: 4, kartya: false, ...jofo() }), hol = $('.sav[data-etel]'); $('.cimkek', hol).innerHTML = m.cimkek; $('.mondat', hol).textContent = m.mondat; }
function kezdolap() {
  ajanlat(); savnyitas();
  if (gyok.classList.contains('takar')) { menet.ir('nyito', 1); nyito(A); }
  $('.nev').addEventListener('click', (ev) => { // a csokiérmére koppintva újra megterítünk
    if (nyugi() || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    ev.preventDefault(); scrollTo({ top: 0, behavior: 'instant' }); const S = $('.savok'); S.classList.add('azonnal'); $$('.sav').forEach((x, i) => x.classList.toggle('nyitva', !i)); void S.offsetWidth; S.classList.remove('azonnal'); nyito(A, 4000);
  });
}
// Az asztal: fülekkel tematikát, forgatással ételt váltunk; a nyitott étel lapja közben nyitva marad
let asz;
function asztaloldal(cimrol) {
  const sor = () => A.temak[s.tema].etelek, uj_ = (id) => tiszta(A, s, id), be = () => beuszik([...$('.nevjegy').children, ...$('.ara').children], 0, 45), elol = () => $('.tanyer.elol .tany');
  const nyit = () => {
    if (s.nyit || gep()) return;
    s = { ...s, nyit: true, ful: 'hozzavalok' }; const h = { id: s.recept, tema: s.tema, nyit: true, belul: true };
    try { history.pushState(h, '', asztalut()); } catch { history.pushState(h, '', '#nyitva=1'); }
    ment(); megjegyez(s.recept); rajzol(); scrollTo({ top: 0, behavior: 'instant' }); lapfel(); document.getElementById('ful-hozzavalok').focus({ preventScroll: true });
  };
  // A teljes asztal: a mostani tányér a helyére repül, a többit köré terítjük. Egy tányérra koppintva az jön vissza, és nyílik a lapja.
  TEENDO.nagy = (v) => {
    if (v === '0') { if (history.state?.nagyra) return history.back(); return valaszt(s.recept); }
    const r = elol().getBoundingClientRect(); s = { ...s, nagy: true, honnan: s.recept };
    try { history.pushState({ ...history.state, belul: false, nagyra: true }, ''); } catch { /* mappából megnyitva sem gond: gombbal is vissza lehet jönni */ }
    ment(); rajzol(); terit(r);
  };
  const terit = (r) => { const hol = $(`#teritek-${s.honnan}`) || $(`#teritek-${s.recept}`); scrollTo({ top: 0, behavior: 'instant' }); if (!gep() && hol.getBoundingClientRect().bottom > innerHeight - 150) hol.scrollIntoView({ block: 'center', behavior: 'instant' }); megterit($('.hossztabla'), hol); atrepul($('.tany', hol), r); hol.focus({ preventScroll: true }); };
  const valaszt = (id) => {
    const r = $(`#teritek-${id} .tany`)?.getBoundingClientRect(), masik = id !== s.recept; s = { ...s, ...(masik ? uj_(id) : {}), nagy: false, honnan: null, nyit: true, ...(masik && { ful: 'hozzavalok' }) };
    history.replaceState({ ...history.state, nagyra: false, nagy: false, innenis: true }, ''); ment(); megjegyez(id); asz.terit(tanyerok(A, s), sor().indexOf(id), sor().length); rajzol(); scrollTo({ top: 0, behavior: 'instant' }); lapfel(); atrepul(elol(), r); document.getElementById('ful-' + s.ful).focus({ preventScroll: true });
  };
  const csuk = () => { if (s.nagy) return TEENDO.nagy('0'); if (!s.nyit || gep()) return; if (history.state?.belul) return history.back(); s = { ...s, nyit: false }; ment(); rajzol(); scrollTo({ top: 0, behavior: 'instant' }); };
  if (s.tema !== D.tema || s.recept !== D.recept) $('.tanyerok').innerHTML = tanyerok(A, s);
  if (s.nyit) megjegyez(s.recept);
  history.replaceState({ ...history.state, id: s.recept, tema: s.tema, nyit: s.nyit }, '');
  asz = asztal(sor().indexOf(s.recept), sor().length, {
    valt(i, d) { s = { ...s, ...uj_(sor()[i]), nyit: s.nyit || gep() }; ment(); if (s.nyit) megjegyez(s.recept); rajzol(); be(); if (s.nyit) laplep(d); if (s.nyit && !gep() && scrollY > 0) scrollTo({ top: 0, behavior: nyugi() ? 'auto' : 'smooth' }); },
    koppint: () => (s.nyit ? csuk() : nyit()),
  });
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest('#nyitom, .temak a, .terites'); if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey) return; ev.preventDefault();
    if (a.id === 'nyitom') return nyit(); if (a.matches('.terites')) return valaszt(sor()[a.dataset.i]); const k = a.dataset.tema; if (k === s.tema) return;
    s = { ...s, tema: k, ...uj_(A.temak[k].etelek[0]), nyit: s.nagy && s.nyit }; ment(); asz.terit(tanyerok(A, s), 0, sor().length); rajzol(); if (s.nagy) { scrollTo({ top: 0, behavior: 'instant' }); megterit($('.hossztabla')); } $('.temak [aria-current]').focus({ preventScroll: true });
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') csuk();
    const f = ev.target.closest('[role=tab]'), l = $$('[role=tab]'); if (!f || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return;
    ev.preventDefault(); const i = l.indexOf(f), uj = { ArrowLeft: (i + l.length - 1) % l.length, ArrowRight: (i + 1) % l.length, Home: 0, End: l.length - 1 }[ev.key]; TEENDO.ful(l[uj].dataset.v); document.getElementById('ful-' + s.ful).focus();
  });
  addEventListener('hashchange', () => { if (history.state?.id) return; history.replaceState({ id: s.recept, tema: s.tema, nyit: s.nyit }, ''); cimrol(); }); // csak a kézzel átírt cím; a visszalépést a popstate intézi
  addEventListener('popstate', () => {
    const h = history.state; if (!h?.id) return;
    const volt_ = s.nagy !== !!h.nagy && (s.nagy ? $(`#teritek-${h.id} .tany`) : elol())?.getBoundingClientRect();
    if (volt_ !== false) { const innen = s; s = { ...kezdo(), ful: s.ful, fo: s.fo, kartya: s.kartya }; ment(); /* a régi címben még a régi létszám áll */ if (s.tema !== innen.tema) asz.terit(tanyerok(A, s), sor().indexOf(s.recept), sor().length); else asz.ide(sor().indexOf(s.recept)); rajzol(); if (s.nagy) terit(volt_); else { scrollTo({ top: 0, behavior: 'instant' }); if (s.nyit) lapfel(); atrepul(elol(), volt_); const g = document.getElementById('nagy-1'); g.focus({ preventScroll: true }); kileng(g, 8, 240); } return; }
    if (!h.nyit && s.nyit && h.tema === s.tema) { s = { ...s, nyit: false }; ment(); rajzol(); scrollTo({ top: 0, behavior: 'instant' }); $('.tanyer.elol').focus({ preventScroll: true }); return; } // becsukva az az étel marad előttünk, ameddig eljutottunk
    const regi = s; s = kezdo(); if (s.tema !== regi.tema) asz.terit(tanyerok(A, s), sor().indexOf(s.recept), sor().length); else asz.ide(sor().indexOf(s.recept)); rajzol(); if (s.nyit && !regi.nyit) lapfel();
  });
  let volt = gep(); addEventListener('resize', () => { if (gep() !== volt) { volt = gep(); rajzol(); } });
}

// Vissza: oda, ahonnan jött. Ha közvetlenül ide érkezett, a hivatkozás a kezdőlapra visz.
function visszagomb() {
  // Telefonon a fejléc kigördül a hosszú listák fölül, a nyíl viszont maradjon kéznél. Az asztalon nem: ott a fülek vannak fent.
  const nyil = $('.vissza'); if (nyil && lap !== 'asztal') new IntersectionObserver(([x]) => nyil.classList.toggle('lebeg', !x.isIntersecting)).observe($('.fej'));
  const el = $('.vissza'), bent = menet.olvas('bent'); addEventListener('pagehide', () => menet.ir('bent', 1)); if (!el) return;
  el.addEventListener('click', (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    const van = history.state?.belul || history.state?.listabol || history.state?.nagyra || history.state?.innenis || (window.navigation && location.protocol !== 'file:' ? navigation.canGoBack : bent && history.length > 1);
    if (van) { ev.preventDefault(); history.back(); }
  });
}

function mozgaskapcsolo() {
  const el = document.getElementById('mozgas'), ir = () => { el.textContent = nyugi() ? 'Animáció be' : 'Animáció ki'; };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; // a rendszer beállítása erősebb
  el.hidden = false; ir(); el.addEventListener('click', () => { gyok.classList.toggle('nyugi'); tar.ir('mozgas', nyugi() ? 'ki' : ''); fordit(el, ir); feldob(); });
  document.querySelectorAll('.lablec details, .fotosok').forEach((d) => d.addEventListener('toggle', () => { if (d.open) nyilik($('p, ul', d)); }));
}
// A megérintett tányér átrepül a következő lapra, és abból nyílik ki a nagy fotó
function atmenet() {
  addEventListener('pageswap', () => $('.sav.vt')?.classList.add('viszi')); // a felirat csak a váltás pillanatában tűnik el
  document.addEventListener('click', (ev) => {
    const l = ev.target.closest('a[href]'); if (!l || ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey || nyugi()) return; // új fülre nyitva itt nem történik váltás
    $$('.vt').forEach((x) => { x.classList.remove('vt'); x.style.viewTransitionName = ''; }); gyok.classList.remove('honnan-tany', 'honnan-foto', 'honnan-tema'); menet.ir('honnan', '');
    if (lap === 'asztal') return; // az asztalon helyben váltunk
    const a = l.closest('a[href*="recept/"], a[data-tema]'); history.replaceState({ ...history.state, innen: a?.getAttribute('href') }, ''); if (!a) return;
    if (a.dataset.tema) { a.classList.add('vt'); a.style.viewTransitionName = 'foto'; menet.ir('honnan', 'tema'); return; } // a sáv fotója tányérrá kerekedik az asztalon
    const kep = $('img.tany', a), foto = !kep && (a.dataset.etel ? $('img', a) : a.closest('.elso') && $('.elsokep img'));
    if (kep || foto) { (kep || foto).classList.add('vt'); (kep || foto).style.viewTransitionName = kep ? 'tanyer' : 'foto'; }
    menet.ir('honnan', kep ? 'tany' : foto ? 'foto' : '');
  });
}
// Visszalépéskor nincs áttűnés: a böngésző azonnal kirakja a tárolt lapot, az áttűnés viszont utána még egyszer a régit mutatná, és lassú telefonon ez villog.
// Helyette az a tányér mozdul meg, ahonnan tovább ment, így látja, hol tartott. Hogy melyik az, azt a lap saját előzménye őrzi, mert az asztalon közben tovább is lapozhatott.
function visszaut() {
  addEventListener('pageswap', (ev) => { const v = ev.viewTransition; if (v && ev.activation?.navigationType === 'traverse') { v.ready.catch(() => {}); v.skipTransition(); } });
  const erkezik = () => {
    const { innen, ...h } = history.state || {}; if (!innen) return; history.replaceState(h, '');
    visszatesz($$('a[href] img').find((x) => { const r = x.getBoundingClientRect(); return x.closest('a').getAttribute('href') === innen && r.width > 0 && r.bottom > 0 && r.top < innerHeight; }));
  };
  requestAnimationFrame(erkezik); addEventListener('pageshow', (ev) => { if (ev.persisted) requestAnimationFrame(erkezik); });
}

if (!A) { const el = document.getElementById('regiar'); el.innerHTML = 'Az árakat nem sikerült betölteni. <a href="">Töltsd újra az oldalt.</a>'; el.hidden = false; gyok.classList.remove('takar', 'js'); } else {
  A.gyoker = D.gyoker || ''; jelveny(kosolvas()); mozgaskapcsolo(); ermeindit(); visszagomb(); atmenet(); visszaut();
  if (lap in NEZET) indul(); else if (lap === 'kezdo') kezdolap();
  regiAr();
  // Visszalépéskor a böngésző a régi lapot mutatja, és egy másik fülön is változhatott közben a kosár
  const kosfriss = () => {
    const k = kosolvas(); jelveny(k);
    if (lap === 'kosar') { // ha máshol már továbbvásárolt, a régi kosár visszahozása azt törölné: olyankor nincs mit visszahozni
      if (s.idegen) return;
      s = { ...s, ...k, ...(kosnev(k) !== kosnev(s) && { elozo: '', kivett: null }) }; s.lista &&= Object.keys(s.db).length > 0;
    } else if (s?.kos) s = { ...s, kos: k };
    if (lap in NEZET) rajzol({ elso: true });
  };
  // Máshol átállított létszám vagy kártya: visszalépve ne a régi árak álljanak itt. Ha nem állította át, a kosárból nyitott étel létszáma marad.
  jofovolt = JSON.stringify(jofo());
  const beallfriss = () => {
    const most = JSON.stringify(jofo()); if (most === jofovolt) return; jofovolt = most;
    if (lap === 'kezdo') ajanlat();
    if (lap === 'etelek') s = { ...s, f: { ...s.f, ...jofo() } };
    if (lap === 'kosar' && !s.idegen) s = { ...s, ...jofo() };
    if (['asztal', 'heti', 'akciok'].includes(lap)) s = { ...s, ...jofo() };
  };
  addEventListener('pageshow', (ev) => { if (!ev.persisted) return; $$('.vt').forEach((x) => { x.classList.remove('vt', 'viszi'); x.style.viewTransitionName = ''; }); beallfriss(); kosfriss(); });
  addEventListener('storage', (ev) => {
    if (ev.key === 'kajapenz.kosar') kosfriss();
    if (ev.key === 'kajapenz.beall') { beallfriss(); if (lap in NEZET) rajzol({ elso: true }); }
    if (ev.key === 'kajapenz.heti' && lap === 'heti') { const c = tar.olvas('heti') || ''; history.replaceState(history.state, '', '#' + c); s = { ...s, ...hetibol(c), napnyit: null }; rajzol({ elso: true }); }
  });
}

})();
