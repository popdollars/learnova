// @ts-nocheck
import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import multer from "multer";

import { requireAuth } from "../middleware/auth.js";
import { createAdminSupabaseClient } from "./supabase.js";
import { generateAIResponse } from "./aiRouter.js";
import { extractDocumentText } from "./documentProcessor.js";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readText(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function groupKey(user: any): string {
  const school = String(user.user_metadata?.institution || "default_school").trim().toLowerCase();
  const faculty = String(user.user_metadata?.faculty || "default_faculty").trim().toLowerCase();
  const year = String(user.user_metadata?.academic_year || "default_class").trim().toLowerCase();
  return `${school}::${faculty}::${year}`;
}

function hashText(text: string): string {
  return crypto.createHash("md5").update(text.trim().toLowerCase()).digest("hex");
}

async function signPath(supabase: any, path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from("documents").createSignedUrl(path, 3600);
  if (error) return null;
  return data?.signedUrl ?? null;
}

async function processDocument(documentId: string, buffer: Buffer, mimeType: string, fileName: string) {
  const admin = createAdminSupabaseClient();
  try {
    const extracted = await extractDocumentText(buffer, mimeType, fileName);
    const text = (extracted.text ?? "").trim();
    if (text.length < 10) throw new Error("Extraction too small");

    await admin.from("documents").update({
      extracted_text: text.slice(0, 50000),
      processing_status: "completed",
      processed_at: new Date().toISOString(),
      processing_error: null,
    }).eq("id", documentId);

    return { processing_status: "completed" as const };
  } catch (err: any) {
    await admin.from("documents").update({ processing_status: "failed" }).eq("id", documentId);
    throw err;
  }
}

function safeParseJson(raw: string): any {
  if (!raw) throw new Error("Empty AI response");
  let cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    let slice = start !== -1 ? cleaned.slice(start, end !== -1 ? end + 1 : undefined) : cleaned;
    try {
      return JSON.parse(slice);
    } catch {
      let inStr = false, escaped = false;
      const stack: string[] = [];
      for (let i = 0; i < slice.length; i++) {
        const ch = slice[i];
        if (escaped) { escaped = false; continue; }
        if (ch === "\\") { escaped = true; continue; }
        if (ch === '"') { inStr = !inStr; continue; }
        if (inStr) continue;
        if (ch === "{") stack.push("}");
        else if (ch === "[") stack.push("]");
        else if (ch === "}" || ch === "]") {
          if (stack.length && stack[stack.length - 1] === ch) stack.pop();
        }
      }
      if (inStr) slice += '"';
      while (stack.length) slice += stack.pop();
      slice = slice.replace(/,\s*([}\]])/g, "$1");
      return JSON.parse(slice);
    }
  }
}

function summaryClean(input: string, maxWords = 160): string {
  if (!input) return "";
  let s = String(input);
  s = s.replace(/^#+\s*/gm, "");
  s = s.replace(/```[\s\S]*?```/g, "");
  s = s.replace(/\*\*/g, "");
  s = s.replace(/^\s*[-*]\s+/gm, "");
  s = s
    .split("\n")
    .filter((line) => {
      const l = line.trim().toLowerCase();
      if (!l) return true;
      if (l.startsWith("welcome to")) return false;
      if (l.startsWith("feel free")) return false;
      if (l.startsWith("let me know if")) return false;
      if (l.startsWith("hope this helps")) return false;
      if (l.startsWith("could you please share")) return false;
      if (l.startsWith("what specific")) return false;
      return true;
    })
    .join("\n")
    .trim();
  const words = s.split(/\s+/).filter(Boolean);
  if (words.length > maxWords) s = words.slice(0, maxWords).join(" ") + "…";
  return s;
}

function mapQuiz(q: any) {
  return {
    question: String(q?.question || ""),
    options: Array.isArray(q?.options) && q.options.length >= 2 ? q.options.map(String) : ["Yes", "No"],
    correctIndex: Number.isFinite(q?.correctIndex) ? q.correctIndex : 0,
    feedback: String(q?.feedback || ""),
  };
}

const PLAIN_ENGLISH_RULES = `
PLAIN-ENGLISH RULES:
- Write like you are explaining to a first-year student. Short sentences. One idea per sentence.
- If you use a technical word from the notes, explain it in one short line right after.
- No "Welcome to…", "Feel free to…", "Let me know…", "Hope this helps…".
- No markdown headings (##, ###). No code fences.
- Keep it tight. Short = better.
`;

const JSON_ONLY_RULE = `Output ONLY one valid JSON object matching the schema. Start with "{". End with "}". Nothing before, nothing after. No markdown, no code fences.`;

function docHashFor(gk: string, language: string, goal: string, sourceText: string): string {
  return crypto
    .createHash("md5")
    .update(gk + "::pathway10::" + language + "::" + hashText((goal || "") + "::" + sourceText))
    .digest("hex");
}

const KEY = {
  outline: (h: string, lang: string) => `${h}::outline::${lang}`,
  unit: (h: string, lang: string, unitId: string) => `${h}::unit::${lang}::${unitId}`,
  exam: (h: string, lang: string) => `${h}::exam::${lang}`,
  extra: (h: string, lang: string, unitId: string, kind: string) => `${h}::extra::${lang}::${unitId}::${kind}`,
};

async function cacheGet(supabase: any, topicHash: string): Promise<any | null> {
  const { data } = await supabase
    .from("ai_knowledge_base")
    .select("ai_response")
    .eq("topic_hash", topicHash)
    .maybeSingle();
  if (!data?.ai_response) return null;
  try { return JSON.parse(data.ai_response); } catch { return null; }
}

async function cacheSet(supabase: any, user: any, topicHash: string, payload: any, originalQuestion: string) {
  await supabase.from("ai_knowledge_base").insert({
    institution: "shared",
    faculty: String(user.user_metadata?.faculty || "General"),
    academic_year: String(user.user_metadata?.academic_year || "Year 1"),
    topic_hash: topicHash,
    original_question: originalQuestion,
    ai_response: JSON.stringify(payload),
  });
}

/* PHASE 1 — OUTLINE ONLY */

function buildOutlinePrompt(langWord: string, minUnits: number, maxUnits: number, sourceText: string): string {
  return `You are a strict JSON API. You output ONLY one JSON object — no prose, no markdown, no code fences.

LANGUAGE: ${langWord}.

${PLAIN_ENGLISH_RULES}

${JSON_ONLY_RULE}

SCHEMA:
{
  "topic": "string",
  "title": "string",
  "estimatedMinutes": 15,
  "units": [
    { "id": "u1", "number": 1, "title": "Short unit title from the document", "description": "One short sentence: what this unit is about." }
  ]
}

HARD RULES:
- units: ${minUnits} to ${maxUnits} distinct units matching the real sections of SOURCE.
- Title: short (max 10 words), plain English.
- Description: one sentence, plain English, max 20 words.
- Do NOT write summaries, quizzes, or definitions here. Only the outline.
- Do NOT invent sections. Use the document's real structure.
- No "Welcome to…". No markdown. No code fences.

SOURCE:
${sourceText}`;
}

router.post("/ai/generate-pathway", requireAuth, async (req: Request, res: Response) => {
  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;
    const gk = groupKey(user);

    const documentId = typeof req.body?.documentId === "string" ? req.body.documentId : null;
    const courseId = typeof req.body?.courseId === "string" ? req.body.courseId : null;
    const language = typeof req.body?.language === "string" ? req.body.language : "EN";
    const goal = readText(req.body?.goal || req.body?.topic, 150);

    let sourceText = "";
    let title = goal || "Vibe Learning";

    if (documentId || courseId) {
      const id = documentId || courseId;
      const { data: doc } = await supabase
        .from("documents")
        .select("file_name, ai_course_title, extracted_text")
        .eq("id", id)
        .maybeSingle();
      if (doc) {
        title = (doc as any).ai_course_title || doc.file_name || title;
        sourceText = doc.extracted_text || "";
      }
    }
    if (!sourceText && !goal) {
      const { data: docs } = await supabase
        .from("documents")
        .select("file_name, ai_course_title, extracted_text")
        .eq("processing_status", "completed")
        .order("created_at", { ascending: false })
        .limit(1);
      if (docs && docs.length > 0) {
        title = (docs[0] as any).ai_course_title || docs[0].file_name;
        sourceText = docs[0].extracted_text || "";
      }
    }
    if (!sourceText && goal) {
      title = goal;
      sourceText = `Topic: ${goal}. Produce a school-like course outline with real units, each unit briefly described.`;
    }
    if (!sourceText) {
      return res.status(400).json({ success: false, message: "Upload a document or type a topic." });
    }

    const langWord = language === "RW" ? "Kinyarwanda" : language === "FR" ? "French" : "English";
    const h = docHashFor(gk, language, goal, sourceText);
    const outlineKey = KEY.outline(h, language);

    const cached = await cacheGet(supabase, outlineKey);
    if (cached && Array.isArray(cached.units) && cached.units.length > 0) {
      return res.json({ success: true, lesson: cached, cached: true, shared: true, hash: h, language });
    }

    const docLength = sourceText.length;
    const minUnits = docLength > 12000 ? 8 : docLength > 4000 ? 5 : 3;
    const maxUnits = docLength > 12000 ? 12 : docLength > 4000 ? 9 : 6;

    const prompt = buildOutlinePrompt(langWord, minUnits, maxUnits, sourceText.slice(0, 14000));
    const raw = await generateAIResponse("Generate outline pathway10", prompt);

    let outline: any;
    try { outline = safeParseJson(raw); }
    catch { return res.status(502).json({ success: false, message: "AI returned invalid outline JSON. Try again." }); }
    if (!outline || !Array.isArray(outline.units) || outline.units.length === 0) {
      return res.status(502).json({ success: false, message: "AI returned an empty outline. Try again." });
    }

    outline.topic = String(outline.topic || title);
    outline.title = String(outline.title || title);
    outline.estimatedMinutes = Number(outline.estimatedMinutes) || Math.max(8, outline.units.length * 3);
    outline.units = outline.units.map((u: any, i: number) => ({
      id: String(u.id || `u${i + 1}`),
      number: Number.isFinite(u.number) ? u.number : i + 1,
      title: summaryClean(u.title || `Unit ${i + 1}`, 12),
      description: summaryClean(u.description || u.subtitle || "", 26),
    }));

    await cacheSet(supabase, user, outlineKey, outline, `Outline pathway10 (${language}): ${title}`);

    res.json({ success: true, lesson: outline, cached: false, shared: false, hash: h, language });
  } catch (error: any) {
    console.error("Outline error:", error?.message || error);
    res.status(500).json({ success: false, message: "Could not generate outline." });
  }
});

/* PHASE 2 — ONE FULL UNIT */

function buildUnitPrompt(langWord: string, courseTitle: string, unitTitle: string, unitDesc: string, sourceSlice: string): string {
  return `You are a strict JSON API. Output ONLY one JSON object — no prose, no markdown, no code fences.

LANGUAGE: ${langWord}.

${PLAIN_ENGLISH_RULES}

${JSON_ONLY_RULE}

COURSE: ${courseTitle}
UNIT: ${unitTitle}
WHAT THIS UNIT IS ABOUT: ${unitDesc}

SCHEMA:
{
  "summary": "5–7 short sentences covering ALL of this unit's content from the source.",
  "keyPoints": ["4–6 short points, each one exam-worthy fact."],
  "definitions": [{ "term": "…", "definition": "one line", "easy": "even simpler", "analogy": "everyday comparison" }],
  "examples": [{ "title": "Short title", "body": "one concrete example from the source" }],
  "formula": "optional string",
  "tools": ["optional tool names"],
  "diagram": { "type": "flow|architecture|steps|hierarchy", "title": "…", "nodes": [{ "id": "n1", "label": "…", "sub": "…" }], "edges": [{ "from": "n1", "to": "n2", "label": "…" }] },
  "microDrill": [{ "question": "very short rapid-fire MCQ", "options": ["A","B","C","D"], "correctIndex": 0, "feedback": "one line" }],
  "quiz": [{ "question": "unit-level MCQ", "options": ["A","B","C","D"], "correctIndex": 0, "feedback": "one line" }],
  "deep": "8–12 short sentences deeper explanation"
}

HARD RULES:
- summary: 5–7 short sentences, ≤ 120 words, covers ALL content of this unit from SOURCE.
- keyPoints: 4–6 bullets, each ≤ 18 words.
- definitions: 2–4 terms.
- examples: 1–2 concrete from SOURCE.
- microDrill: exactly 3 very short MCQs.
- quiz: exactly 3 MCQs.
- deep: 8–12 short sentences (≤ 180 words).
- diagram: only if the unit has clear steps or structure. Else null.
- Use ONLY facts from SOURCE.
- No "Welcome to…". No markdown. No code fences.

SOURCE (this unit's slice):
${sourceSlice}`;
}

function normalizeUnit(raw: any): any {
  const u: any = {};
  u.summary = summaryClean(raw?.summary || "", 130);
  u.keyPoints = (Array.isArray(raw?.keyPoints) ? raw.keyPoints : []).slice(0, 7).map((x: any) => summaryClean(x, 22));
  u.definitions = (Array.isArray(raw?.definitions) ? raw.definitions : []).slice(0, 5).map((d: any) => ({
    term: summaryClean(d?.term || "", 10),
    definition: summaryClean(d?.definition || "", 30),
    easy: summaryClean(d?.easy || "", 20),
    analogy: summaryClean(d?.analogy || "", 26),
  }));
  u.examples = (Array.isArray(raw?.examples) ? raw.examples : []).slice(0, 4).map((ex: any) => ({
    title: summaryClean(ex?.title || "Example", 10),
    body: summaryClean(ex?.body || "", 55),
  }));
  u.formula = summaryClean(raw?.formula || "", 40);
  u.tools = Array.isArray(raw?.tools) ? raw.tools.slice(0, 8).map(String) : [];
  u.diagram = raw?.diagram && Array.isArray(raw.diagram.nodes) && raw.diagram.nodes.length > 0
    ? {
        type: String(raw.diagram.type || "flow"),
        title: summaryClean(raw.diagram.title || "", 16),
        nodes: raw.diagram.nodes.slice(0, 8).map((n: any, i: number) => ({
          id: String(n.id || `n${i + 1}`),
          label: summaryClean(n.label || "", 12),
          sub: summaryClean(n.sub || "", 16),
        })),
        edges: (Array.isArray(raw.diagram.edges) ? raw.diagram.edges : []).slice(0, 10).map((e: any) => ({
          from: String(e.from || ""),
          to: String(e.to || ""),
          label: summaryClean(e.label || "", 10),
        })),
      }
    : null;
  u.microDrill = (Array.isArray(raw?.microDrill) ? raw.microDrill : []).slice(0, 3).map(mapQuiz);
  u.quiz = (Array.isArray(raw?.quiz) ? raw.quiz : []).slice(0, 4).map(mapQuiz);
  u.deep = summaryClean(raw?.deep || "", 200);
  u.extras = { explainSimple: null, hints: [], extraExamples: [], extraQuizzes: [], extraDiagrams: [], extraDeep: [], analogies: {} };
  return u;
}

router.post("/ai/generate-unit", requireAuth, async (req: Request, res: Response) => {
  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;
    const gk = groupKey(user);

    const documentId = typeof req.body?.documentId === "string" ? req.body.documentId : null;
    const language = typeof req.body?.language === "string" ? req.body.language : "EN";
    const goal = readText(req.body?.goal || req.body?.topic, 150);
    const hashFromClient = readText(req.body?.hash, 64);
    const unitId = readText(req.body?.unitId, 16);
    const unitTitle = readText(req.body?.unitTitle, 120);
    const unitDesc = readText(req.body?.unitDescription, 300);
    const courseTitle = readText(req.body?.courseTitle, 160);

    if (!unitId || !unitTitle) {
      return res.status(400).json({ success: false, message: "unitId and unitTitle required." });
    }

    let sourceText = "";
    if (documentId) {
      const { data: doc } = await supabase.from("documents").select("extracted_text").eq("id", documentId).maybeSingle();
      sourceText = doc?.extracted_text || "";
    }
    if (!sourceText && goal) sourceText = `Topic: ${goal}. Unit: ${unitTitle}. ${unitDesc}`;
    if (!sourceText) return res.status(400).json({ success: false, message: "No source available." });

    const h = hashFromClient || docHashFor(gk, language, goal, sourceText);
    const unitKey = KEY.unit(h, language, unitId);

    const cached = await cacheGet(supabase, unitKey);
    if (cached && cached.summary) {
      return res.json({ success: true, unit: cached, cached: true, shared: true });
    }

    const lower = sourceText.toLowerCase();
    const needle = unitTitle.toLowerCase().slice(0, 30);
    const idx = needle ? lower.indexOf(needle) : -1;
    const start = idx > 0 ? Math.max(0, idx - 1500) : 0;
    const slice = sourceText.slice(start, start + 5000);

    const langWord = language === "RW" ? "Kinyarwanda" : language === "FR" ? "French" : "English";
    const prompt = buildUnitPrompt(langWord, courseTitle || "Vibe Learning", unitTitle, unitDesc, slice);

    const raw = await generateAIResponse("Generate unit pathway10", prompt);
    let parsed: any;
    try { parsed = safeParseJson(raw); }
    catch { return res.status(502).json({ success: false, message: "AI returned invalid unit JSON. Try again." }); }
    if (!parsed || !parsed.summary) {
      return res.status(502).json({ success: false, message: "AI returned an empty unit. Try again." });
    }

    const unit = normalizeUnit(parsed);
    await cacheSet(supabase, user, unitKey, unit, `Unit pathway10 (${language}): ${courseTitle} / ${unitTitle}`);

    res.json({ success: true, unit, cached: false, shared: false });
  } catch (error: any) {
    console.error("Generate unit error:", error?.message || error);
    res.status(500).json({ success: false, message: "Could not generate unit." });
  }
});

/* PHASE 3 — ADD TO UNIT */

function buildAddToPrompt(kind: string, langWord: string, unitTitle: string, unitSummary: string, sourceSlice: string, extraContext: string): string {
  const base = `You are a strict JSON API. Output ONLY one JSON object — no prose, no markdown, no code fences.

LANGUAGE: ${langWord}.

${PLAIN_ENGLISH_RULES}

${JSON_ONLY_RULE}

UNIT: ${unitTitle}
SUMMARY: ${unitSummary}
EXTRA CONTEXT FROM USER: ${extraContext || "(none)"}

SOURCE SLICE:
${sourceSlice}
`;
  switch (kind) {
    case "diagram":
      return base + `\nTASK: produce ONE diagram for this unit.\nSCHEMA:\n{ "diagram": { "type": "flow|architecture|steps|hierarchy", "title": "…", "nodes": [{"id":"n1","label":"…","sub":"…"}], "edges": [{"from":"n1","to":"n2","label":"…"}] } }\nReturn only one JSON object.`;
    case "test":
      return base + `\nTASK: produce a short extra quiz for this unit.\nSCHEMA:\n{ "mcqs": [ { "question": "…", "options": ["A","B","C","D"], "correctIndex": 0, "feedback": "one line" } ] }\nReturn exactly 3 MCQs. Return only one JSON object.`;
    case "example":
      return base + `\nTASK: produce ONE more concrete example for this unit.\nSCHEMA:\n{ "example": { "title": "short title", "body": "one concrete example from the source" } }\nReturn only one JSON object.`;
    case "hint":
      return base + `\nTASK: produce ONE short hint.\nSCHEMA:\n{ "hint": "2–3 short sentences. Encourage. No answer, just the way in." }\nReturn only one JSON object.`;
    case "explain-simple":
      return base + `\nTASK: rewrite the whole unit summary in the simplest possible words.\nSCHEMA:\n{ "explainSimple": "4–6 very short sentences." }\nReturn only one JSON object.`;
    case "analogy":
      return base + `\nTASK: produce ONE real-life analogy for this unit's main idea.\nSCHEMA:\n{ "analogy": "One sentence: 'It's like…'" }\nReturn only one JSON object.`;
    case "deep":
      return base + `\nTASK: expand the unit into a deeper lecture.\nSCHEMA:\n{ "deep": "10–16 short sentences." }\nReturn only one JSON object.`;
    default:
      return base + `\nTASK: produce ONE short useful addition.\nSCHEMA:\n{ "text": "2–4 short sentences." }\nReturn only one JSON object.`;
  }
}

router.post("/ai/add-to-unit", requireAuth, async (req: Request, res: Response) => {
  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;
    const gk = groupKey(user);

    const documentId = typeof req.body?.documentId === "string" ? req.body.documentId : null;
    const language = typeof req.body?.language === "string" ? req.body.language : "EN";
    const goal = readText(req.body?.goal || req.body?.topic, 150);
    const hashFromClient = readText(req.body?.hash, 64);
    const unitId = readText(req.body?.unitId, 16);
    const unitTitle = readText(req.body?.unitTitle, 120);
    const unitSummary = readText(req.body?.unitSummary, 1500);
    const kind = readText(req.body?.kind, 30);
    const extraContext = readText(req.body?.extraContext, 200);

    if (!unitId || !kind) return res.status(400).json({ success: false, message: "unitId and kind are required." });

    let sourceText = "";
    if (documentId) {
      const { data: doc } = await supabase.from("documents").select("extracted_text").eq("id", documentId).maybeSingle();
      sourceText = doc?.extracted_text || "";
    }
    if (!sourceText && goal) sourceText = `Topic: ${goal}. Unit: ${unitTitle}`;
    if (!sourceText) return res.status(400).json({ success: false, message: "No source available." });

    const h = hashFromClient || docHashFor(gk, language, goal, sourceText);
    const extraKey = KEY.extra(h, language, unitId, kind);

    const cached = await cacheGet(supabase, extraKey);
    if (cached) return res.json({ success: true, kind, result: cached, cached: true, shared: true });

    const lower = sourceText.toLowerCase();
    const needle = unitTitle.toLowerCase().slice(0, 30);
    const idx = needle ? lower.indexOf(needle) : -1;
    const start = idx > 0 ? Math.max(0, idx - 1200) : 0;
    const slice = sourceText.slice(start, start + 3500);

    const langWord = language === "RW" ? "Kinyarwanda" : language === "FR" ? "French" : "English";
    const prompt = buildAddToPrompt(kind, langWord, unitTitle, unitSummary, slice, extraContext);

    const raw = await generateAIResponse(`Add ${kind} to unit pathway10`, prompt);
    let parsed: any;
    try { parsed = safeParseJson(raw); }
    catch { return res.status(502).json({ success: false, message: "AI returned invalid JSON. Try again." }); }

    await cacheSet(supabase, user, extraKey, parsed, `Extra ${kind} (${language}): ${unitTitle}`);
    res.json({ success: true, kind, result: parsed, cached: false, shared: false });
  } catch (error: any) {
    console.error("Add to unit error:", error?.message || error);
    res.status(500).json({ success: false, message: "Could not add to unit." });
  }
});

/* ADD A UNIT TO THE OUTLINE */

router.post("/ai/add-unit", requireAuth, async (req: Request, res: Response) => {
  try {
    const language = typeof req.body?.language === "string" ? req.body.language : "EN";
    const prompt = readText(req.body?.prompt, 200);
    const existingTitles = Array.isArray(req.body?.existingTitles)
      ? req.body.existingTitles.slice(0, 20).map((x: any) => readText(x, 80))
      : [];
    const courseTitle = readText(req.body?.courseTitle, 160);

    if (!prompt) return res.status(400).json({ success: false, message: "prompt is required." });

    const langWord = language === "RW" ? "Kinyarwanda" : language === "FR" ? "French" : "English";
    const existing = existingTitles.join(" | ") || "(none)";

    const p = `You are a strict JSON API. Output ONLY one JSON object — no prose, no markdown.

LANGUAGE: ${langWord}.

${PLAIN_ENGLISH_RULES}

${JSON_ONLY_RULE}

COURSE: ${courseTitle}
EXISTING UNIT TITLES (do not duplicate): ${existing}
USER WANTS TO ADD: ${prompt}

SCHEMA:
{ "title": "short title (max 10 words)", "description": "one sentence: what this unit covers (max 20 words)" }

Return only one JSON object.`;

    const raw = await generateAIResponse("Add unit to outline pathway10", p);
    let parsed: any;
    try { parsed = safeParseJson(raw); }
    catch { return res.status(502).json({ success: false, message: "AI returned invalid JSON. Try again." }); }
    if (!parsed?.title) return res.status(502).json({ success: false, message: "AI returned an empty unit. Try again." });

    res.json({
      success: true,
      unit: {
        title: summaryClean(parsed.title, 12),
        description: summaryClean(parsed.description || "", 26),
      },
    });
  } catch (error: any) {
    console.error("Add unit error:", error?.message || error);
    res.status(500).json({ success: false, message: "Could not add unit." });
  }
});

/* PHASE 4 — FINAL EXAM */

function buildExamPrompt(langWord: string, courseTitle: string, unitTitles: string[], unitSummaries: string[]): string {
  const lines = unitTitles.map((t, i) => `${i + 1}. ${t}\n   ${unitSummaries[i] || ""}`).join("\n");
  return `You are a strict JSON API. Output ONLY one JSON object — no prose, no markdown, no code fences.

LANGUAGE: ${langWord}.

${PLAIN_ENGLISH_RULES}

${JSON_ONLY_RULE}

COURSE: ${courseTitle}

UNITS AND SUMMARIES:
${lines}

SCHEMA:
{
  "title": "Final exam",
  "description": "Covers all units",
  "mcqs": [{ "question": "…", "options": ["A","B","C","D"], "correctIndex": 0, "feedback": "one line" }],
  "typed": [{ "question": "short written question", "answer": "short model answer" }]
}

HARD RULES:
- 8 MCQs, 3 typed.
- Each question from a different unit.
- Use only facts from the summaries.
- No "Welcome to…". No markdown. No code fences.`;
}

router.post("/ai/generate-exam", requireAuth, async (req: Request, res: Response) => {
  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;
    const gk = groupKey(user);

    const documentId = typeof req.body?.documentId === "string" ? req.body.documentId : null;
    const language = typeof req.body?.language === "string" ? req.body.language : "EN";
    const goal = readText(req.body?.goal, 150);
    const hashFromClient = readText(req.body?.hash, 64);
    const courseTitle = readText(req.body?.courseTitle, 160);
    const unitTitles = Array.isArray(req.body?.unitTitles) ? req.body.unitTitles.slice(0, 20).map((x: any) => readText(x, 120)) : [];
    const unitSummaries = Array.isArray(req.body?.unitSummaries) ? req.body.unitSummaries.slice(0, 20).map((x: any) => readText(x, 600)) : [];

    if (unitTitles.length === 0) return res.status(400).json({ success: false, message: "unitTitles are required." });

    let sourceText = "";
    if (documentId) {
      const { data: doc } = await supabase.from("documents").select("extracted_text").eq("id", documentId).maybeSingle();
      sourceText = doc?.extracted_text || "";
    }

    const h = hashFromClient || docHashFor(gk, language, goal, sourceText);
    const examKey = KEY.exam(h, language);

    const cached = await cacheGet(supabase, examKey);
    if (cached && Array.isArray(cached.mcqs) && cached.mcqs.length > 0) {
      return res.json({ success: true, exam: cached, cached: true, shared: true });
    }

    const langWord = language === "RW" ? "Kinyarwanda" : language === "FR" ? "French" : "English";
    const prompt = buildExamPrompt(langWord, courseTitle || "Vibe Learning", unitTitles, unitSummaries);

    const raw = await generateAIResponse("Generate exam pathway10", prompt);
    let parsed: any;
    try { parsed = safeParseJson(raw); }
    catch { return res.status(502).json({ success: false, message: "AI returned invalid exam JSON. Try again." }); }

    const exam = {
      title: summaryClean(parsed?.title || "Final exam", 14),
      description: summaryClean(parsed?.description || "Covers all units", 24),
      mcqs: (Array.isArray(parsed?.mcqs) ? parsed.mcqs : []).slice(0, 10).map(mapQuiz),
      typed: (Array.isArray(parsed?.typed) ? parsed.typed : []).slice(0, 4).map((q: any) => ({
        question: summaryClean(q?.question || "", 40),
        answer: summaryClean(q?.answer || "", 60),
      })),
    };

    await cacheSet(supabase, user, examKey, exam, `Exam pathway10 (${language}): ${courseTitle}`);
    res.json({ success: true, exam, cached: false, shared: false });
  } catch (error: any) {
    console.error("Generate exam error:", error?.message || error);
    res.status(500).json({ success: false, message: "Could not generate final exam." });
  }
});

/* ============================================================
   JONATHAN — smart dispatcher with Auto mode
   - Always answers the actual question.
   - Cache first (no credits if already answered).
   - Auto: chooses general vs class from question text.
   - No dumping unrelated formulas. No "could you please share…" filler.
   ============================================================ */

const GREETING_RE = /^(hi|hey|hello|yo|habari|muraho|bonjour|salut|good\s+(morning|afternoon|evening))\b[\s!?.]*$/i;

function greetingReply(lang: string, scope: "class" | "general"): string {
  if (lang === "RW") {
    return scope === "class" ? "Muraho. Ni iki dukomeze ku gice turimo?" : "Muraho. Ni iki dushobora kwiga uyu munsi?";
  }
  if (lang === "FR") {
    return scope === "class" ? "Salut. On reprend le cours ?" : "Salut. Qu'est-ce qu'on révise aujourd'hui ?";
  }
  return scope === "class" ? "Hey. Want to continue this unit?" : "Hey. What do you want to study today?";
}

/* Detect whether a question should use general knowledge instead of the current unit. */
function isGeneralQuestion(q: string): boolean {
  const s = q.toLowerCase().trim();
  // Explicitly refers to the current unit/diagram -> class mode.
  if (/(this unit|this chapter|this diagram|the arrows|this lesson|current unit|current lesson|this formula|this example|this summary|this quiz)/i.test(s)) return false;
  // "explain this" / "explain the diagram" -> class mode.
  if (/^explain (this|the current|the diagram|the formula)/i.test(s)) return false;
  // Anything else that is a direct question about software/how-to/formula/definitions -> general.
  if (/^(what|why|how|where|when|which|who|is|are|do|does|can|could|should|define|difference between|explain)/i.test(s)) return true;
  // Asking about formulas/functions/software tools -> general.
  if (/(sum|average|avg|count|vlookup|hlookup|xlookup|if\s*\(|iferror|index|match|concatenate|trim|round|filter|sort|pivot|chart|graph|formula|function|excel|word|powerpoint|pdf|convert|save|export|print|shortcut)/i.test(s)) return true;
  // Topic of another subject.
  if (/(physics|biology|chemistry|math|geography|history|english|kinyarwanda|french)/i.test(s)) return true;
  return false;
}

router.post("/ai/chat", requireAuth, async (req: Request, res: Response) => {
  const userMessage = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!userMessage) return res.status(400).json({ success: false, message: "Message is required." });

  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;
    const gk = groupKey(user);

    const sessionContext = req.body?.sessionContext || {};
    const modeIn = String(req.body?.chatMode || sessionContext.scope || "auto").toLowerCase();
    const requestedMode: "auto" | "class" | "general" =
      modeIn === "general" ? "general" : modeIn === "class" ? "class" : "auto";

    const sessionLang = readText(sessionContext.lang, 4) || "EN";
    const langWord = sessionLang === "RW" ? "Kinyarwanda" : sessionLang === "FR" ? "French" : "English";

    const treatAsGeneral =
      requestedMode === "general" ||
      (requestedMode === "auto" && isGeneralQuestion(userMessage));

    if (GREETING_RE.test(userMessage)) {
      return res.status(200).json({
        success: true,
        reply: greetingReply(sessionLang, treatAsGeneral ? "general" : "class"),
        cached: false,
      });
    }

    const documentId = typeof req.body?.documentId === "string" && UUID_PATTERN.test(req.body.documentId) ? req.body.documentId : null;
    const courseTitle = readText(sessionContext.courseTitle, 160);
    const unitIndex = Number.isFinite(sessionContext.unitIndex) ? Number(sessionContext.unitIndex) : 0;
    const unit = sessionContext.unit || {};
    const unitTitle = readText(unit.title, 200);
    const unitSummary = readText(unit.summary, 1500);
    const unitKeyPoints = Array.isArray(unit.keyPoints) ? unit.keyPoints.slice(0, 12).map((x: any) => readText(x, 300)) : [];
    const unitDeep = readText(unit.deep, 4000);
    const hasUnitContext = !!unitTitle || !!unitSummary || unitKeyPoints.length > 0 || !!unitDeep || !!documentId;

    if (!treatAsGeneral && requestedMode === "class" && !hasUnitContext) {
      const reply =
        sessionLang === "RW"
          ? "Nta somo urimo. Fungura isomo muri My Class, cyangwa mbwira ikiganiro ushaka kwiga."
          : sessionLang === "FR"
            ? "Aucun cours ouvert. Ouvre My Class, ou dis-moi un sujet à réviser."
            : "No class is open yet. Open a course from My Class, or tell me a topic to study.";
      return res.status(200).json({ success: true, reply, cached: false });
    }

    const stepKey = treatAsGeneral
      ? hashText("general::" + userMessage.toLowerCase())
      : hashText(courseTitle + "::" + unitIndex + "::" + unitTitle + "::class");
    const questionHash = crypto
      .createHash("md5")
      .update(gk + (treatAsGeneral ? "::chatgen14::" : "::chat14::") + stepKey + "::" + sessionLang + "::" + userMessage.toLowerCase())
      .digest("hex");

    const { data: cached } = await supabase.from("ai_knowledge_base").select("ai_response").eq("topic_hash", questionHash).maybeSingle();
    if (cached?.ai_response) {
      try { return res.status(200).json({ success: true, ...JSON.parse(cached.ai_response), cached: true }); }
      catch { return res.status(200).json({ success: true, reply: cached.ai_response, cached: true }); }
    }

    let docContext = "";
    if (documentId && !treatAsGeneral) {
      const { data: doc } = await supabase.from("documents").select("file_name, extracted_text").eq("id", documentId).maybeSingle();
      if (doc?.extracted_text) {
        const text = String(doc.extracted_text);
        const idx = unitTitle ? text.toLowerCase().indexOf(unitTitle.toLowerCase()) : -1;
        const start = idx > 0 ? Math.max(0, idx - 1200) : 0;
        docContext = `\nSOURCE (${doc.file_name}):\n${text.slice(start, start + 3500)}`;
      }
    }

    const generalPrompt = `You are Jonathan, a smart study partner for Rwandan university students.
The student asked a GENERAL question. Answer ONLY that question. Do not dump unrelated formulas or topics.

Reply in ${langWord}.
${PLAIN_ENGLISH_RULES}

STRICT RULES:
- Read the question carefully. Reply with the exact answer.
- For "how to …" questions: give short step-by-step instructions (numbered list, one action per line).
- For "formula" questions: give the exact formula and one tiny example.
- For "what is / define": one-line definition, then one short example.
- Do NOT mention VLOOKUP or SUM unless the question is actually about VLOOKUP or SUM.
- Do NOT say "could you share the specific question" or "what would you like help with". Just answer.
- REPLY LENGTH: 40–120 words.`;

    const classPrompt = `You are Jonathan, a Rwandan university lecturer teaching the current unit.

Reply in ${langWord}.
${PLAIN_ENGLISH_RULES}

CURRENT UNIT:
Course: ${courseTitle || "Vibe Learning"}
Unit: ${unitIndex + 1}${unitTitle ? " — " + unitTitle : ""}
Summary: ${unitSummary || "(none)"}
Key points: ${unitKeyPoints.join("; ") || "(none)"}
Deep notes: ${unitDeep || "(none)"}
${docContext}

RULES:
- If the question is about the current unit, answer from the unit block.
- If the question is clearly a different topic (not in this unit), still answer the question directly first, then one line: "Not in this unit — general answer." 
- Do not force unrelated formulas.
- Do not say "could you share the specific question".
- REPLY LENGTH: 40–120 words.`;

    const systemPrompt = treatAsGeneral ? generalPrompt : classPrompt;
    const raw = await generateAIResponse(userMessage, systemPrompt);
    const reply = summaryClean(raw || "", treatAsGeneral ? 160 : 140) || "I don't have a reliable answer for that yet.";

    await supabase.from("ai_knowledge_base").insert({
      institution: String(user.user_metadata?.institution || "default_school"),
      faculty: String(user.user_metadata?.faculty || "default_faculty"),
      academic_year: String(user.user_metadata?.academic_year || "default_class"),
      topic_hash: questionHash,
      original_question: `[${treatAsGeneral ? "general" : "class"}] ${courseTitle} / ${unitTitle}: ${userMessage}`,
      ai_response: JSON.stringify({ reply }),
    });

    res.status(200).json({ success: true, reply, cached: false });
  } catch (error) {
    console.error("AI chat error:", error);
    res.status(500).json({ success: false, message: "AI failed to respond. Try again in a moment." });
  }
});

router.post("/ai/chat-general", requireAuth, async (req: Request, res: Response) => {
  const userMessage = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!userMessage) return res.status(400).json({ success: false, message: "Message is required." });
  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;
    const gk = groupKey(user);
    const lang = readText(req.body?.lang, 4) || "EN";
    const langWord = lang === "RW" ? "Kinyarwanda" : lang === "FR" ? "French" : "English";

    if (GREETING_RE.test(userMessage)) {
      return res.status(200).json({ success: true, reply: greetingReply(lang, "general"), cached: false });
    }

    const hash = crypto.createHash("md5").update(gk + "::general14::" + lang + "::" + userMessage.toLowerCase()).digest("hex");
    const { data: cached } = await supabase.from("ai_knowledge_base").select("ai_response").eq("topic_hash", hash).maybeSingle();
    if (cached?.ai_response) return res.status(200).json({ success: true, reply: cached.ai_response, cached: true });

    const systemPrompt = `You are Jonathan, a smart study partner for Rwandan university students (Home page).

Reply in ${langWord}.
${PLAIN_ENGLISH_RULES}

STRICT RULES:
- Read the question carefully. Reply with the exact answer.
- For "how to" questions: numbered steps, one action per line.
- For "formula" questions: exact formula + one tiny example.
- Do NOT dump unrelated formulas or topics.
- Do NOT say "could you share the specific question".
- REPLY LENGTH: 40–120 words.`;

    const reply = await generateAIResponse(userMessage, systemPrompt);
    const finalReply = summaryClean(reply || "", 160) || "I couldn't produce a reliable answer.";

    await supabase.from("ai_knowledge_base").insert({
      institution: String(user.user_metadata?.institution || "default_school"),
      faculty: String(user.user_metadata?.faculty || "default_faculty"),
      academic_year: String(user.user_metadata?.academic_year || "default_class"),
      topic_hash: hash,
      original_question: "General: " + userMessage,
      ai_response: finalReply,
    });

    res.status(200).json({ success: true, reply: finalReply, cached: false });
  } catch (error: any) {
    console.error("General chat error:", error);
    res.status(500).json({ success: false, message: "AI failed to respond. Try again in a moment." });
  }
});

router.post("/ai/expand-deep", requireAuth, async (req: Request, res: Response) => {
  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;
    const gk = groupKey(user);
    const documentId = typeof req.body?.documentId === "string" && UUID_PATTERN.test(req.body.documentId) ? req.body.documentId : null;
    const courseTitle = readText(req.body?.courseTitle, 160);
    const unitIndex = Number.isFinite(req.body?.unitIndex) ? Number(req.body.unitIndex) : 0;
    const unit = req.body?.unit || {};
    const lang = readText(req.body?.lang, 4) || "EN";
    const langWord = lang === "RW" ? "Kinyarwanda" : lang === "FR" ? "French" : "English";

    const cacheKey = hashText(gk + "::deep10::" + lang + "::" + courseTitle + "::" + unitIndex + "::" + String(unit.title || ""));
    const { data: cached } = await supabase.from("ai_knowledge_base").select("ai_response").eq("topic_hash", cacheKey).maybeSingle();
    if (cached?.ai_response) {
      try { return res.json({ success: true, ...JSON.parse(cached.ai_response), cached: true }); } catch {}
    }

    let docContext = "";
    if (documentId) {
      const { data: doc } = await supabase.from("documents").select("extracted_text").eq("id", documentId).maybeSingle();
      if (doc?.extracted_text) docContext = `\nSOURCE EXCERPT:\n${String(doc.extracted_text).slice(0, 5000)}`;
    }

    const prompt = `You are a strict JSON API.\nLANGUAGE: ${langWord}.\n${PLAIN_ENGLISH_RULES}\n${JSON_ONLY_RULE}\nSCHEMA:\n{ "deep": "10–14 short sentences", "examples": [{ "title": "…", "body": "…" }], "formula": "optional", "quiz": [{ "question": "…", "options": ["A","B","C","D"], "correctIndex": 0, "feedback": "…" }] }\nUNIT: ${unit.title || ""}\nSummary: ${unit.summary || ""}\n${docContext}`;

    const raw = await generateAIResponse("Expand deep dive pathway10", prompt);
    let payload: any;
    try { payload = safeParseJson(raw); } catch { payload = { deep: raw }; }
    if (payload?.deep) payload.deep = summaryClean(payload.deep, 220);

    await supabase.from("ai_knowledge_base").insert({
      institution: String(user.user_metadata?.institution || "default_school"),
      faculty: String(user.user_metadata?.faculty || "default_faculty"),
      academic_year: String(user.user_metadata?.academic_year || "default_class"),
      topic_hash: cacheKey,
      original_question: `Deep ${courseTitle} / ${unit.title}`,
      ai_response: JSON.stringify(payload),
    });

    res.json({ success: true, ...payload, cached: false });
  } catch (error: any) {
    console.error("Expand deep error:", error?.message || error);
    res.status(500).json({ success: false, message: "Could not expand Deep Dive." });
  }
});

router.post("/ai/generate-test", requireAuth, async (req: Request, res: Response) => {
  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;
    const gk = groupKey(user);
    const docId = typeof req.body?.documentId === "string" ? req.body.documentId : null;
    let sourceText = "";
    let testKey = "";

    if (docId) {
      const { data: doc } = await supabase.from("documents").select("extracted_text").eq("id", docId).maybeSingle();
      if (doc?.extracted_text) { sourceText = doc.extracted_text; testKey = gk + "::test10::" + hashText(sourceText); }
    }
    if (!sourceText) {
      const { data: docs } = await supabase.from("documents").select("extracted_text").eq("processing_status", "completed").order("created_at", { ascending: false }).limit(1);
      if (!docs || docs.length === 0) return res.status(400).json({ success: false, message: "Upload a document first." });
      sourceText = docs[0].extracted_text || "";
      testKey = gk + "::test10::" + hashText(sourceText);
    }

    const testHash = crypto.createHash("md5").update(testKey).digest("hex");
    const { data: existingTest } = await supabase.from("ai_knowledge_base").select("ai_response").eq("topic_hash", testHash).maybeSingle();
    if (existingTest) {
      try { return res.json({ success: true, test: JSON.parse(existingTest.ai_response), cached: true }); } catch {}
    }

    const prompt = `Generate a short test from the source below.\n${PLAIN_ENGLISH_RULES}\n${JSON_ONLY_RULE}\nSCHEMA:\n{"mcqs":[{"question":"…","options":["A","B","C","D"],"correctIndex":0,"feedback":"…"}],"typed":[{"question":"…","answer":"…"}]}\nRULES: 5 MCQs, 2 typed. Short sentences.\nSOURCE:\n${sourceText.slice(0, 6000)}`;

    const rawReply = await generateAIResponse("Generate test pathway10", prompt);
    const testData = safeParseJson(rawReply);

    await supabase.from("ai_knowledge_base").insert({
      institution: "shared", faculty: String(user.user_metadata?.faculty || "General"), academic_year: String(user.user_metadata?.academic_year || "Year 1"),
      topic_hash: testHash, original_question: "Generated Test", ai_response: JSON.stringify(testData),
    });

    res.json({ success: true, test: testData, cached: false });
  } catch (error) {
    console.error("Generate test error:", error);
    res.status(500).json({ success: false, message: "Could not generate test." });
  }
});

router.post("/ai/generate-lesson", requireAuth, async (req: Request, res: Response) => {
  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;
    const gk = groupKey(user);
    const lessonId = typeof req.body?.lessonId === "string" ? req.body.lessonId : null;
    const documentId = typeof req.body?.documentId === "string" ? req.body.documentId : null;

    let sourceText = "";
    let title = "Course Lesson";
    if (lessonId) {
      const { data: lesson } = await supabase.from("lessons").select("title, content").eq("id", lessonId).maybeSingle();
      if (lesson) { title = lesson.title; sourceText = lesson.content || ""; }
    }
    if (!sourceText && documentId) {
      const { data: doc } = await supabase.from("documents").select("file_name, extracted_text").eq("id", documentId).maybeSingle();
      if (doc) { title = doc.file_name; sourceText = doc.extracted_text || ""; }
    }
    if (!sourceText) {
      const { data: docs } = await supabase.from("documents").select("file_name, extracted_text").eq("processing_status", "completed").order("created_at", { ascending: false }).limit(1);
      if (!docs || docs.length === 0) return res.status(400).json({ success: false, message: "Upload a document first." });
      title = docs[0].file_name; sourceText = docs[0].extracted_text || "";
    }

    const lessonKey = gk + "::lesson10::" + hashText(sourceText);
    const lessonHash = crypto.createHash("md5").update(lessonKey).digest("hex");
    const { data: cached } = await supabase.from("ai_knowledge_base").select("ai_response").eq("topic_hash", lessonHash).maybeSingle();
    if (cached) { try { return res.json({ success: true, lesson: JSON.parse(cached.ai_response), cached: true }); } catch {} }

    const prompt = `Convert this document into a short, plain-English lecture summary.\n${PLAIN_ENGLISH_RULES}\n${JSON_ONLY_RULE}\nSCHEMA:\n{"summary":"3–5 short sentences","key_points":["…"],"analogy":"optional","formula":"optional","exam_tip":"one short exam tip"}\nSOURCE:\n${sourceText.slice(0, 6000)}`;

    const rawReply = await generateAIResponse("Generate vibe lesson pathway10", prompt);
    const lessonData = safeParseJson(rawReply);
    await supabase.from("ai_knowledge_base").insert({
      institution: "shared", faculty: String(user.user_metadata?.faculty || "General"), academic_year: String(user.user_metadata?.academic_year || "Year 1"),
      topic_hash: lessonHash, original_question: "Generated Lesson: " + title, ai_response: JSON.stringify(lessonData),
    });
    res.json({ success: true, lesson: lessonData, cached: false });
  } catch (error) {
    console.error("Generate lesson error:", error);
    res.status(500).json({ success: false, message: "Could not generate lesson." });
  }
});

router.post("/documents/upload", requireAuth, upload.single("file"), async (req: Request, res: Response) => {
  let uploadedPath: string | null = null;
  try {
    const file = req.file;
    const user = res.locals.user;
    const supabase = res.locals.supabase;
    if (!file) return res.status(400).json({ success: false, message: "No file uploaded." });

    const extension = file.originalname.split(".").pop()?.toLowerCase();
    const allowedExtensions = ["pdf", "docx", "txt", "pptx", "xlsx", "csv", "md"];
    if (!allowedExtensions.includes(extension ?? "")) return res.status(400).json({ success: false, message: "Unsupported format." });

    const schoolId = String(user.user_metadata?.institution || "default_school").trim();
    const classId = String(user.user_metadata?.academic_year || "default_class").trim();
    const fileHash = crypto.createHash("md5").update(file.buffer).digest("hex");

    const { data: existingDoc } = await supabase.from("documents").select("id, file_name, file_path, processing_status, school_id, class_id, extracted_text").eq("file_hash", fileHash).limit(1).maybeSingle();
    if (existingDoc) {
      const url = await signPath(supabase, existingDoc.file_path);
      return res.status(200).json({ success: true, message: "File already in the shared vault.", document: { ...existingDoc, url }, cached: true });
    }

    const storedName = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}.${extension}`;
    const filePath = `${schoolId}/${classId}/${storedName}`;

    const { error: storageError } = await supabase.storage.from("documents").upload(filePath, file.buffer, { contentType: file.mimetype });
    if (storageError) throw storageError;
    uploadedPath = filePath;

    const { data: newDoc, error: insertError } = await supabase.from("documents").insert({
      uploader_id: user.id, file_name: file.originalname, file_path: filePath, file_hash: fileHash, file_size: file.size,
      mime_type: file.mimetype, school_id: schoolId, class_id: classId, category: readText(req.body?.category, 50) || "Course", processing_status: "pending",
    }).select().single();
    if (insertError) throw insertError;

    await processDocument(newDoc.id, file.buffer, file.mimetype, file.originalname);
    const url = await signPath(supabase, filePath);
    res.status(201).json({ success: true, document: { ...newDoc, url, processing_status: "completed" } });
  } catch (error: any) {
    if (uploadedPath) await res.locals.supabase.storage.from("documents").remove([uploadedPath]);
    res.status(500).json({ success: false, message: error?.message || "Upload failed." });
  }
});

router.get("/documents", requireAuth, async (_req: Request, res: Response) => {
  const supabase = res.locals.supabase;
  const user = res.locals.user;
  const schoolId = String(user.user_metadata?.institution || "default_school").trim();
  const classId = String(user.user_metadata?.academic_year || "default_class").trim();
  const { data } = await supabase.from("documents").select("*").eq("school_id", schoolId).eq("class_id", classId).order("created_at", { ascending: false });
  const documents = await Promise.all((data ?? []).map(async (doc: any) => ({ ...doc, url: await signPath(supabase, doc.file_path) })));
  res.status(200).json({ success: true, documents });
});

router.get("/documents/:id", requireAuth, async (req: Request, res: Response) => {
  const supabase = res.locals.supabase;
  const { data, error } = await supabase.from("documents").select("*").eq("id", req.params.id).maybeSingle();
  if (error || !data) return res.status(404).json({ success: false, message: "Document not found." });
  const url = await signPath(supabase, data.file_path);
  res.json({ success: true, document: { ...data, url } });
});

router.delete("/documents/:id", requireAuth, async (req: Request, res: Response) => {
  const supabase = res.locals.supabase;
  const { data: doc } = await supabase.from("documents").select("file_path, uploader_id").eq("id", req.params.id).maybeSingle();
  if (!doc || doc.uploader_id !== res.locals.user.id) return res.status(403).json({ success: false });
  await supabase.storage.from("documents").remove([doc.file_path]);
  await supabase.from("documents").delete().eq("id", req.params.id);
  res.json({ success: true });
});

export default router;