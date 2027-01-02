import { Router } from "express";
import * as controller from "./monitor.controller.js";
import { validateId, validateCreate, validatePatch, paginate, noBody } from "./monitor.validation.js";

const router = Router();
router.param("id", validateId);
router.post("/", validateCreate, controller.create);
router.get("/", noBody, paginate, controller.list);
router.get("/:id", noBody, controller.get);
router.patch("/:id", validatePatch, controller.update);
router.delete("/:id", noBody, controller.archive);
router.post("/:id/check", noBody, controller.check);
router.get("/:id/checks", noBody, paginate, controller.history);

export default router;
