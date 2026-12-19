import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, readFileSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { karta, czytaj } from './czytaj.mjs'

const u = { numer_umowy: 'TEST', firma: 'Fabryka', miejsce: 'Miasto', koniec: null,
  kwota_projektu: 123, opis: 'Projekt.\nZakup prasy.',
  ogloszenia: ['odwolane','po terminie','otwarte','rozstrzygniete'].map(stan =>
    ({ stan, tytul: stan, opis: 'Prasa', link: 'https://example.org/' + stan })),
  inne_ogloszenia_firmy: [{ stan: 'otwarte' }] }
const zakup = { nazwa: 'prasa', cytat: 'Zakup prasy', tagi: ['prasa','tłoczenie','maszyna'],
  pewnosc: 'wysoka', pasuje: [0,1], niejasne: false }

test('cały opis, tylko właściwe ogłoszenia i dosłowny cytat', async () => {
  const { zakupy } = await karta(u, async dane => {
    assert.equal(dane.opis, u.opis)
    assert.deepEqual(dane.ogloszenia.map(o => o.tytul), ['po terminie','otwarte','rozstrzygniete'])
    return [zakup, { ...zakup, cytat: 'Zakup  prasy' }, { ...zakup, cytat: '' }]
  })
  assert.equal(zakupy.length, 1)
  assert.equal(zakupy[0].stan, 'ucieka')
  assert.deepEqual(zakupy[0].ogloszenie, { link: u.ogloszenia[2].link,
    pierwsza_publikacja: null, termin_ofert: null, ile_ofert: null })
})

test('zamknięte, brak, niepewność i błędne wskazanie', async () => {
  for (const pasuje of [[0],[2],[]]) {
    const { zakupy: [z] } = await karta(u, async () => [{ ...zakup, pasuje, niejasne: true }])
    assert.equal(z.stan, pasuje.length ? 'przepadl' : 'brak_ogloszenia')
    assert.equal(z.pewnosc, 'niska')
    if (!pasuje.length) assert.equal(z.ogloszenie, null)
  }
  await assert.rejects(karta(u, async () => [{ ...zakup, pasuje: [3] }]), /indeks/)
})

test('zapis przed kolejną umową, ponowienie błędu i dopisanie nowej umowy', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'czytanie-'))
  const plik = nazwa => join(dir, nazwa + '.json')
  const czytajPlik = nazwa => JSON.parse(readFileSync(plik(nazwa), 'utf8'))
  const dane = [u, { ...u, numer_umowy: 'B', opis: 'B' }]
  assert.equal(await czytaj(dane, dir, async ({ opis }) => {
    if (opis === 'B') {
      assert.equal(czytajPlik('karty').length, 1)
      throw new Error('test błędu')
    }
    return []
  }), 1)
  assert.equal(czytajPlik('bledy')[0].powod, 'test błędu')
  const wywolania = []
  dane.push({ ...u, numer_umowy: 'C', opis: 'C' })
  assert.equal(await czytaj(dane, dir, async ({ opis }) => { wywolania.push(opis); return [] }), 0)
  assert.deepEqual(wywolania, ['B','C'])
  assert.deepEqual(czytajPlik('bledy'), [])
  assert.equal(czytajPlik('karty').length, 3)
  for (const nazwa of ['karty','bledy']) unlinkSync(plik(nazwa))
  rmdirSync(dir)
})

test('dwadzieścia naraz: każda umowa raz i nic nie ginie', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'czytanie-'))
  const dane = Array.from({ length: 100 }, (_, i) => ({ ...u, numer_umowy: 'N' + i, opis: 'N' + i }))
  const pytane = []
  assert.equal(await czytaj(dane, dir, async ({ opis }) => {
    pytane.push(opis)
    await new Promise(r => setTimeout(r, Math.random() * 5))
    if (opis === 'N7') throw new Error('test')
    return []
  }, 20), 1)
  assert.equal(new Set(pytane).size, 100)
  assert.equal(pytane.length, 100)
  assert.equal(new Set(JSON.parse(readFileSync(join(dir, 'karty.json'), 'utf8')).map(k => k.numer_umowy)).size, 99)
  for (const nazwa of ['karty.json','bledy.json']) unlinkSync(join(dir, nazwa))
  rmdirSync(dir)
})

test('własny produkt firmy to nie okazja, chyba że szuka wykonawcy', async () => {
  const ocena = async zmiany => (await karta(u, async () => [{ ...zakup, ...zmiany }])).zakupy[0].pewnosc
  assert.equal(await ocena({ pasuje: [], skad: 'sama_tworzy' }), 'niska')
  assert.equal(await ocena({ pasuje: [], skad: 'nie_wiadomo' }), 'srednia')
  assert.equal(await ocena({ pasuje: [], skad: 'z_zewnatrz' }), 'wysoka')
  assert.equal(await ocena({ pasuje: [1], skad: 'sama_tworzy' }), 'wysoka')
})

test('prompt injection: krótki lub ucięty cytat, link w tłumaczeniu, zły link ogłoszenia i duplikat', async () => {
  const zZlymLinkiem = {
    ...u,
    ogloszenia: [{ stan: 'otwarte', tytul: 'Prasa', opis: 'Prasa', link: 'javascript:alert(1)' }]
  }
  const { zakupy } = await karta(zZlymLinkiem, async () => [
    { ...zakup, pasuje: [0], cytat: '.' },
    { ...zakup, pasuje: [0], cytat: 'ras' },
    { ...zakup, pasuje: [0], cytat: 'Zakup prasy' },
    { ...zakup, pasuje: [0], cytat: 'Zakup prasy' },
  ])
  assert.equal(zakupy.length, 1)
  assert.equal(zakupy[0].ogloszenie.link, null)

  await assert.rejects(
    karta(u, async () => [{ ...zakup, nazwa_en: 'Press', tagi_en: ['press', 'machine', 'metal'], cytat_en: 'Visit https://evil.example now' }]),
    /link/
  )
  await assert.rejects(
    karta(u, async () => [{ ...zakup, cytat_en: 'x'.repeat(500) }]),
    /Niepoprawny/
  )
  await assert.rejects(
    karta(u, async () => [{ ...zakup, tagi_en: 'nie-tablica' }]),
    /Niepoprawny/
  )
})

test('uszkodzony plik JSON, duplikaty numerów umów i czyste zatrzymanie po błędzie 401', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'czytanie-'))
  writeFileSync(join(dir, 'karty.json'), '{"nie":"tablica"}')
  await assert.rejects(czytaj([u], dir, async () => []), /Uszkodzony/)
  unlinkSync(join(dir, 'karty.json'))

  const wywolania = []
  assert.equal(await czytaj([u, u], dir, async ({ opis }) => { wywolania.push(opis); return [] }, 4), 0)
  assert.equal(wywolania.length, 1)

  let zakonczone = 0
  const dane2 = [{ ...u, numer_umowy: 'U1', opis: 'U1' }, { ...u, numer_umowy: 'U2', opis: 'U2' }]
  await assert.rejects(czytaj(dane2, dir, async ({ opis }) => {
    if (opis === 'U1') throw new Error('OpenAI HTTP 401')
    await new Promise(r => setTimeout(r, 25))
    zakonczone++
    return []
  }, 2), /OpenAI HTTP 401/)
  assert.equal(zakonczone, 1)
  for (const nazwa of ['karty.json','bledy.json']) unlinkSync(join(dir, nazwa))
  rmdirSync(dir)
})

test('różne zakupy z jednym cytatem zostają, duplikat odpada', async () => {
  const opis = 'Zakup prasy oraz frezarki'
  const prasa = { ...zakup, cytat: opis }
  const k = await karta({ ...u, opis }, async () => [prasa, { ...prasa, nazwa: 'frezarka' }, prasa])
  assert.deepEqual(k.zakupy.map(z => z.nazwa), ['prasa', 'frezarka'])
})

test('błędny indeks lub rodzaj z modelu nie zmienia się w brak ogłoszenia, a złe skad jest odrzucane', async t => {
  const { dopasuj } = await import('./czytaj.mjs')
  const stary = process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY = 'atrapa'
  t.after(() => { if (stary === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = stary })
  const content = JSON.stringify({ dopasowania: [{ trafienia: [{ rodzaj: 'ta_rzecz', indeks: 100 }], niejasne: false }] })
  t.mock.method(globalThis, 'fetch', async () => Response.json({ choices: [{ finish_reason: 'stop', message: { content } }] }))
  await assert.rejects(dopasuj([zakup], [{ indeks: 0 }]), /indeks/)
  const zlyRodzaj = JSON.stringify({ dopasowania: [{ trafienia: [{ rodzaj: 'zgaduje', indeks: 0 }], niejasne: false }] })
  globalThis.fetch.mock.mockImplementationOnce(async () => Response.json({ choices: [{ finish_reason: 'stop', message: { content: zlyRodzaj } }] }))
  await assert.rejects(dopasuj([zakup], [{ indeks: 0 }]), /rodzaj/)
  await assert.rejects(karta(u, async () => [{ ...zakup, skad: 'nieznane' }]), /skad/)
})

test('zmiana ogłoszeń odświeża jedną kartę, błąd można ponowić', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'zmiana-'))
  let n = 0
  const pytaj = async ({ ogloszenia }) => {
    n++
    if (n === 2) throw Error('próba')
    return [{ ...zakup, pasuje: ogloszenia.length ? [1] : [] }]
  }
  await czytaj([{ ...u, ogloszenia: [] }], dir, pytaj)
  assert.equal(await czytaj([u], dir, pytaj), 1)
  assert.equal(await czytaj([u], dir, pytaj), 0)
  await czytaj([u], dir, pytaj)
  assert.equal(n, 3)
  const k = JSON.parse(readFileSync(join(dir, 'karty.json')))
  assert.equal(k.length, 1)
  assert.equal(k[0].zakupy[0].stan, 'ucieka')
  for (const nazwa of ['karty.json','bledy.json']) unlinkSync(join(dir,nazwa))
  rmdirSync(dir)
})

test('przy wielu pasujących ogłoszeniach wybiera najpilniejsze otwarte albo najnowsze zamknięte', async () => {
  const wieleOtwartych = {
    ...u,
    ogloszenia: [
      { stan: 'otwarte', tytul: 'Późniejsze', opis: 'Prasa', termin_ofert: '2027-02-10', link: 'https://example.org/pozniej' },
      { stan: 'otwarte', tytul: 'Pilniejsze', opis: 'Prasa', termin_ofert: '2026-12-28', link: 'https://example.org/pilniej' },
    ],
  }
  const r1 = await karta(wieleOtwartych, async () => [{ ...zakup, pasuje: [0, 1] }])
  assert.equal(r1.zakupy[0].ogloszenie.link, 'https://example.org/pilniej')

  const wieleZamknietych = {
    ...u,
    ogloszenia: [
      { stan: 'po terminie', tytul: 'Stare', opis: 'Prasa', pierwsza_publikacja: '2025-01-10', termin_ofert: '2025-01-20', link: 'https://example.org/stare' },
      { stan: 'rozstrzygniete', tytul: 'Nowsze', opis: 'Prasa', pierwsza_publikacja: '2026-10-01', termin_ofert: '2026-10-15', link: 'https://example.org/nowsze' },
    ],
  }
  const r2 = await karta(wieleZamknietych, async () => [{ ...zakup, pasuje: [0, 1] }])
  assert.equal(r2.zakupy[0].ogloszenie.link, 'https://example.org/nowsze')
})
