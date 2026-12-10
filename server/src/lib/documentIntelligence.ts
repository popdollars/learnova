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

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readText(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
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

// AI CHAT WITH CACHING & STRICT PERSONA
router.post("/ai/chat", requireAuth, async (req: Request, res: Response) => {
  const userMessage = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!userMessage) return res.status(400).json({ success: false, message: "Message is required." });

  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;

    const schoolId = String(user.user_metadata?.institution || "default_school").trim();
    const classId = String(user.user_metadata?.academic_year || "default_class").trim();
    const faculty = String(user.user_metadata?.faculty || "default_faculty").trim();
    
    // Unique hash based on question + faculty + year to share answers across students
    const questionHash = crypto.createHash("md5").update((userMessage.toLowerCase().trim() + faculty + classId)).digest("hex");

    // 1. Check AI Cache (Distributed Intelligence)
    const { data: cached } = await supabase.from("ai_knowledge_base").select("ai_response").eq("topic_hash", questionHash).maybeSingle();
    if (cached) return res.status(200).json({ success: true, reply: cached.ai_response, cached: true });

    // 2. Fetch Shared Context
    let context = "";
    const documentId = typeof req.body?.documentId === "string" && UUID_PATTERN.test(req.body.documentId) ? req.body.documentId : null;
    
    if (documentId) {
      const { data: doc } = await supabase.from("documents").select("file_name, extracted_text").eq("id", documentId).maybeSingle();
      if (doc?.extracted_text) context += `\n\nDOCUMENT (${doc.file_name}):\n${doc.extracted_text.slice(0, 8000)}`;
    } else {
      const { data: shared } = await supabase.from("documents").select("file_name, extracted_text").eq("school_id", schoolId).eq("class_id", classId).eq("processing_status", "completed").neq("category", "Personal").limit(3);
      if (shared) for (const d of shared) context += `\n[${d.file_name}]:\n${d.extracted_text?.slice(0, 3000)}\n`;
    }

    // 3. Vibe Learning Strict Prompt
    const systemPrompt = `You are Jonathan, a highly intelligent AI assistant acting exactly like ChatGPT or Claude.
CRITICAL RULES:
1. NEVER lose context or memory if data is provided in the database context.
2. NEVER write long paragraphs of advice, introductions, or out-of-character text.
3. ALWAYS answer the exact question directly and stop.
4. NO FLUFF.
5. If asked for a test/quiz, you MUST output ONLY valid, raw JSON. No markdown, no conversational text. 
Format exactly like this: {"mcqs": [{"q": "...", "options": ["A) ...", "B) ...", "C) ...", "D) ..."], "answer": "A"}], "typed": [{"q": "..."}]}

DATABASE CONTEXT:
${context}`;

    const reply = await generateAIResponse(userMessage, systemPrompt);

    // 4. Save to Cache for other students
    await supabase.from("ai_knowledge_base").insert({ 
      institution: schoolId, 
      faculty: faculty, 
      academic_year: classId, 
      topic_hash: questionHash, 
      original_question: userMessage, 
      ai_response: reply 
    });

    res.status(200).json({ success: true, reply, cached: false });
  } catch (error) {
    res.status(500).json({ success: false, message: "AI failed to respond." });
  }
});

// DYNAMIC TEST GENERATOR & COURSE SUMMARIZER
router.post("/ai/generate-test", requireAuth, async (req: Request, res: Response) => {
  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;
    
    // Check if any document exists in the same faculty/year
    const { data: docs } = await supabase.from("documents").select("file_name, extracted_text").eq("processing_status", "completed").limit(1);
    if (!docs || docs.length === 0) return res.status(400).json({ success: false, message: "Upload a document first." });
    
    const prompt = `Based on this text, generate a test containing 3 Multiple Choice Questions and 2 Typed Questions. Output STRICT JSON only. Format: {"mcqs": [{"q": "...", "options": ["A) ...", "B) ...", "C) ...", "D) ..."], "answer": "A"}], "typed": [{"q": "..."}]}\nText: ${docs[0].extracted_text.slice(0, 6000)}`;

    const rawReply = await generateAIResponse("Generate test", prompt);
    const jsonString = rawReply.replace(/```json/g, "").replace(/```/g, "").trim();
    const testData = JSON.parse(jsonString);

    res.json({ success: true, test: testData });
  } catch (error) {
    res.status(500).json({ success: false, message: "Could not generate test." });
  }
});

// UPLOAD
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

    // DEDUPLICATION: Check if file exists globally (even if uploaded by another student)
    const { data: existingDoc } = await supabase.from("documents").select("id, file_name, file_path, processing_status").eq("file_hash", fileHash).limit(1).maybeSingle();
    if (existingDoc) {
      const url = await signPath(supabase, existingDoc.file_path);
      return res.status(200).json({ success: true, message: "File already exists in the shared vault.", document: { ...existingDoc, url } });
    }

    const storedName = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}.${extension}`;
    const filePath = `${schoolId}/${classId}/${storedName}`;

    const { error: storageError } = await supabase.storage.from("documents").upload(filePath, file.buffer, { contentType: file.mimetype });
    if (storageError) throw storageError;
    uploadedPath = filePath;

    const { data: newDoc, error: insertError } = await supabase.from("documents").insert({
        uploader_id: user.id, file_name: file.originalname, file_path: filePath, file_hash: fileHash,
        file_size: file.size, mime_type: file.mimetype, school_id: schoolId, class_id: classId,
        category: readText(req.body?.category, 50) || "Course", processing_status: "pending",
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

// LIST DOCUMENTS
router.get("/documents", requireAuth, async (_req: Request, res: Response) => {
  const supabase = res.locals.supabase;
  const user = res.locals.user;
  const schoolId = String(user.user_metadata?.institution || "default_school").trim();
  const classId = String(user.user_metadata?.academic_year || "default_class").trim();

  const { data } = await supabase.from("documents").select("*").eq("school_id", schoolId).eq("class_id", classId).order("created_at", { ascending: false });
  const documents = await Promise.all((data ?? []).map(async (doc: any) => ({ ...doc, url: await signPath(supabase, doc.file_path) })));
  res.status(200).json({ success: true, documents });
});

// DELETE DOCUMENT
router.delete("/documents/:id", requireAuth, async (req: Request, res: Response) => {
  const supabase = res.locals.supabase;
  const { data: doc } = await supabase.from("documents").select("file_path, uploader_id").eq("id", req.params.id).maybeSingle();
  if (!doc || doc.uploader_id !== res.locals.user.id) return res.status(403).json({ success: false });
  await supabase.storage.from("documents").remove([doc.file_path]);
  await supabase.from("documents").delete().eq("id", req.params.id);
  res.json({ success: true });
});

export default router;