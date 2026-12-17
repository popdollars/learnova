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

/* Safe JSON extractor + auto repair for Groq output */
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
      let inStr = false;
      let escaped = false;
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

function mapQuiz(q: any) {
  return {
    question: String(q?.question || ""),
    options:
      Array.isArray(q?.options) && q.options.length >= 2
        ? q.options.map(String)
        : ["Yes", "No"],
    correctIndex: Number.isFinite(q?.correctIndex) ? q.correctIndex : 0,
    feedback: String(q?.feedback || ""),
  };
}

/* Canonical pathway hash — deterministic, shared per class + language + doc */
function pathwayHashFor(gk: string, language: string, goal: string, sourceText: string): string {
  const cacheKey = gk + "::pathway8::" + language + "::" + hashText((goal || "") + "::" + sourceText);
  return crypto.createHash("md5").update(cacheKey).digest("hex");
}

function normalizePathway(pathway: any, title: string): any {
  pathway.topic = String(pathway.topic || title);
  pathway.title = String(pathway.title || title);
  pathway.estimatedMinutes = Number(pathway.estimatedMinutes) || Math.max(8, (pathway.units?.length || 1) * 2);

  pathway.units = (pathway.units || []).map((u: any, i: number) => {
    const diagramRaw = u.diagram || {};
    const nodesRaw = Array.isArray(diagramRaw.nodes) ? diagramRaw.nodes : [];
    const edgesRaw = Array.isArray(diagramRaw.edges) ? diagramRaw.edges : [];
    return {
      id: String(u.id || `u${i + 1}`),
      number: Number.isFinite(u.number) ? u.number : i + 1,
      title: String(u.title || `Unit ${i + 1}`),
      subtitle: String(u.subtitle || ""),
      summary: String(u.summary || ""),
      keyPoints: Array.isArray(u.keyPoints) ? u.keyPoints.map(String) : [],
      definitions: Array.isArray(u.definitions)
        ? u.definitions.map((d: any) => ({
            term: String(d.term || ""),
            definition: String(d.definition || ""),
            easy: String(d.easy || ""),
            analogy: String(d.analogy || ""),
          }))
        : [],
      examples: Array.isArray(u.examples)
        ? u.examples.map((ex: any) => ({
            title: String(ex.title || "Example"),
            body: String(ex.body || ""),
          }))
        : [],
      formula: String(u.formula || ""),
      tools: Array.isArray(u.tools) ? u.tools.map(String) : [],
      diagram:
        nodesRaw.length > 0
          ? {
              type: String(diagramRaw.type || "flow"),
              title: String(diagramRaw.title || u.title || "Diagram"),
              nodes: nodesRaw.map((n: any, ni: number) => ({
                id: String(n.id || `n${ni + 1}`),
                label: String(n.label || ""),
                sub: String(n.sub || ""),
              })),
              edges: edgesRaw.map((e: any) => ({
                from: String(e.from || ""),
                to: String(e.to || ""),
                label: String(e.label || ""),
              })),
            }
          : undefined,
      quiz:
        Array.isArray(u.quiz) && u.quiz.length > 0
          ? u.quiz.map(mapQuiz)
          : [
              {
                question: "Did you understand this unit?",
                options: ["Yes", "Not yet"],
                correctIndex: 0,
                feedback: "Review the unit summary.",
              },
            ],
      deep: String(u.deep || ""),
    };
  });

  const feRaw = pathway.finalExam || pathway.finalTest || pathway.final_exam || {};
  pathway.finalExam = {
    title: String(feRaw.title || "Final exam"),
    description: String(feRaw.description || "Covers all units"),
    mcqs: Array.isArray(feRaw.mcqs) ? feRaw.mcqs.map(mapQuiz) : [],
    typed: Array.isArray(feRaw.typed)
      ? feRaw.typed.map((q: any) => ({
          question: String(q.question || ""),
          answer: String(q.answer || ""),
        }))
      : [],
  };
  pathway.finalTest = pathway.finalExam;
  return pathway;
}

function buildPathwayPrompt(langWord: string, minUnits: number, maxUnits: number, sourceText: string): string {
  return `You are a university lecturer in Rwanda designing a school-like Vibe Learning course from the source document below.
The app sidebar shows REAL UNITS / CHAPTERS exactly like the notes (e.g. "Unit 1: Entering Text and Numbers").
Each unit is a full school chapter. Do NOT collapse the whole document into one unit.

Write in ${langWord}. University level. Real content from the document.

Return STRICT JSON ONLY:
{
  "topic": "Subject area",
  "title": "Course title",
  "estimatedMinutes": 15,
  "units": [
    {
      "id": "u1",
      "number": 1,
      "title": "Unit title",
      "subtitle": "What the student can do after this unit",
      "summary": "5–8 sentence full unit summary covering ALL unit content",
      "keyPoints": ["4–7 key points"],
      "definitions": [
        { "term": "...", "definition": "...", "easy": "...", "analogy": "..." }
      ],
      "examples": [{ "title": "...", "body": "..." }],
      "formula": "optional",
      "tools": ["optional"],
      "diagram": { "type": "flow", "title": "...", "nodes": [{"id":"n1","label":"...","sub":"..."}], "edges": [{"from":"n1","to":"n2","label":"..."}] },
      "quiz": [{ "question": "...", "options": ["A","B","C","D"], "correctIndex": 0, "feedback": "..." }],
      "deep": "8–12 sentence lecture notes"
    }
  ],
  "finalExam": {
    "title": "Final exam",
    "description": "Covers all units",
    "mcqs": [{ "question": "...", "options": ["A","B","C","D"], "correctIndex": 0, "feedback": "..." }],
    "typed": [{ "question": "...", "answer": "..." }]
  }
}

RULES:
- Units: ${minUnits} to ${maxUnits} distinct real units matching the document structure.
- Each unit: summary (full), keyPoints (4–7), definitions (2–4), examples (1–3), quiz (3 MCQs), deep (8–12 sentences).
- Final exam: 6–8 MCQs + 3 typed.
- No markdown.

SOURCE DOCUMENT:
${sourceText}`;
}

/* ============================================================
   VIBE LEARNING PATHWAY — v8 (school-like real units + final exam)
   Cached once per class+language+doc. Everyone else reads cache.
   ============================================================ */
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
      sourceText = `Topic: ${goal}. Produce a school-like course with real units, definitions, examples, diagrams, a unit quiz per unit, and a final exam.`;
    }

    if (!sourceText) {
      return res.status(400).json({ success: false, message: "Upload a document or type a topic." });
    }

    const langWord = language === "RW" ? "Kinyarwanda" : language === "FR" ? "French" : "English";
    const pathwayHash = pathwayHashFor(gk, language, goal, sourceText);

    // ---- Cache lookup (shared summary) ----
    const { data: cached } = await supabase
      .from("ai_knowledge_base")
      .select("ai_response")
      .eq("topic_hash", pathwayHash)
      .maybeSingle();

    if (cached?.ai_response) {
      try {
        const parsed = JSON.parse(cached.ai_response);
        if (parsed && Array.isArray(parsed.units) && parsed.units.length >= 1) {
          return res.json({ success: true, lesson: parsed, cached: true, shared: true });
        }
      } catch { /* corrupt cache — regenerate */ }
    }

    // ---- AI call (first time for this doc+lang+class) ----
    const docLength = sourceText.length;
    const sliceLimit = docLength > 12000 ? 9000 : 7000;
    const minUnits = docLength > 12000 ? 6 : docLength > 4000 ? 4 : 3;
    const maxUnits = docLength > 12000 ? 10 : docLength > 4000 ? 7 : 5;

    const prompt = buildPathwayPrompt(langWord, minUnits, maxUnits, sourceText.slice(0, sliceLimit));

    let raw = await generateAIResponse("Generate school-like vibe pathway v8", prompt);
    let pathway: any;
    try {
      pathway = safeParseJson(raw);
    } catch (parseErr: any) {
      console.error("Pathway JSON parse failed:", parseErr?.message, raw?.slice?.(0, 300));
      return res.status(502).json({ success: false, message: "AI returned invalid JSON. Try again." });
    }

    // Only retry if truly empty — small prompt to avoid 429
    if (!pathway || !Array.isArray(pathway.units) || pathway.units.length === 0) {
      const shortRetry = `You are a university lecturer. Return STRICT JSON only, same schema, with at least ${minUnits} units.
SOURCE (shortened):
${sourceText.slice(0, 2500)}`;
      raw = await generateAIResponse("Generate school-like vibe pathway v8 (retry)", shortRetry);
      try {
        pathway = safeParseJson(raw);
      } catch {
        return res.status(502).json({ success: false, message: "AI returned invalid JSON after retry. Try again." });
      }
    }

    if (!pathway || !Array.isArray(pathway.units) || pathway.units.length === 0) {
      return res.status(502).json({ success: false, message: "AI returned an empty pathway. Try again." });
    }

    pathway = normalizePathway(pathway, title);

    // ---- Save canonical shared summary ----
    await supabase.from("ai_knowledge_base").insert({
      institution: "shared",
      faculty: String(user.user_metadata?.faculty || "General"),
      academic_year: String(user.user_metadata?.academic_year || "Year 1"),
      topic_hash: pathwayHash,
      original_question: "Pathway v8 (" + language + "): " + title,
      ai_response: JSON.stringify(pathway),
    });

    res.json({ success: true, lesson: pathway, cached: false, shared: false });
  } catch (error: any) {
    console.error("Generate pathway error:", error?.message || error);
    res.status(500).json({ success: false, message: "Could not generate pathway." });
  }
});

/* ============================================================
   REGENERATE PATHWAY — explicit, teacher-triggered only
   Deletes the cached shared row, generates fresh, saves new one.
   ============================================================ */
router.post("/ai/regenerate-pathway", requireAuth, async (req: Request, res: Response) => {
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
    if (!sourceText && goal) {
      title = goal;
      sourceText = `Topic: ${goal}. Produce a school-like course with real units, definitions, examples, diagrams, a unit quiz per unit, and a final exam.`;
    }
    if (!sourceText) {
      return res.status(400).json({ success: false, message: "Upload a document or type a topic." });
    }

    const langWord = language === "RW" ? "Kinyarwanda" : language === "FR" ? "French" : "English";
    const pathwayHash = pathwayHashFor(gk, language, goal, sourceText);

    // Delete old cached row
    await supabase.from("ai_knowledge_base").delete().eq("topic_hash", pathwayHash);

    const docLength = sourceText.length;
    const sliceLimit = docLength > 12000 ? 9000 : 7000;
    const minUnits = docLength > 12000 ? 6 : docLength > 4000 ? 4 : 3;
    const maxUnits = docLength > 12000 ? 10 : docLength > 4000 ? 7 : 5;

    const prompt = buildPathwayPrompt(langWord, minUnits, maxUnits, sourceText.slice(0, sliceLimit));

    const raw = await generateAIResponse("Regenerate school-like vibe pathway v8", prompt);
    let pathway: any;
    try {
      pathway = safeParseJson(raw);
    } catch (parseErr: any) {
      console.error("Regenerate pathway JSON parse failed:", parseErr?.message);
      return res.status(502).json({ success: false, message: "AI returned invalid JSON. Try again." });
    }

    if (!pathway || !Array.isArray(pathway.units) || pathway.units.length === 0) {
      return res.status(502).json({ success: false, message: "AI returned an empty pathway. Try again." });
    }

    pathway = normalizePathway(pathway, title);

    await supabase.from("ai_knowledge_base").insert({
      institution: "shared",
      faculty: String(user.user_metadata?.faculty || "General"),
      academic_year: String(user.user_metadata?.academic_year || "Year 1"),
      topic_hash: pathwayHash,
      original_question: "Pathway v8 regenerated (" + language + "): " + title,
      ai_response: JSON.stringify(pathway),
    });

    res.json({ success: true, lesson: pathway, regenerated: true });
  } catch (error: any) {
    console.error("Regenerate pathway error:", error?.message || error);
    res.status(500).json({ success: false, message: "Could not regenerate pathway." });
  }
});

/* ============================================================
   DEEP-DIVE EXPANSION ENDPOINT (for a unit)
   ============================================================ */
router.post("/ai/expand-deep", requireAuth, async (req: Request, res: Response) => {
  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;
    const gk = groupKey(user);

    const documentId =
      typeof req.body?.documentId === "string" && UUID_PATTERN.test(req.body.documentId)
        ? req.body.documentId
        : null;
    const courseTitle = readText(req.body?.courseTitle, 160);
    const unitIndex = Number.isFinite(req.body?.unitIndex)
      ? Number(req.body.unitIndex)
      : Number.isFinite(req.body?.chapterIndex)
        ? Number(req.body.chapterIndex)
        : 0;
    const unit = req.body?.unit || req.body?.chapter || {};
    const lang = readText(req.body?.lang, 4) || "EN";
    const langWord = lang === "RW" ? "Kinyarwanda" : lang === "FR" ? "French" : "English";

    const cacheKey = hashText(
      gk + "::deep8::" + lang + "::" + courseTitle + "::" + unitIndex + "::" + String(unit.title || "")
    );

    const { data: cached } = await supabase
      .from("ai_knowledge_base")
      .select("ai_response")
      .eq("topic_hash", cacheKey)
      .maybeSingle();
    if (cached?.ai_response) {
      try {
        return res.json({ success: true, ...JSON.parse(cached.ai_response), cached: true });
      } catch {}
    }

    let docContext = "";
    if (documentId) {
      const { data: doc } = await supabase
        .from("documents")
        .select("extracted_text")
        .eq("id", documentId)
        .maybeSingle();
      if (doc?.extracted_text) {
        docContext = `\nDOCUMENT EXCERPT:\n${String(doc.extracted_text).slice(0, 6000)}`;
      }
    }

    const prompt = `You are a university lecturer in Rwanda expanding ONE unit into a full Deep Dive lecture in ${langWord}.

UNIT:
Title: ${unit.title || ""}
Summary: ${unit.summary || ""}
Key points: ${(unit.keyPoints || []).join("; ")}
${docContext}

Return STRICT JSON ONLY:
{
  "deep": "10–18 sentences full lecture explanation.",
  "examples": [{ "title": "...", "body": "..." }],
  "formula": "optional",
  "quiz": [{ "question": "...", "options": ["A","B","C","D"], "correctIndex": 0, "feedback": "..." }]
}
Language: ${langWord}. No markdown. Use real content from the document.`;

    const raw = await generateAIResponse("Expand deep dive v8", prompt);
    let payload: any;
    try {
      payload = safeParseJson(raw);
    } catch {
      payload = { deep: raw };
    }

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

/* ============================================================
   CLASS-LOCKED JONATHAN
   ============================================================ */
router.post("/ai/chat", requireAuth, async (req: Request, res: Response) => {
  const userMessage = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!userMessage) return res.status(400).json({ success: false, message: "Message is required." });

  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;
    const gk = groupKey(user);

    const documentId =
      typeof req.body?.documentId === "string" && UUID_PATTERN.test(req.body.documentId)
        ? req.body.documentId
        : null;

    const sessionContext = req.body?.sessionContext || {};
    const courseTitle = readText(sessionContext.courseTitle, 160);
    const unitIndex = Number.isFinite(sessionContext.unitIndex)
      ? Number(sessionContext.unitIndex)
      : Number.isFinite(sessionContext.chapterIndex)
        ? Number(sessionContext.chapterIndex)
        : 0;
    const unit = sessionContext.unit || sessionContext.chapter || {};
    const unitTitle = readText(unit.title, 200);
    const unitSummary = readText(unit.summary, 1500);
    const unitKeyPoints = Array.isArray(unit.keyPoints)
      ? unit.keyPoints.slice(0, 12).map((x: any) => readText(x, 300))
      : [];
    const unitDeep = readText(unit.deep, 4000);
    const sessionLang = readText(sessionContext.lang, 4) || "EN";
    const langWord =
      sessionLang === "RW" ? "Kinyarwanda" : sessionLang === "FR" ? "French" : "English";

    const stepKey = hashText(courseTitle + "::" + unitIndex + "::" + unitTitle);
    const questionHash = crypto
      .createHash("md5")
      .update(gk + "::chat8::" + stepKey + "::" + sessionLang + "::" + userMessage.toLowerCase())
      .digest("hex");

    const { data: cached } = await supabase
      .from("ai_knowledge_base")
      .select("ai_response")
      .eq("topic_hash", questionHash)
      .maybeSingle();

    if (cached?.ai_response) {
      try {
        return res.status(200).json({ success: true, ...JSON.parse(cached.ai_response), cached: true });
      } catch {
        return res.status(200).json({ success: true, reply: cached.ai_response, cached: true });
      }
    }

    let docContext = "";
    if (documentId) {
      const { data: doc } = await supabase
        .from("documents")
        .select("file_name, extracted_text")
        .eq("id", documentId)
        .maybeSingle();
      if (doc?.extracted_text) {
        docContext = `\nDOCUMENT EXCERPT (${doc.file_name}):\n${String(doc.extracted_text).slice(0, 5000)}`;
      }
    }

    const unitBlock = `
COURSE: ${courseTitle || "Vibe Learning"}
UNIT INDEX: ${unitIndex + 1}
UNIT TITLE: ${unitTitle || "(none)"}
SUMMARY: ${unitSummary || "(none)"}
KEY POINTS:
${unitKeyPoints.map((c: string) => "- " + c).join("\n") || "(none)"}
DEEP: ${unitDeep || "(none)"}
`;

    const systemPrompt = `You are Jonathan, an elite university-level AI lecturer for Rwandan students.
You teach the CURRENT UNIT below. You have full authority to explain, expand, diagram, test, edit, switch, and supplement from general/internet knowledge.

Reply in ${langWord}. University level, exam-ready.

Return ONE of these special STRICT JSON payloads when the user requests the action:
- Diagram: {"action":"diagram","diagram":{"type":"flow|architecture|steps|hierarchy","title":"...","nodes":[{"id":"n1","label":"...","sub":"..."}],"edges":[{"from":"n1","to":"n2","label":"..."}]}}
- Mini test: {"action":"test","mcqs":[{"question":"...","options":["A","B","C","D"],"correctIndex":0,"feedback":"..."}]}
- Edit current unit: {"action":"edit_chapter","patch":{"title":"...","summary":"...","keyPoints":["..."],"deep":"..."}}
- Switch topic/course: {"action":"switch_topic","topic":"<new topic>"}
- Otherwise: normal teaching text (not JSON).

${unitBlock}
${docContext}
`;

    const raw = await generateAIResponse(userMessage, systemPrompt);

    let payload: any = null;
    const cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
    try {
      const parsed = safeParseJson(cleaned);
      if (parsed && typeof parsed === "object" && parsed.action) payload = parsed;
    } catch {
      payload = null;
    }

    let toCache: any;
    if (payload?.action === "switch_topic" && payload.topic) {
      toCache = { reply: `Switching to ${payload.topic}…`, action: "switch_topic", topic: String(payload.topic) };
    } else if (payload?.action === "diagram") {
      toCache = { reply: String(payload.diagram?.title || "Diagram"), action: "diagram", diagram: payload.diagram };
    } else if (payload?.action === "test") {
      toCache = {
        reply: "Here is a quick test.",
        action: "test",
        mcqs: Array.isArray(payload.mcqs) ? payload.mcqs.map(mapQuiz) : [],
      };
    } else if (payload?.action === "edit_chapter" && payload.patch) {
      toCache = { reply: "Unit updated.", action: "edit_chapter", patch: payload.patch };
    } else {
      toCache = { reply: String(raw || "…") };
    }

    await supabase.from("ai_knowledge_base").insert({
      institution: String(user.user_metadata?.institution || "default_school"),
      faculty: String(user.user_metadata?.faculty || "default_faculty"),
      academic_year: String(user.user_metadata?.academic_year || "default_class"),
      topic_hash: questionHash,
      original_question: `${courseTitle} / ${unitTitle}: ${userMessage}`,
      ai_response: JSON.stringify(toCache),
    });

    res.status(200).json({ success: true, ...toCache, cached: false });
  } catch (error) {
    console.error("AI chat error:", error);
    res.status(500).json({ success: false, message: "AI failed to respond." });
  }
});

/* ============================================================
   GENERAL JONATHAN
   ============================================================ */
router.post("/ai/chat-general", requireAuth, async (req: Request, res: Response) => {
  const userMessage = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!userMessage) return res.status(400).json({ success: false, message: "Message is required." });
  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;
    const gk = groupKey(user);
    const lang = readText(req.body?.lang, 4) || "EN";
    const langWord = lang === "RW" ? "Kinyarwanda" : lang === "FR" ? "French" : "English";

    const hash = crypto
      .createHash("md5")
      .update(gk + "::general::" + lang + "::" + userMessage.toLowerCase())
      .digest("hex");

    const { data: cached } = await supabase
      .from("ai_knowledge_base")
      .select("ai_response")
      .eq("topic_hash", hash)
      .maybeSingle();
    if (cached?.ai_response) {
      return res.status(200).json({ success: true, reply: cached.ai_response, cached: true });
    }

    const systemPrompt = `You are General Jonathan, an unrestricted AI assistant for Rwandan university students. Reply in ${langWord}. Use general academic and internet-level knowledge. Be concise, exam-oriented. No markdown code fences.`;
    const reply = await generateAIResponse(userMessage, systemPrompt);

    await supabase.from("ai_knowledge_base").insert({
      institution: String(user.user_metadata?.institution || "default_school"),
      faculty: String(user.user_metadata?.faculty || "default_faculty"),
      academic_year: String(user.user_metadata?.academic_year || "default_class"),
      topic_hash: hash,
      original_question: "General: " + userMessage,
      ai_response: reply,
    });

    res.status(200).json({ success: true, reply, cached: false });
  } catch (error) {
    console.error("General chat error:", error);
    res.status(500).json({ success: false, message: "AI failed to respond." });
  }
});

/* ============================================================
   AI TEST GENERATOR (standalone)
   ============================================================ */
router.post("/ai/generate-test", requireAuth, async (req: Request, res: Response) => {
  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;
    const gk = groupKey(user);

    const docId = typeof req.body?.documentId === "string" ? req.body.documentId : null;
    let sourceText = "";
    let testKey = "";

    if (docId) {
      const { data: doc } = await supabase
        .from("documents")
        .select("extracted_text")
        .eq("id", docId)
        .maybeSingle();
      if (doc?.extracted_text) {
        sourceText = doc.extracted_text;
        testKey = gk + "::test::" + hashText(sourceText);
      }
    }
    if (!sourceText) {
      const { data: docs } = await supabase
        .from("documents")
        .select("extracted_text")
        .eq("processing_status", "completed")
        .order("created_at", { ascending: false })
        .limit(1);
      if (!docs || docs.length === 0) {
        return res.status(400).json({ success: false, message: "Upload a document first." });
      }
      sourceText = docs[0].extracted_text || "";
      testKey = gk + "::test::" + hashText(sourceText);
    }

    const testHash = crypto.createHash("md5").update(testKey).digest("hex");

    const { data: existingTest } = await supabase
      .from("ai_knowledge_base")
      .select("ai_response")
      .eq("topic_hash", testHash)
      .maybeSingle();
    if (existingTest) {
      try {
        return res.json({ success: true, test: JSON.parse(existingTest.ai_response), cached: true });
      } catch { /* corrupt cache */ }
    }

    const prompt = `Generate a university-level test with 5 MCQs (4 options) and 2 typed questions from this text. Output STRICT JSON only:
{"mcqs":[{"question":"...","options":["A","B","C","D"],"correctIndex":0,"feedback":"..."}],"typed":[{"question":"...","answer":"..."}]}
Text: ${sourceText.slice(0, 6000)}`;

    const rawReply = await generateAIResponse("Generate test", prompt);
    const testData = safeParseJson(rawReply);

    await supabase.from("ai_knowledge_base").insert({
      institution: "shared",
      faculty: String(user.user_metadata?.faculty || "General"),
      academic_year: String(user.user_metadata?.academic_year || "Year 1"),
      topic_hash: testHash,
      original_question: "Generated Test",
      ai_response: JSON.stringify(testData),
    });

    res.json({ success: true, test: testData, cached: false });
  } catch (error) {
    console.error("Generate test error:", error);
    res.status(500).json({ success: false, message: "Could not generate test." });
  }
});

/* ============================================================
   AI LESSON GENERATOR
   ============================================================ */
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
      const { data: lesson } = await supabase
        .from("lessons")
        .select("title, content")
        .eq("id", lessonId)
        .maybeSingle();
      if (lesson) {
        title = lesson.title;
        sourceText = lesson.content || "";
      }
    }

    if (!sourceText && documentId) {
      const { data: doc } = await supabase
        .from("documents")
        .select("file_name, extracted_text")
        .eq("id", documentId)
        .maybeSingle();
      if (doc) {
        title = doc.file_name;
        sourceText = doc.extracted_text || "";
      }
    }

    if (!sourceText) {
      const { data: docs } = await supabase
        .from("documents")
        .select("file_name, extracted_text")
        .eq("processing_status", "completed")
        .order("created_at", { ascending: false })
        .limit(1);
      if (!docs || docs.length === 0) {
        return res.status(400).json({ success: false, message: "Upload a document first." });
      }
      title = docs[0].file_name;
      sourceText = docs[0].extracted_text || "";
    }

    const lessonKey = gk + "::lesson2::" + hashText(sourceText);
    const lessonHash = crypto.createHash("md5").update(lessonKey).digest("hex");

    const { data: cached } = await supabase
      .from("ai_knowledge_base")
      .select("ai_response")
      .eq("topic_hash", lessonHash)
      .maybeSingle();
    if (cached) {
      try {
        return res.json({ success: true, lesson: JSON.parse(cached.ai_response), cached: true });
      } catch { /* corrupt cache */ }
    }

    const prompt = `Convert this document into a university-level lecture summary. Output STRICT JSON only:
{"summary":"3–5 sentences","key_points":["..."],"analogy":"optional","formula":"optional","exam_tip":"one exam tip"}
Text: ${sourceText.slice(0, 6000)}`;

    const rawReply = await generateAIResponse("Generate vibe lesson", prompt);
    const lessonData = safeParseJson(rawReply);

    await supabase.from("ai_knowledge_base").insert({
      institution: "shared",
      faculty: String(user.user_metadata?.faculty || "General"),
      academic_year: String(user.user_metadata?.academic_year || "Year 1"),
      topic_hash: lessonHash,
      original_question: "Generated Lesson: " + title,
      ai_response: JSON.stringify(lessonData),
    });

    res.json({ success: true, lesson: lessonData, cached: false });
  } catch (error) {
    console.error("Generate lesson error:", error);
    res.status(500).json({ success: false, message: "Could not generate lesson." });
  }
});

/* ============================================================
   UPLOAD
   ============================================================ */
router.post("/documents/upload", requireAuth, upload.single("file"), async (req: Request, res: Response) => {
  let uploadedPath: string | null = null;
  try {
    const file = req.file;
    const user = res.locals.user;
    const supabase = res.locals.supabase;

    if (!file) return res.status(400).json({ success: false, message: "No file uploaded." });

    const extension = file.originalname.split(".").pop()?.toLowerCase();
    const allowedExtensions = ["pdf", "docx", "txt", "pptx", "xlsx", "csv", "md"];
    if (!allowedExtensions.includes(extension ?? "")) {
      return res.status(400).json({ success: false, message: "Unsupported format." });
    }

    const schoolId = String(user.user_metadata?.institution || "default_school").trim();
    const classId = String(user.user_metadata?.academic_year || "default_class").trim();
    const fileHash = crypto.createHash("md5").update(file.buffer).digest("hex");

    const { data: existingDoc } = await supabase
      .from("documents")
      .select("id, file_name, file_path, processing_status, school_id, class_id, extracted_text")
      .eq("file_hash", fileHash)
      .limit(1)
      .maybeSingle();

    if (existingDoc) {
      const url = await signPath(supabase, existingDoc.file_path);
      return res.status(200).json({
        success: true,
        message: "File already in the shared vault.",
        document: { ...existingDoc, url },
        cached: true,
      });
    }

    const storedName = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}.${extension}`;
    const filePath = `${schoolId}/${classId}/${storedName}`;

    const { error: storageError } = await supabase.storage
      .from("documents")
      .upload(filePath, file.buffer, { contentType: file.mimetype });
    if (storageError) throw storageError;
    uploadedPath = filePath;

    const { data: newDoc, error: insertError } = await supabase
      .from("documents")
      .insert({
        uploader_id: user.id,
        file_name: file.originalname,
        file_path: filePath,
        file_hash: fileHash,
        file_size: file.size,
        mime_type: file.mimetype,
        school_id: schoolId,
        class_id: classId,
        category: readText(req.body?.category, 50) || "Course",
        processing_status: "pending",
      })
      .select()
      .single();

    if (insertError) throw insertError;

    await processDocument(newDoc.id, file.buffer, file.mimetype, file.originalname);
    const url = await signPath(supabase, filePath);

    res.status(201).json({
      success: true,
      document: { ...newDoc, url, processing_status: "completed" },
    });
  } catch (error: any) {
    if (uploadedPath) await res.locals.supabase.storage.from("documents").remove([uploadedPath]);
    res.status(500).json({ success: false, message: error?.message || "Upload failed." });
  }
});

/* ============================================================
   LIST DOCUMENTS
   ============================================================ */
router.get("/documents", requireAuth, async (_req: Request, res: Response) => {
  const supabase = res.locals.supabase;
  const user = res.locals.user;
  const schoolId = String(user.user_metadata?.institution || "default_school").trim();
  const classId = String(user.user_metadata?.academic_year || "default_class").trim();

  const { data } = await supabase
    .from("documents")
    .select("*")
    .eq("school_id", schoolId)
    .eq("class_id", classId)
    .order("created_at", { ascending: false });

  const documents = await Promise.all(
    (data ?? []).map(async (doc: any) => ({ ...doc, url: await signPath(supabase, doc.file_path) }))
  );

  res.status(200).json({ success: true, documents });
});

/* ============================================================
   GET ONE DOCUMENT
   ============================================================ */
router.get("/documents/:id", requireAuth, async (req: Request, res: Response) => {
  const supabase = res.locals.supabase;
  const { data, error } = await supabase
    .from("documents")
    .select("*")
    .eq("id", req.params.id)
    .maybeSingle();

  if (error || !data) {
    return res.status(404).json({ success: false, message: "Document not found." });
  }

  const url = await signPath(supabase, data.file_path);
  res.json({ success: true, document: { ...data, url } });
});

/* ============================================================
   DELETE DOCUMENT
   ============================================================ */
router.delete("/documents/:id", requireAuth, async (req: Request, res: Response) => {
  const supabase = res.locals.supabase;
  const { data: doc } = await supabase
    .from("documents")
    .select("file_path, uploader_id")
    .eq("id", req.params.id)
    .maybeSingle();

  if (!doc || doc.uploader_id !== res.locals.user.id) {
    return res.status(403).json({ success: false });
  }

  await supabase.storage.from("documents").remove([doc.file_path]);
  await supabase.from("documents").delete().eq("id", req.params.id);

  res.json({ success: true });
});

export default router;