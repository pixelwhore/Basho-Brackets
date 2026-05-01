import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./app/App";
import "./styles/global.css";

declare global {
  interface Window {
    __hideBootOverlay?: () => void;
  }
}

type StartupIssue = {
  title: string;
  message: string;
  details?: string;
};

type StartupBoundaryState = {
  issue: StartupIssue | null;
};

function formatErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

function formatErrorDetails(error: unknown) {
  if (error instanceof Error) {
    return error.stack || error.message;
  }

  return formatErrorMessage(error);
}

function isIgnorableStartupErrorMessage(message: string) {
  return message.includes("ResizeObserver loop completed with undelivered notifications");
}

function buildRuntimeDetails(extraDetails?: string) {
  const details = [
    `Location: ${window.location.href}`,
    `User agent: ${window.navigator.userAgent}`,
    `Tauri runtime: ${"__TAURI_INTERNALS__" in window ? "detected" : "not detected"}`
  ];

  if (extraDetails) {
    details.push("", extraDetails);
  }

  return details.join("\n");
}

function createDetailBlock(text: string) {
  const block = document.createElement("pre");
  block.className = "startup-overlay-details";
  block.textContent = text;
  return block;
}

function showStartupOverlay(issue: StartupIssue) {
  const existing = document.getElementById("startup-error-overlay");

  if (existing) {
    existing.remove();
  }

  const overlay = document.createElement("div");
  overlay.id = "startup-error-overlay";
  overlay.className = "startup-overlay";

  const card = document.createElement("section");
  card.className = "startup-overlay-card";

  const eyebrow = document.createElement("p");
  eyebrow.className = "startup-overlay-eyebrow";
  eyebrow.textContent = "Startup Error";

  const heading = document.createElement("h1");
  heading.textContent = issue.title;

  const message = document.createElement("p");
  message.className = "startup-overlay-message";
  message.textContent = issue.message;

  card.append(eyebrow, heading, message);
  card.append(createDetailBlock(buildRuntimeDetails(issue.details)));
  overlay.append(card);

  const root = document.getElementById("root");

  if (root?.parentElement) {
    root.parentElement.append(overlay);
    return;
  }

  document.body.append(overlay);
}

function reportStartupIssue(issue: StartupIssue) {
  console.error(issue.title, issue.message, issue.details ?? "");
  showStartupOverlay(issue);
}

class StartupErrorBoundary extends React.Component<React.PropsWithChildren, StartupBoundaryState> {
  state: StartupBoundaryState = {
    issue: null
  };

  static getDerivedStateFromError(error: unknown): StartupBoundaryState {
    return {
      issue: {
        title: "The interface failed to render.",
        message: formatErrorMessage(error),
        details: formatErrorDetails(error)
      }
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    reportStartupIssue({
      title: "The interface failed to render.",
      message: formatErrorMessage(error),
      details: buildRuntimeDetails(
        [formatErrorDetails(error), info.componentStack].filter(Boolean).join("\n\n")
      )
    });
  }

  render() {
    if (this.state.issue) {
      return (
        <div className="startup-overlay startup-overlay-inline">
          <section className="startup-overlay-card">
            <p className="startup-overlay-eyebrow">Startup Error</p>
            <h1>{this.state.issue.title}</h1>
            <p className="startup-overlay-message">{this.state.issue.message}</p>
            <pre className="startup-overlay-details">
              {buildRuntimeDetails(this.state.issue.details)}
            </pre>
          </section>
        </div>
      );
    }

    return this.props.children;
  }
}

export function startApp() {
  window.addEventListener("error", (event) => {
    if (isIgnorableStartupErrorMessage(event.message || "")) {
      console.warn("Ignoring non-fatal ResizeObserver warning during startup.");
      event.preventDefault();
      return;
    }

    reportStartupIssue({
      title: "A startup script crashed.",
      message: event.message || "An unknown error was thrown during startup.",
      details: buildRuntimeDetails(
        [event.filename ? `Source: ${event.filename}:${event.lineno}:${event.colno}` : "", formatErrorDetails(event.error)]
          .filter(Boolean)
          .join("\n")
      )
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    if (isIgnorableStartupErrorMessage(formatErrorMessage(event.reason))) {
      console.warn("Ignoring non-fatal ResizeObserver rejection during startup.");
      event.preventDefault();
      return;
    }

    reportStartupIssue({
      title: "An async startup task failed.",
      message: formatErrorMessage(event.reason),
      details: buildRuntimeDetails(formatErrorDetails(event.reason))
    });
  });

  const rootElement = document.getElementById("root");

  if (!rootElement) {
    reportStartupIssue({
      title: "The app root element is missing.",
      message: "The interface container was not found in index.html.",
      details: buildRuntimeDetails()
    });
    return;
  }

  try {
    window.__hideBootOverlay?.();

    ReactDOM.createRoot(rootElement).render(
      <React.StrictMode>
        <StartupErrorBoundary>
          <App />
        </StartupErrorBoundary>
      </React.StrictMode>
    );
  } catch (error) {
    reportStartupIssue({
      title: "React could not start.",
      message: formatErrorMessage(error),
      details: buildRuntimeDetails(formatErrorDetails(error))
    });
  }
}

startApp();
