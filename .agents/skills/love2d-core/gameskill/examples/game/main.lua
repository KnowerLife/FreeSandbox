-- main.lua — thin: delegate every callback to the state manager.
local States = require("states")

function love.load()
    love.graphics.setBackgroundColor(0.08, 0.09, 0.12)
    States.switch(States.makeTitle())
end

function love.update(dt)
    States.update(dt)
    -- states only raise a flag; the real quit happens here, once per frame
    if States.quitRequested then love.event.quit() end
end

function love.draw()
    States.draw()
end

function love.keypressed(key)
    States.keypressed(key)
end

function love.mousepressed(x, y, button)
    if button == 1 then
        States.keypressed("return")
    end
end
