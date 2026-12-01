-- Shared maths for the spawner: which column a lantern drops in and how fast it falls.
local M = {}

function M.column_x(i, width, columns)
	local step = width / columns
	return step * ((i - 1) % columns) + step / 2
end

function M.fall_speed(i)
	return 300 + 40 * (i % 3)
end

return M
