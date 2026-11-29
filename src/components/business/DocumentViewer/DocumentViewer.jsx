import { useEffect, useRef, useState } from "react";
import "./DocumentViewer.css";
import {
    TransformWrapper,
    TransformComponent,
} from "react-zoom-pan-pinch";

export default function DocumentViewer({
    previewDoc,
    documents,
    previewIndex,
    setPreviewIndex,
}) {
    const [scale, setScale] = useState(1);
        const centerRef = useRef(null);

    useEffect(() => {
        const root = centerRef.current;
        if (!root) return undefined;

        const read = () => {
            const el = root.querySelector(".react-transform-component");
            const match = /scale\(([-\d.e]+)/.exec(el?.style.transform || "");
            setScale(match ? Number(match[1]) : 1);
        };

        read();

        const observer = new MutationObserver(read);
        observer.observe(root, {
            attributes: true,
            attributeFilter: ["style"],
            subtree: true,
        });

        return () => observer.disconnect();
    }, [previewDoc, previewIndex]);

    if (!previewDoc) return null;

    const fileData = previewDoc.fileData || "";
    const hasFile = Boolean(fileData);

    const isImage =
        fileData.startsWith("data:image") ||
        /\.(png|jpe?g|webp|gif)$/i.test(previewDoc.fileName || "");

    const isPdf =
        fileData.startsWith("data:application/pdf") ||
        /\.pdf$/i.test(previewDoc.fileName || "");

    return (
        <div
            className="viewer-overlay"
            onClick={() => setPreviewIndex(null)}
        >
            <TransformWrapper
                key={previewDoc.id ?? previewIndex}
                initialScale={1}
                minScale={0.5}
                maxScale={8}
                centerOnInit
                centerZoomedOut
                limitToBounds={false}
                wheel={{ step: 0.15 }}
                doubleClick={{ disabled: false }}
                pinch={{ step: 5 }}
                onTransformed={(_ref, state) => setScale(state.scale)}
            >
                {({ zoomIn, zoomOut, resetTransform }) => (
                    <>
                        <div
                            className="viewer-toolbar"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="viewer-left">
                                <button
                                    className="viewer-btn"
                                    onClick={() =>
                                        setPreviewIndex(
                                            previewIndex === 0
                                                ? documents.length - 1
                                                : previewIndex - 1
                                        )
                                    }
                                >
                                    ◀
                                </button>

                                <button
                                    className="viewer-btn"
                                    onClick={() =>
                                        setPreviewIndex(
                                            previewIndex === documents.length - 1
                                                ? 0
                                                : previewIndex + 1
                                        )
                                    }
                                >
                                    ▶
                                </button>

                                <div className="viewer-title">
                                    {previewDoc.fileName}
                                </div>
                            </div>

                            <div className="viewer-right">
                                <button className="viewer-btn" onClick={() => zoomOut()}>
                                    ➖
                                </button>

                                <div className="viewer-zoom">
                                    {Math.round(scale * 100)}%
                                </div>

                                <button className="viewer-btn" onClick={() => zoomIn()}>
                                    ➕
                                </button>

                                <button className="viewer-btn" onClick={() => resetTransform()}>
                                    ⛶
                                </button>

                                {hasFile && (
                                    <a
                                        href={fileData}
                                        download={previewDoc.fileName}
                                        className="viewer-download"
                                    >
                                        ⬇
                                    </a>
                                )}

                                <button
                                    className="viewer-close"
                                    onClick={() => setPreviewIndex(null)}
                                >
                                    ✕
                                </button>
                            </div>
                        </div>

                        <div
                            className="viewer-content"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="viewer-center" ref={centerRef}>
                                <TransformComponent
                                    wrapperStyle={{ width: "100%", height: "100%" }}
                                    contentStyle={{
                                        width: "100%",
                                        height: "100%",
                                        display: "flex",
                                        justifyContent: "center",
                                        alignItems: "center",
                                    }}
                                >
                                    {!hasFile ? (
                                        <div className="viewer-error">
                                            Файл не збережено. Завантаж документ ще раз.
                                        </div>
                                    ) : isImage ? (
                                        <img
                                            src={fileData}
                                            alt={previewDoc.fileName}
                                            className="viewer-image"
                                            draggable={false}
                                        />
                                    ) : isPdf ? (
                                        <iframe
                                            src={fileData}
                                            title={previewDoc.fileName}
                                            className="viewer-pdf"
                                        />
                                    ) : (
                                        <div className="viewer-error">
                                            Неможливо переглянути цей тип файлу.
                                        </div>
                                    )}
                                </TransformComponent>
                            </div>
                        </div>
                    </>
                )}
            </TransformWrapper>
        </div>
    );
}