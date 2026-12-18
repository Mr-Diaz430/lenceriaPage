import { ImageResponse } from "next/og";

/**
 * Provisional apple touch icon (S4): the same palette monogram as
 * `src/app/icon.svg`, in the colors defined in `src/app/globals.css`
 * (ink `#1e1917`, gold-soft `#dcc7a3`). It is a placeholder, not a brand mark.
 * Apple icons must be raster, so this route renders one with the bundled
 * `next/og` rather than an SVG file.
 */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#1e1917",
          color: "#dcc7a3",
          fontFamily: "Georgia, 'Times New Roman', serif",
          fontSize: 120,
        }}
      >
        L
      </div>
    ),
    size,
  );
}
