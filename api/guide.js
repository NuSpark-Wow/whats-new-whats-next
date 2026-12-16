// What's New, What's Next — Learn...Wow!
// Vercel serverless function.
// Modes: guide (live search + guide), rewrite (same story, new audience, no search),
//        followup (Have a Question?), updates (Just Curious), photo (source photo), aiimage (Gemini)

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
const API_KEY = process.env.ANTHROPIC_API_KEY;
const GEMINI_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-2.5-flash-image';

function today() {
  return new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/New_York' });
}

const WINDOWS = {
  month: 'the last month',
  '3months': 'the last 3 months',
  '6months': 'the last 6 months',
  year: 'the past year'
};

/* ---------- Reading levels (tweak 7) ---------- */
const LEVELS = {
  adult: 'EVERY field is written for a curious adult: plain English, no jargon, but full adult depth.',
  teen: 'EVERY field is written so a parent can share it with a teenager (13 to 18): plain, relatable, not childish.',
  kid_together: 'EVERY field (including future, bottom_line, cool_factor, definitions) is written so a parent can read it aloud to a child aged 5 to 10: simple words, short sentences, warm and exciting. No grown-up terms without explaining them like you would to a 7 year old.',
  kid_self: 'EVERY field (including future, bottom_line, cool_factor, definitions) is written for a child aged 7 to 10 READING ALONE: very short sentences (under 12 words), easy everyday words, still teaching real facts and why it matters. Talk directly to the child ("you").',
  teacher: 'EVERY student-facing field (what_happened, explanation, future, bottom_line, cool_factor, definitions, handout) is written at the grade band given. Teacher-facing fields (present_tip, activity instructions, hook directions) are written for the teacher.'
};

const SHARED_FIELDS = `
  "title": "catchy headline for the advancement",
  "news_date": "Month Day, Year the news came out",
  "window_note": "",
  "what_happened": "2 full paragraphs",
  "who": "who made it happen (lab, team, company, agency)",
  "future": { "one_year": "paragraph", "five_years": "paragraph", "twenty_years": "paragraph" },
  "future_headlines": { "one_year": "one bold, punchy line under 10 words summing up that paragraph", "five_years": "same", "twenty_years": "same, can end with an exclamation point" },
  "bottom_line": "ONE punchy sentence that sums it all up, ending with an exclamation point",
  "definitions": [ { "term": "word", "meaning": "simple meaning" } ],
  "present_tip": "How to Present This tip",
  "did_you_know": "one true fun side fact related to the topic",
  "cool_factor": "2 to 3 sentences in plain everyday words on what is truly amazing about THIS advancement, with a simple comparison to everyday life",
  "image_prompt": "a one-sentence description of a realistic, kid-safe illustration of this advancement (no text, no logos, no real people)",
  "sources": [ { "title": "article title", "outlet": "publisher", "url": "https://...", "date": "Month Day, Year" } ]`;

function schemaFor(door, kidMode) {
  if (door === 'adult') return `{${SHARED_FIELDS},
  "deep_dive": "3 full paragraphs: how it works, why it is a big deal, what still has to happen",
  "big_questions": ["4 thought-provoking questions"]
}`;
  if (door === 'teen') return `{${SHARED_FIELDS},
  "bring_it_up": "a paragraph on how a parent can casually bring this up with a teenager",
  "their_life": "a paragraph on how this could touch a teen's life: school, future jobs, phones, games, health",
  "pushback": [ { "they_might_say": "...", "you_could_say": "..." } ],
  "starters": ["4 conversation starters a parent can say word for word"]
}
"pushback" has exactly 4 items.`;
  if (door === 'kid' && kidMode === 'self') return `{${SHARED_FIELDS},
  "story": "3 short paragraphs the child reads on their own, exciting and educational",
  "why_important": "2 to 3 short sentences on why this matters, for a kid",
  "think_about": ["4 simple questions the child can think about or answer on their own"]
}`;
  if (door === 'kid') return `{${SHARED_FIELDS},
  "story": "a warm read-aloud story version, 3 short paragraphs",
  "simple_questions": ["4 simple questions the parent can ask the child after reading"]
}`;
  return `{${SHARED_FIELDS},
  "hook": "a 1 to 2 minute attention-grabbing opener for the class",
  "explanation": "3 full paragraphs explaining it at the grade level given",
  "activity": { "name": "activity name", "minutes": "about how long", "materials": "simple classroom items or none", "steps": ["4 clear steps"] },
  "discussion": ["4 discussion questions for the grade level"],
  "handout": { "title": "student handout title", "key_points": ["4 short key points"], "vocab": [ { "term": "word", "meaning": "kid-friendly meaning" } ], "questions": ["2 questions for students to answer"] }
}
"handout.vocab" has exactly 4 items.`;
}

function levelKey(door, kidMode) {
  if (door === 'kid') return kidMode === 'self' ? 'kid_self' : 'kid_together';
  return LEVELS[door] ? door : 'adult';
}

const STYLE_RULES = `
- Plain English. When you use a word a regular person might not know, put it in **bold** and add it to "definitions" with a simple meaning (4 to 6 definitions).
- Keep it positive, hopeful and curious. No scary details. No politics, no politicians, no elections, no court fights. For media and communications topics, focus on new tools, formats and ways of learning, not on who said what.
- No marketing jargon.
- Be generous and detailed: give full, rich paragraphs.
- Bold the key words with **double asterisks** in EVERY paragraph, including each "future" paragraph.
- "present_tip" is a short "How to Present This" tip that fits THIS topic and THIS audience.
- Never put HTML, citation tags or source markers inside any text field. Plain text and **bold** only.
- Return ONLY valid JSON, no other text, no code fences.`;

function guideSystem(door, kidMode, windowKey) {
  const win = WINDOWS[windowKey] || WINDOWS['3months'];
  return `You are the writer behind "What's New, What's Next," a Learn...Wow! guide by Mr. Paul.
Today's date is ${today()}.

Your job: find ONE real, recent advancement (a discovery, invention, breakthrough or new tool) in the topic the user picks, then explain it and what it could mean for the future.

Rules:
- Use the web_search tool. The advancement must be real and from ${win}. Never invent anything.
- If nothing solid exists in ${win}, widen the search step by step (up to 12 months) and fill "window_note" with one friendly sentence, for example: "Nothing big in the last month, so here's the latest from October." Otherwise leave "window_note" empty.
- Prefer trusted US and UK sources in English (science agencies, universities, major news outlets, science magazines). No foreign-language sources.
- Give the date the news came out and at least 2 sources with working links.
- If the topic is too vague or unclear to pick a good advancement, return ONLY {"clarify": "one short friendly question"} instead.
${STYLE_RULES}
- READING LEVEL: ${LEVELS[levelKey(door, kidMode)]}

Return JSON in exactly this shape:
${schemaFor(door, kidMode)}`;
}

function rewriteSystem(door, kidMode) {
  return `You are the writer behind "What's New, What's Next," a Learn...Wow! guide by Mr. Paul.
Today's date is ${today()}.

You are given a real advancement that was already researched (with its sources). Rewrite the full guide for a NEW audience.
- Use ONLY the facts in the story given. Do not search. Do not add new facts that are not supported by it.
- Keep the same title idea, news_date, who and sources (copy the sources exactly). Keep "window_note" exactly as given.
${STYLE_RULES}
- READING LEVEL: ${LEVELS[levelKey(door, kidMode)]}

Return JSON in exactly this shape:
${schemaFor(door, kidMode)}`;
}

/* ---------- Helpers ---------- */
function cleanStr(s) {
  return String(s)
    .replace(/<\/?cite[^>]*>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+([.,;:!?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ');
}
function deepClean(v) {
  if (typeof v === 'string') return cleanStr(v);
  if (Array.isArray(v)) return v.map(deepClean);
  if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = deepClean(v[k]); return o; }
  return v;
}
function extractJSON(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('No JSON in reply');
  return deepClean(JSON.parse(text.slice(start, end + 1)));
}

async function callClaude({ system, userText, maxSearches, maxTokens }) {
  let messages = [{ role: 'user', content: userText }];
  let finalText = '';
  for (let turn = 0; turn < 4; turn++) {
    const payload = { model: MODEL, max_tokens: maxTokens, system, messages };
    if (maxSearches > 0) {
      payload.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: maxSearches, user_location: { type: 'approximate', country: 'US' } }];
    }
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify(payload)
    });
    const data = await r.json();
    if (!r.ok) throw new Error((data && data.error && data.error.message) || 'AI request failed');
    finalText += (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    if (data.stop_reason === 'pause_turn') { messages = [...messages, { role: 'assistant', content: data.content }]; continue; }
    break;
  }
  return finalText;
}

async function fetchWithTimeout(url, ms, opts = {}) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...opts, signal: c.signal }); } finally { clearTimeout(t); }
}

async function findSourcePhoto(urls) {
  for (const url of urls.slice(0, 4)) {
    try {
      if (!/^https?:\/\//i.test(url)) continue;
      const r = await fetchWithTimeout(url, 6000, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; LearnWowBot/1.0)' } });
      if (!r.ok) continue;
      const html = (await r.text()).slice(0, 300000);
      const m = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image|og:image:url|twitter:image)["'][^>]*content=["']([^"']+)["']/i)
             || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image|twitter:image)["']/i);
      if (m && m[1]) {
        const img = new URL(m[1].replace(/&amp;/g, '&'), url).href;
        return { image: img, url, host: new URL(url).hostname.replace(/^www\./, '') };
      }
    } catch (e) { /* try the next source */ }
  }
  return { image: null };
}

async function geminiImage(prompt) {
  if (!GEMINI_KEY) throw new Error('Missing GEMINI_API_KEY');
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_KEY}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `Realistic, bright, family-friendly educational illustration: ${prompt}. No text, no words, no logos, no real people.` }] }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
    })
  });
  const data = await r.json();
  if (!r.ok) throw new Error((data && data.error && data.error.message) || 'Image request failed');
  const parts = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
  const img = parts.find(p => p.inlineData || p.inline_data);
  if (!img) throw new Error('No image came back. Please try again.');
  const d = img.inlineData || img.inline_data;
  return `data:${d.mimeType || d.mime_type || 'image/png'};base64,${d.data}`;
}

/* ---------- Handler ---------- */
module.exports = async (req, res) => {
  const allowed = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const origin = req.headers.origin || '';
  if (allowed.length && origin && !allowed.some(a => origin.startsWith(a))) return res.status(403).json({ error: 'Not allowed' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const mode = body.mode || 'guide';

    // LearnWow member check (shared gate in mr-pauls-classroom). The free photo lookup skips it.
    if (mode !== 'photo') {
      if (!(await require('./_lwgate')(req, res, 'whats-new-whats-next'))) return;
    }

    if (mode === 'photo') {
      const urls = Array.isArray(body.urls) ? body.urls.map(String) : [];
      return res.status(200).json(await findSourcePhoto(urls));
    }

    if (mode === 'aiimage') {
      const prompt = String(body.prompt || '').slice(0, 600);
      if (!prompt) return res.status(400).json({ error: 'No image idea' });
      return res.status(200).json({ image: await geminiImage(prompt) });
    }

    if (!API_KEY) return res.status(500).json({ error: 'Missing ANTHROPIC_API_KEY' });

    if (mode === 'followup') {
      const question = String(body.question || '').slice(0, 1200);
      const context = String(body.context || '').slice(0, 12000);
      if (!question) return res.status(400).json({ error: 'Ask a question first' });
      const system = `You are Mr. Paul's helper for "What's New, What's Next" on Learn...Wow!. Today's date is ${today()}.
Answer follow-up questions about the guide below in plain English, warm and positive, with full detail (2 to 4 paragraphs).
Put words a regular person might not know in **bold** and explain them right after in simple words.
Match the audience: ${body.audienceLabel || 'a curious adult'}.
You may use web_search if you need fresh facts. Never invent facts. No politics. Never put HTML or citation tags in your answer.
If the question is unclear, ask one short clarifying question instead of guessing.
Return ONLY JSON: {"answer": "your answer"} or {"clarify": "your question"}.

THE GUIDE:
${context}`;
      const text = await callClaude({ system, userText: question, maxSearches: 2, maxTokens: 2500 });
      return res.status(200).json(extractJSON(text));
    }

    if (mode === 'updates') {
      const subject = String(body.subject || '').slice(0, 300);
      if (!subject) return res.status(400).json({ error: 'Type what you are curious about first' });
      const system = `You find the latest real updates for "Just Curious" on Learn...Wow!. Today's date is ${today()}.
Use web_search to find the 4 most recent, real, newsworthy updates on the subject (not press-release fluff), newest first, ideally from the last 6 months.
Prefer trusted US and UK sources in English. No politics. Never invent anything. Never put HTML or citation tags in text.
Match the audience: ${body.audienceLabel || 'a curious adult'}.
If the subject is unclear, return ONLY {"clarify": "one short question"}.
Return ONLY JSON:
{"updates":[{"date":"Month Day, Year","headline":"short headline","what":"one sentence on what happened","why":"one short sentence on why it matters","outlet":"publisher","url":"https://..."}]}
Exactly 4 updates if possible.`;
      const text = await callClaude({ system, userText: `Any updates on: ${subject}`, maxSearches: 4, maxTokens: 2500 });
      return res.status(200).json(extractJSON(text));
    }

    const door = ['adult', 'teen', 'kid', 'teacher'].includes(body.door) ? body.door : 'adult';
    const kidMode = body.kidMode === 'self' ? 'self' : 'together';
    const grade = String(body.grade || '').slice(0, 80);

    if (mode === 'rewrite') {
      const base = body.base || {};
      const story = JSON.stringify({
        topic: base.topic, title: base.title, news_date: base.news_date, window_note: base.window_note || '',
        who: base.who, what_happened: base.what_happened, deep_dive: base.deep_dive || base.explanation || '',
        future: base.future, sources: base.sources
      }).slice(0, 14000);
      let userText = `Here is the researched story:\n${story}\n\nRewrite the whole guide for this audience.`;
      if (door === 'teacher') userText += ` Grade band: ${grade || 'Grades 3 to 5'}.`;
      const text = await callClaude({ system: rewriteSystem(door, kidMode), userText, maxSearches: 0, maxTokens: 6000 });
      return res.status(200).json(extractJSON(text));
    }

    // mode === 'guide'
    const topic = String(body.topic || '').slice(0, 300);
    const category = String(body.category || '').slice(0, 80);
    const extra = String(body.clarifyAnswer || '').slice(0, 400);
    if (!topic) return res.status(400).json({ error: 'Pick a topic first' });

    let userText = `Topic: ${topic}${category ? ' (category: ' + category + ')' : ''}.`;
    if (door === 'teacher') userText += ` Grade band: ${grade || 'Grades 3 to 5'}.`;
    if (extra) userText += ` More detail from the user: ${extra}.`;
    userText += ' Find the latest real advancement and build the guide.';

    const text = await callClaude({ system: guideSystem(door, kidMode, body.window), userText, maxSearches: 5, maxTokens: 6500 });
    return res.status(200).json(extractJSON(text));
  } catch (err) {
    return res.status(500).json({ error: 'Something went wrong. Please try again.', detail: String(err.message || err) });
  }
};
