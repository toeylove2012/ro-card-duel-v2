// Flambe for Everyone: the fire itself. ONE file for both engines, so the comparison is fair:
// Godot includes it (flambe.gdshader), the web board imports it as text (apps/web-client/src/classic/fx/flambe.js).
// Plain GLSL that both understand. The host defines vec4 N(vec2): the tiling noise (r soft, g fine, b cracks).
// p = stage units (1600 x 900, y down), t = seconds since the card was played.
float fl_ease(float x) { x = clamp(x, 0.0, 1.0); return 1.0 - pow(1.0 - x, 2.4); }
float fl_pour(float t) { return mix(-260.0, 1960.0, smoothstep(0.30, 1.22, t)); }                      // the brandy runs over the stone
float fl_blue(float t) { return mix(-120.0, 2150.0, fl_ease((t - 1.17) / 0.62)); }                    // the alcohol catches: blue, low and quick
float fl_gold(float t) { return mix(-420.0, 2250.0, clamp((t - 1.41) / 0.64, 0.0, 1.0)); }            // the big wave rolls after it
float fl_surge(float t) { return t < 2.0 ? 0.0 : exp(-(t - 2.0) * 4.2) * smoothstep(2.0, 2.05, t); } // 2.0: it all goes up, the damage lands
float fl_left(float t) { return 1.0 - smoothstep(2.17, 2.80, t); }                                    // the orange burns down ...
float fl_last(float t) { return 1.0 - smoothstep(2.70, 3.40, t); }                                    // ... and leaves the blue for a moment

vec3 fl_ramp(float v) {
	vec3 c = mix(vec3(0.50, 0.05, 0.02), vec3(0.93, 0.27, 0.03), smoothstep(0.00, 0.14, v));
	c = mix(c, vec3(1.0, 0.56, 0.08), smoothstep(0.12, 0.34, v));
	c = mix(c, vec3(1.0, 0.83, 0.30), smoothstep(0.32, 0.62, v));
	return mix(c, vec3(1.0, 0.98, 0.84), smoothstep(0.62, 1.05, v));
}
// premultiplied colour: rgb light, a how much of the board it hides
vec4 flambe(vec2 p, float t) {
	vec4 acc = vec4(0.0);
	float gold = fl_gold(t), blue = fl_blue(t), surge = fl_surge(t), left = fl_left(t), last = fl_last(t);
	// 1. brandy on the floor: a thin amber film with bright ripples
	float pn = N(vec2(p.x / 700.0, p.y / 420.0 + t * 0.10)).r, wet = smoothstep(0.0, 60.0, fl_pour(t) - p.x + (pn - 0.5) * 260.0);
	float band = smoothstep(150.0, 205.0, p.y + (pn - 0.5) * 90.0) * smoothstep(500.0, 455.0, p.y + (pn - 0.5) * 70.0);
	wet *= band * (1.0 - smoothstep(1.45, 1.95, t));
	float rip = N(vec2(p.x / 900.0 + t * 0.22, p.y / 260.0 - t * 0.10)).r, lip = smoothstep(120.0, 20.0, abs(fl_pour(t) - p.x + (pn - 0.5) * 260.0 - 40.0)), shine = 0.85 * smoothstep(0.62, 0.90, rip) + 0.5 * smoothstep(0.020, 0.0, abs(rip - 0.55)) + 0.7 * lip;
	acc = vec4(vec3(0.46, 0.19, 0.03) * 0.40 + vec3(1.0, 0.74, 0.34) * shine * 0.42, 0.40) * wet;
	// 2. four rows of flame, the far one first
	for (int i = 0; i < 4; i++) {
		float fi = float(i), s = fi * 0.37 + 0.11, wob = N(vec2(p.x / 1500.0 + s * 2.0, s)).r - 0.5, gy = 206.0 + fi * 84.0 + wob * 78.0, y = gy - p.y, stag = (N(vec2(s, fi * 0.29)).b - 0.4) * 120.0 + sin(fi * 2.4) * 45.0;
		if (y < -60.0) { continue; }
		float foot = smoothstep(-26.0, 10.0, y + (N(vec2(p.x / 260.0 + s, s)).g - 0.5) * 34.0);
		// orange: a wave with a crest that leans the way it runs
		float H = 215.0 + 22.0 * fi, q = max(y, 0.0) / H, lean = 135.0 * (1.0 - smoothstep(1.95, 2.25, t));
		float xs = p.x - lean * q * (0.6 + 0.4 * q), beh = gold + stag - xs, on = smoothstep(0.0, 110.0, beh), cr = (beh - 190.0) / 170.0, crest = exp(-cr * cr);
		float tall = on * (0.40 + 0.95 * crest * (1.0 - smoothstep(1.95, 2.15, t)) + 1.05 * surge) * left;
		float n = N(vec2(xs / 760.0 + s, y / 1050.0 + t * 0.62 + s)).r * 0.60 + N(vec2(xs / 330.0 - s, y / 470.0 + t * 1.35)).g * 0.40;
		float v = tall * 1.12 - q + (n - 0.5) * (0.75 + 1.1 * q) * min(1.0, tall * 2.5) - (1.0 - on) - (1.0 - min(1.0, left * 4.0));
		float a = smoothstep(0.0, 0.055, v) * foot;
		vec3 c = fl_ramp(v * (0.92 - 0.42 * surge) - q * 0.06) * mix(0.80, 1.0, fi / 3.0);
		c = mix(c, vec3(0.20, 0.42, 1.0) * (0.55 + 0.9 * v), smoothstep(0.24, 0.02, q) * 0.72 * smoothstep(0.75, 0.25, v));            // the foot of a brandy flame is blue
		c += vec3(1.0, 0.45, 0.12) * 0.55 * smoothstep(0.075, 0.0, abs(v - 0.05)) * a * 0.5;                                           // a lit rim, like the painted cards
		acc = vec4(c * a, a * 0.96) + acc * (1.0 - a * 0.96);
		float halo = smoothstep(-0.75, 0.05, v) * min(1.0, tall * 1.5) * smoothstep(-60.0, 40.0, y); acc.rgb += vec3(1.0, 0.36, 0.07) * halo * halo * (1.0 - a) * (0.20 + 0.25 * surge);
		// blue: runs ahead, comes back when the orange is gone
		float bb = blue + stag * 0.6 - p.x, bon = smoothstep(0.0, 70.0, bb), bh = (34.0 + 92.0 * smoothstep(0.30, 0.72, N(vec2(p.x / 900.0 + s * 3.1, s + t * 0.10)).g)) + 60.0 * exp(-bb * bb / 26000.0);
		float bn = N(vec2(p.x / 250.0 - s, y / 420.0 + t * 0.95 + s)).g * 0.6 + N(vec2(p.x / 560.0 + s, y / 600.0 + t * 0.55)).r * 0.4;
		float bv = bon * last - max(y, 0.0) / bh + (bn - 0.5) * 1.5 * last - (1.0 - bon) - (1.0 - last) * 1.2;
		float ba = 0.86 * smoothstep(0.0, 0.50, bv) * foot * smoothstep(1.15, 1.21, t);
		vec3 bc = mix(vec3(0.05, 0.16, 0.92), vec3(0.22, 0.62, 1.0), smoothstep(0.10, 0.75, bv)); bc = mix(bc, vec3(0.80, 0.95, 1.0), smoothstep(0.80, 1.35, bv));
		ba *= 1.0 - 0.72 * a; ba *= 1.0 - 0.8 * surge; acc = vec4(bc * ba, ba * 0.62) + acc * (1.0 - ba * 0.62);
	}
	float sx = fl_pour(t) + 34.0 + (N(vec2(p.y / 420.0 - t * 2.4, t * 0.3)).g - 0.5) * 34.0, sy = (p.y - 176.0) / 190.0, sw = mix(13.0, 25.0, sy) * smoothstep(0.24, 0.40, t) * (1.0 - smoothstep(1.02, 1.20, t));
	float sd = (p.x - sx) / max(sw, 0.01), sa = smoothstep(1.0, 0.72, abs(sd)) * step(0.0, sy) * smoothstep(1.12, 0.90, sy) * step(0.5, sw);
	vec3 sc = mix(vec3(0.62, 0.25, 0.04), vec3(1.0, 0.70, 0.26), smoothstep(0.9, 0.0, abs(sd + 0.25))) + vec3(1.0, 0.92, 0.70) * smoothstep(0.26, 0.05, abs(sd + 0.34)) * 0.6;
	return vec4(sc * sa * 0.92, sa * 0.92) + acc * (1.0 - sa * 0.92);
}
// light the fire throws on whatever stands at p: rgb to multiply the painting with (added to the ambient)
vec3 fl_light(vec2 p, float t, float flick) {
	float w = (p.y - 330.0) / 290.0, yb = exp(-w * w), g = smoothstep(-260.0, 160.0, fl_gold(t) - p.x) * smoothstep(1.41, 1.53, t) * fl_left(t), b = smoothstep(-200.0, 100.0, fl_blue(t) - p.x) * smoothstep(1.17, 1.27, t) * fl_last(t);
	return (vec3(1.45, 0.62, 0.16) * g * (0.85 + 1.25 * fl_surge(t)) + vec3(0.10, 0.34, 1.05) * b * (1.0 - 0.75 * g)) * yb * flick;
}
// ---------- the pan (3D). n = normal towards the eye (+z), o = place on the pan, id = what it is made of ----------
vec3 pan_shade(vec3 n, vec3 o, float id, float t) {
	n = normalize(n); vec3 r = vec3(2.0 * n.z * n.x, 2.0 * n.z * n.y, 2.0 * n.z * n.z - 1.0);                      // what it mirrors: a bright sky, a dark horizon, warm stone
	float wob = (N(o.xz / 260.0 + 0.3).r - 0.5) * 0.22, ry = r.y + wob, sky = smoothstep(0.05, 0.60, ry), hor = smoothstep(0.16, 0.02, abs(ry - 0.02)), spec = pow(max(0.0, dot(n, normalize(vec3(-0.42, 0.62, 0.66)))), 26.0);
	float fire = smoothstep(1.17, 1.5, t) * max(0.0, -r.y * 0.8 + 0.25);
	vec3 c;
	if (id > 2.5) { c = mix(vec3(0.10, 0.09, 0.10), vec3(0.42, 0.38, 0.36), sky) + spec * 0.55; }                      // iron
	else if (id > 1.5) { float w = N(o.xz / 420.0 + vec2(t * 0.45, -t * 0.3)).g; c = mix(vec3(0.55, 0.20, 0.03), vec3(1.0, 0.62, 0.18), smoothstep(0.3, 0.8, w)) + vec3(1.0, 0.9, 0.6) * smoothstep(0.03, 0.0, abs(w - 0.6)) * 0.6; } // brandy
	else if (id > 0.5) { c = mix(vec3(0.34, 0.25, 0.20), vec3(0.98, 0.88, 0.74), sky * 0.8 + 0.1) * (1.0 - 0.45 * hor) + spec * 0.5; }   // tin
	else { c = mix(vec3(0.40, 0.13, 0.06), vec3(1.0, 0.60, 0.34), sky) * (1.0 - 0.60 * hor) + vec3(0.55, 0.20, 0.07) * smoothstep(-0.1, -0.8, ry) + vec3(1.0, 0.86, 0.66) * spec; } // copper
	c += vec3(0.25, 0.45, 1.0) * fire * 0.7 * step(id, 1.5);
	return mix(vec3(0.10, 0.045, 0.03), c, smoothstep(0.02, 0.30, n.z));                                             // a dark edge, like the painted board
}
