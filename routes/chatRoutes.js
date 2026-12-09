import { Router } from "express";
import { deleteChat, listChats, saveChat } from "../controllers/chatController.js";
import { requireAuth } from "../middleware/requireAuth.js";

const router = Router();

router.use(requireAuth);
router.get("/", listChats);
router.put("/:id", saveChat);
router.delete("/:id", deleteChat);

export default router;
