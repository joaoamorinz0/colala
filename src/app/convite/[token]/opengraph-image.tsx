import { ImageResponse } from "next/og";
import { getInviteView } from "@/lib/invite-preview";

export const alt = "Convite Colalá";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Capa editorial simplificada (o CoverFallback é React/CSS do app, não roda no ImageResponse).
export default async function Image({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const v = await getInviteView(token);
  const color = v?.event?.category?.color ?? "#D97757";
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#F8F7F4",
        padding: 72,
        borderLeft: `24px solid ${color}`,
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: 32,
          fontWeight: 800,
          color: "#D97757",
        }}
      >
        Colalá
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", fontSize: 28, color: "#7A716A" }}>
          {v?.event?.category?.name ?? "Rolê"}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 76,
            fontWeight: 800,
            color: "#222222",
            lineHeight: 1.05,
            marginTop: 12,
          }}
        >
          {v?.name ?? "Bora?"}
        </div>
      </div>
      <div style={{ display: "flex", fontSize: 30, color: "#222222" }}>
        {[v?.when, v?.where].filter(Boolean).join(" · ")}
      </div>
    </div>,
    size,
  );
}
