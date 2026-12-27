class_name Meter extends RefCounted
# The same numbers as the web meter (fpsMeter.js): FPS, longest frame of the last second, p95 of the last 600 frames; and of one recorded run.
var ring := PackedFloat32Array(); var seen := 0; var last := 0; var worst := 0.0; var frames := 0; var t0 := 0; var text := "..."; var fresh := false
var run := PackedFloat32Array(); var recording := false
func _init() -> void: ring.resize(600)
static func p95(a: PackedFloat32Array) -> float:
	if a.is_empty(): return 0.0
	var s := a.duplicate(); s.sort(); return s[mini(int(s.size() * 0.95), s.size() - 1)]
func tick() -> void:
	var now := Time.get_ticks_usec(); var dt := (now - last) / 1000.0
	if last == 0 or dt > 1000.0: last = now; t0 = now; frames = 0; worst = 0.0; return
	last = now; frames += 1; worst = maxf(worst, dt); ring[seen % 600] = dt; seen += 1
	if recording: run.append(dt)
	if now - t0 >= 500000:
		text = Kit.T("%d FPS\nlongest %d ms · p95 %d ms", "%d FPS\nเฟรมช้าสุด %d ms · p95 %d ms") % [roundi(frames * 1e6 / (now - t0)), roundi(worst), roundi(p95(ring.slice(0, mini(seen, 600))))]
		t0 = now; frames = 0; worst = 0.0; fresh = true
func start_run() -> void: run.clear(); recording = true
func end_run() -> Dictionary:
	recording = false; var late := 0; var top := 0.0
	for v in run: late += int(v > 17.5); top = maxf(top, v)
	return {"p95": p95(run), "worst": top, "late": late, "n": run.size()}
