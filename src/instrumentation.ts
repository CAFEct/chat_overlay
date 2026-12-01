export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startSource } = await import("./lib/startSource");
  startSource();
  if ((process.env.CHAT_SOURCE ?? "mock") === "youtube") {
    const { startChatPoller } = await import("./lib/chatPoller");
    startChatPoller();
  }
}
