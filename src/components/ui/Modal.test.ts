import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Modal } from "./Modal";

/**
 * Modal primitive (T2, S4, S7). The repo has no DOM renderer or
 * testing-library dependency, so this pins the observable markup of the
 * dialog through the same `renderToStaticMarkup` seam the admin page tests use:
 * the accessible dialog role/labelling and that a closed modal renders nothing.
 * Focus handling, Escape and backdrop close are wired in effects and stay
 * outside static markup's reach.
 */
function renderModal(open: boolean) {
  const props: Omit<Parameters<typeof Modal>[0], "children"> = {
    open,
    onClose: () => {},
    title: "Agregar una categoría",
  };
  return renderToStaticMarkup(
    createElement(
      Modal,
      props as Parameters<typeof Modal>[0],
      createElement("p", null, "Contenido del modal"),
    ),
  );
}

describe("Modal (S4, S7)", () => {
  it("renders an accessible dialog with its label, title and content when open", () => {
    const html = renderModal(true);

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("aria-labelledby=");
    expect(html).toContain("Agregar una categoría");
    expect(html).toContain("Contenido del modal");
    expect(html).toContain('aria-label="Cerrar"');
  });

  it("renders nothing while closed", () => {
    expect(renderModal(false)).toBe("");
  });
});
