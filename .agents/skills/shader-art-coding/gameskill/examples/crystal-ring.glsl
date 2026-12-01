// Crystal Ring
// Animated title-screen backdrop for an original cave-exploration game
// GLSL ES 3.00 fragment shader (Shadertoy-style, library inlined by bundler)
// @render time=4.0

#define DEBUG_MODE 0   // 0 final | 1 ring distance field | 5 layer masks

// Art controls
const float RING_RADIUS = 0.62;
const float SHARD_COUNT = 7.0;
const float SPIN_SPEED = 0.12;
const float MIST_SPEED = 0.04;
const float GLOW = 0.55;
const vec3 BG_TOP = vec3(0.012, 0.025, 0.055);
const vec3 BG_BOTTOM = vec3(0.004, 0.010, 0.028);
const vec3 CRYSTAL = vec3(0.35, 0.85, 1.0);
const vec3 MIST_COLOR = vec3(0.22, 0.34, 0.52);

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
    vec2 uv = (2.0 * fragCoord - iResolution.xy) / iResolution.y;
    float px = 2.0 / iResolution.y;

    // Decode sRGB colours to linear
    vec3 bgTop = srgbToLinear(BG_TOP);
    vec3 bgBottom = srgbToLinear(BG_BOTTOM);
    vec3 crystal = srgbToLinear(CRYSTAL);
    vec3 mistColor = srgbToLinear(MIST_COLOR);

    // Background gradient
    float bgMix = clamp(uv.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 col = mix(bgBottom, bgTop, bgMix);

    // Drifting mist (lower half)
    vec2 mistUv = uv * 2.2 + vec2(iTime * MIST_SPEED, -iTime * MIST_SPEED * 0.6);
    float mist = fbm(mistUv, 5);
    float mistMask = smoothstep(0.25, -0.55, uv.y) * (0.5 + 0.5 * mist);
    col = mixOklab(col, mistColor, mistMask * 0.8);

    // Crystal ring
    float spin = iTime * SPIN_SPEED;
    vec2 ringUv = rot2(spin) * uv;
    vec2 polar = domPolar(ringUv, SHARD_COUNT);
    float shardDist = sdStar(polar - vec2(RING_RADIUS, 0.0), 0.16, 4, 2.6);
    float ringMask = fillAA(shardDist, px);

    // Glow around ring
    float ringDist = abs(length(uv) - RING_RADIUS);
    float glow = exp(-ringDist * 6.0) * GLOW;
    col += crystal * glow * 0.35;

    // Crystal colour with violet tint
    vec3 violet = mixOklab(crystal, vec3(0.55, 0.25, 0.85), 0.35);
    col = mixOklab(col, violet, ringMask * 0.9);
    col += crystal * ringMask * 0.6;

    // Twinkling dust motes
    vec2 gridUv = uv * 14.0;
    vec2 cell = floor(gridUv);
    vec3 h3 = hash32(cell);
    vec2 local = fract(gridUv) - 0.2 - 0.6 * h3.xy;   // one mote per cell, off-centre
    float h1 = hash12(cell + 0.37);
    float twinkle = 0.5 + 0.5 * sin(iTime * (1.5 + h3.z * 3.0) + h3.x * 6.2831);
    float dustDist = sdCircle(local, 0.035 + h3.y * 0.04) / 14.0;   // back to screen units for fillAA
    float dustMask = fillAA(dustDist, px) * twinkle * step(0.82, h1);
    col += crystal * dustMask * 0.5;

    #if DEBUG_MODE == 1
        // Ring signed distance field
        float band = 0.5 + 0.5 * sin(shardDist * 40.0);
        col = mix(vec3(0.05, 0.02, 0.08), vec3(0.1, 0.9, 0.9), band);
    #elif DEBUG_MODE == 5
        // Layer masks: mist (r), ring (g), dust (b)
        col = vec3(mistMask, ringMask, dustMask);
    #endif

    // Colour pipeline
    col *= 1.15; // exposure
    col = tonemapAgX(col);
    col = linearToSrgb(col);
    col += ditherTPDF(fragCoord, iFrame);

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}

// Tuning:
// RING_RADIUS - distance of crystal shards from centre
// SHARD_COUNT - number of crystal shards around the ring
// SPIN_SPEED  - rotation speed of the ring
// MIST_SPEED  - drift speed of the background mist
// GLOW        - intensity of the cyan-violet glow around the ring
// BG_TOP / BG_BOTTOM - cave-blue background gradient colours
// CRYSTAL     - base colour of the crystal shards
// MIST_COLOR  - colour of the drifting mist
