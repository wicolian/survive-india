const PATHS = {
  mic: "M12 15a3.5 3.5 0 0 0 3.5-3.5v-5a3.5 3.5 0 0 0-7 0v5A3.5 3.5 0 0 0 12 15Zm-6.5-4a6.5 6.5 0 0 0 13 0M12 17.5V21m-3 0h6",
  play: "M8 5.5v13l10.5-6.5L8 5.5Z",
  stop: "M7 7h10v10H7z",
  sound: "M4 10v4h3.5L12 18V6L7.5 10H4Zm11.5-1.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12",
  next: "M4 8h13m0 0-3.5-3.5M17 8l-3.5 3.5M20 16H7m0 0 3.5-3.5M7 16l3.5 3.5",
  skip: "M6.500 6.500 14 12l-7.500 5.500v-11ZM17.500 6.500v11",
  list: "M9 6.500h11M9 12h11M9 17.500h11M4.500 6.500h.1M4.500 12h.1M4.500 17.500h.1",
  pause: "M7.500 6.500h2.500v11H7.500zM14 6.500h2.500v11H14z",
  bin: "M5 7h14M10 4.500h4M7 7l.8 12.500h8.400L17 7M10.500 11v5M13.500 11v5",
  on: "M5 12h13m0 0-5.5-5.5M18 12l-5.5 5.5",
  close: "M6 6l12 12M18 6 6 18",
  back: "M14.5 5 8 12l6.5 7",
  ahead: "M9.5 5 16 12l-6.5 7",
  check: "M5 12.5 10 17.5 19 7",
  show: "M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6Zm9 2.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z",
  ear: "M8 20c2.5 1 4.5-.5 5-2.5.6-2.5 4.5-3.5 4.5-8a5.5 5.5 0 0 0-11 0M9.5 10a2.5 2.5 0 0 1 5 0c0 2-2.500 1.800-2.500 4",
  share: "M12 15V4m0 0L8 8m4-4 4 4M6 12v7h12v-7",
  down: "M6 9.500 12 15.500 18 9.500",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-8.700-9h17.400M12 3c2.500 2.600 3.600 5.600 3.600 9s-1.100 6.400-3.600 9c-2.500-2.600-3.600-5.600-3.600-9s1.100-6.400 3.600-9Z",
  pen: "M5 19l1-4L16.500 4.500a2.100 2.100 0 0 1 3 3L9 18l-4 1Zm9.500-12.500 3 3",
  file: "M7 3.500h7L18.500 8v12.500H7V3.500Zm7 0V8h4.500M10.500 12v4m2.500-5.500v7M15.500 13v2",
  voice: "M5 10.500v3M8.500 8v8M12 5v14M15.500 8.500v7M19 10.500v3",
  phone: "M6.500 4h3L11 8.500 9 10a11 11 0 0 0 5 5l1.500-2 4.500 1.500v3a1.500 1.500 0 0 1-1.500 1.500A14.500 14.500 0 0 1 5 5.500 1.500 1.500 0 0 1 6.500 4Z",
  camera: "M4 8h3.5L9 5.500h6L16.500 8H20v11H4V8Zm8 8.500a3.250 3.250 0 1 0 0-6.500 3.250 3.250 0 0 0 0 6.500Z",
  grid: "M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z",
  key: "M14 13a6 6 0 1 0-3-3l-8 8v3h4v-3h3v-2l4-3ZM17 7h.01",
  cloud: "M7 18a4 4 0 0 1-.6-7.950A5.500 5.500 0 0 1 17 9.500a4 4 0 0 1 .5 8M4 4l16 16",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  const solid = name === "play" || name === "stop" || name === "pause";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={solid ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={solid ? 1.5 : 1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
