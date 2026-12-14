import "dotenv/config";
import { randomUUID, createHash } from "node:crypto";
import express, {
  type ErrorRequestHandler,
  type Request,
  type Response,
} from "express";
import cors from "cors";
import helmet from "helmet";
import multer from "multer";

import {
  createAdminSupabaseClient,
  createPublicSupabaseClient,
  createUserSupabaseClient,
} from "./lib/supabase.js";

import { requireAuth } from "./middleware/auth.js";
import documentIntelligenceRouter from "./lib/documentIntelligence.js";

const app = express();
const PORT = Number(process.env.PORT ?? 4000);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

app.disable("x-powered-by");
app.use(helmet());

app.use(
  cors({
    origin: [
      "http://localhost:5173",
      "http://localhost:5174",
      "https://learnova-one-psi.vercel.app",
      "http://10.28.168.131:5173",
      "http://10.28.168.131:5174",
    ],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "apikey",
      "x-learnova-session",
    ],
  }),
);

app.use(express.json({ limit: "1mb" }));
app.use("/api", documentIntelligenceRouter);

/* =====================================================================
   HELPERS
   ===================================================================== */

function readText(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function normalizeQuestion(q: string): string {
  return q.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

async function signedUrl(supabase: any, doc: any): Promise<string | undefined> {
  if (!doc?.file_path) return undefined;
  try {
    const { data } = await supabase.storage
      .from("documents")
      .createSignedUrl(doc.file_path, 3600);
    return data?.signedUrl;
  } catch {
    return undefined;
  }
}

async function activateSession(accessToken: string, deviceLabel: string) {
  const sessionId = randomUUID();
  const client = createUserSupabaseClient(accessToken);

  console.log("[SESSION] Creating session...");

  try {
    const { data, error } = await (client as any).rpc("start_user_session", {
      p_session_id: sessionId,
      p_device_label: deviceLabel || "Unknown device",
    });

    if (error) {
      console.warn("[SESSION] Supabase RPC failed, falling back:", error.message);
      return { sessionId, sessionInfo: null };
    }

    console.log("[SESSION] Session created successfully.");
    return { sessionId, sessionInfo: data };
  } catch (err) {
    console.warn("[SESSION] Exception:", err);
    return { sessionId, sessionInfo: null };
  }
}

function sendLoginResponse(
  res: Response,
  session: any,
  user: any,
  sessionInfo: any,
) {
  res.status(200).json({
    success: true,
    message: "Login successful.",
    user: { id: user.id, email: user.email },
    session: {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: session.expires_at,
      token_type: session.token_type,
      session_id: sessionInfo.sessionId,
    },
    security: sessionInfo.sessionInfo,
  });
}

async function requireAdmin(req: Request, res: Response, next: any) {
  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    const role = profile?.role || user.user_metadata?.role || "student";
    if (role !== "admin" && role !== "superadmin") {
      res.status(403).json({ success: false, message: "Admin role required." });
      return;
    }
    next();
  } catch {
    res.status(403).json({ success: false, message: "Admin check failed." });
  }
}

/* =====================================================================
   HEALTH
   ===================================================================== */

app.get("/api/health", (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "Learnova API is running.",
    service: "Learnova Backend",
    timestamp: new Date().toISOString(),
  });
});

app.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    status: "ok",
    message: "Learnova API is running.",
    service: "Learnova Backend",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/supabase-health", async (_req: Request, res: Response) => {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    res.status(500).json({ success: false, message: "Supabase configuration is missing." });
    return;
  }

  try {
    const response = await fetch(`${url}/auth/v1/health`, {
      method: "GET",
      headers: { apikey: key },
      signal: AbortSignal.timeout(8000),
    });

    res.status(response.ok ? 200 : 502).json({
      success: response.ok,
      message: response.ok
        ? "Learnova is connected to Supabase Auth."
        : "Supabase Auth returned an error.",
      status: response.status,
    });
  } catch {
    res.status(502).json({ success: false, message: "Could not reach Supabase." });
  }
});

/* =====================================================================
   AUTH
   ===================================================================== */

app.post("/api/auth/register", async (req: Request, res: Response) => {
  const email = readText(req.body?.email, 254).toLowerCase();
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const displayName = readText(req.body?.displayName, 100);
  const phoneNumber = readText(req.body?.phoneNumber, 20);
  const address = readText(req.body?.address, 250);
  const institution = readText(req.body?.institution, 150);
  const faculty = readText(req.body?.faculty, 150);
  const academicYear = readText(req.body?.academicYear, 50);
  const englishLevel = readText(req.body?.englishLevel, 50);
  const deviceLabel = readText(req.body?.deviceLabel, 100);

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ success: false, message: "Enter a valid email address." });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ success: false, message: "Password must contain between 8 and 128 characters." });
    return;
  }
  if (!displayName) {
    res.status(400).json({ success: false, message: "Your full name is required." });
    return;
  }
  if (!/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
    res.status(400).json({ success: false, message: "Enter a valid international phone number, including country code." });
    return;
  }
  if (!address || !institution || !faculty || !academicYear || !englishLevel) {
    res.status(400).json({ success: false, message: "Complete all student registration details." });
    return;
  }

  try {
    const admin = createAdminSupabaseClient();
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      phone: phoneNumber,
      user_metadata: {
        display_name: displayName,
        phone_number: phoneNumber,
        address,
        institution,
        faculty,
        academic_year: academicYear,
        english_level: englishLevel,
        role: "student",
      },
    });

    if (createError || !created.user) {
      res.status(400).json({
        success: false,
        message: createError?.message || "Account registration could not be completed.",
      });
      return;
    }

    try {
      const adminForProfile = createAdminSupabaseClient();
      await adminForProfile.from("profiles").upsert(
        {
          id: created.user.id,
          email,
          display_name: displayName,
          role: "student",
          phone_number: phoneNumber,
          avatar_url: null,
        },
        { onConflict: "id" },
      );
    } catch (e: any) {
      console.warn("[REGISTER] profile upsert failed (non-fatal):", e?.message);
    }

    const client = createPublicSupabaseClient();
    const { data, error } = await client.auth.signInWithPassword({ email, password });

    if (error || !data.session || !data.user) {
      res.status(503).json({
        success: false,
        message: "Your account was created, but automatic login could not be completed. Please sign in.",
      });
      return;
    }

    const sessionInfo = await activateSession(data.session.access_token, deviceLabel);

    res.status(201).json({
      success: true,
      requiresEmailConfirmation: false,
      message: "Account created successfully. Welcome to Learnova.",
      user: {
        id: data.user.id,
        email: data.user.email,
        display_name: displayName,
        phone_number: phoneNumber,
        address,
        institution,
        faculty,
        academic_year: academicYear,
        english_level: englishLevel,
      },
      session: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_at: data.session.expires_at,
        token_type: data.session.token_type,
        session_id: sessionInfo.sessionId,
      },
      security: sessionInfo.sessionInfo,
    });
  } catch (error) {
    console.error("Registration error:", error);
    res.status(503).json({ success: false, message: "Registration could not be completed. Please try again." });
  }
});

app.post("/api/auth/login", async (req: Request, res: Response) => {
  const email = readText(req.body?.email, 254).toLowerCase();
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const deviceLabel = readText(req.body?.deviceLabel, 100);

  if (!email || !password) {
    res.status(400).json({ success: false, message: "Email and password are required." });
    return;
  }

  try {
    const client = createPublicSupabaseClient();
    const { data, error } = await client.auth.signInWithPassword({ email, password });

    if (error || !data.session || !data.user) {
      res.status(401).json({ success: false, code: "LOGIN_FAILED", message: "Email or password is incorrect." });
      return;
    }

    const sessionInfo = await activateSession(data.session.access_token, deviceLabel);
    sendLoginResponse(res, data.session, data.user, sessionInfo);
  } catch (error) {
    console.error("Login error:", error);
    res.status(503).json({ success: false, message: "Login could not be completed. Please try again." });
  }
});

app.post("/api/auth/logout", requireAuth, async (_req, res) => {
  const client = res.locals.supabase;
  const sessionId = res.locals.sessionId;
  try {
    await (client as any).rpc("end_user_session", { p_session_id: sessionId });
  } catch (error) {
    console.error("Logout RPC error:", error);
  }
  res.status(200).json({ success: true, message: "You have been logged out." });
});

app.get("/api/auth/me", requireAuth, async (_req, res) => {
  const user = res.locals.user;
  const supabase = res.locals.supabase;

  let profile: any = null;
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, email, display_name, role, avatar_url")
      .eq("id", user.id)
      .maybeSingle();
    if (error) {
      console.warn("[AUTH/ME] profile lookup error (non-fatal):", error.message);
    } else {
      profile = data;
    }
  } catch (e: any) {
    console.warn("[AUTH/ME] profile lookup threw (non-fatal):", e?.message);
  }

  const fallbackProfile = profile || {
    id: user.id,
    email: user.email,
    display_name:
      user.user_metadata?.display_name ||
      (user.email ? user.email.split("@")[0] : "Student"),
    role: user.user_metadata?.role || "student",
    avatar_url: null,
  };

  res.status(200).json({
    success: true,
    user: { id: user.id, email: user.email, metadata: user.user_metadata },
    profile: fallbackProfile,
  });
});

/* =====================================================================
   DOCUMENTS — list/read/update/delete/upload
   ===================================================================== */

app.get("/api/documents", requireAuth, async (_req, res) => {
  try {
    const user = res.locals.user;
    const supabase = res.locals.supabase;

    let { data, error } = await supabase
      .from("documents")
      .select("*")
      .eq("uploader_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.warn("[DOCUMENTS] uploader_id query failed, trying user_id:", error.message);
      const retry = await supabase
        .from("documents")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      data = retry.data;
      error = retry.error;
    }

    if (error) throw error;

    let rows = data ?? [];
    if (rows.length === 0) {
      const shared = await supabase
        .from("documents")
        .select("*")
        .eq("processing_status", "completed")
        .order("created_at", { ascending: false })
        .limit(200);
      if (!shared.error && shared.data) rows = shared.data;
    }

    const enriched = await Promise.all(
      rows.map(async (d: any) => ({
        ...d,
        url: await signedUrl(supabase, d),
      })),
    );

    res.json({ success: true, documents: enriched });
  } catch (error) {
    console.error("List documents error:", error);
    res.status(500).json({ success: false, message: "Documents could not be loaded." });
  }
});

app.get("/api/documents/:documentId", requireAuth, async (req, res) => {
  try {
    const user = res.locals.user;
    const supabase = res.locals.supabase;
    const id = String(req.params.documentId);

    const { data, error } = await supabase
      .from("documents")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      res.status(404).json({ success: false, message: "Document not found." });
      return;
    }

    if (data.uploader_id && data.uploader_id !== user.id) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();
      const role = profile?.role || user.user_metadata?.role || "student";
      if (role !== "admin" && role !== "superadmin") {
        res.status(403).json({ success: false, message: "You do not have access to this document." });
        return;
      }
    }

    res.json({ success: true, document: { ...data, url: await signedUrl(supabase, data) } });
  } catch (error) {
    console.error("Get document error:", error);
    res.status(500).json({ success: false, message: "Document could not be loaded." });
  }
});

app.get("/api/documents/:documentId/status", requireAuth, async (req, res) => {
  try {
    const supabase = res.locals.supabase;
    const id = String(req.params.documentId);
    const { data, error } = await supabase
      .from("documents")
      .select("id, processing_status, processing_error, ai_course_title, ai_subject, ai_summary, course_code, program, faculty, year_level, institution, tags, confirmed")
      .eq("id", id)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      res.status(404).json({ success: false, message: "Document not found." });
      return;
    }
    res.json({ success: true, document: data });
  } catch (error) {
    console.error("Document status error:", error);
    res.status(500).json({ success: false, message: "Document status unavailable." });
  }
});

app.patch("/api/documents/:documentId", requireAuth, async (req, res) => {
  try {
    const supabase = res.locals.supabase;
    const id = String(req.params.documentId);
    const fields = ["course_code", "ai_course_title", "institution", "faculty", "program", "year_level", "confirmed"];
    const patch: Record<string, any> = {};
    for (const f of fields) {
      if (f in (req.body || {})) patch[f] = req.body[f];
    }
    if (Object.keys(patch).length === 0) {
      res.status(400).json({ success: false, message: "Nothing to update." });
      return;
    }

    const { data, error } = await supabase
      .from("documents")
      .update(patch)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    res.json({ success: true, document: data });
  } catch (error) {
    console.error("Patch document error:", error);
    res.status(500).json({ success: false, message: "Document could not be updated." });
  }
});

app.delete("/api/documents/:documentId", requireAuth, async (req, res) => {
  try {
    const supabase = res.locals.supabase;
    const id = String(req.params.documentId);
    const { error } = await supabase.from("documents").delete().eq("id", id);
    if (error) throw error;
    res.json({ success: true });
  } catch (error) {
    console.error("Delete document error:", error);
    res.status(500).json({ success: false, message: "Document could not be deleted." });
  }
});

app.post("/api/documents/upload", requireAuth, upload.single("file"), async (req: Request, res: Response) => {
  try {
    const user = res.locals.user;
    const supabase = res.locals.supabase;
    const file = (req as any).file;
    const category = readText((req.body as any)?.category, 30) || "Course";

    if (!file) {
      res.status(400).json({ success: false, message: "No file provided." });
      return;
    }

    const hash = createHash("sha256").update(file.buffer).digest("hex");

    const { data: existing } = await supabase
      .from("documents")
      .select("*")
      .eq("file_hash", hash)
      .eq("processing_status", "completed")
      .limit(1)
      .maybeSingle();

    if (existing) {
      if (existing.uploader_id === user.id) {
        res.json({ success: true, cached: true, document: existing });
        return;
      }

      const { data: cloned, error: cloneError } = await supabase
        .from("documents")
        .insert({
          uploader_id: user.id,
          file_name: file.originalname,
          mime_type: file.mimetype,
          file_size: file.size,
          category,
          file_hash: hash,
          processing_status: "completed",
          ai_course_title: existing.ai_course_title,
          ai_subject: existing.ai_subject,
          ai_summary: existing.ai_summary,
          course_code: existing.course_code,
          program: existing.program,
          faculty: existing.faculty,
          year_level: existing.year_level,
          institution: existing.institution,
          tags: existing.tags,
          file_path: existing.file_path,
          confirmed: existing.confirmed,
        })
        .select("*")
        .maybeSingle();

      if (cloneError) throw cloneError;
      res.json({ success: true, cached: true, document: cloned });
      return;
    }

    const { data: inserted, error: insertError } = await supabase
      .from("documents")
      .insert({
        uploader_id: user.id,
        file_name: file.originalname,
        mime_type: file.mimetype,
        file_size: file.size,
        category,
        file_hash: hash,
        processing_status: "processing",
      })
      .select("*")
      .maybeSingle();

    if (insertError) throw insertError;

    try {
      await fetch(`http://localhost:${PORT}/api/intelligence/process`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: req.headers.authorization || "",
          "x-learnova-session": String(req.headers["x-learnova-session"] || ""),
        },
        body: JSON.stringify({ documentId: inserted.id, userId: user.id }),
      });
    } catch { /* async processing */ }

    res.json({ success: true, cached: false, document: inserted });
  } catch (error) {
    console.error("Upload error:", error);
    res.status(500).json({ success: false, message: "Upload failed." });
  }
});

/* =====================================================================
   AI — saved lesson + chat cache + generate-test read-first
   ===================================================================== */

app.get("/api/ai/saved-lesson", async (req: Request, res: Response) => {
  try {
    const supabase = res.locals.supabase || createPublicSupabaseClient();
    const courseId = String(req.query.courseId || "");
    if (!courseId) {
      res.json({ success: true, lesson: null });
      return;
    }

    const { data } = await supabase
      .from("generated_lessons")
      .select("*")
      .eq("course_id", courseId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!data) {
      res.json({ success: true, lesson: null });
      return;
    }

    res.json({
      success: true,
      cached: true,
      lesson: {
        title: data.title,
        summary: data.summary,
        key_points: data.key_points || [],
        points: data.key_points || [],
        visual: data.visual_url || null,
        quiz: data.quiz || null,
        cached: true,
      },
    });
  } catch {
    res.json({ success: true, lesson: null });
  }
});

app.post("/api/ai/generate-lesson", requireAuth, async (req: Request, res: Response) => {
  try {
    const supabase = res.locals.supabase;
    const { courseId, documentId, goal, previousScore } = req.body || {};

    if (courseId) {
      const { data: existing } = await supabase
        .from("generated_lessons")
        .select("*")
        .eq("course_id", courseId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const isOverviewGoal = !goal || /this course|general|overview/i.test(String(goal));
      if (existing && isOverviewGoal) {
        res.json({
          success: true,
          cached: true,
          lesson: {
            title: existing.title,
            summary: existing.summary,
            key_points: existing.key_points || [],
            points: existing.key_points || [],
            visual: existing.visual_url || null,
            quiz: existing.quiz || null,
            cached: true,
          },
        });
        return;
      }
    }

    let aiResult: any = null;
    try {
      const resp = await fetch(`http://localhost:${PORT}/api/intelligence/generate-lesson`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: req.headers.authorization || "",
          "x-learnova-session": String(req.headers["x-learnova-session"] || ""),
        },
        body: JSON.stringify({ courseId, documentId, goal, previousScore }),
      });
      if (resp.ok) {
        const parsed = await resp.json();
        aiResult = parsed.lesson || parsed;
      }
    } catch { /* fallback below */ }

    if (!aiResult) {
      aiResult = {
        title: "Lesson",
        summary: "This lesson will be prepared based on your document.",
        points: ["Start with the basics.", "Ask Jonathan any question.", "Take a short test."],
        visual: null,
        quiz: null,
      };
    }

    if (courseId) {
      await supabase.from("generated_lessons").insert({
        course_id: courseId,
        goal: goal || "overview",
        title: aiResult.title || "Lesson",
        summary: aiResult.summary || "",
        key_points: aiResult.points || aiResult.key_points || [],
        visual_url: aiResult.visual || null,
        quiz: aiResult.quiz || null,
        created_at: new Date().toISOString(),
      });
    }

    res.json({ success: true, cached: false, lesson: aiResult });
  } catch (error) {
    console.error("Generate lesson error:", error);
    res.status(500).json({ success: false, message: "Lesson could not be generated." });
  }
});

app.post("/api/ai/chat", requireAuth, async (req: Request, res: Response) => {
  try {
    const supabase = res.locals.supabase;
    const { message, documentId, courseId } = req.body || {};
    const text = readText(message, 2000);
    if (!text) {
      res.status(400).json({ success: false, message: "Empty message." });
      return;
    }

    const norm = normalizeQuestion(text);
    const scope = documentId || courseId || "general";

    const { data: saved } = await supabase
      .from("ai_answers")
      .select("answer")
      .eq("scope", scope)
      .eq("question_norm", norm)
      .limit(1)
      .maybeSingle();

    if (saved?.answer) {
      res.json({ success: true, reply: saved.answer, cached: true });
      return;
    }

    let reply = "";
    try {
      const resp = await fetch(`http://localhost:${PORT}/api/intelligence/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: req.headers.authorization || "",
          "x-learnova-session": String(req.headers["x-learnova-session"] || ""),
        },
        body: JSON.stringify({ message: text, documentId, courseId }),
      });
      if (resp.ok) {
        const parsed = await resp.json();
        reply = parsed.reply || "";
      }
    } catch { /* fallback */ }

    if (!reply) reply = "Jonathan could not answer right now. Please try again.";

    await supabase.from("ai_answers").upsert(
      {
        scope,
        question: text,
        question_norm: norm,
        answer: reply,
        created_at: new Date().toISOString(),
      },
      { onConflict: "scope,question_norm" },
    );

    res.json({ success: true, reply, cached: false });
  } catch (error) {
    console.error("Chat error:", error);
    res.status(500).json({ success: false, message: "Chat failed." });
  }
});

app.post("/api/ai/generate-test", requireAuth, async (req: Request, res: Response) => {
  try {
    const supabase = res.locals.supabase;
    const courseId = readText(req.body?.courseId, 100);

    if (courseId) {
      const { data: cachedTest } = await supabase
        .from("generated_tests")
        .select("*")
        .eq("course_id", courseId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (cachedTest) {
        res.json({ success: true, cached: true, test: cachedTest.test });
        return;
      }
    }

    let test: any = null;
    try {
      const resp = await fetch(`http://localhost:${PORT}/api/intelligence/generate-test`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: req.headers.authorization || "",
          "x-learnova-session": String(req.headers["x-learnova-session"] || ""),
        },
        body: JSON.stringify({ courseId }),
      });
      if (resp.ok) {
        const parsed = await resp.json();
        test = parsed.test;
      }
    } catch { /* fallback */ }

    if (!test) {
      res.status(400).json({ success: false, message: "Could not generate test. Upload a document first." });
      return;
    }

    if (courseId) {
      await supabase.from("generated_tests").insert({
        course_id: courseId,
        test,
        created_at: new Date().toISOString(),
      });
    }

    res.json({ success: true, cached: false, test });
  } catch (error) {
    console.error("Generate test error:", error);
    res.status(500).json({ success: false, message: "Test could not be generated." });
  }
});

/* =====================================================================
   STUDENT — dashboard, course, lessons
   ===================================================================== */

app.get("/api/student/dashboard", requireAuth, async (_req, res) => {
  const user = res.locals.user;
  const supabase = res.locals.supabase;

  try {
    const { data: enrollments, error: enrollmentError } = await supabase
      .from("enrollments")
      .select("id, course_id, status, enrolled_at")
      .eq("student_id", user.id);

    if (enrollmentError) throw enrollmentError;

    const enrollmentRows = enrollments ?? [];
    const courseIds = [...new Set(enrollmentRows.map((row: any) => row.course_id).filter(Boolean))];

    let courses: any[] = [];
    let lessons: any[] = [];
    let progress: any[] = [];

    if (courseIds.length > 0) {
      const [courseResult, lessonResult, progressResult] = await Promise.all([
        supabase
          .from("courses")
          .select("id, title, code, description, category, level, status")
          .in("id", courseIds),
        supabase
          .from("lessons")
          .select("id, course_id, title, position")
          .in("course_id", courseIds)
          .order("position", { ascending: true }),
        supabase
          .from("lesson_progress")
          .select("lesson_id, completed_at")
          .eq("student_id", user.id),
      ]);

      if (courseResult.error) throw courseResult.error;
      if (lessonResult.error) throw lessonResult.error;
      if (progressResult.error) throw progressResult.error;

      courses = courseResult.data ?? [];
      lessons = lessonResult.data ?? [];
      progress = progressResult.data ?? [];
    }

    const { data: records, error: recordsError } = await supabase
      .from("academic_records")
      .select("id, course_id, assessment_name, score, max_score, feedback, recorded_at")
      .eq("student_id", user.id)
      .order("recorded_at", { ascending: false });

    if (recordsError) throw recordsError;

    const completedLessonIds = new Set(progress.map((item: any) => item.lesson_id));

    const studentCourses = enrollmentRows
      .map((enrollment: any) => {
        const course = courses.find((item: any) => item.id === enrollment.course_id);
        if (!course) return null;
        const courseLessons = lessons.filter((lesson: any) => lesson.course_id === course.id);
        const completed = courseLessons.filter((lesson: any) => completedLessonIds.has(lesson.id)).length;
        const total = courseLessons.length;
        return {
          enrollment_id: enrollment.id,
          enrolled_at: enrollment.enrolled_at,
          enrollment_status: enrollment.status,
          id: course.id,
          title: course.title,
          code: course.code,
          description: course.description,
          category: course.category,
          level: course.level,
          total_lessons: total,
          completed_lessons: completed,
          progress_percent: total > 0 ? Math.round((completed / total) * 100) : 0,
        };
      })
      .filter(Boolean);

    const academicRecords = records ?? [];
    const scoredRecords = academicRecords.filter(
      (record: any) => typeof record.score === "number" && typeof record.max_score === "number" && record.max_score > 0,
    );

    const averagePerformance =
      scoredRecords.length > 0
        ? Math.round(
            scoredRecords.reduce(
              (sum: number, record: any) => sum + (record.score / record.max_score) * 100,
              0,
            ) / scoredRecords.length,
          )
        : null;

    res.status(200).json({
      success: true,
      student: { id: user.id, email: user.email },
      summary: {
        enrolled_courses: studentCourses.length,
        completed_lessons: progress.length,
        academic_records: academicRecords.length,
        average_performance: averagePerformance,
      },
      courses: studentCourses,
      academic_records: academicRecords,
    });
  } catch (error) {
    console.error("Student dashboard error:", error);
    res.status(500).json({ success: false, message: "Student dashboard data could not be loaded." });
  }
});

app.get("/api/student/courses/:courseId", requireAuth, async (req, res) => {
  try {
    const user = res.locals.user;
    const supabase = res.locals.supabase;
    const courseId = String(req.params.courseId);

    const { data: courseResult, error: courseError } = await supabase
      .from("courses")
      .select("id, title, code, description, category, level, status")
      .eq("id", courseId)
      .maybeSingle();

    if (courseError) throw courseError;

    if (courseResult) {
      const { data: lessonsResult, error: lessonsError } = await supabase
        .from("lessons")
        .select("id, course_id, title, content, position")
        .eq("course_id", courseId)
        .order("position", { ascending: true });

      if (lessonsError) throw lessonsError;
      const lessons = lessonsResult ?? [];

      let progress: { lesson_id: string }[] = [];
      if (lessons.length > 0) {
        const { data } = await supabase
          .from("lesson_progress")
          .select("lesson_id")
          .eq("student_id", user.id)
          .in("lesson_id", lessons.map((l: any) => l.id));
        progress = data ?? [];
      }

      const completedIds = new Set(progress.map((item) => item.lesson_id));
      res.json({
        success: true,
        course: courseResult,
        lessons: lessons.map((lesson: any) => ({ ...lesson, completed: completedIds.has(lesson.id) })),
      });
      return;
    }

    const { data: doc, error: docError } = await supabase
      .from("documents")
      .select("*")
      .eq("id", courseId)
      .maybeSingle();

    if (docError) throw docError;
    if (!doc) {
      res.status(404).json({ success: false, message: "Course not found." });
      return;
    }

    res.json({
      success: true,
      course: {
        id: doc.id,
        title: doc.ai_course_title || doc.file_name,
        description: doc.ai_summary,
        category: doc.ai_subject,
      },
      lessons: [],
    });
  } catch (error) {
    console.error("Course details error:", error);
    res.status(500).json({ success: false, message: "Course details could not be loaded." });
  }
});

app.get("/api/student/lessons/:lessonId", requireAuth, async (req, res) => {
  try {
    const user = res.locals.user;
    const supabase = res.locals.supabase;
    const lessonId = String(req.params.lessonId);

    const { data: lesson, error: lessonError } = await supabase
      .from("lessons")
      .select("id, course_id, title, content, position")
      .eq("id", lessonId)
      .maybeSingle();

    if (lessonError) throw lessonError;
    if (!lesson) {
      res.status(404).json({ success: false, message: "Lesson not found." });
      return;
    }

    const { data: progress } = await supabase
      .from("lesson_progress")
      .select("id")
      .eq("student_id", user.id)
      .eq("lesson_id", lessonId)
      .limit(1)
      .maybeSingle();

    res.json({ success: true, lesson, completed: Boolean(progress) });
  } catch (error) {
    console.error("Lesson retrieval error:", error);
    res.status(500).json({ success: false, message: "Lesson could not be loaded." });
  }
});

app.post("/api/student/lessons/:lessonId/complete", requireAuth, async (req, res) => {
  try {
    const user = res.locals.user;
    const supabase = res.locals.supabase;
    const lessonId = String(req.params.lessonId);

    const { data: existing } = await supabase
      .from("lesson_progress")
      .select("id")
      .eq("student_id", user.id)
      .eq("lesson_id", lessonId)
      .limit(1)
      .maybeSingle();

    if (!existing) {
      const { error } = await supabase.from("lesson_progress").insert({ student_id: user.id, lesson_id: lessonId });
      if (error) throw error;
    }
    res.json({ success: true, completed: true });
  } catch (error) {
    console.error("Lesson completion error:", error);
    res.status(500).json({ success: false, message: "Lesson completion could not be saved." });
  }
});

/* =====================================================================
   ADMIN — full control
   ===================================================================== */

app.get("/api/admin/users", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const supabase = res.locals.supabase;
    const { data, error } = await supabase
      .from("profiles")
      .select("id, email, display_name, role, created_at, updated_at")
      .order("created_at", { ascending: false });
    if (error) throw error;

    const users = (data ?? []).map((u: any) => ({
      id: u.id,
      email: u.email,
      display_name: u.display_name || "",
      role: u.role || "student",
      status: "active",
      created_at: u.created_at,
      last_seen: u.updated_at,
    }));
    res.json({ success: true, users });
  } catch (error) {
    console.error("Admin users error:", error);
    res.status(500).json({ success: false, message: "Users could not be loaded." });
  }
});

app.get("/api/admin/documents", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const supabase = res.locals.supabase;
    const { data, error } = await supabase.from("documents").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    res.json({ success: true, documents: data ?? [] });
  } catch (error) {
    console.error("Admin documents error:", error);
    res.status(500).json({ success: false, message: "Documents could not be loaded." });
  }
});

app.get("/api/admin/courses", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const supabase = res.locals.supabase;
    const { data, error } = await supabase.from("courses").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    res.json({ success: true, courses: data ?? [] });
  } catch (error) {
    console.error("Admin courses error:", error);
    res.status(500).json({ success: false, message: "Courses could not be loaded." });
  }
});

app.get("/api/admin/activity", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const supabase = res.locals.supabase;
    const { data, error } = await supabase.from("activity_log").select("*").order("at", { ascending: false }).limit(100);
    if (error) throw error;
    res.json({ success: true, activity: data ?? [] });
  } catch {
    res.json({ success: true, activity: [] });
  }
});

app.get("/api/admin/ai/health", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const start = Date.now();
    const resp = await fetch(`http://localhost:${PORT}/api/intelligence/ai-health`).catch(() => null);
    const latency = Date.now() - start;
    const ok = !!resp && resp.ok;
    res.json({
      success: true,
      health: {
        ok,
        provider: ok ? "Groq" : "Unknown",
        latency_ms: latency,
        checked_at: new Date().toISOString(),
      },
    });
  } catch {
    res.json({ success: true, health: { ok: false, message: "AI health unavailable" } });
  }
});

app.get("/api/admin/system", requireAuth, requireAdmin, async (_req, res) => {
  res.json({
    success: true,
    system: {
      node: process.version,
      port: PORT,
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      supabase_configured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY),
    },
  });
});

app.patch("/api/admin/users/:userId/role", requireAuth, requireAdmin, async (req, res) => {
  try {
    const supabase = res.locals.supabase;
    const userId = String(req.params.userId);
    const role = readText(req.body?.role, 30) || "student";
    if (!["student", "tutor", "admin", "superadmin"].includes(role)) {
      res.status(400).json({ success: false, message: "Invalid role." });
      return;
    }
    const { error } = await supabase.from("profiles").update({ role }).eq("id", userId);
    if (error) throw error;
    res.json({ success: true });
  } catch (error) {
    console.error("Admin role update error:", error);
    res.status(500).json({ success: false, message: "Role could not be updated." });
  }
});

app.patch("/api/admin/users/:userId/status", requireAuth, requireAdmin, async (req, res) => {
  try {
    const admin = createAdminSupabaseClient();
    const userId = String(req.params.userId);
    const status = readText(req.body?.status, 20) || "active";
    const { error } = await admin.auth.admin.updateUserById(userId, {
      ban_duration: status === "suspended" ? "876000h" : "none",
    } as any);
    if (error) throw error;
    res.json({ success: true });
  } catch (error) {
    console.error("Admin status update error:", error);
    res.status(500).json({ success: false, message: "Status could not be updated." });
  }
});

app.delete("/api/admin/users/:userId", requireAuth, requireAdmin, async (req, res) => {
  try {
    const admin = createAdminSupabaseClient();
    const userId = String(req.params.userId);
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) throw error;
    res.json({ success: true });
  } catch (error) {
    console.error("Admin delete user error:", error);
    res.status(500).json({ success: false, message: "User could not be deleted." });
  }
});

app.post("/api/admin/documents/:documentId/reprocess", requireAuth, requireAdmin, async (req, res) => {
  try {
    const supabase = res.locals.supabase;
    const id = String(req.params.documentId);
    await supabase.from("documents").update({ processing_status: "processing" }).eq("id", id);
    await fetch(`http://localhost:${PORT}/api/intelligence/process`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: req.headers.authorization || "",
        "x-learnova-session": String(req.headers["x-learnova-session"] || ""),
      },
      body: JSON.stringify({ documentId: id }),
    }).catch(() => null);
    res.json({ success: true });
  } catch (error) {
    console.error("Admin reprocess error:", error);
    res.status(500).json({ success: false, message: "Reprocess failed." });
  }
});

app.post("/api/admin/broadcast", requireAuth, requireAdmin, async (req, res) => {
  try {
    const supabase = res.locals.supabase;
    const message = readText(req.body?.message, 500);
    if (!message) {
      res.status(400).json({ success: false, message: "Broadcast message is required." });
      return;
    }
    await supabase.from("broadcasts").insert({ message, sent_at: new Date().toISOString() });
    res.json({ success: true });
  } catch (error) {
    console.error("Broadcast error:", error);
    res.status(500).json({ success: false, message: "Broadcast could not be sent." });
  }
});

/* =====================================================================
   FALLBACKS & SERVER BOOT
   ===================================================================== */

app.use("/api", (_req: Request, res: Response) => {
  res.status(404).json({ success: false, message: "API endpoint not found." });
});

const errorHandler: ErrorRequestHandler = (_error, _req, res, _next) => {
  res.status(500).json({ success: false, message: "An internal server error occurred." });
};

app.use(errorHandler);

const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(`Learnova API running at http://localhost:${PORT}`);
});

const shutdown = (signal: string) => {
  console.log(`${signal} received. Closing Learnova API...`);
  server.close(() => {
    console.log("Learnova API stopped safely.");
    process.exit(0);
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));