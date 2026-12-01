# Makes short test tones in code so the example ships no audio files.
class_name Tone

static func make(freq: float, secs: float, amp := 0.5, loop := false) -> AudioStreamWAV:
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = 44100
	var n := int(44100 * secs)
	var d := PackedByteArray()
	d.resize(n * 2)
	for i in n:
		d.encode_s16(i * 2, int(32767 * amp * sin(TAU * freq * i / 44100.0)))
	w.data = d
	if loop:
		w.loop_mode = AudioStreamWAV.LOOP_FORWARD
		w.loop_end = n
	return w
