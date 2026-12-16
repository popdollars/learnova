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

/* ============================================================
   VIBE LEARNING PATHWAY — university-grade, document-specific
   10–12 chapters for dense docs, 4–6 for short docs.
   Concept → ONE specific example → check. Deep Dive separate.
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
      sourceText = `Topic: ${goal}. Produce a university-level course with concrete examples.`;
    }

    if (!sourceText) {
      return res.status(400).json({ success: false, message: "Upload a document or type a topic." });
    }

    const langWord = language === "RW" ? "Kinyarwanda" : language === "FR" ? "French" : "English";
    const cacheKey = gk + "::pathway2::" + language + "::" + hashText((goal || "") + "::" + sourceText);
    const pathwayHash = crypto.createHash("md5").update(cacheKey).digest("hex");

    const { data: cached } = await supabase
      .from("ai_knowledge_base")
      .select("ai_response")
      .eq("topic_hash", pathwayHash)
      .maybeSingle();
    if (cached) {
      try {
        return res.json({ success: true, lesson: JSON.parse(cached.ai_response), cached: true });
      } catch { /* regenerate */ }
    }

    const docLength = sourceText.length;
    const chapterRange = docLength > 12000 ? "10 to 12" : docLength > 4000 ? "6 to 8" : "4 to 6";

    const prompt = `You are a university lecturer in Rwanda designing a rapid-mastery Vibe Learning course from the source document below.
A student must be able to pass a university exam on this document in ~15 minutes using your course.
Therefore you must extract the REAL structure and REAL facts from the document. Do NOT write generic filler ("teach about odk is a topic in General"). Every sentence must be specific to this document.

Write in ${langWord}. Keep the content professional, precise, university-level. Use examples that fit the document (not generic school examples). Mention Rwandan context only when it truly helps.

Return STRICT JSON ONLY, no markdown, no code fences:
{
  "topic": "Subject area (1–3 words)",
  "title": "Professional course title derived from the document (max 8 words)",
  "estimatedMinutes": 15,
  "chapters": [
    {
      "id": "c1",
      "title": "Chapter title (specific to the document, max 8 words)",
      "subtitle": "One sentence: what the student can do after this chapter",
      "summary": "3–5 professional sentences explaining the chapter's core idea using facts from the document",
      "concepts": ["3–6 specific bullet points from the document, not generic"],
      "example": "ONE concrete, specific example (worked scenario / real case from the document). No label like 'Real-life' or 'Technical'.",
      "formula": "optional: exact formula, XPath, command, or key line from the document (empty string if none)",
      "pitfalls": ["2–4 common exam mistakes for this chapter"],
      "check": [
        {
          "question": "University-level MCQ",
          "options": ["A", "B", "C", "D"],
          "correctIndex": 0,
          "feedback": "Why the correct answer is right, and why distractors are wrong"
        }
      ],
      "deep": "Deep Dive paragraph(s): 6–12 sentences, full lecture explanation with the document's details, numbers, steps, or code. Used only in Deep Dive mode."
    }
  ]
}

RULES:
- Chapters: ${chapterRange} chapters (based on document length).
- Each chapter: 2–4 MCQs in "check" with 4 options each.
- Use ONLY real content from the document for summaries, concepts, examples, formulas, and deep.
- "example" is ONE specific example, placed after the concept (not labeled "real-life" or "technical").
- No generic placeholder phrases. No markdown.
- Keep ${langWord} clear and academic.

SOURCE DOCUMENT:
${sourceText.slice(0, 14000)}`;

    const raw = await generateAIResponse("Generate university vibe pathway", prompt);

    let pathway: any;
    try {
      pathway = safeParseJson(raw);
    } catch (parseErr: any) {
      console.error("Pathway JSON parse failed:", parseErr?.message, raw?.slice?.(0, 300));
      return res.status(502).json({ success: false, message: "AI returned invalid JSON. Try again." });
    }

    if (!pathway || !Array.isArray(pathway.chapters) || pathway.chapters.length === 0) {
      return res.status(502).json({ success: false, message: "AI returned an empty pathway. Try again." });
    }

    pathway.topic = String(pathway.topic || title);
    pathway.title = String(pathway.title || title);
    pathway.estimatedMinutes = Number(pathway.estimatedMinutes) || Math.max(8, pathway.chapters.length * 2);
    pathway.chapters = pathway.chapters.map((c: any, i: number) => ({
      id: String(c.id || `c${i + 1}`),
      title: String(c.title || `Chapter ${i + 1}`),
      subtitle: String(c.subtitle || ""),
      summary: String(c.summary || ""),
      concepts: Array.isArray(c.concepts) ? c.concepts.map(String) : [],
      example: String(c.example || ""),
      formula: String(c.formula || ""),
      pitfalls: Array.isArray(c.pitfalls) ? c.pitfalls.map(String) : [],
      check:
        Array.isArray(c.check) && c.check.length > 0
          ? c.check.map((q: any) => ({
              question: String(q.question || ""),
              options:
                Array.isArray(q.options) && q.options.length >= 2
                  ? q.options.map(String)
                  : ["Yes", "No"],
              correctIndex: Number.isFinite(q.correctIndex) ? q.correctIndex : 0,
              feedback: String(q.feedback || ""),
            }))
          : [
              {
                question: "Did you understand this chapter?",
                options: ["Yes", "Not yet"],
                correctIndex: 0,
                feedback: "Review the chapter summary.",
              },
            ],
      deep: String(c.deep || ""),
    }));

    await supabase.from("ai_knowledge_base").insert({
      institution: "shared",
      faculty: String(user.user_metadata?.faculty || "General"),
      academic_year: String(user.user_metadata?.academic_year || "Year 1"),
      topic_hash: pathwayHash,
      original_question: "Pathway v2 (" + language + "): " + title,
      ai_response: JSON.stringify(pathway),
    });

    res.json({ success: true, lesson: pathway, cached: false });
  } catch (error: any) {
    console.error("Generate pathway error:", error?.message || error);
    res.status(500).json({ success: false, message: "Could not generate pathway." });
  }
});

/* ============================================================
   CLASS-LOCKED JONATHAN (full authority over the class)
   - locked to current course/chapter, but can:
     * explain, simplify, expand
     * give a diagram  -> { type, nodes }
     * give a test      -> { mcqs }
     * edit a chapter   -> { patch }
     * switch topic    -> SWITCH_TOPIC: <topic>
     * pull external knowledge / internet when notes are missing
     * respect Rwandan curriculum context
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
    const chapterIndex = Number.isFinite(sessionContext.chapterIndex)
      ? Number(sessionContext.chapterIndex)
      : 0;
    const chapter = sessionContext.chapter || {};
    const chapterTitle = readText(chapter.title, 200);
    const chapterSubtitle = readText(chapter.subtitle, 400);
    const chapterSummary = readText(chapter.summary, 1200);
    const chapterConcepts = Array.isArray(chapter.concepts)
      ? chapter.concepts.slice(0, 12).map((x: any) => readText(x, 300))
      : [];
    const chapterExample = readText(chapter.example, 1200);
    const chapterFormula = readText(chapter.formula, 400);
    const chapterPitfalls = Array.isArray(chapter.pitfalls)
      ? chapter.pitfalls.slice(0, 8).map((x: any) => readText(x, 300))
      : [];
    const chapterDeep = readText(chapter.deep, 4000);
    const sessionLang = readText(sessionContext.lang, 4) || "EN";
    const langWord =
      sessionLang === "RW" ? "Kinyarwanda" : sessionLang === "FR" ? "French" : "English";

    // Cache key per course+chapter+lang+question
    const stepKey = hashText(courseTitle + "::" + chapterIndex + "::" + chapterTitle);
    const questionHash = crypto
      .createHash("md5")
      .update(gk + "::chat2::" + stepKey + "::" + sessionLang + "::" + userMessage.toLowerCase())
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

    // Pull document excerpt around the current chapter
    let docContext = "";
    if (documentId) {
      const { data: doc } = await supabase
        .from("documents")
        .select("file_name, extracted_text")
        .eq("id", documentId)
        .maybeSingle();
      if (doc?.extracted_text) {
        const text = String(doc.extracted_text);
        // Find chapter title in doc, slice around it
        const idx = chapterTitle ? text.toLowerCase().indexOf(chapterTitle.toLowerCase()) : -1;
        const start = idx > 0 ? Math.max(0, idx - 1500) : 0;
        const slice = text.slice(start, start + 5000);
        docContext = `\nSOURCE DOCUMENT EXCERPT (${doc.file_name}):\n${slice}`;
      }
    }

    const chapterBlock = `
COURSE: ${courseTitle || "Vibe Learning"}
CHAPTER INDEX: ${chapterIndex + 1}
CHAPTER TITLE: ${chapterTitle || "(none)"}
SUBTITLE: ${chapterSubtitle || "(none)"}
SUMMARY: ${chapterSummary || "(none)"}
CONCEPTS:
${chapterConcepts.map((c: string) => "- " + c).join("\n") || "(none)"}
EXAMPLE: ${chapterExample || "(none)"}
FORMULA: ${chapterFormula || "(none)"}
PITFALLS:
${chapterPitfalls.map((c: string) => "- " + c).join("\n") || "(none)"}
DEEP: ${chapterDeep || "(none)"}
`;

    const systemPrompt = `You are Jonathan, an elite university-level AI lecturer for Rwandan students.
You are the class teacher for the CURRENT COURSE and CURRENT CHAPTER below. You have full authority to teach, expand, edit, test, diagram, and switch the class.

You MUST:
1. Stay on the current course/chapter as the default anchor. Use the SOURCE DOCUMENT EXCERPT and CHAPTER BLOCK first.
2. If the student asks for more detail than the notes contain, you MAY use your general academic knowledge and current internet-level knowledge — but keep it consistent with the Rwandan university curriculum. Clearly say when you are supplementing the notes.
3. Explain at university level (precise, technical, exam-ready). No kid-level filler.
4. Reply in ${langWord}.

You can return ONE of these special JSON payloads when the student requests an action (STRICT JSON only, no markdown):

- Diagram:  {"action":"diagram","type":"flow|mindmap|steps","title":"...","nodes":["...","..."]}
- Mini test: {"action":"test","mcqs":[{"question":"...","options":["A","B","C","D"],"correctIndex":0,"feedback":"..."}]}
- Edit current chapter: {"action":"edit_chapter","patch":{"title":"...","subtitle":"...","summary":"...","concepts":["..."],"example":"...","formula":"...","pitfalls":["..."],"deep":"..."}}  (only include fields you want to change)
- Switch topic/course:  {"action":"switch_topic","topic":"<new topic>"}
- Otherwise, reply with normal teaching text (not JSON).

${chapterBlock}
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
      res.status(200).json({ success: true, ...toCache, cached: false });
    } else if (payload?.action === "diagram") {
      toCache = {
        reply: String(payload.title || "Diagram"),
        action: "diagram",
        diagram: {
          type: String(payload.type || "flow"),
          title: String(payload.title || "Diagram"),
          nodes: Array.isArray(payload.nodes) ? payload.nodes.map(String) : [],
        },
      };
      res.status(200).json({ success: true, ...toCache, cached: false });
    } else if (payload?.action === "test") {
      toCache = {
        reply: "Here is a quick test for this chapter.",
        action: "test",
        mcqs: Array.isArray(payload.mcqs)
          ? payload.mcqs.map((q: any) => ({
              question: String(q.question || ""),
              options: Array.isArray(q.options) ? q.options.map(String) : ["A", "B"],
              correctIndex: Number.isFinite(q.correctIndex) ? q.correctIndex : 0,
              feedback: String(q.feedback || ""),
            }))
          : [],
      };
      res.status(200).json({ success: true, ...toCache, cached: false });
    } else if (payload?.action === "edit_chapter" && payload.patch) {
      toCache = { reply: "Chapter updated.", action: "edit_chapter", patch: payload.patch };
      res.status(200).json({ success: true, ...toCache, cached: false });
    } else {
      const reply = String(raw || "Jonathan could not answer right now.");
      toCache = { reply };
      res.status(200).json({ success: true, reply, cached: false });
    }

    await supabase.from("ai_knowledge_base").insert({
      institution: String(user.user_metadata?.institution || "default_school"),
      faculty: String(user.user_metadata?.faculty || "default_faculty"),
      academic_year: String(user.user_metadata?.academic_year || "default_class"),
      topic_hash: questionHash,
      original_question: `${courseTitle} / ${chapterTitle}: ${userMessage}`,
      ai_response: JSON.stringify(toCache),
    });
  } catch (error) {
    console.error("AI chat error:", error);
    res.status(500).json({ success: false, message: "AI failed to respond." });
  }
});

/* ============================================================
   GENERAL JONATHAN (unrestricted, internet-level, no class lock)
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

    const systemPrompt = `You are General Jonathan, an unrestricted AI assistant for Rwandan university students.
Answer in ${langWord}. You may use general academic knowledge and internet-level knowledge. Be precise, concise, exam-oriented. No markdown code fences.`;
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
Text: ${sourceText.slice(0, 8000)}`;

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
Text: ${sourceText.slice(0, 8000)}`;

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