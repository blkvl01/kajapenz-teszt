(()=>{"use strict";const KIADAS='252087be';
// Minden számítás egy helyen. Ugyanez fut az építéskor, a böngészőben és a tesztekben.
// A termék mezői: [azonosító, név, csomag, mód, ár, rendes ár, kártyás ár vagy 0, elérhetőség %]
// mód: 0 = pontos csomag, 1 = kimért (kilóár), 2 = a súlyt vagy a darabot becsüljük
const FOK = [1, 2, 3, 4, 6, 8];
const NEK = { Aldi: 'Az Aldinak', Auchan: 'Az Auchannak', Lidl: 'A Lidlnek', Penny: 'A Pennynek', Spar: 'A Sparnak', Tesco: 'A Tescónak' };
const HOL = { Aldi: 'az Aldiban', Auchan: 'az Auchanban', Lidl: 'a Lidlben', Penny: 'a Pennyben', Spar: 'a Sparban', Tesco: 'a Tescóban' };

const kerek = (x) => Math.round(x * 1e6) / 1e6;
const egesz = (me) => me === 'db' || me === 'fej' || me === 'tekercs'; // ezekből nem lehet felet venni
// Kimért árunál 5 dekára kerekítünk felfelé, ennél pontosabban a pultnál sem mérik ki. Csomagból egész kell.
const kimert = (q) => Math.ceil(q * 20 - 1e-6) / 20;
// Kevés híján nem veszünk még egy csomagot: egy csomagnál a szükséges mennyiség legfeljebb 15%-a hiányozhat (0,85-höz viszonyítva ez a csomag 0,15 / 0,85 része), többnél ugyanennyi, nem arányosan több.
// Így egy koppintás mindig pontosan egy csomag. Amit darabra számolunk (tojás, zsemle), abból nem hiányozhat: ott a mennyiség és a csomag is egész.
const TURES = 0.15 / 0.85;
const darab = (t, q) => (t[3] === 1 ? kimert(q) : Math.max(1, Math.ceil(q / t[2] - (Number.isInteger(q) && Number.isInteger(t[2]) ? 0 : TURES) - 1e-9)));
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

// A hét hét napból áll, egy napra legfeljebb három étel kerülhet, és ugyanaz az étel egy héten csak egyszer. Régi alakot (naponként egy vagy semmi) is elfogad.
const NAPRA = 3;
function hetre(l) {
  const volt = new Set();
  return Array.from({ length: 7 }, (_, i) => { const nap = []; for (const id of [l[i] || []].flat()) if (id && !volt.has(id) && nap.length < NAPRA) { volt.add(id); nap.push(id); } return nap; });
}
// Mi hiányzik egy napból? 'keves': ami rajta van, attól éhes maradsz; 'edes': csak édesség. Üres napnál semmi, akkor nem főzünk.
const napbaj = (l) => (!l.length ? '' : l.every((r) => r.fajta === 'edes') ? 'edes' : l.reduce((o, r) => o + r.lakat, 0) < 2 ? 'keves' : '');
// Mi illik mellé, sorrendben: édes elé leves, leves után főétel vagy laktató édesség, falatok mellé leves vagy főétel
const MELLEILLO = { edes: [(r) => r.fajta === 'leves', (r) => !r.fajta], leves: [(r) => r.lakat > 1 && (!r.fajta || r.fajta === 'edes')], falat: [(r) => r.fajta === 'leves' || !r.fajta] };
// Ajánlott ételek a kevés naphoz. nap: a nap sorszáma, hétköznap 45, hétvégén 60 perc fér bele; het: ami már rajta van a héten.
function melleillo(A, l, nap, het) {
  const baj = napbaj(l); if (!baj) return [];
  const fajta = baj === 'edes' ? 'edes' : l.some((r) => r.fajta === 'leves') ? 'leves' : 'falat', jelolt = A.receptek.filter((r) => !het.includes(r.id) && r.alk.some((a) => a === 'hetkoznap' || a === 'hetvege') && r.perc <= (nap > 4 ? 60 : 45) && !l.some((x) => x.fo === r.fo));
  return MELLEILLO[fajta].map((jo) => jelolt.filter(jo)).find((x) => x.length) || [];
}

// Olcsó hét: mindig azt a vacsorát vesszük hozzá, amelyikkel a közös kosár a legkevesebbet nő.
// Így a megbontott csomagok maradéka is beszámít. Egy fő hozzávaló és egy húsféle csak egyszer, tészta és krumpli legfeljebb kétszer, leves legfeljebb kettő.
// Kevés étel egy fér bele, édesség magától nem. Akinek a saját kedvenceiből áll össze (csak), annál ez a három nem számít.
function het(A, { fo = 4, nap = 5, perc = 0, nem = [], kartya = false, ki = [], alk = 'hetkoznap', megvan = [], csak = null } = {}) {
  const valaszt = [], KORET = [['teszta', 'spagetti'], ['burgonya']], koret = (r, l) => l.some((k) => r.h[k] || r.koret === k), husa = (r) => Object.keys(r.h).filter((k) => A.hozzavalok[k].polc?.startsWith('Hús'));
  const jelolt = A.receptek.filter((r) => (csak ? csak.includes(r.id) : r.alk.includes(alk)) && (!perc || r.perc <= perc) && !r.kell.some((k) => nem.includes(k)));
  while (valaszt.length < nap) {
    let jo = null;
    for (const r of jelolt) {
      if (valaszt.includes(r) || valaszt.some((v) => v.fo === r.fo)) continue;
      if (husa(r).some((k) => valaszt.some((v) => v.h[k]))) continue;
      if (!csak && (r.fajta === 'edes' || (r.lakat === 1 && valaszt.some((v) => v.lakat === 1)) || (r.fajta === 'leves' && valaszt.filter((v) => v.fajta === 'leves').length >= 2))) continue;
      if (KORET.some((l) => koret(r, l) && valaszt.filter((v) => koret(v, l)).length >= 2)) continue;
      const elso = rangsor(kosarak(A, igeny(A, [...valaszt, r], fo, nem), { kartya, megvan }, ki))[0];
      if (elso && (!jo || elso.hianyzik.length < jo.h || (elso.hianyzik.length === jo.h && elso.ossz < jo.o))) jo = { r, o: elso.ossz, h: elso.hianyzik.length };
    }
    if (!jo) break;
    valaszt.push(jo.r);
  }
  return valaszt;
}

// Ami valamelyik ételbe vagy mellé kell. A többi áru csak a kosárban van: az Akciók arról szól, mit érdemes ma főzni, a mosószer nem oda való.
const etelbe = (A) => new Set([...A.receptek.flatMap((r) => Object.keys(r.h)), ...Object.keys(A.extrak || {})]);
// A mai akciók, és ami főzhető belőlük. Csak az számít, amelyik a saját boltjában is a legolcsóbb: a drága márka leszállítva is drága maradhat.
// mashol: ha ugyanennyi egy másik láncban akció nélkül is kevesebb. Ezt a kártya kiírja, és az ilyen hátrébb kerül. q: ott ennyit kell megvenni hozzá, mert más a csomag.
function akciok(A, min = 5) {
  const ki = [], egyseg = (x) => x[4] / x[2], egesz_ = (x, q) => (x[3] === 1 ? kimert(q) : Math.ceil(q / x[2] - 1e-9)), teljes = (x, q) => Math.round(egesz_(x, q) * x[4]); // két ár összevetésénél a kevés híja is számít, itt nincs tűrés
  const kell = etelbe(A); for (const [k, boltok] of Object.entries(A.termek)) if (kell.has(k)) boltok.forEach((l, b) => {
    const alja = Math.min(...l.map(egyseg)), t = l.filter((x) => x[5] > x[4] && egyseg(x) <= alja * 1.0001).sort((p, q) => q[5] / q[4] - p[5] / p[4])[0], szaz = t ? Math.round(100 - (100 * t[4]) / t[5]) : 0;
    if (szaz < min) return;
    const mas = A.boltok.map((_, i) => ({ b: i, t: i === b ? null : A.termek[k][i].reduce((m, x) => (!m || teljes(x, t[2]) < teljes(m, t[2]) ? x : m), null) })).filter((x) => x.t).map((x) => ({ b: x.b, ar: teljes(x.t, t[2]), q: kerek(egesz_(x.t, t[2]) * (x.t[3] === 1 ? 1 : x.t[2])), kb: x.t[3] === 2 })).sort((x, y) => x.ar - y.ar)[0];
    ki.push({ k, b, t, szaz, mashol: mas && mas.ar < ar(t, t[2]) ? mas : null, etelek: A.receptek.filter((r) => r.h[k]).sort((x, y) => (y.fo === k) - (x.fo === k) || y.kell.includes(k) - x.kell.includes(k) || !!y.foto - !!x.foto) });
  });
  return ki.sort((x, y) => !!x.mashol - !!y.mashol || y.szaz - x.szaz || x.b - y.b);
}

// A közös kosár: et = [[recept, fő, [ami nem kellett bele], [amit mellé kértek]]] (az utolsó elhagyható), db = { hozzávaló: nyers mennyiség }.
const MAXDB = { kg: 60, l: 60, db: 300, fej: 200, tekercs: 200, m: 300 }, legtobb = (h) => h.max || (MAXDB[h.me] ?? Infinity); // vécépapírból, pelenkából egy csomag is sok darab, azoknak saját határuk van
function hozzatesz(A, db, o, elojel = 1) {
  const ki = { ...db };
  for (const [k, q] of Object.entries(o)) { const n = kerek((ki[k] || 0) + elojel * q); if (n > 1e-4) ki[k] = Math.min(legtobb(A.hozzavalok[k]), n); else delete ki[k]; }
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
// A tűrés miatt a pluszgomb néha egy csomagnál kicsit többet ír be (lásd leptet). Ha az étel kikerült, ez a ráadás is menjen: a kézzel betett áruból egész csomagok maradnak, ha ettől itt nem változik a darabszám.
function pontosit(A, { et, db, csere = {} }, b, kartya) {
  const kell = etelekhez(A, et), ki = { ...db };
  for (const [k, m] of Object.entries(db)) {
    const h = A.hozzavalok[k], kezi = m - (kell[k] || 0), t = A.termek[k][b]?.find((x) => x[0] === csere[k + '.' + A.boltok[b]]) || (b >= 0 && olcso(A, k, b, m, kartya)); if (!t || t[3] === 1 || egesz(h.me)) continue;
    const n = Math.floor(kezi / t[2] + 1e-6), uj = kerek((kell[k] || 0) + n * t[2]); if (n > 0 && kezi - n * t[2] <= t[2] * TURES + 0.002 && darab(t, uj) === darab(t, m)) ki[k] = uj;
  }
  return { et, db: ki };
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
// A recept sorában az ár alatt: mekkora csomag ára áll ott. Üres, ha kimérik, vagy ha pont annyit veszünk, amennyi kell.
function csomagban(h, t, q) {
  const n = darab(t, q); if (t[3] === 1 || (!h.gerezd && Math.abs(n * t[2] - q) < 1e-6)) return '';
  return egesz(h.me) && t[2] === 1 ? `${n}\u00a0${h.me}` : `${n}\u00a0csomag, ${csomagolva(t[2], h.me, t[3] === 2)}`;
}
// Egy koppintás a polcon vagy a szalagon: egy csomaggal több vagy kevesebb, kimértnél egy adaggal.
// A nyers mennyiség változik egy csomagnyival, nem a felkerekített: ha később az étel kikerül, pontosan a kézzel hozzátett csomag marad.
function leptet(h, t, q, irany) {
  const max = legtobb(h); // ennél többet a cím sem fogad el, újratöltéskor elveszne
  if (!t || t[3] === 1) { const n = kerek(q + irany * h.adag); return n > h.adag * 0.05 ? Math.min(max, n) : 0; }
  const db = (m) => darab(t, egesz(h.me) ? Math.ceil(m - 1e-6) : m), most = db(q), n = kerek(q + irany * t[2]);
  if (irany < 0) return most === 1 ? 0 : n;
  return Math.min(max, db(n) > most ? n : kerek(t[2] * (most + TURES) + 1e-3)); // ha a csomag alig volt kibontva, a tűrés elnyelné a másodikat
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
const kevesebb = (h, t) => (t && t[3] !== 1 ? (egesz(h.me) && t[2] === 1 ? 'eggyel' : 'egy csomaggal') : mertek(h.adag, h.me).replace(/\u00a0(\D+)$/, (_, m) => `\u00a0${m === 'tekercs' ? 'tekerccsel' : m + (m === 'fej' ? 'jel' : m === 'db' ? '-bal' : m === 'm' || m.endsWith('l') ? '-rel' : '-mal')}`)) + ' kevesebb';
// az 1, az 5, az 50, az 1000, de a 10, a 12, a 100
const azaz = (n) => (/^5|^1$|^1\d{3}$/.test(n) ? 'az' : 'a');
const hova = (bolt) => HOL[bolt].replace(/^az? /, '').replace(/ban$/, 'ra').replace(/ben$/, 're');
const nevelo = (s) => (/^[aáeéiíoóöőuúüű]/i.test(s) ? 'az ' : 'a ') + s;
const HONAP = ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'];
const datum = (s, evvel = true) => { const [e, h, n] = s.split('-').map(Number); return (evvel ? e + '. ' : '') + HONAP[h - 1] + '\u00a0' + n + '.'; };
const felsorol = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' és ' + l.at(-1) : l[0] || '');

// Melyik nap árai látszanak. Reggel, a napi frissítés előtt még a tegnapiak.
const arnap = (nap, ma) => { const n = Math.round((Date.parse(ma) - Date.parse(nap)) / 864e5); return `${n === 0 ? 'Mai árak' : n === 1 ? 'Tegnapi árak' : 'Árak'}, ${datum(nap, false)}`; };
// Ugyanez az adat, de csak a látogató boltjaival. mind: az összes, amelyik közül válogatott
function szukit(A, ki) {
  const kell = A.boltok.map((_, b) => b).filter((b) => !ki.includes(A.boltok[b])); if (!kell.length || kell.length === A.boltok.length) return A;
  const tortenet = {}; for (const [x, l] of Object.entries(A.tortenet)) { const i = x.lastIndexOf('.'), b = kell.indexOf(+x.slice(i + 1)); if (b >= 0) tortenet[x.slice(0, i + 1) + b] = l; }
  return { ...A, mind: A.boltok, boltok: kell.map((b) => A.boltok[b]), termek: Object.fromEntries(Object.entries(A.termek).map(([k, l]) => [k, kell.map((b) => l[b])])), tortenet };
}

// Közeli boltok: melyik lánc legközelebbi üzlete hány kilométerre van, légvonalban. helyek: láncokra bontva az üzletek szélessége és hosszúsága egymás után, tízezredfokban
const KOROK = [2, 5, 15];
function tavok(helyek, sz, h) {
  const ki = {}, r = Math.PI / 180, nyujt = Math.cos(sz * r);
  for (const b of Object.keys(HOL)) { const l = helyek[b] || []; let min = Infinity; for (let i = 0; i < l.length; i += 2) min = Math.min(min, Math.hypot(l[i] / 1e4 - sz, (l[i + 1] / 1e4 - h) * nyujt)); if (min < Infinity) ki[b] = Math.round(min * r * 63710) / 10; }
  return ki;
}
const korben = (tav, r, boltok) => boltok.filter((b) => tav[b] <= r);
// A legkisebb kör, amelyikben már van miből választani. Ha 15 km-en belül is csak egy lánc van, az az egy; ha egy sincs, akkor nincs kör.
const alapkor = (tav, boltok) => KOROK.find((r) => korben(tav, r, boltok).length > 1) || (korben(tav, KOROK.at(-1), boltok).length ? KOROK.at(-1) : 0);
const messze = (km) => (km < 0.95 ? `${Math.max(1, Math.round(km * 10))}00\u00a0m` : `${String(km < 9.95 ? Math.round(km * 10) / 10 : Math.round(km)).replace('.', ',')}\u00a0km`);

// Egy betett étel lenyomata: ha a receptjét vagy a mellé kért dolog adagját azóta átírtuk, már nem tudjuk, miből mennyi az övé
const REGI = '3215a1'; // 2026 decemberéig egyetlen közös lenyomat volt az összes receptre. Ha egy akkori receptet átírunk, ez a sor törlendő
const lenyomat = (A, [id, , , melle = []]) => { let n = 0; for (const c of JSON.stringify([A.receptek.find((r) => r.id === id)?.h, melle.map((k) => [k, A.extrak[k]])])) n = (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0; return n.toString(16); };
// Amit a látogató maga írt fel: nincs ára, a végösszegbe nem számít. A kipipáltak közt egy + jel különbözteti meg az áruktól, a címben a sorszáma.
const FELIRHATO = 30, FELIRAT = 40;
const felirat = (x) => [...String(x).replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, FELIRAT).join('').trim();
const azonos = (a, b) => a.toLowerCase() === b.toLowerCase();
const felirva = (l) => l.map(felirat).filter((x, i, m) => x && m.findIndex((y) => azonos(x, y)) === i).slice(0, FELIRHATO);
const ures = (k) => !Object.keys(k.db || {}).length && !k.irt?.length;
// Két kosár egyben: ami mindkettőben benne van, arról mindent az első mond meg: mennyi, melyik termék, ki van-e pipálva
function osszeont(a, b) {
  const uj = (l, m, id) => [...(l || []), ...(m || []).filter((x) => !(l || []).some((y) => id(y) === id(x)))], maga = (x) => x, eleje = (x) => x[0], csakb = (k) => !Object.hasOwn(a.db || {}, k) && !(k[0] === '+' && (a.irt || []).some((x) => azonos(x, k.slice(1))));
  return { ...b, ...a, db: { ...b.db, ...a.db }, irt: felirva([...(a.irt || []), ...(b.irt || [])]), et: uj(a.et, b.et, eleje), het: uj(a.het, b.het, eleje), csere: { ...Object.fromEntries(Object.entries(b.csere || {}).filter(([x]) => csakb(x.split('.')[0]))), ...a.csere }, kocsi: uj(a.kocsi, (b.kocsi || []).filter(csakb), maga) };
}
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
  const cs = lista('csere').map((x) => x.split('.')).filter(([k, b, id]) => van(k) && ((A.mind?.includes(b) && !A.boltok.includes(b) && /^[\w-]+$/.test(id)) || A.termek[k][A.boltok.indexOf(b)]?.some((t) => t[0] === id))); // a most kihagyott bolt választott terméke is megmarad, ha a bolt visszakerül, újra érvényes
  if (cs.length) ki.csere = Object.fromEntries(cs.map(([k, b, id]) => [k + '.' + b, id]));
  // nap: naponként az első étel; plusz: ugyanazon a napon a többi, ponttal elválasztva
  if (p.has('nap')) { const tobb = (p.get('plusz') || '').split(','), l = hetre(p.get('nap').split(',').map((id, i) => [id, ...(tobb[i] || '').split('.')].filter((x) => A.receptek.some((r) => r.id === x)))); if (l.some((x) => x.length) || p.get('nap') === '-,-,-,-,-,-,-') ki.nap = l; }
  const db = lista('k').map((x) => x.split(':')).filter(([k, n]) => van(k) && +n > 0 && +n <= legtobb(A.hozzavalok[k]));
  if (db.length) ki.db = Object.fromEntries(db.map(([k, n]) => [k, kerek(+n)]));
  if (ki.db && bolt !== kert && Object.hasOwn(HOL, kert)) ki.vart = kert;
  const etel_ = ([id, f, n, m]) => { const jo = A.receptek.find((r) => r.id === id).melle, melle = (m || '').split('.').filter((k) => jo.includes(k)); return [id, +f, (n || '').split('.').filter(van), ...(melle.length ? [melle] : [])]; };
  // r: ételenként egy lenyomat. Amelyiknek a receptje azóta más, annak az árui megmaradnak, de már nem az ételhez kötve.
  const r = p.get('r') || '', rl = r.split('.');
  if (ki.db && p.has('et')) { const et = lista('et').map((x, i) => [x.split(':'), rl[i]]).filter(([[id, f]], i, l) => A.receptek.some((x) => x.id === id) && FOK.includes(+f) && l.findIndex((y) => y[0][0] === id) === i).map(([x, m]) => [etel_(x), m]).filter(([x, m]) => r === REGI || lenyomat(A, x) === m).map(([x]) => x); if (et.length) ki.et = et; }
  if (ki.et && p.has('het')) ki.het = lista('het').map((x) => x.split(':')).filter(([id]) => ki.et.some((x) => x[0] === id)).map((x) => (FOK.includes(+x[1]) ? etel_(x) : [x[0]]));
  const kapott = p.getAll('irt').map(felirat), irt = felirva(kapott), irva = (x) => irt.find((y) => kapott[x] && azonos(y, kapott[x])); if (irt.length) ki.irt = irt; // a sorszám arra a listára szól, amit kaptunk, nem arra, ami a tisztítás után maradt
  if (p.has('kocsi')) ki.kocsi = [...new Set(lista('kocsi').map((x) => (/^\d+$/.test(x) ? (irva(x) ? '+' + irva(x) : '') : x)).filter((x) => (x[0] === '+' ? irt.includes(x.slice(1)) : Object.hasOwn(ki.db || {}, x))))];
  if (p.get('lista') === '1') ki.lista = true;
  return ki;
}
function cimbe(s) {
  const p = [];
  if (s.nap) p.push('nap=' + s.nap.map((x) => x[0] || '-').join(','), ...(s.nap.some((x) => x.length > 1) ? ['plusz=' + s.nap.map((x) => x.slice(1).join('.') || '-').join(',')] : []));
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
  if (s.irt?.length) p.push(...s.irt.map((x) => 'irt=' + encodeURIComponent(x)));
  if (s.kocsi?.length) p.push('kocsi=' + s.kocsi.map((x) => (x[0] === '+' ? s.irt.indexOf(x.slice(1)) : x)).filter((x) => x !== -1).join(','));
  if (s.lista) p.push('lista=1');
  const cs = Object.entries(s.csere || {});
  if (cs.length) p.push('csere=' + cs.map(([k, id]) => k + '.' + id).join(','));
  return p.join('&');
}

const { jelenet, kisrajz } = (() => {
// Az elkészítés képei. Minden lépés ugyanazon a konyhapulton történik: edények, szerszámok és a recept saját hozzávalói, az utolsó képen már a terített asztal.
// Az eszközök nullpontja alul középen van, a pult a 0 magasság. Az .mz- osztályok mozdulnak, amikor a kép a látótérbe ér.
// A rétegrend mindenhol ugyanaz: az edény hátsó fala, az étel, a belemerülő szerszám, a belehulló sugár és szemcse, végül az edény eleje. Ami fölötte van (üveg, szóró, cédula), az a perem fölött áll.
const ker = (c) => ({ rh: 'krn', rha: 'kha' })[c] || 'k' + c.slice(1), O = (x, y, b, fok = 0, cl = '') => `<g transform="translate(${+(+x).toFixed(1)} ${+(+y).toFixed(1)})${fok ? ` rotate(${fok})` : ''}"${cl ? ` class="${cl}"` : ''}>${b}</g>`, S = (m, b) => (m === 1 ? b : `<g transform="scale(${m})">${b}</g>`), TUKOR = (d, b) => (d < 0 ? `<g transform="scale(-1 1)">${b}</g>` : b);
const p = (c, d, t = '') => `<path class="${c}" d="${d}"${t}/>`, v = (c, w, d, t = '') => `<path class="ko ${c}" stroke-width="${w}" d="${d}"${t}/>`, el = (c, x, y, rx, ry = rx, t = '') => `<ellipse class="${c}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"${t}/>`, te = (c, x, y, w, h, r = 0) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}"${r ? ` rx="${r}"` : ''}/>`;
const mz = (nev, b, t = '') => `<g class="mz-${nev}"${t}>${b}</g>`, esik = (b, i = 0) => mz('esik', b, ` style="--i:${i}"`);
const pottyok = (l, r = 3.2) => l.map(([x, y]) => el('rv', x, y, r)).join('');
const arnyek = (x, w) => `<ellipse cx="${x}" cy="0" rx="${w}" ry="4" fill="#2B0E1E" opacity=".35"/>`, folt = (x, y, w, h = 3) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="#2B0E1E" opacity=".22"/>`;

/* ---------- Edények: b az, ami bennük van ---------- */
// Tál: a perem ellipszis, a hátsó belső fal látszik, az eleje takarja az ételt
const tal = (b = '') => el('aca', 0, -62, 66, 10) + b + p('rv', 'M-66-62A66 10 0 0 0 66-62C66-28 46-2 24 0h-48C-46-2-66-28-66-62z') + p('rva', 'M66-62C66-28 46-2 24 0H4C30-10 42-30 43-54.500 57-56.500 66-59 66-62z') + v('krn', 2.5, 'M-61-41c16 5 38 7.500 61 7.500S45-36 61-41') + v('kha', 1.5, 'M-58-35c16 5 36 7 58 7s42-2 58-7') + v('kv', 2.4, 'M-66-62A66 10 0 0 0 66-62') + te('rva', -26, -4, 52, 4, 1);
// Pöttyös zománclábas, elöl keretes ablakkal, hogy látszódjon, mi történik benne
const labas = (b = '') => te('rc', -62, -78, 124, 74, 6) + b + p('rp', 'M-66-76h22v60c0 5 3 8 8 8h72c5 0 8-3 8-8v-60h22v64c0 8-5 12-12 12h-108c-7 0-12-4-12-12z') + p('rpa', 'M44-76h22v64c0 8-5 12-12 12h-108c-3 0-5-.6-7-2h88c9 0 17-5 17-14z') + v('kv', 2.6, 'M-44-74v58c0 5 3 8 8 8h72c5 0 8-3 8-8v-58') + pottyok([[-56, -62], [-56, -40], [-56, -18], [55, -51], [55, -29]], 2.8) + te('rv', -69, -80, 138, 7, 3.5) + te('rva', 30, -80, 39, 7, 3.5) + v('kpa', 7, 'M-69-60c-14-2-14 18 0 16M69-60c14-2 14 18 0 16');
const fedo = () => p('rp', 'M-66 0c3-19 30-27 66-27S63-19 66 0z') + p('rpa', 'M24-25C48-21 64-13 66 0H38c0-11-4-19-14-25z') + pottyok([[-36, -9], [-14, -16], [10, -10]], 2.8) + te('rv', -69, -3, 138, 6, 3) + te('rc', -9, -37, 18, 11, 4);
const uvegfedo = () => `<path fill="#FFF" opacity=".3" d="M-60 0c3-18 28-25 60-25S57-18 60 0z"/>` + v('kv', 2.2, 'M-60 0c3-18 28-25 60-25S57-18 60 0') + v('kv', 3.5, 'M-42-8c4-6 12-9 20-11', ' opacity=".8"') + te('ac', -63, -2, 126, 5, 2.5) + te('rc', -9, -35, 18, 11, 4);
const serpenyo = (b = '') => p('fas', 'M58-27l42-9c6-1 8 9 2 10l-44 8z') + p('faa', 'M58-27l42-9c3-.6 5 1 5.500 3L60-23z') + el('acs', 0, -27, 62, 8) + el('rc', 0, -26, 58, 6.500) + b + p('acs', 'M-62-27A62 8 0 0 0 62-27L52-5c-1.500 3-4 5-7 5h-90c-3 0-5.500-2-7-5z') + p('rc', 'M62-27L52-5c-1.500 3-4 5-7 5H8c13-4 21-11 24-20.500 18-1.500 30-4 30-6.500z') + v('kaca', 2.600, 'M-62-27A62 8 0 0 0 62-27');
const LANGOK = [-36, -18, 0, 18, 36], LANG = (n) => (n ? `<g transform="scale(1 ${n})">${LANGOK.map((x, i) => O(x, -7 / n, mz('lang', p('rn', 'M1-15C8-9 8 0 0 0S-8-7-3-10c0 2 1 3 2 3 2 0 3-4 2-8z') + p('rsf', 'M0-8C4-4 4 0 0 0S-3.500-4 0-8z')), i % 2 ? 5 : -5)).join('')}</g>` : '') + te('acs', -58, -22, 116, 4, 2) + p('acs', 'M-52-20h5v14h-5zM47-20h5v14h-5z') + te('rc', -64, -8, 128, 8, 3) + te('acs', -64, -8, 128, 2.5, 1);
const deszka = (w = 150) => p('fa', `M${16 - w / 2}-32h${w - 32}l16 22H${-w / 2}z`) + te('faa', -w / 2, -10, w, 10, 2) + v('kfaa', 1.5, `M${26 - w / 2}-27h${w * 0.4}M${20 - w / 2}-14h${w * 0.66}M${w * 0.08}-29h${w * 0.26}`);
// Tepsi: rálátunk az aljára, az étel azon ül, az eleje takar
const tepsi = (w, b = '', papir = 0) => p('acs', `M${10 - w / 2}-28h${w - 20}l10 16H${-w / 2}z`) + v('kac', 2.6, `M${10 - w / 2}-28h${w - 20}`) + (papir ? p('rv', `M${15 - w / 2}-26h${w - 30}l5 3 2 12H${6 - w / 2}l3-12z`) : '') + b + p('aca', `M${-w / 2 - 3}-13h${w + 6}L${w / 2 - 6} 0H${6 - w / 2}z`) + te('ac', -w / 2 - 6, -15, w + 12, 4.5, 2.2);
const melytepsi = (b, w) => p('acs', `M${-w / 2}-34H${w / 2}L${w / 2 - 9} 0H${9 - w / 2}z`) + b + p('aca', `M${-w / 2 - 6}-37h14l7 31h${w - 30}l7-31h14l-9 37H${3 - w / 2}z`) + p('ac', `M${-w / 2 - 6}-37h14l1.500 5H${-w / 2 - 5}zM${w / 2 - 8}-37h14l-1 5h-14.500z`);
// Sütő kémlelőablakkal: a kijelzőn a hőfok. Ha a lépés nem mond hőfokot, nincs kijelző sem.
const suto = (fok, b = '') => te('rv', -92, -158, 184, 158, 8) + p('rva', 'M66-158h18c5 0 8 3 8 8V-8c0 5-3 8-8 8H66z') + te('rva', -92, -132, 184, 3) + [-74, -54, 56, 76].map((x) => el('ac', x, -145, 7.5) + v('kacs', 2.5, `M${x}-145l3-5`)).join('') + (fok ? te('rc', -32, -154, 64, 19, 4) + `<text class="kijelzo" x="0" y="-139.500">${fok > 0 ? fok + '\u00b0' : fok}</text>` : '') + te('acs', -80, -122, 160, 6, 3) + te('rc', -78, -108, 156, 94, 7) + te('rna', -70, -100, 140, 78, 4) + te('rn', -70, -100, 140, 40, 4) + p('rs', 'M-70-100H70v14C40-78-40-78-70-86z') + mz('ho', v('ksf', 3, 'M-40-90c-6-6 6-10 0-16M0-90c-6-6 6-10 0-16M40-90c-6-6 6-10 0-16', ' transform="translate(0 14)"')) + v('kacs', 2.5, 'M-70-30H70M-46-30v8M-16-30v8M16-30v8M46-30v8') + b + p('uveg', 'M-62-98h26l-40 74v-68c0-4 2-6 6-6z');
const huto = (b = '') => te('rva', -44, -150, 88, 150, 7) + te('rv', -44, -150, 80, 150, 7) + te('acs', -36, -140, 66, 132, 3) + te('hideg', -33, -137, 60, 126, 2) + v('kva', 2.5, 'M-33-106H27M-33-74H27M-33-42H27') + b + p('rva', 'M-44-150l-32-6V0l32-6z') + p('rv', 'M-48-143l-24-4.500V-7l24-4.500z') + v('kva', 3, 'M-71-104l22 3M-71-62l22 1M-71-24l22-2') + te('ac', -80, -96, 4, 26, 2);

/* ---------- Szerszámok ---------- */
const kes = () => p('ac', 'M0 0C16-14 42-20 74-20V0z') + p('aca', 'M0 0C24-5 50-7 74-7V0z') + p('rc', 'M74-21h40c6 0 8 4 7 9l-1 5H74z') + pottyok([[86, -14], [98, -14], [110, -14]], 1.8);
const fakanal = () => te('faa', -2.5, -96, 5, 78, 2.5) + el('fa', 0, -12, 10, 13) + el('faa', 1, -11, 6, 9);
const habvero = () => te('acs', -3.5, -96, 7, 40, 3.5) + v('kac', 2, 'M0-56c-22 20-18 52 0 54 18-2 22-34 0-54M0-56c-9 20-9 50 0 54 9-4 9-34 0-54');
const nyujtofa = () => te('faa', -74, -16, 148, 10, 5) + te('fa', -52, -23, 104, 23, 6) + p('faa', 'M-52-9H52v3c0 4-3 6-6 6h-92c-3 0-6-2-6-6z') + v('kfaa', 1.5, 'M-40-17h30M4-18h36');
const reszelo = () => v('krc', 6, 'M-11-80c0-15 22-15 22 0') + p('ac', 'M-20-80h40L29 0h-58z') + p('aca', 'M8-80h12L29 0H14z') + [0, 1, 2, 3, 4].map((s) => [-1, 0, 1].map((o) => el('acs', o * (9 + s * 1.2) - 4, -68 + s * 14, 3.6, 2.4)).join('')).join('');
const villa = () => p('ac', 'M-8-40c0-2 2.500-2 2.500 0v14h2V-40c0-2 2.500-2 2.500 0v14h2V-40c0-2 2.500-2 2.500 0v14h2V-40c0-2 2.500-2 2.500 0v17c0 6-3 9-6 10v53c0 5-6 5-6 0v-53c-3-1-6-4-6-10z');
const botmixer = () => p('ac', 'M-13 0C-13-12-5-14-4-24V-58h8v34c1 10 9 12 9 24z') + p('aca', 'M2-58h2v34c1 10 9 12 9 24H6C6-12 2-14 2-24z') + p('rp', 'M-8-58h16v-38c0-9-16-9-16 0z') + p('rpa', 'M3-58h5v-38c0-4-3-6-6-6.500 1 2 1 4 1 6.500z') + te('rv', -3.5, -92, 6, 10, 3) + v('kva', 3, 'M0-103c2-10 14-6 22-14');
const nyomo = () => te('fa', -19, -99, 38, 9, 4.5) + te('faa', 4, -99, 15, 9, 4.5) + v('kac', 4.5, 'M-13-90C-13-60-14-40-14-8M13-90C13-60 14-40 14-8') + v('kac', 5, 'M-20-6l7 5 7-5 7 5 7-5 7 5 6-5');
const szurokanal = () => v('kac', 4.5, 'M12-8L24-94') + p('ac', 'M-22-12h36c-1 13-35 13-36 0z') + el('aca', -4, -12, 18, 4.5) + pottyok([[-13, -12], [-4, -12], [5, -12]], 1.3);
const SZERSZAM = { fakanal, habvero, villa: () => O(0, -42, villa(), 180), botmixer, nyomo, szurokanal };
const goz = () => mz('goz', v('kv', 4, 'M-24 0c-9-9 9-15 0-26M0-4c-9-9 9-15 0-28M24 0c-9-9 9-15 0-26', ' opacity=".55"'));
// Falióra: az eltelt idő szelete. Egy percnél rövidebbnél a körlap egy perc.
const ora = (perc) => { const mar = perc < 1 ? perc * 60 : perc > 60 && perc % 60 ? perc % 60 : perc, a = (Math.min(mar, 59.99) / 30) * Math.PI, x = 19 * Math.sin(a), y = -19 * Math.cos(a); return el('rc', 1.5, 3, 27) + el('kv0', 0, 0, 27) + el('rv', 0, 0, 23) + (perc > 60 && mar < perc ? el('rr', 0, 0, 19) : '') + mz('ora', mar >= 60 ? el('rh', 0, 0, 19) : p('rh', `M0 0V-19A19 19 0 ${mar > 30 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}z`)) + v('kcek', 2.5, `M0 0V-14M0 0L${(x * 0.62).toFixed(2)} ${(y * 0.62).toFixed(2)}`) + [0, 1, 2, 3].map((i) => O(0, 0, te('rc', -1, -22.5, 2, 5), i * 90)).join('') + `<text class="felirat_" x="0" y="45">${perc % 60 ? (perc > 60 ? Math.floor(perc / 60) + ' ó ' + (perc % 60) : perc) + ' perc' : perc / 60 + ' óra'}</text>`; };
// Lapos ív, a hegye a vonal végén és a vonal irányában
const ivnyil = (x1, y1, x2, y2, h = -8) => { const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2 + h, a = (Math.atan2(y2 - cy, x2 - cx) * 180) / Math.PI, r = Math.hypot(x2 - cx, y2 - cy), k = Math.min(1, 9 / r); return mz('nyil', v('kv', 3, `M${x1} ${y1}Q${cx} ${cy} ${(x2 + (cx - x2) * k).toFixed(1)} ${(y2 + (cy - y2) * k).toFixed(1)}`, ' stroke-dasharray="1 6.500"') + O(x2, y2, v('kv', 3.2, 'M-7-6.500L1 0L-7 6.500'), a.toFixed(1))); };

/* ---------- Felaprított hozzávalók ---------- */
// „hagyma/kocka”, megsütve „hagyma/kocka!”: ugyanaz a szín és forma a deszkán, a lábasban és a tányéron
const SZINE = { alma: 'rsf rv rp', banan: 'rsf rs', brokkoli: 'rz rza', burgonya: 'rs rsf rsa', camembert: 'rv rsf', cheddar: 'rn rs rna', citrom: 'rs rsf', cukor: 'rv rva', csirkemell: 'rr rra', fehercsirke: 'rv rsf rva', daralt: 'rh rha rr', fokhagyma: 'rv rva', gouda: 'rs rsf rsa', hagyma: 'rv rsf rva', hasab: 'rs rsf rsa', kaposzta: 'rzf rz rv', karfiol: 'rv rva', kigyouborka: 'rz rzf rza', kolbasz: 'rpa rp', kukorica: 'rs rsa', lencse: 'rna rn', marha: 'rp rpa rr', marhalabszar: 'rp rpa rr', mozzarella: 'rv rva', nokedli: 'rsf rs', paprika: 'rs rsf rsa', paradicsom: 'rp rpa', petrezselyem: 'rsf rv', rizs: 'rv rva', sargarepa: 'rn rna', sertescomb: 'rh rr rha', sonka: 'rh rr rha', spagetti: 'rsf rs', szalonna: 'rh rv rr', chips: 'rs rn rsa', tarja: 'rh rr rha', tejfol: 'rv rva', teszta: 'rsf rs', tojas: 'rv rs', trappista: 'rs rsf rsa', turo: 'rv rva', uborka: 'rza rzf', vorosbab: 'rpa rp', zoldborso: 'rz rzf rza', buzadara: 'rsf rs', csaszar: 'rsf rs rsa', csirke: 'rv rsf rva', feta: 'rv rva', gomba: 'rsf rsa rva', kenyer: 'rsf rs rsa', lasagnelap: 'rs rsa', morzsa: 'rs rsa rsf', savanyukaposzta: 'rsf rs rv', spenot: 'rza rz', tarkabab: 'rr rha rra', tonhal: 'rr rsf rra', zsemle: 'rsf rv rsa' };
const SULT = { burgonya: 'rs rsa rn', cukor: 'rna rsa', csirkemell: 'rsf rsa rna', daralt: 'rna rnb rn', hagyma: 'rs rsa rsf', hasab: 'rs rsa', kaposzta: 'rsa rzf rna', kolbasz: 'rpa rnb rn', marha: 'rna rnb rn', marhalabszar: 'rnb rna', sertescomb: 'rna rnb rn', sonka: 'rh rha rr', szalonna: 'rna rn rnb', tarja: 'rna rn rnb', chips: 'rs rn rsa', csaszar: 'rs rsa rna', gomba: 'rsa rna rs', kenyer: 'rs rna rsa', morzsa: 'rna rsa rn' };
const szin = (s) => { const [n] = s.replace('!', '').split('/'); return ((s.endsWith('!') && SULT[n]) || SZINE[n]).split(' '); };
const FORMA = {
  feher: () => te('rva', -4, -4, 8, 8, 1.8) + te('rsf', -4, -4, 7, 6, 1.8), kocka: (c) => te(c[0], -4, -4, 8, 8, 1.8), apro: (c) => te(c[0], -2.4, -2.4, 4.8, 4.8, 1.2), karika: (c) => el(c[1], 0, 0.8, 8.5, 7.3) + el(c[0], 0, 0, 8, 6.6) + el(c[1], 0, 0, 5.4, 4.3), gyuru: (c) => `<ellipse class="ko ${ker(c[1])}" stroke-width="3" cy="1.2" rx="9" ry="6.500"/><ellipse class="ko ${ker(c[0])}" stroke-width="2.600" rx="9" ry="6.500"/>`, csik: (c) => te(c[0], -10, -3, 20, 6, 2.2), huscsik: (c) => p(c[1], 'M-13 2c0-6 7-9 13-8s13 0 13 5-6 6-12 6S-13 7-13 2z') + p(c[0], 'M-12 0c1-5 7-7 12-6s11 0 11 4-6 4-11 4S-12 4-12 0z') + v(ker(c[2] || c[1]), 1.8, 'M-5-3l2 5M1-4l2 5M7-3l1 4'), csusza: (c) => p(c[1], 'M-10-5c4 2 7-2 10 0s7 1 10-1c1 4-1 9 0 13-4 1-7-1-10 0s-7 2-10 0c1-4 1-9 0-12z') + p(c[0], 'M-10-7c4 2 7-2 10 0s7 1 10-1c1 4-1 8 0 12-4 1-7-1-10 0s-7 2-10 0c1-4 1-8 0-11z') + v(ker(c[1]), 1.5, 'M-5-3c1 3 0 5 1 7M4-4c1 3 0 5 1 7'), rud: (c) => te(c[1], -13, -2, 26, 6, 1.2) + te(c[0], -13, -3, 26, 5, 1.2),
  cikk: (c) => p(c[1], 'M-11 5C-10-9 10-9 11 5 5 8-5 8-11 5z') + p(c[0], 'M-11 5C-10-9 10-9 11 5 6-2-6-2-11 5z'), rozsa: (c) => p('rzf', 'M-3 0h6l2 10h-10z') + el(c[1], 1, 1, 12, 6) + el(c[0], -6, -2, 6) + el(c[0], 6, -2, 6) + el(c[0], 0, -7, 7) + el(c[1], 3, -4, 2.6) + el(c[1], -5, 0, 2.2), szem: (c) => el(c[0], 0, 0, 3.6, 3.2) + el(c[1], -1, -1, 1.2), szemcse: (c) => el(c[0], 0, 0, 3.4, 1.7), morzsa: (c) => p(c[0], 'M-5 1c-1-4 2-6 5-5 4 0 6 3 4 6s-8 3-9-1z'),
  reszelt: (c) => v(ker(c[0]), 3, 'M-6 0c3-4 8-4 12 0'), fott: (c) => v(ker(c[0]), 4.2, 'M-18 0c6-8 12 8 18 0s12-8 18 0'), metelt: (c) => v(ker(c[0]), 2.6, 'M-7 0c3-3 5 3 7 0s4-3 7 0'), nokedli: (c) => el(c[1], 0, 1, 7, 4.6) + el(c[0], 0, 0, 7, 4.2), rantotta: () => el('rsa', 1, 1.5, 11, 7) + el('rs', 0, 0, 11, 6.5) + el('rsf', -3, -1.5, 4, 2), haromszog: (c) => p(c[1], 'M-13 8L0-11 13 8c-8 3-18 3-26 0z') + p(c[0], 'M-13 6L0-13 13 6c-8 3-18 3-26 0z') + el(c[1], -2, -1, 1.6) + el(c[1], 4, 2, 1.4), pote: (c) => el(c[1], 0, 1, 12, 5) + el(c[0], 0, 0, 12, 4.6),
  szel: (c) => p(c[1], 'M-9.500 1C-9.500-10 9.500-10 9.500 1 8 5 4.500 4 3.500 2.500L4.500 9h-9L-3.500 2.500C-4.500 4-8 5-9.500 1z') + p(c[0], 'M-8.500 0C-8-8.500 8-8.500 8.500 0 7 2.500 4 1.500 2.500.5L3 7H-3L-2.500.5C-4 1.500-7 2.500-8.500 0z') + v(ker(c[1]), 1.4, 'M-5.500-1c2-1.500 9-1.500 11 0'),
  falat: (c) => p(c[1], 'M-10.500 2c-1-6 4-9 9-7 4-2 11 0 10 5 1 5-5 7-9 5-5 2-10 1-10-3z') + p(c[0], 'M-9.500 0c-1-5 4-7 8-6 4-2 9 0 9 4 0 4-4 5-8 4-5 1-9 1-9-2z'),
};
// Egy darab fél szélessége és fél magassága, a rács lépése vízszintesen és függőlegesen, a legnagyobb elfordulás
const RACS = { feher: [4.5, 4.5, 9, 7, 80], kocka: [4.5, 4.5, 9, 7, 80], apro: [2.8, 2.8, 7.4, 5.6, 90], karika: [8.5, 7.5, 14, 9, 14], gyuru: [10.5, 8, 16, 9, 50], csik: [10, 4, 15, 6.6, 54], huscsik: [13, 7.5, 20, 10, 44], csusza: [10.5, 8, 15, 10, 50], rud: [13, 4.5, 21, 7.5, 24], cikk: [11, 8, 17, 10.5, 44], rozsa: [12, 13, 19, 13, 20], szem: [3.6, 3.4, 7.8, 6, 0], szemcse: [3.6, 2.4, 7.8, 5, 80], morzsa: [5.5, 4.5, 9.6, 7, 80], reszelt: [7, 4.5, 10, 6, 70], fott: [18, 6.5, 21, 7, 16], metelt: [7.5, 3, 13, 6, 70], nokedli: [7, 5.5, 12, 8, 50], rantotta: [11.5, 8, 17, 10, 30], haromszog: [13, 11, 18, 11, 56], pote: [12, 6, 17, 8, 14], szel: [9.5, 9, 15, 10, 50], falat: [10.5, 7.5, 15, 10, 60] };
const tort = (x) => x - Math.floor(x), vel = (i, j, k = 0) => { let h = Math.imul(i + 7, 73856093) ^ Math.imul(j + 3, 19349663) ^ Math.imul(k + 5, 83492791); h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^ (h >>> 16)) >>> 8) / 16777216; };
const sotet = (s) => { const c = szin(s), f = (x) => /[a-z]{2}a$|b$/.test(x); return c.slice(1).find(f) || c.find(f) || c[1]; };
const FORG = (c, i) => (i % 3 ? c : [c[1], c[2] || c[0], c[0]]);
// Kupac: a darabok mögött tömör test van, így nincs benne lyuk, és semmi nem lóg ki az alakjából. a: az alak (2 domb, 9 doboz), s: mennyire sűrű, alj: legyen-e test
const rakas = (l, w, h, { a = 2.2, s = 1, alj = 1 } = {}) => {
  const f = [...new Set(l)], ki = []; if (!l.length) return { alja: '', db: [] };
  f.forEach((x, j) => { const [, forma] = x.replace('!', '').split('/'), [hw, hh, dx, dy, fok] = RACS[forma], c = szin(x), resz = (l.filter((y) => y === x).length / l.length) * (f.length > 1 ? 1.45 : 1) * s, teteje = Math.max(hh * 0.9, h - hh * 0.75); let gy = 0;
    for (let sor = 0, y = Math.min(hh * 0.95, h / 2); y <= teteje + 0.1; y += dy, sor++) { const fel = Math.max(0, (w / 2) * (1 - Math.min(1, y / h) ** a) ** (1 / a) - hw * 0.85), n = Math.floor((2 * fel) / dx) + 1; gy = vel(sor, 77, j); for (let i = 0; i < n; i++) if ((gy += Math.min(1, resz)) >= 1) { gy -= 1; const x0 = (i - (n - 1) / 2) * (n > 1 ? (2 * fel) / Math.max(1, n - 1) : 0) + (vel(i, sor, j + 9) - 0.5) * dx * (n > 1 ? 0.5 : 0.9), xx = Math.max(-fel, Math.min(fel, x0)), yy = Math.max(hh * 0.8, y + (vel(sor, i, j + 21) - 0.5) * dy * 0.6); ki.push([yy + vel(i, j, sor) * 3, O(xx, -yy, FORMA[forma](FORG(c, i + sor + j)), Math.round((vel(i, sor, j + 33) - 0.5) * fok))]); } } });
  const sot = sotet(l[0]), W = w - 7, H = Math.max(3, h - 4), test = !alj ? '' : a > 4 ? te(sot, -W / 2, -H, W, H, Math.min(7, H / 2)) : p(sot, `M${4 - W / 2} 0C${-W / 2 - 1} 0 ${-W / 2} ${(-H * 0.4).toFixed(1)} ${(-W * 0.42).toFixed(1)} ${(-H * 0.6).toFixed(1)}S${(-W * 0.16).toFixed(1)} ${-H} 0 ${-H}S${(W * 0.34).toFixed(1)} ${(-H * 0.86).toFixed(1)} ${(W * 0.42).toFixed(1)} ${(-H * 0.6).toFixed(1)}S${W / 2 + 1} 0 ${W / 2 - 4} 0z`);
  return { alja: test, db: ki.sort((x, y) => y[0] - x[0]).map((x) => x[1]) };
};
const rak = (l, w, h, o) => { const r = rakas([].concat(l), w, h, o); return r.alja + r.db.join(''); };
// Lepotyogó darabok, mind a w × h mezőben
const potyog = (s, w, h) => { const [, forma] = s.replace('!', '').split('/'), [hw, hh, , , fok] = RACS[forma], n = Math.max(3, Math.min(9, Math.round((w * h) / (hw * hh * 5.5)))), c = szin(s); return [...Array(n)].map((_, i) => O((tort(0.2 + (i + 1) * 0.618) - 0.5) * Math.max(6, w - 2 * hw), -hh - ((i + 0.3 + vel(i, 4) * 0.4) / n) * Math.max(4, h - 2 * hh), FORMA[forma](FORG(c, i)), Math.round((vel(i, 9) - 0.5) * Math.max(fok, 30)))).join(''); };
// Öntet az étel tetején
const ontet = (c, ca, w, h) => p(ca, `M${-w / 2} ${2 - h * 0.2}c${-w * 0.02} ${-h * 0.7} ${w * 0.24} ${-h} ${w * 0.5} ${-h}s${w * 0.54} ${h * 0.3} ${w * 0.5} ${h}c${-w * 0.02} ${h * 0.4} ${-w * 0.12} ${h * 0.5} ${-w * 0.16} ${h * 0.05}s${-w * 0.1} ${h * 0.5} ${-w * 0.18} ${h * 0.2}-${(w * 0.16).toFixed(1)} ${h * 0.55} ${-w * 0.26} ${h * 0.1}-${(w * 0.12).toFixed(1)} ${h * 0.35} ${-w * 0.18} 0-${(w * 0.2).toFixed(1)} ${h * 0.3} ${-w * 0.22} ${-h * 0.35}z`.replace(/--/g, '-')) + p(c, `M${-w * 0.48} ${-h * 0.25}c0 ${-h * 0.6} ${w * 0.22} ${-h * 0.85} ${w * 0.47} ${-h * 0.85}s${w * 0.5} ${h * 0.25} ${w * 0.48} ${h * 0.8}c${-w * 0.2} ${h * 0.3} ${-w * 0.8} ${h * 0.3} ${-w * 0.95} ${h * 0.05}z`);
// Rétegek az étel tetején, alulról fölfelé: „x/szosz” öntet, minden más szórt darab
const rajta = (l, w, y, h) => l.map((s, i) => { const k = w * (0.84 - i * 0.17), yy = y - h * (0.55 + i * 0.2), [, f] = s.split('/'), c = szin(s); return esik(O(0, yy, f === 'szosz' ? ontet(c[0], c[1], k, h * 0.55) : rak([s], k, h * 0.5 + (RACS[f.replace('!', '')] || [0, 5])[1], { alj: 0, s: 0.85 })), i); }).join('');

/* ---------- Ami nincs a hozzávalók rajzai közt: [szélesség, magasság, rajz] ---------- */
const NEVE = { fahej: 'fahéj', so: 'só', bors: 'bors', paprika: 'pirospaprika', cukor: 'cukor', vanilia: 'vanília', nagyresz: 'a cukor nagyobb része', vanilias: 'vaníliás cukor', fahejascukor: 'fahéjas cukor', komeny: 'kömény', liszt: 'liszt', chili: 'chili', fokpor: 'fokhagymapor', kakukkfu: 'kakukkfű', ecet: 'ecet', eleszto: 'élesztő', torma: 'torma', sutopor: 'sütőpor', porcukor: 'porcukor', kakao: 'kakaó', buzadara: 'búzadara', tojas: 'tojás', morzsa: 'morzsa' };
const flakon = (c, ca) => p(c, 'M-10-34h20v30c0 2.500-1.500 4-4 4h-12c-2.500 0-4-1.500-4-4z') + p(ca, 'M4-34h6v30c0 2.500-1.500 4-4 4H0c3 0 4-1.500 4-4zM-7-37l4-13h6l4 13z') + te('rv', -10, -25, 20, 13);
const uvegcse = (c, ca) => p(c, 'M-15-30h30v26c0 2.500-1.500 4-4 4h-22c-2.500 0-4-1.500-4-4z') + p(ca, 'M6-30h9v26c0 2.500-1.500 4-4 4H1c4 0 5-1.500 5-4z') + te('fa', -17, -38, 34, 9, 3) + te('faa', 6, -38, 11, 9, 3) + te('rv', -10, -23, 20, 14, 1);
const levelke = (x, y, f, c = 'rz', ca = 'rza', m = 1) => O(x, y, S(m, p(c, 'M0 0C-9-8-8-20 0-27 8-20 9-8 0 0z') + p(ca, 'M0 0C9-8 8-20 0-27z')), f);
const pogi = (c, ca, cp, w, h) => p(c, `M${-w / 2} ${-h * 0.35}C${-w / 2} ${-h}  ${-w * 0.3} ${-h} 0 ${-h}S${w / 2} ${-h} ${w / 2} ${-h * 0.35}C${w / 2} 0 ${w * 0.35} 0 0 0S${-w / 2} 0 ${-w / 2} ${-h * 0.35}z`) + p(ca, `M${w * 0.18} ${-h}C${w * 0.42} ${-h} ${w / 2} ${-h * 0.8} ${w / 2} ${-h * 0.35}C${w / 2} 0 ${w * 0.35} 0 0 0 ${w * 0.3} ${-h * 0.2} ${w * 0.34} ${-h * 0.7} ${w * 0.18} ${-h}z`) + [[-0.28, 0.62], [-0.1, 0.36], [0.06, 0.72], [0.24, 0.42], [-0.34, 0.34]].map(([x, y]) => el(cp, x * w, -y * h, 1.8, 1.4)).join('');
const golyo = (c, ca, cp) => el(c, 0, -11, 11) + p(ca, 'M4-21.500C11-19 11-10 11-11 11-4 6 0 0 0-3 0-5-1-7-2.500 2-3 8-12 4-21.500z') + [[-5, -14], [-1, -18], [-3, -8], [3, -12]].map(([x, y]) => el(cp, x, y, 1.6, 1.3)).join('');
const pogacsa = (c, ca, cp) => el(ca, 0, -8, 30, 8) + te(ca, -30, -15, 60, 7) + el(c, 0, -15, 30, 8.5) + [[-14, -16], [-3, -20], [8, -13], [17, -17], [-6, -11], [2, -16]].map(([x, y]) => el(cp, x, y, 2, 1.3)).join('');
const kenyerlap = (c = 'rsf') => p('rsa', 'M-36 0c-4 0-6-2-6-6v-34c-12-6-9-32 13-34h58c22 2 25 28 13 34v34c0 4-2 6-6 6z') + p(c, 'M-33-5c-2 0-3-1-3-3v-35c-12-5-9-25 9-26h54c18 1 21 21 9 26v35c0 2-1 3-3 3z');
const fekvoszelet = (a, b) => p(a, 'M-34-10c0-7 14-12 34-12S34-17 34-10v3C34-1 20 1 0 1S-34-1-34-7z') + el(b, 0, -11.500, 31, 8.5);
const lap = (w, c = 'rs', ca = 'rsa') => el(ca, 0, -w * 0.13, w / 2, w * 0.13) + el(c, 0, -w * 0.13 - 3, w / 2, w * 0.13) + [[-0.3, 0.1], [-0.08, -0.4], [0.2, 0.3], [0.3, -0.25], [-0.2, 0.6], [0.05, 0.75]].map(([x, y]) => el(ca, x * w, -w * 0.13 - 3 + y * w * 0.09, w * 0.03, w * 0.012)).join('');
const tekercs = (w, c, ca, cb) => te(c, -w / 2, -18, w, 18, 9) + p(ca, `M${-w / 2 + 6}-4h${w - 16}l2 4h${12 - w}c-3 0-5-1-6-4z`) + el(ca, w / 2 - 9, -9, 9, 9) + el(cb, w / 2 - 9, -9, 6.5, 6.5) + v('k' + ca.slice(1), 1.8, `M${w / 2 - 9}-9c3-1 3 4-1 3.500s-4-7 1-7 7 5 5 8`);
const vagottsajt = () => p('rva', 'M-34-26V-10C-34 6 34 6 34-10v-16z') + el('rv', 0, -26, 34, 12) + p('rva', 'M12-14c14-2 22-6 22-12v16c0 6-8 9-22 11z') + v('ksa', 2, 'M-24-31l36 12M-10-36l36 12M-26-20l34-15M-10-16l34-15');
// Csontos karaj fekve: fölülről-oldalról látszik, vastagsága van, így megáll a deszkán, a serpenyőben és a tepsiben
const karajlap = (c, ca, k) => p(ca, 'M-46-17C-46-32-14-38 14-37 40-36 54-27 52-14 50-1 18 2-8 1-32 0-46-6-46-17z') + p('rsf', 'M-46-22C-46-36-14-42 14-41 40-40 54-32 52-19 50-7 18-4-8-5-32-6-46-12-46-22z') + p(c, 'M-37-22C-37-32-12-37 13-36 36-35 47-29 45-20 43-11 16-8-7-9-27-10-37-14-37-22z') + v(k, 3, 'M-20-28l-6 11M0-32l-8 20M20-31l-7 20M37-26l-6 12') + v('kv', 7, 'M-50-34c-5 8-4 18 6 25');
const halfile = (a, b, k) => p(b, 'M-58-11C-50-26-18-30 12-28 36-26 52-19 58-9 50 0 20 2-10 2-36 2-54-1-58-11z') + p(a, 'M-58-14C-50-29-18-33 12-31 36-29 52-22 58-12 48-4 20-2-10-2-36-2-54-5-58-14z') + v(k, 2.4, 'M-34-24l10 8-10 8M-14-28l12 11-12 11M8-28l11 11-11 11M30-24l8 9-8 8');
const comb = (a, b, k) => O(-56, -86, v('kv', 11, 'M50 58L22 72') + el('rv', 14, 69, 9) + el('rva', 21, 78, 8) + p(a, 'M38 46C36 19 62 0 86 5c21 4 28 27 20 46-9 21-32 31-49 27-11-3-18-17-19-32z') + p(b, 'M101 14c11 9 11 24 5 37-9 21-32 31-49 27-6-2-10-6-13-12 30 6 56-16 57-52z') + v(k, 5, 'M50 38c2-11 10-19 21-22'));
const gyoker = (a, b, k) => p(a, 'M44-27c12 0 18 9 15 18C54 2-4 2-56-1c-6 0-7-6-1-8C-16-20 20-29 44-27z') + p(b, 'M60-13C56 2-4 2-56-1c-4 0-5-3-3-5C-14-5 34-3 60-13z') + v(k, 2.6, 'M24-20l4 6M6-15l4 6M40-22l4 6');
const gerezd = (x, y, f) => O(x, y, p('rv', 'M0 0C-9 0-12-7-10-14-8-22-3-25 2-29 4-21 10-16 9-8 8-2 5 0 0 0z') + p('rva', 'M2-29C4-21 10-16 9-8 8-2 5 0 0 0 4-8 5-18 2-29z'), f);
const lapoldalas = (a, b, c) => te(b, -62, -46, 124, 46, 10) + te(a, -62, -52, 124, 32, 11) + v(ker(b), 3, 'M-41-46v21M-21-47v23M0-46v22M21-47v23M41-46v21') + v(c, 3, 'M-54-40c4-4 6 2 9-1M-34-32c4-4 6 2 9-1M-13-41c4-4 6 2 9-1M8-33c4-4 6 2 9-1M28-41c4-4 6 2 9-1M48-32c3-3 5 1 7-1') + [-51, -31, -10.5, 10.5, 31, 51].map((x) => el('rv', x, -10, 6, 5) + el('rva', x, -10, 2.8, 2.2)).join('');
const talka = (b, c = 'rv', ca = 'rva') => b + p(c, 'M-42-30h84c0 18-14 30-30 30h-24c-16 0-30-12-30-30z') + p(ca, 'M42-30c0 18-14 30-30 30H-2c18-4 28-14 30-30z') + v('kr', 2, 'M-39-20c20 4 58 4 78 0');
const moro = (x, y, f) => O(x, y, el('rsa', -5, 0, 6.5, 5.5) + el('rsa', 5, 0, 6.5, 5.5) + el('rs', -5.5, -1, 5, 4) + el('rs', 4.5, -1, 5, 4) + v('ksa', 1.5, 'M-7-1h.1M-3 1h.1M3-1h.1M7 1h.1'), f);
const citromkarika = (x, y) => el('rsa', x, y + 1.5, 11, 7) + el('rs', x, y, 11, 7) + el('rsf', x, y, 8.5, 5) + v('ks', 1.5, `M${x - 8} ${y}h16M${x - 4} ${y - 4.5}l8 9M${x + 4} ${y - 4.5}l-8 9`);
const vajdarab = () => p('rsf', 'M-15-11l8-7h22l-8 7z') + te('rs', -15, -11, 22, 11, 1) + p('rsa', 'M7-11l8-7v10L7 0z');
const kanal = (b) => v('kac', 4.5, 'M10-5L46-26') + el('aca', 0, 1, 14, 6.5) + b + p('ac', 'M-14 1c0 10 28 10 28 0z');
const kup = (l, w = 64, h = 30) => [w, h, rak(l, w, h)];
// Félbevágott tojás szemből: a fehérje és a sárgája is látszik
const fel_tojas = (s) => p('rva', 'M-18-14C-18 2 18 2 18-14z') + el('rv', 0, -14, 18, 7) + s;
// Kiklopfolt szelet, panírozva a morzsa szemcséivel; sajtszelet ugyanígy
const pottyol = (l, c) => l.map(([x, y], i) => el(c[i % c.length], x, y, 2, 1.5)).join(''), MORZSAK = [[-36, -18], [-27, -26], [-18, -13], [-10, -22], [-3, -30], [5, -10], [12, -20], [20, -28], [27, -14], [36, -20], [-30, -10], [0, -16]];
const husszelet = (c, ca, k, m) => p(ca, 'M-47-13C-46-28-22-35 4-32 30-30 49-22 47-11 44 1 20 2-4 1-28 1-47-2-47-13z') + p(c, 'M-47-18C-46-32-22-39 4-36 30-34 48-26 46-16 43-5 20-3-4-4-28-4-47-7-47-18z') + (k ? v(k, 2.6, 'M-27-27c8 4 10 9 8 16M-4-30c8 4 11 11 8 19M20-27c6 4 8 8 6 13') : '') + (m ? pottyol(MORZSAK, m) : '');
const sultszelet = () => p('rna', 'M-46-14C-48-30-26-36-6-34 16-33 28-25 45-16 52-11 46-2 34-2 20-3 12 2-6 1-28 1-45-2-46-14z') + p('rs', 'M-46-18C-47-33-26-39-6-37 16-36 28-29 45-20 51-15 45-8 34-8 20-8 12-3-6-3-28-4-45-7-46-18z') + [[-28, -24, 9, 4.5], [-6, -30, 8, 3.4], [-10, -14, 11, 4.6], [14, -22, 9, 4], [30, -14, 7, 2.8]].map(([x, y, a, b]) => el('rsa', x, y, a, b) + el('rna', x + 1, y, a * 0.45, b * 0.45)).join('') + v('ksf', 2.4, 'M-38-24c3-5 8-8 14-9');
const sajtdarab = (a, b, c, m) => p(b, 'M-35-14H25V0h-57c-2 0-3-1-3-3z') + p(c, 'M25-14L35-25v11L25 0z') + p(a, 'M-35-14L-24-25H35L25-14z') + (m ? pottyol([[-26, -6], [-12, -9], [2, -5], [14, -10], [-20, -18], [-6, -22], [8, -18], [22, -21], [29, -12]], m) : el(c, -14, -7, 3.2, 2.6) + el(c, 8, -5, 2.4, 2) + el(b, 2, -20, 4, 1.8));
// Kivájt paprika állva, a tetején nyitva; t: ami benne van
const nyitottpaprika = (c, ca, cf, t) => p(c, 'M-20-42C-25-22-17 0-9 0-5 0-4-2 0-2s5 2 9 2C17 0 25-22 20-42z') + p(ca, 'M9-42h11C25-22 17 0 9 0 6 0 4-1 2-1.500 10-10 13-26 9-42z') + v('k' + cf.slice(1), 3, 'M-13-31c-1 9 0 14 3 20') + el(ca, 0, -42, 20, 6.5) + t;
const toltelek = (c, ca, cp) => p(c, 'M-17-42C-18-56 18-56 17-42 11-37-11-37-17-42z') + p(ca, 'M6-52C14-50 17-47 17-42 13-39 9-38 4-38 8-42 9-47 6-52z') + [[-9, -45], [-2, -49], [4, -43], [-4, -41], [10, -45]].map(([x, y], i) => el(i % 2 ? cp : 'rv', x, y, 2, 1.4)).join('');
const egeszcsirke = (c, ca, cf, k, t = '') => O(-64, -86, p(ca, 'M104 30l14-15c-2-6 3-11 7-7 4 0 4 5 1 8 1 5-4 7-8 5L108 40z') + p(c, 'M8 50c0-22 24-40 54-40 26 0 46 14 48 34 2 22-20 40-52 40S8 72 8 50z') + p(ca, 'M96 24c9 5 14 12 14 20 2 22-20 40-52 40-14 0-26-3-35-8 40 4 74-14 73-52z') + p(cf, 'M18 46c4-16 22-27 42-28-12 5-26 13-33 28-2 5-10 5-9 0z') + p(c, 'M58 62c-2-16 12-28 28-26 12 1 20 8 26 16l8 1c5-3 9 1 7 5 3 4-1 8-6 6l-9-1c-8 9-18 14-30 14-13 0-22-6-24-15z') + p(ca, 'M112 52l8 1c5-3 9 1 7 5 3 4-1 8-6 6l-9-1c-8 9-18 14-30 14-9 0-16-3-20-7 20 4 40-2 50-18z') + p('rv', 'M118 53h2c5-3 9 1 7 5 3 4-1 8-6 6l-3-.3z') + v(k, 3.5, 'M16 58c10-4 20-2 28 6M40 28h.1M50 36h.1M36 40h.1') + t);
// Kis csésze mártásnak, vajnak; cipó alakú kenyér formában sütve
const csesze = (c, ca) => S(0.72, talka(p(ca, 'M-40-28C-34-46 34-46 40-28z') + p(c, 'M-38-28C-32-45 18-46 26-30z') + v('k' + ca.slice(1), 2, 'M-18-36c8-4 18-3 24 0'), 'rp', 'rpa'));
const cipo = (t = '') => p('rsa', 'M-56-34L-49-4c.6 3 3 4 6 4h86c3 0 5-1 6-4l7-30z') + p('rna', 'M22-34h34l-7 30c-.6 3-3 4-6 4H18c6-8 7-22 4-34z') + p('rna', 'M-58-30C-64-52-36-58 0-58s64 6 58 28c-10 5-22 1-32 4s-20-2-30 1-22-4-32 0-16 0-22-3z') + p('rnb', 'M30-55c22 4 32 11 28 25-8 4-16 2-24 3 6-10 6-20-4-28z') + v('ks', 4.5, 'M-36-45c10-5 20 1 31-3s18 2 36-2') + t;
const KAMRA = {
  csirkeszelet: [96, 38, husszelet('rr', 'rra', 'kra')], 'csirkeszelet!': [96, 38, sultszelet()], panirszelet: [96, 38, husszelet('rsf', 'rsa', '', ['rs', 'rsa', 'rv'])], 'panirszelet!': [96, 38, husszelet('rsa', 'rnb', '', ['rs', 'rna', 'rn'])],
  gombasszelet: [100, 48, sultszelet() + O(0, -20, ontet('rv', 'rsf', 74, 24)) + [[-24, -32, -20], [-4, -38, 15], [18, -31, 30], [4, -24, -35]].map(([x, y, f]) => O(x, y, FORMA.szel(['rsa', 'rna']), f)).join('')],
  sajtszelet: [70, 26, sajtdarab('rsf', 'rs', 'rsa')], panirsajt: [70, 26, sajtdarab('rsf', 'rs', 'rsa', ['rsa', 'rv', 'rna'])], 'panirsajt!': [70, 26, sajtdarab('rsa', 'rna', 'rnb', ['rs', 'rn', 'rsa'])],
  zsemlegomboc: [22, 22, golyo('rsf', 'rs', 'rsa')], turogomboc: [22, 22, golyo('rv', 'rsf', 'rs')], 'turogomboc!': [22, 22, golyo('rsa', 'rna', 'rs')],
  kisgolyok: [52, 54, O(-13, 0, golyo('rh', 'rha', 'rr')) + O(13, 0, golyo('rh', 'rha', 'rr'))], pure: [84, 38, p('rs', 'M-42 0C-44-14-32-18-26-22-22-34-8-40 4-36 16-38 24-30 27-23 38-20 44-10 42 0z') + p('rsf', 'M-39-3C-40-13-29-17-23-23-18-33-7-37 3-33 13-35 20-28 22-21 26-10 6-6-8-4-20-2-34-1-39-3z') + v('ks', 2.4, 'M-25-15c10-5 20 1 30-4s10-3 14-2M-13-26c7-3 13 1 21-1')],
  kivajtpaprika: [44, 50, nyitottpaprika('rs', 'rsa', 'rsf', el('rnb', 0, -41.500, 16, 4.6))], toltottpaprika: [44, 54, nyitottpaprika('rs', 'rsa', 'rsf', toltelek('rh', 'rha', 'rr'))], 'toltottpaprika!': [44, 54, nyitottpaprika('rsa', 'rna', 'rs', toltelek('rna', 'rnb', 'rn'))],
  vajascsirke: [128, 86, egeszcsirke('rs', 'rsa', 'rsf', 'ksa', [[34, 40], [54, 22], [76, 30], [26, 62], [84, 52], [98, 62], [60, 54]].map(([x, y], i) => el(i % 2 ? 'rn' : 'rp', x, y, 2.4, 1.8) + el('rsf', x + 7, y + 3, 5, 2.2)).join(''))], sultcsirke: [128, 86, egeszcsirke('rna', 'rnb', 'rn', 'knb', v('ksa', 3, 'M70 44c6-4 14-4 20 0'))],
  tukortojas: [60, 20, p('rva', 'M-29-7C-32-14-16-17-3-16 13-19 32-14 29-6 28 1 12 1 0 0S-28 2-29-7z') + p('rv', 'M-29-10C-31-17-16-20-3-19 13-21 31-16 29-9 27-3 12-3 0-4S-28-2-29-10z') + el('rsa', 0, -11.500, 10.5, 5.4) + el('rs', 0, -13, 10, 5) + el('rsf', -3.500, -15, 2.8, 1.2)],
  batyu: [76, 28, te('rsa', -38, -20, 76, 20, 9) + te('rsf', -38, -27, 76, 24, 9) + v('ksa', 2, 'M-17-26c4 8 4 15 0 22M17-26c-4 8-4 15 0 22') + [[-28, -17], [-4, -20], [6, -11], [28, -14], [-26, -8]].map(([x, y]) => el('rs', x, y, 5, 2)).join('')],
  feher: [62, 32, csesze('rv', 'rva')], fuszervaj: [62, 32, csesze('rsf', 'rs') + el('rp', -8, -27, 1.6) + el('rp', 4, -29, 1.6) + el('rn', 12, -26, 1.6)], lekvar: [34, 40, uvegcse('rp', 'rpa') + te('rpa', -10, -23, 20, 14, 1) + el('rh', -3, -16, 3.4) + el('rh', 4, -15, 3)],
  tojashab: [74, 34, el('rva', 2, -10, 34, 10) + [[-22, -13, 12], [22, -13, 12], [-8, -21, 13], [10, -20, 12], [0, -11, 15]].map(([x, y, r]) => el('rva', x + 1.5, y + 1.5, r) + el('rv', x, y, r)).join('') + v('kva', 2, 'M-14-22c4-5 10-5 13-1M6-13c4-4 10-4 13 0')],
  csaszarlap: [100, 26, el('rsa', 0, -11, 50, 11) + te('rs', -50, -16, 100, 6) + el('rsf', 0, -16, 50, 10) + [[-30, -16], [-12, -21], [10, -12], [28, -18], [-8, -11]].map(([x, y]) => el('rs', x, y, 5, 2)).join('')],
  csaszarnegyed: [70, 36, p('rsa', 'M-35-12L18-34C34-28 38-12 28 0 8 2-18-4-35-12z') + p('rs', 'M-35-16L18-36C33-30 37-16 28-5 8-3-18-8-35-16z') + p('rna', 'M-24-17L16-31C26-26 29-17 23-9 8-8-12-11-24-17z')], csaszarnegyben: [100, 28, el('rsa', 0, -11, 50, 11) + te('rs', -50, -16, 100, 6) + el('rsf', 0, -16, 50, 10) + v('ksa', 3, 'M-36-22L36-10M-34-9L34-23')],
  kakaoskocka: [48, 40, p('rnb', 'M-24-26H12V0h-33c-2 0-3-1-3-3z') + p('rk', 'M12-26l12-9v26L12 0z') + p('rk', 'M-24-30l12-10h36v6L12-23c-3 3-5 0-8 1s-4 4-7 1-5-1-8 0-4 3-7 0-6 0-6-3z') + v('knb', 2.2, 'M-8-34h16') + [[-16, -12], [-4, -7], [4, -15], [-10, -18]].map(([x, y]) => el('rk', x, y, 1.6, 1.2)).join('')],
  banankenyer: [122, 58, cipo()], banankenyerszelet: [56, 54, p('rna', 'M-24-34C-32-56 32-56 24-34L21-3c0 2-2 3-4 3h-34c-2 0-4-1-4-3z') + p('rs', 'M-20-33c-6-17 46-17 40 0L17-6c0 2-1 2-3 2h-28c-2 0-3 0-3-2z') + [[-9, -30], [6, -34], [-3, -18], [9, -20], [-8, -10], [4, -9]].map(([x, y], i) => el(i % 2 ? 'rna' : 'rsf', x, y, 2.4, 1.7)).join('')],
  turostal: [84, 50, talka(O(0, -27, rak(['turo/morzsa'], 80, 23)))], tesztastal: [84, 58, talka(O(0, -27, rak(['teszta/csusza', 'teszta/csusza', 'paradicsom/cikk', 'tonhal/morzsa', 'kukorica/szem'], 80, 31)))],
  'melegszendvics!': [96, 34, te('rna', -48, -15, 96, 15, 6) + te('rsa', -46, -15, 92, 8, 4) + p('rh', 'M-47-17c10-6 18 1 30-2s20 3 30 0 22-1 34 3c-8 5-18 0-28 3s-24-3-36 0-26 1-30-4z') + te('rp', -40, -22, 34, 6, 3) + te('rp', 6, -22, 34, 6, 3) + p('rs', 'M-45-22c2-9 18-12 45-12s43 3 45 12l-3 7c-2 4-6 3-7-1l-2-4h-14l-2 9c-1 4-7 4-8 0l-2-8H-8l-2 5c-2 4-6 3-7-1l-1-5h-14l-2 8c-1 4-7 4-8 0z') + p('rn', 'M-24-31c6-2 14-2 16 0s-14 5-16 0zM8-29c8-3 18-2 20 1s-18 5-20-1z')],
  mustar: [22, 50, flakon('rs', 'rsa')], ketchup: [22, 50, flakon('rp', 'rpa')], mez: [34, 40, uvegcse('rs', 'rsa') + p('rsa', 'M0-22l5 3v6l-5 3-5-3v-6z')], torma: [34, 40, uvegcse('rv', 'rva') + te('rz', -10, -23, 20, 14, 1) + el('rsf', 0, -16, 5, 4)],
  ecet: [20, 58, p('rva', 'M-10-34c0-7 6-9 6-16h8c0 7 6 9 6 16v30c0 2.500-1.500 4-4 4h-12c-2.500 0-4-1.500-4-4z') + p('rsf', 'M-9-28H9v24c0 2-1 3-3 3H-6c-2 0-3-1-3-3z') + te('rp', -5, -58, 10, 9, 2)],
  baber: [52, 30, levelke(-4, -2, -62, 'rza', 'rz') + levelke(3, -2, 40, 'rz', 'rza')], bazsalikom: [52, 34, levelke(-2, 0, -58, 'rz', 'rza', 1.1) + levelke(2, 0, 58, 'rz', 'rza', 1.1) + levelke(0, 0, 0, 'rz', 'rza', 1.2)],
  sutopor: [28, 36, te('rv', -14, -36, 28, 36, 1.5) + te('rva', 7, -36, 7, 36, 1.5) + te('rn', -14, -36, 28, 7, 1) + te('rna', 7, -36, 7, 7, 1) + p('rs', 'M-9-10c0-5 3-8 5.500-8S2-15 2-10z') + el('rva', -3.500, -10, 6.500, 2)],
  ketfasirt: [64, 34, O(12, -13, pogi('rna', 'rnb', 'rn', 40, 18)) + O(-10, 0, pogi('rna', 'rnb', 'rn', 44, 20))], fasirt: [44, 18, pogi('rh', 'rha', 'rr', 44, 18)], 'fasirt!': [44, 18, pogi('rna', 'rnb', 'rn', 44, 18)], golyo: [22, 22, golyo('rh', 'rha', 'rr')], 'golyo!': [22, 22, golyo('rna', 'rnb', 'rn')], pogacsa: [60, 24, pogacsa('rh', 'rha', 'rr')], 'pogacsa!': [60, 24, pogacsa('rna', 'rnb', 'rn')],
  karajlap: [110, 44, karajlap('rh', 'rha', 'kr')], 'karajlap!': [110, 44, karajlap('rna', 'rnb', 'kna')], karajsajttal: [110, 50, karajlap('rna', 'rnb', 'kna') + p('rsa', 'M-40-24C-40-38-10-44 14-43 40-42 52-33 50-22 48-14 40-15 38-20 34-9 24-8 21-14 16-5 4-4 1-11-4-4-16-5-18-13-24-8-40-12-40-24z') + p('rs', 'M-38-28C-36-39-10-45 14-44 38-43 50-35 47-26 42-20 36-22 33-25 27-17 20-18 16-21 8-13-2-14-5-19-14-14-22-17-24-22-32-20-40-22-38-28z') + [[-18, -34], [8, -38], [28, -32], [2, -28]].map(([x, y]) => el('rn', x, y, 5, 2)).join('')],
  szelet: [98, 74, kenyerlap()], 'szelet!': [98, 74, kenyerlap('rs')], 'fekvo!': [68, 23, fekvoszelet('rna', 'rs')],

  'buciszelet!': [50, 20, el('rsa', 0, -8, 25, 8) + el('rs', 0, -11, 24, 7.5) + v('kna', 2, 'M-14-13l10 4M-3-16l12 5M8-15l8 3')],
  capresetanyer: [140, 34, [...Array(9)].map((_, i) => { const x = -56 + i * 14, y = -13 - Math.sin((i / 8) * Math.PI) * 5; return i % 2 ? el('rva', x + 1.5, y + 1, 12, 13) + el('rv', x, y, 12, 13) : el('rpa', x + 1.5, y + 1, 12, 13) + el('rp', x, y, 12, 13) + el('rpa', x - 3, y - 4, 2.6, 3.4) + el('rpa', x - 3, y + 5, 2.6, 3.4) + el('rpa', x + 4, y, 2.2, 3.2); }).join('')],
  palacsintalap: [92, 23, el('rsa', 0, -10.5, 46, 10.5) + el('rsf', 0, -11.8, 46, 10.5) + [[-28, -11], [-10, -17], [12, -7], [26, -14], [-14, -6], [4, -13]].map(([x, y]) => el('rs', x, y, 4, 1.6)).join('')], kispalacsinta: [64, 24, el('rsa', 0, -9, 32, 8.5) + te('rsa', -32, -15, 64, 6) + el('rna', 0, -15, 32, 8.5) + el('rs', 0, -15.500, 28, 7) + v('ksa', 1.6, 'M-14-17h5M2-19h6M9-13h5M-7-12h4')], kispalacsintanyers: [64, 20, el('rsa', 0, -8, 32, 8) + el('rsf', 0, -10, 32, 8) + [[-16, -11], [-4, -14], [10, -12], [18, -9], [-8, -7], [5, -7]].map(([x, y]) => el('rsa', x, y, 2.6, 1.5) + el('rs', x, y - 0.4, 1.6, 0.8)).join('')],
  tortillalap: [92, 26, lap(92, 'rsf', 'rs')], quesadilla: [96, 22, te('rsa', -48, -8, 96, 8, 4) + p('rn', 'M-44-10h88l-6 5-8-3-7 5-10-5-9 5-11-5-8 4-10-4-8 3-7-3-8 3z') + te('rs', -48, -19, 96, 9, 4)], camembertracs: [68, 38, vagottsajt()], 'camembertracs!': [84, 38, el('rsf', 0, -4, 42, 5) + vagottsajt() + p('rsf', 'M-20-30c6-6 28-7 36-1 8 5 4 11 6 17s-6 6-7 0-6-4-9-3-4 8-8 6 0-9-6-10-18-4-12-9z') + el('rs', 0, -28, 9, 2.5)], sonkatekercs: [54, 18, tekercs(54, 'rh', 'rha', 'rr')], szalamitekercs: [54, 18, tekercs(54, 'rp', 'rpa', 'rr')],
  feltojas: [36, 22, fel_tojas(el('rsa', 0, -14, 8.5, 3.6) + el('rs', 0, -14.6, 8, 3.2))], tolttojas: [36, 28, fel_tojas(p('rs', 'M-10-14c-2-8 5-14 10-14s12 6 10 14c-4 3-16 3-20 0z') + p('rsa', 'M3-27c5 2 9 7 7 13-2 1-5 2-7 2 2-5 2-10 0-15z') + el('rh', -3, -21, 1.6) + el('rh', 3, -18, 1.6) + el('rh', -5, -16, 1.6))],
  // Az a pillanat, amikor a feltört héjból kicsúszik a tojás
  tojasut: [50, 48, O(-14, -28, p('rva', 'M-12 3C-13-16 13-16 12 3l-4-3-4 4-4-4-4 4-4-4z') + p('rv', 'M-12 2C-13-16 9-17 8 0l-4 3-4-4-4 4-4-4z'), -58) + O(14, -28, p('rva', 'M-12 3C-13-16 13-16 12 3l-4-3-4 4-4-4-4 4-4-4z') + p('rsa', 'M-12 2C-13-16 9-17 8 0l-4 3-4-4-4 4-4-4z'), 58) + '<path fill="#FFF" opacity=".82" d="M-7-30c-1 9-6 12-6 19S-6 0 0 0s13-4 13-11-5-10-6-19z"/>' + el('rs', 0, -11, 8, 7.5) + el('rsf', -2.500, -13.500, 2.4, 2)],
  vajdarab: [30, 18, vajdarab()], felcitrom: [40, 52, p('rs', 'M-18-30C-18-52 18-52 18-30z') + p('rsa', 'M8-46c7 3 10 9 10 16H6c4-4 5-11 2-16z') + el('rsf', 0, -30, 18, 5) + v('ks', 1.5, 'M-15-30h30M-8-33l16 6M8-33l-16 6') + mz('csepp', p('rs', 'M-7-20c3 5 4 7 0 9-4-2-3-4 0-9zM5-14c3 5 4 7 0 9-4-2-3-4 0-9zM-3-8c3 4 4 6 0 8-4-2-3-4 0-8z'))],
  halfile: [118, 35, halfile('rv', 'rva', 'kr')], 'halfile!': [118, 40, O(0, 0, halfile('rsf', 'rsa', 'ks')) + citromkarika(-20, -22) + citromkarika(6, -23) + O(32, -20, S(0.6, vajdarab()))],
  nyerscomb: [112, 86, comb('rr', 'rra', 'kv')], fottcomb: [112, 86, comb('rsf', 'rsa', 'kv')], pucoltrepa: [122, 30, gyoker('rn', 'rna', 'kna')], pucoltgyoker: [122, 30, gyoker('rv', 'rva', 'kva')],
  gerezd: [50, 32, gerezd(-14, 0, -24) + gerezd(14, -1, 26) + gerezd(0, 0, 4)],
  felhagyma: [54, 40, p('rsa', 'M-27-14c0-14 12-26 27-26s27 12 27 26c0 9-12 14-27 14S-27-5-27-14z') + el('rva', 0, -14, 24, 12) + el('rv', 0, -15, 22, 10.5) + v('kva', 2, 'M-15-15c0-9 30-9 30 0s-30 9-30 0M-8-15c0-5 16-5 16 0s-16 5-16 0')], hamozotthagyma: [44, 40, p('rv', 'M-21-15C-21-29-4-30 0-40 4-30 21-29 21-15 21-4 10 0 0 0S-21-4-21-15z') + p('rva', 'M4-33c4 4 17 6 17 18C21-4 10 0 0 0 12-8 13-22 4-33z') + v('kva', 1.8, 'M-7-28c-8 7-8 18-2 25')],
  reszeltcheddar: kup('cheddar/reszelt', 60, 24), paprikaskukorica: kup(['paprika/kocka', 'kukorica/szem'], 60, 24), nyerscsusza: kup('teszta/csusza', 84, 46), pucolttojas: [62, 42, el('rva', 1, -20, 16, 20) + el('rv', -1, -21, 14.5, 18.5) + p('rsa', 'M-31 0l3-9 6-3 4 5 5-1-1 8zM16 0l1-7 6-4 3 4 5 1-1 6z') + p('rsf', 'M-28-9l6-3 4 5zM23-11l3 4 5 1z')],
  citromkarikak: [46, 22, citromkarika(-11, -8) + citromkarika(11, -13)], borsszem: [40, 34, [[-12, -8], [-4, -20], [6, -10], [13, -24], [-14, -26], [2, -30]].map(([x, y]) => el('rva', x, y, 3.6, 3.4) + el('rc', x + 0.5, y + 0.5, 2.8, 2.6)).join('')],
  nyersszarny: [122, 76, O(-61, -76, p('rr', 'M8 26C14 8 40 0 56 12l24 21 21-24c7-7 19-3 18 8-2 19-13 40-26 53-8 7-20 5-26-1L50 50 37 67c-8 9-21 7-27-1C2 55 2 40 8 26z') + p('rra', 'M119 19c-3 18-13 38-26 51-8 7-20 5-26-1L50 50 37 67c-8 9-21 7-27-1-4-6-6-13-6-20 9 11 20 11 28 1l13-17 30 27c10 6 20 2 28-10 7-9 13-18 16-28z') + v('kv', 5, 'M19 25c4-6 12-9 20-7M88 38l12-14') + v('kra', 3.5, 'M24 38h.1M34 30h.1M44 34h.1M58 28h.1M68 38h.1M78 46h.1M88 50h.1M108 22h.1'))],
  hasabzacsko: [76, 100, p('rv', 'M-34-94l5-6 6 6 6-6 6 6 6-6 6 6 6-6 6 6 6-6 6 6 5-6 5 6-2 86c0 5-3 8-8 8h-52c-5 0-8-3-8-8z') + p('rva', 'M20-94l5-6 5 6 5-6 1 6-2 86c0 5-3 8-8 8H12c7-20 10-60 8-94z') + te('rp', -35, -84, 71, 13) + [[-17, -6], [-8, 4], [1, -2], [10, 6], [18, -4]].map(([x, f], i) => O(x, -14, te(i % 2 ? 'rs' : 'rsa', -4, -38 - (i % 3) * 5, 8, 38 + (i % 3) * 5, 1.5), f)).join('') + v('kv', 2.5, 'M-24-82v9M-28-80l8 5M-20-80l-8 5')],
  mozzarellagolyo: [52, 42, el('rva', 1, -20, 25, 20) + el('rv', -1, -21, 23.5, 18.5) + v('kra', 2, 'M-14-28c3-6 9-8 15-8')], sajtlap: [58, 24, p('rna', 'M-29-10L-2-1 29-9v3L-2 3-29-6z') + p('rn', 'M-29-10L4-21 29-9-2-1z')],
  'pogacsasajt!': [60, 30, pogacsa('rna', 'rnb', 'rn') + p('rna', 'M-26-19L4-9 28-19v5L16-8l-6 7-6-8-10-4z') + p('rn', 'M-26-19L2-29 28-19 3-9z')], 'virsli!': [122, 64, O(-61, -64, v('kna', 19, 'M22 26c28 12 62 11 90-3') + v('kn', 19, 'M12 43c28 14 62 13 90-3') + v('kna', 3, 'M34 42l-4 11M54 46l-3 11M74 46l-1 11') + v('ks', 3.5, 'M18 39c24 9 52 9 76-1'))],
  oldalaslap: [124, 52, lapoldalas('rh', 'rha', 'kr')], 'oldalaslap!': [124, 52, lapoldalas('rna', 'rnb', 'kna')], hamozottkrumpli: [58, 40, el('rs', 1, -19, 28, 18.5) + el('rsf', -2, -21, 24, 15) + v('ks', 2, 'M-12-26c4-4 10-5 14-4')], hejaskrumpli: [58, 40, el('rna', 1, -19, 28, 18.5) + el('rsa', -2, -21, 24.5, 15.5) + v('kna', 2.2, 'M-14-24h.1M-4-30h.1M8-20h.1M-6-14h.1M14-28h.1')],
  mogyorostal: [84, 48, talka([[-26, -31, 10], [-9, -34, -20], [9, -33, 25], [26, -31, -12], [-16, -40, 30], [2, -42, -8], [17, -40, 14]].map((x) => moro(...x)).join(''))], talteszta: [84, 56, talka(O(0, -27, rak(['teszta/csusza'], 80, 27)))], talkrumpli: [84, 58, talka([[-22, -31], [3, -33], [24, -31], [-9, -42], [14, -43]].map(([x, y]) => el('rs', x, y + 1, 14, 11) + el('rsf', x - 1, y - 1, 11.5, 8.5)).join(''))],
};
// Hozzávaló a dobozán belül, arányosan
const dob = (A, n, x, y, mw, mh, fok = 0) => { const s = KAMRA[n], [w, h] = s || A.meret[n], k = Math.min(mw / w, mh / h); return O(x, y, s ? S(+k.toFixed(3), s[2]) : `<use href="#r-${n}" x="${+((-w * k) / 2).toFixed(1)}" y="${+(-h * k).toFixed(1)}" width="${+(w * k).toFixed(1)}" height="${+(h * k).toFixed(1)}"/>`, fok); };
// Valódi méretarány: ilyen magas a hozzávaló a pulton. A kamrai rajzok a saját méretükben vannak.
const MAGAS = { alma: 44, almale: 68, banan: 44, brokkoli: 60, burgonya: 42, camembert: 36, cheddar: 38, chips: 50, citrom: 34, cukor: 58, csirkecomb: 50, csirkemell: 42, csirkeszarny: 42, daralt: 42, fokhagyma: 34, gouda: 44, hagyma: 44, hal: 46, hasab: 58, joghurt: 58, kaposzta: 64, karfiol: 60, kenyer: 50, kifli: 32, kigyouborka: 26, kolbasz: 50, kukorica: 54, lencse: 58, liszt: 74, marha: 42, mogyoro: 40, mozzarella: 42, olaj: 74, paprika: 50, paradicsom: 40, passzirozott: 74, petrezselyem: 34, rizs: 46, sargarepa: 32, sonka: 46, spagetti: 60, szalami: 42, szalonna: 40, tej: 68, tejfol: 46, tejszin: 42, teszta: 58, tojas: 36, tortilla: 40, trappista: 46, turo: 46, uborka: 62, vaj: 32, virsli: 36, vorosbab: 56, zoldborso: 40, zsemle: 38, hasabzacsko: 84, nyerscomb: 50, fottcomb: 50, nyersszarny: 44, szelet: 54, 'szelet!': 54, gerezd: 26, eleszto: 40, karajlap: 34, 'karajlap!': 34, oldalaslap: 50, halfile: 30, pucoltrepa: 20, pucoltgyoker: 20, pucolttojas: 38, 'virsli!': 36, buzadara: 58, csirke: 60, feta: 36, gomba: 42, kakao: 50, lasagnelap: 44, morzsa: 52, porcukor: 56, savanyukaposzta: 56, spenot: 52, tarkabab: 48, tonhal: 40, csaszarlap: 26 };
const meret = (A, n) => { const [w, h] = KAMRA[n] || A.meret[n], m = MAGAS[n] || h; return [(w * m) / h, m]; };
// Egészben, egymás mellett, a w × h dobozban
const egeszben = (A, l, w, h) => { const o = Math.min(w / l.length, l.length > 1 ? 64 : 96); return l.map((n, i) => dob(A, n, (i - (l.length - 1) / 2) * o, 0, o * (l.length > 1 ? 1 : 1), h)).join(''); };

/* ---------- Ami fölülről érkezik ---------- */
let BETU = 1; // a kicsinyített képen ennyivel nagyobb a felirat, hogy olvasható maradjon
const cw = (n) => (NEVE[n].length * 7.2 + 14) * BETU, cedula = (x, y, n) => te('rv', +(x - cw(n) / 2).toFixed(1), +(y - 9.5 * BETU).toFixed(1), +cw(n).toFixed(1), +(19 * BETU).toFixed(1)) + `<text class="cedula" x="${+(+x).toFixed(1)}" y="${+(y + 4.2 * BETU).toFixed(1)}"${BETU > 1 ? ` style="font-size:${(12.5 * BETU).toFixed(1)}px"` : ''}>${NEVE[n]}</text>`;
const SZEMCSE = { so: '#FFF', bors: '#2B0E1E', paprika: '#E5604F', fahej: '#C16A2B', cukor: '#FFF', komeny: '#D3993F', liszt: '#FFF', chili: '#B93F36', fokpor: '#FBE3A8', kakukkfu: '#93B85A', vanilia: '#FBE3A8', nagyresz: '#FFF', vanilias: '#FBE3A8', fahejascukor: '#C16A2B', eleszto: '#C16A2B', porcukor: '#FFF', kakao: '#93481B', buzadara: '#FBE3A8' };
const szoro = (n) => p('rv', 'M-11-30h22v24c0 4-2 6-5 6H-6c-3 0-5-2-5-6z') + `<path fill="${SZEMCSE[n]}" opacity=".9" d="M-8-22H8v16c0 2-1 3-3 3H-5c-2 0-3-1-3-3z"/>` + p('acs', 'M-12-38c0-5 5-7 12-7s12 2 12 7v9h-24z') + pottyok([[-5, -39], [0, -41], [5, -39]], 1.3);
// Szemcsék a kupaktól az étel felszínéig, lefelé kicsit szétnyílva. A sötét bors a falon világos szegélyt kap.
const hull = (n, x, y1, y2, db = 11) => mz('hull', [...Array(db)].map((_, i) => { const t = (i + 0.6) / db; return `<circle fill="${SZEMCSE[n === 'fahejascukor' && i % 2 ? 'cukor' : n]}"${n === 'bors' ? ' stroke="#D9BCC8" stroke-width=".7"' : ''} cx="${(x + (tort(0.3 + i * 0.618) - 0.5) * (7 + 15 * t)).toFixed(1)}" cy="${(y1 + (y2 - y1) * t).toFixed(1)}" r="${1.5 + (i % 3) * 0.4}"/>`; }).join(''));
const KANALAS = ['liszt', 'cukor', 'vanilia', 'nagyresz', 'vanilias', 'fahejascukor', 'kakao', 'buzadara'];
// Amiből öntünk: a szája a nullpontban van, balról dől jobbra. [rajz, a sugár színe, vastagsága, mennyire nyúlik balra, föl]
const dont = (H, fok, b, dx = 0) => { const r = (fok * Math.PI) / 180; return O(-H * Math.sin(r) - dx * Math.cos(r), H * Math.cos(r) - dx * Math.sin(r), b, fok); };
const doboz = (c, ca) => p('rv', 'M-13-38h26V0h-26z') + p('rva', 'M5-38h8V0H5zM-13-38l6-12H7l6 12z') + te('rv', -7, -53, 14, 5, 1.5) + te(c, -13, -28, 18, 18) + te(ca, 5, -28, 8, 18);
const palack = (c, ca, k) => p(c, 'M-4-62h8v11c0 5 9 7 9 15V-5c0 3-2 5-5 5H-8c-3 0-5-2-5-5v-31c0-8 9-10 9-15z') + p(ca, 'M4-51c0 5 9 7 9 15V-5c0 3-2 5-5 5H3c3-14 4-36 1-51z') + te('rv', -13, -30, 26, 17) + el(k, 0, -21.5, 5.5);
const pohartej = (c, ca) => p('rv', 'M-19-34h38l-4 34h-30z') + p('rva', 'M9-34h10l-4 34H6z') + p(c, 'M-18-26h36l-1.500 13h-33z') + p(ca, 'M10-26h8l-1.500 13H9z') + te('rva', -21, -38, 42, 5, 2);
const ONT = {
  tej: () => [dont(52, 112, doboz('rh', 'rha')), 'kv', 5, 64, 38], tejszin: () => [dont(52, 112, doboz('rs', 'rsa')), 'kv', 5, 64, 38], passzirozott: () => [dont(62, 112, palack('rp', 'rpa', 'rp')), 'kp', 6, 68, 38], olaj: () => [dont(62, 112, palack('rs', 'rsa', 'rn')), 'ks', 3.4, 68, 38],
  ecet: () => [dont(50, 112, p('rva', 'M-10-34c0-7 6-9 6-16h8c0 7 6 9 6 16v30c0 2.500-1.500 4-4 4h-12c-2.500 0-4-1.500-4-4z') + p('rsf', 'M-9-28H9v24c0 2-1 3-3 3H-6c-2 0-3-1-3-3z')), 'ksf', 3, 56, 32],
  viz: () => ['<path fill="#FFF" opacity=".2" d="M0 0L-7-39-58-27-52 5z"/><path class="vz" opacity=".85" d="M0 0L-1.500-9-54-8-52 5z"/>' + v('kv', 2.4, 'M0 0L-7-39-58-27-52 5z') + v('kv', 3, 'M-20-37c-3-16-26-11-23 5'), 'kvz', 6, 62, 52],
  mez: () => [v('kac', 4.5, 'M-16-7L-52-28') + O(-6, -1, el('aca', 0, 0, 13, 5) + el('rs', 0, -1, 11, 4) + p('ac', 'M-13 0c0 9 26 9 26 0z'), 8), 'ks', 3, 56, 32], mustar: () => [dont(50, 150, flakon('rs', 'rsa')), 'ks', 4, 36, 54],
  tejfol: () => [dont(36, 116, pohartej('rp', 'rpa'), 20), 'kv', 11, 54, 54], joghurt: () => [dont(36, 116, pohartej('rr', 'rra'), 20), 'kv', 11, 54, 54],
  merokanal: () => [v('kac', 5, 'M-24-14C-34-30-40-44-42-62') + O(-14, -4, p('ac', 'M-17-8h34c0 13-8 20-17 20s-17-7-17-20z') + p('aca', 'M17-8C17 5 9 12 0 12c7-4 10-12 9-20z') + el('LEV', 0, -8, 17, 4), 24), 'krn_', 5, 48, 66],
  talka: () => [dont(30, 112, p('LEV', 'M-28-30h56v4h-56z') + p('rr', 'M-28-30h56C28-12 16 0 8 0H-8C-16 0-28-12-28-30z') + p('rra', 'M28-30C28-12 16 0 8 0H0C12-4 20-14 20-30z') + v('kv', 2.4, 'M-28-30h56'), 26), 'krn_', 8, 58, 60],
  rizs: () => [dont(30, 104, p('rp', 'M-24-28h48C24-10 14 0 0 0S-24-10-24-28z') + p('rpa', 'M24-28C24-10 14 0 0 0c10-6 14-16 14-28z') + el('rv', 0, -28, 23, 4.500), 20), 0, 0, 48, 34], eleszto: () => [dont(38, 116, te('rsf', -14, -36, 28, 36, 2) + te('rsa', 7, -36, 7, 36, 2) + te('rp', -14, -20, 28, 8) + el('rn', -3, -6, 4, 4) + p('rv', 'M-14-36l5-3 5 3 5-3 5 3 4-3 4 3z')), 0, 0, 56, 40],
};
// Az edény saját helyén számol: y a perem, H a nyílás fele, le az étel felszíne. hat: a perem mögé hullik, sz: az ételbe merül, elo: a perem fölött látszik
const BENT = { tojas: ['tojasut', 40], vaj: ['vajdarab', 17], citrom: ['felcitrom', 50], baber: ['baber', 24] };
const felett = (A, o, y, H, le0) => { const L = typeof le0 === 'function' ? (x) => Math.round(le0(x)) : () => le0;
  const ont = [].concat(o.ont || []), be = o.be || [], sz = o.fahejas ? ['fahejascukor'] : [].concat(o.szor || []).map((n) => o.vanilias ? (n === 'vanilia' ? 'vanilias' : 'nagyresz') : n), l = [];
  if (ont[0]) l.push(['ont', ont[0], 20, 1]); if (sz.length > 1) l.push(['szor', sz[0], 24, -1]);
  for (const n of be) { const [nev, m] = BENT[n] || [n, 0], pot = n.includes('/'), [w, h] = pot ? [38, 32] : KAMRA[nev] || A.meret[nev], mm = pot ? h : m || Math.min(40, meret(A, nev)[1] * 0.85, 46 * (h / w)); l.push(['be', nev, (w * mm) / h, mm]); }
  if (o.kever) l.push(['kever', o.kever, 24]); if (ont[1]) l.push(['ont', ont[1], 20, -1]); if (sz.length) l.push(['szor', sz.at(-1), 24, 1]);
  const S0 = l.reduce((a, x) => a + x[2], 0), SZ = (x) => Math.min(x[2] / 2, o.R || 11), koz = l.length > 1 ? Math.max(-9, Math.min(o.szoros ? 2 : 12, (2 * H + SZ(l[0]) + SZ(l.at(-1)) - S0) / (l.length - 1))) : 0; let x = -(S0 + koz * (l.length - 1)) / 2, k = 0, hat = '', szer = '', elo = '', bal = 0, jobb = 0, mag = -y;
  const ki = (b, j, m) => { bal = Math.max(bal, -b); jobb = Math.max(jobb, j); mag = Math.max(mag, m); };
  for (const [t, n, w, d] of l) { const hely = Math.round(l.length > 1 ? x + w / 2 : t === 'szor' || t === 'ont' ? 0 : t === 'kever' ? 6 : 0), hatar = Math.floor(H) - (t === 'szor' ? 10 : 6), cx = o.belul && (t === 'szor' || t === 'ont') ? Math.max(-hatar, Math.min(hatar, hely)) : o.martas && t === 'ont' ? -Math.round(H * 0.625) - 5 : hely; x += w + koz;
    if (t === 'ont') { const [b, c, vast, B, F] = ONT[n](), sy = y - 15, kx = cx + d * 5, le = L(kx), szine = c === 'krn_' ? o.lev || 'kn' : c;
      hat += c ? `<g class="mz-sugar">${v(szine, vast, `M${cx - d} ${sy}q${d * 6} 1 ${d * 6} ${vast > 8 ? 14 : 11}V${le - 1}`)}</g>` + el(szine.replace(/^k/, 'r').replace('rvz', 'vz'), kx, le, vast * 1.3 + 5, vast > 8 ? 4.5 : 2.6) : n === 'rizs' ? mz('hull', [...Array(16)].map((_, i) => O(cx + 4 + (vel(i, 5) - 0.5) * 9, sy + 3 + ((le - sy - 4) * i) / 15, FORMA.szemcse(['rv']), Math.round(vel(i, 8) * 160))).join('')) : hull(n, cx + 4, sy + 2, le, 12);
      elo += mz('ont', O(cx, sy, TUKOR(d, b.replace('LEV', (szine || 'rna').replace(/^k/, 'r').replace('rvz', 'vz'))))); ki(d > 0 ? cx - B : cx - 10, d > 0 ? cx + 12 : cx + B, F - sy);
      if (n === 'ecet' || n === 'eleszto') { const W = cw(n), lx = cx - 22 - W / 2; elo += cedula(lx, sy + 4 + 6 * BETU, n); ki(lx - W / 2, 0, 0); } }
    if (t === 'be') { const e = y - 12 - (k % 2) * (koz < -4 ? 18 : 12), m = d; elo += esik(n.includes('/') ? O(cx, e, potyog(n, w + 2 * Math.min(0, koz), m)) : dob(A, n, cx, e, 99, m, n === 'tojasut' || n === 'felcitrom' ? 0 : k % 2 ? 10 : -10), k++); ki(cx - w / 2 - 4, cx + w / 2 + 4, m - e + 4); }
    if (t === 'kever') { szer += O(cx, Math.min(L(cx) + 15, o.fenek ?? 99), mz('kever', SZERSZAM[n]()), o.belul && cx > 0 && (sz.length || ont[1]) ? -5 : 14); ki(0, cx + 30, (n === 'botmixer' ? 108 : 82) - L(cx)); }
    if (t === 'szor') { const sy = y - 14, le = L(cx), W = cw(n), kan = KANALAS.includes(n), oldalt = W <= 66 * BETU && !o.fent; hat += hull(n, cx, sy + (kan ? 7 : 2), le); elo += O(cx, sy, TUKOR(d, mz('szor', kan ? O(4, -4, kanal(`<path fill="${SZEMCSE[n]}" d="M-12 0C-8-9 8-9 12 0z"/>` + (n === 'fahejascukor' ? pottyok([[-6, -2], [1, -4], [6, -1]], 1.4) : '')), -14) : O(0, 0, O(0, 45, szoro(n)), 215))));
      const lx = oldalt ? cx + d * ((kan ? 22 : 21) + W / 2) : cx + d * (o.kever ? W / 2 + 5 : sz.length > 1 ? W / 2 - 10 : 24), ly = oldalt ? y - 10.5 * BETU : sy - (kan ? 46 : 58) - (o.belul ? 10 : 0) - 6 * (BETU - 1); elo += cedula(lx, ly, n); ki(Math.min(cx - (d < 0 ? 50 : 12), lx - W / 2), Math.max(cx + (d < 0 ? 12 : kan ? 52 : 46), lx + W / 2), Math.max((kan ? 40 : 52) - sy, 10 * BETU - ly)); }
  }
  return { hat, sz: szer, elo, bal, jobb, mag };
};

// Domború étel felszíne: w széles, h magas, az alja b-n
const iv = (w, h, b) => (x) => b - h * Math.max(0, 1 - Math.min(1, Math.abs(x) / (w / 2)) ** 2.2) ** 0.45;

/* ---------- Az edények tartalma ---------- */
// A lábas folyadéka: hullámos felszín, sz a mélysége
const szaft = (c, sz, t = '') => p(c, `M-46 ${-8 - sz}c8-3 15-3 23 0s15 3 23 0 15-3 23 0 15 3 23 0V-4H-46z`, t), hullam = (sz) => v('kv', 1.8, `M-42 ${-6.5 - sz}c7-3 13-3 20 0s14 3 22 0 14-3 22 0 13 3 20 0`, ' opacity=".55"');
const buborek = (sz, k) => mz('bub', [[-26, 4, 3], [-8, 14, 2.2], [12, 3, 2.6], [28, 11, 3]].map(([x, y, r]) => el('kv1', x, y - sz, +(r * k).toFixed(1))).join('')); // k: 1 forr, kisebb: csak gyöngyözik
const FORDUL = mz('nyil', v('kv', 3, 'M-52-50C-58-130 48-134 52-70', ' stroke-dasharray="1 6.500"') + O(52, -60, v('kv', 3.2, 'M-7-6.500L1 0L-7 6.500'), 80));
const pite = (w, nyers) => p('aca', `M${-w / 2}-16H${w / 2}L${w / 2 - 10} 0H${10 - w / 2}z`) + te('ac', -w / 2 - 4, -18, w + 8, 4, 2) + p(nyers ? 'rsf' : 'rs', `M${-w / 2 - 3}-17c0-5 3-7 7-7 ${w * 0.1}-13 ${w * 0.25}-15 ${w / 2 - 4}-15s${w * 0.4} 2 ${w / 2 - 4} 15c4 0 7 2 7 7z`) + p(nyers ? 'rs' : 'rsa', `M${w * 0.2}-37c${w * 0.14} 2 ${w * 0.22} 6 ${w * 0.26} 13 4 0 7 2 7 7H${w * 0.3}c0-9-${w * 0.02}-16-${w * 0.1}-20z`) + v(nyers ? 'ksa' : 'kna', 3, [-0.28, -0.16, -0.04, 0.08, 0.2].map((x, i) => `M${w * x} ${i % 2 ? -26 : -31}v3`).join(''));
const csoport = (A, l, w, y, h, feles) => { const o = w / l.length; return l.map((n, i) => O(Math.round((i - (l.length - 1) / 2) * o), y, feles && !i ? S(o / 88, krumplik()) : n.includes('/') ? rak([n], o + 2, h * 0.6) : dob(A, n, 0, 0, o * 0.98, h))).join(''); };
const folia = (w, h) => p('ac', `M${-w / 2 - 4}-9L${-w / 2 + 8} ${-h}l${w * 0.2}-6 ${w * 0.16} 5 ${w * 0.18}-6 ${w * 0.16} 6L${w / 2 - 6} ${-h + 2}l10 ${h - 11}z`) + p('aca', `M${w * 0.24} ${-h - 1}L${w / 2 - 6} ${-h + 2}l10 ${h - 11}h${-w * 0.3}z`) + v('kaca', 1.8, `M${-w * 0.34} ${-h + 2}l8 ${h - 16}M${-w * 0.1} ${-h}l-6 ${h - 12}M${w * 0.1} ${-h + 1}l7 ${h - 14}`);
// Rakott étel üvegtálban: alulról fölfelé a rétegek
const retegtal = (l, w, h) => { const m = h / l.length; return l.map((s, i) => { const y = -5 - i * m, t = [].concat(s); return esik(t[0] === 'lasagnelap' ? te('rsa', 6 - w / 2, y - m * 0.62, w - 12, m * 0.62, 2) + te('rsf', 6 - w / 2, y - m * 0.62, w - 12, m * 0.34, 2) + v('ks', 2, `M${12 - w / 2} ${y - m * 0.44}${'q5.500-4 11 0t11 0'.repeat(Math.floor((w - 24) / 22))}`) : t[0] === 'tejfol' || t[0] === 'feher' ? te('rva', 5 - w / 2, y - m, w - 10, m + 0.5) + p('rv', `M${5 - w / 2} ${y - m}h${w - 10}v${m * 0.55}c${-w * 0.1} ${m * 0.5} ${-w * 0.16} ${-m * 0.2} ${-w * 0.26} ${m * 0.1}s${-w * 0.16} ${m * 0.35} ${-w * 0.28} 0-${(w * 0.16).toFixed(1)} ${m * 0.35} ${-w * 0.24} ${m * 0.05}z`) : O(0, y, te(sotet(t[0]), 5 - w / 2, -m, w - 10, m + 0.5) + rak(t, w - 12, m, { a: 12, alj: 0 })), i); }).join('') + v('kv', 3, `M${-w / 2 - 8} ${-h - 14}h8V-7c0 4 3 7 7 7h${w - 14}c4 0 7-3 7-7V${-h - 14}h8`) + v('kv', 2.5, `M${8 - w / 2} ${-h - 4}V-24`, ' opacity=".7"'); };
// Kenyérforma szemből, a papír széle kilóg belőle
const kenyerforma = (tolt, fole = '') => p('acs', 'M-58-52H58L66-42H-66z') + p('rv', 'M-60-58H60L64-42H-64z') + (tolt ? p(tolt, 'M-52-51H52L58-42H-58z') : '') + fole + p('ac', 'M-68-43H68L59 0H-59z') + p('aca', 'M34-43H68L59 0H27z') + te('aca', -71, -45, 142, 5, 2.5);
const rakottkesz = (l, w = 108) => (l[0] === 'lasagne' ? [['rs', 6], ['rna', 7], ['rv', 3], ['rs', 5], ['rna', 6]].reduce(([b, y], [c, m]) => [b + te(c, 4 - w / 2, y - m, w - 8, m + 0.5, 1), y - m], ['', -2])[0] : te(szin(l[0]).at(-1), -w / 2 + 3, -30, w - 6, 28, 3) + O(0, -4, rak(l, w - 8, 24, { a: 12, alj: 0 }))) + p('rs', `M${-w / 2 + 2}-22v-8c10-8 20-2 30-6s24-4 34 0 28-3 ${w - 68} 6v8c-10 5-16-2-24 2s-18-3-26 1-20-4-28 0-12 1-${w - 82}-3z`) + v('kna', 3, `M${-w / 2 + 14}-31h9M-14-35h11M14-32h12M${w / 2 - 20}-30h7`) + v('kv', 2.5, `M${-w / 2}-36V-7c0 4 3 7 7 7h${w - 14}c4 0 7-3 7-7v-29`);
const pizzalap = (w, l = 5, kesz = 0) => el('rsa', 0, -w * 0.15 + 4, w / 2, w * 0.15) + el('rs', 0, -w * 0.15, w / 2, w * 0.15) + (kesz ? [[-0.47, 0.1], [-0.3, 0.7], [0.1, 0.92], [0.4, 0.45], [0.42, -0.45], [-0.1, -0.93]].map(([x, y]) => el('rna', x * w, -w * 0.15 + y * w * 0.14, w * 0.035, w * 0.013)).join('') : '') + el('rp', 0, -w * 0.15 - 1, w * 0.43, w * 0.115) + [[-0.2, -0.3], [0.16, -0.42], [0.02, 0.35], [-0.32, 0.3], [0.3, 0.24], [-0.04, -0.75]].slice(0, l).map(([x, y]) => el('rva', x * w, -w * 0.15 + y * w * 0.1 + 1, w * 0.075, w * 0.026) + el('rv', x * w, -w * 0.15 + y * w * 0.1 - 1, w * 0.075, w * 0.026)).join('');
// Egymásra kerülő rétegek oldalról: [magasság, rajz]
const RETEG = {
  also: [15, p('rs', 'M-46-15h92v5c0 6-4 10-10 10h-72c-6 0-10-4-10-10z') + p('rsa', 'M18-15h28v5c0 6-4 10-10 10H8c6-3 10-8 10-15z') + te('rsf', -46, -16, 92, 4, 2)], felso: [33, p('rs', 'M-47 0c-5-21 15-33 47-33S52-21 47 0z') + p('rsa', 'M16-31C42-27 51-16 47 0H27c3-12-2-24-11-31z') + [[-26, -17], [-12, -25], [3, -21], [-6, -12], [16, -13], [-32, -8], [30, -18]].map(([x, y]) => el('rsf', x, y, 2.6, 1.6)).join('')],
  hus: [14, pogi('rna', 'rnb', 'rn', 94, 14)], sajt: [12, p('rn', 'M-48-11h96v3L32-6 22 0 8-6H-14l-9 5-10-5-15-2z') + te('rs', -48, -12, 96, 3)], paradicsom: [8, te('rp', -44, -8, 42, 8, 4) + te('rp', 2, -8, 42, 8, 4) + v('kpa', 2, 'M-36-3h24M10-3h24')], hagyma: [7, v('kva', 3, 'M-40-3h22M-10-3h22M20-3h22') + v('kv', 3, 'M-40-5h22M-10-5h22M20-5h22')], uborka: [7, [-30, 0, 30].map((x) => te('rza', x - 13, -7, 26, 7, 3) + te('rzf', x - 11, -6, 22, 2.5, 1.2)).join('')],
  mustar: [6, v('ks', 5, 'M-36-3c8-5 14 5 22 0s14-5 22 0 14 5 28 0')], ketchup: [6, v('kp', 5, 'M-36-3c8-5 14 5 22 0s14-5 22 0 14 5 28 0')], sonka: [10, p('rh', 'M-46-5c10-8 18 0 30-4s20 3 30-1 22-1 32 4c-8 6-18 0-28 4S-6-5-18-1-38 0-46-5z') + v('kr', 2, 'M-34-5c10-4 18 1 28-2s20 2 32-1')], reszelt: [13, rak(['trappista/reszelt'], 90, 13)], cheddar: [13, rak(['cheddar/reszelt'], 90, 13)],
  kentszelet: [18, te('rsa', -48, -15, 96, 15, 6) + te('rsf', -46, -15, 92, 9, 4.5) + p('rv', 'M-45-14c4-6 20-3 32-4s34-2 58 3l-2 4h-86z')], tortilla: [9, p('rsa', 'M-52-4c0-5 24-5 52-5s52 0 52 5S28 0 0 0-52 0-52-4z') + p('rsf', 'M-52-5c0-4 24-4 52-4s52 0 52 4-24 3-52 3-52 1-52-3z')], paprikaskukorica: [13, rak(['paprika/kocka', 'kukorica/szem'], 90, 13)],
  kifli: [22, p('rs', 'M-66-8c-2-9 8-14 20-14h92c12 0 22 5 20 14C64 0 48 0 0 0S-64 0-66-8z') + p('rsa', 'M-66-8c6 4 30 4 66 4s60 0 66-4C64 0 48 0 0 0S-64 0-66-8z') + te('rsf', -54, -21, 108, 5, 2.5)], virsli: [15, te('rh', -62, -15, 124, 14, 7) + te('rha', -56, -5, 112, 4, 2) + v('kr', 2.5, 'M-46-10h34')], sulthagyma: [11, rak(['hagyma/gyuru!'], 100, 12, { alj: 0 })],
};
const pohar = (c) => `<path class="${c}" d="M-13-34h26L10-2h-20z"/>` + p('uveg2', 'M-15-46h30l-4 46h-22z') + v('kv', 2.2, 'M-15-46l4 46h22l4-46');
const csillagos = () => te('rv', -31, -52, 62, 52, 3) + te('rc', -26, -47, 52, 42, 1) + p('rsf', 'M8-40a14 14 0 1 0 10 22A12 12 0 0 1 8-40z') + [[-16, -36], [-20, -16], [18, -38], [-8, -14]].map(([x, y]) => el('rv', x, y, 1.5)).join('') + te('rv', -36, -5, 72, 6, 2);
const kancso = (tele) => p('uveg2', 'M-20-52h40l-4 48c0 2-2 4-4 4h-24c-2 0-4-2-4-4z') + `<path class="vz" opacity=".85" d="M${-20 + 4 * (1 - tele)}${-48 * tele}h${40 - 8 * (1 - tele)}L16-4c0 2-2 4-4 4h-24c-2 0-4-2-4-4z"/>` + v('kv', 2.5, 'M-20-52h40l-4 48c0 2-2 4-4 4h-24c-2 0-4-2-4-4zM20-44c14-2 14 24-2 24');
// Csíkos konyharuha a tálon. dagad: alatta megkelt a tészta, különben a peremen fekszik.
const kendo = (dagad) => { const c = dagad ? -112 : -75, t = dagad ? -94 : -70, sarok = (d) => `M${d - 74}-${48 + d * 0.5}Q${-34 + d * 0.3}-${36 + d} 4-${12 + d * 1.2}Q42-${36 + d} ${74 - d}-${48 + d * 0.5}`; return mz('lepel', p('rr', `M-75-47L-70-62C-54 ${c} 54 ${c} 70-62L75-47Q42-35 4-11-34-35-75-47z`) + p('rra', `M30 ${t}C54 ${dagad ? -88 : -68} 64-72 70-62L75-47Q42-35 4-11C30-34 44-66 30 ${t}z`) + v('kv', 3, sarok(7)) + v('kv', 1.8, sarok(12)) + v('kv', 2.4, dagad ? 'M-50-76C-30-96 26-98 44-84' : 'M-48-65C-24-70 24-70 48-65')); };
const egyutt = (f, W, mag, b) => ({ b, bal: Math.max(W[0], f.bal), jobb: Math.max(W[1], f.jobb), mag: Math.max(mag, f.mag) });
// A keverő két fele közé kerül az étel elejének és hátuljának: így merül bele
const kozte = (r, sz, y) => { const k = Math.ceil(r.db.length * 0.62); return O(0, y, r.alja + r.db.slice(0, k).join('')) + sz + O(0, y, r.db.slice(k).join('')); };

/* ---------- Állomások: a lépés képe ezekből áll össze balról jobbra ---------- */
// Minden állomás a saját kiterjedését is megadja balra, jobbra és fölfelé a nullponttól
const felirat = (x, y, t) => `<text class="felirat_" x="${x}" y="${y}" style="font-size:${(14 * BETU).toFixed(1)}px">${t}</text>`;
// Egy kisebb egész krumpli és a nagyobb két fele, a vágott lapjukkal fölfelé
const krumplik = () => O(-24, -12, S(0.62, KAMRA.hamozottkrumpli[2])) + [[19, -14, 14], [-4, 0, -10]].map(([x, y, f]) => O(x, y, p('rsa', 'M-21-12C-20 4 20 4 21-12z') + el('rsf', 0, -12, 21, 8) + el('rs', 0, -12, 15, 5), f)).join('');
const haromnegyed = () => p('rsa', 'M-50-16A50 12 0 0 0 35-7v6A50 12 0 0 1-50-10z') + p('rs', 'M0-16l35 9v6L0-10z') + p('rsf', 'M0-16l35-9A50 12 0 1 0 35-7z') + v('ksa', 2.5, 'M-35-25L0-16-35-7');
const jeg = (x, y) => O(x, y, [0, 60, 120].map((f) => O(0, 0, v('kvz', 2, 'M0-14V14M-4-10l4 4 4-4M-4 10l4-4 4 4'), f)).join(''));
const kiszed = (mit) => O(6, -85, O(0, 0, S(0.88, szurokanal()), 36) + O(2, -8, rak([mit], 38, 15)));
const felfele = (y) => v('kv', 3, `M-30 ${y}v-11m-5 5l5-5 5 5M30 ${y}v-11m-5 5l5-5 5 5`);
const ALLOMAS = {
  bogre: () => ({ mag: 58, bal: 30, jobb: 42, b: v('kv', 6, 'M19-40C46-49 46-9 19-13') + te('rv', -24, -48, 48, 48, 6) + el('rva', 0, -47, 24, 6) + el('vz', 0, -46, 21, 4) + v('kr', 3, 'M-23-31q23 6 46 0') }),
  // A félretett adag külön kanálon, a tej kis pohárban
  felre: (A, { mit, db }) => { const tej = mit === 'tej', t = tej ? 'pár kanál tej' : db + ' kanál liszt', w = 51 * BETU; return { mag: 108, bal: w, jobb: w, b: felirat(0, -91, tej ? 'a mázhoz' : 'félre') + felirat(0, -70, t) + (tej ? O(-5, 0, pohar('rv') + O(6, -27, S(0.72, kanal(el('rv', 0, 0, 12, 4))))) : Array.from({ length: db }, (_, i) => O(-16, -10 - 22 * i, kanal(p('rv', 'M-13 0Q0-17 13 0z')))).join('')) }; },
  kinyom: (A, { mit }) => { const c = mit === 'zsemle' ? 'rv' : 'rsf'; return { mag: 112, bal: 60, jobb: 60, b: S(0.72, tal(el(c, 0, -58, 60, 8))) + mz('csepp', [-12, 1, 13].map((x, i) => el(c, x, -62 + (i % 2) * 7, 2.4, 5)).join('')) + O(0, -73, rak([mit === 'zsemle' ? 'zsemle/morzsa' : mit], 51, 36)) + [-1, 1].map((d) => ivnyil(d * 56, -90, d * 30, -90, 0)).join('') }; },
  fagyott: () => ({ mag: 94, bal: 53, jobb: 53, b: [[-23, 0], [22, 0], [0, -29]].map(([x, y]) => O(x, y, te('rza', -21, -25, 36, 25, 3) + p('rz', 'M-21-25l8-7h36l-8 7zM15-25l8-7v25l-8 7z') + v('kvz', 3, 'M-19-24h32l7-6M-14-19v3M5-22v5') + pottyol([[-14, -9], [-4, -15], [6, -5]], ['rz', 'rzf']))).join('') + jeg(0, -79) }),
  felrehuz: (A, { darab }) => ({ mag: 130, bal: 64, jobb: 106, b: LANG(1) + O(0, -22, serpenyo(O(-29, -21, rak(darab, 56, 32, { a: 4 })) + O(27, -21, el('rv', 0, -6, 24, 6, ' opacity=".55"'))) + ivnyil(-5, -63, -49, -63, -6) + esik(O(27, -53, KAMRA.tojasut[2]))) }),
  hamoz: () => ({ mag: 118, bal: 56, jobb: 56, b: p('rna', 'M-3-9L-5 0H5L6-9z') + p('rsf', 'M-14-46C-15-76-11-100 3-112C15-104 18-78 14-46z') + v('rv', 3, 'M-7-54Q-9-80 1-100') + p('rsa', 'M-15-52C-18-30-12-14-4-6L7-5C15-16 19-32 15-52z') + p('rs', 'M-15-52C-18-30-12-14-4-6L2-5C4-20 4-36 2-52z') + p('rs', 'M-13-56C-32-70-52-56-52-24C-43-38-30-42-14-36z') + p('rsa', 'M13-56C32-70 52-56 52-24C43-38 30-42 14-36z') + v('ksf', 3, 'M-17-54Q-38-62-47-38M17-54Q38-62 47-38') + p('rs', 'M-9-54C-12-38-8-26 1-18C9-28 11-40 9-54z') + v('ksf', 2.5, 'M-4-50Q-5-36 1-27') + pottyol([[-9, -24], [-5, -14], [8, -22], [9, -36]], ['rnb', 'rna']) }),
  // A villa már kijött, a fogai tiszták
  probal: (A, { mit }) => ({ mag: 164, bal: 55, jobb: 55, b: (mit === 'banankenyer' ? S(0.84, cipo()) : tepsi(102, p('rnb', 'M-43-10V-32Q0-42 43-32V-10z'))) + O(-5, -60, S(0.88, SZERSZAM.villa())) + ivnyil(20, -62, 20, -100, 0) + felirat(0, -150, 'száraz') }),
  // Deszkán felvágva: hátul az egész, elöl a darabok, a kés mellettük
  vag: (A, { mit, egesz = [], kicsi }) => { const n = mit.length, nev = (s, i) => egesz[i] || s.replace('!', '').split('/')[0], nagy = (s, i, m, mw) => { const [w, h] = meret(A, nev(s, i)), k = Math.min(1, m / h, mw / w); return [w * k, h * k]; }, k = (x, y, m, f) => O(x, y, S(m, mz('kes', kes())), f);
    if (n === 1 && kicsi) { const [ew, eh] = nagy(mit[0], 0, 44, 42); return { mag: 60, bal: 62, jobb: 88, b: deszka(124) + folt(-35, -20, ew * 0.46) + dob(A, nev(mit[0], 0), -35, -19, ew + 1, eh) + O(12, -13, rak(mit, 56, 22)) + k(33, -13, 0.6, -34) }; }
    if (n === 1) { const [ew, eh] = nagy(mit[0], 0, 48, 54); return { mag: 68, bal: 78, jobb: 112, b: deszka(156) + folt(-46, -19, ew * 0.46) + dob(A, nev(mit[0], 0), -46, -18, ew + 1, eh) + O(16, -14, rak(mit, 70, 26)) + k(44, -14, 0.72, -34) }; }
    const o = n > 2 ? 60 : 66, w = 26 + n * o; return { mag: 66, bal: w / 2, jobb: n > 2 ? w / 2 : w / 2 + 46, b: deszka(w) + mit.map((s, i) => { const x = (i - (n - 1) / 2) * o, [ew, eh] = nagy(s, i, 38, 46); return folt(x - 6, -24, ew * 0.45) + dob(A, nev(s, i), x - 6, -23, ew + 1, eh); }).join('') + mit.map((s, i) => O((i - (n - 1) / 2) * o + 3, -13, rak([s], o - 12, 17))).join('') + (n > 2 ? '' : k(w / 2 - 14, -13, 0.6, -36)) }; },
  reszel: (A, { mit }) => ({ mag: 112, bal: 76, jobb: 76, b: deszka(152) + O(-12, -18, reszelo()) + O(26, -56, mz('reszel', dob(A, mit, 0, 24, 54, 42, 18))) + O(-10, -13, rak([mit + '/reszelt'], 94, 24)) }),
  labas: (A, o) => { const l = o.le ? 0 : o.tuz ?? 1, y = o.le ? -37 : -22, d = o.darab || [], sz = o.sz || 46, h = o.h || 30, le = o.alap ? -8 - sz : o.feles ? -46 : o.egesz ? -44 : d.length ? -7 - h : -10, f = felett(A, { ...o, fenek: -8, R: 22 }, -80, 40, le + 2), r = o.alap ? (o.uszik ? rakas(d, 88, 17, { a: 12, alj: 0 }) : rakas(d, 88, sz - 1, { a: 12, s: o.s || 0.66, alj: 0 })) : rakas(d, 92, h, { a: 6 }), ures = !f.elo && !o.fedo;
    const b = LANG(l) + (o.le ? felfele(-24) : '') + O(0, y, labas((o.zsir ? szaft('rs', 7) + hullam(7) : o.alap ? szaft(o.alap, sz) : '') + kozte(r, f.sz, o.uszik ? 2 - sz : -7) + (o.feles ? O(0, -12, krumplik()) : o.egesz ? O(0, o.uszik ? 2 - sz : o.alul ? -20 : -11, egeszben(A, o.egesz, 86, o.alap ? sz - (o.alul ? 14 : 10) : 46)) : '') + (o.alul ? O(0, -10, egeszben(A, o.alul, 86, 20)) : '') + (o.alap ? szaft(o.alap, sz - (o.uszik && !o.egesz ? 14 : 5), ` opacity="${o.egesz ? 0.32 : 0.24}"`) + hullam(sz) : '') + (o.bub ? buborek(sz, o.bub) : '') + (o.hab ? [-34, -22, -10, 2].map((x, i) => el(i % 2 ? 'rva' : 'rv', x, -sz - 9 - (i % 2) * 2, 8, 4.5)).join('') : '') + (o.szaggato ? mz('hull', [-32, -10, 12, 32].map((x, i) => O(x, -66 + (i % 2) * 9, FORMA.nokedli(['rsf', 'rs']))).join('')) : '') + f.hat + (o.hab ? O(20, -sz - 8, mz('kever', v('kac', 4.5, 'M6-1L34-78') + p('ac', 'M-18-6h32c-1 11-31 11-32 0z') + el('aca', -2, -6, 16, 4) + el('rv', -7, -9, 7, 4) + el('rv', 3, -10, 7, 4.500) + pottyok([[-9, -1], [-2, 0], [5, -1]], 1.3))) : '')) + f.elo + (o.jeges ? jeg(16, -142) : '') + (o.zsir ? kiszed(o.zsir) : '') + (o.szaggato ? te('ac', -70, -89, 148, 8, 2) + te('aca', 34, -89, 44, 8, 2) + mz('gordul2', p('rsf', 'M-22-114c2-10 38-10 40 0z') + te('rv', -26, -115, 48, 27, 3) + te('rva', 12, -115, 10, 27, 3)) : '') + (o.fedo ? O(0, -79, mz('fedo', fedo())) + O(42, -110, S(0.8, goz())) : '') + (o.goz && ures ? O(o.kever ? -20 : 0, -86, goz()) : ''));
    return egyutt({ ...f, mag: f.mag - y }, [84, 84], (o.zsir ? 140 : o.fedo ? 138 : o.szaggato ? 124 : o.hab ? sz + 92 : o.goz && ures ? 120 : 82) - y, b); },
  serp: (A, o) => { const y = o.le ? -37 : -22, d = o.darab || [], e = o.egesz, h = o.h || (o.fedo ? 13 : 25), le = d.length ? -20 - h : e ? -38 : -26, f = felett(A, o, Math.min(-40, le - 6), 50, d.length ? iv(108, h - 5, -20) : -25), ures = !f.elo && !o.fordit && !o.fedo;
    const b = LANG(o.le ? 0 : o.tuz ?? 1) + (o.le ? felfele(-24) : '') + O(0, y, serpenyo((o.zsir ? el('rs', 0, -25, 45, 4) + el('rsf', -18, -26, 13, 1.5) : o.bo ? el('rs', 0, -27, 58, 7) : o.alap ? el(o.alap, 0, -25, 56, 6) : o.bub ? el('rsa', 0, -25, 55, 5.500) : '') + (o.negyed ? O(0, -21, haromnegyed()) : e ? O(0, -21, egeszben(A, e, 108, o.m || 28)) : '') + (o.bo ? p('rsa', 'M-56-26Q0-31 56-26V-18H-56z') + v('ksf', 2, 'M-50-25h13m6 0h8M8-25h19m11 0h8') : '') + kozte(o.alap ? rakas(d, 104, h, { alj: o.suru ? 1 : 0, s: 0.8 }) : rakas(d, 106, h), f.sz, -20) + f.hat) + f.elo + (o.zsir ? O(0, 40, kiszed(o.zsir)) : '') + (o.olaj ? dob(A, 'olaj', -88, 22, 38, 72) : '') + (o.bub ? mz('bub', [[-48, -35], [-41, -43], [46, -36], [40, -45]].map(([a, c], i) => el('kv1', a, c, 2 + (i % 2))).join('')) : '') + (o.fordit ? O(0, -78, mz('fordul', dob(A, o.fordit, 0, 10, o.fordit === 'fasirt!' && o.bo ? 48 : 74, 30, -14))) + FORDUL : '') + (o.fedo ? O(0, -27, mz('fedo', uvegfedo())) + O(34, -56, S(0.8, goz())) : '') + (o.goz && (ures || o.atforro) ? O(o.atforro ? -40 : o.kever ? -22 : 0, le - 5, o.atforro ? S(0.55, goz()) : goz()) : ''));
    return egyutt({ ...f, mag: f.mag - y }, [o.olaj ? 108 : 64, 106], (o.zsir ? 100 : o.fedo ? 86 : o.fordit ? 116 : o.goz && (ures || o.atforro) ? 38 - le : -le) - y, b); },
  tal: (A, o) => { const m = o.kicsi ? 0.66 : 1, d = o.darab || [], h = o.h || (o.alap ? 15 : 30), le = o.domb ? -96 : o.egesz ? -80 : d.length ? -52 - h : -58, f = felett(A, { ...o, fenek: -40 }, (Math.min(-70, le - 6)) * m, (o.domb ? 42 : 54) * m, o.domb ? iv(120, 38, -54) : d.length && !o.alap ? (x) => iv(114, h - 5, -52)(x / m) * m : -58 * m), vissza = (x) => (m === 1 || !x ? x : S(+(1 / m).toFixed(3), x)), ala = o.alap ? el(o.alap, 0, -58, 61, 8.5) : '', c = o.alap;
    const arny = { rsf: 'rs', rh: 'rha', rp: 'rpa', rn: 'rna', rs: 'rsa', rv: 'rva', vz: 'rv', rz: 'rza', rzf: 'rz', rr: 'rra', rna: 'rnb', rnb: 'rk' }[c];
    const b = S(m, tal((o.domb ? p(c, 'M-58-56c4-28 28-42 58-42s54 14 58 42c-20 10-96 10-116 0z') + p(arny, 'M20-96c24 5 36 20 38 40-9 4-18 6-34 7 10-16 10-34-4-47z') : ala) + (o.egesz ? O(0, -54, egeszben(A, o.egesz, 112, 40)) : '') + (o.domb ? O(0, -54, rak(d, 96, 38, { alj: 0, s: 0.4 })) + f.sz : kozte(o.alap ? rakas(d, 108, h, { alj: 0, s: 0.8 }) : rakas(d, 114, h), vissza(f.sz), -52)) + (o.alap && o.kever && !o.domb && !d.length ? p(c, 'M-61-55A61 6 0 0 0 61-55C40-51-40-51-61-55z') + v('k' + arny.slice(1), 1.8, 'M-26-57c14-4 40-4 54 0M-38-61c10-3 24-4 38-4') : '') + vissza(f.hat))) + f.elo;
    return egyutt(f, [68 * m, 68 * m], -le * m, b); },
  // Beáztatva: a felszín alatt is látszik, ami benne van
  aztat: (A, { mit, alap = 'vz', db = 1 }) => ({ mag: 62, bal: 52, jobb: 52, b: `<path class="${alap}" opacity=".85" d="M-44-36h88l-8 32c0 2-2 4-5 4h-62c-3 0-5-2-5-4z"/>` + O(0, -5, esik(mit.includes('/') ? rak([mit], 74, 20, { a: 5 }) : egeszben(A, Array(db).fill(mit), 78, 48))) + `<path class="${alap}" opacity=".5" d="M-44-36h88l-8 32c0 2-2 4-5 4h-62c-3 0-5-2-5-4z"/>` + v('kv', 2, 'M-42-36h84', ' opacity=".7"') + v('kv', 2.5, 'M-48-48l10 44c.500 2.500 2 4 5 4h66c3 0 4.500-1.500 5-4l10-44') }),
  // Szűrő a felfogó tál fölött, a tálba csöpög
  szuro: (A, o) => { const a = 54, f = felett(A, o, -92, 50, -80), b = S(0.7, tal(el(o.ala || 'vz', 0, -57, 58, 7))) + O(0, -a, mz('csepp', [-20, -7, 7, 20].map((x, i) => te(o.ala || 'vz', x - 1.7, 1 + (i % 2) * 4, 3.4, 8, 1.7)).join('')) + v('kaca', 4.5, 'M-58-51c-14-2-14 12 0 11M58-51c14-2 14 12 0 11') + el('acs', 0, -54, 60, 8) + (o.feles ? O(0, -46, krumplik()) : o.egesz ? O(0, -47, egeszben(A, o.egesz, 104, 44)) : O(0, -48, rak(o.darab, 104, 28))) + (o.csap ? `<g class="mz-sugar">${te('vz', -4, -112, 8, 40, 4)}</g>` + el('vz', 0, -73, 16, 3.5) : '') + p('ac', 'M-60-54A60 8 0 0 0 60-54C58-26 40-6 18 0h-36C-40-6-58-26-60-54z') + p('aca', 'M60-54C58-26 40-6 18 0H0c22-8 36-26 38-48 13-1.500 22-3.500 22-6z') + [0, 1, 2].map((s) => [...Array(7 - s * 2)].map((_, i) => el('acs', (i - 3 + s) * 13, -36 + s * 11, 2.6, 2.1)).join('')).join('') + v('kv', 2.2, 'M-60-54A60 8 0 0 0 60-54') + (o.csap ? te('ac', -8, -460, 16, 340) + te('aca', 2, -460, 6, 340) + te('ac', 6, -139, 15, 5, 2.5) + te('rp', 18, -143, 5, 13, 2.5) + te('ac', -11, -124, 22, 7, 3) + te('aca', -6, -117, 12, 6, 1) : '') + (o.felteteles ? ['ha nagyon', 'savanyú'].map((t, i) => `<text class="felirat_" x="78" y="${-114 + i * 21}" style="font-size:${(17 * BETU).toFixed(1)}px">${t}</text>`).join('') : '') + f.elo); return egyutt({ ...f, mag: f.mag + a }, [74, o.felteteles ? 78 + 40 * BETU : 74], a + (o.csap ? 122 : 82), b); },
  tepsi: (A, o) => { const w = o.w || 180, d = o.darab || [], e = o.egesz, h = o.h || 24, k = o.kore, le = e ? -16 - Math.max(...e.map((n) => Math.min(meret(A, n)[1], o.m || 56))) : d.length ? -14 - h : -20, f = felett(A, o, le - 8, w / 2 - 18, o.viz ? -21 : le + 5), dx = o.viz ? 21 - w / 2 : 0;
    if (dx) { f.hat = O(dx, 0, f.hat); f.elo = O(dx, 0, f.elo); f.bal -= dx; f.jobb = 0; }
    const b = tepsi(w, (o.tolt ? p(o.tolt, `M${16 - w / 2}-25h${w - 32}l7 13H${9 - w / 2}z`) : '') + (o.viz ? p('vz', `M${13 - w / 2}-23h${w - 26}l6 11H${7 - w / 2}z`) : '') + (k ? O(0, -18, rak(k, w - 26, 26, { a: 5 })) : '') + (o.csoport ? csoport(A, o.csoport, w - 20, -14, 44) : '') + O(0, -14, rak(d, w - 24, h, { a: 4 })) + (e ? O(0, d.length ? -20 : -15, e.map((n, i) => dob(A, n, (i - (e.length - 1) / 2) * ((w - 34) / e.length), 0, (w - 34) / e.length, o.m || 56)).join('')) : '') + (k ? O(-w / 2 + 26, -12, rak(k, 34, 16)) + O(w / 2 - 26, -12, rak(k, 34, 16)) : '') + (o.folia ? O(0, -4, folia(w, 46)) : '') + f.hat, o.papir) + f.elo + (o.ketszer ? felirat(36, -106, '2×') : '');
    return { ...egyutt(f, [w / 2 + 8, w / 2 + 8], -le, b), szabad: o.viz ? -le + 4 : 0 }; },
  suto: (A, o) => { const tele = o.darab || o.egesz || o.folia || o.csoport || o.tepsi || o.pizza || o.pite || o.tolt, l = o.egesz || [], alatt = o.kore, w = 126, benne = (o.tolt ? p(o.tolt, 'M-52-13v-10c4-8 100-8 104 0v10z') + v('kna', 2.5, 'M-34-24h12M-6-26h14M22-24h12') : '') + (o.kore ? O(0, -15, rak(o.kore, 106, 22, { a: 5 })) : '') + (o.darab ? O(0, -13, rak(o.darab, 106, 22, { a: 4 })) : '') + (o.csoport ? (o.racs ? dob(A, o.csoport[0], -34, 0, 54, 44) + O(32, 0, tepsi(62, O(0, -13, rak([o.csoport[1]], 46, 20)))) : csoport(A, o.csoport, 106, -13, 40)) : '') + (o.egesz ? O(0, o.racs ? 0 : -14, egeszben(A, l, alatt ? 84 : 104, 44)) : '') + (alatt ? O(-44, -11, rak(o.kore, 26, 13)) + O(44, -11, rak(o.kore, 26, 13)) : '') + (o.folia ? O(0, -6, folia(108, 40)) : '') + (o.pizza ? O(0, -11, pizzalap(106, 6, 1)) : '');
    const m = o.m || 1; return { mag: 160 * m, bal: 94 * m, jobb: 94 * m, b: S(m, suto(o.fok ?? '', O(0, -30, o.rakott ? S(0.96, rakottkesz(o.rakott)) : o.pite ? pite(112) : o.forma ? S(0.9, kenyerforma('', p('rna', 'M-56-42C-58-66-30-70 0-70s58 4 56 28z') + p('rnb', 'M26-68c24 4 32 12 30 26H40c2-10-4-20-14-26z') + v('ks', 4, 'M-32-57c10-5 20 1 31-3s18 2 32-2'))) : o.racs ? benne : tele ? tepsi(w, benne, o.papir) : ''))) }; },
  reteg: (A, { l, kep }) => { const h = Math.min(126, l.length * 24), m = h / l.length; return { mag: h + 18, bal: 146, jobb: 146, b: retegtal(l, 190, h) + kep.map((n, i) => { if (!n) return ''; const y = -5 - (i + 0.5) * m, d = i % 2 ? 1 : -1; return v('kv', 1.8, `M${d * 90} ${y}h${d * 13}`, ' stroke-dasharray="1 5"') + O(d * 125, Math.min(-1, y + 14), n.includes('/') ? rak([n], 40, 25) : dob(A, n, 0, 0, 40, 32)); }).join('') }; },
  // Sütés közben egyszer megfordítani: a darab a levegőben, fölötte a nyíl
  fordits: (A, { mit }) => ({ mag: 126, bal: 60, jobb: 60, b: O(0, 4, mz('fordul', dob(A, mit, 0, -34, 80, 52, -12)) + FORDUL), lebeg: 1 }),
  huto: (A, { mit = [], teszta }) => ({ mag: 157, bal: 82, jobb: 46, b: huto(O(-3, -43, teszta ? el('rva', 0, -2, 26, 3) + p('rsf', 'M-20-2c-3-13 8-21 20-21S23-15 20-2z') + p('rs', 'M8-21C18-18 23-11 20-2H8c4-6 4-13 0-19z') : egeszben(A, mit, 56, 28))) }),
  ora: (A, { perc, felirat, sor2 }) => { // kicsinyített képen a felirat nő, és lejjebb kerül, hogy ne érjen az órához
    if (!sor2 && (felirat || '').length > 12) { const k = felirat.indexOf(' '); sor2 = felirat.slice(k + 1); felirat = felirat.slice(0, k); }
    const f = felirat || '', w = Math.max(62, f.length * 8.2 * BETU, (sor2 || '').length * 7.8 * BETU), sor = (y, t) => `<text class="felirat_" x="0" y="${y}"${BETU > 1 ? ` style="font-size:${(14 * BETU).toFixed(1)}px"` : ''}>${t}</text>`, le = Math.round((BETU - 1) * 14); let b = ora(perc);
    if (f) b = b.replace(/<text[\s\S]*<\/text>/, sor(45 + le, f)); return { mag: 124 + le, ora: sor2 ? 60 : 50, bal: w / 2, jobb: w / 2, b: O(0, (sor2 ? -88 : -78) - le, b + (sor2 ? sor(62 + 2 * le, sor2) : '')), lebeg: 1 };
  },
  este: () => ({ mag: 120, bal: 44, jobb: 44, b: O(0, -62, csillagos()) + '<text class="felirat_" x="0" y="-38">előző este</text>', lebeg: 1 }),
  // A pulton: mindegyik a saját méretében. A feliratos üveg cédulája alatta van.
  aru: (A, { l, goz: g, m = 1 }) => { const M = l.map((n) => { const [w, h] = meret(A, n), k = Math.min(1, 78 / w) * m, c = ['ecet', 'torma', 'sutopor'].includes(n) ? cw(n) : 0; return [w * k, h * k, Math.max(w * k, c) + 8]; }), W = M.reduce((a, x) => a + x[2], 0), mag = Math.max(...M.map((x) => x[1])); let x = -W / 2; return { mag: g ? mag + 36 : mag, bal: W / 2, jobb: W / 2, b: l.map((n, i) => { x += M[i][2]; const cx = x - M[i][2] / 2; return dob(A, n, cx, 0, M[i][0] + 0.1, M[i][1]) + (['ecet', 'torma', 'sutopor'].includes(n) ? cedula(cx, -16, n) : ''); }).join('') + (g ? O(0, -mag - 3, goz()) : '') }; },
  viz: (A, { felirat }) => ({ mag: felirat ? 92 : 66, bal: 28, jobb: 42, b: S(1.25, kancso(0.7)) + (felirat ? `<text class="felirat_" x="0" y="-74">${felirat}</text>` : '') }),
  // Egy rész rizs, két rész víz: ugyanaz a pohár háromszor
  arany: (A, { so }) => ({ mag: so ? 156 : 106, bal: 92, jobb: 88, b: [[-54, 0], [12, 1], [52, 1]].map(([x, vz]) => O(x, 0, p('uveg2', 'M-17-44h34L13 0h-26z') + (vz ? p('vz', 'M-15.500-34h31L13 0h-26z') : p('rva', 'M-15.500-34h31L13 0h-26z') + O(0, -1, rak(['rizs/szemcse'], 27, 33, { a: 12, alj: 0 }))) + v('kv', 2.4, 'M-17-44l4 44h26l4-44'))).join('') + '<text class="felirat_" x="-54" y="-54">1 rész rizs</text><text class="felirat_" x="32" y="-54">2 rész víz</text>' + O(32, -72, goz()) + (so ? O(-54, -76, szoro('so')) + cedula(-54, -137, 'so') : '') }),
  szorok: (A, { l }) => { const sz = l.map((n) => Math.max(32, cw(n)) + 8), W = sz.reduce((a, b) => a + b, 0); let x = -W / 2; return { mag: 52 + 10 + 10 * BETU + 2, polc: W, bal: W / 2, jobb: W / 2, b: l.map((n, i) => { x += sz[i]; const cx = Math.round(x - sz[i] / 2); return O(cx, 0, S(1.15, n === 'sutopor' ? KAMRA[n][2] : szoro(n))) + cedula(cx, -56 - 9 * BETU, n); }).join('') }; },
  tanyer: (A, o) => { const w = o.w || 168, d = o.darab || [], h = o.h || 30, e = o.egesz, le = e ? -12 - (o.m || 46) : o.csoport ? -44 : -9 - h - (o.ra || []).length * h * 0.2, f = felett(A, o, le - 8, w * 0.32, le + 7); return egyutt(f, [w / 2, w / 2], -le, el(o.tocsa ? 'acs' : 'rva', 0, -7, w / 2, 8) + el(o.tocsa ? 'aca' : 'rv', 0, -11, w / 2, 9) + el('rva', 0, -11, w * 0.38, 5.5) + el('rv', 0, -10, w * 0.37, 4.6) + (o.papir ? ((d) => p('rv', d) + `<path class="ko kva" stroke-width="1.8" d="${d}"/>` + v('kp', 1.6, `M${-w * 0.36}-9L${-w * 0.2}-23M${w * 0.36}-9L${w * 0.2}-23`, ' stroke-dasharray="3 3.500"'))(`M${-w * 0.45}-5L${-w * 0.26}-25H${w * 0.26}L${w * 0.45}-5L${w * 0.3}-1L${w * 0.14}-4L0-1L${-w * 0.14}-4L${-w * 0.3}-1z`) : '') + O(0, -9, rak(d, w * 0.68, h)) + (o.tocsa ? el(o.tocsa, 0, -12, w * 0.42, o.fozelek ? 11 : 5.5) : '') + (e ? O(0, o.papir ? -13 : -11, e.map((n, i) => dob(A, n, (i - (e.length - 1) / 2) * ((w * (o.papir ? 0.62 : 0.8)) / e.length), 0, (w * (o.papir ? 0.62 : 0.8)) / e.length, o.m || 46)).join('')) : '') + (o.martas ? [-w / 5, w / 5].map((x) => O(x, -25, ontet('rr', 'rra', 58, 12))).join('') : '') + (o.tocsa ? [-0.33, -0.2, -0.02, 0.17, 0.32].map((x, i) => el(o.tocsa, x * w, -8.5 + (i % 2), w * 0.1, 3.6)).join('') : '') + (o.csoport ? csoport(A, o.csoport, w * 0.8, -9, 40, o.feles) : '') + (o.ra ? rajta(o.ra, w * 0.62, -9, h) : '') + f.hat + f.elo); },
  halom: (A, { mit, db = 4, ra }) => { const vastag = mit === 'kispalacsinta', w = vastag ? 82 : 104, d = vastag ? 11 : 3.6; return { mag: 42 + db * d, bal: 74, jobb: 74, b: el('rva', 0, -7, 74, 8) + el('rv', 0, -11, 74, 9) + [...Array(db)].map((_, i) => dob(A, mit, 0, -8 - i * d, w, 40)).join('') + (ra ? O(0, -17 - db * d, rak(ra, 58, 15, { alj: 0 })) : '') }; },
  kenyer: (A, o) => ({ mag: 98, bal: 65, jobb: o.ken ? 90 : 58, b: O(-4, 0, S(1.25, kenyerlap(o.pirit ? 'rs' : 'rsf') + (o.ken ? p(o.ken, 'M-31-14c-2-8 1-18-2-28-6-10 0-22 12-23 14-2 30 2 42-1 16 0 18 16 10 23-4 6 0 16-2 24-3 6-14 3-24 4s-32 6-36 1z') : '') + (o.darab ? O(0, -14, rak(o.darab, 58, 48, { a: 8, alj: 0, s: 0.55 })) : ''))) + (o.ken ? mz('ken', O(20, -40, S(0.62, O(0, 0, TUKOR(-1, p('ac', 'M-78-12h70c8 0 10 12 0 12h-70z') + p('rc', 'M-78-13h-36c-8 0-8 14 0 14h36z')))), -24)) : '') }),
  // Rétegek alulról fölfelé, kicsit széthúzva, hogy látszódjon a sorrend
  torony: (A, { l, w = 104 }) => { let y = 0; const r = Math.min(6, (158 - l.reduce((a, n) => a + RETEG[n][0], 0)) / l.length); return { mag: l.reduce((a, n) => a + RETEG[n][0] + r, 0) + 4, bal: w / 2, jobb: w / 2, b: l.map((n, i) => { const b = esik(O(0, Math.round(y), RETEG[n][1]), i); y -= RETEG[n][0] + r; return b; }).join('') }; },
  formaz: (A, { mit, db = 4, kupac = 'daralt/morzsa' }) => { const sok = db > 10, s = Math.ceil(db / 2), [w0, h0] = KAMRA[mit], o = (sok ? 168 : 116) / s, k = Math.min(o * 0.96, w0), h = (h0 * k) / w0; return { mag: 60, bal: 98, jobb: 98, b: deszka(196) + (sok ? '' : folt(-66, -16, 24) + O(-66, -15, rak([kupac], 50, 34))) + [...Array(db)].map((_, i) => { const hatul = i < s, x = (sok ? -88 : -34) + ((i % s) + 0.5) * o + (hatul ? 0 : Math.min(14, o / 2)), y = hatul ? -24 : -11; return folt(x, y, k * 0.46, 2.4) + esik(dob(A, mit, x, y + 1, k, h + 1), i); }).join('') }; },
  deszkan: (A, o) => { const w = o.w || 160, m = o.m || 50, le = -16 - Math.max(...o.egesz.map((n) => { const [a, b] = KAMRA[n] || A.meret[n]; return Math.min(m, (b * (w - 30)) / o.egesz.length / a); })), f = felett(A, o, le - 6, w * 0.24, le + 5); return egyutt(f, [w / 2, o.kes ? Math.max(w / 2, o.mely ? o.kes + 82 : 112) : w / 2], o.fuszer ? 164 : o.szur ? 128 : o.kes ? 92 : -le, deszka(w) + (o.papir ? p('rv', `M${26 - w / 2}-28h${w - 52}l9 15H${17 - w / 2}z`) : '') + folt(0, -16, w * 0.3) + O(0, -15, o.feles ? krumplik() : egeszben(A, o.egesz, w - 30, m)) + (o.szur ? O(o.szur, -40, mz('villa', O(0, -40, villa(), 180)), 18) + mz('csepp', el('rsf', o.szur - 4, -32, 2.4, 3.4) + el('rsf', o.szur + 5, -27, 2, 3)) : '') + f.hat + f.elo + (o.fuszer ? O(0, -86, ALLOMAS.szorok(A, { l: o.fuszer }).b) : '') + (o.kes ? O(o.kes === 1 && !o.mely ? 26 : o.kes, le + (o.mely || 7), S(0.7, mz('kes', kes())), -22) : '')); },
  klopfol: (A, { mit }) => ({ mag: 118, bal: 80, jobb: 84, b: deszka(156) + folt(-10, -15, 44) + dob(A, mit, -10, -14, 96, 38) + O(2, -66, mz('utes', te('fa', 10, -9, 66, 9, 4) + te('faa', 10, -4, 66, 4, 2) + p('ac', 'M-16-22h28v36h-28z') + p('aca', 'M2-22h10v36H2z') + p('acs', 'M-16 14l3.500 6 3.500-6 3.500 6 3.500-6 3.500 6 3.500-6 3.500 6 3.500-6z')), -20) }),
  nyujt: () => ({ mag: 56, bal: 74, jobb: 74, b: el('rv', 0, -6, 74, 6, ' opacity=".5"') + el('rsa', 0, -9, 62, 9) + el('rsf', 0, -12, 62, 9) + O(4, -18, mz('gordul2', nyujtofa())) }),
  pizza: (A, o) => { const f = felett(A, o, -44, 44, -24); return egyutt(f, [66, 66], 44, el('rv', 0, -6, 66, 6, ' opacity=".5"') + O(0, -3, pizzalap(120, o.db ?? 4)) + f.hat + f.elo); },
  pihen: (A, { dagad }) => ({ mag: dagad ? 104 : 74, bal: 76, jobb: 76, b: tal(el('rsf', 0, -58, 61, 8.5)) + kendo(dagad) }),
  pite: () => ({ mag: 104, bal: 62, jobb: 62, b: pite(112, 1) + O(-4, -78, mz('villa', O(0, 0, villa(), 180))) }),
  // Tepsibe rétegezve, a tetejére most kerül a nyújtófáról a tészta másik fele
  terit: (A, { mit }) => ({ mag: 118, bal: 126, jobb: 182, b: melytepsi(p('rsf', 'M-110-30L-106-8C-104-5-102-4-98-4H98c4 0 6-1 8-4l4-22-8-2-6 18H-96l-6-18z') + O(0, -10, rak([mit + '/reszelt'], 188, 24, { a: 7 })), 236) + mz('lepel', p('rsa', 'M-112-36C-60-45 0-47 44-47 76-47 84-66 88-90l12 2C98-56 84-39 46-39 0-39-60-37-112-29z') + p('rsf', 'M-112-39C-60-48 0-50 44-50 76-50 84-68 88-93l12 2C98-58 84-42 46-42 0-42-60-40-112-32z')) + O(106, -86, mz('gordul', S(0.98, nyujtofa()))) }),
  // Kiterített palacsinta túrócsíkkal, mellette tányéron a feltekertek
  tolt: (A, { mit = 'turo/morzsa', batyu } = {}) => ({ mag: 62, bal: 124, jobb: 82, b: O(-62, 0, el('rva', 0, -5, 60, 6) + el('rsa', 0, -11, 56, 11) + el('rsf', 0, -13, 56, 11) + O(0, -8, rak([mit], 74, 15))) + O(40, 0, el('rva', 0, -6, 42, 6) + el('rv', 0, -9, 42, 7) + (batyu ? O(-1, -8, S(0.92, KAMRA.batyu[2])) + O(1, -28, S(0.84, KAMRA.batyu[2])) : O(-1, -8, S(0.72, tekercs(96, 'rsf', 'rsa', 'rv'))) + O(1, -20, S(0.66, tekercs(96, 'rsf', 'rsa', 'rv'))))) }),
  taco: (A, o) => { const f = felett(A, o, -92, 44, (x) => iv(116, 62, -6)(x + 24)); f.hat = O(24, 0, f.hat); f.elo = O(24, 0, f.elo); f.jobb += 24; return egyutt(f, [64, 70], 92, O(7, -6, p('rsa', 'M-56 0c0-46 22-72 56-72S56-46 56 0z')) + [...Array(17)].map((_, i) => { const t = (i + 0.5) / 17, x = -48 + 100 * t, y = -10 - 64 * Math.sin(Math.PI * t) ** 0.7, s = ['csirkemell/huscsik!', 'paradicsom/kocka', 'cheddar/reszelt', 'hagyma/kocka'][i % 4]; return O(x, y, FORMA[s.replace('!', '').split('/')[1]](szin(s)), ((i * 47) % 90) - 45); }).join('') + p('rv', 'M-36-50c10-17 34-20 52-10 4 4-2 9-8 6s-10 4-16 2-10 5-16 5-15 1-12-3z') + f.hat + p('rs', 'M-60 0c0-36 22-55 56-55S52-36 52 0z') + p('rsf', 'M-52-7C-50-33-32-48-6-50-26-42-38-28-40-7z') + [[-20, -17], [6, -28], [22, -12], [-8, -38], [34, -24]].map(([x, y]) => el('rsa', x, y, 4, 3)).join('') + f.elo); },
  negyedek: () => ({ mag: 78, bal: 92, jobb: 104, b: deszka(184) + [-60, -21, 18, 57].map((x, i) => folt(x, -14, 20) + O(x, -14 - (i % 2) * 5, S(0.78, p('rsa', 'M-26 0L4-34 26 0z') + p('rn', 'M-26 0h52l-3 5-7-2-6 4-8-4-8 4-9-3-6 3z') + p('rs', 'M-24-3L4-34 24-3z') + el('rsa', 2, -14, 3, 2) + el('rsa', -8, -8, 3, 1.8) + el('rsa', 10, -9, 2.6, 1.8)))).join('') + O(36, -36, S(0.62, mz('kes', kes())), -28) }),
  poharak: (A, { c, db = 3 }) => ({ mag: 58, bal: db * 22, jobb: db * 22, b: [...Array(db)].map((_, i) => O((i - (db - 1) / 2) * 42, 0, S(1.2, pohar(c)))).join('') }),
  papir: () => ({ mag: 84, bal: 34, jobb: 40, b: el('rva', 4, -4, 34, 5) + te('rv', -28, -76, 56, 74, 3) + te('rva', 12, -76, 16, 74, 3) + el('rva', 0, -76, 28, 7) + el('faa', 0, -76, 10, 3) + p('rv', 'M28-70h10v62l-3-3-3 3-4-3z') + v('krn', 1.6, 'M-22-20h30M-22-58h30', ' stroke-dasharray="4 4"') }),
  // Panírozás: liszt, tojás, zsemlemorzsa egymás után; duplán a tojás és a morzsa még egyszer
  panir: (A, { mit, kesz, dupla }) => ({ mag: dupla ? 104 : 68, bal: 140, jobb: 140, b: [['liszt', el('rv', 0, -12, 33, 5.5) + O(0, -13, S(0.62, dob(A, mit, 0, 0, 78, 34))) + pottyol([[-14, -21], [-4, -25], [8, -20], [16, -24], [2, -17]], ['rv'])], ['tojas', el('rsa', 0, -11.500, 33, 5.5) + el('rs', 0, -12.500, 32, 5) + O(0, -13, S(0.62, dob(A, mit, 0, 0, 78, 34))) + p('rs', 'M-26-13c2-9 8-8 10-3s7 3 9-2 9-4 11 1 8 3 12-1 9 0 10 5z')], ['morzsa', rak(['morzsa/szemcse'], 62, 12, { alj: 1 }) + O(0, -13, S(0.62, dob(A, kesz, 0, 0, 78, 34)))]].map(([n, b], i) => O((i - 1) * 94, 0, el('rra', 0, -6, 43, 6.5) + el('rr', 0, -10, 43, 7.5) + (n === 'morzsa' ? O(0, -9, b.replace('translate(0 -13)', 'translate(0 -4)')) : b) + cedula(0, -56, n))).join('') + [-1, 0].map((i) => ivnyil(i * 94 + 36, -28, i * 94 + 58, -28, -7)).join('') + (dupla ? ivnyil(84, -72, 12, -72, -14) + '<text class="felirat_" x="48" y="-90">még egyszer</text>' : '') }),
  // Tojás szétválasztása: a fehérje lecsöpög, a sárgája a másik tálba kerül
  valaszt: () => ({ mag: 122, bal: 92, jobb: 92, b: O(-47, 0, S(0.64, tal(el('rsf', 0, -57, 60, 8, ' opacity=".75"')))) + O(47, 0, S(0.64, tal(el('rsf', 0, -57, 60, 8, ' opacity=".3"') + [[-24, -58], [2, -61], [24, -57]].map(([x, y]) => el('rsa', x, y + 1.5, 13, 6.5) + el('rs', x, y, 13, 6) + el('rsf', x - 4, y - 2, 3.4, 1.4)).join('')))) + mz('csepp', p('rsf', 'M-52-82c4 0 7 0 9 0-1 8 2 12 2 18 0 7-10 7-10 0 0-6 1-10-1-18z', ' opacity=".9"')) + O(-60, -84, p('rva', 'M-17 0C-18 26 18 26 17 0l-6 4-5-5-6 5-6-5-5 5z') + el('rs', 0, -1, 11, 8) + el('rsf', -4, -4, 3, 2) + p('rv', 'M-17 0C-18 24 12 25 12 4l-1 0-5-5-6 5-6-5-5 5z'), 24) + O(-22, -98, p('rva', 'M-16 0C-17 24 17 24 16 0l-5 4-6-5-5 5-6-5-5 5z') + p('rv', 'M-16 0C-17 22 11 23 11 4l-6-5-5 5-6-5-5 5z'), -38) }),
  forma: (A, o) => { const f = felett(A, o, -62, 54, -47); return egyutt(f, [72, 72], 60, kenyerforma(o.tolt) + f.hat + f.elo); },
  rakottan: (A, { rakott, goz: g }) => ({ mag: g ? 96 : 66, bal: 78, jobb: 78, b: deszka(156) + O(0, -15, rakottkesz(rakott, 118)) + (g ? O(0, -62, goz()) : '') }),
  tor: (A, { mit }) => ({ szabad: 1, mag: 126, bal: 62, jobb: 62, b: el('rva', 0, -7, 62, 8) + el('rv', 0, -11, 62, 9) + O(0, -9, rak([mit + '/pote'], 88, 22)) + O(16, -20, mz('villa', O(0, -40, villa(), 180)), 14) }),
};

const JELENET = {
  // Állomások egymás mellett, ha kell, kicsinyítve; a '>' helyére nyíl kerül
  sor: (A, l) => { const elso = JELENET.sora(A, l), m = +/scale\(([\d.]+)/.exec(elso)[1]; if (m >= 0.92 || !/cedula|felirat_/.test(elso)) return elso; BETU = Math.min(1.25, 0.95 / m); try { return JELENET.sora(A, l); } finally { BETU = 1; } },
  sora: (A, l) => { const al = []; let nyil = 0; for (const x of l) { if (x === '>') nyil = 1; else { const a = ALLOMAS[x[0]](A, x[1] || {}), k = x[1]?.kis; if (x[1]?.cim) { const t = x[1].cim, w = t.length * 4.1 * BETU; a.mag += x[1].emel || 0; a.b += felirat(0, -a.mag - 8, t); a.mag += 26; a.bal = Math.max(a.bal, w); a.jobb = Math.max(a.jobb, w); } al.push({ ...a, ...(k && { mag: a.mag * k, bal: a.bal * k, jobb: a.jobb * k, b: S(k, a.b) }), ...(x[1]?.szabad && { szabad: x[1].szabad }), nyil }); nyil = 0; } }
    // Szűk helyen az óra faliórának, a fűszer polcra kerül az alacsony állomás fölé; ha mindkettő van, a szélesebb megy föl
    const szeles = () => al.reduce((s, a) => s + a.bal + a.jobb, 0), alacsony = () => al.findIndex((a) => (a.mag <= 70 || a.szabad) && a.bal + a.jobb > (a.szabad >= 2 ? 90 : 120)), io = al.findIndex((a) => a.ora), ala = alacsony(), polcos = al.slice(1).find((a) => a.polc); if (io > 0 && ala >= 0 && szeles() > 330 && !(polcos && polcos.polc > al[io].bal + al[io].jobb)) { const a = al[ala], [o] = al.splice(io, 1); if (a.szabad === 3) { a.b += O(0, -a.mag + 20, o.b); a.mag += 94; } else { a.b += O(ala < io ? Math.min(a.jobb, 78) - o.jobb - 14 : o.bal - a.bal, -o.ora - 4, o.b); a.mag = 110 + o.ora; } a.szabad = 0; }
    const ip = al.findIndex((a) => a.polc), alatt = alacsony(); if (ip > 0 && alatt >= 0 && szeles() > 430) { const a = al[alatt], [o] = al.splice(ip, 1), y = -a.mag - 14, x = Math.max(0, o.bal + 6 - a.bal); a.b += O(x, y, te('fa', -o.bal - 6, 0, o.polc + 12, 5, 1) + te('faa', -o.bal - 6, 5, o.polc + 12, 3, 1) + o.b); a.mag += 14 + o.mag; a.jobb = Math.max(a.jobb, x + o.jobb + 6); }
    const NY = 40, sz = al.reduce((s, a) => s + a.bal + a.jobb, 0), nyilak = al.filter((a) => a.nyil).length, koz = al.length - 1, m = Math.min(1.35, 168 / Math.max(...al.map((a) => a.mag)), 350 / (sz + nyilak * NY + (koz - nyilak) * 10)), hely = 360 / m, tobb = Math.min(26, Math.max(0, hely - sz - nyilak * NY - (koz - nyilak) * 10) / (koz + 2)); let x = (hely - sz - nyilak * NY - (koz - nyilak) * 10 - koz * tobb) / 2;
    return `<g transform="scale(${m.toFixed(3)})">${al.map((a, i) => { const k = i ? (a.nyil ? NY : 10) + tobb : 0, x0 = x; x += k + a.bal; const r = (a.lebeg ? '' : arnyek(Math.round(x), Math.round(Math.min(a.bal, a.jobb) * 0.9))) + O(Math.round(x), 0, a.b); x += a.jobb; return r + (a.nyil ? ivnyil(Math.round(x0 + k / 2 - 15), -60, Math.round(x0 + k / 2 + 14), -60, -3) : ''); }).join('')}</g>`; },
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
const tor = (s) => e(s).replace(/(\p{L}{4,})(gyökér|uborka|konzerv|burgonya|oldalas|mogyoró|hagyma|cukor|szárny|lábszár|tejszín|marhahús|paradicsom|buci|káposzta|kukorica|joghurt|margarin|kapszula|szer|karaj|tarja|sonka|desszert|gomba)$/u, '$1&shy;$2').replace(/(aktóz)(mentes)/, '$1&shy;$2');
// Az ételek nevében is csak itt törhet a szó, és csak akkor, ha egyben egy egész sorba sem fér ki (.szo)
const nevtor = (s) => e(s).replace(/(\p{L}{4,})(krém)(leves)/u, '$1&shy;$2&shy;$3').replace(/(\p{L}{4,})(főzelék|leves|pecsenye|szendvics|pörkölt|golyók|szárny|saláta|pürével|gombóc|paprikás|morzsa|kenyér|tojással|káposzta|csirkemell)/gu, '$1&shy;$2').replace(/\S*&shy;\S*/g, '<span class="szo">$&</span>');
const rajz = (A, n) => `<svg class="rajz" aria-hidden="true" viewBox="0 0 ${A.meret[n].join(' ')}" style="--w:${A.meret[n][0]};--h:${A.meret[n][1]}"><use href="#r-${n}"/></svg>`;
const gomb = (t, v, belso, { be, cl = '', cimke, tilt, nyitva } = {}) => `<button type="button" class="g ${cl}" id="${t}-${e(v)}" data-t="${t}" data-v="${e(v)}"${be === undefined ? '' : ` aria-pressed="${be}"`}${nyitva === undefined ? '' : ` aria-expanded="${nyitva}"`}${cimke ? ` aria-label="${e(cimke)}"` : ''}${tilt ? ' disabled' : ''}>${belso}</button>`;
const jelolo = (t, v, felirat, be, tilt) => `<label class="pipa"><input type="checkbox" id="${t}-${e(v)}" data-t="${t}" data-v="${e(v)}"${be ? ' checked' : ''}${tilt ? ' disabled' : ''}><span>${e(felirat)}</span></label>`;
const csoport = (nev, cl, belso) => `<div role="group" aria-label="${e(nev)}" class="${cl}">${belso}</div>`;
const nev = (A, k) => A.hozzavalok[k].nev;
// Amit a látogató írt fel, annak + jellel kezdődik az azonosítója, mögötte maga a szöveg áll. Mindig kockás papíron, tollal írva látszik.
const cetli = (x) => `<span class="rajz papirka kockas${x.length > 16 || /\S{11}/.test(x) ? ' hosszu' : ''}"><i></i>${e(x)}</span>`;
const nelkuli = (s) => (s.irt.length ? `<p class="nelkuli">+\u00a0${s.irt.length} dolog ár nélkül</p>` : '');
const termeknev = (t) => e(t[1].replace(/(\d) (?=(kg|dkg|g|ml|l|db|cm)(?!\p{L}))/gu, '$1\u00a0')); // a szám és a mértékegysége egy sorban marad
const nelkul = (A, l) => (l.length > 2 ? l.length + ' dolog' : felsorol(l.map((k) => kis(nev(A, k))))) + ' nélkül';
// Keresés: ékezet nélkül, a szavak elejére. Így a „hal” nem hozza a marhalábszárat. Ha így semmi nincs, a szó belseje is jó: „hagyma”, „liszt”.
const sima = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const szoeleje = (s, sz) => (' ' + sima(s)).includes(' ' + sz);
function talalat(A, ir) {
  const sz = sima(ir); if (!sz) return { cs: [], l: [] };
  const eleje = A.hasznalt.filter((k) => szoeleje(`${nev(A, k)} ${A.hozzavalok[k].szo || ''}`, sz)), pont = eleje.filter((k) => sima(nev(A, k)) === sz), cs = pont.length ? [] : A.csoportok.filter((c) => szoeleje(c.szo, sz)), l = [...new Set([...pont, ...eleje, ...cs.flatMap((c) => c.mit)])];
  return { cs, l: l.length ? l : A.hasznalt.filter((k) => sima(nev(A, k)).includes(sz)) };
}
// A kosár keresője minden áru közt keres, nem csak abban, ami egy ételbe kell. Előbb a név, aztán a rokon szavak, végül a polc neve; a „2 kg” és a „három” csak akkor számít, ha úgy is van találat.
const lapos = (s) => sima(s).replace(/[^a-z0-9]+/g, ' ').trim(), MERTEK = /^(\d.*|kg|dkg|deka|kilo|g|l|liter|ml|dl|db|darab|csomag|tekercs|uveg|doboz|zacsko)$/;
function polckeres(A, ir) {
  const szavak = lapos(ir).split(' ').filter(Boolean), K = Object.keys(A.hozzavalok); if (!szavak.length) return [];
  const mind = (hol, sz) => sz.every((x) => (' ' + lapos(hol)).includes(' ' + x)), rokon = (k) => [nev(A, k), A.hozzavalok[k].szo, ...A.csoportok.filter((c) => c.mit.includes(k)).map((c) => c.szo)].join(' ');
  const talal = (sz) => {
    if (!sz.length) return []; const egyben = sz.join(' '), n = K.filter((k) => mind(nev(A, k), sz)), l = [...new Set([...n.filter((k) => lapos(nev(A, k)) === egyben), ...n.filter((k) => lapos(nev(A, k)).startsWith(egyben)), ...n, ...K.filter((k) => mind(rokon(k), sz))])];
    return l.length ? l : K.filter((k) => mind(A.hozzavalok[k].polc, sz)); };
  const l = talal(szavak); if (l.length) return l; const m = talal(szavak.filter((x) => !MERTEK.test(x))); if (m.length) return m;
  return K.filter((k) => szavak.every((x) => x.length > 2 && lapos(nev(A, k)).includes(x)));
}
const ALLERGEN = ['gluten', 'laktoz', 'tejcukor', 'allerg', 'intoler', 'cukormentes', 'diabet'];
const hianyzo = (A, ir) => { const sz = sima(ir); return ALLERGEN.some((x) => sz.length > 2 && (x.startsWith(sz) || sz.startsWith(x))) ? 'Allergiára nem lehet szűrni. Nézd meg a receptet és a csomagolást.' : sz.length > 2 && Object.values(A.kamra).some((x) => szoeleje(x, sz)) ? 'Ez a kamrából kerül bele, arra nem lehet szűrni.' : 'Ilyen hozzávaló egyik receptben sincs.'; };
const hianyos = (n) => `részösszeg, ${n} ár hiányzik`;
// Van-e jobb bolt annál, ahol most számolunk: amelyikben többnek van ára, vagy ugyanez kevesebb. Hiányos kosarat összeggel nem hasonlítunk össze.
function jobbhol(A, { l: [j], v }, szoveg) {
  const n = j.hianyzik.length, mit = n < v.hianyzik.length ? (n ? `csak ${n} ár hiányzik` : `az egész ${ft(j.ossz)}`) : !v.hianyzik.length && j.ossz < v.ossz ? `${ft(v.ossz - j.ossz)}-tal olcsóbb` : '';
  const mondat = `${nagy(HOL[A.boltok[j.b]])} ${mit}`; return mit && (szoveg ? mondat : gomb('valt', A.boltok[j.b], mondat, { cl: 'szoveg' }));
}
// Egy kosár, egy bolt: amíg van benne valami, az étel és a hét is ott számol, ha a látogató mást nem választ. Így annyi kerül a kosárba, amennyi a gombon áll.
// A kézzel választott terméknek is a kosár a gazdája: a lap (s.csere) csak azt tudja, amit ott helyben választottak, a kettőt mindig itt rakjuk össze.
const valasztva = (s) => ({ ...s, csere: { ...s.kos.csere, ...s.csere } });
const egyboltban = (s) => ({ ...valasztva(s), bolt: s.bolt || s.kos.bolt });
const mashova = (s, bolt) => !!s.kos.bolt && s.kos.bolt !== bolt;
const atkerul = (s, bolt) => (mashova(s, bolt) ? `<div class="atkerul" id="atkerul"><p>A kosarad ${HOL[s.kos.bolt]} van, ezzel az egész átkerül ${HOL[bolt].slice(0, -1)}.</p>${gomb('valt', '', `Maradok ${HOL[s.kos.bolt]}`, { cl: 'szoveg' })}</div>` : '');
// Közeli boltok: a látogató helyéből, helyben. s.kozel: melyik lánc milyen messze van és mekkora kört kért; s.kozelmost: épp mi történik a kereséssel.
const KOZELMOST = {
  tiltva: 'A böngésződ nem mondta meg, hol vagy. A beállításaiban engedélyezheted, vagy', nincs: 'Most nem sikerült megtudni, hol vagy. Próbáld újra, vagy',
  adat: 'Az üzletek listáját nem sikerült betölteni. Próbáld újra, vagy', messze: `${KOROK.at(-1)} km-en belül egyik lánc üzletét sem találtuk. Ha tudsz közelebbit,`,
};
const tavja = (s, b) => (s.kozel?.t[b] >= 0 ? `<small>${messze(s.kozel.t[b])}</small>` : '');
function boltjaim(A, s) {
  const { kozel: k, kozelmost: m } = s, mind = A.mind || A.boltok, itt = k && KOROK.find((r) => r === k.r && korben(k.t, r, mind).join() === A.boltok.join()), hiba = KOZELMOST[m];
  const keres = (szoveg, cl) => gomb('kozel', '1', m === 'keres' ? 'Keressük, hol vagy' : szoveg, { cl });
  return `<div class="boltjaim">${k ? `<h3>Milyen messzire mennél?</h3>${csoport('Milyen messzire mennél?', 'csik', KOROK.map((r) => gomb('kor', r, `${r}\u00a0km`, { be: r === itt, tilt: !korben(k.t, r, mind).length })).join('') + gomb('kor', 0, 'Mind', { be: !A.mind && !itt }))}` : ''}${
    A.mind && !itt ? `<p>Csak itt számolunk: ${felsorol(A.boltok)}.</p>` : ''}${hiba ? `<p>${hiba} <a href="${A.gyoker || ''}etelek.html#boltjaim">az Ételek szűrőjében</a> kézzel is kiválaszthatod a boltjaidat.</p>` : m === 'nagyjabol' ? '<p>Most csak nagyjából tudjuk, hol vagy, a távolság tévedhet.</p>' : ''}${
    k ? `<p class="halk">Légvonalban, a legközelebbi üzletig.${A.mind ? ' A többi lap is csak ezekkel a boltokkal számol.' : ''}</p>${keres('Máshol vagyok', 'szoveg')}` : `<div class="kozelsor">${keres('Csak a közeli boltok', 'keretes')}${A.mind ? gomb('kor', 0, 'Mindegyik bolt', { cl: 'szoveg' }) : ''}</div>`}</div>`;
}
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
const TELE = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M1.500 13h21a10.500 9 0 0 1-6 8.200h-9a10.500 9 0 0 1-6-8.200zM4 11a8 7.500 0 0 1 16 0z" fill="currentColor"/></svg>'; // púpozott tál
const jel = (rajz_, szoveg, cl = '') => `<span class="jel${cl}">${rajz_}<span>${szoveg}</span></span>`;
const SZIV = '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="a" d="M12 21.500 2.800 12.300A5.900 5.900 0 0 1 12 5z"/><path class="b" d="M12 21.500l9.200-9.200A5.900 5.900 0 0 0 12 5z"/><path class="k" d="M12 21.500 2.800 12.300A5.900 5.900 0 0 1 12 5a5.900 5.900 0 0 1 9.200 7.300z"/></svg>';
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

// Ennyi bolt cédulája fér egymás mellé telefonon; ha több van, két sorban lógnak
const KETSOR = 4;
// A kezdőlap mai ajánlata: boltonként egy cédula, a legolcsóbb zöld. Ugyanazzal a létszámmal és kártyával számol, amivel az étel megnyílik.
function maiAjanlat(A, s) {
  const r = etel(A, A.ma.id), l = kosarak(A, igeny(A, [r], s.fo), { kartya: s.kartya }), v = rangsor(l)[0];
  return {
    mondat: `${r.nev}, ${s.fo} főre. ${l.length > 1 ? `${nagy(HANY[l.length])} boltban számoltuk ki, ${HOL[A.boltok[v.b]]} jön ki a legolcsóbban.` : `Ennyi ${HOL[A.boltok[v.b]]}.`}`,
    cimkek: l.map((x) => `<span${x === v ? ' class="jo"' : ''}>${A.boltok[x.b]}<b>${ft(x.ossz)}</b>${x.hianyzik.length ? '<small>részösszeg</small>' : ''}</span>`).join(''),
    ketsor: l.length > KETSOR,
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
const temasor = (A, s) => Object.entries(A.temak).map(([k, t]) => `<a href="${A.gyoker}tema/${k}.html" data-tema="${k}"${k === s.tema ? ' aria-current="true"' : ''}>${e(t.ful || t.nev)}</a>`).join('');
// Minden tematika egyszerre: mindegyiket egy olyan étele mutatja, amelyik másiknál még nem szerepelt. Rákoppintva ez az étel áll elöl.
const RACS = '<svg aria-hidden="true" viewBox="0 0 18 18" fill="currentColor"><circle cx="4.5" cy="4.5" r="3.6"/><circle cx="13.5" cy="4.5" r="3.6"/><circle cx="4.5" cy="13.5" r="3.6"/><circle cx="13.5" cy="13.5" r="3.6"/></svg>';
function temakepek(A) { const volt = new Set(); return Object.entries(A.temak).map(([k, t]) => { const id = t.etelek.find((x) => !volt.has(x) && etel(A, x).foto) || t.etelek[0]; volt.add(id); return [k, id]; }); }
const temamind = (A, s) => ({
  temagomb: gomb('temamind', '1', s.temamind ? 'Bezárom' : RACS + 'Mind', { cl: 'mindgomb', nyitva: !!s.temamind, cimke: s.temamind ? 'Bezárom' : 'Mind, az összes tematika' }),
  temalap: s.temamind ? `<ul>${temakepek(A).map(([k, id]) => { const t = A.temak[k]; return `<li><a href="${A.gyoker}tema/${k}.html" data-tema="${k}" data-etel="${id}"${k === s.tema ? ' aria-current="true"' : ''}>${tany(A, etel(A, id), true, true)}<span>${e(t.ful || t.nev)}<small>${t.etelek.length} étel</small></span></a></li>`; }).join('')}</ul>` : '',
});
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
  if (s.nagy) return { kep, bolt, hir: `A teljes asztal, ${A.temak[s.tema].nev}`, temak: temasor(A, s), ...temamind(A, s), nagy: nagyasztal(A, s_), alul: hanyan(s) + gomb('nagy', '0', 'Vissza az ételhez', { cl: 'fo-gomb' }) };
  const nehez = jel(kanal(r.konnyu ? 1 : 2), r.konnyu ? 'könnyű' : 'gyakorlat kell');
  const ki = {
    kep, bolt, auto: s.kos.bolt || A.boltok[alap.l[0].b], hir: `${r.nev}, ${ar_} ${HOL[bolt]}`,
    temak: temasor(A, s), ...temamind(A, s),
    nev: `<h1>${nevtor(r.nev)}</h1><p class="jelek">${idojel(r)}${r.lakat === 3 ? nehez + '<span class="parban">' + jel(TELE, 'laktató', ' laktato') : '<span class="parban">' + nehez}${gomb('szeret', r.id, SZIV, { be: s.kedvenc.includes(r.id), cl: 'sziv', cimke: 'Kedvenc' })}</span></p>`,
    ara: `${cedula({ ...v, akcio: 0 }, `${s.fo} főre ${HOL[bolt]}`)}<a class="fo-gomb" id="nyitom" href="${A.gyoker}recept/${r.id}.html">Ezt főzöm</a>`,
  };
  if (!s.nyit && !s.teljes) return ki; // telefonon a csukott lapot forgatás közben nem számoljuk
  const kihagy = [...s.nem, ...s.megvan.filter((k) => !s.nem.includes(k))], hely = s.kos.et.findIndex((x) => x[0] === r.id), benn = s.kos.et[hely], cs = (k) => k + '.' + bolt, kell = benn ? etelekhez(A, s.kos.et.slice(hely)) : {}, egyezo = (p, q) => [...p].sort().join() === [...q].sort().join();
  // Ha a szalagról levettek belőle, az étel ne mondja, hogy benne van. Közös hozzávalónál a később betett étel a teljes, a hiány a korábbié: így a most betett étel biztosan benne van.
  const ugyanaz = benn && !mashova(s, bolt) && benn[1] === s.fo && egyezo(benn[2], kihagy) && egyezo(benn[3] || [], s.melle) && Object.keys(etelnyers(A, r.id, s.fo, kihagy, s.melle)).every((k) => (s.kos.db[k] || 0) > kell[k] - 1e-6 && s.csere[cs(k)] === s.kos.csere?.[cs(k)]);
  const volt = !A.mind && s.lattam?.[r.id], ma = volt && rangsor(kosarak(A, igeny(A, [r], 4)))[0], osszeg = `<span class="osszegke">${ar_} <small>${HOL[bolt]}</small>${v.hianyzik.length ? ` <small>${v.hianyzik.length} ár hiányzik</small>` : ''}</span>`;
  const sajat = { ...kep, v: { ...v, tetelek: v.tetelek.filter((x) => r.h[x.k]) } }, jobb = jobbhol(A, kep);
  return {
    ...ki, kihagy,
    fulek: Object.entries(FULEK).map(([k, n]) => `<button type="button" class="g" role="tab" id="ful-${k}" data-t="ful" data-v="${k}" aria-controls="p-${k}" aria-selected="${k === s.ful}"${k === s.ful ? '' : ' tabindex="-1"'}>${n}${k === 'melle' && s.melle.length ? ` (${s.melle.length})` : ''}</button>`).join(''),
    lista: `<p class="halk">Bevásárlólista. Pipáld ki, ami van otthon.</p>` + lista(A, s, sajat, nyers([r], s.fo, s.nem)) + (s.nem.length ? `<p>${e(nagy(nelkul(A, s.nem)))} számolva. ${gomb('nemtorol', '1', 'Mégis kell', { cl: 'szoveg' })}</p>` : ''),
    osszegzes: `${v.hianyzik.length ? `<p>${nagy(hianyos(v.hianyzik.length))}.</p>` : ''}${v.akcio > 0 ? `<p>Az akciókkal <b>${ft(v.akcio)}</b>-ot spórolsz.</p>` : ''}${jobb && s.kos.bolt === bolt ? `<p>A kosarad ${HOL[bolt]} van, ezért ott számolunk.</p>` : ''}${jobb}${volt && volt[0] < A.nap && volt[1] !== ma.ossz && !ma.hianyzik.length ? `<p class="regebben">Legutóbb (${datum(volt[0], false)}) 4 főre ${ft(volt[1])} volt, most ${ft(ma.ossz)}.</p>` : ''}`,
    melle: mellelista(A, s, r, kep),
    boltok: boltsorok(A, s, kep) + boltjaim(A, s) + jelolo('kartya', '1', 'Hűségkártyás árakkal', s.kartya) + masodikbolt(A, s, kep),
    lepesek: `${s.fo === 4 ? '' : '<p class="halk">A lépésekben 4 főre írtuk a mennyiségeket.</p>'}<ol>${r.lepes.map((l, i) => lepeskep(A, r, l, A.lepeskepek[r.id]?.[i])).join('')}</ol><p>A kamrából: ${e(A.kamra[r.id])}.</p>${r.tipp ? `<p>${e(r.tipp)}</p>` : ''}`,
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
const KEDVENC = 'kedvenc'; // a hét a Heti menüben: csak akkor van, ha legalább három nap kijön belőle
const SZURO = { fo: 4, kedvenc: false, alk: '', rang: 'olcso', keret: 1500, perc: 0, konnyu: false, laktat: false, ki: [], kartya: false, nem: [], megvan: [] };
const HATTER = ['fo', 'kedvenc', 'alk', 'rang', 'ki']; // ezektől nem esik ki étel, nem számítanak szűrésnek. A boltok az egész oldalra szólnak, a szűrők törlése sem nyúl hozzájuk.
function etellap(A, s) {
  const f = s.f, sz = sima(s.keres || ''), { l: benne } = talalat(A, sz), neve = (x) => sima(x.r.nev).includes(sz), illo = (l) => (sz ? [...l.filter(neve), ...l.filter((x) => !neve(x) && benne.some((k) => x.r.h[k]))] : l), mind = szur(A, f, s.kedvenc), jo = illo(mind.jo), ki = illo(mind.ki), hany = Object.keys(SZURO).filter((k) => !HATTER.includes(k) && JSON.stringify(f[k]) !== JSON.stringify(SZURO[k])).length;
  // Gépelés nélkül csak a „Van otthon” ajánl: azt, ami a legtöbb receptben benne van
  const valaszto = (mezo, ir) => {
    const van = f[mezo], keres = ir.trim(), { cs, l: talalt } = talalat(A, keres), mibol = keres ? talalt : mezo === 'megvan' ? A.gyakori : [], l = mibol.filter((k) => !van.includes(k)).slice(0, 5);
    // Csoportot csak kizárni lehet. A teljes csoport egyetlen címke, a legbővebb viszi.
    const kiz = mezo === 'nem', teli = kiz ? A.csoportok.filter((c) => c.mit.every((k) => van.includes(k))).filter((c, _, t) => !t.some((d) => d !== c && c.mit.every((k) => d.mit.includes(k)))) : [], egyenkent = van.filter((k) => !teli.some((c) => c.mit.includes(k))), csop = kiz ? cs.filter((c) => c.mit.some((k) => !van.includes(k))) : [];
    return csoport(mezo === 'nem' ? 'Ezt nem eszem' : 'Van otthon', 'kivett', teli.map((c) => gomb('kinem', c.mit.join(), e(c.nev) + ' \u00d7', { be: true, cl: 'szoveg', cimke: c.nev + ', mégsem' })).join('') + egyenkent.map((k) => gomb('ki' + mezo, k, e(nev(A, k)) + ' \u00d7', { be: true, cl: 'szoveg', cimke: nev(A, k) + ', mégsem' })).join('') + csop.map((c) => gomb('benem', c.mit.join(), '+ ' + e(c.nev), { be: false, cl: 'szoveg', cimke: c.nev })).join('') + l.map((k) => gomb('be' + mezo, k, '+ ' + e(nev(A, k)), { be: false, cl: 'szoveg', cimke: nev(A, k) })).join('')) + (keres && !l.length ? `<p>${mibol.length ? 'Ezt már kiválasztottad.' : hianyzo(A, keres)}</p>` : '');
  };
  const nincskedv = f.kedvenc && !jo.length && !ki.length && (s.kedvenc.length ? 'Ebből nincs kedvenced' : 'Még nincs kedvenced');
  const cim = nincskedv || (jo.length ? `${jo.length} étel` : sz && !ki.length ? 'Nincs ilyen étel' : 'Semmi nem fér bele'), egyezik = (x) => JSON.stringify({ ...SZURO, ...x, ki: f.ki }) === JSON.stringify(f);
  const okok = {}; for (const x of ki) okok[x.ok] = (okok[x.ok] || 0) + 1;
  const csel = Object.entries(okok).sort((x, y) => y[1] - x[1])[0];
  return {
    hir: cim, nyitva: !!s.szuro,
    kedv: csoport('Melyik ételek', 'csik', gomb('kedv', '0', `Minden étel <small>${A.receptek.length}</small>`, { be: !f.kedvenc }) + gomb('kedv', '1', `${SZIV}Kedven\u00adceim <small>${s.kedvenc.length}</small>`, { be: f.kedvenc })),
    alk: csoport('Mikorra', 'fulek', [['', 'Bármikor'], ...Object.entries(A.alkalmak)].map(([k, n]) => gomb('alk', k, e(n), { be: k === f.alk })).join('')),
    hogyan: `${f.fo} főre, ${f.rang === 'akcio' ? 'a legnagyobb akcióval' : 'az olcsóbbal'} kezdve`,
    fok: fok(f), szuro: gomb('szuro', '1', `Szűrés${hany ? ` (${hany})` : ''}`, { cl: 'keretes', nyitva: !!s.szuro }),
    rang: csoport('Sorrend', 'csik', [['olcso', 'Legolcsóbb elöl'], ['akcio', 'Legnagyobb akció elöl']].map(([k, n]) => gomb('rang', k, n, { be: k === f.rang })).join('')),
    keretSz: f.keret >= SZURO.keret ? 'mindegy' : ft(f.keret), idok: csoport('Idő', 'csik', [[0, 'Mindegy'], [30, '30 perc'], [60, '1 óra']].map(([n, x]) => gomb('perc', n, x, { be: n === f.perc })).join('')),
    boltok: csoport('Boltok', 'ketoszlop', A.boltok.map((x) => jelolo('boltki', x, x, !f.ki.includes(x), A.boltok.every((y) => (y === x) !== f.ki.includes(y)))).join('')),
    nem: valaszto('nem', s.irnem), otthon: valaszto('megvan', s.irmegvan), kesz: gomb('szuro', '0', jo.length ? `Mutasd (${cim})` : cim, { cl: 'fo-gomb' }),
    torles: hany ? gomb('szurotorol', '2', 'Szűrők törlése', { cl: 'szoveg' }) : '',
    mentett: s.mentett.length ? csoport('Mentett szűrők', 'kivett', s.mentett.map(([n, x], i) => gomb('kesz', i, e(n), { be: egyezik(x), cl: 'szoveg' })).join('')) : '',
    uzenet: e(s.uzenet) + (s.mentett.some(([, x]) => egyezik(x)) ? ` ${gomb('mentettorol', '1', 'Ezt a szűrőt törlöm', { cl: 'szoveg' })}` : ''),
    racs: jo.length ? `<ul class="etelek">${jo.map((x, i) => etelsor(A, s, x, i)).join('')}</ul>${hany && ki.length ? `<p class="szurve">${ki.length} étel kiesett. ${gomb('szurotorol', '1', 'Szűrők törlése', { cl: 'szoveg' })}</p>` : ''}`
      : `<div class="semmi"><h2>${cim}</h2>${nincskedv ? (s.kedvenc.length ? '' : '<p>Nyisd meg az ételt, és koppints a neve alatt a szívre.</p>') + gomb('kedvmind', '1', s.kedvenc.length ? 'Minden kedvencem' : 'Mutasd mindet', { cl: 'fo-gomb' }) : csel ? `<p>${sz ? 'Ezért esett ki' : 'A legtöbb étel ezért esett ki'}: ${e(kis(csel[0]))}.</p>${gomb('szurotorol', '1', 'Szűrők törlése', { cl: 'fo-gomb' })}` : gomb('kerestorol', '1', 'Mutasd mindet', { cl: 'fo-gomb' })}</div>`,
  };
}
function etelsor(A, s, { r, min, adag, nincs }, i) {
  const f = s.f, bolt = A.boltok[min.b], volt = f.fo === 4 && f.rang === 'olcso' && !f.kartya && !f.megvan.length && !f.ki.length && !nincs.length && s.lattam?.[r.id], ut = receptUt(A, { bolt: f.rang === 'akcio' ? bolt : null, kartya: f.kartya || undefined, nem: nincs, megvan: f.megvan.filter((k) => r.h[k]) }, r);
  const nyer = min.akcio >= 100 ? `<span class="nyer">\u2212${ft(min.akcio)} akcióval</span>` : volt && volt[0] < A.nap && !min.hianyzik.length && volt[1] - min.ossz >= 50 ? `<span class="nyer">\u2212${ft(volt[1] - min.ossz)} ${datum(volt[0], false)} óta</span>` : '';
  const meg = [min.hianyzik.length && hianyos(min.hianyzik.length), f.keret < SZURO.keret && `egy adag ${ft(adag)}`, nincs.length && e(nelkul(A, nincs))].filter(Boolean).join(', ');
  return `<li id="tal-${r.id}"><a class="etelsor" href="${e(ut)}">${tany(A, r, i < 8, true)}<span class="mi"><span class="tnev">${nevtor(r.nev)}</span><span class="jelek">${idojel(r)}${nyer}</span>${meg ? `<small>${meg}</small>` : ''}</span><span class="tar"><b>${ft(min.ossz)}</b> ${bolt}</span></a></li>`;
}
function szur(A, f, kedvenc = []) {
  const jo = [], ki = [];
  for (const r of A.receptek) {
    const ok = (x) => ki.push({ r, ok: x }), tilt = r.kell.find((k) => f.nem.includes(k)), nincs = f.nem.filter((k) => r.h[k]);
    if ((f.kedvenc && !kedvenc.includes(r.id)) || (f.alk && !r.alk.includes(f.alk))) continue;
    if (tilt) { ok(nev(A, tilt) + ' nélkül nem megy'); continue; }
    if (nincs.length * 2 >= Object.keys(r.h).length) { ok('Alig maradna belőle valami'); continue; }
    if (f.perc && r.perc > f.perc) { ok('Tovább tart'); continue; }
    if (f.konnyu && !r.konnyu) { ok('Nem könnyű'); continue; }
    if (f.laktat && r.lakat < 3) { ok('Nem elég laktató'); continue; }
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
function boltsorok(A, s, { l, v }) {
  const teljes = l.filter((x) => !x.hianyzik.length), min = teljes.length ? teljes[0].ossz : null;
  return csoport('Boltok', 'boltok', l.map((x) => gomb('bolt', A.boltok[x.b], `<b>${A.boltok[x.b]}</b> ${tavja(s, A.boltok[x.b])} <small>${x.hianyzik.length ? e(nelkul(A, x.hianyzik)) : x.ossz === min ? 'legolcsóbb' : '+' + ft(x.ossz - min)}</small> <span class="ar">${ft(x.ossz)}</span>`, { be: x === v, cl: 'boltsor' })).join(''));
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
  const h = A.hozzavalok[x.k], ny = s.nyitva === x.k && !x.kesz && x.t, p = x.t && polcar(x.t, h.me, s.kartya), cs = x.t && csomagban(h, x.t, x.q);
  const cimke = `<label class="tetel"><input type="checkbox" id="megvan-${x.k}" data-t="megvan" data-v="${x.k}"${x.kesz ? ' checked' : ''}>${rajz(A, x.k)}<span class="mi"><b>${tor(h.nev)}</b><small>${amennyi(h, x.q, nyersen)}${x.t ? '' : '. ' + hianyMashol(A, s, x)}</small></span></label>`;
  if (!x.t) return `<div class="tetelsor" id="sor-${x.k}">${cimke}</div>`;
  if (x.kesz) return `<div class="tetelsor kesz" id="sor-${x.k}">${cimke}<span class="tetelar">van otthon</span></div>`;
  return `<div class="tetelsor${p.regi ? ' akcios' : ''}${ny ? ' nyitva' : ''}" id="sor-${x.k}">${cimke}${gomb('nyit', x.k, `<span>${p.regi ? `<span class="szaz">\u2212${p.szaz}%</span>` : ''}<b>${ft(x.ar)}</b></span>${cs ? `<small>${cs}</small>` : ''}${NYIL}`, { cl: 'tetelar', nyitva: !!ny, cimke: `${h.nev}, ${ft(x.ar)}${cs ? `, ${cs}` : ''}${p.regi ? `, ${p.szaz} százalékkal olcsóbb` : ''}, ${ny ? 'bezár' : 'csere és ártörténet'}` })}</div>${ny ? cserepanel(A, s, { v, bolt }, x) : ''}`;
}
// Három rész, mindegyik egy pillantás: miből választhatsz itt, mennyi ugyanez a többi boltban, és hol jár most az ára.
function cserepanel(A, s, { v, bolt }, x) {
  const h = A.hozzavalok[x.k], l = [...A.termek[x.k][v.b]].sort((p, q) => ar(p, x.q, s.kartya) - ar(q, x.q, s.kartya)), m = mashol(A, s, x, v.b), tort = A.tortenet[x.t[0] + '.' + v.b];
  const termek = (t) => { const p = polcar(t, h.me, s.kartya); const mi = mennyit(t, x.q, h.me) || p.csomag, a = ft(ar(t, x.q, s.kartya)); return `<span>${termeknev(t)}${!mi || t[1].replaceAll(' ', '').includes(mi.replaceAll(/\s/g, '')) ? '' : `<small>${mi}</small>`}</span><span class="var"><b>${a}</b>${p.regi ? `<span class="szaz">\u2212${p.szaz}%</span>` : ''}${p.egys && ft(p.uj) !== a ? `<small>${p.kb ? 'kb.\u00a0' : ''}${ft(p.uj)}${p.egys}</small>` : ''}</span>`; };
  const boltok = [...m, { n: bolt, x: x.ar }].sort((p, q) => p.x - q.x);
  return `<div class="panel" id="panel-${x.k}"><div>${l.length > 1 ? `<div role="group" aria-label="Választék">${l.map((t) => gomb('csere', x.k + '.' + bolt + '.' + t[0], termek(t), { be: t === x.t, cl: 'valaszt' })).join('')}</div>` : `<p class="valaszt">${termek(x.t)}</p>`}
    ${m.length ? `<h4>Ugyanennyi boltonként</h4><p class="cimkek${boltok.length > KETSOR ? ' ketsor' : ''}">${boltok.map((y) => `<span class="${y.x === boltok[0].x ? 'jo' : ''}${y.n === bolt ? ' itt' : ''}">${y.n} <b>${ft(y.x)}</b></span>`).join('')}</p>` : ''}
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
      <text x="64" y="88">${datum(p[0][0])}</text><text x="274" y="88" text-anchor="end">${datum(ma[0], false)}</text>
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
const napReceptek = (A, nap) => nap.flat().map((id) => etel(A, id));
const NAPON = ['hétfőn', 'kedden', 'szerdán', 'csütörtökön', 'pénteken', 'szombaton', 'vasárnap'], ora_ = (r) => ido(r.perc) + (r.lakat === 3 ? ', laktató' : '');
// Legalább három nap kell ahhoz, hogy hétnek nevezzük: azonos fő hozzávaló egy héten csak egyszer jön
const kedvenchetek = new Map();
function kedvenchet(A, l) {
  const k = [A.nap, A.boltok, l].join('|'); if (!kedvenchetek.has(k)) kedvenchetek.set(k, l.length < 3 ? [] : het(A, { csak: l }).map((r) => r.id));
  const h = kedvenchetek.get(k); return h.length < 3 ? null : h;
}
// Ennyivel lenne több vagy kevesebb a hét ára ezekkel az ételekkel. A boltot ugyanúgy választja, mint a csere után. h: ami abban a boltban az új ételhez hiányzik, attól a különbség csak látszólag kicsi
const kulonbseg = (A, s, alap, tobbi, r) => { const x = kosarkep(A, egyboltban(s), igeny(A, [...tobbi, r], s.fo)).v; return { r, d: x.ossz - alap, h: x.hianyzik.filter((k) => r.h[k]) }; };
const tobblet = (d) => (d === 0 ? 'ugyanannyi' : (d > 0 ? '+' : '\u2212') + ft(Math.abs(d)));
// Kevés naphoz egy ajánlott étel: a mellé illők közül az, amelyikkel a hét a legkevesebbel lesz több. Két napra nem ajánljuk ugyanazt.
function ajanlatok(A, s, kep) {
  const het_ = s.nap.flat(), l = kep ? napReceptek(A, s.nap) : [], ki = {}, volt = [];
  s.nap.forEach((nap, i) => {
    const jo = kep && nap.length < NAPRA ? melleillo(A, napReceptek(A, nap), i, [...het_, ...volt]).map((r) => kulonbseg(A, s, kep.v.ossz, l, r)).filter((x) => !x.h.length).sort((x, y) => x.d - y.d)[0] : null;
    if (jo) { ki[i] = jo; volt.push(jo.r.id); }
  });
  return ki;
}
function heti(A, s) {
  const sajathet = kedvenchet(A, s.kedvenc), idk = s.nap.flat(), napok = s.nap.filter((x) => x.length).length;
  const l = napReceptek(A, s.nap), regi = s.kos.het || [], van = l.length > 0, kell = etelekhez(A, s.kos.et.slice(Math.min(...l.map((r) => s.kos.et.findIndex((x) => x[0] === r.id))))), kep = van ? kosarkep(A, egyboltban(s), igeny(A, l, s.fo)) : null, jobb = van ? jobbhol(A, kep) : '', benn = van && !mashova(s, kep.bolt) && l.every((r) => s.kos.et.some((x) => x[0] === r.id && x[1] === s.fo && !x[2].length)) && Object.keys(nyers(l, s.fo)).every((k) => (s.kos.db[k] || 0) > kell[k] - 1e-6) && regi.every(([id]) => idk.includes(id));
  const ajanl = ajanlatok(A, s, kep);
  // i-j: hányadik nap, azon belül hányadik étel. Az utolsó étel utáni hely az üres tányér: rákoppintva kerül oda a következő. Kevés napnál halványan rajta van az ajánlott étel, és egy koppintással marad.
  const nyitva = (i, j) => s.napnyit === `${i}-${j}`;
  const fogas = (i, j) => { const r = etel(A, s.nap[i][j]), ny = nyitva(i, j), mi = ny ? 'Bezárom' : 'Csere'; return `<div class="fogas" id="fogas-${i}-${j}" data-mi="${r.id}"><a class="talka" href="${e(receptUt(A, { kartya: s.kartya || undefined }, r))}">${tany(A, r, true)}<span class="tnev">${nevtor(r.nev)}</span></a>${gomb('napnyit', `${i}-${j}`, `<span>${mi}</span>`, { cl: 'csere', nyitva: ny, cimke: `${mi}, ${r.nev}, ${NAPOK[i]}` })}</div>`; };
  const helye_ = (kep_ = '') => `<span class="helye">${kep_}<b></b></span>`;
  const ujhely = (i) => {
    const j = s.nap[i].length, ny = nyitva(i, j), x = !ny && ajanl[i]; if (j >= NAPRA) return '';
    if (x) return `<div class="ajanlott">${gomb('napmelle', `${i}.${x.r.id}`, `${helye_(tany(A, x.r, true))}<span class="tnev">${nevtor(x.r.nev)}<small>${tobblet(x.d)}</small></span>`, { cl: 'ujhely ajanl', cimke: `${x.r.nev} mellé, ${tobblet(x.d)}, ${NAPOK[i]}` })}${gomb('napnyit', `${i}-${j}`, '<span>Mást</span>', { cl: 'csere', nyitva: false, cimke: `Más ételt választok mellé, ${NAPOK[i]}` })}</div>`;
    return gomb('napnyit', `${i}-${j}`, helye_() + (j ? '' : '<span class="tnev">szabad este</span>'), { cl: 'ujhely', nyitva: ny, cimke: `${ny ? 'Bezárom' : j ? 'Még egy étel' : 'Szabad este, választok'}, ${NAPOK[i]}` });
  };
  const keves = (i) => { const baj = napbaj(napReceptek(A, s.nap[i])); return baj ? `<p class="keves">${baj === 'edes' ? 'Ez csak édesség.' : 'Egy napra kevés.'}</p>` : ''; };
  return {
    hir: van ? `${ft(kep.v.ossz)} ${HOL[kep.bolt]}` : 'Üres hét', van, bolt: kep?.bolt, auto: s.kos.bolt || (van ? A.boltok[kep.l[0].b] : null),
    osszeg: van ? cedula(kep.v, `${napok === l.length ? `${napok} vacsora` : `${napok} nap, ${l.length} étel`}, ${s.fo} főre, ${HOL[kep.bolt]}`, kep.v.hianyzik.length ? '' : `<span>${napok === l.length ? 'egy adag' : 'fejenként egy napra'} <b>${ft(kep.v.ossz / napok / s.fo)}</b></span>`) + (atkerul(s, kep.bolt) || (jobb && `<div class="hethol">${s.kos.bolt ? `<p>A kosarad ${HOL[kep.bolt]} van, ezért ott számolunk.</p>` : ''}${jobb}</div>`)) : '<p class="nagy">Válassz egy kész hetet, vagy tölts ki egy napot.</p>',
    hetek: csoport('Kész hetek', 'csik', [...Object.entries(HETEK).map(([k, n]) => [k, n, A.hetek[k]]), ...(sajathet ? [[KEDVENC, 'Kedven\u00adcekből', sajathet]] : [])].map(([k, n, l]) => gomb('het', k, n, { be: JSON.stringify(hetre(l)) === JSON.stringify(s.nap) })).join('')),
    gomb: hanyan(s) + (van ? (benn ? benneVan(A) : gomb('hetkosarba', '1', regi.length ? 'Módosítom a kosárban' : 'Mind a kosárba', { cl: 'fo-gomb' })) : regi.length ? gomb('hetkosarba', '1', 'A hetet kiveszem a kosárból', { cl: 'keretes' }) : ''),
    napok: NAPOK.map((n, i) => {
      const nap = s.nap[i], ny = String(s.napnyit ?? '').split('-'), valaszt = s.napnyit && +ny[0] === i;
      return `<li id="nap-${i}" class="nap${nap.length ? '' : ' szabad'}"><small>${n}</small>${keves(i)}<div class="talca">${nap.map((_, j) => fogas(i, j)).join('')}${ujhely(i)}</div></li>${valaszt ? `<li class="napvalaszto" id="nv-${i}">${napvalaszto(A, s, i, +ny[1], kep)}</li>` : ''}`;
    }).join(''),
  };
}
function napvalaszto(A, s, i, j, kep) {
  const alap = kep ? kep.v.ossz : 0, most = s.nap[i][j], tobbi = napReceptek(A, s.nap).filter((r) => r.id !== most), v = `${i}-${j}`;
  const lista = (jo) => A.receptek.filter((r) => jo(r) && !tobbi.includes(r)).map((r) => kulonbseg(A, s, alap, tobbi, r)).sort((x, y) => x.h.length - y.h.length || x.d - y.d)
    .map(({ r, d, h }) => gomb('naprecept', v + '.' + r.id, `${tany(A, r, false, true)}<span>${nevtor(r.nev)}<small>${ora_(r)}${h.length ? ', ' + e(nelkul(A, h)) : ''}</small></span><b>${r.id === most ? 'most ez' : tobblet(d)}</b>`, { be: r.id === most, cl: 'valaszt' })).join('');
  const enyem = (r) => s.kedvenc.includes(r.id), kedv = lista(enyem); // a kedvenc legelöl áll, bármikorra való is
  return `<h2>${most || !s.nap[i].length ? 'Mi legyen' : 'Mi legyen még'} ${NAPON[i]}?</h2>${kedv ? `<h3>${SZIV}Kedvenceim</h3><div class="valasztek kedvek">${kedv}</div>` : ''}${csoport('Milyen étel', 'fulek', Object.entries(A.alkalmak).map(([k, n]) => gomb('napalk', k, e(n), { be: k === s.napalk })).join(''))}
    <div class="valasztek">${lista((r) => r.alk.includes(s.napalk) && !enyem(r))}</div>
    ${most ? gomb('naptorol', v, s.nap[i].length > 1 ? 'Ezt kiveszem' : 'Aznap nem főzünk', { cl: 'szoveg' }) : ''}`;
}

/* ---------- Kosár: polc, szalag, kassza, nyugta ---------- */
const polcrend = (A, n) => { const ak = (k) => Math.max(0, ...A.termek[k].flat().map((t) => 1 - t[4] / t[5])); return Object.keys(A.hozzavalok).filter((k) => A.hozzavalok[k].polc === n).map((k, i) => [k, ak(k), i]).sort((x, y) => y[1] - x[1] || x[2] - y[2]).map((x) => x[0]); };
const SAJAT = gomb('visszakos', '1', 'Vissza a saját kosaramhoz', { cl: 'szoveg' });
// Amit mindig vesz a látogató: ugyanolyan lista, mint a kosár, csak bolt nélkül. Annyit és azt a terméket teszi a kosárba, amit rá felírt.
const kulcsai = (k) => [...Object.keys(k.db), ...k.irt.map((x) => '+' + x)];
const bennevan = (k, x) => (x[0] === '+' ? k.irt.some((y) => azonos(y, x.slice(1))) : !!k.db[x]);
// Ami a listáról még nincs a kosárban, és hogy ez hol mennyi. A kosár boltjával számol, üres kosárnál azzal, ahol együtt a legolcsóbb.
function mindigkep(A, { allando: l, kos, kartya }) {
  const kell = kerekit(A, l.db), hianyzo = kulcsai(l).filter((x) => !bennevan(kos, x)), csere = { ...l.csere, ...kos.csere }, van = Object.keys(kell).length > 0, kep = van ? kosarkep(A, { bolt: kos.bolt, csere, megvan: [], kartya }, kell) : null;
  const meg = van ? kosarkep(A, { bolt: kep.bolt, csere, megvan: [], kartya }, Object.fromEntries(Object.entries(kell).filter(([k]) => hianyzo.includes(k)))).v : null;
  let hely = FELIRHATO - kos.irt.length; // fer: ami ebből be is fér; felírt dologból nem lehet akármennyi
  return { kep, bolt: kep?.bolt || null, hianyzo, fer: hianyzo.filter((x) => x[0] !== '+' || hely-- > 0), meg, t: Object.fromEntries((kep?.v.tetelek || []).map((x) => [x.k, x])) };
}
// „Amit mindig veszünk” a kosárban: kockás papíron, a bolt polcaitól külön. Csak az áll rajta, ami még nincs a kosárban; egy koppintás, és átkerül. Átíráskor az egész lista látszik, alatta az, ami a kosárból még felvehető.
const MINDFER = 12;
const ALAHUZ = '<svg aria-hidden="true" viewBox="0 0 200 7" preserveAspectRatio="none"><path d="M3 4c40-3 90 2 130-1s50 0 64 1"/></svg>';
function mindiglap(A, s, mk, kell) {
  const l = s.allando, aru = Object.keys(kell).length > 0, van = aru || s.irt.length > 0, neve = (k) => (k[0] === '+' ? e(k.slice(1)) : tor(nev(A, k))), szava = (k) => (k[0] === '+' ? k.slice(1) : nev(A, k)), annyi = (k, t_, q) => (t_ ? vetel(t_, q, A.hozzavalok[k].me) : mertek(q, A.hozzavalok[k].me)), sor = (x) => `<div class="mindsor">${x}</div>`, betelt = l.irt.length >= FELIRHATO;
  if (s.atir) {
    const mind = []; for (const k of [...s.atir, ...kulcsai(l), ...kulcsai(s)]) if (!mind.some((y) => y === k || (y[0] === '+' && k[0] === '+' && azonos(y.slice(1), k.slice(1))))) mind.push(k); // ami az elején rajta volt, ami azóta rákerült, és ami a kosárból még felvehető
    const rajta = mind.filter((k) => bennevan(l, k)), meg = mind.filter((k) => !rajta.includes(k));
    return (rajta.length ? `<ul class="mindsorok">${rajta.map((k) => `<li><span>${neve(k)}</span>${k[0] === '+' ? gomb('ateszi', k, '\u00d7', { cimke: szava(k) + ', leveszem a listáról' }) : `<span class="mindlep">${gomb('akeves', k, '\u2212', { cimke: szava(k) + ', kevesebb' })}<b>${annyi(k, mk.t[k]?.t, l.db[k])}</b>${gomb('atobb', k, '+', { cimke: szava(k) + ', több' })}</span>`}</li>`).join('')}</ul>` : '')
      + (meg.length ? `<p>Felveheted még:</p><div class="mindtetel">${meg.map((k) => { const tele = k[0] === '+' && betelt; return gomb('ateszi', k, '+ ' + neve(k), { tilt: tele, cimke: `${szava(k)}, ${tele ? 'nem fér rá a listára' : 'felveszem a listára'}` }); }).join('')}</div>` : '')
      + (betelt ? `<p>Csak ${FELIRHATO} felírt dolog fér rá.</p>` : '') + sor(gomb('atir', '0', 'Kész', { cl: 'fo-gomb' }));
  }
  if (ures(l)) return van ? `<p>Ha minden héten nagyjából ugyanezt veszed, legyen ez a listád. Legközelebb egy gombbal a kosárba teheted.</p>${sor(gomb('mindigre', '1', 'Legyen ez a listám', { cl: 'fo-gomb' }))}` : '<p>Tedd a kosárba, amit minden héten megveszel, és innen legközelebb egy gombbal beteheted.</p>';
  const tele = s.irt.length >= FELIRHATO, ennyi = (k) => (k[0] === '+' ? '' : mk.t[k]?.t ? annyi(k, mk.t[k].t, mk.t[k].q) : 'nincs mai ára'), h = mk.hianyzo, latszik_ = s.mindmind || h.length <= MINDFER ? h : h.slice(0, MINDFER - 1);
  return (h.length ? `<div class="mindtetel">${latszik_.map((k) => gomb('mbe', k, `<span class="rajz">${neve(k)}</span>${k[0] === '+' ? '' : `<small>${ennyi(k)}</small>`}`, { tilt: tele && k[0] === '+', cimke: `${szava(k)} ${ennyi(k)}`.trim() + (tele && k[0] === '+' ? ', nem fér a kosárba' : ', a kosárba') })).join('')}${h.length > latszik_.length ? gomb('mindmind', '1', `és még ${h.length - latszik_.length} dolog`) : ''}</div>` : '')
    + (h.length > mk.fer.length ? `<p>Csak ${FELIRHATO} felírt dolog fér a kosárba.</p>` : '') + sor(`${mk.fer.length ? gomb('mind', '1', `Mind a kosárba${mk.meg?.tetelek.length && !mk.meg.hianyzik.length ? ` <small>${aru ? '+' : ''}${ft(mk.meg.ossz)}</small>` : ''}`, { cl: 'fo-gomb' }) : h.length ? '' : '<p>Mind a kosárban van.</p>'}${gomb('atir', '1', 'Átírom', { cl: 'szoveg' })}`);
}
// Melyik ételhez kell ez az áru. Amit külön vettek a polcról, annak nincs étele. Ha levettek belőle, a később betett étel kap előbb, mint az asztalon: akinek már nem jut, annál nem áll ott.
function mihez(A, s, k) {
  let van = s.db[k] || 0; const l = [];
  for (const x of [...s.et].reverse()) { const kell = etelnyers(A, ...x)[k] || 0; if (kell && van > 1e-6) l.unshift(etel(A, x[0])); van -= kell; }
  return l;
}
const KISTANY = 4; // ennyi kis tányér fér egy árucímkére
const kistanyok = (A, l, szoveg = '') => (l.length ? `<span class="kistany" role="img" aria-label="Ehhez kell: ${e(l.map((r) => r.nev).join(', '))}">${(l.length > KISTANY ? l.slice(0, KISTANY - 1) : l).map((r) => tany(A, r, true, true)).join('')}${l.length > KISTANY ? `<i>+${l.length - KISTANY + 1}</i>` : ''}${szoveg}</span>` : '');
const kihez = (A, s, k) => { const l = mihez(A, s, k); return kistanyok(A, l, l.length && `<small>${l.length > 1 ? `${l.length} ételhez` : nevtor(l[0].nev)}</small>`); };
function kosarlap(A, s) {
  // aru: van benne olyan, aminek ára lehet; van: a csak felírt dolgokból álló kosár is kosár
  const kell = kerekit(A, s.db), kulcs = Object.keys(s.db).filter((k) => kell[k]), aru = kulcs.length > 0, db = kulcs.length + s.irt.length, van = db > 0, kep = aru ? kosarkep(A, s, kell) : null, v = kep?.v, x = Object.fromEntries((v?.tetelek || []).map((t) => [t.k, t]));
  const hol = aru ? [v.b] : A.boltok.map((_, b) => b), valet = s.et.find(([id]) => id === s.valet), valaru = valet ? kulcs.filter((k) => mihez(A, s, k).some((r) => r.id === s.valet)) : []; // valet: ezt az ételt választotta ki, a szalagon a többi áru elhalványul
  const ki_ = s.kivett?.[0], kivett = ki_ && (ki_[0] === '+' ? ki_.slice(1) : etel(A, ki_)?.nev || nev(A, ki_)), ir = felirat(s.kell || ''), talalt = ir && polckeres(A, ir), mar = s.irt.find((y) => y.toLowerCase() === ir.toLowerCase()), polcok = [...new Set(Object.values(A.hozzavalok).map((h) => h.polc))], most = polcok.includes(s.polc) ? s.polc : polcok[0], mk = mindigkep(A, { allando: s.allando, kos: { ...s, bolt: kep?.bolt || null }, kartya: s.kartya });
  // Egy polccímke. A kosárban lévőn mínusz és plusz van, a többinél egy koppintás egy csomag vagy egy adag.
  const kartya_ = (k, { p, q, benn, also, t = p?.t, cimke }) => { const h = A.hozzavalok[k]; return `<div class="polcaru${benn ? ' benn' : ''}${t ? '' : ' nincsar'}" id="hely-${k}">${gomb('tesz', k, `<span class="hely">${rajz(A, k)}</span>${lapcimke(A, k, t, s.kartya, also)}`, { cl: 'polcgomb', cimke: `${h.nev}, ${cimke}` })}${benn ? `<span class="lepteto">${gomb('keves', k, '\u2212', { cimke: h.nev + ', kevesebb' })}<b>${t ? vetel(t, q, h.me) : mertek(q, h.me)}</b>${gomb('tobb', k, '+', { cimke: h.nev + ', több' })}</span>` : ''}</div>`; };
  return {
    van, kep, mk, most, bolt: kep?.bolt || null, teljes: aru && !v.hianyzik.length, szoveg: van ? listaszoveg(A, kep, s) : '', talalt,
    hir: (kivett ? `${kivett} kivéve. ` : '') + (aru ? `${kep.bolt}: ${ft(v.ossz)}` : van ? `${db} dolog ár nélkül` : 'Üres kosár') + (ir ? `. ${talalt.length ? talalt.length + ' találat' : 'Nincs találat'}` : ''),
    kiveve: kivett ? `<p>${e(kivett)} kivéve.</p>${gomb('visszatesz', s.kivett[0], 'Visszateszem', { cl: 'szoveg' })}` : '',
    kassza: aru ? `<h1>${kep.bolt}</h1><strong data-szam="${v.ossz}" style="--h:${ft(v.ossz).length}"${v.ossz > 9999 ? ' class="hosszu"' : ''}>${ft(v.ossz)}</strong>${v.akcio ? `<p><span>akció nélkül ${ft(v.ossz + v.akcio)}</span> <span>spórolsz <b>${ft(v.akcio)}</b></span></p>` : ''}${nelkuli(s)}${v.hianyzik.length ? `<p>${e(nagy(nelkul(A, v.hianyzik)))}, ${v.hianyzik.length > 1 ? 'azoknak' : 'annak'} itt nincs mai ára</p>` : ''}${s.vart ? `<p>${A.mind?.includes(s.vart) ? `${nagy(nevelo(s.vart))} nincs a boltjaid között` : `${nagy(NEK[s.vart])} ma nincs friss ára`}, ezért most ${HOL[kep.bolt]} számolunk.</p>` : ''}${jobbhol(A, kep) || (v.hianyzik.length ? '' : A.boltok.length > 1 ? `<p>${A.boltok.length} bolt közül itt a legolcsóbb</p>` : '')}` : '<h1>Kosár</h1><strong data-szam="0">0\u00a0Ft</strong>' + (nelkuli(s) || '<p>Vegyél le valamit a polcról.</p>'),
    szalag: [...kulcs.map((k) => { const t = x[k], h = A.hozzavalok[k], m = t.t ? mennyit(t.t, t.q, h.me) : '', marad = levesz(A, k, v.b, t.t, s.db[k], s) > 0; return { k, rajz: rajz(A, k), lap: lapcimke(A, k, t.t, s.kartya, m ? `${m}: ${ft(t.ar)}` : ''), tany: kistanyok(A, mihez(A, s, k)), halv: !!valet && !valaru.includes(k), jel: marad ? '\u2212' : '\u00d7', cimke: `${h.nev}, ${!marad ? 'kiveszem a kosárból' : leptet(h, t.t, s.db[k], -1) ? kevesebb(h, t.t) : 'kisebb csomag'}` }; }), ...s.irt.map((y) => ({ k: '+' + y, rajz: cetli(y), lap: '<span class="lap"><span class="lnev nema">ár nélkül</span></span>', tany: '', halv: !!valet, jel: '\u00d7', cimke: `${y}, kiveszem a kosárból` }))],
    // Hiányos kosárnál nincs mit összevetni: a különbség csak a hiányzó tétel ára volna
    mashol: aru ? `<h2>Ugyanez a kosár boltonként</h2><div class="sorok">${[...kep.l].sort((p, q) => p.b - q.b).map((y) => { const mero = !y.hianyzik.length && !v.hianyzik.length, d = mero ? y.ossz - v.ossz : 0, max = Math.max(...kep.l.map((z) => z.ossz), 1), teli = (100 * (mero ? Math.min(y.ossz, v.ossz) : y.ossz)) / max, resz = (100 * Math.max(0, d)) / max; return gomb('bolt', A.boltok[y.b], `<span>${A.boltok[y.b]}${tavja(s, A.boltok[y.b])}</span><i style="--t:${teli.toFixed(1)}%;--r:${resz.toFixed(1)}%"></i><em>${y.hianyzik.length ? `${y.hianyzik.length} ár hiányzik` : ft(y.ossz)}</em>`, { be: y === v, cimke: `${A.boltok[y.b]}, ${s.kozel?.t[A.boltok[y.b]] >= 0 ? messze(s.kozel.t[A.boltok[y.b]]) + ', ' : ''}${y.hianyzik.length ? nelkul(A, y.hianyzik) + ' ' : ''}${ft(y.ossz)}` }); }).join('')}</div>${boltjaim(A, s)}` : '',
    // A kereső alól kicsúszó cetli gépelés közben mindig ott van: amire nincs találat, azt fel lehet írni
    felirom: !ir ? '' : mar || s.irt.length >= FELIRHATO ? `<p class="felirom kockas"><span>${e(mar || ir)}</span><b>${mar ? 'Már felírtad' : `Csak ${FELIRHATO} dolog fér rá`}</b></p>` : gomb('felir', '1', `<span class="rajz">${e(ir)}</span><b>Felírom <small>ár nélkül</small></b>`, { cl: 'felirom kockas' }),
    fulek: ir ? '' : csoport('Polcok', 'fulek', polcok.map((n) => gomb('polc', n, e(n.split(',')[0]), { be: n === most, cimke: n })).join('')),
    // Aminek itt nincs mai ára, a polc végére kerül. A kosárban lévőn mínusz és plusz van, a többinél egy koppintás egy csomag vagy egy adag.
    polc: ir && !talalt.length ? '<p class="nincstal" id="nincstal">Ennek nem tudjuk az árát.</p>' : (ir ? talalt : polcrend(A, most)).map((k) => ({ k, p: kell[k] ? { t: x[k].t } : polcon(A, k, hol, s.kartya) })).sort((p, q) => !p.p?.t - !q.p?.t).map(({ k, p }) => {
      const benn = !!kell[k];
      return kartya_(k, { p, benn, q: kell[k], also: benn ? 'kosárban' : [!aru && p && A.boltok[p.b], p?.t?.[3] === 1 && '+' + mertek(p.q, A.hozzavalok[k].me)].filter(Boolean).join(', '), cimke: benn ? 'még ennyi' : 'a kosárba' });
    }).join(''),
    mindig: mindiglap(A, s, mk, kell),
    polccim: aru ? `Mi kell még ${bol(kep.bolt)}?` : van ? 'Mi kell még?' : 'Mi kell?',
    // Az ételek a szalag fölött: rákoppintva látszik, mi kell hozzá, és onnan nyitható meg vagy vehető ki
    etelek: s.et.length ? `<ul class="kosaretel" aria-label="Ételek a kosárban">${s.et.map(([id]) => { const r = etel(A, id), be = id === s.valet; return `<li id="ke-${id}">${gomb('valet', id, `${tany(A, r, true, true)}<span>${nevtor(r.nev)}</span>`, { be, cimke: `${r.nev}, ${be ? 'minden áru látszik' : 'mi kell hozzá'}` })}</li>`; }).join('')}</ul>${valet ? `<div class="eteltette" id="eteltette"><p>${valet[1]} főre${valaru.length ? `, ${valaru.length} hozzávaló` : ''}</p><a class="g keretes" id="etelnyit" href="${e(receptUt(A, { ...betett(s, etel(A, s.valet)), kartya: s.kartya, ...(s.idegen ? { bolt: kep?.bolt } : { csere: {} }) }, etel(A, s.valet)))}">Recept</a>${gomb('etelki', s.valet, 'Kiveszem', { cl: 'szoveg', cimke: etel(A, s.valet).nev + ', kiveszem a hozzávalóit' })}</div>` : ''}` : '',
    gombok: van ? `${gomb('lista', '1', `Indulok vásárolni <small>${db} tétel</small>`, { cl: 'fo-gomb' })}${aru ? jelolo('kartya', '1', 'Hűségkártyás árakkal', s.kartya) : ''}${s.idegen ? gomb('megtart', '1', 'Ezt tartom meg', { cl: 'szoveg' }) + SAJAT : gomb('urit', '1', 'Kiürítem', { cl: 'szoveg' }) + (s.elozo ? SAJAT : '')}` : s.idegen ? SAJAT : s.elozo ? gomb('visszakos', '1', 'Mégis kell, visszahozom', { cl: 'keretes' }) : '',
    nyugta: van ? nyugta(A, s, kep || ARTALAN) : '',
  };
}
// A legutóbbi látogatás óta más árak: csak ha ugyanannak a terméknek ugyanabban a boltban, ugyanakkora csomagban változott a polcára. Legfeljebb három, elöl az, ami a legtöbbet esett.
const mindigarak = (A, l, kartya) => Object.fromEntries(kosarak(A, kerekit(A, l.db), { kartya, csere: l.csere }).flatMap((v) => v.tetelek.filter((x) => x.t).map((x) => [x.k + '.' + A.boltok[v.b], [x.t[0], polcar(x.t, A.hozzavalok[x.k].me, kartya).uj, x.t[2], x.t[3]]])));
const HUTOFER = 12;
function huto(A, { allando: l, kos, kartya, regi = {}, fer = HUTOFER }) {
  const m = mindigkep(A, { allando: l, kos, kartya }), { kep, bolt } = m, v = kep?.v, n = kulcsai(l), sor = n.length > fer ? n.slice(0, fer - 1) : n, legjobb = kos.bolt && kep && jobbhol(A, kep, true);
  const valt = Object.fromEntries((v?.tetelek || []).filter((x) => x.t && sor.includes(x.k)).map((x) => { const p = polcar(x.t, A.hozzavalok[x.k].me, kartya), r = regi[x.k + '.' + bolt]; return [x.k, r && r[0] === x.t[0] && r[2] === x.t[2] && r[3] === x.t[3] ? Math.round(p.uj - r[1]) : 0, p.egys]; }).filter((x) => x[1]).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([k, d, egys]) => [k, `<em${d < 0 ? ' class="jo"' : ''}>${d < 0 ? '\u2212' : '+'}${ft(Math.abs(d))}${egys}</em>`]));
  return `<i class="kilincs felso"></i><i class="kilincs"></i><a class="cetlihely" id="hutocetli" href="${A.gyoker || ''}kosar.html#mindig"><span class="cetli kockas"><strong>Amit mindig veszünk${ALAHUZ}</strong><span class="cetlisor">${sor.map((k) => `<span><span>${k[0] === '+' ? e(k.slice(1)) : tor(nev(A, k))}</span>${valt[k] || ''}</span>`).join('')}${n.length > sor.length ? `<span>és még ${n.length - sor.length} dolog</span>` : ''}</span></span><i class="magnes"></i></a>
<div class="hutoalja">${v ? `<p class="arc${v.hianyzik.length ? ' resz' : ''}">Ma ${HOL[bolt]}<b>${ft(v.ossz)}</b>${v.hianyzik.length ? `<small>${v.hianyzik.length} ár hiányzik</small>` : ''}</p>` : ''}${m.fer.length ? '<button type="button" class="g fo-gomb" id="hutobol">Mind a kosárba</button>' : `<a class="fo-gomb" id="hutobol" href="${A.gyoker || ''}kosar.html">${m.hianyzo.length ? 'Nem fért be minden' : 'Mind a kosárban van'}</a>`}${legjobb ? `<p class="hutohir">A kosarad ${HOL[bolt]} van. ${legjobb}.</p>` : ''}</div>`;
}
const ARTALAN = { v: { tetelek: [], hianyzik: [], ossz: 0, akcio: 0 }, bolt: '' };
// Pénztári nyugta formájú lista: a kipipált a kocsiban van, a fizetendőt nem csökkenti
function nyugta(A, s, { v, bolt }) {
  const polc = {}, minden = [...v.tetelek.map((x) => x.k), ...s.irt.map((x) => '+' + x)], n = minden.length, benn = minden.filter((k) => s.kocsi.includes(k)).length, kamra = [...new Set(s.et.flatMap(([id]) => A.kamra[id].split(', ')))];
  for (const x of v.tetelek) (polc[A.hozzavalok[x.k].polc] ||= []).push(x);
  return `<div class="papir"><span class="csoki" data-harap="${benn === n ? 'kesz' : Math.ceil((3 * benn) / n)}" aria-hidden="true"></span><h1>${bolt || 'Bevásárlólista'}</h1><p class="mikor">${datum(A.nap)}</p><p class="hany" aria-live="polite">${benn === n ? `Minden a kocsiban.<br>${v.akcio ? `Az akciókkal ${ft(v.akcio)}-ot spóroltál.` : v.tetelek.length ? 'Jó étvágyat!' : ''}` : benn ? `${benn} a kocsiban, ${n - benn} hátravan` : `${n} tétel`}</p>
    ${Object.entries(polc).map(([p, l]) => `<h2>${e(p)}</h2><ul>${l.map((x) => { const h = A.hozzavalok[x.k], m = x.t && mennyit(x.t, x.q, h.me), c = x.t && polcar(x.t, h.me, s.kartya); return `<li><label class="tetel${s.kocsi.includes(x.k) ? ' kesz' : ''}"><input type="checkbox" id="kocsi-${x.k}" data-t="kocsi" data-v="${x.k}"${s.kocsi.includes(x.k) ? ' checked' : ''}><span class="mi"><b>${tor(h.nev)}</b> <span class="menny">${x.t ? vetel(x.t, x.q, h.me) : mertek(x.q, h.me)}</span><small>${x.t ? termeknev(x.t) : hianyMashol(A, s, x)}</small>${m || c?.regi || c?.kartyas ? `<small>${ft(c.uj)}${c.egys || (m ? '/' + (egesz(h.me) && x.t[2] === 1 ? h.me : 'csomag') : '')}${c.kartyas ? ' kártyával' : ''}${c.regi ? ` <span class="volt"><s>${ft(c.regi)}</s> \u2212${c.szaz}%</span>` : ''}</small>` : ''}${kihez(A, s, x.k)}</span><b class="ar">${x.t ? ft(x.ar) : '?'}</b></label></li>`; }).join('')}</ul>`).join('')}${s.irt.length ? `<div class="felirtak kockas"><h2>Amit felírtál</h2><ul>${s.irt.map((x) => { const k = '+' + x, kesz_ = s.kocsi.includes(k); return `<li><label class="tetel${kesz_ ? ' kesz' : ''}"><input type="checkbox" id="kocsi-${e(k)}" data-t="kocsi" data-v="${e(k)}"${kesz_ ? ' checked' : ''}><span class="mi"><b>${e(x)}</b></span></label></li>`; }).join('')}</ul></div>` : ''}
    ${v.tetelek.length ? `<dl>${v.akcio ? `<div><dt>Akció nélkül</dt><dd>${ft(v.ossz + v.akcio)}</dd></div><div><dt>Spórolsz</dt><dd>\u2212${ft(v.akcio)}</dd></div>` : ''}<div class="fizet"><dt>${v.hianyzik.length ? 'Részösszeg' : 'Fizetendő'}</dt><dd>${ft(v.ossz)}</dd></div></dl>${nelkuli(s)}` : ''}
    ${kamra.length ? `<p>Nézd meg otthon: ${e(felsorol(kamra))}.</p>` : ''}</div>
    <div class="kuldes">${benn === n ? gomb('urit', '2', 'Kész, kiürítem a kosarat', { cl: 'fo-gomb' }) + (s.felkerult ? `<p>Felkerült a hűtőre${s.felkerult === 'tele' ? `, de csak ${FELIRHATO} felírt dolog fér rá.` : s.felkerult === 'ideig' ? ', de a böngésződ most nem tud menteni: a fül bezárásakor elvész.' : '. A kezdőlapon találod.'}</p>` : minden.every((k) => bennevan(s.allando, k)) ? '' : gomb('mindigre', '2', 'Ezeket mindig veszem', { cl: 'szoveg' })) : ''}${gomb('kuld', 'link', s.telefon ? 'Lista küldése' : 'Link másolása', { cl: benn === n ? 'szoveg' : 'fo-gomb' })}${s.masolt ? '<p>Kimásoltam. Illeszd be egy üzenetbe vagy e-mailbe.</p>' : ''}${gomb('kuld', 'szoveg', 'Másolás szövegként', { cl: 'szoveg' })}${s.telefon ? '' : gomb('nyomtatom', '1', 'Nyomtatás', { cl: 'szoveg' })}${gomb('lista', '0', 'Vissza a kosárhoz', { cl: 'szoveg' })}</div>
    ${s.kezi ? `<label class="kezi">Jelöld ki és másold:<textarea id="kezi" readonly rows="6">${e(listaszoveg(A, { v, bolt }, s))}</textarea></label>` : ''}`;
}
function listaszoveg(A, kep, s) {
  const { v, bolt } = kep || ARTALAN, irt = s.irt || [], nincsmeg = (k) => !s.kocsi?.includes(k), hatra = v.tetelek.filter((x) => nincsmeg(x.k)), irt_ = irt.filter((x) => nincsmeg('+' + x)), db = hatra.length + irt_.length, mind = !db || db === v.tetelek.length + irt.length, kell = mind ? v.tetelek : hatra;
  const l = kell.map((x) => { const h = A.hozzavalok[x.k]; return `${h.nev}, ${x.t ? vetel(x.t, x.q, h.me) : mertek(x.q, h.me)}`; });
  const arak = kell.filter((x) => x.t), hiany = kell.length - arak.length;
  return [`Bevásárlólista${bolt && ', ' + bolt}${arak.length ? `, ${mind ? '' : 'még '}${ft(arak.reduce((o, x) => o + x.ar, 0))}${hiany ? ` (${hianyos(hiany)})` : ''}` : ''}`, ...l, ...(mind ? irt : irt_)].join('\n').replaceAll('\u00a0', ' ');
}

// A mozgás. Minden itt van, ami animál; ha a látogató kikapcsolta, ugyanez a program mozgás nélkül teszi a helyére a dolgokat.
const $ = (sz, hol = document) => hol.querySelector(sz), $$ = (sz, hol = document) => [...hol.querySelectorAll(sz)];
const gyok = document.documentElement, nyugi = () => gyok.classList.contains('nyugi'), gep = () => matchMedia('(min-width: 62.5em)').matches;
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
// Amit a kosárba teszel, az a Kosár címkéig repül. Amit kiveszel, ugyanazon az úton jön vissza. A kedvenc tányér szívvel a közepén az Ételekig megy, és ott a szív egy pillanatra a menüpontra ül.
function kosarbaRepul(mi, vissza, m = mi?.getBoundingClientRect(), sziv) {
  const cel = $(`.menu [data-m=${sziv ? 'etelek' : 'kosar'}] .ik`);
  if (nyugi() || !cel || !m?.width) return;
  const c = cel.getBoundingClientRect(), kep = mi.cloneNode(true), mas = sziv ? document.createElement('i') : kep, meret = Math.min(m.width, m.height, 220), x0 = m.left + (m.width - meret) / 2, y0 = Math.max(0, m.top + (m.height - meret) / 2), dx = c.left + c.width / 2 - x0 - meret / 2, dy = c.top + c.height / 2 - y0 - meret / 2, iv = Math.min(120, 40 + Math.abs(dy) * 0.2);
  kep.removeAttribute('id'); if (sziv) { mas.className = 'szivvel'; mas.append(kep, sziv.cloneNode(true)); }
  mas.style.cssText = `position:fixed;z-index:20;object-fit:cover;${mi.tagName === 'IMG' ? 'border-radius:50%;' : ''}left:${x0}px;top:${y0}px;width:${meret}px;height:${meret}px;margin:0;pointer-events:none;view-transition-name:none`; document.body.append(mas);
  mas.animate(pontsor(18, (p) => ({ transform: `translate(${dx * p}px, ${dy * p - 4 * iv * p * (1 - p)}px) scale(${1 - 0.88 * p}) rotate(${p * (sziv ? 24 : 200)}deg)`, opacity: p > 0.9 ? 0.4 : 1 })), { duration: sziv ? 760 : 620, delay: sziv ? 160 : 0, fill: 'backwards', easing: 'cubic-bezier(.4,.1,.8,.8)', direction: vissza ? 'reverse' : 'normal' }).finished.finally(() => { mas.remove(); if (vissza) return visszatesz(mi); kileng(cel.closest('a'), 7); if (sziv) szivjel(cel.closest('a'), sziv); else pattan($('#kosardb'), 1.5); });
  if (vissza) kileng(cel.closest('a'), 5);
}

// Az érkezés a stíluslapból fut (.erkezes), a program később indul. Amit az első rajzoláskor kicserél, az ott folytatja, ahol a régi tartott, különben lassú telefonon eltűnne és újra jönne, ami már látszott.
const erkezesek = () => (document.getAnimations?.() || []).filter((a) => a.animationName);
function folytat(rajz) {
  if ($('.tanyerok')) return rajz(); // az asztalnak saját érkezése van, azt a forgatója figyeli
  const elotte = erkezesek(), t = elotte.find((a) => a.startTime !== null)?.startTime; if (!elotte.length) gyok.classList.remove('erkezes'); // már lement
  rajz(); if (t !== undefined) erkezesek().forEach((a) => { if (!elotte.includes(a)) a.startTime = t; });
  setTimeout(() => gyok.classList.remove('erkezes'), 1500);
}

// Visszalépve ezt a tányért teszi le: innen ment tovább
const visszatesz = (el) => { if (nyugi() || !el) return; const n = Math.min(0.14, 10 / el.clientWidth); el.animate([{ scale: 1 + n }, { scale: 1 - n / 5, offset: 0.65 }, { scale: 1 }], { duration: 420, easing: 'ease-out' }); };

// A kiválasztott tányér a helyére csúszik
const odacsuszik = (el, r) => { if (nyugi() || !el || !r.width) return; el.getAnimations().forEach((a) => a.cancel()); const u = el.getBoundingClientRect(), dx = r.left + r.width / 2 - u.left - u.width / 2, dy = r.top + r.height / 2 - u.top - u.height / 2; el.animate(pontsor(16, (p) => ({ transform: `translate(${dx * (1 - p)}px, ${dy * (1 - p) - 160 * p * (1 - p)}px) scale(${r.width / u.width + (1 - r.width / u.width) * p})` })), { duration: 520, easing: KIFUT }); el.style.zIndex = 9; setTimeout(() => { el.style.zIndex = ''; }, 200); }; // leérkezéskor már a gombja alatt van

// Leteszik az asztalra: fölötte lebeg, aztán koppan
const leteszi = (el, delay = 0) => { if (nyugi() || !el) return; el.getAnimations().forEach((a) => a.cancel()); el.animate([{ scale: 1.32, opacity: 0.45 }, { scale: 0.95, opacity: 1, offset: 0.55 }, { scale: 1.03, offset: 0.78 }, { scale: 1 }], { duration: 440, delay, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'backwards' }); };
// Ami lekerül, annak a másolata mozog tovább az oldal fölött. A rajzolás előtt kell elkérni, és a rajzolás után elindítani.
function masolat(el, kepek, ido_) {
  const r = el?.getBoundingClientRect(); if (nyugi() || !r?.width) return null;
  const m = el.cloneNode(true); for (const x of [m, ...$$('[id]', m)]) x.removeAttribute('id'); m.inert = true; m.setAttribute('aria-hidden', 'true');
  m.style.cssText = `position:fixed;z-index:8;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;margin:0;pointer-events:none;animation:none;transition:none`;
  return () => { document.body.append(m); m.animate(kepek, { ...ido_, fill: 'forwards' }).finished.finally(() => m.remove()); };
}
const kigurul = (el) => masolat(el, [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.55 }, { transform: 'translateX(-130px) rotate(-220deg)', opacity: 0 }], { duration: 460, easing: 'cubic-bezier(.5,0,.8,.6)' });

// Egy tányér átrepül a másik nézetbeli helyére. Másolat megy az oldal fölött, hogy egyik réteg se vágja le.
function atrepul(el, r) {
  if (r && !nyugi() && gyok.classList.contains('erkezes')) gyok.classList.add('honnan-tany'); // a választott tányér helye már áll, a többi utána érkezik: mozgó célhoz mérve ferdén és rossz helyre érne le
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
const TEMALAP = [{ opacity: 0, transform: 'perspective(60rem) rotateX(-55deg)' }, { opacity: 1, transform: 'none' }];
// A tematikák lapja a sávból nyílik le, és sorban rákerülnek a tányérok; bezárva visszahajlik. A másolat a lap helyén marad, hogy a fejléc alatt tűnjön el.
const lecsuk = (ul) => { if (nyugi() || !ul) return; ul.animate(TEMALAP, { duration: 340, easing: KIFUT }); $$('li', ul).forEach((x, i) => { $('.tany', x).animate([{ opacity: 0, transform: 'translate(-30px, -34px) rotate(-70deg) scale(.6)' }, { opacity: 1, offset: 0.5 }, { transform: 'none' }], { duration: 420, delay: 60 + i * 28, easing: KIFUT, fill: 'backwards' }); $('span', x).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: 160 + i * 28, fill: 'backwards' }); }); };
const felcsuk = (ul, viszi) => { if (nyugi() || !ul) return null; const h = ul.parentElement, m = ul.cloneNode(true); if (viszi) $(`[data-tema="${viszi}"] .tany`, m).style.visibility = 'hidden'; m.inert = true; m.setAttribute('aria-hidden', 'true'); m.className = 'megy'; return () => { const sav = h.parentElement; sav.style.zIndex = 5; /* a visszahajló lap a Teljes asztal címkéje fölött marad */ h.append(m); m.animate([...TEMALAP].reverse(), { duration: 200, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' }).finished.finally(() => { m.remove(); sav.style.zIndex = ''; }); }; };
const VALASZTO = '.fulek, .fulsor, .temak, .csik, .boltok, .sorok, .panel [role=group]', SZAM = '.hanyan b, .tetelar b, .tetelsor .mi small, .boltsor .ar, .tar b, .cedula strong, .sorok em, .papir .hany', NYILO = '.panel, .napvalaszto, .atkerul, .maskosar, .eteltette';
const kivalasztott = (hol) => $('[aria-pressed=true], [aria-selected=true], [aria-current=true]', hol), latszik = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; };
const sornev = (hol) => (hol.closest('.panel')?.id || '') + (hol.getAttribute('aria-label') || hol.className), szamnev = (el) => (el.closest('[id]:not(main, section)')?.id || '') + el.tagName + el.className;
const benne = (el, hol) => { const a = el.getBoundingClientRect(), b = hol.getBoundingClientRect(); return { x: a.left - b.left + hol.scrollLeft, y: a.top - b.top, w: a.width, h: a.height }; };
// Mi van a napon (étel, ajánlott étel vagy üres tányér), és a napon belül hol
const napi = () => new Map($$('.napok :is(.fogas, .ujhely)').map((x) => {
  const nap = x.closest('.nap'), n = nap.getBoundingClientRect(), r = x.getBoundingClientRect(), etele = x.dataset.mi;
  return [nap.id + (etele || (x.matches('.ajanl') ? '+' + x.id : '+')), { x: x.closest('.ajanlott') || x, etele, bal: r.left - n.left, fent: r.top - n.top, ny: x.getAttribute('aria-expanded') }];
}));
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
  for (const [id, x] of e.nyilt) if (!most_.some((y) => y.id === id)) csukodik(x, x.matches('.eteltette') ? $('.kosaretel') : document.getElementById(id.replace('panel-', 'sor-').replace('nv-', 'nap-')));
  $$('.vonal').forEach((x) => { const r = e.vonal.get(x.closest('.panel').id); if (r && r !== x.getAttribute('d')) rajzolodik(x); });
  let i = 0; for (const [k, m] of napi()) { // ami új a napon, az begurul; ami arrébb került, odacsúszik; az üres tányér utoljára jön, a plusz jele nyitáskor ferdére fordul
    const volt = e.nap.get(k), mi = $('.tany, .helye', m.x);
    if (!volt) { if (m.etele) kioszt(mi, i++ * 60); else { mi.animate([{ opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1 }], { duration: 340, delay: 220, easing: RUGO, fill: 'backwards' }); $$('.tnev, small, .csere', m.x).forEach((y) => y.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: 260, fill: 'backwards' })); } continue; }
    const dx = volt.bal - m.bal, dy = volt.fent - m.fent; if (Math.abs(dx) + Math.abs(dy) > 2) m.x.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 420, easing: KIFUT });
    if (!m.etele && volt.ny !== m.ny) $('b', m.x).animate([{ rotate: volt.ny === 'true' ? '45deg' : '0deg' }, { rotate: m.ny === 'true' ? '45deg' : '0deg' }], { duration: 300, easing: RUGO });
  }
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
// A menüpontra ült szív: megjelenik, dobban, és elhalványul
function szivjel(hol, sziv) { $('.szivjel', hol)?.remove(); const j = document.createElement('i'); j.className = 'szivjel'; j.append(sziv.cloneNode(true)); hol.append(j); j.animate([{ scale: 0 }, { scale: 1.3, offset: 0.1 }, { scale: 1, offset: 0.18 }, { scale: 1.2, offset: 0.26 }, { scale: 1, offset: 0.34 }, { scale: 1, opacity: 1, offset: 0.85 }, { scale: 0.6, opacity: 0 }], { duration: 2000, easing: 'ease-out' }).finished.finally(() => j.remove()); }
// A szív kettőt dobban
const dobban = (el) => { if (!nyugi() && el) el.firstElementChild.animate([{ scale: 0.6 }, { scale: 1.35, offset: 0.3 }, { scale: 1, offset: 0.5 }, { scale: 1.18, offset: 0.7 }, { scale: 1 }], { duration: 620, easing: 'ease-out' }); };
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
  await Promise.all(anim.map((a) => a.finished)).then(() => { leall(); feldob(); }, () => {}); // eddig tart a nyitó, akkor is, ha átugorják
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
  addEventListener('keydown', (ev) => { if (!hely.offsetParent || hely.inert || ev.altKey || ev.ctrlKey || ev.metaKey || ev.target.closest('input, textarea, [role=tab], [role=slider]')) return; if (ev.key === 'ArrowRight') lep(1); if (ev.key === 'ArrowLeft') lep(-1); });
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
  const palya = $('#palya'), hely = $('#szalag'), bal = $('.balra', palya), jobb = $('.jobbra', palya), szij = $('.szij'), K = []; let ut = 0, szel = 0, eleje = 0, huz = null, elso = true, csuszik = null;
  const W = () => (gep() ? 10.5 : 9) * parseFloat(getComputedStyle(gyok).fontSize), kezd = () => palya.clientWidth - W() - (gep() ? 160 : 2);
  const hatar = () => { const max = K.length * W(); return [Math.min(max, Math.max(0, kezd() - 12)), max]; }, fogva = (u) => { const [min, max] = hatar(); return Math.min(max, Math.max(min, u)); };
  // A nyilak csak akkor látszanak, ha arra van még áru
  const nyilak = () => { const x = kezd() - ut, w = W(), volt = document.activeElement; bal.hidden = x >= 0; jobb.hidden = x + K.length * w <= palya.clientWidth + 1; if (volt?.hidden) (volt === bal ? jobb : bal).focus({ preventScroll: true }); };
  const helyez = () => { const w = szel = W(); eleje = kezd(); nyilak(); palya.style.setProperty('--w', w + 'px'); palya.style.setProperty('--osz', w / 4 + 'px'); palya.style.setProperty('--fx', kezd() + 'px'); K.forEach((x, i) => { x.el.style.transform = `translateX(${kezd() + i * w - ut}px)`; }); szij.style.backgroundPositionX = (-ut % (w / 4)) + 'px'; };
  // Görgetéskor minden áru rögtön az új helyére kerül, és az egész egy rétegként csúszik oda: ami közben lekerül, az nem viheti félre. megall: ha hozzáérnek vagy máshová küldik, onnan folytatódik, ahol épp tart.
  const megall = () => { if (!csuszik) return; const { d, l } = csuszik; ut -= d * (1 - (l[0].effect.getComputedTiming().progress ?? 1)); l.forEach((a) => a.cancel()); szij.style.removeProperty('--tul'); csuszik = null; helyez(); };
  const gorget = (cel, ido_ = 420, felenel) => {
    megall(); const d = cel - ut; ut = cel; helyez(); if (nyugi() || Math.abs(d) < 1) return felenel?.();
    szij.style.setProperty('--tul', Math.ceil((4 * Math.abs(d)) / szel) * (szel / 4) + 'px'); // egész rovátkányival hosszabb szíj, hogy a széle ne lógjon be
    const l = [hely, szij].map((x) => x.animate([{ translate: d + 'px 0' }, { translate: '0 0' }], { duration: ido_, easing: 'cubic-bezier(.455,.03,.515,.955)', composite: 'add' })); csuszik = { d, l };
    l[0].onfinish = () => { szij.style.removeProperty('--tul'); csuszik = null; }; if (felenel) setTimeout(felenel, ido_ / 2);
  };
  const villan = () => nyugi() || $('.feny i').animate([{ opacity: 1, width: '9px' }, { opacity: 0.6, width: '3px' }], { duration: 260 });
  const lapja = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; };
  const jelez = (y, x) => { const g = $('.vedd', y.el); g.textContent = x.jel; g.setAttribute('aria-label', x.cimke); };
  // Az árucímke alján a kis tányérok mutatják, melyik ételhez kell. Ha csak ezek változnak, a címke nem fordul át, mert az az ár jele: az új tányér ráugrik.
  const tanyoz = (y, html, uj_) => { const l = $('.lap', y.el), volt = $$('.kistany .tany', l).map((x) => x.getAttribute('src')); $('.kistany', l)?.remove(); y.tany = html; if (!html) return; l.insertAdjacentHTML('beforeend', html); if (uj_ && !nyugi()) $$('.kistany .tany', l).filter((x) => !volt.includes(x.getAttribute('src'))).forEach((x) => x.animate([{ scale: 0 }, { scale: 1.25, offset: 0.6 }, { scale: 1 }], { duration: 340, easing: 'ease-out' })); };
  const oda = (i, ido_) => { const w = W(), x = kezd() + i * w - ut; if (x < 0 || x > palya.clientWidth - w) gorget(fogva(kezd() + (i + 1) * w - palya.clientWidth / 2), ido_); };
  // Levenni csak a gombjával lehet, az árut magát húzni és nézegetni szokták
  function uj(x, gomb, i) {
    const el = document.createElement('div'); el.className = 'aru'; el.innerHTML = x.rajz + x.lap + '<button type="button" class="vedd"></button>'; $('.vedd', el).id = 'aru-' + x.k; $('.vedd', el).addEventListener('click', (ev) => { if (!ev.detail || !huz?.volt) kivesz(x.k); });
    const y = { k: x.k, el, lap: x.lap }, w = W(); jelez(y, x); tanyoz(y, x.tany); el.classList.toggle('halv', !!x.halv); if (gomb) { megall(); ut = K.length * w; } hely.insertBefore(el, gomb ? null : K[i]?.el || null); K.splice(gomb ? K.length : i, 0, y); helyez();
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
  palya.addEventListener('pointerdown', (ev) => { megall(); huz = { x: ev.clientX, ut, volt: false, le: true }; });
  addEventListener('pointermove', (ev) => { if (!huz?.le) return; const d = ev.clientX - huz.x; if (Math.abs(d) > 6) huz.volt = true; if (huz.volt) { ut = fogva(huz.ut - d); helyez(); } });
  palya.addEventListener('wheel', (ev) => { const d = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.shiftKey ? ev.deltaY : 0; if (!d) return; ev.preventDefault(); ut = fogva(ut + d); helyez(); }, { passive: false });
  const lap2 = (irany) => gorget(fogva(ut + irany * Math.max(1, Math.floor(palya.clientWidth / W()) - 1) * W()), 320); bal.addEventListener('click', () => lap2(-1)); jobb.addEventListener('click', () => lap2(1));
  const fel = () => { if (huz) huz.le = false; }; addEventListener('pointerup', fel); addEventListener('pointercancel', fel);
  palya.addEventListener('focusin', (ev) => { const i = K.findIndex((x) => x.el.contains(ev.target)); if (i >= 0) oda(i, 200); });
  // Elforgatva más széles egy áru és a pálya is: a bal szélen ugyanaz marad, és ha a fókusz egy árun áll, az is látszik
  addEventListener('resize', () => { ut = fogva(((ut - eleje) / szel) * W() + kezd()); helyez(); const i = K.findIndex((x) => x.el.contains(document.activeElement)); if (i >= 0) oda(i, 1); });
  return {
    // A kiválasztott étel első hozzávalója kerül a szalag bal szélére, és a hozzávalók sorban felugranak
    mutat() { const l = K.filter((x) => !x.el.matches('.halv')); if (!l.length) return; gorget(fogva(kezd() + K.indexOf(l[0]) * W() - 12), 460); if (!nyugi()) l.slice(0, 8).forEach((x, i) => $('.rajz', x.el).animate([{ transform: 'none' }, { transform: 'translateY(-14px) scale(1.05)', offset: 0.4 }, { transform: 'scale(1.06,.93)', offset: 0.8 }, { transform: 'none' }], { duration: 360, delay: 200 + i * 60 })); },
    // Az új állapothoz igazítja a szalagot. Visszaadja, mennyi idő múlva ér az áru a fény alá: addig vár a kassza.
    frissit(l, gomb) {
      let var_ = 0; helyez();
      K.filter((y) => !l.some((x) => x.k === y.k)).forEach(el);
      for (const [i, x] of l.entries()) {
        const y = K.find((z) => z.k === x.k);
        if (!y) { var_ = Math.max(var_, uj(x, gomb, i)); continue; }
        jelez(y, x); y.el.classList.toggle('halv', !!x.halv); if (y.lap === x.lap) { if (y.tany !== x.tany) tanyoz(y, x.tany, true); continue; }
        y.lap = x.lap; y.tany = x.tany; const regi = $('.lap', y.el); fordit(regi, () => { const u = lapja(x.lap); regi.className = u.className; regi.innerHTML = u.innerHTML; tanyoz(y, y.tany); }); // mire átfordul, az étel már kikerülhetett
        if (gomb?.dataset.v === x.k) { oda(K.indexOf(y), 260); villan(); if (!nyugi()) $('.rajz', y.el).animate([{ transform: 'none' }, { transform: 'translateY(-16px) scale(1.06)', offset: 0.45 }, { transform: 'scale(1.06,.92)', offset: 0.85 }, { transform: 'none' }], { duration: 380 }); }
      }
      if (elso && l.length) { ut = hatar()[0]; helyez(); if (gyok.classList.contains('erkezes')) { for (const x of [hely, $('.szij')]) x.animate([{ translate: palya.clientWidth + 'px 0' }, { translate: '0 0' }], { duration: 900, easing: 'cubic-bezier(.55,0,.25,1)' }); setTimeout(villan, 430); } } elso = false; // megnyitáskor az első áru látszik, nem az utolsó; érkezéskor az egész szalag egy rétegként gördül be, hogy közben húzni is lehessen, és lassan indul, hogy ne az áttűnés alatt érjen be
      return var_;
    },
  };
}
// A polc címkéi átfordulnak, ha másik bolt lett a legolcsóbb
// Több áru egyszerre: sorban a szalagra esnek
function raesik(l) {
  if (!nyugi()) l.slice(0, 12).forEach((k, i) => $('.rajz', document.getElementById('aru-' + k)?.closest('.aru') || document.createElement('i'))?.animate([{ transform: 'translateY(-130px)', opacity: 0 }, { transform: 'none', opacity: 1, offset: 0.62 }, { transform: 'scale(1.08,.86)', offset: 0.78 }, { transform: 'none' }], { duration: 460, delay: 60 + i * 80, easing: 'ease-in', fill: 'backwards' }));
}
// Új cetli a hűtőn: becsúszik, és rákattan a mágnes
function hutore(hol) {
  if (nyugi()) return; const c = $('.cetli', hol), m = $('.magnes', hol);
  new IntersectionObserver((l, o) => { if (!l.some((x) => x.isIntersecting)) return; o.disconnect(); c.animate([{ transform: 'translateY(-60px) rotate(7deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: 120, easing: KIFUT, fill: 'backwards' }); m.animate([{ scale: 2.4, opacity: 0 }, { scale: 0.86, opacity: 1, offset: 0.7 }, { scale: 1 }], { duration: 340, delay: 480, easing: 'ease-in', fill: 'backwards' }); }, { threshold: 0.4 }).observe($('.cetlihely', hol));
}
function polccsere(hol, html) {
  const t = document.createElement('div'); t.innerHTML = html; const uj = [...t.children], regi = [...hol.children];
  if (regi.length !== uj.length || regi.some((x, i) => x.id !== uj[i].id || !x.classList.contains('polcaru'))) { hol.innerHTML = html; hol.parentElement.scrollLeft = 0; beuszik([...hol.children].slice(0, 10), 0, 35); return; }
  regi.forEach((x, i) => { const u = uj[i], a = $('.lap', x), b = $('.lap', u), p = $('.lepteto', x), q = $('.lepteto', u); x.className = u.className; $('.polcgomb', x).setAttribute('aria-label', $('.polcgomb', u).getAttribute('aria-label')); if (p && q) $('b', p).textContent = $('b', q).textContent; else { p?.remove(); if (q) x.append(q); } if (FORDUL.has(a) || a.outerHTML !== b.outerHTML) fordit(a, () => { a.className = b.className; a.innerHTML = b.innerHTML; }, Math.min(i, 8) * 45); });
}
// A kassza számlálója a régi összegről pörög az újra
function porog(el, honnan) {
  const ide = +el.dataset.szam, t0 = most(); if (nyugi() || honnan === ide) return;
  const meret = (x) => { el.style.setProperty('--h', ft(x).length); el.classList.toggle('hosszu', x > 9999); }; meret(Math.max(honnan, ide)); // lefelé pörögve a hosszabb szám férjen el
  fuss((t) => { if (!el.isConnected) return false; const p = Math.min(1, (t - t0) / 340), q = 1 - (1 - p) ** 3; el.textContent = ft(honnan + (ide - honnan) * q); if (p < 1) return undefined; meret(ide); return false; });
}
// A nyugta szakaszosan csúszik ki a nyomtatóból
const nyomtat = (el) => nyugi() || el.animate([{ clipPath: 'inset(0 0 100% 0)', translate: '0 -24px' }, { clipPath: 'inset(0 0 -40px 0)', translate: '0 0' }], { duration: 900, easing: 'steps(18, end)' });

// Végigvezetés: az első belépéskor felajánljuk, utána a fejléc kérdőjele indítja, mindig attól a laptól, ahol éppen áll.
// Minden megálló egy valódi rész a valódi lapon: azt világosítjuk ki, a többi elsötétül. Semmit nem állít át és semmit nem tesz a kosárba.
// lap: melyik lapon van; ut: innen nyílik, ha nem ott vagyunk; mit: mi világos (több rész együtt is lehet); elo: ha előbb elő kell hozni
const MEGALLOK = [
  { lap: 'kezdo', ut: () => 'index.html', mit: '.sav.nyitva .cimkek', cim: 'Ugyanaz a vacsora, boltonként', szov: 'Ennyibe kerül ma minden, ami kell hozzá. A zöld a legolcsóbb.' },
  { lap: 'etelek', ut: () => 'etelek.html', mit: '.etelfej, .keres', cim: 'Keress vagy szűrj', szov: 'Írj be egy ételt vagy egy hozzávalót. A Szűrésnél megadhatod, mennyi pénz és idő van rá, és mit nem esztek.' },
  { lap: 'akciok', ut: () => 'akciok.html', mit: '.elso', cim: 'Ami ma akciós', szov: 'Ott az étel is, ami lesz belőle. A Kosárba gombbal rögtön viheted.' },
  { lap: 'asztal', ut: () => `recept/${A.ma.id}.html`, mit: '.tanyer.elol .tany, .nagygomb', cim: 'Az asztal körbeforog', szov: 'Húzd oldalra, és jön a következő étel. A Teljes asztal gomb egyszerre mutatja mindet.' },
  { lap: 'asztal', ut: () => `recept/${A.ma.id}.html`, mit: '.fulsor', cim: 'Minden az ételről', szov: 'Mi kell bele, mi illik mellé, melyik boltban mennyi, és hogyan készül. Pipáld ki, ami van otthon, és az ára lejön.' },
  { lap: 'asztal', ut: () => `recept/${A.ma.id}.html`, mit: '.alul', cim: 'Hányan esztek?', szov: 'A létszámmal együtt változik az ár. Innen egy koppintással minden hozzávaló a kosárba kerül.' },
  { lap: 'kosar', ut: () => 'kosar.html', elo: () => s.lista && all({ lista: false }), mit: '.polc h2, .polc .kereso, .polc .fulek, .polcaru:nth-child(-n + 6) .hely', cim: 'Egy kosár, egy bolt', szov: 'Vedd le a polcról, ami még kell, vagy keress rá. Megmutatjuk, hol a legolcsóbb az egész együtt, és ha kéred, csak a közeli boltokkal számolunk.' },
  { lap: 'heti', ut: () => 'heti.html', mit: '.hetfej', cim: 'A hét vacsorái egyszerre', szov: 'Válassz egy hetet, cseréld ki, ami nem tetszik, vagy tegyél egy naphoz még egy ételt. Az egész egyszerre mehet a kosárba.' },
  { mit: '#sugo', cim: 'Ennyi az egész', szov: 'Ha elakadsz, a kérdőjelnél bármikor újra végignézheted.' },
];
let vez = null; // { i, el, hatter, orak }
const vanhelye = (el) => { const q = el.getBoundingClientRect(); return q.width > 1 && q.height > 1; };
const reszei = (m) => $$(m.mit).filter(vanhelye);

function vezet(i) {
  const m = MEGALLOK[i]; if (!m) return vezvege();
  if (m.lap === lap) m.elo?.();
  if (m.lap && (m.lap !== lap || (lap === 'asztal' && !(s.nyit && !s.nagy && reszei(m).length)))) { // másik lapon folytatódik: a következő lap innen tudja, hol tart
    const ut = m.ut(); if (!location.pathname.endsWith('/' + ut)) { menet.ir('vezet', i); menet.ir('nyito', 1); location.href = (A.gyoker || '') + ut; return; }
    if (lap === 'asztal') all({ nyit: true, nagy: false });
  }
  if (!vez) {
    const el = document.createElement('div'); el.className = 'vezeto'; el.innerHTML = '<i class="fenykor"></i>'; document.body.append(el); vez = { el, orak: [] };
    [...document.body.children].forEach((x) => { if (x !== el && !x.inert) { x.inert = true; x.dataset.vezetve = ''; } });
    el.addEventListener('keydown', (ev) => { const uj = { Escape: -9, ArrowRight: 1, ArrowLeft: -1 }[ev.key]; if (ev.key !== 'Tab') ev.stopPropagation(); if (ev.key === 'Enter' && ev.target.matches('.vezkartya')) vezet(vez.i + 1); if (!uj) return; ev.preventDefault(); if (uj === -9) vezvege(); else if (vez.i + uj >= 0) vezet(vez.i + uj); });
    el.addEventListener('click', (ev) => { const mi = ev.target.closest('button')?.dataset.vez; if (mi === 'ki') vezvege(); else if (mi) vezet(vez.i + +mi); });
    ['resize', 'scroll'].forEach((x) => addEventListener(x, vezkovet, { passive: true }));
  }
  vez.i = i; vez.orak.forEach(clearTimeout); const utolso_ = i === MEGALLOK.length - 1;
  $('.vezkartya', vez.el)?.remove(); const k = document.createElement('div'); k.className = 'vezkartya'; k.tabIndex = -1; k.setAttribute('role', 'dialog'); k.setAttribute('aria-modal', 'true'); k.setAttribute('aria-labelledby', 'vezcim'); k.setAttribute('aria-describedby', 'vezszov');
  k.innerHTML = `<h2 id="vezcim">${m.cim}</h2><button type="button" class="g x" data-vez="ki" aria-label="Kilépek">\u00d7</button><p id="vezszov">${m.szov}</p><div class="vezsor"><span class="halk">${i + 1} / ${MEGALLOK.length}</span>${i ? '<button type="button" class="g keretes" data-vez="-1">Vissza</button>' : ''}<button type="button" class="g fo-gomb" data-vez="${utolso_ ? 'ki' : 1}">${utolso_ ? 'Kész' : 'Tovább'}</button></div>`;
  vez.el.append(k);
  vezhely(true); vez.orak = [60, 200, 500, 900, 1400].map((t) => setTimeout(vezhely, t, false)); // ami még a helyére csúszik vagy most töltődik be, azt a fény követi
  k.focus({ preventScroll: true });
}
// A fénykör a látható részre áll, a szöveg alá vagy fölé kerül, amerre van hely; ha sehol nincs, a képernyő aljára
const vezkovet = () => vezhely(false);
function vezhely(gorget) {
  if (!vez) return;
  const mert = () => reszei(MEGALLOK[vez.i]).map((x) => x.getBoundingClientRect()), kor = $('.fenykor', vez.el), k = $('.vezkartya', vez.el), V = gyok.clientWidth, M = innerHeight, R = 6; let l = mert();
  if (gorget && l.length) { // úgy álljon, hogy a rész és a szöveg együtt elférjen, és ne csússzon a fent rögzített fejléc vagy kassza alá
    const h = k.offsetHeight + 26, t = Math.min(...l.map((q) => q.top)), b = Math.max(...l.map((q) => q.bottom)), fent = gep() ? $('.fej').offsetHeight + 8 : lap === 'kosar' ? $('.kassza').offsetHeight + 14 : 14;
    if (t < (scrollY ? fent : 0) || b > M - 12 || (b + h > M && t - h < 0)) { scrollBy({ top: t - Math.max(fent, (M - (b - t) - h) / 2), behavior: 'instant' }); l = mert(); }
  }
  const [x0, y0, x1, y1] = l.length ? [Math.max(R, Math.min(...l.map((q) => q.left)) - R), Math.max(R, Math.min(...l.map((q) => q.top)) - R), Math.min(V - R, Math.max(...l.map((q) => q.right)) + R), Math.min(M - R, Math.max(...l.map((q) => q.bottom)) + R)] : [V / 2, M / 2, V / 2, M / 2];
  kor.style.cssText = `left:${x0}px;top:${y0}px;width:${Math.max(0, x1 - x0)}px;height:${Math.max(0, y1 - y0)}px`;
  const { offsetWidth: w, offsetHeight: h } = k, x = Math.max(12, Math.min(V - w - 12, (x0 + x1 - w) / 2)), y = y1 + 14 + h <= M - 12 ? y1 + 14 : y0 - 14 - h >= 12 ? y0 - 14 - h : M - h - 12;
  k.style.left = x + 'px'; k.style.top = y + 'px';
}
function vezvege() {
  menet.ir('vezet', null); if (!vez) return;
  vez.orak.forEach(clearTimeout); ['resize', 'scroll'].forEach((x) => removeEventListener(x, vezkovet)); vez.el.remove(); vez = null;
  $$('[data-vezetve]').forEach((x) => { x.inert = false; delete x.dataset.vezetve; }); document.getElementById('sugo').focus({ preventScroll: true });
}

// Az ajánlat a kérdőjelből nyílik, és oda is csukódik vissza: így az is látja, hol keresse később, akinek most nem kell. Egyszer jelenik meg, és nem takarja el azt, amiért jött.
function ajanlom() {
  if (tar.olvas('sugo') || (lap === 'kosar' && (s.lista || s.idegen))) return; // aki listát kapott, vásárolni jött
  tar.ir('sugo', 1);
  const el = document.createElement('section'), gomb_ = document.getElementById('sugo'); el.className = 'ajanlat'; el.setAttribute('aria-labelledby', 'ajcim');
  el.innerHTML = '<h2 id="ajcim">Először jársz itt?</h2><p>Egy perc alatt végigvezetünk.</p><div class="vezsor"><button type="button" class="g szoveg" data-aj="0">Nem kell</button><button type="button" class="g fo-gomb" data-aj="1">Mutasd</button></div>';
  $('.fej').after(el); if (!nyugi()) el.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: RUGO });
  const el_ = () => el.remove(); addEventListener('pagehide', el_, { once: true });
  el.addEventListener('click', (ev) => {
    const mi = ev.target.closest('[data-aj]')?.dataset.aj; if (!mi) return; if (mi === '1') { el_(); return vezet(0); }
    gomb_.focus({ preventScroll: true }); hirek.textContent = 'Rendben. A súgót a kérdőjelnél bármikor megtalálod.';
    if (nyugi()) return el_(); el.style.pointerEvents = 'none';
    el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.1)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' }).finished.then(() => { el_(); gomb_.animate([{ scale: 1 }, { scale: 1.3 }, { scale: 1 }], { duration: 420, easing: RUGO }); });
  });
}
function sugoindit(nyitas) {
  document.getElementById('sugo').addEventListener('click', () => { $('.ajanlat')?.remove(); tar.ir('sugo', 1); vezet(Math.max(0, MEGALLOK.findIndex((m) => m.lap === lap))); });
  addEventListener('pageshow', (ev) => { if (ev.persisted) vezvege(); });
  const i = menet.olvas('vezet'); menet.ir('vezet', null);
  if (Number.isInteger(i) && MEGALLOK[i]?.lap === lap) return vezet(i);
  nyitas.then(() => setTimeout(ajanlom, 500));
}

// A böngészőben futó rész: állapot, kattintások, frissítés, megosztás. A mozgás a mozgas.js-ben van.



const A = window.ADAT, D = document.body.dataset, lap = D.lap;
// A tárolóhoz hozzányúlni is dobhat hibát (tiltott sütik), ezért a kikeresése is a try-on belül van.
// Ilyenkor a lap neve (window.name) viszi át az adatot egyik oldalról a másikra, így a kosár a fül bezárásáig megmarad.
// Betelt tárolónál olvasni lehet, írni nem: ami a lap nevében van, az a frissebb, és az első sikeres mentés törli onnan.
const nevbol = () => { try { return window.name.startsWith('kajapenz:') ? JSON.parse(window.name.slice(9)) : {}; } catch { return {}; } };
// A menü alatti sötét csík: egymás alatt az, amiről a látogatónak tudnia kell. A magasságát a --csik viszi tovább, hogy az ablakhoz igazított lapok alja ne lógjon ki.
const fennall = {}; let csikor;
function felulre(k, html) { if (fennall[k] === html) return; fennall[k] = html; const el = document.getElementById('regiar'); el.innerHTML = Object.values(fennall).filter(Boolean).map((x) => `<span>${x}</span>`).join(''); el.hidden = !el.innerHTML; if (!csikor) { csikor = new ResizeObserver(() => gyok.style.setProperty('--csik', el.offsetHeight + 'px')); csikor.observe(el); } }
const tarolo = (nev_) => ({
  olvas(k) { const n = nevbol(); if (Object.hasOwn(n, k)) return n[k]; try { return JSON.parse(window[nev_].getItem('kajapenz.' + k)); } catch { return null; } },
  // Visszaadja, hogy megmarad-e akkor is, ha a fület bezárják
  ir(k, v) {
    const { [k]: regi, ...n } = nevbol();
    try { window[nev_].setItem('kajapenz.' + k, JSON.stringify(v)); if (regi !== undefined) window.name = 'kajapenz:' + JSON.stringify(n); return true; } catch { window.name = 'kajapenz:' + JSON.stringify({ ...n, [k]: v }); if (nev_ === 'localStorage' && ['kosar2', 'allando', 'kedvenc'].includes(k) && v.length) felulre('mentes', 'A böngésződ most nem tud menteni. Amit itt összeraksz, a fül bezárásakor elvész.'); return false; }
  },
});
const tar = tarolo('localStorage'), menet = tarolo('sessionStorage');
const NEZET = { asztal: asztalnezet, etelek: etellap, akciok: akciolap, heti, kosar: kosarlap };

/* ---------- A közös kosár: minden lap ugyanazt írja és olvassa ---------- */
// irt: amit a látogató maga írt fel, ár nélkül. het: a heti menüből betett ételek. csere: a kézzel választott termék, csak addig él, amíg az áru a kosárban van. bolt: az első áruval eldől, onnantól csak a látogató válthat; ha máshol olcsóbb, a kassza szól.
const URESKOS = { et: [], het: [], db: {}, irt: [], bolt: null, vart: null, csere: {}, kocsi: [] };
const artalan = (k) => !Object.keys(k.db).length; // nincs benne semmi, amihez bolt kellene: üres, vagy csak felírt dolgok vannak benne
const bolttal = ({ csere, ...k_ }, kartya) => { const k = { ...k_, csere: Object.fromEntries(Object.entries(csere).filter(([x]) => k_.db[x.split('.')[0]])) }; return artalan(k) ? { ...k, bolt: null, vart: null } : k.bolt ? k : { ...k, bolt: kosarkep(A, { bolt: null, csere: k.csere, megvan: [], kartya }, kerekit(A, k.db)).bolt }; };
const kosara = ({ et = [], het = [], db = {}, irt = [], bolt = null, vart = null, csere = {}, kocsi = [] }, kartya = !!jofo().kartya) => bolttal({ et, het, db, irt, bolt, vart, csere, kocsi }, kartya);
// A kosár 2026 decembere óta a „kosar2” kulcsban van. Egy frissítés előtt nyitva felejtett lap még a régibe ír, és amit nem ismer (új áru, felírt dolog), azt kidobná belőle.
// Ezért a kettő sosem közös: ami a régiben megjelenik, azt itt hozzátesszük, és onnan töröljük.
function kosolvas() {
  const k = cimbol(A, tar.olvas('kosar2') || ''), regi = tar.olvas('kosar'); if (!regi) return kosara(k);
  const mind = kosara(osszeont(k, cimbol(A, regi))); tar.ir('kosar', '');
  if (!kosir(mind)) tar.ir('kosar', regi); // betelt a tároló: a régi maradjon meg, különben a fül bezárásával az egész elveszne
  return mind;
}
const kosnev = (k, tobbi) => cimbe({ rv: k.et.map((x) => lenyomat(A, x)), et: k.et, het: k.het, db: k.db, irt: k.irt, bolt: k.bolt, vart: k.vart, csere: k.csere, kocsi: k.kocsi, ...tobbi });
function kosir(k) { const megvan = tar.ir('kosar2', ures(k) ? '' : kosnev({ ...kosara(k), kocsi: k.kocsi.filter((x) => k.db[x] || k.irt.includes(x.slice(1))) })); jelveny(k); return megvan; }
// Amit mindig vesz: ugyanabban a formában, mint a kosár, de bolt nélkül, és csak ezen a készüléken
const URESLISTA = { db: {}, irt: [], csere: {} };
const mindigolvas = () => { const { db = {}, irt = [], csere = {} } = cimbol(A, tar.olvas('allando') || ''); return { db, irt, csere }; };
const mindigir = ({ db, irt, csere }) => { const l = { db, irt, csere: Object.fromEntries(Object.entries(csere).filter(([x]) => db[x.split('.')[0]])) }; tar.ir('allando', ures(l) ? '' : cimbe(l)); return l; };
// A lista árai a legutóbbi napról, amikor itt járt. A mai napot is megjegyezzük, holnap az lesz a régi.
function mindigregi(l, kartya) {
  const o = tar.olvas('allandolattam'), regi = (Array.isArray(o) ? o : []).filter((x) => /^\d{4}-\d\d-\d\d$/.test(x?.nap) && x.nap < A.nap && x.ar && typeof x.ar === 'object').at(-1);
  tar.ir('allandolattam', [...(regi ? [regi] : []), { nap: A.nap, kartya, ar: mindigarak(A, l, kartya) }]);
  return regi?.kartya === kartya ? Object.fromEntries(Object.entries(regi.ar).filter(([, x]) => Array.isArray(x) && x[1] > 0)) : {};
}
const kedvencek = () => { const l = tar.olvas('kedvenc'); return Array.isArray(l) ? [...new Set(l)].filter((id) => A.receptek.some((r) => r.id === id)) : []; };
function jelveny(k) {
  const el = document.getElementById('kosardb'), n = Object.keys(k.db).length + k.irt.length;
  el.hidden = !n; el.textContent = n; el.parentElement.setAttribute('aria-label', n ? `Kosár, ${n} tétel` : 'Kosár');
}

function alap() {
  const kozos = { kedvenc: [], fo: 4, kartya: false, bolt: null, csere: {}, megvan: [], nem: [], kos: URESKOS };
  if (lap === 'asztal') return { ...kozos, tema: D.tema, recept: D.recept, nyit: D.nyit === '1', teljes: true, ful: 'hozzavalok', melle: [], nyitva: null, nagy: false, honnan: null };
  if (lap === 'heti') return { ...kozos, nap: hetre(A.hetek.olcso), napnyit: null, napalk: 'hetkoznap' };
  if (lap === 'kosar') return { ...kozos, ...URESKOS, allando: URESLISTA, atir: null, mindmind: false, felkerult: false, polc: null, kell: '', lista: false, masolt: '', kezi: false, elozo: '', idegen: false, kivett: null, telefon: !!navigator.share && matchMedia('(pointer: coarse)').matches };
  if (lap === 'etelek') return { kedvenc: [], f: { ...SZURO }, keres: '', irnem: '', irmegvan: '', mentett: [], uzenet: '', szuro: false };
  return kozos;
}
let jofovolt; // amit ez a lap utoljára látott vagy írt: ebből tudjuk, hogy máshol állították-e át
const beallir = (v) => { tar.ir('beall', { ...jofo(), ...v }); jofovolt = JSON.stringify(jofo()); };
const jofo = () => { const b = tar.olvas('beall') || {}; return { ...(FOK.includes(b.fo) && { fo: b.fo }), ...(typeof b.kartya === 'boolean' && { kartya: b.kartya }), ...(Array.isArray(b.ki) && { ki: joki(b.ki) }) }; };
const joki = (l) => { const ki = Object.keys(HOL).filter((b) => l.includes(b)); return boltok.every((b) => ki.includes(b)) ? [] : ki; }; // legalább egy bolt mindig marad
const boltok = A ? A.boltok : [];
// Melyik bolt van közel: kézzel az Ételek szűrőjében, a helyzet alapján a kosárnál. Mindkettő ugyanazt a beállítást írja, és minden lap csak azokkal számol. A kapott hivatkozás boltja akkor is látszik, ha nincs köztük.
const TELJES = A && { ...A };
const kizart = () => { const h = history.state || {}, kapott = !h.sajat && !h.id && new URLSearchParams(location.hash.slice(1)).get('bolt'); return (jofo().ki || []).filter((b) => b !== kapott); };
let kivolt; // ezek nélkül a boltok nélkül számol most ez a lap
function szukites() {
  if (lap === 'etelek') return;
  const { mind, boltok: b, termek, tortenet } = szukit(TELJES, kizart()); if (b === A.boltok) return; Object.assign(A, { mind, boltok: b, termek, tortenet });
  if (lap === 'heti') A.hetek = { ...TELJES.hetek, ...(mind && { olcso: het(A).map((r) => r.id), gyors: het(A, { perc: 40 }).map((r) => r.id) }) };
}
// A helyet a böngésző mondja meg, ha a látogató engedi, és innen nem megy tovább: itt számoljuk ki, melyik lánc milyen messze van, és csak a távolságokat jegyezzük meg.
const kozelolvas = () => { const k = tar.olvas('kozel') || {}, t = Object.fromEntries(Object.entries(k.t || {}).filter(([b, x]) => Object.hasOwn(HOL, b) && typeof x === 'number' && x >= 0)); return Object.keys(t).length ? { r: KOROK.includes(k.r) ? k.r : 0, t } : null; };
const helyzet = () => new Promise((ok, nem) => { if (navigator.geolocation) navigator.geolocation.getCurrentPosition(({ coords: c }) => ok(c), (h) => nem(h.code === 1 ? 'tiltva' : 'nincs'), { timeout: 12000, maximumAge: 3e5 }); else nem('nincs'); });
const uzletek = () => new Promise((ok, nem) => { if (window.UZLETEK) return ok(); const x = document.createElement('script'); x.src = (A.gyoker || '') + A.uzletek; x.onload = ok; x.onerror = () => { x.remove(); nem('adat'); }; document.head.append(x); });
function kozelir(k, kozelmost) {
  tar.ir('kozel', k); beallir({ ki: k.r ? Object.keys(HOL).filter((b) => !(k.t[b] <= k.r)) : [] }); szukites();
  s = { ...kezdo(), kozelmost, ...(lap === 'kosar' && { polc: s.polc }), ...(lap === 'asztal' && { ful: s.ful }) }; ment(); kivolt = kizart().join(); rajzol();
}
function kezdo() {
  const s_ = { ...alap(), kedvenc: kedvencek() }, kozos = jofo();
  if (lap === 'etelek') {
    const m = tar.olvas('szurok'), ses = menet.olvas('szures'), van = (l) => (Array.isArray(l) ? l.filter((k) => Object.hasOwn(A.hozzavalok, k)) : []);
    // A tárolt szűrő régebbi lehet az oldalnál: ami azóta nem létezik, az kimarad
    const jo = (f_) => { const f = { ...SZURO, ...Object.fromEntries(Object.entries(f_ || {}).filter(([k, v]) => k in SZURO && typeof v === typeof SZURO[k])) }; return { ...f, fo: FOK.includes(f.fo) ? f.fo : SZURO.fo, perc: [30, 60].includes(f.perc) ? f.perc : 0, keret: f.keret > 0 ? f.keret : SZURO.keret, kedvenc: f.kedvenc || f.alk === KEDVENC, alk: Object.hasOwn(A.alkalmak, f.alk) ? f.alk : '', rang: ['olcso', 'akcio'].includes(f.rang) ? f.rang : SZURO.rang, ki: joki(Array.isArray(f.ki) ? f.ki : []), nem: van(f.nem), megvan: van(f.megvan) }; };
    return { ...s_, f: { ...jo(ses), ...kozos, ...(!s_.kedvenc.length && { kedvenc: false }) }, keres: String(menet.olvas('keres') || ''), szuro: location.hash === '#boltjaim', lattam: latta(), mentett: (Array.isArray(m) ? m : []).filter((x) => Array.isArray(x) && x[0]).map(([n, f]) => [String(n), jo(f)]) };
  }
  if (lap === 'kosar') { s_.allando = mindigolvas(); // idegen linkről a küldött lista nyílik meg. A saját kosarat nem írja felül, csak ha azt kéri, vagy ha nincs neki.
    const sajat = kosolvas(), c = cimbol(A, location.hash), van = !ures(sajat);
    if (ures(c) || history.state?.sajat) return { ...s_, ...kozos, ...sajat, kozel: kozelolvas(), lista: van && c.lista === true };
    const k = kosara(c, c.kartya);
    return { ...s_, ...kozos, ...(c.kartya !== undefined && { kartya: c.kartya }), ...k, kozel: kozelolvas(), lista: c.lista === true, idegen: van && (kosnev(k) !== kosnev(sajat) || (c.kartya ?? !!kozos.kartya) !== !!kozos.kartya) };
  }
  if (lap === 'asztal') { // forgatás közben a cím is a szemben lévő ételé lesz, ezért nem a lap saját étele számít, hanem az előzményé vagy a címé
    const h = history.state || {}, van = (id) => A.receptek.some((r) => r.id === id), cimben = location.pathname.match(/\/recept\/([a-z-]+)\.html$/)?.[1], fulben = location.pathname.match(/\/tema\/([a-z]+)\.html$/)?.[1], masful = fulben !== D.tema && Object.hasOwn(A.temak, fulben) && A.temak[fulben], id = van(h.id) ? h.id : van(cimben) ? cimben : masful ? masful.etelek[0] : D.recept; // net nélkül minden étel és tematika ugyanarról a mentett lapról indul
    const c = cimbol(A, location.hash), kos = kosolvas(), k = c.fo ? {} : kosarbol(kos, id); if (c.melle) c.melle = c.melle.filter((x) => etel(A, id).melle.includes(x));
    return { ...s_, ...kozos, tema: A.temak[h.tema]?.etelek.includes(id) ? h.tema : masful && !van(cimben) ? fulben : id === D.recept ? D.tema : temaja(A, id), recept: id, nyit: h.id ? !!h.nyit : !!cimben || s_.nyit, nagy: !!h.nagy, honnan: h.nagy || null, teljes: gep(), kos, kozel: kozelolvas(), lattam: latta(), ...k, ...c };
  }
  if (lap === 'heti') return { ...s_, ...kozos, ...hetibol(location.hash.length > 1 ? location.hash : hetolvas()), kos: kosolvas() };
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
  if (A.mind) return; // szűkített boltokkal az ár nem vethető össze a korábbival
  const o = tar.olvas('lattam') || {}, r = etel(A, id), v = rangsor(kosarak(A, igeny(A, [r], 4)))[0];
  if (!v.hianyzik.length) tar.ir('lattam', { ...o, [id]: [...(Array.isArray(o[id]) ? o[id] : []).filter(lattar).slice(-1), [A.nap, v.ossz]] });
}

let s, kesz = {}, utolso, szalag, kor = 0, harap, nema = false, mirol;
const hirek = document.getElementById('hirek');

// Csak azt a részt cseréljük, amelyik változott, és a fókusz ott marad, ahol volt.
function rajzol({ elso, gomb: honnan } = {}) {
  if (!elso && lap !== 'asztal') gyok.classList.remove('erkezes'); // amit innentől kirak, az már nem most érkezik
  if (lap === 'kosar' && !s.et.some(([id]) => id === s.valet)) s.valet = null; // ami közben kikerült, visszatéve ne legyen magától kiválasztva
  if (lap === 'asztal') { if (gep()) s.temamind = false; $$('#tartalom > :not(.temasav), .lablec').forEach((x) => { x.inert = !!s.temamind; }); /* a Mind lap alatt az asztal nem él */ s.teljes = gep(); document.getElementById('tartalom').classList.toggle('nyitva', s.nyit); document.getElementById('tartalom').classList.toggle('kihuzva', s.nagy); gyok.classList.toggle('etelnyitva', s.nyit || s.nagy); document.getElementById('tartalom').classList.toggle('temanyit', !!s.temamind); $('.lapka').dataset.ful = s.ful; }
  const elotte = elso || nema ? null : pillanat(), masik = mirol !== [s.recept, s.nagy].join(); mirol = [s.recept, s.nagy].join();
  const uj = NEZET[lap](A, s), akt = document.activeElement?.id, resz = document.activeElement?.closest?.('[data-r]')?.dataset.r;
  if (lap === 'kosar') kosarrajz(uj, elso, honnan);
  for (const el of $$('[data-r]')) {
    const n = el.dataset.r, h = uj[n];
    if (h === undefined || h === kesz[n] || (lap === 'kosar' && ['kassza', 'mashol', 'polc'].includes(n))) continue;
    const cserel = () => { const f = $('.fulek, .kosaretel', el)?.scrollLeft; el.innerHTML = h; if (f !== undefined) fulhoz($('.fulek, .kosaretel', el), f); };
    if (elso || (n === 'racs' && akt === 'keres')) cserel(); /* gépelés közben a találat rögtön a helyén van, nem repül */ else if (n === 'nagy' && kartyacsere(el, h)) ; else if (n === 'racs' || (lap === 'kosar' && n === 'etelek')) atrendez(el, 'li', cserel); else if (lap === 'akciok' && n === 'lista') atrendez(el, '.akcio', cserel); else if (['nem', 'otthon', 'mentett'].includes(n)) atrendez(el, 'button', cserel, (x) => x.dataset.v || ''); else cserel();
    if (elotte && !masik && !kesz[n] && h) beuszik([...el.children], 0, 45);
    if (n === 'lepesek') figyel(el);
    kesz[n] = h;
  }
  if (lap === 'asztal') {
    const t = $('.temak'); fulhoz(t, t.scrollLeft);
    if (!elso && uj.alul && !s.nagy && utolso?.kep?.v.ossz !== uj.kep.v.ossz && !nyugi()) $('.osszegke')?.animate([{ transform: 'rotateX(-90deg)' }, { transform: 'rotateX(14deg)', offset: 0.6 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
  }
  $$('[data-csak-ha]').forEach((el) => { const volt = !el.hidden, m = volt && elotte ? el.offsetHeight : 0; el.hidden = !uj[el.dataset.csakHa]; if (elotte && !volt && !el.hidden) nyilik(el); if (m && el.hidden) el.nextElementSibling?.animate([{ transform: `translateY(${Math.min(m, 260)}px)` }, { transform: 'none' }], { duration: 340, easing: KIFUT }); });
  if (lap === 'etelek') { document.getElementById('keret').value = s.f.keret; for (const x of ['konnyu', 'laktat']) document.getElementById(x).checked = s.f[x]; document.getElementById('szkartya').checked = s.f.kartya; const k = document.getElementById('keres'); if (k.value !== s.keres) k.value = s.keres; }
  if (lap === 'kosar') { const m = document.getElementById('kell'); if (m.value !== s.kell) m.value = s.kell; document.getElementById('kelltorol-1').hidden = !s.kell; }
  if (lap === 'asztal') ebreszt();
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
  return { naprecept: ['napnyit-' + v.split('.')[0]], naptorol: ['napnyit-' + v, 'napnyit-' + v[0] + '-' + Math.max(0, v[2] - 1)], kosarba: ['benne'], foki: ['fobe-1'], fobe: ['foki-1'], hetkosarba: ['benne'], kivesz: ['kosarba-' + v], keves: ['tesz-' + v], visszatesz: ['aru-' + v, 'valet-' + v], valt: ['lista-1', 'ful-' + s.ful, 'hetkosarba-1'], urit: ['visszakos-1'], mind: ['atir-1'], mbe: ['mind-1', 'atir-1'], ateszi: ['atobb-' + v], mindmind: ['mind-1'], kedvmind: ['kedv-0'], mindigre: ['atir-0', 'kuld-link'], atir: [v === '1' ? 'atir-0' : 'atir-1', 'mindigre-1', 'polc-' + utolso?.most], akeves: ['ateszi-' + v], visszakos: ['lista-1'], megtart: ['urit-1'], nemtorol: ['kartya-1'], benem: ['kinem-' + v, 'irnem'], kinem: ['irnem'], bemegvan: ['kimegvan-' + v, 'irmegvan'], kimegvan: ['irmegvan'], mentettorol: ['mentnev'], akcioba: ['akvalt-' + v], akvalt: ['akcioba-' + v], akmegsem: ['akcioba-' + v], nagy: ['nagy-' + (1 - v)], kozel: ['kor-' + s.kozel?.r, 'kozel-1'], kor: ['kozel-1'], nyit: ['megvan-' + v], lista: v === '1' ? ['lista-0'] : ['lista-1'] }[t] || [];
}

// Kosár: az áru előbb átér a fény alatt, csak utána vált a kassza, a bolt és a polc
function kosarrajz(uj, elso, honnan) {
  const fo = document.getElementById('tartalom'), ny = document.getElementById('nyugta'), listan = !!(s.lista && uj.van), volt = !ny.hidden, ez = ++kor, rogton = elso || nema; // gépelés közben a találat rögtön a helyén van
  fo.hidden = listan; ny.hidden = !listan; if (!listan) s.lista = false;
  fo.classList.toggle('ures', !uj.van);
  szalag ||= futoszalag((k) => leveszem(k));
  const varj = szalag.frissit(uj.szalag, honnan);
  kesobb(elso ? 0 : varj, () => {
    if (ez !== kor) return; // közben újabb változás jött, az már a teljes új állapotot rajzolja ki
    const ka = $('[data-r=kassza]'), szam = +($('strong', ka)?.dataset.szam || 0);
    if (kesz.kassza !== uj.kassza) { ka.innerHTML = uj.kassza; kesz.kassza = uj.kassza; if (!elso) porog($('strong', ka), szam); }
    if (kesz.mashol !== uj.mashol) { $('[data-r=mashol]').innerHTML = uj.mashol; kesz.mashol = uj.mashol; }
    if (kesz.polc !== uj.polc) { if (rogton) $('[data-r=polc]').innerHTML = uj.polc; else polccsere($('[data-r=polc]'), uj.polc); kesz.polc = uj.polc; }
  });
  if (!listan && volt && !elso) beuszik([...fo.children].slice(0, 5), 0, 40);
  if (listan && !volt) { kesz.nyugta = uj.nyugta; ny.innerHTML = uj.nyugta; scrollTo(0, 0); if (!elso) { ny.focus({ preventScroll: true }); nyomtat($('.papir', ny)); } }
}

const hetolvas = () => tar.olvas('heti2') ?? tar.olvas('heti') ?? ''; // a régi kulcsba naponta egy ételt írtunk: ha egy frissítés előtt megnyitott lap még abba ír, nem törölheti a nap többi ételét
function ment() {
  if (lap === 'etelek') { menet.ir('szures', s.f); menet.ir('keres', s.keres); beallir({ fo: s.f.fo, kartya: s.f.kartya, ki: s.f.ki }); return; }
  if (lap === 'akciok') return;
  if (lap === 'kosar') { if (!s.idegen) kosir(s); const ures_ = ures(s); history.replaceState({ ...history.state, sajat: !s.idegen }, '', ures_ ? location.pathname : '#' + kosnev(s, { kartya: s.kartya, lista: s.lista })); if (!s.idegen) beallir({ ...jofo(), kartya: s.kartya }); return; }
  if (lap === 'asztal') {
    const r = etel(A, s.recept), c = s.nyit ? '#' + cimbe({ fo: s.fo, bolt: s.bolt, kartya: s.kartya, nem: s.nem, megvan: s.megvan, melle: s.melle, csere: s.csere }) : '', h = { ...history.state, id: s.recept, tema: s.tema, nyit: s.nyit, nagy: s.nagy && (s.honnan || s.recept) };
    try { history.replaceState(h, '', asztalut() + c); } catch { history.replaceState(h, '', c || location.pathname); } // mappából megnyitva a böngésző nem enged másik fájl címére váltani
    cimsor(); beallir({ fo: s.fo, kartya: s.kartya }); return;
  }
  const c = cimbe({ nap: s.nap, fo: s.fo, bolt: s.bolt, kartya: s.kartya, csere: s.csere });
  history.replaceState(history.state, '', '#' + c); if (lap === 'heti') tar.ir('heti2', c);
  beallir({ fo: s.fo, kartya: s.kartya });
}
const asztalut = () => A.gyoker + (s.nyit ? `recept/${s.recept}.html` : `tema/${s.tema}.html`);
const all = (v, gomb_) => { s = { ...s, masolt: '', kezi: false, kivett: null, felkerult: false, ...v }; if (lap === 'kosar') s = bolttal(s, s.kartya); if (lap === 'asztal' && gep()) s.nyit = true; ment(); rajzol({ gomb: gomb_ }); };
const allf = (v) => all({ f: { ...s.f, ...v }, uzenet: '' });
const valt = (l, x) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
const azonosf = (x) => JSON.stringify({ ...x, ki: s.f.ki }) === JSON.stringify(s.f); // a boltok nem a mentett szűrőhöz tartoznak
const melyik = () => { const i = s.mentett.findIndex(([n, f]) => n === s.valasztott && azonosf(f)); return i < 0 ? s.mentett.findIndex(([, f]) => azonosf(f)) : i; }; // két mentés is lehet egyforma: mindig csak az egyik törlődik, az, amelyiket megnyomták
const rendez = (l, sor) => sor.filter((x) => l.includes(x)); // a mentett szűrők összehasonlításához állandó sorrend
const sz = lap === 'etelek';

function kosarmod(k, mi) { const r = mi?.getBoundingClientRect(); kosir(k); const kos = kosolvas(); s = { ...s, kos, csere: helyi(s.csere, kos) }; ment(); rajzol(); kosarbaRepul(mi, false, r); } // a rajzolás kicserélheti a képet, ezért előtte kell lemérni
const mostbolt = () => A.boltok.indexOf(utolso.bolt), naphoz = (v, id) => { const [i, j] = v.split('-').map(Number); return s.nap.map((x, n) => (n === i ? [...x.slice(0, j), ...(id ? [id] : []), ...x.slice(j + 1)] : x)); }; // v: hányadik nap, azon belül hányadik étel
const kosres = ({ db, irt, et, het, kocsi, bolt, vart, csere }) => ({ db, irt, et, het, kocsi, bolt, vart, csere }); // ennyiből hozható vissza, amit kivett
const lep = (l, i) => l[i + 1] || l[i - 1]; // a fókusz a szomszédra lép
function leveszem(k, polcrol) {
  const sor = [...document.querySelectorAll('.vedd[id]')].map((x) => x.id.slice(4)), kov = lep(sor, sor.indexOf(k)), tovabb = () => (document.getElementById(kov && !polcrol ? 'aru-' + kov : 'tesz-' + k) || document.getElementById('visszatesz-' + k))?.focus({ preventScroll: true }); // ha nincs szomszéd, a polcra, ha az sem látszik, a visszavonásra
  if (k[0] === '+') { all({ irt: s.irt.filter((x) => x !== k.slice(1)), kocsi: s.kocsi.filter((x) => x !== k), kivett: [k, kosres(s)] }); return tovabb(); }
  const t = utolso.kep.v.tetelek.find((x) => x.k === k)?.t, n = levesz(A, k, mostbolt(), t, s.db[k], s), { [k]: _, ...db } = s.db;
  if (n) return all({ db: { ...s.db, [k]: n } });
  all({ db, kocsi: s.kocsi.filter((x) => x !== k), ...(artalan({ db }) && { et: [], het: [] }), kivett: [k, kosres(s)] }); tovabb();
}

const polchoz = (behavior, sz = '.polc') => { if (gep()) $(sz).scrollIntoView({ block: 'nearest', behavior }); else scrollTo({ top: $(sz).getBoundingClientRect().top + scrollY - $('.kassza').offsetHeight, behavior }); };
// Enter a kosár keresőjében: ha egyértelmű, mit keres, az a szalagra kerül; ha nincs ilyen áru, felírjuk; ha több is lehet, eltűnik a billentyűzet, és látszik a polc
function kellenter(mezo) {
  const x = felirat(s.kell), t = utolso.talalt; if (!x) return;
  if (!t.length) document.getElementById('felir-1')?.click(); else if (t.length === 1 || A.hozzavalok[t[0]].nev.toLowerCase() === x.toLowerCase()) { if (!s.db[t[0]]) document.getElementById('tesz-' + t[0]).click(); mezo.focus(); mezo.select(); } else mezo.blur();
}

async function kuld(mit) {
  const url = location.href.replace(/#.*/, '') + '#' + kosnev(s, { bolt: utolso.bolt || undefined, kartya: s.kartya, lista: true }), szoveg = mit === 'link' ? url : utolso.szoveg;
  if (mit === 'link' && navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: ['Bevásárlólista', utolso.bolt].filter(Boolean).join(', '), url }); return; } catch (h) { if (h.name === 'AbortError') return; }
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
  kivesz: (v) => { const k = kosolvas(); kosir({ ...k, ...pontosit(A, { ...k, ...kiveszEtel(A, k, v) }, A.boltok.indexOf(k.bolt), !!jofo().kartya) }); const kos = kosolvas(), itt = utolso.bolt; s = { ...s, kos, csere: helyi({ ...k.csere, ...s.csere }, kos), bolt: kos.bolt || itt === A.boltok[utolso.kep.l[0].b] ? s.bolt : itt }; ment(); rajzol(); kosarbaRepul($('.elol :is(img, svg)'), true); }, // az étel a választott termékekkel és bolttal marad az asztalon, akkor is, ha a kosár kiürült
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
  het: (v) => all({ nap: hetre(v === KEDVENC ? kedvenchet(A, s.kedvenc) : A.hetek[v]), napnyit: null }),
  szeret: (v, el) => { const l = kedvencek(), be = !l.includes(v), kedvenc = be ? [...l, v] : l.filter((x) => x !== v); tar.ir('kedvenc', kedvenc); all({ kedvenc }); if (be) { dobban(document.getElementById(el.id)); kosarbaRepul($('.elol :is(img, svg)'), false, undefined, $('svg', document.getElementById(el.id))); } hirek.textContent = be ? 'A kedvencek között van.' : 'Már nincs a kedvencek között.'; },
  napnyit: (v) => { all({ napnyit: s.napnyit === v ? null : v }); $('.napvalaszto')?.scrollIntoView({ block: 'nearest', behavior: nyugi() ? 'auto' : 'smooth' }); },
  napalk: (v) => all({ napalk: v }),
  naprecept: (v, el) => { const [hely, id] = v.split('.'), r = $('.tany', el).getBoundingClientRect(), regi = $(`#fogas-${hely}:not([data-mi="${id}"]) .tany`), ki = regi && kigurul(regi); all({ nap: naphoz(hely, id), napnyit: null }); ki?.(); odacsuszik($(`#fogas-${hely} .tany`), r); }, // cserénél a régi kigurul, a választott a listából a helyére repül
  napmelle: (v, el) => { const [i, id] = v.split('.'); if (s.nap[i].length >= NAPRA) return; const hely = `${i}-${s.nap[i].length}`; all({ nap: naphoz(hely, id), napnyit: null }); document.getElementById('napnyit-' + hely).focus({ preventScroll: true }); leteszi($(`#fogas-${hely} .tany`)); }, // az ajánlott étel már a helyén volt, csak halványan
  naptorol: (v) => { const ki = kigurul($(`#fogas-${v} .tany`)); all({ nap: naphoz(v, null), napnyit: null }); ki?.(); },
  hetkosarba: () => { const regi = kosolvas(), k = { ...regi, ...beteszHet(A, regi, s.nap.flat(), s.fo), csere: { ...regi.csere, ...s.csere }, bolt: utolso.bolt || regi.bolt, vart: s.bolt ? null : regi.vart }; const t = $$('.napok > li .talka .tany:not(.ures)'); s = { ...s, bolt: null }; kosarmod(k, t[0]); t.slice(1).forEach((x, i) => kesobb(90 * (i + 1), () => kosarbaRepul(x))); },
  // kosár
  polc: (v) => all({ polc: v }),
  // „Amit mindig veszünk”: a kosár cetlije
  mbe: (k, el) => { // egyetlen dolog a listáról, annyi és az a termék, amennyi rá van írva
    const { db, csere } = s.allando, egy = k[0] === '+' ? { irt: [k.slice(1)] } : { db: { [k]: db[k] }, csere: Object.fromEntries(Object.entries(csere).filter(([x]) => x.startsWith(k + '.'))) };
    all({ ...osszeont(kosres(s), egy), bolt: s.bolt || (utolso.mk.t[k]?.t ? utolso.mk.bolt : null), elozo: '' }, el);
  },
  mindmind: () => all({ mindmind: true }),
  mind: () => { const volt = kulcsai(s); all({ ...osszeont(kosres(s), s.allando), bolt: s.bolt || utolso.mk.bolt, elozo: '' }); raesik(kulcsai(s).filter((k) => !volt.includes(k))); },
  mindigre: (v) => { menet.ir('hutore', 1); const allando = mindigir(osszeont(s.allando, s)); all({ allando, ...(v === '1' ? { atir: kulcsai(allando) } : { felkerult: !kulcsai(s).every((k) => bennevan(allando, k)) ? 'tele' : Object.hasOwn(nevbol(), 'allando') ? 'ideig' : 'igen' }) }); },
  atir: (v) => all({ atir: v === '1' ? kulcsai(s.allando) : null }), // a listán lévők mellett az is ott lesz, ami most a kosárban van: egy koppintással felkerül
  ateszi: (k) => {
    const l = s.allando, x = k.slice(1), h = A.hozzavalok[k];
    if (k[0] === '+') return all({ allando: mindigir({ ...l, irt: bennevan(l, k) ? l.irt.filter((y) => !azonos(y, x)) : felirva([...l.irt, x]) }) });
    all({ allando: mindigir({ ...l, db: { ...l.db, [k]: l.db[k] ? leptet(h, utolso.mk.t[k]?.t, l.db[k], 1) : kerekit(A, s.db)[k] || polcon(A, k, utolso.mk.bolt || utolso.bolt ? [A.boltok.indexOf(utolso.mk.bolt || utolso.bolt)] : A.boltok.map((_, b) => b), s.kartya)?.q || h.adag }, csere: { ...Object.fromEntries(Object.entries(s.csere).filter(([y]) => y.startsWith(k + '.'))), ...l.csere } }) });
  },
  atobb: (k) => TEENDO.ateszi(k),
  akeves: (k) => { const { [k]: q, ...db } = s.allando.db, n = levesz(A, k, A.boltok.indexOf(utolso.mk.bolt), utolso.mk.t[k]?.t, q, { kartya: s.kartya, csere: s.allando.csere }); all({ allando: mindigir({ ...s.allando, db: n ? { ...s.allando.db, [k]: n } : db }) }); },
  kelltorol: () => { all({ kell: '' }); document.getElementById('kell').focus(); },
  // A cetli a szalagra repül, a mező kiürül, és írható a következő
  felir: (_, el) => { const x = felirat(s.kell); if (!x) return; all({ irt: felirva([...s.irt, x]), kell: '', elozo: '' }, el); document.getElementById('kell').focus({ preventScroll: true }); },
  // Első koppintásra egy csomag vagy egy adag kerül be, utána mindig még egy
  tesz: (v, el) => {
    const h = A.hozzavalok[v], q = s.db[v], uj = !q && polcon(A, v, artalan(s) ? A.boltok.map((_, b) => b) : [mostbolt()], s.kartya);
    all({ db: { ...s.db, [v]: q ? leptet(h, utolso.kep.v.tetelek.find((x) => x.k === v).t, q, 1) : uj ? uj.q : h.adag }, bolt: s.bolt || (uj ? A.boltok[uj.b] : null), elozo: '' }, el.closest('.polcaru') && document.getElementById('tesz-' + v));
  },
  tobb: (v, el) => TEENDO.tesz(v, el), keves: (v) => leveszem(v, true), visszatesz: () => all({ ...s.kivett[1] }),
  nyomtatom: () => print(),
  valet: (v) => { s = { ...s, valet: s.valet === v ? null : v }; rajzol(); if (s.valet) szalag.mutat(); }, // egy étel kiválasztva: a szalag a hozzávalóihoz gördül. Ez csak nézet: nem ment, mert egy másik fülön közben változott kosarat írna felül
  etelki: (v) => { const ki = kigurul($(`#ke-${v} .tany`)); all({ ...pontosit(A, { ...s, ...kiveszEtel(A, s, v) }, mostbolt(), s.kartya), kivett: [v, kosres(s)], valet: null }); ki?.(); },
  urit: () => all({ ...URESKOS, elozo: tar.olvas('kosar2') }),
  visszakos: () => all({ ...URESKOS, ...(s.idegen ? { kartya: !!jofo().kartya, ...kosolvas() } : cimbol(A, s.elozo)), elozo: '', idegen: false }),
  megtart: () => all({ idegen: false, elozo: tar.olvas('kosar2') + '&kartya=' + (jofo().kartya ? 1 : 0) }),
  lista: (v) => {
    if (v === '0') { if (history.state?.listabol) history.back(); else all({ lista: false }); return; }
    history.pushState({ ...history.state, listabol: true }, ''); all({ lista: true });
  },
  kuld,
  // közeli boltok
  kozel: async () => {
    const jelez = (m) => { s = { ...s, kozelmost: m }; rajzol(); };
    if (s.kozelmost === 'keres') return; jelez('keres'); let c; try { [c] = await Promise.all([helyzet(), uzletek()]); } catch (h) { jelez(h); hirek.textContent = $('.boltjaim p')?.textContent || ''; return; }
    const t = tavok(window.UZLETEK, c.latitude, c.longitude), r = alapkor(t, TELJES.boltok); if (!r) { jelez('messze'); hirek.textContent = $('.boltjaim p').textContent; return; }
    kozelir({ r, t }, c.accuracy > 2000 ? 'nagyjabol' : ''); hirek.textContent = `${r} km-en belül: ${felsorol(korben(t, r, TELJES.boltok))}.`;
  },
  kor: (v) => kozelir({ r: +v, t: s.kozel?.t || {} }),
  // ételek szűrője
  kedv: (v) => allf({ kedvenc: v === '1' }), kedvmind: () => all({ f: { ...s.f, kedvenc: s.kedvenc.length > 0, alk: '' }, uzenet: '', ...urit_('keres') }),
  alk: (v) => allf({ alk: v }), rang: (v) => allf({ rang: v }), perc: (v) => allf({ perc: +v }),
  szuro: (v) => { all({ szuro: v === '1' && !s.szuro }); if (v === '0') { $('.racshely').scrollIntoView({ behavior: nyugi() ? 'auto' : 'smooth' }); document.getElementById('szuro-1').focus({ preventScroll: true }); } },
  kesz: (v) => all({ f: { ...SZURO, ...s.mentett[v][1], ki: s.f.ki }, valasztott: s.mentett[v][0], uzenet: '' }),
  benem: (v) => all({ f: { ...s.f, nem: rendez([...s.f.nem, ...v.split(',')], A.hasznalt) }, uzenet: '', ...urit_('irnem') }),
  kinem: (v) => allf({ nem: s.f.nem.filter((x) => !v.split(',').includes(x)) }),
  bemegvan: (v) => all({ f: { ...s.f, megvan: rendez([...s.f.megvan, v], A.hasznalt) }, uzenet: '', ...urit_('irmegvan') }),
  kimegvan: (v) => allf({ megvan: s.f.megvan.filter((x) => x !== v) }),
  szurotorol: () => { all({ f: { ...SZURO, fo: s.f.fo, kedvenc: s.f.kedvenc, alk: s.f.alk, ki: s.f.ki }, uzenet: '', ...urit_('irnem'), ...urit_('irmegvan') }); },
  kerestorol: () => { all({ keres: '' }); document.getElementById('keres').focus(); },
  mentettorol: () => { const i = melyik(), m = s.mentett.filter((_, j) => j !== i); tar.ir('szurok', m); all({ mentett: m, uzenet: 'Törölve.' }); },
};
function urit_(id) { document.getElementById(id).value = ''; return { [id]: '' }; }
const JELOLO = {
  kartya: (be) => all({ kartya: be }),
  megvan: (be, v) => all({ megvan: be ? [...s.megvan, v] : s.megvan.filter((x) => x !== v), nyitva: s.nyitva === v ? null : s.nyitva }),
  kocsi: (be, v) => all({ kocsi: be ? [...s.kocsi, v] : s.kocsi.filter((x) => x !== v) }),
  boltki: (be, v) => allf({ ki: rendez(valt(s.f.ki, v), A.boltok) }),
  szkartya: (be) => allf({ kartya: be }),
  konnyu: (be) => allf({ konnyu: be }),
  laktat: (be) => allf({ laktat: be }),
};

const cimsor = () => { document.title = `${s.nyit ? etel(A, s.recept).nev : A.temak[s.tema].nev} | ${$('.nev span').textContent}`; };
function indul() {
  // Az építéskor kirajzolt állapot: ami ezzel egyezik, ahhoz nem nyúlunk.
  s = alap(); kesz = NEZET[lap](A, s); szukites(); s = kezdo(); if (lap === 'asztal') figyel($('.ful-lepesek')); // a kész lapon lévő képeket nem a rajzolás teszi ki
  const mindigre = lap === 'kosar' && location.hash === '#mindig'; if (lap === 'kosar') ment();
  if (lap === 'kosar') $('.mindig .magnes').innerHTML = ermemas('m');
  folytat(() => rajzol({ elso: true })); if (gyok.dataset.mentett === 'asztal') { cimsor(); gyok.dataset.mentett = '1'; }
  if (mindigre) requestAnimationFrame(() => polchoz('instant', '.mindig')); // a hűtő cetlijéről jött
  if (lap === 'etelek' && s.szuro) document.getElementById('boltjaim').scrollIntoView({ block: 'center', behavior: 'instant' });
  if (lap === 'asztal') document.addEventListener('visibilitychange', ebreszt);
  // Dupla koppintásnál a második annak szól, ami az elsőnél volt az ujj alatt. Ha közben más került oda, azt nem nyomjuk meg helyette. Az asztalt gyorsan is lehet forgatni.
  let elobb = { ido: -1e9 }; const hol = (el) => { const q = el?.getBoundingClientRect(); return q?.width ? [q.x, q.y] : [-1e4, 0]; }, arrebb = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 12; // néhány képpont még csak a nyíló rész megérkezése
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('button, a, label'), mi = el && (el.id || el.getAttribute('href') || el.textContent), most = { ido: ev.timeStamp, x: ev.clientX, y: ev.clientY, mi, el, hely: hol(el) };
    if (!ev.detail || !el) return;
    if (mi !== elobb.mi && most.ido - elobb.ido < 300 && Math.hypot(most.x - elobb.x, most.y - elobb.y) < 24 && arrebb(hol(elobb.el.isConnected ? elobb.el : document.getElementById(elobb.el.id)), elobb.hely)) { ev.preventDefault(); ev.stopImmediatePropagation(); }
    if (!el.closest('.tal')) elobb = most;
  }, true);
  document.addEventListener('click', (ev) => { const el = ev.target.closest('button[data-t]'); if (!el) return; TEENDO[el.dataset.t]?.(el.dataset.v, el); const [mi, ...v] = el.id.split('-'), par = { be: 'ki', ki: 'be' }[mi.slice(0, 2)]; gombvalasz(document.getElementById(el.id) || (par && document.getElementById([par + mi.slice(2), ...v].join('-'))) || $('#benne')); });
  document.addEventListener('change', (ev) => { const el = ev.target; if (el.type !== 'checkbox') return; JELOLO[el.dataset.t]?.(el.checked, el.dataset.v); pipal(document.getElementById(el.id)); });
  document.addEventListener('input', (ev) => {
    const el = ev.target;
    if (el.id === 'keret') { nema = true; allf({ keret: +el.value }); nema = false; } // húzás közben csak a lista rendeződik
    if (el.id === 'keres') { nema = true; all({ keres: el.value, ...(el.value.trim() && (s.f.alk || s.f.kedvenc) && { f: { ...s.f, kedvenc: false, alk: '' } }) }); nema = false; } // aki keres, az mindenhol keres, nem csak a kiválasztott fülön
    if (el.id === 'kell') { nema = true; all({ kell: el.value }); nema = false; }
    if (el.id === 'irnem' || el.id === 'irmegvan') { s = { ...s, [el.id]: el.value }; rajzol(); }
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.id === 'keres') { ev.target.blur(); return; } if (ev.key === 'Enter' && ev.target.id === 'kell') { ev.preventDefault(); kellenter(ev.target); return; } if (ev.key !== 'Enter' || !['irnem', 'irmegvan'].includes(ev.target.id)) return; ev.preventDefault(); if (ev.target.value.trim()) $(`button[data-t=${ev.target.id.replace('ir', 'be')}]`)?.click(); });
  document.getElementById('kell')?.addEventListener('focus', (ev) => {
    ev.target.select(); // a következő szót rögtön írhatja a régi helyére
    if (gep() || !matchMedia('(pointer: coarse)').matches) return; // telefonon a billentyűzet a képernyő alját eltakarja: a mező a kassza alá gördül, hogy a találat is látszódjon
    $('.polc').classList.add('ir'); polchoz(nyugi() ? 'auto' : 'smooth');
  });
  document.getElementById('mentes')?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const mezo = document.getElementById('mentnev'), n = mezo.value.trim();
    if (!n) { s = { ...s, uzenet: 'Adj neki nevet.' }; rajzol(); hirek.textContent = s.uzenet; mezo.focus(); return; }
    const i = melyik(), m = [...s.mentett.filter((x, j) => x[0] !== n && j !== i), [n, s.f]]; // ugyanaz a szűrés új néven: átnevezés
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

// Amíg az elkészítés van nyitva, a telefon képernyője nem alszik el
let ebren = null;
function ebreszt() {
  const kell = s.nyit && !s.nagy && s.ful === 'lepesek' && !document.hidden;
  if (!kell) { ebren?.then((z) => z?.release()); ebren = null; } else if (!ebren && navigator.wakeLock) ebren = navigator.wakeLock.request('screen').catch(() => null);
}

// A mentett példányt a sw.js jelöli meg: olyankor a lap nem a hálózatról jött
const netsor = (van) => felulre('net', `${van ? 'Újra van net.' : `Nincs net, ${nevelo(datum(A.nap, false).replace(/\.$/, '-i'))} árakat látod.`} <button type="button" class="g szoveg" id="ujra">${van ? 'Mai árak' : 'Újra'}</button>`);
const maiNap = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format(new Date());
function regiAr() {
  document.getElementById('arnap').textContent = arnap(A.nap, maiNap());
  const n = Math.floor((Date.now() - Date.parse(A.nap + 'T04:00:00+01:00')) / 864e5), mai = n < 2 ? '' : `Ezek az árak ${n} naposak (${datum(A.nap)}), azóta változhattak.`;
  felulre('ar', gyok.dataset.mentett ? '' : mai); if (gyok.dataset.mentett) netsor(false);
}

// A mai ajánlat a látogató létszámával: a recept is azzal nyílik
function ajanlat() { const m = maiAjanlat(A, { fo: 4, kartya: false, ...jofo() }), hol = $('.sav[data-etel]'), c = $('.cimkek', hol); c.innerHTML = m.cimkek; c.classList.toggle('ketsor', m.ketsor); $('.mondat', hol).textContent = m.mondat; }
// A hűtő a kezdőlapon: csak akkor van ott, ha van mit mutatnia
function hutorajzol() {
  const allando = mindigolvas(), van = !ures(allando), hol = document.getElementById('huto'), kartya = !!jofo().kartya; gyok.classList.toggle('vanhuto', van); if (!van) { hol.innerHTML = ''; return; }
  const kos = kosolvas(), regi = mindigregi(allando, kartya), fokusz = hol.contains(document.activeElement) && document.activeElement.id; let fer = HUTOFER; const rajz_ = () => { hol.innerHTML = huto(A, { allando, kos, kartya, regi, fer }); }, kilog = () => $('.hutoalja', hol).getBoundingClientRect().bottom > hol.getBoundingClientRect().bottom - 16; rajz_();
  while (gep() && fer > 3 && kilog()) { fer = Math.min(fer, kulcsai(allando).length) - 1; rajz_(); } // gépen a hűtő olyan magas, mint az ablak: annyi sor kerül a cetlire, amennyi elfér
  $('.magnes', hol).innerHTML = ermemas('h'); if (fokusz) document.getElementById(fokusz)?.focus({ preventScroll: true });
  if (menet.olvas('hutore')) { menet.ir('hutore', null); hutore(hol); }
}
function mindbol(ev) {
  if (!ev.target.closest('button#hutobol')) return; const kos = kosolvas(), allando = mindigolvas(), kartya = !!jofo().kartya;
  kosir({ ...osszeont(kos, allando), bolt: kos.bolt || kosarkep(A, { bolt: null, csere: allando.csere, megvan: [], kartya }, kerekit(A, allando.db)).bolt });
  const c = $('.cetli'), r = c.getBoundingClientRect(); hutorajzol(); kosarbaRepul($('.cetli'), false, r); const g = document.getElementById('hutobol'); g.focus({ preventScroll: true }); hirek.textContent = g.textContent + '.';
}
function kezdolap() {
  ajanlat(); savnyitas(); hutorajzol(); document.getElementById('huto').addEventListener('click', mindbol);
  let volt = gep(), magas = innerHeight; addEventListener('resize', () => { if (gep() ? innerHeight !== magas || !volt : volt) hutorajzol(); volt = gep(); magas = innerHeight; });
  document.fonts?.ready.then(() => { if ($$('.cetlisor > span').length < Math.min(HUTOFER, kulcsai(mindigolvas()).length)) hutorajzol(); }); // a tartalék betűvel mérve kevesebb sor fért ki
  const nyitas = gyok.classList.contains('takar') ? (menet.ir('nyito', 1), nyito(A)) : Promise.resolve();
  $('.nev').addEventListener('click', (ev) => { // a csokiérmére koppintva újra megterítünk
    if (nyugi() || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    ev.preventDefault(); scrollTo({ top: 0, behavior: 'instant' }); const S = $('.savok'); S.classList.add('azonnal'); $$('.sav').forEach((x, i) => x.classList.toggle('nyitva', !i)); void S.offsetWidth; S.classList.remove('azonnal'); nyito(A, 4000);
  });
  return nyitas;
}
// Az asztal: fülekkel tematikát, forgatással ételt váltunk; a nyitott étel lapja közben nyitva marad
let asz;
function asztaloldal(cimrol) {
  const sor = () => A.temak[s.tema].etelek, uj_ = (id) => tiszta(A, s, id), be = () => beuszik($$('.nevjegy h1, .nevjegy .jelek > *, .ara > *'), 0, 30), elol = () => $('.tanyer.elol .tany');
  const nyit = () => {
    if (s.nyit || gep()) return;
    s = { ...s, nyit: true, ful: 'hozzavalok', temamind: false }; const h = { id: s.recept, tema: s.tema, nyit: true, belul: true };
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
    const r = $(`#teritek-${id} .tany`)?.getBoundingClientRect(), masik = id !== s.recept; s = { ...s, ...(masik ? uj_(id) : {}), nagy: false, honnan: null, nyit: true, temamind: false, ...(masik && { ful: 'hozzavalok' }) };
    history.replaceState({ ...history.state, nagyra: false, nagy: false, innenis: true }, ''); ment(); megjegyez(id); asz.terit(tanyerok(A, s), sor().indexOf(id), sor().length); rajzol(); scrollTo({ top: 0, behavior: 'instant' }); lapfel(); atrepul(elol(), r); document.getElementById('ful-' + s.ful).focus({ preventScroll: true });
  };
  TEENDO.temamind = () => { const ki = s.temamind && felcsuk($('.temalap ul')); all({ temamind: !s.temamind }); if (s.temamind) { $('.temalap').scrollTop = 0; lecsuk($('.temalap ul')); } else ki?.(); };
  const csuk = () => { if (s.temamind) { TEENDO.temamind(); return document.getElementById('temamind-1').focus({ preventScroll: true }); } if (s.nagy) return TEENDO.nagy('0'); if (!s.nyit || gep()) return; if (history.state?.belul) return history.back(); s = { ...s, nyit: false }; ment(); rajzol(); scrollTo({ top: 0, behavior: 'instant' }); };
  if (s.tema !== D.tema || s.recept !== D.recept) $('.tanyerok').innerHTML = tanyerok(A, s);
  if (s.nyit) megjegyez(s.recept);
  history.replaceState({ ...history.state, id: s.recept, tema: s.tema, nyit: s.nyit }, '');
  asz = asztal(sor().indexOf(s.recept), sor().length, {
    valt(i, d) { s = { ...s, ...uj_(sor()[i]), nyit: s.nyit || gep() }; ment(); if (s.nyit) megjegyez(s.recept); rajzol(); be(); if (s.nyit) laplep(d); if (s.nyit && !gep() && scrollY > 0) scrollTo({ top: 0, behavior: nyugi() ? 'auto' : 'smooth' }); },
    koppint: () => (s.nyit ? csuk() : nyit()),
  });
  document.addEventListener('click', (ev) => {
    if (s.temamind && ev.target.matches('.temasav')) return TEENDO.temamind(); // a lap mellé koppintott
    const a = ev.target.closest('#nyitom, .temak a, .temalap a, .terites'); if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey) return; ev.preventDefault();
    if (a.id === 'nyitom') return nyit(); if (a.matches('.terites')) return valaszt(sor()[a.dataset.i]); const k = a.dataset.tema, id = a.dataset.etel || A.temak[k].etelek[0], r = a.dataset.etel && $('.tany', a).getBoundingClientRect(), ki = r && k !== s.tema && felcsuk($('.temalap ul'), k); if (k === s.tema) { if (r) TEENDO.temamind(); return; }
    s = { ...s, tema: k, ...uj_(id), nyit: s.nagy && s.nyit, temamind: false }; ment(); asz.terit(tanyerok(A, s), sor().indexOf(id), sor().length); rajzol(); if (s.nagy) megterit($('.hossztabla'), r && $(`#teritek-${id}`)); if (r) { ki?.(); atrepul(s.nagy ? $(`#teritek-${id} .tany`) : elol(), r); } /* a tematikák közül választott tányér az asztalra repül */ /* a görgetés marad, ahol volt: a témák sora fent ragad, onnan vált */ $('.temak [aria-current]').focus({ preventScroll: true });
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

// Kitétel közben az új laphoz megjöhet a régi árfájl, program vagy stílus, és a kész lapon az egyik, az újrarajzolt részen a másik nap ára állna. A gyorstárat kikerülve újra elkérjük a hármat, és a lap egyszer újratölt; ha akkor sem áll össze, a kész lap marad.
const vegyes = A && D.jel !== [A.jel, KIADAS, getComputedStyle(gyok).getPropertyValue('--kiadas').trim().slice(1)].join('.');
const haromujra = () => Promise.all($$('script[src*="?v="], link[href*="?v="]').map((x) => fetch(x.src || x.href, { cache: 'reload' })));
let nemall = false;
const armentes = () => { // a kész lap olvasható marad, de ami program nélkül nem működne, azt nem lehet megnyomni
  nemall = true; delete gyok.dataset.mentett; gyok.classList.remove('takar', 'js'); $$('main button, main input').forEach((x) => { x.disabled = true; });
  felulre('ar', `${A ? 'Az oldal most nem töltődött be rendesen.' : 'Az árakat nem sikerült betölteni.'}${lap === 'kosar' && tar.olvas('kosar2') ? ' A kosarad megvan.' : ''} <button type="button" class="g szoveg" id="ujra">Újra</button>`);
};
// Ha a böngésző a rossz fájlt tette el, a sima újratöltés megint azt venné elő
document.getElementById('regiar').addEventListener('click', (ev) => { if (ev.target.closest('#ujra')) (nemall ? haromujra().catch(() => {}) : Promise.resolve()).then(() => location.reload()); });
if (!A) armentes(); else if (vegyes) {
  const n = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if (!n || n.type === 'reload') armentes(); else haromujra().then(() => location.reload(), armentes);
} else {
  A.gyoker = D.gyoker || ''; jelveny(kosolvas()); mozgaskapcsolo(); ermeindit(); visszagomb(); atmenet(); visszaut();
  let nyitas = Promise.resolve(); if (lap in NEZET) indul(); else if (lap === 'kezdo') { szukites(); nyitas = kezdolap(); }
  sugoindit(nyitas); if (lap === '404' && gyok.dataset.mentett) $('.hibalap p').textContent = 'Ezt net nélkül nem tudjuk megmutatni.';
  regiAr(); document.addEventListener('visibilitychange', () => { if (!fennall.net) regiAr(); });
  addEventListener('online', () => { if (fennall.net) netsor(true); });
  if (D.sw && navigator.serviceWorker && location.protocol !== 'file:' && !navigator.connection?.saveData) addEventListener('load', () => (window.requestIdleCallback || setTimeout)(() => navigator.serviceWorker.register(A.gyoker + 'sw.js', { updateViaCache: 'none' }).catch(() => {})));
  kivolt = kizart().join();
  // Visszalépéskor a böngésző a régi lapot mutatja, és egy másik fülön is változhatott közben a kosár
  const kosfriss = () => {
    const k = kosolvas(); jelveny(k);
    if (lap === 'kosar') { // ha máshol már továbbvásárolt, a régi kosár visszahozása azt törölné: olyankor nincs mit visszahozni
      if (s.idegen) return;
      s = { ...s, ...k, allando: mindigolvas(), ...(kosnev(k) !== kosnev(s) && { elozo: '', kivett: null }) }; s.lista &&= !ures(s);
    } else if (s?.kos) s = { ...s, kos: k };
    if (lap === 'kezdo') hutorajzol();
    if (lap in NEZET) rajzol({ elso: true });
  };
  // Máshol átállított létszám vagy kártya: visszalépve ne a régi árak álljanak itt. Ha nem állította át, a kosárból nyitott étel létszáma marad.
  jofovolt = JSON.stringify(jofo());
  const beallfriss = () => {
    const most = JSON.stringify(jofo()); if (most === jofovolt) return; jofovolt = most;
    if (lap !== 'etelek' && kizart().join() !== kivolt) return location.reload(); // más boltokkal az egész lap más
    if (lap === 'kezdo') { ajanlat(); hutorajzol(); }
    if (lap === 'etelek') s = { ...s, f: { ...s.f, ...jofo() } };
    if (lap === 'kosar' && !s.idegen) s = { ...s, ...jofo() };
    if (['asztal', 'heti', 'akciok'].includes(lap)) s = { ...s, ...jofo() };
  };
  addEventListener('pageshow', (ev) => { if (!ev.persisted) return; $$('.vt').forEach((x) => { x.classList.remove('vt', 'viszi'); x.style.viewTransitionName = ''; }); beallfriss(); kosfriss(); kedvfriss(); });
  const kedvfriss = () => { const kedvenc = kedvencek(); if (!s?.kedvenc || kedvenc.join() === s.kedvenc.join()) return; s = { ...s, kedvenc }; rajzol({ elso: true }); }; // másik fülön vagy az ételnél változott, és ide lépünk vissza
  addEventListener('storage', (ev) => {
    if (ev.key === 'kajapenz.kedvenc') kedvfriss();
    if (ev.key === 'kajapenz.allando') { if (lap === 'kezdo') hutorajzol(); else if (lap === 'kosar') { s = { ...s, allando: mindigolvas(), atir: null }; rajzol({ elso: true }); } }
    if (ev.key === 'kajapenz.kosar2' || (ev.key === 'kajapenz.kosar' && ev.newValue !== '""')) kosfriss();
    if (ev.key === 'kajapenz.beall') { beallfriss(); if (lap in NEZET) rajzol({ elso: true }); }
    if (ev.key === 'kajapenz.heti2' && lap === 'heti') { const c = hetolvas(); history.replaceState(history.state, '', '#' + c); s = { ...s, ...hetibol(c), napnyit: null }; rajzol({ elso: true }); }
  });
}

})();
