import { Elysia } from "elysia";
import { requireUser } from "@server/infrastructure/http";
import { cachedJson, userScope } from "@server/infrastructure/httpCache";
import {
  getAgentTrace,
  getAuditTrail,
  getEvaluation,
  getSummary,
  getWaMessages,
} from "@server/modules/summary/service/summaryService";
import {
  withLiveEvaluation,
  withLiveTasks,
} from "@server/modules/cycles/service/evaluation/bidanWorkspace";

export const summaryRoutes = new Elysia()
  .get("/summary", ({ headers, request }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    // Sertakan tugas aktif siklus lama yang tidak diduplikasi pindaian ulang.
    return cachedJson(
      request,
      userScope(user),
      withLiveTasks(getSummary(user), user.posyandu_id),
    );
  })
  .get("/evaluation", ({ headers, request }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    // Outcome siklus lama tetap dievaluasi sampai siklusnya ditutup.
    return cachedJson(
      request,
      userScope(user),
      withLiveEvaluation(getEvaluation(user), user.posyandu_id),
    );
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
