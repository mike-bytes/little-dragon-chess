const ALLOWED_ORIGINS = [
  "https://mike-bytes.github.io",
  "http://localhost:5173",
];

const GEMINI_MODEL = "gemini-3.5-flash-lite";
const MAX_BODY_SIZE = 24000;
const MAX_SOLUTION_LENGTH = 30;
const DAILY_REQUEST_LIMIT = 1000;

export class DailyUsageLimit {
  constructor(ctx) {
    this.ctx = ctx;
    this.sql = ctx.storage.sql;

    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS daily_usage (
        day TEXT PRIMARY KEY,
        request_count INTEGER NOT NULL
      )
    `);
  }

  async fetch() {
    const today = new Date().toISOString().slice(0, 10);

    const rows = this.sql
      .exec("SELECT request_count FROM daily_usage WHERE day = ?", today)
      .toArray();

    const count = rows[0]?.request_count ?? 0;

    if (count >= DAILY_REQUEST_LIMIT) {
      return Response.json({
        allowed: false,
        remaining: 0,
      });
    }

    this.sql.exec(
      `INSERT INTO daily_usage (day, request_count)
       VALUES (?, 1)
       ON CONFLICT(day)
       DO UPDATE SET request_count = request_count + 1`,
      today
    );

    return Response.json({
      allowed: true,
      remaining: DAILY_REQUEST_LIMIT - count - 1,
    });
  }
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(origin)
      ? origin
      : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}

function jsonResponse(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json",
    },
  });
}

function isValidFen(fen) {
  return typeof fen === "string" && fen.length >= 20 && fen.length <= 100;
}

function isValidTacticalFacts(facts) {
  return (
    Array.isArray(facts) &&
    facts.length <= 20 &&
    facts.every(
      (fact) =>
        fact && typeof fact === "object" && typeof fact.type === "string"
    )
  );
}

function getInvalidMoveContextFields(move, expectedUci) {
  if (!move || typeof move !== "object" || Array.isArray(move)) {
    return ["move"];
  }

  const invalid = [];

  if (move.uci !== expectedUci) invalid.push("uci");
  if (typeof move.san !== "string") invalid.push("san");

  if (typeof move.from !== "string" || !/^[a-h][1-8]$/.test(move.from)) {
    invalid.push("from");
  }

  if (typeof move.to !== "string" || !/^[a-h][1-8]$/.test(move.to)) {
    invalid.push("to");
  }

  if (!["w", "b"].includes(move.color)) invalid.push("color");
  if (typeof move.piece !== "string") invalid.push("piece");

  if (
    move.captured !== null &&
    move.captured !== undefined &&
    typeof move.captured !== "string"
  ) {
    invalid.push("captured");
  }

  if (
    move.promotion !== null &&
    move.promotion !== undefined &&
    typeof move.promotion !== "string"
  ) {
    invalid.push("promotion");
  }

  if (typeof move.isCapture !== "boolean") invalid.push("isCapture");
  if (typeof move.isCheck !== "boolean") invalid.push("isCheck");
  if (typeof move.isCheckmate !== "boolean") invalid.push("isCheckmate");
  if (typeof move.isPlayerMove !== "boolean") invalid.push("isPlayerMove");

  if (!Number.isInteger(move.moveNumber) || move.moveNumber <= 0) {
    invalid.push("moveNumber");
  }

  if (!isValidTacticalFacts(move.tacticalFacts)) {
    invalid.push("tacticalFacts");
  }

  return invalid;
}

function hasExactlyTwoSentences(text) {
  if (typeof text !== "string" || !text.trim()) {
    return false;
  }

  const sentences = text.trim().match(/[^.!?]+[.!?]+(?=\s|$)/g);

  return sentences?.length === 2 && sentences.join("").trim() === text.trim();
}

function buildPrompt(theme, fen, solution, moves) {
  const moveDescriptions = moves
    .map((move, index) => {
      return [
        `Move ${index + 1}:`,
        `Move number: ${move.moveNumber}`,
        `Side: ${move.color === "w" ? "White" : "Black"}`,
        `Role: ${move.isPlayerMove ? "Player move" : "Opponent response"}`,
        `UCI: ${move.uci}`,
        `SAN: ${move.san}`,
        `Piece: ${move.piece}`,
        `From: ${move.from}`,
        `To: ${move.to}`,
        `Captured piece: ${move.captured || "None"}`,
        `Promotion: ${move.promotion || "None"}`,
        `Capture: ${move.isCapture}`,
        `Check: ${move.isCheck}`,
        `Checkmate: ${move.isCheckmate}`,
        `Relevant tactical facts: ${JSON.stringify(move.tacticalFacts)}`,
      ].join("\n");
    })
    .join("\n\n");

  return `
You are Professor Puff, a friendly chess teacher guiding a child.

LESSON THEME:
${theme}

STARTING POSITION (FEN):
${fen}

COMPLETE SOLUTION (UCI):
${solution.join(" ")}

TEACHING OBJECTIVE:
Teach the assigned tactic throughout the lesson.
Explain supporting moves when they prepare or enable the tactic.
Do not introduce unrelated tactical ideas.

TACTICAL FACTS:
The supplied facts are heuristic clues from the application's analyzer.
They may be incomplete or imperfect.
Use them as supporting evidence, never as proof that a tactic wins.
Do not invent tactics or claim that an attacked piece is necessarily lost.

MOVE ORDER:
Follow the supplied moves exactly.
Use the SAN and UCI notation to identify each move.
Do not contradict the supplied piece, square, capture, check, or
checkmate information.

MOVE EXPLANATIONS:
Each spokenText must contain exactly TWO sentences.

Sentence 1:
Describe which piece moves, where it goes, and its immediate purpose.

Sentence 2:
Connect the move to the assigned lesson tactic, or explain how it
supports the combination.

Keep both sentences concise, natural, and beginner-friendly.
Avoid generic praise, introductory phrases, and repeated explanations.

THEME GUIDANCE:
- Fork: One piece attacks multiple targets.
- Pin: A piece is restricted because moving it exposes something more valuable.
- Skewer: Attacking a valuable piece exposes a less valuable piece behind it.
- Discovered attack: A moving piece reveals an attack from another piece.
- Hanging pieces: Identify and exploit undefended or inadequately defended pieces.
- Other themes: Focus on the assigned tactical idea.

VOICE:
Speak as Professor Puff.
Be friendly, encouraging, and conversational.
Use accessible language for a beginner child.
Briefly explain chess terminology when needed.

CONCLUSION:
Summarize the assigned tactic and give one useful thing to look for
in future games.

MOVES:
${moveDescriptions}

RESPONSE FORMAT:
Return only valid JSON with this structure:

{
  "moves": [
    {
      "uci": "exact supplied UCI move",
      "spokenText": "Exactly two sentences."
    }
  ],
  "conclusion": "A short summary of the assigned lesson tactic."
}

Include exactly one explanation per supplied move.
Preserve the exact UCI strings and original order.
Do not include Markdown fences or additional properties.
`;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders(origin),
      });
    }

    if (request.method !== "POST") {
      return jsonResponse({ error: "Method not allowed." }, 405, origin);
    }

    if (!ALLOWED_ORIGINS.includes(origin)) {
      return jsonResponse({ error: "Origin not allowed." }, 403, origin);
    }

    if (!env.GEMINI_API_KEY) {
      return jsonResponse(
        { error: "AI service is not configured." },
        500,
        origin
      );
    }

    if (!env.AI_RATE_LIMITER) {
      return jsonResponse(
        { error: "Rate limiter is not configured." },
        500,
        origin
      );
    }

    if (!env.DAILY_USAGE_LIMIT) {
      return jsonResponse(
        { error: "Daily usage limit is not configured." },
        500,
        origin
      );
    }

    const remoteIp = request.headers.get("CF-Connecting-IP") || "unknown";

    try {
      const rateLimit = await env.AI_RATE_LIMITER.limit({
        key: remoteIp,
      });

      if (!rateLimit.success) {
        return jsonResponse(
          { error: "Too many requests. Please try again later." },
          429,
          origin
        );
      }

      const contentLength = Number(request.headers.get("Content-Length") || 0);

      if (contentLength > MAX_BODY_SIZE) {
        return jsonResponse(
          { error: "Request body is too large." },
          413,
          origin
        );
      }

      const bodyText = await request.text();

      if (bodyText.length > MAX_BODY_SIZE) {
        return jsonResponse(
          { error: "Request body is too large." },
          413,
          origin
        );
      }

      let body;

      try {
        body = JSON.parse(bodyText);
      } catch {
        return jsonResponse({ error: "Invalid JSON request." }, 400, origin);
      }

      const { fen, solution, theme, moveContext } = body;

      if (!isValidFen(fen)) {
        return jsonResponse(
          { error: "Invalid starting position." },
          400,
          origin
        );
      }

      if (
        !Array.isArray(solution) ||
        solution.length === 0 ||
        solution.length > MAX_SOLUTION_LENGTH ||
        !solution.every(
          (uci) =>
            typeof uci === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)
        )
      ) {
        return jsonResponse({ error: "Invalid puzzle solution." }, 400, origin);
      }

      if (typeof theme !== "string" || !theme.trim() || theme.length > 100) {
        return jsonResponse({ error: "Invalid lesson theme." }, 400, origin);
      }

      if (
        !Array.isArray(moveContext) ||
        moveContext.length !== solution.length
      ) {
        return jsonResponse(
          { error: "Invalid move context length." },
          400,
          origin
        );
      }

      for (let index = 0; index < moveContext.length; index += 1) {
        const invalidFields = getInvalidMoveContextFields(
          moveContext[index],
          solution[index]
        );

        if (invalidFields.length > 0) {
          return jsonResponse(
            {
              error: "Invalid move context.",
              move: index + 1,
              invalidFields,
            },
            400,
            origin
          );
        }
      }

      // Enforce the shared daily limit before calling Gemini.
      const dailyLimitId = env.DAILY_USAGE_LIMIT.idFromName("global");

      const dailyLimitStub = env.DAILY_USAGE_LIMIT.get(dailyLimitId);

      const quotaResponse = await dailyLimitStub.fetch(
        "https://daily-usage-limit/check"
      );

      if (!quotaResponse.ok) {
        console.error(
          "Daily usage limit request failed:",
          quotaResponse.status
        );

        return jsonResponse(
          { error: "AI service is temporarily unavailable." },
          503,
          origin
        );
      }

      const quota = await quotaResponse.json();

      if (!quota.allowed) {
        return jsonResponse(
          {
            error: "Daily AI usage limit reached. Please try again tomorrow.",
          },
          429,
          origin
        );
      }

      const prompt = buildPrompt(theme, fen, solution, moveContext);

      const geminiResponse = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${env.GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [{ text: prompt }],
              },
            ],
            generationConfig: {
              responseMimeType: "application/json",
              responseSchema: {
                type: "OBJECT",
                properties: {
                  moves: {
                    type: "ARRAY",
                    items: {
                      type: "OBJECT",
                      properties: {
                        uci: { type: "STRING" },
                        spokenText: { type: "STRING" },
                      },
                      required: ["uci", "spokenText"],
                    },
                  },
                  conclusion: { type: "STRING" },
                },
                required: ["moves", "conclusion"],
              },
              thinkingConfig: {
                thinkingLevel: "MINIMAL",
              },
            },
          }),
        }
      );

      if (!geminiResponse.ok) {
        const errorDetails = await geminiResponse.text();

        console.error("Gemini API error:", geminiResponse.status, errorDetails);

        return jsonResponse(
          { error: "AI service is temporarily unavailable." },
          502,
          origin
        );
      }

      const geminiData = await geminiResponse.json();

      const generatedText =
        geminiData.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!generatedText) {
        return jsonResponse(
          { error: "AI returned an empty response." },
          502,
          origin
        );
      }

      let lesson;

      try {
        lesson = JSON.parse(generatedText);
      } catch {
        return jsonResponse(
          { error: "AI returned an invalid response." },
          502,
          origin
        );
      }

      if (
        !lesson ||
        !Array.isArray(lesson.moves) ||
        lesson.moves.length !== solution.length ||
        typeof lesson.conclusion !== "string" ||
        !lesson.conclusion.trim()
      ) {
        return jsonResponse(
          { error: "AI returned an incomplete lesson." },
          502,
          origin
        );
      }

      for (let index = 0; index < solution.length; index += 1) {
        const move = lesson.moves[index];

        if (
          !move ||
          move.uci !== solution[index] ||
          !hasExactlyTwoSentences(move.spokenText)
        ) {
          return jsonResponse(
            {
              error:
                `AI returned an invalid two-sentence explanation ` +
                `for move ${index + 1}.`,
            },
            502,
            origin
          );
        }
      }

      return jsonResponse(lesson, 200, origin);
    } catch (error) {
      console.error("Professor AI Worker error:", error);

      return jsonResponse(
        { error: "An unexpected error occurred." },
        500,
        origin
      );
    }
  },
};
