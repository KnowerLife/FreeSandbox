-- states.lua — screen-state manager: title, play, pause, gameover.
local Player = require("player")

local States = { stack = {}, quitRequested = false, seed = 1337 }

local function top()
    return States.stack[#States.stack]
end

function States.current() return top() end

function States.push(state)
    table.insert(States.stack, state)
    if state.enter then state:enter() end
end

function States.pop()
    local s = table.remove(States.stack)
    if s and s.leave then s:leave() end
    return s
end

function States.switch(state)
    while #States.stack > 0 do States.pop() end
    States.push(state)
end

function States.update(dt)
    local s = top()
    if s and s.update then s:update(dt) end
end

function States.draw()
    for _, s in ipairs(States.stack) do
        if s.draw then s:draw() end
    end
end

function States.keypressed(key)
    local s = top()
    if s and s.keypressed then s:keypressed(key) end
end

-- ---- title ----
local title = {}
function title:enter() self.t = 0 end
function title:update(dt) self.t = self.t + dt end
function title:draw()
    love.graphics.setColor(0.1, 0.1, 0.15)
    love.graphics.rectangle("fill", 0, 0, 640, 360)
    love.graphics.setColor(1, 1, 1)
    love.graphics.print("LAMP KEEPER", 260, 140)
    love.graphics.print("Press Enter to play", 250, 180)
end
function title:keypressed(key)
    if key == "return" then
        States.switch(States.makePlay())
    elseif key == "escape" then
        States.quitRequested = true
    end
end

-- ---- play ----
local play = {}
function play:enter()
    self.player = Player.new(320, 180, 220)
    self.score = 0
    self.embers = {}
    local rng = love.math.newRandomGenerator(States.seed)
    for i = 1, 6 do
        self.embers[i] = {
            x = 40 + rng:random() * 560,
            y = 40 + rng:random() * 280,
            r = 8,
            alive = true,
        }
    end
end
function play:update(dt)
    local input = {
        left = love.keyboard.isDown("left"),
        right = love.keyboard.isDown("right"),
        up = love.keyboard.isDown("up"),
        down = love.keyboard.isDown("down"),
    }
    self.player:update(dt, input)
    for _, e in ipairs(self.embers) do
        if e.alive then
            local dx = e.x - self.player.x
            local dy = e.y - self.player.y
            local rr = e.r + self.player.radius
            if dx * dx + dy * dy <= rr * rr then
                e.alive = false
                self.score = self.score + 1
            end
        end
    end
    if self.score >= #self.embers then
        States.switch(States.makeGameover(self.score))
    end
end
function play:draw()
    love.graphics.setColor(0.08, 0.09, 0.12)
    love.graphics.rectangle("fill", 0, 0, 640, 360)
    for _, e in ipairs(self.embers) do
        if e.alive then
            love.graphics.setColor(1, 0.55, 0.15)
            love.graphics.circle("fill", e.x, e.y, e.r)
        end
    end
    self.player:draw()
    love.graphics.setColor(1, 1, 1)
    love.graphics.print("Score: " .. self.score, 10, 10)
end
function play:keypressed(key)
    if key == "p" then
        States.push(States.makePause())
    elseif key == "escape" then
        States.quitRequested = true
    end
end

-- ---- pause ----
local pause = {}
function pause:draw()
    love.graphics.setColor(0, 0, 0, 0.5)
    love.graphics.rectangle("fill", 0, 0, 640, 360)
    love.graphics.setColor(1, 1, 1)
    love.graphics.print("PAUSED - press P", 260, 170)
end
function pause:keypressed(key)
    if key == "p" then States.pop() end
end

-- ---- gameover ----
local gameover = {}
function gameover:enter(score) self.score = score or self.score or 0 end
function gameover:draw()
    love.graphics.setColor(0.1, 0.05, 0.05)
    love.graphics.rectangle("fill", 0, 0, 640, 360)
    love.graphics.setColor(1, 1, 1)
    love.graphics.print("ALL EMBERS KEPT - " .. self.score, 240, 160)
    love.graphics.print("Press Enter to restart", 250, 190)
end
function gameover:keypressed(key)
    if key == "return" then
        States.switch(States.makePlay())
    elseif key == "escape" then
        States.quitRequested = true
    end
end

function States.makeTitle() return setmetatable({}, { __index = title }) end
function States.makePlay() return setmetatable({}, { __index = play }) end
function States.makePause() return setmetatable({}, { __index = pause }) end
function States.makeGameover(score)
    local s = setmetatable({}, { __index = gameover })
    s.score = score or 0
    return s
end

return States
