const http = require('http');
const PORT = process.env.PORT || 3000;

const cache = new Map();
const CACHE_MS = 5 * 60 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fetchJSON(url) {
  return fetch(url, { headers: { Accept: 'application/json' } }).then((res) => {
    return res.text().then((body) => ({ status: res.status, body: body }));
  });
}

async function getGames(userId) {
  const r = await fetchJSON(
    'https://games.roblox.com/v2/users/' + userId + '/games?accessFilter=public&limit=50'
  );
  const data = JSON.parse(r.body);
  return data.data || [];
}

async function tryGamepassEndpoints(universeId) {
  const urls = [
    'https://games.roblox.com/v1/games/' + universeId + '/game-passes?limit=100',
    'https://apis.roblox.com/game-passes/v1/game-passes?universeId=' + universeId + '&pageSize=100',
    'https://develop.roblox.com/v1/universes/' + universeId + '/list-gamepasses?limit=100'
  ];
  const results = [];
  for (const u of urls) {
    try {
      const r = await fetchJSON(u);
      results.push({ url: u, status: r.status, body: r.body.slice(0, 500) });
    } catch (e) {
      results.push({ url: u, error: String(e) });
    }
  }
  return results;
}

async function getItems(userId) {
  const cached = cache.get(userId);
  if (cached && Date.now() - cached.fetchedAt < CACHE_MS) return cached.items;
  const games = await getGames(userId);
  const items = [];
  for (const game of games) {
    const results = await tryGamepassEndpoints(game.id);
    for (const r of results) {
      if (r.status === 200) {
        try {
          const data = JSON.parse(r.body);
          const list = data.data || data.gamePasses || [];
          for (const gp of list) {
            items.push({ id: gp.id, name: gp.name, type: 'gamepass', gameName: game.name });
          }
          break;
        } catch (e) {}
      }
    }
    await sleep(500);
  }
  try {
    const r = await fetchJSON(
      'https://catalog.roblox.com/v1/search/items/details?Category=All&CreatorType=User&CreatorTargetId=' + userId + '&Limit=30'
    );
    const data = JSON.parse(r.body);
    for (const it of data.data || []) {
      items.push({ id: it.id, name: it.name, type: 'clothing' });
    }
  } catch (e) {}
  cache.set(userId, { items: items, fetchedAt: Date.now() });
  return items;
}

const server = http.createServer(async function (req, res) {
  const url = new URL(req.url, 'http://localhost');
  res.setHeader('Access-Control-Allow-Origin', '*');

  if (url.pathname === '/debug') {
    const userId = parseInt(url.searchParams.get('userId'));
    if (!userId) { res.end('userId required'); return; }
    try {
      const games = await getGames(userId);
      const out = { games: games.map(g => ({ id: g.id, name: g.name })) };
      if (games.length > 0) {
        out.gamepassTests = await tryGamepassEndpoints(games[0].id);
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(out, null, 2));
    } catch (e) {
      res.end(String(e));
    }
    return;
  }

  if (url.pathname === '/items') {
    const userId = parseInt(url.searchParams.get('userId'));
    if (!userId) { res.writeHead(400); res.end('userId required'); return; }
    try {
      const items = await getItems(userId);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(items));
    } catch (e) {
      res.writeHead(500); res.end(String(e));
    }
    return;
  }

  res.end('Booth backend running!');
});

server.listen(PORT, function () { console.log('Listening on ' + PORT); });
