-- tests/main.lua — LÖVE app used as a headless-ish test runner.
local failed = 0
local passed = 0

local function check(name, ok, detail)
    if ok then
        passed = passed + 1
        print("PASS " .. name)
    else
        failed = failed + 1
        print("FAIL " .. name .. ": " .. tostring(detail or "no detail"))
    end
end

local function near(a, b, eps)
    return math.abs(a - b) <= (eps or 1e-6)
end

function love.load()
    local src = love.filesystem.getSource()
    package.path = src .. "/../game/?.lua;" .. package.path

    local Player = require("player")
    local States = require("states")

    -- 1. frame-rate independence: same distance at 30 vs 144 fps
    local p30 = Player.new(100, 100, 200)
    local p144 = Player.new(100, 100, 200)
    for _ = 1, 30 do p30:update(1 / 30, { right = true }) end
    for _ = 1, 144 do p144:update(1 / 144, { right = true }) end
    check("fps-independent distance", near(p30.x, p144.x, 1e-3),
        string.format("30fps=%.4f 144fps=%.4f", p30.x, p144.x))

    -- 2. diagonal not faster
    local pd = Player.new(100, 100, 200)
    for _ = 1, 10 do pd:update(0.1, { right = true, down = true }) end
    local dist = math.sqrt((pd.x - 100) ^ 2 + (pd.y - 100) ^ 2)
    check("diagonal normalised", near(dist, 200, 1e-3), string.format("dist=%.4f", dist))

    -- 3. dt cap
    local pc = Player.new(100, 100, 200)
    pc:update(1.0, { right = true })
    check("dt capped at 0.1", near(pc.x, 120, 1e-6), string.format("x=%.4f", pc.x))

    -- 4. arena clamp
    local pa = Player.new(100, 100, 200)
    for _ = 1, 100 do pa:update(0.1, { right = true, down = true }) end
    check("arena clamp", pa.x <= 640 and pa.y <= 360 and pa.x >= 0 and pa.y >= 0,
        string.format("x=%.2f y=%.2f", pa.x, pa.y))

    -- 5. title -> play on return
    States.switch(States.makeTitle())
    States.keypressed("return")
    local cur = States.current()
    check("title->play on return", cur ~= nil and cur.player ~= nil, "no play state")

    -- 6. pause push/pop keeps play state and freezes updates
    local playState = States.current()
    local px = playState.player.x
    States.keypressed("p")
    local paused = States.current()
    States.update(1.0)
    local frozen = near(playState.player.x, px, 1e-9)
    States.keypressed("p")
    local restored = States.current()
    check("pause push/pop keeps play", paused ~= playState and restored == playState,
        "stack mismatch")
    check("pause freezes updates", frozen, "player moved while paused")

    -- 7. escape from title records quit flag
    States.quitRequested = false
    States.switch(States.makeTitle())
    States.keypressed("escape")
    check("escape from title quits", States.quitRequested == true, "flag not set")

    -- 8. embers reproducible from seed
    States.switch(States.makePlay())
    local a = States.current()
    local first = {}
    for i, e in ipairs(a.embers) do first[i] = { e.x, e.y } end
    States.switch(States.makePlay())
    local b = States.current()
    local same = true
    for i, e in ipairs(b.embers) do
        if not near(e.x, first[i][1], 1e-9) or not near(e.y, first[i][2], 1e-9) then
            same = false
        end
    end
    check("embers reproducible from seed", same, "positions differ")

    -- 9. collecting all embers switches to gameover
    States.switch(States.makePlay())
    local g = States.current()
    for _, e in ipairs(g.embers) do
        g.player.x = e.x
        g.player.y = e.y
        g:update(0)
    end
    local over = States.current()
    check("collect all -> gameover", over ~= g and over.score == 6,
        "score=" .. tostring(over and over.score))

    -- 10. conf.lua sets t.version "11.5"
    local confPath = src .. "/../game/conf.lua"
    local f = io.open(confPath, "r")
    local confOk = false
    if f then
        local chunk = loadstring(f:read("*a"))
        f:close()
        if chunk then
            -- conf.lua defines love.conf(t); run it against a fake love and a fake t
            local fakeLove = {}
            setfenv(chunk, { love = fakeLove })
            chunk()
            local t = { window = {}, modules = {} }
            if type(fakeLove.conf) == "function" then fakeLove.conf(t) end
            confOk = t.version == "11.5" and t.window.width == 640 and t.window.height == 360
        end
    end
    check("conf.lua t.version 11.5", confOk, "version not 11.5")

    -- 11. colors in draw within 0..1
    local colorOk = true
    local colorDetail = ""
    local realSetColor = love.graphics.setColor
    love.graphics.setColor = function(r, g, b, a)
        local vals = { r, g, b, a }
        for i = 1, 4 do
            local v = vals[i]
            if v ~= nil and (v < 0 or v > 1) then
                colorOk = false
                colorDetail = "channel " .. i .. "=" .. tostring(v)
            end
        end
    end
    local savedRect = love.graphics.rectangle
    local savedCircle = love.graphics.circle
    local savedPrint = love.graphics.print
    love.graphics.rectangle = function() end
    love.graphics.circle = function() end
    love.graphics.print = function() end
    for _, maker in ipairs({ "makeTitle", "makePlay", "makePause", "makeGameover" }) do
        local s = States[maker](3)
        if s.enter then s:enter(3) end
        if s.draw then s:draw() end
    end
    love.graphics.setColor = realSetColor
    love.graphics.rectangle = savedRect
    love.graphics.circle = savedCircle
    love.graphics.print = savedPrint
    check("draw colors in 0..1", colorOk, colorDetail)

    -- 12. colorFromBytes
    local r, g, b = love.math.colorFromBytes(255, 128, 0)
    check("colorFromBytes", near(r, 1, 0.01) and near(g, 0.5, 0.01) and near(b, 0, 0.01),
        string.format("%.3f %.3f %.3f", r, g, b))

    -- 14. speed is pixels per second: 60 steps of 1/60 move exactly `speed`
    local ps = Player.new(100, 100, 220)
    for _ = 1, 60 do ps:update(1 / 60, { right = true }) end
    check("speed in px per second", near(ps.x, 320, 1e-6), string.format("x=%.4f", ps.x))

    -- 15. pause sits on top of play; both draw, only pause gets input
    States.switch(States.makePlay())
    States.keypressed("p")
    check("pause pushed over play", #States.stack == 2, "depth=" .. #States.stack)
    States.keypressed("p")
    check("pause popped", #States.stack == 1, "depth=" .. #States.stack)

    -- 16. gameover -> return starts a fresh run with score 0
    States.switch(States.makeGameover(6))
    States.keypressed("return")
    local fresh = States.current()
    check("gameover restarts fresh run", fresh.score == 0 and #fresh.embers == 6, "score=" .. tostring(fresh.score))

    -- 17. main.lua only wires callbacks (thin main), all of them defined
    local mf = io.open(src .. "/../game/main.lua", "r")
    local mchunk = loadstring(mf:read("*a")); mf:close()
    local quits = 0
    local fake = { graphics = love.graphics, keyboard = love.keyboard, event = { quit = function() quits = quits + 1 end }, math = love.math }
    setfenv(mchunk, setmetatable({ love = fake, require = function(n) return n == "states" and States or require(n) end }, { __index = _G }))
    mchunk()
    check("main.lua defines the callbacks", type(fake.load) == "function" and type(fake.update) == "function"
        and type(fake.draw) == "function" and type(fake.keypressed) == "function", "missing callback")
    -- 18. escape really quits: the flag set by a state reaches love.event.quit
    fake.load()
    fake.keypressed("escape")
    fake.update(0)
    check("escape quits via love.event.quit", quits == 1, "quits=" .. quits)
    States.quitRequested = false

    print(string.format("SUMMARY %d passed, %d failed", passed, failed))
    love.event.quit(failed > 0 and 1 or 0)
end
