extends SceneTree

const VN = preload("res://vn.gd")

var failed: int = 0

func check(name: String, ok: bool, detail: String = "") -> void:
	if ok:
		print("PASS ", name)
	else:
		failed += 1
		print("FAIL ", name, ": ", detail)

func _initialize() -> void:
	_run()

func _run() -> void:
	# 1. Script parses into nodes and labels
	var vn: VN = VN.new()
	vn.load_script(VN.demo_script())
	check("script_parses", vn.nodes.size() > 0 and vn.labels.has("start"), "nodes=%d" % vn.nodes.size())

	# 2. Start lands on first line
	vn.start()
	check("start_on_line", vn.current_kind() == "line" and vn.current_speaker() == "Aster", vn.current_kind())

	# 3. Typewriter reveal: partial then full
	vn.tick_reveal(5)
	var partial: String = vn.visible_text()
	check("typewriter_partial", partial.length() == 5 and partial != vn.current_text(), partial)
	vn.tick_reveal(1000)
	check("typewriter_full", vn.visible_text() == vn.current_text(), vn.visible_text())

	# 4. Backlog appended once on completion
	check("backlog_appended", vn.backlog.size() == 1, "size=%d" % vn.backlog.size())

	# 5. Seen text tracked
	check("seen_tracked", vn.seen.has("l1"), str(vn.seen.keys()))

	# 6. Advance to next line
	vn.advance()
	check("advance_line", vn.current_speaker() == "Bram", vn.current_speaker())

	# 7. First advance completes reveal, second advances (pitfall: not trapped)
	vn.tick_reveal(2)
	vn.advance()
	var completed: bool = vn.visible_text() == vn.current_text()
	vn.advance()
	check("advance_completes_then_moves", completed and vn.current_kind() == "choice", vn.current_kind())

	# 8. Choice presented with all options
	var opts: Array = vn.visible_choices()
	check("choice_options", opts.size() == 3, "n=%d" % opts.size())

	# 9. Choice sets flag and jumps
	vn.choose(0)
	check("choice_sets_flag", int(vn.vars.get("affection", 0)) == 2, str(vn.vars))

	# 10. Branch target reached
	check("choice_jumps", vn.current_text().begins_with("You always"), vn.current_text())

	# 11. Rollback restores state
	var before_aff: int = int(vn.vars.get("affection", 0))
	vn.tick_reveal(1000)
	vn.advance()
	vn.rollback()
	check("rollback_restores", int(vn.vars.get("affection", 0)) == before_aff, str(vn.vars))

	# 12. Save/load resumes exact position (pitfall: save-anywhere)
	var save: Dictionary = vn.save_state()
	var vn2: VN = VN.new()
	vn2.load_script(VN.demo_script())
	vn2.load_state(save)
	check("save_load_position", vn2.pc == vn.pc and vn2.current_text() == vn.current_text(), "pc %d vs %d" % [vn2.pc, vn.pc])

	# 13. Save/load restores variables and seen
	check("save_load_vars", int(vn2.vars.get("affection", 0)) == int(vn.vars.get("affection", 0)) and vn2.seen.has("l1"), str(vn2.vars))

	# 14. Skip only read text (pitfall: skipping unread)
	var vn3: VN = VN.new()
	vn3.load_script(VN.demo_script())
	vn3.start()
	vn3.tick_reveal(1000)
	vn3.advance()
	vn3.tick_reveal(1000)
	vn3.advance()
	# now at choice; go through help branch
	vn3.choose(0)
	vn3.tick_reveal(1000)
	vn3.advance()
	# at merge -> warm line l7 (unseen)
	var skipped: int = vn3.skip_read()
	check("skip_stops_at_unseen", skipped == 0 and vn3.current_kind() == "line", "skipped=%d kind=%s" % [skipped, vn3.current_kind()])

	# 15. Skip fast-forwards seen lines
	var vn4: VN = VN.new()
	vn4.load_script(VN.demo_script())
	vn4.start()
	vn4.tick_reveal(1000)
	vn4.advance()
	vn4.tick_reveal(1000)
	vn4.advance()
	vn4.choose(0)
	vn4.tick_reveal(1000)
	vn4.advance()
	vn4.tick_reveal(1000)
	vn4.advance()
	# now at l8 (seen? no) - mark l8 seen by completing
	vn4.tick_reveal(1000)
	# rollback to l7 and mark seen
	vn4.rollback()
	vn4.tick_reveal(1000)
	vn4.advance()
	vn4.tick_reveal(1000)
	# now at end; go back to start via new run with seen preserved
	var vn5: VN = VN.new()
	vn5.load_script(VN.demo_script())
	vn5.start()
	vn5.seen = vn4.seen.duplicate(true)
	vn5.tick_reveal(1000)
	vn5.advance()
	var sk: int = vn5.skip_read()
	check("skip_reads_seen", sk >= 1, "skipped=%d" % sk)

	# 16. Backlog cap respected
	var vn6: VN = VN.new()
	vn6.load_script(VN.demo_script())
	vn6.backlog_cap = 2
	vn6.start()
	for i in 5:
		vn6.tick_reveal(1000)
		vn6.advance()
	check("backlog_cap", vn6.backlog.size() <= 2, "size=%d" % vn6.backlog.size())

	# 17. Condition gating on choices
	var vn7: VN = VN.new()
	var script: Array = [
		{"kind": "line", "id": "a", "speaker": "X", "text": "hi"},
		{"kind": "choice", "options": [
			{"text": "locked", "cond": {"var": "affection", "op": ">=", "value": 5}},
			{"text": "open"},
		]},
		{"kind": "end"},
	]
	vn7.load_script(script)
	vn7.start()
	vn7.tick_reveal(1000)
	vn7.advance()
	check("choice_gated", vn7.visible_choices().size() == 1, "n=%d" % vn7.visible_choices().size())

	# 18. Ending selection via flag threshold (reactivity)
	var vn8: VN = VN.new()
	vn8.load_script(VN.demo_script())
	vn8.start()
	vn8.tick_reveal(1000)
	vn8.advance()
	vn8.tick_reveal(1000)
	vn8.advance()
	vn8.choose(0)  # affection=2 -> warm route
	vn8.tick_reveal(1000)
	vn8.advance()
	check("flag_branch_warm", vn8.current_text().begins_with("Stay close"), vn8.current_text())

	# 19. Rollback empty returns false
	var vn9: VN = VN.new()
	vn9.load_script(VN.demo_script())
	vn9.start()
	check("rollback_empty", vn9.rollback() == false, "should be false")

	# 20. End node reached
	var vn10: VN = VN.new()
	vn10.load_script(VN.demo_script())
	vn10.start()
	for i in 20:
		if vn10.is_end():
			break
		if vn10.is_choice():
			vn10.choose(0)
		else:
			vn10.tick_reveal(1000)
			vn10.advance()
	check("reaches_end", vn10.is_end(), vn10.current_kind())

	quit(1 if failed > 0 else 0)
