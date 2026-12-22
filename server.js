const express = require("express");
const app = express();

async function fetchJSON(url) {
	const res = await fetch(url);
	if (!res.ok) throw new Error(res.status + " for " + url);
	return res.json();
}

// Step 1: user ki saari public experiences (pagination ke saath)
// FIXED: games.roblox.com/v2 endpoint (purana apis.roblox.com/develop-api kaam nahi karta)
async function getUserUniverses(userId) {
	const universes = [];
	let cursor = "";
	do {
		let url = `https://games.roblox.com/v2/users/${userId}/games?accessFilter=Public&limit=50&sortOrder=Asc`;
		if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
		const json = await fetchJSON(url);
		universes.push(...(json.data || []));
		cursor = json.nextPageCursor || "";
	} while (cursor);
	return universes;
}

// Step 2: ek experience ke saare gamepasses
async function getUniverseGamePasses(universeId, gameName) {
	const passes = [];
	let cursor = "";
	do {
		let url = `https://games.roblox.com/v1/games/${universeId}/game-passes?limit=100&sortOrder=Asc`;
		if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
		const json = await fetchJSON(url);
		for (const gp of json.data || []) {
			passes.push({
				id: gp.id,
				name: gp.name,
				type: "gamepass",
				price: gp.priceInRobux ?? gp.price ?? 0,
				game: gameName,
			});
		}
		cursor = json.nextPageCursor || "";
	} while (cursor);
	return passes;
}

app.get("/items", async (req, res) => {
	const userId = parseInt(req.query.userId);
	if (!userId) return res.status(400).json({ error: "userId required" });
	try {
		const universes = await getUserUniverses(userId);
		console.log(`user ${userId}: ${universes.length} experiences mili`);
		const all = [];
		for (const uni of universes) {
			try {
				const passes = await getUniverseGamePasses(uni.id, uni.name);
				console.log(`universe ${uni.id} (${uni.name}): ${passes.length} gamepasses`);
				all.push(...passes);
				if (all.length >= 200) break; // safety limit
			} catch (e) {
				console.error(`universe ${uni.id} fail:`, e.message);
			}
			// FIXED: rate-limit safety — har universe ke baad thoda wait
			await new Promise(r => setTimeout(r, 500));
		}
		res.json(all);
	} catch (e) {
		console.error("items error:", e.message);
		res.status(500).json({ error: e.message });
	}
});

app.get("/", (req, res) => res.send("donation backend running"));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log("listening on " + port));
]]
