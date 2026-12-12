import { Elysia } from "elysia";
import { requireUser } from "../../infrastructure/http";
import { cachedJson, userScope } from "../../infrastructure/httpCache";
import {
  getAgentTrace,
  getAuditTrail,
  getEvaluation,
  getSummary,
  getWaMessages,
} from "../../services/summaryService";

export const summaryRoutes = new Elysia()
  .get("/summary", ({ headers, request }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return cachedJson(request, userScope(user), getSummary(user));
  })
  .get("/evaluation", ({ headers, request }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return cachedJson(request, userScope(user), getEvaluation(user));
  })
  // Pecahan /summary (Fase 2D): jejak agen, audit, dan log WA dimuat
  // halaman masing-masing, bukan setiap kali dashboard dimuat ulang.
  .get("/agent-trace", ({ headers, request }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return cachedJson(request, userScope(user), getAgentTrace(user));
  })
  .get("/audit-trail", ({ headers, request }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return cachedJson(request, userScope(user), getAuditTrail(user));
  })
  .get("/messages", ({ headers, request }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return cachedJson(request, userScope(user), getWaMessages(user));
  });
