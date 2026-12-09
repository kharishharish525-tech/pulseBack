import { getDatabase } from "../config/database.js";

const MAX_CHATS = 100;
const MAX_MESSAGES = 500;
const MAX_CHAT_CONTENT_LENGTH = 1_000_000;

function isValidChat(id, chat) {
  if (
    typeof id !== "string" ||
    !/^[\w-]{1,64}$/.test(id) ||
    !chat ||
    chat.id !== id ||
    typeof chat.title !== "string" ||
    !chat.title.trim() ||
    chat.title.length > 100 ||
    !Array.isArray(chat.messages) ||
    chat.messages.length > MAX_MESSAGES ||
    !Number.isFinite(chat.updatedAt)
  ) {
    return false;
  }

  let totalContentLength = 0;
  for (const message of chat.messages) {
    if (
      !message ||
      (message.role !== "user" && message.role !== "assistant") ||
      typeof message.id !== "string" ||
      message.id.length > 64 ||
      typeof message.content !== "string"
    ) {
      return false;
    }
    totalContentLength += message.content.length;
    if (totalContentLength > MAX_CHAT_CONTENT_LENGTH) return false;
  }
  return true;
}

export async function listChats(req, res, next) {
  try {
    const chats = await getDatabase()
      .collection("chats")
      .find({ ownerId: req.userId }, { projection: { _id: 0, ownerId: 0 } })
      .sort({ updatedAt: -1 })
      .limit(MAX_CHATS)
      .toArray();
    return res.json({ chats });
  } catch (error) {
    return next(error);
  }
}

export async function saveChat(req, res, next) {
  const chat = req.body;
  if (!isValidChat(req.params.id, chat)) {
    return res.status(400).json({ error: "Chat data is invalid or too large." });
  }

  try {
    const { id, ...chatData } = chat;
    await getDatabase().collection("chats").replaceOne(
      { _id: `${req.userId}:${id}`, ownerId: req.userId },
      { ...chatData, _id: `${req.userId}:${id}`, ownerId: req.userId, id },
      { upsert: true },
    );
    return res.json({ saved: true });
  } catch (error) {
    return next(error);
  }
}

export async function deleteChat(req, res, next) {
  try {
    await getDatabase().collection("chats").deleteOne({
      _id: `${req.userId}:${req.params.id}`,
      ownerId: req.userId,
    });
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
}
