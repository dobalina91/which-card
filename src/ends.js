// What to check on the 1st of the month: node ends.js [days, default 45] [YYYY-MM-DD, default today in Hong Kong]
// Prints the rules and offers of engine.js that end within that many days, or ended within the last ones (a bank may
// renew late), with their number in MAINTENANCE.md ("Monthly check of the rules"), and whether the full list is due.
const E = require("./engine.js");
const days = Number(process.argv[2]) || 45;
const today = process.argv[3] || process.env.TODAY || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const RULE = { hs5: 5, guru: 13, redhot: 2, winter: 15, offers: 10 };
const FULL = ["01", "04", "07", "10"];

function print(title, groups) {
  console.log(title + ":");
  for (const g of groups) for (const x of g.items) {
    const rule = RULE[x.key.split("@")[0]];
    if (!rule) throw new Error("No rule number for " + x.key);
    console.log("  " + g.on + "  [rule " + rule + "] " + (x.offers ? "offers: " + x.offers.join(", ") : x.name));
  }
  if (!groups.length) console.log("  nothing");
}
print("Ends within " + days + " days of " + today, E.endsSoon(today, null, days));
print("Ended in the last " + days + " days (renewed?)", E.endsSoon(E.addDays(today, -days), null, days - 1));
console.log(FULL.includes(today.slice(5, 7)) ? "Full list: due this month." : "Full list: not this month (January, April, July, October).");
