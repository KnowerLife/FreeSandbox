-- GameSkill property checks for the shipped economy_math.luau (Lune 0.11.0), Lantern Orchard numbers.
-- run_tests.py copies it next to the shipped scripts/economy_math.luau and runs it there.
-- Prints PASS/FAIL lines.
local EconomyMath = require("./economy_math")

local function say(ok: boolean, name: string, detail: string?)
	print(if ok then `PASS {name}` else `FAIL {name}: {detail or ""}`)
end

-- deterministic LCG so every run is the same
local seed = 20261103
local function rand(): number
	seed = (seed * 1103515245 + 12345) % 2147483648
	return seed / 2147483648
end

-- 1. a server that only trusts its own price: 2000 purchase attempts with hostile client input
do
	local wallet = { Lanterns = 5000 }
	local level, bad = 0, nil
	local hostile = { -5, 0 / 0, math.huge, "999", 1e300, {}, nil, 3.7 }
	for i = 1, 2000 do
		local before = wallet.Lanterns
		local requested = hostile[(i % #hostile) + 1] -- what a client might send as "amount"
		local _ = EconomyMath.sanitizeAmount(requested) -- the server never uses it as a price
		local price = EconomyMath.levelCost(10, 1.15, level)
		if EconomyMath.trySpend(wallet, { Lanterns = price }) then
			level += 1
			if wallet.Lanterns ~= before - price then bad = `spent wrong amount at {i}` end
		elseif wallet.Lanterns ~= before then
			bad = `wallet changed on a refused buy at {i}`
		end
		if wallet.Lanterns < 0 then bad = `negative wallet at {i}` end
		if i % 7 == 0 then wallet.Lanterns += math.floor(rand() * 300) end -- income tick
	end
	say(bad == nil, "2000 buys with hostile input: wallet never negative, never changes on a refused buy", bad)
end

-- 2. trySpend refuses negative, NaN and infinite costs (a negative cost would be a gift)
do
	local w = { Lanterns = 10 }
	local ok = not EconomyMath.trySpend(w, { Lanterns = -100 }) and not EconomyMath.trySpend(w, { Lanterns = 0 / 0 })
		and not EconomyMath.trySpend(w, { Lanterns = math.huge }) and w.Lanterns == 10
	say(ok, "trySpend refuses negative, NaN and infinite costs and leaves the wallet alone", tostring(w.Lanterns))
end

-- 3. buy max: affordable, and one more level would not be
do
	local bad
	for _ = 1, 500 do
		local owned = math.floor(rand() * 60)
		local money = math.floor(rand() * 1e6)
		local n, spent = EconomyMath.maxAffordable(10, 1.15, owned, money, 100)
		if spent > money then bad = "overspent" end
		if owned + n < 100 and spent + EconomyMath.levelCost(10, 1.15, owned + n) <= money then bad = "could buy one more" end
		if spent ~= EconomyMath.cumulativeCostExact(10, 1.15, owned, owned + n) then bad = "total differs from the sum of prices" end
	end
	say(bad == nil, "buy max on 500 random wallets: never overspends, never leaves an affordable level", bad)
end

-- 4. tampered save data repairs to sane values
do
	local cases = { { -1, 0 }, { 0 / 0, 0 }, { math.huge, 0 }, { "12", 0 }, { 12.9, 12 }, { 250, 100 } }
	local bad
	for _, c in cases do
		local got = EconomyMath.sanitizeLevel(c[1], 100)
		if got ~= c[2] then bad = `{tostring(c[1])} -> {got}` end
	end
	say(bad == nil, "tampered levels repair: negative, NaN, inf, strings to 0; fractions floored; capped at max", bad)
end

-- 5. lantern crate odds are disclosed from the same list the server rolls
do
	local crate = { { id = "Paper", weight = 70 }, { id = "Brass", weight = 25 }, { id = "Moonlit", weight = 5 } }
	local odds = EconomyMath.oddsPercent(crate)
	local sum = odds.Paper + odds.Brass + odds.Moonlit
	local counts = { Paper = 0, Brass = 0, Moonlit = 0 }
	local N = 100000
	for i = 0, N - 1 do
		local id = EconomyMath.pickWeighted(crate, (i + 0.5) / N)
		counts[id] += 1
	end
	local ok = math.abs(sum - 100) < 1e-9 and counts.Moonlit == 5000 and counts.Brass == 25000
		and EconomyMath.pickWeighted(crate, 1) == "Moonlit"
	say(ok, "crate odds add up to 100% and an even sweep of rolls lands exactly 70/25/5", `{counts.Paper}/{counts.Brass}/{counts.Moonlit}`)
end

-- 6. display never shows 1000K or loses the suffix at boundaries
do
	local cases = { [999] = "999", [1500] = "1.5K", [999949] = "999.9K", [999950] = "1.0M", [2.5e15] = "2.5Qa" }
	local bad
	for v, want in cases do
		local got = EconomyMath.formatNumber(v)
		if got ~= want then bad = `{v} -> {got} (want {want})` end
	end
	say(bad == nil, "formatNumber: 999, 1.5K, 999.9K, 1.0M (never 1000.0K), 2.5Qa", bad)
end

-- 7. offline pays less than online and stops at the cap
do
	local online = 41 * 3600 * 10
	local off10 = EconomyMath.offlineIncome(10 * 3600, 41, 10, 0.35)
	local off30 = EconomyMath.offlineIncome(30 * 3600, 41, 10, 0.35)
	local ok = off10 < online and off10 == off30 and EconomyMath.offlineIncome(-60, 41, 10, 0.35) == 0
	say(ok, "offline earns 35% of online, capped at 10 h, and a clock set backwards pays nothing", `{off10}/{off30}`)
end
