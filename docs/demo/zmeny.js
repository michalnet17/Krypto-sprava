/* Co je nového – píše se ke KAŽDÉ verzi, jinak se verze nevydá (hlídá release.yml).
   Odtud se bere popis na GitHubu, lišta s aktualizací i historie v Nastavení.
   Formát: "## verze (datum)" a pod tím řádky "- …", srozumitelně pro uživatele, bez zpětných apostrofů. */
window.ZMENY = `
## 0.6.17 (27. 12. 2026)
- Telefon: upozornění na cenu (třeba ADA nad 20 Kč) a na to, že další mince přešly přes 3 roky. Hlídá se i při zavřené appce, asi každou půlhodinu
- Telefon: widget na plochu s hodnotou portfolia, změnou za 24 h a cenami tří mincí
- Telefon: zámek appky otiskem, obličejem nebo PINem
- Všechno najdeš v Nastavení → Upozornění v telefonu a Zámek a widget. Když upozornění nechodí, vypni pro appku v telefonu úsporu baterie

## 0.6.16 (26. 12. 2026)
- Graf vývoje hodnoty od prvního nákupu: hodnota a čistý vklad po dnech, za všechny mince i pro každou zvlášť. Najeď myší nebo ťukni a uvidíš čísla pro ten den
- Kalkulačka prodeje: zadáš množství, den a cenu a uvidíš, jestli to bude bez daně, a kolik nejvýš můžeš prodat bez daně
- Průvodce příchozími bez dokladu (záložka Pohyby): drobné potvrdíš naráz, u větších řekneš, jestli jsi je koupil nebo dostal. Po každé změně appka napíše, co to udělalo s daněmi, a jde to vzít zpět

## 0.6.15 (26. 12. 2026)
- Daně: osvobození (100 000 Kč ročně a 3 roky) platí až pro prodeje od 15. 2. 2025. Prodeje z ledna a začátku února 2025 se teď počítají podle starých pravidel
- ADA: nový Hlídač stakingu ukáže, jestli jdou vybrat odměny, jestli máš platného zástupce pro hlasování (DRep) a jak je na tom pool
- PC: automatická záloha každý den, starší stav obnovíš v Nastavení → Záloha
- Mobil: data appky se už nezálohují do Google účtu
- Když neodpovídá Binance, ceny se vezmou z CoinGecko

## 0.6.14 (25. 12. 2026)
- Mobil: ikona oka vpravo nahoře skryje částky a množství mincí (okénka s cenami a procenta zůstanou vidět), appka si to pamatuje

## 0.6.13 (25. 12. 2026)
- Mobil: Celkem (hodnota portfolia, zisk od začátku, čistý vklad) je úplně nahoře
- Mobil: okénko s cenou stačí podržet a přetáhnout, nemusíš klepat na Vybrat

## 0.6.12 (25. 12. 2026)
- Solana: nová adresa serveru (Solana ho přejmenovala); když jedna adresa nejde, použije se druhá
- Mobil: když během aktualizace přepneš do jiné appky, aktualizace počká a po návratu sama pokračuje, místo aby skončila chybou

## 0.6.11 (25. 12. 2026)
- Lépe čitelné šedé texty, záložky a hlášky ve světlém i tmavém režimu, v mobilu o kousek větší písmo
- Hláška o nenalezeném serveru napíše, který server to je, a pozná, že internet jinak funguje

## 0.6.10 (25. 12. 2026)
- Živé ceny se ukazují hned po otevření a běží i během aktualizace dat, nečeká se na načtení všech mincí

## 0.6.9 (22. 12. 2026)
- Hezčí přesouvání okének s cenami: celý rámeček se zvedne, letí za myší a ostatní se plynule rozestoupí

## 0.6.8 (22. 12. 2026)
- Okénka s cenami jde přesouvat: myší kdykoli, v mobilu po klepnutí na Vybrat (prstem nebo šipkami)

## 0.6.7 (22. 12. 2026)
- Zisk nebo ztráta za 1 h, 24 h a 7 dní i dole v tabulce u každé mince a tokenu
- Ceny jsou v samostatných rámečcích jako Hodnota portfolia

## 0.6.6 (22. 12. 2026)
- U nové verze je v liště vidět, co se změnilo – i za verze, které jsi přeskočil
- Historie změn: Nastavení → O aplikaci → Co je nového

## 0.6.5 (22. 12. 2026)
- V detailu mince jsou čísla a koláče vždy nahoře, pod nimi Portfolio a kontroly
- Cena v dolarech na víc desetinných míst, aby byl vidět živý pohyb

## 0.6.4 (22. 12. 2026)
- Řádek Ceny v Celkovém přehledu – tlačítkem Vybrat si zvolíš mince a tokeny

## 0.6.3 (22. 12. 2026)
- Zisk nebo ztráta za 1 hodinu, 24 hodin a 7 dní – celkem i u každé mince

## 0.6.2 (22. 12. 2026)
- Ceny se obnovují každých 10 sekund a změněné číslo problikne zeleně nebo červeně

## 0.6.1 (22. 12. 2026)
- Živé ceny mincí bez klikání na Aktualizovat (Binance, jinak CoinGecko)

## 0.6.0 (16. 12. 2026)
- Do appky jde přidat jakákoli mince: Nastavení → Přidat minci

## 0.5.6 (16. 12. 2026)
- Zkontrolovat teď při nové verzi vyjede nahoru k liště s aktualizací

## 0.5.5 (16. 12. 2026)
- Minci jde z appky úplně odstranit (Nastavení mince)

## 0.5.4 (16. 12. 2026)
- Nechtěnou minci jde skrýt z levého menu křížkem

## 0.5.3 (16. 12. 2026)
- Kontrola podpisů u ADA a SOL: pozná opakované nonce, kterým může uniknout privátní klíč

## 0.5.2 (15. 12. 2026)
- Aktuální loga mincí

## 0.5.0 (15. 12. 2026)
- Nové rozvržení na PC s levým menu, skrytí částek okem a časový test na jedné stránce

## 0.4.22 (15. 12. 2026)
- Kontrola, jestli se tě týká chyba Ledger Taproot, a návod co dělat
`;
