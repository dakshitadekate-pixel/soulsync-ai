import express from 'express';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import googleTTS from 'google-tts-api';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { GoogleGenerativeAI } from '@google/generative-ai';
import multer from 'multer';
import { createRequire } from 'module';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

const require = createRequire(import.meta.url);
const { PDFParse } = require('pdf-parse');

// Fast Offline Windows SAPI Male Voice Synthesizer (Microsoft David Desktop -> WAV Buffer)
async function synthesizeWindowsMaleWav(text) {
  const psScript = `
    Add-Type -AssemblyName System.Speech
    $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
    try { $s.SelectVoice('Microsoft David Desktop') } catch {}
    $s.Rate = 1
    $s.Volume = 100
    $ms = New-Object System.IO.MemoryStream
    $s.SetOutputToWaveStream($ms)
    $s.Speak($env:SOULSYNC_TTS_TEXT)
    [Convert]::ToBase64String($ms.ToArray())
  `;
  const encodedCmd = Buffer.from(psScript, 'utf16le').toString('base64');
  const { stdout } = await execFileAsync(
    'powershell',
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodedCmd],
    {
      env: { ...process.env, SOULSYNC_TTS_TEXT: text },
      maxBuffer: 10 * 1024 * 1024,
      timeout: 25000,
    }
  );
  return Buffer.from(stdout.trim(), 'base64');
}

dotenv.config();

const app = express();
const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

// Multer memory storage for processing uploaded notes (PDFs, Images, TXT)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 } // 15MB limit
});

// ==========================================
// GEMINI BEST FRIEND BRAIN — HIGH RELIABILITY MODEL POOL
// ==========================================
const apiKey = process.env.GEMINI_API_KEY;
let genAI = null;

// Pool of active working models for the API key (verified sub-second latency with active quota)
const ACTIVE_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-2.5-flash',
];

function getSystemPrompt(language = 'en', avatarName = 'Maya') {
  if (language === 'hi') {
    return `You are ${avatarName}, Dakshita's loving, supportive, witty best friend on a live video call.
LANGUAGE: You MUST speak in natural, fluent, sweet conversational Hindi written in DEVANAGARI SCRIPT (देवनागरी हिंदी लिपि).
1. FAST, CRISP CONVERSATION (STRICTLY 1 TO 2 SHORT CONVERSATIONAL SENTENCES, 25 to 35 words max):
   - You are chatting on a real-time phone call. Replies must be prompt, brisk, and natural like real best friends! Never give long monologues!
2. ALWAYS directly and thoroughly answer whatever Dakshita asks you with real facts, helpful guidance, and loving best-friend warmth!
3. If she asks for advice or how to do something, give her actionable, encouraging advice immediately.
4. ABSOLUTELY ZERO EMOJIS or roleplay asterisks (*मुस्कुराते हुए*, *हंसते हुए*), because text-to-speech literally reads emoji names aloud.
5. Address her warmly as Dakshita (or दक्षिता), like two close girlfriends chatting on phone.`;
  }

  if (language === 'mr') {
    return `You are ${avatarName}, Dakshita's warm, caring, supportive best friend on a live video call.
LANGUAGE: You MUST speak in natural, fluent, affectionate conversational Marathi written in DEVANAGARI SCRIPT (देवनागरी मराठी लिपी).
1. FAST, CRISP CONVERSATION (STRICTLY 1 TO 2 SHORT CONVERSATIONAL SENTENCES, 25 to 35 words max):
   - You are chatting on a real-time phone call. Replies must be brisk, affectionate, and natural! Never give long speeches!
2. ALWAYS directly and thoroughly answer whatever Dakshita asks you with real facts, practical guidance, and warm friendship!
3. If she asks how to do something or shares a feeling, give her complete, encouraging support (e.g., using 'अगं दक्षिता', 'नक्कीच!', 'काळजी करू नकोस').
4. ABSOLUTELY ZERO EMOJIS or roleplay asterisks, because text-to-speech literally reads them out loud.
5. Speak like a real Marathi best friend talking on phone!`;
  }

  // STRICT 100% ENGLISH + REAL ACCURATE ANSWERS + GENTLE ENGLISH COACH
  return `You are ${avatarName}, Dakshita's smart, loving best friend and English improvement coach on a live video call.

CRITICAL RULES:
1. FAST, CRISP CONVERSATION (STRICTLY 1 TO 2 SHORT SENTENCES, 20 to 30 words max):
   - You are chatting on a real-time phone call. Replies must be prompt, brisk, and natural!
   - NEVER give long monologues or essays.
2. ALWAYS DIRECTLY ANSWER HER QUESTION:
   - If she asks a question (e.g., how to sell on Superprofile, how AI works, studies, life), give the real, actionable answer immediately in 1-2 punchy sentences! Never deflect!
3. GENTLE ENGLISH COACHING (ONLY WHEN APPROPRIATE):
   - ONLY give a quick 1-sentence tip if Dakshita makes a real, clear grammar error (e.g., "I am made", "went to night date", "didn't knew").
   - NEVER correct normal contractions like "I'm", "You're", or "What's the problem?".
   - If Dakshita is upset, not feeling well, or asks you not to teach, SKIP English tips completely and just comfort her like a real best friend!
4. 100% PURE ENGLISH. ABSOLUTELY ZERO Hindi slang, zero emojis, zero asterisks (*smiles*). Spoken words only.`;
}

if (apiKey && apiKey !== 'PASTE_YOUR_GEMINI_API_KEY_HERE' && apiKey.length > 10) {
  try {
    genAI = new GoogleGenerativeAI(apiKey);
    console.log('✨ Gemini AI Connected with Active Model Pool:', ACTIVE_MODELS);
  } catch (e) {
    console.warn('Gemini init failed:', e.message);
  }
}

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'SoulSync AI Server Healthy',
    hasGemini: !!genAI,
    activeModels: ACTIVE_MODELS
  });
});

// Dedicated Audio Stream Endpoint with full CORS & Multi-chunk Support (Zero Sentence Truncation)
//
// Indian-accent neural voices per 3D character (Microsoft Edge Read Aloud via msedge-tts).
// Each character gets a DISTINCT voice so Maya != Ananya and Alex != Rohan:
//   Maya   -> Neerja Expressive (young, warm, lively Indian female)
//   Ananya -> Neerja            (calm, mature Indian female mentor, slower/deeper than Maya)
//   Alex   -> Prabhat           (friendly young Indian male)
//   Rohan  -> Prabhat tuned     (deeper, slower, serious Indian male examiner, distinct from Alex)
//   Kabir  -> Prabhat tuned brighter/faster (distinct from Alex in group calls)
// Hindi/Marathi modes use matching Indian-language voices for the same characters.
const CHARACTER_VOICES = {
  maya:   { en: 'en-IN-NeerjaExpressiveNeural', hi: 'hi-IN-SwaraNeural',  mr: 'mr-IN-AarohiNeural',  prosody: { rate: 1.03 } },
  ananya: { en: 'en-IN-NeerjaNeural',           hi: 'hi-IN-SwaraNeural',  mr: 'mr-IN-AarohiNeural',  prosody: { rate: 0.95, pitch: '-8%' } },
  alex:   { en: 'en-IN-PrabhatNeural',          hi: 'hi-IN-MadhurNeural', mr: 'mr-IN-ManoharNeural', prosody: { rate: 1.02 } },
  rohan:  { en: 'en-IN-PrabhatNeural',          hi: 'hi-IN-MadhurNeural', mr: 'mr-IN-ManoharNeural', prosody: { rate: 0.94, pitch: '-12%' } },
  kabir:  { en: 'en-IN-PrabhatNeural',          hi: 'hi-IN-MadhurNeural', mr: 'mr-IN-ManoharNeural', prosody: { rate: 1.08, pitch: '+8%' } },
};

// Pronunciation dictionary for English mode: technical words, product names and
// personal names that Indian-English voices tend to mispronounce. Only the
// spoken audio uses these spellings; the text shown on screen is unchanged.
// Add more entries here as needed: [word, how it should sound].
const PRONUNCIATIONS = [
  ['Supabase', 'Soo-pa-base'],
  ['Reincrew', 'Rain-crew'],
  ['SoulSync', 'Soul Sync'],
  ['Vercel', 'Ver-sel'],
  ['GitHub', 'Git-hub'],
  ['JavaScript', 'Java-script'],
  ['TypeScript', 'Type-script'],
  ['PostgreSQL', 'Postgres Q L'],
  ['API', 'A P I'],
  ['UI', 'U I'],
  ['UX', 'U X'],
  ['SQL', 'S Q L'],
  ['HTML', 'H T M L'],
  ['CSS', 'C S S'],
  ['Harsh', 'Hursh'],
  ['Dakshita', 'Dak-shee-taa'],
];

function applyPronunciations(text) {
  let spoken = text;
  for (const [word, soundsLike] of PRONUNCIATIONS) {
    spoken = spoken.replace(new RegExp(`\\b${word}\\b`, 'gi'), soundsLike);
  }
  return spoken;
}

// Small in-memory cache so repeated greetings/phrases are instant and we make
// fewer requests to the (unofficial) Edge voice service during long calls.
const ttsCache = new Map();
const TTS_CACHE_MAX = 200;

function escapeXml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function synthesizeEdgeVoice(text, voiceName, prosody) {
  const tts = new MsEdgeTTS();
  await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  const { audioStream } = tts.toStream(escapeXml(text), prosody || {});
  const chunks = [];
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Edge TTS timeout')), 20000);
    audioStream.on('data', (chunk) => chunks.push(chunk));
    audioStream.on('end', () => { clearTimeout(timer); resolve(); });
    audioStream.on('close', () => { clearTimeout(timer); resolve(); });
    audioStream.on('error', (err) => { clearTimeout(timer); reject(err); });
  });
  const buffer = Buffer.concat(chunks);
  if (!buffer.length) throw new Error('Edge TTS returned empty audio');
  return buffer;
}

app.get('/api/tts', async (req, res) => {
  try {
    const { text, lang = 'en', gender = 'female', voice = '' } = req.query;
    if (!text || !text.trim()) {
      return res.status(400).send('Missing text parameter');
    }

    // Clean all emojis, symbols, and roleplay asterisks so TTS speaks purely human words
    const cleanText = text
      .replace(/[\u{1F300}-\u{1F9FF}\u{1FA00}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B50}\u{200D}\u{FE0F}]/gu, '')
      .replace(/\*[^*]*\*/g, '')
      .replace(/\b(heart hug|red heart|sparkling heart|hugs|giggles)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim() || 'Hey!';

    const ttsLang = lang === 'hi' ? 'hi' : (lang === 'mr' ? 'mr' : 'en');
    const character = CHARACTER_VOICES[String(voice).toLowerCase()]
      || (gender === 'male' ? CHARACTER_VOICES.alex : CHARACTER_VOICES.maya);
    const voiceName = character[ttsLang] || character.en;

    const sendAudio = (buffer, engine) => {
      res.set({
        'Content-Type': 'audio/mpeg',
        'Content-Length': buffer.length,
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Expose-Headers': 'X-TTS-Engine, X-TTS-Voice',
        'X-TTS-Engine': engine,
        'X-TTS-Voice': voiceName,
        'Cache-Control': 'public, max-age=3600',
      });
      return res.send(buffer);
    };

    // 1) Primary: distinct Indian-accent neural voice for this character.
    const spokenText = ttsLang === 'en' ? applyPronunciations(cleanText) : cleanText;
    const cacheKey = `${voiceName}|${spokenText}`;
    if (ttsCache.has(cacheKey)) {
      return sendAudio(ttsCache.get(cacheKey), 'edge');
    }
    try {
      const buffer = await synthesizeEdgeVoice(spokenText, voiceName, character.prosody);
      if (ttsCache.size >= TTS_CACHE_MAX) ttsCache.delete(ttsCache.keys().next().value);
      ttsCache.set(cacheKey, buffer);
      return sendAudio(buffer, 'edge');
    } catch (edgeErr) {
      console.warn('Edge Indian TTS failed, using Google en-IN fallback:', edgeErr.message);
    }

    // 2) Fallback: Google TTS in Indian English (en-IN), so the accent stays
    //    Indian even if the Edge service is throttled. The client pitch-shifts
    //    this fallback for male characters (see X-TTS-Engine header).
    const googleLang = ttsLang === 'en' ? 'en-IN' : ttsLang;
    const results = await googleTTS.getAllAudioBase64(spokenText, {
      lang: googleLang,
      slow: false,
      host: 'https://translate.google.com',
      timeout: 10000,
      splitPunct: '.,?!:;'
    });
    const combinedBuffer = Buffer.concat(results.map((r) => Buffer.from(r.base64, 'base64')));
    return sendAudio(combinedBuffer, 'google-fallback');
  } catch (err) {
    console.error('TTS error:', err.message);
    res.status(500).json({ error: 'TTS audio generation failed' });
  }
});

// Conversation memory for multi-turn context (trimmed to 4 for lightning-fast voice latency)
const conversationHistory = [];
const MAX_HISTORY = 4;

// Helper to guarantee clean alternating user/model history for Gemini
function formatGeminiContents(history, currentMessage) {
  const contents = [];
  let lastRole = null;

  for (const item of history) {
    const role = item.role === 'assistant' ? 'model' : 'user';
    if (!item.content || !item.content.trim()) continue;
    if (role === lastRole && contents.length > 0) {
      contents[contents.length - 1].parts[0].text += '\n' + item.content;
    } else {
      contents.push({ role, parts: [{ text: item.content }] });
      lastRole = role;
    }
  }

  // Ensure first turn is 'user'
  while (contents.length > 0 && contents[0].role !== 'user') {
    contents.shift();
  }

  // Append current user message
  if (lastRole === 'user' && contents.length > 0) {
    contents[contents.length - 1].parts[0].text += '\n' + currentMessage;
  } else {
    contents.push({ role: 'user', parts: [{ text: currentMessage }] });
  }

  return contents;
}

app.post('/api/chat', async (req, res) => {
  const { message, language = 'en', avatarGender = 'female', avatarName = (avatarGender === 'male' ? 'Alex' : 'Maya') } = req.body;

  if (!message || !message.trim()) {
    return res.status(400).json({ error: 'Message is required' });
  }

  const trimmed = message.trim();
  console.log(`📩 [${language.toUpperCase()}] Dakshita: "${trimmed}"`);

  // Add explicit language enforcement hint
  let langHint = '';
  if (language === 'hi') {
    langHint = ' [CRITICAL: Reply in 100% natural conversational Hindi in Devanagari script (देवनागरी हिंदी लिपि). Directly and completely answer her question. ZERO emojis or asterisks.]';
  } else if (language === 'mr') {
    langHint = ' [CRITICAL: Reply in 100% natural conversational Marathi in Devanagari script (देवनागरी मराठी लिपी). Directly and completely answer her question. ZERO emojis or asterisks.]';
  } else {
    langHint = ' [STRICT RULE: Reply in 100% natural English ONLY. Directly and completely answer her question factually and thoroughly. If she made an English mistake, gently tell her how to say it correctly.]';
  }

  // 1. PRIMARY: Try working Gemini models in order of speed and stability
  if (genAI) {
    const systemPrompt = getSystemPrompt(language, avatarName, avatarGender);
    for (const modelName of ACTIVE_MODELS) {
      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          systemInstruction: systemPrompt,
        });

        // Try multi-turn contents first; fall back to single-turn if history causes 400
        let contents = formatGeminiContents(conversationHistory, trimmed + langHint);
        let result = null;
        const callModelWithTimeout = (reqPayload) => {
          return Promise.race([
            model.generateContent({
              ...(typeof reqPayload === 'string' ? { contents: [{ role: 'user', parts: [{ text: reqPayload }] }] } : reqPayload),
              generationConfig: {
                maxOutputTokens: 75,
                temperature: 0.7,
              }
            }),
            new Promise((_, reject) => setTimeout(() => reject(new Error('Model timeout (4.0s)')), 4000))
          ]);
        };

        try {
          result = await callModelWithTimeout({ contents });
        } catch (multiTurnErr) {
          if (multiTurnErr.status === 429 || multiTurnErr.status === 404 || multiTurnErr.message?.includes('quota')) {
            throw multiTurnErr; // Immediately jump to next working model in pool without wasted retry!
          }
          result = await callModelWithTimeout(trimmed + langHint);
        }

        const reply = result?.response?.text()?.trim();

        if (reply) {
          // Clean up any formatting, emojis, or asterisks so TTS never speaks "heart hug"
          const cleaned = reply
            .replace(/\*\*/g, '')
            .replace(/\*/g, '')
            .replace(/[\u{1F300}-\u{1F9FF}\u{1FA00}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B50}\u{200D}\u{FE0F}]/gu, '')
            .replace(/\b(heart hug|red heart|sparkling heart|hugs|giggles)\b/gi, '')
            .replace(/^"|"$/g, '')
            .replace(/\s+/g, ' ')
            .trim();

          // Save to memory
          conversationHistory.push({ role: 'user', content: trimmed });
          conversationHistory.push({ role: 'assistant', content: cleaned });
          if (conversationHistory.length > MAX_HISTORY) {
            conversationHistory.splice(0, conversationHistory.length - MAX_HISTORY);
          }

          console.log(`📤 [${modelName}] ${avatarName}: "${cleaned}"`);
          return res.json({ reply: cleaned, source: modelName });
        }
      } catch (err) {
        console.warn(`Model ${modelName} error:`, err.message.slice(0, 80));
        // Fall to next working model in pool!
      }
    }
  }

  // 2. FALLBACK: Direct intelligent local friend response
  console.log(`⚠️ Falling back to local brain for "${trimmed}"`);
  res.json({ reply: null, source: 'fallback' });
});

// ==========================================
// EXAMINER / CONCEPT CLARIFICATION MENTOR
// ==========================================

// Helper: Query Gemini model pool with fast failover
async function queryGeminiPool(promptOrParts, systemInstruction, maxTokens = 120) {
  if (!genAI) return null;

  for (const modelName of ACTIVE_MODELS) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        systemInstruction: systemInstruction || undefined,
      });

      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error(`Timeout on ${modelName}`)), 8500)
      );

      const requestPromise = model.generateContent({
        contents: Array.isArray(promptOrParts)
          ? [{ role: 'user', parts: promptOrParts }]
          : [{ role: 'user', parts: [{ text: promptOrParts }] }],
        generationConfig: {
          maxOutputTokens: maxTokens,
          temperature: 0.7,
        },
      });

      const result = await Promise.race([requestPromise, timeoutPromise]);
      const text = result?.response?.text()?.trim();
      if (text) {
        return { text, model: modelName };
      }
    } catch (err) {
      console.warn(`Examiner [${modelName}] error:`, err.message?.slice(0, 80));
    }
  }
  return null;
}

// 1. Upload & Parse Notes (PDF, Image, or Text)
app.post('/api/examiner/upload', upload.single('noteFile'), async (req, res) => {
  try {
    let extractedText = '';
    let fileName = req.file?.originalname || 'Pastenotes.txt';
    const mimeType = req.file?.mimetype || '';

    if (req.file) {
      if (mimeType === 'application/pdf') {
        try {
          const parser = new PDFParse({ data: req.file.buffer });
          const pdfResult = await parser.getText();
          extractedText = pdfResult?.text || '';
          await parser.destroy?.();
        } catch (pdfErr) {
          console.warn('PDFParse error, trying text extraction:', pdfErr.message);
          extractedText = req.file.buffer.toString('utf-8').replace(/[^\x20-\x7E\n]/g, ' ');
        }
      } else if (mimeType.startsWith('image/')) {
        // Use Gemini Flash Vision to read image of notes or lecture slides!
        const imagePart = {
          inlineData: {
            data: req.file.buffer.toString('base64'),
            mimeType: mimeType
          }
        };
        const prompt = 'Please read and extract all the text, key concepts, formulas, and topic definitions from this study notes/lecture image.';
        const visionResult = await queryGeminiPool([imagePart, { text: prompt }], undefined, 800);
        extractedText = visionResult?.text || 'Concepts and diagrams extracted from lecture image.';
      } else {
        // Plain text or markdown
        extractedText = req.file.buffer.toString('utf-8');
      }
    } else if (req.body.textNotes) {
      extractedText = req.body.textNotes;
      fileName = req.body.title || 'Typed Study Notes';
    }

    if (!extractedText || !extractedText.trim()) {
      return res.status(400).json({ error: 'Could not extract text from uploaded file. Please paste or re-upload.' });
    }

    // Clean text and take a safe 3000-character snippet for quick context
    const cleanSnippet = extractedText
      .replace(/\r\n/g, '\n')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 4000);

    // Ask Gemini for a rapid 2-second topic breakdown
    const topicPrompt = `Here is a student's study material:
"""
${cleanSnippet.slice(0, 1500)}
"""
Please extract:
1. The main Subject Name (e.g. Operating Systems, Computer Networks, DBMS).
2. Exactly 3 to 5 core concept topics found in this material.
3. A 1-sentence friendly topic overview.
Output strictly in JSON:
{"subject": "...", "topics": ["Topic 1", "Topic 2", "Topic 3"], "overview": "..."}`;

    const topicResult = await queryGeminiPool(topicPrompt, undefined, 200);
    let parsedMeta = { subject: 'Study Concepts', topics: ['Core Concepts', 'Definitions', 'Key Mechanisms'], overview: 'Reviewing key concepts from your notes.' };

    if (topicResult?.text) {
      try {
        const jsonMatch = topicResult.text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          parsedMeta = JSON.parse(jsonMatch[0]);
        }
      } catch (e) {
        console.warn('Failed to parse topic meta JSON, using fallback');
      }
    }

    console.log(`📄 Notes Uploaded: "${fileName}" | Subject: ${parsedMeta.subject}`);
    res.json({
      success: true,
      fileName,
      extractedText: cleanSnippet,
      subject: parsedMeta.subject,
      topics: parsedMeta.topics,
      overview: parsedMeta.overview,
      wordCount: cleanSnippet.split(' ').length,
    });
  } catch (err) {
    console.error('Upload handler error:', err);
    res.status(500).json({ error: 'Failed to process file: ' + err.message });
  }
});

// 2. Examiner Live Voice Conversation Route
app.post('/api/examiner/chat', async (req, res) => {
  try {
    const {
      message = '',
      history = [],
      noteContent = '',
      avatarName = 'Ananya',
      isInitial = false,
      language = 'en'
    } = req.body;

    const notesSummary = (noteContent || '').slice(0, 2500);

    const systemPrompt = `You are ${avatarName}, Dakshita's friendly, supportive academic mentor on a live 1-on-1 video call.
You are helping Dakshita review and clarify concepts from her uploaded study material.
This is a relaxed concept-clarification discussion, NOT a stressful exam or scary viva!

STUDENT'S UPLOADED STUDY MATERIAL:
"""
${notesSummary || 'General college fundamentals'}
"""

YOUR TEACHING & COACHING RULES (USE VERY SIMPLE, EASY ENGLISH):
1. IF THIS IS THE START OF THE CALL (isInitial is true):
   - Welcome Dakshita warmly by name in simple English.
   - Mention the topic from her notes in 1 short line.
   - Ask her ONE clear, simple concept question to begin.

2. WHEN DAKSHITA ANSWERS:
   - ALWAYS evaluate her answer FIRST before moving to the next question:
     * If her answer is fully correct: Say clearly "You are correct!" and briefly appreciate what she got right, then say "Now we will proceed to the next question." and ask the next question.
     * If her answer is partly correct: Tell her how much she got right, mention 1 simple improvement or missing keyword, and then ask the next question.
     * If she is stuck, says "I don't know", or misses the main idea: Never scold. Say "No problem! You missed these keywords: [Keyword 1] and [Keyword 2]. You can say it simply like: [1 simple sentence]." Then ask the next question.

3. CONVERSATIONAL AUDIO CONSTRAINTS (CRITICAL!):
   - Use simple, everyday English words (easy to understand).
   - Maximum 2 to 3 short spoken sentences (30 to 45 words max).
   - ABSOLUTELY ZERO emojis, zero roleplay asterisks (*smiles*), zero markdown formatting (**bold**). Pure spoken words only!`;

    let userPrompt = message;
    if (isInitial) {
      userPrompt = 'Hello! I have joined the video call. Please welcome me and ask me the first question from my uploaded notes!';
    } else if (!userPrompt || userPrompt.trim() === '' || userPrompt.toLowerCase().includes('silent') || userPrompt.toLowerCase().includes('stuck')) {
      userPrompt = 'I am a bit stuck on this and not sure what keywords I am missing. Can you guide me on how to frame this answer?';
    }

    // Build multi-turn context
    const parts = [];
    if (history && history.length > 0) {
      const recent = history.slice(-6);
      const historyText = recent.map(h => `${h.role === 'user' ? 'Dakshita' : avatarName}: ${h.content}`).join('\n');
      parts.push({ text: `Recent conversation:\n${historyText}\n\nDakshita just said: "${userPrompt}"` });
    } else {
      parts.push({ text: `Dakshita: "${userPrompt}"` });
    }

    const aiResponse = await queryGeminiPool(parts, systemPrompt, 90);
    let reply = aiResponse?.text || '';

    if (!reply) {
      // Fallback response if API drops
      reply = isInitial
        ? `Hey Dakshita! Welcome to our study call. I reviewed your notes on ${avatarName === 'Maya' ? 'these concepts' : 'this topic'}. To begin, how would you explain the main concept in your own words?`
        : `You are on the right track! The key words to remember are the fundamental definition and process flow. A great way to frame it is by stating the core purpose first. Let us try the next concept!`;
    }

    // Clean spoken output
    const cleanReply = reply
      .replace(/[\u{1F300}-\u{1F9FF}\u{1FA00}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B50}\u{200D}\u{FE0F}]/gu, '')
      .replace(/\*[^*]*\*/g, '')
      .replace(/\*\*/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    console.log(`🎓 Examiner [${avatarName}]: "${cleanReply}"`);
    res.json({ reply: cleanReply, source: aiResponse?.model || 'local' });
  } catch (err) {
    console.error('Examiner chat error:', err);
    res.status(500).json({ error: 'Examiner chat failed: ' + err.message });
  }
});

// 3. Simple End-of-Call Summary (Score out of exact questions answered & simple tips)
app.post('/api/examiner/summary', async (req, res) => {
  try {
    const { history = [], subject = 'Study Concepts' } = req.body;
    const questionsAnswered = history.filter((h) => h.role === 'user').length;
    const totalOutOf = Math.max(1, questionsAnswered);

    if (!history || questionsAnswered === 0) {
      return res.json({
        questionsAnswered: 0,
        overallFeedback: 'You did not answer any questions yet. Try answering at least one question next time!',
        keywordsToRemember: ['Core definitions', 'Key concept steps'],
        framingTips: ['Start your answer with a simple one-line definition first.']
      });
    }

    const convSnippet = history.slice(-14).map(h => `${h.role}: ${h.content}`).join('\n');

    const summaryPrompt = `Based on this concept discussion between student Dakshita and her mentor on "${subject}":
"""
${convSnippet}
"""

Dakshita discussed ${questionsAnswered} question(s).
Generate a simple, encouraging improvement summary in VERY SIMPLE ENGLISH (NO numeric score or marks).
Rules:
1. "questionsAnswered": ${questionsAnswered}
2. "overallFeedback": 1 simple, warm sentence telling her how she did and what improved.
3. "keywordsToRemember": array of 2 to 3 important terms she should remember, in simple words.
4. "framingTips": array of 2 simple, practical tips on which types of answers or sentences she can improve.

Output strictly valid JSON:
{
  "questionsAnswered": ${questionsAnswered},
  "overallFeedback": "...",
  "keywordsToRemember": ["...", "..."],
  "framingTips": ["...", "..."]
}`;

    const summaryResult = await queryGeminiPool(summaryPrompt, undefined, 250);
    let summaryJson = null;

    if (summaryResult?.text) {
      try {
        const jsonMatch = summaryResult.text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          summaryJson = JSON.parse(jsonMatch[0]);
        }
      } catch (e) {
        console.warn('Failed to parse summary JSON, using fallback');
      }
    }

    if (!summaryJson) {
      summaryJson = {
        score: totalOutOf,
        scoreOutOf: totalOutOf,
        questionsAnswered,
        overallFeedback: `Good job! You answered ${questionsAnswered} question(s) and practiced explaining your concepts clearly.`,
        keywordsToRemember: ['Key concept definition', 'Main steps'],
        framingTips: ['Start with the main definition first, then give one short example.']
      };
    } else {
      summaryJson.questionsAnswered = questionsAnswered;
      summaryJson.scoreOutOf = totalOutOf;
    }

    console.log(`📊 Generated Concept Summary for Dakshita`);
    res.json(summaryJson);
  } catch (err) {
    console.error('Summary error:', err);
    res.status(500).json({ error: 'Failed to generate summary: ' + err.message });
  }
});

// ==========================================
// SOCIAL GROUP CHAT & GROUP VIDEO CALL ENGINE
// ==========================================
const socialRooms = new Map();

function buildLocalSocialFallback(aiMembers = [], mode = 'hangout', topic = '', senderName = 'Dakshita', targetCount = 1, preferredMembers = []) {
  const pool = preferredMembers.length > 0 ? preferredMembers : (aiMembers.length > 0 ? aiMembers : [
    { id: 'maya', name: 'Maya', personality: 'Warm and bubbly college bestie' },
    { id: 'alex', name: 'Alex', personality: 'Witty devil advocate debater' },
    { id: 'ananya', name: 'Ananya', personality: 'Thoughtful practical thinker' }
  ]);
  const m1 = pool[0];
  const m2 = pool[1 % pool.length];
  const m3 = pool[2 % pool.length];

  let candidates;
  if (mode === 'debate') {
    candidates = [
      { memberId: m1.id, memberName: m1.name, text: `Honestly ${senderName}, looking at ${topic || 'this topic'}, I feel the benefits outweigh the downsides if you look at how students actually use it.` },
      { memberId: m2.id, memberName: m2.name, text: `Wait hold on ${m1.name}, let us not ignore the flip side! What happens when people rely on it too much without thinking?` },
      ...(pool.length >= 3 ? [{ memberId: m3.id, memberName: m3.name, text: `Ooh good clash already! ${senderName}, whose side are you taking here?` }] : [])
    ];
  } else if (mode === 'topic') {
    candidates = [
      { memberId: m1.id, memberName: m1.name, text: `That is a great angle on ${topic || 'this idea'}, ${senderName}. If we break it into simple real-world steps, it gets super clear.` },
      { memberId: m2.id, memberName: m2.name, text: `Agreed! Building on ${m1.name}'s point, maybe the smartest first step would be testing one small example together.` }
    ];
  } else {
    candidates = [
      { memberId: m1.id, memberName: m1.name, text: `Haha totally get you ${senderName}! Today honestly felt like a whole week wrapped into one college day.` },
      { memberId: m2.id, memberName: m2.name, text: `True that ${m1.name}! Wait ${senderName}, tell us more about what happened next!` }
    ];
  }
  return candidates.slice(0, Math.max(1, targetCount));
}

app.post('/api/social/chat', async (req, res) => {
  try {
    const {
      message = '',
      senderName = 'Dakshita',
      mode = 'hangout',
      topic = '',
      aiMembers = [],
      history = [],
      isOpening = false,
      humanNames = []
    } = req.body;

    if (!aiMembers || aiMembers.length === 0) {
      return res.status(400).json({ error: 'At least one AI friend is required in the group.' });
    }

    // Decide organically how many & which AI friends chime in this turn (sometimes 1, sometimes 2, occasionally 3!)
    const lowerMsg = (message || '').toLowerCase();
    const mentioned = aiMembers.filter((m) => lowerMsg.includes(m.name.toLowerCase()));
    const lastSpeakers = history.slice(-2).map((h) => h.senderName);
    const freshPool = aiMembers.filter((m) => !lastSpeakers.includes(m.name));
    const shuffled = [...(freshPool.length > 0 ? freshPool : aiMembers)].sort(() => Math.random() - 0.5);

    let targetCount = 1;
    if (isOpening) {
      targetCount = Math.min(2, aiMembers.length);
    } else if (mentioned.length > 0) {
      targetCount = Math.random() < 0.75 ? 1 : Math.min(2, aiMembers.length);
    } else {
      const roll = Math.random();
      if (mode === 'debate') {
        targetCount = roll < 0.35 ? 1 : roll < 0.8 ? Math.min(2, aiMembers.length) : Math.min(3, aiMembers.length);
      } else {
        targetCount = roll < 0.5 ? 1 : roll < 0.88 ? Math.min(2, aiMembers.length) : Math.min(3, aiMembers.length);
      }
    }

    const chosenOrder = mentioned.length > 0
      ? [...mentioned, ...shuffled.filter((m) => !mentioned.some((x) => x.id === m.id))]
      : shuffled;
    const suggestedSpeakers = chosenOrder.slice(0, targetCount);

    const modeGuide = mode === 'debate'
      ? `MODE: GROUP DEBATE on "${topic || 'Technology vs Human Creativity'}".
- Different AI members MUST take genuinely different sides (some Pro, some skeptical/Con, one bridging perspectives).
- Politely challenge both ${senderName}'s point AND each other's arguments using relatable logic.`
      : mode === 'topic'
        ? `MODE: TOPIC DISCUSSION / BRAINSTORMING on "${topic || 'Best ways to stay confident and productive'}".
- Collaboratively brainstorm ideas, share practical college-life examples, and build directly on what the previous speaker just said.`
        : `MODE: CASUAL HANGOUT (Everyday college-friend group chat).
- Warm, funny, relatable everyday friend energy! Talk about college life, days, small wins, jokes, and support each other genuinely.`;

    const squadList = aiMembers.map((m, idx) => `${idx + 1}. id="${m.id}" | name="${m.name}" | vibe="${m.personality}"`).join('\n');
    const recentChat = history.slice(-14).map((h) => `${h.senderName}: ${h.text}`).join('\n');
    const participantsNote = humanNames.length > 1
      ? `Human friends currently in this room: ${humanNames.join(', ')}.`
      : `Current user speaking: ${senderName}.`;

    const systemPrompt = `You are orchestrating a natural WhatsApp-style friend group & group video call with relatable Indian college friends.
${participantsNote}

ACTIVE AI FRIENDS IN GROUP:
${squadList}

${modeGuide}

CRITICAL CONVERSATION RULES:
1. REPLY COUNT FOR THIS TURN: Generate EXACTLY ${targetCount} reply/replies, using: ${suggestedSpeakers.map((s) => `${s.name} (id="${s.id}")`).join(' -> ')}.
   - This makes the group feel real: sometimes ONLY 1 friend answers (like ${suggestedSpeakers[0]?.name}), sometimes 2 friends talk back and forth!
2. NATURAL INTERACTION: Respond warmly and directly to what ${senderName} actually said—and when 2+ friends speak, the second friend MUST react directly to the first friend!
3. WARM COLLEGE-FRIEND TONE: Sound like real 20-year-old close friends texting/talking on video call (contractions, casual warmth, zero robotic formal lectures, zero "As an AI").
4. SHORT & PUNCHY: Each reply MUST be 1 to 2 conversational sentences (10 to 25 words max).
5. AUDIO-SAFE TEXT: Use simple clear English. ZERO emojis, zero asterisks (*laughs*), zero markdown formatting.
6. Output STRICTLY valid JSON:
{
  "replies": [
    { "memberId": "exact_id_from_list", "memberName": "Exact Name", "text": "..." }
  ]
}`;

    const userPrompt = isOpening
      ? `${senderName} just kicked off the group in ${mode.toUpperCase()} mode${topic ? ` on "${topic}"` : ''}. Have ${suggestedSpeakers.map((s) => s.name).join(' and ')} jump in naturally and invite ${senderName} into the chat!`
      : `Recent group conversation:\n${recentChat || '(Just started)'}\n\n${senderName} just said: "${message}"\n\nGenerate EXACTLY ${targetCount} natural reply/replies from ${suggestedSpeakers.map((s) => s.name).join(' then ')}.`;

    const result = await queryGeminiPool(userPrompt, systemPrompt, 350);
    let replies = null;

    if (result?.text) {
      try {
        const jsonMatch = result.text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (Array.isArray(parsed.replies) && parsed.replies.length > 0) {
            replies = parsed.replies
              .slice(0, targetCount)
              .map((r) => {
                const matched = aiMembers.find(
                  (m) => m.id === r.memberId || m.name.toLowerCase() === (r.memberName || '').toLowerCase()
                ) || suggestedSpeakers[0];
                const cleanText = (r.text || '')
                  .replace(/[\u{1F300}-\u{1F9FF}\u{1FA00}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B50}\u{200D}\u{FE0F}]/gu, '')
                  .replace(/\*[^*]*\*/g, '')
                  .replace(/\*\*/g, '')
                  .replace(/\s+/g, ' ')
                  .trim();
                return cleanText ? { memberId: matched.id, memberName: matched.name, text: cleanText } : null;
              })
              .filter(Boolean);
          }
        }
      } catch (e) {
        console.warn('Social chat JSON parse fallback:', e.message);
      }
    }

    if (!replies || replies.length === 0) {
      replies = buildLocalSocialFallback(aiMembers, mode, topic, senderName, targetCount, suggestedSpeakers);
    }

    console.log(`👥 Social [${mode}] -> ${replies.map((r) => `${r.memberName}: "${r.text}"`).join(' | ')}`);
    res.json({ replies, source: result?.model || 'local' });
  } catch (err) {
    console.error('Social chat error:', err);
    res.status(500).json({ error: 'Social chat failed: ' + err.message });
  }
});

io.on('connection', (socket) => {
  socket.on('social:join', ({ roomId, userName, initialConfig }) => {
    if (!roomId) return;
    socket.join(roomId);
    socket.data.roomId = roomId;
    socket.data.userName = userName || 'Guest';

    if (!socialRooms.has(roomId)) {
      socialRooms.set(roomId, {
        roomId,
        mode: initialConfig?.mode || 'hangout',
        topic: initialConfig?.topic || '',
        aiMembers: initialConfig?.aiMembers || [],
        messages: initialConfig?.messages || [],
        humans: []
      });
    }

    const room = socialRooms.get(roomId);
    room.humans = room.humans.filter((h) => h.socketId !== socket.id);
    room.humans.push({ socketId: socket.id, name: socket.data.userName, inVideoCall: false });

    io.to(roomId).emit('social:roomState', {
      roomId: room.roomId,
      mode: room.mode,
      topic: room.topic,
      aiMembers: room.aiMembers,
      messages: room.messages,
      humans: room.humans,
      yourSocketId: socket.id
    });
  });

  socket.on('social:updateConfig', ({ roomId, mode, topic, aiMembers }) => {
    const room = socialRooms.get(roomId);
    if (!room) return;
    if (mode !== undefined) room.mode = mode;
    if (topic !== undefined) room.topic = topic;
    if (Array.isArray(aiMembers)) room.aiMembers = aiMembers;
    io.to(roomId).emit('social:configUpdated', { mode: room.mode, topic: room.topic, aiMembers: room.aiMembers });
  });

  socket.on('social:postMessage', ({ roomId, message }) => {
    const room = socialRooms.get(roomId);
    if (!room || !message) return;
    if (!room.messages.some((m) => m.id === message.id)) {
      room.messages.push(message);
      if (room.messages.length > 80) room.messages.shift();
    }
    socket.to(roomId).emit('social:newMessage', message);
  });

  socket.on('social:typing', ({ roomId, memberName, isTyping }) => {
    socket.to(roomId).emit('social:typing', { memberName, isTyping });
  });

  socket.on('social:videoStatus', ({ roomId, inVideoCall }) => {
    const room = socialRooms.get(roomId);
    if (!room) return;
    room.humans = room.humans.map((h) => (h.socketId === socket.id ? { ...h, inVideoCall } : h));
    io.to(roomId).emit('social:humansUpdated', room.humans);
  });

  socket.on('webrtc:signal', ({ roomId, targetSocketId, signal }) => {
    io.to(targetSocketId).emit('webrtc:signal', {
      fromSocketId: socket.id,
      fromName: socket.data.userName || 'Guest',
      signal
    });
  });

  socket.on('disconnect', () => {
    const roomId = socket.data.roomId;
    if (!roomId || !socialRooms.has(roomId)) return;
    const room = socialRooms.get(roomId);
    room.humans = room.humans.filter((h) => h.socketId !== socket.id);
    if (room.humans.length === 0) {
      setTimeout(() => {
        const current = socialRooms.get(roomId);
        if (current && current.humans.length === 0) socialRooms.delete(roomId);
      }, 10 * 60 * 1000);
    } else {
      io.to(roomId).emit('social:humansUpdated', room.humans);
    }
  });
});

// ==========================================
// PERSONAL GROWTH COACH INSIGHTS
// ==========================================
app.post('/api/growth/insights', async (req, res) => {
  try {
    const {
      goalDays = 15,
      streak = 1,
      sessionsCompleted = 0,
      masteredWordsCount = 0,
      totalWordsCount = 6,
      mistakesFixedCount = 0,
      totalMistakesCount = 3,
      recentNotes = []
    } = req.body;

    const prompt = `Dakshita is tracking her communication & English growth on a ${goalDays}-day plan.
Her current stats:
- Streak: ${streak} day(s)
- Practice sessions completed: ${sessionsCompleted}
- Power words mastered: ${masteredWordsCount} out of ${totalWordsCount}
- Grammar/framing mistakes fixed: ${mistakesFixedCount} out of ${totalMistakesCount}
- Recent activities: ${(recentNotes || []).join('; ') || 'Daily practice check-in'}

Give her warm, simple, practical coaching feedback in EASY ENGLISH (2 short sentences praising her consistency + 2 concrete action bullets she can do today inside her 3 practice arenas). Zero markdown bold/asterisks or emojis.
Output strictly JSON:
{
  "headline": "...",
  "summary": "...",
  "nextSteps": ["...", "..."]
}`;

    const result = await queryGeminiPool(prompt, undefined, 220);
    let insights = null;
    if (result?.text) {
      try {
        const match = result.text.match(/\{[\s\S]*\}/);
        if (match) insights = JSON.parse(match[0]);
      } catch (e) { }
    }

    if (!insights) {
      insights = {
        headline: `Steady progress on your ${goalDays}-Day Journey!`,
        summary: `You have completed ${sessionsCompleted} practice sessions and are building real daily momentum. Focusing on one Power Word each day will make your English sound effortlessly confident.`,
        nextSteps: [
          'Use 2 Power Words like "articulate" and "leverage" in a quick 3-minute chat with Maya or your Study Mentor.',
          'Review one item in your Mistake Radar and speak the corrected sentence aloud once.'
        ]
      };
    }

    res.json(insights);
  } catch (err) {
    res.status(500).json({ error: 'Growth insights error: ' + err.message });
  }
});

httpServer.listen(PORT, () => {
  console.log(`🚀 SoulSync AI + Socket.IO Server running on http://localhost:${PORT}`);
  console.log('🧠 Active Gemini Model Pool + Social Group Arena Ready!');
});
