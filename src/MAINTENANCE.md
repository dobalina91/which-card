# Which Card? — how to maintain it

Two pages are built from this folder, and both run the same rules (`engine.js`):

- **The main page**: a private Claude artifact (its address is in the maintenance task, not here). It holds the
  shared store: expenses, to-dos, points balances (`points`) and the private settings in `config/main` (names, phone
  wallets, the partner page's address and access code, the HeyMax links). It asks Claude about places it doesn't know.
- **The partner's page**: this repository's GitHub Pages site, served from the `gh-pages` branch, which holds the
  built files only. Card advice only: no account, no Claude, no spending data. Works offline once opened.

## Privacy: this repository is public

Never commit personal data: no names, addresses, phone numbers, card or account numbers, amounts, balances,
transactions, Signal or HeyMax links, and no addresses of the artifact. They stay in the artifact's store.
**Commit messages are public too**: write "A", "B" or "the partner", never a name, a deposit or a sum spent, and no
session links.

The partner's page gets the few it needs (the two names, the Signal link behind its Ask button, the HeyMax links, the
balances that person may use and the confirmed Max Miles) in `sealed.json`, encrypted with an access code (`seal.js`:
PBKDF2-SHA256, AES-256-GCM). The code is only in the store
(`config/main.sealCode`) and in the link sent to the partner (`…/#code=…`). Without it the page works the same, minus
those extras.

## Files

| File | What it is |
| --- | --- |
| `engine.js` | The rules: cards, merchants, rates, caps, welcome bonuses, the default card, points, HeyMax. No DOM. |
| `app.js`, `style.css`, `shell.html` | The page. `shell.html` holds the markup; the build fills it in. |
| `test_engine.js` | Scenario tests for the rules: `node test_engine.js` must pass before any publish. |
| `build.js` | Builds `dist/index.html` (main page) and the partner's site (`dist-site/`, or `SITE_OUT=<folder>`), and stamps the day of the build in Hong Kong on both ("Rules as of"). |
| `ends.js` | `node ends.js` prints what ends within 45 days or just ended, for the monthly check. |
| `site.json` | The partner's card states (`cfg`), `welcomeDone`, `winterDone`. |
| `snapshot.js` | `node snapshot.js <store export> > <scratch>/private.json` builds the partner page's extras from a small export of the store (`config/main`, the rent and `claimedMiles` transactions, the partner's `points`: see "Keeping the partner's page in step"). Keep both outside the repository. |
| `seal.js`, `sealed.json` | `node seal.js <scratch>/private.json` writes `sealed.json`, only when the code or the extras changed. Delete `private.json` afterwards. |
| `sw.js` | The partner page's offline service worker (its cache name changes with every build). |
| `assets/` | Icons and the card pictures (HSBC Red and easy, Citi Cash Back) published next to both pages. |

## Build, test, publish

```sh
cd src
node test_engine.js                           # must end with "N/N passed"
git worktree add ../../which-card-site gh-pages   # once: a checkout of the site branch next to the repository
SITE_OUT=../../which-card-site node build.js  # main page in src/dist/, the site into the gh-pages checkout
cd .. && git add -A && git commit -m "…" && git push origin main
cd ../which-card-site && git add -A && git commit -m "Site: …" && git push origin gh-pages
```

Then publish the main page: get the artifact's current version (no need to read the whole page), then publish
`src/dist/index.html` to it as `index.html`. The card pictures already published with it (`cards/`) are kept.

Check the site serves the new version: fetch `<site address>/config.js?v=<anything>` with WebFetch (the shell can't
reach github.io) and look for the new `builtOn`.

## Keeping the partner's page in step

The partner's page cannot read the store. When a card changes (approved, issued, registered), copy these fields from
`config/main` (the store's settings document) into `site.json` → `cfg`:

- `cards.red_b`, `cards.easy_b`, `cards.hs_b` (status and dates, `funRegistered`)
- `cards.hs_a` and `welcome.hs_a` while the partner pays with that card from her phone wallet (`suppCard`, from `suppFrom`), and its welcome offer is the dining one
- `cards.citi` (`status`, `approvedOn`, `suppCard`)
- `redHot.b`, `moneybackVip.b`, `travelPlus.promoEnd` when it differs from the engine's default
- `hsWinter.regOn` (the Winter promo's registration days) when it differs from the engine's default

`welcomeDone` lists welcome bonuses already reached (e.g. `["citi"]`), so the partner's page stops pushing them. Until then, having no spending, that page never counts a bonus as behind schedule (`spendKnown: false` in `app.js`): it pushes the card only when it is within 1.5 points of the best one.
`winterDone` lists, per Travel+, the months whose Winter promo rewards are already maxed out (`{ "hs_b": ["2026-12"] }`):
the page then stops giving bills of HK$500+ a share of that month's goals. Update it at each check and whenever a month
reaches HK$12,000 with HK$6,000 of local dining or online on a card (the main page's Winter meter shows it). It also
stops the page from asking for the lead Travel+ (`hsWinter.lead`) that month.
`hsWinter.bank` is an amount: it stays in the store, never in `site.json`.
The build stamps its own date. Then refresh the sealed extras (names, Signal and HeyMax links, balances the
partner may use: `points` docs whose `users` include `"b"`, and the confirmed Max Miles). `snapshot.js` needs only a
small part of the store, so never export every transaction. In a scratch folder outside the repository, write
`config/main.json` (the `config/main` document, copied exactly), `txns/<id>.json` for the rent payments (`category`
`"rent"`) and for any transaction with `claimedMiles` above 0, and `points/<id>.json` only for the `points` docs whose
`users` include `"b"`. Then, in `src/`: `TODAY=<today in Hong Kong> node snapshot.js <folder> > <scratch>/private.json`
and `node seal.js <scratch>/private.json`. `seal.js` says which parts changed: normally `miles`, sometimes `points`. If
it lists `links`, `ask` or `people`, compare the copy of `config/main` with the store: a real change is fine, a copying
slip is not. Delete the folder and `private.json` afterwards.

## Points and miles

Balances are documents in the store's `points` collection, one per programme and person: `program` (a key of
`PROGRAMS` in `engine.js`), `owner` ("a" or "b"), `users` (who may spend it, default the owner), `balance`,
`expiring` ([{ amount, on }]), `expiresOn` (whole balance), `vouchers`, `progress`, `note`, `asOf`, and `seenUntil`
(set by "Got it" on an expiry alert: what runs out by that date stays quiet). Update them from the screenshots the
owner sends. `fundollars` (+FUN Dollars) and `rewardcash` are per person. `PROGRAMS` holds what a point is worth in HK$ (`perHkd`, `hkdEach`, an estimate for
airline miles), the least needed to use it (`min`) and where it can be spent (`at`): the page suggests a balance
before the card only where it can be spent and only when it reaches `min`.

In the Spending tab each expense shows what it gave back in HK$: card rewards minus fees, plus Max Miles at their
FlyAnywhere value (the rent's, from Rently, and those HeyMax tracked) and shop points such as Trip Coins and yuu. Put what a
purchase earned besides the card in the expense's `earn`, per programme: `{ "heymax": 150, "tripcoins": 200 }`
(older expenses may still have `heymaxMiles`). Where a programme pays on every purchase (`earn` rates in `PROGRAMS`:
Trip Coins on Trip.com, yuu at its partners), the page estimates it until the credited figure is put in. Airline
miles are not counted.

Expenses come from the monthly eStatements (PDF: HSBC, Citi Cash Back, Hang Seng Travel+), the transaction CSVs of HSBC
and Citi or the text of Hang Seng's online portal, imported when the owner asks, not on a schedule, by the import script kept in the app's database (`tools/wc_import`; the owner's
import skill runs it). HSBC's e-mails in the owner's "Banking" Gmail label cover card-not-present payments only
(online, in apps), so they are a stopgap until the statement. Skip card-verification charges (HK$1 when
a card is linked to an app such as HeyMax) and their refunds; a return cancels its purchase; `DCC FEE` lines are left
to the engine (the category carries the 1%). The script writes `source: "statement"` on what it imports: the advice takes
a Travel+ as fully recorded up to its last such purchase (`importedTo`, see rule 15), so keep that value. `AlipayHK*NUCC` is AlipayHK paying in mainland China, charged in HK$
(`wallet_buy`); `ALP*` or `Alipay*` lines from China are the card used in mainland Alipay, in yuan (`abroad_asia7`).
Pending lines may already be in (note "Pending on …"): when the posted line arrives, update that expense (the HK$
of a foreign-currency one was estimated) instead of adding a second one with the same card, date and merchant.
A restaurant's or hotel's deposit or booking paid on its own payment page (a PayDollar link, say)
goes under `online_dining_hotel`: online for the Red and the Winter promo, a hotel for the Citi.
Only plane tickets are logged from the Which card tab,
so Status can follow their FlyAnywhere claim.
Travel sites (Trip.com, Expedia) ask whether the purchase is a flight: HeyMax pays much less on flights (`flightPer`
in `HEYMAX`), and Trip Coins too.

## Card bills

`config/main.bills` holds each card's last statement: `{ citi: { on, amount, due, auto, paidOn, note } }` (`on`: the
statement's day, `amount`: its balance, `auto`: what the bank takes by itself, `"full"`, an amount such as the minimum, or
`""`). Status lists them with the total to pay, warns 5 days before each due date until someone taps Paid (`paidOn`), and
asks for the next statement a month and two days after `on`. Each bill starts with the points that can pay it (RewardCash
on the HSBC cards, +FUN Dollars on the Hang Seng ones, from the `points` balances), then says what is left to pay: a
person's points go to the bills paid by hand first, soonest first. Tapping Paid notes the points used (`pts`), which no
longer count until the balance is updated (`asOf`): so no separate to-do for points, but keep the balances up to date. The import script prints a ready `BILL` line for each
statement PDF it reads (HSBC, Citi, Hang Seng): write it over that card's entry and keep the other cards, since a write
replaces the whole map. Amounts stay in the store, never here.

## Status: what's next, totals and targets

To-dos are listed under the person who does them (`who`: "a", "b" or "both"). "Totals and targets" shows each person's caps
and goals, then what is shared. While both pay with the Winter promo's lead Travel+, the other one shows as on hold.
Past bills are reviewed against how things ended: a bill that a welcome bonus needed, or one that only Travel Guru's
extra would have beaten when its HK$8,000 was never reached, is not called a mistake.

## Monthly check of the rules (1st of each month)

Run `node ends.js` in `src/` first: it prints the rules and offers that end within 45 days, or ended in the last 45.

- **January, April, July and October:** re-verify the whole list below.
- **The other months:** only what `ends.js` prints, plus the rules that carry a "To watch" note below. Extended or renewed:
  move the end date. Ended for good: remove the offer; a rule stops by itself on its date.

`ends.js` and the main page's "Ends on…" alert only know the end dates written in `engine.js` (`until` in `PROMOS`,
`promoEnd`, `travelGuruEnd`, `redHotEnd`, `hsWinter.end`). When a bank's page gives a rule or an offer an end date, write
it there: without it, nothing warns. A new dated rule also goes in `endsSoon` (`engine.js`) and in `RULE` (`ends.js`).

Look at the bank's own page first, then recent articles (MoneyHero, Flyformiles, MoneySmart, Miss Card, HK01). Change
`engine.js` only when the bank's page, or two independent recent sources, confirm the change; otherwise report it and add
"To watch (date): …" under its rule here, so that the next check sees it; take the note out once it is settled. Add or
adjust a test for every change.

1. **HSBC Red** (hsbc.com.hk/credit-cards/products/red/): 4% online on the first HK$10,000 a month, then 0.4%;
   8% at the designated merchants on the first HK$1,250 a month (list in `MERCHANTS`, "Red 8%", read on 1 Jan 2027; new
   ones also go in the import script); McDonald's stamps (no end date on the page); e-wallet payments
   (AlipayHK, WeChat Pay, PayMe) excluded from 4%; 1.95% foreign-currency fee; 1% fee on HKD bills from overseas merchants.
   No RewardCash on tax bills with any HSBC card (RewardCash terms, clause 7(d)): category `tax`, apart from `bills`.
   Open question: one article (HK01, Oct 2026) says the Red earns 4% on Taobao paid through AlipayHK; not tested yet.
2. **HSBC Red Hot Rewards of Your Choice** (hsbc.com.hk/credit-cards/rewards/your-choice/): 5X (2% extra) up to
   HK$100,000 a year; the Home list of merchants (in `MERCHANTS`). HSBC runs it by calendar year and asks everyone to
   register again, even to keep the same category (for 2027: 23 Nov to 6 Dec 2026, done for both). `redHotEnd` is the end
   of the registered year: the extra stops there, and the page warns 45 days ahead. Move it only once both have
   registered again. The 2027 merchant list marks its new shops with an asterisk.
3. **HSBC easy / MoneyBack**: MoneyBack points at PARKnSHOP, Fortress, Watsons; member-day offers (`PROMOS`).
   PARKnSHOP's store brands (TASTE, FUSION, International, GOURMET, GREAT FOOD HALL, food le parc) and Wellcome's
   (Market Place/Jasons, Oliver's) carry `g` (their chain) in `MERCHANTS`: a test checks that each is advised exactly
   like its chain (category, flags, points, offers), so change them together.
4. **Citi Cash Back** (citibank.com.hk): 2% on Hong Kong restaurants and hotels and on foreign currency, 1% on
   everything else including e-wallets, no cash back on bills; the MoneyHero welcome offer (25,000 Max Miles for
   HK$4,000 in 30 days) and its activation deadline (`DEFAULT_CONFIG.welcome.citi`).
5. **Hang Seng Travel+** (hangseng.com): +FUN Dollars 5% at restaurants and abroad, 7% in the Asian destinations,
   after HK$6,000 a month, extra capped at HK$500 a month, promotion end date (`travelPlus.promoEnd`); welcome
   HK$700 +FUN for HK$5,000 in 60 days. Renewed for 1 Jan to 30 Jun 2027 (terms of 01/2027, read on
   1 Jan 2027): same rates, same HK$6,000 a month, same cap, in shops and restaurants in person. Each card has to be registered
   again for each period (`funRegistered`; done for both on 1 Jan 2027). In June, look for the next terms: they came out
   on the first day last time. Then change `promoEnd` in `engine.js` (both pages follow). Each Travel+ can also sit in the other person's phone wallet
   (`cards.hs_a.suppCard`, `cards.hs_b.suppCard`, ticked in Cards and settings): the advice then weighs both cards for
   that payer, and a welcome window that pushes all spending takes the HK$6,000 month as reached for its own card only.
6. **Hong Kong Tramways**: HK$2.30 with a Visa card, HK$3.30 otherwise (`CATS.tram`).
   To watch (1 Jan 2027): the tram company's fares page shows HK$3.30 and lists Visa among the cards, but no Visa fare;
   look for the Visa discount's own page and its end date before changing anything.
7. **Taobao through AlipayHK**: Taobao's fee when a card pays (1.5%, 1.3% for Hang Seng cards), 1% from the
   AlipayHK balance (`CATS.taobao`). Pinduoduo through AlipayHK: no fee known (`wallet_buy`).
8. **Rently**: 8,400 Max Miles a month for the first 12 payments, then 5,250; FPS by the 12th (`rently`). The
   Which card answer for rent is FPS to Rently, valued with these miles.
9. **HeyMax**: value of a Max Mile in FlyAnywhere (`miles.rate`; whole tickets only, claim within 31 days), Visa-only
   offers, and the shopping rates in `HEYMAX` when heymax.ai shows them (they were read from the app).
10. **Offers** in `PROMOS`: remove the ones past their `until` date, update dates that were extended. An offer with
    `save` (money off the bill) picks its card at the places that carry its `id` (`o` in `MERCHANTS`); `plastic` ones
    need the card itself, `hotel` ones don't count on flights; a step can be a share of the bill with the most it pays
    (`[3500, 0.03, 120]`), and `o` a list of ids; `more` on a place is the other offer to choose there (a set menu);
    `title` lists it under "Offers to use". Read on 22 Dec 2026: Taste Gourmet Group
    (hangseng.com/cms/emkt/pmo/grp04/p97/eng/index.html, until 30 Apr 2027), Trip.com codes
    (hangseng.com/cms/emkt/pmo/grp04/p81/eng/index.html, until 5 Jan), Starbucks at the airport (Hang Seng's vs_starbucks.pdf,
    renewed 1 Jan to 30 Jun 2027, read on 1 Jan 2027), two for one at hotels and WeChat Pay HK (Hang Seng
    app, until 28 Feb). The hotel and WeChat Pay HK offers were read from the app's summary, not from their full terms.
    Tax payment rewards (hangseng.com/cms/emkt/pmo/grp05/p65/eng/index.html, until 31 Mar 2027, registration needed): `later`
    because they are credited, `lead` because one card's own total counts. They come back every year around 25 November.
    HSBC's offers, read on 1 Jan 2027: the list at redhotoffers.hsbc.com.hk/en/offer?offerCategory=latest-offers&offerCardType=red%2Ceasy
    loads with a script, so a plain page reader shows it empty: open it in a real browser. Each offer's own page reads
    fine without one (/en/offer/travel-offer/, /en/offer/broadway/…); older addresses still show last year's terms.
    In `PROMOS`: Cathay, Klook and HK Express codes (until 31 Dec 2027), Trip.com hotels (5 Jan to 12 Feb, a new round
    about every two months), Broadway (until 28 Feb, registration needed). Left out, since another card pays more there:
    Winter rewards (3% more at restaurants, at most $150, once HK$15,000 is spent), mainland China (3% more at
    restaurants; on 1 Jan 2027 the page still showed the terms of July to December 2026), tax (from HK$30,000), Mannings, SOGO.
    Ended on 31 Dec 2026 and removed on 1 Jan 2027 (no new period found): Trip.com 5% off and Expedia and
    Hotels.com with the Travel+.
    Left out on purpose, read again on 1 Jan 2027: the insurance rewards ($50 from HK$10,000 of premiums), the bill
    payment rewards (0.4% more from HK$1,500 a month paid in Hang Seng e-Banking), spending instalments (a monthly fee).
11. **Flight agencies that charge by card network** (Mytrip, Gotogate, BudgetAir, Flightnetwork, eDreams, Opodo,
    GO Voyages: `netFees` in `MERCHANTS`). Their fees show only at checkout, so the page asks for them; keep the list
    current and add any other site known to charge Mastercard and Visa differently.
12. **Points and miles** (`points` in the store): report what expires within the next two months. The page itself
    alerts 30 days ahead. Re-check the values and minimums in `PROGRAMS`: MoneyBack 50 points = HK$1; yuu 200 points =
    HK$1, earned at 1 point per HK$1; RewardCash to MoneyBack $1 = 50 points (HSBC Reward+), to Asia Miles $1 = 10 miles from $40; Asia Miles
    7,000 one-way up to 750 miles on Cathay; Qatar Avios 6,000 up to 650 miles on partners; Turkish 35,000 Asia to
    Türkiye (promotion); Flying Blue and Miles & More Cash & Miles (Miles & More from 3,000); Delta Pay with Miles from
    5,000; Trip Coins 100 = US$1 on any Trip.com booking, no minimum, valid 18 months, earned at 0.2% on flights and
    0.5% on hotels plus the tier bonus (`earn`; the "Trip Coins Balance Changed" emails show the rates and what was
    credited). The partner lists in `at` (yuu: Wellcome, Market Place, Mannings, 7-Eleven, IKEA, Maxim's, Starbucks,
    KFC, Pizza Hut, PHD).
13. **HSBC Travel Guru** (redhotoffers.hsbc.com.hk, Travel Guru): extra RewardCash in shops abroad (GO 3%, GING 4%,
    GURU 6%; caps $500, $1,200, $2,200) once HK$8,000 is spent within 3 consecutive months; offer period to
    `travelGuruEnd` (31 Dec 2026; the page says nothing on 2027, read again on 1 Jan 2027). Members per person in `config/main.travelGuru`.
    To watch (1 Jan 2027): the offer page and its spending terms (last updated 1 Apr 2026) still end on 31 Dec 2026, with
    nothing on 2027. The extra stops by itself; move `travelGuruEnd` only once HSBC publishes a new period.
14. **PayMe top-ups** (payme.hsbc.com.hk): free with an HSBC credit card, up to HK$5,000 a month; other cards pay
    PayMe 1.2%, up to HK$1,000 a month (`CATS.payme`). To watch (1 Jan 2027): PayMe's fee schedule confirms free with
    HSBC cards and 1.2% for others, but gives no monthly limits; check them in the app or PayMe's FAQ. Like every top-up, they never count toward a welcome offer.
15. **Hang Seng Winter Spending Rewards** (hangseng.com/cms/emkt/pmo/grp05/p52/eng/index.html, until 28 Feb 2027):
    single bills of HK$500+ from each card's registration day (`hsWinter.regOn`); per calendar month HK$6,000 pays $100
    and HK$12,000 $400, plus $200 for HK$6,000 of local dining or online (at most $600 a month); HK$60,000 over the
    period pays $800 (`HS_WINTER`). Terms read on 13 Dec 2026: hotels count, restaurants inside hotels are not local
    dining, split transactions are excluded, rewards arrive by the end of May 2027. The advice gives each bill its share
    of the goals (`hsWinterValue`), fills the `lead` card's month first, and names the Travel+ for bills of HK$500+ when
    no amount is typed. A goal counts only while it can still be met (`reach`): what is left to spend, against everyday
    spending (`dailySpend` a day for each person whose Travel+ it is) over the days left. Purchases are imported a week
    or two late, so the days after the last import (`importedTo`) count as unknown, not as zero: the page then keeps the
    Travel+ and says how much it must already have. The partner's page sees no spending, so its goals always stay open.
    The HK$6,000 month of the 5% follows the same test. `config/main.hsWinter.bank` holds the total read in the Hang Seng app
    (`{ hs_a: { on, total } }`): update it from a screenshot of the promo's page. Remove the promo after 28 Feb.
    From 1 Jan 2027 the partner's phone holds A's Travel+ instead of her own (`suppFrom`), so that both fill one card.
    Until the promo ends, `hsFor` gives both people the lead card when it is in their phone, for the 5% too if Hang Seng
    extends it.
    After 28 Feb, ask whether she switches back (`suppCard` false in both places).

After the check, sync the partner's settings (above), test, build and publish both pages, even when no rule changed (the
"Rules as of" date shows the check happened).
