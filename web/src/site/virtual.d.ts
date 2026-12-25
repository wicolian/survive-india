// Made at build time by make/plugin.mjs.
declare module "virtual:site-search" {
  const rows: { url: string; page: string; title: string; text: string }[];
  export default rows;
}
declare module "virtual:site-learners" {
  const learners: { lang: string; picture: "lizard" | "stool" | null; text: string; audio: string; report: import("../contract").EarReport }[];
  export default learners;
}
declare module "virtual:site-scenes" {
  const scenes: Record<string, { title: string; fair: number }>;
  export default scenes;
}
declare module "virtual:site-request" {
  const request: string;
  export default request;
}
