import { createHash } from 'node:crypto';

const KONCOWKI = ['owymi', 'owych', 'owego', 'owemu', 'owej', 'owym', 'owa', 'owe', 'owy', 'ami', 'ach', 'ego', 'emu', 'ymi', 'imi', 'ych', 'ich', 'ow', 'ie', 'ia', 'iu', 'ii', 'ej', 'ym', 'im', 'a', 'e', 'i', 'y', 'u', 'o'];
const POMIJANE = new Set([
  'i', 'w', 'z', 'do', 'na', 'dla', 'oraz', 'lub', 'ze', 'o',
  'sprzedaje', 'sprzedajemy', 'robie', 'robimy', 'tworze', 'tworzymy', 'buduje', 'budujemy',
  'wykonuje', 'wykonujemy', 'projektuje', 'projektujemy', 'dostarczam', 'dostarczamy',
  'wdrazam', 'wdrazamy', 'montuje', 'montujemy', 'oferuje', 'oferujemy', 'produkujemy',
  'swiadczymy', 'zajmujemy', 'tworzenie', 'projektowanie', 'agencja',
  'we', 'sell', 'the', 'and', 'for', 'of', 'build', 'make', 'offer', 'provide', 'create', 'develop', 'agency',
]);

export const rdzen = (s) => {
  if (/^windows?$/.test(s)) return 'window'; // bez tego okna to to samo co winda
  if (/^cares?$/.test(s)) return 'care'; // bez tego opieka (care) to samochód (car)
  if (s.length > 4 && /[^sui]s$/.test(s)) s = s.slice(0, -1); // angielska liczba mnoga
  if (s.length <= 3) return s;
  if (/[^aeiouy]e[kc]$/.test(s)) return s.slice(0, -2) + s.at(-1); // wózek -> wozk, jak wózki
  const k = KONCOWKI.find((k) => s.endsWith(k) && s.length - k.length >= 3);
  return k ? s.slice(0, -k.length) : s;
};
export const slowa = (t) =>
  String(t ?? '').toLowerCase()
    .replace(/(?<![a-ząćęłńóśźż])pię(?:ć|ci[a-ząćęłńóśźż]*)(?![a-ząćęłńóśźż])/gu, 'piec5')
    .replace(/ł/g, 'l').normalize('NFD').replace(/\p{M}/gu, '')
    .split(/[^a-z0-9]+/).filter((s) => s && !POMIJANE.has(s)).map(rdzen);

// shortcut: ręczna lista podobnych słów, dopisz grupę, gdy ktoś na sali szuka czegoś innego
const GRUPY = [
  [['wózek', 'sztaplarka', 'widlak', 'forklift', 'pallet truck', 'stacker'], ['inwalidzki', 'dziecięcy', 'wheelchair', 'trolejbus', 'narzędziowy', 'kelnerski', 'reach']],
  [['fotowoltaika', 'fotowoltaiczna', 'fotowoltaiczny', 'pv', 'panele słoneczne', 'photovoltaic', 'solar']],
  [['strona', 'www', 'witryna', 'landing page', 'sklep internetowy', 'ecommerce', 'e-commerce', 'webowy', 'website', 'online store', 'web']],
  [['ai', 'sztuczna inteligencja', 'uczenie maszynowe', 'model językowy', 'chatbot', 'artificial intelligence', 'language model']],
  [['reklama', 'marketing', 'google ads', 'meta ads', 'kampania', 'ads', 'advertising', 'campaign'], ['socjotechniczny', 'phishing']],
  // Trzecia lista: znajdujemy też to, ale samo to słowo nie otwiera całej grupy (aplikacja mobilna to nie każdy program).
  [['oprogramowanie', 'software', 'programowanie', 'system informatyczny', 'system it'], ['klej', 'patent', 'lakier', 'powłoka', 'glue', 'coating'], ['aplikacja', 'app', 'apps', 'web application', 'mobile application', 'software application']],
  [['aplikacja', 'app', 'apps', 'aplikacja mobilna', 'mobile app', 'mobile apps', 'web application', 'mobile application', 'software application'], ['klej', 'patent', 'lakier', 'powłoka', 'glue', 'coating']],
  [['okno', 'window', 'stolarka okienna']],
  [['szkolenie', 'kurs', 'training', 'course']],
  [['serwer', 'server']],
  [['komputer', 'laptop', 'sprzęt komputerowy', 'sprzęt it', 'computer', 'it equipment'], [], ['serwer','server']],
  [['robot', 'robotyzacja', 'robotyczny', 'zrobotyzowany', 'robotic', 'cobot'], ['budowlane']],
  [['cnc', 'cncs', 'obrabiarka', 'frezarka', 'tokarka', 'lathe', 'milling machine']],
  [['samochód', 'auto', 'car', 'cars']],
  [['pojazd','vehicle'],[],['samochód','car']],
  [['roboty budowlane', 'prace budowlane', 'budowa', 'construction', 'building']],
].map(([podobne, bez = [], takze = []]) => ({ podobne: podobne.map(slowa), bez: bez.flatMap(slowa), szukane: [...podobne, ...takze].map(slowa) }));

const ma = (zbior, fraza) => fraza.every((s) => zbior.has(s));

// 0: szukane słowa są w nazwie zakupu, 1: w nazwie jest coś podobnego, 2: tylko w tagach, null: nie pasuje.
const indeksSlow = new WeakMap();

function slowaZakupu(zakup) {
  let wpis = indeksSlow.get(zakup);
  if (!wpis) {
    const n = new Set(slowa(`${zakup.nazwa ?? ''} ${zakup.nazwa_en ?? ''}`));
    const tagi = Array.isArray(zakup.tagi) ? zakup.tagi : [];
    const tagiEn = Array.isArray(zakup.tagi_en) ? zakup.tagi_en : [];
    const z = new Set(slowa([zakup.nazwa ?? '', ...tagi, zakup.nazwa_en ?? '', ...tagiEn].join(' ')));
    wpis = { n, z };
    indeksSlow.set(zakup, wpis);
  }
  return wpis;
}


function dopasowanie(pytanie) {
  const p = new Set(slowa(pytanie));
  if (!p.size) return () => null;
  const grupy = GRUPY.filter(g => g.podobne.some(f => ma(p, f)) && !g.bez.some(s => p.has(s)));
  const pozostale = new Set(p);
  for (const g of grupy) {
    for (const f of g.podobne) if (ma(p, f)) for (const s of f) pozostale.delete(s);
  }
  // Zachowaj podpowiedzi i warianty kategorii, ale wymagaj dodatkowych określeń branżowych.
  for (const [kategoria, dodatki] of Object.entries({
    wozk: ['widl', 'magazyn', 'palet'], ai: ['agent', 'agenc'], solar: ['panel'],
    fotowoltaik: ['panel', 'instalacj'], fotowoltaiczn: ['panel', 'instalacj'],
    stron: ['internet'], cnc: ['maszyn', 'machin'], robot: ['przemysl', 'industrial'],
  })) if (p.has(kategoria)) for (const s of dodatki) pozostale.delete(s);
  if (grupy.some((g) => g.podobne.some((f) => f.length === 1 && f[0] === 'ai'))) {
    pozostale.delete('agent');
    pozostale.delete('agenc');
  }
  const auto=['samochod','aut','car','cars'].some(w=>p.has(w));
  const agentAI=(p.has('agent')||p.has('agenc'))&&grupy.some(g=>g.podobne.some(f=>f.length===1&&f[0]==='ai'));
  const strona = ['stron', 'websit', 'www', 'witryn', 'landing'].some(w => p.has(w));
  const pv = ['fotowoltaik','fotowoltaiczn','solar','pv','photovoltaic'].some(w=>p.has(w)) && !['szkolen','training','kurs','course'].some(w=>p.has(w));
  const widlowy = p.has('widl') || p.has('forklift');
  return zakup => {
    const {n,z} = slowaZakupu(zakup);
    if (auto && (!['samochod','aut','car','cars'].some(w=>n.has(w)) ||
      /(?:ładowark|parking|waga samochod|equip auto|auto-adapt|fotelik|stacj.{0,8}ładowania do)/iu.test(zakup.nazwa))) return null;
    if (agentAI && !['agent','agenc','chatbot','asystent','assistant'].some(w=>z.has(w))) return null;
    if (strona) {
      const tytul = `${zakup.nazwa ?? ''} ${zakup.nazwa_en ?? ''}`;
      if (/(?:sem\/seo|kampani|campaign|stoisk[oa] targow|trade fair booth)/iu.test(tytul) &&
          !/(?:stron|website|www|witryn|landing|sklep)/iu.test(tytul)) return null;
    }
    if (widlowy) {
      if (!['widl', 'forklift', 'palet', 'pallet', 'podnoszen', 'systemow', 'stacker'].some(w => z.has(w))) return null;
      if (typeof zakup.cytat === 'string' && /zastąpi\s+\S*\s*wózk/iu.test(zakup.cytat) && !n.has('widl') && !n.has('forklift')) return null;
    }
    if (grupy.some(g=>g.bez.some(s=>z.has(s)) || !g.szukane.some(f=>ma(z,f)))) return null;
    if (![...pozostale].every(s=>z.has(s) || (grupy.length && slowa(zakup.firma).includes(s)))) return null;
    if (pv && /szkoleni|kursy?\b|training|course/iu.test(zakup.nazwa)) return 3;
    if (pv && /fotowolta|\bpv\b|solar|photovoltaic/iu.test(zakup.nazwa) && /instalacj|panel|moduł|elektrowni|montaż|installation/iu.test(zakup.nazwa)) return 0;
    if (strona && /^(prowadzenie|utrzymanie|tłumaczenie)|informacyjno-promocyjne/iu.test(zakup.nazwa)) return 1;
    if (ma(n, [...p])) return 0;
    if (strona && (n.has('stron') || n.has('websit') || n.has('www') || n.has('witryn') || n.has('landing'))) return 0;
    if (widlowy && (n.has('widl') || n.has('forklift'))) return 0;
    const pozostaleWNazwie = [...pozostale].every((s) => n.has(s));
    return grupy.some((g) => g.szukane.some((f) => ma(n, f))) && pozostaleWNazwie ? 1 : 2;
  };
}
export const trafnosc = (pytanie, zakup) => dopasowanie(pytanie)(zakup);

const dzien = (d) => {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const ms = Date.parse(`${d}T00:00:00Z`);
  if (Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) !== d) return null;
  return Number.isFinite(ms) ? ms / 864e5 : null;
};
export const dzisiaj = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' });

// Rejestr pisze pełną formę prawną i adres urzędowy; handlowcowi starczy nazwa i miasto.
export const krotkaFirma = (f) => {
  const s = String(f ?? '');
  return s.replace(/[\s,]*(prosta )?(spółka|sp\.)\s*(akcyjna|jawna|komandytow\S*|z\s*o\s*\.\s*o\.?|z\s+ogr\S*\s+odpow\S*|k\.|j\.)(?=$|[\s.,]).*$/iu, '').trim() || s;
};
export const krotkieMiejsce = (m) => {
  const s = String(m ?? '');
  const [, woj, , gm] = s.match(/^WOJ\.: ([^,|]+)(, POW[^|]*?GM\.: ([^|]+))?/) ?? [];
  if (!woj) return s;
  return [gm?.replace(/ - .*$/, ''), woj.toLowerCase()].filter(Boolean).map((x) => x.trim()).join(', ');
};
const kupuje = /(?:^|[^\p{L}])(?:zakup|dokup|kup(?:i|no)|nabyci|nabędzie|dostaw|wdroż|zlecen|wynaj|zamówieni|licencj)/iu;

const KOLEJ = ['brak_ogloszenia', 'ucieka', 'do_sprawdzenia', 'przepadl'];
const STANY = new Set(KOLEJ);

export function rozwin(karty, dzis = dzisiaj(), archiwum = false) {
  const dzisDzien = dzien(dzis);
  const uzyte = new Set();
  // Po połowie projektu (lub po jego zakończeniu) rzecz bez ogłoszenia jest pewnie dawno kupiona, więc nie każemy tam dzwonić.
  const zaStary = (k) => {
    const [od, doKiedy] = [dzien(k.start ?? ''), dzien(k.koniec ?? '')];
    if (doKiedy !== null && dzisDzien !== null && dzisDzien > doKiedy) return true;
    return od !== null && doKiedy !== null && dzisDzien !== null && dzisDzien - od > (doKiedy - od) / 2;
  };
  return karty.flatMap((k) => (Array.isArray(k?.zakupy) ? k.zakupy : [])
    .filter((z) => z && z.pewnosc !== 'niska' && STANY.has(z.stan) && typeof z.cytat === 'string' && (archiwum || !(z.stan === 'brak_ogloszenia' && zaStary(k))))
    .map((z) => {
      const o = z.ogloszenie;
      const termin = o?.termin_ofert ? dzien(o.termin_ofert) : null;
      const publikacja = o?.pierwsza_publikacja ? dzien(o.pierwsza_publikacja) : null;
      const zostalo = termin !== null && dzisDzien !== null ? termin - dzisDzien : null;
      const numer = (t) => createHash('sha256').update(t).digest('hex').slice(0, 12);
      let id = numer(`${k.numer_umowy}|${z.cytat}`);
      // Dwa zakupy mogą mieć ten sam cytat, a decyzja ma dotyczyć tylko jednego.
      if (uzyte.has(id)) id = numer(`${k.numer_umowy}|${z.cytat}|${z.nazwa ?? ''}`);
      let sufiks = 2;
      while (uzyte.has(id)) id = numer(`${k.numer_umowy}|${z.cytat}|${z.nazwa ?? ''}|${sufiks++}`);
      uzyte.add(id);
      const sprawdz = z.stanowisko || z.skad==='sama_tworzy' || z.sama_tworzy===true ||
        /(?:firma|spółka|wnioskodawca|beneficjent|konsorcjum)\s+(?:samodzielnie\s+)?(?:opracuje|opracowuje|wytworzy|tworzy|rozwija|stworzy)\b/iu.test(z.cytat);
      const niepewna = !!sprawdz || !k.sprawdzona && z.stan === 'brak_ogloszenia' && !/(?:^|[^\p{L}])(?:zakup|dokup|kupno|nabyci|nabędzie|dostaw|zlecen|wynaj|zamówieni|licencj)/iu.test(z.cytat);
      return {
        niepewna, id, start: k.start, archiwalna: z.stan === 'brak_ogloszenia' && zaStary(k),
        numer_umowy: k.numer_umowy, firma: krotkaFirma(k.firma), miejsce: krotkieMiejsce(k.miejsce), kwota: k.kwota_projektu, koniec: k.koniec,
        nazwa: z.nazwa, tagi: Array.isArray(z.tagi) ? z.tagi : [], cytat: z.cytat, nazwa_en: z.nazwa_en, tagi_en: Array.isArray(z.tagi_en) ? z.tagi_en : undefined, cytat_en: z.cytat_en, pewnosc: sprawdz?'niska':z.pewnosc, ogloszenie: sprawdz?null:o,
        waga: k.sprawdzona && !z.uzupelnienie ? 2 : kupuje.test(z.cytat) ? 1 : 0,
        stan: sprawdz?'do_sprawdzenia':z.stan === 'ucieka' && zostalo !== null && zostalo < 0 ? 'przepadl' : z.stan,
        zostalo:sprawdz?null:zostalo, dni_na_oferte: !sprawdz && termin !== null && publikacja !== null ? termin - publikacja : null,
      };
    }));
}

const pewny = (z) => z.niepewna ? 2 : (z.pewnosc === 'wysoka' ? 0 : 1);
const nazwaFirmy = s=>normRaw(s).replace(/[„”"“]/g,'').trim().replace(/\s+/g,' ');
export function szukaj(pytanie, zakupy) {
  const firma = nazwaFirmy(pytanie);
  if(firma.length>=3){
    const poNazwie=zakupy.filter(z=>nazwaFirmy(z.firma)===firma);
    if(poNazwie.length)return poNazwie;
  }
  const ocen = dopasowanie(pytanie);
  const traf = new Map(zakupy.map((z) => [z, ocen(z)]));
  const wTagach = (z) => traf.get(z) >= 2;
  const sprawdzona = (z) => z.waga === 2 && !wTagach(z);
  return zakupy.filter((z) => traf.get(z) !== null).sort((a, b) =>
    KOLEJ.indexOf(a.stan) - KOLEJ.indexOf(b.stan)
    || (a.stan === 'brak_ogloszenia'
      ? traf.get(a) - traf.get(b) || pewny(a) - pewny(b) || sprawdzona(b) - sprawdzona(a) || b.waga - a.waga
      : wTagach(a) - wTagach(b) || (a.stan === 'ucieka' ? (a.zostalo ?? 1e9) - (b.zostalo ?? 1e9)
        : (b.ogloszenie?.pierwsza_publikacja ?? '').localeCompare(a.ogloszenie?.pierwsza_publikacja ?? ''))));
}

function odleglosc(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[m][n];
}

const normRaw = (s) => String(s ?? '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/\p{M}/gu, '');
const slownikCache = new WeakMap();
const BAZOWE_HASLA = [
  'fotowoltaika', 'serwery', 'szkolenia', 'wózki', 'widłowe', 'paletowe', 'reklamy', 'marketing',
  'strony', 'internetowe', 'oprogramowanie', 'aplikacje', 'mobilne', 'roboty', 'przemysłowe',
  'komputery', 'laptopy', 'samochody', 'pojazdy', 'meble', 'okna', 'budowa', 'cyberbezpieczeństwo',
  'klimatyzacja', 'monitoring', 'kamery', 'drukarki', 'magazyny', 'energii', 'pompy', 'ciepła',
  'forklifts', 'servers', 'websites', 'advertising', 'software', 'training', 'robots', 'solar', 'panels', 'vehicles', 'windows',
];

function slownikZakupow(zakupy) {
  let mapa = slownikCache.get(zakupy);
  if (!mapa) {
    mapa = new Map();
    const dodaj = (orig, waga = 1) => {
      const n = normRaw(orig);
      if (n.length < 4 || !/^[a-z0-9]+$/.test(n)) return;
      const wpis = mapa.get(n);
      if (!wpis) mapa.set(n, { orig: orig.toLowerCase(), ile: waga });
      else {
        wpis.ile += waga;
        if (waga >= 50) wpis.orig = orig.toLowerCase();
      }
    };
    for (const z of zakupy) {
      const teksty = [z.nazwa, z.nazwa_en, ...(z.tagi || []), ...(z.tagi_en || [])];
      for (const t of teksty) {
        for (const w of String(t ?? '').match(/[\p{L}\p{N}]+/gu) ?? []) dodaj(w, 1);
      }
    }
    for (const h of BAZOWE_HASLA) dodaj(h, 50);
    slownikCache.set(zakupy, mapa);
  }
  return mapa;
}

export function podpowiedz(pytanie, zakupy) {
  const tokeny = String(pytanie ?? '').trim().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (!tokeny.length || tokeny.length > 6) return null;
  const mapa = slownikZakupow(zakupy);
  let zmieniono = false;
  const wynik = tokeny.map((tok) => {
    const n = normRaw(tok);
    if (n.length < 5 || POMIJANE.has(n) || mapa.has(n)) return tok;
    const limit = n.length >= 9 ? 2 : 1;
    let najlepszy = null;
    for (const [k, info] of mapa) {
      if (Math.abs(k.length - n.length) > limit) continue;
      const dist = odleglosc(n, k);
      if (dist > limit) continue;
      const tenSamStart = k[0] === n[0] ? 1 : 0;
      if (!najlepszy || dist < najlepszy.dist ||
          (dist === najlepszy.dist && (tenSamStart > najlepszy.start || (tenSamStart === najlepszy.start && info.ile > najlepszy.ile)))) {
        najlepszy = { orig: info.orig, dist, start: tenSamStart, ile: info.ile };
      }
    }
    if (!najlepszy) return tok;
    zmieniono = true;
    return najlepszy.orig;
  });
  if (!zmieniono) return null;
  const kandydat = wynik.join(' ');
  return szukaj(kandydat, zakupy).length ? kandydat : null;
}

export function doPilnowania(znalezione, zalatwione, filtr = 'all') {
  const firmy = new Set(), linki = new Set(), wybrane = [];
  // Otwarte ogłoszenia mają mniej czasu, więc idą przed planami, tak jak „Sprawdź najpierw” na ekranie.
  const kolejka = filtr === 'all'
    ? [...znalezione.filter(z => z.stan === 'ucieka'), ...znalezione.filter(z => z.stan !== 'ucieka')]
    : znalezione;
  for (const z of kolejka) {
    if (z.archiwalna || zalatwione[z.id] || (filtr !== 'all' && z.stan !== filtr)) continue;
    if (!(z.stan === 'ucieka' || (z.stan === 'brak_ogloszenia' && z.pewnosc === 'wysoka' && !z.niepewna))) continue;
    const firma = z.firma.toLowerCase().replace(/[„”"]/g,'').trim().replace(/\s+/g,' ');
    const link=z.ogloszenie?.link?.split(/[?#]/)[0].replace(/\/$/,'');
    if (!firma || firmy.has(firma) || (link && linki.has(link)) || z.skad==='sama_tworzy' || z.sama_tworzy || z.stanowisko) continue;
    if(link)linki.add(link);
    firmy.add(firma);
    wybrane.push(z);
    if (wybrane.length === 3) break;
  }
  return wybrane;
}
