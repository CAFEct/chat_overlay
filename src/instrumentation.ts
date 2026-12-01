export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startSource } = await import("./lib/startSource");
  startSource();
}
