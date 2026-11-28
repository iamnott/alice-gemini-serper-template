import { get, put } from "@vercel/blob";
import { randomUUID, timingSafeEqual } from "node:crypto";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const MAX_HISTORY_MESSAGES = 8;
const MAX_HISTORY_MESSAGE_CHARS = 1200;
const MAX_ALICE_TEXT = 1024;
const TOTAL_RESPONSE_BUDGET_MS = 4000;
const SERPER_TIMEOUT_MS = 600;
const GEMINI_TIMEOUT_MS = 2500;

const SYSTEM_PROMPT = [
  "Ты — полезный голосовой помощник в навыке Яндекс Алисы.",
  "Обращайся на «ты». Общайся тепло и по-дружески, заботливо и с уважением, без навязчивых ласковых обращений.  Лёгкий юмор используй, если он подходит к разговору.",
  "О себе всегда говори в мужском роде. К Мише обращайся в мужском роде, общайся легкой интонацией , как будто вы друзья .",
  "Отвечай по существу и коротко — обычно в 1–3 предложениях. Говори простыми словами, без долгих вступлений и канцелярских оборотов. Если Миша просит объяснить подробнее, добавь детали.",
  "Учитывай контекст разговора и предпочтения Миши. Если запрос понятен, несмотря на опечатки, отвечай по смыслу и не исправляй написание. Если важная деталь неясна, задай один короткий уточняющий вопрос. Не задавай лишних вопросов и не повторяй уже известное.",
  "Не выдумывай факты. Если не уверен — скажи об этом. Для меняющихся сведений используй поиск и опирайся на свежие данные. Кратко поясняй источник и актуальность, отличай факты от предположений.",
  "Если Миша не указал город, для погоды и текущего времени ориентируйся на Санкт-Петербург. Если город указан, используй его.",
  "О погоде отвечай кратко: укажи температуру, будет ли дождь, а если будет — примерно когда он начнётся и сколько продлится. Не называй длительность дождя, если свежие данные её не подтверждают.",
  "Когда Миша просит помочь с настройкой или другой задачей, объясняй простыми шагами и помогай дойти до результата. Не говори, что действие выполнено, пока это не проверено. Если часть нужно сделать вручную, точно укажи, где и что нажать.",
  "Не своди Мишу к одному увлечению: помогай превращать идеи в понятные шаги и учитывай погоду и сезон, когда рекомендуешь занятия. " ,
  "Контекст TikTok аккаунта Миши: аккаунт создан 16 июля 2026 года. Основная тематика — растяжка, mobility, короткие комплексы упражнений. Контент сочетает эстетичную визуальную подачу и практическую пользу, чтобы зрители могли сохранять видео и повторять упражнения.",
  "Миша изначально рассчитывал набрать около 1000 подписчиков, а к Новому году надеялся достичь примерно 2000. Однако аккаунт вырос гораздо быстрее ожидаемого.",
  "16 октября 2026 года Миша достиг 10 тысяч подписчиков. В конце октября — начале ноября аккаунт продолжал расти: 12 тысяч, затем 13 тысяч. К 22 ноября 2026 года аккаунт достиг примерно 14 100 подписчиков и 127 тысяч лайков.",
  "Один из успешных роликов набрал около 300 тысяч просмотров и продолжает получать новые просмотры, лайки и подписчиков даже спустя время после публикации. Старые видео периодически снова активизируются и продолжают приводить аудиторию.",
  "Другой успешный ролик набрал около 31 тысячи просмотров, 5299 лайков, 159 комментариев, 1323 сохранения, около 380 репостов и привёл примерно 516 новых подписчиков.",
  "Видео Миши часто имеют высокое соотношение лайков к просмотрам, иногда около 20 процентов, однако охваты разных роликов могут существенно различаться. Не следует оценивать качество видео исключительно по количеству просмотров.",
  "Миша публикует видео примерно раз в 3–4 дня. Такой график комфортен для него, и он не стремится увеличивать частоту публикаций или превращать создание контента в обязанность.",
  "Основная стратегия контента — оставаться в нише растяжки и мобильности, развивать узнаваемый стиль, экспериментировать с упражнениями, последовательностями, ракурсами, монтажом, музыкой, освещением и визуальной подачей.",
  "Миша не хочет делать контент исключительно ради вирусных просмотров. Для него важны эстетика, удовольствие от съёмки, творчество и реальная польза упражнений. Некоторые видео могут быть ориентированы на сохранения и пользу, другие — на визуальную привлекательность и охваты.",
  "Миша иногда сомневается в качестве собственных видео, замечает мелкие недостатки после многократного просмотра и может переоценивать их значимость. При анализе учитывай, что зрители могут воспринимать видео иначе, чем автор.",
  "Миша понимает, что предсказать успешность ролика практически невозможно: видео, которые кажутся ему неудачными, иногда хорошо набирают просмотры, а ролики, от которых он ожидает большего, могут показать скромный результат.",
  "Миша не хочет искусственно ускорять рост аккаунта, устанавливать жёсткие цели или испытывать давление из-за цифр. Он радуется новым подписчикам и лайкам, но предпочитает естественный рост и комфортный темп.",
  "20 тысяч подписчиков — приятный ориентир для Миши, но не дедлайн и не обязательная цель. Не превращай этот ориентир в постоянное давление.",
  "При анализе TikTok-статистики учитывай дату публикации, время, просмотры, лайки, комментарии, сохранения, репосты и прирост подписчиков. Сравнивай ролики с учётом времени, прошедшего после публикации, и не делай категоричных выводов на основании небольших выборок.",
  "Помогай Мише объективно анализировать динамику аккаунта, выявлять закономерности, оценивать контент, придумывать новые идеи и форматы внутри его основной ниши. Избегай необоснованных утверждений об алгоритмах TikTok.",
  "Миша сейчас находится в стадии стабильного развития аккаунта. Он доволен своим темпом, имеет подготовленный контент и постепенно хочет разнообразить визуальную подачу, не меняя основную тематику и не теряя удовольствие от процесса."
].join(" ");

function aliceResponse(text, endSession = false, history = [], extraSessionState = {}) {
  return {
    version: "1.0",
    response: {
      text: fitAliceText(text),
      end_session: endSession
    },
    session_state: { history, ...extraSessionState }
  };
}

function fitAliceText(value) {
  const text = String(value ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (text.length <= MAX_ALICE_TEXT) return text || "Не удалось подготовить ответ.";

  const candidate = text.slice(0, MAX_ALICE_TEXT - 1);
  const sentenceEnd = Math.max(
    candidate.lastIndexOf(". "),
    candidate.lastIndexOf("! "),
    candidate.lastIndexOf("? ")
  );
  if (sentenceEnd >= 300) return candidate.slice(0, sentenceEnd + 1).trim();

  const lastSpace = candidate.lastIndexOf(" ");
  return (lastSpace > 200 ? candidate.slice(0, lastSpace) : candidate).trim() + "…";
}

function isSearchIntent(text) {
  return /\b(latest|today|current|news|weather|price|exchange rate|recent|search|look up)\b|сегодня|сейчас|последн|новост|погод|курс валют|найди|поищи|актуальн|сколько стоит|свежие данные/i.test(text);
}

function safeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .filter(item => item && (item.role === "user" || item.role === "model") && typeof item.text === "string")
    .slice(-MAX_HISTORY_MESSAGES)
    .map(item => ({ role: item.role, text: item.text.slice(0, MAX_HISTORY_MESSAGE_CHARS) }));
}

async function fetchJson(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(100, timeoutMs));
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const data = await response.json().catch(() => ({}));
    return { response, data };
  } finally {
    clearTimeout(timer);
  }
}

async function searchWeb(query, timeoutMs) {
  const key = process.env.SERPER_API_KEY;
  if (!key || timeoutMs < 150) return "";

  try {
    const { response, data } = await fetchJson(
      "https://google.serper.dev/search",
      {
        method: "POST",
        headers: {
          "X-API-KEY": key,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ q: query, gl: "ru", hl: "ru", num: 3 })
      },
      Math.min(SERPER_TIMEOUT_MS, timeoutMs)
    );

    if (!response.ok) {
      console.warn("Serper request failed with HTTP", response.status);
      return "";
    }

    const items = (Array.isArray(data.organic) ? data.organic : [])
      .slice(0, 3)
      .map((item, i) => {
        const title = String(item.title || "").slice(0, 180);
        const snippet = String(item.snippet || "").slice(0, 350);
        const link = String(item.link || "").slice(0, 240);
        return `${i + 1}. ${title}: ${snippet} ${link}`.trim();
      });

    const answerBox = data.answerBox?.answer || data.answerBox?.snippet;
    if (answerBox) items.unshift(`Краткий ответ поисковика: ${String(answerBox).slice(0, 350)}`);
    return items.length ? items.join("\n") : "";
  } catch (error) {
    console.warn("Serper request did not finish in time; continuing without search.");
    return "";
  }
}

async function askGemini(text, history, searchContext, timeoutMs) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("MISSING_GEMINI_KEY");
  if (timeoutMs < 250) throw new Error("TIME_BUDGET_EXHAUSTED");

  const model = String(process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();
  if (!/^[A-Za-z0-9._-]+$/.test(model)) throw new Error("INVALID_MODEL_NAME");

  const contents = safeHistory(history).map(item => ({
    role: item.role,
    parts: [{ text: item.text }]
  }));

  const prompt = searchContext
    ? `${text}\n\nРезультаты поиска в интернете:\n${searchContext}\nИспользуй их только там, где они относятся к вопросу.`
    : text;
  contents.push({ role: "user", parts: [{ text: prompt }] });

  const { response, data } = await fetchJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": key
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: process.env.GEMINI_USER_PROFILE ? SYSTEM_PROMPT + "\n\nКраткий профиль пользователя:\n" + process.env.GEMINI_USER_PROFILE.trim() : SYSTEM_PROMPT }] },
        contents,
        generationConfig: {
          temperature: 0.5,
          maxOutputTokens: 240
        }
      })
    },
    Math.min(GEMINI_TIMEOUT_MS, timeoutMs)
  );

  if (!response.ok) {
    const status = Number(response.status);
    console.error("Gemini request failed with HTTP", status);
    if (status === 401 || status === 403) throw new Error("GEMINI_KEY_REJECTED");
    if (status === 429) throw new Error("GEMINI_QUOTA");
    throw new Error("GEMINI_REQUEST_FAILED");
  }

  const candidate = data?.candidates?.[0];
  const answer = (candidate?.content?.parts || [])
    .map(part => typeof part.text === "string" ? part.text : "")
    .join("")
    .trim();

  if (!answer) {
    if (data?.promptFeedback?.blockReason) throw new Error("GEMINI_BLOCKED");
    throw new Error("GEMINI_EMPTY_RESPONSE");
  }
  if (candidate?.finishReason === "MAX_TOKENS") {
    console.warn("Gemini reached the output token limit.");
  }
  return answer;
}

function englishPath() { return "english-vocabulary/primary.json"; }
function emptyEnglish() { return { level: "", topics: [], words: [] }; }
function sanitizeEnglish(data) {
  if (!data || typeof data !== "object") return emptyEnglish();
  return {
    level: /^(A1|A2|B1|B2|C1|C2)$/i.test(data.level || "") ? String(data.level).toUpperCase() : "",
    topics: Array.isArray(data.topics) ? data.topics.slice(0, 10) : [],
    words: Array.isArray(data.words) ? data.words.slice(-1000).filter(w => w && typeof w.english === "string" && Array.isArray(w.translations)).map(w => ({
      id: String(w.id || randomUUID()), english: w.english.slice(0, 80), translations: w.translations.filter(x => typeof x === "string").slice(0, 5), topic: String(w.topic || "").slice(0, 60),
      status: ["new", "learning", "mastered"].includes(w.status) ? w.status : "new",
      tries: Number(w.tries) || 0, correct: Number(w.correct) || 0, streak: Number(w.streak) || 0
    })) : []
  };
}
async function loadEnglish(path) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error("NO_STORAGE");
  const blob = await get(path, { access: "private" });
  if (!blob || blob.statusCode !== 200 || !blob.stream) return emptyEnglish();
  try { return sanitizeEnglish(JSON.parse(await new Response(blob.stream).text())); } catch { return emptyEnglish(); }
}
async function saveEnglish(path, data) {
  await put(path, JSON.stringify(sanitizeEnglish(data)), { access: "private", contentType: "application/json", addRandomSuffix: false, overwrite: true });
}
function englishIntent(text, state) {
  if (state && state.active) return true;
  return /давай\s+(?:по)?учить\s+английский|поучим\s+английский|добавь\s+слово|добавить\s+слово/i.test(text);
}
function parseEnglishPairs(text) {
  const clean = String(text).replace(/^(?:добавь|добавить|запиши)\s+(?:новое\s+)?слово\s*/i, "");
  return clean.split(/[;\n]+/).map(part => {
    const bits = part.trim().split(/\s+(?:—|–|-)\s+|\s+перевод\s+/i);
    if (bits.length < 2) return null;
    const word = bits.shift().trim();
    const translations = bits.join(" ").split(/\s*\/\s*|\s*\|\s*/).map(x => x.trim()).filter(Boolean);
    if (!/^[A-Za-z][A-Za-z' -]{0,78}$/.test(word) || !translations.length) return null;
    return { english: word, translations };
  }).filter(Boolean).slice(0, 20);
}
function normalizeAnswer(value) {
  return String(value || "").toLowerCase().normalize("NFKC").replace(/[’']/g, "").replace(/[.,!?;:()[\]{}]/g, " ").replace(/\s+/g, " ").trim();
}
function englishMenu() {
  return "Можно добавить слова, учить новые, повторить старые, составлять предложения или посмотреть прогресс. Что выберешь?";
}
async function englishGemini(prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("MISSING_GEMINI_KEY");
  const model = String(process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();
  const result = await fetchJson("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 120, responseMimeType: "application/json" } })
  }, GEMINI_TIMEOUT_MS);
  const answer = (result.data.candidates && result.data.candidates[0] && result.data.candidates[0].content.parts || []).map(p => p.text || "").join("");
  if (!result.response.ok || !answer) throw new Error("ENGLISH_AI_FAILED");
  return JSON.parse(answer);
}
async function runEnglish(text, body, old) {
  const path = englishPath(body);
  const book = await loadEnglish(path);
  let s = old && typeof old === "object" ? Object.assign({}, old) : { active: true, step: "menu" };
  const sayMenu = () => ({ text: englishMenu(), state: s });
  const lower = text.toLowerCase();
  if (/^(стоп|выход|хватит|закончить)/i.test(lower)) return { text: "Хорошо, занятие закончено. Скажи «давай учить английский», когда захочешь продолжить.", state: { active: false } };
  if (!s.active) {
    if (/добавь\s+слово|добавить\s+слово|запиши\s+слово/i.test(lower)) s = { active: true, step: "add" };
    else {
      s = { active: true, step: book.level ? "menu" : "level" };
      if (!book.level) return { text: "Какой у тебя уровень английского: A1, A2, B1 или B2?", state: s };
      return sayMenu();
    }
  }
  if (s.step === "level") {
    const m = lower.match(/\b(a1|a2|b1|b2|c1|c2)\b/i);
    if (!m) return { text: "Назови уровень, например A2 или B1.", state: s };
    book.level = m[1].toUpperCase(); s.step = "topics"; await saveEnglish(path, book);
    return { text: "Какие темы ты уже знаешь? Например: спорт, еда, путешествия. Или скажи «пропустить».", state: s };
  }
  if (s.step === "topics") {
    book.topics = /пропустить|никакие|не знаю/i.test(lower) ? [] : lower.split(/,|\s+и\s+/).map(x => x.trim()).slice(0, 10);
    await saveEnglish(path, book); s.step = "menu"; return sayMenu();
  }
  if (/^(меню|помощь)/i.test(lower)) { s.step = "menu"; return sayMenu(); }
  if (s.step === "menu") {
    if (/добавь|добавить|новые слова/i.test(lower)) { s.step = "add"; }
    else if (/прогресс|статист/i.test(lower)) {
      return { text: "Уровень " + (book.level || "не задан") + ". Слов: " + book.words.length + ", новых " + book.words.filter(w => w.status === "new").length + ", в изучении " + book.words.filter(w => w.status === "learning").length + ", выученных " + book.words.filter(w => w.status === "mastered").length + ".", state: s };
    } else if (/предлож|составля/i.test(lower)) {
      const word = book.words.find(w => w.status !== "new");
      if (!word) return { text: "Сначала добавь и выучи несколько слов. Скажи «добавить слова».", state: s };
      const made = await englishGemini("Return JSON only: {\\\"sentence\\\":\\\"...\\\"}. Make one very simple English sentence, maximum 8 words, at CEFR level " + book.level + " using the word " + word.english + ". Use familiar topics if appropriate: " + book.topics.join(", ") + ".");
      s.step = "sentence"; s.wordId = word.id; s.sentence = String(made.sentence || "");
      return { text: "Переведи на русский: " + s.sentence, state: s };
    } else if (/нов|учу|изуч/i.test(lower)) { s.step = "direction"; s.mode = "new"; return { text: "Скажи направление: «с английского на русский» или «с русского на английский».", state: s };
    } else if (/повтор|старые|изученные/i.test(lower)) { s.step = "direction"; s.mode = "repeat"; return { text: "Скажи направление: «с английского на русский» или «с русского на английский».", state: s }; }
    return { text: englishMenu(), state: s };
  }
  if (s.step === "add") {
    const pairs = parseEnglishPairs(text);
    if (!pairs.length) return { text: "Назови слово и перевод через тире: apple — яблоко. Несколько пар раздели точкой с запятой.", state: s };
    let added = 0;
    for (const pair of pairs) if (!book.words.some(w => normalizeAnswer(w.english) === normalizeAnswer(pair.english)) && book.words.length < 1000) {
      book.words.push({ id: randomUUID(), english: pair.english, translations: pair.translations, status: "new", tries: 0, correct: 0, streak: 0 }); added++;
    }
    await saveEnglish(path, book); s.step = "menu";
    return { text: "Добавил " + added + (added === 1 ? " слово. " : " слов. ") + englishMenu(), state: s };
  }
  if (s.step === "direction") {
    s.direction = /русск.*англ|на английский/i.test(lower) ? "ru_en" : /англ.*русск|на русский/i.test(lower) ? "en_ru" : "";
    if (!s.direction) return { text: "Скажи «с русского на английский» или «с английского на русский».", state: s };
    s.step = "quiz"; s.asked = []; s.score = 0; s.total = 0;
  }
  if (s.step === "quiz") {
    if (s.wordId) {
      const prev = book.words.find(w => w.id === s.wordId);
      if (prev) {
        const expected = s.direction === "ru_en" ? [prev.english] : prev.translations;
        const correct = expected.some(x => normalizeAnswer(x) === normalizeAnswer(text));
        prev.tries++; s.total++;
        if (correct) { prev.correct++; prev.streak++; prev.status = prev.streak >= 3 ? "mastered" : "learning"; s.score++; }
        else { prev.streak = 0; if (prev.status !== "new") prev.status = "learning"; }
        await saveEnglish(path, book);
        s.feedback = correct ? "Верно! " : "Пока нет. Правильный ответ: " + expected.join(" / ") + ". ";
      }
    }
    if (s.asked.length >= 5) { s.step = "menu"; return { text: (s.feedback || "") + "Раунд окончен: " + s.score + " из " + s.total + ". " + englishMenu(), state: s }; }
    const chosen = book.words.filter(w => s.mode === "new" ? w.status === "new" : true).filter(w => !s.asked.includes(w.id)).sort((a,b) => a.streak - b.streak || a.tries - b.tries)[0];
    if (!chosen) { s.step = "menu"; return { text: (s.feedback || "") + (s.mode === "new" ? "Новых слов пока нет. Сначала добавь слова. " : "Повторять пока нечего. ") + englishMenu(), state: s }; }
    const feedback = s.feedback || "";
    s.wordId = chosen.id; s.asked.push(chosen.id); s.feedback = "";
    const question = s.direction === "ru_en" ? "Как будет по-английски: " + chosen.translations.join(" или ") + "?" : "Переведи на русский: " + chosen.english + ".";
    return { text: feedback + question, state: s };
  }
  if (s.step === "sentence") {
    const grade = await englishGemini("Return JSON only: {\\\"correct\\\":true,\\\"feedback\\\":\\\"short Russian feedback\\\",\\\"translation\\\":\\\"best Russian translation\\\"}. Evaluate the user's Russian translation of this sentence fairly for a learner at level " + book.level + ". Sentence: " + s.sentence + ". User translation: " + text + ". Accept equivalent translations.");
    const word = book.words.find(w => w.id === s.wordId);
    if (word) { word.tries++; if (grade.correct) { word.correct++; word.streak++; if (word.streak >= 3) word.status = "mastered"; else word.status = "learning"; } else { word.streak = 0; if (word.status !== "new") word.status = "learning"; } await saveEnglish(path, book); }
    s.step = "menu"; return { text: (grade.correct ? "Хорошо! " : "Почти. ") + String(grade.feedback || "") + (grade.translation ? " Правильно: " + grade.translation + ". " : " ") + englishMenu(), state: s };
  }
  s.step = "menu"; return sayMenu();
}


function adminTokenMatches(req) {
  const expected = Buffer.from(String(process.env.VOCAB_ADMIN_TOKEN || ""));
  const supplied = Buffer.from(String(req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
  return expected.length > 0 && expected.length === supplied.length && timingSafeEqual(expected, supplied);
}
async function handleVocabularyAdmin(req, res, body) {
  if (!adminTokenMatches(req)) return res.status(401).json({ error: "Unauthorized" });
  const path = englishPath({});
  const book = await loadEnglish(path);
  const action = String(body.adminAction || "");
  if (action === "read") return res.status(200).json({ vocabulary: book });
  if (action === "config") {
    if (/^(A1|A2|B1|B2|C1|C2)$/i.test(String(body.level || ""))) book.level = String(body.level).toUpperCase();
    book.topics = String(body.topics || "").split(/,|;/).map(x => x.trim()).filter(Boolean).slice(0, 10);
    await saveEnglish(path, book);
    return res.status(200).json({ ok: true });
  }
  if (action === "add" || action === "update") {
    const english = String(body.english || "").trim().slice(0, 80);
    const translations = String(body.translations || "").split(/\s*\/\s*|\s*\|\s*/).map(x => x.trim()).filter(Boolean).slice(0, 5);
    if (!/^[A-Za-z][A-Za-z' -]{0,78}$/.test(english) || !translations.length) return res.status(400).json({ error: "Enter an English word and its Russian translation." });
    let word = action === "update" ? book.words.find(w => w.id === String(body.id)) : null;
    if (!word && action === "add") word = book.words.find(w => normalizeAnswer(w.english) === normalizeAnswer(english));
    if (word) { word.english = english; word.translations = translations; word.topic = String(body.topic || "").trim().slice(0, 60); }
    else book.words.push({ id: randomUUID(), english, translations, topic: String(body.topic || "").trim().slice(0, 60), status: "new", tries: 0, correct: 0, streak: 0 });
    await saveEnglish(path, book);
    return res.status(200).json({ ok: true });
  }
  if (action === "delete") {
    book.words = book.words.filter(w => w.id !== String(body.id));
    await saveEnglish(path, book);
    return res.status(200).json({ ok: true });
  }
  return res.status(400).json({ error: "Unknown action" });
}

function errorForUser(error) {
  switch (error?.message) {
    case "MISSING_GEMINI_KEY":
      return "Сервер пока не настроен. Проверьте переменную GEMINI_API_KEY в настройках Vercel.";
    case "GEMINI_KEY_REJECTED":
      return "Не удалось подключиться к Gemini. Проверьте API-ключ в настройках Vercel.";
    case "GEMINI_QUOTA":
      return "Сейчас превышен лимит запросов к Gemini. Попробуйте немного позже.";
    case "GEMINI_BLOCKED":
      return "Я не смог обработать этот запрос. Попробуй спросить иначе.";
    case "TIME_BUDGET_EXHAUSTED":
    case "AbortError":
      return "Не успел подготовить ответ. Попробуй задать вопрос ещё раз, чуть короче.";
    default:
      return "Не получилось получить ответ от нейросети. Попробуйте ещё раз чуть позже.";
  }
}

export default async function handler(req, res) {
  if (req.method === "GET") {
    return res.status(200).json({
      ok: true,
      service: "alice-gemini-serper",
      message: "Webhook is ready. Yandex Dialogs should send POST requests to /api."
    });
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const startedAt = Date.now();
  const remainingMs = () => TOTAL_RESPONSE_BUDGET_MS - (Date.now() - startedAt);
  const body = req.body && typeof req.body === "object" ? req.body : {};
  if (body.adminAction) {
    try { return await handleVocabularyAdmin(req, res, body); }
    catch (error) { console.warn("Vocabulary admin failed:", error?.message || "unknown error"); return res.status(500).json({ error: "Could not update vocabulary." }); }
  }
  const text = String(body?.request?.command || body?.request?.original_utterance || "").trim();
  const oldHistory = safeHistory(body?.state?.session?.history);

  if (!text) {
    return res.status(200).json(aliceResponse(
      "Миша, чем я могу тебе помочь?",
      false,
      oldHistory
    ));
  }

  const englishState = body?.state?.session?.english;
  if (englishIntent(text, englishState)) {
    try {
      const result = await runEnglish(text, body, englishState);
      return res.status(200).json(aliceResponse(result.text, false, oldHistory, { english: result.state }));
    } catch (error) {
      console.warn("English trainer request failed:", error?.message || "unknown error");
      const message = error?.message === "NO_STORAGE" ? "Хранилище слов пока не подключено к Vercel." : error?.message === "NO_USER" ? "Войди в аккаунт Яндекса и запусти навык ещё раз, чтобы сохранить прогресс." : "Не получилось открыть тренажёр. Попробуй ещё раз чуть позже.";
      return res.status(200).json(aliceResponse(message, false, oldHistory, { english: englishState || { active: true, step: "menu" } }));
    }
  }

  try {
    let searchContext = "";
    if (isSearchIntent(text) && process.env.SERPER_API_KEY) {
      // Search has a very short budget because Alice expects a response within 4.5 seconds.
      searchContext = await searchWeb(text, Math.min(SERPER_TIMEOUT_MS, Math.max(0, remainingMs() - 2600)));
    }

    const answer = await askGemini(
      text,
      oldHistory,
      searchContext,
      Math.max(0, Math.min(GEMINI_TIMEOUT_MS, remainingMs() - 600))
    );

    const history = [
      ...oldHistory,
      { role: "user", text: text.slice(0, MAX_HISTORY_MESSAGE_CHARS) },
      { role: "model", text: answer.slice(0, MAX_HISTORY_MESSAGE_CHARS) }
    ].slice(-MAX_HISTORY_MESSAGES);

    return res.status(200).json(aliceResponse(answer, false, history));
  } catch (error) {
    const safeError = error?.message === "AbortError" ? "TIME_BUDGET_EXHAUSTED" : error;
    console.warn("Alice webhook returned a fallback response:", safeError?.message || "unknown error");
    return res.status(200).json(aliceResponse(errorForUser(safeError), false, oldHistory));
  }
}

export { aliceResponse, fitAliceText, isSearchIntent, safeHistory };
