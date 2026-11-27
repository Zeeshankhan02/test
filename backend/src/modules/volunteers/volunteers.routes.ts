import { Router } from "express";
import { allow } from "../../middleware/authorize.middleware.js";
import {
  createVolunteer,
  deleteVolunteer,
  listVolunteers,
  updateVolunteerStatus,
} from "./volunteers.controller.js";

export const volunteersRoutes = Router();

volunteersRoutes.get("/volunteers", allow("admin"), listVolunteers);
volunteersRoutes.post("/volunteers", allow("admin"), createVolunteer);
volunteersRoutes.delete("/volunteers/:userId", allow("admin"), deleteVolunteer);
volunteersRoutes.patch(
  "/volunteers/:userId/status",
  allow("admin"),
  updateVolunteerStatus,
);
