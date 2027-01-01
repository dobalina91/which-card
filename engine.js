/* Which Card? rules engine. Pure functions, no DOM: shared by the page and the tests. */
(function (root) {
  "use strict";

  /* ---------- dates and formatting ---------- */
  const DAY = 86400000;
  const dnum = (s) => Math.floor(Date.parse(s + "T00:00:00Z") / DAY);
  const addDays = (s, n) => new Date((dnum(s) + n) * DAY).toISOString().slice(0, 10);
  const ym = (s) => String(s).slice(0, 7);
  const yr = (s) => String(s).slice(0, 4);
  const monthEnd = (s) => addDays(addDays(ym(s) + "-28", 4).slice(0, 8) + "01", -1);
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dayLabel = (s) => (s ? Number(s.slice(8, 10)) + " " + MONTHS[Number(s.slice(5, 7)) - 1] : "");
  const monthLabel = (m) => MONTHS[Number(m.slice(5, 7)) - 1] + " " + m.slice(0, 4);
  function pct(x) {
    const v = Math.round(x * 1000) / 10;
    const a = Math.abs(v);
    return (v < 0 ? "−" : "") + (Number.isInteger(a) ? a.toFixed(0) : a.toFixed(1)) + "%";
  }
  function hkd(x, dp) {
    const n = Number(x) || 0;
    const s = Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: dp || 0, maximumFractionDigits: dp || 0 });
    return (n < 0 ? "−" : "") + "HK$" + s;
  }

  /* ---------- people, cards, categories ---------- */
  // Two people: "a" holds the main cards, "b" is the partner. Their names come from private settings (setPeople);
  // this public code carries none.
  const PEOPLE = { a: "", b: "" };
  function setPeople(p) {
    if (p && typeof p.a === "string" && p.a.trim()) PEOPLE.a = p.a.trim();
    if (p && typeof p.b === "string" && p.b.trim()) PEOPLE.b = p.b.trim();
  }

  // `net` is the card network: Visa-only offers (the tram fare) depend on it.
  const CARDS = {
    easy_a:   { bank: "HSBC", name: "easy", holder: "a", kind: "easy", tone: "easy", net: "visa" },
    easy_b:   { bank: "HSBC", name: "easy", holder: "b", kind: "easy", tone: "easy", net: "visa" },
    red_a:    { bank: "HSBC", name: "Red", holder: "a", kind: "red", tone: "red", net: "mastercard" },
    red_b:    { bank: "HSBC", name: "Red", holder: "b", kind: "red", tone: "red", net: "mastercard" },
    citi:     { bank: "Citi", name: "Cash Back", holder: "a", supp: "b", kind: "citi", tone: "citi", net: "mastercard" },
    hs_a:     { bank: "Hang Seng", name: "Travel+", holder: "a", supp: "b", kind: "hs", tone: "hs", net: "visa" },
    hs_b:     { bank: "Hang Seng", name: "Travel+", holder: "b", supp: "a", kind: "hs", tone: "hs", net: "visa" },
    citiplus: { bank: "Citi", name: "PLUS debit", holder: "a", kind: "debit", tone: "debit", net: "" },
    cash:     { bank: "", name: "Cash", holder: "", kind: "cash", tone: "cash" },
    fps:      { bank: "", name: "FPS transfer", holder: "", kind: "fps", tone: "cash" },
  };
  const CARD_ORDER = ["red_a", "easy_a", "citi", "hs_a", "citiplus", "red_b", "easy_b", "hs_b", "cash", "fps"];
  // Tie-break: keep the Red's monthly cap free and use the plain cards first.
  const PREF = { easy_a: 1, easy_b: 1, citi: 2, hs_a: 3, hs_b: 3, red_a: 4, red_b: 4, citiplus: 5, cash: 6 };

  // "HSBC Red" (cardName) and "HSBC Red · <holder>" (cardLabel) for the cards each person has their own of.
  function cardName(id) {
    const c = CARDS[id];
    return c ? (c.bank ? c.bank + " " : "") + c.name : String(id);
  }
  function cardLabel(id) {
    const c = CARDS[id];
    if (!c) return String(id);
    return (c.kind === "easy" || c.kind === "red" || c.kind === "hs") && PEOPLE[c.holder] ? cardName(id) + " · " + PEOPLE[c.holder] : cardName(id);
  }

  const CATS = {
    dining:        { label: "Restaurant, café or bar", group: "hk", inPerson: 1, dining: 1 },
    dining_hotel:  { label: "Restaurant inside a hotel", group: "hk", inPerson: 1, dining: 1, hotel: 1 },
    red8_dining:   { label: "Red 8% partner restaurant", group: "hk", inPerson: 1, red8: 1, dining: 1 },
    red8:          { label: "Red 8% partner shop", group: "hk", inPerson: 1, red8: 1 },
    home:          { label: "Red Hot Home shop", group: "hk", inPerson: 1, redhot: "home" },
    shopping:      { label: "Red Hot Shopping shop", group: "hk", inPerson: 1, redhot: "shopping" },
    grocery:       { label: "Supermarket or convenience store", group: "hk", inPerson: 1 },
    retail:        { label: "Other shop", group: "hk", inPerson: 1 },
    taxi:          { label: "Taxi", group: "hk", inPerson: 1 },
    // Hong Kong Tramways: HK$2.30 a ride with a Visa card, HK$3.30 with Octopus or any other card.
    tram:          { label: "Tram (Ding Ding)", group: "hk", inPerson: 1, fare: 3.3, visaFare: 2.3 },
    hotel_hk:      { label: "Hotel stay in Hong Kong", group: "hk", inPerson: 1, hotel: 1 },
    online_hk:     { label: "Online, Hong Kong site", group: "online", online: 1 },
    online_fx_hkd: { label: "Online, overseas site billing HKD", group: "online", online: 1, cbf: 1 },
    online_fx:     { label: "Online, foreign currency", group: "online", online: 1, fx: 1 },
    // A restaurant or hotel paid on its own payment page (a deposit, a booking): online for the Red's 4% and the Winter
    // promo, a hotel for the Citi's 2%, and no restaurant bonus on the Travel+ nor for its dining offer.
    online_dining_hotel: { label: "Restaurant or hotel, paid online", group: "online", online: 1, hotel: 1 },
    // Paid through AlipayHK, WeChat Pay or PayMe (e.g. Pinduoduo via AlipayHK): the Red pays nothing, the Citi 1%.
    wallet_buy:    { label: "Paid through AlipayHK, WeChat Pay or PayMe", group: "online", wallet: 1 },
    // Taobao and Tmall through AlipayHK: an e-wallet payment too, and Taobao adds its own fee when a card pays
    // (1.5%, or 1.3% with a Hang Seng card; 1% from the AlipayHK balance or a linked bank account). Rates of July 2026.
    taobao:        { label: "Taobao or Tmall, paid through AlipayHK", group: "online", wallet: 1, siteFee: 0.015, siteFeeHs: 0.013 },
    telecom:       { label: "Phone or internet bill", group: "bills", redhot: "home", telecom: 1 },
    // PayMe top-ups (November 2026): free with an HSBC credit card, up to HK$5,000 a month; any other card pays PayMe
    // 1.2%, up to HK$1,000 a month. The Citi's 1% doesn't cover that fee, and no top-up counts toward a welcome offer.
    payme:         { label: "PayMe top-up", group: "topup", topup: 1, ew: 1, nonHsbcFee: 0.012 },
    ewallet:       { label: "AlipayHK or WeChat Pay top-up", group: "topup", topup: 1, ew: 1 },
    octopus:       { label: "Octopus top-up", group: "topup", topup: 1 },
    bills:         { label: "Utilities or insurance", group: "bills", bill: 1 },
    tax:           { label: "Tax bill (Inland Revenue)", group: "bills", bill: 1, ird: 1 },
    rent:          { label: "Rent", group: "bills", rent: 1 },
    red8_abroad:   { label: "Red 8% partner abroad", group: "abroad", inPerson: 1, red8: 1, fx: 1, abroad: "asia7" },
    abroad_asia7:  { label: "Shop abroad: Japan, Korea, Thailand, China, Macau, Taiwan", group: "abroad", inPerson: 1, fx: 1, abroad: "asia7" },
    abroad_eea:    { label: "Shop abroad: Europe or UK", group: "abroad", inPerson: 1, fx: 1, abroad: "eea" },
    abroad_other:  { label: "Shop abroad: elsewhere", group: "abroad", inPerson: 1, fx: 1, abroad: "other" },
  };

  const COUNTRIES = [
    { id: "jp", label: "Japan", region: "asia7" },
    { id: "kr", label: "South Korea", region: "asia7" },
    { id: "th", label: "Thailand", region: "asia7" },
    { id: "cn", label: "Mainland China", region: "asia7" },
    { id: "mo", label: "Macau", region: "asia7" },
    { id: "tw", label: "Taiwan", region: "asia7" },
    { id: "fr", label: "France", region: "eea" },
    { id: "eu", label: "Other EU country", region: "eea" },
    { id: "uk", label: "United Kingdom", region: "eea" },
    { id: "other", label: "Another country", region: "other" },
  ];
  const abroadCat = (region) => ({ asia7: "abroad_asia7", eea: "abroad_eea", other: "abroad_other" })[region] || "abroad_other";

  /* ---------- merchants (Hong Kong, as listed by the banks in 2026) ---------- */
  const MERCHANTS = [
    // HSBC Red 8% designated merchants
    { n: "Sushiro", a: ["sushiro", "壽司郎"], c: "red8_dining" },
    { n: "TamJai SamGor Mixian", a: ["tamjai samgor", "samgor", "譚仔三哥"], c: "red8_dining" },
    { n: "TamJai Yunnan Mixian", a: ["tamjai yunnan", "tamjai", "tam jai", "譚仔雲南", "譚仔"], c: "red8_dining" },
    { n: "Marugame Seimen", a: ["marugame seimen", "marugame", "丸龜製麵", "丸亀製麺"], c: "red8_dining" },
    { n: "Yakiniku Yamagyu", a: ["yakiniku yamagyu", "yamagyu"], c: "red8_dining" },
    { n: "Bakehouse", a: ["bakehouse"], c: "red8" },
    { n: "Decathlon", a: ["decathlon", "迪卡儂"], c: "red8" },
    { n: "NAMCO", a: ["namco"], c: "red8" },
    { n: "TAITO STATION", a: ["taito station", "taito"], c: "red8" },
    { n: "Sephora", a: ["sephora", "絲芙蘭"], c: "red8" },
    { n: "@cosme STORE", a: ["@cosme", "cosme"], c: "red8" },
    { n: "3COINS", a: ["3coins", "3 coins"], c: "red8" },
    { n: "FamilyMart (Japan)", a: ["familymart", "family mart", "famima"], c: "red8_abroad" },
    { n: "Suica", a: ["suica"], c: "red8_abroad" },
    { n: "Olive Young (Korea)", a: ["olive young", "oliveyoung"], c: "red8_abroad" },
    { n: "Mobile Tmoney", a: ["tmoney", "t money"], c: "red8_abroad" },
    // Red Hot Rewards: Home (HSBC's designated list, checked October 2026)
    { n: "PARKnSHOP", a: ["parknshop", "park n shop", "百佳"], c: "home", f: { moneyback: 1 } },
    { n: "Fortress", a: ["fortress", "豐澤"], c: "home", f: { moneyback: 1 } },
    { n: "Don Don Donki", a: ["don don donki", "donki", "驚安"], c: "home" },
    { n: "759 Store", a: ["759 store", "759", "阿信屋"], c: "home" },
    { n: "DS Groceries", a: ["ds groceries", "ds grocery"], c: "home" },
    // `g`: a store brand of a chain. It gets the chain's advice: same category, flags, points and offers (tested).
    { n: "TASTE", a: ["taste", "taste x fresh"], c: "home", f: { moneyback: 1 }, g: "PARKnSHOP" },
    { n: "FUSION", a: ["fusion"], c: "home", f: { moneyback: 1 }, g: "PARKnSHOP" },
    { n: "FRESH", a: ["fresh supermarket", "fresh 新鮮"], c: "home" },
    { n: "GreenPrice", a: ["greenprice", "green price"], c: "home" },
    { n: "Big C", a: ["big c"], c: "home" },
    { n: "Day Day Store", a: ["day day store"], c: "home" },
    { n: "Hong Kong Flavour", a: ["hong kong flavour"], c: "home" },
    { n: "food le parc", a: ["food le parc"], c: "home", f: { moneyback: 1 }, g: "PARKnSHOP" },
    { n: "GREAT FOOD HALL", a: ["great food hall"], c: "home", f: { moneyback: 1 }, g: "PARKnSHOP" },
    { n: "GOURMET", a: ["gourmet supermarket"], c: "home", f: { moneyback: 1 }, g: "PARKnSHOP" },
    // Not named on HSBC's list, but a PARKnSHOP store: treated like PARKnSHOP.
    { n: "International by PARKnSHOP", a: ["international by parknshop", "international by park n shop", "parknshop international"], c: "home", f: { moneyback: 1 }, g: "PARKnSHOP" },
    { n: "$mart", a: ["$mart", "smart supermarket"], c: "home" },
    { n: "Japan Home Centre (JHC)", a: ["jhc", "japan home centre", "japan home"], c: "home" },
    { n: "at.home", a: ["at.home", "at home"], c: "home" },
    { n: "City Life", a: ["city life"], c: "home" },
    { n: "Broadway", a: ["broadway", "百老匯"], c: "home", o: "broadway" },
    { n: "Chung Yuen Electrical", a: ["chung yuen", "中原電器"], c: "home" },
    { n: "Wai Ming Electrical", a: ["wai ming"], c: "home" },
    { n: "Suning", a: ["suning", "蘇寧"], c: "home" },
    { n: "Q-Pets", a: ["q-pets", "qpets"], c: "home" },
    { n: "Pet Line", a: ["pet line", "petline"], c: "home" },
    { n: "Red Carrot", a: ["red carrot"], c: "home" },
    { n: "SmarTone", a: ["smartone", "數碼通"], c: "telecom" },
    { n: "csl / 1010", a: ["csl", "1010"], c: "telecom" },
    { n: "3 Hong Kong", a: ["3hk", "3 hong kong"], c: "telecom" },
    { n: "HKT / Netvigator", a: ["hkt", "netvigator", "網上行"], c: "telecom" },
    { n: "Now TV", a: ["now tv", "nowtv"], c: "telecom" },
    // Red Hot Rewards: Shopping
    { n: "Watsons", a: ["watsons", "屈臣氏"], c: "shopping", f: { moneyback: 1 } },
    { n: "AEON", a: ["aeon", "永旺"], c: "shopping" },
    { n: "YATA", a: ["yata", "一田"], c: "shopping" },
    { n: "city'super", a: ["citysuper", "city super"], c: "shopping" },
    { n: "Marks & Spencer", a: ["marks & spencer", "marks and spencer", "marks spencer", "m&s", "馬莎"], c: "shopping" },
    { n: "Uniqlo", a: ["uniqlo", "優衣庫"], c: "shopping" },
    { n: "Sasa", a: ["sasa", "莎莎"], c: "shopping" },
    // Other everyday places
    { n: "Wellcome", a: ["wellcome", "惠康"], c: "grocery" },
    { n: "Market Place", a: ["market place", "marketplace", "jasons", "3hreesixty"], c: "grocery", g: "Wellcome" },
    { n: "Oliver's", a: ["oliver's", "olivers", "oliver's the delicatessen"], c: "grocery", g: "Wellcome" },
    { n: "7-Eleven", a: ["7-eleven", "7 eleven", "7eleven", "711"], c: "grocery" },
    { n: "Circle K", a: ["circle k", "ok便利店"], c: "grocery" },
    { n: "Mannings", a: ["mannings", "萬寧"], c: "retail" },
    { n: "IKEA", a: ["ikea", "宜家"], c: "retail" },
    { n: "McDonald's", a: ["mcdonalds", "mcdonald", "麥當勞"], c: "dining" },
    { n: "Starbucks", a: ["starbucks", "星巴克"], c: "dining" },
    { n: "Pacific Coffee", a: ["pacific coffee"], c: "dining" },
    { n: "Café de Coral", a: ["cafe de coral", "大家樂"], c: "dining" },
    { n: "Maxim's", a: ["maxims", "maxim", "美心"], c: "dining" },
    // Places where a card takes money off the bill: `o` is the offer's id in PROMOS (or a list of ids), `more` the other offer to
    // choose from there (a set menu; `treat`: a free item, without the set menus' excluded days). Remove an offer's places with it, except the ones worth keeping for their category.
    { n: "Garden Café (Conrad)", a: ["garden cafe", "conrad garden cafe", "conrad"], c: "dining_hotel", o: "b1g1_garden" },
    { n: "Brasserie on the Eighth (Conrad)", a: ["brasserie on the eighth", "brasserie on the 8th", "vive le brunch"], c: "dining_hotel", o: "b1g1_brasserie" },
    { n: "Conrad Cake Shop", a: ["conrad cake shop"], c: "dining_hotel", o: "b1g1_cakes" },
    { n: "Lighthouse Café (Fullerton Ocean Park)", a: ["lighthouse cafe", "fullerton ocean park", "fullerton"], c: "dining_hotel", o: "b1g1_lighthouse" },
    { n: "Café Lagoon (Gold Coast Hotel)", a: ["cafe lagoon", "gold coast hotel", "gold coast"], c: "dining_hotel", o: "b1g1_lagoon" },
    { n: "Pierside Bar & Restaurant (Royal Pacific)", a: ["pierside", "pierside bar & restaurant", "royal pacific"], c: "dining_hotel", o: "b1g1_pierside" },
    { n: "Pacific Room (Royal Pacific)", a: ["pacific room"], c: "dining_hotel", o: "b1g1_pacific" },
    { n: "Azure 80", a: ["azure 80", "azure80"], c: "dining", o: "tgg80", more: "40% off a selected menu for 1, with at least 2 guests." },
    { n: "Moments Together (Causeway Bay, ELEMENTS)", a: ["moments together"], c: "dining", o: "tgg80", more: "40% off a selected menu for 1, with at least 2 guests." },
    { n: "Nabe Urawa", a: ["nabe urawa"], c: "dining", o: "tgg80", more: "20% off the Lv6 Kyushu Wagyu and seafood all-you-can-eat hotpot, eating in." },
    { n: "San-Kinn Taiwanese Hot Pot", a: ["san-kinn", "san kinn", "sankinn"], c: "dining", o: "tgg80", more: "24% off the A5 Wagyu and seafood lunch set, eating in." },
    { n: "Yakiniku Guu", a: ["yakiniku guu", "guu"], c: "dining", o: "tgg80", more: "15% off the Lv4 Saga A4 Wagyu and seafood all-you-can-eat yakiniku, eating in." },
    { n: "QUE (restaurant)", a: ["que"], c: "dining", o: "tgg65", more: "up to 25% off a selected menu for 2." },
    { n: "Parkview (restaurant)", a: ["parkview"], c: "dining", o: "tgg65", more: "17% off a selected dinner menu for 2." },
    { n: "Canton House", a: ["canton house"], c: "dining", o: "tgg65", more: "17% off a selected menu for 4, Monday to Friday." },
    { n: "Kru Thai", a: ["kru thai"], c: "dining", o: "tgg65" },
    { n: "Golden Dragon", a: ["golden dragon"], c: "dining", o: "tgg65", more: "22% off a selected menu for 1." },
    { n: "Dab-Pa", a: ["dab-pa", "dab pa", "dabpa"], c: "dining", o: "tgg65", more: "21% off a selected menu for 4, Monday to Friday." },
    { n: "Izakaya Hirokoji", a: ["izakaya hirokoji", "hirokoji"], c: "dining", o: "tgg65", more: "32% off a selected menu for 1, Monday to Friday." },
    { n: "Social (restaurant)", a: ["social"], c: "dining", o: "tgg65" },
    { n: "La'taste Vietnamese", a: ["la'taste", "lataste", "la taste", "la'taste vietnamese cuisine"], c: "dining", o: "tgg35" },
    { n: "Rakuraku Ramen", a: ["rakuraku ramen", "rakuraku"], c: "dining", o: "tgg35", more: "17% off a selected menu for 1, Monday to Friday after 2:30pm." },
    { n: "Takano Ramen", a: ["takano ramen", "takano"], c: "dining", o: "tgg35", more: "22% off a selected menu for 1, Monday to Friday." },
    { n: "Match2 Taiwanese Kitchen", a: ["match2", "match 2"], c: "dining", o: "tgg35", more: "up to 22% off a selected menu for 2, Monday to Friday." },
    { n: "Taipei Canteen", a: ["taipei canteen"], c: "dining", o: "tgg35", more: "16% off a selected menu for 1." },
    { n: "Taipei Rendezvous", a: ["taipei rendezvous"], c: "dining", o: "tgg35", more: "16% off a selected menu for 1." },
    { n: "Tsukanto", a: ["tsukanto"], c: "dining", o: "tgg35", more: "16% off a selected menu for 1, Monday to Friday after 2:30pm." },
    { n: "Dzo Dzo", a: ["dzo dzo", "dzodzo"], c: "dining", o: "tgg35" },
    { n: "Khao San (restaurant)", a: ["khao san", "khaosan"], c: "dining", o: "tgg35" },
    { n: "366 San Roku Roku Pan", a: ["366 san roku roku pan", "366 roku roku pan", "san roku roku pan", "roku roku pan", "366"], c: "dining", o: "tgg35", more: "up to 29% off a selected menu." },
    { n: "Kumo Soba", a: ["kumo soba", "kumo"], c: "dining", o: "tgg35", more: "18% off a selected menu for 1, Monday to Friday after 2:30pm." },
    { n: "Truffle Donut", a: ["truffle donut"], c: "dining", o: "tgg35", more: "a free iced matcha latte (worth HK$42) with HK$150 of nama donuts.", treat: 1 },
    { n: "Taxi", a: ["taxi", "的士"], c: "taxi" },
    { n: "Hong Kong Tramways", a: ["tram", "trams", "tramway", "tramways", "ding ding", "dingding", "電車", "叮叮"], c: "tram" },
    { n: "Prizemart", a: ["prizemart", "prize mart", "kpay prizemart"], c: "grocery" },
    // Online, Hong Kong merchants
    { n: "HKTVmall", a: ["hktvmall", "hktv mall"], c: "online_hk" },
    { n: "foodpanda", a: ["foodpanda", "food panda"], c: "online_hk" },
    { n: "Deliveroo", a: ["deliveroo"], c: "online_hk" },
    { n: "Keeta", a: ["keeta"], c: "online_hk" },
    { n: "Klook", a: ["klook"], c: "online_hk" },
    // Visa and extension-of-stay fees paid online: an online payment, so the Red's 4%.
    { n: "Immigration Department", a: ["immigration department", "immigration", "immd", "入境事務處", "入境處"], c: "online_hk" },
    { n: "Trip.com", a: ["trip.com", "tripcom", "攜程"], c: "online_hk", o: ["trip180", "triphotel"] },
    { n: "Cathay Pacific", a: ["cathay pacific", "cathay", "國泰"], c: "online_hk", f: { flight: 1 }, o: "cathay800" },
    { n: "HK Express", a: ["hk express", "hkexpress", "香港快運"], c: "online_hk", f: { flight: 1 } },
    { n: "HKTaxi app", a: ["hktaxi"], c: "online_hk" },
    // Paid through AlipayHK: it counts as an e-wallet payment, and Taobao adds its own fee.
    { n: "Taobao / Tmall (AlipayHK)", a: ["taobao", "taobao.com", "tmall", "淘寶", "天貓", "alipayhk taobao"], c: "taobao" },
    { n: "Pinduoduo (AlipayHK)", a: ["pinduoduo", "pdd", "拼多多", "alipayhk pinduoduo"], c: "wallet_buy" },
    { n: "Google Play", a: ["google play", "google tidal", "tidal"], c: "online_hk" },
    // Online, overseas merchants billing in HKD (HSBC adds a 1% fee)
    { n: "Booking.com", a: ["booking.com", "booking com"], c: "online_fx_hkd" },
    { n: "Agoda", a: ["agoda"], c: "online_fx_hkd" },
    { n: "Expedia", a: ["expedia"], c: "online_fx_hkd" },
    { n: "Hotels.com", a: ["hotels.com", "hotels com"], c: "online_fx_hkd" },
    { n: "Airbnb", a: ["airbnb"], c: "online_fx_hkd" },
    { n: "Uber", a: ["uber"], c: "online_fx_hkd" },
    { n: "Netflix", a: ["netflix"], c: "online_fx_hkd" },
    { n: "Spotify", a: ["spotify"], c: "online_fx_hkd" },
    { n: "Turkish Airlines", a: ["turkish airlines", "turkish"], c: "online_fx_hkd", f: { flight: 1 } },
    { n: "Qatar Airways", a: ["qatar airways", "qatar"], c: "online_fx_hkd", f: { flight: 1 } },
    { n: "Emirates", a: ["emirates"], c: "online_fx_hkd", f: { flight: 1 } },
    { n: "Lufthansa", a: ["lufthansa"], c: "online_fx_hkd", f: { flight: 1 } },
    { n: "SWISS", a: ["swiss international", "swiss air", "swiss"], c: "online_fx_hkd", f: { flight: 1 } },
    { n: "Air France", a: ["air france", "klm", "air france klm"], c: "online_fx_hkd", f: { flight: 1 } },
    { n: "Delta", a: ["delta air lines", "delta airlines", "delta.com"], c: "online_fx_hkd", f: { flight: 1 } },
    { n: "Finnair", a: ["finnair"], c: "online_fx_hkd", f: { flight: 1 } },
    { n: "Etihad", a: ["etihad"], c: "online_fx_hkd", f: { flight: 1 } },
    { n: "Kiwi.com", a: ["kiwi.com", "kiwi com"], c: "online_fx_hkd", f: { flight: 1 } },
    // Flight agencies whose checkout adds a fee that depends on the card (often more for Mastercard or credit cards).
    // `netFees` makes the answer ask for those fees and say how much extra the Red can absorb.
    { n: "Mytrip", a: ["mytrip", "my trip", "mytrip.com"], c: "online_fx_hkd", f: { flight: 1, netFees: 1 } },
    { n: "Gotogate", a: ["gotogate", "goto gate", "gotogate.com"], c: "online_fx_hkd", f: { flight: 1, netFees: 1 } },
    { n: "BudgetAir", a: ["budgetair", "budget air", "budgetair.com"], c: "online_fx_hkd", f: { flight: 1, netFees: 1 } },
    { n: "Flightnetwork", a: ["flightnetwork", "flight network"], c: "online_fx_hkd", f: { flight: 1, netFees: 1 } },
    { n: "Etraveli (Mytrip, Gotogate…)", a: ["etraveli"], c: "online_fx_hkd", f: { flight: 1, netFees: 1 } },
    { n: "eDreams", a: ["edreams", "e dreams", "edreams.com"], c: "online_fx_hkd", f: { flight: 1, netFees: 1 } },
    { n: "Opodo", a: ["opodo"], c: "online_fx_hkd", f: { flight: 1, netFees: 1 } },
    { n: "GO Voyages", a: ["go voyages", "govoyages"], c: "online_fx_hkd", f: { flight: 1, netFees: 1 } },
    { n: "Amazon", a: ["amazon"], c: "online_fx" },
    // Top-ups and bills
    { n: "PayMe top-up", a: ["payme"], c: "payme" },
    { n: "AlipayHK top-up", a: ["alipayhk", "alipay", "支付寶"], c: "ewallet" },
    { n: "WeChat Pay HK top-up", a: ["wechat pay", "wechatpay", "微信支付"], c: "ewallet" },
    { n: "Octopus top-up", a: ["octopus", "八達通"], c: "octopus" },
    { n: "CLP Power", a: ["clp", "中電"], c: "bills" },
    { n: "HK Electric", a: ["hk electric", "港燈"], c: "bills" },
    { n: "Towngas", a: ["towngas", "煤氣"], c: "bills" },
    { n: "Water bill", a: ["water supplies", "水務署"], c: "bills" },
    { n: "Tax (IRD)", a: ["tax bill", "taxes", "salaries tax", "inland revenue", "ird", "稅局"], c: "tax", o: "tax" },
    { n: "AXA insurance", a: ["axa"], c: "bills" },
    { n: "Rently (rent)", a: ["rently"], c: "rent" },
    // More places on the HeyMax list or in the loyalty programmes below
    { n: "KFC", a: ["kfc", "肯德基"], c: "dining" },
    { n: "Pizza Hut", a: ["pizza hut", "必勝客"], c: "dining" },
    { n: "PHD (Pizza Hut Delivery)", a: ["phd", "pizza hut delivery", "薄餅博士"], c: "online_hk" },
    { n: "PNS eShop", a: ["pns eshop", "parknshop online", "parknshop eshop", "pns online"], c: "online_hk" },
    { n: "Fortress eShop", a: ["fortress eshop", "fortress online"], c: "online_hk" },
    { n: "Watson's Wine", a: ["watson's wine", "watsons wine", "watsonswine"], c: "online_hk" },
    { n: "Laithwaites Direct Wines", a: ["direct wines", "directwines", "laithwaites"], c: "online_hk" },
    { n: "iHerb", a: ["iherb"], c: "online_fx_hkd" },
    { n: "Lookfantastic", a: ["lookfantastic", "look fantastic"], c: "online_fx_hkd" },
    { n: "StrawberryNet", a: ["strawberrynet", "strawberry net"], c: "online_hk" },
    { n: "Lululemon", a: ["lululemon"], c: "online_hk" },
    { n: "Net-a-Porter", a: ["net-a-porter", "net a porter", "netaporter"], c: "online_fx_hkd" },
    { n: "Farfetch", a: ["farfetch"], c: "online_fx_hkd" },
    { n: "AliExpress", a: ["aliexpress", "ali express"], c: "online_fx_hkd" },
    { n: "JD.com", a: ["jd.com", "京東", "京东"], c: "online_fx_hkd" },
    { n: "Zalora", a: ["zalora"], c: "online_fx_hkd" },
    { n: "Olive Young Global (online)", a: ["olive young global", "oliveyoung global"], c: "online_fx" },
    { n: "Apple Store", a: ["apple store", "apple.com"], c: "online_hk" },
    { n: "Microsoft Store", a: ["microsoft store", "microsoft"], c: "online_fx_hkd" },
    { n: "Samsung", a: ["samsung"], c: "online_hk" },
    { n: "Dyson", a: ["dyson"], c: "online_hk" },
    { n: "Lenovo", a: ["lenovo"], c: "online_hk" },
    { n: "Adidas", a: ["adidas"], c: "online_hk" },
    { n: "PUMA", a: ["puma"], c: "online_hk" },
    { n: "Rentalcars.com", a: ["rentalcars", "rentalcars.com"], c: "online_fx_hkd" },
    { n: "Plaza Premium Lounge", a: ["plaza premium"], c: "online_hk" },
    { n: "Surfshark VPN", a: ["surfshark"], c: "online_fx" },
  ];

  /* ---------- loyalty programmes ---------- */
  // What a balance is worth and when it can be used (checked October 2026). `perHkd` = points for HK$1 at the till;
  // `unit: "HK$"` = the balance is in dollars; `hkdEach` = HK$ a mile or point is worth in its cheapest realistic use
  // (an estimate for airline miles); `min` = the least needed for that use (null when unknown). `use` says how.
  // `at` = places where the balance can be spent: the page suggests it there, before the card, when it is enough.
  // Balances live in the private store, never in these files.
  const MONEYBACK_SHOPS = ["PARKnSHOP", "Fortress", "Watsons", "TASTE", "FUSION", "GREAT FOOD HALL", "food le parc", "GOURMET", "International by PARKnSHOP", "PNS eShop", "Fortress eShop", "Watson's Wine"];
  const PROGRAMS = {
    moneyback: { name: "MoneyBack", useName: "MoneyBack points", kind: "shop", perHkd: 50, min: 50, use: "Pay with points at the till (50 points = HK$1).", at: MONEYBACK_SHOPS.concat(["3 Hong Kong"]) },
    // yuu: 1 point per HK$1 at its partners when the app is scanned, so 0.5% back (`earn`).
    yuu: { name: "yuu", useName: "yuu points", kind: "shop", perHkd: 200, min: 200, use: "Pay with points at the till (200 points = HK$1).",
      earn: { other: 0.005 },
      at: ["Wellcome", "Market Place", "Oliver's", "7-Eleven", "Mannings", "IKEA", "Maxim's", "Starbucks", "KFC", "Pizza Hut", "PHD (Pizza Hut Delivery)"] },
    dsgroceries: { name: "DS Groceries (DS Fans)", useName: "DS Fans points", kind: "shop", min: null, use: "The DS Fans app lists what the points buy.", at: ["DS Groceries"] },
    msblue: { name: "M&S (Blue)", useName: "Blue balance", kind: "shop", unit: "HK$", min: 0.01, use: "Pay with the Blue balance at the till.", at: ["Marks & Spencer"] },
    // RewardCash pays anywhere through MoneyBack: Reward+ converts $1 RC into 50 MoneyBack points at once.
    rewardcash: { name: "HSBC RewardCash", useName: "HSBC RewardCash", kind: "shop", unit: "RC", perHkd: 1, min: 1,
      use: "In HSBC Reward+, convert it to MoneyBack points ($1 = 50 points = HK$1), then pay with points.", at: MONEYBACK_SHOPS },
    // +FUN Dollars of the Hang Seng cards: 1 pays HK$1 of the card back.
    fundollars: { name: "Hang Seng +FUN Dollars", useName: "+FUN Dollars", word: "+FUN Dollars", kind: "shop", perHkd: 1, min: 10,
      use: "In the Hang Seng app, +FUN Centre: Pay your statement (1 = HK$1, from 10).", at: [] },
    heymax: { name: "HeyMax Max Miles", kind: "miles", hkdEach: 0.12, min: 1000, use: "FlyAnywhere pays a whole flight back, HK$0.12 a Max Mile, claimed within 31 days of booking." },
    asiamiles: { name: "Asia Miles (Cathay)", useName: "Asia Miles", kind: "miles", hkdEach: 0.12, min: 7000,
      atUse: { "HK Express": "HK Express takes Asia Miles for the whole fare (Essential fare): pick Full Miles when booking on its website." },
      use: "One-way economy on Cathay up to 750 miles (Taipei, Kaohsiung, Manila): 7,000 miles plus taxes.", at: ["Cathay Pacific", "HK Express"] },
    qatar: { name: "Qatar Privilege Club (Avios)", useName: "Qatar Avios", kind: "miles", hkdEach: 0.12, min: 6000,
      use: "One-way economy up to 650 miles on Cathay or another partner (e.g. Hong Kong–Taipei): 6,000 Avios plus taxes.", at: ["Qatar Airways", "Cathay Pacific"] },
    turkish: { name: "Turkish Miles&Smiles", useName: "Turkish miles", kind: "miles", hkdEach: 0.1, min: 35000,
      use: "Cheapest award from Asia: one-way economy to Türkiye from 35,000 miles (promotion seats).", at: ["Turkish Airlines"] },
    flyingblue: { name: "Flying Blue (Air France-KLM)", useName: "Flying Blue miles", kind: "miles", hkdEach: 0.065, min: 5000,
      use: "Cash & Miles at checkout on Air France or KLM: part of the fare, at most 25%, about €0.008 a mile.", at: ["Air France"] },
    milesmore: { name: "Miles & More (Lufthansa)", useName: "Miles & More miles", kind: "miles", hkdEach: 0.04, min: 3000,
      use: "Cash & Miles at checkout on Lufthansa, SWISS or Austrian: from 3,000 miles, about HK$0.04 a mile.", at: ["Lufthansa", "SWISS"] },
    delta: { name: "Delta SkyMiles", useName: "Delta miles", kind: "miles", hkdEach: 0.078, min: 5000,
      use: "Pay with Miles from 5,000 miles (US$50), for Delta card holders.", at: ["Delta"] },
    // Trip.com's own rewards, on the account that books (not transferable): 100 Trip Coins = US$1 off any Trip.com
    // booking, no minimum, valid 18 months. Flights credit them once the ticket is issued, hotels after the stay.
    // `earn` = share of the price paid, whatever the card: the Gold tier in Oct 2026 (0.2% on flights plus the tier
    // bonus, about 0.24% in practice; 0.5% on hotels).
    tripcoins: { name: "Trip.com Trip Coins", useName: "Trip Coins", word: "Trip Coins", kind: "shop", hkdEach: 0.0785, min: 1,
      earn: { flight: 0.0024, other: 0.005 }, use: "Turn on Trip Coins at payment (100 coins = US$1).", at: ["Trip.com"] },
  };
  const programsAt = (merchantName) => Object.keys(PROGRAMS).filter((id) => (PROGRAMS[id].at || []).includes(merchantName));
  // What a purchase earns at this place whatever the card (Trip Coins on Trip.com), in HK$. `kind` is "flight" or
  // "other" where the rate depends on it; nothing while it isn't known.
  function earnAt(merchantName, amount, kind) {
    const out = [];
    for (const id of programsAt(merchantName)) {
      const e = PROGRAMS[id].earn;
      const rate = e && (kind === "flight" ? e.flight : kind === "other" ? e.other : null);
      if (rate && amount > 0) out.push({ program: id, value: amount * rate });
    }
    return out;
  }

  // HeyMax shopping portal, Hong Kong (rates as listed in the app on 14 Oct 2026): `per` = HK$ spent for 1 Max Mile;
  // `fixed` = flat Max Miles. Start from the HeyMax app (or its link) before paying, or nothing is tracked.
  const HEYMAX = {
    // Trip.com flights earn on the fare before taxes, not on what is paid: about 1 Max Mile per HK$37.6 paid (Oct 2026).
    "Trip.com": { k: "tripcom", per: 3, flightPer: 37.6 },
    "Klook": { k: "klook", per: 0.8 },
    "Agoda": { k: "agoda", per: 2.7 },
    "Expedia": { k: "expedia", per: 4, flightPer: null },
    "iHerb": { k: "iherb", per: 16 },
    "Uber": { k: "uber", fixed: 200, note: "New Uber users only." },
    "Taobao / Tmall (AlipayHK)": { k: "taobao", per: 4 },
    "PNS eShop": { k: "pnseshop", per: 23.3 },
    "Fortress eShop": { k: "fortress", per: 8 },
    "Watson's Wine": { k: "watsonswine", per: 4.6 },
    "Laithwaites Direct Wines": { k: "directwines", per: 2.3 },
    "Lookfantastic": { k: "lookfantastic", per: 2.3 },
    "StrawberryNet": { k: "strawberrynet", per: 1.8 },
    "Lululemon": { k: "lululemon", per: 2.3 },
    "Sephora": { k: "sephora", per: 2.9, note: "Online only." },
    "Net-a-Porter": { k: "netaporter", per: 5.4 },
    "Farfetch": { k: "farfetch", per: 2.2 },
    "AliExpress": { k: "aliexpress", per: 5.6 },
    "JD.com": { k: "jd", per: 16.2 },
    "Zalora": { k: "zalora", per: 1.6 },
    "Olive Young Global (online)": { k: "oliveyoung", per: 4 },
    "Sasa": { k: "sasa", per: 4.6, note: "Online only." },
    "Apple Store": { k: "apple", per: 10.8 },
    "Microsoft Store": { k: "microsoft", per: 4 },
    "Samsung": { k: "samsung", per: 2.4 },
    "Dyson": { k: "dyson", per: 5.4 },
    "Lenovo": { k: "lenovo", per: 3.9 },
    "Adidas": { k: "adidas", per: 2.7 },
    "PUMA": { k: "puma", per: 2.3 },
    "Rentalcars.com": { k: "rentalcars", per: 8 },
    "Plaza Premium Lounge": { k: "plazapremium", per: 5.8 },
    "PHD (Pizza Hut Delivery)": { k: "phd", per: 3.2 },
    "Surfshark VPN": { k: "surfshark", per: 0.4 },
  };
  const heymaxFor = (merchantName) => HEYMAX[merchantName] || null;

  // Balances live in the private store (collection "points", one doc per programme and person):
  //   { program, owner: "a" | "b", balance, value (HK$, optional), expiring: [{ amount, on }], expiresOn (the whole
  //     balance, e.g. after inactivity), vouchers: [{ label, value, until, used }], progress, note, asOf }
  // Each row gets its HK$ value (when the programme has one) and what runs out first.
  function pointsValue(prog, amount) {
    if (prog.unit === "HK$") return amount;
    if (prog.perHkd) return amount / prog.perHkd;
    if (prog.hkdEach) return amount * prog.hkdEach;
    return null;
  }
  function pointsSummary(list, today) {
    const rows = [];
    for (const p of list || []) {
      const prog = p && PROGRAMS[p.program];
      if (!prog) continue;
      const balance = Number(p.balance) || 0;
      const value = p.value != null && p.value !== "" && isFinite(Number(p.value)) ? Number(p.value) : pointsValue(prog, balance);
      const runs = [];
      for (const e of p.expiring || []) {
        const amount = Number(e && e.amount) || 0;
        if (amount > 0 && e.on && e.on >= today) runs.push({ amount, on: e.on, value: pointsValue(prog, amount) });
      }
      if (p.expiresOn && p.expiresOn >= today && balance > 0) runs.push({ amount: balance, on: p.expiresOn, all: true, value });
      for (const v of p.vouchers || []) {
        if (v && !v.used && v.until && v.until >= today) runs.push({ voucher: String(v.label || "Voucher"), on: v.until, value: Number(v.value) || null });
      }
      runs.sort((x, y) => (x.on < y.on ? -1 : x.on > y.on ? 1 : 0));
      for (const r of runs) r.daysLeft = dnum(r.on) - dnum(today);
      // Usable when the balance reaches the programme's smallest use; unknown when the programme doesn't say.
      const min = p.min != null ? Number(p.min) : prog.min;
      const usable = min == null ? null : balance >= min && balance > 0;
      rows.push({
        id: p.id || p.program + "_" + (p.owner || ""), program: p.program, name: prog.name, kind: prog.kind, owner: p.owner || "",
        word: prog.word || (prog.kind === "miles" ? "miles" : "points"),
        users: Array.isArray(p.users) && p.users.length ? p.users : [p.owner || "a"],
        unit: prog.unit || (prog.kind === "miles" ? "miles" : "points"), balance, value, runs, next: runs[0] || null,
        min, usable, short: usable === false ? Math.max(0, Math.ceil(min - balance)) : 0, use: p.use || prog.use || "",
        progress: p.progress || "", note: p.note || "", asOf: p.asOf || "", seen: p.seenUntil || "",
      });
    }
    // Shop programmes first, then miles; within each, what runs out first.
    return rows.sort((x, y) => (x.kind === y.kind ? 0 : x.kind === "shop" ? -1 : 1) || String(x.next ? x.next.on : "9999").localeCompare(String(y.next ? y.next.on : "9999")));
  }
  // Balances worth using at this place, for this person, before paying: only those big enough to use.
  function pointsToUse(merchantName, rows, payer) {
    return (rows || []).filter((r) => {
      const prog = PROGRAMS[r.program];
      return prog && r.program !== "heymax" && r.usable === true && r.users.includes(payer) && (prog.at || []).includes(merchantName);
    });
  }
  // Rently's Max Miles land a few days after each rent payment (the 12th): the credits expected between two dates.
  function rentCredits(from, to, cfg, paymentsSoFar) {
    const out = [];
    const r = cfg.rently || {};
    const payDay = Number(r.payDay) || 12, lag = Number(r.creditDays) || 3;
    let n = Number(paymentsSoFar) || 0;
    let m = ym(from) + "-01";
    for (let i = 0; i < 3; i++) {
      const d = addDays(m.slice(0, 8) + String(payDay).padStart(2, "0"), lag);
      if (d > from && d <= to) { out.push({ date: d, miles: n < r.promoPayments ? r.promoMiles : r.standardMiles }); n++; }
      m = addDays(m.slice(0, 8) + "28", 5).slice(0, 8) + "01";
    }
    return out;
  }
  // FlyAnywhere pays a whole flight back with Max Miles, claimed within 31 days of booking, from 1,000 Max Miles.
  // Only confirmed miles count: what they cover now, and from when the rent's miles make a fare coverable.
  function flyAnywhere(bookDate, amount, balance, cfg, paymentsSoFar) {
    const rate = Number(cfg.miles.rate) || 0.12;
    const deadline = addDays(bookDate, 31);
    let have = Number(balance) || 0;
    const steps = [{ date: bookDate, have }];
    for (const c of rentCredits(bookDate, addDays(deadline, -2), cfg, paymentsSoFar)) { have += c.miles; steps.push({ date: c.date, have }); }
    const needed = amount > 0 ? Math.ceil(amount / rate) : 0;
    const ok = (x) => x.have >= 1000 && (!needed || x.have >= needed);
    const when = steps.find(ok);
    return { deadline, rate, needed, coverNow: Math.floor(steps[0].have * rate), coverBy: Math.floor(have * rate),
      now: ok(steps[0]), claimFrom: when ? when.date : null };
  }
  const countLabel = (n) => Math.round(n).toLocaleString("en-US");
  // "7,500 miles", "40 points", "HK$0.50 of the balance", "$300 RewardCash", "Coffee coupon (HK$30)".
  function runLabel(row, x) {
    if (x.voucher) return x.voucher + (x.value ? " (" + hkd(x.value) + ")" : "");
    if (row.unit === "HK$") return (x.all ? "the balance, " : "") + hkd(x.amount, 2) + (x.all ? "" : " of the balance");
    if (row.unit === "RC") return "$" + countLabel(x.amount) + " RewardCash";
    return countLabel(x.amount) + " " + (row.word || (row.kind === "miles" ? "miles" : "points"));
  }
  const runVerb = (row, x) => (x.voucher ? " ends " : (row.unit === "HK$" || row.unit === "RC" || x.amount === 1 ? " expires " : " expire "));
  // What runs out within `horizon` days. Under HK$5 is only information. "Got it" on an alert sets the balance's
  // `seenUntil` to that date: what runs out by then stays quiet, anything later alerts again.
  function pointsAlerts(rows, horizon) {
    const out = [];
    for (const r of rows || []) {
      for (const x of r.runs) {
        if (x.daysLeft > (horizon || 30) || (r.seen && x.on <= r.seen)) continue;
        const small = x.value != null && x.value < 5;
        const verb = runVerb(r, x);
        out.push({ level: small ? "info" : (x.daysLeft <= 7 ? "bad" : "warn"), kind: "points", id: r.id, owner: r.owner, on: x.on,
          text: r.name + ": " + runLabel(r, x) + verb + (x.daysLeft === 0 ? "today" : "on " + dayLabel(x.on)), sub: r.note });
      }
    }
    return out;
  }

  /* ---------- promotions (Hang Seng: checked December 2026; HSBC: 1 January 2027) ---------- */
  // An offer applies to the places that carry its `id` (`o` in MERCHANTS) or whose name contains one of `m`.
  // `save` is what the card takes off the bill: steps of [smallest bill, HK$ off], of [smallest bill, share of it, most
  // HK$ it pays], or 0.5 for two for one. `hotel`: not on flights. The advice
  // then weighs that saving, so the card is picked for it (offerOn). `plastic`: only the card itself gets it, not a phone.
  // `title` lists the offer and its places on the first screen (offerList). `n` names an offer with an end date in the
  // list of what ends soon (endsSoon); the title does when there is no `n`.
  const TWO_FOR_ONE = "Buy 1 get 1 free at hotels", BOOK = " Book from the offer's page in the Hang Seng app and pay with the Travel+.";
  const tgg = (min, off) => ({ id: "tgg" + off, n: "Taste Gourmet restaurants", card: "hs", plastic: 1, save: [[min, off]], title: hkd(off) + " off from " + hkd(min) + ", plastic card only",
    text: hkd(off) + " off a bill of " + hkd(min) + " or more, any day. Pay the whole bill with the plastic Travel+: Google Pay and Apple Pay don't count. The monthly quota is limited, so ask before ordering. New members of the TGG app get 100 points, once.",
    moreNote: "Not on public holidays, Chinese New Year's Eve or Valentine's Day.", until: "2027-04-30" });
  const PROMOS = [
    { id: "b1g1_garden", card: "hs", save: 0.5, title: TWO_FOR_ONE, text: "Buy 1 get 1 free on the lunch buffet." + BOOK, until: "2027-02-28" },
    { id: "b1g1_brasserie", card: "hs", save: 0.5, title: TWO_FOR_ONE, text: "Buy 1 get 1 free on the weekend brunch (Vive le Brunch)." + BOOK, until: "2027-02-28" },
    { id: "b1g1_cakes", card: "hs", save: 0.5, title: TWO_FOR_ONE, text: "Buy 1 get 1 free on pastries, with the Travel+.", until: "2027-02-28" },
    { id: "b1g1_lighthouse", card: "hs", save: 0.5, title: TWO_FOR_ONE, text: "Buy 1 get 1 free on the weekend, public holiday and festive buffets, lunch and dinner, with a glass of sparkling tea or house wine." + BOOK, until: "2027-02-28" },
    { id: "b1g1_lagoon", card: "hs", save: 0.5, title: TWO_FOR_ONE, text: "Buy 1 get 1 free on the lunch and dinner buffets on weekends, public holidays and festive days." + BOOK, until: "2027-02-28" },
    { id: "b1g1_pierside", card: "hs", save: 0.5, title: TWO_FOR_ONE, text: "Buy 1 get 1 free on the semi-buffet lunch and dinner, and at happy hour on house wine and a selected drink." + BOOK, until: "2027-02-28" },
    { id: "b1g1_pacific", card: "hs", save: 0.5, title: TWO_FOR_ONE, text: "Buy 1 get 1 free on the Winter Celebration dinner buffet." + BOOK, until: "2027-02-28" },
    // Taste Gourmet Group (hangseng.com/cms/emkt/pmo/grp04/p97/eng/index.html).
    tgg(800, 80), tgg(550, 65), tgg(300, 35),
    // Trip.com codes (hangseng.com/cms/emkt/pmo/grp04/p81/eng/index.html).
    // Tax bills (hangseng.com/cms/emkt/pmo/grp05/p65/eng/index.html): each registered card's holder, by the total of tax
    // paid until 31 Mar 2027, the $50 for a first tax payment there included. `later`: credited, not taken off the bill.
    { id: "tax", n: "Hang Seng tax payment rewards", card: "hs", lead: 1, later: "+FUN Dollars", save: [[10000, 80], [50000, 200], [100000, 300], [200000, 400], [300000, 750]],
      title: "Tax bills: $80 +FUN Dollars from HK$10,000", text: "Tax bills of HK$10,000 or more in all: pay them in full with the Travel+ in the Hang Seng app (Online Bill Payment). $80 +FUN Dollars, $200 from HK$50,000 ($300 if paid by 10 January), once HK$5,000 has been spent on the card since it was registered. Last year's terms let one card pay both your bills. Skip the instalments: they carry a monthly fee.", until: "2027-03-31" },
    { id: "trip180", n: "Trip.com codes (HK$180 off)", card: "hs", save: [[2000, 180]], title: "HK$180 off from HK$2,000", text: "HK$180 off a hotel, or a flight to or from Hong Kong, of HK$2,000 or more before taxes. Codes: HASEHOTEL180W, HASEFLIGHT180W (flight + hotel: HK$200 with HASEBUNDLE200W). Pay with the Travel+ itself, not Google Pay or Apple Pay, and without Trip Coins. HeyMax may not pay its miles on a booking made with a bank code. The weekly quota renews on Wednesdays at 00:00, Hong Kong time.", until: "2027-01-05" },
    { m: ["mainland china", "thailand china", "shenzhen", "深圳", "nanshan", "macau", "wechat"], n: "WeChat Pay HK vouchers", card: "hs", text: "WeChat Pay HK with the Travel+ linked in it: HK$20 off a payment of HK$200 or more (first time the card is linked), and a HK$10 voucher for a mainland or Macau payment of HK$150 or more (one a day, 5 in all). In Nanshan, Shenzhen: a HK$10 voucher a day, released at 10:00 and 16:00, for payments of HK$100 or more.", until: "2027-02-28" },
    { m: ["mcdonald"], n: "McDonald's", card: "red", text: "McDonald's: a single payment of HK$30 or more on the Red earns Reward+ stamps, up to $30 RewardCash a month.", until: "" },
    // HSBC's offers (redhotoffers.hsbc.com.hk, read on 1 January 2027): any HSBC credit card gets them, `card` is the one
    // that pays most there. Broadway counts purchases of HK$500 or more, each card on its own, once registered.
    { id: "cathay800", n: "Cathay Pacific code (HK$800 off)", card: "red", save: [[10000, 800]], title: "HK$800 off from HK$10,000",
      text: "HK$800 off a booking of HK$10,000 or more on cathaypacific.com with the code HSBC800, paid with an HSBC card. Only the first 950 bookings of each month get it.", from: "2027-01-01", until: "2027-12-31" },
    { id: "triphotel", n: "Trip.com hotel codes (HSBC)", card: "red", hotel: 1, save: [[1000, 250], [2500, 300]], title: "HK$250 off a hotel from HK$1,000, HK$300 from HK$2,500",
      text: "Hotels only, paid with an HSBC card: HK$250 off from HK$1,000 before taxes (code HSBC250H), HK$300 off from HK$2,500 (HSBC300H), for stays until 31 August. New codes come out on Tuesdays at 10:00 until 2 February, and the HK$250 ones are few (200 a week). HeyMax may not pay its miles on a booking with a code.", from: "2027-01-05", until: "2027-02-12" },
    { id: "broadway", n: "Broadway rewards (HSBC)", card: "easy", later: "RewardCash", save: [[3500, 0.03, 120], [6000, 0.04, 400], [10000, 0.06, 900]], title: "Up to 6% extra RewardCash from HK$3,500",
      text: "Register in the HSBC Reward+ app before you buy. Broadway purchases of HK$500 or more then earn extra RewardCash: 3% from HK$3,500 in all (at most $120), 4% from HK$6,000 (at most $400), 6% from HK$10,000 (at most $900).", from: "2027-01-01", until: "2027-02-28" },
    { m: ["klook", "airport express"], n: "Klook codes (HSBC)", card: "red", text: "Klook with an HSBC card, each code once: 20% off the Airport Express, up to HK$100 (HSBC27AEL), HK$120 off a car rental of HK$1,000 or more (HSBC27CAR), HK$40 off an airport transfer of HK$300 or more (HSBC27PT). They open at noon on the 1st and only work in the first week of the month.", from: "2027-01-01", until: "2027-12-31" },
    { m: ["hk express"], n: "HK Express code (15% off)", card: "red", text: "HK Express with an HSBC card: up to 15% off selected flights with the code HSBC2701, booked on 8, 9 or 10 January.", until: "2027-01-10" },
    { m: ["hk express"], n: "HK Express monthly code (HSBC)", card: "red", text: "HK Express with an HSBC card: the code HSBCUO27 opens a sale on selected flights on the second Friday of each month.", from: "2027-02-01", until: "2027-12-31" },
    { m: ["hk express"], card: "red", text: "HK Express flights: buy in-flight food for HK$30 or more with the physical Red card and get a free drink.", until: "" },
    { m: ["trip.com", "tripcom"], n: "Trip.com 5% off", card: "hs", text: "Trip.com with the Hang Seng Travel+: 5% off hotels and 1.5% off flights.", until: "2026-12-31" },
    { m: ["expedia", "hotels.com"], n: "Expedia and Hotels.com", card: "hs", text: "Expedia and Hotels.com with the Hang Seng Travel+: up to 8% off hotels with the card's promo code.", until: "2026-12-31" },
    { m: ["starbucks"], n: "Starbucks at the airport", card: "hs", text: "Starbucks at Hong Kong airport: drink and food combo for HK$10 with the physical Travel+ card.", until: "2026-12-31" },
    { m: ["parknshop", "watsons", "fortress"], card: "easy", text: "MoneyBack member days: up to 8% off at PARKnSHOP and Watsons, 5% at Fortress, above a minimum spend.", until: "" },
    // Tips are facts about paying there, not offers.
    { m: ["taobao", "tmall"], tip: 1, text: "Paying from the AlipayHK balance or a linked bank account costs 1% instead of 1.5%, but earns no card rewards.", until: "" },
    // AlipayHK's cross-border payments reach the card in HK$ from a Hong Kong merchant (AlipayHK*NUCC on the statement).
    { m: ["mainland china", "thailand china", "shenzhen", "深圳"], tip: 1, text: "In mainland China, pay through AlipayHK with a card linked in it: the card is charged in HK$, so no 1.95% foreign-currency fee. Link any card but the Red, which earns nothing on AlipayHK.", until: "" },
  ];

  /* ---------- configuration ---------- */
  const DEFAULT_CONFIG = {
    cards: {
      easy_a: { status: "active" },
      easy_b: { status: "active" },
      red_a: { status: "active", since: "2026-10-12" },
      red_b: { status: "active", since: "2026-10-12" },
      citi: { status: "pending", approvedOn: "", suppCard: false },
      hs_a: { status: "planned", issuedOn: "", funRegistered: false, suppCard: false },
      // suppCard: the other person pays with it too, from their phone wallet (hs_a in B's phone, hs_b in A's), from
      // `suppFrom` when it is set ("YYYY-MM-DD").
      hs_b: { status: "planned", issuedOn: "", funRegistered: false, suppCard: false },
      citiplus: { status: "active" },
    },
    redHot: { a: { cat: "home", since: "2026-10-12" }, b: { cat: "home", since: "2026-10-12" } },
    // HSBC asks everyone to register again each year, even to keep the same category (for 2027: 23 Nov to 6 Dec 2026,
    // done). Move this date only once both have registered for the next year.
    redHotEnd: "2027-12-31",
    moneybackVip: { a: false, b: false },
    travelPlus: { promoEnd: "2027-06-30", monthTarget: 6000, extraCap: 500, monthMode: true },
    // Hang Seng Winter Spending Rewards (see HS_WINTER): each card's registration day, "" when not registered.
    // `lead`: the Travel+ whose month is filled first (one full month pays more than two half-filled ones).
    // `bank` (private settings only): the period total shown in the Hang Seng app on a given day,
    // { hs_a: { on: "YYYY-MM-DD", total } }.
    hsWinter: { end: "2027-02-28", regOn: { hs_a: "2026-12-06", hs_b: "2026-12-07" }, lead: "hs_a", bank: {} },
    welcome: {
      citi: { target: 4000, days: 30, reward: "25,000 Max Miles (MoneyHero)", activateBy: "2026-11-30" },
      // spend: "all" (eligible retail spending) or "dining" (the Dining Welcome Offer: HK$8,000 at restaurants,
      // $1,200 +FUN Dollars for a new customer). The offer chosen lives in the private settings.
      hs_a: { target: 5000, days: 60, reward: "$700 +FUN Dollars", spend: "all" },
      hs_b: { target: 5000, days: 60, reward: "$700 +FUN Dollars", spend: "all" },
    },
    // Everyday spending in HK$ a day, per person: what a bonus can count on for the days still to come.
    dailySpend: 200,
    // Each person's phone wallet, for the "default card" line ("" = generic wording).
    wallets: { a: "", b: "" },
    // HSBC Travel Guru level per person: "", "go", "ging" or "guru". The offer runs until travelGuruEnd.
    travelGuru: { a: "", b: "" }, travelGuruEnd: "2026-12-31",
    miles: { rate: 0.12, base: 0, pending: 0 },
    // Rently collects the FPS on the 12th and pays the landlord on the 16th.
    // The rent amount itself lives only in the private settings (config/main), never in these public files.
    rently: { promoPayments: 12, promoMiles: 8400, standardMiles: 5250, dueDay: 16, payDay: 12, amount: 0, creditDays: 3 },
  };

  function isObj(x) { return x && typeof x === "object" && !Array.isArray(x); }
  function deepMerge(base, over) {
    if (!isObj(over)) return JSON.parse(JSON.stringify(base));
    const out = {};
    for (const k of new Set([...Object.keys(base), ...Object.keys(over)])) {
      if (isObj(base[k]) && isObj(over[k])) out[k] = deepMerge(base[k], over[k]);
      else if (over[k] !== undefined) out[k] = JSON.parse(JSON.stringify(over[k]));
      else out[k] = JSON.parse(JSON.stringify(base[k]));
    }
    return out;
  }
  const mergeConfig = (dbCfg) => deepMerge(DEFAULT_CONFIG, dbCfg || {});

  /* ---------- availability ---------- */
  function cardActive(id, cfg, date) {
    if (id === "cash" || id === "fps") return true;
    const c = cfg.cards[id];
    if (!c || c.status !== "active") return false;
    const from = c.since || c.approvedOn || c.issuedOn || "";
    return !from || !date || from <= date;
  }
  function holds(id, payer, cfg, date) {
    const def = CARDS[id];
    if (!def) return false;
    if (def.kind === "cash" || def.kind === "fps") return true;
    if (def.holder === payer) return true;
    const c = cfg.cards[id];
    return def.supp === payer && !!(c && c.suppCard) && !(c.suppFrom && date && date < c.suppFrom);
  }
  const usableBy = (id, payer, cfg, date) => holds(id, payer, cfg, date) && cardActive(id, cfg, date);

  /* ---------- merchant matching ---------- */
  function norm(s) {
    return String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
      .replace(/[’'`]/g, "").replace(/[^a-z0-9&.@぀-ヿ㐀-鿿가-힯]+/g, " ").trim();
  }
  const CJK = /[぀-ヿ㐀-鿿가-힯]/;
  function scoreAlias(q, a) {
    if (!q || !a) return 0;
    if (q === a) return 100 + a.length;
    if (CJK.test(a) && q.includes(a)) return 70 + a.length * 3;
    if ((" " + q + " ").includes(" " + a + " ")) return 80 + a.length;
    if (a.length >= 3 && q.length >= 2 && a.startsWith(q)) return 60 + q.length;
    if (a.length >= 5 && q.includes(a)) return 50 + a.length;
    if (q.length >= 3 && a.includes(q)) return 30 + q.length;
    return 0;
  }
  // `learned` = merchants saved in the shared store (from Claude or from a correction): they win ties.
  function matchMerchants(query, learned) {
    const q = norm(query);
    if (!q) return [];
    const pool = [];
    for (const m of learned || []) pool.push({ name: m.name, aliases: [m.name].concat(m.aliases || []), cat: m.category, flags: m.flags || {}, source: m.source || "saved", bonus: 5 });
    for (const m of MERCHANTS) pool.push({ name: m.n, aliases: m.a, cat: m.c, flags: m.f || {}, source: "list", bonus: 0 });
    const seen = new Set();
    const hits = [];
    for (const m of pool) {
      if (!CATS[m.cat]) continue;
      let best = 0;
      for (const a of m.aliases) best = Math.max(best, scoreAlias(q, norm(a)));
      // "AlipayHK*Taobao" is a purchase at Taobao, not a top-up: wallet names lose to the merchant named with them.
      if (best && CATS[m.cat].topup && q.includes(" ") && !/top ?up|增值|充值/.test(q)) best -= 15;
      if (best > 0 && !seen.has(norm(m.name))) {
        seen.add(norm(m.name));
        hits.push({ name: m.name, cat: m.cat, flags: m.flags, source: m.source, score: best + m.bonus });
      }
    }
    return hits.sort((x, y) => y.score - x.score).slice(0, 6);
  }
  const offersAt = (m) => [].concat(m.o || []);
  let offerIdx = null;
  const offerPlace = (q) => {
    if (!offerIdx) {
      offerIdx = new Map();
      for (const m of MERCHANTS) if (m.o) for (const a of [m.n].concat(m.a)) offerIdx.set(norm(a), m);
    }
    return offerIdx.get(q) || null;
  };
  function promosFor(name, cardId, extra) {
    let q = norm(name);
    if (!q) return [];
    const place = offerPlace(q);
    // A chain's store brands (`g` in MERCHANTS) get the chain's offers too.
    const brand = MERCHANTS.find((m) => m.g && norm(m.n) === q);
    if (brand) q += " " + norm(brand.g);
    const kind = CARDS[cardId] ? CARDS[cardId].kind : "";
    const here = (p) => !!(place && p.id && offersAt(place).includes(p.id));
    return PROMOS.concat(extra || []).filter((p) => here(p) || (p.m || []).some((k) => q.includes(norm(k))))
      .map((p) => Object.assign({}, p, { onPick: p.card === kind }, here(p) && place.more ? { more: place.more + (p.moreNote && !place.treat ? " " + p.moreNote : "") } : {}));
  }
  // What an offer takes off this bill when it is paid with this card, as a fraction of it (`rate`) and in HK$ (`off`,
  // 0 for two for one). Without an amount the first step counts as met: the answer then says the minimum (`min`).
  // `lead` offers count one card's own total and spending: only the lead Travel+ gets them.
  function offerOn(place, cardId, payer, date, amt, cfg, flags) {
    const def = CARDS[cardId];
    if (!place || !def) return null;
    let best = null;
    for (const p of promosFor(place, cardId)) {
      if (!p.save || !p.onPick || (p.from && date < p.from) || (p.until && date > p.until) || (p.plastic && def.holder !== payer) || (p.hotel && flags && flags.flight) || (p.lead && cfg && cfg.hsWinter.lead !== cardId)) continue;
      let min = 0, off = 0, rate = p.save;
      if (Array.isArray(p.save)) {
        const step = amt > 0 ? p.save.filter((x) => amt >= x[0]).pop() : p.save[0];
        if (!step) continue;
        min = step[0]; off = step[2] ? Math.min(step[2], step[1] * (amt || min)) : step[1]; rate = off / (amt || min);
      }
      if (!best || rate > best.rate) best = { rate, off, min, plastic: !!p.plastic, later: p.later || "" };
    }
    return best;
  }
  // The offers with a `title` this person can use on that day, one line per title, with their places.
  function offerList(payer, date, cfg) {
    const out = [];
    for (const p of PROMOS) {
      if (!p.title || (p.from && date < p.from) || (p.until && date > p.until)) continue;
      if (!Object.keys(CARDS).some((id) => CARDS[id].kind === p.card && (p.plastic ? CARDS[id].holder === payer && cardActive(id, cfg, date) : usableBy(id, payer, cfg, date)))) continue;
      const names = MERCHANTS.filter((m) => offersAt(m).includes(p.id)).map((m) => m.n);
      const row = out.find((x) => x.title === p.title && x.until === p.until);
      if (row) row.names.push(...names); else out.push({ title: p.title, until: p.until, names });
    }
    return out;
  }

  /* ---------- rates ---------- */
  function redHotApplies(person, cat, cfg, date) {
    const r = cfg.redHot && cfg.redHot[person];
    if (!r || !r.cat) return false;
    if (r.since && date && date < r.since) return false;
    if (cfg.redHotEnd && date && date > cfg.redHotEnd) return false;
    if (r.cat === "home") return cat.redhot === "home";
    if (r.cat === "shopping") return cat.redhot === "shopping";
    if (r.cat === "dining") return !!cat.dining && !cat.hotel;
    if (r.cat === "overseas") return !!cat.fx;
    return false;
  }
  function hsBonus(cat) {
    if (cat.abroad === "asia7") return 0.07;
    if (cat.abroad) return 0.05;
    if (cat.dining && !cat.hotel && !cat.online) return 0.05;
    return 0;
  }
  // HSBC Travel Guru (members only; enrolment is closed): extra RewardCash on foreign-currency spending in shops
  // abroad with HSBC cards, once HK$8,000 of it is spent within 3 consecutive calendar months; capped per year.
  // The page counts the extra for members, as a target to reach, and shows how far along it is.
  const TRAVEL_GURU = { go: { label: "GO", rate: 0.03, cap: 500 }, ging: { label: "GING", rate: 0.04, cap: 1200 }, guru: { label: "GURU", rate: 0.06, cap: 2200 } };
  const tgEligible = (cat) => !!(cat && cat.group === "abroad" && cat.inPerson && cat.fx);
  // Reviewing past spending (`fin`: how everything ended), the extra counts only if a run of 3 months around that day
  // did reach HK$8,000: nobody is blamed for an extra that never came, nor shown it as earned.
  function travelGuru(p, cat, cfg, st, date, amt, fin) {
    const lvl = cfg.travelGuru && TRAVEL_GURU[cfg.travelGuru[p]];
    if (!lvl || !tgEligible(cat) || (cfg.travelGuruEnd && date > cfg.travelGuruEnd)) return null;
    if (fin) {
      const next = addMonth(date), runs = [date, next, addMonth(next)];
      if (!runs.some((d) => fin.tgSpent(p, d) >= 8000)) return null;
    }
    const left = Math.max(0, lvl.cap - st.tgExtra(p, yr(date)));
    const rate = amt ? Math.min(lvl.rate * amt, left) / amt : (left > 0 ? lvl.rate : 0);
    const spent = st.tgSpent(p, date);
    const why = "Travel Guru " + lvl.label + ": " + pct(lvl.rate) + " extra" + (left > 0 ? "" : " (yearly cap reached)") +
      (spent >= 8000 ? "" : ", once HSBC cards reach " + hkd(8000) + " in shops abroad within 3 months (" + hkd(spent) + " so far)");
    return { rate, why };
  }
  function blend(hi, lo, capLeft, amt) {
    if (!amt) return capLeft > 0 ? hi : lo;
    const inCap = Math.min(Math.max(capLeft, 0), amt);
    return (inCap * hi + (amt - inCap) * lo) / amt;
  }
  const welcomeEligible = (catId) => { const c = CATS[catId]; return !!c && !(c.topup || c.bill || c.rent || c.telecom || c.wallet); };
  // Hang Seng's Dining Welcome Offer counts restaurants only: not those inside hotels (nor department stores, clubs,
  // banquets and private rooms, which the page cannot tell apart), nothing online, nothing through AlipayHK, WeChat
  // Pay or PayMe. Its terms do not say whether restaurants abroad count, so only Hong Kong ones are counted.
  const DINING_HS = { target: 8000, days: 60, reward: "$1,200 +FUN Dollars", spend: "dining" };
  const diningWelcome = (catId) => { const c = CATS[catId]; return welcomeEligible(catId) && !!c.dining && !c.hotel && !c.online && c.group === "hk"; };
  const welcomeCounts = (w, catId) => (w.spend === "dining" ? diningWelcome(catId) : welcomeEligible(catId));
  // Can a Travel+ goal still be met by `end` with `left` HK$ to go? Counted at everyday spending: cfg.dailySpend a day
  // for each person whose Travel+ it is (hsFor; their other one only takes over once that card's Winter month is full,
  // so nobody's spending counts twice). "yes": the days still to come are enough. "maybe": only if purchases not
  // recorded yet already cover part of it. "no": not even then. Purchases are imported a week or two late, so a low total
  // says nothing about the days after the last one imported (st.importedTo). The partner's page has no spending at all:
  // there a goal stays possible all period long. `since`: the day before the period starts. `short`: what those missing
  // purchases must already add up to.
  function reach(cardId, left, since, end, date, st, cfg) {
    const c = cfg.cards[cardId] || {}, perDay = Number(cfg.dailySpend) || 200;
    const full = (id) => { const u = st.hsWinter(id, ym(date)); return u.spend >= HS_WINTER.tiers[1][0] && u.dinOn >= HS_WINTER.dinOn[0]; };
    const spendable = (from) => ["a", "b"].reduce((sum, p) => {
      const main = hsFor(p, cfg, end);
      if (!usableBy(cardId, p, cfg, end) || (main !== cardId && !full(main))) return sum;
      const start = CARDS[cardId].holder !== p && c.suppFrom ? addDays(c.suppFrom, -1) : "";
      return sum + Math.max(0, dnum(end) - dnum(start > from ? start : from)) * perDay;
    }, 0);
    const ahead = spendable(date);
    if (left <= ahead) return { ok: "yes", short: 0 };
    const known = (st.importedTo && st.importedTo[cardId]) || "", last = known > since ? known : since;
    return { ok: left <= spendable(last < date ? last : date) ? "maybe" : "no", short: left - ahead };
  }
  // Hang Seng Winter Spending Rewards (registered principal cards, until 28 Feb 2027): single bills of HK$500 or more
  // count from the registration day. Each calendar month, HK$6,000 pays $100 +FUN Dollars and HK$12,000 $400;
  // HK$6,000 of local dining or online in that month adds $200 (at most $600 a month); HK$60,000 over the whole period
  // adds $800. Terms read on 13 Dec 2026: hotel spending counts, but restaurants inside hotels are not local dining, and
  // split transactions are excluded. Top-ups, bills, rent and e-wallets are left out, as for the welcome offers.
  const HS_WINTER = { minTxn: 500, tiers: [[6000, 100], [12000, 400]], dinOn: [6000, 200], monthCap: 600, total: [60000, 800] };
  const hswDinOn = (cat) => (!!cat.dining && !cat.hotel && cat.group === "hk") || !!cat.online;
  // What one bill on a registered Travel+ adds to the Winter promo, in HK$. `exact` (the review of past spending) counts
  // only the rewards the bill unlocks outright. The advice also gives a bill its share of a goal the month can still
  // meet (see reach): $100 spread over the first HK$6,000, $200 over the first HK$6,000 of local dining or online, $300
  // over the second HK$6,000 once the bill takes the month to HK$9,000, and $800 over HK$60,000 once the bill takes the
  // total to HK$45,000 (not on the partner's page, which can't see the total). A bill that unlocks a reward outright
  // counts that whole reward when it is more than its share. Also returned, for the advice's notes: `unsure`, the part of
  // the value that rests on purchases not recorded yet, with `need`, what the card must already have this month for it;
  // `lost`, the shares left out because their goal is out of reach, with `left`, what that goal still needs.
  function hsWinterValue(cardId, catId, ctx) {
    const hw = ctx.cfg.hsWinter, reg = hw && hw.regOn && hw.regOn[cardId];
    const date = ctx.date, amt = ctx.amount > 0 ? Number(ctx.amount) : 0;
    if (!reg || date < reg || date > hw.end || !welcomeEligible(catId)) return null;
    const W = HS_WINTER, [t1, r1] = W.tiers[0], [t2, r2] = W.tiers[1], [d1, rd] = W.dinOn, [T, RT] = W.total;
    if (!amt) return { value: 0, why: "Winter promo: a bill of " + hkd(W.minTxn) + " or more also counts (type the amount)" };
    if (amt < W.minTxn) return { value: 0, why: "Winter promo: only bills of " + hkd(W.minTxn) + " or more count" };
    const din = hswDinOn(CATS[catId]);
    // Reviewing a past bill: against how the card's month ended (without this bill when it is on this card).
    const h = ctx.hind, own = h && h.card === cardId, u = (h ? h.st : ctx.st).hsWinter(cardId, ym(date));
    const s0 = own ? u.spend - amt : u.spend, e0 = own && din ? u.dinOn - amt : u.dinOn, T0 = own ? u.total - amt : u.total;
    const s1 = s0 + amt, e1 = din ? e0 + amt : e0, T1 = T0 + amt;
    const tier = (s) => (s >= t2 ? r2 : s >= t1 ? r1 : 0);
    const dinR = (s, e) => (s >= t1 && e >= d1 ? rd : 0);
    const share = (lo, hi, a, b) => Math.max(0, Math.min(hi, b) - Math.max(lo, a)); // the part of [a, b) inside [lo, hi)
    let vTier = tier(s1) - tier(s0), vDin = dinR(s1, e1) - dinR(s0, e0), vTot = (T1 >= T ? RT : 0) - (T0 >= T ? RT : 0);
    const seen = ctx.st.spendKnown !== false;
    const end = monthEnd(date) < hw.end ? monthEnd(date) : hw.end;
    let unsure = 0, need = 0, lost = 0, left = 0;
    if (!ctx.exact && !h) {
      const before = addDays(ym(date) + "-01", -1), since = reg > before ? addDays(reg, -1) : before;
      const goal = (v, togo, from, to) => {
        if (!(v > 0)) return 0;
        const r = reach(cardId, togo, from, to, date, ctx.st, ctx.cfg), monthly = to === end && from === since;
        if (r.ok === "maybe") unsure += v;
        // The notes speak of the month only: the whole-period goal just counts or doesn't.
        if (r.ok === "maybe" && monthly) need = need ? Math.min(need, s0 + r.short) : s0 + r.short;
        if (r.ok === "no" && monthly) { lost += v; left = left ? Math.min(left, togo) : togo; }
        return r.ok === "no" ? 0 : v;
      };
      let spread = goal(share(0, t1, s0, s1) * r1 / t1, t1 - s1, since, end);
      if (s1 >= (t1 + t2) / 2) spread += goal(share(t1, t2, s0, s1) * (r2 - r1) / (t2 - t1), t2 - s1, since, end);
      vTier = Math.max(vTier, spread);
      if (din) vDin = Math.max(vDin, goal(share(0, d1, e0, e1) * rd / d1, Math.max(d1 - e1, t1 - s1), since, end));
      if (seen && T1 >= T * 0.75) {
        const b = hw.bank && hw.bank[cardId];
        vTot = Math.max(vTot, goal(share(0, T, T0, T1) * RT / T, T - T1, b && b.on > reg ? b.on : addDays(reg, -1), hw.end));
      }
    }
    const value = vTier + vDin + vTot;
    const month = s0 >= t2 && dinR(s0, e0) ? "this month's $" + W.monthCap + " already earned" :
      !seen ? "if this card's bills of " + hkd(W.minTxn) + " or more reach " + hkd(t1) + " this month" :
      "this card's month " + hkd(s0) + " → " + hkd(s1) + (din ? ", local dining or online " + hkd(e0) + " → " + hkd(e1) : "");
    const why = value >= 1 ? "about " + hkd(value) + " in +FUN Dollars (" + month + ")" :
      lost >= 1 ? hkd(left) + " more by " + dayLabel(end) + " is out of reach, so nothing for this bill" : month;
    return { value, why: "Winter promo: " + why, unsure: Math.min(unsure, value), need, lost, left, spent: s0, end };
  }
  // This card's month still has a reward to earn from a bill of this kind, and can still get there.
  function hsWinterOpen(cardId, catId, date, st, cfg, amt) {
    const hw = cfg.hsWinter, reg = hw && hw.regOn && hw.regOn[cardId];
    if (!reg || date < reg || date > hw.end || !cardActive(cardId, cfg, date) || !welcomeEligible(catId)) return false;
    const u = st.hsWinter(cardId, ym(date)), [t1] = HS_WINTER.tiers[0], [t2] = HS_WINTER.tiers[1], [d1] = HS_WINTER.dinOn;
    const end = monthEnd(date) < hw.end ? monthEnd(date) : hw.end, bill = amt || HS_WINTER.minTxn;
    const can = (togo) => reach(cardId, togo - bill, addDays(ym(date) + "-01", -1), end, date, st, cfg).ok !== "no";
    return (u.spend < t2 && can((u.spend < t1 ? t1 : t2) - u.spend)) ||
      (hswDinOn(CATS[catId]) && u.dinOn < d1 && can(Math.max(d1 - u.dinOn, t1 - u.spend)));
  }
  // The period total read in the Hang Seng app replaces a lower one here (bills not recorded yet); later bills add to it.
  // Applied once per card, at the first bill after that day or at the end of the list.
  function hsWinterBank(st, cfg, cardId, date) {
    const b = cfg.hsWinter && cfg.hsWinter.bank && cfg.hsWinter.bank[cardId];
    if (!b || !(b.total > 0) || (date && date <= b.on)) return;
    const w = st.hsw[cardId] || (st.hsw[cardId] = { months: {}, total: 0 });
    if (w.bank) return;
    w.bank = b.on;
    w.total = Math.max(w.total, Number(b.total));
  }
  // The partner's page has no spending: the Winter months already maxed out are marked at build time (site.json).
  // Such a month had HK$12,000+ on the card, so its Travel+ month (HK$6,000 for the 5%) is reached too.
  function markWinterDone(st, done) {
    for (const card of Object.keys(done || {})) for (const m of done[card] || []) {
      const w = st.hsw[card] || (st.hsw[card] = { months: {}, total: 0 });
      w.months[m] = { spend: HS_WINTER.tiers[1][0], dinOn: HS_WINTER.dinOn[0] };
      const h = st.hsm[card] || (st.hsm[card] = {}), cur = h[m] || { spend: 0, extra: 0 };
      h[m] = { spend: Math.max(cur.spend, HS_WINTER.tiers[1][0]), extra: cur.extra };
    }
  }
  // The Travel+ a person pays with: their own once active, else the other one if it is in their phone wallet. While the
  // Winter promo runs, its lead card comes before their own when it is in their phone: the HK$6,000 month of the 5% then
  // fills on the same card as the promo's.
  function hsFor(payer, cfg, date) {
    const own = payer === "a" ? "hs_a" : "hs_b", other = payer === "a" ? "hs_b" : "hs_a";
    const hw = cfg.hsWinter, reg = (hw && hw.lead === other && hw.regOn && hw.regOn[other]) || "";
    if (reg && date >= reg && date <= hw.end && usableBy(other, payer, cfg, date)) return other;
    return !usableBy(own, payer, cfg, date) && usableBy(other, payer, cfg, date) ? other : own;
  }

  // One card's value for one purchase: rebate and fees as fractions of the amount, plus the reason in words.
  function rateFor(cardId, catId, ctx) {
    const cat = CATS[catId];
    const def = CARDS[cardId];
    const cfg = ctx.cfg, st = ctx.st, date = ctx.date;
    const amt = ctx.amount > 0 ? Number(ctx.amount) : 0;
    const flags = ctx.flags || {};
    const fin = ctx.fin || (ctx.hind && ctx.hind.st) || null; // reviewing past spending: how everything ended
    let rebate = 0, fee = 0, cap = null, winter = null;
    const why = [];
    const feeFor = (feeOnCbf) => (cat.fx ? 0.0195 : (cat.cbf ? feeOnCbf : 0));
    switch (def.kind) {
      case "red": {
        const u = st.redUse(cardId, ym(date));
        if (cat.ew) { why.push("Red earns nothing on e-wallet top-ups"); }
        else if (cat.wallet) { why.push("Red earns nothing on purchases paid through AlipayHK, WeChat Pay or PayMe"); }
        else if (cat.ird) { why.push("HSBC gives no RewardCash on tax bills"); }
        else if (cat.bill || cat.rent || catId === "octopus" || cat.telecom) { rebate = 0.004; why.push("Bills and top-ups earn the basic 0.4% on Red"); }
        else if (cat.red8) {
          const left = Math.max(0, 1250 - u.red8);
          cap = { name: "8% partner cap", left, of: 1250 };
          rebate = blend(0.08, 0.004, left, amt);
          why.push(left > 0 ? "8% at Red partner shops, " + hkd(left) + " left at 8% this month" : "This month's 8% cap (HK$1,250) is used up: 0.4% now");
          if (amt && left > 0 && amt > left) why.push("Only " + hkd(left) + " of this earns 8%, the rest 0.4%");
        } else if (cat.online) {
          const left = Math.max(0, 10000 - u.online);
          cap = { name: "4% online cap", left, of: 10000 };
          rebate = blend(0.04, 0.004, left, amt);
          why.push(left > 0 ? "4% on online spending, " + hkd(left) + " left at 4% this month" : "This month's 4% online cap (HK$10,000) is used up: 0.4% now");
          if (amt && left > 0 && amt > left) why.push("Only " + hkd(left) + " of this earns 4%, the rest 0.4%");
        } else { rebate = 0.004; why.push("Red pays only 0.4% in shops (except its partner list)"); }
        const tg = travelGuru(def.holder, cat, cfg, st, date, amt, fin);
        if (tg) { rebate += tg.rate; why.push(tg.why); }
        fee = feeFor(0.01);
        break;
      }
      case "easy": {
        const p = def.holder;
        if (cat.ew) { why.push("No RewardCash on e-wallet top-ups"); break; }
        if (cat.ird) { why.push("HSBC gives no RewardCash on tax bills"); break; }
        rebate = 0.004;
        if (redHotApplies(p, cat, cfg, date)) {
          const left = Math.max(0, 100000 - st.redHotYtd(p, yr(date)));
          rebate += blend(0.02, 0, left, amt);
          const label = { home: "Home", shopping: "Shopping", dining: "Dining", overseas: "Overseas" }[cfg.redHot[p].cat];
          why.push("Red Hot " + label + " 5X: 2.4% RewardCash");
        } else if (cat.redhot && !(cfg.redHot[p] && cfg.redHot[p].cat)) {
          why.push((PEOPLE[p] ? PEOPLE[p] + " has not registered for" : "Not registered for") + " Red Hot Rewards yet: 0.4% only");
        }
        if (flags.moneyback) {
          const vip = cfg.moneybackVip && cfg.moneybackVip[p];
          rebate += vip ? 0.024 : 0.016;
          why.push("Plus MoneyBack points: about " + (vip ? "2.4% (VIP)" : "1.6%, or 2.4% for VIP members"));
        }
        const tg = travelGuru(p, cat, cfg, st, date, amt, fin);
        if (tg) { rebate += tg.rate; why.push(tg.why); }
        if (!why.length) why.push("Basic 0.4% RewardCash");
        fee = feeFor(0.01);
        break;
      }
      case "citi": {
        if (cat.bill || cat.rent) { why.push("Bill payments earn no cash back on Citi"); }
        else if (cat.abroad) { rebate = cat.abroad === "eea" ? 0.01 : 0.02; why.push(cat.abroad === "eea" ? "Only 1% in shops in Europe and the UK" : "2% on foreign-currency spending"); }
        else if (catId === "online_fx") { rebate = 0.02; why.push("2% on foreign-currency spending"); }
        else if (cat.dining || cat.hotel) { rebate = 0.02; why.push("2% on Hong Kong restaurants and hotels"); }
        else if (cat.wallet || cat.topup) { rebate = 0.01; why.push("1% on e-wallet payments and top-ups"); }
        else { rebate = 0.01; why.push("1% on everything else, no extra fees"); }
        fee = cat.fx ? 0.0195 : 0;
        break;
      }
      case "hs": {
        const c = cfg.cards[cardId] || {};
        if (cat.ew) { why.push("No +FUN Dollars on e-wallet top-ups"); break; }
        rebate = (cat.bill || cat.rent) ? 0 : 0.004;
        const bonus = hsBonus(cat);
        const promo = !!c.funRegistered && date <= cfg.travelPlus.promoEnd;
        const mo = st.hsMonth(cardId, ym(date));
        const now = st.spendKnown === false ? "" : " (now " + hkd(mo.spend) + ")";
        if (bonus && promo) {
          const qualified = (ctx.assumeHs && (!ctx.hsAssumed || ctx.hsAssumed === cardId)) || mo.spend >= cfg.travelPlus.monthTarget;
          if (qualified) {
            const extraLeft = Math.max(0, cfg.travelPlus.extraCap - mo.extra);
            const extraRate = bonus - 0.004;
            rebate += amt ? Math.min(extraRate * amt, extraLeft) / amt : (extraLeft > 0 ? extraRate : 0);
            why.push(pct(bonus) + " +FUN Dollars " + (cat.abroad ? "on foreign-currency shopping" : "on restaurants") +
              (mo.spend >= cfg.travelPlus.monthTarget ? "" : " once this card reaches " + hkd(cfg.travelPlus.monthTarget) + " this month" + now));
          } else {
            why.push(pct(bonus) + " only after " + hkd(cfg.travelPlus.monthTarget) + " on this card this month" + now);
          }
        } else if (bonus && !c.funRegistered) {
          why.push("Register the card for +FUN Dollars to unlock " + pct(bonus));
        } else {
          why.push("Basic 0.4% +FUN Dollars");
        }
        const wv = hsWinterValue(cardId, catId, ctx);
        if (wv) {
          if (amt && wv.value) rebate += wv.value / amt;
          why.push(wv.why);
          winter = wv;
        }
        fee = feeFor(0.01);
        break;
      }
      case "fps": {
        // Rent paid to Rently by FPS: its Max Miles (the promo amount for the first payments), at their FlyAnywhere value.
        if (!cat.rent) break;
        const r = cfg.rently || {};
        const miles = (st.rentN || 0) < (Number(r.promoPayments) || 0) ? Number(r.promoMiles) || 0 : Number(r.standardMiles) || 0;
        const value = miles * ((cfg.miles && cfg.miles.rate) || 0.12);
        const base = amt || Number(r.amount) || 0;
        rebate = base ? value / base : 0;
        why.push("Rently gives " + countLabel(miles) + " Max Miles for each rent paid by FPS (about " + hkd(value) + ")");
        break;
      }
      case "debit": { why.push("No fee when you pay from a currency balance in Global Wallet"); break; }
      case "cash": { why.push("Cash in the local currency, changed in Hong Kong at a better rate than the cards"); break; }
      default: break;
    }
    if (fee >= 0.0195) why.push("Minus 1.95% foreign-currency fee");
    else if (fee >= 0.01) why.push("Minus 1%: the bank's fee when a non-HK merchant bills HKD (\"DCC fee\" on the statement)");
    // A fee the shop adds for card payments (Taobao through AlipayHK). It applies to every card.
    if (cat.siteFee && ["easy", "red", "citi", "hs"].includes(def.kind)) {
      const f = def.kind === "hs" && cat.siteFeeHs ? cat.siteFeeHs : cat.siteFee;
      fee += f;
      why.push("Minus " + pct(f) + ": Taobao's fee when a card pays through AlipayHK");
    }
    // PayMe's fee on top-ups from non-HSBC cards; HSBC cards top up free.
    if (cat.nonHsbcFee && ["easy", "red", "citi", "hs", "debit"].includes(def.kind)) {
      if (def.kind === "easy" || def.kind === "red") why.push("Free with an HSBC card, up to HK$5,000 a month");
      else {
        fee += cat.nonHsbcFee;
        why.push("Minus " + pct(cat.nonHsbcFee) + ": PayMe's fee for non-HSBC cards, which can top up HK$1,000 a month at most");
        if (def.kind === "citi" || def.kind === "hs") why.push("Top-ups don't count toward the welcome offer");
      }
    }
    // A fee the website adds at checkout for this card's network (e.g. flight agencies charging more for Mastercard),
    // entered by the person from the payment page: flags.netFee = { mastercard: HK$, visa: HK$ }.
    const nf = flags.netFee && def.net ? Number(flags.netFee[def.net]) || 0 : 0;
    if (nf > 0 && amt > 0) {
      fee += nf / amt;
      why.push("Minus " + hkd(nf, nf % 1 ? 2 : 0) + ": the site's fee for " + (def.net === "visa" ? "Visa" : "Mastercard"));
    }
    // A lower fare for Visa (the tram): the saving counts as a rebate on what is paid.
    let fare = null;
    if (cat.visaFare) {
      const visa = def.net === "visa";
      fare = visa ? cat.visaFare : cat.fare;
      if (visa) {
        rebate += (cat.fare - cat.visaFare) / cat.visaFare;
        why.unshift("Visa fare: HK$" + cat.visaFare.toFixed(2) + " a ride instead of HK$" + cat.fare.toFixed(2));
      } else {
        why.unshift("Full fare: HK$" + cat.fare.toFixed(2) + " a ride. Only Visa cards get HK$" + (cat.fare - cat.visaFare).toFixed(0) + " off");
      }
    }
    return { id: cardId, rebate, fee, net: rebate - fee, why, cap, fare, winter };
  }

  /* ---------- running totals ---------- */
  // The three calendar months ending with `date`'s month, oldest first ("2026-08", "2026-09", "2026-10").
  function lastMonths(date, n) {
    const out = [];
    let d = ym(date) + "-01";
    for (let i = 0; i < n; i++) { out.unshift(ym(d)); d = addDays(d, -1).slice(0, 8) + "01"; }
    return out;
  }
  function newState() {
    const red = {}, hsm = {}, rh = {}, wel = {}, tgm = {}, tgx = {}, hsw = {};
    return {
      red, hsm, rh, wel, tgm, tgx, hsw,
      importedTo: {}, // per Travel+, the date of the last purchase an import brought in (see reach)
      // Hang Seng Winter Spending Rewards: a card's month (bills of HK$500+, and their local dining or online part) and total.
      hsWinter: (card, m) => {
        const a = hsw[card] || { months: {}, total: 0 }, u = a.months[m] || { spend: 0, dinOn: 0 };
        return { spend: u.spend, dinOn: u.dinOn, total: a.total };
      },
      rentN: 0, // rent payments to Rently so far
      spendKnown: true, // false on the partner's page, which has no spending
      redUse: (acct, m) => (red[acct] && red[acct][m]) || { online: 0, red8: 0 },
      hsMonth: (card, m) => (hsm[card] && hsm[card][m]) || { spend: 0, extra: 0 },
      redHotYtd: (p, y) => (rh[p] && rh[p][y]) || 0,
      welcome: (id) => wel[id] || 0,
      // Travel Guru: spending in shops abroad on HSBC cards this month and the two before; extra earned this year.
      tgSpent: (p, date) => lastMonths(date, 3).reduce((sum, m) => sum + ((tgm[p] && tgm[p][m]) || 0), 0),
      tgMonth: (p, m) => (tgm[p] && tgm[p][m]) || 0,
      tgExtra: (p, y) => (tgx[p] && tgx[p][y]) || 0,
    };
  }
  function welcomeWindows(cfg) {
    const out = [];
    const c = cfg.cards.citi;
    if (c && c.approvedOn) out.push({ id: "citi", start: c.approvedOn, end: addDays(c.approvedOn, cfg.welcome.citi.days), target: cfg.welcome.citi.target, reward: cfg.welcome.citi.reward });
    for (const id of ["hs_a", "hs_b"]) {
      const h = cfg.cards[id];
      if (h && h.issuedOn) out.push({ id, start: h.issuedOn, end: addDays(h.issuedOn, cfg.welcome[id].days), target: cfg.welcome[id].target, reward: cfg.welcome[id].reward, spend: cfg.welcome[id].spend || "all" });
    }
    return out;
  }
  function applyTxn(st, t, cfg, windows) {
    const cat = CATS[t.category];
    const def = CARDS[t.card];
    if (!cat || !def) return;
    const amt = Number(t.amount) || 0;
    const m = ym(t.date);
    if (cat.rent && def.kind === "fps") st.rentN++;
    if (def.kind === "red") {
      const a = st.red[t.card] || (st.red[t.card] = {});
      const u = a[m] || (a[m] = { online: 0, red8: 0 });
      if (cat.red8) u.red8 += amt;
      else if (cat.online) u.online += amt;
    }
    if ((def.kind === "easy" || def.kind === "red") && tgEligible(cat)) {
      const p = def.holder;
      const tm = st.tgm[p] || (st.tgm[p] = {});
      tm[m] = (tm[m] || 0) + amt;
      const lvl = cfg.travelGuru && TRAVEL_GURU[cfg.travelGuru[p]];
      if (lvl) {
        const tx = st.tgx[p] || (st.tgx[p] = {});
        tx[yr(t.date)] = Math.min(lvl.cap, (tx[yr(t.date)] || 0) + lvl.rate * amt);
      }
    }
    if (def.kind === "easy") {
      const p = def.holder;
      if (redHotApplies(p, cat, cfg, t.date)) {
        const y = yr(t.date);
        const r = st.rh[p] || (st.rh[p] = {});
        r[y] = (r[y] || 0) + amt;
      }
    }
    if (def.kind === "hs") {
      const a = st.hsm[t.card] || (st.hsm[t.card] = {});
      const u = a[m] || (a[m] = { spend: 0, extra: 0, potential: 0 });
      if (welcomeEligible(t.category)) u.spend += amt;
      // Purchases logged one by one don't count: others of the same days may be missing.
      if (t.source === "statement") st.importedTo[t.card] = t.date;
      hsWinterBank(st, cfg, t.card, t.date);
      const reg = cfg.hsWinter && cfg.hsWinter.regOn && cfg.hsWinter.regOn[t.card];
      if (reg && t.date >= reg && t.date <= cfg.hsWinter.end && amt >= HS_WINTER.minTxn && welcomeEligible(t.category)) {
        const w = st.hsw[t.card] || (st.hsw[t.card] = { months: {}, total: 0 });
        const wu = w.months[m] || (w.months[m] = { spend: 0, dinOn: 0 });
        wu.spend += amt;
        w.total += amt;
        if (hswDinOn(cat)) wu.dinOn += amt;
      }
      const b = hsBonus(cat);
      if (b && cfg.cards[t.card] && cfg.cards[t.card].funRegistered) {
        u.potential += (b - 0.004) * amt;
        u.extra = Math.min(cfg.travelPlus.extraCap, u.potential);
      }
    }
    for (const w of windows) {
      if (w.id === t.card && t.date >= w.start && t.date <= w.end && welcomeCounts(w, t.category)) st.wel[w.id] = (st.wel[w.id] || 0) + amt;
    }
  }

  /* ---------- the advice ---------- */
  function candidates(payer, catId, cfg, date) {
    const cat = CATS[catId];
    const ids = ["easy_a", "easy_b", "citi", "hs_a", "hs_b", "red_a", "red_b"].filter((id) => usableBy(id, payer, cfg, date));
    if (cat.fx && usableBy("citiplus", payer, cfg, date)) ids.push("citiplus");
    if (cat.abroad) ids.push("cash");
    if (cat.rent) ids.push("fps");
    return ids;
  }
  function hsMonthMode(payer, date, cfg, openW, st, amount, hind) {
    const hs = hsFor(payer, cfg, date);
    const c = cfg.cards[hs];
    if (!usableBy(hs, payer, cfg, date) || !c.funRegistered || date > cfg.travelPlus.promoEnd || cfg.travelPlus.monthMode === false) return false;
    if (openW.some((w) => w.id !== hs)) return false;
    const togo = cfg.travelPlus.monthTarget - st.hsMonth(hs, ym(date)).spend - (amount || 0);
    return !!hind || togo <= 0 || reach(hs, togo, addDays(ym(date) + "-01", -1), monthEnd(date), date, st, cfg).ok !== "no";
  }

  // q = { payer, date, catId, amount, flags, place }: `place` (the merchant's name) brings in the offers with a saving.
  function recommend(q, st, cfg) {
    const payer = q.payer, date = q.date, catId = q.catId;
    const cat = CATS[catId];
    if (!cat) return null;
    const amount = Number(q.amount) || 0;
    const flags = q.flags || {};
    const windows = welcomeWindows(cfg);
    // Reviewing a past bill: against how the bonus ended, without this bill when it is on that card and counts for it.
    const doneFor = (w) => (q.hind ? q.hind.st.welcome(w.id) - (q.hind.card === w.id && welcomeCounts(w, catId) ? amount : 0) : st.welcome(w.id));
    const openW = windows
      .filter((w) => date >= w.start && date <= w.end && doneFor(w) < w.target && (usableBy(w.id, payer, cfg, date) || (q.hind && q.hind.card === w.id)))
      .sort((a, b) => (a.end < b.end ? -1 : 1));
    const hsCard = hsFor(payer, cfg, date);
    const monthMode = hsMonthMode(payer, date, cfg, openW, st, amount, q.hind);
    // A welcome window that pushes all spending to a Travel+ (the payer's own, or the other one in their phone wallet)
    // makes that card's HK$6,000 month likely, so it is taken as reached, for that card only. The dining offer pushes
    // restaurants only: the month then counts as it stands.
    const pushW = openW.find((w) => CARDS[w.id] && CARDS[w.id].kind === "hs" && w.spend !== "dining");
    const hsAssumed = monthMode ? hsCard : (pushW ? pushW.id : "");
    const assumeHs = !!hsAssumed;
    const ctx = { payer, date, amount, flags, cfg, st, assumeHs, hsAssumed, hind: q.hind || null };

    const ids = candidates(payer, catId, cfg, date);
    // The card a past bill was paid with could be used that day, whatever the settings say now (a card back in a phone).
    if (q.hind && !ids.includes(q.hind.card)) ids.push(q.hind.card);
    const opts = ids.map((id) => Object.assign(rateFor(id, catId, ctx), { offer: offerOn(q.place, id, payer, date, amount, cfg, q.flags) }));
    if (!opts.length) return null;
    const worth = (o) => o.net + (o.offer ? o.offer.rate : 0);
    // On a tie, the payer's own card first (two Travel+ cards: each one's caps and Winter months stay with its holder).
    const own = (o) => (CARDS[o.id] && CARDS[o.id].holder === payer ? 0 : 1);
    const tie = (a, b) => ((PREF[a.id] || 9) - (PREF[b.id] || 9)) || (own(a) - own(b));
    const plain = opts.slice().sort((a, b) => (b.net - a.net) || tie(a, b))[0]; // the best card without any offer
    opts.sort((a, b) => (worth(b) - worth(a)) || tie(a, b));
    let pick = opts[0];
    // Money off the bill beats any bonus push, so those purchases stay out of them.
    const offered = !!pick.offer;
    let mode = offered && plain.id !== pick.id ? "offer" : "best";
    const notes = [];

    if (cat.abroad) {
      const cash = opts.find((o) => o.id === "cash");
      if (cash && pick.id !== "cash" && pick.net < 0.005 && !offered) pick = cash;
      notes.push("Pay in the local currency. If the terminal offers to charge you in HKD, refuse.");
    }

    // A Visa fare saving beats any welcome bonus push, so those purchases stay out of it.
    // Several bonuses open for this purchase: the soonest-ending first, except that a bonus counting restaurants only
    // (Hang Seng's dining offer) takes them while the other one is on schedule, since the other counts any spending.
    const fits = !cat.visaFare && !offered ? openW.filter((w) => welcomeCounts(w, catId)) : [];
    const lagging = (w) => st.spendKnown !== false && (w.target - st.welcome(w.id)) > 0.8 * (dnum(w.end) - dnum(date) + 1) * (cfg.dailySpend || 200);
    let W = fits[0] || null;
    const narrow = fits.find((w) => w.spend === "dining");
    if (narrow && W !== narrow && !lagging(W)) {
      notes.push("Restaurants go to " + cardLabel(narrow.id) + ": only they count for its bonus, while the " + cardLabel(W.id) + " bonus counts everything else.");
      W = narrow;
    }
    if (W && !(cat.abroad && pick.id === "cash")) {
      const w = opts.find((o) => o.id === W.id);
      const done = st.welcome(W.id);
      const remaining = W.target - done;
      const daysLeft = dnum(W.end) - dnum(date) + 1;
      // Without spending data (the partner's page) progress is unknown: never "behind", so only a small gap moves the pick.
      const behind = st.spendKnown !== false && remaining > 0.8 * daysLeft * (cfg.dailySpend || 200);
      if (w) {
        const gap = pick.net - w.net;
        if (pick.id === W.id) mode = "welcome";
        // The dining offer pays about 15% of the restaurant spending it needs, more than any card's gap.
        else if (behind || gap < 0.015 || W.spend === "dining") { pick = w; mode = "welcome"; }
        const line = hkd(remaining) + " more on " + cardLabel(W.id) + " by " + dayLabel(W.end) + " unlocks " + W.reward + ".";
        if (mode === "welcome") notes.unshift("Welcome bonus first: " + line);
        else notes.push("Welcome bonus: still " + line + " This purchase earns more elsewhere, so keep the Citi for everyday spending.");
        if (behind) notes.push("You are behind schedule for the welcome bonus: put every " + (W.spend === "dining" ? "restaurant bill" : "purchase") + " you can on " + cardLabel(W.id) + ".");
      }
    } else if (monthMode && cat.inPerson && !cat.abroad && !offered) {
      const h = opts.find((o) => o.id === hsCard);
      const mo = st.hsMonth(hsCard, ym(date));
      // Once this month's HK$6,000 is on the Travel+, its 5% on restaurants is unlocked: shops go back to the best card.
      // The partner's page knows it only for the months marked in site.json (winterDone).
      const reached = mo.spend >= cfg.travelPlus.monthTarget;
      if (reached) {
        if (h && pick.id !== hsCard) notes.push("Hang Seng month reached (" + hkd(mo.spend) + "): its 5% on this month's restaurants is unlocked, so shops go back to the best card.");
      } else {
        if (h && pick.id !== hsCard && pick.net - h.net < 0.015) { pick = h; mode = "hsmonth"; }
        if (pick.id === hsCard) {
          mode = "hsmonth";
          notes.push("Hang Seng month: " + hkd(mo.spend) + " of " + hkd(cfg.travelPlus.monthTarget) + " so far. Reaching it pays 5% on this month's restaurants.");
        }
      }
    }

    // Winter promo with two Travel+ cards: bills of HK$500 or more fill the lead card's month first. It is picked when it
    // is in this payer's phone too; otherwise, or when the offer needs the payer's own plastic card, the answer asks for
    // its holder to pay (`lead`). Two for one at a hotel is taken as a bill of HK$500 or more.
    const leadId = (cfg.hsWinter && cfg.hsWinter.lead) || "";
    let lead = "";
    const plastic = !!(pick.offer && pick.offer.plastic);
    const bigBill = amount ? amount >= HS_WINTER.minTxn : offered && (!plastic || pick.offer.min >= HS_WINTER.minTxn);
    if (leadId && !q.hind && bigBill && CARDS[pick.id].kind === "hs" && pick.id !== leadId && hsWinterOpen(leadId, catId, date, st, cfg, amount)) {
      const l = opts.find((o) => o.id === leadId);
      if (l && worth(pick) - worth(l) < 0.01) pick = l;
      else if (!l || plastic) lead = leadId;
    }
    // Say so when the Winter share decides the card but rests on purchases not recorded yet, or is gone for the month.
    if (amount && !q.hind && !offered && st.spendKnown !== false) {
      const rest = opts.filter((o) => CARDS[o.id].kind !== "hs")[0];
      const w = pick.winter, gone = CARDS[pick.id].kind === "hs" ? null : opts
        .filter((o) => o.winter && o.winter.lost >= 1 && o.net + o.winter.lost / amount > pick.net).sort((x, y) => x.winter.left - y.winter.left)[0];
      if (w && w.need > 0 && w.unsure && rest && pick.net - w.unsure / amount < rest.net) {
        const last = st.importedTo[pick.id];
        notes.unshift("Only if this Travel+ already has about " + hkd(Math.ceil(w.need / 100) * 100) + " this month (" + hkd(w.spent) + " recorded" +
          (last ? ", imports up to " + dayLabel(last) : "") + "). Check the Winter promo in the Hang Seng app. If it has less, use the " + cardLabel(rest.id) + ".");
      } else if (gone) {
        notes.push("The " + cardLabel(gone.id) + " would need " + hkd(gone.winter.left) + " more by " + dayLabel(gone.winter.end) + " for the Winter promo: out of reach, so this is the best card without it.");
      }
    }
    // No amount typed: the Travel+ that takes over from HK$500 while the Winter promo pays for it.
    let big = null;
    if (!amount && !q.hind && !offered && CARDS[pick.id].kind !== "hs") {
      const b = recommend(Object.assign({}, q, { amount: HS_WINTER.minTxn }), st, cfg);
      if (b && CARDS[b.pick.id].kind === "hs" && !b.pick.offer) big = { id: b.pick.id, back: b.pick.net * HS_WINTER.minTxn, lead: b.lead };
    }

    // A card that is on its way and would do clearly better.
    const coming = [];
    for (const id of ["red_a", "red_b", "citi", "hs_a", "hs_b"]) {
      if (!holds(id, payer, cfg) && !(id === "citi" && payer === "b")) continue;
      if (cardActive(id, cfg, date)) continue;
      const st2 = cfg.cards[id] ? cfg.cards[id].status : "";
      if (st2 !== "pending" && st2 !== "planned") continue;
      const tmp = deepMerge(cfg, { cards: { [id]: { status: "active", since: "", approvedOn: "", issuedOn: "" } } });
      if (id === "citi" && payer === "b") tmp.cards.citi.suppCard = true;
      const r = rateFor(id, catId, Object.assign({}, ctx, { cfg: tmp }));
      if (r.net - pick.net >= 0.01) coming.push({ id, net: r.net });
    }
    coming.sort((a, b) => b.net - a.net);
    if (coming.length) notes.push("Once " + cardLabel(coming[0].id) + " is active it would earn " + pct(coming[0].net) + " here.");

    const alts = opts.filter((o) => o.id !== pick.id && o.id !== "cash").slice(0, 3);
    return { pick, alts, opts, mode, notes, welcome: W, monthMode, assumeHs, hsAssumed, amount, catId, plain, big, lead };
  }
  // For the first screen: the Travel+ to use for any bill of HK$500 or more, while the Winter promo makes it worth it.
  function bigBills(payer, date, st, cfg) {
    const r = recommend({ payer, date, catId: "retail", amount: HS_WINTER.minTxn, flags: {} }, st, cfg);
    const w = r && CARDS[r.pick.id].kind === "hs" ? hsWinterValue(r.pick.id, "retail", { cfg, st, date, amount: HS_WINTER.minTxn }) : null;
    return w && w.value >= 1 ? { id: r.pick.id, from: HS_WINTER.minTxn, until: cfg.hsWinter.end, lead: r.lead } : null;
  }

  // Sites that charge a fee by card network: how much more the best Mastercard earns than the best Visa,
  // before any such fee. The Mastercard stays ahead while its extra fee is below `gap` (a fraction of the price).
  function networkGap(q, st, cfg) {
    const flags = Object.assign({}, q.flags || {});
    delete flags.netFee;
    const r = recommend(Object.assign({}, q, { flags }), st, cfg);
    if (!r) return null;
    const best = (net) => r.opts.filter((o) => CARDS[o.id] && CARDS[o.id].net === net).sort((a, b) => b.net - a.net)[0] || null;
    const mc = best("mastercard"), visa = best("visa");
    return mc && visa ? { mc: mc.id, visa: visa.id, gap: mc.net - visa.net } : null;
  }

  /* ---------- the default card in the phone wallet ---------- */
  // Everyday purchases in person decide the default card (the first kind breaks ties).
  const EVERYDAY = ["retail", "dining", "grocery", "taxi"];
  // The kinds of place where another card can clearly do better than the default.
  const EXCEPTIONS = [
    { key: "online", cat: "online_hk", label: "Online shopping" },
    { key: "red8", cat: "red8_dining", label: "Sushiro, TamJai, other Red partners" },
    { key: "pns", cat: "home", flags: { moneyback: 1 }, label: "PARKnSHOP (TASTE, FUSION…), Fortress" },
    { key: "home", cat: "home", label: "DS Groceries, other Home shops" },
    { key: "watsons", cat: "shopping", flags: { moneyback: 1 }, label: "Watsons" },
    { key: "dining", cat: "dining", label: "Restaurants" },
    { key: "tram", cat: "tram", label: "Tram" },
    { key: "wallet", cat: "wallet_buy", label: "Pinduoduo, Taobao (card in AlipayHK)" },
  ];
  function pickDefault(payer, date, st, cfg) {
    const recs = EVERYDAY.map((c) => recommend({ payer, date, catId: c, amount: 0, flags: {} }, st, cfg)).filter(Boolean);
    if (!recs.length) return null;
    const votes = {};
    recs.forEach((r, i) => { votes[r.pick.id] = (votes[r.pick.id] || 0) + (i === 0 ? 1.5 : 1); });
    const id = Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0];
    if (!CARDS[id] || ["cash", "fps"].includes(CARDS[id].kind)) return null;
    const hit = recs.find((r) => r.pick.id === id && r.mode !== "best") || recs.find((r) => r.pick.id === id);
    return { id, mode: hit.mode, welcome: hit.mode === "welcome" ? hit.welcome : null };
  }
  // { id, mode, welcome, exceptions: [{ key, label, card, net, fare }], next: { from, id, mode } | null, coming: { id, mode } | null }
  function defaultCard(payer, date, st, cfg) {
    const d = pickDefault(payer, date, st, cfg);
    if (!d) return null;
    const exceptions = [];
    for (const x of EXCEPTIONS) {
      const r = recommend({ payer, date, catId: x.cat, amount: 0, flags: x.flags || {} }, st, cfg);
      if (!r || r.pick.id === d.id || r.pick.id === "cash") continue;
      const mine = r.opts.find((o) => o.id === d.id);
      // Same fare and (almost) the same rate: not worth switching cards.
      // A bonus push (the dining offer, the Travel+ month) stays: its rate alone doesn't show what it is worth.
      if (mine && mine.fare === r.pick.fare && r.pick.net - mine.net < 0.002 && r.mode === "best") continue;
      exceptions.push({ key: x.key, label: x.label, card: r.pick.id, net: r.pick.net, fare: r.pick.fare });
    }
    // The next change: the day after a welcome window or the Hang Seng promo ends, or a new Hang Seng month
    // (once a month's HK$6,000 is reached, shops go back to the best card until the 1st).
    const ends = welcomeWindows(cfg).filter((w) => w.end >= date && w.start <= date).map((w) => addDays(w.end, 1));
    if (cfg.travelPlus && cfg.travelPlus.promoEnd >= date) {
      ends.push(addDays(cfg.travelPlus.promoEnd, 1));
      const y = Number(date.slice(0, 4)), m = Number(date.slice(5, 7));
      const nextMonth = m === 12 ? (y + 1) + "-01-01" : y + "-" + String(m + 1).padStart(2, "0") + "-01";
      if (nextMonth <= cfg.travelPlus.promoEnd) ends.push(nextMonth);
    }
    let next = null;
    for (const from of Array.from(new Set(ends)).sort()) {
      const n = pickDefault(payer, from, st, cfg);
      if (n && n.id !== d.id) { next = { from, id: n.id, mode: n.mode }; break; }
    }
    // A card on its way that would take over once it is active.
    let coming = null;
    for (const id of ["citi", payer === "a" ? "hs_a" : "hs_b"]) {
      const c = cfg.cards[id];
      if (!c || !holds(id, payer, cfg) || cardActive(id, cfg, date) || !["pending", "planned"].includes(c.status)) continue;
      const patch = id === "citi" ? { status: "active", since: "", approvedOn: date } : { status: "active", since: "", issuedOn: date, funRegistered: true };
      const sim = pickDefault(payer, date, st, deepMerge(cfg, { cards: { [id]: patch } }));
      if (sim && sim.id === id) { coming = { id, mode: sim.mode }; break; }
    }
    return { id: d.id, mode: d.mode, welcome: d.welcome, exceptions, next, coming };
  }

  /* ---------- checking what was actually paid ---------- */
  function sortTxns(txns) {
    return txns.slice().sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.createdAt || "").localeCompare(String(b.createdAt || "")) || String(a.id).localeCompare(String(b.id)));
  }
  function audit(txns, cfg) {
    const windows = welcomeWindows(cfg);
    const st = newState();
    const byId = {};
    const mileRate = Number(cfg.miles && cfg.miles.rate) || 0.12;
    let rentN = 0;
    const sorted = sortTxns(txns || []);
    // How everything ended: a past bill is reviewed in hindsight for the bonuses that depend on the other bills (a welcome
    // target reached anyway, a Winter month maxed out anyway), so it is never blamed for a bonus that was earned.
    const fin = newState();
    for (const t of sorted) applyTxn(fin, t, cfg, windows);
    for (const id of ["hs_a", "hs_b"]) hsWinterBank(fin, cfg, id);
    for (const t of sorted) {
      const cat = CATS[t.category];
      const def = CARDS[t.card];
      // What the purchase earned besides the card, in HK$. `earn` holds it per programme ({ heymax: 150,
      // tripcoins: 200 }): Max Miles tracked through HeyMax (formerly `heymaxMiles`), valued for FlyAnywhere, plus the
      // rent's miles from Rently; shop points such as Trip Coins at their value. Airline miles are not counted.
      const earn = t.earn || {};
      let miles = Number(earn.heymax != null ? earn.heymax : t.heymaxMiles) || 0;
      if (t.category === "rent" && t.card === "fps") {
        miles += Number(t.miles) || (rentN < cfg.rently.promoPayments ? cfg.rently.promoMiles : cfg.rently.standardMiles);
        rentN++;
      }
      const milesBack = miles * mileRate;
      const pointsBy = {};
      let points = 0;
      for (const k of Object.keys(earn)) {
        const prog = PROGRAMS[k];
        if (!prog || prog.kind !== "shop") continue;
        const v = pointsValue(prog, Number(earn[k]) || 0) || 0;
        if (v) { pointsBy[k] = v; points += v; }
      }
      // Programmes that pay on every booking at the place (Trip Coins on Trip.com): estimated until `earn` has the
      // figure the programme credited.
      const place = String(t.merchant || "").toLowerCase();
      const isAt = (x) => place === x.toLowerCase() || place.startsWith(x.toLowerCase() + " ");
      for (const k of Object.keys(PROGRAMS)) {
        const e = PROGRAMS[k].earn;
        if (!e || earn[k] != null || !(PROGRAMS[k].at || []).some(isAt)) continue;
        const v = (Number(t.amount) || 0) * (t.flags && t.flags.flight ? e.flight : e.other);
        if (v > 0) { pointsBy[k] = v; points += v; }
      }
      const extra = milesBack + points;
      if (!(cat && def && t.payer && ["easy", "red", "citi", "hs"].includes(def.kind))) {
        byId[t.id] = { earned: 0, rewards: 0, fees: 0, miles: milesBack, points, pointsBy, back: extra, net: 0, best: t.card, bestNet: 0, loss: 0, flagged: false, why: "", mode: "best" };
      }
      if (cat && def && t.payer && ["easy", "red", "citi", "hs"].includes(def.kind)) {
        const rec = recommend({ payer: t.payer, date: t.date, catId: t.category, amount: t.amount, flags: t.flags || {}, hind: { st: fin, card: t.card } }, st, cfg);
        const actual = rateFor(t.card, t.category, { payer: t.payer, date: t.date, amount: Number(t.amount) || 0, flags: t.flags || {}, cfg, st, assumeHs: rec ? rec.assumeHs : false, hsAssumed: rec ? rec.hsAssumed : "", exact: true, fin });
        const amount = Number(t.amount) || 0;
        let loss = 0, flagged = false, best = t.card, why = "";
        const offer = offerOn(t.merchant, t.card, t.payer, t.date, amount, null, t.flags);
        if (rec && rec.pick.id !== t.card && rec.pick.id !== "cash" && !offer) {
          best = rec.pick.id;
          if (cat.visaFare && actual.fare != null && rec.pick.fare != null && actual.fare > rec.pick.fare) {
            // Paid the full fare: the loss is the fare difference, flagged even though it is small.
            loss = actual.fare - rec.pick.fare;
            flagged = true;
            why = "A Visa card (" + cardLabel(best) + ") pays HK$" + rec.pick.fare.toFixed(2) + " instead of HK$" + actual.fare.toFixed(2);
          } else {
            loss = Math.max(0, (rec.pick.net - actual.net) * amount);
            flagged = loss >= 5 || (rec.mode === "welcome" && amount >= 100);
            why = rec.mode === "welcome"
              ? "Should have gone on " + cardLabel(best) + " for the welcome bonus"
              : cardLabel(best) + " would have earned " + pct(rec.pick.net) + " instead of " + pct(actual.net);
          }
        }
        // earned = net of fees; rewards and fees separately, for the Spending totals; back = what comes back in HK$.
        byId[t.id] = { earned: actual.net * amount, rewards: actual.rebate * amount, fees: actual.fee * amount, miles: milesBack, points, pointsBy, back: actual.net * amount + extra,
          net: actual.net, best, bestNet: rec ? rec.pick.net : actual.net, loss, flagged, why, mode: rec ? rec.mode : "best" };
      }
      applyTxn(st, t, cfg, windows);
    }
    for (const id of ["hs_a", "hs_b"]) hsWinterBank(st, cfg, id);
    return { byId, state: st, windows };
  }

  /* ---------- rules and offers that end soon ---------- */
  // Grouped by date, soonest first: [{ on, items: [{ key, name, note, offers }] }] (`offers`: their names). The main page
  // warns two weeks ahead (`ahead`: earlier when something must be done before the end) about the rules these two use
  // and the offers, until "Got it" puts an item's key in cfg.seenEnds. With `days` (ends.js, the monthly check):
  // everything with a date that ends within that many days. What has no end date here is never warned about.
  function endsSoon(today, cfg, days) {
    const c = cfg || DEFAULT_CONFIG, byDate = {};
    const hs = ["hs_a", "hs_b"].filter((id) => cardActive(id, c, today));
    const add = (kind, on, used, name, note, ahead, offers) => {
      const left = on ? dnum(on) - dnum(today) : -1, key = kind + "@" + on;
      if (left < 0 || left > (days || ahead || 14)) return;
      if (!days && (!used || (c.seenEnds || []).includes(key))) return;
      (byDate[on] || (byDate[on] = [])).push({ key, name, note: note || "", offers: offers || null });
    };
    add("hs5", c.travelPlus.promoEnd, hs.some((id) => c.cards[id].funRegistered), "the Travel+ 5–7%",
      "The app switches by itself the day after. If Hang Seng extends the 5–7%, change its date in Cards and settings, tell Claude so the other page follows, and check whether to register again.");
    add("guru", c.travelGuruEnd, ["a", "b"].some((p) => c.travelGuru && TRAVEL_GURU[c.travelGuru[p]]), "Travel Guru's extra abroad");
    add("redhot", c.redHotEnd, ["a", "b"].some((p) => c.redHot[p] && c.redHot[p].cat), "Red Hot Rewards 5X",
      "Register again for next year, each in your own HSBC Reward+ app, even to keep the same category. Last time it had to be done between 23 November and 6 December.", 45);
    add("winter", c.hsWinter && c.hsWinter.end, hs.some((id) => c.hsWinter.regOn && c.hsWinter.regOn[id]), "the Hang Seng Winter promo",
      "Bills of HK$500 or more then go back to the everyday cards, and each of you can pay with your own Travel+ again.");
    const offers = {};
    for (const p of PROMOS) if (p.until && Object.keys(CARDS).some((id) => CARDS[id].kind === p.card && (days || cardActive(id, c, today)))) {
      const list = offers[p.until] || (offers[p.until] = []), name = p.n || p.title || p.m[0];
      if (!list.includes(name)) list.push(name);
    }
    for (const on of Object.keys(offers)) add("offers", on, true, offers[on].length === 1 ? offers[on][0] : offers[on].length + " offers", "", 0, offers[on]);
    return Object.keys(byDate).sort().map((on) => ({ on, items: byDate[on] }));
  }

  /* ---------- card bills ---------- */
  // The same day a month later (the 31st becomes the last day of a shorter month).
  function addMonth(d) {
    const y = Number(d.slice(0, 4)), mo = Number(d.slice(5, 7)), ny = mo === 12 ? y + 1 : y, nm = mo === 12 ? 1 : mo + 1;
    const first = ny + "-" + String(nm).padStart(2, "0") + "-01", last = monthEnd(first), same = first.slice(0, 8) + d.slice(8);
    return same > last ? last : same;
  }
  // Each card's last statement, from the private settings (`cfg.bills`): { citi: { on, amount, due, auto, paidOn, note } }.
  // `on`: the statement's day; `amount`: its balance; `auto`: what the bank takes by itself on the due date ("full", or an
  // amount such as the minimum); `paidOn`: the day someone tapped Paid. A new statement replaces the card's old one. Until
  // then the page says when it should be out, a month after `on`, so that no bill goes by unseen.
  // `points` (the store's balances, optional) are used before the money: RewardCash on the HSBC cards, +FUN Dollars on the
  // Hang Seng ones, each person's on the bills paid by hand first, then on the autopay ones, soonest first. `pts` is what to
  // use, `left` what is then left to pay. What a paid bill used (its `pts`) since the balance was noted is gone.
  const BILL_POINTS = { easy: "rewardcash", red: "rewardcash", hs: "fundollars" };
  const POINT_WORD = { rewardcash: "RewardCash", fundollars: "+FUN Dollars" };
  const POINT_WHERE = { rewardcash: "HSBC Reward+, Pay with RC", fundollars: "Hang Seng app, +FUN Centre, Pay your statement" };
  function cardBills(cfg, today, points) {
    const list = [], sum = { a: 0, b: 0, all: 0, pts: 0 };
    for (const id of CARD_ORDER) {
      const b = cfg.bills && cfg.bills[id];
      if (!b || !b.on || !b.due) continue;
      const amount = Number(b.amount) || 0, paid = !!b.paidOn || amount <= 0, holder = CARDS[id].holder;
      list.push({ id, holder, on: b.on, amount, due: b.due, daysLeft: dnum(b.due) - dnum(today), paid, paidOn: b.paidOn || "",
        auto: b.auto || "", note: b.note || "", program: BILL_POINTS[CARDS[id].kind] || "", used: Number(b.pts) || 0, pts: 0, left: amount, nextOn: addMonth(b.on), nextOut: today > addDays(addMonth(b.on), 2), nextDue: addMonth(b.due), nextDays: dnum(addMonth(b.due)) - dnum(today) });
      if (!paid) { sum[holder] += amount; sum.all += amount; }
    }
    list.sort((x, y) => (x.due < y.due ? -1 : x.due > y.due ? 1 : 0));
    const open = list.filter((x) => !x.paid), pot = {};
    for (const p of points || []) {
      if (!POINT_WORD[p.program]) continue;
      const owner = p.owner || "a", key = p.program + "_" + owner;
      const gone = list.filter((x) => x.paidOn && x.paidOn >= (p.asOf || "") && x.holder === owner && x.program === p.program).reduce((s, x) => s + x.used, 0);
      pot[key] = (pot[key] || 0) + Math.floor(Number(p.balance) || 0) - gone;
    }
    for (const x of open.filter((y) => y.program).sort((y, z) => (y.auto === "full") - (z.auto === "full"))) {
      const key = x.program + "_" + x.holder, use = Math.min(pot[key] || 0, Math.floor(x.amount));
      if (use < PROGRAMS[x.program].min) continue;
      x.pts = use;
      x.left = Math.round((x.amount - use) * 100) / 100;
      pot[key] -= use;
      sum.pts += use;
    }
    return { list, open, sum };
  }
  const billHow = (b) => {
    const some = Number(b.auto) > 0;
    if (!b.pts) return b.auto === "full" ? "Autopay takes it all: keep that much in the paying account the day before." :
      some ? "Autopay takes only " + hkd(b.auto) + ": pay the full balance yourself." : "Pay the full balance, not the minimum.";
    const first = "First use " + hkd(b.pts) + " of " + POINT_WORD[b.program] + " (" + POINT_WHERE[b.program] + ")", left = hkd(b.left, b.left % 1 ? 2 : 0);
    if (!b.left) return first + ": that pays it all.";
    return b.auto === "full" ? first + ". Autopay then takes the " + left + " left: keep that much in the paying account the day before." :
      first + ", then pay the " + left + " left" + (some ? " yourself: autopay takes only " + hkd(b.auto) + "." : ".");
  };
  // Bills due within 5 days (until someone taps Paid), and one line for the statements that should be out by now.
  function billAlerts(bills) {
    const out = [];
    for (const b of bills.open) {
      if (b.daysLeft > 5) continue;
      const late = b.daysLeft < 0, auto = b.auto === "full";
      const when = late ? (auto ? ", autopay was due on " : " was due on ") + dayLabel(b.due) : b.daysLeft === 0 ? " due today" : " due on " + dayLabel(b.due);
      out.push({ level: late && auto ? "info" : b.daysLeft <= 1 ? "bad" : "warn", kind: "bill", id: b.id, due: b.due,
        text: cardLabel(b.id) + ": " + hkd(b.amount, b.amount % 1 ? 2 : 0) + when,
        sub: [late && auto ? "Check that it went through." : billHow(b), b.note].filter(Boolean).join(" ") });
    }
    const next = bills.list.filter((b) => b.nextOut);
    if (next.length) {
      const first = next.map((b) => b.nextDue).sort()[0];
      out.push({ level: next.some((b) => b.nextDays <= 10) ? "warn" : "info", kind: "statements", text: (next.length === 1 ? "A new statement is out: " : "New statements are out: ") + next.map((b) => cardLabel(b.id) + " (" + dayLabel(b.nextOn) + ")").join(", "),
        sub: "Check the amount to pay in the bank's app and send Claude the statement. " + (next.length === 1 ? "Due" : "The first is due") + " about " + dayLabel(first) + "." });
    }
    return out;
  }

  /* ---------- the status report ---------- */
  function nextDue(today, day) {
    const y = Number(today.slice(0, 4)), mo = Number(today.slice(5, 7));
    const thisMonth = today.slice(0, 8) + String(day).padStart(2, "0");
    if (today <= thisMonth) return thisMonth;
    const ny = mo === 12 ? y + 1 : y, nm = mo === 12 ? 1 : mo + 1;
    return ny + "-" + String(nm).padStart(2, "0") + "-" + String(day).padStart(2, "0");
  }
  function status(txns, cfg, today, points) {
    const res = audit(txns, cfg);
    const st = res.state;
    const m = ym(today);
    const daysTo = (d) => dnum(d) - dnum(today);
    const meters = [];

    // Two kinds of meter. A threshold is a minimum to spend to unlock a reward (welcome bonus, Hang Seng month);
    // `left` is what remains to spend. A cap is the most spending that earns a bonus rate; `left` is what can still
    // earn it, and `collected` is what the spending so far has earned at that rate.
    const ty = Number(today.slice(0, 4)), tm = Number(today.slice(5, 7));
    const nextMonth = (tm === 12 ? (ty + 1) + "-01" : ty + "-" + String(tm + 1).padStart(2, "0")) + "-01";
    const monthEnd = addDays(nextMonth, -1);
    // Travel Guru: HK$8,000 in shops abroad on HSBC cards within 3 consecutive months unlocks the extra rate.
    for (const p of ["a", "b"]) {
      const lvl = cfg.travelGuru && TRAVEL_GURU[cfg.travelGuru[p]];
      if (!lvl || (cfg.travelGuruEnd && today > cfg.travelGuruEnd)) continue;
      const months = lastMonths(today, 3);
      const first = months.find((mm) => st.tgMonth(p, mm) > 0);
      const used = st.tgSpent(p, today);
      if (!first && !used) continue;
      const startM = first || m;
      const endMonth = lastMonths(addDays(startM + "-01", 70), 1)[0];
      const deadline = addDays(addDays(endMonth + "-28", 5).slice(0, 8) + "01", -1);
      const reached = used >= 8000;
      const left = daysTo(deadline);
      const collected = Math.min(lvl.cap, st.tgExtra(p, yr(today)));
      meters.push({ key: "tg_" + p, kind: "threshold", card: "easy_" + p, title: "Travel Guru " + lvl.label + " " + pct(lvl.rate), used, cap: 8000,
        left: Math.max(0, 8000 - used), deadline, daysLeft: left + 1, reached, closed: false,
        unlocks: pct(lvl.rate) + " extra RewardCash in shops abroad (up to $" + lvl.cap.toLocaleString("en-US") + ")",
        collected: reached ? collected : 0, collectedOf: lvl.cap,
        detail: reached ? "Unlocked" : hkd(8000 - used) + " more in shops abroad on HSBC cards by " + dayLabel(deadline), state: reached ? "good" : "info" });
    }
    for (const w of res.windows) {
      const done = st.welcome(w.id);
      const left = daysTo(w.end);
      const reached = done >= w.target;
      meters.push({ key: "wel_" + w.id, kind: "threshold", card: w.id, title: w.spend === "dining" ? "Welcome bonus (restaurants)" : "Welcome bonus", used: done, cap: w.target,
        left: Math.max(0, w.target - done), deadline: w.end, daysLeft: left + 1, reached, closed: left < 0 && !reached, unlocks: w.reward, collected: 0,
        detail: reached ? "Done. Reward: " + w.reward : (left >= 0 ? hkd(w.target - done) + " to go by " + dayLabel(w.end) + " (" + (left + 1) + " days)" : "Window closed on " + dayLabel(w.end)),
        reward: w.reward, state: reached ? "good" : (left < 0 ? "bad" : ((w.target - done) > 0.8 * (left + 1) * (cfg.dailySpend || 200) ? "warn" : "info")) });
    }
    for (const id of ["hs_a", "hs_b"]) {
      const c = cfg.cards[id];
      if (!cardActive(id, cfg, today) || !c.funRegistered || today > cfg.travelPlus.promoEnd) continue;
      const u = st.hsMonth(id, m);
      const target = cfg.travelPlus.monthTarget, reached = u.spend >= target;
      meters.push({ key: id + "_mo", kind: "threshold", card: id, title: "Hang Seng month target", used: u.spend, cap: target,
        left: Math.max(0, target - u.spend), deadline: monthEnd, daysLeft: daysTo(monthEnd) + 1, reached, closed: false,
        unlocks: "5% +FUN Dollars at restaurants and abroad (7% in Asia), up to " + hkd(cfg.travelPlus.extraCap) + " extra this month",
        collected: reached ? Math.min(u.extra, cfg.travelPlus.extraCap) : 0, collectedOf: cfg.travelPlus.extraCap,
        detail: reached ? "Reached: " + hkd(Math.min(u.extra, cfg.travelPlus.extraCap)) + " of " + hkd(cfg.travelPlus.extraCap) + " bonus this month" : hkd(target - u.spend) + " more this month unlocks the bonus",
        state: reached ? "good" : "info" });
    }
    // Hang Seng Winter Spending Rewards: this month's tier (HK$6,000, then HK$12,000), with the local dining or online
    // goal and the whole-period goal beside it.
    const hw = cfg.hsWinter;
    for (const id of ["hs_a", "hs_b"]) {
      const reg = hw && hw.regOn && hw.regOn[id];
      if (!reg || today < reg || today > hw.end || !cardActive(id, cfg, today)) continue;
      const W = HS_WINTER, u = st.hsWinter(id, m);
      const [t1, r1] = W.tiers[0], [t2, r2] = W.tiers[1];
      const cap = u.spend >= t1 ? t2 : t1, reached = u.spend >= t2;
      const dinOk = u.dinOn >= W.dinOn[0] && u.spend >= t1;
      const earned = Math.min(W.monthCap, (reached ? r2 : (u.spend >= t1 ? r1 : 0)) + (dinOk ? W.dinOn[1] : 0));
      const end = monthEnd < hw.end ? monthEnd : hw.end;
      meters.push({ key: "hsw_" + id, kind: "threshold", card: id, title: "Winter promo", where: "in bills of " + hkd(W.minTxn) + "+",
        used: u.spend, cap, left: Math.max(0, cap - u.spend), deadline: end, daysLeft: daysTo(end) + 1, reached, closed: false,
        unlocks: reached ? "$" + r2 + " +FUN Dollars" : (u.spend >= t1 ? "$" + r2 + " +FUN Dollars instead of $" + r1 : "$" + r1 + " +FUN Dollars, $" + r2 + " at " + hkd(t2)),
        collected: earned, collectedOf: W.monthCap,
        subs: [
          { label: "Local dining or online", used: u.dinOn, cap: W.dinOn[0], reward: "+$" + W.dinOn[1], done: dinOk },
          { label: "Total until " + dayLabel(hw.end), used: u.total, cap: W.total[0], reward: "+$" + W.total[1], done: u.total >= W.total[0] },
        ],
        note: "Only single bills of " + hkd(W.minTxn) + " or more on this card count, from " + dayLabel(reg) + ". Each month starts again on the 1st.",
        detail: earned ? "$" + earned + " +FUN Dollars earned this month" : hkd(t1 - u.spend) + " more this month for $" + r1,
        state: reached ? "good" : "info" });
    }
    for (const id of ["red_a", "red_b"]) {
      if (!cardActive(id, cfg, today)) continue;
      const u = st.redUse(id, m);
      meters.push({ key: id + "_on", kind: "cap", card: id, title: "Online at 4%", used: u.online, cap: 10000, rate: 0.04, after: 0.004,
        left: Math.max(0, 10000 - u.online), collected: 0.04 * Math.min(u.online, 10000), resets: nextMonth,
        detail: hkd(Math.max(0, 10000 - u.online)) + " left this month", state: u.online >= 8000 ? "warn" : "info" });
      meters.push({ key: id + "_r8", kind: "cap", card: id, title: "Partner shops at 8%", used: u.red8, cap: 1250, rate: 0.08, after: 0.004,
        left: Math.max(0, 1250 - u.red8), collected: 0.08 * Math.min(u.red8, 1250), resets: nextMonth,
        detail: hkd(Math.max(0, 1250 - u.red8)) + " left this month", state: u.red8 >= 1250 ? "warn" : "info" });
    }
    for (const p of ["a", "b"]) {
      const r = cfg.redHot[p];
      if (!r || !r.cat) continue;
      const card = p === "a" ? "easy_a" : "easy_b";
      const used = st.redHotYtd(p, yr(today));
      const label = { home: "Home", shopping: "Shopping", dining: "Dining", overseas: "Overseas" }[r.cat];
      meters.push({ key: "rh_" + p, kind: "cap", card, title: "Red Hot " + label + " 5X", used, cap: 100000, rate: 0.024, after: 0.004,
        left: Math.max(0, 100000 - used), collected: 0.024 * Math.min(used, 100000), resets: (Number(yr(today)) + 1) + "-01-01",
        detail: hkd(used * 0.02) + " extra RewardCash so far", state: "info" });
    }

    // Max Miles: Rently's miles arrive a few days after each rent payment; `base` holds miles from elsewhere
    // (sign-up tasks, MoneyHero), `pending` miles tracked but not confirmed yet (shopping through HeyMax).
    const rentTx = sortTxns((txns || []).filter((t) => t.category === "rent" && t.card === "fps"));
    let credited = 0, pending = Number(cfg.miles.pending) || 0;
    rentTx.forEach((t, i) => {
      const miles = Number(t.miles) || (i < cfg.rently.promoPayments ? cfg.rently.promoMiles : cfg.rently.standardMiles);
      if (today >= addDays(t.date, Number(cfg.rently.creditDays) || 3)) credited += miles; else pending += miles;
    });
    const claimed = (txns || []).reduce((s, t) => s + (Number(t.claimedMiles) || 0), 0);
    const balance = (Number(cfg.miles.base) || 0) + credited - claimed;
    const miles = { balance, pending, value: balance * cfg.miles.rate, rate: cfg.miles.rate };

    // FlyAnywhere pays back a whole ticket in Max Miles (no partial claims), within 31 days of booking.
    // Waiting costs nothing until the deadline: the rent's miles that land before it count too (confirmed miles only).
    const flights = (txns || []).filter((t) => t.flags && t.flags.flight).map((t) => {
      const deadline = addDays(t.date, 31);
      const amount = Number(t.amount) || 0;
      const needed = Math.ceil(amount / cfg.miles.rate);
      const fa = flyAnywhere(today > t.date ? today : t.date, amount, balance + 0, cfg, rentTx.length);
      const claimFrom = fa.claimFrom && fa.claimFrom <= addDays(deadline, -2) ? fa.claimFrom : null;
      return { id: t.id, merchant: t.merchant, date: t.date, amount, payer: t.payer, card: t.card, deadline, daysLeft: daysTo(deadline),
        claimed: !!t.claimed, claimedMiles: Number(t.claimedMiles) || 0, needed, canClaim: balance >= needed && balance >= 1000,
        claimFrom: balance >= needed ? null : claimFrom };
    }).sort((a, b) => (a.deadline < b.deadline ? -1 : 1));
    const due = nextDue(today, cfg.rently.dueDay);
    const payDay = Number(cfg.rently.payDay) || 0;
    const payBy = payDay > 0 && payDay < cfg.rently.dueDay ? due.slice(0, 8) + String(payDay).padStart(2, "0") : addDays(due, -6);
    const rently = { payments: rentTx.length, promoLeft: Math.max(0, cfg.rently.promoPayments - rentTx.length), nextDue: due, payBy,
      paidThisCycle: rentTx.some((t) => t.date > addDays(due, -25) && t.date <= due) };

    const bills = cardBills(cfg, today, points);
    const alerts = billAlerts(bills);
    const recent = addDays(today, -62);
    for (const t of sortTxns(txns || []).reverse()) {
      const a = res.byId[t.id];
      if (a && a.flagged && !t.ack && t.date >= recent) {
        alerts.push({ level: "bad", kind: "txn", id: t.id, text: (t.merchant || "Purchase") + " " + hkd(t.amount) + " on " + cardLabel(t.card), sub: a.why + (a.loss >= 1 ? " (" + hkd(a.loss) + " missed)" : "") });
      }
    }
    for (const f of flights) {
      if (f.claimed || f.daysLeft < 0) continue;
      if (f.canClaim && f.daysLeft <= 7) alerts.push({ level: f.daysLeft <= 3 ? "bad" : "warn", kind: "flight", id: f.id, text: "HeyMax can pay back " + (f.merchant || "a flight") + ": claim by " + dayLabel(f.deadline), sub: "In the HeyMax app, FlyAnywhere pays the whole ticket (" + hkd(f.amount) + ") back by FPS, with " + countLabel(f.needed) + " of your " + countLabel(balance) + " Max Miles." });
      else if (f.claimFrom) alerts.push({ level: "info", kind: "flight", id: f.id, text: (f.merchant || "A flight") + ": HeyMax can pay it back from " + dayLabel(f.claimFrom), sub: "Once the rent's Max Miles land. Claim in FlyAnywhere between " + dayLabel(f.claimFrom) + " and " + dayLabel(f.deadline) + "." });
    }
    for (const mt of meters) {
      if (mt.key.startsWith("wel_") && mt.state === "warn") alerts.push({ level: "warn", kind: "welcome", text: "Behind on the " + cardLabel(mt.card) + " welcome bonus", sub: mt.detail });
    }
    const citi = cfg.cards.citi;
    if (citi && citi.status !== "active" && today <= cfg.welcome.citi.activateBy) {
      alerts.push({ level: "info", kind: "card", text: "Citi Cash Back: approve and activate by " + dayLabel(cfg.welcome.citi.activateBy), sub: "Then set the approval date in Cards so the 30-day welcome window is tracked" });
    }
    if (!rently.paidThisCycle && daysTo(rently.payBy) <= 4 && daysTo(rently.nextDue) >= 0) {
      alerts.push({ level: daysTo(rently.payBy) < 0 ? "bad" : "warn", kind: "rent", text: "Rent: send the FPS transfer to Rently by " + dayLabel(rently.payBy), sub: "Use the reference in Rently's email; it changes every month" });
    }
    for (const g of endsSoon(today, cfg)) {
      const many = g.items.find((x) => x.offers && x.offers.length > 1);
      alerts.push({ level: g.items.some((x) => !x.offers) ? "warn" : "info", kind: "ends", ids: g.items.map((x) => x.key),
        text: "Ends " + (g.on === today ? "today" : "on " + dayLabel(g.on)) + ": " + g.items.map((x) => x.name).join(", "),
        sub: g.items.map((x) => x.note).concat(many ? "Offers: " + many.offers.join(", ") + "." : "").filter(Boolean).join(" ") });
    }
    return { meters, flights, miles, rently, bills, alerts, audit: res.byId, state: st };
  }

  const api = {
    PEOPLE, setPeople, cardName, PROGRAMS, programsAt, earnAt, HEYMAX, heymaxFor, pointsSummary, pointsAlerts, runLabel, runVerb, pointsToUse,
    flyAnywhere, rentCredits, TRAVEL_GURU,
    CARDS, CARD_ORDER, CATS, COUNTRIES, MERCHANTS, PROMOS, DEFAULT_CONFIG, DINING_HS, hsFor,
    mergeConfig, deepMerge, matchMerchants, promosFor, offerOn, offerList, bigBills, rateFor, recommend, networkGap, defaultCard, audit, status, newState, markWinterDone, endsSoon, cardBills, billHow, POINT_WORD,
    cardLabel, cardActive, usableBy, holds, welcomeWindows, abroadCat, norm, pct, hkd, addDays, ym, dayLabel, monthLabel,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WC = api;
})(typeof window !== "undefined" ? window : this);
