// server.js - Donation Booth Backend (Node.js, koi dependency nahi)
const https = require("https");
const http = require("http");

function getJSON(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { "User-Agent": "DonationBooth/1.0" } }, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
    }).on("error", reject);
  });
}

async function getUserGamepasses(userId) {
  const passes = [];
  try {
    let cursor = "";
    while (true) {
      const games = await getJSON(`https://games.roblox.com/v2/users/${userId}/games?accessFilter=Public&limit=50&cursor=${encodeURIComponent(cursor)}`);
      for (const game of games.data || []) {
        try {
          let pc = "";
          while (true) {
            const pd = await getJSON(`https://games.roblox.com/v1/games/${game.id}/game-passes?limit=100&cursor=${encodeURIComponent(pc)}`);
            for (const p of pd.data || []) {
              passes.push({ id: p.id, name: p.name, price: p.priceInRobux || 0, type: "gamepass" });
            }
            if (pd.nextPageCursor) pc = pd.nextPageCursor; else break;
          }
        } catch (e) {}
      }
      if (games.nextPageCursor) cursor = games.nextPageCursor; else break;
    }
  } catch (e) {}
  return passes;
}

async function getUserClothing(userId) {
  try {
    const data = await getJSON(`https://catalog.roblox.com/v1/search/items/details?category=Clothing&creatorType=1&creatorTargetId=${userId}&limit=100`);
    return (data.data || []).map((it) => ({ id: it.id, name: it.name, price: it.price || 0, type: "clothing" }));
  } catch (e) { return []; }
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/items") {
    const userId = parseInt(url.searchParams.get("userId"));
    if (!userId) { res.writeHead(400); return res.end("userId required"); }
    const [passes, clothing] = await Promise.all([getUserGamepasses(userId), getUserClothing(userId)]);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify([...passes, ...clothing]));
  } else { res.writeHead(404); res.end("not found"); }
}).listen(3000, () => console.log("Donation backend running on port 3000"));