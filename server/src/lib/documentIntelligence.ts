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

// Group key — students in the same school/faculty/year share one classroom
function groupKey(user: any): string {
  const school = String(user.user_metadata?.institution || "default_school").trim().toLowerCase();
  const faculty = String(user.user_metadata?.faculty || "default_faculty").trim().toLowerCase();
  const year = String(user.user_metadata?.academic_year || "default_class").trim().toLowerCase();
  return `${school}::${faculty}::${year}`;
}

// Hash of the actual document text — content-based dedup
function hashText(text: string): string {
  return crypto.createHash("md5").update(text.trim().toLowerCase()).digest("hex");
}

async function signPath(supabase: any, path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from("documents").createSignedUrl(path, 3600);
  if (error) return null;
  return data?.signedUrl ?? null;
}

// ---------- Document processing ----------
async function processDocument(documentId: string, buffer: Buffer, mimeType: string, fileName: string) {
  const admin = createAdminSupabaseClient();
  try {
    const extracted = await extractDocumentText(buffer, mimeType, fileName);
    const text = (extracted.text ?? "").trim();
    if (text.length < 10) throw new Error(`Extraction too small`);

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

// ============================================================
// RETRIEVAL-FIRST AI CHAT
// ============================================================
router.post("/ai/chat", requireAuth, async (req: Request, res: Response) => {
  const userMessage = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!userMessage) return res.status(400).json({ success: false, message: "Message is required." });

  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;
    const gk = groupKey(user);
    const questionHash = crypto
      .createHash("md5")
      .update(gk + "::chat::" + userMessage.toLowerCase().trim())
      .digest("hex");

    // 1. Check shared cache
    const { data: cached } = await supabase
      .from("ai_knowledge_base")
      .select("ai_response")
      .eq("topic_hash", questionHash)
      .maybeSingle();

    if (cached) {
      return res.status(200).json({ success: true, reply: cached.ai_response, cached: true });
    }

    // 2. Build surgical context
    const documentId =
      typeof req.body?.documentId === "string" && UUID_PATTERN.test(req.body.documentId)
        ? req.body.documentId
        : null;

    let context = "";
    if (documentId) {
      const { data: doc } = await supabase
        .from("documents")
        .select("file_name, extracted_text")
        .eq("id", documentId)
        .maybeSingle();
      if (doc?.extracted_text) {
        context = `\n\nDOCUMENT (${doc.file_name}):\n${doc.extracted_text.slice(0, 8000)}`;
      }
    } else {
      const schoolId = String(user.user_metadata?.institution || "default_school").trim();
      const classId = String(user.user_metadata?.academic_year || "default_class").trim();
      const { data: shared } = await supabase
        .from("documents")
        .select("file_name, extracted_text")
        .eq("school_id", schoolId)
        .eq("class_id", classId)
        .eq("processing_status", "completed")
        .order("created_at", { ascending: false })
        .limit(5);

      if (shared) {
        for (const d of shared) {
          if (d.extracted_text) {
            context += `\n[${d.file_name}]:\n${d.extracted_text.slice(0, 2000)}\n`;
          }
        }
      }
    }

    // 3. Surgical prompt — no fluff, no hallucination
    const systemPrompt = `You are Jonathan, an elite study partner for Rwandan university students.

STRICT RULES:
1. NO LONG PARAGRAPHS.
2. NEVER invent facts. Only use the CONTEXT below.
3. If the answer is not in the context, reply: "I don't see that in the uploaded notes."
4. Explain like a peer — simple English, warm tone, relatable analogies.
5. If asked in Kinyarwanda, reply in Kinyarwanda.

CONTEXT:
${context || "No documents uploaded yet."}`;

    const reply = await generateAIResponse(userMessage, systemPrompt);

    // 4. Save for classmates
    await supabase.from("ai_knowledge_base").insert({
      institution: String(user.user_metadata?.institution || "default_school"),
      faculty: String(user.user_metadata?.faculty || "default_faculty"),
      academic_year: String(user.user_metadata?.academic_year || "default_class"),
      topic_hash: questionHash,
      original_question: userMessage,
      ai_response: reply,
    });

    res.status(200).json({ success: true, reply, cached: false });
  } catch (error) {
    console.error("AI chat error:", error);
    res.status(500).json({ success: false, message: "AI failed to respond." });
  }
});

// ============================================================
// RETRIEVAL-FIRST TEST GENERATOR
// ============================================================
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

    // Check cache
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
    const jsonString = rawReply.replace(/```json/g, "").replace(/```/g, "").trim();
    const testData = JSON.parse(jsonString);

    await supabase.from("ai_knowledge_base").insert({
      institution: "shared",
      faculty: String(user.user_metadata?.faculty || "General"),
      academic_year: String(user.user_metadata?.academic_year || "Year 1"),
      topic_hash: testHash,
      original_question: "Generated Test",
      ai_response: jsonString,
    });

    res.json({ success: true, test: testData, cached: false });
  } catch (error) {
    console.error("Generate test error:", error);
    res.status(500).json({ success: false, message: "Could not generate test." });
  }
});

// ============================================================
// RETRIEVAL-FIRST VIBE LESSON GENERATOR
// ============================================================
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

    // Cache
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
    const jsonString = rawReply.replace(/```json/g, "").replace(/```/g, "").trim();
    const lessonData = JSON.parse(jsonString);

    await supabase.from("ai_knowledge_base").insert({
      institution: "shared",
      faculty: String(user.user_metadata?.faculty || "General"),
      academic_year: String(user.user_metadata?.academic_year || "Year 1"),
      topic_hash: lessonHash,
      original_question: "Generated Lesson: " + title,
      ai_response: jsonString,
    });

    res.json({ success: true, lesson: lessonData, cached: false });
  } catch (error) {
    console.error("Generate lesson error:", error);
    res.status(500).json({ success: false, message: "Could not generate lesson." });
  }
});

// ============================================================
// UPLOAD — hash-based dedup, shared vault
// ============================================================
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

    // Dedup globally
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

// ============================================================
// LIST DOCUMENTS — shared vault for the group
// ============================================================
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

// ============================================================
// GET ONE DOCUMENT
// ============================================================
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

// ============================================================
// DELETE DOCUMENT
// ============================================================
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