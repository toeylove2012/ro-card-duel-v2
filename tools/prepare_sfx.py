#!/usr/bin/env python3
"""Cuts a delivered sound pack into clips a recipe can be timed with.

    python3 tools/prepare_sfx.py <folder that holds sfx/<pack>/*.mp3: action, special, anime_ult, anime_hits>

The packs come with 30-200 ms of silence or wind-up before the blow, levels 38 dB apart, and some stereo clips whose two sides
cancel out on a phone's single speaker. Each clip is cut so that a blow is heard in its first 30 ms (a whoosh crests about 90 ms in),
levelled to the older sounds, and made mono (from one side where the two cancel). Then run tools/analyze_sfx.py.
"""
import pathlib, subprocess, sys
import numpy as np

OUT = pathlib.Path(__file__).resolve().parent.parent / 'apps/web-client/public/assets/sfx'
SR, LOUD, PEAK = 44100, -11.0, -1.5
# clip: (start s, length s, fade-in ms)
CUT = {
    'action': {
        'whoosh_deep_01': (.60, .42, 40), 'whoosh_quick_02': (.17, .36, 40), 'whoosh_heavy_03': (.21, .52, 40), 'whoosh_sweep_04': (.34, .75, 40), 'whoosh_burst_05': (.52, .48, 40),
        'bass_drop_06': (.375, 1.4, 3), 'bass_impact_07': (.385, 1.5, 3), 'ui_snap_08': (.135, .16, 1), 'hit_sharp_09': (.12, .30, 8), 'bass_pulse_10': (.175, .75, 3), 'bass_slam_11': (.19, 1.0, 3),
        'punch_crisp_12': (.12, .42, 3), 'punch_combo_13': (.045, .82, 3), 'punch_heavy_14': (.064, .42, 2), 'body_slam_15': (.125, 1.2, 2), 'kick_whip_16': (.125, .55, 4), 'strike_heavy_17': (.075, .55, 3),
        'strike_finisher_18': (.155, .62, 3), 'sword_ring_19': (.05, .95, 2), 'sword_clash_20': (.205, .52, 4), 'sub_drop_21': (.74, 1.1, 12), 'gun_cock_22': (.165, .38, 2), 'gun_blast_23': (.048, 1.2, 1), 'quake_boom_24': (.043, 1.9, 2), 'thunder_crack_25': (.25, 1.7, 4)},
    'special': {
        'sp_power_shimmer_01': (.066, 1.6, 2), 'sp_sub_drop_02': (.60, 1.3, 12), 'sp_snap_hit_03': (.155, .15, 1), 'sp_glass_shatter_04': (.022, 1.5, 1), 'sp_glitch_zap_05': (.043, .62, 1), 'sp_whoosh_air_06': (.14, .46, 40),
        'sp_gun_reload_07': (.062, .55, 2), 'sp_cannon_boom_08': (.026, 1.4, 1), 'sp_sword_parry_09': (.105, .95, 3), 'sp_blade_cut_10': (.12, .42, 3), 'sp_anime_punch_11': (.245, .62, 2), 'sp_body_thump_12': (.072, .42, 2),
        'sp_heavy_crunch_13': (.108, .36, 3), 'sp_slap_hit_14': (.085, .26, 3), 'sp_holy_bell_15': (.036, 1.6, 1), 'sp_metal_click_16': (.045, .2, 1), 'sp_gun_cock_17': (.165, .355, 2), 'sp_blade_glint_18': (.02, .5, 1),
        'sp_ghost_wail_19': (.075, 1.5, 6), 'sp_seal_slam_20': (.02, 1.0, 1), 'sp_deep_whoosh_21': (.19, .8, 40)},
    # delivered 23 Dec 2026. Left out: punch_burst_06 (25 dB under the rest, no clear blow), tension_hit_10 and ult_full_release_12 (whole mixed scenes that would run against a film's own cues)
    'anime_hits': {
        'anime_slash_snap_01': (0, .66, 1), 'anime_crisp_impact_02': (.118, .60, 2), 'anime_heavy_strike_03': (.012, 1.0, 2), 'anime_sub_drop_wave_04': (.02, 2.2, 2), 'anime_earth_shatter_05': (.02, 2.2, 2),
        'anime_heavy_slam_07': (.345, 1.0, 3), 'anime_ground_crack_boom_08': (.25, 1.7, 3), 'anime_ult_bass_roar_09': (.295, 2.3, 3), 'anime_blade_ring_11': (.045, .95, 2), 'anime_ult_sub_climax_13': (.005, 2.2, 2)},
    # whole scenes of 2-9 s: only the one blow (or the rise into it) a recipe needs is kept. Left out: sword_parry_02 (a 28 dB quieter wash without a clear clash)
    'anime_ult': {
        'ult_dark_surge_01': (1.25, 1.0, 250), 'ult_atomic_boom_03': (.335, 2.2, 2), 'ult_energy_slash_04': (1.6, .55, 4), 'ult_meteor_slam_05': (.93, 1.7, 3), 'ult_beam_slice_06': (1.88, .95, 6), 'ult_timestop_07': (1.2, 1.7, 2),
        'ult_mega_shockwave_08': (1.83, 1.8, 3), 'ult_bass_double_09': (1.64, 1.2, 3), 'ult_warp_crash_10': (.10, 1.3, 3), 'ult_sub_impact_11': (2.58, .8, 2), 'ult_void_warp_12': (3.40, 1.3, 30), 'ult_deep_boom_13': (.48, 1.9, 2),
        'ult_blade_burst_14': (.96, 1.3, 3), 'ult_sonic_parry_15': (.41, .95, 4), 'ult_beam_roar_16': (.06, 1.3, 25), 'ult_shatter_wave_17': (.91, 1.4, 3), 'ult_heavy_drop_18': (3.27, 1.0, 2), 'ult_element_burst_19': (4.495, 1.6, 3),
        'ult_crystal_break_20': (3.32, 1.2, 2), 'ult_mech_lock_21': (2.525, .80, 1), 'ult_boss_bell_22': (4.535, 2.4, 2), 'ult_slash_combo_23': (1.67, 1.1, 4), 'ult_void_pulse_24': (4.25, 1.2, 4), 'ult_atomic_slice_25': (2.75, .80, 200)}
}


def rms_top(x, ms=50):
    n = int(SR * ms / 1000); p = np.concatenate([[0], np.cumsum(x.astype(np.float64) ** 2)]); n = min(n, len(x) - 1)
    return 10 * np.log10(max(((p[n:] - p[:-n]) / n).max(), 1e-14))


src = pathlib.Path(sys.argv[1])
for pack, clips in CUT.items():
    if not (src / 'sfx' / pack).is_dir(): continue
    (OUT / pack).mkdir(parents=True, exist_ok=True)
    for name, (at, length, fin) in clips.items():
        f = src / 'sfx' / pack / f'sfx_{name}.mp3'; f = f if f.exists() else f.with_name(f'{name}.mp3')
        x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', str(f), '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2)
        x = x[int(at * SR):int((at + length) * SR)]; mid = x.mean(1); one = x[:, int((x[:, 1] ** 2).sum() > (x[:, 0] ** 2).sum())]
        m = one if (mid ** 2).sum() < 0.6 * (one ** 2).sum() else mid
        gain = min(LOUD - rms_top(m), PEAK + 5 - 20 * np.log10(np.abs(m).max() + 1e-9))  # a click may be pushed 5 dB into the limiter, no more
        y = m * 10 ** (gain / 20); a = int(SR * fin / 1000); y[:a] *= np.linspace(0, 1, a) ** 1.5; z = int(len(y) * (.35 if length > .3 else .25)); y[-z:] *= np.cos(np.linspace(0, np.pi / 2, z)) ** 2
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-i', '-', '-af', f'alimiter=limit={10 ** (PEAK / 20):.3f}:attack=1:release=40:level=0:latency=1', '-c:a', 'libmp3lame', '-b:a', '112k', '-write_xing', '1', str(OUT / pack / (f'{name}.mp3' if name.startswith('anime_') else f'sfx_{name}.mp3'))], input=y.astype(np.float32).tobytes(), check=True)
        print(f'{name:24} {gain:+5.1f} dB  {"one side" if m is one else ""}')
