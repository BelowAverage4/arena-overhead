/* GLSL lives in ./shaders/*.glsl and is the source of truth.
 * It is used directly by the WebGL fallback, and transpiled to TSL by the
 * Three.js transpiler addon for the WebGPU path. */

import common from "./shaders/common.glsl?raw";
import fullscreenVert from "./shaders/fullscreen.vert.glsl?raw";
import atmosphereFrag from "./shaders/atmosphere.frag.glsl?raw";
import skyFrag from "./shaders/sky.frag.glsl?raw";
import taaFrag from "./shaders/taa.frag.glsl?raw";
import compositeFrag from "./shaders/composite.frag.glsl?raw";
import birdVert from "./shaders/bird.vert.glsl?raw";
import birdFrag from "./shaders/bird.frag.glsl?raw";

const withCommon = (s: string) => s.replace("//__COMMON__", common);

export const FULLSCREEN_VERT = fullscreenVert;
export const ATMOSPHERE_FRAG = atmosphereFrag;
export const SKY_FRAG = withCommon(skyFrag);
export const TAA_FRAG = withCommon(taaFrag);
export const COMPOSITE_FRAG = withCommon(compositeFrag);
export const BIRD_VERT = birdVert;
export const BIRD_FRAG = birdFrag;
