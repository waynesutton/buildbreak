import { Fragment, type ReactNode } from "react";
import { Starfield } from "./Starfield";
import siteContent from "../data/site-content.json";

interface FaqItem {
  question: string;
  answer: string;
}

const URL_SPLIT = /(https?:\/\/[^\s]+)/;
const IS_URL = /^https?:\/\//;

// Answers are plain strings so the same text feeds JSON-LD, llms.txt and index.md.
// Here we only turn bare URLs into links and blank lines into paragraphs.
function renderAnswer(answer: string): ReactNode {
  return answer.split("\n\n").map((paragraph, i) => (
    <p key={i} className="faq-answer">
      {paragraph.split(URL_SPLIT).map((part, j) =>
        IS_URL.test(part) ? (
          <a key={j} href={part} className="faq-link" target="_blank" rel="noreferrer">
            {part.replace(/^https?:\/\//, "").replace(/\/$/, "")}
          </a>
        ) : (
          <Fragment key={j}>{part}</Fragment>
        ),
      )}
    </p>
  ));
}

function FaqList() {
  const faq: FaqItem[] = siteContent.faq;
  return (
    <dl className="faq-list">
      {faq.map((item) => (
        <div key={item.question} className="faq-item">
          <dt className="faq-question">{item.question}</dt>
          <dd className="faq-body">{renderAnswer(item.answer)}</dd>
        </div>
      ))}
    </dl>
  );
}

// Homepage version: open by default so the rules are readable without a click.
// The nav FAQ link jumps here with #faq.
export function FaqToggle() {
  return (
    <section id="faq" className="faq-section" aria-label="Rules and FAQ">
      <details className="faq-toggle" open>
        <summary className="faq-summary">
          <span>Rules and FAQ</span>
          <span className="faq-marker" aria-hidden="true" />
        </summary>
        <div className="faq-panel">
          <FaqList />
        </div>
      </details>
    </section>
  );
}

export function FaqPage() {
  return (
    <div className="page-shell sub-shell">
      <title>FAQ | Build Break</title>
      <Starfield />
      <main className="page-container sub-page">
        <header className="sub-header">
          <a href="/" className="footer-link">← Build Break</a>
        </header>
        <h1 className="sub-title">FAQ</h1>
        <FaqList />
      </main>
    </div>
  );
}
