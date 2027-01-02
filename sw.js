const KESZLET = {"jel":"f9074083fa5dbacd","fajlok":[["index.html","736b117144f5d7e2"],["etelek.html","62e1c4e235e6c8a1"],["akciok.html","b8546fc451e71832"],["tema/mai.html","9810c71202ff7828"],["heti.html","935cbaaa4a982cd8"],["kosar.html","c8d50026091fe6df"],["arak.html","62bfaa67404bdc9e"],["404.html","c02f0ab59a8e825b"],["jel.svg","87f9b4370941afd0"],["csik.svg","6787b8b915033eae"],["futo-allo.svg","a94698b774ec2c87"],["futo-fekvo.svg","4129587f46ec9e6f"],["stilus.css?v=039a93f3","039a93f3c4bd43d5"],["adat.js?v=6a7c5cbd","6a7c5cbd9c83d041"],["kajapenz.js?v=6d73d370","6d73d37087911cfa"],["uzletek.js?v=8f1d8073","8f1d8073c65b6fb8"],["betu/kalam-ext.woff2","1099e56781c48f97"],["betu/kalam.woff2","954410601a823f37"],["betu/karla-ext.woff2","86844b3e23c7d2a6"],["betu/karla.woff2","3b1eb09a53fd7b26"],["betu/young-ext.woff2","9e6eb8e5e38f9dcb"],["betu/young.woff2","6ba68b9927ad2a64"]],"asztal":["tema/mai.html","tema/hetkoznap.html","tema/mexikoi.html","tema/olasz.html","tema/nasi.html","tema/vasarnap.html","tema/reggeli.html","tema/vendeg.html","tema/levesek.html","tema/fozelekek.html","tema/edesseg.html","tema/filler.html","recept/tejszines-csirkes-teszta.html","recept/turos-csusza.html","recept/husos-spagetti.html","recept/brokkolis-teszta.html","recept/sonkas-tejfolos-teszta.html","recept/rizses-hus.html","recept/kolbaszos-lecso.html","recept/krumplifozelek-virslivel.html","recept/zoldborsofozelek-fasirttal.html","recept/lencsefozelek.html","recept/paprikas-krumpli.html","recept/csirkes-zoldborsos-rizs.html","recept/sult-hal-krumplival.html","recept/karfiolleves.html","recept/kaposztas-teszta.html","recept/turos-palacsinta.html","recept/tojasos-nokedli.html","recept/krumplis-teszta.html","recept/gombas-csirkemell.html","recept/rantott-csirkemell.html","recept/paradicsomos-husgomboc.html","recept/fasirt-purevel.html","recept/gombapaprikas.html","recept/spenotfozelek.html","recept/rantott-sajt.html","recept/zoldseges-rizs.html","recept/gulyasleves.html","recept/bableves.html","recept/paradicsomleves.html","recept/krumplileves.html","recept/zoldborsokremleves.html","recept/brokkolikremleves.html","recept/fokhagymakremleves.html","recept/hortobagyi-palacsinta.html","recept/toltott-paprika.html","recept/szekelykaposzta.html","recept/lasagne.html","recept/sult-csirke.html","recept/sertesporkolt.html","recept/rakott-krumpli.html","recept/paprikas-csirke.html","recept/marhaporkolt.html","recept/rakott-kaposzta.html","recept/rakott-karfiol.html","recept/csirkehusleves.html","recept/sult-oldalas.html","recept/brassoi.html","recept/sajtos-karaj.html","recept/csirkeszarny-hasabbal.html","recept/husgolyok.html","recept/almas-pite.html","recept/sonkas-rantotta.html","recept/bundas-kenyer.html","recept/virsli-zsemlevel.html","recept/korozott.html","recept/bananos-palacsinta.html","recept/joghurtos-gyumolcstal.html","recept/melegszendvics.html","recept/tojaskrem.html","recept/turogomboc.html","recept/csaszarmorzsa.html","recept/tejberizs.html","recept/kakaos-kocka.html","recept/banankenyer.html","recept/gorog-salata.html","recept/tonhalas-teszta.html","recept/sajttal.html","recept/vegyes-hidegtal.html","recept/paradicsom-mozzarella.html","recept/nasital-filmhez.html","recept/toltott-tojas.html","recept/sult-camembert.html","recept/carbonara.html","recept/csirkes-taco.html","recept/sajtos-quesadilla.html","recept/chilis-bab.html","recept/nachos.html","recept/margherita-pizza.html","recept/hot-dog.html","recept/hamburger.html"],"kepek":"97c467eb"};
// Net nélkül is megnyílik az oldal. A böngésző ezt a programot a lapoktól külön futtatja, ezért nem kerül bele a kajapenz.js-be.
// Az elejére az építés írja oda, mi tartozik egy készletbe: KESZLET = { jel, fajlok: [[cím, lenyomat], …], asztal: [az asztal lapjából kirajzolható címek], kepek }.
// A lapok, az árak, a program, a stílus és a betűk együtt cserélődnek: új készlet csak akkor lép életbe, ha minden darabja megjött, és bájtra az, aminek lennie kell. Addig a régi marad.
// Ha ez valaha elromlik: beallitas.mjs, netnelkul: false. Olyankor a sw-veszfek.js kerül ki ugyanezen a címen, az letörli a mentett példányt, és kikapcsolja magát.
const ITT = new URL('./', self.location).href, TAR = 'kajapenz-' + KESZLET.jel, KEPTAR = 'kajapenz-kep-' + KESZLET.kepek;
const VAR = 3000, KEPDB = 160; // ennyi ezredmásodpercig várunk a hálózatra, és ennyi megnézett képet tartunk meg

const lenyomat = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', t))].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('');
async function hoz([cim, jel]) {
  for (const cache of [cim.endsWith('.html') ? 'no-cache' : 'default', 'reload']) { // aminek a címében ott a lenyomata, az a laphoz már letöltődött, nem kérjük el újra
    const v = await fetch(ITT + cim, { cache }); if (!v.ok) continue;
    const t = await v.arrayBuffer(); if ((await lenyomat(t)) === jel) return [cim, t, v.headers.get('Content-Type')];
  }
  throw new Error('Nem az jött, aminek lennie kell: ' + cim); // félúton járó kitétel, wifis bejelentkező lap: legközelebb újra próbálja
}
// A tárolóból olvasás soha nem dobhat hibát: ha a tároló nem érhető el, a hálózatról még jöhet a lap
const tarbol = async (ut, hol) => { try { return await caches.match(ITT + ut, hol && { cacheName: hol }); } catch { return undefined; } };
// Félbeszakadt mentésből nem adunk lapot: lehet, hogy az árak vagy a program hiányzik hozzá
const keszbol = async (ut) => ((await tarbol('kesz', TAR)) ? tarbol(ut, TAR) : undefined);
async function telepit() {
  const l = await Promise.all(KESZLET.fajlok.map(hoz)); await caches.delete(TAR); // visszagörgetett kiadásnál már volt ilyen: így az is a sor végére kerül, és az activate tényleg az előzőt tartja meg
  const c = await caches.open(TAR), tesz = (cim, t, tipus) => c.put(ITT + cim, new Response(t, { headers: { 'Content-Type': tipus } }));
  try {
    for (const [cim, t, tipus] of l) {
      if (!cim.endsWith('.html')) { await tesz(cim, t, tipus); continue; }
      const h = new TextDecoder().decode(t), jelolt = (mi) => h.replace('<html lang="hu"', '<html lang="hu" data-mentett="' + mi + '"'); // a mentett lap erről tudja magáról, hogy nem a hálózatról jött
      await tesz(cim, jelolt('1'), tipus);
      if (cim === 'tema/mai.html') await tesz('asztal', jelolt('asztal'), tipus); // a receptek és a tematikák ugyanez a lap, a cím alapján rajzolja ki magát
    }
    await tesz('kesz', '', 'text/plain'); // utoljára: ebből látszik, hogy megvan az egész
  } catch (h) { await caches.delete(TAR); throw h; } // betelt a tároló: fél készlet ne maradjon
}
// Ha a böngésző közben kiürítette a tárolót, változatlan sw.js mellett magától nem települne újra
let javitas = null;
const helyreall = () => { javitas = javitas || (async () => { if (!(await tarbol('kesz', TAR))) await telepit(); })().catch(() => {}).then(() => { javitas = null; }); return javitas; };

self.addEventListener('install', (ev) => ev.waitUntil(telepit().then(() => self.skipWaiting())));

self.addEventListener('activate', (ev) => ev.waitUntil((async () => {
  try {
    const n = await caches.keys(), regi = n.filter((x) => /^kajapenz-[0-9a-f]+$/.test(x) && x !== TAR), kep = n.filter((x) => x.startsWith('kajapenz-kep-') && x !== KEPTAR);
    await Promise.all([...regi.slice(0, -1), ...kep].map((x) => caches.delete(x))); // az előző készlet még kell: a nyitva lévő lapok abból valók
  } catch {}
  await self.registration.navigationPreload?.enable();
  await self.clients.claim();
})()));

// Van net: a friss lap jön. Ha nincs, vagy nem válaszol időben, a mentett. Amit a mentett készlet nem ismer, arra net nélkül a hibalap jön, nem egy másik étel.
async function lapot(ev, ut) {
  const halo = (async () => (await ev.preloadResponse) || fetch(ev.request))(); ev.waitUntil(halo.then((v) => v.ok && helyreall()).catch(() => {}));
  const mentett = (await keszbol(ut || 'index.html')) || (KESZLET.asztal.includes(ut) && (await keszbol('asztal')));
  if (!mentett) return halo.catch(async (h) => { const n = await keszbol('404.html'); if (n) return n; throw h; });
  const jo = halo.then((v) => { if (v.status >= 500) throw new Error('A kiszolgáló hibát adott'); return v; });
  return Promise.race([jo, new Promise((_, nem) => setTimeout(nem, VAR))]).catch(() => mentett);
}
// Amit egyszer megnézett, az net nélkül is megvan. Ami nincs meg, annak a helyén az üres tányér marad, nem a törött kép jele.
async function kepet(ev, ut) {
  const van = await tarbol(ut, KEPTAR); if (van) return van;
  try {
    const v = await fetch(ev.request);
    if (v.status === 200) { const m = v.clone(); ev.waitUntil((async () => { const c = await caches.open(KEPTAR); await c.put(ITT + ut, m); const l = await c.keys(); for (const x of l.slice(0, Math.max(0, l.length - KEPDB))) await c.delete(x); })().catch(() => {})); }
    return v;
  } catch { return new Response('<svg xmlns="http://www.w3.org/2000/svg"/>', { headers: { 'Content-Type': 'image/svg+xml' } }); }
}
const darabot = async (ev, ut) => (await tarbol(ut, TAR)) || (await tarbol(ut)) || fetch(ev.request);

self.addEventListener('fetch', (ev) => {
  const k = ev.request, cim = k.url.split('#')[0]; if (k.method !== 'GET' || !cim.startsWith(ITT)) return;
  const ut = cim.slice(ITT.length);
  if (k.mode === 'navigate') ev.respondWith(lapot(ev, ut.split('?')[0]));
  else if (ut.startsWith('kep/')) ev.respondWith(kepet(ev, ut));
  else if (/\.(js|css|woff2|svg)(\?v=\w+)?$/.test(ut)) ev.respondWith(darabot(ev, ut));
});
