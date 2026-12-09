import { gemini, geminiModel } from "../config/gemini.js";

const MAX_MESSAGE_LENGTH = 4000;
const MAX_HISTORY_ITEMS = 20;
const MAX_HISTORY_ITEM_LENGTH = 4000;
const MAX_GEMINI_RETRIES = 2;

function isValidHistory(history) {
  return (
    history === undefined ||
    (Array.isArray(history) &&
      history.length <= MAX_HISTORY_ITEMS &&
      history.every(
        (item) =>
          item &&
          (item.role === "user" || item.role === "model") &&
          typeof item.content === "string" &&
          item.content.trim().length > 0 &&
          item.content.length <= MAX_HISTORY_ITEM_LENGTH,
      ))
  );
}

function isGeminiUnavailable(error) {
  if (error?.code === 503 || error?.status === 503 || error?.status === "UNAVAILABLE") {
    return true;
  }
  if (typeof error?.message !== "string") return false;

  try {
    const apiError = JSON.parse(error.message)?.error;
    return apiError?.code === 503 || apiError?.status === "UNAVAILABLE";
  } catch {
    return false;
  }
}

async function generateContentWithRetry(request) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await gemini.models.generateContent(request);
    } catch (error) {
      if (!isGeminiUnavailable(error)) throw error;
      if (attempt >= MAX_GEMINI_RETRIES) {
        const unavailableError = new Error("Gemini remained unavailable after retries", {
          cause: error,
        });
        unavailableError.status = 503;
        throw unavailableError;
      }

      const delay = 500 * 2 ** attempt + Math.floor(Math.random() * 250);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

export async function chat(req, res, next) {
  const { message, history } = req.body ?? {};

  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ error: "Please enter a message." });
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({ error: "Messages must be 4,000 characters or fewer." });
  }
  if (!isValidHistory(history)) {
    return res.status(400).json({ error: "Conversation history is invalid or too long." });
  }

  try {
    const contents = [
      ...(history ?? []).map(({ role, content }) => ({
        role,
        parts: [{ text: content }],
      })),
      { role: "user", parts: [{ text: message.trim() }] },
    ];
    const response = await generateContentWithRetry({
      model: geminiModel,
      contents,
      systemInstruction: {
        parts: [{
          text: "You are a helpful, thoughtful assistant. Answer clearly and directly. If a request is ambiguous or important details are missing, ask a short clarifying question before making assumptions. When a request has multiple valid approaches, briefly offer the useful choices. Format code and lists clearly.",
        }],
      },
    });
    const reply = response.text?.trim();
    if (!reply) {
      return res.status(502).json({ error: "The AI returned an empty response. Please try again." });
    }
    return res.json({ reply });
  } catch (error) {
    return next(error);
  }
}

