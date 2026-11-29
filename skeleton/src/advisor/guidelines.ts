// The published guidelines the advisor's rules cite. Nothing here is written from memory: every Game
// Accessibility Guidelines entry (title, level, area, link) was read from
// https://gameaccessibilityguidelines.com/full-list/ and each item's own page heading was compared
// with it; the Xbox Accessibility Guidelines titles were read from the 101 to 123 pages on
// learn.microsoft.com; the two WCAG criteria from the WCAG 2.2 "Understanding" pages on w3.org.
// A rule that no item fits says so (guideline: 'none') instead of guessing.

export type GagLevel = 'basic' | 'intermediate' | 'advanced';
export type GagArea = 'motor' | 'cognitive' | 'vision' | 'hearing' | 'speech' | 'general';

/** One published guideline item. The same GAG item can sit in more than one area, at a level for each. */
export interface Reference {
  source: 'Game Accessibility Guidelines' | 'Xbox Accessibility Guidelines' | 'WCAG 2.2';
  title: string;
  /** Game Accessibility Guidelines only. */
  level?: GagLevel;
  area?: GagArea;
  url: string;
}

export const GAG_SITE = 'https://gameaccessibilityguidelines.com/full-list/';
export const ESA_TAGS_URL = 'https://accessiblegames.com/resources-for-tag-implementation/';

const gag = (title: string, level: GagLevel, area: GagArea, url: string): Reference => ({ source: 'Game Accessibility Guidelines', title, level, area, url });
const xbox = (n: number, title: string): Reference => ({ source: 'Xbox Accessibility Guidelines', title, url: `https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/${n}` });
const wcag = (title: string, url: string): Reference => ({ source: 'WCAG 2.2', title, url });

export const GAG = {
  simpleControls: gag('Ensure controls are as simple as possible, or provide a simpler alternative', 'basic', 'motor', 'https://gameaccessibilityguidelines.com/ensure-controls-are-as-simple-as-possible-or-provide-a-simpler-alternative/'),
  switchControls: gag('Provide very simple control schemes that are compatible with assistive technology devices, such as switch or eye tracking', 'advanced', 'motor', 'https://gameaccessibilityguidelines.com/provide-very-simple-control-schemes-that-are-compatible-with-assistive-technology-devices-such-as-switch-or-eye-tracking/'),
  remap: gag('Allow controls to be remapped / reconfigured', 'basic', 'motor', 'https://gameaccessibilityguidelines.com/allow-controls-to-be-remapped-reconfigured/'),
  noHolds: gag('Avoid / provide alternatives to requiring buttons to be held down', 'intermediate', 'motor', 'https://gameaccessibilityguidelines.com/avoid-provide-alternatives-to-requiring-buttons-to-be-held-down/'),
  noRepeats: gag('Avoid repeated inputs (button-mashing/quick time events)', 'intermediate', 'motor', 'https://gameaccessibilityguidelines.com/avoid-repeated-inputs-button-mashing-quick-time-events/'),
  preciseTiming: gag('Do not make precise timing essential to gameplay – offer alternatives, actions that can be carried out while paused, or a skip mechanism', 'advanced', 'motor', 'https://gameaccessibilityguidelines.com/do-not-make-precise-timing-essential-to-gameplay-offer-alternatives-actions-that-can-be-carried-out-while-paused-or-a-skip-mechanism/'),
  gameSpeed: gag('Include an option to adjust the game speed', 'basic', 'motor', 'https://gameaccessibilityguidelines.com/include-an-option-to-adjust-the-game-speed/'),
  assistModes: gag('Include assist modes such as auto-aim and assisted steering', 'intermediate', 'general', 'https://gameaccessibilityguidelines.com/include-assist-modes-such-as-auto-aim-and-assisted-steering/'),
  distinctSounds: gag('Ensure sound / music choices for each key objects / events are distinct from each other', 'intermediate', 'vision', 'https://gameaccessibilityguidelines.com/ensure-sound-music-choices-for-each-key-objects-events-are-distinct-from-each-other/'),
  distinctDesign: gag('Use distinct sound / music design for all objects and events', 'advanced', 'vision', 'https://gameaccessibilityguidelines.com/use-distinct-sound-music-design-for-all-objects-and-events/'),
  surround: gag('Use surround sound', 'intermediate', 'vision', 'https://gameaccessibilityguidelines.com/use-surround-sound/'),
  volume: gag('Provide separate volume controls or mutes for effects, speech and background / music', 'basic', 'hearing', 'https://gameaccessibilityguidelines.com/provide-separate-volume-controls-or-mutes-for-effects-speech-and-background-music/'),
  quietSpeech: gag('Keep background noise to minimum during speech', 'intermediate', 'hearing', 'https://gameaccessibilityguidelines.com/keep-background-noise-to-minimum-during-speech/'),
  monoToggle: gag('Provide a stereo/mono toggle', 'intermediate', 'hearing', 'https://gameaccessibilityguidelines.com/provide-a-stereo-mono-toggle/'),
  screenReader: gag('Ensure screen reader support, including menus & installers', 'advanced', 'vision', 'https://gameaccessibilityguidelines.com/ensure-screenreader-support-including-menus-installers/'),
  captionsBackground: gag('Provide captions or visuals for significant background sounds', 'intermediate', 'hearing', 'https://gameaccessibilityguidelines.com/provide-captions-or-visuals-for-significant-background-sounds/'),
  noSoundAlone: gag('Ensure no essential information is conveyed by sounds alone', 'basic', 'hearing', 'https://gameaccessibilityguidelines.com/ensure-no-essential-information-is-conveyed-by-sounds-alone/'),
  supplementaryInfo: gag('Ensure that all important supplementary information (eg. the direction you are being shot from) conveyed by audio is replicated in text / visuals', 'intermediate', 'hearing', 'https://gameaccessibilityguidelines.com/ensure-that-all-important-supplementary-information-eg-the-direction-you-are-being-shot-from-conveyed-by-audio-is-replicated-in-text-visuals/'),
  whoSpeaking: gag('Provide a visual indication of who is currently speaking', 'intermediate', 'hearing', 'https://gameaccessibilityguidelines.com/provide-a-visual-indication-of-who-is-currently-speaking/'),
  highContrast: gag('Provide high contrast between text/UI and background', 'basic', 'vision', 'https://gameaccessibilityguidelines.com/provide-high-contrast-between-text-ui-and-background/'),
  fixedColour: gag('Ensure no essential information is conveyed by a fixed colour alone', 'basic', 'vision', 'https://gameaccessibilityguidelines.com/ensure-no-essential-information-is-conveyed-by-a-fixed-colour-alone/'),
  fontSize: gag('Allow the font size to be adjusted', 'advanced', 'vision', 'https://gameaccessibilityguidelines.com/allow-the-font-size-to-be-adjusted/'),
  flicker: gag('Avoid flickering images and repetitive patterns', 'basic', 'cognitive', 'https://gameaccessibilityguidelines.com/avoid-flickering-images-and-repetitive-patterns/'),
  backgroundMovement: gag('Provide an option to turn off / hide background movement', 'intermediate', 'cognitive', 'https://gameaccessibilityguidelines.com/provide-an-option-to-turn-off-hide-background-movement/'),
  practice: gag('Include a means of practicing without failure, such as a practice level or sandbox mode', 'intermediate', 'cognitive', 'https://gameaccessibilityguidelines.com/include-a-means-of-practicing-without-failure-such-as-a-practice-level-or-sandbox-mode/'),
  contextHelp: gag('Include contextual in-game help / guidance / tips', 'intermediate', 'cognitive', 'https://gameaccessibilityguidelines.com/include-contextual-in-game-helpguidancetips/'),
  objectives: gag('Indicate / allow reminder of current objectives during gameplay', 'intermediate', 'cognitive', 'https://gameaccessibilityguidelines.com/indicate-allow-reminder-of-current-objectives-during-gameplay/'),
  controlsReminder: gag('Indicate / allow reminder of controls during gameplay', 'intermediate', 'cognitive', 'https://gameaccessibilityguidelines.com/indicate-allow-reminder-of-controls-during-gameplay/'),
  progressSummaries: gag('If using a long overarching narrative, provide summaries of progress', 'intermediate', 'cognitive', 'https://gameaccessibilityguidelines.com/if-using-a-long-overarching-narrative-provide-summaries-of-progress/'),
  playtest: gag('Include some people with impairments amongst play-testing participants', 'intermediate', 'general', 'https://gameaccessibilityguidelines.com/include-some-people-with-impairments-amongst-play-testing-participants/'),
  autosave: gag('Provide an autosave feature', 'intermediate', 'general', 'https://gameaccessibilityguidelines.com/provide-an-autosave-feature/'),
  manualSave: gag('Provide a manual save feature', 'intermediate', 'general', 'https://gameaccessibilityguidelines.com/provide-a-manual-save-feature/'),
  accessDetails: gag('Provide details of accessibility features in-game', 'basic', 'general', 'https://gameaccessibilityguidelines.com/provide-details-of-accessibility-features-in-game/'),
  settingsSaved: gag('Ensure that all settings are saved/remembered', 'basic', 'general', 'https://gameaccessibilityguidelines.com/ensure-that-all-settings-are-saved-remembered/'),
  startNoMenus: gag('Allow the game to be started without the need to navigate through multiple levels of menus', 'basic', 'cognitive', 'https://gameaccessibilityguidelines.com/allow-the-game-to-be-started-without-the-need-to-navigate-through-multiple-levels-of-menus/'),
  replay: gag('Allow all narrative and instructions to be replayed', 'advanced', 'cognitive', 'https://gameaccessibilityguidelines.com/allow-all-narrative-and-instructions-to-be-replayed/'),
  textOwnPace: gag('Allow players to progress through text prompts at their own pace', 'basic', 'cognitive', 'https://gameaccessibilityguidelines.com/allow-players-to-progress-through-text-prompts-at-their-own-pace/'),
  noSudden: gag('Avoid any sudden unexpected movement or events', 'advanced', 'cognitive', 'https://gameaccessibilityguidelines.com/avoid-any-sudden-unexpected-movement-or-events/'),
  noGore: gag('Provide an option to disable blood and gore', 'advanced', 'cognitive', 'https://gameaccessibilityguidelines.com/provide-an-option-to-disable-blood-and-gore/'),
  simpleLanguage: gag('Use simple clear language', 'basic', 'cognitive', 'https://gameaccessibilityguidelines.com/use-simple-clear-language/'),
  tutorials: gag('Include interactive tutorials', 'basic', 'cognitive', 'https://gameaccessibilityguidelines.com/include-interactive-tutorials/'),
  textChat: gag('Support text chat as well as voice for multiplayer', 'intermediate', 'hearing', 'https://gameaccessibilityguidelines.com/support-text-chat-as-well-as-voice-for-multiplayer/'),
  transcription: gag('Realtime text <-> speech transcription', 'advanced', 'general', 'https://gameaccessibilityguidelines.com/realtime-text-speech-transcription/'),
  difficulty: gag('Offer a wide choice of difficulty levels', 'basic', 'general', 'https://gameaccessibilityguidelines.com/offer-a-wide-choice-of-difficulty-levels/'),
} satisfies Record<string, Reference>;

export const XBOX = {
  textDisplay: xbox(101, 'Text display'),
  contrast: xbox(102, 'Contrast'),
  channels: xbox(103, 'Additional channels for visual and audio cues'),
  captions: xbox(104, 'Subtitles and captions'),
  audio: xbox(105, 'Audio accessibility'),
  narration: xbox(106, 'Screen narration'),
  input: xbox(107, 'Input'),
  difficulty: xbox(108, 'Game difficulty options'),
  objectives: xbox(109, 'Objective clarity'),
  timeLimits: xbox(116, 'Time limits'),
  motion: xbox(117, 'Visual distractions and motion settings'),
  photosensitivity: xbox(118, 'Photosensitivity'),
  communication: xbox(120, 'Communication experiences'),
  mentalHealth: xbox(123, 'Mental health best practices'),
} satisfies Record<string, Reference>;

export const WCAG = {
  flashes: wcag('2.3.1 Three Flashes or Below Threshold (Level A)', 'https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html'),
  contrast: wcag('1.4.3 Contrast (Minimum) (Level AA)', 'https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html'),
  graphics: wcag('1.4.11 Non-text Contrast (Level AA)', 'https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html'),
} satisfies Record<string, Reference>;

/** Every reference the rules can cite, for tests and docs. */
export const ALL_REFERENCES: readonly Reference[] = [...Object.values(GAG), ...Object.values(XBOX), ...Object.values(WCAG)];

/** A reference as one line: title, level and area where it has them, and the link. */
export function referenceLine(r: Reference): string {
  const where = r.level ? ` (${r.level}, ${r.area})` : '';
  return `${r.source}: ${r.title}${where}, ${r.url}`;
}
