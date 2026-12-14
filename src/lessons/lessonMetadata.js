import { THEMES } from "../constants/puzzleThemes.js";

export const LESSON_THEMES = THEMES;

export const LESSONS = [
  {
    id: "mate-in-1",
    order: 1,
    title: "Checkmate in 1",
    description: "Find the move that delivers checkmate immediately.",
    explanation:
      "Look for ways to attack the enemy king. Checkmate happens when the king is in check and there is no legal move to escape, block the attack, or capture the attacking piece.",
    professorIntroduction:
      "Today we're learning about checkmate in one move! Your goal is to find a move that leaves the opponent’s king with no way to escape.",
    example: null,
    theme: "mateIn1",
    startingRating: 400,
    ratingMin: 400,
    ratingMax: 1600,
  },
  {
    id: "hanging-pieces",
    order: 2,
    title: "Hanging Pieces",
    description: "Find undefended pieces that can be captured.",
    explanation:
      "Look for enemy pieces that are undefended or insufficiently protected. Before capturing, check whether your opponent can recapture and whether the exchange is worthwhile.",
    professorIntroduction:
      "Today we're looking for hanging pieces! These are enemy pieces that are unprotected or not protected well enough. Can you spot one?",
    example: null,
    theme: "hangingPiece",
    startingRating: 400,
    ratingMin: 400,
    ratingMax: 1800,
  },
  {
    id: "forks",
    order: 3,
    title: "Forks",
    description: "Attack two or more enemy pieces at once.",
    explanation:
      "Look for a move that attacks two or more enemy pieces at the same time. Your opponent may only be able to save one, allowing you to win the other.",
    professorIntroduction:
      "Today we're learning about forks! A fork attacks two or more enemy pieces at the same time. Can you find a move that creates two threats?",
    example: null,
    theme: "fork",
    startingRating: 400,
    ratingMin: 400,
    ratingMax: 1900,
  },
  {
    id: "pins",
    order: 4,
    title: "Pins",
    description: "Use a pin to restrict an opponent’s piece.",
    explanation:
      "Look for an enemy piece lined up with a more valuable piece or the king behind it. Attacking the pinned piece can make it difficult or impossible for your opponent to move it safely.",
    professorIntroduction:
      "Today we're learning about pins! A pinned piece is lined up with something valuable behind it, making it difficult or dangerous to move.",
    example: null,
    theme: "pin",
    startingRating: 400,
    ratingMin: 400,
    ratingMax: 2100,
  },
  {
    id: "skewers",
    order: 5,
    title: "Skewers",
    description: "Attack a valuable piece to win something behind it.",
    explanation:
      "Look for two enemy pieces lined up on the same rank, file, or diagonal. Attack the more valuable piece first; when it moves, the piece behind it may become vulnerable.",
    professorIntroduction:
      "Today we're learning about skewers! Attack a valuable enemy piece first. When it moves away, another piece behind it may be left undefended.",
    example: null,
    theme: "skewer",
    startingRating: 400,
    ratingMin: 400,
    ratingMax: 1900,
  },
  {
    id: "mate-in-2",
    order: 6,
    title: "Checkmate in 2",
    description: "Find the sequence that forces checkmate in two moves.",
    explanation:
      "Think one step ahead. Find a move that creates a threat your opponent cannot prevent, then identify the checkmate that follows. Consider the opponent’s strongest possible response.",
    professorIntroduction:
      "Today we're looking for checkmate in two moves! Think ahead, consider how your opponent might respond, and find a sequence that leads to checkmate.",
    example: null,
    theme: "mateIn2",
    startingRating: 400,
    ratingMin: 400,
    ratingMax: 2200,
  },
  {
    id: "discovered-attacks",
    order: 7,
    title: "Discovered Attacks",
    description: "Move one piece to reveal an attack from another.",
    explanation:
      "Look for a piece blocking the line between one of your long-range pieces and an enemy target. Moving the blocking piece reveals the attack, and the moving piece may create another threat of its own.",
    professorIntroduction:
      "Today we're learning about discovered attacks! Move one of your pieces out of the way to reveal an attack from another piece behind it.",
    example: null,
    theme: "discoveredAttack",
    startingRating: 400,
    ratingMin: 400,
    ratingMax: 2200,
  },
  {
    id: "removing-the-defender",
    order: 8,
    title: "Removing the Defender",
    description: "Capture or distract a piece protecting something important.",
    explanation:
      "Find an important enemy piece that is protecting another piece or square. Capture it, exchange it, or force it away so the original target becomes vulnerable.",
    professorIntroduction:
      "Today we're learning how to remove a defender! Find an enemy piece protecting something important, then work out how to capture it or drive it away.",
    example: null,
    theme: "capturingDefender",
    startingRating: 400,
    ratingMin: 400,
    ratingMax: 2300,
  },
  {
    id: "deflection",
    order: 9,
    title: "Deflection",
    description: "Force an enemy piece away from its defensive duty.",
    explanation:
      "Identify an enemy piece with an important defensive job. Force it to move away from that responsibility, and take advantage of what it was protecting.",
    professorIntroduction:
      "Today we're learning about deflection! Sometimes you can force an enemy piece away from an important job, leaving something else unprotected.",
    example: null,
    theme: "deflection",
    startingRating: 400,
    ratingMin: 400,
    ratingMax: 2300,
  },
  {
    id: "trapped-pieces",
    order: 10,
    title: "Trapped Pieces",
    description: "Find pieces with no safe escape.",
    explanation:
      "Look for enemy pieces with very few safe escape squares. Restrict their movement, control their escape routes, and find a way to win the trapped piece.",
    professorIntroduction:
      "Today we're looking for trapped pieces! Watch for enemy pieces that have very few safe squares to move to.",
    example: null,
    theme: "trappedPiece",
    startingRating: 400,
    ratingMin: 400,
    ratingMax: 2400,
  },
  {
    id: "mate-in-3",
    order: 11,
    title: "Checkmate in 3",
    description: "Calculate a sequence that forces checkmate in three moves.",
    explanation:
      "Calculate a longer forcing sequence. Look for checks and threats that limit your opponent’s choices, and make sure you account for their best responses before committing to a plan.",
    professorIntroduction:
      "Today we're looking for checkmate in three moves! Take your time, think through your opponent’s replies, and follow the clues that lead to checkmate.",
    example: null,
    theme: "mateIn3",
    startingRating: 400,
    ratingMin: 400,
    ratingMax: 2400,
  },
  {
    id: "attraction",
    order: 12,
    title: "Attraction",
    description: "Lure an enemy piece onto a vulnerable square.",
    explanation:
      "Look for a way to lure an enemy piece onto a vulnerable square. A sacrifice, capture, or threat can tempt the piece into a position where a follow-up tactic becomes possible.",
    professorIntroduction:
      "Today we're learning about attraction! Find a way to tempt an enemy piece onto a square where it becomes vulnerable to a follow-up tactic.",
    example: null,
    theme: "attraction",
    startingRating: 400,
    ratingMin: 400,
    ratingMax: 2500,
  },
  {
    id: "clearance",
    order: 13,
    title: "Clearance",
    description: "Move a piece to open an important line or square.",
    explanation:
      "Look for a piece occupying a square or line that another piece needs. Move it—sometimes with a sacrifice—to open a route for an attack or create a new threat.",
    professorIntroduction:
      "Today we're learning about clearance! Sometimes moving one of your own pieces opens an important line or square for another piece.",
    example: null,
    theme: "clearance",
    startingRating: 400,
    ratingMin: 400,
    ratingMax: 2600,
  },
  {
    id: "interference",
    order: 14,
    title: "Interference",
    description: "Block the connection between enemy pieces.",
    explanation:
      "Look for two enemy pieces that depend on each other along a rank, file, or diagonal. Place a piece between them to break their coordination and disrupt an important defense.",
    professorIntroduction:
      "Today we're learning about interference! Look for a way to place a piece between two enemy pieces and interrupt how they work together.",
    example: null,
    theme: "interference",
    startingRating: 400,
    ratingMin: 400,
    ratingMax: 2500,
  },
  {
    id: "mixed-tactics",
    order: 15,
    title: "Mixed Tactics",
    description: "Practice identifying different tactical patterns.",
    explanation:
      "Combine everything you’ve learned. First identify vulnerable pieces, forcing moves, and important lines. Then calculate how your opponent can respond before choosing your move.",
    professorIntroduction:
      "Today we're practising different chess tactics! Look carefully at the position, search for clues, and see which tactical idea you can discover.",
    example: null,
    theme: LESSON_THEMES,
    startingRating: 400,
    ratingMin: 400,
    ratingMax: 2600,
  },
];

export const LESSON_CONFIG = {
  puzzlesToComplete: 10,
  ratingAdjustment: {
    correct: 15,
    incorrect: -25,
  },
};

export default LESSONS;
