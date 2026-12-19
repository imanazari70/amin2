# Gratis områdesrapport och lokala data

Starta med `npm run dev -- --hostname 127.0.0.1` och öppna http://127.0.0.1:3000.

## Hämta data till filer

```powershell
npm run data:sync
```

Kommandot hämtar verkliga offentliga data till `.data/datasets/`:

| Fil | Innehåll och källa |
| --- | --- |
| population.json | SCB: senaste publicerade befolkning och åldersklasser för alla kommuner |
| income.json | SCB: median/medel för sammanräknad förvärvsinkomst, 20+ år, hela året i Sverige |
| schools.json | Skolverket API v2: aktiva skolenheters namn och koder i Sverige (referenssnapshot – läses inte vid begäran; kommunlistan hämtas från API:et) |
| crime.json | Brå/SCB via Kolada API v3: anmälda brott, våldsbrott och bostadsinbrott per 100 000 invånare |
| flood-catalog.json | MSB/MCF: katalog över hotkartor 2026 |
| sgi-catalog.json | SGI: officiell kartkonfiguration och källhänvisningar för skredriskkarteringar (referenssnapshot – läses inte vid begäran) |
| radon.json | SGU:s öppna data: registrerade radonmätningar i brunnsvatten (Bq/l) med kommun-kod, datum och mätplats (OGC API, pagineras vid behov) |
| sl-sites.json | SL Transport: officiella hållplatsgrupper i Stockholms län, utan API-nyckel |

Varje fil innehåller `source`, `downloadedAt` och `data`. Ett misslyckat hämtförsök ersätter inte tidigare filer. Kör exempelvis `npm run data:sync -- population income` för att uppdatera en delmängd. Kommandot ger exitkod 1 om någon vald källa misslyckas.

Rapporten läser först nedladdad kommunstatistik. Filer för befolkning, inkomst och brott används i upp till 35 dagar, därefter anropas API:erna. Kör synkronisering veckovis. Årtal visas alltid: senaste publicering är ofta från ett tidigare statistikår.

**Prestanda (RAM):** Datafilerna läses in och hålls i RAM; en stat() per anrop (~mikrosekunder) upptäcker om filen uppdaterats av `npm run data:sync` och parsas då om. Slutförda API-svar cachas även i RAM (totalt max 64 MB, äldsta poster raderas först) utöver filcachen, så upprepade frågor om samma adress besvaras utan ny diskläsning eller nätverksanrop. Statistiska dataset indexeras per kommun-kod (brotts- och befolkningsrader) och GTFS- och SL-hållplatser begränsas med en lat/lon-ruta innan avstånd beräknas, så en adressfråga bara berör sin egen kommuns data – inte hela landets.

Adressuppslag, skoluppgifter, OSM, gångvägar, priser och kartträffar hämtas vid behov och sparas i `.data/cache/`. Identiska samtidiga anrop delas. Färska svar återanvänds utan nya nätverksanrop; vid källfel kan ett tidigare svar användas högst sju dagar efter sin cachelivslängd. Skolornas kommunspecifika lista och detaljer hämtas från Skolverket; den nationella namnfilen innehåller inte koordinater eller kommunindelning.

Cachelivslängder: polis 1 timme, priser 1 dygn, skolor/OSM/routning/kommunstatistik och riskkartor 7 dygn, adress/berggrund 30 dygn. Ingen saknad siffra fylls ut med exempeldata.

`.data/` är privat serverdata och ingår inte i Git. `DATA_DIR` kan peka på en beständig volym. På Vercel behövs extern beständig lagring för delad filcache; utan skrivbar disk fungerar API-anropen men filerna sparas inte. För lokal körning fungerar filcachen direkt.

## GTFS Sweden

Utan Trafiklab-nyckel fungerar OSM-hållplatser i hela Sverige. I Stockholms län hämtas dessutom hållplatsgrupper och de närmaste avgångarna från [SL Transport](https://www.trafiklab.se/api/other-apis/sl/transport/), som inte kräver nyckel. `npm run data:sync -- sl` sparar hållplatslistan lokalt. Avgångar gäller närmaste hållplatsgrupp inom 1,5 km fågelväg, cachas i högst 30 sekunder och återanvänds inte efter denna tid vid källfel. Kontrolltiden visas. Uppgifterna är en ögonblicksbild, inte reseplanering eller automatisk uppdatering. SL-data täcker inte övriga Sveriges avgångar.

Det officiella [GTFS Sweden 3-flödet](https://www.trafiklab.se/api/gtfs-datasets/gtfs-sweden/) kräver en gratis Trafiklab-nyckel. Ingen nyckel följer med projektet. Flödet omfattar många svenska operatörer men inte garanterat alla.

Lägg `TRAFIKLAB_GTFS_KEY=...` i `.env.local` och kör:

```powershell
npm run data:gtfs
```

Det laddar ner arkivet till `.data/downloads/gtfs-sweden.zip` och indexerar hållplatser till `.data/datasets/gtfs-stops.json`. Högst 600 MB komprimerat arkiv stöds. Ett redan hämtat ZIP-arkiv eller en katalog med `stops.txt` fungerar också:

```powershell
npm run data:gtfs -- "C:\data\sweden.zip"
npm run data:gtfs -- "C:\data\gtfs"
```

Endast hållplatser och feedens giltighetsdatum importeras. Avgångar, trafikdagar och reseplanering ingår inte. Importen är ingen tidtabellsmotor. Hållplatser används i högst sju dagar och bara inom feedens giltighetstid när sådan finns. Utan en giltig fil, eller utanför dess hållplatstäckning, används OSM. Uppdatera filen dagligen för aktuell information. Nyckeln skrivs inte till datafiler eller rapporter.

## En bostadsrapport som fil

Öppna `/rapport?q=Götgatan%2050%2C%20Stockholm`. Rapporten har länkar för:

- `/api/report?q=...`: JSON med koordinater, källor, statistikår, kartresultat och status per datakälla.
- `/api/report?q=...&format=csv`: samma fakta i CSV med UTF-8 BOM för Excel.

Utskrift till PDF fungerar via webbläsarens utskriftsfunktion. Låt korten laddas färdigt innan utskrift. Källor som inte svarar markeras som otillgängliga. JSON/CSV skapas från samma datalager som sidan. Begärda rapporter delar API-svar via filcachen; de blir inte offentligt sökbara filer.

## Tolkning och begränsningar

- SCB och Brå beskriver kommunen; bostadsrättspriser är på länsnivå. De visar inte pris eller brottsrisk för en viss lägenhet.
- OSM söker inom en fågelvägsradie. Därefter hämtas gångavstånd och tidsuppskattning från FOSSGIS OSRM för träffarna. Saknas en användbar gångväg visas avståndet uttryckligen som fågelväg. En byggnads mittpunkt kan skilja sig från dess entré.
- Om Nominatim bara hittar gatan markeras positionen som ungefärlig. Kartresultat kan då inte hänföras till själva huset.
- OSM-skolor matchas med exakt normaliserat namn mot kommunens Skolverket-register. Omatchade skolor och förskolor markeras inte som verifierade. Registerantal är inget kvalitetsbetyg; meritvärden hämtas inte.
- SGU använder geologiska ytor, inte kartetiketter. Punkten kontrolleras mot polygonen. Bergart kan ge en indikation men bestämmer inte radonhalten i bostaden; ingen nationell radonriskklass hävdas.
- SGI:s kartkontroll omfattar Göta älv, Säveån, Norsälven och Ångermanälven. MSB/MCF:s kontroll omfattar de kommunområden som finns i hotkartor 2026, inte alla översvämningskartor i Sverige. Ingen träff innebär okänd risk, inte säker mark.
- Polisens händelser visas separat från Brås årsstatistik.

## Drift

Nominatim och den publika routningstjänsten anropas seriellt med minst cirka en sekund mellan anrop i samma serverprocess. Vid flera serverinstanser behövs gemensam kö och cache. Publika OSM-servrar kan vara överbelastade eller nere. `OVERPASS_URL` och `WALK_ROUTER_URL` kan peka på egna instanser. För större användning: hämta [Sveriges OSM-extrakt](https://download.geofabrik.de/europe/sweden.html), indexera POI i PostGIS och kör en egen gångrouter. Ett helt lands vägdata ska inte laddas ner för varje bostad.

Officiella ingångar: [SCB API](https://www.scb.se/vara-tjanster/oppna-data/api-for-statistikdatabasen/), [Skolverket](https://www.skolverket.se/om-skolverket/oppna-data/api-for-skolenhetsregistret), [Kolada API](https://api.kolada.se/v3), [SGI](https://gis.sgi.se/skredriskkarteringar/), [översvämningsportalen](https://gisapp.msb.se/Apps/oversvamningsportal/), [SGU öppna data](https://www.sgu.se/produkter-och-tjanster/oppna-data/), [FOSSGIS användningsvillkor](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/).

Verifiera kod med `npm run typecheck` och `npm run build`. `npm run probe -- "adress, kommun"` kontrollerar externa källor; `node scripts/inspect-source.mjs URL` visar ett begränsat utdrag från ett API-svar.


## Nivågränser för radon i brunnsvatten

Färgkodningen (grön/gul/röd) i rapporten väger samman SGU:mätvärdena med
berggrunden; den värsta komponenten styr:

- **100 Bq/l** – EU-direktiv 2013/51/Euratom: parametervärde (screeningnivå) för
  radon i vatten. LIVSFS 2022:12 sätter samma gräns för kommunalt dricksvatten.
  SGU klassar >100 Bq/l som "tjänligt med anmärkning".
- **1 000 Bq/l** – Livsmedelsverkets riktvärde för enskilda brunnar; värden över
  räknas som otjänliga (hälsobaserat, se L 2019 nr 10).

Berggrunden (alunskiffer → förhöjd, granitoid → måttlig) är indikativ och
ersätter inte mätning av radon i bostadsluft, där gäller 200 Bq/m³ (SSM).
