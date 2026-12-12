// =====================================================================
//  GAME SETTINGS  –  safe to edit in Notepad
// =====================================================================
window.CONFIG = {
  title: "BOTOND & NIKA",
  subtitle: "A little adventure before the big one.",

  // Text shown when the crate opens (A = pink outcome, B = blue outcome)
  revealText: {
    A: "IT'S A GIRL!",
    B: "IT'S A BOY!",
  },
  // Appears under the big text a moment later
  revealSubText: {
    A: "Congratulations, Botond & Nika!",
    B: "Congratulations, Botond & Nika!",
  },
  // Banner that fades in at the bottom once the celebration has settled
  endText: "We can't wait to meet you, minivän!",

  // Character image files (in the assets folder). Optional colour variants
  // shown after the reveal: assets/player1_A.png, assets/player1_B.png etc.
  // "name" is shown above their head and in the hints.
  players: [
    { name: "Botond", sprite: "assets/player1.png" },
    { name: "Nika", sprite: "assets/player2.png" },
  ],
  // false = the characters keep their own colours after the reveal
  tintPlayers: false,

  // How the crate opens:
  //   0  = each player must bump it once, in any order, any time (easiest)
  //   3  = both players must bump within 3 seconds of each other
  crateTogetherWindow: 0,

  // Optional music files (mp3/ogg in assets). Leave "" for none.
  music: "",          // e.g. "assets/music.mp3"
  sailMusic: "assets/sailing.mp3",   // plays while you sail
  level2After: 20,   // seconds after "Time to cut the cake!" until level 2 starts by itself
  revealMusic: "",    // e.g. "assets/reveal.mp3"
  soundEffects: true,

  // The drive to the hospital: the colour of their car (garden and top-down)
  // and the word that pops up when a cramp comes.
  drive: { carColor: "#f4f4f1", crampText: "Cramp!" },

  // ------------------------------------------------------------------
  // PALETTES. "N" = before the reveal, "A" and "B" = the two outcomes.
  // ------------------------------------------------------------------
  palettes: {
    N: { // classic bright platformer
      skyTop: "#5c8dff", skyBottom: "#a9c6ff", cloud: "#ffffff", cloudShade: "#d6e4ff",
      hillFar: "#58b35c", hillNear: "#2f9a3c", bush: "#46c04c",
      grass: "#5fd35a", grassDark: "#2e9a33", ground: "#c46a2c", groundDark: "#8a4416", groundSpot: "#e08a46",
      brick: "#d2602a", brickDark: "#7a2e0c", brickLight: "#f19a5c",
      block: "#f6b42a", blockDark: "#b56d0c", blockMark: "#fff2c0", used: "#9b6a3c",
      stone: "#9aa0ae", stoneDark: "#5e6474", platform: "#ffffff", platformDark: "#b9c9ee",
      coin: "#ffd43a", coinDark: "#d08a00",
      enemy: "#8b5cd6", enemyDark: "#5a35a0", enemyBelly: "#e7d8ff",
      crate: "#c48a4a", crateDark: "#6e4520", crateBand: "#f0d070",
      text: "#ffffff", textShadow: "#1b2a5a", tint: "#ffffff",
      water: "#3f8fd6", waterDark: "#2c6fae", waterLight: "#bfe3ff", wood: "#a8733f", woodDark: "#6e4522",
      confetti: ["#ff5e5e", "#ffd43a", "#5fd35a", "#5c8dff", "#c07aff"],
    },
    A: { // pastel pink / rose
      skyTop: "#f7b7cc", skyBottom: "#fde4ec", cloud: "#ffffff", cloudShade: "#fbd2df",
      hillFar: "#f3a9c0", hillNear: "#e9879f", bush: "#f6bdd0",
      grass: "#ffc9da", grassDark: "#e48aa6", ground: "#d9809c", groundDark: "#a9506f", groundSpot: "#eda3b9",
      brick: "#e88ca8", brickDark: "#a8466a", brickLight: "#ffc1d3",
      block: "#ffb3c9", blockDark: "#c85d80", blockMark: "#ffffff", used: "#c78aa0",
      stone: "#e6b9c8", stoneDark: "#b07c90", platform: "#ffffff", platformDark: "#f5c3d3",
      coin: "#ffe6ef", coinDark: "#e07a9c",
      enemy: "#f48fb1", enemyDark: "#c2577e", enemyBelly: "#fff0f5",
      crate: "#f2a0bb", crateDark: "#a8466a", crateBand: "#ffffff",
      text: "#ffffff", textShadow: "#b23a68", tint: "#ff8fb5",
      water: "#e79bb6", waterDark: "#c9739a", waterLight: "#ffe0ec", wood: "#d79a86", woodDark: "#a0605a",
      confetti: ["#ff8fb5", "#ffc1d3", "#ffffff", "#f06292", "#ffd6e5"],
    },
    B: { // pastel blue
      skyTop: "#a9d3f7", skyBottom: "#e2f1fd", cloud: "#ffffff", cloudShade: "#cfe6fa",
      hillFar: "#9fcbef", hillNear: "#78afe0", bush: "#b6dcf7",
      grass: "#c5e4fb", grassDark: "#7fb2de", ground: "#7ea9d6", groundDark: "#4a76a8", groundSpot: "#a3c6e8",
      brick: "#86b4e2", brickDark: "#40699a", brickLight: "#c3e0fa",
      block: "#a8d2f6", blockDark: "#4f84bb", blockMark: "#ffffff", used: "#8aa9c8",
      stone: "#b9d1e6", stoneDark: "#7c98b4", platform: "#ffffff", platformDark: "#c6def3",
      coin: "#e8f5ff", coinDark: "#6fa3d6",
      enemy: "#8fc1ee", enemyDark: "#4f84bb", enemyBelly: "#f0f8ff",
      crate: "#9cc6ee", crateDark: "#40699a", crateBand: "#ffffff",
      text: "#ffffff", textShadow: "#2f5f94", tint: "#8cc4ff",
      water: "#7fb3e6", waterDark: "#5a8fc8", waterLight: "#e3f2ff", wood: "#9fb6cc", woodDark: "#5f7a96",
      confetti: ["#8cc4ff", "#c3e0fa", "#ffffff", "#4f9be0", "#dcefff"],
    },
  },
};
