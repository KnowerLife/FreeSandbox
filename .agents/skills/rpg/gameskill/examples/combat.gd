extends RefCounted
# Ratio mitigation damage with ±10% variance, 1.5x crit, round once at the end.

const K: float = 100.0

static func damage(attack: float, defense: float, rng: RandomNumberGenerator, crit: bool) -> int:
	var mitigation: float = defense / (defense + K)
	var dmg: float = attack * (1.0 - mitigation)
	dmg *= rng.randf_range(0.9, 1.1)
	if crit:
		dmg *= 1.5
	return maxi(1, int(round(dmg)))
