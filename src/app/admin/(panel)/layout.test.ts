import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Fail-closed coverage for the panel guard (T25, S11, S19, S22).
 *
 * `src/lib/auth.test.ts` covers the session primitives (a validly signed session
 * with a non-owner subject is rejected, as is a malformed token). This file
 * drives the *consumer* of those primitives — the `(panel)` layout — through its
 * public interface and asserts the observable effect of every refusal: the
 * request is redirected to the login route, the panel never renders, and the
 * post-guard data fetch (`getSettings`) never runs. A regression that let a
 * malformed or non-owner cookie through would render panel content here.
 *
 * The mocks mirror the precedent in `src/app/actions/auth.test.ts`: `next/headers`
 * supplies the cookie store and `next/navigation` records the redirect. The
 * redirect throws the way Next.js does, so "no panel content rendered" is
 * observed as a rejection with no returned tree.
 */

const navigation = vi.hoisted(() => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

const cookieStore = vi.hoisted(() => ({
  get: vi.fn<(name: string) => { name: string; value: string } | undefined>(() => undefined),
}));

vi.mock("next/navigation", () => navigation);
vi.mock("next/headers", () => ({
  cookies: async () => cookieStore,
}));

/**
 * The first thing the guard does once the session is accepted: it renders the
 * panel from stored settings. Mocking it keeps this test on the guard and makes
 * "panel content rendered" observable, because it is never reached on a denial.
 */
const getSettings = vi.hoisted(() => vi.fn(async () => ({ siteName: "Lencería de prueba" })));
vi.mock("@/lib/settings", () => ({ getSettings }));

import { ADMIN_SESSION_SUBJECT, SESSION_COOKIE_NAME, createSessionToken } from "@/lib/auth";
import AdminPanelLayout from "./layout";

const SECRET = "secreto-de-prueba";
const ORIGINAL_SESSION_SECRET = process.env.ADMIN_SESSION_SECRET;

function cookie(value: string): { name: string; value: string } {
  return { name: SESSION_COOKIE_NAME, value };
}

function render(): Promise<unknown> {
  return AdminPanelLayout({ children: null });
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.ADMIN_SESSION_SECRET = SECRET;
  getSettings.mockResolvedValue({ siteName: "Lencería de prueba" });
  cookieStore.get.mockReturnValue(undefined);
});

afterEach(() => {
  if (ORIGINAL_SESSION_SECRET === undefined) delete process.env.ADMIN_SESSION_SECRET;
  else process.env.ADMIN_SESSION_SECRET = ORIGINAL_SESSION_SECRET;
});

describe("AdminPanelLayout — denies without a valid owner session", () => {
  it("redirects to the login route when the cookie is absent", async () => {
    cookieStore.get.mockReturnValue(undefined);

    await expect(render()).rejects.toThrow("NEXT_REDIRECT:/admin/login");
    expect(navigation.redirect).toHaveBeenCalledWith("/admin/login");
    expect(getSettings).not.toHaveBeenCalled();
  });

  it("redirects to the login route when the cookie is malformed", async () => {
    cookieStore.get.mockReturnValue(cookie("esto-no-es-un-token"));

    await expect(render()).rejects.toThrow("NEXT_REDIRECT:/admin/login");
    expect(navigation.redirect).toHaveBeenCalledWith("/admin/login");
    expect(getSettings).not.toHaveBeenCalled();
  });

  it("redirects for a validly signed session whose subject is not the owner", async () => {
    cookieStore.get.mockReturnValue(cookie(createSessionToken("intruso", SECRET)));

    await expect(render()).rejects.toThrow("NEXT_REDIRECT:/admin/login");
    expect(navigation.redirect).toHaveBeenCalledWith("/admin/login");
    expect(getSettings).not.toHaveBeenCalled();
  });
});

describe("AdminPanelLayout — preserves the owner session", () => {
  it("renders the panel and never redirects for a valid owner session", async () => {
    cookieStore.get.mockReturnValue(cookie(createSessionToken(ADMIN_SESSION_SUBJECT, SECRET)));

    const tree = await render();

    expect(navigation.redirect).not.toHaveBeenCalled();
    expect(getSettings).toHaveBeenCalledTimes(1);
    expect(tree).toBeTruthy();
  });
});
