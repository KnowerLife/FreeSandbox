Fixtures for the ccgs-map-systems Lantern Moth example.

Content judgement (whether a system is truly needed, whether a description is
good) is NOT parsed from prose. Fixtures carry explicit fields (systems, deps,
priority, gate_verdict, pr_scope_verdict) that stand in for the agent's
judgement, as noted in map_systems.py.

good_lantern_moth.json   - valid full-mode index; exercises layers, bottleneck, leaf.
good_minimal_brief.json  - minimal workflow + solo mode; gates skipped, CONCERNS/OPTIMISTIC.
bad_cycle.json           - circular dependency; must be rejected (Phase 3c).
bad_extra_column.json    - enumeration table widened with Description; rejected (fixed contract).
bad_missing_concept.json - no concept/brief; Phase 1 fails with the clear message.
=== END ===
