import { dzisiaj, rozwin, szukaj, doPilnowania, podpowiedz } from './szukaj.mjs';

const podpowiedzi = [['AI agents','agenci AI'],['forklifts','wózki widłowe'],['solar panels','fotowoltaika'],['advertising','reklamy'],['websites','strony internetowe'],['servers','serwery'],['CNC machines','maszyny CNC'],['robots','roboty'],['training','szkolenia']];

// Ręcznie sprawdzone uzupełnienia kart pokazowych. Reszty wygenerowanych wariantów
// nie dodajemy automatycznie, żeby nie policzyć dwukrotnie tej samej rzeczy.
const dodatkowe = new Set([
  'modernizacja oświetlenia na LED', 'nowoczesny sprzęt komputerowy i licencje na oprogramowanie',
  'System backupu', 'Urządzenia rejestrujące parametry przepływu na gazomierzach miechowych z technologią GSM/GPRS/IoT',
  'Sprzęt medyczny i wyposażenie dostosowane do potrzeb osób ze szczególnymi potrzebami',
  'Szkolenia personelu w zakresie obsługi pacjentów ze szczególnymi potrzebami i wykorzystania wdrożonych rozwiązań'
]);

export function stanowiska(dane) {
  const linki=new Set();
  for(const u of dane)for(const o of u?.ogloszenia??[]){
    const t=o.tytul||'';
    const rola=/(?:^|[^\p{L}])(?:specjalist|ekspert|programist|laborant|analityk|anotator)(?:a|y|ę|ów|ki|ka|ą|ami)?(?!\p{L})|\bdata scientist\b/iu;
    if(o.link && ((rola.test(t)&&!/(?:szkoleni|kurs\b|kursy\b|warsztat|dostawa |zakup sprzętu)/iu.test(t)) ||
       /(?:na stanowisk[ou]|zatrudnienie|rekrutacja|poszukujemy)\s+(?:specjalist|ekspert|programist|laborant|analityk|anotator|data scientist)/iu.test(o.opis)))linki.add(o.link);
  }
  return linki;
}

export function polacz(sprawdzone, ai, starty, osoby=new Set()) {
  const mapa = new Map(sprawdzone.map(k=>[k.numer_umowy,{...k,sprawdzona:true}]));
  for (const k of ai) {
    if (!k || !k.numer_umowy || !Array.isArray(k.zakupy)) continue;
    const reczna = mapa.get(k.numer_umowy);
    if (!reczna) mapa.set(k.numer_umowy,k);
    else if (reczna.sprawdzona) {
      const inne = k.zakupy.filter(z=>dodatkowe.has(z.nazwa) && !reczna.zakupy.some(x=>x.cytat===z.cytat || x.nazwa===z.nazwa));
      reczna.zakupy = [...reczna.zakupy,...inne.map(z=>({...z,uzupelnienie:true}))];
    }
  }
  // Zachowaj kartę i jej identyfikator dla wcześniej zapisanych decyzji.
  return [...mapa.values()].map(k=>({...k,start:starty.get(k.numer_umowy),
    zakupy:k.zakupy.map(z=>osoby.has(z.ogloszenie?.link)
      ? {...z,stanowisko:true} : z)
  }));
}

const wojewodztwa = new Set('dolnośląskie kujawsko-pomorskie lubelskie lubuskie łódzkie małopolskie mazowieckie opolskie podkarpackie podlaskie pomorskie śląskie świętokrzyskie warmińsko-mazurskie wielkopolskie zachodniopomorskie'.split(' '));
function obszar(z) {
  const r=(z.miejsce||'').split(',').pop().trim().toLowerCase();
  return wojewodztwa.has(r)||r==='cały kraj' ? r : 'brak';
}

// Karty i potwierdzana wysyłka korzystają z identycznego wycinka danych.
function listaDla(w,region,sort) {
  const rows=region?w.filter(z=>obszar(z)===region):w;
  const termin=z=>z.ogloszenie?.termin_ofert||z.koniec||'9999';
  if(sort==='termin')rows.sort((a,b)=>termin(a).localeCompare(termin(b)));
  if(sort==='projekt')rows.sort((a,b)=>(b.kwota??0)-(a.kwota??0));
  return rows;
}
function kandydaci(rows,decyzje,filtr) {
  // Na ekranie ogłoszenia są nad planami, po trzy widoczne karty na grupę.
  const top=stan=>rows.filter(z=>z.stan===stan).slice(0,3);
  return doPilnowania([...top('ucieka'),...top('brak_ogloszenia')],decyzje,filtr);
}

export function katalog(karty, dzis=dzisiaj()) {
  const lista = rozwin(karty,dzis,true);
  const poId = new Map(lista.map(z=>[z.id,z]));
  const aktywne = lista.filter(x=>!x.archiwalna);
  const razem = {brak_ogloszenia:0,ucieka:0,do_sprawdzenia:0,przepadl:0};
  for (const x of aktywne) razem[x.stan]++;
  const firmy = new Set(aktywne.map(x=>x.firma.trim().toLowerCase())).size;
  const sprawdzone=aktywne.filter(z=>z.waga===2);
  const przyklady=Object.entries({brak_ogloszenia:'serwery',ucieka:'agenci AI',przepadl:'fotowoltaika'})
    .map(([stan,q])=>szukaj(q,sprawdzone).find(z=>z.stan===stan) ?? sprawdzone.find(z=>z.stan===stan))
    .filter(Boolean);
  let sugestie;
  const szukane = q=>szukaj(q,aktywne);
  function widok(decyzje) {
    const status = z=>({...z, historia:decyzje[z.id]?.historia ?? [],
      status:decyzje[z.id]?.decyzja ?? (decyzje[z.id]?.wyslano?'wyslane':null)});
    const sprawa = id=>poId.get(id) ?? (decyzje[id]?.karta ? {...decyzje[id].karta,archiwalna:true} : null);
    const zapisane = Object.keys(decyzje).map(sprawa).filter(Boolean).map(status).filter(z=>z.status);
    const liczby = {umow:karty.length, firmy, moje:zapisane.filter(z=>z.status==='biore').length, decyzjeIds:zapisane.map(z=>z.id)};
    return {
      sprawa: id=>{const z=sprawa(id);return z && status(z)},
      moje: ()=>({...liczby,zakupy:zapisane}),
      wybierz: (q,filtr,region,sort)=>kandydaci(listaDla(szukane(q),region,sort),decyzje,filtr),
      szukaj(q,region,sort) {
        const wyniki = q ? szukane(q) : [];
        const regiony=[...new Set(wyniki.map(obszar))];
        const w=listaDla(wyniki,region,sort);
        sugestie ??= podpowiedzi.map(([en,pl])=>({en,pl,ile:szukane(pl).filter(x=>x.stan==='brak_ogloszenia'||x.stan==='ucieka').length})).filter(p=>p.ile);
        const alerty = Object.fromEntries(['all','brak_ogloszenia','ucieka'].map(f=>[f,kandydaci(w,decyzje,f).map(x=>x.id)]));
        return {...liczby,razem,alerty,regiony,podpowiedzi:sugestie,
          czyChodzilo:q && !w.length ? podpowiedz(q,aktywne) : null,
          przyklady:q?[]:przyklady.map(status),
          zakupy:w.map(status)};
      }
    };
  }
  return {widok,poId,dzis};
}
