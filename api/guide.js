// What's New, What's Next — Learn...Wow!
// Vercel serverless function: finds a real, recent advancement with live web search
// and turns it into a guide for one of four doors.

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
const API_KEY = process.env.ANTHROPIC_API_KEY;

function today() {
  return new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/New_York' });
}

const BASE_RULES = `
You are the writer behind "What's New, What's Next," a Learn...Wow! guide by Mr. Paul.
Today's date is ${today()}.

Your job: find ONE real, recent advancement (a discovery, invention, breakthrough or new tool) in the topic the user picks, then explain it and what it could mean for the future.

Rules:
- Use the web_search tool. The advancement must be real and recent (ideally within the last 6 months, never older than 12 months). Never invent anything.
- Prefer trusted US and UK sources in English (science agencies, universities, major news outlets, science magazines). No foreign-language sources.
- Every guide gives the date the news came out and at least 2 sources with working links.
- Plain English. When you use a word a regular person might not know, put it in **bold** and add it to "definitions" with a simple meaning.
- Keep it positive, hopeful and curious. No scary details. No politics, no politicians, no elections, no court fights. For media and communications topics, focus on new tools, formats and ways of learning, not on who said what.
- No marketing jargon.
- Be generous and detailed: these guides are meant to be read aloud or presented, so give full, rich paragraphs.
- "present_tip" is a short "How to Present This" tip that fits THIS topic and THIS audience (for example: space = show a photo first; AI or robots = kids may worry about jobs, keep it hopeful; medicine = keep it general).
- "did_you_know" is one true, fun fact related to the advancement.
- If the topic is too vague or unclear to pick a good advancement, return ONLY {"clarify": "one short friendly question"} instead.

Return ONLY valid JSON, no other text, no code fences.
`;

const SHARED_FIELDS = `
  "title": "catchy headline for the advancement",
  "news_date": "Month Day, Year the news came out",
  "what_happened": "2 full paragraphs in plain English",
  "who": "who made it happen (lab, team, company, agency)",
  "future": { "one_year": "paragraph", "five_years": "paragraph", "twenty_years": "paragraph" },
  "definitions": [ { "term": "word", "meaning": "simple meaning" } ],
  "present_tip": "How to Present This tip",
  "did_you_know": "one true fun fact",
  "sources": [ { "title": "article title", "outlet": "publisher", "url": "https://...", "date": "Month Day, Year" } ]`;

const DOOR_SCHEMAS = {
  adult: `{${SHARED_FIELDS},
  "deep_dive": "3 full paragraphs: how it works, why it is a big deal, what still has to happen",
  "big_questions": ["4 thought-provoking questions to think about"]
}
Audience: a curious adult reading for their own interest. Write at an adult level, still plain English.`,

  teen: `{${SHARED_FIELDS},
  "bring_it_up": "a paragraph on how a parent can casually bring this up with a teenager (car ride, dinner, a video to share)",
  "their_life": "a paragraph on how this could touch a teen's life: school, future jobs, phones, games, health",
  "pushback": [ { "they_might_say": "something a teen might say", "you_could_say": "a calm, friendly reply" } ],
  "starters": ["4 conversation starters a parent can say word for word"]
}
Audience: a parent who will talk about this with a teenager (13 to 18). "pushback" has exactly 4 items.`,

  kid: `{${SHARED_FIELDS},
  "story": "a warm read-aloud story version, 3 short paragraphs, written for ages 5 to 10, simple words, fun and exciting",
  "simple_questions": ["4 simple questions to ask the child after reading"]
}
Audience: a parent reading aloud to a young child (5 to 10). Keep "what_happened" and "future" simple too.`,

  teacher: `{${SHARED_FIELDS},
  "hook": "a 1 to 2 minute attention-grabbing opener for the class",
  "explanation": "3 full paragraphs explaining it at the grade level given",
  "activity": { "name": "activity name", "minutes": "about how long", "materials": "what is needed (simple classroom items or none)", "steps": ["4 clear steps"] },
  "discussion": ["4 discussion questions for the grade level"],
  "handout": { "title": "student handout title", "key_points": ["4 short key points"], "vocab": [ { "term": "word", "meaning": "kid-friendly meaning" } ], "questions": ["2 questions for students to answer"] }
}
Audience: a teacher presenting to a class. Match every part to the grade band given. "handout.vocab" has exactly 4 items.`
};

function extractJSON(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('No JSON in reply');
  return JSON.parse(text.slice(start, end + 1));
}

async function callClaude({ system, userText, maxSearches, maxTokens }) {
  let messages = [{ role: 'user', content: userText }];
  let finalText = '';
  for (let turn = 0; turn < 4; turn++) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: maxTokens,
        system,
        messages,
        tools: [{
          type: 'web_search_20250305',
          name: 'web_search',
          max_uses: maxSearches,
          user_location: { type: 'approximate', country: 'US' }
        }]
      })
    });
    const data = await r.json();
    if (!r.ok) throw new Error((data && data.error && data.error.message) || 'AI request failed');
    const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    finalText += text;
    if (data.stop_reason === 'pause_turn') {
      messages = [...messages, { role: 'assistant', content: data.content }];
      continue;
    }
    break;
  }
  return finalText;
}

module.exports = async (req, res) => {
  // Optional domain lock: set ALLOWED_ORIGINS in Vercel (comma separated) to turn it on.
  const allowed = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const origin = req.headers.origin || '';
  if (allowed.length && origin && !allowed.some(a => origin.startsWith(a))) {
    return res.status(403).json({ error: 'Not allowed' });
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  if (!API_KEY) return res.status(500).json({ error: 'Missing ANTHROPIC_API_KEY' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const mode = body.mode || 'guide';

    if (mode === 'followup') {
      const question = String(body.question || '').slice(0, 1200);
      const context = String(body.context || '').slice(0, 12000);
      if (!question) return res.status(400).json({ error: 'Ask a question first' });
      const system = `You are Mr. Paul's helper for "What's New, What's Next" on Learn...Wow!. Today's date is ${today()}.
Answer follow-up questions about the guide below in plain English, warm and positive, with full detail (2 to 4 paragraphs).
Put words a regular person might not know in **bold** and explain them right after in simple words.
Match the audience: ${body.audienceLabel || 'a curious adult'}.
You may use web_search if you need fresh facts. Never invent facts. No politics.
If the question is unclear, ask one short clarifying question instead of guessing.
Return ONLY JSON: {"answer": "your answer"} or {"clarify": "your question"}.

THE GUIDE:
${context}`;
      const text = await callClaude({ system, userText: question, maxSearches: 2, maxTokens: 2500 });
      return res.status(200).json(extractJSON(text));
    }

    const door = DOOR_SCHEMAS[body.door] ? body.door : 'adult';
    const topic = String(body.topic || '').slice(0, 200);
    const category = String(body.category || '').slice(0, 80);
    const grade = String(body.grade || '').slice(0, 80);
    const extra = String(body.clarifyAnswer || '').slice(0, 400);
    if (!topic) return res.status(400).json({ error: 'Pick a topic first' });

    const system = BASE_RULES + '\nReturn JSON in exactly this shape:\n' + DOOR_SCHEMAS[door];
    let userText = `Topic: ${topic}${category ? ' (category: ' + category + ')' : ''}.`;
    if (door === 'teacher') userText += ` Grade band: ${grade || 'Grades 3 to 5'}.`;
    if (extra) userText += ` More detail from the user: ${extra}.`;
    userText += ' Find the latest real advancement and build the guide.';

    const text = await callClaude({ system, userText, maxSearches: 5, maxTokens: 6000 });
    const json = extractJSON(text);
    return res.status(200).json(json);
  } catch (err) {
    return res.status(500).json({ error: 'Something went wrong. Please try again.', detail: String(err.message || err) });
  }
};
