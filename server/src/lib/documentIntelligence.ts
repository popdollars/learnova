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
   VIBE LEARNING PATHWAY — free topic + session metadata + details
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
      sourceText = `Topic: ${goal}. Teach from basics to practical application with clear, real-world examples.`;
    }

    if (!sourceText) {
      return res.status(400).json({ success: false, message: "Upload a document or type a topic." });
    }

    const langWord = language === "RW" ? "Kinyarwanda" : language === "FR" ? "French" : "English";
    const cacheKey = gk + "::pathway::" + language + "::" + hashText((goal || "") + "::" + sourceText);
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

    const prompt = `You are a Vibe Learning pathway designer for Rwandan students.
Create an interactive learning pathway in ${langWord} about the given text/topic.

STRICT JSON ONLY, no markdown:
{
  "topic": "Subject area, 1-2 words",
  "title": "Short course title, max 6 words",
  "steps": [
    {
      "id": "s1",
      "title": "Step concept name",
      "subtitle": "One-line description",
      "details": [
        "Full explanation point 1",
        "Full explanation point 2",
        "Full explanation point 3"
      ],
      "flow": [
        { "tag": "Step 1", "label": "SHORTWORD", "sub": "One line explanation" },
        { "tag": "Step 2", "label": "SHORTWORD", "sub": "One line explanation" },
        { "tag": "Step 3", "label": "SHORTWORD", "sub": "One line explanation" }
      ],
      "check": {
        "question": "Simple mastery question",
        "options": ["Option A", "Option B"],
        "correctIndex": 0,
        "feedback": "Clear explanation of the correct answer"
      }
    }
  ]
}

RULES:
- 3 to 5 steps.
- Each step has 3 flow nodes, 2 check options, and 3 detailed points in "details".
- Simple, friendly ${langWord}. Local Rwandan examples.
- No markdown, no code fences.

TEXT / TOPIC:
${sourceText.slice(0, 5000)}`;

    const raw = await generateAIResponse("Generate vibe pathway", prompt);

    let pathway: any;
    try {
      pathway = safeParseJson(raw);
    } catch (parseErr: any) {
      console.error("Pathway JSON parse failed:", parseErr?.message, raw?.slice?.(0, 300));
      return res.status(502).json({ success: false, message: "AI returned invalid JSON. Try again." });
    }

    if (!pathway || !Array.isArray(pathway.steps) || pathway.steps.length === 0) {
      return res.status(502).json({ success: false, message: "AI returned an empty pathway. Try again." });
    }

    pathway.topic = String(pathway.topic || title);
    pathway.title = String(pathway.title || title);
    pathway.steps = pathway.steps.map((s: any, i: number) => ({
      id: String(s.id || `s${i + 1}`),
      title: String(s.title || `Step ${i + 1}`),
      subtitle: String(s.subtitle || ""),
      details:
        Array.isArray(s.details) && s.details.length
          ? s.details.map(String)
          : [
              String(s.subtitle || s.title || ""),
              ...(Array.isArray(s.flow) ? s.flow.map((f: any) => f.sub).filter(Boolean) : []),
            ].filter(Boolean),
      flow:
        Array.isArray(s.flow) && s.flow.length
          ? s.flow.map((f: any, j: number) => ({
              tag: String(f.tag || `Step ${j + 1}`),
              label: String(f.label || "STEP"),
              sub: String(f.sub || ""),
            }))
          : [
              { tag: "Step 1", label: "LEARN", sub: "" },
              { tag: "Step 2", label: "PRACTICE", sub: "" },
              { tag: "Step 3", label: "APPLY", sub: "" },
            ],
      check: {
        question: String(s.check?.question || "Did you understand this step?"),
        options:
          Array.isArray(s.check?.options) && s.check.options.length >= 2
            ? s.check.options.map(String)
            : ["Yes", "Not yet"],
        correctIndex: Number.isFinite(s.check?.correctIndex) ? s.check.correctIndex : 0,
        feedback: String(s.check?.feedback || s.details?.[0] || "Review the step details."),
      },
    }));

    await supabase.from("ai_knowledge_base").insert({
      institution: "shared",
      faculty: String(user.user_metadata?.faculty || "General"),
      academic_year: String(user.user_metadata?.academic_year || "Year 1"),
      topic_hash: pathwayHash,
      original_question: "Pathway (" + language + "): " + title,
      ai_response: JSON.stringify(pathway),
    });

    res.json({ success: true, lesson: pathway, cached: false });
  } catch (error: any) {
    console.error("Generate pathway error:", error?.message || error);
    res.status(500).json({ success: false, message: "Could not generate pathway." });
  }
});

/* ============================================================
   AI CHAT — SESSION-LOCKED TO CURRENT PATHWAY/STEP
   Cached on backend. Answers current problem.
   Supports "switch topic" command detection.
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
    const sessionTopic = readText(sessionContext.topicTitle, 120);
    const sessionStepTitle = readText(sessionContext.stepTitle, 160);
    const sessionStepSubtitle = readText(sessionContext.stepSubtitle, 400);
    const sessionStepDetails = Array.isArray(sessionContext.stepDetails)
      ? sessionContext.stepDetails.slice(0, 6).map((d: any) => readText(d, 300))
      : [];
    const sessionFlow = Array.isArray(sessionContext.flow)
      ? sessionContext.flow.slice(0, 4).map((f: any) => ({
          tag: readText(f.tag, 40),
          label: readText(f.label, 60),
          sub: readText(f.sub, 200),
        }))
      : [];
    const sessionCheck = sessionContext.check
      ? {
          question: readText(sessionContext.check.question, 250),
          options: Array.isArray(sessionContext.check.options)
            ? sessionContext.check.options.slice(0, 4).map((o: any) => readText(o, 150))
            : [],
          feedback: readText(sessionContext.check.feedback, 300),
        }
      : null;
    const sessionLang = readText(sessionContext.lang, 4) || "EN";

    // Cache key tied to exact step + topic + question (backend storage)
    const stepKey = hashText(sessionTopic + "::" + sessionStepTitle);
    const questionHash = crypto
      .createHash("md5")
      .update(gk + "::chat::" + stepKey + "::" + sessionLang + "::" + userMessage.toLowerCase())
      .digest("hex");

    const { data: cached } = await supabase
      .from("ai_knowledge_base")
      .select("ai_response")
      .eq("topic_hash", questionHash)
      .maybeSingle();

    if (cached?.ai_response) {
      return res.status(200).json({ success: true, reply: cached.ai_response, cached: true });
    }

    // Pull document text if we have a doc ID
    let docContext = "";
    if (documentId) {
      const { data: doc } = await supabase
        .from("documents")
        .select("file_name, extracted_text")
        .eq("id", documentId)
        .maybeSingle();
      if (doc?.extracted_text) {
        docContext = `\nDOCUMENT (${doc.file_name}):\n${doc.extracted_text.slice(0, 6000)}`;
      }
    }

    const stepContextBlock = `
CURRENT CLASS TOPIC: ${sessionTopic || "Vibe Learning"}
CURRENT STEP: ${sessionStepTitle || "(none)"}
STEP SUMMARY: ${sessionStepSubtitle || "(none)"}
STEP DETAILS:
${sessionStepDetails.map((d: string) => "- " + d).join("\n") || "(none)"}
FLOW:
${sessionFlow.map((f: any) => `- ${f.tag} ${f.label}: ${f.sub}`).join("\n") || "(none)"}
CURRENT CHECK QUESTION: ${sessionCheck?.question || "(none)"}
CHECK OPTIONS: ${sessionCheck?.options?.join(" | ") || "(none)"}
CHECK FEEDBACK: ${sessionCheck?.feedback || "(none)"}
`;

    const systemPrompt = `You are Jonathan, a study partner for Rwandan students.
You are LOCKED to the current class topic and current step below.
Rules:
1. Only explain or discuss what is inside CURRENT CLASS TOPIC / CURRENT STEP and the document context. Do NOT randomly switch to other subjects.
2. If the student says they don't understand, explain the CURRENT STEP simply, step by step, in their language.
3. If the student asks to change course/topic/problem, reply in 1 line: "SWITCH_TOPIC: <new topic>" and nothing else. (The app will switch.)
4. Otherwise, answer in simple ${sessionLang === "RW" ? "Kinyarwanda" : sessionLang === "FR" ? "French" : "English"}.
5. No long paragraphs. Use bullets. Warm, peer-like tone.
6. If the answer is truly not in the current context and not a general explanation of the step, say: "I only know this current lesson — ask me to switch topic if you want another."

${stepContextBlock}
${docContext}
`;

    const reply = await generateAIResponse(userMessage, systemPrompt);

    await supabase.from("ai_knowledge_base").insert({
      institution: String(user.user_metadata?.institution || "default_school"),
      faculty: String(user.user_metadata?.faculty || "default_faculty"),
      academic_year: String(user.user_metadata?.academic_year || "default_class"),
      topic_hash: questionHash,
      original_question: `${sessionTopic} / ${sessionStepTitle}: ${userMessage}`,
      ai_response: reply,
    });

    res.status(200).json({ success: true, reply, cached: false });
  } catch (error) {
    console.error("AI chat error:", error);
    res.status(500).json({ success: false, message: "AI failed to respond." });
  }
});

/* ============================================================
   AI TEST GENERATOR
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

    const prompt = `Generate a test with 3 MCQs and 2 typed questions from this text. Output STRICT JSON only, no markdown:
{"mcqs":[{"q":"...","options":["A) ...","B) ...","C) ...","D) ..."],"answer":"A"}],"typed":[{"q":"..."}]}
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

    const lessonKey = gk + "::lesson::" + hashText(sourceText);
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

    const prompt = `Convert this text into a Vibe Learning lesson. Output STRICT JSON only, no markdown:
{
  "summary": "Short core explanation, max 3 sentences",
  "key_points": ["point 1", "point 2", "point 3"],
  "analogy": "Rwandan-relatable analogy",
  "diagram_prompt": "Short phrase for image search",
  "mind_blow": "One surprising fact"
}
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