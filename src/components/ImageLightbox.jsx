import { useEffect, useState } from "react";

const btn = {
  border: "1px solid #374151",
  borderRadius: 10,
  padding: "8px 12px",
  background: "#1f2937",
  color: "white",
  fontWeight: 600,
  cursor: "pointer",
  textDecoration: "none",
  fontSize: 14,
};

export default function ImageLightbox({ url, onClose }) {
  const [zoom, setZoom] = useState(false);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        background: "rgba(0,0,0,0.92)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        style={{
          display: "flex",
          gap: 8,
          padding: 12,
          justifyContent: "flex-end",
          flexWrap: "wrap",
        }}
      >
        <button type="button" onClick={() => setZoom((z) => !z)} style={btn}>
          {zoom ? "Зменшити" : "Збільшити"}
        </button>
        <a href={url} target="_blank" rel="noopener noreferrer" style={btn}>
          Відкрити окремо
        </a>
        <button
          type="button"
          onClick={onClose}
          style={{ ...btn, background: "#16a34a", border: "none" }}
        >
          Закрити
        </button>
      </div>

      <div
        onClick={(event) => event.stopPropagation()}
        style={{
          flex: 1,
          minHeight: 0,
          overflow: "auto",
          WebkitOverflowScrolling: "touch",
          display: "flex",
          alignItems: zoom ? "flex-start" : "center",
          justifyContent: zoom ? "flex-start" : "center",
          padding: 8,
        }}
      >
        <img
          src={url}
          alt="Фото"
          onClick={() => setZoom((z) => !z)}
          style={
            zoom
              ? {
                  width: "220%",
                  maxWidth: "none",
                  height: "auto",
                  flexShrink: 0,
                  cursor: "zoom-out",
                }
              : {
                  maxWidth: "100%",
                  maxHeight: "100%",
                  objectFit: "contain",
                  cursor: "zoom-in",
                }
          }
        />
      </div>
    </div>
  );
}