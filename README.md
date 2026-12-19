# Dolda Fel – Next.js + TypeScript

Gratis områdesrapport + betald granskning av dolda fel för bostäder i Sverige.

Se [DATA-SOURCES.md](DATA-SOURCES.md) för aktuella datakällor, lokala nedladdningar, GTFS-import och JSON/CSV-export.

## Starta
```bash
npm install
cp .env.example .env.local
npm run dev   # http://localhost:3000
```

## Struktur
- `lib/parseAddress.ts` – tolkar fritext-adress (gata, nummer, "7tr", område, kommun) och Hemnet-länkar (via URL-slug).
- `lib/geo.ts` – geokodning (Nominatim/OSM) + Overpass-frågor.
- `lib/data.ts` – datakällor per kort: kollektivtrafik, vård, Polisens API, radon, priser.
- `app/rapport/page.tsx` – server-renderad rapport; varje kort streamas med egen `<Suspense>` och skelett.
- `components/PaidReport.tsx` + `app/api/order/route.ts` – beställning av betald rapport.

## Datakällor
| Kort | Källa | Status |
|---|---|---|
| Kollektivtrafik, vård | OpenStreetMap (Overpass) | Riktig data |
| Polisens händelser | polisen.se/api/events | Riktig data (kommunnivå) |
| Radon och berggrund | SGU geologiska ytor | Indikativ bedömning, inte radonmätning |
| Radon i brunnsvatten | SGU:s öppna data (OGC API) | Färgkodad nivå (grön/gul/röd) + riktiga mätvärden (Bq/l) för adressens kommun |
| Priser | SCB | Kommun/län, officiell statistik |
| Befolkning, ålder, inkomst | SCB | Kommunstatistik, lokal fil eller API |
| Anmälda brott | Brå/SCB via Kolada v3 | Årsstatistik per 100 000 invånare |
| Skolenhetsregister | Skolverket API v2 | Kommunens aktiva enheter, matchning mot närliggande OSM-skolor |
| Skred och översvämning | SGI och MSB/MCF | Punktkontroll i utvalda kartlager, begränsad täckning |
| GTFS-hållplatser | Importerat GTFS-arkiv | Kräver fil eller gratis Trafiklab-nyckel; inga avgångar |

## Att göra
- Betalning (Stripe, Klarna eller Swish) i `app/api/order/route.ts`.
- Egen geokodning i produktion (Nominatim tillåter max 1 anrop/sekund).
- SEO: statiska landningssidor per område, t.ex. `/omrade/sodermalm`, och lägg dem i `app/sitemap.ts`.