// Scenario checks for the rules engine. Run: node test_engine.js
const E = require("./engine.js");
// The scenarios below were written for the Travel+ programme that ended on 31 December 2026: they keep that date.
const PROMO_END = E.DEFAULT_CONFIG.travelPlus.promoEnd;
E.DEFAULT_CONFIG.travelPlus.promoEnd = "2026-12-31";
let fails = 0, n = 0;
function check(name, got, want) {
  n++;
  const ok = got === want;
  if (!ok) fails++;
  console.log((ok ? "ok   " : "FAIL ") + name + " -> " + got + (ok ? "" : "  (want " + want + ")"));
}
// The public code carries no names: labels have none until settings give them.
check("No name in the public code", E.cardLabel("red_b") + " / " + E.PEOPLE.a + E.PEOPLE.b, "HSBC Red / ");
check("...and no name in the reasons", E.rateFor("easy_b", "home", { payer: "b", date: "2026-10-12", amount: 100, flags: {}, cfg: E.deepMerge(E.mergeConfig(null), { redHot: { b: { cat: "" } } }), st: E.audit([], E.mergeConfig(null)).state }).why.some((w) => /^Not registered for Red Hot/.test(w)), true);
E.setPeople({ a: "Person A", b: "Person B" });
const base = E.mergeConfig(null);
const rec = (cfg, q, txns) => {
  const st = E.audit(txns || [], cfg).state;
  return E.recommend(Object.assign({ date: "2026-10-12", payer: "a", flags: {} }, q), st, cfg);
};
const T = (o) => Object.assign({ id: Math.random().toString(36).slice(2), payer: "a", flags: {} }, o);

// Today, with only the easy cards, A's Red and the Citi PLUS debit.
let r = rec(base, { catId: "red8_dining", amount: 300 });
check("Sushiro today -> Red A", r.pick.id, "red_a");
check("Sushiro rate 8%", E.pct(r.pick.net), "8%");
r = rec(base, { catId: "dining", amount: 400 });
check("Restaurant today -> easy (Red cap kept free)", r.pick.id, "easy_a");
check("Restaurant today notes the coming Citi", r.notes.some((x) => /Citi Cash Back/.test(x)), true);
r = rec(base, { catId: "online_hk", amount: 500 });
check("HKTVmall -> Red", r.pick.id, "red_a");
r = rec(base, { catId: "online_fx_hkd", amount: 7200, flags: { flight: 1 } });
check("Turkish Airlines -> Red", r.pick.id, "red_a");
check("Turkish net 3%", E.pct(r.pick.net), "3%");
r = rec(base, { catId: "home", amount: 600, flags: { moneyback: 1 } });
check("PARKnSHOP A -> easy", r.pick.id, "easy_a");
check("PARKnSHOP A 4%", E.pct(r.pick.net), "4%");
r = rec(base, { payer: "b", catId: "home", amount: 600, flags: { moneyback: 1 } });
check("PARKnSHOP B -> her easy", r.pick.id, "easy_b");
check("PARKnSHOP B (Home 5X + MoneyBack) 4%", E.pct(r.pick.net), "4%");
r = rec(base, { payer: "b", catId: "shopping", amount: 300, flags: { moneyback: 1 } });
check("Watsons B (Home 5X doesn't cover it) 2%", r.pick.id + " " + E.pct(r.pick.net), "easy_b 2%");
r = rec(base, { payer: "b", catId: "red8_dining", amount: 300 });
check("Sushiro B -> her own Red 8%", r.pick.id + " " + E.pct(r.pick.net), "red_b 8%");
const withBShop = E.deepMerge(base, { redHot: { b: { cat: "shopping", since: "2026-10-12" } } });
r = rec(withBShop, { payer: "b", catId: "shopping", amount: 300, flags: { moneyback: 1 } });
check("Watsons B (Shopping 5X + MoneyBack) 4%", E.pct(r.pick.net), "4%");
r = rec(base, { payer: "b", catId: "online_hk", amount: 300 });
check("B online -> her Red 4%", r.pick.id + " " + E.pct(r.pick.net), "red_b 4%");
const noBRed = E.deepMerge(base, { cards: { red_b: { status: "pending", since: "" } } });
r = rec(noBRed, { payer: "b", catId: "online_hk", amount: 300 });
check("B online without her Red -> easy", r.pick.id, "easy_b");
check("...and notes her Red is coming", r.notes.some((x) => /HSBC Red · Person B/.test(x)), true);

// Citi approved on 20 Oct: 30-day welcome window to 19 Nov, HK$4,000.
const citiOn = E.deepMerge(base, { cards: { citi: { status: "active", approvedOn: "2026-10-20", suppCard: true } } });
r = rec(citiOn, { date: "2026-10-25", catId: "dining", amount: 400 });
check("Restaurant in Citi window -> Citi", r.pick.id, "citi");
check("...mode welcome", r.mode, "welcome");
r = rec(citiOn, { date: "2026-10-25", catId: "home", amount: 600, flags: { moneyback: 1 } });
check("PARKnSHOP on track -> stays on easy", r.pick.id, "easy_a");
r = rec(citiOn, { date: "2026-10-25", catId: "online_hk", amount: 500 });
check("Online on track -> stays on Red", r.pick.id, "red_a");
r = rec(citiOn, { date: "2026-10-25", catId: "grocery", amount: 300 });
check("Wellcome -> Citi", r.pick.id, "citi");
const behindTx = [T({ date: "2026-10-21", card: "citi", category: "dining", amount: 1000 })];
r = rec(citiOn, { date: "2026-11-12", catId: "home", amount: 600, flags: { moneyback: 1 } }, behindTx);
check("Behind schedule: PARKnSHOP -> Citi", r.pick.id, "citi");
// The partner's page has no spending, so no welcome bonus is behind schedule there: the Citi is pushed only when close to the best card.
const noSpend = Object.assign(E.audit([], citiOn).state, { spendKnown: false });
const onlineFx = { date: "2026-11-12", payer: "a", flags: {}, catId: "online_fx", amount: 300 };
r = rec(citiOn, onlineFx);
check("Behind schedule: online in foreign currency -> Citi", r.pick.id, "citi");
r = E.recommend(onlineFx, noSpend, citiOn);
check("Partner's page (no spending): online in foreign currency -> Red", r.pick.id + " " + r.mode, "red_a best");
r = E.recommend(Object.assign({}, onlineFx, { catId: "dining", amount: 400 }), noSpend, citiOn);
check("...while a restaurant still goes on the Citi for its bonus", r.pick.id + " " + r.mode, "citi welcome");
r = rec(citiOn, { payer: "b", date: "2026-10-25", catId: "grocery", amount: 300 });
check("B Wellcome with supplementary -> Citi", r.pick.id, "citi");
r = rec(citiOn, { date: "2026-10-25", catId: "ewallet", amount: 1000 });
check("AlipayHK top-up -> Citi 1%", r.pick.id + " " + E.pct(r.pick.net), "citi 1%");
// PayMe top-ups: free with an HSBC card; any other card pays PayMe 1.2%, which the Citi's 1% doesn't cover.
r = rec(citiOn, { date: "2026-11-06", catId: "payme", amount: 200 });
check("PayMe top-up -> an HSBC card, free", /^(red|easy)_a$/.test(r.pick.id) + " " + String(+r.pick.net.toFixed(4)), "true 0");
r = rec(citiOn, { payer: "b", date: "2026-11-06", catId: "payme", amount: 200 });
check("B PayMe top-up -> B's HSBC card, not the supplementary Citi", /^(red|easy)_b$/.test(r.pick.id), true);
const paymeNet = (card) => +E.rateFor(card, "payme", { payer: "a", date: "2026-11-06", amount: 1000, flags: {}, cfg: citiOn, st: E.audit([], citiOn).state }).net.toFixed(4);
check("PayMe top-up on the Citi: 1% minus 1.2%", paymeNet("citi"), -0.002);
check("PayMe top-up on the Travel+: nothing, minus 1.2%", paymeNet("hs_a"), -0.012);
check("A PayMe top-up doesn't count toward the Citi welcome offer", E.audit([T({ date: "2026-11-06", card: "citi", category: "payme", amount: 1000 })], citiOn).state.welcome("citi"), 0);
check("'payme' finds the PayMe top-up", E.matchMerchants("payme", [])[0].cat, "payme");

// Red cap nearly used: HK$9,500 online already this month.
const capTx = [T({ date: "2026-11-22", card: "red_a", category: "online_hk", amount: 9500 })];
r = rec(citiOn, { date: "2026-11-26", catId: "online_fx_hkd", amount: 2000 }, capTx);
check("Overseas site after Red cap -> Citi", r.pick.id, "citi");
r = rec(citiOn, { date: "2026-11-26", catId: "online_hk", amount: 2000 }, capTx);
check("HK site after Red cap -> Red still 1.3%", r.pick.id + " " + E.pct(r.pick.net), "red_a 1.3%");
r = rec(citiOn, { date: "2026-10-26", catId: "online_hk", amount: 2000 }, [T({ date: "2026-10-22", card: "red_a", category: "online_hk", amount: 9500 })]);
check("Same purchase inside the Citi window -> Citi for the bonus", r.pick.id, "citi");

// December: Citi bonus done, Hang Seng issued 20 Nov and registered.
const hsOn = E.deepMerge(citiOn, { cards: { hs_a: { status: "active", issuedOn: "2026-11-20", funRegistered: true } } });
const citiDone = [T({ date: "2026-10-28", card: "citi", category: "grocery", amount: 4200 })];
r = rec(hsOn, { date: "2026-12-05", catId: "dining", amount: 500 }, citiDone);
check("December restaurant -> Hang Seng", r.pick.id, "hs_a");
check("...at 5%", E.pct(r.pick.net), "5%");
r = rec(hsOn, { date: "2026-12-05", catId: "grocery", amount: 300 }, citiDone);
check("December Wellcome -> Hang Seng (builds HK$6,000)", r.pick.id, "hs_a");
// Under HK$500, so the Winter promo (bills of HK$500+) stays out of it.
r = rec(hsOn, { date: "2027-01-10", catId: "dining", amount: 400 }, citiDone.concat([T({ date: "2026-12-20", card: "hs_a", category: "grocery", amount: 5200 })]));
check("January restaurant after promo -> Citi", r.pick.id, "citi");
r = rec(hsOn, { payer: "b", date: "2026-12-05", catId: "dining", amount: 500 }, citiDone);
check("B December restaurant -> Citi (no Hang Seng card)", r.pick.id, "citi");

// Abroad.
r = rec(base, { catId: "abroad_asia7", amount: 1000 });
check("Japan shop in October -> cash", r.pick.id, "cash");
r = rec(base, { catId: "red8_abroad", amount: 500 });
check("FamilyMart Japan -> Red 8% minus FX", r.pick.id + " " + E.pct(r.pick.net), "red_a 6.1%");
r = rec(hsOn, { date: "2026-12-26", catId: "abroad_eea", amount: 400 }, citiDone); // under HK$500: no Winter promo
check("France in December -> Hang Seng 5% minus FX", r.pick.id + " " + E.pct(r.pick.net), "hs_a 3.1%");
r = rec(citiOn, { date: "2027-01-10", catId: "abroad_eea", amount: 1000 }, citiDone);
check("France in January -> cash", r.pick.id, "cash");

// Checking what was paid.
const paid = [
  T({ id: "a", date: "2026-10-13", card: "easy_a", category: "red8_dining", amount: 420, merchant: "Sushiro" }),
  T({ id: "b", date: "2026-10-13", card: "red_a", category: "online_hk", amount: 300, merchant: "HKTVmall" }),
  T({ id: "c", date: "2026-10-26", card: "easy_a", category: "dining", amount: 600, merchant: "Dinner" }),
];
const a = E.audit(paid, citiOn).byId;
check("Sushiro on easy flagged", a.a.flagged, true);
check("...best was Red", a.a.best, "red_a");
check("HKTVmall on Red not flagged", a.b.flagged, false);
check("Dinner on easy during Citi window flagged", a.c.flagged && a.c.mode === "welcome", true);

// Status report.
const s = E.status(paid.concat([
  T({ id: "f", date: "2026-10-12", card: "red_a", category: "online_fx_hkd", amount: 6800, merchant: "Turkish Airlines", flags: { flight: 1 } }),
  T({ id: "r", date: "2026-10-12", card: "fps", category: "rent", amount: 20000, merchant: "Rently", miles: 8400 }),
]), citiOn, "2026-10-30");
check("Status has Citi welcome meter", s.meters.some((m) => m.key === "wel_citi"), true);
check("Flight claim deadline", s.flights[0].deadline, "2026-11-12");
check("Max Miles credited by 30 Oct", s.miles.balance, 8400);
check("Rent next due", s.rently.nextDue, "2026-11-16");
check("Rent FPS by the 12th", s.rently.payBy, "2026-11-12");
check("Alerts include the Sushiro mistake", s.alerts.some((x) => x.kind === "txn" && /Sushiro/.test(x.text)), true);
// Thresholds say what is left to spend; caps say what is left at the bonus rate and what it has earned so far.
const welM = s.meters.find((x) => x.key === "wel_citi");
check("Citi welcome is a threshold with HK$ left to spend", welM.kind + " " + welM.left + " by " + welM.deadline, "threshold 4000 by 2026-11-19");
const onM = s.meters.find((x) => x.key === "red_a_on");
check("Red online is a cap: left at 4%, collected so far", onM.kind + " " + onM.left + " " + onM.collected.toFixed(2) + " resets " + onM.resets, "cap 2900 284.00 resets 2026-11-01");
const s2 = E.status([T({ id: "h1", date: "2026-12-03", card: "hs_a", category: "dining", amount: 6500 })], hsOn, "2026-12-31");
const hsM = s2.meters.find((x) => x.key === "hs_a_mo");
check("Hang Seng month target reached: bonus collected", hsM.kind + " " + hsM.reached + " " + hsM.collected.toFixed(0) + " until " + hsM.deadline, "threshold true 299 until 2026-12-31");

// Tram: Visa pays HK$2.30, other cards HK$3.30.
r = rec(base, { catId: "tram", amount: 2.3 });
check("Tram A -> his easy (Visa)", r.pick.id + " " + r.pick.fare, "easy_a 2.3");
check("...Red would charge the full fare", (r.alts.find((o) => o.id === "red_a") || {}).fare, 3.3);
r = rec(base, { payer: "b", catId: "tram", amount: 2.3 });
check("Tram B -> her easy", r.pick.id, "easy_b");
r = rec(citiOn, { date: "2026-10-25", catId: "tram", amount: 2.3 }, behindTx);
check("Tram during the Citi bonus, even behind schedule -> easy", r.pick.id, "easy_a");
const tramAudit = E.audit([T({ id: "tr", date: "2026-10-13", card: "red_a", category: "tram", amount: 3.3 })], base).byId.tr;
check("Tram paid with the Red is flagged", tramAudit.flagged + " " + tramAudit.loss.toFixed(2), "true 1.00");
// DS Groceries is on HSBC's Red Hot Home list.
r = rec(base, { date: "2026-10-12", catId: (E.matchMerchants("GPAY DS GROCERIES HK", [])[0] || {}).cat, amount: 100 });
check("DS Groceries -> easy with Home 5X 2.4%", r.pick.id + " " + E.pct(r.pick.net), "easy_a 2.4%");

// Taobao or Pinduoduo through AlipayHK: the Red pays nothing there.
r = rec(base, { catId: "wallet_buy", amount: 2900 });
check("Taobao via AlipayHK today -> easy, not Red", r.pick.id, "easy_a");
check("...Red at 0%", E.pct((r.alts.find((o) => o.id === "red_a") || {}).net), "0%");
r = rec(citiOn, { date: "2026-12-05", catId: "wallet_buy", amount: 2900 }, citiDone);
check("Taobao via AlipayHK once Citi is in -> Citi 1%", r.pick.id + " " + E.pct(r.pick.net), "citi 1%");

// Taobao through AlipayHK: Taobao adds 1.5% when a card pays (1.3% with Hang Seng).
r = rec(base, { catId: "taobao", amount: 2900 });
check("Taobao today -> easy, net after Taobao's fee", r.pick.id + " " + E.pct(r.pick.net), "easy_a −1.1%");
check("...Red at −1.5%", E.pct((r.alts.find((o) => o.id === "red_a") || {}).net), "−1.5%");
check("...the fee is explained", r.pick.why.some((w) => /Taobao's fee/.test(w)), true);
r = rec(citiOn, { date: "2026-12-05", catId: "taobao", amount: 2900 }, citiDone);
check("Taobao once Citi is in -> Citi −0.5%", r.pick.id + " " + E.pct(r.pick.net), "citi −0.5%");
check("Hang Seng pays 1.3% to Taobao", E.pct(E.rateFor("hs_a", "taobao", { cfg: hsOn, st: E.newState(), date: "2026-12-05", amount: 100 }).net), "−0.9%");
check("Taobao tip is shown", E.promosFor("Taobao / Tmall (AlipayHK)", "easy_a").some((p) => p.tip), true);
const cnTip = (name) => E.promosFor(name, "easy_b").some((p) => p.tip && /mainland China/.test(p.text));
check("AlipayHK tip in mainland China (abroad row and HK row)", [cnTip("Shops and restaurants in Mainland China"), cnTip("Shops in Japan, Thailand, China")].join(" "), "true true");
check("...not at Hong Kong shops named China", [cnTip("China Mobile"), cnTip("Air China")].join(" "), "false false");

// Flight agencies that charge more for Mastercard: the Red absorbs up to 3.6% more than the easy pays.
const mt = E.matchMerchants("mytrip", [])[0];
check("Mytrip is a flight agency with card fees", mt.name + " " + mt.cat + " " + !!mt.flags.netFees, "Mytrip online_fx_hkd true");
const gapQ = { payer: "a", date: "2026-10-13", catId: "online_fx_hkd", amount: 7200, flags: { flight: 1, netFees: 1 } };
const g0 = E.networkGap(gapQ, E.newState(), base);
check("Red vs easy gap on an overseas site in HKD", g0.mc + " " + g0.visa + " " + E.pct(g0.gap), "red_a easy_a 3.6%");
r = rec(base, { catId: "online_fx_hkd", amount: 7200, flags: { flight: 1, netFees: 1, netFee: { mastercard: 150, visa: 0 } } });
check("Mastercard fee HK$150 on HK$7,200 -> Red still", r.pick.id + " " + E.pct(r.pick.net), "red_a 0.9%");
check("...the fee is explained", r.pick.why.some((w) => /HK\$150: the site's fee for Mastercard/.test(w)), true);
r = rec(base, { catId: "online_fx_hkd", amount: 7200, flags: { flight: 1, netFees: 1, netFee: { mastercard: 300, visa: 0 } } });
check("Mastercard fee HK$300 on HK$7,200 -> easy", r.pick.id, "easy_a");
const feeAudit = E.audit([T({ id: "mt", date: "2026-10-13", card: "easy_a", category: "online_fx_hkd", amount: 7200, merchant: "Mytrip", flags: { flight: 1, netFee: { mastercard: 300, visa: 0 } } })], base).byId.mt;
check("Paying Mytrip with the easy after a big Mastercard fee isn't flagged", feeAudit.flagged, false);

// Default card in the phone wallet.
const dc = (cfg, payer, date, txns) => E.defaultCard(payer, date, E.audit(txns || [], cfg).state, cfg);
const xs = (d) => d.exceptions.map((x) => x.card + ":" + x.key).join(" ");
let d = dc(base, "a", "2026-10-13");
check("Default today: easy", d.id + " " + d.mode, "easy_a best");
check("...exceptions: Red online and partners", xs(d), "red_a:online red_a:red8");
check("...the Citi will take over", d.coming && d.coming.id, "citi");
d = dc(base, "b", "2026-10-13");
check("B's default today: her easy", d.id, "easy_b");
check("...exceptions on her own Red", xs(d), "red_b:online red_b:red8");
d = dc(citiOn, "a", "2026-10-25");
check("Citi window: default Citi for the bonus", d.id + " " + d.mode, "citi welcome");
check("...except Red online and partners, easy PARKnSHOP and tram", xs(d), "red_a:online red_a:red8 easy_a:pns easy_a:tram");
check("...Citi stays the default after the window", d.next, null);
d = dc(citiOn, "a", "2026-11-25", citiDone);
check("After the Citi window: Citi", d.id + " " + d.mode, "citi best");
check("...easy keeps the Home shops and the tram", xs(d), "red_a:online red_a:red8 easy_a:pns easy_a:home easy_a:watsons easy_a:tram");
d = dc(hsOn, "a", "2026-12-05", citiDone);
check("December: Hang Seng for its bonus", d.id + " " + d.mode, "hs_a welcome");
check("...back to the Citi from 20 Jan", d.next && d.next.from + " " + d.next.id, "2027-01-20 citi");
check("...AlipayHK keeps the Citi", d.exceptions.some((x) => x.key === "wallet" && x.card === "citi"), true);
d = dc(citiOn, "b", "2026-10-25");
check("B with the extra Citi card: Citi", d.id, "citi");

// FlyAnywhere pays back a whole ticket only: HK$6,800 needs 56,667 Max Miles. (Test figures, not anyone's balance.)
const fa = E.status([T({ id: "fl", date: "2026-10-14", card: "red_a", category: "online_hk", amount: 6800, merchant: "Trip.com", flags: { flight: 1 } }),
  T({ id: "rent", date: "2026-10-12", card: "fps", category: "rent", amount: 20000, merchant: "Rently", miles: 8400 })], E.deepMerge(base, { miles: { base: 100 } }), "2026-10-15");
check("FlyAnywhere: 56,667 Max Miles needed, 8,500 available", fa.flights[0].needed + " " + fa.miles.balance + " " + fa.flights[0].canClaim, "56667 8500 false");
check("...claim deadline 31 days after booking", fa.flights[0].deadline, "2026-11-14");
check("...no claim alert when the miles can't cover the ticket", fa.alerts.some((x) => x.kind === "flight"), false);
const fa2 = E.status([T({ id: "fl2", date: "2026-10-14", card: "red_a", category: "online_hk", amount: 900, merchant: "HK Express", flags: { flight: 1 } })], E.deepMerge(base, { miles: { base: 8500 } }), "2026-11-08");
check("...alert in the last week when they can (HK$900 ticket, 8,500 miles)", fa2.alerts.some((x) => x.kind === "flight" && /HK Express/.test(x.text)), true);
check("...no alert before the last week: waiting costs nothing", E.status([T({ id: "fl2", date: "2026-10-14", card: "red_a", category: "online_hk", amount: 900, merchant: "HK Express", flags: { flight: 1 } })], E.deepMerge(base, { miles: { base: 8500 } }), "2026-10-20").alerts.some((x) => x.kind === "flight"), false);
// The rent's Max Miles (about the 15th) count when they land before the deadline.
let fa3 = E.flyAnywhere("2026-10-20", 1500, 8500, base, 1);
check("FlyAnywhere HK$1,500 booked 20 Oct: needs 12,500, coverable from the 15 Nov rent miles", fa3.needed + " " + fa3.now + " " + fa3.claimFrom + " " + fa3.deadline, "12500 false 2026-11-15 2026-11-20");
fa3 = E.flyAnywhere("2026-10-15", 1500, 8500, base, 1);
check("...booked 15 Oct: the 15 Nov miles come too late (deadline 15 Nov)", String(fa3.claimFrom), "null");
fa3 = E.flyAnywhere("2026-10-15", 0, 8500, base, 1);
check("...covers a flight up to HK$1,020 now", fa3.coverNow + " " + fa3.now, "1020 true");
const fa4 = E.status([T({ id: "fl3", date: "2026-10-20", card: "red_a", category: "online_hk", amount: 1500, merchant: "Peach", flags: { flight: 1 } }),
  T({ id: "rent", date: "2026-10-12", card: "fps", category: "rent", amount: 20000, merchant: "Rently", miles: 8400 })], E.deepMerge(base, { miles: { base: 100 } }), "2026-10-21");
check("...Status says from when it can be claimed", (fa4.flights[0].claimFrom || "") + " | " + (fa4.alerts.find((x) => x.kind === "flight") || {}).text, "2026-11-15 | Peach: HeyMax can pay it back from 15 Nov");

// Loyalty programmes and HeyMax.
check("PARKnSHOP: MoneyBack, and RewardCash through MoneyBack", E.programsAt("PARKnSHOP").join(), "moneyback,rewardcash");
check("Wellcome: scan yuu", E.programsAt("Wellcome").join(), "yuu");
check("Trip.com is on HeyMax", (E.heymaxFor("Trip.com") || {}).k, "tripcom");
check("Taobao is on HeyMax at HK$4 a Max Mile", (E.heymaxFor("Taobao / Tmall (AlipayHK)") || {}).per, 4);
E.setPeople({ a: "Ann", b: "Bea" });
check("Names come from settings", E.cardLabel("red_b") + " / " + E.cardName("red_b"), "HSBC Red · Bea / HSBC Red");
E.setPeople({ a: "Person A", b: "Person B" });

// Points and miles: value, what runs out first, alerts within 30 days. (Test figures.)
const pts = E.pointsSummary([
  { id: "moneyback_a", program: "moneyback", owner: "a", balance: 1000, expiring: [{ amount: 100, on: "2028-03-31" }] },
  { id: "dsgroceries_a", program: "dsgroceries", owner: "a", balance: 40, expiring: [{ amount: 40, on: "2027-05-31" }], vouchers: [{ label: "Coffee coupon", value: 30, until: "2026-10-31" }] },
  { id: "msblue_a", program: "msblue", owner: "a", balance: 3, expiring: [{ amount: 0.5, on: "2026-10-28" }] },
  { id: "asiamiles_a", program: "asiamiles", owner: "a", balance: 7500, expiresOn: "2026-10-31", note: "Earn any miles before then." },
  { id: "turkish_a", program: "turkish", owner: "a", balance: 9000, expiring: [{ amount: 2000, on: "2026-12-31" }] },
  { id: "old", program: "yuu", owner: "a", balance: 1000, expiring: [{ amount: 10, on: "2026-01-31" }] },
  { id: "x", program: "nope", owner: "a", balance: 1 },
], "2026-10-15");
check("Points: unknown programmes are left out", pts.length, 6);
check("...shops first, the soonest first", pts.map((r) => r.id).join(), "msblue_a,dsgroceries_a,moneyback_a,old,asiamiles_a,turkish_a");
check("...yuu worth HK$5 (200 points a dollar), past expiry ignored", pts.find((r) => r.id === "old").value + " " + pts.find((r) => r.id === "old").runs.length, "5 0");
check("...MoneyBack worth HK$20 (50 points a dollar)", pts.find((r) => r.id === "moneyback_a").value, 20);
check("...DS Groceries: the coupon runs out first", pts.find((r) => r.id === "dsgroceries_a").next.voucher + " " + pts.find((r) => r.id === "dsgroceries_a").next.daysLeft, "Coffee coupon 16");
const pal = E.pointsAlerts(pts, 30);
check("...alerts within 30 days", pal.map((a) => a.level + ":" + a.text).join(" | "),
  "info:M&S (Blue): HK$0.50 of the balance expires on 28 Oct | warn:DS Groceries (DS Fans): Coffee coupon (HK$30) ends on 31 Oct | warn:Asia Miles (Cathay): 7,500 miles expire on 31 Oct");
check("...with the programme's note", pal[2].sub, "Earn any miles before then.");
check("...Turkish only from December", E.pointsAlerts(E.pointsSummary([{ program: "turkish", owner: "a", balance: 9000, expiring: [{ amount: 2000, on: "2026-12-31" }] }], "2026-12-01"), 30)[0].text, "Turkish Miles&Smiles: 2,000 miles expire on 31 Dec");

// Usable or not: the smallest use of each balance, and what is missing. (Test figures.)
const rows = E.pointsSummary([
  { id: "moneyback_a", program: "moneyback", owner: "a", balance: 1000 },
  { id: "yuu_a", program: "yuu", owner: "a", balance: 1000 },
  { id: "rc_a", program: "rewardcash", owner: "a", balance: 500, expiring: [{ amount: 300, on: "2027-03-31" }] },
  { id: "ds_a", program: "dsgroceries", owner: "a", balance: 40 },
  { id: "am_a", program: "asiamiles", owner: "a", balance: 7500 },
  { id: "tk_a", program: "turkish", owner: "a", balance: 9000 },
  { id: "mm_a", program: "milesmore", owner: "a", balance: 3500 },
  { id: "dl_a", program: "delta", owner: "a", balance: 1000 },
  { id: "yuu_b", program: "yuu", owner: "b", balance: 150 },
], "2026-10-15");
const row = (id) => rows.find((r) => r.id === id);
check("MoneyBack 1,000 points: usable, HK$20", row("moneyback_a").usable + " " + row("moneyback_a").value, "true 20");
check("RewardCash $500: usable, HK$500, '$300 RewardCash expires'", (row("rc_a").usable + " " + row("rc_a").value + " " + E.runLabel(row("rc_a"), row("rc_a").next) + E.runVerb(row("rc_a"), row("rc_a").next)).trim(), "true 500 $300 RewardCash expires");
check("DS Fans points: value and minimum unknown", String(row("ds_a").usable) + " " + row("ds_a").value, "null null");
check("Asia Miles 7,500: enough for 7,000, worth about HK$900", row("am_a").usable + " " + Math.round(row("am_a").value), "true 900");
check("Turkish 9,000: 26,000 short of 35,000", row("tk_a").usable + " " + row("tk_a").short, "false 26000");
check("Delta 1,000: 4,000 short", row("dl_a").short, 4000);
check("At Wellcome: A's yuu points to use", E.pointsToUse("Wellcome", rows, "a").map((r) => r.id).join(), "yuu_a");
check("...B's 150 points are not enough: nothing to suggest", E.pointsToUse("Wellcome", rows, "b").length, 0);
check("At PARKnSHOP: RewardCash and MoneyBack points", E.pointsToUse("PARKnSHOP", rows, "a").map((r) => r.id).sort().join(), "moneyback_a,rc_a");
check("Lufthansa: Miles & More (3,500 of 3,000)", E.pointsToUse("Lufthansa", rows, "a").map((r) => r.id).join(), "mm_a");
check("Turkish Airlines: not enough miles, nothing", E.pointsToUse("Turkish Airlines", rows, "a").length, 0);
check("Cathay: Asia Miles", E.pointsToUse("Cathay Pacific", rows, "a").map((r) => r.id).join(), "am_a");
check("Shared balances: usable by both when users says so", E.pointsToUse("Wellcome", E.pointsSummary([{ id: "y", program: "yuu", owner: "a", users: ["a", "b"], balance: 400 }], "2026-10-15"), "b").length, 1);

// HK$ back on each expense: card rewards minus fees, plus Max Miles (HeyMax tracking, the rent's Rently miles).
const backTx = [
  T({ id: "b1", date: "2026-10-14", card: "red_a", category: "online_hk", amount: 6800, merchant: "Trip.com", flags: { flight: 1 }, heymaxMiles: 180 }),
  T({ id: "b2", date: "2026-10-12", card: "fps", category: "rent", amount: 20000, merchant: "Rently" }),
  T({ id: "b3", date: "2026-10-13", card: "easy_a", category: "home", amount: 500, merchant: "PARKnSHOP", flags: { moneyback: 1 } }),
  T({ id: "b4", date: "2026-10-13", card: "easy_b", category: "abroad_eea", amount: 1000, merchant: "Shop in Nice", payer: "b" }),
];
const ba = E.audit(backTx, base).byId;
check("Back: Red 4% on HK$6,800, 180 Max Miles, Trip Coins at 0.24% = HK$272 + 21.60 + 16.32", ba.b1.back.toFixed(2), "309.92");
check("...the rent's 8,400 Max Miles = HK$1,008", ba.b2.back.toFixed(0), "1008");
check("...easy at PARKnSHOP: Home 5X and MoneyBack, 4% = HK$20", ba.b3.back.toFixed(2), "20.00");
check("...in shops abroad: fees bigger than rewards", ba.b4.back.toFixed(2), "-15.50");

// Trip Coins: Trip.com's own rewards, on the account that books, whatever the card. (Test figures.)
const tc = E.pointsSummary([{ id: "tc_a", program: "tripcoins", owner: "a", balance: 500, expiring: [{ amount: 500, on: "2028-03-31" }] }], "2026-10-15");
check("Trip Coins 500: usable, about HK$39", tc[0].usable + " " + tc[0].value.toFixed(2), "true 39.25");
check("...'500 Trip Coins expire'", E.runLabel(tc[0], tc[0].next) + E.runVerb(tc[0], tc[0].next), "500 Trip Coins expire ");
check("...suggested on Trip.com, to A only", E.pointsToUse("Trip.com", tc, "a").length + " " + E.pointsToUse("Trip.com", tc, "b").length, "1 0");
check("Trip.com earns Trip Coins: 0.24% on a HK$10,000 flight, 0.5% on a hotel, nothing while unknown",
  E.earnAt("Trip.com", 10000, "flight").map((x) => x.program + " " + x.value.toFixed(0)).join() + " / " + E.earnAt("Trip.com", 10000, "other")[0].value.toFixed(0) + " / " + E.earnAt("Trip.com", 10000, "").length, "tripcoins 24 / 50 / 0");
check("...nothing elsewhere", E.earnAt("Agoda", 10000, "other").length, 0);
const tcBack = E.audit([T({ id: "c1", date: "2026-10-14", card: "red_a", category: "online_hk", amount: 5000, merchant: "Trip.com", flags: { flight: 1 }, earn: { heymax: 100, tripcoins: 200 } })], base).byId.c1;
check("Back with earn: Red 4% on HK$5,000 + 100 Max Miles + 200 Trip Coins = 200 + 12 + 15.70", tcBack.back.toFixed(2) + " " + tcBack.points.toFixed(2), "227.70 15.70");
check("...Trip Coins estimated until the credited figure is in: 0.24% of a HK$5,000 flight = HK$12",
  E.audit([T({ id: "c3", date: "2026-10-14", card: "red_a", category: "online_hk", amount: 5000, merchant: "Trip.com · ticket", flags: { flight: 1 } })], base).byId.c3.points.toFixed(2), "12.00");
check("...a hotel: 0.5%; not on another site", E.audit([T({ id: "c4", date: "2026-10-14", card: "red_a", category: "online_hk", amount: 2000, merchant: "Trip.com" }), T({ id: "c5", date: "2026-10-14", card: "red_a", category: "online_hk", amount: 2000, merchant: "Trip.company.example" })], base).byId.c4.points.toFixed(2) + " " + E.audit([T({ id: "c5", date: "2026-10-14", card: "red_a", category: "online_hk", amount: 2000, merchant: "Trip.company.example" })], base).byId.c5.points, "10.00 0");
check("yuu: 1 point per HK$1 at Wellcome = 0.5%, in the answer and on the expense",
  E.earnAt("Wellcome", 400, "other").map((x) => x.program + " " + x.value.toFixed(2)).join() + " / " + E.audit([T({ id: "y1", date: "2026-10-14", card: "easy_a", category: "grocery", amount: 400, merchant: "Wellcome (store 12)" })], base).byId.y1.points.toFixed(2), "yuu 2.00 / 2.00");
check("...not at a shop outside yuu", E.audit([T({ id: "y2", date: "2026-10-14", card: "easy_a", category: "grocery", amount: 400, merchant: "Circle K" })], base).byId.y2.points, 0);
check("...airline miles in earn are not counted", E.audit([T({ id: "c2", date: "2026-10-14", card: "red_a", category: "online_hk", amount: 1000, earn: { asiamiles: 1000 } })], base).byId.c2.back.toFixed(2), "40.00");

// Rent through Rently: FPS, for its Max Miles, never a card. (Test figures.)
const rentCfg = E.deepMerge(base, { rently: { amount: 20000 } });
r = rec(rentCfg, { catId: "rent", amount: 20000 });
check("Rent: FPS to Rently, 8,400 Max Miles = HK$1,008 on HK$20,000", r.pick.id + " " + (r.pick.net * 20000).toFixed(0), "fps 1008");
check("...without the amount, the rate from the rent in settings", E.pct(rec(rentCfg, { catId: "rent" }).pick.net), "5%");
const rent12 = Array.from({ length: 12 }, (_, i) => T({ date: E.addDays("2026-10-12", i * 31), card: "fps", category: "rent", amount: 20000 }));
check("...after 12 payments, 5,250 Max Miles = HK$630", (rec(rentCfg, { date: "2027-10-01", catId: "rent", amount: 20000 }, rent12).pick.net * 20000).toFixed(0), "630");
// Points alerts: "Got it" quiets what runs out by that date, not what comes later.
const seenRows = E.pointsSummary([{ id: "am", program: "asiamiles", owner: "a", balance: 7500, expiresOn: "2026-10-31", seenUntil: "2026-10-31" },
  { id: "ms", program: "msblue", owner: "a", balance: 3, expiring: [{ amount: 1, on: "2026-10-28" }, { amount: 1, on: "2026-11-10" }], seenUntil: "2026-10-28" }], "2026-10-15");
check("Points alert dismissed until its date; a later one still shows", E.pointsAlerts(seenRows, 30).map((a) => a.id + " " + a.on).join(), "ms 2026-11-10");

// HSBC Travel Guru (GO, 3%): HSBC cards beat cash in shops abroad, as a target to reach.
const tgCfg = E.deepMerge(base, { travelGuru: { a: "go" } });
r = rec(tgCfg, { date: "2026-10-25", catId: "abroad_eea", amount: 1000 });
check("Travel Guru: France -> easy at about 1.5% net (0.4% + 3% - 1.95%)", r.pick.id + " " + E.pct(r.pick.net), "easy_a 1.5%");
check("...the target is explained", r.pick.why.some((w) => /Travel Guru GO: 3% extra, once HSBC cards reach HK\$8,000 in shops abroad/.test(w)), true);
r = rec(tgCfg, { date: "2026-10-25", catId: "abroad_eea", amount: 1000, payer: "b" });
check("...not for B (not a member): cash", r.pick.id, "cash");
check("...nothing extra online", E.pct(rec(tgCfg, { date: "2026-10-25", catId: "online_fx", amount: 1000 }).alts.concat([]).find((o) => o.id === "easy_a").net), "−1.5%");
const tgTx = [T({ date: "2026-10-23", card: "easy_a", category: "abroad_eea", amount: 5000 }), T({ date: "2026-10-26", card: "red_a", category: "abroad_eea", amount: 3500 })];
const tgSt = E.status(tgTx, tgCfg, "2026-10-28");
const tgM = tgSt.meters.find((x) => x.key === "tg_a");
check("...Status: HK$8,500 of 8,000 reached, collected HK$255", tgM.reached + " " + tgM.used + " " + Math.round(tgM.collected), "true 8500 255");
check("...window: October to December", tgM.deadline, "2026-12-31");
check("...no meter for B", tgSt.meters.some((x) => x.key === "tg_b"), false);

// Merchant matching.
const top = (q) => (E.matchMerchants(q, [])[0] || {}).name;
check("match 'sushi'", top("sushi"), "Sushiro");
check("match 'PARKnSHOP Tsuen Wan'", top("PARKnSHOP Tsuen Wan"), "PARKnSHOP");
check("match 'hktvmall'", top("hktvmall"), "HKTVmall");
check("match '百佳超級市場'", top("百佳超級市場"), "PARKnSHOP");
// Store brands of a chain (`g`) are advised exactly like the chain: category, flags, points, offers.
const brands = E.MERCHANTS.filter((m) => m.g);
check("PARKnSHOP brands: TASTE, FUSION, food le parc, GREAT FOOD HALL, GOURMET, International", brands.filter((m) => m.g === "PARKnSHOP").length, 6);
check("Wellcome brands: Market Place (Jasons), Oliver's", brands.filter((m) => m.g === "Wellcome").length, 2);
const advice = (n) => { const m = E.MERCHANTS.find((x) => x.n === n); return [m.c, JSON.stringify(m.f || {}), E.programsAt(n).join(), E.promosFor(n, "easy_a").map((p) => p.text).join("|")].join(" / "); };
for (const m of brands) check(m.n + " advised like " + m.g, advice(m.n), advice(m.g));
check("match 'Fusion'", top("Fusion"), "FUSION");
check("match 'International'", top("International"), "International by PARKnSHOP");
check("match 'Jasons Food & Living'", top("Jasons Food & Living"), "Market Place");
const fu = E.matchMerchants("Fusion", [])[0];
r = rec(base, { catId: fu.cat, amount: 600, flags: fu.flags });
check("FUSION A -> easy, like PARKnSHOP", r.pick.id, "easy_a");
check("match 'city super'", top("city super"), "city'super");
check("match 'Booking.com'", top("Booking.com"), "Booking.com");
check("match 'taxi' not tax", top("taxi"), "Taxi");
check("match statement line for the tram", top("GPAY HONG KONG TRAMWAY95800"), "Hong Kong Tramways");
check("match 'AlipayHK*Taobao.com'", top("SALES: AlipayHK*Taobao.com HK"), "Taobao / Tmall (AlipayHK)");

// Travel+ A in B's phone wallet, with the Dining Welcome Offer (HK$8,000 at Hong Kong restaurants in 60 days).
{
  const hs = E.deepMerge(base, {
    cards: { citi: { status: "active", approvedOn: "2026-09-01", suppCard: true }, hs_a: { status: "active", issuedOn: "2026-11-12", funRegistered: true, suppCard: true } },
    welcome: { hs_a: E.DINING_HS },
  });
  const d = "2026-11-20";
  check("Travel+ A usable by B from her wallet", E.usableBy("hs_a", "b", hs, d), true);
  check("B's Travel+ is A's while hers is not issued", E.hsFor("b", hs, d), "hs_a");
  let x = rec(hs, { date: d, payer: "b", catId: "dining", amount: 600 });
  check("Restaurant B -> Travel+ A (dining welcome)", x.pick.id + "/" + x.mode, "hs_a/welcome");
  x = rec(hs, { date: d, payer: "a", catId: "dining_hotel", amount: 600 });
  check("Hotel restaurant: no dining welcome push", x.welcome, null);
  x = rec(hs, { date: d, payer: "a", catId: "retail", amount: 600 });
  check("Shop: no dining welcome push", x.welcome, null);
  const tx = [
    T({ date: "2026-11-14", payer: "b", card: "hs_a", category: "dining", amount: 1000 }),
    T({ date: "2026-11-15", payer: "a", card: "hs_a", category: "red8_dining", amount: 500 }),
    T({ date: "2026-11-15", payer: "a", card: "hs_a", category: "dining_hotel", amount: 900 }),
    T({ date: "2026-11-16", payer: "a", card: "hs_a", category: "retail", amount: 700 }),
    T({ date: "2026-11-16", payer: "a", card: "hs_a", category: "online_hk", amount: 300 }),
  ];
  const st = E.audit(tx, hs).state;
  check("Dining welcome counts both people's Hong Kong restaurants only", st.welcome("hs_a"), 1500);
  check("Hang Seng month counts all eligible spending", st.hsMonth("hs_a", "2026-11").spend, 3400);
  check("Standard Travel+ offer still counts all spending", E.audit(tx, E.deepMerge(hs, { welcome: { hs_a: { target: 5000, reward: "$700 +FUN Dollars", spend: "all" } } })).state.welcome("hs_a"), 3400);
  check("Without the wallet flag B can't use Travel+ A", E.usableBy("hs_a", "b", E.deepMerge(hs, { cards: { hs_a: { suppCard: false } } }), d), false);
}

// Citi bonus and Hang Seng dining bonus both open: restaurants go to the Hang Seng while the Citi is on schedule.
{
  const both = E.deepMerge(base, {
    cards: { citi: { status: "active", approvedOn: "2026-11-10", suppCard: true }, hs_a: { status: "active", issuedOn: "2026-11-12", funRegistered: false, suppCard: true } },
    welcome: { hs_a: E.DINING_HS },
  });
  const d = "2026-11-20";
  const onTrack = [T({ date: "2026-11-15", card: "citi", category: "retail", amount: 1000 })];
  let x = rec(both, { date: d, payer: "b", catId: "dining", amount: 500 }, onTrack);
  check("Both bonuses, Citi on schedule: restaurant -> Travel+", x.pick.id + "/" + x.mode, "hs_a/welcome");
  x = rec(both, { date: d, payer: "a", catId: "retail", amount: 500 }, onTrack);
  check("Both bonuses: shop -> Citi", x.pick.id + "/" + x.mode, "citi/welcome");
  x = rec(both, { date: d, payer: "a", catId: "dining", amount: 500 }, []);
  check("Citi behind schedule: restaurant -> Citi", x.pick.id + "/" + x.mode, "citi/welcome");
  // Registered for +FUN: the dining offer alone doesn't assume the HK$6,000 month, so the extra 5% waits for it.
  const reg = E.deepMerge(both, { cards: { hs_a: { funRegistered: true } } });
  x = rec(reg, { date: d, payer: "b", catId: "dining", amount: 500 }, onTrack);
  check("Dining offer, month not reached: Travel+ at basic 0.4%", x.pick.id + " " + E.pct(x.pick.net), "hs_a 0.4%");
  x = rec(reg, { date: d, payer: "b", catId: "dining", amount: 500 }, onTrack.concat([T({ date: "2026-11-16", card: "hs_a", category: "retail", amount: 6000 })]));
  check("Dining offer, HK$6,000 month reached: Travel+ at 5%", x.pick.id + " " + E.pct(x.pick.net), "hs_a 5%");
}

// Citi bonus reached, Travel+ registered: shops build the Hang Seng month until its HK$6,000, then go back to the best card.
{
  const cfg = E.deepMerge(base, {
    cards: { citi: { status: "active", approvedOn: "2026-10-26", suppCard: true }, hs_a: { status: "active", issuedOn: "2026-11-09", funRegistered: true, suppCard: true } },
    welcome: { hs_a: E.DINING_HS },
  });
  const d = "2026-11-20";
  const citiDone = [T({ date: "2026-11-17", card: "citi", category: "retail", amount: 4000 })];
  let x = rec(cfg, { date: d, payer: "a", catId: "retail", amount: 2000 }, citiDone);
  check("Citi bonus reached, Hang Seng month not: shop -> Travel+", x.pick.id + "/" + x.mode, "hs_a/hsmonth");
  const monthDone = citiDone.concat([T({ date: "2026-11-18", card: "hs_a", category: "retail", amount: 6000 })]);
  x = rec(cfg, { date: d, payer: "a", catId: "retail", amount: 2000 }, monthDone);
  check("Hang Seng month reached: shop -> Citi", x.pick.id + "/" + x.mode, "citi/best");
  x = rec(cfg, { date: d, payer: "b", catId: "dining", amount: 500 }, monthDone);
  check("Hang Seng month reached: restaurant still -> Travel+ at 5%", x.pick.id + " " + E.pct(x.pick.net), "hs_a 5%");
  x = rec(cfg, { date: "2026-12-02", payer: "a", catId: "retail", amount: 2000 }, monthDone);
  check("New month: shop -> Travel+ again", x.pick.id + "/" + x.mode, "hs_a/hsmonth");
  const dc = E.defaultCard("a", d, E.audit(monthDone, cfg).state, cfg);
  check("Default card once the month is reached: Citi, then Travel+ from the 1st", dc.id + " -> " + (dc.next && dc.next.id) + " from " + (dc.next && dc.next.from), "citi -> hs_a from 2026-12-01");
  check("Immigration Department (online visa fee) -> online Hong Kong", (E.matchMerchants("Immigration Department", [])[0] || {}).cat, "online_hk");
  check("Tax bills have their own category", E.CATS.bills.label + " / " + E.CATS.tax.label + " / " + E.MERCHANTS.find((m) => m.n === "Tax (IRD)").c, "Utilities or insurance / Tax bill (Inland Revenue) / tax");
}

// Hang Seng Winter Spending Rewards: bills of HK$500+ on the Travel+ from its registration day, per calendar month.
{
  const cfg = E.deepMerge(E.mergeConfig(null), { cards: { hs_a: { status: "active", issuedOn: "2026-11-09", funRegistered: true } } });
  const tx = [
    T({ date: "2026-12-05", card: "hs_a", category: "retail", amount: 3000 }), // before registering
    T({ date: "2026-12-07", card: "hs_a", category: "dining", amount: 2500 }),
    T({ date: "2026-12-08", card: "hs_a", category: "online_hk", amount: 450 }), // under HK$500
    T({ date: "2026-12-09", payer: "b", card: "hs_a", category: "retail", amount: 4000 }), // from the partner's phone wallet
    T({ date: "2026-12-10", card: "hs_a", category: "octopus", amount: 1000 }), // a top-up
    T({ date: "2026-12-11", card: "hs_a", category: "dining_hotel", amount: 800 }), // counts, but not as local dining
  ];
  const hsw = (today, c) => E.status(tx, c || cfg, today).meters.find((x) => x.key === "hsw_hs_a");
  let w = hsw("2026-12-15");
  check("Winter promo: only bills of HK$500+ since registering count", w.used, 7300);
  check("Winter promo: first tier reached, next is HK$12,000", w.cap + " " + w.reached + " $" + w.collected, "12000 false $100");
  check("Winter promo: local dining or online so far (no hotel restaurant)", w.subs[0].used, 2500);
  check("Winter promo: the line says which bills count", w.where, "in bills of HK$500+");
  tx.push(T({ date: "2026-12-20", card: "hs_a", category: "online_hk", amount: 5000 }));
  w = hsw("2026-12-21");
  check("Winter promo: HK$12,000 with HK$6,000 dining or online -> $600 this month", w.reached + " $" + w.collected + " " + w.subs[0].done, "true $600 true");
  tx.push(T({ date: "2027-01-03", card: "hs_a", category: "retail", amount: 1000 }));
  w = hsw("2027-01-05");
  check("Winter promo: January starts again, the total carries on", w.used + " / " + w.subs[1].used + " / " + w.deadline, "1000 / 13300 / 2027-01-31");
  check("Winter promo: no meter after 28 Feb", !!hsw("2027-03-01"), false);
  check("Winter promo: no meter for an unregistered card", !!hsw("2026-12-15", E.deepMerge(cfg, { hsWinter: { regOn: { hs_a: "" } } })), false);
}

// The Winter promo in the advice: a bill of HK$500+ on a registered Travel+ (20 Jan: the welcome window has closed).
{
  const cfg = E.deepMerge(E.mergeConfig(null), { cards: { hs_a: { status: "active", issuedOn: "2026-11-09", funRegistered: true } } });
  const go = (txns, o) => E.recommend(Object.assign({ date: "2027-01-20", payer: "a", flags: {} }, o), E.audit(txns, cfg).state, cfg);
  const hsWhy = (r, re) => r.opts.find((o) => o.id === "hs_a").why.some((w) => re.test(w));
  let r = go([], { catId: "online_hk", amount: 1000 });
  check("Winter: an online bill of HK$1,000 goes on the Travel+ (its share of $100 + $200)", r.pick.id + " " + hsWhy(r, /about HK\$50 /), "hs_a true");
  r = go([], { catId: "online_hk", amount: 400 });
  check("Winter: a bill under HK$500 stays on the Red", r.pick.id, "red_a");
  const maxed = [T({ date: "2027-01-05", card: "hs_a", category: "online_hk", amount: 6000 }), T({ date: "2027-01-06", card: "hs_a", category: "retail", amount: 6000 })];
  r = go(maxed, { catId: "online_hk", amount: 1000 });
  check("Winter: once this month's $600 is earned, online goes back to the Red", r.pick.id + " " + hsWhy(r, /already earned/), "red_a true");
  const near = [T({ date: "2027-01-05", card: "hs_a", category: "online_hk", amount: 2800 }), T({ date: "2027-01-06", card: "hs_a", category: "online_hk", amount: 2800 })];
  r = go(near, { catId: "online_hk", amount: 600 });
  check("Winter: the bill that unlocks $300 at once goes on the Travel+", r.pick.id + " " + hsWhy(r, /about HK\$300 /), "hs_a true");
  const all = near.concat([T({ date: "2027-01-07", card: "hs_a", category: "online_hk", amount: 600 })]);
  const au = E.audit(all, cfg).byId;
  check("Winter: past bills count only the rewards they unlock", Math.round(au[all[0].id].earned) + " / " + Math.round(au[all[2].id].earned), "11 / 302");
  // A restaurant's deposit paid on its own payment page.
  const dep = [T({ date: "2026-12-07", payer: "b", card: "hs_a", category: "online_dining_hotel", amount: 12000 })];
  const m = E.status(dep, cfg, "2026-12-08").meters.find((x) => x.key === "hsw_hs_a");
  check("Restaurant paid online counts as online for the Winter promo", m.reached + " $" + m.collected + " " + m.subs[0].done, "true $600 true");
  const R = (id) => E.rateFor(id, "online_dining_hotel", { payer: "a", date: "2026-12-07", amount: 1000, flags: {}, cfg, st: E.audit([], cfg).state });
  check("Restaurant or hotel paid online: Citi 2%, Red 4%, no restaurant bonus on the Travel+", E.pct(R("citi").net) + " / " + E.pct(R("red_a").net) + " / " + R("hs_a").why.some((w) => /on restaurants/.test(w)), "2% / 4% / false");
  // The partner's page has no spending: a month marked done in site.json adds nothing.
  const cfg2 = E.deepMerge(cfg, { cards: { hs_b: { status: "active", issuedOn: "2026-12-01", funRegistered: true } } });
  const st = E.audit([], cfg2).state;
  st.spendKnown = false;
  E.markWinterDone(st, { hs_b: ["2026-12"] });
  const w = E.rateFor("hs_b", "online_hk", { payer: "b", date: "2026-12-15", amount: 1000, flags: {}, cfg: cfg2, st });
  check("Partner page: a Winter month marked done adds nothing", w.why.some((x) => /already earned/.test(x)) + " " + E.pct(w.net), "true 0.4%");
  // Abroad in December with both Travel+ cards at 5%: the payer's own card first.
  const cfg3 = E.deepMerge(cfg2, { cards: { hs_a: { suppCard: true }, hs_b: { issuedOn: "2026-10-01" } },
    welcome: { hs_a: { spend: "dining", target: 8000, days: 60, reward: "$1,200 +FUN Dollars" } } });
  const months = [T({ date: "2026-12-05", card: "hs_a", category: "retail", amount: 6000 }), T({ date: "2026-12-05", payer: "b", card: "hs_b", category: "retail", amount: 6000 })];
  const fr = E.recommend({ payer: "b", date: "2026-12-26", catId: "abroad_eea", amount: 400, flags: {} }, E.audit(months, cfg3).state, cfg3);
  check("Tie between the two Travel+ cards -> the payer's own", fr.pick.id, "hs_b");
  // Reviewing past bills in hindsight: no blame for a bonus earned anyway by the month's other bills.
  const cfg4 = E.deepMerge(cfg2, { cards: { citi: { status: "active", approvedOn: "2026-10-26", suppCard: true } } });
  const wk = [
    T({ date: "2026-12-06", card: "red_a", category: "online_hk", amount: 8000 }), // a flight, before the Travel+ month was maxed
    T({ date: "2026-12-06", payer: "b", card: "red_b", category: "online_hk", amount: 8800 }), // the other flight: B's Red is nearly at its cap
    T({ date: "2026-12-07", payer: "b", card: "citi", category: "online_dining_hotel", amount: 9000 }),
    T({ date: "2026-12-07", payer: "b", card: "hs_b", category: "online_dining_hotel", amount: 12000 }), // welcome and Winter month done
    T({ date: "2026-12-07", payer: "b", card: "hs_a", category: "online_dining_hotel", amount: 12000 }),
    T({ date: "2026-12-08", payer: "b", card: "easy_b", category: "payme", amount: 3000 }),
  ];
  const au2 = E.audit(wk, cfg4).byId;
  check("Hindsight: the flight on the Red is not blamed for a Winter month maxed anyway", au2[wk[0].id].flagged, false);
  check("Hindsight: the Citi part of a deposit is not blamed for a welcome bonus reached the same day", au2[wk[2].id].flagged, false);
  check("Hindsight: the other flight and the Travel+ parts are not blamed either", au2[wk[1].id].flagged + " " + au2[wk[3].id].flagged + " " + au2[wk[4].id].flagged, "false false false");
  check("A PayMe top-up on an HSBC card is not blamed (other cards pay PayMe's fee)", au2[wk[5].id].flagged, false);
  // The everyday card's exceptions keep a bonus push: restaurants to the Travel+ with the dining offer.
  const cfg5 = E.deepMerge(cfg4, { welcome: { hs_a: { spend: "dining", target: 8000, days: 60, reward: "$1,200 +FUN Dollars" } }, cards: { hs_a: { suppCard: true } } });
  const st5 = E.audit([], cfg5).state;
  st5.spendKnown = false;
  const dc = E.defaultCard("b", "2026-12-08", st5, cfg5);
  check("Everyday card's exceptions: restaurants -> the Travel+ with the dining offer", (dc.exceptions.find((x) => x.key === "dining") || {}).card, "hs_a");
  st5.wel.hs_b = Number.MAX_SAFE_INTEGER; // her welcome bonus reached (welcomeDone)
  E.markWinterDone(st5, { hs_a: ["2026-12"], hs_b: ["2026-12"] });
  const abroad = E.recommend({ payer: "b", date: "2026-12-20", catId: "abroad_eea", amount: 400, flags: {} }, st5, cfg5);
  check("Partner page: a maxed Winter month unlocks the Travel+ 5% abroad -> her own card", abroad.pick.id + " " + E.pct(abroad.pick.net), "hs_b 3.1%");
}

// B's Travel+ in A's phone wallet too (hs_b.suppCard): A's spending builds B's welcome bonus and her Travel+ month.
{
  const cfg = E.deepMerge(E.mergeConfig(null), {
    cards: { citi: { status: "active", approvedOn: "2026-10-26", suppCard: true },
      hs_a: { status: "active", issuedOn: "2026-11-09", funRegistered: true, suppCard: true },
      hs_b: { status: "active", issuedOn: "2026-12-01", funRegistered: true } },
    welcome: { hs_a: E.DINING_HS },
  });
  const both = E.deepMerge(cfg, { cards: { hs_b: { suppCard: true } } });
  const d = "2026-12-16";
  const past = [T({ date: "2026-11-01", card: "citi", category: "retail", amount: 4000 }), T({ date: "2026-12-05", card: "hs_a", category: "dining", amount: 8100 })];
  check("Without the wallet flag A can't use Travel+ B", E.usableBy("hs_b", "a", cfg, d), false);
  check("With the wallet flag A can use Travel+ B", E.usableBy("hs_b", "a", both, d), true);
  check("A at a shop, Travel+ B not in his phone -> Citi", rec(cfg, { date: d, catId: "retail", amount: 300 }, past).pick.id, "citi");
  const shop = rec(both, { date: d, catId: "retail", amount: 300 }, past);
  check("A at a shop, Travel+ B in his phone -> her card, for her welcome bonus", shop.pick.id + " " + shop.mode, "hs_b welcome");
  const dine = rec(both, { date: d, catId: "dining", amount: 400 }, past);
  check("A at a restaurant -> Travel+ B too (her welcome bonus, 5% taken as reached on her card)", dine.pick.id + " " + E.pct(dine.pick.net), "hs_b 5%");
  // The month taken as reached for B's card does not carry over to A's card, which has spent nothing this month.
  const past2 = [T({ date: "2026-11-01", card: "citi", category: "retail", amount: 4000 }), T({ date: "2026-11-20", card: "hs_a", category: "dining", amount: 8100 })];
  const bDine = rec(both, { payer: "b", date: d, catId: "dining", amount: 400 }, past2);
  check("B at a restaurant: Travel+ A keeps its own month (0.4% under HK$6,000)", E.pct(bDine.opts.find((o) => o.id === "hs_a").net), "0.4%");
}

// Hang Seng offers with a saving (`save` in PROMOS): the Travel+ is picked for the money off the bill.
{
  const cfg = E.deepMerge(E.mergeConfig(null), { cards: { citi: { status: "active", approvedOn: "2026-10-26", suppCard: true }, hs_a: { status: "active", issuedOn: "2026-09-01", funRegistered: true }, hs_b: { status: "active", issuedOn: "2026-09-01", funRegistered: true } } });
  const go = (o, c, txns) => E.recommend(Object.assign({ date: "2027-01-20", payer: "a", catId: "dining", amount: 0, flags: {} }, o), E.audit(txns || [], c || cfg).state, c || cfg);
  const line = (r) => r.pick.id + " " + r.mode + " " + (r.pick.offer ? "HK$" + r.pick.offer.off : "no offer");
  check("Offer: HK$400 at Takano Ramen -> Travel+, HK$35 off (Citi 2% without it)", line(go({ place: "Takano Ramen", amount: 400 })) + ", else " + go({ place: "Takano Ramen", amount: 400 }).plain.id, "hs_a offer HK$35, else citi");
  check("Offer: HK$250 there is under its minimum -> Citi", line(go({ place: "Takano Ramen", amount: 250 })), "citi best no offer");
  check("Offer: no amount typed -> Travel+, from HK$550 at Dab-Pa", line(go({ place: "Dab-Pa" })) + " from " + go({ place: "Dab-Pa" }).pick.offer.min, "hs_a offer HK$65 from 550");
  check("Offer: over after its last day", line(go({ place: "Takano Ramen", amount: 400, date: "2027-05-01" })), "citi best no offer");
  check("Offer: B pays with her own plastic card", line(go({ payer: "b", place: "Takano Ramen", amount: 400 })), "hs_b offer HK$35");
  const phone = E.deepMerge(cfg, { cards: { hs_a: { suppCard: true }, hs_b: { status: "planned", issuedOn: "" } } });
  check("Offer: the plastic card can't be in the other person's phone", line(go({ payer: "b", place: "Takano Ramen", amount: 400 }, phone)), "citi best no offer");
  check("Offer: two for one at the Conrad's lunch buffet -> Travel+", line(go({ place: "Garden Café (Conrad)", catId: "dining_hotel" })), "hs_a offer HK$0");
  check("Offer: typing Conrad finds the buffet", E.matchMerchants("conrad", [])[0].name, "Garden Café (Conrad)");
  const trip = (amount, date) => line(go({ place: "Trip.com", catId: "online_hk", amount, date }));
  check("Offer: Trip.com HK$3,000 -> Travel+ with the code, HK$9,000 -> the Red's 4%", trip(3000, "2026-12-03") + " / " + trip(9000, "2026-12-03"), "hs_a offer HK$180 / red_a best no offer");
  check("Offer: Trip.com's code is over on 6 January", E.offerOn("Trip.com", "hs_a", "a", "2027-01-06", 3000), null);
  check("Offer: the set menu to choose instead is named", E.promosFor("Azure 80", "hs_a")[0].more, "40% off a selected menu for 1, with at least 2 guests. Not on public holidays, Chinese New Year's Eve or Valentine's Day.");
  check("Offer: 25 restaurants, 20 with something else to choose", E.MERCHANTS.filter((m) => /^tgg/.test(m.o || "")).length + " " + E.MERCHANTS.filter((m) => /^tgg/.test(m.o || "") && m.more).length, "25 20");
  check("Offer: nothing at other places", line(go({ place: "Sofi & Pasta", amount: 400 })), "citi best no offer");
  const paid = [T({ date: "2027-01-20", card: "hs_a", category: "dining", amount: 400, merchant: "Takano Ramen" }), T({ date: "2027-01-20", card: "hs_a", category: "dining", amount: 400, merchant: "Sofi & Pasta" })];
  const au = E.audit(paid, cfg).byId;
  check("Offer: a bill paid with the offer's card is no mistake", au[paid[0].id].flagged + " " + au[paid[1].id].flagged, "false true");
  const ids = new Set(E.PROMOS.map((p) => p.id).filter(Boolean));
  const used = E.MERCHANTS.flatMap((m) => m.o || []);
  check("Offers: every place has its offer, every offer has places", used.filter((o) => !ids.has(o)).length + " " + [...ids].filter((x) => !used.includes(x)).length, "0 0");
  const list = (p, d, c) => E.offerList(p, d, c || cfg).map((g) => g.names.length).join(" ");
  check("Offers list: hotels, the three steps, tax bills, Trip.com; in January HSBC's Cathay, hotel and Broadway offers", list("b", "2026-12-22") + " | " + list("b", "2027-01-06") + " | " + list("b", "2027-03-01"), "7 5 8 12 1 1 | 7 5 8 12 1 1 1 1 | 5 8 12 1 1");
  // Tax bills: nothing on the other cards; the lead Travel+ gives +FUN Dollars from HK$10,000, until 31 March 2027.
  const both = E.deepMerge(cfg, { cards: { hs_a: { suppCard: true } } });
  const tax = (payer, date, amount) => { const st = E.audit([], both).state, r = E.recommend({ payer, date, catId: "tax", amount, flags: {}, place: "Tax (IRD)" }, st, both); return r.pick.offer ? r.pick.id + " $" + r.pick.offer.off : "none " + r.pick.net; };
  check("Tax: under HK$10,000, no card gives anything", tax("a", "2027-01-15", 8000) + ", " + tax("b", "2027-01-15", 8000), "none 0, none 0");
  check("Tax: from HK$10,000, the lead Travel+ for both", tax("a", "2027-01-15", 12000) + ", " + tax("b", "2027-01-15", 12000), "hs_a $80, hs_a $80");
  check("Tax: the steps", [50000, 100000, 250000, 300000].map((x) => tax("a", "2027-01-15", x)).join(), "hs_a $200,hs_a $300,hs_a $400,hs_a $750");
  check("Tax: over after 31 March", tax("a", "2027-04-01", 60000), "none 0");
  check("Tax: credited later, not taken off the bill", E.offerOn("Tax (IRD)", "hs_a", "a", "2027-01-15", 12000, both).later, "+FUN Dollars");
  check("Travel+ 5–7%: renewed until 30 June 2027", PROMO_END, "2027-06-30");
  check("Offers list: without a Travel+, only HSBC's", E.offerList("a", "2027-01-06", E.mergeConfig(null)).map((g) => g.names.join()).join(" "), "Cathay Pacific Trip.com Broadway");
  // HSBC's codes, read on 1 January 2027: any HSBC card gets them, the Red adds its 4% online.
  const buy = (place, catId, amount, date, o) => line(go(Object.assign({ place, catId, amount, date }, o)));
  check("Cathay: HK$800 off from HK$10,000 with the Red, for both", buy("Cathay Pacific", "online_hk", 12000, "2027-01-08", { flags: { flight: 1 } }) + ", " + buy("Cathay Pacific", "online_hk", 12000, "2027-01-08", { payer: "b", flags: { flight: 1 } }), "red_a offer HK$800, red_b offer HK$800");
  check("Cathay: nothing under HK$10,000, nor in 2028", [E.offerOn("Cathay Pacific", "red_a", "a", "2027-01-08", 9900), E.offerOn("Cathay Pacific", "red_a", "a", "2028-01-02", 12000)].join(), ",");
  check("Trip.com hotels: HK$250 off from HK$1,000, HK$300 from HK$2,500", [999, 1000, 2499, 2500, 9000].map((x) => (E.offerOn("Trip.com", "red_a", "a", "2027-01-05", x) || { off: 0 }).off).join(), "0,250,250,300,300");
  check("Trip.com hotels: on 5 January the Red's code beats the Travel+'s last day", buy("Trip.com", "online_hk", 3000, "2027-01-05"), "red_a offer HK$300");
  check("Trip.com hotels: not on flights, from 5 January to 12 February", [["2027-01-08", { flight: 1 }], ["2027-01-04", {}], ["2027-02-13", {}]].map(([d, f]) => E.offerOn("Trip.com", "red_a", "a", d, 3000, null, f)).join(), ",,");
  check("Broadway: 3%, 4% then 6% extra, each with its most", [3400, 3500, 5000, 8000, 10000, 20000].map((x) => (E.offerOn("Broadway", "easy_a", "a", "2027-01-15", x) || { off: 0 }).off).join(), "0,105,120,320,600,900");
  check("Broadway: a HK$10,000 TV goes on the easy, credited later", buy("Broadway", "home", 10000, "2027-01-15") + " " + E.offerOn("Broadway", "easy_a", "a", "2027-01-15", 10000).later + ", " + buy("Broadway", "home", 10000, "2027-01-15", { payer: "b" }), "easy_a offer HK$600 RewardCash, easy_b offer HK$600");
  check("Broadway: over after 28 February", E.offerOn("Broadway", "easy_a", "a", "2027-03-01", 10000), null);
  check("Klook and HK Express codes are shown, McDonald's stamps go on", [["Klook", "HSBC27AEL"], ["HK Express", "HSBC2701"], ["McDonald's", "stamps"]].map(([n, k]) => E.promosFor(n, "red_a").some((p) => p.text.includes(k) && (!p.until || p.until >= "2027-01-08"))).join(), "true,true,true");
  check("Red partners: Marugame Seimen and Yakiniku Yamagyu", ["marugame", "yamagyu"].map((q) => { const m = E.matchMerchants(q, [])[0]; return m.name + " " + m.cat; }).join(), "Marugame Seimen red8_dining,Yakiniku Yamagyu red8_dining");
}

// Winter promo with two Travel+ cards: the lead card first, a hint when no amount is typed, the bank's own total.
{
  const cfg = E.deepMerge(E.mergeConfig(null), { cards: { citi: { status: "active", approvedOn: "2026-10-26", suppCard: true }, hs_a: { status: "active", issuedOn: "2026-09-01", funRegistered: true }, hs_b: { status: "active", issuedOn: "2026-09-01", funRegistered: true } } });
  const go = (o, c, st) => E.recommend(Object.assign({ date: "2027-01-20", payer: "b", catId: "dining", amount: 600, flags: {} }, o), st || E.audit([], c || cfg).state, c || cfg);
  const say = (r) => r.pick.id + (r.lead ? ", better " + r.lead : "");
  check("Winter: B's own Travel+, but A's comes first when A can pay", say(go({})), "hs_b, better hs_a");
  check("Winter: A's Travel+ also in B's phone -> picked", say(go({}, E.deepMerge(cfg, { cards: { hs_a: { suppCard: true } } }))), "hs_a");
  check("Winter: A pays with the lead card", say(go({ payer: "a" })), "hs_a");
  // A's Travel+ goes into B's phone on 1 January.
  const swap = E.deepMerge(cfg, { cards: { hs_a: { suppCard: true, suppFrom: "2027-01-01" } } });
  check("Shared card from a date: not before it", say(go({ date: "2026-12-31" }, swap)) + " / " + say(go({ date: "2027-01-01" }, swap)), "hs_b, better hs_a / hs_a");
  check("...then small bills still go to the best card", say(go({ date: "2027-01-02", amount: 200 }, swap)) + " " + say(go({ date: "2027-01-02", catId: "retail", amount: 200 }, swap)), "citi citi");
  check("Winter: two for one at a hotel, no amount -> the lead card in B's phone", say(go({ place: "Garden Café (Conrad)", catId: "dining_hotel", amount: 0 }, swap)), "hs_a");
  check("Winter: a plastic-only offer keeps B's own card, but A paying is better", say(go({ place: "Dab-Pa", amount: 700 }, swap)) + " / " + say(go({ place: "Takano Ramen", amount: 0 }, swap)), "hs_b, better hs_a / hs_b");
  check("Winter: nothing about the lead card under HK$500", say(go({ amount: 400 })), "citi");
  const done = E.audit([], cfg).state;
  E.markWinterDone(done, { hs_a: ["2027-01"] });
  check("Winter: once A's month is complete, B's card stands alone", say(go({}, cfg, done)), "hs_b");
  const none = go({ amount: 0 });
  check("Winter: no amount -> Citi, with the Travel+ named from HK$500", none.pick.id + ", big " + none.big.id + " " + Math.round(none.big.back) + ", better " + none.big.lead, "citi, big hs_b 27, better hs_a");
  check("Winter: no such hint after the promo", go({ amount: 0, date: "2027-03-02" }).big, null);
  const bb = (p, d, st) => { const b = E.bigBills(p, d, st || E.audit([], cfg).state, cfg); return b ? b.id + (b.lead ? ", better " + b.lead : "") : "none"; };
  check("Winter: first-screen line for bills of HK$500+", bb("a", "2027-01-20") + " | " + bb("b", "2027-01-20") + " | " + bb("b", "2027-03-02"), "hs_a | hs_b, better hs_a | none");
  // The bank's total on a day replaces a lower one here, and later bills add to it.
  const bank = E.deepMerge(cfg, { hsWinter: { bank: { hs_a: { on: "2026-12-19", total: 30000 } } } });
  const tx = [T({ date: "2026-12-07", card: "hs_a", category: "online_hk", amount: 12000 }), T({ date: "2027-01-06", card: "hs_a", category: "dining", amount: 1000 })];
  const total = (txns, c, d) => E.status(txns, c, d || "2027-01-10").meters.find((x) => x.key === "hsw_hs_a").subs[1].used;
  check("Winter: the bank's total counts, plus the bills after it", total(tx, bank) + " / " + total(tx, cfg) + " / " + total([], bank), "31000 / 13000 / 30000");
  check("Winter: a higher total here stays", total(tx.concat([T({ date: "2026-12-12", card: "hs_a", category: "retail", amount: 40000 })]), bank), 53000);
  // The partner's page: a month marked done has passed HK$6,000, so shops go back to the best card.
  const st = E.audit([], cfg).state;
  st.spendKnown = false;
  E.markWinterDone(st, { hs_b: ["2026-12"] });
  check("Partner page: in a month marked done, shops go to the Citi", E.recommend({ payer: "b", date: "2026-12-15", catId: "retail", amount: 200, flags: {} }, st, cfg).pick.id, "citi");
}


// A Travel+ goal counts only while it can still be met: everyday spending (HK$200 a day each) over the days left, plus
// the days since the last import, which say nothing yet.
{
  const cfg = E.deepMerge(E.mergeConfig(null), {
    cards: { citi: { status: "active", approvedOn: "2026-10-26", suppCard: true },
      hs_a: { status: "active", issuedOn: "2026-11-09", funRegistered: true, suppCard: true, suppFrom: "2027-01-01" },
      hs_b: { status: "active", issuedOn: "2026-12-01", funRegistered: true } },
  });
  // Both welcome bonuses done in December.
  const dec = [["hs_a", "a"], ["hs_b", "b"], ["citi", "a"]].map(([card, payer]) => T({ date: card === "citi" ? "2026-11-05" : "2026-12-10", card, payer, category: "retail", amount: 12000 }));
  const imp = (o) => T(Object.assign({ card: "hs_a", category: "dining", source: "statement" }, o));
  const state = (txns, c) => E.audit(dec.concat(txns), c || cfg).state;
  const go = (txns, q, c) => E.recommend(Object.assign({ date: "2027-01-30", payer: "a", catId: "online_hk", amount: 800, flags: {} }, q), state(txns, c), c || cfg);
  const onlyIf = (r) => (r.notes.find((x) => /^Only if this Travel\+/.test(x)) || "");
  const why = (r, id, re) => r.opts.find((o) => o.id === id).why.some((x) => re.test(x));
  const fresh = [imp({ date: "2027-01-29", amount: 1000 })];
  let r = go(fresh);
  check("Reach: HK$4,200 to go on 30 Jan, imports up to date -> the Red", r.pick.id + " " + E.pct(r.pick.net), "red_a 4%");
  check("...the answer says why", r.notes.some((x) => /would need HK\$4,200 more by 31 Jan/.test(x)) + " " + why(r, "hs_a", /out of reach/), "true true");
  check("...restaurants go to the Citi, for both", go(fresh, { catId: "dining" }).pick.id + " " + go(fresh, { catId: "dining", payer: "b" }).pick.id, "citi citi");
  check("...the note is about the card in B's phone", go(fresh, { catId: "dining", payer: "b" }).notes.some((x) => /HK\$4,200 more/.test(x)), true);
  check("...no line for bills of HK$500 or more on the first screen", E.bigBills("a", "2027-01-30", state(fresh), cfg), null);
  r = go([imp({ date: "2027-01-29", amount: 5300 })]);
  check("Reach: a bill that completes the goal counts to the last day", r.pick.id + " " + (r.pick.net > 0.3) + " " + JSON.stringify(onlyIf(r)), 'hs_a true ""');
  r = go([imp({ date: "2027-01-10", amount: 3000 })], { date: "2027-01-12" });
  check("Reach: early in the month, still on its way", r.pick.id + " " + JSON.stringify(onlyIf(r)), 'hs_a ""');
  r = go([imp({ date: "2027-01-10", amount: 3000 })]);
  check("Reach: 20 days not imported -> the Travel+, with what it must already have", r.pick.id + " " + /about HK\$4,800 this month \(HK\$3,000 recorded, imports up to 10 Jan\).*use the HSBC Red/.test(onlyIf(r)), "hs_a true");
  r = go([]);
  check("Reach: nothing recorded this month says the same", r.pick.id + " " + /about HK\$4,800 this month \(HK\$0 recorded\)/.test(onlyIf(r)), "hs_a true");
  check("Reach: a bill logged by hand is not an import", /imports up to 10 Jan/.test(onlyIf(go([imp({ date: "2027-01-10", amount: 1000 }), T({ date: "2027-01-29", card: "hs_a", category: "dining", amount: 600, source: "manual" })]))), true);
  check("Reach: B's spending goes to the card in her phone, not to both", go(fresh, { payer: "b", catId: "retail" }).pick.id, "citi");
  // HK$60,000 over the whole period: only while it can still be met by 28 Feb.
  const jan = imp({ date: "2027-01-05", amount: 34000 });
  const tot = (date, txns) => Math.round(go(txns, { date, catId: "retail", amount: 1000 }).opts.find((o) => o.id === "hs_a").winter.value);
  check("Reach: the HK$60,000 goal counts early on, not in the last days", tot("2027-02-03", [jan, imp({ date: "2027-02-02", amount: 12000 })]) + " / " + tot("2027-02-27", [jan, imp({ date: "2027-02-26", amount: 500 })]), "13 / 0");
  const done = go([imp({ date: "2027-01-05", amount: 38000 }), imp({ date: "2027-01-29", amount: 600 })], { date: "2027-01-30" }, E.deepMerge(cfg, { hsWinter: { end: "2027-01-31" } }));
  check("Reach: a full month with the HK$60,000 out of reach says the month is earned", why(done, "hs_a", /already earned/) + " " + done.pick.id + " " + done.notes.some((x) => /out of reach/.test(x)), "true red_a false");
  // The partner's page: no spending, so the reason gives the condition instead of figures.
  const solo = state([]);
  solo.spendKnown = false;
  for (const id of ["citi", "hs_a", "hs_b"]) solo.wel[id] = Number.MAX_SAFE_INTEGER;
  r = E.recommend({ date: "2027-01-30", payer: "b", catId: "online_hk", amount: 800, flags: {} }, solo, cfg);
  check("Reach: the partner's page keeps the lead card", r.pick.id + " " + JSON.stringify(onlyIf(r)), 'hs_a ""');
  check("...with the condition, no figures it can't know", why(r, "hs_a", /if this card's bills of HK\$500 or more reach HK\$6,000 this month/) + " " + why(r, "hs_a", /HK\$0/), "true false");

  // The 5% ends on 31 December. If it is extended, both fill the lead card's month while the Winter promo runs.
  const at = (c, payer, date, amount, catId) => { const x = go([], { date, payer, amount, catId: catId || "dining" }, c); return x.pick.id + " " + E.pct(x.pick.net); };
  check("5% ended: restaurants -> the Citi, the lead Travel+ from HK$500", at(cfg, "b", "2027-01-05", 300) + " / " + at(cfg, "b", "2027-01-05", 800).split(" ")[0], "citi 2% / hs_a");
  const ext = E.deepMerge(cfg, { travelPlus: { promoEnd: "2027-12-31" } });
  check("5% extended: B's restaurants go on the lead card in her phone", at(ext, "b", "2027-01-05", 300) + " / " + at(ext, "b", "2027-01-05", 800).split(" ")[0], "hs_a 5% / hs_a");
  check("...shops abroad too", at(ext, "b", "2027-01-05", 400, "abroad_asia7").split(" ")[0], "hs_a");
  check("...A's stay on his own card", at(ext, "a", "2027-01-05", 300), "hs_a 5%");
  check("...after the Winter promo, B is back on her own card", at(ext, "b", "2027-03-05", 300), "hs_b 5%");
  check("...without the lead card in her phone, her own", at(E.deepMerge(ext, { cards: { hs_a: { suppCard: false } } }), "b", "2027-01-05", 300), "hs_b 5%");
  const late = go([imp({ date: "2027-03-30", amount: 1000 })], { date: "2027-03-31", amount: 300, catId: "dining" }, ext);
  check("5% extended: a month out of reach doesn't count on it -> the Citi", late.pick.id + " " + late.monthMode, "citi false");
}

// Red Hot Rewards stop at the end of the registered year.
{
  const cfg = E.mergeConfig(null), st = E.audit([], cfg).state;
  const home = (date) => E.pct(E.rateFor("easy_a", "home", { payer: "a", date, amount: 100, flags: {}, cfg, st }).net);
  check("Red Hot: through the registered year, not after", home("2027-12-31") + " / " + home("2028-01-01"), "2.4% / 0.4%");
}

// What ends soon: the page warns two weeks ahead, once; the monthly check lists everything.
{
  const cfg = E.deepMerge(E.mergeConfig(null), { travelGuru: { a: "go" }, cards: { hs_a: { status: "active", issuedOn: "2026-11-09", funRegistered: true } } });
  const ends = (today, c) => E.status([], c || cfg, today).alerts.filter((a) => a.kind === "ends");
  const keys = (g) => g.map((x) => x.on + ": " + x.items.map((i) => i.key.split("@")[0]).join("+")).join(" | ");
  check("Ends soon: nothing 15 days before", ends("2026-12-16").length, 0);
  const a = ends("2026-12-17");
  check("Ends soon: one alert per date, 14 days before", a.length + " " + a[0].level + " " + a[0].text, "1 warn Ends on 31 Dec: the Travel+ 5–7%, Travel Guru's extra abroad");
  check("Ends soon: the last day says today", /^Ends today: /.test(ends("2026-12-31")[0].text), true);
  check("Ends soon: gone the day after", ends("2027-01-01").some((x) => /5–7%/.test(x.text)), false);
  check("Ends soon: a single offer is named, for information", ends("2027-01-01").map((x) => x.level + " " + x.text).join(" / "), "info Ends on 5 Jan: Trip.com codes (HK$180 off) / info Ends on 10 Jan: HK Express code (15% off)");
  check("Ends soon: \"Got it\" keeps it quiet", ends("2026-12-20", E.deepMerge(cfg, { seenEnds: a[0].ids })).length, 0);
  check("Ends soon: a new end date warns again", ends("2027-12-20", E.deepMerge(cfg, { seenEnds: a[0].ids, travelPlus: { promoEnd: "2027-12-31" } })).some((x) => /5–7%/.test(x.text)), true);
  check("Ends soon: only what these two use", /Guru/.test(ends("2026-12-17", E.deepMerge(cfg, { travelGuru: { a: "" } }))[0].text), false);
  check("Ends soon: Red Hot early enough to register again", ends("2027-11-17").map((x) => x.text).join() + " / " + ends("2027-11-15").length, "Ends on 31 Dec: Red Hot Rewards 5X / 0");
  check("Monthly check: everything that ends within 45 days", keys(E.endsSoon("2027-01-20", null, 45)) + " | " + keys(E.endsSoon("2026-12-23", null, 45)), "2027-02-12: offers | 2027-02-28: winter+offers | 2026-12-31: hs5+guru | 2027-01-05: offers | 2027-01-10: offers");
  // Check of 1 Jan 2027: the Starbucks airport offer renewed to 30 Jun 2027; Trip.com 5% and Expedia ended (McDonald's goes on, no end date).
  check("Offers: Starbucks at the airport renewed to 30 Jun 2027", (E.PROMOS.find((p) => p.n === "Starbucks at the airport") || {}).until, "2027-06-30");
  check("Offers: the ones that ended on 31 Dec 2026 are gone", E.PROMOS.filter((p) => p.until === "2026-12-31").length, 0);
  check("Every offer with an end date has a name for the list", E.PROMOS.filter((p) => p.until && !p.n && !p.title).length, 0);
}

// Card bills: the last statement of each card, what is left to pay and when, and the statements that should be out.
{
  const cfg = E.deepMerge(E.mergeConfig(null), { bills: {
    red_a: { on: "2027-03-02", amount: 1200, due: "2027-03-28", auto: 300 },
    citi: { on: "2027-02-27", amount: 1000.5, due: "2027-03-24" },
    easy_b: { on: "2027-03-06", amount: 500, due: "2027-03-31", auto: "full", note: "Check the account first." },
    hs_b: { on: "2027-03-15", amount: 700, due: "2027-04-12", paidOn: "2027-03-20" },
  } });
  const bills = (today, c) => E.cardBills(c || cfg, today), alerts = (today, c) => E.status([], c || cfg, today).alerts.filter((a) => a.kind === "bill" || a.kind === "statements");
  const b = bills("2027-03-24");
  check("Card bills: soonest first, the paid one kept apart", b.open.map((x) => x.id).join() + " / " + b.list.filter((x) => x.paid).map((x) => x.id).join(), "citi,red_a,easy_b / hs_b");
  check("Card bills: totals to pay, per holder", b.sum.a + " " + b.sum.b + " " + b.sum.all, "2200.5 500 2700.5");
  check("Card bills: due today, then within 5 days", alerts("2027-03-24").map((a) => a.level + " " + a.text).join(" | "), "bad Citi Cash Back: HK$1,000.50 due today | warn HSBC Red · Person A: HK$1,200 due on 28 Mar");
  check("Card bills: says when autopay takes only the minimum", /Autopay takes only HK\$300: pay the full balance yourself/.test(alerts("2027-03-24")[1].sub), true);
  check("Card bills: a full autopay asks for the money the day before, with its note", alerts("2027-03-27").find((a) => a.id === "easy_b").sub, "Autopay takes it all: keep that much in the paying account the day before. Check the account first.");
  check("Card bills: overdue, and a full autopay only to check", alerts("2027-04-01").filter((a) => a.kind === "bill").map((a) => a.level + " " + a.text.replace(/^.*: /, "")).join(" | "), "bad HK$1,000.50 was due on 24 Mar | bad HK$1,200 was due on 28 Mar | info HK$500, autopay was due on 31 Mar");
  const paid = E.deepMerge(cfg, { bills: { citi: { paidOn: "2027-03-24" }, red_a: { paidOn: "2027-03-26" }, easy_b: { paidOn: "2027-03-31" } } });
  check("Card bills: nothing left once all are paid", bills("2027-03-29", paid).open.length + " " + bills("2027-03-29", paid).sum.all + " " + alerts("2027-03-29", paid).length, "0 0 0");
  check("Statements: asks for the next one a month later", alerts("2027-03-30", paid).map((a) => a.level + " " + a.text).join(), "info A new statement is out: Citi Cash Back (27 Mar)");
  check("Statements: more pressing 10 days before it is due", alerts("2027-04-14", paid).map((a) => a.level + " " + a.text + " / " + a.sub.split(". ")[1]).join(), "warn New statements are out: Citi Cash Back (27 Mar), HSBC Red · Person A (2 Apr), HSBC easy · Person B (6 Apr) / The first is due about 24 Apr.");
  const feb = E.deepMerge(E.mergeConfig(null), { bills: { citi: { on: "2027-01-31", amount: 10, due: "2027-01-31" } } });
  check("Statements: the 31st becomes the last day of a shorter month", bills("2027-02-01", feb).list[0].nextOn, "2027-02-28");
  check("Card bills: none without settings", E.status([], E.mergeConfig(null), "2027-03-24").bills.list.length, 0);
  // Points before money: RewardCash on the HSBC bills, +FUN Dollars on the Hang Seng ones.
  const more = E.deepMerge(cfg, { bills: { easy_a: { on: "2027-03-01", amount: 400, due: "2027-03-26", auto: "full" }, hs_b: { paidOn: "" } } });
  const pts = [{ program: "rewardcash", owner: "a", balance: 300, asOf: "2027-03-10" }, { program: "rewardcash", owner: "b", balance: 50.9, asOf: "2027-03-10" },
    { program: "fundollars", owner: "b", balance: 80, asOf: "2027-03-10" }, { program: "yuu", owner: "a", balance: 9000 }];
  const use = (c, list, d) => E.cardBills(c, d || "2027-03-24", list).list.map((x) => x.id + " " + x.pts + "/" + x.left).join(", ");
  check("Bill points: each person's own, on the bills paid by hand first", use(more, pts), "citi 0/1000.5, easy_a 0/400, red_a 300/900, easy_b 50/450, hs_b 80/620");
  check("Bill points: what is over goes to the next bill", use(more, [{ program: "rewardcash", owner: "a", balance: 1500 }]), "citi 0/1000.5, easy_a 300/100, red_a 1200/0, easy_b 0/500, hs_b 0/700");
  check("Bill points: the total they pay", E.cardBills(more, "2027-03-24", pts).sum.pts, 430);
  const how = (id, list) => E.billHow(E.cardBills(more, "2027-03-24", list || pts).list.find((x) => x.id === id));
  check("Bill points: first the points, then the rest", how("red_a"), "First use HK$300 of RewardCash (HSBC Reward+, Pay with RC), then pay the HK$900 left yourself: autopay takes only HK$300.");
  check("Bill points: without autopay", how("hs_b"), "First use HK$80 of +FUN Dollars (Hang Seng app, +FUN Centre, Pay your statement), then pay the HK$620 left.");
  check("Bill points: a full autopay takes the rest", how("easy_b"), "First use HK$50 of RewardCash (HSBC Reward+, Pay with RC). Autopay then takes the HK$450 left: keep that much in the paying account the day before.");
  check("Bill points: enough for the whole bill", /: that pays it all\.$/.test(how("red_a", [{ program: "rewardcash", owner: "a", balance: 5000 }])), true);
  check("Bill points: in the alert, with the bill's date", E.status([], more, "2027-03-24", pts).alerts.find((a) => a.id === "red_a").sub.slice(0, 32), "First use HK$300 of RewardCash (");
  check("Bill points: under 10 +FUN Dollars, nothing to use", use(more, [{ program: "fundollars", owner: "b", balance: 9 }]).split(", ").pop(), "hs_b 0/700");
  const after = E.deepMerge(more, { bills: { red_a: { paidOn: "2027-03-25", pts: 300 } } });
  check("Bill points: those a paid bill used are gone", use(after, pts, "2027-03-25").split(", ")[1], "easy_a 0/400");
  check("Bill points: until a newer balance is noted", use(after, [{ program: "rewardcash", owner: "a", balance: 120, asOf: "2027-03-26" }], "2027-03-26").split(", ")[1], "easy_a 120/280");
}

// Reviewing past bills: an extra that never came is neither counted nor missed, and a bill that a bonus needed is no mistake.
{
  const cfg = E.deepMerge(E.mergeConfig(null), { travelGuru: { a: "go" }, cards: { citi: { status: "active", approvedOn: "2026-09-01", suppCard: true }, hs_a: { status: "active", issuedOn: "2026-11-09", funRegistered: true } }, welcome: { hs_a: E.DINING_HS } });
  const shop = (o) => T(Object.assign({ date: "2026-12-27", category: "abroad_eea", amount: 3500 }, o));
  const few = [T({ date: "2026-12-12", card: "hs_a", category: "dining", amount: 20000 }), shop({ card: "hs_a" })], au = E.audit(few, cfg).byId[few[1].id];
  check("Hindsight: Travel Guru under HK$8,000 -> no HSBC card to regret", au.flagged + " " + E.pct(au.bestNet < 0.005 ? 0 : au.bestNet), "false 0%");
  const easy = [shop({ card: "easy_a", amount: 1000 })], many = easy.concat(shop({ card: "easy_a", amount: 7500, date: "2026-11-20" }));
  check("Hindsight: Travel Guru's 3% counts only once HK$8,000 is reached", E.pct(E.audit(easy, cfg).byId[easy[0].id].net) + " / " + E.pct(E.audit(many, cfg).byId[easy[0].id].net), "−1.5% / 1.5%");
  const meals = [3000, 3000, 2100].map((amount, i) => T({ date: "2026-11-2" + i, card: "hs_a", category: "dining", amount }));
  check("Hindsight: the restaurant bills a dining offer needed are no mistake", meals.map((m) => E.audit(meals, cfg).byId[m.id].flagged).join(), "false,false,false");
  const extra = meals.concat(T({ date: "2026-11-25", card: "hs_a", category: "dining", amount: 900 }), T({ date: "2026-11-26", card: "hs_a", category: "dining", amount: 900 }));
  const later = E.deepMerge(cfg, { cards: { hs_a: { suppCard: true, suppFrom: "2027-01-01" } } }), hers = [3000, 3000, 2100].map((amount, i) => T({ date: "2026-11-2" + i, payer: "b", card: "hs_a", category: "dining", amount }));
  check("Hindsight: the other phone's bills count too, before the card left it and came back", hers.map((m) => E.audit(hers, later).byId[m.id].flagged).join(), "false,false,false");
  const noFun = E.deepMerge(cfg, { cards: { hs_a: { funRegistered: false } } });
  check("Hindsight: a bill beyond what it needed is compared with the best card", E.audit(extra, noFun).byId[extra[4].id].best + " " + E.audit(extra, noFun).byId[extra[0].id].best, "citi hs_a");
}

// +FUN Dollars: 1 pays HK$1 of the card back.
{
  const row = E.pointsSummary([{ program: "fundollars", owner: "a", balance: 1500, expiring: [{ amount: 1500, on: "2028-11-30" }] }], "2026-12-31")[0];
  check("+FUN Dollars: worth HK$1 each, usable, with their end date", row.value + " " + row.usable + " " + E.runLabel(row, row.next), "1500 true 1,500 +FUN Dollars");
}

console.log("\n" + (n - fails) + "/" + n + " passed");
process.exit(fails ? 1 : 0);
