-- player.lua — dt-scaled, diagonal-normalised, arena-clamped mover.
local Player = {}
Player.__index = Player

local ARENA_W, ARENA_H = 640, 360
local MAX_DT = 0.1

function Player.new(x, y, speed)
    return setmetatable({
        x = x or 320,
        y = y or 180,
        speed = speed or 220,
        radius = 10,
    }, Player)
end

function Player:update(dt, input)
    if dt > MAX_DT then dt = MAX_DT end
    input = input or {}
    local dx, dy = 0, 0
    if input.left then dx = dx - 1 end
    if input.right then dx = dx + 1 end
    if input.up then dy = dy - 1 end
    if input.down then dy = dy + 1 end
    if dx ~= 0 and dy ~= 0 then
        local inv = 1 / math.sqrt(2)
        dx, dy = dx * inv, dy * inv
    end
    self.x = self.x + dx * self.speed * dt
    self.y = self.y + dy * self.speed * dt
    local r = self.radius
    if self.x < r then self.x = r end
    if self.x > ARENA_W - r then self.x = ARENA_W - r end
    if self.y < r then self.y = r end
    if self.y > ARENA_H - r then self.y = ARENA_H - r end
end

function Player:draw()
    love.graphics.setColor(0.95, 0.85, 0.4)
    love.graphics.circle("fill", self.x, self.y, self.radius)
end

return Player
