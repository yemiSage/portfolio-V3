import { useState } from "react";
import pages from "../generated/resume/pages.js";
import { ArrowLeft2 } from "iconsax-reactjs";

const resumePdfUrl = "/resume/opeyemi-adegboye-resume.pdf";

function ResumePages() {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <p className="resume-loading" role="alert">Preview unavailable. Choose Open PDF or Download above.</p>;
  }

  return (
    <div className="resume-pages" aria-label="Resume document">
      {pages.map(({ src, width, height, links }, index) => (
        <div className="resume-page" key={src}>
          <img
            src={src}
            width={width}
            height={height}
            alt={`Resume page ${index + 1}`}
            fetchPriority={index === 0 ? "high" : "auto"}
            onError={() => setFailed(true)}
          />
          {links.map(({ href, left, centerY, width, height }) => (
            <a
              key={`${href}-${left}-${centerY}`}
              href={href}
              data-in-app
              aria-label={href.replace(/^(https?:\/\/|mailto:|tel:)/, "").replace(/\/$/, "")}
              style={{
                left: `${left * 100}%`,
                top: `${centerY * 100}%`,
                width: `${width * 100}%`,
                height: `${height * 100}%`,
              }}
            />
          ))}
        </div>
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
