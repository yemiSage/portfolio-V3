import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowLeft2 } from "iconsax-reactjs";

const resumePdfUrl =
  "/resume/opeyemi-adegboye-resume.pdf";

function ResumePages() {
  const canvasRefs = useRef([]);
  const [pageCount, setPageCount] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    let loadingTask;

    const renderResume = async () => {
      try {
        const [{ getDocument, GlobalWorkerOptions }, workerModule] = await Promise.all([
          import("pdfjs-dist"),
          import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
        ]);
        GlobalWorkerOptions.workerSrc = workerModule.default;
        loadingTask = getDocument({ url: resumePdfUrl });
        const pdf = await loadingTask.promise;
        if (!isCurrent) return;

        // Mount the canvases before PDF.js starts painting.
        flushSync(() => setPageCount(pdf.numPages));

        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          const page = await pdf.getPage(pageNumber);
          const viewport = page.getViewport({ scale: 1.8 });
          const canvas = canvasRefs.current[pageNumber - 1];
          if (!isCurrent) return;

          const context = canvas.getContext("2d", { alpha: false });
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await page.render({ canvas, canvasContext: context, viewport }).promise;
        }
      } catch (error) {
        if (isCurrent) {
          console.error("Unable to render resume", error);
          setFailed(true);
        }
      }
    };

    renderResume();
    return () => {
      isCurrent = false;
      loadingTask?.destroy();
    };
  }, []);

  if (failed) {
    return <p className="resume-loading" role="alert">Preview unavailable. Choose Open PDF or Download above.</p>;
  }

  if (pageCount === 0) {
    return <p className="resume-loading">Loading resume…</p>;
  }

  return (
    <div className="resume-pages" aria-label="Resume document">
      {Array.from({ length: pageCount }, (_, index) => (
        <canvas
          key={index}
          ref={(node) => { canvasRefs.current[index] = node; }}
          aria-label={`Resume page ${index + 1}`}
        />
      ))}
    </div>
  );
}

// One Resume link for every screen size and page: always opens the in-site resume page.
export function ResponsiveResumeLink({
  className = "",
  onMobileClick,
  isActive = false,
}) {
  const linkClassName = `${className}${isActive ? " is-active" : ""}`.trim();

  return (
    <a
      className={linkClassName || undefined}
      href="/resume"
      onClick={(event) => {
        onMobileClick?.(event);
      }}
    >
      <span>Resume</span>
    </a>
  );
}

export default function ResumeContent({ onBack }) {
  return (
    <section className="resume-viewer" aria-labelledby="resume-heading">
      <header className="resume-toolbar">
        <a className="resume-back" id="resume-heading" href="/#about" onClick={onBack}>
          <ArrowLeft2 size={18} color="currentColor" variant="Linear" aria-hidden="true" />
          <span>Go Back</span>
        </a>
        <div className="resume-actions">
          <a
            href={resumePdfUrl}
            download="Opeyemi-Adegboye-Resume.pdf"
          >
            Download
          </a>
          <a href={resumePdfUrl} target="_blank" rel="noopener noreferrer">Open PDF</a>
        </div>
      </header>
      <div className="resume-frame-shell">
        <ResumePages />
      </div>
    </section>
  );
}
