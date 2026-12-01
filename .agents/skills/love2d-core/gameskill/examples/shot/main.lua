-- shot/main.lua: render one frame of the play state and save it as a PNG.
-- Usage: love shot <absolute-output.png>
local States
local out = "shot.png"
local taken = false

function love.load(args)
    if args and args[1] then out = args[1] end
    local src = love.filesystem.getSource()
    package.path = src .. "/../game/?.lua;" .. package.path
    States = require("states")
    States.switch(States.makePlay())
    local play = States.current()
    for _ = 1, 20 do
        play.player:update(1 / 60, { right = true, down = true })
    end
end

function love.draw()
    States.draw()
    if taken then return end
    taken = true
    love.graphics.captureScreenshot(function(img)
        local f = assert(io.open(out, "wb"))
        f:write(img:encode("png"):getString())
        f:close()
        love.event.quit(0)
    end)
end
