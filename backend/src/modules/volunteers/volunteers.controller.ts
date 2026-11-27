import { asyncRoute } from "../../common/utils/async-route.js";
import { success } from "../../common/responses/success.js";
import { objectId, parseBody } from "../../common/validators/object-id.js";
import {
  addVolunteer,
  deactivateVolunteer,
  getVolunteers,
  setVolunteerStatus,
} from "./volunteers.service.js";
import {
  volunteerCreateSchema,
  volunteerStatusSchema,
} from "./volunteers.validator.js";

export const listVolunteers = asyncRoute(async (_req, res) =>
  success(res, await getVolunteers()),
);

export const createVolunteer = asyncRoute(async (req, res) => {
  const input = parseBody(volunteerCreateSchema, req.body);
  const { password, ...volunteer } = await addVolunteer(req.principal!.id, input);
  return success(res, { volunteer, password }, 201);
});

export const updateVolunteerStatus = asyncRoute(async (req, res) => {
  const { active } = parseBody(volunteerStatusSchema, req.body);
  const userId = parseBody(objectId, req.params.userId);
  return success(res, await setVolunteerStatus(req.principal!.id, userId, active));
});

export const deleteVolunteer = asyncRoute(async (req, res) => {
  const userId = parseBody(objectId, req.params.userId);
  return success(res, await deactivateVolunteer(req.principal!.id, userId));
});
