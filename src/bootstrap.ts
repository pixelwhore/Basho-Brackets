export {};

declare global {
  interface Window {
    __bootFail?: (title: string, message: string, details?: string) => void;
  }
}

function formatBootstrapError(error: unknown) {
  if (error instanceof Error) {
    return error.stack || error.message;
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

async function bootstrap() {
  try {
    const module = await import("./main");
    module.startApp();
  } catch (error) {
    window.__bootFail?.(
      "The interface bundle failed during startup.",
      "The app module loaded far enough to report an import-time failure.",
      formatBootstrapError(error)
    );
  }
}

bootstrap();
