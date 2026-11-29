// ../../skeleton/src/registry/index.ts
var VOICE_TABLE = [
	{
		label: "low hum",
		hz: 294,
		wave: "triangle"
	},
	{
		label: "high chime",
		hz: 587,
		wave: "sine"
	},
	{
		label: "buzz",
		hz: 440,
		wave: "square"
	},
	{
		label: "bright bell",
		hz: 784,
		wave: "triangle"
	}
];
/** Vibration patterns in ms (on, off, on, ...). One per voice, so each differs by feel. */
var HAPTIC_TABLE = [
	[
		250,
		120,
		250
	],
	[
		60,
		60,
		60
	],
	[
		120,
		80,
		120,
		80,
		120
	],
	[400]
];
var RegistrationError = class extends Error {
	missing;
	constructor(message, missing = []) {
		super(message);
		this.missing = missing;
		this.name = "RegistrationError";
	}
};
var humanise = (name) => name.trim().replace(/[-_]+/g, " ").toLowerCase();
var capitalise$1 = (text) => text.charAt(0).toUpperCase() + text.slice(1);
var blank = (text) => text !== void 0 && text.trim() === "";
function validSound(s) {
	return Number.isFinite(s.hz) && s.hz > 0;
}
function toRange(width, name) {
	const range = typeof width === "number" ? [width, width] : width;
	const [lo, hi] = range;
	if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo <= 0 || hi < lo) throw new RegistrationError(`Object '${name}' needs a width above zero, like 0.2 or [0.1, 0.3].`);
	return range;
}
function createRegistry(options = {}) {
	const defs = /* @__PURE__ */ new Map();
	const voices = options.voices ?? VOICE_TABLE;
	const hapticTable = options.haptics && options.haptics.length > 0 ? options.haptics : HAPTIC_TABLE;
	const pickVoice = (name) => {
		const used = [...defs.values()].map((d) => d.sound);
		const pitchFree = (v) => !used.some((u) => u.hz === v.hz);
		const timbreFree = (v) => !used.some((u) => u.wave === v.wave);
		const both = voices.findIndex((v) => pitchFree(v) && timbreFree(v));
		if (both >= 0) return {
			voice: voices[both],
			index: both,
			sharesTimbre: false
		};
		const pitchOnly = voices.findIndex(pitchFree);
		if (pitchOnly >= 0) return {
			voice: voices[pitchOnly],
			index: pitchOnly,
			sharesTimbre: true
		};
		throw new RegistrationError(`Object '${name}' has no unused voice left. Give it its own sound, like { hz: 523, wave: 'sine' }.`, ["sound"]);
	};
	return {
		define(rawName, options = {}) {
			const name = rawName.trim();
			if (name === "") throw new RegistrationError("An object needs a name.");
			if (defs.has(name)) throw new RegistrationError(`Object '${name}' is already defined.`);
			const width = options.width === void 0 ? void 0 : toRange(options.width, name);
			const missing = [];
			if (blank(options.say)) missing.push("say");
			if (blank(options.caption)) missing.push("caption");
			if (options.sound !== void 0 && !validSound(options.sound)) missing.push("sound");
			if (missing.length > 0) throw new RegistrationError(`Object '${name}' has no ${missing.map((m) => ({
				sound: "sound",
				say: "spoken name",
				caption: "caption"
			})[m]).join(" and no ")}.`, missing);
			let sound;
			let autoSound = false;
			let sharesTimbre = false;
			let haptic;
			if (options.sound !== void 0) {
				sound = {
					hz: options.sound.hz,
					wave: options.sound.wave
				};
				haptic = options.haptic ?? hapticTable[defs.size % hapticTable.length];
			} else {
				const picked = pickVoice(name);
				sound = {
					hz: picked.voice.hz,
					wave: picked.voice.wave
				};
				autoSound = true;
				sharesTimbre = picked.sharesTimbre;
				haptic = options.haptic ?? hapticTable[picked.index % hapticTable.length];
			}
			const def = {
				name,
				...width ? { width } : {},
				say: options.say?.trim() ?? humanise(name),
				caption: options.caption?.trim() ?? capitalise$1(humanise(name)),
				sound,
				haptic,
				draw: options.draw ?? null,
				autoSound,
				sharesTimbre
			};
			defs.set(name, def);
			return def;
		},
		get: (name) => defs.get(name),
		names: () => [...defs.keys()],
		kinds: () => [...defs.values()].flatMap((d) => d.width ? [{
			name: d.name,
			width: d.width
		}] : []),
		sharedTimbres() {
			const list = [...defs.values()];
			const pairs = [];
			for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (list[i].sound.wave === list[j].sound.wave) pairs.push([list[i].name, list[j].name]);
			return pairs;
		}
	};
}
createRegistry();
/** Every whole number in range, split by the rule. Throws, in plain words, if either side is empty. */
function lessonPools(lesson) {
	const [lo, hi] = lesson.values;
	if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo > hi) throw new Error(`Lesson '${lesson.title}' needs whole numbers for values, like [1, 36].`);
	const share = lesson.targetShare ?? .5;
	if (!(share >= .1 && share <= .9)) throw new Error(`Lesson '${lesson.title}' needs a targetShare between 0.1 and 0.9.`);
	const targets = [];
	const distractors = [];
	for (let v = lo; v <= hi; v++) (lesson.isTarget(v) ? targets : distractors).push(v);
	if (targets.length === 0 || distractors.length === 0) throw new Error(`Lesson '${lesson.title}' needs at least one target and one distractor between ${lo} and ${hi}.`);
	return {
		targets,
		distractors
	};
}
/** The share of a lesson's range (from its low end) each ease uses: 0 is all of it, 2 the easiest part. */
var EASE_SHARES = [
	1,
	.7,
	.45
];
/**
* The easier end of a pool of numbers, lowest first, for an ease of 0, 1 or 2. Never empty, and always
* from the pool it was given, so the numbers still follow the lesson's rule and stay in the stage's own range.
*/
function easePool(pool, ease) {
	const share = EASE_SHARES[Math.max(0, Math.min(EASE_SHARES.length - 1, Math.round(ease)))];
	const sorted = [...pool].sort((a, b) => a - b);
	const keep = Math.min(sorted.length, Math.max(Math.min(2, sorted.length), Math.ceil(sorted.length * share)));
	return sorted.slice(0, keep);
}
var DEFAULT_TIMING = {
	airtime: .85,
	beat: .4,
	halfWidth: .06,
	gap: [2.3, 3],
	firstStart: 6.5,
	obstaclesPerLevel: 12,
	landingMargin: .25,
	rates: {
		slow: .6,
		medium: .8,
		fast: 1
	},
	onBeat: true
};
/** Fill in the defaults and reject numbers that cannot work, in plain words. */
function resolveTiming(overrides = {}) {
	const timing = {
		...DEFAULT_TIMING,
		...stripUndefined$3(overrides)
	};
	const positive = (name, value) => {
		if (!Number.isFinite(value) || value <= 0) throw new Error(`Timing '${name}' must be a number above zero.`);
	};
	positive("airtime", timing.airtime);
	positive("beat", timing.beat);
	positive("halfWidth", timing.halfWidth);
	positive("firstStart", timing.firstStart);
	if (!Number.isFinite(timing.landingMargin) || timing.landingMargin < 0) throw new Error("Timing 'landingMargin' must be zero or more.");
	if (!Number.isInteger(timing.obstaclesPerLevel) || timing.obstaclesPerLevel < 1) throw new Error("Timing 'obstaclesPerLevel' must be a whole number of at least 1.");
	if (!(timing.gap[0] > 0) || timing.gap[1] < timing.gap[0]) throw new Error("Timing 'gap' must be [min, max] with min above zero and max at least min.");
	for (const speed of [
		"slow",
		"medium",
		"fast"
	]) positive(`rates.${speed}`, timing.rates[speed]);
	return timing;
}
function stripUndefined$3(obj) {
	return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== void 0));
}
var DEFAULT_KINDS = [{
	name: "grave",
	width: [.16, .3]
}, {
	name: "fence",
	width: [.12, .24]
}];
/** An obstacle you must jump, as opposed to one you must let pass. */
var isSolid = (o) => o.solid !== false;
/** Press at t0 clears the obstacle if a <= t0 <= b. */
function takeoffWindow(o, timing = DEFAULT_TIMING) {
	return {
		a: o.start + o.width + timing.halfWidth - timing.airtime,
		b: o.start - timing.halfWidth
	};
}
/** The fourth beat: the middle of the take-off window. */
function idealPress(o, timing = DEFAULT_TIMING) {
	const { a, b } = takeoffWindow(o, timing);
	return (a + b) / 2;
}
/** The three countdown beeps, at J-3*beat, J-2*beat and J-beat. */
function cueTimes(o, timing = DEFAULT_TIMING) {
	const j = idealPress(o, timing);
	return [
		j - 3 * timing.beat,
		j - 2 * timing.beat,
		j - timing.beat
	];
}
/** Convert running seconds to real seconds at a speed. */
function toRealSeconds(running, speed, timing = DEFAULT_TIMING) {
	return running / timing.rates[speed];
}
/** Width of the take-off window in real milliseconds at a speed. */
function windowMs(o, speed, timing = DEFAULT_TIMING) {
	const { a, b } = takeoffWindow(o, timing);
	return toRealSeconds(b - a, speed, timing) * 1e3;
}
/** Small, fast, seedable PRNG. Returns floats in [0, 1). */
function mulberry32(seed) {
	let a = seed >>> 0;
	return () => {
		a = a + 1831565813 >>> 0;
		let t = a;
		t = Math.imul(t ^ t >>> 15, t | 1);
		t ^= t + Math.imul(t ^ t >>> 7, t | 61);
		return ((t ^ t >>> 14) >>> 0) / 4294967296;
	};
}
/** Same seed and options always give the same level (Requirement 7.2). */
function generateLevel(seed, options = {}) {
	const timing = resolveTiming(options.timing);
	const kinds = options.kinds ?? DEFAULT_KINDS;
	const count = options.count ?? timing.obstaclesPerLevel;
	if (kinds.length === 0) throw new Error("A level needs at least one obstacle kind.");
	const rawPools = options.lesson ? lessonPools(options.lesson) : void 0;
	const ease = options.ease ?? 0;
	const pools = rawPools ? {
		targets: easePool(rawPools.targets, ease),
		distractors: easePool(rawPools.distractors, ease)
	} : void 0;
	const minPress = options.minPressGap;
	const share = options.lesson?.targetShare ?? .5;
	const rand = mulberry32(seed);
	const obstacles = [];
	let start = timing.firstStart;
	const targetAt = [];
	if (pools) {
		const targets = count >= 4 ? Math.min(count - 2, Math.max(2, Math.round(count * share))) : Math.round(count * share);
		for (let i = 0; i < count; i++) targetAt.push(i < targets);
		for (let i = count - 1; i > 0; i--) {
			const j = Math.floor(rand() * (i + 1));
			[targetAt[i], targetAt[j]] = [targetAt[j], targetAt[i]];
		}
	}
	const half = (width) => (width - timing.airtime) / 2;
	let phase = 0;
	const onPulse = (lo, hi, width) => {
		const kMin = Math.ceil((lo + half(width) - phase) / timing.beat - 1e-9);
		const kMax = Math.floor((hi + half(width) - phase) / timing.beat + 1e-9);
		if (kMax < kMin) return lo + draw * (hi - lo);
		const k = kMin + Math.min(kMax - kMin, Math.floor(draw * (kMax - kMin + 1)));
		return phase + k * timing.beat - half(width);
	};
	let prevEnd = null;
	let prevPress = null;
	let draw = 0;
	for (let index = 0; index < count; index++) {
		const kind = kinds[Math.min(kinds.length - 1, Math.floor(rand() * kinds.length))];
		const width = kind.width[0] + rand() * (kind.width[1] - kind.width[0]);
		if (timing.onBeat) {
			if (prevEnd === null) phase = (start + half(width)) % timing.beat;
			else {
				let lo = prevEnd + timing.gap[0];
				let hi = prevEnd + timing.gap[1];
				if (minPress !== void 0 && prevPress !== null) {
					lo = Math.max(lo, prevPress + minPress - half(width));
					hi = Math.max(hi, lo + timing.beat);
				}
				start = onPulse(lo, hi, width);
			}
		} else if (minPress !== void 0 && prevPress !== null) start = Math.max(start, prevPress + minPress - half(width));
		let numbered = {};
		if (pools) {
			const target = targetAt[index];
			const pool = target ? pools.targets : pools.distractors;
			numbered = {
				value: pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))],
				solid: target
			};
		}
		obstacles.push({
			index,
			kind: kind.name,
			start,
			width,
			...numbered
		});
		prevEnd = start + width;
		prevPress = start + half(width);
		draw = rand();
		if (!timing.onBeat) start = start + width + (timing.gap[0] + draw * (timing.gap[1] - timing.gap[0]));
	}
	return {
		seed,
		obstacles
	};
}
// ../../skeleton/src/proof/timing.ts
var EPS$2 = 1e-9;
/** Floors from tech.md (property 5). Medium has no floor in the spec. A game can pass its own. */
var WINDOW_FLOOR_MS = {
	slow: 650,
	fast: 400
};
var secs$2 = (n) => n.toFixed(2);
var timingOf = (input) => resolveTiming(input.timing);
function describer(level, input) {
	const label = input.label ?? `Level ${level.seed}`;
	return {
		full: (o) => `${label}, obstacle ${o.index + 1} (${o.kind}, ${secs$2(o.width)} s wide)`,
		short: (o) => `${label}, obstacle ${o.index + 1} (${o.kind})`
	};
}
/** Build a ProofResult from a list of plain-English problems. Use it for your own properties too. */
function proofResult(id, name, problems) {
	const base = {
		id,
		name,
		failures: problems.length
	};
	return problems.length === 0 ? {
		...base,
		pass: true
	} : {
		...base,
		pass: false,
		counterexample: problems[0],
		counterexamples: problems
	};
}
/** 1. Jumpable: every obstacle has a non-empty take-off window (b >= a). */
function jumpable(level, input) {
	const tm = timingOf(input);
	const d = describer(level, input);
	const problems = [];
	for (const o of level.obstacles.filter(isSolid)) {
		const { a, b } = takeoffWindow(o, tm);
		if (b < a - EPS$2) problems.push(`${d.full(o)}: no take-off point clears it. One jump covers only ${secs$2(tm.airtime - 2 * tm.halfWidth)} s.`);
	}
	return proofResult(1, "Jumpable", problems);
}
/**
* 2. Reachable: taking off at the earliest possible moment for each obstacle,
* the player has landed before the next take-off window closes.
*/
function reachable(level, input) {
	const tm = timingOf(input);
	const d = describer(level, input);
	const problems = [];
	let lands = Number.NEGATIVE_INFINITY;
	level.obstacles.forEach((o, i) => {
		if (!isSolid(o)) return;
		const { a, b } = takeoffWindow(o, tm);
		if (b < a - EPS$2) {
			lands = a + tm.airtime;
			return;
		}
		const takeoff = Math.max(a, lands);
		if (takeoff > b + EPS$2) {
			const prev = level.obstacles[i - 1];
			problems.push(`${d.short(o)}: after the earliest possible jump over obstacle ${prev.index + 1}, the player lands at ${secs$2(lands)} s, but the take-off window closes at ${secs$2(b)} s.`);
		}
		lands = takeoff + tm.airtime;
	});
	return proofResult(2, "Reachable", problems);
}
/**
* 3. Unambiguous cues: each countdown starts after the player lands from an
* on-time jump over the previous obstacle, with a margin to spare.
*/
function unambiguousCues(level, input) {
	const tm = timingOf(input);
	const d = describer(level, input);
	const problems = [];
	for (let i = 1; i < level.obstacles.length; i++) {
		const prev = level.obstacles[i - 1];
		const o = level.obstacles[i];
		const lead = idealPress(o, tm) - 3 * tm.beat - (idealPress(prev, tm) + tm.airtime);
		if (lead < tm.landingMargin - EPS$2) {
			const when = lead < 0 ? `${secs$2(-lead)} s before the player lands from the jump over obstacle ${prev.index + 1}` : `only ${secs$2(lead)} s after the player lands from the jump over obstacle ${prev.index + 1}`;
			problems.push(`${d.short(o)}: the countdown starts ${when}. It needs at least ${secs$2(tm.landingMargin)} s.`);
		}
	}
	return proofResult(3, "Unambiguous cues", problems);
}
/** 4. Multisensory: every object type has a sound, a spoken name and a caption. */
function multisensory(level, input) {
	const label = input.label ?? `Level ${level.seed}`;
	const names = /* @__PURE__ */ new Set([...input.objects.names(), ...level.obstacles.map((o) => o.kind)]);
	const problems = [];
	for (const name of names) {
		const info = input.objects.get(name);
		if (!info) {
			problems.push(`${label}: object type '${name}' is used but not defined, so it has no sound, spoken name or caption.`);
			continue;
		}
		const missing = [];
		if (!info.sound) missing.push("sound");
		if (!info.say || info.say.trim() === "") missing.push("spoken name");
		if (!info.caption || info.caption.trim() === "") missing.push("caption");
		if (missing.length > 0) problems.push(`${label}: object type '${name}' has no ${missing.join(" and no ")}.`);
	}
	return proofResult(4, "Multisensory", problems);
}
/** 5. Window floor: at least 400 ms at Fast and 650 ms at Slow (or your own floors). */
function windowFloor(level, input) {
	const tm = timingOf(input);
	const d = describer(level, input);
	const floors = {
		...WINDOW_FLOOR_MS,
		...input.floorsMs
	};
	const problems = [];
	for (const o of level.obstacles.filter(isSolid)) for (const [speed, floor] of Object.entries(floors)) {
		if (floor === void 0) continue;
		const ms = windowMs(o, speed, tm);
		if (ms < floor - EPS$2) problems.push(`${d.full(o)}: the take-off window is only ${Math.round(Math.max(0, ms))} ms at ${cap(speed)}. The floor is ${floor} ms.`);
	}
	return proofResult(5, "Window floor", problems);
}
/** 6. Fourth beat clears: pressing exactly on the fourth beat clears every obstacle. */
function fourthBeatClears(level, input) {
	const tm = timingOf(input);
	const d = describer(level, input);
	const problems = [];
	for (const o of level.obstacles.filter(isSolid)) {
		const { a, b } = takeoffWindow(o, tm);
		const press = cueTimes(o, tm)[2] + tm.beat;
		if (press < a - EPS$2 || press > b + EPS$2) problems.push(`${d.full(o)}: pressing on the fourth beat at ${secs$2(press)} s misses the take-off window (${secs$2(a)} s to ${secs$2(b)} s).`);
	}
	return proofResult(6, "Fourth beat clears", problems);
}
var cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
var isSound = (c) => c.channel === "sound";
/** Roles that sit under the beeps. Effects and rewards are brief and never overlap a beep. */
var BED_ROLES = /* @__PURE__ */ new Set([
	"ambience",
	"music",
	"approach"
]);
/**
* Property 13, cues audible over ambience: at the moment each beep plays, its
* level must beat the sum of everything sounding under it by the margin, under
* the profile the commands were rendered for. Pass the commands for a whole
* level, rendered with the profile you want to check.
*
* Levels are static gains, which is the worst case: a bed that is fading in or
* out is quieter than its peak, so passing here means the real mix passes too.
*/
function cuesAudible(commands, marginDb = 6) {
	const sounds = commands.filter(isSound);
	const beds = sounds.filter((s) => BED_ROLES.has(s.role) && s.shape?.span !== void 0);
	const needed = 10 ** (marginDb / 20);
	const problems = [];
	for (const cue of sounds.filter((s) => s.role === "cue")) {
		if (cue.gain <= 0) continue;
		const total = beds.filter((b) => b.at <= cue.at && cue.at < b.at + b.shape.span).reduce((sum, b) => sum + b.gain, 0);
		if (total * needed > cue.gain + 1e-12) problems.push(`The beep at ${cue.at.toFixed(2)} s plays at ${cue.gain.toFixed(2)}, but the sounds under it add up to ${total.toFixed(2)}. A beep must be at least ${marginDb} dB louder than what is under it.`);
	}
	return proofResult(13, "Cues audible over ambience", problems);
}
// ../../skeleton/src/channels/events.ts
/** The event types the built-in channels understand (Requirement 3a.1). */
var EVENT_TYPES = {
	/** An obstacle is coming. data: { object: string, first: boolean } */
	approaching: "obstacle-approaching",
	/** One beat of the countdown. data: { object: string, beat: 1 | 2 | 3 | 4 }. Beat 4 is the press. */
	beat: "countdown-beat",
	/** The player cleared an obstacle. data: { object?: string } */
	cleared: "cleared",
	hurt: "hurt",
	levelComplete: "level-complete",
	/** The player pressed and took off. data: { index: number } */
	jumped: "jumped",
	/** How well a jump was timed. data: { grade: 'perfect' | 'good' | 'ok', streak, score, points, index } */
	judged: "judged",
	/** The player rightly let a distractor go by. data: { object, index, value?, streak, score, points } */
	passed: "passed",
	/** The player landed. */
	landed: "landed",
	/** The world's background, once per bar. Decorative: it carries no information. data: { bar, tension, span } */
	atmosphere: "atmosphere",
	/** A menu option is lit. data: { label: string, index: number } */
	menuOption: "menu-option",
	/** Why the player fell. data: { reason: 'early' | 'late' | 'none' } */
	fallReason: "fall-reason",
	/** A portal: from here a press does a different move. data: { move: 'jump' | 'flip' | 'switch' } */
	portal: "portal",
	/** The coach's heads-up before a countdown. data: { object, move, value?, here? } */
	coach: "coach"
};
function dataString(event, key) {
	const value = event.data?.[key];
	return typeof value === "string" ? value : void 0;
}
function dataNumber(event, key) {
	const value = event.data?.[key];
	return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function dataBool(event, key) {
	return event.data?.[key] === true;
}
function beatOf(event) {
	const beat = dataNumber(event, "beat");
	return beat === 1 || beat === 2 || beat === 3 || beat === 4 ? beat : void 0;
}
// ../../skeleton/src/proof/senses.ts
/**
* Property 8, two senses: every event a game can emit must reach at least two of
* hearing, sight and touch, under the player's profile. Works for any game: a
* creator lists their events (with example data) and the channels they use.
*
* Decorative events (the wind and pad) carry no information and are skipped.
*/
function eventsReachTwoSenses(samples, render, decorative = [EVENT_TYPES.atmosphere]) {
	const problems = [];
	for (const event of samples) {
		if (decorative.includes(event.type)) continue;
		const senses = [...new Set(render(event).flatMap((c) => c.senses))];
		if (senses.length >= 2) continue;
		problems.push(`Event '${event.type}' reaches ${senses.length === 0 ? "no sense" : `only ${senses[0]}`}. Give it a caption, speech, a vibration or a sound so a second sense gets it.`);
	}
	return proofResult(8, "Two senses", problems);
}
// ../../skeleton/src/proof/lesson.ts
/**
* Property 101, one right answer each: in a lesson, every obstacle has a number
* in range, and it is solid exactly when the rule says it is a target. So there
* is never a trick question, and the lesson never hides a wrong answer from the
* player. A lesson also needs a few of each kind, or it is not a decision.
*/
function lessonProperty(lesson) {
	return (level, input) => {
		const label = input.label ?? `Level ${level.seed}`;
		const [lo, hi] = lesson.values;
		const problems = [];
		for (const o of level.obstacles) {
			const where = `${label}, obstacle ${o.index + 1} (${o.kind})`;
			if (o.value === void 0) {
				problems.push(`${where}: it has no number, so the player cannot decide what to do.`);
				continue;
			}
			if (o.value < lo || o.value > hi) problems.push(`${where}: the number ${o.value} is outside ${lo} to ${hi}.`);
			const target = lesson.isTarget(o.value);
			if (target !== isSolid(o)) problems.push(`${where}: ${o.value} is ${target ? "a target" : "not a target"}, but the obstacle is one to ${isSolid(o) ? "jump" : "let pass"}.`);
		}
		const jump = level.obstacles.filter(isSolid).length;
		const pass = level.obstacles.length - jump;
		if (level.obstacles.length >= 4 && (jump < 2 || pass < 2)) problems.push(`${label}: only ${jump} to jump and ${pass} to let pass. A lesson needs at least two of each.`);
		return proofResult(101, "One right answer each", problems);
	};
}
// ../../skeleton/src/run/index.ts
var DEFAULT_RUN_SETTINGS = {
	restartLead: 1,
	fallPause: 2,
	lateGrace: .6,
	lookahead: .25,
	assist: false,
	explainOnce: false,
	scoring: {
		perfectAt: .2,
		goodAt: .6,
		points: {
			perfect: 100,
			good: 60,
			ok: 30,
			passed: 50
		},
		streakBonus: .1,
		streakCap: 10,
		ranks: [
			.9,
			.75,
			.55
		]
	}
};
function resolveRunSettings(input = {}) {
	const { scoring, ...rest } = input;
	const base = DEFAULT_RUN_SETTINGS;
	return {
		...base,
		...stripUndefined$2(rest),
		scoring: {
			...base.scoring,
			...stripUndefined$2(scoring ?? {}),
			points: {
				...base.scoring.points,
				...stripUndefined$2(scoring?.points ?? {})
			}
		}
	};
}
/** The multiplier a streak earns: 1 at no streak, rising by `streakBonus` a step up to the cap. */
var multiplier = (streak, s) => 1 + Math.min(streak, s.streakCap) * s.streakBonus;
/** The best possible score for a level: every jump Perfect, every pass right, no fall. */
function maxScore(level, settings = DEFAULT_RUN_SETTINGS) {
	const s = settings.scoring;
	return level.obstacles.reduce((sum, o, i) => {
		const base = isSolid(o) ? s.points.perfect : s.points.passed;
		return sum + Math.round(base * multiplier(i + 1, s));
	}, 0);
}
/** S, A, B or C, by the share of the best possible score. */
function rankOf(fraction, settings = DEFAULT_RUN_SETTINGS) {
	const [s, a, b] = settings.scoring.ranks;
	return fraction >= s ? "S" : fraction >= a ? "A" : fraction >= b ? "B" : "C";
}
/**
* When the coach speaks before each countdown, for a lead in real ms at a speed (Requirement 21). A
* line never starts before the player has landed from an on-time jump over the obstacle before, plus
* the landing margin; where the asked-for lead does not fit, the longest that does is used. A line
* with less than a quarter of a second before the first beep is left out.
*/
function coachTimes(level, timing, speed, leadMs) {
	if (leadMs <= 0) return [];
	const rate = timing.rates[speed];
	const out = [];
	level.obstacles.forEach((o, i) => {
		const cue1 = cueTimes(o, timing)[0];
		const prev = level.obstacles[i - 1];
		const earliest = prev ? idealPress(prev, timing) + timing.airtime + timing.landingMargin : 0;
		const at = Math.max(cue1 - leadMs / 1e3 * rate, earliest);
		const gotMs = (cue1 - at) / rate * 1e3;
		if (gotMs >= 250) out.push({
			index: i,
			at,
			askedMs: leadMs,
			gotMs
		});
	});
	return out;
}
function createRun(options) {
	const { level, timing, speed, events } = options;
	const settings = resolveRunSettings(options.settings);
	const scoring = settings.scoring;
	const rate = timing.rates[speed];
	const picture = options.picture ?? true;
	const plans = level.obstacles.map((o) => {
		const { a, b } = takeoffWindow(o, timing);
		return {
			kind: o.kind,
			move: o.move ?? "jump",
			solid: isSolid(o),
			value: o.value,
			a,
			b,
			j: idealPress(o, timing),
			cue1: cueTimes(o, timing)[0],
			clearAt: o.start + o.width + timing.halfWidth
		};
	});
	/**
	* Index of the first event at or after a level time. Everything before a
	* restart is already behind the player, so nothing earlier is replayed.
	*/
	const firstEventFrom = (time) => {
		const at = events.findIndex((e) => e.at >= time - 1e-9);
		return at < 0 ? events.length : at;
	};
	let phase = "play";
	let t = 0;
	let lastReal = options.startReal;
	let i = 0;
	let jumpedAt = null;
	let airborneUntil = Number.NEGATIVE_INFINITY;
	let lastJumpAt = null;
	let landedSent = true;
	let recoverAt = 0;
	let cursor = 0;
	let score = 0;
	let streak = 0;
	let bestStreak = 0;
	let falls = 0;
	/** Obstacles the player has fallen at, so a repeat fall can be told shortly (`explainOnce`). */
	const fellAt = /* @__PURE__ */ new Set();
	/** With timing help: the obstacle whose move waits for its fourth beat. */
	let heldFor = -1;
	/** Real ms before which level time stands still (see `holdUntil`). */
	let heldUntil = Number.NEGATIVE_INFINITY;
	const coach = new Map(coachTimes(level, timing, speed, options.coachLeadMs ?? 0).map((c) => [c.index, c]));
	const coachSaid = /* @__PURE__ */ new Set();
	const attempt = (result, pressedAt) => {
		const plan = plans[i];
		options.onAttempt?.({
			level: level.seed,
			obstacle: i + 1,
			kind: plan.kind,
			result,
			offsetMs: pressedAt === null ? null : toRealSeconds(pressedAt - plan.j, speed, timing) * 1e3,
			windowMs: toRealSeconds(plan.b - plan.a, speed, timing) * 1e3,
			speed,
			picture
		});
	};
	/** Add points for a right decision, extend the streak, and say what was earned. */
	const earn = (base) => {
		streak += 1;
		bestStreak = Math.max(bestStreak, streak);
		const points = Math.round(base * multiplier(streak, scoring));
		score += points;
		return { points };
	};
	const grade = (pressedAt, plan) => {
		const half = (plan.b - plan.a) / 2;
		const off = half <= 0 ? 0 : Math.abs(pressedAt - plan.j) / half;
		return off <= scoring.perfectAt ? "perfect" : off <= scoring.goodAt ? "good" : "ok";
	};
	const fall = (reason, pressedAt) => {
		const plan = plans[i];
		attempt(reason, pressedAt);
		streak = 0;
		falls += 1;
		const again = settings.explainOnce && fellAt.has(i);
		fellAt.add(i);
		const explain = plan.value === void 0 || again ? void 0 : options.explain?.({
			value: plan.value,
			solid: plan.solid
		}, reason);
		options.emit({
			type: EVENT_TYPES.fallReason,
			at: t,
			data: {
				reason,
				index: i,
				attempt: falls + 1,
				...again ? { again: true } : {},
				...plan.value !== void 0 ? { value: plan.value } : {},
				...explain ? { explain } : {}
			}
		}, t);
		phase = "recover";
		recoverAt = lastReal + settings.fallPause * 1e3;
	};
	const restart = () => {
		const plan = plans[i];
		const previousClear = i > 0 ? plans[i - 1].clearAt + .05 : 0;
		t = Math.max(0, previousClear, plan.cue1 - settings.restartLead);
		jumpedAt = null;
		lastJumpAt = null;
		airborneUntil = Number.NEGATIVE_INFINITY;
		landedSent = true;
		cursor = firstEventFrom(t);
		heldFor = -1;
		coachSaid.delete(i);
		phase = "play";
		options.onRestart?.(t);
	};
	const step = () => {
		while (cursor < events.length && events[cursor].at <= t + settings.lookahead) {
			options.emit(events[cursor], t);
			cursor++;
		}
		if (phase === "play" && !landedSent && lastJumpAt !== null && t >= lastJumpAt + timing.airtime) {
			landedSent = true;
			options.emit({
				type: EVENT_TYPES.landed,
				at: lastJumpAt + timing.airtime
			}, t);
		}
		const line = coach.get(i);
		if (phase === "play" && line && !coachSaid.has(i) && t + settings.lookahead >= line.at) {
			coachSaid.add(i);
			const o = level.obstacles[i];
			options.emit({
				type: EVENT_TYPES.coach,
				at: Math.max(t, line.at),
				data: {
					object: o.kind,
					index: i,
					move: o.move ?? "jump",
					...o.value !== void 0 ? { value: o.value } : {},
					...o.gate ? { here: o.gate.here } : {}
				}
			}, t);
		}
		if (phase === "play" && heldFor === i && i < plans.length && jumpedAt === null && t >= plans[i].j) {
			heldFor = -1;
			takeOff(plans[i].j, "good");
		}
		while (phase === "play" && i < plans.length) {
			const plan = plans[i];
			if (!plan.solid) {
				if (t < plan.clearAt) break;
				const { points } = earn(scoring.points.passed);
				attempt("passed", null);
				options.emit({
					type: EVENT_TYPES.passed,
					at: plan.clearAt,
					data: {
						object: plan.kind,
						index: i,
						value: plan.value,
						streak,
						score,
						points
					}
				}, t);
				i++;
				continue;
			}
			if (jumpedAt !== null) {
				if (t < plan.clearAt) break;
				options.emit({
					type: EVENT_TYPES.cleared,
					at: plan.clearAt,
					data: {
						object: plan.kind,
						index: i
					}
				}, t);
				i++;
				jumpedAt = null;
				continue;
			}
			if (t >= plan.b + settings.lateGrace) fall("none", null);
			break;
		}
		if (phase === "play" && i >= plans.length) {
			options.emit({
				type: EVENT_TYPES.levelComplete,
				at: t,
				data: {
					score,
					bestStreak
				}
			}, t);
			phase = "done";
		}
	};
	const advance = (nowReal) => {
		const dtReal = Math.max(0, (nowReal - lastReal) / 1e3);
		lastReal = Math.max(lastReal, nowReal);
		if (phase === "done") return;
		if (phase === "recover") {
			if (nowReal >= recoverAt && nowReal >= heldUntil) {
				restart();
				step();
			}
			return;
		}
		if (nowReal < heldUntil) return;
		t += dtReal * rate;
		step();
	};
	/** Leave the ground (or flip, or switch lane) at level time t, graded how. */
	function takeOff(at, how) {
		const plan = plans[i];
		attempt("cleared", at);
		jumpedAt = at;
		lastJumpAt = at;
		landedSent = false;
		airborneUntil = at + timing.airtime;
		options.emit({
			type: EVENT_TYPES.jumped,
			at,
			data: {
				index: i,
				...plan.move !== "jump" ? { move: plan.move } : {}
			}
		}, t);
		const { points } = earn(scoring.points[how]);
		options.emit({
			type: EVENT_TYPES.judged,
			at,
			data: {
				grade: how,
				index: i,
				streak,
				score,
				points
			}
		}, t);
	}
	step();
	return {
		advance,
		press(nowReal) {
			advance(nowReal);
			if (phase !== "play" || i >= plans.length) return;
			if (jumpedAt !== null || t < airborneUntil) return;
			const plan = plans[i];
			if (t < plan.cue1) return;
			if (!plan.solid) return fall("wrong", t);
			if (settings.assist) {
				if (heldFor === i) return;
				if (t < plan.j) {
					heldFor = i;
					return;
				}
				if (t <= plan.b) return takeOff(t, "good");
				return fall("late", t);
			}
			if (t < plan.a) return fall("early", t);
			if (t > plan.b) return fall("late", t);
			takeOff(t, grade(t, plan));
		},
		holdUntil(real) {
			heldUntil = Math.max(heldUntil, real);
		},
		holdForWords(nowReal, ms) {
			if (phase === "done" || i >= plans.length) return;
			const plan = plans[i];
			if (phase === "recover") {
				const previousClear = i > 0 ? plans[i - 1].clearAt + .05 : 0;
				const from = Math.max(0, previousClear, plan.cue1 - settings.restartLead);
				const soon = (plan.cue1 - from) / rate * 1e3;
				heldUntil = Math.max(heldUntil, nowReal + ms - soon);
				return;
			}
			if (t >= plan.cue1) return;
			const soon = (plan.cue1 - t) / rate * 1e3;
			heldUntil = Math.max(heldUntil, nowReal + ms - soon);
		},
		calmMs(nowReal) {
			if (phase === "done" || i >= plans.length) return Number.POSITIVE_INFINITY;
			const plan = plans[i];
			const hold = Math.max(0, heldUntil - nowReal);
			/** The first thing the run will say or sound from level time `from` on: the coach, a portal, or the countdown. */
			const firstFrom = (from) => {
				let first = plan.cue1;
				const line = coach.get(i);
				if (line && !coachSaid.has(i)) first = Math.min(first, Math.max(from, line.at));
				else if (line && phase === "recover") first = Math.min(first, Math.max(from, line.at));
				for (const p of level.portals ?? []) if (p.at >= from - 1e-9) first = Math.min(first, p.at);
				return Math.max(from, first);
			};
			if (phase === "recover") {
				const previousClear = i > 0 ? plans[i - 1].clearAt + .05 : 0;
				const from = Math.max(0, previousClear, plan.cue1 - settings.restartLead);
				return Math.max(recoverAt - nowReal, hold, 0) + (firstFrom(from) - from) / rate * 1e3;
			}
			const first = firstFrom(t);
			return hold + Math.max(0, (first - t - settings.lookahead) / rate * 1e3);
		},
		snapshot: () => ({
			phase,
			t,
			obstacle: i,
			jumpedAt,
			lastJumpAt,
			score,
			streak,
			bestStreak,
			falls,
			held: phase === "recover" || phase === "play" && lastReal < heldUntil
		})
	};
}
function stripUndefined$2(obj) {
	return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== void 0));
}
// ../../skeleton/src/proof/coach.ts
/**
* Property 17, the coach is in time (Requirement 21.4): every coach line starts after the player has
* landed from an on-time jump over the obstacle before, plus the landing margin, and before the first
* beep. Where the asked-for lead did not fit, `shortened` says so in plain words: that is not a failure,
* because the longest lead that fits is used, but the player is told.
*/
function coachInTime(level, input, speed, leadMs) {
	const tm = resolveTiming(input.timing);
	const label = input.label ?? `Level ${level.seed}`;
	const problems = [];
	const shortened = [];
	for (const line of coachTimes(level, tm, speed, leadMs)) {
		const o = level.obstacles[line.index];
		const prev = level.obstacles[line.index - 1];
		const lands = prev ? idealPress(prev, tm) + tm.airtime : -Infinity;
		const where = `${label}, obstacle ${line.index + 1} (${o.kind})`;
		if (line.at < lands + tm.landingMargin - 1e-9) problems.push(`${where}: the coach starts before the player has landed from the jump before.`);
		if (line.at >= cueTimes(o, tm)[0]) problems.push(`${where}: the coach starts after the first beep.`);
		if (line.gotMs < line.askedMs - 1) shortened.push(`${where}: the coach could start only ${(line.gotMs / 1e3).toFixed(1)} s before the beeps, not ${(line.askedMs / 1e3).toFixed(1)} s.`);
	}
	return {
		...proofResult(17, "Coach in time", problems),
		shortened
	};
}
// ../../skeleton/src/input/index.ts
var MODIFIER_KEYS = /* @__PURE__ */ new Set([
	"Control",
	"ControlLeft",
	"ControlRight",
	"Alt",
	"AltLeft",
	"AltRight",
	"AltGraph",
	"Meta",
	"MetaLeft",
	"MetaRight",
	"OS",
	"Shift",
	"ShiftLeft",
	"ShiftRight"
]);
/** Single letters are folded to lower case so "A" down and "a" up match. */
var keyId = (key) => key.length === 1 ? key.toLowerCase() : key;
function createInput(options = {}) {
	const heldKeys = /* @__PURE__ */ new Set();
	const heldButtons = /* @__PURE__ */ new Set();
	return {
		handle(raw) {
			switch (raw.kind) {
				case "key": {
					const id = keyId(raw.key);
					if (id === "Tab") return null;
					if ((raw.ctrl === true || raw.alt === true || raw.meta === true) && !MODIFIER_KEYS.has(raw.key)) return null;
					const alreadyDown = heldKeys.has(id);
					heldKeys.add(id);
					if (raw.repeat === true || alreadyDown) return null;
					if (id === "Escape") return "escape";
					if (options.helpKeys === true) {
						const k = id.toLowerCase();
						if (k === "r" || k === "keyr") return "again";
						if (k === "w" || k === "keyw") return "where";
					}
					return "press";
				}
				case "key-up":
					heldKeys.delete(keyId(raw.key));
					return null;
				case "pointer":
				case "touch": return "press";
				case "gamepad": {
					const id = `${raw.pad}:${raw.button}`;
					if (!raw.pressed) {
						heldButtons.delete(id);
						return null;
					}
					if (heldButtons.has(id)) return null;
					heldButtons.add(id);
					return "press";
				}
				case "gamepad-disconnected":
					for (const id of [...heldButtons]) if (id.startsWith(`${raw.pad}:`)) heldButtons.delete(id);
					return null;
				case "blur":
					heldKeys.clear();
					heldButtons.clear();
					return null;
			}
		},
		reset() {
			heldKeys.clear();
			heldButtons.clear();
		}
	};
}
// ../../skeleton/src/theme/index.ts
var THEMES$1 = {
	default: {
		background: "#14101f",
		panel: "#241c36",
		text: "#f4efe6",
		mutedText: "#c9c0d8",
		amber: "#f2b134",
		green: "#4cd964",
		line: "#9d94b5",
		focus: "#ffd84d"
	},
	"high-contrast": {
		background: "#000000",
		panel: "#000000",
		text: "#ffffff",
		mutedText: "#ffffff",
		amber: "#ffd000",
		green: "#00ff6a",
		line: "#ffffff",
		focus: "#ffff00"
	}
};
/** Colour-blind-safe pip colours (Okabe-Ito orange and sky blue). Shapes and numbers still carry the meaning. */
var COLOURBLIND_PIPS = {
	amber: "#e69f00",
	green: "#56b4e9"
};
function themeFor(theme, palette) {
	const base = THEMES$1[theme];
	return palette === "colourblind" ? {
		...base,
		...COLOURBLIND_PIPS
	} : base;
}
function channel(value) {
	const s = value / 255;
	return s <= .03928 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
}
/** Relative luminance of a #rrggbb colour (WCAG). */
function luminance(hex) {
	const match = /^#([0-9a-f]{6})$/i.exec(hex);
	if (!match) throw new Error(`'${hex}' is not a #rrggbb colour.`);
	const n = parseInt(match[1], 16);
	return .2126 * channel(n >> 16 & 255) + .7152 * channel(n >> 8 & 255) + .0722 * channel(n & 255);
}
/** WCAG contrast ratio between two #rrggbb colours: 1 (none) to 21 (black on white). */
function contrastRatio(a, b) {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + .05) / (lo + .05);
}
/**
* Property 7, no unsafe flashing: in any one second of real time, no more than three flashes. Pass
* the commands a level renders, and the speed rate (running seconds per real second). With reduced
* motion there must be no flashes at all.
*/
function noUnsafeFlashing(commands, rate, reducedMotion = false, label = "Level") {
	const flashes = commands.filter((c) => c.channel === "indicator" && c.flash).map((c) => c.at / rate).sort((a, b) => a - b).filter((t, i, all) => i === 0 || t - all[i - 1] > .05);
	const problems = [];
	if (reducedMotion && flashes.length > 0) problems.push(`${label}: motion is reduced, but the sound marker still flashes ${flashes.length} times. It should hold steady instead.`);
	for (let i = 0, j = 0; i < flashes.length; i++) {
		while (flashes[i] - flashes[j] >= 1) j++;
		const inSecond = i - j + 1;
		if (inSecond > 3) {
			problems.push(`${label}: ${inSecond} flashes within one second, from ${flashes[j].toFixed(2)} s. The limit is 3.`);
			j = i;
		}
	}
	return proofResult(7, "No unsafe flashing", problems);
}
var TEXT = 4.5;
var GRAPHIC = 3;
/**
* Property 9, contrast: in every theme and palette, text meets 4.5:1 on the background and panels,
* and the pips, outlines and focus ring meet 3:1 (WCAG 2.2 AA). Pass your own tokens to check a restyle.
*/
function themesHaveContrast(extra = {}) {
	const problems = [];
	const check = (name, t) => {
		const pairs = [
			[
				"text",
				"background",
				TEXT
			],
			[
				"text",
				"panel",
				TEXT
			],
			[
				"mutedText",
				"panel",
				TEXT
			],
			[
				"mutedText",
				"background",
				TEXT
			],
			[
				"amber",
				"panel",
				GRAPHIC
			],
			[
				"green",
				"panel",
				GRAPHIC
			],
			[
				"line",
				"panel",
				GRAPHIC
			],
			[
				"line",
				"background",
				GRAPHIC
			],
			[
				"focus",
				"background",
				GRAPHIC
			]
		];
		for (const [fg, bg, need] of pairs) {
			const ratio = contrastRatio(t[fg], t[bg]);
			if (ratio < need) problems.push(`${name}: ${fg} (${t[fg]}) on ${bg} (${t[bg]}) is ${ratio.toFixed(2)}:1. It needs ${need}:1.`);
		}
	};
	for (const theme of Object.keys(THEMES$1)) for (const palette of ["default", "colourblind"]) check(`Theme '${theme}', palette '${palette}'`, themeFor(theme, palette));
	for (const [name, tokens] of Object.entries(extra)) check(`Your theme '${name}'`, {
		...THEMES$1.default,
		...tokens
	});
	return proofResult(9, "Contrast", problems);
}
/**
* Property 10, no hold or chord: one tap of any key, a click, a touch or one gamepad button is a whole
* press, at once. Nothing needs holding, two at once, or pressing twice; key repeat never adds presses.
*/
function noHoldOrChord() {
	const problems = [];
	const once = (name, inputs, want) => {
		const machine = createInput();
		const presses = inputs.map((i) => machine.handle(i)).filter((e) => e === "press").length;
		if (presses !== want) problems.push(`${name}: gave ${presses} presses, but should give ${want}.`);
	};
	once("A tap of the space bar", [{
		kind: "key",
		key: " "
	}], 1);
	once("A tap of a letter", [{
		kind: "key",
		key: "a"
	}], 1);
	once("A click", [{ kind: "pointer" }], 1);
	once("A touch", [{ kind: "touch" }], 1);
	once("One gamepad button", [{
		kind: "gamepad",
		pad: 0,
		button: 0,
		pressed: true
	}], 1);
	once("A key held down (key repeat)", [
		{
			kind: "key",
			key: " "
		},
		{
			kind: "key",
			key: " ",
			repeat: true
		},
		{
			kind: "key",
			key: " ",
			repeat: true
		}
	], 1);
	once("Tab, for the browser", [{
		kind: "key",
		key: "Tab"
	}], 0);
	return proofResult(10, "No hold or chord", problems);
}
/** A line template ("{value} or {there}?") as a pattern a spoken line can be checked against. */
var templatePattern = (template) => new RegExp(`^${template.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\{\w+\\\}/g, ".*")}$`, "i");
/**
* Property 11, every line can be recorded: everything the game says is in its line script (the strings
* table), so a voice actor or a voice service can record all of it. Pass the lines spoken while playing
* and the script.
*/
function linesInScript(spoken, script, label = "Game") {
	const patterns = script.map((l) => templatePattern(l.text));
	return proofResult(11, "Every line can be recorded", [...new Set(spoken)].filter((line) => !patterns.some((p) => p.test(line))).map((line) => `${label}: "${line}" is spoken but is not in the line script, so it cannot be recorded or translated.`));
}
// ../../skeleton/src/pulse/index.ts
/**
* The most a pulse may change what is on screen: this share of the way from its own colour to the
* background behind it. With the pulse colour no brighter than white, the change in relative
* luminance stays under 0.1, the WCAG threshold for a general flash.
*/
var PULSE_MAX_ALPHA = .1;
/** A pulse rises over this share of a beat, then falls away by `PULSE_SPAN`. It is still for the rest. */
var ATTACK = .08;
/**
* How strong the pulse is at a level time: 0 to 1, rising softly on each beat and dying away before
* the next. Zero when motion is reduced. Multiply by `PULSE_MAX_ALPHA` to get an opacity.
*/
function pulseAt(t, beat, reducedMotion = false) {
	if (reducedMotion || !(beat > 0) || !Number.isFinite(t) || t < 0) return 0;
	const into = ((t / beat + 1e-9) % 1 + 1) % 1;
	if (into < ATTACK) return into / ATTACK;
	if (into >= .5) return 0;
	const x = 1 - (into - ATTACK) / .42;
	return x * x;
}
/** How many pulses a player sees each real second, at a speed's rate (running seconds per real second). */
var pulsesPerSecond = (beat, rate) => rate / beat;
// ../../skeleton/src/proof/rhythm.ts
var EPS$1 = 1e-6;
var secs$1 = (n) => n.toFixed(2);
var SPEEDS$3 = [
	"slow",
	"medium",
	"fast"
];
/**
* Property 19, locked to the song: every ideal press (the fourth beat) is a whole number of beats from
* the start of the level, and each countdown, from its first beep until the obstacle is passed, lies
* inside one part of the song that is not a rest. So every press lands on the beat of the music, and
* rests stay silent of cues. A level with no song has nothing to lock to and passes.
*/
function lockedToTheSong(level, input) {
	const tm = resolveTiming(input.timing);
	const label = input.label ?? `Level ${level.seed}`;
	const problems = [];
	if (level.sections && level.sections.length > 0) for (const o of level.obstacles) {
		const where = `${label}, obstacle ${o.index + 1} (${o.kind})`;
		const press = idealPress(o, tm);
		const beats = press / tm.beat;
		if (Math.abs(beats - Math.round(beats)) * tm.beat > EPS$1) problems.push(`${where}: its press is at ${secs$1(press)} s, which is ${beats.toFixed(3)} beats from the start. It must be a whole number of beats.`);
		const first = cueTimes(o, tm)[0];
		const passed = o.start + o.width + tm.halfWidth;
		const part = level.sections.find((s) => first >= s.from - EPS$1 && passed <= s.to + EPS$1);
		if (!part) problems.push(`${where}: its countdown (${secs$1(first)} s to ${secs$1(passed)} s) does not sit inside one part of the song.`);
		else if (part.feel === "rest") problems.push(`${where}: its countdown sits inside the rest '${part.name}'. A rest must have nothing to press.`);
	}
	return proofResult(19, "Locked to the song", problems);
}
/** The most real ms that can pass from a fall until level time moves again, at each speed, and where. */
function retryDelays(level, timing, settings, wordsMs) {
	const out = {};
	for (const speed of SPEEDS$3) {
		const rate = timing.rates[speed];
		let worst = {
			ms: settings.fallPause * 1e3,
			obstacle: 0
		};
		level.obstacles.forEach((o, i) => {
			const cue1 = cueTimes(o, timing)[0];
			const prev = level.obstacles[i - 1];
			const previousClear = prev ? prev.start + prev.width + timing.halfWidth + .05 : 0;
			const soonMs = (cue1 - Math.max(0, previousClear, cue1 - settings.restartLead)) / rate * 1e3;
			const ms = Math.max(settings.fallPause * 1e3, wordsMs - soonMs);
			if (ms > worst.ms) worst = {
				ms,
				obstacle: i
			};
		});
		out[speed] = worst;
	}
	return out;
}
/** The longest a retry may wait, in real ms, when a player falls at an obstacle they fell at before. */
var RETRY_LIMIT_MS = 1e3;
/**
* Property 20, instant retry: after a fall at an obstacle already fallen at, level time moves again within
* one second of real time at every speed, counting the pause and the short reason being said in full
* (`wordsMs`: how long that line is held). The first fall at an obstacle may wait longer, for the words
* that teach: the rule that words are heard in full before a countdown still holds.
*/
function retryInTime(settings, wordsMs) {
	return (level, input) => {
		const tm = resolveTiming(input.timing);
		const label = input.label ?? `Level ${level.seed}`;
		const resolved = resolveRunSettings(settings);
		const problems = [];
		const delays = retryDelays(level, tm, resolved, wordsMs);
		for (const speed of SPEEDS$3) {
			const { ms, obstacle } = delays[speed];
			if (ms >= 1e3) problems.push(`${label}, obstacle ${obstacle + 1}: after a repeat fall at ${speed}, level time waits ${Math.round(ms)} ms. It must be under ${RETRY_LIMIT_MS} ms. Shorten the pause (${resolved.fallPause} s), lengthen the lead (${resolved.restartLead} s) or shorten the line (${Math.round(wordsMs)} ms).`);
		}
		return proofResult(20, "Instant retry", problems);
	};
}
/** Colours the game pulses with, as tokens of each theme. The default is its amber. */
var PULSE_TOKEN = "amber";
/**
* Property 21, gentle pulses: for each tempo (`beats`, running seconds per beat) the picture pulses at
* most once a beat and at most three times a real second at every speed; it never pulses when motion is
* reduced; and a pulse changes the picture by less than the WCAG general-flash threshold (0.1 of
* relative luminance) in every theme.
*/
function pulsesGentle(beats, timingOverrides = {}, label = "Pulses") {
	const tm = resolveTiming(timingOverrides);
	const problems = [];
	for (const beat of beats) {
		for (const speed of SPEEDS$3) {
			const rate = pulsesPerSecond(beat, tm.rates[speed]);
			if (rate > 3 + 1e-9) problems.push(`${label}: at a beat of ${beat} s and ${speed}, the picture pulses ${rate.toFixed(2)} times a second. The limit is 3.`);
		}
		const steps = 80;
		let rises = 0;
		let stillMoved = 0;
		let before = 0;
		for (let i = 0; i <= 640; i++) {
			const t = i / steps * beat;
			const now = pulseAt(t, beat);
			if (before < .5 && now >= .5) rises++;
			before = now;
			if (pulseAt(t, beat, true) !== 0) stillMoved++;
		}
		if (rises > 9) problems.push(`${label}: at a beat of ${beat} s the picture pulses ${rises} times in 8 beats. It may pulse once a beat.`);
		if (stillMoved > 0) problems.push(`${label}: with motion reduced the picture still pulses at a beat of ${beat} s. It must stand still.`);
	}
	for (const [name, theme] of Object.entries(THEMES$1)) {
		const change = PULSE_MAX_ALPHA * Math.abs(luminance(theme[PULSE_TOKEN]) - luminance(theme.background));
		if (change >= .1) problems.push(`${label}: in theme '${name}' a full pulse changes the luminance by ${change.toFixed(3)}. It must stay under 0.1.`);
	}
	return proofResult(21, "Gentle pulses", problems);
}
// ../../skeleton/src/channels/phrases.ts
var PHRASES = {
	approaching: "{name} ahead.",
	pressNow: "Press now",
	fallEarly: "Pressed a little early.",
	fallLate: "Pressed a little late.",
	fallNone: "No press.",
	cleared: "Cleared.",
	hurt: "Hurt.",
	levelComplete: "Level complete.",
	/** A lesson's number, spoken and shown each time one approaches. */
	number: "{value}",
	/** Pressed on something that should have been let pass. */
	fallWrong: "Not that one.",
	/** After a fall at an obstacle already fallen at: the short reason, then the try number (only with `run.explainOnce`). */
	fallAttempt: "Attempt {attempt}.",
	/** The fourth beat in a lesson: it must not give away whether to press. */
	yourMove: "Your move",
	perfect: "Perfect",
	good: "Good",
	ok: "Ok",
	streak: "{streak} in a row",
	/** A portal: from here on, a press does something else. */
	portalJump: "Jump mode. Press to jump.",
	portalFlip: "Flip mode. Press to flip.",
	portalSwitch: "Gates. Yours first. Press to switch.",
	/**
	* A number gate: the number in your lane first, then the one a press switches you to. Kept short so
	* it is said in full before the fourth beat even at Fast (property 104). The caption says "Stay" and "Switch".
	*/
	gate: "{here} or {there}?",
	/** The same two numbers, read when the voice is slower than normal: shorter, so they still fit before the fourth beat. */
	gateShort: "{here}, {there}",
	/** The coach's heads-up before a countdown. {move} is jump, flip, switch, decide or choose. */
	coach: "{what} coming. Get ready to {move}.",
	/** The caption for a gate, which has room to say which is which. */
	gateCaption: "Stay {here} · Switch {there}"
};
var PHRASE_KEYS = Object.keys(PHRASES);
/**
* Your own wording, or a translation. Anything you leave out keeps the default.
* A line may not be empty, because a silent gap is an accessibility bug.
*/
function createStrings(overrides = {}) {
	const merged = { ...PHRASES };
	for (const key of Object.keys(overrides)) {
		if (!(key in PHRASES)) throw new Error(`Unknown line '${key}'. Lines you can change: ${PHRASE_KEYS.join(", ")}.`);
		const text = overrides[key];
		if (text === void 0) continue;
		if (text.trim() === "") throw new Error(`The line '${key}' cannot be empty.`);
		merged[key] = text;
	}
	return merged;
}
var capitalise = (text) => text.charAt(0).toUpperCase() + text.slice(1);
/** Fill {name}-style slots, then start the sentence with a capital letter. */
function fillSlots(template, vars = {}) {
	return capitalise(template.replace(/\{(\w+)\}/g, (_match, slot) => vars[slot] ?? "").trim());
}
function phrase(key, vars = {}, strings = PHRASES) {
	return fillSlots(strings[key], vars);
}
/**
* The plain-words column (Requirement 1.7): the same lines as short sentences with no idioms, used
* while the player has Keep it simple on. A line left out here keeps its usual words. A game's own
* `strings` win over this column for the lines it changed, and its `simpleStrings` win over both.
*/
var SIMPLE_PHRASES = {
	fallEarly: "Too early.",
	fallLate: "Too late.",
	fallNone: "You did not press.",
	fallWrong: "Not that one.",
	fallAttempt: "Try number {attempt}.",
	levelComplete: "Level done.",
	streak: "{streak} right in a row",
	portalJump: "Now press to jump.",
	portalFlip: "Now press to flip.",
	portalSwitch: "Now there are two lanes. Your number is first. Press to change lane.",
	coach: "{what} is coming. Get ready to {move}."
};
/** The full set of lines for a player with Keep it simple on. */
function createSimpleStrings(own = {}, simple = {}) {
	const merged = { ...PHRASES };
	for (const [key, text] of Object.entries({
		...SIMPLE_PHRASES,
		...own,
		...simple
	})) {
		if (!(key in PHRASES)) throw new Error(`Unknown line '${key}'. Lines you can change: ${PHRASE_KEYS.join(", ")}.`);
		if (text === void 0) continue;
		if (text.trim() === "") throw new Error(`The line '${key}' cannot be empty.`);
		merged[key] = text;
	}
	return merged;
}
// ../../skeleton/src/song/index.ts
var BEATS_PER_BAR = 4;
var DEFAULT_ENERGY = {
	rest: .15,
	calm: .5,
	busy: 1
};
/** Running seconds in one bar of a song, at a timing. */
var barSeconds = (timing) => BEATS_PER_BAR * timing.beat;
/** Refuse a song that cannot work, in plain words. */
function validateSong(song, kinds, lesson, options = {}) {
	if (song.sections.length === 0) throw new Error(`Song '${song.name}' needs at least one part.`);
	const names = new Set(kinds.map((k) => k.name));
	song.sections.forEach((s, i) => {
		const where = `Song '${song.name}', part ${i + 1} (${s.name})`;
		if (!Number.isInteger(s.bars) || s.bars < 1) throw new Error(`${where}: bars must be a whole number of at least 1.`);
		if (s.energy !== void 0 && !(s.energy >= 0 && s.energy <= 1)) throw new Error(`${where}: energy must be from 0 to 1.`);
		for (const k of s.kinds ?? []) if (!options.kindsLater && !names.has(k)) throw new Error(`${where}: there is no obstacle called '${k}'.`);
		if (s.kinds && s.kinds.length === 0) throw new Error(`${where}: kinds is empty, so nothing could appear.`);
	});
	if (song.sections.some((s) => s.move === "switch" && s.feel !== "rest") && !lesson) throw new Error(`Song '${song.name}' has number gates, which need a lesson for their numbers.`);
	const claimed = new Set(song.sections.flatMap((s) => s.kinds ?? []));
	const free = kinds.filter((k) => !claimed.has(k.name));
	const needsFree = song.sections.some((s) => s.feel !== "rest" && !s.kinds);
	if (!options.kindsLater && needsFree && free.length === 0) throw new Error(`Song '${song.name}': every obstacle kind belongs to a part, so the other parts have nothing to use.`);
}
/** Same seed and song always give the same level. */
function generateSong(seed, song, options) {
	const timing = resolveTiming(options.timing);
	const { kinds, lesson } = options;
	const minPress = options.minPressGap;
	validateSong(song, kinds, lesson);
	const rand = mulberry32(seed);
	const beat = timing.beat;
	const bar = barSeconds(timing);
	const claimed = new Set(song.sections.flatMap((s) => s.kinds ?? []));
	const free = kinds.filter((k) => !claimed.has(k.name));
	/** The press sits this far after an obstacle's start. */
	const half = (width) => (width - timing.airtime) / 2;
	const sections = [];
	const portals = [];
	const placed = [];
	let move = "jump";
	let t = 0;
	let prevEnd = null;
	let prevPress = null;
	for (const part of song.sections) {
		const from = t;
		const to = t + part.bars * bar;
		t = to;
		const here = part.move ?? move;
		sections.push({
			name: part.name,
			from,
			to,
			feel: part.feel,
			energy: part.energy ?? DEFAULT_ENERGY[part.feel],
			move: here
		});
		let lead = 0;
		if (here !== move) {
			portals.push({
				at: from,
				move: here
			});
			lead = bar;
			move = here;
		}
		if (part.feel === "rest") continue;
		const pool = part.kinds ? kinds.filter((k) => part.kinds.includes(k.name)) : free;
		for (;;) {
			const kind = pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
			const width = kind.width[0] + rand() * (kind.width[1] - kind.width[0]);
			let lo = from + lead + 3 * beat - half(width);
			if (prevEnd !== null) lo = Math.max(lo, prevEnd + timing.gap[0]);
			if (prevPress !== null) lo = Math.max(lo, prevPress + timing.airtime + timing.landingMargin + 3 * beat - half(width));
			if (minPress !== void 0 && prevPress !== null) lo = Math.max(lo, prevPress + minPress - half(width));
			const slack = part.feel === "calm" ? bar / 2 : 0;
			const fromPrev = prevEnd === null ? -Infinity : prevEnd + timing.gap[1] + slack;
			let hi = Math.max(lo, fromPrev >= lo ? fromPrev : lo + (timing.gap[1] - timing.gap[0]) + slack);
			if (minPress !== void 0) hi = Math.max(hi, lo + beat);
			const draw = rand();
			const lean = part.feel === "busy" ? draw * .35 : .6 + draw * .4;
			const kMin = Math.ceil((lo + half(width)) / beat - 1e-9);
			const kMax = Math.floor((hi + half(width)) / beat + 1e-9);
			const start = kMax >= kMin ? (kMin + Math.min(kMax - kMin, Math.floor(lean * (kMax - kMin + 1)))) * beat - half(width) : lo + lean * (hi - lo);
			if (start + width + timing.halfWidth > to + 1e-9) break;
			placed.push({
				kind: kind.name,
				start,
				width,
				move: here
			});
			prevEnd = start + width;
			prevPress = start + half(width);
		}
	}
	const obstacles = placed.map((o, index) => ({
		...o,
		index
	}));
	if (lesson) {
		const raw = lessonPools(lesson);
		const ease = options.ease ?? 0;
		const pools = {
			targets: easePool(raw.targets, ease),
			distractors: easePool(raw.distractors, ease)
		};
		const share = lesson.targetShare ?? .5;
		const count = obstacles.length;
		const targets = count >= 4 ? Math.min(count - 2, Math.max(2, Math.round(count * share))) : Math.round(count * share);
		const targetAt = obstacles.map((_, i) => i < targets);
		for (let i = count - 1; i > 0; i--) {
			const j = Math.floor(rand() * (i + 1));
			[targetAt[i], targetAt[j]] = [targetAt[j], targetAt[i]];
		}
		const from = (pool) => pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
		obstacles.forEach((o, i) => {
			const target = targetAt[i];
			o.value = from(target ? pools.targets : pools.distractors);
			o.solid = target;
			if (o.move === "switch") o.gate = { here: from(target ? pools.distractors : pools.targets) };
		});
	}
	return {
		seed,
		obstacles,
		sections,
		portals
	};
}
/** The part of the song playing at a level time, if the level has a song. */
function sectionAt(level, at) {
	return level.sections?.find((s) => at >= s.from && at < s.to);
}
/** The move a press makes at a level time. */
function moveAt(level, at) {
	let move = "jump";
	for (const p of level.portals ?? []) if (p.at <= at + 1e-9) move = p.move;
	return move;
}
// ../../skeleton/src/proof/song.ts
var EPS = 1e-9;
var secs = (n) => n.toFixed(2);
var MOVE_WORDS = {
	jump: "jump",
	flip: "flip",
	switch: "switch lanes"
};
/**
* Property 15, rests are rests: in a part of the song marked as a rest, nothing counts down and nothing
* needs a press, from the first beep to the moment the obstacle is passed. And every obstacle asks for
* the move of the part it is in.
*/
function restsAreRests(level, input) {
	const tm = resolveTiming(input.timing);
	const label = input.label ?? `Level ${level.seed}`;
	const problems = [];
	for (const o of level.obstacles) {
		const first = cueTimes(o, tm)[0];
		const passed = o.start + o.width + tm.halfWidth;
		for (const s of level.sections ?? []) if (s.feel === "rest" && first < s.to - EPS && passed > s.from + EPS) problems.push(`${label}, obstacle ${o.index + 1} (${o.kind}): its countdown runs from ${secs(first)} s to ${secs(passed)} s, inside the rest '${s.name}' (${secs(s.from)} s to ${secs(s.to)} s). A rest must have nothing to press.`);
	}
	return proofResult(15, "Rests are rests", problems);
}
/**
* Property 16, portals give warning: when the move changes, the portal is announced a whole bar before
* any countdown in the new move begins, no countdown in the old move is still running over it, and every
* obstacle asks for the move that is in force when its countdown starts.
*/
function portalsGiveWarning(level, input) {
	const tm = resolveTiming(input.timing);
	const bar = barSeconds(tm);
	const label = input.label ?? `Level ${level.seed}`;
	const problems = [];
	for (const o of level.obstacles) {
		const first = cueTimes(o, tm)[0];
		const passed = o.start + o.width + tm.halfWidth;
		const wanted = o.move ?? "jump";
		const inForce = moveAt(level, first);
		const where = `${label}, obstacle ${o.index + 1} (${o.kind})`;
		if (inForce !== wanted) problems.push(`${where}: it asks the player to ${MOVE_WORDS[wanted]}, but when its countdown starts a press would ${MOVE_WORDS[inForce]}.`);
		for (const p of level.portals ?? []) if (first < p.at + bar - EPS && passed > p.at + EPS) problems.push(`${where}: its countdown (${secs(first)} s to ${secs(passed)} s) runs into the portal to ${MOVE_WORDS[p.move]} mode at ${secs(p.at)} s. Nothing may count down from the portal until one bar (${secs(bar)} s) after it.`);
	}
	return proofResult(16, "Portals give warning", problems);
}
/**
* Property 103, one right lane: every number gate has two different numbers, one in each lane, and
* exactly one of them fits the lesson's rule. The press is needed exactly when the right one is in the
* other lane (property 101 checks that half).
*/
function gatesHaveOneRightLane(lesson) {
	return (level, input) => {
		const label = input.label ?? `Level ${level.seed}`;
		const problems = [];
		for (const o of level.obstacles) {
			if ((o.move ?? "jump") !== "switch") continue;
			const where = `${label}, gate ${o.index + 1} (${o.kind})`;
			if (!lesson || o.value === void 0 || o.gate === void 0) {
				problems.push(`${where}: a gate needs a number in each lane and a rule to choose by.`);
				continue;
			}
			const there = lesson.isTarget(o.value);
			const here = lesson.isTarget(o.gate.here);
			if (o.value === o.gate.here) problems.push(`${where}: both lanes say ${o.value}, so there is nothing to choose.`);
			else if (there === here) problems.push(`${where}: ${o.gate.here} and ${o.value} ${there ? "both fit" : "both miss"} the rule, so there is not exactly one right lane.`);
			if (isSolid(o) !== there) problems.push(`${where}: the right lane is ${there ? "the other one" : "yours"}, but the gate asks the player to ${isSolid(o) ? "switch" : "stay"}.`);
		}
		return proofResult(103, "One right lane", problems);
	};
}
/**
* Property 104, gate words in time: both numbers of a gate can be said in full between the first beep
* and the fourth beat at every speed, Fast included, by a fair guess at speaking speed. The caption
* shows them from the first beep as well. At a voice slower than normal the words are the short form
* and are read no slower than three quarters speed (see `gateReading`), and this checks that reading.
*/
function gateWordsInTime(level, input) {
	const tm = resolveTiming(input.timing);
	const label = input.label ?? `Level ${level.seed}`;
	const [speed, fastest] = Object.entries(tm.rates).sort((a, b) => b[1] - a[1])[0];
	const countdownMs = 3 * tm.beat / fastest * 1e3;
	const problems = [];
	for (const o of level.obstacles) {
		if (!o.gate || o.value === void 0) continue;
		const voiceSpeed = input.voiceSpeed ?? 1;
		const reading = gateReading(voiceSpeed);
		const words = phrase(reading.key, {
			here: String(o.gate.here),
			there: String(o.value)
		});
		const ms = speechMs(words, Math.max(voiceSpeed, reading.minSpeed));
		if (ms > countdownMs + EPS) problems.push(`${label}, gate ${o.index + 1} (${o.kind}): "${words}" takes about ${Math.round(ms)} ms to say, but the countdown at ${speed} is ${Math.round(countdownMs)} ms. Use shorter numbers or a slower beat.`);
	}
	return proofResult(104, "Gate words in time", problems);
}
/** The song properties as extras for `prove`. */
function songProperties(lesson) {
	return [
		restsAreRests,
		portalsGiveWarning,
		gatesHaveOneRightLane(lesson),
		gateWordsInTime,
		lockedToTheSong
	];
}
// ../../skeleton/src/simple/index.ts
/** No two decisions closer than this, in real ms, at the speed the player chose (R1.2). */
var SIMPLE_GAP_MS = 2500;
/** The longest a stop in Séance Escape waits before its first choice, at least, after the choice before it (R1.2). */
var SIMPLE_STOP_GAP_MS = SIMPLE_GAP_MS;
/** Running seconds that make `SIMPLE_GAP_MS` of real time at a speed's rate. */
var simplePressGap = (rate) => SIMPLE_GAP_MS / 1e3 * rate;
/** The options a generator takes for a Keep it simple player at a speed, for a timing. */
function simpleLevelOptions(timing, speed, ease) {
	return {
		minPressGap: simplePressGap(timing.rates[speed]),
		ease
	};
}
/** When each decision is made, in real ms from the start of the level, at a speed. A gate and a jump are decisions alike. */
function decisionTimesMs(level, speed, timingInput) {
	const tm = resolveTiming(timingInput);
	const rate = tm.rates[speed];
	return level.obstacles.map((o) => idealPress(o, tm) / rate * 1e3);
}
/**
* Plain-words problems for every pair of decisions closer than `SIMPLE_GAP_MS` at a speed. Empty means
* the level asks one thing at a time (R1.2, R1.3). A gate is a decision like any other, so a gate never
* sits inside a jump's margin.
*/
function decisionsTooClose(level, speed, timingInput, label = `Level ${level.seed}`) {
	const times = decisionTimesMs(level, speed, timingInput);
	const problems = [];
	for (let i = 1; i < times.length; i++) {
		const gap = times[i] - times[i - 1];
		if (gap < 2499.999999) {
			const a = level.obstacles[i - 1];
			const b = level.obstacles[i];
			const what = (o) => (o.move ?? "jump") === "switch" ? "gate" : "jump";
			problems.push(`${label} at ${speed}: the ${what(a)} at obstacle ${i} and the ${what(b)} at obstacle ${i + 1} are ${Math.round(gap)} ms apart. With Keep it simple they must be at least ${SIMPLE_GAP_MS} ms apart, so it is ${Math.round(SIMPLE_GAP_MS - gap)} ms too close.`);
		}
	}
	return problems;
}
// ../../skeleton/src/proof/promises.ts
/**
* Property 24, one thing at a time: with Keep it simple on, no two decisions in a level are within 2.5 s of
* each other, in real time, at the speed the player chose. A gate and a jump are decisions alike.
*/
function oneThingAtATime(level, speed, timing, label = `Level ${level.seed}`) {
	return proofResult(24, "One thing at a time", decisionsTooClose(level, speed, timing, label));
}
/**
* Property 25, characters apart: every pair of speaking characters differs in at least two of pitch (by 0.1),
* pace (by 0.08), position (by 0.3) and signature (another wave, or a pitch a quarter higher or lower),
* so a player can tell who is speaking. See `differences` in speech/index.ts.
*/
function charactersApart(characters, label = "Characters") {
	return proofResult(25, "Characters apart", charactersTooAlike(characters, label));
}
/** The voice speeds the timing proofs are run at: the slowest, the normal and the fastest a player can ask for. */
var VOICE_PROOF_SPEEDS = [
	.5,
	1,
	2
];
/**
* Property 26, timing at every voice speed: every timing and speech-fit property in `check` passes at each
* of the voice speeds, 0.5x, 1x and 2x. `check` is given the voice speed and returns the properties to judge;
* every estimate made inside it (a line's length, how long an option stays lit) uses that speed too.
* A failure names the speed and the property that broke.
*/
function timingAtEveryVoiceSpeed(check, speeds = VOICE_PROOF_SPEEDS) {
	const problems = [];
	for (const voiceSpeed of speeds) for (const result of withVoiceSpeed(voiceSpeed, () => check(voiceSpeed))) {
		if (result.pass) continue;
		for (const why of result.counterexamples ?? [result.counterexample ?? "failed"]) problems.push(`At voice speed ${voiceSpeed}x, property ${result.id} (${result.name}) fails. ${why}`);
	}
	return proofResult(26, "Timing at every voice speed", problems);
}
// ../../skeleton/src/proof/index.ts
/**
* Run every built-in property, then any `extra` properties you supply for your
* own game rules. Results come back in that order.
*/
function prove(level, input) {
	const builtIn = [
		jumpable(level, input),
		reachable(level, input),
		unambiguousCues(level, input),
		multisensory(level, input),
		windowFloor(level, input),
		fourthBeatClears(level, input)
	];
	const custom = (input.extra ?? []).map((property) => property(level, input));
	return [...builtIn, ...custom];
}
/** Thrown when a level fails the proof. The game must never serve it (Req 8.9). */
var LevelRefused = class extends Error {
	failures;
	constructor(failures) {
		super("This level cannot be served:\n" + failures.map((f) => `- ${f.name}: ${f.counterexample ?? "failed"}`).join("\n"));
		this.failures = failures;
		this.name = "LevelRefused";
	}
};
// ../../skeleton/src/scanning/index.ts
var currentVoiceSpeed = 1;
var validSpeed = (v) => Number.isFinite(v) && v >= .5 && v <= 2 ? v : 1;
/** Run `fn` with the estimates at another voice speed, then put the player's back. For proofs. */
function withVoiceSpeed(speed, fn) {
	const before = currentVoiceSpeed;
	currentVoiceSpeed = validSpeed(speed);
	try {
		return fn();
	} finally {
		currentVoiceSpeed = before;
	}
}
/**
* A fair guess at how long a line takes to say, in ms, at a voice speed (default: the player's).
* A recorded clip counts for its real length. Both scale with the speed; a signature sound does not
* (see `spokenMs`).
*/
var speechMs = (label, speed = currentVoiceSpeed) => Math.max(400 + 65 * label.length, clipMs.get(label) ?? 0) / validSpeed(speed);
/**
* The real length, in ms, of each recorded line, by its exact text. A game that plays recordings fills this
* when it loads them, so every hold and proof waits for the clip and never for a shorter guess.
*/
var clipMs = /* @__PURE__ */ new Map();
/** How long an option stays lit: the player's dwell, or long enough to hear the label and a beat more. */
var dwellFor = (option, dwellMs, speed = currentVoiceSpeed) => Math.max(dwellMs, speechMs(option.label, speed) + 600);
function createScanner(config) {
	const options = [...config.options];
	let index = 0;
	let litAt = 0;
	let paused = false;
	let started = false;
	return {
		options,
		start(nowMs) {
			started = true;
			index = 0;
			litAt = nowMs;
			paused = false;
			return options[0] ?? null;
		},
		tick(nowMs) {
			if (!started || paused || options.length < 2) return null;
			if (nowMs - litAt < dwellFor(options[index], config.dwellMs)) return null;
			index = (index + 1) % options.length;
			litAt = nowMs;
			return options[index];
		},
		press: () => started ? options[index] ?? null : null,
		lit: () => started ? options[index] ?? null : null,
		pause() {
			paused = true;
		},
		resume(nowMs) {
			paused = false;
			litAt = nowMs;
		}
	};
}
/** The id a kit uses for the voice that speaks when no character is named. It is unnamed and has no signature unless the game gives one. */
var NARRATOR = "narrator";
var clamp$1 = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
var GATE_MIN_VOICE_SPEED = .75;
/** Which wording a gate's numbers are read in at a voice speed, and the slowest they are read at. */
function gateReading(voiceSpeed) {
	return {
		key: voiceSpeed < 1 ? "gateShort" : "gate",
		minSpeed: GATE_MIN_VOICE_SPEED
	};
}
/** Turn a declared character into the full view an output command carries. */
function speakerView(id, c) {
	return {
		...c,
		id,
		pitch: c.pitch ?? 1,
		rate: c.rate ?? 1,
		pan: clamp$1(c.pan ?? 0, -1, 1)
	};
}
/**
* Refuse characters that cannot work, now, in plain words: a signature of 300 ms or more, a position
* outside -1 to 1, a pitch or pace outside 0.5 to 2, a signature with no sound in it.
*/
function validateCharacters(characters) {
	const problems = [];
	for (const [id, c] of Object.entries(characters)) {
		const who = `Character '${id}'`;
		if (c.pitch !== void 0 && !(c.pitch >= .5 && c.pitch <= 2)) problems.push(`${who}: pitch ${c.pitch} is outside 0.5 to 2.`);
		if (c.rate !== void 0 && !(c.rate >= .5 && c.rate <= 2)) problems.push(`${who}: rate ${c.rate} is outside 0.5 to 2.`);
		if (c.pan !== void 0 && !(c.pan >= -1 && c.pan <= 1)) problems.push(`${who}: position ${c.pan} is outside -1 (left) to 1 (right).`);
		const s = c.signature;
		if (s) {
			if (!(s.ms > 0 && s.ms < 300)) problems.push(`${who}: the signature lasts ${s.ms} ms. It must be under 300 ms.`);
			if (!(s.hz > 0)) problems.push(`${who}: the signature needs a pitch above 0.`);
		}
		if (c.name !== void 0 && c.name.trim() === "") problems.push(`${who}: the name is empty. Leave it out for an unnamed narrator.`);
	}
	if (problems.length > 0) throw new Error(problems.join(" "));
}
/** The line as the live text and the captions show it: "Mabel: the line" for a named character. */
function labelled(text, who) {
	return who?.name ? `${who.name}: ${text}` : text;
}
var PITCH_APART = .1;
var RATE_APART = .08;
var POSITION_APART = .3;
/** Two signature pitches are apart when one is at least this many times the other (about 4 semitones). */
var SIGNATURE_HZ_RATIO = 1.25;
function signaturesDiffer(a, b) {
	if (!a && !b) return false;
	if (!a || !b) return true;
	if (a.wave !== b.wave) return true;
	return Math.max(a.hz, b.hz) / Math.min(a.hz, b.hz) >= SIGNATURE_HZ_RATIO;
}
/** In which of pitch, rate, position and signature two characters can be told apart. */
function differences(a, b) {
	const out = [];
	if (Math.abs((a.pitch ?? 1) - (b.pitch ?? 1)) >= PITCH_APART) out.push("pitch");
	if (Math.abs((a.rate ?? 1) - (b.rate ?? 1)) >= RATE_APART) out.push("rate");
	if (Math.abs((a.pan ?? 0) - (b.pan ?? 0)) >= POSITION_APART) out.push("position");
	if (signaturesDiffer(a.signature, b.signature)) out.push("signature");
	return out;
}
/** A plain-words list of the pairs that differ in fewer than two ways. Empty means every pair is apart. */
function charactersTooAlike(characters, label = "Characters") {
	const ids = Object.keys(characters);
	const problems = [];
	for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
		const a = characters[ids[i]];
		const b = characters[ids[j]];
		const apart = differences(a, b);
		if (apart.length < 2) {
			const gap = (x, y, fallback) => Math.abs((x ?? fallback) - (y ?? fallback));
			problems.push(`${label}: ${a.name ?? ids[i]} and ${b.name ?? ids[j]} differ only in ${apart.length === 0 ? "nothing" : apart[0]}. Their pitch is ${gap(a.pitch, b.pitch, 1).toFixed(2)} apart (it needs ${PITCH_APART}), their pace ${gap(a.rate, b.rate, 1).toFixed(2)} (${RATE_APART}), their position ${gap(a.pan, b.pan, 0).toFixed(2)} (${POSITION_APART}), and their signatures ${signaturesDiffer(a.signature, b.signature) ? "differ" : "are too alike"}. They need to differ in at least two of these, so a player can tell who is speaking.`);
		}
	}
	return problems;
}
var GENTLE_WINDOW_S = .2;
/** The bus lets the level rise this much at most in a window: a little under the rule, for what happens between steps. */
var GENTLE_BUS_RISE_DB = 11.5;
/** How often the bus works out its gain, in seconds. */
var GENTLE_STEP_S = .005;
/** A sound that is a fright is never louder than this share of full gain with Gentle scares on (R5.2). */
var GENTLE_SCARE_GAIN = .4;
var MUSIC_BUS_GAIN = 1.6;
var CUE_SECONDS = .16;
/** Long sounds fade in and out over a quarter of their length, at most half a second (see the player). */
var LONG_SECONDS = .6;
/** How Keep it simple turns music and ambience down (see simple/index.ts). Repeated here to avoid a cycle. */
var QUIET_SHARE = .6;
var toDb = (gain) => 20 * Math.log10(Math.max(gain, 1e-9));
var fromDb = (db) => 10 ** (db / 20);
var FLOOR = fromDb(-24);
var BUS_RATIO = fromDb(GENTLE_BUS_RISE_DB);
var WINDOW_STEPS = Math.round(GENTLE_WINDOW_S / GENTLE_STEP_S);
/**
* A fright, softened: lower in gain (never above `GENTLE_SCARE_GAIN`) and duller (a low-pass at or under
* `GENTLE_SCARE_FILTER_HZ`). Softening twice changes nothing more, so it combines with a game's own softer setting.
*/
function softSound(sound) {
	const shape = { ...sound.shape };
	shape.filterHz = Math.min(shape.filterHz ?? 1200, 900);
	if (shape.filterTo !== void 0) shape.filterTo = Math.min(shape.filterTo, 900);
	return {
		...sound,
		gain: Math.min(sound.gain ?? 1, GENTLE_SCARE_GAIN),
		shape
	};
}
function valueAt(curve, t) {
	const first = curve[0];
	const last = curve[curve.length - 1];
	if (!first || !last || t <= first[0] || t >= last[0]) return 0;
	for (let i = 1; i < curve.length; i++) {
		const b = curve[i];
		if (t <= b[0]) {
			const a = curve[i - 1];
			return b[0] === a[0] ? b[1] : a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]);
		}
	}
	return 0;
}
/** The envelope the player gives a sound (before the bus): a quick start, or a slow fade for a long sound. */
function envelopeOf(s) {
	const seconds = Math.max(.002, s.end - s.start);
	const fade = seconds > LONG_SECONDS ? Math.min(.5, seconds / 4) : Math.min(.01, seconds / 4);
	const hold = Math.max(s.start + fade, s.end - fade);
	return [
		[s.start, 0],
		[s.start + fade, s.peak],
		[hold, s.peak],
		[Math.max(hold + 1e-6, s.end), 0]
	];
}
/**
* The gentle master bus. Add each sound as it is scheduled; it returns the bus gain to play from that sound's
* start on (it replaces what was planned from there). Adding sounds in any order gives the same gain in the end.
*/
var GentleBus = class {
	keepAll;
	/** Every sound's envelope, filed by each second it sounds in, so the total at a moment is quick to find. */
	bySecond = /* @__PURE__ */ new Map();
	/** The level let out at each step (index), and the total asked for. */
	out = /* @__PURE__ */ new Map();
	asked = /* @__PURE__ */ new Map();
	horizon = -Infinity;
	/** The total asked for at a step, from every sound. */
	totalAt(k) {
		const t = k * GENTLE_STEP_S;
		let sum = 0;
		for (const c of this.bySecond.get(Math.floor(t)) ?? []) if (k >= c.from && k <= c.to) sum += valueAt(c.curve, t);
		return sum;
	}
	/**
	* Add a sound (its envelope). Returns (time, gain) points for the bus from the sound's start to the end of
	* everything planned. With `later`, nothing is worked out yet: call `settle` once after adding many.
	*/
	add(curve, later = false) {
		const from = Math.floor(curve[0][0] / GENTLE_STEP_S);
		const to = Math.ceil(curve[curve.length - 1][0] / GENTLE_STEP_S);
		const entry = {
			from,
			to,
			curve
		};
		for (let s = Math.floor(curve[0][0]); s <= Math.floor(curve[curve.length - 1][0]); s++) {
			const list = this.bySecond.get(s);
			if (list) list.push(entry);
			else this.bySecond.set(s, [entry]);
		}
		this.horizon = Math.max(this.horizon, to);
		this.earliest = Math.min(this.earliest, from);
		if (later) return [];
		const gains = this.work(from);
		this.earliest = Infinity;
		return gains;
	}
	earliest = Infinity;
	/** Work out everything added with `later`. */
	settle() {
		if (Number.isFinite(this.earliest)) this.work(this.earliest);
		this.earliest = Infinity;
	}
	/** Work the levels out again from step `from`, and return the gains from there. */
	work(from) {
		const gains = [];
		let last = NaN;
		const recent = [];
		for (let j = from - WINDOW_STEPS; j < from; j++) recent.push(Math.max(this.out.get(j) ?? 0, FLOOR));
		for (let k = from; k <= this.horizon + 1; k++) {
			const want = this.totalAt(k);
			let low = Infinity;
			for (const v of recent) if (v < low) low = v;
			const level = Math.min(want, low * BUS_RATIO);
			recent.shift();
			recent.push(Math.max(level, FLOOR));
			this.out.set(k, level);
			this.asked.set(k, want);
			const g = want > 1e-9 ? level / want : 1;
			if (!(Math.abs(g - last) < .002) || k === from) {
				gains.push([k * GENTLE_STEP_S, g]);
				last = g;
			}
		}
		this.prune(from - 400);
		return gains;
	}
	/** Forget what ended long ago, so a long game does not slow down. */
	prune(before) {
		if (!this.keepAll && this.bySecond.size > 30) {
			const second = Math.floor(before * GENTLE_STEP_S);
			for (const s of [...this.bySecond.keys()]) if (s < second) this.bySecond.delete(s);
		}
		if (!this.keepAll && this.out.size > 4e3) {
			for (const k of [...this.out.keys()]) if (k < before) {
				this.out.delete(k);
				this.asked.delete(k);
			}
		}
	}
	/** The level let out at a time (what the speakers play), and what was asked for. */
	levelAt(t) {
		const k = Math.round(t / GENTLE_STEP_S);
		return {
			out: this.out.get(k) ?? 0,
			asked: this.asked.get(k) ?? 0
		};
	}
	/** Every step worked out, in order: [time, level out, level asked]. */
	levels() {
		return [...this.out.keys()].sort((a, b) => a - b).map((k) => [
			k * GENTLE_STEP_S,
			this.out.get(k),
			this.asked.get(k) ?? 0
		]);
	}
	/** A proof keeps every step, to measure them all afterwards. The player forgets what is long past. */
	constructor(keepAll = false) {
		this.keepAll = keepAll;
	}
	/** Forget everything (after the player silences every sound). */
	clear() {
		this.bySecond.clear();
		this.out.clear();
		this.asked.clear();
		this.horizon = -Infinity;
	}
};
/** The biggest rise, in dB, within 200 ms, in a list of levels taken every 5 ms ([time, level]). */
function maxRiseDb(levels) {
	let best = {
		riseDb: 0,
		at: levels[0]?.[0] ?? 0
	};
	for (let i = 0; i < levels.length; i++) {
		const before = toDb(Math.max(levels[i][1], FLOOR));
		for (let j = i + 1; j < levels.length && levels[j][0] - levels[i][0] <= .200000001; j++) {
			const rise = toDb(Math.max(levels[j][1], FLOOR)) - before;
			if (rise > best.riseDb) best = {
				riseDb: rise,
				at: levels[i][0]
			};
		}
	}
	return best;
}
/**
* The sounds a list of commands makes when the web player plays them, at `rate` running seconds per real second.
* `simple` applies what Keep it simple does to the music and ambience.
*/
function plannedSounds(commands, rate = 1, options = {}) {
	const master = options.master ?? .35;
	const cueSeconds = options.cueSeconds ?? CUE_SECONDS;
	const out = [];
	for (const c of commands) {
		if (c.channel !== "sound") continue;
		const start = c.at / Math.max(rate, .01);
		const shape = c.shape ?? {};
		const seconds = shape.span !== void 0 ? shape.span / Math.max(rate, .01) : shape.seconds ?? (c.role === "reward" ? .14 : cueSeconds);
		const quiet = options.simple && (c.role === "music" || c.role === "ambience") ? QUIET_SHARE : 1;
		const peak = Math.max(0, Math.min(1, c.gain * quiet)) * master * (c.role === "music" ? MUSIC_BUS_GAIN : 1);
		const what = `the ${c.role} sound at ${c.hz > 0 ? `${Math.round(c.hz)} Hz` : "noise"}`;
		const bed = c.role === "music" || c.role === "ambience" ? { bed: true } : {};
		if (c.role === "reward") out.push({
			start,
			end: start + .14,
			peak,
			what
		}, {
			start: start + .12,
			end: start + .32,
			peak,
			what
		});
		else out.push({
			start,
			end: start + seconds,
			peak,
			what,
			...bed
		});
	}
	return out.sort((a, b) => a.start - b.start);
}
/**
* Property 27, gentle loudness: with Gentle scares on, the sounds together never rise more than 12 dB within
* 200 ms. Pass what a level or an event renders under a profile with `gentleScares` on, and the speed rate.
* Every sound goes through the same bus the web player uses (`GentleBus`), and the level it lets out is then
* measured again from scratch. It also fails when the bus would hold a sound (not music or ambience) more than
* 12 dB under what it asked for at its loudest, since it could then no longer tell the player what it told them.
*/
function gentleLoudness(commands, rate = 1, label = "Level", options = {}) {
	const problems = [];
	const bus = new GentleBus(true);
	const sounds = plannedSounds(commands, rate, options);
	const curves = sounds.map((s) => envelopeOf(s));
	curves.forEach((c) => void bus.add(c, true));
	bus.settle();
	sounds.forEach((s, i) => {
		if (s.bed) return;
		const at = curves[i][1][0];
		const { out, asked } = bus.levelAt(at);
		const cut = asked > 1e-9 ? toDb(asked) - toDb(Math.max(out, 1e-9)) : 0;
		if (cut > 12) problems.push(`${label}: ${s.what} at ${s.start.toFixed(2)} s is held ${cut.toFixed(1)} dB under its loudness to keep the 12 dB rule. More than 12 dB could hide what it tells the player, so it is ${(cut - 12).toFixed(1)} dB too much.`);
	});
	const worst = maxRiseDb(bus.levels().map(([t, out]) => [t, out]));
	if (worst.riseDb > 12.000001) {
		const near = [...sounds].sort((a, b) => Math.abs(a.start - worst.at - GENTLE_WINDOW_S) - Math.abs(b.start - worst.at - GENTLE_WINDOW_S))[0];
		problems.push(`${label}: at ${Math.max(0, worst.at).toFixed(2)} s the sound rises ${worst.riseDb.toFixed(1)} dB within ${GENTLE_WINDOW_S * 1e3} ms${near ? ` (${near.what})` : ""}. With Gentle scares on it may rise at most 12 dB, so it is ${(worst.riseDb - 12).toFixed(1)} dB too much.`);
	}
	return proofResult(27, "Gentle loudness", problems);
}
/**
* The share of a beep's loudness each layer may use. `ducked` is used whenever a cue can sound; with
* every other bed at its own share the total stays under half a beep (6 dB). `open` is used in between.
*/
var TRACK_LEVELS = {
	open: {
		bass: .3,
		melody: .26,
		kick: .33,
		hat: .1,
		pluck: .22,
		chord: .075,
		snare: .18,
		shaker: .075,
		drone: .09,
		choir: .05,
		far: .07,
		doomDrone: .12,
		doomPad: .09,
		doomDrum: .42,
		doomCluster: .07,
		doomBell: .2,
		doomRiser: .16
	},
	ducked: {
		bass: .008,
		melody: 0,
		kick: .008,
		hat: .005,
		pluck: 0,
		chord: .002,
		snare: .006,
		shaker: .002,
		drone: .0015,
		choir: 0,
		far: 0,
		doomDrone: .001,
		doomPad: 0,
		doomDrum: 0,
		doomCluster: 0,
		doomBell: 0,
		doomRiser: 0
	}
};
/** The share of a layer that plays before the streak builds the band (the layers are all there from the first bar). */
var TRACK_BASE_SHARE = .78;
TRACK_LEVELS.ducked;
var NOTE = /^[0-9.-]{8}$/;
var HITS = /^[.xX]{8}$/;
/** Check a track and say, in plain words, what is wrong. Called when the kit is made. */
function validateTrack(spec) {
	const where = `Track '${spec.name}'`;
	if (!(spec.rootHz >= 60 && spec.rootHz <= 132)) throw new Error(`${where}: rootHz is ${spec.rootHz}. It must be from 60 to 132 so the music stays under the beeps.`);
	if (spec.scale.length === 0 || spec.scale.some((s) => !(s >= 0 && s <= 12))) throw new Error(`${where}: scale needs steps from 0 to 12 semitones.`);
	if (spec.slotSeconds !== void 0 && !(spec.slotSeconds >= .1 && spec.slotSeconds <= 2)) throw new Error(`${where}: slotSeconds must be from 0.1 to 2.`);
	if (spec.swing !== void 0 && !(spec.swing >= 0 && spec.swing <= .3)) throw new Error(`${where}: swing must be from 0 to 0.3.`);
	if (spec.space && !(spec.space.seconds >= .25 && spec.space.seconds <= 4 && spec.space.wet >= 0 && spec.space.wet <= .5)) throw new Error(`${where}: space needs a room of 0.25 to 4 seconds and a wet share from 0 to 0.5.`);
	const lift = spec.phase2?.lift ?? 0;
	if (!Number.isInteger(lift) || lift < 0 || lift > 7) throw new Error(`${where}: phase2 lift must be a whole number of semitones from 0 to 7.`);
	if (trackCeilingHz(spec) > 264.000000001) throw new Error(`${where}: with its highest note and its lift the track reaches ${Math.round(trackCeilingHz(spec))} Hz. It must stay under 264 Hz so the beeps keep their own pitch range.`);
	if (spec.doom) validateDoom(spec.doom, where);
	for (const [name, need] of Object.entries(spec.stems ?? {})) if (!(typeof need === "number" && need >= 0 && need <= 20)) throw new Error(`${where}: stems.${name} must be a streak from 0 to 20.`);
	for (const chord of spec.chords ?? []) {
		if (!/^[0-9]{2,4}$/.test(chord)) throw new Error(`${where}: a chord is 2 to 4 digits that are steps of the scale, not '${chord}'.`);
		for (const ch of chord) if (Number(ch) >= spec.scale.length) throw new Error(`${where}: chord '${chord}' uses step ${ch}, but the scale has only ${spec.scale.length} steps.`);
	}
	const layers = [
		[
			"bass",
			spec.bass,
			NOTE
		],
		[
			"melody",
			spec.melody,
			NOTE
		],
		[
			"kick",
			spec.kick,
			HITS
		],
		[
			"hat",
			spec.hat,
			HITS
		],
		[
			"pluck",
			spec.pluck,
			NOTE
		],
		[
			"snare",
			spec.snare,
			HITS
		],
		[
			"shaker",
			spec.shaker,
			HITS
		],
		[
			"phase2 kick",
			spec.phase2?.kick,
			HITS
		],
		[
			"phase2 snare",
			spec.phase2?.snare,
			HITS
		],
		[
			"phase2 shaker",
			spec.phase2?.shaker,
			HITS
		],
		[
			"phase2 hat",
			spec.phase2?.hat,
			HITS
		]
	];
	for (const [layer, bars, shape] of layers) {
		if (bars === void 0 && layer !== "bass" && layer !== "melody" && layer !== "kick") continue;
		if (!bars || bars.length === 0) throw new Error(`${where}: ${layer} needs at least one bar.`);
		for (const bar of bars) {
			if (!shape.test(bar)) throw new Error(shape === NOTE ? `${where}: a ${layer} bar must be 8 characters of digits, dashes and dots, not '${bar}'.` : `${where}: a ${layer} bar must be 8 characters of x, X and dots, not '${bar}'.`);
			if (shape !== NOTE) continue;
			for (const ch of bar) if (ch >= "0" && ch <= "9" && Number(ch) >= spec.scale.length) throw new Error(`${where}: ${layer} uses step ${ch}, but the scale has only ${spec.scale.length} steps.`);
		}
	}
}
/** The highest doom note, in Hz (the open cluster included). */
var doomTopHz = (d) => Math.max(d.droneHz, d.pad.hz * 2 ** (Math.max(...d.pad.notes) / 12), d.drum.hz, d.cluster.hz * 2 ** (Math.max(...d.cluster.notes, ...d.cluster.open) / 12), d.bell.hz);
/** The highest pitch the track can play, in Hz. The proof checks it against the beeps. */
var trackCeilingHz = (spec) => Math.max(spec.rootHz * 2 ** ((Math.max(...spec.scale) + (spec.phase2?.lift ?? 0)) / 12), spec.doom ? doomTopHz(spec.doom) : 0);
function validateDoom(d, where) {
	if (!(d.droneHz >= 35 && d.droneHz <= 55)) throw new Error(`${where}: the doom drone must be from 35 to 55 Hz, not ${d.droneHz}.`);
	if (!(Number.isInteger(d.swellBars) && d.swellBars >= 4 && d.swellBars <= 32)) throw new Error(`${where}: doom swellBars must be a whole number from 4 to 32.`);
	if (!(d.bell.every >= 1 && d.bell.every <= 16 && Number.isInteger(d.bell.every) && d.bell.slot >= 0 && d.bell.slot < 8 && Number.isInteger(d.bell.slot))) throw new Error(`${where}: the doom bell needs a whole number of bars from 1 to 16 and a slot from 0 to 7.`);
	if (d.pad.notes.length === 0 || d.cluster.notes.length < 2) throw new Error(`${where}: the doom pad needs a note and the cluster at least two.`);
	for (const bars of [d.drum.bars, d.drum.phase2]) if (bars.length === 0 || bars.some((b) => !HITS.test(b))) throw new Error(`${where}: doom drum bars must be 8 characters of x, X and dots.`);
}
/** The shape of a slow swell over `bars` bars: 0 at the start, 1 in the middle, 0 at the end, as a triangle. */
var swell = (bar, bars) => {
	const p = (bar % bars + bars) % bars / bars;
	return 1 - Math.abs(2 * p - 1);
};
/** Song energy at which each layer joins. */
var ENERGY = {
	kick: .3,
	hat: .6,
	drop: .9
};
/** A fixed pseudo-random number from 0 to 1 for a bar, so far-off sounds fall in the same places every play. */
var farHash = (i, salt) => {
	const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
	return x - Math.floor(x);
};
var pick = (bars, bar) => bars[(bar % bars.length + bars.length) % bars.length];
/** How many slots a note at `slot` lasts: itself and every dash after it in the bar. */
function lengthOf(pattern, slot) {
	let n = 1;
	while (slot + n < 8 && pattern[slot + n] === "-") n++;
	return n;
}
/** The notes of a track for one stretch of time, on one steady grid, so stretches join up seamlessly. */
function trackNotes(spec, w) {
	const slot = spec.slotSeconds ?? w.slot;
	const out = [];
	const quietAt = (t, end) => w.quiet === void 0 || w.quiet.some(([a, b]) => end > a && t < b);
	const room = spec.space ? {
		echo: spec.space.wet,
		echoSeconds: spec.space.seconds
	} : {};
	const push = (at, hz, wave, gain, pan, shape) => {
		if (gain <= 0) return;
		out.push({
			channel: "sound",
			senses: ["hearing"],
			at,
			role: "music",
			hz,
			wave,
			gain,
			pan: w.mono ? 0 : pan,
			shape
		});
	};
	const phase2 = w.phase === 1 ? spec.phase2 : void 0;
	const root = spec.rootHz * 2 ** ((phase2?.lift ?? 0) / 12);
	const hz = (step, octave) => root * 2 ** (spec.scale[Number(step)] / 12) * octave;
	const energy = Math.min(1, Math.max(0, w.energy ?? 1));
	const drop = w.energy !== void 0 && energy >= ENERGY.drop;
	const melodyFade = energy < ENERGY.kick ? 1 : 1 - .8 * Math.min(1, Math.max(0, w.tension));
	const stems = spec.stems;
	const joined = (need, fallback) => stems === void 0 || w.streak === void 0 || w.streak >= (need ?? fallback);
	const bassIn = true;
	const bodyShare = joined(stems?.bass, 2) ? 1 : TRACK_BASE_SHARE;
	const pluckIn = joined(stems?.pluck, 4);
	const melodyIn = true;
	const leadShare = joined(stems?.melody, 6) ? 1 : TRACK_BASE_SHARE;
	const kickBars = phase2?.kick ?? spec.kick;
	const hatBars = phase2?.hat ?? spec.hat;
	const snareBars = phase2?.snare ?? spec.snare;
	const shakerBars = phase2?.shaker ?? spec.shaker;
	const swing = spec.swing ?? 0;
	const voiced = (voice) => voice ? { voice } : {};
	const drums = (voice) => spec.drums ? { voice } : {};
	const offset = w.offset ?? 0;
	for (let k = Math.ceil((w.from - offset) / slot - 1e-9); offset + k * slot < w.to - 1e-9; k++) {
		const bar = Math.floor(k / 8);
		const s = (k % 8 + 8) % 8;
		const t = offset + k * slot + (s % 2 === 1 ? swing * slot : 0);
		const level = (open, ducked, end) => (quietAt(t, end) ? ducked : open) * w.level;
		{
			const bassBar = pick(spec.bass, bar);
			const b = bassBar[s];
			if (b >= "0" && b <= "9") {
				const span = lengthOf(bassBar, s) * slot * .92;
				push(t, hz(b, .5), spec.bassWave ?? "square", level(TRACK_LEVELS.open.bass, TRACK_LEVELS.ducked.bass, t + span) * bodyShare, 0, {
					filterHz: 650,
					span,
					...voiced(spec.bassVoice)
				});
			}
		}
		if (w.tension < .75 && melodyIn) {
			const melodyBar = pick(spec.melody, bar);
			const m = melodyBar[s];
			if (m >= "0" && m <= "9") {
				const span = lengthOf(melodyBar, s) * slot * .92;
				push(t, hz(m, 1), spec.melodyWave ?? "square", level(TRACK_LEVELS.open.melody, TRACK_LEVELS.ducked.melody, t + span) * melodyFade * leadShare, s % 2 === 0 ? -.25 : .25, {
					filterHz: 1800,
					filterTo: 1200,
					span,
					...voiced(spec.melodyVoice),
					...spec.melodyVoice ? room : {}
				});
			}
		}
		if (spec.pluck && pluckIn && w.tension < .85) {
			const pluckBar = pick(spec.pluck, bar);
			const p = pluckBar[s];
			if (p >= "0" && p <= "9") {
				const span = Math.max(3, lengthOf(pluckBar, s)) * slot * .92;
				push(t, hz(p, 1), "triangle", level(TRACK_LEVELS.open.pluck, TRACK_LEVELS.ducked.pluck, t + span) * melodyFade, s % 2 === 0 ? .2 : -.2, {
					voice: "pluck",
					filterHz: 2400,
					span,
					...room
				});
			}
		}
		if (s === 0) {
			const span = 8 * slot * 1.25;
			const chord = spec.chords ? pick(spec.chords, bar) : void 0;
			if (chord && bassIn) {
				const g = level(TRACK_LEVELS.open.chord, TRACK_LEVELS.ducked.chord, t + span) * bodyShare;
				[...chord].forEach((d, i) => push(t, hz(d, 1), "triangle", g, (i - (chord.length - 1) / 2) * .25, {
					voice: "pad",
					filterHz: 900,
					span,
					...room
				}));
			}
			if (spec.bed) {
				const drone = level(TRACK_LEVELS.open.drone, TRACK_LEVELS.ducked.drone, t + span);
				push(t, root * .5, "sine", drone, 0, {
					voice: "sub",
					filterHz: 200,
					span
				});
				if (root * 1.5 <= 264) push(t, root * 1.5, "triangle", drone, 0, {
					voice: "pad",
					filterHz: 420,
					span,
					wobbleHz: .18,
					wobble: .012,
					...room
				});
				if (w.tension < .75) push(t, hz(chord ? chord.split("").sort().at(-1) : "2", 1), "sine", level(TRACK_LEVELS.open.choir, TRACK_LEVELS.ducked.choir, t + span), .3 * (bar % 2 === 0 ? 1 : -1), {
					voice: "choir",
					span,
					wobbleHz: 4.5,
					wobble: .006,
					...room
				});
			}
		}
		if (spec.bed && s % 2 === 1 && s <= 5 && w.tension < .6 && s === 3 + 2 * Math.floor(farHash(bar, 2) * 2)) {
			const roll = farHash(bar, 1);
			const far = (at, hzNow, span, shape) => {
				if (quietAt(at, at + span)) return;
				push(at, hzNow, "sine", TRACK_LEVELS.open.far * w.level, farHash(bar, 3) * 1.2 - .6, {
					span,
					echo: .5,
					echoSeconds: 2.5,
					...shape
				});
			};
			if (roll < .16) {
				const top = Math.min(root * 2, 264);
				far(t, top, slot * 2.2, {
					voice: "owl",
					filterHz: 900
				});
				far(t + slot * 2, top * .84, slot * 2.6, {
					voice: "owl",
					filterHz: 800
				});
			} else if (roll < .24) far(t, 0, slot * 3, {
				voice: "creak",
				noise: true,
				filterHz: 500,
				filterTo: 1400
			});
		}
		const doom = spec.doom;
		if (doom) {
			const heavy = w.phase === 1 ? 1.35 : 1;
			const sw = swell(bar, doom.swellBars);
			if (s === 0) {
				const span = 8 * slot * 1.25;
				const drone = level(TRACK_LEVELS.open.doomDrone, TRACK_LEVELS.ducked.doomDrone, t + span) * (.45 + .55 * sw) * heavy;
				push(t, doom.droneHz, "sine", drone, 0, {
					voice: "sub",
					filterHz: 160,
					span
				});
				push(t, doom.droneHz * 2, "sine", drone * .45, 0, {
					voice: "sub",
					filterHz: 240,
					span
				});
				const padGain = level(TRACK_LEVELS.open.doomPad, TRACK_LEVELS.ducked.doomPad, t + span) * (.5 + .5 * sw) * heavy;
				doom.pad.notes.forEach((n, i) => push(t, doom.pad.hz * 2 ** (n / 12), "triangle", padGain, (i % 2 === 0 ? -1 : 1) * .3, {
					voice: doom.pad.voice,
					filterHz: 950,
					filterTo: 170,
					span,
					...room
				}));
				const creep = Math.min(1, Math.max(0, (sw - .25) / .75));
				const cluster = level(TRACK_LEVELS.open.doomCluster, TRACK_LEVELS.ducked.doomCluster, t + span) * creep * heavy;
				(w.phase === 1 ? [...doom.cluster.notes, ...doom.cluster.open] : doom.cluster.notes).forEach((n, i) => push(t, doom.cluster.hz * 2 ** (n / 12), "sine", cluster, (i % 3 - 1) * .35, {
					voice: "choir",
					span,
					wobbleHz: 3.2,
					wobble: .012,
					...room
				}));
			}
			const drumHit = pick(w.phase === 1 ? doom.drum.phase2 : doom.drum.bars, bar)[s];
			if (drumHit !== ".") {
				const span = slot * (doom.drum.voice === "timpani" ? 4 : 2);
				push(t, doom.drum.hz, "sine", level(TRACK_LEVELS.open.doomDrum, TRACK_LEVELS.ducked.doomDrum, t + span) * (drumHit === "X" ? 1 : .7) * heavy, 0, {
					voice: doom.drum.voice,
					hzTo: doom.drum.hz * .72,
					filterHz: doom.drum.voice === "timpani" ? 420 : 900,
					span,
					...room
				});
			}
			const every = w.phase === 1 ? Math.max(1, Math.ceil(doom.bell.every / 2)) : doom.bell.every;
			const impact = w.phase === 1 && w.phaseBar === 1 && s === 0;
			if (s === doom.bell.slot && bar % every === 0 && bar > 0 || impact) {
				const span = slot * 9;
				push(t, doom.bell.hz, "sine", level(TRACK_LEVELS.open.doomBell, TRACK_LEVELS.ducked.doomBell, t + span) * heavy * (impact ? 1.3 : 1), 0, {
					voice: doom.bell.voice,
					filterHz: 1300,
					span,
					echo: .4,
					echoSeconds: 2.8
				});
			}
			if (w.phase === 1 && w.phaseBar === 0 && s % 2 === 0) {
				const seg = s / 2;
				const span = slot * 2;
				push(t, 0, "sine", level(TRACK_LEVELS.open.doomRiser, TRACK_LEVELS.ducked.doomRiser, t + span) * (.4 + .2 * seg), 0, {
					noise: true,
					voice: "riser",
					filterHz: 180 * 2 ** (seg * 1.1),
					filterTo: 180 * 2 ** ((seg + 1) * 1.1),
					span
				});
			}
		}
		const kc = pick(kickBars, bar)[s];
		if (kc !== "." && energy >= ENERGY.kick && (w.tension > .2 || bar % 2 === 0 || drop)) {
			const strong = kc === "X" ? 1 : .75;
			const span = Math.min(.16, slot * .8);
			const quiet = quietAt(t, t + span);
			push(t, 150, "sine", level(TRACK_LEVELS.open.kick, TRACK_LEVELS.ducked.kick, t + span) * strong, 0, {
				hzTo: 48,
				span,
				...drums("kick")
			});
			if (!quiet) push(t, 0, "sine", TRACK_LEVELS.open.hat * w.level * strong, 0, {
				noise: true,
				filterHz: 2500,
				filterTo: 900,
				span: .02
			});
		}
		if (snareBars && energy >= ENERGY.kick) {
			const hit = pick(snareBars, bar)[s];
			if (hit !== ".") {
				const span = Math.min(.2, slot * .9);
				push(t, 0, "sine", level(TRACK_LEVELS.open.snare, TRACK_LEVELS.ducked.snare, t + span) * (hit === "X" ? 1 : .7), .1, {
					noise: true,
					filterHz: 3800,
					filterTo: 1800,
					span,
					...drums("snare")
				});
			}
		}
		if (shakerBars && energy >= ENERGY.kick) {
			const hit = pick(shakerBars, bar)[s];
			if (hit !== ".") {
				const span = .06;
				push(t, 0, "sine", level(TRACK_LEVELS.open.shaker, TRACK_LEVELS.ducked.shaker, t + span) * (hit === "X" ? 1 : .65), s % 2 === 0 ? -.35 : .35, {
					noise: true,
					filterHz: 6500,
					filterTo: 8500,
					span,
					...drums("shaker")
				});
			}
		}
		if (hatBars && energy >= ENERGY.hat && (w.tension >= .35 || drop)) {
			const hc = pick(hatBars, bar)[s];
			if (hc !== ".") {
				const span = .04;
				push(t, 0, "sine", level(TRACK_LEVELS.open.hat, TRACK_LEVELS.ducked.hat, t + span) * (hc === "X" ? 1 : .7), s % 2 === 0 ? .3 : -.3, {
					noise: true,
					filterHz: 7e3,
					filterTo: 9e3,
					span,
					...drums("hat")
				});
			}
		}
	}
	return out;
}
// ../../skeleton/src/channels/audio.ts
var DEFAULT_AUDIO = {
	ambience: true,
	music: true,
	approach: true,
	effects: true,
	keyHz: 110,
	track: null,
	trackSlot: .25,
	recipes: {}
};
var clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
/** Semitones above the base note for each step of a streak: a major pentatonic scale, then up an octave. */
var SCALE = [
	0,
	2,
	4,
	7,
	9,
	12,
	14,
	16,
	19,
	21,
	24
];
/** An angle in degrees, folded into [-180, 180). 0 is straight ahead, positive is to the right. */
function foldAngle(angle) {
	return ((angle + 180) % 360 + 360) % 360 - 180;
}
/** Eight plain words for where something is: "ahead", "ahead right", "right", "behind right", "behind"... */
function compassWord(angle) {
	const a = foldAngle(angle);
	const abs = Math.abs(a);
	if (abs <= 22.5) return "ahead";
	if (abs >= 157.5) return "behind";
	const side = a > 0 ? "right" : "left";
	if (abs <= 67.5) return `ahead ${side}`;
	if (abs < 112.5) return side;
	return `behind ${side}`;
}
/**
* Give an event `x` (-1 left to 1 right) for a simple left-right pan, or `angle`
* (degrees, 0 ahead, 90 right, 180 behind) for a full circle, plus `distance`
* (0 close to 1 far). A sound from behind is also a little quieter and duller,
* which is how ears tell front from back.
*/
function placementOf(event) {
	const distance = clamp(dataNumber(event, "distance") ?? .5, 0, 1);
	const near = 1 - .6 * distance;
	const bright = 600 + 3400 * (1 - distance);
	const angle = dataNumber(event, "angle");
	if (angle !== void 0) {
		const rad = foldAngle(angle) * Math.PI / 180;
		const behind = (1 - Math.cos(rad)) / 2;
		return {
			pan: Math.sin(rad),
			gainScale: near * (1 - .25 * behind),
			filterHz: bright * (1 - .5 * behind),
			space: {
				x: Math.sin(rad),
				y: 0,
				z: -Math.cos(rad)
			}
		};
	}
	return {
		pan: clamp(dataNumber(event, "x") ?? 0, -1, 1),
		gainScale: near,
		filterHz: bright
	};
}
/** Words for text slots: where something is, so a deaf player reads what a blind player hears. */
function directionWords(event) {
	const words = {};
	const angle = dataNumber(event, "angle");
	const x = dataNumber(event, "x");
	const distance = dataNumber(event, "distance");
	if (angle !== void 0) words.side = compassWord(angle);
	else if (x !== void 0) words.side = x < -.25 ? "left" : x > .25 ? "right" : "ahead";
	if (distance !== void 0) words.range = distance < .34 ? "close" : distance < .67 ? "near" : "far";
	return words;
}
/**
* Shares of the cue gain. Two bars overlap at any moment, so the worst-case bed
* total is 2 x (ambience + music) + approach = 2 x (0.075 + 0.07) + 0.2 = 0.49,
* just under the 0.5 that the 6 dB rule allows. These are a first guess made
* without ears: tune the overall loudness with the web adapter's `sound.masterGain`.
*/
var BED_SHARE = {
	approach: .2,
	ambience: .075,
	musicRoot: .04,
	musicFifth: .02,
	musicOctave: .01,
	/** Wind and room tone when no cue can sound under the bar (the game said when its cues are). */
	ambienceOpen: .16
};
var BAR_OVERLAP = 1.25;
var clamp01 = (n) => Math.max(0, Math.min(1, n));
/** The sound commands for the world and the player's body. Beeps and chimes stay in the sound channel. */
function worldSound(event, profile, options, voice) {
	const cues = profile.volume.cues;
	const centre = profile.mono;
	const sound = (role, hz, wave, gain, pan, shape) => ({
		channel: "sound",
		senses: ["hearing"],
		at: event.at,
		role,
		hz,
		wave,
		gain,
		pan: centre ? 0 : pan,
		shape: centre && shape ? {
			...shape,
			panTo: void 0
		} : shape
	});
	/** Apply the developer's own recipe over a default sound. A bed can never be louder than its share. */
	const withRecipe = (key, cmd) => {
		const r = options.recipes[key];
		if (!r || cmd.channel !== "sound") return [cmd];
		const ceiling = cmd.role === "approach" ? BED_SHARE.approach * cues : cues;
		const shape = {
			...cmd.shape,
			...r.shape
		};
		return [{
			...cmd,
			hz: r.hz ?? cmd.hz,
			wave: r.wave ?? cmd.wave,
			gain: r.gain !== void 0 ? Math.min(r.gain * cues, ceiling) : cmd.gain,
			pan: centre ? 0 : cmd.pan,
			shape: centre ? {
				...shape,
				panTo: void 0
			} : shape
		}];
	};
	switch (event.type) {
		case EVENT_TYPES.approaching: {
			if (!options.approach) return [];
			const span = dataNumber(event, "span") ?? 1.2;
			return withRecipe("approach", sound("approach", voice.hz / 2, voice.wave, BED_SHARE.approach * cues, .8, {
				hzTo: voice.hz / 2 * 1.5,
				panTo: 0,
				filterHz: 300,
				filterTo: 2200,
				span
			}));
		}
		case EVENT_TYPES.jumped:
			if (!options.effects) return [];
			return [...withRecipe("jumped", sound("effect", 0, "sine", .7 * cues, 0, {
				noise: true,
				filterHz: 500,
				filterTo: 3e3,
				seconds: .28
			})), ...options.track && !options.recipes.jumped ? [sound("effect", options.track.rootHz * 2, "triangle", .3 * cues, 0, {
				voice: "pluck",
				filterHz: 2400,
				seconds: .35
			})] : []];
		case EVENT_TYPES.landed: return options.effects ? withRecipe("landed", options.track ? sound("effect", options.track.rootHz, "sine", .6 * cues, 0, {
			hzTo: options.track.rootHz / 2,
			voice: "sub",
			seconds: .22
		}) : sound("effect", 95, "sine", .6 * cues, 0, {
			hzTo: 45,
			seconds: .2
		})) : [];
		case EVENT_TYPES.judged: {
			if (!options.effects) return [];
			const streak = Math.max(1, dataNumber(event, "streak") ?? 1);
			const hz = 523.25 * 2 ** (SCALE[Math.min(streak, SCALE.length) - 1] / 12);
			const grade = dataString(event, "grade");
			if (grade === "perfect") return [sound("reward", hz, "sine", .5 * cues, 0, { seconds: .18 }), sound("reward", hz * 1.5, "sine", .35 * cues, 0, { seconds: .26 })];
			if (grade === "good") return [sound("reward", hz, "sine", .45 * cues, 0, { seconds: .16 })];
			return [sound("effect", 300, "triangle", .3 * cues, 0, { seconds: .08 })];
		}
		case EVENT_TYPES.passed: return options.effects ? [sound("effect", 0, "sine", .3 * cues, 0, {
			noise: true,
			filterHz: 300,
			filterTo: 900,
			seconds: .22
		})] : [];
		case EVENT_TYPES.fallReason: return options.effects ? withRecipe("fall", sound("effect", 150, "triangle", .7 * cues, 0, {
			hzTo: 60,
			seconds: .35
		})).map((c) => profile.gentleScares && c.channel === "sound" ? softSound(c) : c) : [];
		case EVENT_TYPES.atmosphere: {
			const tension = clamp01(dataNumber(event, "tension") ?? .3);
			const bar = dataNumber(event, "bar") ?? 0;
			const barSpan = dataNumber(event, "span") ?? 2;
			const span = barSpan * BAR_OVERLAP;
			const rawQuiet = event.data?.quiet;
			const quiet = Array.isArray(rawQuiet) ? rawQuiet.filter((q) => Array.isArray(q) && typeof q[0] === "number" && typeof q[1] === "number") : void 0;
			const open = quiet !== void 0 && !quiet.some(([a, b]) => b > event.at && a < event.at + span);
			const level = cues * profile.volume.music;
			const out = [];
			if (options.ambience) out.push(sound("ambience", 0, "sine", (open ? BED_SHARE.ambienceOpen : BED_SHARE.ambience) * level, bar % 2 === 0 ? -.5 : .5, {
				noise: true,
				filterHz: 350 + 500 * tension,
				filterTo: 500 + 500 * tension,
				span
			}));
			if (options.music) {
				const key = options.keyHz;
				out.push(sound("music", key, "sine", BED_SHARE.musicRoot * level, 0, { span }));
				if (tension > .35) out.push(sound("music", key * 1.5, "triangle", BED_SHARE.musicFifth * level * tension, 0, { span }));
				if (tension > .7) out.push(sound("music", key * 2, "sine", BED_SHARE.musicOctave * level * tension, 0, { span }));
			}
			if (options.track && options.music) out.push(...trackNotes(options.track, {
				from: event.at,
				to: event.at + barSpan,
				tension,
				level,
				mono: centre,
				slot: options.trackSlot,
				quiet,
				offset: dataNumber(event, "pulse") ?? 0,
				...dataNumber(event, "energy") !== void 0 ? { energy: clamp01(dataNumber(event, "energy")) } : {},
				...dataNumber(event, "streak") !== void 0 ? { streak: dataNumber(event, "streak") } : {},
				...dataNumber(event, "phase") !== void 0 ? { phase: dataNumber(event, "phase") } : {},
				...dataNumber(event, "phaseBar") !== void 0 ? { phaseBar: dataNumber(event, "phaseBar") } : {}
			}));
			return out;
		}
		default: return [];
	}
}
/** The voice an object sounds with, for the approach tone. */
function voiceOf(event, lookup, fallback) {
	return lookup.get(dataString(event, "object") ?? "")?.sound ?? fallback;
}
// ../../skeleton/src/channels/index.ts
var BUILT_IN_EVENTS = new Set(Object.values(EVENT_TYPES));
var FALL_PHRASE = {
	early: "fallEarly",
	late: "fallLate",
	none: "fallNone",
	wrong: "fallWrong"
};
var fallReasonOf = (event) => {
	const reason = dataString(event, "reason");
	return reason === "early" || reason === "late" || reason === "wrong" ? reason : "none";
};
var GRADE_PHRASE = {
	perfect: "perfect",
	good: "good",
	ok: "ok"
};
var gradeOf = (event) => dataString(event, "grade") === "perfect" ? "perfect" : dataString(event, "grade") === "good" ? "good" : "ok";
/** Text slots for your own events: every string or number in the event's data. */
function slotsOf(event) {
	const slots = { ...directionWords(event) };
	for (const [key, value] of Object.entries(event.data ?? {})) if (typeof value === "string" || typeof value === "number") slots[key] = String(value);
	return slots;
}
/** The context as this player sees it: the plain-words column when Keep it simple is on. */
function viewFor(ctx, profile) {
	return profile.simple ? {
		...ctx,
		strings: ctx.simpleStrings
	} : ctx;
}
/** What an event says, shown or spoken, in the words the player's profile asks for. */
function sayOf(custom, profile) {
	return profile.simple && custom.simple?.say !== void 0 ? custom.simple.say : custom.say;
}
function captionOf(custom, profile) {
	return profile.simple && custom.simple?.caption !== void 0 ? custom.simple.caption : custom.caption;
}
/** The later parts of an event, in plain words where the event has them. */
function alsoOf(custom, profile) {
	const parts = custom.also ?? [];
	if (!profile.simple || !custom.simple?.also) return parts;
	return parts.map((p, i) => {
		const plain = custom.simple.also[i];
		return plain ? {
			...p,
			say: plain.say,
			...plain.caption !== void 0 ? { caption: plain.caption } : {}
		} : p;
	});
}
/** Who speaks: the named character (its id may use {slots}), or the narrator if the kit has one. Unknown ids are the narrator too. */
function speakerOf(ctx, template, slots) {
	const id = template === void 0 ? NARRATOR : template.replace(/\{(\w+)\}/g, (_m, slot) => slots[slot] ?? "");
	const who = ctx.characters[id] ?? ctx.characters["narrator"];
	return who ? speakerView(ctx.characters[id] ? id : NARRATOR, who) : void 0;
}
/** True when every {slot} in the template has a value. */
function fills(template, slots) {
	return [...template.matchAll(/\{(\w+)\}/g)].every((m) => slots[m[1]] !== void 0 && slots[m[1]] !== "");
}
/** The presentation of one of the developer's own events, if it is not a built-in one. */
function customOf(ctx, event) {
	return BUILT_IN_EVENTS.has(event.type) ? void 0 : ctx.events?.presentation(event.type);
}
/** Words for built-in events that are not about one object: speech and captions share them. */
function plainLine(ctx, event) {
	switch (event.type) {
		case EVENT_TYPES.fallReason: {
			const reason = phrase(FALL_PHRASE[fallReasonOf(event)], {}, ctx.strings);
			const lesson = dataString(event, "explain");
			const attempt = dataNumber(event, "attempt");
			if (dataBool(event, "again") && attempt !== void 0) return `${reason} ${phrase("fallAttempt", { attempt: String(attempt) }, ctx.strings)}`;
			return lesson ? `${reason} ${lesson}` : reason;
		}
		case EVENT_TYPES.cleared: return phrase("cleared", {}, ctx.strings);
		case EVENT_TYPES.hurt: return phrase("hurt", {}, ctx.strings);
		case EVENT_TYPES.levelComplete: return phrase("levelComplete", {}, ctx.strings);
		case EVENT_TYPES.menuOption: return dataString(event, "label");
		case EVENT_TYPES.coach: {
			const value = dataNumber(event, "value");
			const here = dataNumber(event, "here");
			const move = dataString(event, "move") ?? "jump";
			const name = ctx.objects.get(dataString(event, "object") ?? "")?.caption ?? dataString(event, "object") ?? "Something";
			return phrase("coach", {
				what: here !== void 0 && value !== void 0 ? `${here} or ${value}` : value !== void 0 ? String(value) : name,
				move: here !== void 0 ? "choose" : value !== void 0 ? "decide" : move
			}, ctx.strings);
		}
		case EVENT_TYPES.portal: {
			const move = dataString(event, "move");
			return phrase(move === "flip" ? "portalFlip" : move === "switch" ? "portalSwitch" : "portalJump", {}, ctx.strings);
		}
		default: return;
	}
}
/** Whether words of this priority are said and shown at the player's announce level (Requirement 25.2). */
function heard(priority, profile) {
	const p = priority ?? "important";
	if (p === "critical" || p === "important") return true;
	if (p === "information") return profile.announce !== "minimal";
	return profile.announce === "detailed";
}
/** A gate's two numbers in words: "7 or 12?" spoken, "Stay 7 · Switch 12" shown. Undefined when the event is not a gate. */
function gateWords(ctx, event, key = "gate") {
	const here = dataNumber(event, "here");
	const there = dataNumber(event, "value");
	if (here === void 0 || there === void 0) return void 0;
	return phrase(key, {
		here: String(here),
		there: String(there)
	}, ctx.strings);
}
/** Sound: the countdown beeps, one voice per object type. Beat 4 is silent: that is the press. */
function soundChannel(ctx) {
	return {
		id: "sound",
		render(event, profile) {
			const custom = customOf(ctx, event);
			if (custom?.sound) {
				const own = profile.gentleScares && custom.scare ? softSound(custom.sound) : custom.sound;
				const spot = custom.spatial ? placementOf(event) : void 0;
				const shape = {
					...own.shape,
					...spot ? { filterHz: spot.filterHz } : {}
				};
				return [{
					channel: "sound",
					senses: ["hearing"],
					at: event.at,
					role: own.role ?? "cue",
					hz: own.hz,
					wave: own.wave,
					gain: (own.gain ?? 1) * profile.volume.cues * (spot?.gainScale ?? 1),
					pan: profile.mono ? 0 : spot?.pan ?? 0,
					...Object.keys(shape).length > 0 ? { shape: profile.mono ? {
						...shape,
						panTo: void 0
					} : shape } : {},
					...spot?.space && !profile.mono ? { space: spot.space } : {}
				}];
			}
			if (event.type === EVENT_TYPES.menuOption) return [{
				channel: "sound",
				senses: ["hearing"],
				at: event.at,
				role: "effect",
				hz: 660,
				wave: "sine",
				gain: .35 * profile.volume.cues,
				pan: 0,
				shape: {
					hzTo: 720,
					seconds: .06
				}
			}];
			if (event.type === EVENT_TYPES.portal) {
				const move = dataString(event, "move");
				const top = move === "flip" ? 1320 : move === "switch" ? 990 : 660;
				return [{
					channel: "sound",
					senses: ["hearing"],
					at: event.at,
					role: "effect",
					hz: 220,
					wave: "triangle",
					gain: .8 * profile.volume.cues,
					pan: 0,
					shape: {
						hzTo: top,
						filterHz: 900,
						filterTo: 3e3,
						seconds: .9
					}
				}];
			}
			if (event.type === EVENT_TYPES.cleared) return [{
				channel: "sound",
				senses: ["hearing"],
				at: event.at,
				role: "reward",
				hz: 880,
				wave: "sine",
				gain: profile.volume.cues,
				pan: 0
			}];
			const voice = voiceOf(event, ctx.objects, ctx.fallback);
			if (event.type !== EVENT_TYPES.beat) return worldSound(event, profile, ctx.audio, voice);
			const beat = beatOf(event);
			if (beat === void 0 || beat === 4) return [];
			return [{
				channel: "sound",
				senses: ["hearing"],
				at: event.at,
				role: "cue",
				hz: voice.hz,
				wave: voice.wave,
				gain: profile.volume.cues,
				pan: 0
			}];
		}
	};
}
/**
* Speech: always produced. The adapter writes it to the aria-live text every
* time and speaks it aloud only when profile.voice is on (Requirements 4.1, 4.2).
*/
function speechChannel(base) {
	return {
		id: "speech",
		render(event, profile) {
			const ctx = viewFor(base, profile);
			const narrator = speakerOf(ctx, void 0, {});
			const speak = (text, mode, tone, speaker = narrator) => {
				const how = tone ?? (speaker ? {
					pitch: speaker.pitch,
					rate: speaker.rate
				} : void 0);
				return [{
					channel: "speech",
					senses: ["hearing"],
					at: event.at,
					text,
					...mode ? { mode } : {},
					...mode === "latest" ? { key: event.type } : {},
					...how ? { tone: how } : {},
					...speaker ? { speaker } : {}
				}];
			};
			const custom = customOf(ctx, event);
			if (custom) {
				const said = sayOf(custom, profile);
				if (said === void 0 || !heard(custom.priority, profile)) return [];
				const mode = custom.speech ?? (custom.priority === "critical" ? "cut-in" : void 0);
				const slots = slotsOf(event);
				const first = speak(fillSlots(said, slots), mode, custom.voice, speakerOf(ctx, custom.speaker, slots)).map((c) => c.channel === "speech" && custom.minSpeed !== void 0 ? {
					...c,
					minSpeed: custom.minSpeed
				} : c);
				const more = alsoOf(custom, profile).flatMap((part) => fills(part.say, slots) ? speak(fillSlots(part.say, slots), "wait", void 0, speakerOf(ctx, part.speaker, slots)) : []);
				return [...first, ...more];
			}
			if (event.type === EVENT_TYPES.menuOption) {
				const label = dataString(event, "label");
				return label === void 0 ? [] : speak(label, "latest");
			}
			if (event.type === EVENT_TYPES.approaching) {
				const reading = gateReading(profile.voiceSpeed);
				const gate = gateWords(ctx, event, reading.key);
				if (gate) return speak(gate).map((c) => c.channel === "speech" ? {
					...c,
					minSpeed: reading.minSpeed
				} : c);
				const value = dataNumber(event, "value");
				if (value !== void 0) return speak(phrase("number", { value: String(value) }, ctx.strings));
				if (!dataBool(event, "first")) return [];
				const name = ctx.objects.get(dataString(event, "object") ?? "")?.say ?? dataString(event, "object");
				return name === void 0 ? [] : speak(phrase("approaching", { name }, ctx.strings));
			}
			if (event.type === EVENT_TYPES.judged) {
				if (!heard("information", profile)) return [];
				const streak = dataNumber(event, "streak") ?? 0;
				if (streak > 0 && streak % 5 === 0) return speak(phrase("streak", { streak: String(streak) }, ctx.strings));
				return gradeOf(event) === "perfect" ? speak(phrase("perfect", {}, ctx.strings)) : [];
			}
			if (event.type === EVENT_TYPES.cleared) return [];
			const line = plainLine(ctx, event);
			return line === void 0 ? [] : speak(line);
		}
	};
}
/** Captions: the object's name, and four pips for the countdown (Requirement 5). */
function captionsChannel(base) {
	return {
		id: "captions",
		render(event, profile) {
			const ctx = viewFor(base, profile);
			const show = (text, pip) => [pip === void 0 ? {
				channel: "captions",
				senses: ["sight"],
				at: event.at,
				text
			} : {
				channel: "captions",
				senses: ["sight"],
				at: event.at,
				text,
				pip
			}];
			const custom = customOf(ctx, event);
			if (custom) {
				if (!heard(custom.priority, profile)) return [];
				const slots = slotsOf(event);
				const named = (text, speaker) => labelled(text, speakerOf(ctx, speaker, slots));
				const caption = captionOf(custom, profile);
				const first = caption === void 0 ? [] : show(named(fillSlots(caption, slots), custom.speaker));
				const more = alsoOf(custom, profile).flatMap((part) => part.caption !== void 0 && fills(part.caption, slots) && fills(part.say, slots) ? show(named(fillSlots(part.caption, slots), part.speaker)) : []);
				return [...first, ...more];
			}
			const value = dataNumber(event, "value");
			if (event.type === EVENT_TYPES.beat) {
				const beat = beatOf(event);
				if (beat === void 0) return [];
				if (beat === 4) return show(phrase(value === void 0 ? "pressNow" : "yourMove", {}, ctx.strings), 4);
				const object = dataString(event, "object") ?? "";
				return show(gateWords(ctx, event, "gateCaption") ?? (value === void 0 ? ctx.objects.get(object)?.caption ?? object : String(value)), beat);
			}
			if (event.type === EVENT_TYPES.approaching) {
				const object = dataString(event, "object") ?? "";
				return show(gateWords(ctx, event, "gateCaption") ?? (value === void 0 ? ctx.objects.get(object)?.caption ?? object : String(value)));
			}
			if (event.type === EVENT_TYPES.judged) return show(phrase(GRADE_PHRASE[gradeOf(event)], {}, ctx.strings));
			const line = plainLine(ctx, event);
			return line === void 0 ? [] : show(line);
		}
	};
}
/**
* Visual sound indicator: a marker for every sound cue, so a deaf player sees
* each beep. With reduced motion it is steady, not flashing (Requirements 3a.6, 5.6).
*/
function indicatorChannel(ctx) {
	return {
		id: "indicator",
		render(event, profile) {
			const marker = () => [{
				channel: "indicator",
				senses: ["sight"],
				at: event.at,
				flash: !profile.reducedMotion
			}];
			const custom = customOf(ctx, event);
			if (custom) return custom.sound ? marker() : [];
			if (event.type === EVENT_TYPES.cleared || event.type === EVENT_TYPES.jumped || event.type === EVENT_TYPES.fallReason || event.type === EVENT_TYPES.judged || event.type === EVENT_TYPES.passed || event.type === EVENT_TYPES.portal || event.type === EVENT_TYPES.menuOption) return marker();
			if (event.type !== EVENT_TYPES.beat) return [];
			const beat = beatOf(event);
			return beat === void 0 || beat === 4 ? [] : marker();
		}
	};
}
/** Haptics: a vibration for every beep, in the object's own pattern, so touch carries the same cue. */
function hapticsChannel(ctx) {
	return {
		id: "haptics",
		render(event) {
			const buzz = (pattern) => pattern.length === 0 ? [] : [{
				channel: "haptics",
				senses: ["touch"],
				at: event.at,
				pattern: [...pattern]
			}];
			const custom = customOf(ctx, event);
			if (custom) return custom.haptic === void 0 ? [] : buzz(custom.haptic);
			if (event.type === EVENT_TYPES.jumped) return buzz([40]);
			if (event.type === EVENT_TYPES.landed) return buzz([30]);
			if (event.type === EVENT_TYPES.fallReason) return buzz([250]);
			if (event.type === EVENT_TYPES.portal) return buzz([
				40,
				40,
				40,
				40,
				120
			]);
			if (event.type === EVENT_TYPES.menuOption) return buzz([15]);
			if (event.type === EVENT_TYPES.judged) return gradeOf(event) === "perfect" ? buzz([
				30,
				30,
				30
			]) : [];
			if (event.type !== EVENT_TYPES.beat) return [];
			const beat = beatOf(event);
			if (beat === void 0) return [];
			if (beat === 4) return buzz([60]);
			return buzz(ctx.objects.get(dataString(event, "object") ?? "")?.haptic ?? []);
		}
	};
}
/**
* The channels for a game. Change anything through `options`: your own words,
* your own events, a channel swapped for yours, or a channel left out.
*/
function createChannels(objects, options = {}) {
	if (options.audio?.track) validateTrack(options.audio.track);
	const ctx = {
		objects,
		strings: options.strings ?? createStrings(),
		simpleStrings: options.simpleStrings ?? createSimpleStrings(),
		events: options.events,
		fallback: options.fallbackSound ?? {
			hz: VOICE_TABLE[0].hz,
			wave: VOICE_TABLE[0].wave
		},
		audio: {
			...DEFAULT_AUDIO,
			...stripUndefinedAudio(options.audio ?? {})
		},
		characters: options.characters ?? {}
	};
	const builtIn = [
		soundChannel(ctx),
		speechChannel(ctx),
		captionsChannel(ctx),
		indicatorChannel(ctx),
		hapticsChannel(ctx)
	];
	const omitted = new Set(options.omit ?? []);
	return builtIn.filter((channel) => !omitted.has(channel.id)).map((channel) => options.replace?.[channel.id] ?? channel);
}
function stripUndefinedAudio(options) {
	return Object.fromEntries(Object.entries(options).filter(([, v]) => v !== void 0));
}
/** Render one event through every channel the profile has turned on. */
function renderEvent(event, profile, channels) {
	return channels.filter((c) => profile.channels[c.id]).flatMap((c) => c.render(event, profile));
}
// ../../skeleton/src/events/index.ts
function checkPresentation(type, p) {
	for (const field of ["say", "caption"]) {
		const text = p[field];
		if (text !== void 0 && text.trim() === "") throw new Error(`Event '${type}' has an empty ${field}.`);
	}
	if (!(p.sound === void 0 || Number.isFinite(p.sound.hz) && (p.sound.shape?.noise ? p.sound.hz >= 0 : p.sound.hz > 0))) throw new Error(`Event '${type}' needs a sound pitch above zero.`);
}
function createEventRegistry() {
	const types = /* @__PURE__ */ new Set();
	const presentations = /* @__PURE__ */ new Map();
	return {
		define(type, presentation) {
			if (type.trim() === "") throw new Error("An event needs a name.");
			if (presentation !== void 0) {
				checkPresentation(type, presentation);
				presentations.set(type, presentation);
			}
			types.add(type);
			return (at, data) => data === void 0 ? {
				type,
				at
			} : {
				type,
				at,
				data
			};
		},
		list: () => [...types],
		has: (type) => types.has(type),
		presentation: (type) => presentations.get(type)
	};
}
// ../../skeleton/src/types.ts
var SPEEDS$2 = [
	"slow",
	"medium",
	"fast"
];
// ../../skeleton/src/profile/index.ts
/** Requirement 11.1: Slow by default, scanning on by default, every channel on. */
function defaultProfile() {
	return {
		speed: "slow",
		dwellMs: 2200,
		theme: "default",
		textScale: 1,
		palette: "default",
		reducedMotion: false,
		volume: {
			cues: 1,
			speech: 1,
			music: .85
		},
		mono: false,
		voice: true,
		channels: {
			sound: true,
			speech: true,
			captions: true,
			indicator: true,
			haptics: true
		},
		picture: true,
		scanning: true,
		holdToConfirm: false,
		setupDone: false,
		coachLeadMs: 0,
		announce: "normal",
		voiceSpeed: 1,
		simple: false,
		gentleScares: false
	};
}
/** The voice speeds the scanned menu offers: each is reachable with one switch. */
var VOICE_SPEEDS = [
	.5,
	.75,
	1,
	1.25,
	1.5,
	2
];
/** Apply a patch without mutating the base. Nested volume/channels merge. */
function mergeProfile(base, patch) {
	const { volume, channels, ...rest } = patch;
	return {
		...base,
		...stripUndefined$1(rest),
		volume: {
			...base.volume,
			...stripUndefined$1(volume ?? {})
		},
		channels: {
			...base.channels,
			...stripUndefined$1(channels ?? {})
		}
	};
}
function stripUndefined$1(obj) {
	return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== void 0));
}
// ../../skeleton/src/schedule/index.ts
/** Danger rises over this many running seconds before an obstacle. */
var TENSION_RUN_UP = 3.5;
/** The music steps aside this long before the first beep, and comes back this long after the press. */
var QUIET_LEAD = .15;
var QUIET_TAIL = .15;
/**
* A lesson's number goes on the countdown events, so it is spoken and shown. Whether the
* obstacle is a target is left off on purpose: the events must never give away the answer.
*/
var numbered = (o) => ({
	...o.value === void 0 ? {} : { value: o.value },
	...o.gate ? { here: o.gate.here } : {},
	...o.move && o.move !== "jump" ? { move: o.move } : {}
});
/**
* Turn a level into the events a game would emit, in order, on level time
* (running seconds): the countdown for each obstacle (Requirement 3.2: beeps at
* J-3*beat, J-2*beat and J-beat, the press at J) and one `atmosphere` event per
* bar for the wind and pad underneath. Adapters convert running seconds to real
* time with the speed rate (Requirement 3.3). Pass your own timing if your game
* does not use the defaults.
*/
function levelEvents(level, timingOverrides = {}) {
	const timing = resolveTiming(timingOverrides);
	const events = [];
	const seen = /* @__PURE__ */ new Set();
	for (const o of level.obstacles) {
		const [first, second, third] = cueTimes(o, timing);
		const press = idealPress(o, timing);
		const firstOfKind = !seen.has(o.kind);
		seen.add(o.kind);
		events.push({
			type: EVENT_TYPES.approaching,
			at: first,
			data: {
				object: o.kind,
				index: o.index,
				first: firstOfKind,
				span: press - first,
				...numbered(o)
			}
		});
		[
			first,
			second,
			third,
			press
		].forEach((at, i) => {
			events.push({
				type: EVENT_TYPES.beat,
				at,
				data: {
					object: o.kind,
					index: o.index,
					beat: i + 1,
					...numbered(o)
				}
			});
		});
	}
	for (const p of level.portals ?? []) events.push({
		type: EVENT_TYPES.portal,
		at: p.at,
		data: { move: p.move }
	});
	const last = level.obstacles.at(-1);
	const songEnd = level.sections?.at(-1)?.to ?? 0;
	if (last) {
		const presses = level.obstacles.map((o) => idealPress(o, timing));
		const end = Math.max(last.start + last.width + timing.halfWidth + 2, songEnd);
		for (let bar = 0; bar * 2 <= end; bar++) {
			const at = bar * 2;
			const next = presses.find((p) => p > at);
			const tension = next === void 0 ? .1 : Math.max(0, Math.min(1, 1 - (next - at) / TENSION_RUN_UP));
			const reach = at + 5;
			const quiet = presses.map((p) => [p - 3 * timing.beat - QUIET_LEAD, p + QUIET_TAIL]).filter(([from, to]) => to > at && from < reach);
			const pulse = (presses[0] % timing.beat + timing.beat) % timing.beat;
			const part = sectionAt(level, at + 1) ?? sectionAt(level, at);
			events.push({
				type: EVENT_TYPES.atmosphere,
				at,
				data: {
					bar,
					tension,
					span: 2,
					quiet,
					pulse,
					...part ? {
						energy: part.energy,
						part: part.name
					} : {}
				}
			});
		}
	}
	return events.sort((x, y) => x.at - y.at);
}
// ../../skeleton/src/kit/index.ts
function createKit(config = {}) {
	const timing = resolveTiming(config.timing);
	const strings = createStrings(config.strings);
	const simpleStrings = createSimpleStrings(config.strings, config.simpleStrings);
	const registry = createRegistry({
		...config.voices ? { voices: config.voices } : {},
		...config.haptics ? { haptics: config.haptics } : {}
	});
	const characters = config.characters ?? {};
	validateCharacters(characters);
	const events = createEventRegistry();
	for (const [type, presentation] of Object.entries(config.events ?? {})) {
		for (const who of [presentation.speaker, ...(presentation.also ?? []).map((p) => p.speaker)]) if (who !== void 0 && !who.includes("{") && !characters[who]) throw new Error(`Event '${type}' names the speaker '${who}', but no character has that id. Add it to \`characters\`.`);
		events.define(type, presentation);
	}
	const channels = createChannels(registry, {
		strings,
		simpleStrings,
		events,
		characters,
		...config.channels?.omit ? { omit: config.channels.omit } : {},
		...config.channels?.replace ? { replace: config.channels.replace } : {},
		audio: {
			trackSlot: timing.beat / 2,
			...config.audio
		}
	});
	const newProfile = () => mergeProfile(defaultProfile(), config.defaults ?? {});
	const lesson = config.lesson;
	if (lesson) lessonPools(lesson);
	if (config.song) validateSong(config.song, [], lesson, { kindsLater: true });
	const runSettings = resolveRunSettings(config.run);
	const song = config.song;
	const retryWordsMs = 0;
	const extra = [
		...lesson ? [lessonProperty(lesson)] : [],
		...song ? songProperties(lesson) : [],
		...runSettings.explainOnce ? [retryInTime(runSettings, retryWordsMs)] : [],
		...config.properties ?? []
	];
	const proofInput = (label, voiceSpeed) => ({
		objects: registry,
		timing,
		...voiceSpeed !== void 0 ? { voiceSpeed } : {},
		...label !== void 0 ? { label } : {},
		...config.floorsMs ? { floorsMs: config.floorsMs } : {},
		...extra.length > 0 ? { extra } : {}
	});
	/** Example data for each event the game can emit, so every {slot} and every position has something to work with. */
	const sampleEvents = () => {
		const object = registry.names()[0] ?? "object";
		const where = {
			x: .5,
			distance: .5
		};
		const builtIn = [
			{
				type: EVENT_TYPES.approaching,
				at: 0,
				data: {
					object,
					first: true,
					span: 1.2
				}
			},
			...[
				1,
				2,
				3,
				4
			].map((beat) => ({
				type: EVENT_TYPES.beat,
				at: 0,
				data: {
					object,
					beat
				}
			})),
			{
				type: EVENT_TYPES.cleared,
				at: 0,
				data: { object }
			},
			{
				type: EVENT_TYPES.jumped,
				at: 0
			},
			{
				type: EVENT_TYPES.landed,
				at: 0
			},
			{
				type: EVENT_TYPES.fallReason,
				at: 0,
				data: { reason: "early" }
			},
			{
				type: EVENT_TYPES.fallReason,
				at: 0,
				data: {
					reason: "wrong",
					explain: "Example."
				}
			},
			{
				type: EVENT_TYPES.judged,
				at: 0,
				data: {
					grade: "perfect",
					streak: 5,
					score: 100,
					points: 100
				}
			},
			{
				type: EVENT_TYPES.judged,
				at: 0,
				data: {
					grade: "ok",
					streak: 1,
					score: 30,
					points: 30
				}
			},
			{
				type: EVENT_TYPES.passed,
				at: 0,
				data: {
					object,
					streak: 1,
					score: 50,
					points: 50
				}
			},
			{
				type: EVENT_TYPES.hurt,
				at: 0
			},
			{
				type: EVENT_TYPES.levelComplete,
				at: 0
			},
			...song ? [
				"jump",
				"flip",
				"switch"
			].map((move) => ({
				type: EVENT_TYPES.portal,
				at: 0,
				data: { move }
			})) : [],
			...config.coach ? [{
				type: EVENT_TYPES.coach,
				at: 0,
				data: {
					object,
					move: "jump"
				}
			}] : []
		];
		const own = events.list().map((type) => ({
			type,
			at: 0,
			data: {
				object,
				...where,
				angle: 45,
				label: "Example",
				summary: "Example."
			}
		}));
		const decorative = [EVENT_TYPES.atmosphere, ...events.list().filter((t) => events.presentation(t)?.decorative)];
		return {
			all: [...builtIn, ...own],
			decorative
		};
	};
	return {
		lesson,
		song,
		coach: config.coach === true,
		timing,
		registry,
		events,
		characters,
		channels,
		newProfile,
		defineObstacle: (name, options) => registry.define(name, options),
		defineObject: (name, options) => registry.define(name, options),
		proveEvents(profile = newProfile()) {
			const { all, decorative } = sampleEvents();
			return eventsReachTwoSenses(all, (event) => renderEvent(event, profile, channels), decorative);
		},
		proveSimple: (level, speed, label) => oneThingAtATime(level, speed, timing, label),
		proveCharacters: (label = "Characters") => charactersApart(characters, label),
		proveVoiceSpeeds(level, label) {
			return timingAtEveryVoiceSpeed((voiceSpeed) => [...prove(level, proofInput(label, voiceSpeed)), ...SPEEDS$2.map((speed) => coachInTime(level, {
				timing,
				label: label ?? `Level ${level.seed}`
			}, speed, 3e3))]);
		},
		proveGentle(level, profile, label = level ? `Level ${level.seed}` : "Events", speed) {
			const gentle = {
				...profile ?? newProfile(),
				gentleScares: true
			};
			const problems = [];
			const note = (r) => void problems.push(...r.counterexamples ?? []);
			if (level) for (const s of speed ? [speed] : SPEEDS$2) note(gentleLoudness(this.renderLevel(level, {
				...gentle,
				speed: s
			}), timing.rates[s], `${label} at ${s}`, { simple: gentle.simple }));
			for (const event of sampleEvents().all) note(gentleLoudness(renderEvent(event, gentle, channels), 1, `${label}, event '${event.type}'`, { simple: gentle.simple }));
			return proofResult(27, "Gentle loudness", problems);
		},
		generate(seed, options = {}) {
			const kinds = registry.kinds();
			if (kinds.length === 0) throw new Error("Define at least one obstacle before generating a level.");
			const keep = options.simple ? simpleLevelOptions(timing, options.simple.speed, options.simple.ease ?? 1) : {};
			if (song) return generateSong(seed, song, {
				kinds,
				timing,
				...lesson ? { lesson } : {},
				...keep
			});
			return generateLevel(seed, {
				kinds,
				timing,
				...options.count !== void 0 ? { count: options.count } : {},
				...lesson ? { lesson } : {},
				...keep
			});
		},
		levelEvents: (level) => levelEvents(level, timing),
		render: (event, profile = newProfile()) => renderEvent(event, profile, channels),
		prove: (level, label, voiceSpeed) => prove(level, proofInput(label, voiceSpeed)),
		refuseIfFailing(level, label, how = {}) {
			const failures = [
				...prove(level, proofInput(label)),
				this.proveCharacters(label ?? `Level ${level.seed}`),
				this.proveVoiceSpeeds(level, label),
				...how.simpleAt ? [this.proveSimple(level, how.simpleAt, label)] : [],
				...how.gentleAt ? [this.proveGentle(level, how.profile, label, how.gentleAt)] : []
			].filter((r) => !r.pass);
			if (failures.length > 0) throw new LevelRefused(failures);
			return level;
		},
		run: ({ assist, coachLeadMs, ...options }) => createRun({
			...options,
			...config.coach && coachLeadMs ? { coachLeadMs } : {},
			timing,
			events: levelEvents(options.level, timing),
			...config.run || assist !== void 0 ? { settings: {
				...config.run,
				...assist !== void 0 ? { assist } : {}
			} } : {},
			...lesson ? { explain: ({ value, solid }, reason) => reason === "wrong" ? lesson.explainWrong?.(value) : reason === "none" && solid ? lesson.explainMiss?.(value) : void 0 } : {}
		}),
		rank(level, score) {
			const best = maxScore(level, runSettings);
			const fraction = best <= 0 ? 0 : Math.min(1, score / best);
			return {
				rank: rankOf(fraction, runSettings),
				fraction,
				best
			};
		},
		renderLevel: (level, profile = newProfile()) => levelEvents(level, timing).flatMap((event) => renderEvent(event, profile, channels)),
		provePresentation(level) {
			const sample = level ?? (registry.kinds().length > 0 ? this.generate(1) : void 0);
			const profile = newProfile();
			const results = [];
			if (sample) {
				const worst = [
					"slow",
					"medium",
					"fast"
				].map((speed) => noUnsafeFlashing(this.renderLevel(sample, {
					...profile,
					speed
				}), timing.rates[speed], false, `Level ${sample.seed} at ${speed}`)).find((r) => !r.pass);
				const still = noUnsafeFlashing(this.renderLevel(sample, {
					...profile,
					reducedMotion: true
				}), timing.rates.fast, true, `Level ${sample.seed}, reduced motion`);
				results.push(worst ?? still);
			}
			if (song) results.push(pulsesGentle([timing.beat], timing, `Tempo ${timing.beat} s`));
			results.push(this.proveEvents(profile), themesHaveContrast(), noHoldOrChord());
			results.push(this.proveCharacters(), this.proveGentle(sample, profile, void 0, "fast"));
			const spoken = (sample ? [...this.renderLevel(sample, profile), ...this.renderLevel(sample, {
				...profile,
				simple: true
			})] : []).flatMap((c) => c.channel === "speech" ? [c.text] : []);
			results.push(linesInScript(spoken, this.lineScript()));
			return results;
		},
		lineScript() {
			const lines = /* @__PURE__ */ new Map();
			const add = (text, from) => {
				if (!lines.has(text)) lines.set(text, {
					text,
					template: /\{\w+\}/.test(text),
					from
				});
			};
			for (const [strs, how] of [[strings, ""], [simpleStrings, " (plain words)"]]) {
				for (const kind of registry.kinds()) add(phrase("approaching", { name: registry.get(kind.name).say }, strs), `${kind.name}, the first time it appears${how}`);
				for (const key of [
					"fallEarly",
					"fallLate",
					"fallNone",
					"hurt",
					"levelComplete",
					"perfect"
				]) add(phrase(key, {}, strs), `${key}${how}`);
				if (runSettings.explainOnce) for (const key of [
					"fallEarly",
					"fallLate",
					"fallNone",
					"fallWrong"
				]) add(`${phrase(key, {}, strs)} ${strs.fallAttempt}`, `a repeat fall at the same obstacle${how}`);
				if (lesson) {
					add(phrase("fallWrong", {}, strs), `fallWrong${how}`);
					add(strs.number, `the number on each obstacle${how}`);
					add(strs.streak, `a streak of five or ten${how}`);
				}
				if (config.coach) add(strs.coach, `the coach, before each countdown${how}`);
				if (song) {
					const moves = new Set(song.sections.map((s) => s.move).filter((m) => m !== void 0));
					if (moves.has("jump") || moves.size > 0) add(phrase("portalJump", {}, strs), `a portal back to jump mode${how}`);
					if (moves.has("flip")) add(phrase("portalFlip", {}, strs), `a portal to flip mode${how}`);
					if (moves.has("switch")) {
						add(phrase("portalSwitch", {}, strs), `a portal to gate mode${how}`);
						add(strs.gate, `each number gate${how}`);
						add(strs.gateShort, `each number gate, when the voice is slower than normal${how}`);
					}
				}
			}
			for (const [type, presentation] of Object.entries(config.events ?? {})) {
				if (presentation.say) add(presentation.say.charAt(0).toUpperCase() + presentation.say.slice(1), `event '${type}'`);
				for (const part of presentation.also ?? []) add(part.say.charAt(0).toUpperCase() + part.say.slice(1), `event '${type}', said by ${part.speaker ?? "the narrator"}`);
				const plain = presentation.simple;
				if (plain?.say) add(plain.say.charAt(0).toUpperCase() + plain.say.slice(1), `event '${type}' (plain words)`);
				for (const part of plain?.also ?? []) add(part.say.charAt(0).toUpperCase() + part.say.slice(1), `event '${type}', later part (plain words)`);
			}
			return [...lines.values()];
		}
	};
}
// ../../skeleton/src/navigation/events.ts
/** Eight or more events. Every one of them is told by sound, caption and speech by the game. */
var ROOM_EVENTS = [
	{
		id: "door-slam",
		weight: 2,
		scary: true,
		effect: {
			kind: "noise",
			level: 3
		}
	},
	{
		id: "chains-rattle",
		weight: 2,
		scary: true,
		effect: {
			kind: "noise",
			level: 2
		}
	},
	{
		id: "cold-draught",
		weight: 3,
		scary: false,
		effect: { kind: "hint" }
	},
	{
		id: "whispers-in-the-walls",
		weight: 2,
		scary: false,
		effect: { kind: "ghost-place" }
	},
	{
		id: "music-box",
		weight: 3,
		scary: false,
		effect: { kind: "none" }
	},
	{
		id: "lights-gutter",
		weight: 3,
		scary: false,
		effect: { kind: "none" }
	},
	{
		id: "portrait-watches",
		weight: 2,
		scary: true,
		effect: { kind: "none" }
	},
	{
		id: "clock-strikes",
		weight: 2,
		scary: false,
		effect: { kind: "none" }
	},
	{
		id: "cold-hand",
		weight: 1,
		scary: true,
		effect: { kind: "none" }
	},
	{
		id: "scratching",
		weight: 2,
		scary: true,
		effect: { kind: "none" }
	}
];
var TOTAL_WEIGHT = ROOM_EVENTS.reduce((sum, e) => sum + e.weight, 0);
/** The event of one room of one house, or null. The same house and room always give the same answer. */
function rollRoomEvent(seed, room) {
	const rand = mulberry32((seed ^ 15198183) + Math.imul(room + 1, 2654435761) >>> 0);
	rand();
	if (rand() >= .45) return null;
	let pick = rand() * TOTAL_WEIGHT;
	for (const event of ROOM_EVENTS) {
		pick -= event.weight;
		if (pick < 0) return event;
	}
	return ROOM_EVENTS[ROOM_EVENTS.length - 1];
}
// ../../skeleton/src/navigation/perks.ts
/** Every perk, in the order they are offered. */
var PERK_IDS = [
	"soft-steps",
	"free-ask",
	"second-chance"
];
/**
* Soft steps: every noise the player makes is one level quieter (walking 1 to 0, running 2 to 1, a search 3 to 2).
* Silence stays silence. Any other perk leaves the noise as it is.
*/
function perkNoise(perk, level) {
	return perk === "soft-steps" && level > 0 ? level - 1 : level;
}
/**
* The perks that change how the phantom behaves on the best route, so the proof of 205 has to play them.
* The others only change what Listen and hints cost, or what a catch counts for: the best route uses neither.
*/
var PHANTOM_PERKS = ["soft-steps"];
// ../../skeleton/src/navigation/maze.ts
var DIRS = [
	{
		dx: 0,
		dy: -1
	},
	{
		dx: 1,
		dy: 0
	},
	{
		dx: 0,
		dy: 1
	},
	{
		dx: -1,
		dy: 0
	}
];
var opposite = (d) => (d + 2) % 4;
var DEFAULT_MAZE = {
	width: 8,
	height: 8,
	ghostEvery: 2,
	margin: 2,
	minGhostStart: 6,
	relics: 0,
	hides: 3,
	chase: {
		moves: 2,
		per: 3
	},
	ritualGap: 2
};
/**
* Play the ritual route perfectly and watch the phantom. It moves `1` room every `ghostEvery` steps
* until the last relic is found, then at the chase rate, always by the shortest way to the player.
* Returns the nearest it came (in rooms, along the passages), and where.
*/
function simulateRitual(m, costs = {}) {
	const perks = costs.perk !== void 0 ? [costs.perk] : [null, ...PHANTOM_PERKS];
	if (costs.searches !== void 0) {
		let worst = {
			nearest: Infinity,
			at: 0,
			caught: false
		};
		for (const perk of perks) {
			const result = simulateOnce(m, costs.searches, costs.events ?? true, perk);
			if (result.caught) return result;
			if (result.nearest < worst.nearest) worst = result;
		}
		return worst;
	}
	const route = m.ritualRoute;
	const searchable = m.relics.map((r) => route.findIndex((c) => sameCell(c, r))).sort((a, b) => a - b).slice(0, -1).map((_, i) => i);
	let worst = {
		nearest: Infinity,
		at: 0,
		caught: false
	};
	for (const perk of perks) for (let mask = 0; mask < 1 << searchable.length; mask++) {
		const result = simulateOnce(m, searchable.filter((_, i) => (mask & 1 << i) !== 0), costs.events ?? true, perk);
		if (result.caught) return result;
		if (result.nearest < worst.nearest) worst = result;
	}
	return worst;
}
function simulateOnce(m, searchAt, events, perk = null) {
	const route = m.ritualRoute;
	const relicSteps = m.relics.map((r) => route.findIndex((c) => sameCell(c, r))).sort((a, b) => a - b);
	const lastRelicStep = m.relics.length === 0 ? Infinity : Math.max(...relicSteps);
	const searchSteps = new Set(searchAt.map((i) => relicSteps[i]));
	let phantom = phantomStart(m);
	let nearest = Infinity;
	let at = 0;
	const rolled = /* @__PURE__ */ new Set();
	const roomOf = (c) => m.rooms.findIndex((r) => sameCell(r, c));
	rolled.add(roomOf(route[0]));
	const near = (k, player) => {
		const g = distancesFrom(m, player)[indexOf(m, phantom.at)];
		if (g < nearest) {
			nearest = g;
			at = k;
		}
	};
	for (let k = 1; k < route.length; k++) {
		const player = route[k];
		const chasing = k > lastRelicStep;
		if (sameCell(player, phantom.at)) return {
			nearest: 0,
			at: k,
			caught: true
		};
		const turn = phantomTurn(m, phantom, player, {
			hidden: false,
			chasing,
			noise: perkNoise(perk, chasing ? NOISE.run : NOISE.walk)
		});
		phantom = turn.state;
		if (turn.caught) return {
			nearest: 0,
			at: k,
			caught: true
		};
		near(k, player);
		if (events && !chasing) {
			const room = roomOf(player);
			if (room >= 0 && !rolled.has(room)) {
				rolled.add(room);
				const event = rollRoomEvent(m.seed, room);
				if (event?.effect.kind === "noise") phantom = phantomHears(m, phantom, player, perkNoise(perk, event.effect.level), true).state;
			}
		}
		if (!chasing && searchSteps.has(k)) {
			const search = phantomTurn(m, phantom, player, {
				hidden: false,
				chasing: false,
				force: true,
				noise: perkNoise(perk, NOISE.search)
			});
			phantom = search.state;
			if (search.caught) return {
				nearest: 0,
				at: k,
				caught: true
			};
			near(k, player);
		}
	}
	return {
		nearest,
		at,
		caught: false
	};
}
/**
* How loud each thing you do is. The phantom hears a noise of level `n` within `hearRadius(n)` rooms and hunts you;
* a little farther (`INVESTIGATE_EXTRA` more rooms) it only hears something, and goes to look. Listening and
* hiding make no noise.
*/
var NOISE = {
	listen: 0,
	hide: 0,
	walk: 1,
	run: 2,
	search: 3
};
/** The rooms within which it hears a noise of this level, and hunts. Walking (1) is 3, as always. Silence is 1: only beside you. */
var hearRadius = (level) => level <= 0 ? 1 : 2 + level;
var noiseBand = (level) => level >= 3 ? "very loud" : level >= 2 ? "loud" : "quiet";
var nextRng = (r) => Math.imul(r, 1664525) + 1013904223 >>> 0;
var prowls = (m) => m.relics.length > 0 && m.rooms.length > 0;
function phantomStart(m) {
	const rng = nextRng((m.seed ^ 2654435769) >>> 0);
	const target = prowls(m) ? m.rooms[rng % m.rooms.length] : m.ghost;
	return {
		at: m.ghost,
		mode: prowls(m) ? "prowl" : "hunt",
		target,
		acc: 0,
		quiet: 0,
		rng,
		heard: null
	};
}
/**
* A noise of `level` made at `player`. If the phantom is in earshot it remembers the place, when the noise is at
* least as loud as what it remembers (so it follows the loudest recent noise). `now` makes it hunt on the spot
* if the noise is within `hearRadius`. A plain maze's phantom already knows where you are.
*/
function phantomHears(m, state, player, level, now = false) {
	const s = { ...state };
	const news = [];
	if (level <= 0 || !prowls(m)) return {
		state: s,
		news
	};
	const d = distancesFrom(m, s.at)[indexOf(m, player)];
	if (d < 0 || d > hearRadius(level) + 2) return {
		state: s,
		news
	};
	if (!s.heard || level >= s.heard.level - s.heard.age) {
		if (!s.heard && level >= 2 && d > hearRadius(level) && s.mode === "prowl") news.push("heard");
		s.heard = {
			at: player,
			level,
			age: 0
		};
	}
	if (now && s.mode === "prowl" && d <= hearRadius(level)) {
		s.mode = "hunt";
		s.quiet = 0;
		news.push("hunts");
	}
	return {
		state: s,
		news
	};
}
/**
* One step of the player's worth of time. Returns the phantom's new state, whether it caught the player,
* and what changed: it started hunting, it lost the trail, or it searched your hiding place and gave up.
* `force` makes exactly one move, whatever the speed (time spent at a crossing to listen or ask).
*/
function phantomTurn(m, state, player, how) {
	const level = how.hidden ? NOISE.hide : how.noise ?? NOISE.walk;
	const heard = phantomHears(m, state, player, level);
	const s = heard.state;
	const news = [...heard.news];
	const rate = how.chasing ? m.chase : {
		moves: 1,
		per: m.ghostEvery
	};
	let moves = 0;
	if (how.force) moves = 1;
	else {
		s.acc += rate.moves;
		while (s.acc >= rate.per) {
			s.acc -= rate.per;
			moves += 1;
		}
	}
	const newTarget = () => {
		s.rng = nextRng(s.rng);
		const far = m.rooms.filter((r) => !sameCell(r, player) && !sameCell(r, s.at));
		s.target = far.length > 0 ? far[s.rng % far.length] : m.ghost;
	};
	for (let i = 0; i < moves; i++) {
		if (prowls(m)) {
			const d = distancesFrom(m, s.at)[indexOf(m, player)];
			if (how.chasing || !how.hidden && d >= 0 && d <= hearRadius(level)) {
				if (s.mode !== "hunt") news.push("hunts");
				s.mode = "hunt";
				s.quiet = 0;
			} else if (s.mode === "hunt" && !how.hidden) {
				s.quiet += 1;
				if (s.quiet >= 4) {
					s.mode = "prowl";
					news.push("lost");
					newTarget();
				}
			}
		}
		const goal = s.mode === "hunt" ? player : s.heard?.at ?? s.target;
		const next = stepToward(m, s.at, goal);
		if (next) s.at = next;
		if (sameCell(s.at, player)) {
			if (!how.hidden) return {
				state: s,
				caught: true,
				news
			};
			news.push("searched");
			s.mode = "prowl";
			s.quiet = 0;
			s.heard = null;
			newTarget();
		} else if (s.mode === "prowl" && s.heard && sameCell(s.at, s.heard.at)) {
			s.heard = null;
			newTarget();
		} else if (s.mode === "prowl" && sameCell(s.at, s.target)) newTarget();
	}
	if (s.heard) s.heard = s.heard.age + 1 >= 5 ? null : {
		...s.heard,
		age: s.heard.age + 1
	};
	return {
		state: s,
		caught: false,
		news
	};
}
/** The shortest path between two cells, both ends included. */
function pathBetween(m, from, to) {
	const path = [from];
	let c = from;
	for (let guard = 0; !sameCell(c, to) && guard < m.width * m.height; guard++) {
		const next = stepToward(m, c, to);
		if (!next) break;
		path.push(next);
		c = next;
	}
	return path;
}
var sameCell = (a, b) => a.x === b.x && a.y === b.y;
var indexOf = (m, c) => c.y * m.width + c.x;
var cellAt = (width, i) => ({
	x: i % width,
	y: Math.floor(i / width)
});
/** The ways you can walk from a cell. */
function openings(m, c) {
	const mask = m.open[indexOf(m, c)] ?? 0;
	return [
		0,
		1,
		2,
		3
	].filter((d) => (mask & 1 << d) !== 0);
}
var neighbour = (c, d) => ({
	x: c.x + DIRS[d].dx,
	y: c.y + DIRS[d].dy
});
/** Steps from a cell to every other cell, along the passages. -1 where there is no way. */
var distanceCache = /* @__PURE__ */ new WeakMap();
function distancesFrom(m, from) {
	let perHouse = distanceCache.get(m.open);
	if (!perHouse) {
		perHouse = /* @__PURE__ */ new Map();
		distanceCache.set(m.open, perHouse);
	}
	const key = (from.y * m.width + from.x) * 4096 + m.width;
	const known = perHouse.get(key);
	if (known) return known;
	const fresh = bfs(m, from);
	perHouse.set(key, fresh);
	return fresh;
}
function bfs(m, from) {
	const dist = new Array(m.width * m.height).fill(-1);
	const queue = [from.y * m.width + from.x];
	dist[queue[0]] = 0;
	for (let head = 0; head < queue.length; head++) {
		const i = queue[head];
		const c = cellAt(m.width, i);
		for (const d of openings(m, c)) {
			const n = neighbour(c, d);
			const j = n.y * m.width + n.x;
			if (dist[j] === -1) {
				dist[j] = dist[i] + 1;
				queue.push(j);
			}
		}
	}
	return dist;
}
/** The next cell on the shortest way from one cell to another, or null if already there. */
function stepToward(m, from, to) {
	if (sameCell(from, to)) return null;
	const dist = distancesFrom(m, to);
	let best = null;
	let bestDist = Infinity;
	for (const d of openings(m, from)) {
		const n = neighbour(from, d);
		const nd = dist[indexOf(m, n)];
		if (nd >= 0 && nd < bestDist) {
			best = n;
			bestDist = nd;
		}
	}
	return best;
}
/** How many cells a route of this maze has, counting the start: steps + 1. The fewest steps is `route.length - 1`. */
var fewestSteps = (m) => (m.ritualRoute ?? m.route).length - 1;
/**
* Build a house. Same seed, same house. It is a perfect maze (one route between any two
* cells) so it is always connected, and the phantom is placed where it cannot cut off the
* shortest route to the exit. If a seed cannot be made fair it is nudged, deterministically.
*/
function generateMaze(seed, options = {}) {
	const o = {
		...DEFAULT_MAZE,
		...stripUndefined(options)
	};
	if (o.width < 4 || o.height < 4) throw new Error("A house needs to be at least 4 by 4 rooms.");
	const attempts = o.relics > 0 ? 400 : 40;
	for (let attempt = 0; attempt < attempts; attempt++) {
		const rand = mulberry32(seed + attempt * 7919 >>> 0);
		const { width: w, height: h } = o;
		const open = new Array(w * h).fill(0);
		const seen = new Array(w * h).fill(false);
		const startIndex = [
			0,
			w - 1,
			(h - 1) * w,
			h * w - 1
		][Math.floor(rand() * 4)];
		const stack = [startIndex];
		seen[startIndex] = true;
		while (stack.length > 0) {
			const here = stack[stack.length - 1];
			const c = cellAt(w, here);
			const choices = [
				0,
				1,
				2,
				3
			].filter((d) => {
				const n = neighbour(c, d);
				return n.x >= 0 && n.y >= 0 && n.x < w && n.y < h && !seen[n.y * w + n.x];
			});
			if (choices.length === 0) {
				stack.pop();
				continue;
			}
			const d = choices[Math.floor(rand() * choices.length)];
			const n = neighbour(c, d);
			const ni = n.y * w + n.x;
			open[here] |= 1 << d;
			open[ni] |= 1 << opposite(d);
			seen[ni] = true;
			stack.push(ni);
		}
		const base = {
			width: w,
			height: h,
			open
		};
		const start = cellAt(w, startIndex);
		const fromStart = distancesFrom(base, start);
		let exitIndex = 0;
		fromStart.forEach((dist, i) => {
			if (dist > fromStart[exitIndex]) exitIndex = i;
		});
		const exit = cellAt(w, exitIndex);
		const route = [exit];
		for (let c = exit; !sameCell(c, start);) {
			const here = fromStart[indexOf(base, c)];
			const next = openings(base, c).map((d) => neighbour(c, d)).find((n) => fromStart[indexOf(base, n)] === here - 1);
			route.push(next);
			c = next;
		}
		route.reverse();
		const onRoute = new Set(route.map((c) => indexOf(base, c)));
		const ritual = o.relics > 0 ? planRitual(base, start, exit, o, rand) : null;
		if (o.relics > 0 && !ritual) continue;
		const ritualRoute = ritual?.route ?? route;
		if (o.fit && !o.fit({
			seed,
			width: w,
			height: h,
			open,
			start,
			exit,
			rooms: ritual?.rooms ?? [],
			relics: ritual?.relics ?? [],
			hides: ritual?.hides ?? [],
			ritualRoute
		})) continue;
		const onRitual = new Set(ritualRoute.map((c) => indexOf(base, c)));
		let best = null;
		for (let i = 0; i < w * h; i++) {
			if (!ritual && (onRoute.has(i) || onRitual.has(i))) continue;
			const g = cellAt(w, i);
			const dg = distancesFrom(base, g);
			const spare = Math.min(...route.map((r, k) => o.ghostEvery * dg[indexOf(base, r)] - k));
			const far = dg[indexOf(base, start)];
			if (!ritual && spare < o.margin + 1 || far < o.minGhostStart) continue;
			let nearest = Infinity;
			if (ritual) {
				const sim = simulateRitual({
					...base,
					seed,
					ghost: g,
					ritualRoute,
					relics: ritual.relics,
					rooms: ritual.rooms,
					ghostEvery: o.ghostEvery,
					chase: o.chase
				});
				if (sim.caught || sim.nearest < o.ritualGap) continue;
				nearest = sim.nearest;
			}
			if (!best || (ritual ? nearest > best.nearest || nearest === best.nearest && far > best.far : spare > best.spare || spare === best.spare && far > best.far)) best = {
				cell: g,
				spare,
				far,
				nearest
			};
		}
		if (!best) continue;
		return {
			rooms: ritual?.rooms ?? [],
			relics: ritual?.relics ?? [],
			hides: ritual?.hides ?? [],
			ritualRoute,
			chase: o.relics > 0 ? o.chase : {
				moves: 1,
				per: o.ghostEvery
			},
			ritualGap: o.ritualGap,
			seed,
			width: w,
			height: h,
			open,
			start,
			exit,
			ghost: best.cell,
			route,
			ghostEvery: o.ghostEvery,
			margin: o.margin,
			minGhostStart: o.minGhostStart
		};
	}
	throw new Error(`Could not build a fair house for seed ${seed}. Try a bigger house or a slower phantom.`);
}
/** Choose rooms, relics and hiding places, and the best order to fetch the relics. Null if the house is too small. */
function planRitual(base, start, exit, o, rand) {
	const { width: w, height: h } = base;
	const all = [];
	for (let i = 0; i < w * h; i++) all.push(cellAt(w, i));
	const rooms = all.filter((c) => openings(base, c).length !== 2 || sameCell(c, start) || sameCell(c, exit));
	const dist = /* @__PURE__ */ new Map();
	const from = (c) => {
		const key = indexOf(base, c);
		if (!dist.has(key)) dist.set(key, distancesFrom(base, c));
		return dist.get(key);
	};
	const gapTo = (c, set) => Math.min(...set.map((s) => from(s)[indexOf(base, c)]));
	/** Pick `n` cells from `pool`, each as far as possible from those already picked (and from `avoid`). */
	const spread = (pool, n, avoid) => {
		const shuffled = [...pool];
		for (let i = shuffled.length - 1; i > 0; i--) {
			const j = Math.floor(rand() * (i + 1));
			[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
		}
		const picked = [];
		while (picked.length < n && shuffled.length > 0) {
			let bestAt = 0;
			let bestGap = -1;
			shuffled.forEach((c, i) => {
				const g = gapTo(c, [...avoid, ...picked]);
				if (g > bestGap) {
					bestGap = g;
					bestAt = i;
				}
			});
			picked.push(shuffled.splice(bestAt, 1)[0]);
		}
		return picked;
	};
	const candidates = rooms.filter((c) => !sameCell(c, start) && !sameCell(c, exit));
	if (candidates.length < o.relics) return null;
	const relics = spread(candidates, o.relics, [start, exit]);
	const rest = candidates.filter((c) => !relics.some((r) => sameCell(r, c)));
	const hides = spread(rest, Math.min(o.hides, rest.length), [start, ...relics]);
	const route = [start];
	let here = start;
	const left = [...relics];
	while (left.length > 0) {
		left.sort((a, b) => from(here)[indexOf(base, a)] - from(here)[indexOf(base, b)]);
		const next = left.shift();
		route.push(...pathBetween(base, here, next).slice(1));
		here = next;
	}
	route.push(...pathBetween(base, here, exit).slice(1));
	return {
		rooms,
		relics,
		hides,
		route
	};
}
function stripUndefined(obj) {
	return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== void 0));
}
// ../../skeleton/src/navigation/walk.ts
var NAV_EVENTS = {
	start: "walk-start",
	step: "walk-step",
	option: "walk-option",
	listen: "walk-listen",
	ghostSense: "ghost-sense",
	ghostCall: "ghost-call",
	exitSense: "exit-sense",
	deadEnd: "dead-end",
	/** The player has stopped where the way splits, or in a room: the choices are about to be read. data: { count } */
	crossing: "walk-crossing",
	creak: "creak",
	caught: "caught",
	escaped: "escaped",
	/** The player is in a room. data: { room, first, hide, relicHere } (`room` indexes `maze.rooms`) */
	room: "walk-room",
	/** A relic was found. data: { found, total } */
	relic: "walk-relic",
	/** The last relic was found: the exit opens and the chase begins. data: { total } */
	ritual: "walk-ritual",
	/** The exit is sealed until every relic is found. data: { left } */
	sealed: "walk-sealed",
	/** A relic hums from where it is. data: { angle, distance } */
	relicSense: "relic-sense",
	hide: "walk-hide",
	unhide: "walk-unhide",
	/** A hint toward the nearest relic, or the exit. data: { what: 'relic' | 'exit', way, rooms, found, total } */
	hint: "walk-hint",
	/** The phantom has heard you and is hunting. data: { angle, distance } */
	ghostHunts: "ghost-hunts",
	/** The phantom has lost your trail. */
	ghostLost: "ghost-lost",
	/** The phantom searched your hiding place, and moved on. */
	ghostSearched: "ghost-searched",
	/** The phantom heard a noise it was too far to hunt you for, and has gone to look. data: { angle, distance } */
	ghostHeard: "ghost-heard",
	/** The phantom moved, within earshot. data: { angle, distance }, from where it is now. */
	ghostStep: "ghost-step",
	/** The noise you are making changed band: quiet, loud or very loud. data: { level, band } */
	noise: "noise-meter",
	/** A room was searched. data: { result: 'relic' | 'trail' | 'nothing', ... } */
	search: "walk-search",
	/** A room event, rolled by seed the first time you walk in. data: { id, scary, effect, ... } */
	roomEvent: "room-event"
};
var DEFAULT_WALK_SETTINGS = {
	stepMs: {
		slow: 800,
		medium: 600,
		fast: 450
	},
	hearRange: 6,
	ghostCall: "changed",
	ghostCallNear: 3,
	freeHintAfterCatches: 2,
	exitRange: 8,
	listenRange: 12,
	listenCooldown: 4,
	catchPauseMs: 2600,
	creakEvery: 7,
	ghostSenseEvery: 2,
	exitSenseEvery: 5,
	relicSenseEvery: 3,
	listenLabel: "Listen: no noise, the phantom moves once",
	searchLabel: "Search: very loud, the phantom moves once",
	hideLabel: "Hide: no noise, you wait, and it may search here",
	hintLabel: "Ask for a hint: the phantom moves once",
	freeListenLabel: "Listen: free this once, no noise, the phantom does not move",
	freeHintLabel: "Ask for a hint: free this once, the phantom does not move",
	comeOutLabel: "Come out",
	againLabel: "Say that again",
	whereLabel: "Where am I? What next?",
	moreLabel: "More choices: listen, hide, ask Mabel",
	lessLabel: "Back to the ways",
	ghostStepsHeard: 4
};
function resolveWalkSettings(input = {}) {
	const { stepMs, ...rest } = input;
	const clean = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== void 0));
	return {
		...DEFAULT_WALK_SETTINGS,
		...clean,
		stepMs: {
			...DEFAULT_WALK_SETTINGS.stepMs,
			...stepMs
		}
	};
}
var RELATIVE$1 = [
	{
		rel: 0,
		label: "Ahead",
		angle: 0,
		way: "ahead"
	},
	{
		rel: 3,
		label: "Left",
		angle: -90,
		way: "left"
	},
	{
		rel: 1,
		label: "Right",
		angle: 90,
		way: "right"
	},
	{
		rel: 2,
		label: "Turn back",
		angle: 180,
		way: "back"
	}
];
var rangeWord = (fraction) => fraction < .34 ? "close" : fraction < .67 ? "near" : "far";
/** Where something is from a cell, facing a way: an angle from straight ahead (degrees), and how far in a straight line. */
function bearingFrom(cell, facing, to) {
	const dx = to.x - cell.x;
	const dy = to.y - cell.y;
	const heading = Math.atan2(dx, -dy) * 180 / Math.PI;
	return {
		angle: dx === 0 && dy === 0 ? 0 : foldAngle(heading - facing * 90),
		rooms: Math.hypot(dx, dy)
	};
}
function createWalk(options) {
	const { maze } = options;
	const settings = resolveWalkSettings(options.settings);
	const stepMs = settings.stepMs[options.speed];
	const creak = mulberry32((maze.seed ^ 387607) >>> 0);
	const roomIndex = new Map(maze.rooms.map((r, i) => [indexOf(maze, r), i]));
	const hideAt = new Set(maze.hides.map((h) => indexOf(maze, h)));
	const ritualHouse = maze.relics.length > 0;
	const perk = options.perk ?? null;
	/** A noise as the perk (soft steps) leaves it. */
	const quiet = (level) => perkNoise(perk, level);
	const perkUsed = {
		listen: false,
		hint: false,
		catch: false
	};
	const simple = options.simple === true;
	/** Keep it simple: the phantom moves on one ordinary turn in two. */
	let ordinaryTurns = 0;
	/** Keep it simple: when the player last chose something, so the next stop waits 2.5 s from then. */
	let lastChoiceAt = -Infinity;
	/** Keep it simple: the other choices (listen, search, hide, hint) are showing. */
	let moreOpen = false;
	const freeHintAfter = simple && settings.freeHintAfterCatches > 0 ? Math.min(1, settings.freeHintAfterCatches) : settings.freeHintAfterCatches;
	const initial = openings(maze, maze.start)[0];
	let cell = maze.start;
	let facing = initial;
	let phantom = phantomStart(maze);
	let steps = 0;
	let catches = 0;
	let listens = 0;
	let hides = 0;
	let hints = 0;
	let searches = 0;
	let eventsSeen = 0;
	/** Rooms searched this run, by cell index: a room can be searched once. */
	const searched = /* @__PURE__ */ new Set();
	/** The noise you make now, 0 to 3. It falls by one a turn after a loud thing. */
	let meter = 0;
	let meterBand = "quiet";
	let lastListenStep = -Infinity;
	let phase = "walking";
	let nextStepAt = options.startMs;
	let nextTickAt = 0;
	let resumeAt = 0;
	let scanner = null;
	let junction = null;
	let busyUntil = options.startMs + (options.quietMs ?? 0);
	let spokeThisLeg = false;
	/** What the last phantom line said, so the same far-off news is not repeated at every stop. */
	let lastCall = {
		range: -1,
		mode: ""
	};
	let scanStartAt = null;
	let optionsNow = [];
	const found = maze.relics.map(() => false);
	let chasing = false;
	const visited = new Array(maze.width * maze.height).fill(false);
	const relicsLeft = () => maze.relics.filter((_, i) => !found[i]);
	const sec = (ms) => (ms - options.startMs) / 1e3;
	const send = (type, data, nowMs, offsetSec = 0) => {
		const extra = options.decorate?.(type, data ?? {});
		const merged = extra ? {
			...data,
			...extra
		} : data;
		const event = merged ? {
			type,
			at: sec(nowMs) + offsetSec,
			data: merged
		} : {
			type,
			at: sec(nowMs) + offsetSec
		};
		options.emit(event, sec(nowMs));
		const ms = options.speechMs?.(event) ?? 0;
		if (ms > 0) busyUntil = Math.max(busyUntil, nowMs + offsetSec * 1e3) + ms;
	};
	/** Send a line after anything still being said. */
	const sendAfter = (type, data, nowMs) => send(type, data, nowMs, Math.max(0, busyUntil - nowMs) / 1e3);
	const bearing = (to) => bearingFrom(cell, facing, to);
	/** Say where the phantom is: the one spoken line of a leg, given when the player stops. */
	const announceGhost = (nowMs) => {
		const g = bearing(phantom.at);
		const distance = Math.min(1, g.rooms / settings.hearRange);
		const range = [
			"far",
			"near",
			"close"
		].indexOf(rangeWord(distance));
		const news = settings.ghostCall === "always" || chasing || g.rooms <= settings.ghostCallNear || phantom.mode !== lastCall.mode || range > lastCall.range;
		lastCall = {
			range,
			mode: phantom.mode
		};
		if (!news) return;
		sendAfter(NAV_EVENTS.ghostCall, {
			angle: g.angle,
			distance
		}, nowMs);
	};
	/** Start reading out the options, once whatever is being said has finished. */
	const beginScan = (nowMs) => {
		if (!scanner) return;
		if (busyUntil <= nowMs) {
			scanStartAt = null;
			sendOption(scanner.start(nowMs), nowMs);
		} else scanStartAt = busyUntil;
	};
	const sendOption = (option, nowMs) => {
		if (!option) return;
		send(NAV_EVENTS.option, {
			id: option.id,
			label: option.label,
			...option.angle !== void 0 ? {
				angle: option.angle,
				distance: .3
			} : {},
			index: optionsNow.findIndex((o) => o.id === option.id) + 1,
			count: optionsNow.length
		}, nowMs);
	};
	const offer = (choices, nowMs) => {
		if (simple) busyUntil = Math.max(busyUntil, lastChoiceAt + SIMPLE_STOP_GAP_MS);
		optionsNow = choices;
		scanner = createScanner({
			options: choices,
			dwellMs: options.dwellMs
		});
		beginScan(nowMs);
	};
	/** Set the noise you are making. Said, shown and sounded only when it changes band. */
	const setMeter = (level, nowMs) => {
		meter = Math.max(0, Math.min(3, level));
		const band = noiseBand(meter);
		if (band === meterBand) return;
		meterBand = band;
		send(NAV_EVENTS.noise, {
			level: meter,
			band
		}, nowMs);
	};
	const share = (news, nowMs) => {
		for (const n of news) if (n === "heard") {
			const g = bearing(phantom.at);
			send(NAV_EVENTS.ghostHeard, {
				angle: g.angle,
				distance: Math.min(1, g.rooms / settings.hearRange)
			}, nowMs);
		} else if (n === "hunts") {
			const g = bearing(phantom.at);
			send(NAV_EVENTS.ghostHunts, {
				angle: g.angle,
				distance: Math.min(1, g.rooms / settings.hearRange)
			}, nowMs);
		} else if (n === "lost") send(NAV_EVENTS.ghostLost, void 0, nowMs);
		else send(NAV_EVENTS.ghostSearched, void 0, nowMs);
	};
	/** The sounds of the house around the player after each step. */
	const sense = (nowMs) => {
		const g = bearing(phantom.at);
		if (g.rooms <= settings.hearRange && steps % settings.ghostSenseEvery === 0) {
			const distance = Math.min(1, g.rooms / settings.hearRange);
			send(NAV_EVENTS.ghostSense, {
				angle: g.angle,
				distance,
				rooms: Math.round(g.rooms)
			}, nowMs);
		}
		const e = bearing(maze.exit);
		const bellEvery = chasing ? 1 : settings.exitSenseEvery;
		if ((chasing || e.rooms <= settings.exitRange) && steps % bellEvery === 0) send(NAV_EVENTS.exitSense, {
			angle: e.angle,
			distance: Math.min(1, e.rooms / settings.exitRange)
		}, nowMs);
		if (!chasing && steps % settings.relicSenseEvery === 0) maze.relics.forEach((r, relic) => {
			if (found[relic]) return;
			const b = bearing(r);
			if (b.rooms <= settings.exitRange) send(NAV_EVENTS.relicSense, {
				angle: b.angle,
				distance: Math.min(1, b.rooms / settings.exitRange),
				relic
			}, nowMs);
		});
		if (steps > 0 && steps % settings.creakEvery === 0) send(NAV_EVENTS.creak, {
			angle: creak() * 360 - 180,
			distance: .4 + creak() * .5
		}, nowMs);
	};
	const caught = (nowMs) => {
		const forgiven = perk === "second-chance" && !perkUsed.catch;
		if (forgiven) perkUsed.catch = true;
		else catches += 1;
		phase = "caught";
		scanner = null;
		optionsNow = [];
		resumeAt = nowMs + settings.catchPauseMs;
		send(NAV_EVENTS.caught, {
			catches,
			...forgiven ? { forgiven: true } : {}
		}, nowMs);
	};
	/** One turn of the phantom. Returns true if it caught the player. */
	const phantomMoves = (nowMs, how = {}) => {
		if (simple && !how.force && ++ordinaryTurns % 2 === 0) return false;
		const before = phantom.at;
		const turn = phantomTurn(maze, phantom, cell, {
			hidden: how.hidden === true,
			chasing,
			noise: quiet(how.noise ?? (chasing ? NOISE.run : NOISE.walk)),
			...how.force ? { force: true } : {}
		});
		phantom = turn.state;
		share(turn.news, nowMs);
		if (!sameCell(before, phantom.at) && !turn.caught) {
			const g = bearing(phantom.at);
			if (g.rooms <= settings.ghostStepsHeard) send(NAV_EVENTS.ghostStep, {
				angle: g.angle,
				distance: Math.min(1, g.rooms / (settings.ghostStepsHeard + 1))
			}, nowMs);
		}
		if (turn.caught) {
			caught(nowMs);
			return true;
		}
		return false;
	};
	/** Listen: say where the phantom, the bell and the nearest relic are, and sound each from its own direction. */
	const listen = (nowMs, costsAStep) => {
		listens += 1;
		lastListenStep = steps;
		const g = bearing(phantom.at);
		const e = bearing(maze.exit);
		const word = (b) => b.rooms > settings.listenRange ? "far away" : `${compassWord(b.angle)}, ${rangeWord(b.rooms / settings.listenRange)}`;
		const nearest = relicsLeft().map((r) => bearing(r)).sort((a, b) => a.rooms - b.rooms)[0];
		const relicLine = nearest ? ` The nearest relic hums ${word(nearest)}.` : "";
		const lead = Math.max(0, busyUntil - nowMs) / 1e3;
		const free = costsAStep && perk === "free-ask" && !perkUsed.listen;
		if (free) perkUsed.listen = true;
		send(NAV_EVENTS.listen, {
			summary: `The phantom is ${word(g)}. The bell is ${word(e)}.${relicLine}${free ? " That cost no turn." : ""}`,
			...free ? { free: true } : {}
		}, nowMs, lead);
		if (g.rooms <= settings.listenRange) send(NAV_EVENTS.ghostSense, {
			angle: g.angle,
			distance: Math.min(1, g.rooms / settings.listenRange)
		}, nowMs, lead + .2);
		if (e.rooms <= settings.listenRange) send(NAV_EVENTS.exitSense, {
			angle: e.angle,
			distance: Math.min(1, e.rooms / settings.listenRange)
		}, nowMs, lead + 1);
		if (nearest && nearest.rooms <= settings.listenRange) send(NAV_EVENTS.relicSense, {
			angle: nearest.angle,
			distance: Math.min(1, nearest.rooms / settings.listenRange)
		}, nowMs, lead + 1.6);
		spokeThisLeg = true;
		if (costsAStep && !free) phantomMoves(nowMs, {
			force: true,
			noise: NOISE.listen
		});
	};
	/** Which way leads to the nearest relic (or, once they are all found, to the exit). */
	const hintData = () => {
		const left = relicsLeft();
		const fromHere = distancesFrom(maze, cell);
		const target = left.length > 0 ? [...left].sort((a, b) => fromHere[indexOf(maze, a)] - fromHere[indexOf(maze, b)])[0] : maze.exit;
		const next = stepToward(maze, cell, target);
		const dir = next ? openings(maze, cell).find((d) => sameCell(neighbour(cell, d), next)) : void 0;
		const way = dir === void 0 ? "here" : RELATIVE$1.find(({ rel }) => (facing + rel) % 4 === dir).way;
		return {
			what: left.length > 0 ? "relic" : "exit",
			way,
			rooms: fromHere[indexOf(maze, target)],
			found: maze.relics.length - left.length,
			total: maze.relics.length
		};
	};
	/** A hint, asked for. */
	const hint = (nowMs, free = false) => {
		if (!free) hints += 1;
		const byPerk = !free && perk === "free-ask" && !perkUsed.hint;
		if (byPerk) perkUsed.hint = true;
		sendAfter(NAV_EVENTS.hint, {
			...hintData(),
			...free ? { free: true } : {},
			...byPerk ? { perk: true } : {}
		}, nowMs);
		if (free || byPerk) return;
		spokeThisLeg = true;
		phantomMoves(nowMs, {
			force: true,
			noise: NOISE.walk
		});
	};
	/** Search the room: it makes a very loud noise and costs a turn. What turns up is rolled by the seed and the room. */
	const search = (nowMs) => {
		searches += 1;
		searched.add(indexOf(maze, cell));
		const roll = mulberry32((maze.seed ^ 6202568) + Math.imul(indexOf(maze, cell) + 1, 2654435761) >>> 0);
		roll();
		const r = roll();
		const left = relicsLeft().length;
		const result = r < .5 && left > 0 ? "relic" : r < .78 ? "trail" : "nothing";
		let data = { result };
		if (result === "relic") data = {
			result,
			...hintData()
		};
		else if (result === "trail") {
			const g = bearing(phantom.at);
			data = {
				result,
				angle: g.angle,
				rooms: Math.round(g.rooms),
				near: g.rooms <= settings.listenRange
			};
		}
		setMeter(quiet(NOISE.search), nowMs);
		sendAfter(NAV_EVENTS.search, data, nowMs);
		spokeThisLeg = true;
		phantomMoves(nowMs, {
			force: true,
			noise: NOISE.search
		});
	};
	/** Say that again, and where am I: the last options of every stop, when the game gives `help`. */
	const helpChoices = () => options.help ? [{
		id: "help:again",
		label: settings.againLabel
	}, {
		id: "help:where",
		label: settings.whereLabel
	}] : [];
	/** The choices where the player stands: each way, Listen, and in a ritual house Hide and a hint. */
	const choicesHere = () => {
		const ways = openings(maze, cell);
		const choices = RELATIVE$1.flatMap(({ rel, label, angle }) => {
			const d = (facing + rel) % 4;
			return ways.includes(d) ? [{
				id: `dir:${d}`,
				label,
				angle
			}] : [];
		});
		if (simple && !moreOpen) return [
			...choices,
			{
				id: "more",
				label: settings.moreLabel
			},
			...helpChoices().reverse()
		];
		if (simple) choices.length = 0;
		const freeLook = perk === "free-ask";
		choices.push({
			id: "listen",
			label: freeLook && !perkUsed.listen ? settings.freeListenLabel : settings.listenLabel
		});
		if (ritualHouse && !chasing && !searched.has(indexOf(maze, cell))) choices.push({
			id: "search",
			label: settings.searchLabel
		});
		if (hideAt.has(indexOf(maze, cell)) && !chasing) choices.push({
			id: "hide",
			label: settings.hideLabel
		});
		if (ritualHouse) choices.push({
			id: "hint",
			label: freeLook && !perkUsed.hint ? settings.freeHintLabel : settings.hintLabel
		});
		if (simple) choices.push({
			id: "less",
			label: settings.lessLabel
		});
		return [...choices, ...helpChoices()];
	};
	/** Stop here and offer the choices. */
	const stopHere = (nowMs, ring = true) => {
		junction = {
			cell,
			facing
		};
		phase = "choosing";
		moreOpen = false;
		const choices = choicesHere();
		if (ring) send(NAV_EVENTS.crossing, { count: choices.filter((c) => c.id.startsWith("dir:")).length }, nowMs);
		if (!spokeThisLeg) announceGhost(nowMs);
		offer(choices, nowMs);
	};
	/** The room's event, rolled by seed when you first walk in. Its effect is information or noise, never the maze. */
	const roomEvent = (room, nowMs) => {
		const event = rollRoomEvent(maze.seed, room);
		if (!event) return;
		eventsSeen += 1;
		const data = {
			id: event.id,
			scary: event.scary,
			effect: event.effect.kind
		};
		if (event.effect.kind === "hint") Object.assign(data, hintData());
		else if (event.effect.kind === "ghost-place") {
			const g = bearing(phantom.at);
			Object.assign(data, {
				angle: g.angle,
				rooms: Math.round(g.rooms)
			});
		} else if (event.effect.kind === "noise") Object.assign(data, { level: event.effect.level });
		sendAfter(NAV_EVENTS.roomEvent, data, nowMs);
		if (event.effect.kind === "noise") {
			setMeter(quiet(event.effect.level), nowMs);
			const heard = phantomHears(maze, phantom, cell, quiet(event.effect.level), true);
			phantom = heard.state;
			share(heard.news, nowMs);
		}
	};
	/** Arrive in a room: escape, find a relic, carry on down a passage, turn at a dead end, or stop and choose. */
	const arrive = (nowMs) => {
		const first = !visited[indexOf(maze, cell)];
		visited[indexOf(maze, cell)] = true;
		const atExit = sameCell(cell, maze.exit);
		if (atExit && relicsLeft().length === 0) {
			phase = "escaped";
			send(NAV_EVENTS.escaped, {
				steps,
				catches,
				listens,
				hides,
				hints,
				fewest: fewestSteps(maze)
			}, nowMs);
			return;
		}
		const room = roomIndex.get(indexOf(maze, cell));
		const relicAt = maze.relics.findIndex((r, i) => !found[i] && sameCell(r, cell));
		if (room !== void 0) sendAfter(NAV_EVENTS.room, {
			room,
			first,
			hide: hideAt.has(indexOf(maze, cell)),
			relicHere: relicAt >= 0
		}, nowMs);
		if (room !== void 0 && first && !chasing && !sameCell(cell, maze.start)) roomEvent(room, nowMs);
		if (relicAt >= 0) {
			found[relicAt] = true;
			const count = found.filter(Boolean).length;
			sendAfter(NAV_EVENTS.relic, {
				found: count,
				total: found.length,
				relic: relicAt
			}, nowMs);
			if (count === found.length) {
				chasing = true;
				sendAfter(NAV_EVENTS.ritual, { total: found.length }, nowMs);
			}
		}
		if (atExit) sendAfter(NAV_EVENTS.sealed, { left: relicsLeft().length }, nowMs);
		if (room !== void 0 || atExit) return stopHere(nowMs);
		const ways = openings(maze, cell);
		const back = opposite(facing);
		const atStart = steps === 0 && sameCell(cell, maze.start);
		const forward = atStart ? ways : ways.filter((d) => d !== back);
		if (forward.length === 0) {
			send(NAV_EVENTS.deadEnd, void 0, nowMs);
			facing = back;
			phase = "walking";
			nextStepAt = nowMs + stepMs;
			return;
		}
		if (forward.length === 1 && !(atStart && ways.length > 1)) {
			facing = forward[0];
			phase = "walking";
			nextStepAt = nowMs + stepMs;
			return;
		}
		stopHere(nowMs);
	};
	const step = (nowMs) => {
		cell = neighbour(cell, facing);
		steps += 1;
		setMeter(Math.max(quiet(chasing ? NOISE.run : NOISE.walk), meter - 1), nowMs);
		send(NAV_EVENTS.step, { steps }, nowMs);
		if (sameCell(cell, phantom.at)) return caught(nowMs);
		if (phantomMoves(nowMs)) return;
		sense(nowMs);
		arrive(nowMs);
	};
	/** After being caught: back to the last place you stopped, the phantom sent home. Relics stay found. */
	const resume = (nowMs) => {
		cell = junction?.cell ?? maze.start;
		facing = junction?.facing ?? initial;
		phantom = phantomStart(maze);
		setMeter(quiet(NOISE.walk), nowMs);
		spokeThisLeg = false;
		if (junction === null) steps = 0;
		const n = freeHintAfter;
		if (ritualHouse && n > 0 && catches >= n && !sameCell(cell, maze.exit)) hint(nowMs, true);
		arrive(nowMs);
	};
	/** While hidden, time passes a step at a time: you hear it come, search, and go. */
	const hiddenTick = (nowMs) => {
		phantomMoves(nowMs, {
			hidden: true,
			noise: NOISE.hide
		});
		const g = bearing(phantom.at);
		if (g.rooms <= settings.hearRange) send(NAV_EVENTS.ghostSense, {
			angle: g.angle,
			distance: Math.min(1, g.rooms / settings.hearRange),
			rooms: Math.round(g.rooms)
		}, nowMs);
	};
	send(NAV_EVENTS.start, void 0, options.startMs);
	arrive(options.startMs);
	return {
		advance(nowMs) {
			if (phase === "walking") {
				let guard = 0;
				while (phase === "walking" && nowMs >= nextStepAt && guard++ < 50) {
					const at = nextStepAt;
					nextStepAt = at + stepMs;
					step(at);
				}
			} else if (phase === "choosing" || phase === "hidden") {
				if (phase === "hidden") {
					let guard = 0;
					while (phase === "hidden" && nowMs >= nextTickAt && guard++ < 50) {
						const at = nextTickAt;
						nextTickAt = at + stepMs;
						hiddenTick(at);
					}
				}
				if (scanStartAt !== null) {
					if (nowMs >= scanStartAt) {
						scanStartAt = null;
						if (scanner) sendOption(scanner.start(nowMs), nowMs);
					}
				} else sendOption(scanner?.tick(nowMs) ?? null, nowMs);
			} else if (phase === "caught" && nowMs >= resumeAt) resume(nowMs);
		},
		press(nowMs) {
			if (phase === "walking") {
				if (steps - lastListenStep >= settings.listenCooldown) listen(nowMs, false);
				return;
			}
			if (phase !== "choosing" && phase !== "hidden" || !scanner || scanStartAt !== null) return;
			const chosen = scanner.press();
			if (!chosen) return;
			lastChoiceAt = nowMs;
			if (chosen.id === "help:again" || chosen.id === "help:where") {
				const ms = options.help?.(chosen.id, nowMs) ?? 0;
				busyUntil = Math.max(busyUntil, nowMs + ms);
				offer(phase === "choosing" ? choicesHere() : [...optionsNow], nowMs);
				return;
			}
			if (chosen.id === "more" || chosen.id === "less") {
				moreOpen = chosen.id === "more";
				offer(choicesHere(), nowMs);
				return;
			}
			if (chosen.id === "listen" || chosen.id === "hint" || chosen.id === "search") {
				if (chosen.id === "listen") listen(nowMs, phase === "choosing");
				else if (chosen.id === "search") search(nowMs);
				else hint(nowMs);
				if (phase === "choosing" || phase === "hidden") {
					moreOpen = false;
					offer(phase === "choosing" ? choicesHere() : [...optionsNow], nowMs);
				}
				return;
			}
			if (chosen.id === "hide") {
				hides += 1;
				setMeter(NOISE.hide, nowMs);
				phase = "hidden";
				nextTickAt = nowMs + stepMs;
				sendAfter(NAV_EVENTS.hide, void 0, nowMs);
				offer([
					{
						id: "come-out",
						label: settings.comeOutLabel
					},
					{
						id: "listen",
						label: settings.listenLabel
					},
					...helpChoices()
				], nowMs);
				return;
			}
			if (chosen.id === "come-out") {
				sendAfter(NAV_EVENTS.unhide, void 0, nowMs);
				spokeThisLeg = false;
				stopHere(nowMs, false);
				return;
			}
			facing = Number(chosen.id.slice(4));
			scanner = null;
			optionsNow = [];
			spokeThisLeg = false;
			phase = "walking";
			nextStepAt = nowMs + stepMs * .6;
		},
		snapshot: () => ({
			phase,
			cell,
			facing,
			ghost: phantom.at,
			ghostMode: phantom.mode,
			steps,
			catches,
			listens,
			visited,
			options: optionsNow,
			lit: scanner?.lit()?.id ?? null,
			room: roomIndex.get(indexOf(maze, cell)) ?? null,
			relicsLeft: relicsLeft(),
			relicsFound: found.filter(Boolean).length,
			chasing,
			hides,
			hints,
			searches,
			events: eventsSeen,
			noise: meter,
			noiseBand: meterBand,
			perk,
			perkUsed: { ...perkUsed }
		})
	};
}
// ../../skeleton/src/navigation/explorer.ts
var DEFAULT_RUN_LINES = {
	intro: 17e3,
	roomFirst: 4400,
	roomAgain: 1700,
	relic: 4100,
	ritual: 5800,
	sealed: 7400,
	ghostCall: 1e3
};
/** The runs this game is built for: every speed, and the scanning dwell from quickest to slowest. */
var RUN_SPEEDS = [
	"slow",
	"medium",
	"fast"
];
var RUN_DWELLS = [
	1500,
	2200,
	4e3
];
var RUN_PROFILES = RUN_SPEEDS.flatMap((speed) => RUN_DWELLS.map((dwellMs) => ({
	speed,
	dwellMs
})));
/** A typical run lasts between these, in ms, at normal voice speed. */
var RUN_BAND = {
	minMs: 3e5,
	maxMs: 48e4
};
/** The share of a clean run that is speech, at normal voice speed: between these for the houses this game serves. */
var RUN_SPEECH_SHARE = [.4, .7];
/**
* The band a run must fit at a voice speed (R6.3). At normal speed it is RUN_BAND. A slower voice makes a run
* longer and a faster one shorter, because only the speech scales with it: walking and choosing do not. So the band
* is the normal one with its speech part, 40 to 70 percent of the run, scaled by the voice speed, taking the widest
* of the two. At half speed that is about 7 to 14 minutes, at twice the speed about 3 to 6.5. The setting says so.
*/
function runBandAt(voiceSpeed) {
	if (!(voiceSpeed > 0) || voiceSpeed === 1) return { ...RUN_BAND };
	const scale = (share) => 1 - share + share / voiceSpeed;
	const [lo, hi] = RUN_SPEECH_SHARE;
	return {
		minMs: RUN_BAND.minMs * Math.min(scale(lo), scale(hi)),
		maxMs: RUN_BAND.maxMs * Math.max(scale(lo), scale(hi))
	};
}
var RELATIVE = [
	{
		rel: 0,
		label: "Ahead"
	},
	{
		rel: 3,
		label: "Left"
	},
	{
		rel: 1,
		label: "Right"
	},
	{
		rel: 2,
		label: "Turn back"
	}
];
/** Walk a house as a player who does not know it, and count the time. */
function exploreHouse(maze, options) {
	const lines = {
		...DEFAULT_RUN_LINES,
		...options.lines
	};
	const reaction = options.reactionMs ?? 400;
	const first = options.firstStrideRatio ?? .6;
	const stride = DEFAULT_WALK_SETTINGS.stepMs[options.speed];
	const roomAt = new Set(maze.rooms.map((r) => indexOf(maze, r)));
	const ritual = maze.relics.length > 0;
	const hearRange = DEFAULT_WALK_SETTINGS.exitRange;
	const vs = options.voiceSpeed !== void 0 && options.voiceSpeed >= .5 && options.voiceSpeed <= 2 ? options.voiceSpeed : 1;
	/** A spoken line's time at the voice speed (the lines are written for speed 1). */
	const said = (ms) => ms / vs;
	const parts = {
		walking: 0,
		speaking: said(lines.intro),
		choosing: 0
	};
	let steps = 0;
	let stops = 0;
	let cell = maze.start;
	let facing = openings(maze, maze.start)[0];
	const seen = /* @__PURE__ */ new Set();
	const taken = /* @__PURE__ */ new Set();
	const tried = /* @__PURE__ */ new Set();
	/** The way back down the tree: the room and heading to return by. */
	const trail = [];
	const key = (c, d) => `${indexOf(maze, c)}:${d}`;
	/** The ways offered at a stop, in the order the game reads them. */
	const waysHere = () => {
		const ways = openings(maze, cell);
		return RELATIVE.flatMap(({ rel, label }) => {
			const d = (facing + rel) % 4;
			return ways.includes(d) ? [{
				dir: d,
				label
			}] : [];
		});
	};
	/** What the player pays to choose option `index` of `labels`: each earlier option is lit its full time. */
	const choose = (labels, index) => {
		let ms = 0;
		for (let i = 0; i < index; i++) ms += dwellFor({
			id: String(i),
			label: labels[i]
		}, options.dwellMs, vs);
		return ms + reaction;
	};
	const optionLabels = () => {
		const labels = waysHere().map((w) => w.label);
		labels.push("Listen");
		if (ritual) labels.push("Ask Mabel");
		return labels;
	};
	const relicsLeft = () => maze.relics.filter((r) => !taken.has(indexOf(maze, r)));
	/** Stand in a room: say it, read the ways, return the label list and the way chosen later. */
	const arrive = () => {
		stops += 1;
		const firstTime = !seen.has(indexOf(maze, cell));
		seen.add(indexOf(maze, cell));
		parts.speaking += said(firstTime ? lines.roomFirst : lines.roomAgain);
		if (maze.relics.findIndex((r) => sameCell(r, cell)) >= 0 && !taken.has(indexOf(maze, cell))) {
			taken.add(indexOf(maze, cell));
			const last = relicsLeft().length === 0;
			parts.speaking += said(last ? lines.relic + lines.ritual : lines.relic);
		}
		if (ritual && sameCell(cell, maze.exit) && relicsLeft().length > 0) parts.speaking += said(lines.sealed);
		parts.speaking += said(lines.ghostCall);
	};
	/** Choose a way out of this room. */
	const pick = () => {
		const ways = waysHere();
		const left = relicsLeft();
		let want;
		if (ritual && left.length === 0) {
			const next = pathBetween(maze, cell, maze.exit)[1];
			want = openings(maze, cell).find((d) => sameCell(neighbour(cell, d), next));
		} else {
			const fresh = ways.filter((w) => !tried.has(key(cell, w.dir)) && !seen.has(indexOf(maze, neighbour(cell, w.dir))));
			const humming = left.filter((r) => Math.hypot(r.x - cell.x, r.y - cell.y) <= hearRange);
			let chosen = fresh[0]?.dir;
			if (fresh.length > 1 && humming.length > 0) {
				const near = humming.sort((a, b) => Math.hypot(a.x - cell.x, a.y - cell.y) - Math.hypot(b.x - cell.x, b.y - cell.y))[0];
				const score = (d) => Math.hypot(neighbour(cell, d).x - near.x, neighbour(cell, d).y - near.y);
				chosen = [...fresh].sort((a, b) => score(a.dir) - score(b.dir))[0].dir;
			}
			if (chosen === void 0) {
				const back = trail.pop();
				const next = back ? pathBetween(maze, cell, back.cell)[1] : void 0;
				chosen = next ? openings(maze, cell).find((d) => sameCell(neighbour(cell, d), next)) : opposite(facing);
				const labels = optionLabels();
				const index = waysHere().findIndex((w) => w.dir === chosen);
				parts.choosing += choose(labels, index);
				return chosen;
			}
			want = chosen;
		}
		tried.add(key(cell, want));
		const index = ways.findIndex((w) => w.dir === want);
		parts.choosing += choose(optionLabels(), index);
		if (!(ritual && left.length === 0)) trail.push({ cell });
		return want;
	};
	/** Walk from this room along `dir` to the next room. */
	const walkTo = (dir) => {
		facing = dir;
		let n = 0;
		do {
			cell = neighbour(cell, facing);
			n += 1;
			steps += 1;
			if (roomAt.has(indexOf(maze, cell))) break;
			const ways = openings(maze, cell).filter((d) => d !== opposite(facing));
			if (ways.length === 0) break;
			facing = ways[0];
		} while (n < maze.width * maze.height);
		tried.add(key(cell, opposite(facing)));
		parts.walking += stride * (n - 1 + first);
	};
	arrive();
	for (let guard = 0; guard < maze.width * maze.height * 6; guard++) {
		if (sameCell(cell, maze.exit) && relicsLeft().length === 0) break;
		walkTo(pick());
		arrive();
	}
	return {
		ms: Math.round(parts.walking + parts.speaking + parts.choosing),
		steps,
		stops,
		roomsVisited: seen.size,
		relicsFound: taken.size,
		parts: {
			walking: Math.round(parts.walking),
			speaking: Math.round(parts.speaking),
			choosing: Math.round(parts.choosing)
		}
	};
}
/** The estimated length of a clean run, in ms. */
var estimateRunMs = (maze, profile, lines) => exploreHouse(maze, lines ? {
	...profile,
	lines
} : profile).ms;
/** `{ minutes, seconds }` in words, for captions and reports. */
function runLengthWords(ms) {
	const total = Math.round(ms / 1e3);
	const m = Math.floor(total / 60);
	const s = total % 60;
	return m === 0 ? `${s} seconds` : s === 0 ? `${m} minute${m === 1 ? "" : "s"}` : `${m} minute${m === 1 ? "" : "s"} ${s} seconds`;
}
// ../../skeleton/src/navigation/proof.ts
var where = (c) => `column ${c.x + 1}, row ${c.y + 1}`;
/** Property 207. Exported so a game can judge a house by its own profiles and words. */
function proveRunLength(maze, label, options = {}) {
	const profiles = options.profiles ?? RUN_PROFILES;
	const problems = [];
	for (const profile of profiles) {
		const band = options.band ?? runBandAt(profile.voiceSpeed ?? 1);
		const ms = estimateRunMs(maze, profile, options.lines);
		if (ms < band.minMs || ms > band.maxMs) {
			const voice = profile.voiceSpeed !== void 0 && profile.voiceSpeed !== 1 ? ` and the voice at ${profile.voiceSpeed}x` : "";
			problems.push(`${label}: at ${profile.speed} speed with a ${profile.dwellMs} ms dwell${voice} a clean run takes about ${runLengthWords(ms)}. A run must take ${runLengthWords(band.minMs)} to ${runLengthWords(band.maxMs)}.`);
		}
	}
	return proofResult(207, "Run length fits", problems);
}
function proveMaze(maze, label = `House ${maze.seed}`, options = {}) {
	const results = proveStructure(maze, label);
	if (options.runLength) results.push(proveRunLength(maze, label, options.runLength === true ? {} : options.runLength));
	return results;
}
function proveStructure(maze, label) {
	const fromStart = distancesFrom(maze, maze.start);
	const fromGhost = distancesFrom(maze, maze.ghost);
	const reach = [];
	if (fromStart[indexOf(maze, maze.exit)] === -1) reach.push(`${label}: there is no way from the start (${where(maze.start)}) to the exit (${where(maze.exit)}).`);
	const safe = [];
	if (maze.relics.length === 0) maze.route.forEach((cell, k) => {
		const dg = fromGhost[indexOf(maze, cell)];
		const ghostArrives = dg < 0 ? Infinity : maze.ghostEvery * dg;
		if (ghostArrives <= k + maze.margin) safe.push(`${label}: on the shortest route the player reaches ${where(cell)} at step ${k}, but the phantom can be there by step ${ghostArrives}. It needs ${maze.margin} spare steps.`);
	});
	const fair = [];
	const startGap = fromGhost[indexOf(maze, maze.start)];
	if (startGap >= 0 && startGap < maze.minGhostStart) fair.push(`${label}: the phantom starts only ${startGap} rooms from the player. It needs at least ${maze.minGhostStart}.`);
	const formed = [];
	for (let y = 0; y < maze.height; y++) for (let x = 0; x < maze.width; x++) {
		const here = {
			x,
			y
		};
		for (const d of openings(maze, here)) {
			const n = neighbour(here, d);
			if (n.x < 0 || n.y < 0 || n.x >= maze.width || n.y >= maze.height) formed.push(`${label}: ${where(here)} has a passage ${[
				"north",
				"east",
				"south",
				"west"
			][d]} out of the house.`);
			else if (!openings(maze, n).includes(opposite(d))) formed.push(`${label}: you can walk from ${where(here)} ${[
				"north",
				"east",
				"south",
				"west"
			][d]}, but not back.`);
		}
	}
	const results = [
		proofResult(201, "Exit reachable", reach),
		proofResult(202, "Shortest route safe", safe),
		proofResult(203, "Fair start", fair),
		proofResult(204, "Well formed", formed)
	];
	if (maze.relics.length === 0) return results;
	const ritual = [];
	for (const perk of [null, ...PERK_IDS]) {
		const sim = simulateRitual(maze, { perk });
		const under = perk === null ? "" : ` with the ${perk} perk`;
		if (sim.caught) ritual.push(`${label}: a player doing the ritual the best way${under} is caught at step ${sim.at}, at ${where(maze.ritualRoute[sim.at])}.`);
		else if (sim.nearest < maze.ritualGap) ritual.push(`${label}: on the best ritual route${under} the phantom comes within ${sim.nearest} room${sim.nearest === 1 ? "" : "s"} at step ${sim.at}. It must stay ${maze.ritualGap} away.`);
	}
	const placed = [];
	const isRoom = (c) => maze.rooms.some((r) => sameCell(r, c));
	const seen = /* @__PURE__ */ new Set();
	maze.relics.forEach((r, i) => {
		if (fromStart[indexOf(maze, r)] === -1) placed.push(`${label}: relic ${i + 1} at ${where(r)} cannot be reached.`);
		if (!isRoom(r)) placed.push(`${label}: relic ${i + 1} at ${where(r)} is not in a room, so the walk would not stop for it.`);
		if (sameCell(r, maze.start) || sameCell(r, maze.exit)) placed.push(`${label}: relic ${i + 1} is at the start or the exit.`);
		if (seen.has(indexOf(maze, r))) placed.push(`${label}: two relics share ${where(r)}.`);
		seen.add(indexOf(maze, r));
	});
	for (const h of maze.hides) if (!isRoom(h)) placed.push(`${label}: the hiding place at ${where(h)} is not in a room.`);
	if (!isRoom(maze.exit)) placed.push(`${label}: the exit is not a room, so the sealed door cannot stop you.`);
	results.push(proofResult(205, "Ritual route safe", ritual), proofResult(206, "Ritual well placed", placed));
	return results;
}
/**
* Property 24 for a house, one thing at a time: with Keep it simple on, the walk never asks for a choice sooner
* than 2.5 s after the one before (R1.2), and each stop asks one thing, which way to go (R1.4). It plays the
* house as the quickest possible player: one who presses the moment the first option is read, with every line
* taking no time at all, so nothing else holds the next choice back.
*/
function oneThingInHouse(maze, options, label = `House ${maze.seed}`) {
	const problems = [];
	const stepMs = 20;
	const playMs = options.playMs ?? 18e4;
	let pending = null;
	let lastPress = -Infinity;
	let choices = 0;
	let shortest = Infinity;
	const walk = createWalk({
		maze,
		speed: options.speed,
		dwellMs: options.dwellMs,
		startMs: 0,
		simple: true,
		speechMs: () => 0,
		help: () => 0,
		emit(event) {
			if (event.type !== NAV_EVENTS.option) return;
			const d = event.data ?? {};
			const index = Number(d.index);
			if (index !== 1 || pending) return;
			pending = {
				at: event.at * 1e3,
				id: String(d.id),
				index,
				count: Number(d.count)
			};
		}
	});
	for (let now = 0; now <= playMs; now += stepMs) {
		walk.advance(now);
		const offer = pending;
		if (offer) {
			const gap = offer.at - lastPress;
			shortest = Math.min(shortest, gap);
			if (gap < 2500 - 1e-6 && problems.length < 5) problems.push(`${label} at ${options.speed} speed with a ${options.dwellMs} ms dwell: a choice is asked ${Math.round(gap)} ms after the one before. With Keep it simple it must be at least ${SIMPLE_GAP_MS} ms, so it is ${Math.round(SIMPLE_GAP_MS - gap)} ms too soon.`);
			const ways = walk.snapshot().options.filter((o) => o.id.startsWith("dir:")).length;
			const others = walk.snapshot().options.filter((o) => [
				"listen",
				"search",
				"hide",
				"hint"
			].includes(o.id)).length;
			if (walk.snapshot().phase === "choosing" && ways > 0 && others > 0 && problems.length < 5) problems.push(`${label}: a stop offers the ways and ${others} other choices at once. With Keep it simple it must ask one thing: which way.`);
			pending = null;
			walk.press(now);
			lastPress = now;
			choices += 1;
		}
		if (walk.snapshot().phase === "escaped") break;
	}
	return {
		...proofResult(24, "One thing at a time", problems),
		choices,
		escaped: walk.snapshot().phase === "escaped",
		shortestGapMs: shortest
	};
}
function personaName(spec) {
	if (spec.kind === "perfect") return "perfect one-switch";
	if (spec.kind === "noisy") return `one-switch, ${spec.sigmaMs} ms timing error`;
	return `audio-only, ${spec.sigmaMs ?? 120} ms timing error`;
}
var sigmaOf = (spec) => spec.kind === "perfect" ? 0 : spec.kind === "noisy" ? spec.sigmaMs : spec.sigmaMs ?? 120;
/** The standard normal cumulative distribution (Abramowitz and Stegun 7.1.26, error under 1.5e-7). */
function normalCdf(z) {
	const x = Math.abs(z) / Math.SQRT2;
	const t = 1 / (1 + .3275911 * x);
	const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x);
	return z >= 0 ? .5 * (1 + erf) : .5 * (1 - erf);
}
/**
* Where this persona aims, per obstacle, in running seconds. The audio-only persona works it out
* from the cue events alone: the third beep plus one beat.
*/
function aimTimes(level, spec, timing = DEFAULT_TIMING) {
	if (spec.kind !== "audio-only") return level.obstacles.map((o) => idealPress(o, timing));
	const thirdBeeps = levelEvents(level, timing).filter((e) => e.type === EVENT_TYPES.beat && e.data?.beat === 3).map((e) => e.at);
	return level.obstacles.map((_, i) => (thirdBeeps[i] ?? NaN) + timing.beat);
}
/** The exact chance of clearing each obstacle to jump, on the first try, at a speed. */
function obstacleChances(level, spec, speed, timing = DEFAULT_TIMING) {
	const aims = aimTimes(level, spec, timing);
	const sigmaRunning = sigmaOf(spec) / 1e3 * timing.rates[speed];
	const out = [];
	level.obstacles.forEach((o, i) => {
		if (!isSolid(o)) return;
		const { a, b } = takeoffWindow(o, timing);
		const aim = aims[i];
		const chance = sigmaRunning === 0 ? aim >= a && aim <= b ? 1 : 0 : Math.max(0, normalCdf((b - aim) / sigmaRunning) - normalCdf((a - aim) / sigmaRunning));
		out.push({
			level: level.seed,
			index: i,
			kind: o.kind,
			windowMs: windowMs(o, speed, timing),
			chance
		});
	});
	return out;
}
/** Report how a persona does across levels at one speed. */
function simulatePersona(levels, spec, speed, timing = DEFAULT_TIMING) {
	let jumps = 0;
	let sum = 0;
	let clean = 0;
	let worst = null;
	for (const level of levels) {
		const chances = obstacleChances(level, spec, speed, timing);
		jumps += chances.length;
		sum += chances.reduce((s, c) => s + c.chance, 0);
		clean += chances.reduce((p, c) => p * c.chance, 1);
		for (const c of chances) if (!worst || c.chance < worst.chance) worst = c;
	}
	return {
		persona: personaName(spec),
		speed,
		levels: levels.length,
		jumps,
		meanClearRate: jumps === 0 ? 1 : sum / jumps,
		cleanLevelRate: levels.length === 0 ? 1 : clean / levels.length,
		hardest: worst ? `Level ${worst.level}, obstacle ${worst.index + 1} (${worst.kind}): ${Math.round(worst.chance * 100)}% on the first try. The take-off window is ${Math.round(worst.windowMs)} ms.` : null,
		hardestChance: worst?.chance ?? null
	};
}
/** Every persona at every speed. */
function personaReport(levels, specs, speeds = [
	"slow",
	"medium",
	"fast"
], timing = DEFAULT_TIMING) {
	return specs.flatMap((spec) => speeds.map((speed) => simulatePersona(levels, spec, speed, timing)));
}
// ../../skeleton/src/reviewer/index.ts
var DEFAULT_REVIEWERS = [
	{ kind: "perfect" },
	{
		kind: "noisy",
		sigmaMs: 150
	},
	{ kind: "audio-only" },
	{ kind: "deaf" }
];
var ORDINAL = [
	"first",
	"second",
	"third"
];
var pct$2 = (n) => Math.round(n * 100);
function reviewerName(spec) {
	return spec.kind === "deaf" ? "deaf player (sight only)" : personaName(spec);
}
var SPEED_ORDER = [...SPEEDS$2];
/** The nearest slower speed at which this player clears a jump often enough, if there is one. */
function slowerSpeedThatWorks(chanceAt, from, min) {
	for (let i = SPEED_ORDER.indexOf(from) - 1; i >= 0; i--) {
		const speed = SPEED_ORDER[i];
		const chance = chanceAt(speed);
		if (chance >= min) return {
			to: speed,
			chance
		};
	}
	return null;
}
/** Does every beep and every fall reason reach this sense? */
function perceptionFindings(kit, level, spec, sense) {
	const persona = reviewerName(spec);
	const profile = {
		...kit.newProfile(),
		picture: sense === "sight"
	};
	const findings = [];
	let obstacle = 0;
	for (const event of kit.levelEvents(level)) {
		if (event.type !== EVENT_TYPES.beat) continue;
		const beat = event.data?.beat;
		if (typeof beat !== "number" || beat > 3) continue;
		if (beat === 1) obstacle += 1;
		if (!kit.render(event, profile).some((c) => c.senses.includes(sense))) {
			const o = level.obstacles[obstacle - 1];
			findings.push({
				persona,
				level: level.seed,
				obstacle,
				object: o?.kind ?? null,
				severity: "blocks",
				cause: `${persona}, level ${level.seed}, obstacle ${obstacle} (${o?.kind ?? "object"}): the ${ORDINAL[beat - 1]} beep reaches nothing they can ${sense === "hearing" ? "hear" : "see"}. Give it ${sense === "hearing" ? "a sound or a spoken line" : "a caption or a marker"}.`,
				repair: {
					change: "none",
					note: "This is a gap in the game, not in the player’s settings, so no setting fixes it."
				}
			});
		}
	}
	for (const reason of ["early", "late"]) {
		const event = {
			type: EVENT_TYPES.fallReason,
			at: 0,
			data: { reason }
		};
		if (!kit.render(event, profile).some((c) => c.senses.includes(sense))) findings.push({
			persona,
			level: level.seed,
			obstacle: null,
			object: null,
			severity: "blocks",
			cause: `${persona}: when they fall because they pressed ${reason}, nothing tells them by ${sense === "hearing" ? "sound" : "sight"}.`,
			repair: {
				change: "none",
				note: "Give the fall reason a spoken line or a caption."
			}
		});
	}
	return findings;
}
function timingFindings(kit, level, spec, speed, min) {
	const persona = reviewerName(spec);
	const here = obstacleChances(level, spec, speed, kit.timing);
	const out = [];
	for (const c of here) {
		if (c.chance >= min) continue;
		const fix = slowerSpeedThatWorks((s) => obstacleChances(level, spec, s, kit.timing).find((x) => x.index === c.index)?.chance ?? 0, speed, min);
		out.push({
			persona,
			level: level.seed,
			obstacle: c.index + 1,
			object: c.kind,
			severity: c.chance === 0 ? "blocks" : "hard",
			cause: `${persona}, level ${level.seed}, obstacle ${c.index + 1} (${c.kind}): clears it first time ${pct$2(c.chance)}% of the time at ${speed}. The take-off window is ${Math.round(c.windowMs)} ms.`,
			repair: fix ? {
				change: "speed",
				to: fix.to,
				effect: `Offer ${fix.to} to this player: the chance rises from ${pct$2(c.chance)}% to ${pct$2(fix.chance)}%.`
			} : {
				change: "none",
				note: "No speed setting fixes this. It needs a design change to the obstacle, and a wider window would change the level for everyone, so it is not offered as a repair."
			}
		});
	}
	return out;
}
/** Run the reviewer personas over one level. */
function reviewLevel(kit, level, options = {}) {
	const speed = options.speed ?? kit.newProfile().speed;
	const min = options.minClearRate ?? .75;
	const findings = [];
	for (const spec of options.personas ?? DEFAULT_REVIEWERS) if (spec.kind === "deaf") findings.push(...perceptionFindings(kit, level, spec, "sight"));
	else {
		findings.push(...timingFindings(kit, level, spec, speed, min));
		if (spec.kind === "audio-only") findings.push(...perceptionFindings(kit, level, spec, "hearing"));
	}
	const passed = findings.length === 0;
	const first = findings[0];
	return {
		level: level.seed,
		speed,
		passed,
		findings,
		summary: passed ? `Level ${level.seed} at ${speed}: every reviewer can play it and perceive it.` : `Level ${level.seed} at ${speed}: ${findings.length} finding${findings.length === 1 ? "" : "s"}. First: ${first.cause}`
	};
}
/** Review many levels and gather the result. */
function reviewLevels(kit, levels, options = {}) {
	const reviews = levels.map((l) => reviewLevel(kit, l, options));
	const findings = reviews.flatMap((r) => r.findings);
	const clean = reviews.filter((r) => r.passed).length;
	return {
		reviewed: reviews.length,
		clean,
		findings,
		summary: `${clean} of ${reviews.length} levels have no findings.${findings[0] ? ` First: ${findings[0].cause}` : ""}`
	};
}
// ../../skeleton/src/report/index.ts
/** Take the worst result for each property across many runs: it passes only if it passed every time. */
function mergeProof(runs) {
	const merged = /* @__PURE__ */ new Map();
	for (const run of runs) for (const r of run) {
		const seen = merged.get(r.id);
		merged.set(r.id, {
			id: r.id,
			name: r.name,
			pass: (seen?.pass ?? true) && r.pass
		});
	}
	return [...merged.values()].sort((a, b) => a.id - b.id);
}
/** The ways to play from simple-and-voices, for the report: what each does, the proof behind it, and its limits. */
var WAYS_TO_PLAY = [
	{
		name: "Keep it simple",
		does: "Asks one thing at a time: no two decisions within 2.5 seconds at the chosen speed, easier numbers that adapt, plain words and quieter music.",
		not: "It does not change the game for players who leave it off, and nobody with a learning disability has tried it yet.",
		proof: 24
	},
	{
		name: "Character voices",
		does: "Each speaker has a name in the captions, its own pitch and pace, and a short sound before each line, placed left or right.",
		not: "The browser voice itself cannot be placed or filtered; only the short sound is placed.",
		proof: 25
	},
	{
		name: "Voice speed",
		does: "The voice from half speed to twice as fast, with every wait on words worked out at that speed.",
		not: "Below normal speed, words that must fit a countdown (a gate’s numbers, a boss’s warning) stay a little quicker, and a run takes longer.",
		proof: 26
	},
	{
		name: "Say that again, and where am I",
		does: "Two lines a player can ask for at any time, in menus and in play, written and spoken.",
		not: "In Ghastly Moves they are not offered inside a countdown; R and W work at any time."
	},
	{
		name: "Plain words",
		does: "With Keep it simple on, the lines are short sentences with no idioms.",
		not: "The plain words were written by the authors and have not been checked with readers."
	},
	{
		name: "Gentle scares",
		does: "Frights are softer and duller, a full-screen change arrives slowly, and no sound rises more than 12 dB within 200 ms.",
		not: "It does not remove what a scare tells you: the words and captions stay. The browser voice is not limited, as it cannot be routed through the sound player.",
		proof: 27
	}
];
var TIMING_IDS = [
	1,
	2,
	3,
	4,
	5,
	6
];
var NAVIGATION_IDS = [
	201,
	202,
	203,
	204,
	205,
	206
];
function accessibilityReport(facts) {
	const on = (c) => facts.channels.includes(c);
	const byId = new Map(facts.proof.map((p) => [p.id, p]));
	const failing = facts.proof.filter((p) => !p.pass);
	const input = {
		keyboard: true,
		pointer: true,
		touch: true,
		gamepad: true,
		...facts.input
	};
	const failingAmong = (ids) => failing.find((p) => ids.includes(p.id));
	const timing = TIMING_IDS.some((id) => byId.has(id));
	const navigation = NAVIGATION_IDS.some((id) => byId.has(id));
	const finishableFailure = failingAmong([...TIMING_IDS, ...NAVIGATION_IDS]);
	const finishable = (timing || navigation) && !finishableFailure;
	const finishableWhy = finishable ? `${[timing ? "the timing proof (1 to 6)" : "", navigation ? byId.has(205) ? "the house proof, ritual included (201 to 206)" : "the house proof (201 to 204)" : ""].filter(Boolean).join(" and ")} passes, so it can be finished with one switch` : finishableFailure ? `proof property ${finishableFailure.id}${finishableFailure.name ? ` (${finishableFailure.name})` : ""} is failing` : "no finishability proof was given";
	const cuesFailure = failingAmong([13]);
	const sensesFailure = failingAmong([8]);
	const entries = [];
	const add = (tag, status, note) => void entries.push({
		tag,
		status,
		note
	});
	add("Multiple Volume Controls", on("sound") || on("speech") ? "check" : "no", on("sound") || on("speech") ? "Separate volumes exist for beeps and effects, for speech and for music. Wind and room tone share the music volume, so confirm that meets the tag’s separate ambient control." : "There is no sound or speech channel.");
	add("Mono Sound", on("sound") ? "supported" : "no", on("sound") ? "A mono option centres every sound." : "The sound channel is off.");
	add("Stereo Sound", !on("sound") ? "no" : !facts.spatialEvents ? "no" : cuesFailure ? "no" : "supported", !on("sound") ? "The sound channel is off." : !facts.spatialEvents ? "No important cue depends on where it comes from, so the tag does not apply." : cuesFailure ? "Proof property 13 (cues audible over the music) is failing." : "Placed sounds are panned left and right, and made quieter and duller with distance.");
	add("Surround Sound", !on("sound") ? "no" : !facts.directionalSound ? "no" : cuesFailure ? "no" : "supported", !on("sound") ? "The sound channel is off." : !facts.directionalSound ? "No cue is placed in every direction, so there is nothing a surround mix adds." : cuesFailure ? "Proof property 13 (cues audible over the music) is failing." : "Cues carry a direction all the way round, ahead and behind included, played with a 3D head-related panner where the browser has one.");
	add("Narrated Menus", on("speech") && facts.narratesMenus && !sensesFailure ? "supported" : "no", !on("speech") ? "The speech channel is off." : !facts.narratesMenus ? "The game’s menus are not spoken." : sensesFailure ? "Proof property 8 (every event reaches two senses) is failing." : "Menus and options are spoken, and every spoken line is also written to a live text region for screen readers. The voice can be turned off to avoid double speech.");
	add("Difficulty Levels", "no", "Speed changes the timing only. The tag asks for changes such as enemy health, damage or lives, which this kit does not offer.");
	add("Save Anytime", "no", "Not claimed. Progress is saved at the end of a stage, not at any moment.");
	add("Basic Input Remapping", "no", "Any key, click, tap or gamepad button is the switch, so there is nothing to remap. The tag asks for a remapping option, so it is not claimed.");
	add("Full Input Remapping", "no", "Not claimed, for the same reason as basic remapping.");
	add("Stick Inversion", "no", "Does not apply: there are no sticks to invert.");
	add("Playable without Button Holds", finishable ? "supported" : "no", finishable ? `Key repeat is ignored and no hold is ever needed; ${finishableWhy}.` : `Not claimed: ${finishableWhy}.`);
	add("Playable without Rapid Button Presses", finishable ? "supported" : "no", finishable ? `One press at a time with time between, and nothing to mash; ${finishableWhy}.` : `Not claimed: ${finishableWhy}.`);
	add("Playable with Keyboard Only", finishable && input.keyboard ? "supported" : "no", finishable && input.keyboard ? `Any key is the switch, and the menus are ordinary controls; ${finishableWhy}.` : `Not claimed: ${finishable ? "keyboard input is off" : finishableWhy}.`);
	add("Playable with Mouse Only", finishable && input.pointer ? "check" : "no", finishable && input.pointer ? "A click anywhere is the switch, but Escape (back to the menu) is a key. Confirm the whole game can be played with the mouse alone." : `Not claimed: ${finishable ? "pointer input is off" : finishableWhy}.`);
	add("Playable with Buttons Only", "no", "A gamepad button works as the switch during play, but the settings menus need a pointer or keyboard, so it is not claimed.");
	add("Playable with Touch Only", finishable && input.touch ? "check" : "no", finishable && input.touch ? "A tap anywhere is the switch, but Escape (back to the menu) is a key. Confirm the whole game can be played by touch alone." : `Not claimed: ${finishable ? "touch input is off" : finishableWhy}.`);
	add("Playable without Motion Controls", facts.usesMotionControls ? "no" : "supported", facts.usesMotionControls ? "The game uses motion controls." : "The game uses no motion controls.");
	add("Playable without Touch Controls", finishable && input.keyboard ? "supported" : "no", finishable && input.keyboard ? `It can be played with the keyboard, so touch is not needed; ${finishableWhy}.` : `Not claimed: ${finishable ? "keyboard input is off" : finishableWhy}.`);
	add("Chat Speech-to-Text & Text-to-Speech", "no", "Does not apply: there is no chat.");
	add("Clear Text", "check", "The font is Atkinson Hyperlegible with sans-serif fallbacks, and the themes meet 4.5:1 contrast. Confirm the default text height meets the tag (26 px at 1080p).");
	add("Large Text", "check", "A text size setting scales the text. Confirm it reaches the size the tag asks for.");
	add("Large & Clear Subtitles", on("captions") ? "check" : "no", on("captions") ? "Every spoken line is also written as a caption, with a size setting. The tag covers spoken dialogue and asks for an adjustable background and no overlap with the game; confirm both." : "The captions channel is off.");
	add("Color Alternatives", "check", "Information is carried by words and shapes as well as colour, and there is a colour-blind palette. Confirm no meaning rests on colour alone.");
	add("Camera Comfort", facts.cameraMotion ? "check" : "supported", facts.cameraMotion ? "The view has a moving camera. A reduced-motion setting cuts the glide and the head bob. Confirm it meets the tag." : "The game has a fixed camera and no camera control.");
	const supported = entries.filter((e) => e.status === "supported");
	const check = entries.filter((e) => e.status === "check");
	const notClaimed = entries.filter((e) => e.status === "no");
	const game = facts.game ?? "This game";
	const names = (list) => list.map((e) => e.tag).join(", ");
	const statement = `${game} supports these ESA Accessible Games Initiative tags: ${supported.length ? names(supported) : "none yet"}.` + (check.length ? ` It provides, but a person must confirm against the tag\u2019s criteria: ${names(check)}.` : "") + " This lists supported features. It is not a claim that the game is accessible to everyone, and it does not replace testing with disabled players.";
	const row = (e) => `| ${e.tag} | ${e.note.replace(/\|/g, "/")} |`;
	const table = (title, intro, list) => list.length ? `## ${title}\n\n${intro}\n\n| Tag | Why |\n|---|---|\n${list.map(row).join("\n")}\n` : `## ${title}\n\nNone.\n`;
	const proofLines = facts.proof.map((p) => `- ${p.pass ? "Pass" : "**FAIL**"}: ${p.id}${p.name ? ` ${p.name}` : ""}`);
	const ways = WAYS_TO_PLAY.filter((w) => w.proof === void 0 || byId.has(w.proof)).map((w) => {
		const p = w.proof === void 0 ? void 0 : byId.get(w.proof);
		const state = p === void 0 ? "" : p.pass ? ` Proof ${p.id} passes.` : ` **Proof ${p.id} is failing.**`;
		return `| ${w.name} | ${w.does}${state} | ${w.not} |`;
	});
	const waysSection = facts.proof.some((p) => p.id >= 24 && p.id <= 27) ? [
		"## Ways to play, and their limits",
		"",
		"| Feature | What it does | What it does not do |",
		"|---|---|---|",
		...ways,
		""
	].join("\n") : "";
	return {
		game,
		supported,
		check,
		notClaimed,
		statement,
		markdown: [
			`# Accessibility features: ${game}`,
			"",
			statement,
			"",
			table("Supported", "The kit guarantees these, and the proof properties behind them pass.", supported),
			table("Provided, to confirm", "The feature exists. The tag has criteria a person must check.", check),
			table("Not claimed", "Not built, not applicable, or a proof is failing.", notClaimed),
			...waysSection ? [waysSection] : [],
			"## Proof properties behind this list",
			"",
			proofLines.length ? proofLines.join("\n") : "No proof results were given, so no input tag is claimed.",
			"",
			"*Made from the kit’s guarantees, never by hand. Tags are the 24 of the ESA Accessible Games Initiative (2025).*",
			""
		].join("\n"),
		proof: [...facts.proof]
	};
}
/** Facts from a kit: its channels, and whether it places events in space or speaks its menu. Add what only the game knows. */
function factsFromKit(kit, proof, extras = {}) {
	const types = kit.events.list();
	return {
		channels: kit.channels.map((c) => c.id),
		proof,
		spatialEvents: types.some((t) => kit.events.presentation(t)?.spatial === true),
		narratesMenus: types.includes("menu") || types.includes("story-menu"),
		...extras
	};
}
// ../../skeleton/src/scale/index.ts
/** Most new spoken lines a player is given in any few seconds, by default. */
var DEFAULT_SPEECH_PACE = {
	lines: 3,
	seconds: 4
};
/**
* Property 18, speech a player can follow (Requirement 25.6): in any `seconds` of real time, no more
* than `lines` new spoken lines. Pass everything a stretch of play renders (a simulated flood of events
* is a good test), under the profile you care about, and the speed rate.
*/
function speechPace(commands, rate, pace = DEFAULT_SPEECH_PACE, label = "Game") {
	const times = commands.filter((c) => c.channel === "speech").map((c) => c.at / rate).sort((a, b) => a - b);
	const problems = [];
	for (let i = 0, j = 0; i < times.length; i++) {
		while (times[i] - times[j] >= pace.seconds) j++;
		const count = i - j + 1;
		if (count > pace.lines) {
			problems.push(`${label}: ${count} spoken lines within ${pace.seconds} seconds, from ${times[j].toFixed(1)} s. A player can follow about ${pace.lines}. Give the extra events a lower priority, or combine them.`);
			j = i;
		}
	}
	return proofResult(18, "Speech a player can follow", problems);
}
// ../../skeleton/src/menu/index.ts
var DWELLS = [
	1500,
	2200,
	3e3,
	4500,
	6500
];
var near = (a, b) => Math.abs(a - b) < 1e-6;
[
	"slow",
	"medium",
	"fast"
].map((s) => ({
	label: s.charAt(0).toUpperCase() + s.slice(1),
	patch: { speed: s },
	is: (p) => p.speed === s
})), DWELLS.map((ms) => ({
	label: `${ms / 1e3} seconds`,
	patch: { dwellMs: ms },
	is: (p) => p.dwellMs === ms
})), [
	1,
	1.5,
	2
].map((n) => ({
	label: n === 1 ? "Normal" : n === 1.5 ? "Large" : "Largest",
	patch: { textScale: n },
	is: (p) => near(p.textScale, n)
})), [
	0,
	1e3,
	2e3,
	3e3
].map((ms) => ({
	label: ms === 0 ? "Off" : `${ms / 1e3} ${ms === 1e3 ? "second" : "seconds"} early`,
	patch: { coachLeadMs: ms },
	is: (p) => p.coachLeadMs === ms
})), VOICE_SPEEDS.map((v) => ({
	label: {
		.5: "Half speed. Countdown words stay quicker",
		.75: "Three quarters. Countdown words stay quicker",
		1: "Normal",
		1.25: "A quarter faster",
		1.5: "One and a half times",
		2: "Twice as fast"
	}[v] ?? `${v} times`,
	patch: { voiceSpeed: v },
	is: (p) => near(p.voiceSpeed, v)
}));
// src/game.ts
/** A bad argument, in words a person can fix. */
var ArgumentError = class extends Error {};
function numberArg(value, name, opts = {}) {
	if (typeof value !== "number" || !Number.isFinite(value)) throw new ArgumentError(`'${name}' must be a number.`);
	if (opts.integer && !Number.isInteger(value)) throw new ArgumentError(`'${name}' must be a whole number.`);
	if (opts.min !== void 0 && value < opts.min) throw new ArgumentError(`'${name}' must be at least ${opts.min}.`);
	if (opts.max !== void 0 && value > opts.max) throw new ArgumentError(`'${name}' must be at most ${opts.max}.`);
	return value;
}
var isSquare = (v) => v >= 1 && Number.isInteger(Math.sqrt(v));
var smallest = (v) => {
	for (let f = 2; f * f <= v; f++) if (v % f === 0) return f;
	return v;
};
var isPrime = (v) => v >= 2 && smallest(v) === v;
function lessonFrom(config) {
	const [lo, hi] = config.values;
	const values = [numberArg(lo, "lesson.values[0]", { integer: true }), numberArg(hi, "lesson.values[1]", { integer: true })];
	const words = (config.tables ?? []).join(" or ");
	switch (config.rule) {
		case "multiples": {
			const tables = config.tables ?? [];
			if (tables.length === 0 || tables.some((n) => !Number.isInteger(n) || n < 2)) throw new ArgumentError("A 'multiples' lesson needs 'tables', whole numbers from 2 up.");
			return {
				title: `Multiples of ${words}`,
				prompt: `Jump on every multiple of ${words}.`,
				values,
				isTarget: (v) => tables.some((n) => v % n === 0)
			};
		}
		case "even": return {
			title: "Even numbers",
			prompt: "Jump on every even number.",
			values,
			isTarget: (v) => v % 2 === 0
		};
		case "odd": return {
			title: "Odd numbers",
			prompt: "Jump on every odd number.",
			values,
			isTarget: (v) => v % 2 !== 0
		};
		case "square": return {
			title: "Square numbers",
			prompt: "Jump on every square number.",
			values,
			isTarget: isSquare
		};
		case "prime": return {
			title: "Prime numbers",
			prompt: "Jump on every prime number.",
			values,
			isTarget: isPrime
		};
		default: throw new ArgumentError("lesson.rule must be one of 'multiples', 'even', 'odd', 'square' or 'prime'.");
	}
}
/** Build the kit for a game, refusing anything that cannot work in plain words. */
function buildKit(game = {}) {
	const obstacles = game.obstacles ?? [{
		name: "grave",
		width: [.16, .3]
	}, {
		name: "fence",
		width: [.12, .24]
	}];
	if (!Array.isArray(obstacles) || obstacles.length === 0) throw new ArgumentError("'obstacles' needs at least one obstacle.");
	if (obstacles.length > 20) throw new ArgumentError("'obstacles' can have at most 20 kinds.");
	const timing = game.timing ? {
		...game.timing,
		...game.timing.gap ? { gap: [game.timing.gap[0], game.timing.gap[1]] } : {}
	} : void 0;
	let kit;
	try {
		kit = createKit({
			...timing ? { timing } : {},
			...game.floorsMs ? { floorsMs: game.floorsMs } : {},
			...game.omitChannels ? { channels: { omit: game.omitChannels } } : {},
			...game.lesson ? { lesson: lessonFrom(game.lesson) } : {}
		});
		for (const o of obstacles) {
			if (typeof o.name !== "string" || o.name.trim() === "") throw new ArgumentError("Every obstacle needs a name.");
			if (!Array.isArray(o.width) || o.width.length !== 2) throw new ArgumentError(`Obstacle '${o.name}' needs width as [min, max] in running seconds.`);
			kit.defineObstacle(o.name, { width: [numberArg(o.width[0], `${o.name}.width[0]`, { min: .01 }), numberArg(o.width[1], `${o.name}.width[1]`, { min: .01 })] });
		}
	} catch (error) {
		if (error instanceof ArgumentError) throw error;
		throw new ArgumentError(error instanceof Error ? error.message : String(error));
	}
	return kit;
}
// ../../skeleton/src/advisor/brief.ts
var GENRES = [
	"runner",
	"rhythm",
	"platformer",
	"quiz",
	"maze",
	"puzzle",
	"shooter",
	"racing",
	"card",
	"story",
	"other"
];
var THEMES = [
	"haunted",
	"space",
	"forest",
	"underwater",
	"neutral"
];
/** Words that point to a genre, so "endless runner" or "dungeon crawler" still land somewhere useful. */
var GENRE_WORDS = {
	runner: /run(ner)?|endless|dash/,
	rhythm: /rhythm|music|beat|dance/,
	platformer: /platform|jump and run|metroidvania/,
	quiz: /quiz|trivia|lesson|educat|maths?|spelling/,
	maze: /maze|escape|dungeon|explor|crawler|labyrinth/,
	puzzle: /puzzle|match|logic|sokoban/,
	shooter: /shoot|fps|bullet|arena/,
	racing: /rac(e|ing)|kart|driv/,
	card: /card|deck|board game|solitaire/,
	story: /story|narrative|visual novel|adventure|text/
};
var THEME_WORDS = {
	haunted: /haunt|ghost|spook|horror|halloween|grave|crypt|witch|vampire/,
	space: /space|sci-?fi|star|planet|robot|alien|galax/,
	forest: /forest|wood|nature|garden|jungle|meadow|fairy/,
	underwater: /under ?water|ocean|sea|reef|fish|submarine|aquatic/
};
var field = (lines, name) => {
	const re = new RegExp(`^\\s*${name}\\s*:\\s*(.*)$`, "i");
	for (const line of lines) {
		const m = re.exec(line);
		if (m) return m[1].replace(/\([^)]*\)/g, "").trim();
	}
};
var BriefError = class extends Error {
	constructor(message) {
		super(message);
		this.name = "BriefError";
	}
};
/** Read a brief. Throws BriefError, in plain words, with a line to copy, if it cannot. */
function parseBrief(text) {
	const lines = text.split(/\r?\n/);
	const name = field(lines, "Name");
	if (!name) throw new BriefError("The brief needs a name. Add a line like:  Name: My Game");
	const rawGenre = (field(lines, "Genre") ?? "").toLowerCase();
	const rawTheme = (field(lines, "Theme") ?? "").toLowerCase();
	const genre = GENRES.includes(rawGenre) ? rawGenre : Object.entries(GENRE_WORDS).find(([, re]) => re.test(rawGenre))?.[0] ?? "other";
	const theme = THEMES.includes(rawTheme) ? rawTheme : Object.entries(THEME_WORDS).find(([, re]) => re.test(rawTheme))?.[0] ?? "neutral";
	const features = [];
	let inFeatures = false;
	for (const line of lines) {
		if (/^\s*features\s*:/i.test(line)) {
			inFeatures = true;
			const inline = line.split(":").slice(1).join(":").trim();
			if (inline) features.push(...inline.split(/[,;]/).map((f) => f.trim()).filter(Boolean));
			continue;
		}
		if (inFeatures) {
			const item = /^\s*[-*]\s+(.*)$/.exec(line);
			if (item) features.push(item[1].trim());
			else if (/^\s*\w[\w ]*:/.test(line)) inFeatures = false;
		}
	}
	return {
		name,
		genre,
		...rawGenre && genre === "other" && rawGenre !== "other" ? { genreAsWritten: rawGenre } : {},
		theme,
		...rawTheme && theme === "neutral" && rawTheme !== "neutral" ? { themeAsWritten: rawTheme } : {},
		controls: field(lines, "Controls") ?? "",
		engine: field(lines, "Engine") ?? "browser",
		players: field(lines, "Players") ?? "",
		features
	};
}
// ../../skeleton/src/advisor/guidelines.ts
var gag = (title, level, area, url) => ({
	source: "Game Accessibility Guidelines",
	title,
	level,
	area,
	url
});
var xbox = (n, title) => ({
	source: "Xbox Accessibility Guidelines",
	title,
	url: `https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/${n}`
});
var wcag = (title, url) => ({
	source: "WCAG 2.2",
	title,
	url
});
var GAG = {
	simpleControls: gag("Ensure controls are as simple as possible, or provide a simpler alternative", "basic", "motor", "https://gameaccessibilityguidelines.com/ensure-controls-are-as-simple-as-possible-or-provide-a-simpler-alternative/"),
	switchControls: gag("Provide very simple control schemes that are compatible with assistive technology devices, such as switch or eye tracking", "advanced", "motor", "https://gameaccessibilityguidelines.com/provide-very-simple-control-schemes-that-are-compatible-with-assistive-technology-devices-such-as-switch-or-eye-tracking/"),
	remap: gag("Allow controls to be remapped / reconfigured", "basic", "motor", "https://gameaccessibilityguidelines.com/allow-controls-to-be-remapped-reconfigured/"),
	noHolds: gag("Avoid / provide alternatives to requiring buttons to be held down", "intermediate", "motor", "https://gameaccessibilityguidelines.com/avoid-provide-alternatives-to-requiring-buttons-to-be-held-down/"),
	noRepeats: gag("Avoid repeated inputs (button-mashing/quick time events)", "intermediate", "motor", "https://gameaccessibilityguidelines.com/avoid-repeated-inputs-button-mashing-quick-time-events/"),
	preciseTiming: gag("Do not make precise timing essential to gameplay – offer alternatives, actions that can be carried out while paused, or a skip mechanism", "advanced", "motor", "https://gameaccessibilityguidelines.com/do-not-make-precise-timing-essential-to-gameplay-offer-alternatives-actions-that-can-be-carried-out-while-paused-or-a-skip-mechanism/"),
	gameSpeed: gag("Include an option to adjust the game speed", "basic", "motor", "https://gameaccessibilityguidelines.com/include-an-option-to-adjust-the-game-speed/"),
	assistModes: gag("Include assist modes such as auto-aim and assisted steering", "intermediate", "general", "https://gameaccessibilityguidelines.com/include-assist-modes-such-as-auto-aim-and-assisted-steering/"),
	distinctSounds: gag("Ensure sound / music choices for each key objects / events are distinct from each other", "intermediate", "vision", "https://gameaccessibilityguidelines.com/ensure-sound-music-choices-for-each-key-objects-events-are-distinct-from-each-other/"),
	distinctDesign: gag("Use distinct sound / music design for all objects and events", "advanced", "vision", "https://gameaccessibilityguidelines.com/use-distinct-sound-music-design-for-all-objects-and-events/"),
	surround: gag("Use surround sound", "intermediate", "vision", "https://gameaccessibilityguidelines.com/use-surround-sound/"),
	volume: gag("Provide separate volume controls or mutes for effects, speech and background / music", "basic", "hearing", "https://gameaccessibilityguidelines.com/provide-separate-volume-controls-or-mutes-for-effects-speech-and-background-music/"),
	quietSpeech: gag("Keep background noise to minimum during speech", "intermediate", "hearing", "https://gameaccessibilityguidelines.com/keep-background-noise-to-minimum-during-speech/"),
	monoToggle: gag("Provide a stereo/mono toggle", "intermediate", "hearing", "https://gameaccessibilityguidelines.com/provide-a-stereo-mono-toggle/"),
	screenReader: gag("Ensure screen reader support, including menus & installers", "advanced", "vision", "https://gameaccessibilityguidelines.com/ensure-screenreader-support-including-menus-installers/"),
	captionsBackground: gag("Provide captions or visuals for significant background sounds", "intermediate", "hearing", "https://gameaccessibilityguidelines.com/provide-captions-or-visuals-for-significant-background-sounds/"),
	noSoundAlone: gag("Ensure no essential information is conveyed by sounds alone", "basic", "hearing", "https://gameaccessibilityguidelines.com/ensure-no-essential-information-is-conveyed-by-sounds-alone/"),
	supplementaryInfo: gag("Ensure that all important supplementary information (eg. the direction you are being shot from) conveyed by audio is replicated in text / visuals", "intermediate", "hearing", "https://gameaccessibilityguidelines.com/ensure-that-all-important-supplementary-information-eg-the-direction-you-are-being-shot-from-conveyed-by-audio-is-replicated-in-text-visuals/"),
	whoSpeaking: gag("Provide a visual indication of who is currently speaking", "intermediate", "hearing", "https://gameaccessibilityguidelines.com/provide-a-visual-indication-of-who-is-currently-speaking/"),
	highContrast: gag("Provide high contrast between text/UI and background", "basic", "vision", "https://gameaccessibilityguidelines.com/provide-high-contrast-between-text-ui-and-background/"),
	fixedColour: gag("Ensure no essential information is conveyed by a fixed colour alone", "basic", "vision", "https://gameaccessibilityguidelines.com/ensure-no-essential-information-is-conveyed-by-a-fixed-colour-alone/"),
	fontSize: gag("Allow the font size to be adjusted", "advanced", "vision", "https://gameaccessibilityguidelines.com/allow-the-font-size-to-be-adjusted/"),
	flicker: gag("Avoid flickering images and repetitive patterns", "basic", "cognitive", "https://gameaccessibilityguidelines.com/avoid-flickering-images-and-repetitive-patterns/"),
	backgroundMovement: gag("Provide an option to turn off / hide background movement", "intermediate", "cognitive", "https://gameaccessibilityguidelines.com/provide-an-option-to-turn-off-hide-background-movement/"),
	practice: gag("Include a means of practicing without failure, such as a practice level or sandbox mode", "intermediate", "cognitive", "https://gameaccessibilityguidelines.com/include-a-means-of-practicing-without-failure-such-as-a-practice-level-or-sandbox-mode/"),
	contextHelp: gag("Include contextual in-game help / guidance / tips", "intermediate", "cognitive", "https://gameaccessibilityguidelines.com/include-contextual-in-game-helpguidancetips/"),
	objectives: gag("Indicate / allow reminder of current objectives during gameplay", "intermediate", "cognitive", "https://gameaccessibilityguidelines.com/indicate-allow-reminder-of-current-objectives-during-gameplay/"),
	controlsReminder: gag("Indicate / allow reminder of controls during gameplay", "intermediate", "cognitive", "https://gameaccessibilityguidelines.com/indicate-allow-reminder-of-controls-during-gameplay/"),
	progressSummaries: gag("If using a long overarching narrative, provide summaries of progress", "intermediate", "cognitive", "https://gameaccessibilityguidelines.com/if-using-a-long-overarching-narrative-provide-summaries-of-progress/"),
	playtest: gag("Include some people with impairments amongst play-testing participants", "intermediate", "general", "https://gameaccessibilityguidelines.com/include-some-people-with-impairments-amongst-play-testing-participants/"),
	autosave: gag("Provide an autosave feature", "intermediate", "general", "https://gameaccessibilityguidelines.com/provide-an-autosave-feature/"),
	manualSave: gag("Provide a manual save feature", "intermediate", "general", "https://gameaccessibilityguidelines.com/provide-a-manual-save-feature/"),
	accessDetails: gag("Provide details of accessibility features in-game", "basic", "general", "https://gameaccessibilityguidelines.com/provide-details-of-accessibility-features-in-game/"),
	settingsSaved: gag("Ensure that all settings are saved/remembered", "basic", "general", "https://gameaccessibilityguidelines.com/ensure-that-all-settings-are-saved-remembered/"),
	startNoMenus: gag("Allow the game to be started without the need to navigate through multiple levels of menus", "basic", "cognitive", "https://gameaccessibilityguidelines.com/allow-the-game-to-be-started-without-the-need-to-navigate-through-multiple-levels-of-menus/"),
	replay: gag("Allow all narrative and instructions to be replayed", "advanced", "cognitive", "https://gameaccessibilityguidelines.com/allow-all-narrative-and-instructions-to-be-replayed/"),
	textOwnPace: gag("Allow players to progress through text prompts at their own pace", "basic", "cognitive", "https://gameaccessibilityguidelines.com/allow-players-to-progress-through-text-prompts-at-their-own-pace/"),
	noSudden: gag("Avoid any sudden unexpected movement or events", "advanced", "cognitive", "https://gameaccessibilityguidelines.com/avoid-any-sudden-unexpected-movement-or-events/"),
	noGore: gag("Provide an option to disable blood and gore", "advanced", "cognitive", "https://gameaccessibilityguidelines.com/provide-an-option-to-disable-blood-and-gore/"),
	simpleLanguage: gag("Use simple clear language", "basic", "cognitive", "https://gameaccessibilityguidelines.com/use-simple-clear-language/"),
	tutorials: gag("Include interactive tutorials", "basic", "cognitive", "https://gameaccessibilityguidelines.com/include-interactive-tutorials/"),
	textChat: gag("Support text chat as well as voice for multiplayer", "intermediate", "hearing", "https://gameaccessibilityguidelines.com/support-text-chat-as-well-as-voice-for-multiplayer/"),
	transcription: gag("Realtime text <-> speech transcription", "advanced", "general", "https://gameaccessibilityguidelines.com/realtime-text-speech-transcription/"),
	difficulty: gag("Offer a wide choice of difficulty levels", "basic", "general", "https://gameaccessibilityguidelines.com/offer-a-wide-choice-of-difficulty-levels/")
};
var XBOX = {
	textDisplay: xbox(101, "Text display"),
	contrast: xbox(102, "Contrast"),
	channels: xbox(103, "Additional channels for visual and audio cues"),
	captions: xbox(104, "Subtitles and captions"),
	audio: xbox(105, "Audio accessibility"),
	narration: xbox(106, "Screen narration"),
	input: xbox(107, "Input"),
	difficulty: xbox(108, "Game difficulty options"),
	objectives: xbox(109, "Objective clarity"),
	timeLimits: xbox(116, "Time limits"),
	motion: xbox(117, "Visual distractions and motion settings"),
	photosensitivity: xbox(118, "Photosensitivity"),
	communication: xbox(120, "Communication experiences"),
	mentalHealth: xbox(123, "Mental health best practices")
};
var WCAG = {
	flashes: wcag("2.3.1 Three Flashes or Below Threshold (Level A)", "https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html"),
	contrast: wcag("1.4.3 Contrast (Minimum) (Level AA)", "https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html"),
	graphics: wcag("1.4.11 Non-text Contrast (Level AA)", "https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html")
};
[
	...Object.values(GAG),
	...Object.values(XBOX),
	...Object.values(WCAG)
];
/** A reference as one line: title, level and area where it has them, and the link. */
function referenceLine(r) {
	const where = r.level ? ` (${r.level}, ${r.area})` : "";
	return `${r.source}: ${r.title}${where}, ${r.url}`;
}
// ../../skeleton/src/advisor/palette.ts
var PALETTE_ROLES = [
	"cueLow",
	"cueHigh",
	"step",
	"reward",
	"danger",
	"tick",
	"fall",
	"ambience"
];
var noise = (words, from, to, seconds, gain = .35) => ({
	words,
	hz: 0,
	wave: "sine",
	gain,
	shape: {
		noise: true,
		filterHz: from,
		filterTo: to,
		seconds
	}
});
var PALETTES = {
	haunted: {
		theme: "haunted",
		mood: "Old wood, bells and wind: a house that is not quite empty.",
		sounds: {
			cueLow: {
				words: "a low church bell",
				hz: 294,
				wave: "triangle"
			},
			cueHigh: {
				words: "a thin glass chime",
				hz: 587,
				wave: "sine"
			},
			step: noise("a creaking board", 700, 220, .1, .3),
			reward: {
				words: "a music-box ting",
				hz: 880,
				wave: "sine",
				gain: .7,
				shape: {
					hzTo: 1320,
					seconds: .5
				}
			},
			danger: {
				words: "a rising moan",
				hz: 165,
				wave: "triangle",
				gain: .55,
				shape: {
					hzTo: 220,
					filterHz: 1100,
					wobbleHz: 5,
					wobble: .07,
					seconds: 1.4
				}
			},
			tick: {
				words: "a candle tick",
				hz: 660,
				wave: "sine",
				gain: .3,
				shape: { seconds: .05 }
			},
			fall: {
				words: "a hollow thud",
				hz: 120,
				wave: "triangle",
				gain: .7,
				shape: {
					hzTo: 55,
					seconds: .4
				}
			},
			ambience: noise("wind through the rafters", 300, 900, 3, .2)
		}
	},
	space: {
		theme: "space",
		mood: "Clean electronic tones over an engine hum: a ship that talks to you.",
		sounds: {
			cueLow: {
				words: "a sonar ping",
				hz: 330,
				wave: "sine"
			},
			cueHigh: {
				words: "a bright console blip",
				hz: 660,
				wave: "square"
			},
			step: noise("a soft servo whirr", 2400, 1200, .08, .25),
			reward: {
				words: "a rising power-up chime",
				hz: 523,
				wave: "triangle",
				gain: .7,
				shape: {
					hzTo: 1047,
					seconds: .5
				}
			},
			danger: {
				words: "a falling alarm sweep",
				hz: 440,
				wave: "square",
				gain: .5,
				shape: {
					hzTo: 330,
					filterHz: 1800,
					seconds: 1
				}
			},
			tick: {
				words: "a console click",
				hz: 1200,
				wave: "square",
				gain: .2,
				shape: { seconds: .03 }
			},
			fall: {
				words: "a power-down whine",
				hz: 300,
				wave: "square",
				gain: .5,
				shape: {
					hzTo: 60,
					seconds: .5
				}
			},
			ambience: noise("the engine hum", 120, 200, 3, .2)
		}
	},
	forest: {
		theme: "forest",
		mood: "Wood, birds and leaves: warm and close.",
		sounds: {
			cueLow: {
				words: "a hollow wooden knock",
				hz: 294,
				wave: "triangle"
			},
			cueHigh: {
				words: "a bird call",
				hz: 784,
				wave: "sine",
				shape: {
					wobbleHz: 9,
					wobble: .03,
					seconds: .18
				}
			},
			step: noise("leaves underfoot", 2200, 800, .12, .28),
			reward: {
				words: "a woodwind trill",
				hz: 659,
				wave: "triangle",
				gain: .7,
				shape: {
					hzTo: 988,
					wobbleHz: 12,
					wobble: .02,
					seconds: .5
				}
			},
			danger: {
				words: "a low growl",
				hz: 110,
				wave: "square",
				gain: .45,
				shape: {
					hzTo: 90,
					filterHz: 500,
					wobbleHz: 14,
					wobble: .05,
					seconds: 1
				}
			},
			tick: {
				words: "a twig snap",
				hz: 0,
				wave: "sine",
				gain: .3,
				shape: {
					noise: true,
					filterHz: 4e3,
					filterTo: 2e3,
					seconds: .03
				}
			},
			fall: {
				words: "a soft thump on moss",
				hz: 100,
				wave: "sine",
				gain: .6,
				shape: {
					hzTo: 50,
					seconds: .35
				}
			},
			ambience: noise("leaves in the wind", 1500, 3e3, 3, .18)
		}
	},
	underwater: {
		theme: "underwater",
		mood: "Soft, round, muffled sounds: everything is far and slow.",
		sounds: {
			cueLow: {
				words: "a deep bell buoy",
				hz: 311,
				wave: "triangle"
			},
			cueHigh: {
				words: "a bubble pop",
				hz: 698,
				wave: "sine",
				shape: {
					hzTo: 900,
					seconds: .12
				}
			},
			step: noise("a slow swish of water", 600, 300, .25, .25),
			reward: {
				words: "a shimmer of light",
				hz: 1047,
				wave: "sine",
				gain: .6,
				shape: {
					hzTo: 1568,
					wobbleHz: 7,
					wobble: .02,
					seconds: .7
				}
			},
			danger: {
				words: "a low sonar warning",
				hz: 196,
				wave: "sine",
				gain: .6,
				shape: {
					hzTo: 147,
					filterHz: 700,
					seconds: 1.2
				}
			},
			tick: {
				words: "a tiny bubble",
				hz: 900,
				wave: "sine",
				gain: .25,
				shape: {
					hzTo: 1200,
					seconds: .05
				}
			},
			fall: {
				words: "a muffled bump",
				hz: 90,
				wave: "triangle",
				gain: .6,
				shape: {
					hzTo: 45,
					filterHz: 400,
					seconds: .45
				}
			},
			ambience: noise("the sea's hush", 250, 500, 3, .2)
		}
	},
	neutral: {
		theme: "neutral",
		mood: "Plain, clear tones: they fit anything and are easy to tell apart.",
		sounds: {
			cueLow: {
				words: "a low hum",
				hz: 294,
				wave: "triangle"
			},
			cueHigh: {
				words: "a high chime",
				hz: 587,
				wave: "sine"
			},
			step: noise("a soft tap", 1500, 800, .05, .25),
			reward: {
				words: "a rising chime",
				hz: 880,
				wave: "sine",
				gain: .7,
				shape: {
					hzTo: 1320,
					seconds: .4
				}
			},
			danger: {
				words: "a falling buzz",
				hz: 440,
				wave: "square",
				gain: .45,
				shape: {
					hzTo: 330,
					seconds: .8
				}
			},
			tick: {
				words: "a soft tick",
				hz: 660,
				wave: "sine",
				gain: .3,
				shape: { seconds: .05 }
			},
			fall: {
				words: "a low bonk",
				hz: 150,
				wave: "triangle",
				gain: .7,
				shape: {
					hzTo: 60,
					seconds: .35
				}
			},
			ambience: noise("a quiet wind", 350, 600, 3, .18)
		}
	}
};
/**
* Proof for a palette (Requirement A3.2): every role has words and a sound; the two cues differ in
* pitch (by at least three semitones) and in timbre; and both sit above the music.
*/
function paletteProof(p, musicCeilingHz = 264) {
	const problems = [];
	const label = `Palette '${p.theme}'`;
	for (const role of PALETTE_ROLES) {
		const s = p.sounds[role];
		if (!s || !s.words.trim()) problems.push(`${label}: the ${role} sound has no words to describe it.`);
		else if (!(s.hz > 0) && !s.shape?.noise) problems.push(`${label}: the ${role} sound (${s.words}) has no pitch and is not noise, so it would be silent.`);
	}
	const { cueLow: lo, cueHigh: hi } = p.sounds;
	if (lo && hi) {
		if (lo.wave === hi.wave) problems.push(`${label}: both cues are ${lo.wave} waves. Two cues must differ in timbre as well as pitch.`);
		const semis = Math.abs(12 * Math.log2(hi.hz / lo.hz));
		if (!(semis >= 3)) problems.push(`${label}: the cues (${lo.words}, ${hi.words}) are only ${semis.toFixed(1)} semitones apart. They need at least 3.`);
		for (const c of [lo, hi]) if (c.hz < musicCeilingHz) problems.push(`${label}: the cue "${c.words}" is ${c.hz} Hz, inside the music's range (up to ${Math.round(musicCeilingHz)} Hz).`);
	}
	return proofResult(301, "Palette fits and can be told apart", problems);
}
// ../../skeleton/src/advisor/suggestions.ts
var AREAS = [
	{
		id: "controls",
		title: "Controls"
	},
	{
		id: "sound",
		title: "Sound"
	},
	{
		id: "words",
		title: "Speech and text"
	},
	{
		id: "sight",
		title: "Sight"
	},
	{
		id: "difficulty",
		title: "Difficulty and failure"
	},
	{
		id: "menus",
		title: "Menus and setup"
	},
	{
		id: "story",
		title: "Story and dialogue"
	},
	{
		id: "features",
		title: "Your game's own features"
	}
];
var TIMED = [
	"runner",
	"rhythm",
	"platformer",
	"shooter",
	"racing"
];
var MARROW = [
	"runner",
	"rhythm",
	"quiz",
	"maze"
];
/** A feature in the brief mentions one of these words. */
var has = (c, re) => c.brief.features.some((f) => re.test(f.toLowerCase()));
var builtOr = (c, built, byHand) => c.marrow ? {
	kind: "built-in",
	detail: built
} : {
	kind: "by-hand",
	detail: byHand
};
var RULES = [
	{
		id: "one-switch",
		area: "controls",
		applies: () => true,
		title: () => "Every action, menus included, can be done with one switch",
		why: "Some players use a single button, a head switch or a sip-and-puff switch. If one press can do everything, they can play the whole game.",
		helps: "one-switch players, and anyone playing with one hand",
		guideline: GAG.switchControls,
		alsoSee: [GAG.simpleControls, XBOX.input],
		esa: [
			"Playable with Buttons Only",
			"Playable with Keyboard Only",
			"Playable with Mouse Only",
			"Playable with Touch Only"
		],
		how: (c) => builtOr(c, "Any key, click, tap or gamepad button is the switch, and menus are scanned (createGame, createMenuStack).", "Offer a one-button mode: scan through actions, and let one press choose the lit one.")
	},
	{
		id: "no-holds",
		area: "controls",
		applies: () => true,
		title: () => "Nothing needs holding, two buttons at once, or fast repeated presses",
		why: "Holding and mashing are hard or painful for many players, and they shut out switch users entirely.",
		helps: "players who tire quickly, and one-switch players",
		guideline: GAG.noHolds,
		alsoSee: [GAG.noRepeats, XBOX.input],
		esa: ["Playable without Button Holds", "Playable without Rapid Button Presses"],
		how: (c) => builtOr(c, "Proof property 10 checks it: one tap is one press, and key repeat adds none.", "Turn every hold into a toggle and every mash into one press.")
	},
	{
		id: "remap",
		area: "controls",
		applies: (c) => !c.marrow || /keyboard|controller|gamepad|buttons/.test(c.brief.controls.toLowerCase()),
		title: () => "Let players remap every control",
		why: "Players use what their bodies allow: a different key, a foot pedal, one side of a pad.",
		helps: "players with their own controllers or layouts",
		guideline: GAG.remap,
		alsoSee: [XBOX.input],
		esa: ["Basic Input Remapping", "Full Input Remapping"],
		how: () => ({
			kind: "by-hand",
			detail: "Keep a table of action to input in the player profile, with a screen to change it. (Marrow roadmap: full remapping.)"
		})
	},
	{
		id: "timing-help",
		area: "controls",
		applies: (c) => c.timed,
		title: () => "Timing help: a press anywhere in the countdown counts",
		why: "Pressing on an exact beat is hard when your hands are slow to answer. Timing help keeps the choice yours and takes the stopwatch away.",
		helps: "players who need more time to press",
		guideline: GAG.preciseTiming,
		alsoSee: [GAG.gameSpeed],
		esa: ["Difficulty Levels"],
		how: (c) => c.marrow ? {
			kind: "from-plan",
			builds: "assist",
			detail: "Timing help is offered in the menu, and turned on for new players if you choose."
		} : {
			kind: "by-hand",
			detail: "Widen or remove timing windows when the player asks, without changing the content."
		}
	},
	{
		id: "aim-help",
		area: "controls",
		applies: (c) => c.brief.genre === "shooter" || has(c, /aim|shoot|target/),
		title: () => "Aim help: lock on to the nearest target, and say where it is",
		why: "Fine aiming needs steady hands and sharp eyes. Lock-on keeps the action and drops the precision.",
		helps: "players who aim slowly, and players who play by sound",
		guideline: GAG.assistModes,
		alsoSee: [XBOX.input],
		esa: ["Difficulty Levels"],
		how: () => ({
			kind: "by-hand",
			detail: "Snap aim to the nearest target on one press; place its sound in space (Marrow events with spatial: true) and say its direction."
		})
	},
	{
		id: "drive-help",
		area: "controls",
		applies: (c) => c.brief.genre === "racing",
		title: () => "Steering and speed help",
		why: "Holding a line and the throttle at once is two hard things. Help with one leaves the race.",
		helps: "players who press slowly, and one-switch players",
		guideline: GAG.assistModes,
		alsoSee: [XBOX.input],
		esa: ["Difficulty Levels"],
		how: () => ({
			kind: "by-hand",
			detail: "Offer auto-accelerate and steering assist; say turns before they come, as a countdown."
		})
	},
	{
		id: "themed-cues",
		area: "sound",
		applies: (c) => c.timed || c.brief.genre === "quiz",
		title: (c) => `Countdown cues as ${c.palette.sounds.cueLow.words} and ${c.palette.sounds.cueHigh.words}`,
		why: "A cue you can hear coming lets players time a move by ear. Making the cues part of the world keeps the mood instead of breaking it.",
		helps: "players who play by sound, and everyone in a busy moment",
		guideline: GAG.distinctSounds,
		alsoSee: [XBOX.audio],
		esa: [],
		how: (c) => c.marrow ? {
			kind: "from-plan",
			builds: "palette",
			detail: `The two cue voices come from the ${c.palette.theme} palette. They differ in pitch and timbre and stay above the music (palette proof).`
		} : {
			kind: "by-hand",
			detail: "Give each kind of thing its own sound, different in pitch and timbre, and play it before it needs an answer."
		}
	},
	{
		id: "themed-world",
		area: "sound",
		applies: () => true,
		title: (c) => `World sounds that fit: ${c.palette.sounds.step.words} for steps, ${c.palette.sounds.reward.words} for a reward, ${c.palette.sounds.fall.words} for a fall`,
		why: "Every action should be heard, and heard as part of the game. Random beeps tire the ear; sounds from the world tell a story.",
		helps: "players who play by sound, and anyone who likes a game that sounds alive",
		guideline: GAG.distinctDesign,
		alsoSee: [XBOX.audio],
		esa: [],
		how: (c) => c.marrow ? {
			kind: "from-plan",
			builds: "palette",
			detail: `The jump, landing and fall sounds come from the ${c.palette.theme} palette. ${c.palette.mood}`
		} : {
			kind: "by-hand",
			detail: `Use the ${c.palette.theme} palette's sounds and words as a guide: ${c.palette.mood}`
		}
	},
	{
		id: "placed-sound",
		area: "sound",
		applies: (c) => [
			"maze",
			"shooter",
			"racing",
			"platformer"
		].includes(c.brief.genre) || has(c, /enem|monster|ghost|explor|map/),
		title: () => "Sounds come from where things are, quieter when far away",
		why: "Direction and distance by ear let a player find the way, and the danger, without seeing.",
		helps: "players who play by sound",
		guideline: GAG.surround,
		alsoSee: [XBOX.audio],
		esa: ["Stereo Sound", "Surround Sound"],
		how: (c) => builtOr(c, "Events with spatial: true are placed in 3D on headphones and panned in mono-safe stereo; nearest() keeps only the closest few.", "Use your engine’s 3D audio for every important thing, and a mono option.")
	},
	{
		id: "music-steps-aside",
		area: "sound",
		applies: (c) => c.brief.genre === "rhythm" || has(c, /music|song|soundtrack/),
		title: () => "Music steps aside for every cue, and never shares its pitch",
		why: "Music sets the mood, but a cue lost under it is a cue missed.",
		helps: "players who play by sound, and players who hear less in some pitches",
		guideline: GAG.volume,
		alsoSee: [GAG.quietSpeech],
		esa: ["Multiple Volume Controls"],
		how: (c) => builtOr(c, "Tracks duck under cues and stay below them (proofs 13 and 14); the music volume is a setting.", "Duck the music under every cue, and keep separate volumes for music, speech and effects.")
	},
	{
		id: "mono",
		area: "sound",
		applies: () => true,
		title: () => "A mono setting",
		why: "Players who hear with one ear, or with one earbud, miss half of a stereo mix.",
		helps: "players who hear with one ear",
		guideline: GAG.monoToggle,
		alsoSee: [XBOX.audio],
		esa: ["Mono Sound"],
		how: (c) => builtOr(c, "Sound: Mono, in the settings menu.", "Add a mono toggle that mixes left and right.")
	},
	{
		id: "speech",
		area: "words",
		applies: () => true,
		title: () => "Everything said is also written, for screen readers, and the voice can be turned off",
		why: "Screen-reader and braille users get every line; players who use their own reader avoid hearing it twice.",
		helps: "players who play by sound, and screen-reader and braille users",
		guideline: GAG.screenReader,
		alsoSee: [XBOX.narration],
		esa: ["Narrated Menus"],
		how: (c) => builtOr(c, "Every spoken line goes to an aria-live region; Voice is a setting.", "Write every spoken line to the platform’s screen reader API, and offer a voice-off setting.")
	},
	{
		id: "captions",
		area: "words",
		applies: () => true,
		title: (c) => c.timed ? "Captions for every sound, with countdown pips you can see" : "Captions for every sound that matters",
		why: "If a sound tells you something, a caption must tell you the same thing.",
		helps: "players who play by sight, and anyone playing with the sound off",
		guideline: GAG.captionsBackground,
		alsoSee: [GAG.noSoundAlone, XBOX.captions],
		esa: ["Large & Clear Subtitles"],
		how: (c) => builtOr(c, "Every event reaches at least two senses (proof 8); captions wrap rather than shrink.", "Caption every meaningful sound with what it is and where it is.")
	},
	{
		id: "announce",
		area: "words",
		applies: (c) => [
			"shooter",
			"racing",
			"maze",
			"story"
		].includes(c.brief.genre) || has(c, /enem|crowd|many|chat|inventory|shop/),
		title: () => "Players choose how much is announced: minimal, normal or detailed",
		why: "A busy game can say too much. Letting players choose keeps it clear for those who need less, and rich for those who want more.",
		helps: "players who want fewer words, and players who want every detail",
		guideline: "none",
		alsoSee: [],
		esa: [],
		how: (c) => c.marrow ? {
			kind: "from-plan",
			builds: "announce",
			detail: "Events get priorities; the announce setting drops what the player does not want (proof 18 keeps speech followable)."
		} : {
			kind: "by-hand",
			detail: "Give each announcement a priority, and let the player set a level."
		}
	},
	{
		id: "sound-marker",
		area: "sight",
		applies: () => true,
		title: () => "A marker you can see for every sound",
		why: "A player who plays by sight still needs to know a sound happened, and roughly when.",
		helps: "players who play by sight",
		guideline: GAG.noSoundAlone,
		alsoSee: [GAG.captionsBackground, XBOX.channels],
		esa: [],
		how: (c) => builtOr(c, "The sound marker in the caption box lights for every cue; it holds steady with reduced motion.", "Show an on-screen indicator for each important sound, with its direction.")
	},
	{
		id: "contrast-text",
		area: "sight",
		applies: () => true,
		title: () => "High contrast, large text, and colours every eye can tell apart, never colour alone",
		why: "Low contrast and small text lock out many players; meaning carried by colour alone locks out more.",
		helps: "players who see less, and players who see colour differently",
		guideline: GAG.highContrast,
		alsoSee: [
			GAG.fixedColour,
			GAG.fontSize,
			WCAG.contrast,
			WCAG.graphics,
			XBOX.textDisplay,
			XBOX.contrast
		],
		esa: [
			"Clear Text",
			"Large Text",
			"Color Alternatives"
		],
		how: (c) => builtOr(c, "Contrast, Text size and Colours are settings, and proof 9 checks every theme.", "Meet 4.5:1 for text and 3:1 for graphics; add shapes or words wherever colour carries meaning.")
	},
	{
		id: "motion-flash",
		area: "sight",
		applies: () => true,
		title: () => "Reduced motion, and nothing flashes more than three times a second",
		why: "Motion can make players sick, and flashing can cause seizures.",
		helps: "players sensitive to motion or light",
		guideline: GAG.flicker,
		alsoSee: [
			GAG.backgroundMovement,
			WCAG.flashes,
			XBOX.photosensitivity,
			XBOX.motion
		],
		esa: ["Camera Comfort"],
		how: (c) => builtOr(c, "Motion is a setting (it follows the OS); proof 7 checks flashing at every speed.", "Cap flashes at three per second and add a reduced-motion setting.")
	},
	{
		id: "play-by-sound",
		area: "sight",
		applies: () => true,
		title: () => "The whole game can be played with the picture off",
		why: "If it can be finished by sound alone, players who cannot see can finish it, and sighted testers can check it.",
		helps: "players who play by sound",
		guideline: "none",
		alsoSee: [GAG.distinctDesign, GAG.screenReader],
		esa: ["Narrated Menus"],
		how: (c) => builtOr(c, "Picture: Off, in the settings; the audio-only bot checks levels can be cleared by sound.", "Test with the screen off; every needed fact must also be heard.")
	},
	{
		id: "gentle-failure",
		area: "difficulty",
		applies: () => true,
		title: () => "Gentle failure: say why, then try again just before",
		why: "Losing progress is the fastest way to lose a player. Knowing why turns a mistake into learning.",
		helps: "everyone, and players who need more tries",
		guideline: "none",
		alsoSee: [GAG.practice],
		esa: [],
		how: (c) => builtOr(c, "Falls say why (\"Pressed a little early\"), wait until it is heard, and retry just before the obstacle. No lives, no game over.", "Checkpoint often, explain failures in plain words, and never take away more than a few seconds.")
	},
	{
		id: "speed",
		area: "difficulty",
		applies: (c) => c.timed || c.brief.genre === "maze",
		title: () => "A game speed setting, starting slow",
		why: "Speed changes how hard it is without changing what it is.",
		helps: "players who need more time",
		guideline: GAG.gameSpeed,
		alsoSee: [],
		esa: ["Difficulty Levels"],
		how: (c) => builtOr(c, "Game speed is a setting; Slow is the default, and the proof checks the timing window at every speed.", "Add a speed setting that slows the whole game, not just the player.")
	},
	{
		id: "coach",
		area: "difficulty",
		applies: (c) => c.timed,
		title: () => "A coach who says what is coming before each countdown",
		why: "A heads-up gives time to think and get ready, without changing the cues.",
		helps: "players who need more warning, and players new to the game",
		guideline: GAG.contextHelp,
		alsoSee: [GAG.objectives, XBOX.objectives],
		esa: [],
		how: (c) => c.marrow ? {
			kind: "from-plan",
			builds: "coach",
			detail: "The coach is offered in the settings (1 to 3 seconds early); proof 17 checks it never talks over a jump."
		} : {
			kind: "by-hand",
			detail: "Announce each challenge a few seconds before it arrives."
		}
	},
	{
		id: "finishable",
		area: "difficulty",
		applies: () => true,
		title: () => "Every level is proved finishable before it is served",
		why: "A level that cannot be finished with one switch, or by sound, excludes someone without anyone noticing.",
		helps: "everyone",
		guideline: GAG.playtest,
		alsoSee: [],
		esa: ["Playable with Buttons Only"],
		how: (c) => c.marrow ? {
			kind: "built-in",
			detail: "The proof runs before every level, and a failing level is refused with the reason. Bot players report how it plays."
		} : {
			kind: "by-hand",
			detail: `Marrow has no proof pattern for ${c.brief.genre} games yet: test every level with one switch and with the picture off, and log where players fail.`
		}
	},
	{
		id: "checkpoints",
		area: "difficulty",
		applies: (c) => c.brief.genre === "platformer" || has(c, /long level|checkpoint|save/),
		title: () => "Checkpoints close together, and a practice mode",
		why: "Long stretches between saves turn one hard jump into a wall.",
		helps: "players who need more tries",
		guideline: GAG.autosave,
		alsoSee: [GAG.manualSave, GAG.practice],
		esa: ["Save Anytime"],
		how: () => ({
			kind: "by-hand",
			detail: "Add a checkpoint before every hard section, and a practice mode that repeats it."
		})
	},
	{
		id: "setup",
		area: "menus",
		applies: () => true,
		title: () => "A first-run setup that asks how you like to play",
		why: "Good settings help only if players find them. Asking once, at the start, in ways of playing, gets them on.",
		helps: "everyone, first of all new players",
		guideline: GAG.accessDetails,
		alsoSee: [GAG.settingsSaved, GAG.startNoMenus],
		esa: ["Narrated Menus"],
		how: (c) => builtOr(c, "Just play, Play by sound, Play by sight, More time, More settings: the first time only.", "Show a short setup before play: ways of playing, not conditions, each changing a group of settings.")
	},
	{
		id: "sound-guide",
		area: "menus",
		applies: (c) => [
			"maze",
			"rhythm",
			"shooter",
			"racing"
		].includes(c.brief.genre) || has(c, /enem|ghost|monster/),
		title: () => "A sound guide: every important sound, and what it means, before play",
		why: "Players who play by ear learn the sounds faster when they can hear each one on its own, named.",
		helps: "players who play by sound",
		guideline: "none",
		alsoSee: [GAG.distinctSounds],
		esa: ["Narrated Menus"],
		how: () => ({
			kind: "by-hand",
			detail: "A scanned menu where each entry names a sound and plays it (Séance Escape’s guide.ts is an example)."
		})
	},
	{
		id: "speaker-names",
		area: "story",
		applies: (c) => c.brief.genre === "story" || has(c, /dialog|talk|character|story|narrat|cutscene/),
		title: () => "Captions with speaker names, and a voice for each character",
		why: "In speech and text, who is talking is half the meaning.",
		helps: "players who play by sight, and players who play by sound",
		guideline: GAG.whoSpeaking,
		alsoSee: [XBOX.captions],
		esa: ["Large & Clear Subtitles"],
		how: (c) => builtOr(c, "Put the name in the caption, and give the character a voice with voice: { pitch, rate } on the event (as Mabel has).", "Prefix captions with the speaker, and use a distinct voice or colour plus name.")
	},
	{
		id: "replay-lines",
		area: "story",
		applies: (c) => c.brief.genre === "story" || has(c, /dialog|story|clue|hint|tutorial/),
		title: () => "Lines can be heard again, and story waits for the player",
		why: "A missed line is a missed clue. Text that moves on by itself leaves slow readers behind.",
		helps: "players who read or listen slowly",
		guideline: GAG.replay,
		alsoSee: [GAG.textOwnPace],
		esa: [],
		how: () => ({
			kind: "by-hand",
			detail: "Keep a log of recent lines the player can scan, and advance story only on a press."
		})
	},
	{
		id: "boss-warning",
		area: "features",
		applies: (c) => has(c, /boss/),
		title: (c) => `Every boss attack warned with ${c.palette.sounds.danger.words} and a caption, before it lands`,
		why: "Boss fights are the peak of a game. A warning by sound and sight lets every player read the fight.",
		helps: "players who play by sound, by sight, or need more warning",
		guideline: GAG.noSudden,
		alsoSee: [GAG.supplementaryInfo, XBOX.channels],
		esa: [],
		how: (c) => c.marrow ? {
			kind: "by-hand",
			detail: `Emit an event before each attack with the palette's danger sound (${c.palette.sounds.danger.words}), a caption and a buzz; keep it a clear beat before the countdown, as Ghastly Moves' boss throw does.`
		} : {
			kind: "by-hand",
			detail: "Telegraph every attack by sound, sight and vibration, a moment before it can hit."
		}
	},
	{
		id: "timer",
		area: "features",
		applies: (c) => has(c, /timer|time limit|countdown clock|clock|hurry/),
		title: () => "Timers can be slowed or switched off",
		why: "A clock is pressure some players cannot work under. Content should not be locked behind speed.",
		helps: "players who need more time",
		guideline: GAG.gameSpeed,
		alsoSee: [GAG.preciseTiming, XBOX.timeLimits],
		esa: ["Difficulty Levels"],
		how: () => ({
			kind: "by-hand",
			detail: "Read the time limit from a setting (normal, longer, off), and say the time left at set points."
		})
	},
	{
		id: "pickups",
		area: "features",
		applies: (c) => has(c, /coin|collect|pick ?up|gem|item|loot|treasure/),
		title: (c) => `Pickups heard where they are, as ${c.palette.sounds.reward.words}, nearest few only`,
		why: "Collectibles reward exploring. Placing them by sound lets players who cannot see go looking too.",
		helps: "players who play by sound",
		guideline: GAG.surround,
		alsoSee: [GAG.distinctDesign, XBOX.audio],
		esa: ["Stereo Sound"],
		how: (c) => builtOr(c, "A spatial event per pickup with the reward sound; nearest(items, 3, distance) keeps it clear.", "Give each pickup a placed sound, and only sound the nearest few.")
	},
	{
		id: "hints",
		area: "features",
		applies: (c) => c.brief.genre === "puzzle" || c.brief.genre === "maze" || has(c, /puzzle|riddle|lost/),
		title: () => "Hints on request, and one offered after a few tries",
		why: "Being stuck ends more games than being hurt. A hint keeps players moving at their own pace.",
		helps: "players who need more help, and players who play by sound",
		guideline: GAG.contextHelp,
		alsoSee: [],
		esa: ["Difficulty Levels"],
		how: (c) => builtOr(c, "Ask for a hint is a choice at every stop, and one is given free after two catches (walk settings).", "Add a hint button with escalating hints, and offer one after repeated failure.")
	},
	{
		id: "lessons",
		area: "features",
		applies: (c) => c.brief.genre === "quiz" || has(c, /lesson|maths|math|spelling|learn|times table|question/),
		title: () => "Wrong answers are explained, in plain words, before the next question",
		why: "An explanation turns a mistake into learning; waiting for it means nobody misses it.",
		helps: "learners, and players who think at their own pace",
		guideline: GAG.simpleLanguage,
		alsoSee: [GAG.tutorials],
		esa: [],
		how: (c) => builtOr(c, "A lesson in the kit (explainWrong, explainMiss); the run waits until the explanation is said.", "Show and say why an answer was wrong, and wait for a press before going on.")
	},
	{
		id: "multiplayer-chat",
		area: "features",
		applies: (c) => has(c, /chat|multiplayer|online|co-?op|voice chat/),
		title: () => "Chat read aloud, and speech turned into text",
		why: "Talking with others is part of the game. Every player should get to join in.",
		helps: "players who play by sound, and players who play by sight",
		guideline: GAG.transcription,
		alsoSee: [GAG.textChat, XBOX.communication],
		esa: ["Chat Speech-to-Text & Text-to-Speech"],
		how: () => ({
			kind: "by-hand",
			detail: "Speak incoming text chat, caption incoming voice chat, and offer quick phrases one press can send."
		})
	},
	{
		id: "keep-it-simple",
		area: "difficulty",
		applies: () => true,
		title: () => "A \"Keep it simple\" way to play: one decision at a time, plain words, quieter music",
		why: "A busy game asks for too much at once. Keep it simple spaces every decision at least 2.5 seconds apart, offers one choice at a time, picks easier numbers that adapt to how the player is doing, and keeps music and ambience low under speech.",
		helps: "players who find a busy game hard, players who are tired, and anyone new to the game",
		guideline: GAG.simpleControls,
		alsoSee: [
			GAG.simpleLanguage,
			GAG.difficulty,
			XBOX.difficulty
		],
		esa: [],
		how: (c) => builtOr(c, "Keep it simple is offered in first-run setup and the settings, and can be combined with the other ways of playing. The \"One thing at a time\" proof checks that no two decisions come within 2.5 s of each other in every level.", "Add one setting that spaces decisions out, offers one choice at a time, slows or removes pressure, and uses plain words. Prove the spacing with a test over your levels.")
	},
	{
		id: "character-voices",
		area: "story",
		applies: (c) => c.brief.genre === "story" || has(c, /dialog|talk|character|story|narrat|cutscene|ghost|voice/),
		title: () => "Each character sounds different: a name, a pitch and pace, a place in the stereo, and a short signature sound",
		why: "Following a story by ear means knowing who is talking without looking. A name in the caption, a different pitch and pace, a place left or right and a short sound before each line tell characters apart by sound, by text and by screen reader.",
		helps: "players who play by sound, players who play by sight, and screen-reader users",
		guideline: GAG.whoSpeaking,
		alsoSee: [GAG.distinctSounds, XBOX.captions],
		esa: ["Large & Clear Subtitles"],
		how: (c) => builtOr(c, "A characters table in the kit gives each speaker a name, preferred voices, pitch, rate, stereo position and a signature under 300 ms. The \"Characters apart\" proof checks every pair differs in at least two ways. The browser voice cannot be placed or filtered, so position applies to the signature only.", "Give each character a name, pitch, pace and a short signature sound; put the name in the caption; put no filter or echo on the words.")
	},
	{
		id: "voice-speed",
		area: "words",
		applies: () => true,
		title: () => "Voice speed the player sets, from half speed to double",
		why: "Fast speech is hard to follow for some players, and slow speech is a wait for others. A speed setting lets each player choose, and every timing in the game has to hold at every speed.",
		helps: "players who need speech slower, and players who want it faster",
		guideline: "none",
		alsoSee: [XBOX.narration],
		esa: [],
		how: (c) => builtOr(c, "Voice speed from 0.5x to 2.0x is a step in the scanned settings menu, saved in the profile and used for the voice and for every estimate of how long a line takes. The \"Timing at every voice speed\" proof passes at 0.5x, 1.0x and 2.0x.", "Let the player set the speech rate, use it in every estimate of how long a line takes, and test your timings at the slowest and fastest settings.")
	},
	{
		id: "say-it-again",
		area: "story",
		applies: () => true,
		title: () => "A \"Say that again\" choice that repeats the last line, at any time",
		why: "A missed line is a missed clue or a missed instruction. One press to hear it again, with the same voice, costs the player nothing.",
		helps: "players who missed a line, players who listen slowly, and players who got distracted",
		guideline: GAG.replay,
		alsoSee: [GAG.textOwnPace, XBOX.narration],
		esa: [],
		how: (c) => builtOr(c, "\"Say that again\" is a choice reachable with one switch in play and in menus. It speaks the last line again with its speaker, is written as a caption and to the aria-live region, and never changes a countdown or costs anything.", "Keep the last spoken line, and add an always-reachable action that speaks it again with the same voice and caption, without changing the game.")
	},
	{
		id: "where-am-i",
		area: "words",
		applies: () => true,
		title: () => "A \"Where am I / What next?\" choice that says the place and the goal in one line",
		why: "Losing your place is the usual way to give up. One short line with where you are and what to do next gets the player back in without a menu hunt.",
		helps: "players who lost their place, players who play by sound, and players who come back after a break",
		guideline: GAG.objectives,
		alsoSee: [
			GAG.progressSummaries,
			GAG.controlsReminder,
			XBOX.objectives
		],
		esa: [],
		how: (c) => builtOr(c, "\"Where am I / What next?\" is reachable with one switch at any time and speaks one line with the place and the goal. It is captioned and written to the aria-live region, and it never changes the game.", "Add an always-reachable action that says the current place and goal in one short line, spoken and written.")
	},
	{
		id: "plain-words",
		area: "words",
		applies: () => true,
		title: () => "A plain-words version of every line: short sentences, everyday words, no idioms",
		why: "Short sentences with everyday words are easier to follow by ear and by eye, and they translate better too.",
		helps: "players who find long sentences hard, players who read in a second language, and everyone in a busy moment",
		guideline: GAG.simpleLanguage,
		alsoSee: [],
		esa: [],
		how: (c) => builtOr(c, "Every line has a plain-words entry in the strings table, used while Keep it simple is on.", "Write a plain version of every line, keep both in one table so they cannot drift apart, and use it when the player asks for simpler words.")
	},
	{
		id: "gentle-scares",
		area: "sound",
		applies: (c) => c.brief.theme === "haunted" || c.brief.genre === "story" || has(c, /scare|ghost|monster|horror|haunt|creep|phantom|spook|boss|jump/),
		title: () => "Gentle scares: no sudden loud sound or sudden full-screen change for a fright",
		why: "Some players are startled easily, and a jump scare takes the game away from them. Turning scares gentle keeps the mood without the shock, and still tells the player everything the scare told.",
		helps: "players who are startled easily, players who use headphones, and anyone playing late at night",
		guideline: GAG.noSudden,
		alsoSee: [XBOX.mentalHealth],
		esa: [],
		how: (c) => builtOr(c, "Gentle scares is a profile setting, on by default when Keep it simple is on. The \"Gentle loudness\" proof checks that no sound rises more than 12 dB within 200 ms, and what a scare told the player is still heard and read.", "Offer a setting that removes jump scares, limits how fast any sound can get louder, and keeps the information a scare carried in text and sound.")
	}
];
/** The context a brief gives every rule. */
function contextOf(brief) {
	const marrow = MARROW.includes(brief.genre) && /browser|web|marrow/.test(brief.engine.toLowerCase() || "browser");
	return {
		brief,
		palette: PALETTES[brief.theme],
		marrow,
		timed: TIMED.includes(brief.genre) || brief.genre === "rhythm"
	};
}
/** Every suggestion that applies to a game, in the order of the areas. */
function suggestionsFor(brief) {
	const c = contextOf(brief);
	return AREAS.flatMap((area) => RULES.filter((r) => r.area === area.id && r.applies(c)).map((r) => ({
		id: r.id,
		area: r.area,
		title: r.title(c),
		why: r.why,
		helps: r.helps,
		guideline: r.guideline,
		alsoSee: r.alsoSee,
		esa: r.esa,
		how: r.how(c)
	})));
}
RULES.map((r) => r.id);
// ../../skeleton/src/advisor/plan.ts
var MARK = {
	undecided: " ",
	accepted: "x",
	rejected: "-"
};
var HOW_WORDS = {
	"built-in": "Built into Marrow",
	"from-plan": "Marrow builds it from this plan",
	"by-hand": "Your code"
};
/** A plan for a brief. Pass the plan as it was to keep every decision and note. */
function advise(brief, previous) {
	const before = new Map((previous?.items ?? []).map((i) => [i.id, i]));
	const now = suggestionsFor(brief);
	const ids = new Set(now.map((s) => s.id));
	const items = now.map((s) => {
		const old = before.get(s.id);
		return {
			...s,
			decision: old?.decision ?? "undecided",
			note: old?.note ?? "",
			isNew: previous !== void 0 && !old,
			noLongerFits: false
		};
	});
	for (const old of previous?.items ?? []) if (!ids.has(old.id) && old.decision !== "undecided") items.push({
		...old,
		isNew: false,
		noLongerFits: true
	});
	return {
		game: brief.name,
		genre: brief.genre,
		theme: brief.theme,
		items
	};
}
/** The plan as Markdown. `[x]` accepted, `[ ]` undecided, `[-]` rejected. Anything after "Note:" is kept. */
function planMarkdown(plan) {
	const counts = {
		accepted: 0,
		rejected: 0,
		undecided: 0
	};
	for (const i of plan.items) counts[i.decision] += 1;
	const lines = [
		`# Accessibility plan: ${plan.game}`,
		"",
		`Genre: ${plan.genre}. Theme: ${plan.theme}. ${counts.accepted} accepted, ${counts.rejected} rejected, ${counts.undecided} to decide.`,
		"",
		"Mark each item `[x]` to accept, `[-]` to reject, or leave `[ ]` to decide later. Add a note after \"Note:\" on the line under an item. Then ask Kiro (the accessibility designer) to talk it through, or run `npm run advise -- build` to build what you accepted.",
		""
	];
	const byArea = (area) => plan.items.filter((i) => i.area === area);
	for (const area of AREAS) {
		const items = byArea(area.id);
		if (items.length === 0) continue;
		lines.push(`## ${area.title}`, "");
		for (const i of items) {
			const flags = [i.isNew ? "**new**" : "", i.noLongerFits ? "**no longer fits the brief**" : ""].filter(Boolean).join(" ");
			lines.push(`- [${MARK[i.decision]}] \`${i.id}\` ${i.title}${flags ? ` ${flags}` : ""}`);
			lines.push(`  - Why: ${i.why}`);
			lines.push(`  - Helps: ${i.helps}.`);
			lines.push(`  - How: ${HOW_WORDS[i.how.kind]}. ${i.how.detail}`);
			lines.push(`  - Guideline: ${i.guideline === "none" ? "none (no matching guideline item)" : referenceLine(i.guideline)}`);
			if (i.alsoSee.length > 0) lines.push(`  - Also see: ${i.alsoSee.map(referenceLine).join("; ")}`);
			lines.push(`  - ESA tag: ${i.esa.length > 0 ? i.esa.join(", ") : "none (no ESA tag covers this yet)"}.`);
			lines.push(`  - Note: ${i.note}`);
		}
		lines.push("");
	}
	lines.push("---", "", "This plan helps the game work for more players. It does not make the game \"fully accessible\", and it does not replace testing with disabled players.", "");
	return lines.join("\n");
}
/**
* Read a plan back from Markdown: the decision and note of every item, by id. The rest of the item is
* made again from the brief, so the developer only ever edits the boxes and the notes.
*/
function parsePlan(markdown, brief) {
	const decisions = /* @__PURE__ */ new Map();
	let last = null;
	for (const line of markdown.split(/\r?\n/)) {
		const item = /^- \[([ xX-])\] `([a-z0-9-]+)`/.exec(line);
		if (item) {
			const mark = item[1].toLowerCase();
			last = item[2];
			decisions.set(last, {
				decision: mark === "x" ? "accepted" : mark === "-" ? "rejected" : "undecided",
				note: ""
			});
			continue;
		}
		const note = /^\s+- Note:\s?(.*)$/.exec(line);
		if (note && last) decisions.get(last).note = note[1].trim();
	}
	const known = advise(brief);
	const items = known.items.map((i) => ({
		...i,
		...decisions.get(i.id) ?? {}
	}));
	for (const [id, d] of decisions) {
		if (items.some((i) => i.id === id) || d.decision === "undecided") continue;
		const title = new RegExp(`^- \\[[ xX-]\\] \`${id}\` (.*?)(?: \\*\\*.*)?$`, "m").exec(markdown)?.[1] ?? id;
		items.push({
			id,
			area: "features",
			title,
			why: "",
			helps: "",
			guideline: "none",
			alsoSee: [],
			esa: [],
			how: {
				kind: "by-hand",
				detail: ""
			},
			...d,
			isNew: false,
			noLongerFits: true
		});
	}
	return {
		...known,
		items
	};
}
// ../../skeleton/src/advisor/quality.ts
var SPEEDS$1 = [
	"slow",
	"medium",
	"fast"
];
var pct$1 = (x) => `${Math.round(x * 100)}%`;
var noisy = (sigmaMs) => ({
	kind: "noisy",
	sigmaMs
});
/** How a game's levels play, for simulated players with 150 and 250 ms of timing error, and by sound only. */
function qualityReport(kit, levels, title = "Game") {
	const tm = kit.timing;
	const proved = levels.filter((l) => kit.prove(l).every((r) => r.pass)).length;
	const bySpeed = {};
	for (const speed of SPEEDS$1) {
		const p150 = simulatePersona(levels, noisy(150), speed, tm);
		const p250 = simulatePersona(levels, noisy(250), speed, tm);
		const audio = simulatePersona(levels, { kind: "audio-only" }, speed, tm);
		const verdict = p250.meanClearRate >= .9 ? "good" : p250.meanClearRate >= .75 ? "hard" : "too hard";
		const reason = verdict === "good" ? `${pct$1(p250.meanClearRate)} of jumps cleared first time, even with 250 ms of timing error.` : `${pct$1(p250.meanClearRate)} of jumps cleared first time with 250 ms of timing error; ${pct$1(p250.cleanLevelRate)} of levels finished without a fall.`;
		bySpeed[speed] = {
			verdict,
			clear150: p150.meanClearRate,
			clear250: p250.meanClearRate,
			clean250: p250.cleanLevelRate,
			audioOnly: audio.meanClearRate,
			reason
		};
	}
	let quiet = 0;
	for (const l of levels) {
		let prev = 0;
		for (const o of l.obstacles) {
			quiet = Math.max(quiet, cueTimes(o, tm)[0] - prev);
			prev = idealPress(o, tm);
		}
	}
	const longestQuietSeconds = quiet / tm.rates.slow;
	const speechFollowable = levels.every((l) => speechPace(kit.renderLevel(l), tm.rates.fast).pass);
	const advice = [];
	if (proved < levels.length) advice.push(`${levels.length - proved} level(s) fail the proof and will be refused. Run kit.prove on them to see why.`);
	const hardest = SPEEDS$1.filter((s) => bySpeed[s].verdict !== "good");
	if (hardest.length > 0) advice.push(`${hardest.map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(" and ")} ${hardest.length === 1 ? "is" : "are"} hard for a player with 250 ms of timing error: offer timing help and the coach, and keep Slow as the default.`);
	if (SPEEDS$1.some((s) => bySpeed[s].audioOnly < bySpeed[s].clear150 - .05)) advice.push("Players by sound do worse than players by sight: check every cue is heard before it is needed.");
	if (longestQuietSeconds > 12) advice.push(`The longest wait with nothing to do is ${longestQuietSeconds.toFixed(0)} s at Slow: shorten rests, or give the wait something to listen to.`);
	if (!speechFollowable) advice.push("Speech comes faster than a player can follow at Fast: give lesser events a lower priority (proof 18).");
	if (advice.length === 0) advice.push("Nothing to change: every level proved, and it plays well at every speed for these players.");
	const markdown = [
		`# How ${title} plays`,
		"",
		`**${proved} of ${levels.length} levels passed every proof property.**`,
		"",
		"| Speed | Verdict | Jumps cleared, 150 ms error | Jumps cleared, 250 ms error | Levels clean, 250 ms | By sound only |",
		"|---|---|---|---|---|---|",
		...SPEEDS$1.map((s) => {
			const r = bySpeed[s];
			return `| ${s} | ${r.verdict} | ${pct$1(r.clear150)} | ${pct$1(r.clear250)} | ${pct$1(r.clean250)} | ${pct$1(r.audioOnly)} |`;
		}),
		"",
		`Longest wait with nothing to do: ${longestQuietSeconds.toFixed(1)} s at Slow. Speech a player can follow: ${speechFollowable ? "yes" : "no"}.`,
		"",
		"## What would help most",
		"",
		...advice.map((a) => `- ${a}`),
		"",
		"These numbers come from simulated players. They show whether a game can be finished and how it plays, not whether it is fun. Test with real players, including disabled players.",
		""
	].join("\n");
	return {
		levels: levels.length,
		proved,
		bySpeed,
		longestQuietSeconds,
		speechFollowable,
		advice,
		markdown
	};
}
// src/tools.ts
var SPEEDS = [
	"slow",
	"medium",
	"fast"
];
var MAX_LEVELS = 1e3;
var gameSchema = {
	type: "object",
	description: "The game to build levels for. Leave out for the default graveyard (grave and fence). obstacles: [{name, width: [min, max]}] in running seconds. lesson: {rule: multiples|even|odd|square|prime, tables?: [..], values: [lo, hi]} adds numbers on the obstacles. timing may change airtime, beat, halfWidth, gap, firstStart, obstaclesPerLevel, landingMargin.",
	properties: {
		obstacles: {
			type: "array",
			items: {
				type: "object",
				properties: {
					name: { type: "string" },
					width: {
						type: "array",
						items: { type: "number" },
						minItems: 2,
						maxItems: 2
					}
				},
				required: ["name", "width"]
			}
		},
		lesson: { type: "object" },
		timing: { type: "object" },
		floorsMs: { type: "object" }
	}
};
var asGame = (args) => {
	const game = args.game;
	if (game === void 0) return {};
	if (typeof game !== "object" || game === null || Array.isArray(game)) throw new ArgumentError("'game' must be an object.");
	return game;
};
var seedOf = (value, name = "seed") => numberArg(value, name, {
	integer: true,
	min: 0,
	max: 4294967295
});
function levelFromArgs(args, kit) {
	if (args.level !== void 0) {
		const raw = args.level;
		if (typeof raw !== "object" || raw === null || !Array.isArray(raw.obstacles)) throw new ArgumentError("'level' needs an 'obstacles' array.");
		if (raw.obstacles.length === 0 || raw.obstacles.length > 100) throw new ArgumentError("'level.obstacles' needs from 1 to 100 obstacles.");
		return {
			seed: raw.seed === void 0 ? 0 : seedOf(raw.seed, "level.seed"),
			obstacles: raw.obstacles.map((o, index) => {
				if (typeof o !== "object" || o === null || typeof o.kind !== "string") throw new ArgumentError(`Obstacle ${index + 1} needs a 'kind'.`);
				return {
					index,
					kind: o.kind,
					start: numberArg(o.start, `obstacles[${index}].start`, { min: 0 }),
					width: numberArg(o.width, `obstacles[${index}].width`, { min: .001 }),
					...o.value !== void 0 ? { value: numberArg(o.value, `obstacles[${index}].value`) } : {},
					...o.solid === false ? { solid: false } : {}
				};
			})
		};
	}
	const count = args.count === void 0 ? void 0 : numberArg(args.count, "count", {
		integer: true,
		min: 1,
		max: 100
	});
	return kit.generate(seedOf(args.seed), count ? { count } : {});
}
var describeResults = (results, label) => {
	const failing = results.filter((r) => !r.pass);
	if (failing.length === 0) return `${label} passes all ${results.length} properties. It can be finished with one switch.`;
	const first = failing[0];
	return `${label} FAILS ${failing.length} of ${results.length} properties. ${first.counterexample ?? first.name} It must not be served.`;
};
var resultRows = (results) => results.map((r) => ({
	id: r.id,
	name: r.name,
	pass: r.pass,
	failures: r.failures,
	...r.counterexamples ? { counterexamples: r.counterexamples.slice(0, 5) } : {}
}));
var generateLevelTool = {
	name: "generate_level",
	description: "Generate one level from a seed: the same seed always gives the same level. Returns each obstacle with its start, width, take-off window and ideal press, and the window in milliseconds at each speed.",
	inputSchema: {
		type: "object",
		properties: {
			seed: {
				type: "integer",
				minimum: 0
			},
			count: {
				type: "integer",
				minimum: 1,
				maximum: 100
			},
			game: gameSchema
		},
		required: ["seed"]
	},
	run(args) {
		const kit = buildKit(asGame(args));
		const level = kit.generate(seedOf(args.seed), args.count === void 0 ? {} : { count: numberArg(args.count, "count", {
			integer: true,
			min: 1,
			max: 100
		}) });
		const obstacles = level.obstacles.map((o) => {
			const w = takeoffWindow(o, kit.timing);
			return {
				index: o.index + 1,
				kind: o.kind,
				start: round(o.start),
				width: round(o.width),
				...o.value !== void 0 ? { value: o.value } : {},
				jump: isSolid(o),
				...isSolid(o) ? {
					takeoffFrom: round(w.a),
					takeoffTo: round(w.b),
					idealPress: round(idealPress(o, kit.timing)),
					windowMs: Object.fromEntries(SPEEDS.map((s) => [s, Math.round(windowMs(o, s, kit.timing))]))
				} : {}
			};
		});
		const jumps = obstacles.filter((o) => o.jump).length;
		return {
			text: `Level ${level.seed}: ${level.obstacles.length} obstacles, ${jumps} to jump. Times are running seconds; real time is running time divided by the speed rate.`,
			data: {
				seed: level.seed,
				obstacles
			}
		};
	}
};
var proveLevelTool = {
	name: "prove_level",
	description: "Run the proof on one level (by seed, or a hand-made level). Checks it can be finished with one switch, the cues are unambiguous, every object has sound, speech and caption, and the take-off windows are wide enough. A failure comes back as a plain-English counterexample. A level that fails must not be served.",
	inputSchema: {
		type: "object",
		properties: {
			seed: {
				type: "integer",
				minimum: 0
			},
			level: {
				type: "object",
				description: "A hand-made level: {seed?, obstacles: [{kind, start, width, value?, solid?}]}. Use instead of seed."
			},
			promises: {
				type: "boolean",
				description: "Also prove the promises of Keep it simple and voices: 25 characters apart, 26 every property again with speech at voice speeds 0.5x, 1x and 2x, 27 gentle loudness (with Gentle scares on, nothing rises more than 12 dB in 200 ms)."
			},
			simpleAt: {
				enum: [
					"slow",
					"medium",
					"fast"
				],
				description: "Make the level (from the seed) for a Keep it simple player at this speed, and prove 24: no two decisions within 2.5 s."
			},
			game: gameSchema
		}
	},
	run(args) {
		const kit = buildKit(asGame(args));
		if (args.promises !== void 0 && typeof args.promises !== "boolean") throw new ArgumentError("'promises' must be true or false.");
		if (args.simpleAt !== void 0 && !SPEEDS.includes(args.simpleAt)) throw new ArgumentError("'simpleAt' must be 'slow', 'medium' or 'fast'.");
		const simpleAt = args.simpleAt;
		const level = simpleAt && args.level === void 0 ? kit.generate(seedOf(args.seed ?? 1), { simple: { speed: simpleAt } }) : levelFromArgs(args, kit);
		const label = args.level !== void 0 ? "This level" : `Level ${level.seed}`;
		const results = [
			...kit.prove(level, label),
			...simpleAt ? [kit.proveSimple(level, simpleAt, label)] : [],
			...args.promises === true ? [
				kit.proveCharacters(label),
				kit.proveVoiceSpeeds(level, label),
				kit.proveGentle(level, void 0, label)
			] : []
		];
		const passed = results.every((r) => r.pass);
		return {
			text: describeResults(results, label),
			data: {
				passed,
				results: resultRows(results)
			}
		};
	}
};
var proveManyTool = {
	name: "prove_many",
	description: "Run the proof on a run of seeds, for example 200 levels, and report how many pass, which properties fail where, and the narrowest take-off window at each speed. This is the \"finishable with one switch\" number for a game.",
	inputSchema: {
		type: "object",
		properties: {
			from: {
				type: "integer",
				minimum: 0
			},
			count: {
				type: "integer",
				minimum: 1,
				maximum: MAX_LEVELS
			},
			game: gameSchema
		},
		required: ["count"]
	},
	run(args) {
		const kit = buildKit(asGame(args));
		const from = args.from === void 0 ? 1 : seedOf(args.from, "from");
		const count = numberArg(args.count, "count", {
			integer: true,
			min: 1,
			max: MAX_LEVELS
		});
		const failing = [];
		const perProperty = /* @__PURE__ */ new Map();
		const narrowest = {
			slow: Infinity,
			medium: Infinity,
			fast: Infinity
		};
		for (let i = 0; i < count; i++) {
			const seed = from + i;
			const level = kit.generate(seed);
			const results = kit.prove(level, `Level ${seed}`);
			for (const r of results) {
				const entry = perProperty.get(r.id) ?? {
					name: r.name,
					failed: 0
				};
				if (!r.pass) entry.failed += 1;
				perProperty.set(r.id, entry);
			}
			const bad = results.find((r) => !r.pass);
			if (bad) failing.push({
				seed,
				counterexample: bad.counterexample ?? bad.name
			});
			for (const o of level.obstacles.filter(isSolid)) for (const s of SPEEDS) narrowest[s] = Math.min(narrowest[s], windowMs(o, s, kit.timing));
		}
		const passing = count - failing.length;
		const windows = Object.fromEntries(SPEEDS.map((s) => [s, Number.isFinite(narrowest[s]) ? Math.round(narrowest[s]) : null]));
		return {
			text: `${passing} of ${count} levels (seeds ${from} to ${from + count - 1}) pass every property.` + (failing.length > 0 ? ` First failure: ${failing[0].counterexample}` : "") + ` Narrowest take-off window: ${windows.slow} ms at Slow, ${windows.medium} ms at Medium, ${windows.fast} ms at Fast.`,
			data: {
				levels: count,
				passing,
				failing: failing.slice(0, 20),
				properties: [...perProperty.entries()].map(([id, p]) => ({
					id,
					name: p.name,
					failedLevels: p.failed
				})),
				narrowestWindowMs: windows
			}
		};
	}
};
var DEFAULT_PERSONAS = [
	{ kind: "perfect" },
	{
		kind: "noisy",
		sigmaMs: 100
	},
	{
		kind: "noisy",
		sigmaMs: 150
	},
	{
		kind: "noisy",
		sigmaMs: 250
	},
	{ kind: "audio-only" }
];
function personasFrom(value) {
	if (value === void 0) return DEFAULT_PERSONAS;
	if (!Array.isArray(value) || value.length === 0 || value.length > 10) throw new ArgumentError("'personas' needs from 1 to 10 entries.");
	return value.map((p, i) => {
		if (p?.kind === "perfect") return { kind: "perfect" };
		if (p?.kind === "noisy") return {
			kind: "noisy",
			sigmaMs: numberArg(p.sigmaMs, `personas[${i}].sigmaMs`, {
				min: 0,
				max: 2e3
			})
		};
		if (p?.kind === "audio-only") return p.sigmaMs === void 0 ? { kind: "audio-only" } : {
			kind: "audio-only",
			sigmaMs: numberArg(p.sigmaMs, `personas[${i}].sigmaMs`, {
				min: 0,
				max: 2e3
			})
		};
		throw new ArgumentError(`personas[${i}].kind must be 'perfect', 'noisy' or 'audio-only'.`);
	});
}
var simulatePersonaTool = {
	name: "simulate_persona",
	description: "Playtest levels with simulated players, headless: a perfect one-switch player, players with timing error (100, 150, 250 ms by default) and an audio-only player who hears only the beeps. Returns the chance of clearing a jump on the first try, and of finishing a level without a fall, at each speed. Estimates only: it does not replace testing with disabled players.",
	inputSchema: {
		type: "object",
		properties: {
			from: {
				type: "integer",
				minimum: 0
			},
			count: {
				type: "integer",
				minimum: 1,
				maximum: 200
			},
			speeds: {
				type: "array",
				items: { enum: [
					"slow",
					"medium",
					"fast"
				] }
			},
			personas: {
				type: "array",
				items: {
					type: "object",
					properties: {
						kind: { enum: [
							"perfect",
							"noisy",
							"audio-only"
						] },
						sigmaMs: { type: "number" }
					},
					required: ["kind"]
				}
			},
			game: gameSchema
		}
	},
	run(args) {
		const kit = buildKit(asGame(args));
		const from = args.from === void 0 ? 1 : seedOf(args.from, "from");
		const count = args.count === void 0 ? 50 : numberArg(args.count, "count", {
			integer: true,
			min: 1,
			max: 200
		});
		const speeds = args.speeds === void 0 ? SPEEDS : args.speeds.map((s) => {
			if (s !== "slow" && s !== "medium" && s !== "fast") throw new ArgumentError("'speeds' may only hold 'slow', 'medium' and 'fast'.");
			return s;
		});
		const rows = personaReport(Array.from({ length: count }, (_, i) => kit.generate(from + i)), personasFrom(args.personas), speeds, kit.timing).map((r) => ({
			persona: r.persona,
			speed: r.speed,
			clearRate: pct(r.meanClearRate),
			cleanLevelRate: pct(r.cleanLevelRate),
			hardest: r.hardest
		}));
		return {
			text: `${count} levels, estimated:\n${rows.map((r) => `${r.persona} at ${r.speed}: ${r.clearRate}% of jumps cleared first try, ${r.cleanLevelRate}% of levels with no fall.`).join("\n")}`,
			data: {
				levels: count,
				from,
				rows
			}
		};
	}
};
var proveHouseTool = {
	name: "prove_house",
	description: "Prove a haunted house (the navigation pattern) can be escaped with one switch: the exit is reachable, the shortest route is never caught with spare steps, the phantom starts far enough away, and every passage works both ways. With relics, also that fetching them the best way and running the chase is never caught, and that relics and hiding places sit in reachable rooms.",
	inputSchema: {
		type: "object",
		properties: {
			seed: {
				type: "integer",
				minimum: 0
			},
			width: {
				type: "integer",
				minimum: 4,
				maximum: 30
			},
			height: {
				type: "integer",
				minimum: 4,
				maximum: 30
			},
			ghostEvery: {
				type: "integer",
				minimum: 1
			},
			margin: {
				type: "integer",
				minimum: 0
			},
			minGhostStart: {
				type: "integer",
				minimum: 0
			},
			relics: {
				type: "integer",
				minimum: 0,
				maximum: 5,
				description: "Relics to find before the exit opens (adds the ritual proof, 205 and 206)."
			},
			runLength: {
				type: "boolean",
				description: "Also prove the run length (207): a clean run, by a player who does not know the house, takes 5 to 8 minutes at every speed (slow, medium, fast) and every scanning dwell (1500, 2200, 4000 ms). Séance Escape serves 12 by 10 houses with 3 relics, and skips the ones that fail."
			},
			promises: {
				type: "boolean",
				description: "Also prove the promises of Keep it simple and voices: 24 walked with Keep it simple at every speed and dwell, no choice is asked within 2.5 s of the one before; 26 with runLength, the run length fits at voice speeds 0.5x, 1x and 2x (longer at a slower voice, see runBandAt)."
			}
		},
		required: ["seed"]
	},
	run(args) {
		const opt = (name, min, max) => args[name] === void 0 ? void 0 : numberArg(args[name], name, {
			integer: true,
			min,
			max
		});
		const seed = seedOf(args.seed);
		const options = Object.fromEntries(Object.entries({
			width: opt("width", 4, 30),
			height: opt("height", 4, 30),
			ghostEvery: opt("ghostEvery", 1, 10),
			margin: opt("margin", 0, 20),
			minGhostStart: opt("minGhostStart", 0, 60),
			relics: opt("relics", 0, 5)
		}).filter(([, v]) => v !== void 0));
		let results;
		try {
			if (args.runLength !== void 0 && typeof args.runLength !== "boolean") throw new ArgumentError("'runLength' must be true or false.");
			let house;
			try {
				house = generateMaze(seed, args.runLength === true ? {
					...options,
					fit: (h) => proveRunLength(h, "").pass
				} : options);
			} catch (error) {
				if (args.runLength !== true) throw error;
				house = generateMaze(seed, options);
			}
			results = proveMaze(house, `House ${seed}`, args.runLength === true ? { runLength: true } : {});
			if (args.promises !== void 0 && typeof args.promises !== "boolean") throw new ArgumentError("'promises' must be true or false.");
			if (args.promises === true) {
				const walked = house;
				const problems = SPEEDS.flatMap((speed) => RUN_DWELLS.flatMap((dwellMs) => oneThingInHouse(walked, {
					speed,
					dwellMs
				}, `House ${seed}`).counterexamples ?? []));
				results.push(proofResult(24, "One thing at a time", problems));
				if (args.runLength === true) results.push(timingAtEveryVoiceSpeed((voiceSpeed) => [proveRunLength(walked, `House ${seed}`, { profiles: RUN_PROFILES.map((p) => ({
					...p,
					voiceSpeed
				})) })]));
			}
		} catch (error) {
			throw new ArgumentError(error instanceof Error ? error.message : String(error));
		}
		const passed = results.every((r) => r.pass);
		return {
			text: describeResults(results, `House ${seed}`),
			data: {
				passed,
				results: resultRows(results)
			}
		};
	}
};
var reviewersFrom = (value) => {
	if (value === void 0) return void 0;
	if (!Array.isArray(value) || value.length === 0 || value.length > 10) throw new ArgumentError("'personas' needs from 1 to 10 entries.");
	return value.map((p, i) => p?.kind === "deaf" ? { kind: "deaf" } : personasFrom([p])[0]);
};
var reviewLevelTool = {
	name: "review_level",
	description: "The persona reviewer loop. Simulated players with specific needs (perfect one-switch, timing error, audio-only, deaf) play a level and report every place a real player like them would fail or could not perceive a cue. Each finding names the player, level, object and cause in plain English. A repair is offered only to that player’s own settings (a slower speed); the level itself is never made easier. Give a seed, or a count of levels.",
	inputSchema: {
		type: "object",
		properties: {
			seed: {
				type: "integer",
				minimum: 0
			},
			count: {
				type: "integer",
				minimum: 1,
				maximum: 200,
				description: "Review this many levels starting at seed (default 1)."
			},
			speed: { enum: [
				"slow",
				"medium",
				"fast"
			] },
			personas: {
				type: "array",
				items: {
					type: "object",
					properties: {
						kind: { enum: [
							"perfect",
							"noisy",
							"audio-only",
							"deaf"
						] },
						sigmaMs: { type: "number" }
					},
					required: ["kind"]
				}
			},
			minClearRate: {
				type: "number",
				minimum: 0,
				maximum: 1
			},
			game: gameSchema
		}
	},
	run(args) {
		const kit = buildKit(asGame(args));
		const seed = args.seed === void 0 ? 1 : seedOf(args.seed);
		const count = args.count === void 0 ? 1 : numberArg(args.count, "count", {
			integer: true,
			min: 1,
			max: 200
		});
		const speed = args.speed === void 0 ? "slow" : args.speed;
		if (speed !== "slow" && speed !== "medium" && speed !== "fast") throw new ArgumentError("'speed' must be 'slow', 'medium' or 'fast'.");
		const personas = reviewersFrom(args.personas);
		const options = {
			speed,
			...personas ? { personas } : {},
			...args.minClearRate === void 0 ? {} : { minClearRate: numberArg(args.minClearRate, "minClearRate", {
				min: 0,
				max: 1
			}) }
		};
		if (count === 1) {
			const review = reviewLevel(kit, kit.generate(seed), options);
			return {
				text: review.summary,
				data: {
					passed: review.passed,
					speed: review.speed,
					findings: review.findings
				}
			};
		}
		const result = reviewLevels(kit, Array.from({ length: count }, (_, i) => kit.generate(seed + i)), options);
		return {
			text: result.summary,
			data: {
				reviewed: result.reviewed,
				clean: result.clean,
				findings: result.findings.slice(0, 30),
				totalFindings: result.findings.length
			}
		};
	}
};
var a11yReportTool = {
	name: "a11y_report",
	description: "The accessibility feature list, made from what the game actually guarantees: which channels are on and which proof properties pass. Maps to the 24 ESA Accessible Games Initiative tags as supported, provided-but-to-confirm, or not claimed (with the reason). Never claims a tag whose proof is failing or whose channel is off, and never says a game is fully accessible. Returns Markdown and JSON.",
	inputSchema: {
		type: "object",
		properties: {
			levels: {
				type: "integer",
				minimum: 1,
				maximum: 300,
				description: "How many levels to prove (default 50)."
			},
			navigation: {
				type: "boolean",
				description: "Also prove haunted houses (the navigation pattern)."
			},
			directionalSound: {
				type: "boolean",
				description: "Cues are placed all the way round (an angle), not just left and right."
			},
			spatialEvents: { type: "boolean" },
			narratesMenus: {
				type: "boolean",
				description: "The menus are spoken and written. Default true."
			},
			cameraMotion: { type: "boolean" },
			name: { type: "string" },
			game: gameSchema
		}
	},
	run(args) {
		const kit = buildKit(asGame(args));
		const count = args.levels === void 0 ? 50 : numberArg(args.levels, "levels", {
			integer: true,
			min: 1,
			max: 300
		});
		const levels = Array.from({ length: count }, (_, i) => kit.generate(i + 1));
		const proof = mergeProof(levels.map((l) => kit.prove(l)));
		proof.push({
			id: 13,
			name: "Cues audible over ambience",
			pass: levels.every((l) => cuesAudible(kit.renderLevel(l)).pass)
		});
		proof.push({
			id: kit.proveEvents().id,
			name: kit.proveEvents().name,
			pass: kit.proveEvents().pass
		});
		if (args.navigation === true) {
			const houses = Array.from({ length: 20 }, (_, i) => proveMaze(generateMaze(i + 1), `House ${i + 1}`));
			proof.push(...mergeProof(houses));
		}
		const flag = (name) => args[name] === void 0 ? void 0 : args[name] === true;
		const report = accessibilityReport(factsFromKit(kit, proof.sort((a, b) => a.id - b.id), {
			...typeof args.name === "string" ? { game: args.name } : {},
			...flag("directionalSound") !== void 0 ? { directionalSound: flag("directionalSound") } : {},
			...flag("spatialEvents") !== void 0 ? { spatialEvents: flag("spatialEvents") } : {},
			narratesMenus: args.narratesMenus === void 0 ? true : args.narratesMenus === true,
			...flag("cameraMotion") !== void 0 ? { cameraMotion: flag("cameraMotion") } : {}
		}));
		const failing = report.proof.filter((p) => !p.pass);
		return {
			text: `${report.statement}${failing.length ? ` Failing proof properties: ${failing.map((p) => p.id).join(", ")}.` : ""}`,
			data: {
				supported: report.supported,
				toConfirm: report.check,
				notClaimed: report.notClaimed,
				proof: report.proof,
				statement: report.statement,
				markdown: report.markdown
			}
		};
	}
};
var round = (n) => Math.round(n * 1e3) / 1e3;
var pct = (n) => Math.round(n * 1e3) / 10;
var textArg = (value, name) => {
	if (typeof value !== "string" || value.trim() === "") throw new ArgumentError(`'${name}' must be text.`);
	if (value.length > 5e4) throw new ArgumentError(`'${name}' is too long (50,000 characters at most).`);
	return value;
};
var TOOLS = [
	generateLevelTool,
	proveLevelTool,
	proveManyTool,
	simulatePersonaTool,
	reviewLevelTool,
	a11yReportTool,
	proveHouseTool,
	{
		name: "advise_game",
		description: "Suggest accessibility features for a game, in any engine, that fit its genre, theme and features. Give the brief (plain lines: Name, Genre, Theme, Controls, Engine, Players, and a Features list). Give the current plan (Markdown) too, and every decision and note in it is kept: new suggestions are marked new, and accepted ones that no longer fit are kept and marked. Returns the plan as Markdown, and what Marrow builds versus what the game must do by hand.",
		inputSchema: {
			type: "object",
			properties: {
				brief: { type: "string" },
				plan: {
					type: "string",
					description: "The current accessibility-plan.md, to keep its decisions."
				}
			},
			required: ["brief"]
		},
		run(args) {
			let brief;
			try {
				brief = parseBrief(textArg(args.brief, "brief"));
			} catch (error) {
				if (error instanceof BriefError) throw new ArgumentError(error.message);
				throw error;
			}
			const previous = args.plan === void 0 ? void 0 : parsePlan(textArg(args.plan, "plan"), brief);
			const plan = advise(brief, previous);
			const kinds = {
				"built-in": 0,
				"from-plan": 0,
				"by-hand": 0
			};
			for (const i of plan.items) kinds[i.how.kind] += 1;
			return {
				text: `${brief.name} (${brief.genre}, ${brief.theme}): ${plan.items.length} suggestions. ${kinds["built-in"]} are built into Marrow, ${kinds["from-plan"]} Marrow builds from the plan, ${kinds["by-hand"]} are for the game's own code.` + (plan.items.some((i) => i.isNew) ? ` New: ${plan.items.filter((i) => i.isNew).map((i) => i.id).join(", ")}.` : "") + (plan.items.some((i) => i.noLongerFits) ? ` No longer fit (kept): ${plan.items.filter((i) => i.noLongerFits).map((i) => i.id).join(", ")}.` : ""),
				data: {
					markdown: planMarkdown(plan),
					items: plan.items.map((i) => ({
						id: i.id,
						area: i.area,
						title: i.title,
						guideline: i.guideline,
						alsoSee: i.alsoSee,
						esa: i.esa,
						how: i.how.kind,
						decision: i.decision,
						isNew: i.isNew,
						noLongerFits: i.noLongerFits
					}))
				}
			};
		}
	},
	{
		name: "sound_palette",
		description: `The sounds that fit a theme (${THEMES.join(", ")}): two countdown cues, steps, a reward, danger, a menu tick, a fall and an ambience, each with words and a synthesis recipe. Every palette passes a proof: the cues differ in pitch and timbre and stay above the music.`,
		inputSchema: {
			type: "object",
			properties: { theme: { enum: [...THEMES] } },
			required: ["theme"]
		},
		run(args) {
			const theme = args.theme;
			if (!THEMES.includes(theme)) throw new ArgumentError(`'theme' must be one of: ${THEMES.join(", ")}.`);
			const p = PALETTES[theme];
			const proof = paletteProof(p);
			return {
				text: `${theme}: ${p.mood}\n${Object.entries(p.sounds).map(([role, s]) => `${role}: ${s.words}`).join("\n")}\nPalette proof: ${proof.pass ? "passed" : proof.counterexample}`,
				data: {
					palette: p,
					proof
				}
			};
		}
	},
	{
		name: "quality_report",
		description: "How a game plays, from proofs and simulated players: levels proved; jumps cleared first time with 150 and 250 ms of timing error and by sound only; levels finished clean; a verdict per speed; the longest wait; whether speech can be followed; and the change that would help most. It shows whether a game can be finished and how it plays, not whether it is fun.",
		inputSchema: {
			type: "object",
			properties: {
				from: {
					type: "integer",
					minimum: 0
				},
				count: {
					type: "integer",
					minimum: 1,
					maximum: 100
				},
				game: gameSchema
			}
		},
		run(args) {
			const kit = buildKit(asGame(args));
			const from = args.from === void 0 ? 1 : seedOf(args.from, "from");
			const count = args.count === void 0 ? 20 : numberArg(args.count, "count", {
				integer: true,
				min: 1,
				max: 100
			});
			const r = qualityReport(kit, Array.from({ length: count }, (_, i) => kit.generate(from + i)));
			return {
				text: `${r.proved} of ${r.levels} levels proved. Slow ${r.bySpeed.slow.verdict}, Medium ${r.bySpeed.medium.verdict}, Fast ${r.bySpeed.fast.verdict}.\n${r.advice.join("\n")}`,
				data: {
					markdown: r.markdown,
					bySpeed: r.bySpeed,
					longestQuietSeconds: r.longestQuietSeconds,
					speechFollowable: r.speechFollowable
				}
			};
		}
	}
];
// src/protocol.ts
var SERVER_INFO = {
	name: "marrow-level-forge",
	version: "0.1.0"
};
var SUPPORTED_VERSIONS = [
	"2025-06-18",
	"2025-03-26",
	"2024-11-05"
];
var ok = (id, result) => ({
	jsonrpc: "2.0",
	id,
	result
});
var fail = (id, code, message) => ({
	jsonrpc: "2.0",
	id,
	error: {
		code,
		message
	}
});
var isId = (v) => typeof v === "string" || typeof v === "number";
/** Answer one message. Returns nothing for a notification, which has no reply. */
function handle(message, tools = TOOLS) {
	if (typeof message !== "object" || message === null || Array.isArray(message)) return fail(null, -32600, "Invalid request: expected a JSON object.");
	const m = message;
	const hasId = isId(m.id);
	if (typeof m.method !== "string") return hasId ? fail(m.id, -32600, "Invalid request: missing 'method'.") : void 0;
	if (!hasId) return void 0;
	const id = m.id;
	const params = typeof m.params === "object" && m.params !== null ? m.params : {};
	switch (m.method) {
		case "initialize": {
			const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
			return ok(id, {
				protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
				capabilities: { tools: { listChanged: false } },
				serverInfo: SERVER_INFO,
				instructions: "Level Forge builds, proves and playtests Marrow levels. Use prove_level or prove_many before serving any level, and simulate_persona to estimate how likely real players are to clear it. A level that fails the proof must not be served."
			});
		}
		case "ping": return ok(id, {});
		case "tools/list": return ok(id, { tools: tools.map(({ name, description, inputSchema }) => ({
			name,
			description,
			inputSchema
		})) });
		case "tools/call": {
			const name = params.name;
			const tool = tools.find((t) => t.name === name);
			if (typeof name !== "string" || !tool) return fail(id, -32602, `Unknown tool '${String(name)}'.`);
			const args = typeof params.arguments === "object" && params.arguments !== null && !Array.isArray(params.arguments) ? params.arguments : {};
			try {
				const out = tool.run(args);
				return ok(id, {
					content: [{
						type: "text",
						text: `${out.text}\n\n${JSON.stringify(out.data, null, 2)}`
					}],
					structuredContent: out.data,
					isError: false
				});
			} catch (error) {
				return ok(id, {
					content: [{
						type: "text",
						text: error instanceof ArgumentError ? error.message : `Level Forge failed: ${error instanceof Error ? error.message : String(error)}`
					}],
					isError: true
				});
			}
		}
		default: return fail(id, -32601, `Method not found: ${m.method}`);
	}
}
/** Read lines from `input`, answer each on `output`. Returns when the input ends. */
async function serve(input, write, tools = TOOLS) {
	let buffer = "";
	const answer = (line) => {
		const text = line.trim();
		if (text === "") return;
		let message;
		try {
			message = JSON.parse(text);
		} catch {
			write(JSON.stringify(fail(null, -32700, "Parse error: that line is not JSON.")));
			return;
		}
		const batch = Array.isArray(message) ? message : [message];
		for (const one of batch) {
			const reply = handle(one, tools);
			if (reply) write(JSON.stringify(reply));
		}
	};
	for await (const chunk of input) {
		buffer += chunk.toString();
		let at;
		while ((at = buffer.indexOf("\n")) >= 0) {
			answer(buffer.slice(0, at));
			buffer = buffer.slice(at + 1);
		}
	}
	answer(buffer);
}
// src/main.ts
process.stdin.setEncoding("utf8");
serve(process.stdin, (line) => process.stdout.write(`${line}\n`)).catch((error) => {
	process.stderr.write(`Level Forge stopped: ${error instanceof Error ? error.message : String(error)}\n`);
	process.exitCode = 1;
});
export {};
